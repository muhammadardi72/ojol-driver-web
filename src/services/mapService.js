import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { DRV_COORDS, S } from '../state/store.js';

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

// Deterministic multi-segment street-aligned waypoint path generator (Zero external API key required)
function buildSmartStreetPath(waypointsLatLng, altDetour = false) {
  const coords = [];
  const steps = [];
  const roadNames = [
    'Jl. Raya Margonda',
    'Jl. Raya Lenteng Agung',
    'Jl. Tole Iskandar',
    'Jl. Ir. H. Juanda',
    'Jl. Raya Bogor',
    'Jl. Pajajaran',
    'Jl. Sudirman'
  ];

  for (let i = 0; i < waypointsLatLng.length - 1; i++) {
    const a = waypointsLatLng[i];
    const b = waypointsLatLng[i + 1];
    const dLat = b[0] - a[0];
    const dLon = b[1] - a[1];
    const bend = altDetour ? 0.28 : 0.14;

    // 4-point arterial road curve (L-turn / collector road simulation)
    const p1 = [a[0] + dLat * 0.32, a[1] + dLon * 0.12 + dLat * bend];
    const p2 = [a[0] + dLat * 0.68, a[1] + dLon * 0.88 - dLat * (bend * 0.6)];

    coords.push(a, p1, p2);
    const rName = roadNames[(i + Math.abs(Math.round(b[0] * 1000))) % roadNames.length];
    if (i === 0) steps.push(`Mulai bergerak mengikuti ${rName}`);
    steps.push(dLon >= 0 ? `Ambil jalur kanan menuju ${rName}` : `Belok kiri ikuti jalur utama ${rName}`);
  }
  coords.push(waypointsLatLng[waypointsLatLng.length - 1]);
  steps.push('Tiba di titik lokasi tujuan');
  return { coords, steps };
}

export async function fetchRoadPolyline(waypointsLatLng, altDetour = false) {
  if (!Array.isArray(waypointsLatLng) || waypointsLatLng.length < 2) {
    return { coords: waypointsLatLng || [], steps: ['Menuju titik tujuan'] };
  }
  const key = waypointsLatLng.map(p => `${p[0].toFixed(4)},${p[1].toFixed(4)}`).join(';') + (altDetour ? '|alt' : '');
  if (roadCache[key]) return roadCache[key];

  // Try free OSRM public geometry with tight 1.8s timeout, seamlessly falling back to built-in street-grid router
  try {
    const qs = waypointsLatLng.map(p => `${p[1]},${p[0]}`).join(';');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1800);
    const res = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${qs}?overview=full&geometries=geojson&steps=true&alternatives=${altDetour ? 'true' : 'false'}`,
      { signal: ctrl.signal }
    );
    clearTimeout(timer);
    if (res.ok) {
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
    }
  } catch (_) {}

  const smart = buildSmartStreetPath(waypointsLatLng, altDetour);
  roadCache[key] = smart;
  return smart;
}

function addCleanTileLayer(map) {
  const dark = isDarkEffective();
  const style = S.mapStyle || 'osm-clean';
  let url = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  if (style === 'esri-street') {
    url = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';
  } else if (style === 'esri-topo') {
    url = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}';
  }

  const layer = L.tileLayer(url, {
    maxZoom: 19,
    detectRetina: true,
    tileSize: 256,
    updateWhenIdle: false,
    keepBuffer: 4
  }).addTo(map);

  const pane = layer.getContainer?.();
  if (pane && dark) {
    pane.style.filter = 'invert(0.92) hue-rotate(180deg) brightness(0.92) contrast(1.06)';
  }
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

const JABODETABEK_HEAT_HUBS = [
  { c: [-6.1944, 106.8229], v: 'hot' },
  { c: [-6.2263, 106.7997], v: 'hot' },
  { c: [-6.3069, 106.8398], v: 'hot' },
  { c: [-6.3340, 106.8318], v: 'hot' },
  { c: [-6.3728, 106.8327], v: 'hot' },
  { c: [-6.3915, 106.8226], v: 'hot' },
  { c: [-6.4025, 106.7942], v: 'warm' },
  { c: [-6.4816, 106.8540], v: 'warm' },
  { c: [-6.5971, 106.8060], v: 'hot' },
  { c: [-6.2468, 107.0035], v: 'hot' },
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

    if (S.heat) {
      const b = homeMap.getBounds().pad(0.6);
      const zNow = homeMap.getZoom();
      const pxSize = Math.max(96, Math.min(280, Math.round(175 * Math.pow(1.16, zNow - 14))));
      JABODETABEK_HEAT_HUBS.filter(z => b.contains(z.c)).forEach(z => {
        const isHot = z.v === 'hot';
        const grad = isHot
          ? 'radial-gradient(circle, rgba(239,68,68,0.62) 0%, rgba(249,115,22,0.42) 38%, rgba(250,204,21,0.18) 65%, rgba(250,204,21,0) 100%)'
          : 'radial-gradient(circle, rgba(249,115,22,0.46) 0%, rgba(250,204,21,0.28) 45%, rgba(16,185,129,0.12) 72%, rgba(16,185,129,0) 100%)';
        const heatIcon = L.divIcon({
          className: 'heat-blend-blob',
          html: `<div style="width:${pxSize}px;height:${pxSize}px;border-radius:50%;background:${grad};filter:blur(14px);transform:translate(-50%,-50%);"></div>`,
          iconSize: [0, 0],
          iconAnchor: [0, 0]
        });
        L.marker(z.c, { icon: heatIcon, interactive: false, zIndexOffset: -200 }).addTo(homeLayerGroup);
      });
    }

    if (S.destination && Array.isArray(S.destination.coord)) {
      const destPin = L.divIcon({
        className: '',
        html: `<div class="pin-3d" style="background:#0284C7"><span>T</span></div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 30]
      });
      L.marker(S.destination.coord, { icon: destPin }).addTo(homeLayerGroup);
      const routed = await fetchRoadPolyline([DRV_COORDS, S.destination.coord], false);
      if (homeLayerGroup && routed.coords?.length > 1) {
        L.polyline(routed.coords, { color: '#FFFFFF', weight: 8, opacity: .9 }).addTo(homeLayerGroup);
        L.polyline(routed.coords, { color: '#0284C7', weight: 4.5, opacity: .95, dashArray: '8 8' }).addTo(homeLayerGroup);
      }
    }

    const drvIcon = L.divIcon({ className: '', html: puckHtml, iconSize: [38, 38], iconAnchor: [19, 19] });
    L.marker(DRV_COORDS, { icon: drvIcon }).addTo(homeLayerGroup);
  };

  renderHomeOverlays();
  homeMap.on('moveend zoomend', () => {
    renderHomeOverlays();
  });

  setTimeout(() => { if (homeMap) homeMap.invalidateSize(); }, 50);
}

export function initNavLeaflet(puckHtml, onReadyFit = null) {
  const el = document.querySelector('#leaflet-nav');
  if (!el) return;
  if (navMap) {
    try { navMap.remove(); } catch (_) {}
    navMap = null;
  }
  const startCoord = (S.order && S.order.driverPos) ? S.order.driverPos : DRV_COORDS;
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

  const drvIcon = L.divIcon({ className: '', html: puckHtml, iconSize: [38, 38], iconAnchor: [19, 19] });
  navDriverMarker = L.marker(startCoord, { icon: drvIcon }).addTo(navLayerGroup);
  navMap.setView(startCoord, 16, { animate: false });
  setTimeout(() => {
    if (navMap) navMap.invalidateSize();
    if (onReadyFit) onReadyFit(S.simProgress || 0, true);
  }, 50);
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
      color: '#10B981',
      weight: 1.5,
      fillColor: '#10B981',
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
    L.polyline(upcomingRouted.coords, { color: '#0284C7', weight: 5, opacity: .32, dashArray: '7 9', lineCap: 'round', lineJoin: 'round' }).addTo(navLayerGroup);
  }
  L.polyline(activeLegCoords, { color: '#FFFFFF', weight: 10, opacity: .94, lineCap: 'round', lineJoin: 'round' }).addTo(navLayerGroup);
  L.polyline(activeLegCoords, { color: S.offRoute ? '#F59E0B' : '#0284C7', weight: 6, opacity: .98, lineCap: 'round', lineJoin: 'round' }).addTo(navLayerGroup);

  if (o.isMulti && Array.isArray(o.waypoints)) {
    o.waypoints.forEach((wp, idx) => {
      const isDone = idx < o.wpIdx;
      const isCur = idx === o.wpIdx;
      const bg = isDone ? '#64748B' : (wp.type === 'pickup' ? '#10B981' : '#EF4444');
      const ring = isCur ? 'box-shadow:0 0 0 4px #38BDF8, 0 4px 12px rgba(0,0,0,.45);' : '';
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
      html: `<div class="pin-3d" style="background:${isPickup ? '#10B981' : '#EF4444'}"><span>${isPickup ? '1' : '2'}</span></div>`,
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
