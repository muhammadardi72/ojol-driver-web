import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { DRV_COORDS, S } from '../state/store.js';
import { loadAmapSdk, toAmapLngLat } from './amapLoaderService.js';

let homeMap = null;
let navMap = null;
let homeLayerGroup = null;
let navLayerGroup = null;
let navDriverMarker = null;
let activeLegCoords = [];
const roadCache = {};

export function isDarkEffective() {
  if (S.theme === 'dark') return true;
  if (S.theme === 'light') return false;
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function buildFallbackRoadPath(waypointsLatLng, altDetour = false) {
  const coords = [];
  for (let i = 0; i < waypointsLatLng.length - 1; i++) {
    const a = waypointsLatLng[i];
    const b = waypointsLatLng[i + 1];
    const mid = [
      (a[0] + b[0]) / 2 + (altDetour ? 0.0022 : 0.0008),
      (a[1] + b[1]) / 2 + (altDetour ? -0.0020 : 0.0009)
    ];
    coords.push(a, mid);
  }
  coords.push(waypointsLatLng[waypointsLatLng.length - 1]);
  return {
    coords,
    steps: ['Ikuti jalur utama menuju titik tujuan', 'Tetap di lajur kanan mengikuti arah rute', 'Sebentar lagi tiba di titik lokasi']
  };
}


async function queryAmapDrivingSteps(waypointsLatLng) {
  if (!S.amapKey) return null;
  try {
    const AMap = await loadAmapSdk(S.amapKey, S.amapSecurityJsCode);
    if (!AMap || !AMap.Driving || waypointsLatLng.length < 2) return null;
    return await new Promise(resolve => {
      const driving = new AMap.Driving({ policy: AMap.DrivingPolicy.LEAST_TIME });
      const origin = new AMap.LngLat(waypointsLatLng[0][1], waypointsLatLng[0][0]);
      const dest = new AMap.LngLat(waypointsLatLng[waypointsLatLng.length - 1][1], waypointsLatLng[waypointsLatLng.length - 1][0]);
      const opts = waypointsLatLng.length > 2
        ? { waypoints: waypointsLatLng.slice(1, -1).map(p => new AMap.LngLat(p[1], p[0])) }
        : {};
      driving.search(origin, dest, opts, (status, result) => {
        if (status === 'complete' && result?.routes?.length) {
          const r = result.routes[0];
          const coords = [];
          const steps = [];
          (r.steps || []).forEach(st => {
            if (st.instruction) steps.push(st.instruction);
            (st.path || []).forEach(pt => coords.push([pt.lat, pt.lng]));
          });
          if (coords.length > 1) {
            resolve({
              coords,
              steps: steps.length ? steps : ['Ikuti rute AMap menuju titik tujuan'],
              distanceMeters: r.distance || null,
              durationSec: r.time || null
            });
            return;
          }
        }
        resolve(null);
      });
    });
  } catch (_) {
    return null;
  }
}

let navAmapInst = null;
let navAmapRouteLine = null;
let navAmapHaloLine = null;
let navAmapMarkers = [];
let navAmapDriverMarker = null;

function clearNavAmapOverlays() {
  if (navAmapInst) {
    if (navAmapRouteLine) { try { navAmapInst.remove(navAmapRouteLine); } catch (_) {} navAmapRouteLine = null; }
    if (navAmapHaloLine) { try { navAmapInst.remove(navAmapHaloLine); } catch (_) {} navAmapHaloLine = null; }
    if (navAmapDriverMarker) { try { navAmapInst.remove(navAmapDriverMarker); } catch (_) {} navAmapDriverMarker = null; }
    navAmapMarkers.forEach(m => { try { navAmapInst.remove(m); } catch (_) {} });
  }
  navAmapMarkers = [];
}

async function mountNavAmapEngine(el, coords, stops, driverCoord, puckHtml) {
  if (!el || !S.amapKey) return false;
  try {
    const AMap = await loadAmapSdk(S.amapKey, S.amapSecurityJsCode);
    if (!AMap || !AMap.Map) return false;

    const existingLeaf = el.querySelector('.leaflet-container');
    if (existingLeaf) existingLeaf.remove();

    if (navAmapInst) {
      try { navAmapInst.destroy(); } catch (_) {}
      navAmapInst = null;
    }

    const centerCoord = driverCoord || coords[0] || DRV_COORDS;
    navAmapInst = new AMap.Map(el, {
      center: [centerCoord[1], centerCoord[0]],
      zoom: 16,
      mapStyle: isDarkEffective() ? 'amap://styles/dark' : 'amap://styles/normal',
      viewMode: '3D',
      pitch: S.headingUp ? 36 : 0
    });

    clearNavAmapOverlays();

    if (Array.isArray(coords) && coords.length > 1) {
      const path = coords.map(pt => toAmapLngLat(AMap, pt)).filter(Boolean);
      navAmapHaloLine = new AMap.Polyline({
        path,
        strokeColor: '#FFFFFF',
        strokeWeight: 10,
        strokeOpacity: 0.92,
        lineJoin: 'round',
        lineCap: 'round',
        zIndex: 40
      });
      navAmapRouteLine = new AMap.Polyline({
        path,
        strokeColor: '#0A84FF',
        strokeWeight: 6,
        strokeOpacity: 0.98,
        lineJoin: 'round',
        lineCap: 'round',
        zIndex: 45
      });
      navAmapInst.add([navAmapHaloLine, navAmapRouteLine]);
    }

    (stops || []).forEach((st, idx) => {
      if (!Array.isArray(st.coord)) return;
      const isPickup = st.type === 'pickup';
      const bg = isPickup ? '#30D158' : '#FF3B30';
      const label = isPickup ? 'J' : `T${idx + 1}`;
      const mk = new AMap.Marker({
        position: toAmapLngLat(AMap, st.coord),
        offset: new AMap.Pixel(-15, -30),
        content: `<div class="pin-3d" style="background:${bg}"><span>${label}</span></div>`,
        zIndex: 50
      });
      navAmapInst.add(mk);
      navAmapMarkers.push(mk);
    });

    const dCoord = driverCoord || coords[0] || DRV_COORDS;
    navAmapDriverMarker = new AMap.Marker({
      position: toAmapLngLat(AMap, dCoord),
      offset: new AMap.Pixel(-19, -19),
      content: `<div style="width:38px;height:38px;display:grid;place-items:center">${puckHtml}</div>`,
      zIndex: 60
    });
    navAmapInst.add(navAmapDriverMarker);

    // Keep driver blue puck centered in navigation mode
    navAmapInst.setCenter([dCoord[1], dCoord[0]]);
    navAmapInst.setZoom(16);
    return true;
  } catch (_) {
    return false;
  }
}

export async function fetchRoadPolyline(waypointsLatLng, altDetour = false) {
  if (!Array.isArray(waypointsLatLng) || waypointsLatLng.length < 2) {
    return { coords: waypointsLatLng || [], steps: ['Menuju titik tujuan'] };
  }
  const key = waypointsLatLng.map(p => `${p[0].toFixed(4)},${p[1].toFixed(4)}`).join(';') + (altDetour ? '|alt' : '');
  if (roadCache[key]) return roadCache[key];

  const amapRes = await queryAmapDrivingSteps(waypointsLatLng);
  if (amapRes) {
    roadCache[key] = amapRes;
    return amapRes;
  }

  try {
    const qs = waypointsLatLng.map(p => `${p[1]},${p[0]}`).join(';');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2500);
    const res = await fetch(`https://router.project-osrm.org/route/v1/driving/${qs}?overview=full&geometries=geojson&steps=true&alternatives=${altDetour ? 'true' : 'false'}`, { signal: ctrl.signal });
    clearTimeout(timer);
    const data = await res.json();
    if (data && Array.isArray(data.routes) && data.routes.length) {
      const picked = altDetour && data.routes[1] ? data.routes[1] : data.routes[0];
      const coords = picked.geometry.coordinates.map(([lon, lat]) => [lat, lon]);
      const steps = [];
      (picked.legs || []).forEach(leg => {
        (leg.steps || []).forEach(st => {
          const road = st.name ? ` ke ${st.name}` : '';
          const mod = (st.maneuver && st.maneuver.modifier) || '';
          if (mod.includes('right')) steps.push(`Belok kanan${road}`);
          else if (mod.includes('left')) steps.push(`Belok kiri${road}`);
          else steps.push(`Lurus terus${road}`);
        });
      });
      const out = { coords, steps: steps.length ? steps : ['Ikuti jalur menuju titik tujuan'] };
      roadCache[key] = out;
      return out;
    }
  } catch (_) {}

  const fb = buildFallbackRoadPath(waypointsLatLng, altDetour);
  roadCache[key] = fb;
  return fb;
}

function createOfflineRoadFallbackLayer() {
  const Grid = L.GridLayer.extend({
    createTile: function () {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d');
      const dark = isDarkEffective();
      ctx.fillStyle = dark ? '#181C22' : '#EEF2F7';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = dark ? '#2E3644' : '#FFFFFF';
      ctx.lineWidth = 5;
      for (let i = 0; i <= 4; i++) {
        const p = i * 64;
        ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 256); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(256, p); ctx.stroke();
      }
      ctx.strokeStyle = dark ? '#F59E0B' : '#FCD34D';
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(0, 118); ctx.lineTo(256, 138); ctx.stroke();
      return c;
    }
  });
  return new Grid({ tileSize: 256 });
}

function addCleanTileLayer(map) {
  const dark = isDarkEffective();
  const url = dark
    ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
    : (S.mapStyle === 'esri-topo'
      ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}'
      : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png');
  const isCarto = url.includes('cartocdn.com');
  L.tileLayer(url, {
    subdomains: isCarto ? 'abcd' : ['server', 'services'],
    maxZoom: 19,
    detectRetina: true,
    tileSize: isCarto ? 256 : 512,
    zoomOffset: isCarto ? 0 : -1,
    updateWhenIdle: false,
    keepBuffer: 4
  }).addTo(map);
}

function calcBearing(a, b) {
  const toRad = d => (d * Math.PI) / 180;
  const toDeg = r => (r * 180) / Math.PI;
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const dLon = toRad(b[1] - a[1]);
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function lerpBearingDeg(fromDeg, toDeg, alpha) {
  const diff = ((toDeg - fromDeg + 540) % 360) - 180;
  return (fromDeg + diff * alpha + 360) % 360;
}

export function samplePolylineByDistance(coords, t) {
  if (!Array.isArray(coords) || coords.length === 0) return { coord: DRV_COORDS, bearing: 0 };
  if (coords.length === 1) return { coord: coords[0], bearing: 0 };
  const cum = [0];
  let total = 0;
  for (let i = 0; i < coords.length - 1; i++) {
    const dLat = coords[i + 1][0] - coords[i][0];
    const dLon = (coords[i + 1][1] - coords[i][1]) * Math.cos((coords[i][0] * Math.PI) / 180);
    total += Math.hypot(dLat, dLon);
    cum.push(total);
  }
  if (total <= 1e-9) return { coord: coords[0], bearing: 0 };
  if (t <= 0) return { coord: coords[0], bearing: calcBearing(coords[0], coords[1]) };
  if (t >= 1) {
    const n = coords.length;
    return { coord: coords[n - 1], bearing: calcBearing(coords[n - 2], coords[n - 1]) };
  }
  const targetDist = t * total;
  let idx = 0;
  while (idx < cum.length - 2 && cum[idx + 1] < targetDist) idx++;
  const segLen = Math.max(1e-9, cum[idx + 1] - cum[idx]);
  const frac = (targetDist - cum[idx]) / segLen;
  const a = coords[idx];
  const b = coords[idx + 1];
  const lookIdx = Math.min(coords.length - 1, idx + 2);
  return {
    coord: [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac],
    bearing: calcBearing(a, coords[lookIdx] || b)
  };
}

export function apply3DHeadingCamera(bearingDeg = 0, smooth = true) {
  const stage = document.querySelector('#nav-3d-stage');
  if (!stage) return;
  S.smoothBearing = smooth ? lerpBearingDeg(S.smoothBearing, bearingDeg, 0.14) : bearingDeg;
  if (S.is3DNav) {
    stage.classList.add('is-3d');
    stage.style.transform = `perspective(1050px) rotateX(44deg) rotateZ(${-S.smoothBearing.toFixed(2)}deg) scale(1.28) translateY(-4%)`;
  } else {
    stage.classList.remove('is-3d');
    stage.style.transform = 'none';
  }
}

function buildOrganicHeatmapSvg(variant = 'hot') {
  const stops = variant === 'hot'
    ? `<stop offset="0%" stop-color="#FF2D55" stop-opacity="0.72"/><stop offset="32%" stop-color="#FF6B00" stop-opacity="0.48"/><stop offset="64%" stop-color="#FFCC00" stop-opacity="0.22"/><stop offset="100%" stop-color="#FFCC00" stop-opacity="0"/>`
    : variant === 'warm'
    ? `<stop offset="0%" stop-color="#FF9500" stop-opacity="0.62"/><stop offset="40%" stop-color="#FFCC00" stop-opacity="0.34"/><stop offset="72%" stop-color="#34C759" stop-opacity="0.14"/><stop offset="100%" stop-color="#34C759" stop-opacity="0"/>`
    : `<stop offset="0%" stop-color="#30D158" stop-opacity="0.52"/><stop offset="48%" stop-color="#0A84FF" stop-opacity="0.22"/><stop offset="100%" stop-color="#0A84FF" stop-opacity="0"/>`;
  const uid = 'hg-' + Math.random().toString(36).slice(2, 8);
  return `<svg width="260" height="260" viewBox="0 0 260 260" style="overflow:visible">
    <defs><radialGradient id="${uid}" cx="50%" cy="50%" r="50%">${stops}</radialGradient></defs>
    <path d="M130,14 C178,10 226,44 242,92 C258,140 238,198 194,226 C150,254 88,248 48,214 C8,180 4,116 28,68 C52,20 82,18 130,14 Z" fill="url(#${uid})"/>
    <ellipse cx="146" cy="118" rx="74" ry="52" transform="rotate(-24 146 118)" fill="url(#${uid})"/>
  </svg>`;
}

const JABODETABEK_HEAT_HUBS = [
  { c: [-6.1944, 106.8229], v: 'hot' },
  { c: [-6.2263, 106.7997], v: 'hot' },
  { c: [-6.2615, 106.8106], v: 'warm' },
  { c: [-6.3069, 106.8398], v: 'hot' },
  { c: [-6.3340, 106.8318], v: 'hot' },
  { c: [-6.2146, 106.8451], v: 'warm' },
  { c: [-6.1751, 106.8650], v: 'warm' },
  { c: [-6.1783, 106.7905], v: 'hot' },
  { c: [-6.3728, 106.8327], v: 'hot' },
  { c: [-6.3915, 106.8226], v: 'hot' },
  { c: [-6.4025, 106.7942], v: 'warm' },
  { c: [-6.3742, 106.9018], v: 'warm' },
  { c: [-6.4816, 106.8540], v: 'warm' },
  { c: [-6.5642, 106.8485], v: 'mild' },
  { c: [-6.5971, 106.8060], v: 'hot' },
  { c: [-6.5950, 106.7890], v: 'warm' },
  { c: [-6.1783, 106.6319], v: 'hot' },
  { c: [-6.2421, 106.6285], v: 'warm' },
  { c: [-6.3019, 106.6527], v: 'hot' },
  { c: [-6.2886, 106.7179], v: 'hot' },
  { c: [-6.3422, 106.7383], v: 'warm' },
  { c: [-6.2261, 107.0011], v: 'hot' },
  { c: [-6.2468, 107.0035], v: 'hot' },
  { c: [-6.2610, 107.0585], v: 'warm' },
  { c: [-6.2865, 107.1705], v: 'hot' }
];

export function initHomeLeaflet(puckHtml) {
  const el = document.querySelector('#leaflet-home');
  if (!el) return;
  if (homeMap) {
    try { homeMap.remove(); } catch (_) {}
    homeMap = null;
  }
  homeMap = L.map(el, {
    center: DRV_COORDS,
    zoom: 15,
    zoomSnap: 0.25,
    zoomDelta: 0.5,
    zoomControl: false,
    attributionControl: false
  });
  addCleanTileLayer(homeMap);
  homeLayerGroup = L.layerGroup().addTo(homeMap);

  const renderHomeOverlays = async () => {
    if (!homeMap || !homeLayerGroup) return;
    homeLayerGroup.clearLayers();

    // Geographically anchored heatmap zones (stay locked to real coordinates on zoom/pan)
    if (S.heat) {
      const b = homeMap.getBounds().pad(0.45);
      const zNow = homeMap.getZoom();
      const radiusMeters = Math.max(220, Math.min(1400, 950 * Math.pow(1.35, 15 - zNow)));
      JABODETABEK_HEAT_HUBS.filter(z => b.contains(z.c)).forEach(z => {
        const fill = z.v === 'hot' ? '#FF3B30' : (z.v === 'warm' ? '#FF9F0A' : '#30D158');
        L.circle(z.c, {
          radius: radiusMeters,
          color: fill,
          weight: 1,
          opacity: 0.28,
          fillColor: fill,
          fillOpacity: z.v === 'hot' ? 0.24 : 0.17,
          interactive: false
        }).addTo(homeLayerGroup);
      });
    }

    if (S.destination && Array.isArray(S.destination.coord)) {
      const destPin = L.divIcon({
        className: '',
        html: `<div class="pin-3d" style="background:#0A84FF"><span>T</span></div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 30]
      });
      L.marker(S.destination.coord, { icon: destPin }).addTo(homeLayerGroup);
      const routed = await fetchRoadPolyline([DRV_COORDS, S.destination.coord], false);
      if (homeLayerGroup && routed.coords?.length > 1) {
        L.polyline(routed.coords, { color: '#FFFFFF', weight: 8, opacity: .9 }).addTo(homeLayerGroup);
        L.polyline(routed.coords, { color: '#0A84FF', weight: 4.5, opacity: .95, dashArray: '8 8' }).addTo(homeLayerGroup);
      }
    }

    const drvIcon = L.divIcon({ className: '', html: puckHtml, iconSize: [38, 38], iconAnchor: [19, 19] });
    L.marker(DRV_COORDS, { icon: drvIcon }).addTo(homeLayerGroup);
  };

  renderHomeOverlays();
  homeMap.on('moveend zoomend', () => {
    renderHomeOverlays();
  });

  if (S.amapKey) {
    loadAmapSdk(S.amapKey, S.amapSecurityJsCode).then(AMap => {
      if (!AMap || !homeMap) return;
      const amapHost = document.createElement('div');
      amapHost.id = 'amap-home-canvas';
      amapHost.style.cssText = 'position:absolute;inset:0;z-index:1;pointer-events:none;opacity:0.94';
      const wrap = homeMap.getContainer();
      if (wrap && !wrap.querySelector('#amap-home-canvas')) {
        wrap.appendChild(amapHost);
        const amapInst = new AMap.Map(amapHost, {
          center: [DRV_COORDS[1], DRV_COORDS[0]],
          zoom: 15,
          mapStyle: isDarkEffective() ? 'amap://styles/dark' : 'amap://styles/normal',
          viewMode: '3D'
        });
        homeMap.on('move', () => {
          const c = homeMap.getCenter();
          amapInst.setCenter([c.lng, c.lat]);
          amapInst.setZoom(homeMap.getZoom());
        });
      }
    }).catch(() => {});
  }

  setTimeout(() => { if (homeMap) homeMap.invalidateSize(); }, 50);
}

export function initNavLeaflet(coords, stops, puckHtml, driverCoord = null) {
  const el = document.querySelector('#leaflet-nav');
  if (!el) return;
  if (navMap) {
    try { navMap.remove(); } catch (_) {}
    navMap = null;
  }
  if (S.amapKey) {
    mountNavAmapEngine(el, coords, stops, driverCoord, puckHtml).then(ok => {
      if (ok) return;
      mountFallbackNavLeaflet(el, coords, stops, driverCoord, puckHtml);
    });
    return;
  }
  mountFallbackNavLeaflet(el, coords, stops, driverCoord, puckHtml);
}

function mountFallbackNavLeaflet(el, coords, stops, driverCoord, puckHtml) {
  const startCoord = driverCoord || coords[0] || DRV_COORDS;
  navMap = L.map(el, {
    center: startCoord,
    zoom: 16,
    zoomSnap: 0.25,
    zoomDelta: 0.5,
    zoomControl: false,
    attributionControl: false
  });
  addCleanTileLayer(navMap);
  navLayerGroup = L.layerGroup().addTo(navMap);

  if (coords.length > 1) {
    L.polyline(coords, { color: '#FFFFFF', weight: 9.5, opacity: .94, lineJoin: 'round', lineCap: 'round' }).addTo(navLayerGroup);
    L.polyline(coords, { color: '#0A84FF', weight: 6, opacity: .98, lineJoin: 'round', lineCap: 'round' }).addTo(navLayerGroup);
  }
  stops.forEach((st, idx) => {
    const isPickup = st.type === 'pickup';
    const pinHtml = `<div class="pin-3d" style="background:${isPickup ? '#30D158' : '#FF3B30'}"><span>${isPickup ? 'J' : `T${idx + 1}`}</span></div>`;
    L.marker(st.coord, { icon: L.divIcon({ className: '', html: pinHtml, iconSize: [30, 30], iconAnchor: [15, 30] }) }).addTo(navLayerGroup);
  });
  const drvIcon = L.divIcon({ className: '', html: puckHtml, iconSize: [38, 38], iconAnchor: [19, 19] });
  navDriverMarker = L.marker(startCoord, { icon: drvIcon }).addTo(navLayerGroup);
  navMap.setView(startCoord, 16, { animate: false });
  setTimeout(() => { if (navMap) navMap.invalidateSize(); }, 50);
}

export async function fitNavMap(prog = 0, lockDriver3D = true, puckHtml = '', onPinClick = null) {
  if (!navMap || !navLayerGroup || !S.order) return [];
  const o = S.order;
  const startCoord = o.driverPos || DRV_COORDS;
  let activeLegStops = [startCoord];
  let upcomingStops = [];
  let targetCoordForGeofence = null;

  if (o.isMulti && Array.isArray(o.waypoints)) {
    const curWp = o.waypoints[o.wpIdx];
    targetCoordForGeofence = curWp.coord;
    activeLegStops = [startCoord, curWp.coord];
    upcomingStops = o.waypoints.slice(o.wpIdx).map(w => w.coord);
  } else {
    const isPickup = o.status === 'to_pickup' || o.status === 'at_pickup';
    targetCoordForGeofence = isPickup ? o.pCoord : o.dCoord;
    activeLegStops = isPickup ? [startCoord, o.pCoord] : [o.pCoord, o.dCoord];
    upcomingStops = isPickup ? [o.pCoord, o.dCoord] : [o.dCoord];
  }

  const [activeRouted, upcomingRouted] = await Promise.all([
    fetchRoadPolyline(activeLegStops, S.offRoute),
    upcomingStops.length >= 2 ? fetchRoadPolyline(upcomingStops, false) : Promise.resolve({ coords: [] })
  ]);
  if (!navMap || !navLayerGroup || !S.order) return [];
  activeLegCoords = activeRouted.coords;
  navLayerGroup.clearLayers();
  navDriverMarker = null;

  if (targetCoordForGeofence) {
    L.circle(targetCoordForGeofence, {
      radius: 50,
      color: '#28CD41',
      weight: 1.5,
      fillColor: '#28CD41',
      fillOpacity: 0.14
    }).addTo(navLayerGroup);
  }

  if (activeRouted.steps && activeRouted.steps.length) {
    const sIdx = Math.min(activeRouted.steps.length - 1, Math.floor(prog * activeRouted.steps.length));
    S.navInstruction = activeRouted.steps[sIdx];
    const bannerEl = document.querySelector('#nav-inst-text');
    if (bannerEl) bannerEl.textContent = S.navInstruction;
  }

  if (upcomingRouted.coords && upcomingRouted.coords.length > 1) {
    L.polyline(upcomingRouted.coords, { color: '#0A84FF', weight: 5, opacity: .32, dashArray: '7 9', lineCap: 'round', lineJoin: 'round' }).addTo(navLayerGroup);
  }
  L.polyline(activeLegCoords, { color: '#FFFFFF', weight: 10, opacity: .94, lineCap: 'round', lineJoin: 'round' }).addTo(navLayerGroup);
  L.polyline(activeLegCoords, { color: S.offRoute ? '#FF9F0A' : '#0A84FF', weight: 6, opacity: .98, lineCap: 'round', lineJoin: 'round' }).addTo(navLayerGroup);

  if (o.isMulti && Array.isArray(o.waypoints)) {
    o.waypoints.forEach((wp, idx) => {
      const isDone = idx < o.wpIdx;
      const isCur = idx === o.wpIdx;
      const bg = isDone ? '#8E8E93' : (wp.type === 'pickup' ? '#28CD41' : '#FF3B30');
      const ring = isCur ? 'box-shadow:0 0 0 4px #FFD60A, 0 4px 12px rgba(0,0,0,.45);' : '';
      const pIcon = L.divIcon({
        className: '',
        html: `<div class="pin-3d" style="background:${bg};${ring}"><span>${wp.pointNum}</span></div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 30]
      });
      const mk = L.marker(wp.coord, { icon: pIcon }).addTo(navLayerGroup);
      if (onPinClick) mk.on('click', () => onPinClick(wp));
    });
  } else {
    const isPickup = o.status === 'to_pickup' || o.status === 'at_pickup';
    const targetPin = isPickup ? o.pCoord : o.dCoord;
    const pIcon = L.divIcon({
      className: '',
      html: `<div class="pin-3d" style="background:${isPickup ? '#28CD41' : '#FF3B30'}"><span>${isPickup ? '1' : '2'}</span></div>`,
      iconSize: [30, 30],
      iconAnchor: [15, 30]
    });
    L.marker(targetPin, { icon: pIcon }).addTo(navLayerGroup);
  }

  const sampled = samplePolylineByDistance(activeLegCoords, Math.max(0, Math.min(1, prog)));
  S.navBearing = sampled.bearing;
  if (S.order) S.order.driverPos = [...sampled.coord];
  const drvIcon = L.divIcon({ className: '', html: puckHtml, iconSize: [38, 38], iconAnchor: [19, 19] });
  navDriverMarker = L.marker(sampled.coord, { icon: drvIcon }).addTo(navLayerGroup);

  if (lockDriver3D) {
    navMap.setView(sampled.coord, S.is3DNav ? 16.35 : 15.5, { animate: false });
    apply3DHeadingCamera(sampled.bearing, false);
  } else {
    navMap.fitBounds(L.latLngBounds(activeLegCoords), { padding: [85, 85], animate: true, duration: 0.4 });
    apply3DHeadingCamera(0, false);
  }
  return activeLegCoords;
}

export function updateNavDriverStep(prog) {
  if (!activeLegCoords.length || !navMap || !navDriverMarker) return;
  const sampled = samplePolylineByDistance(activeLegCoords, prog);
  S.navBearing = sampled.bearing;
  if (S.order) S.order.driverPos = [...sampled.coord];
  navDriverMarker.setLatLng(sampled.coord);
  navMap.setView(sampled.coord, S.is3DNav ? 16.35 : 15.5, { animate: false });
  apply3DHeadingCamera(sampled.bearing, true);
}

export function syncLiveDriverMarkerOnNav(coord, bearingDeg = 0) {
  if (navAmapInst && navAmapDriverMarker && typeof window !== 'undefined' && window.AMap) {
    const ll = toAmapLngLat(window.AMap, coord);
    if (ll) {
      navAmapDriverMarker.setPosition(ll);
      const dom = navAmapDriverMarker.getContentDom?.();
      const arrow = dom?.querySelector?.('.puck-arrow');
      if (arrow) arrow.style.transform = `rotate(${bearingDeg}deg)`;
      navAmapInst.setCenter(ll);
    }
    return;
  }
  if (!navDriverMarker) return;
  navDriverMarker.setLatLng(coord);
  const el = navDriverMarker.getElement();
  if (el) {
    const arrow = el.querySelector('.puck-arrow');
    if (arrow) arrow.style.transform = `rotate(${bearingDeg}deg)`;
  }
  if (navMap) {
    navMap.setView(coord, navMap.getZoom(), { animate: false });
  }
}

export function getActiveLegCoords() { return activeLegCoords; }
export function getHomeMap() { return homeMap; }
export function getNavMap() { return navMap; }
