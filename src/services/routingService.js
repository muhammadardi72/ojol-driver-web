import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { D } from '../state/store.js';

let radarMap = null;
let radarLayer = null;
let activeMap = null;
let activeLayer = null;

function haversineKm(a, b) {
  const R = 6371;
  const toRad = d => (d * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const x =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

export async function fetchOsrmRoadRoute(a, b) {
  const distKm = Math.max(0.8, haversineKm(a, b) * 1.25);
  const fallback = {
    coords: [a, [(a[0] + b[0]) / 2 + 0.0008, (a[1] + b[1]) / 2 - 0.0007], b],
    km: Number(distKm.toFixed(1)),
    min: Math.max(3, Math.round(distKm * 2.5))
  };
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 2200);
    const res = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${a[1]},${a[0]};${b[1]},${b[0]}?overview=full&geometries=geojson`,
      { signal: ctrl.signal }
    );
    clearTimeout(t);
    const json = await res.json();
    if (json && Array.isArray(json.routes) && json.routes.length) {
      const r = json.routes[0];
      return {
        coords: r.geometry.coordinates.map(([lon, lat]) => [lat, lon]),
        km: Math.max(0.5, Number((r.distance / 1000).toFixed(1))),
        min: Math.max(2, Math.round(r.duration / 60))
      };
    }
  } catch (_) {}
  return fallback;
}

function addCleanStreetTiles(map) {
  // ArcGIS World Street Map (no 403 block, no API key watermark, crisp road tiles)
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
    maxNativeZoom: 16,
    maxZoom: 19
  }).addTo(map);
}

export function renderRadarMap() {
  const el = document.querySelector('#leaflet-radar');
  if (!el) return;
  if (radarMap) {
    try { radarMap.remove(); } catch (_) {}
    radarMap = null;
  }
  radarMap = L.map(el, { center: D.coord, zoom: 14, zoomControl: false, attributionControl: false });
  addCleanStreetTiles(radarMap);
  radarLayer = L.layerGroup().addTo(radarMap);

  const drvIcon = L.divIcon({
    className: '',
    html: `<div class="drv-pos-pin ${D.headingUp ? 'heading' : ''}">▲</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17]
  });
  L.marker(D.coord, { icon: drvIcon }).addTo(radarLayer);

  if (D.tujuanSayaActive && Array.isArray(D.tujuanSayaCoord)) {
    const destIcon = L.divIcon({
      className: '',
      html: `<div class="stop-pin" style="background:#0A84FF">T</div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14]
    });
    L.marker(D.tujuanSayaCoord, { icon: destIcon }).addTo(radarLayer);
  }

  // Incoming order pickup markers & hazard markers
  D.incomingOrders.slice(0, 6).forEach((o, idx) => {
    const c = o.pickupCoord || o.pCoord;
    if (!Array.isArray(c)) return;
    const pin = L.divIcon({
      className: '',
      html: `<div class="order-radar-pin">${idx + 1}</div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14]
    });
    L.marker(c, { icon: pin }).addTo(radarLayer);
  });

  const hazardCoord = [D.coord[0] + 0.0024, D.coord[1] + 0.0018];
  const hazIcon = L.divIcon({
    className: '',
    html: `<div class="hazard-pin">!</div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11]
  });
  L.marker(hazardCoord, { icon: hazIcon }).addTo(radarLayer);

  setTimeout(() => { if (radarMap) radarMap.invalidateSize(); }, 50);
}

export async function renderActiveRouteMap(order, targetCoord) {
  const el = document.querySelector('#leaflet-active');
  if (!el || !order) return;
  if (activeMap) {
    try { activeMap.remove(); } catch (_) {}
    activeMap = null;
  }
  activeMap = L.map(el, { center: D.coord, zoom: 14, zoomControl: false, attributionControl: false });
  addCleanStreetTiles(activeMap);
  activeLayer = L.layerGroup().addTo(activeMap);

  const dest = targetCoord || (order.isMulti && order.waypoints?.length ? order.waypoints[0].coord : (order.dCoord || order.pCoord));
  const route = await fetchOsrmRoadRoute(D.coord, dest);

  if (!activeMap || !activeLayer) return;
  L.polyline(route.coords, { color: '#FFFFFF', weight: 8, opacity: .88 }).addTo(activeLayer);
  L.polyline(route.coords, { color: '#10B981', weight: 4.5, opacity: .98 }).addTo(activeLayer);

  const drvIcon = L.divIcon({
    className: '',
    html: `<div class="drv-pos-pin ${D.headingUp ? 'heading' : ''}">▲</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17]
  });
  L.marker(D.coord, { icon: drvIcon }).addTo(activeLayer);

  const stopIcon = L.divIcon({
    className: '',
    html: `<div class="stop-pin" style="background:#FF9F0A">●</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14]
  });
  L.marker(dest, { icon: stopIcon }).addTo(activeLayer);

  activeMap.fitBounds(L.latLngBounds([D.coord, dest]), { padding: [55, 55] });
  setTimeout(() => { if (activeMap) activeMap.invalidateSize(); }, 50);
}
