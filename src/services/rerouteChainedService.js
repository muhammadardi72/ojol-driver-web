import { S, DRV_COORDS } from '../state/store.js';
import { playRingtonePreview } from './audio.js';

let chainedQueue = [];
let geofenceAlertedPointKey = null;

export function distanceToPolylineMeters(point, coords) {
  if (!Array.isArray(point) || !Array.isArray(coords) || coords.length === 0) return 0;
  const R = 6371000;
  const toRad = d => (d * Math.PI) / 180;
  const latScale = Math.cos(toRad(point[0]));

  const distSegMeters = (a, b) => {
    const ax = a[1] * latScale;
    const ay = a[0];
    const bx = b[1] * latScale;
    const by = b[0];
    const px = point[1] * latScale;
    const py = point[0];

    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    let t = lenSq > 0 ? ((px - ax) * dx + (py - ay) * dy) / lenSq : 0;
    t = Math.max(0, Math.min(1, t));

    const projLat = ay + t * dy;
    const projLon = (ax + t * dx) / Math.max(0.0001, latScale);

    const dLat = toRad(projLat - point[0]);
    const dLon = toRad(projLon - point[1]);
    const x =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(point[0])) * Math.cos(toRad(projLat)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  };

  if (coords.length === 1) {
    const dLat = toRad(coords[0][0] - point[0]);
    const dLon = toRad(coords[0][1] - point[1]);
    const x =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(point[0])) * Math.cos(toRad(coords[0][0])) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  }

  let minD = Infinity;
  for (let i = 0; i < coords.length - 1; i++) {
    const d = distSegMeters(coords[i], coords[i + 1]);
    if (d < minD) minD = d;
  }
  return minD;
}

export function evaluateAutoOffRoute(currentCoord, activeCoords, onTriggerReroute) {
  if (!S.order || S.order.status === 'done') return false;
  if (!Array.isArray(currentCoord) || !Array.isArray(activeCoords) || activeCoords.length < 2) return false;
  const devMeters = distanceToPolylineMeters(currentCoord, activeCoords);
  if (devMeters > 65 && !S.offRoute) {
    S.offRoute = true;
    S.navInstruction = `Menyimpang ${Math.round(devMeters)}m · Menghitung ulang jalur...`;
    if (onTriggerReroute) onTriggerReroute(Math.round(devMeters));
    return true;
  }
  return false;
}

export function triggerGeofenceEnterAlert(order, geofenceInfo, onAlert) {
  if (!order || !geofenceInfo || !geofenceInfo.inside) return;
  const pointKey = order.isMulti
    ? `${order.id}-wp-${order.wpIdx}-${order.wpPhase}`
    : `${order.id}-${order.status}`;
  if (geofenceAlertedPointKey === pointKey) return;
  geofenceAlertedPointKey = pointKey;

  playRingtonePreview(S.ringtone);
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try { navigator.vibrate([120, 60, 120]); } catch (_) {}
  }
  if (onAlert) onAlert(geofenceInfo.meters);
}

export function resetGeofenceAlert() {
  geofenceAlertedPointKey = null;
}

export function enqueueChainedOrder(order) {
  if (!order || !order.id) return false;
  if (chainedQueue.some(item => item.id === order.id)) return false;
  if (chainedQueue.length >= 2) return false;
  chainedQueue.push(order);
  return true;
}

export function getChainedOrders() {
  return [...chainedQueue];
}

export function shiftNextChainedOrder() {
  if (!chainedQueue.length) return null;
  const next = chainedQueue.shift();
  next.driverPos = [...DRV_COORDS];
  return next;
}

export function clearChainedQueue() {
  chainedQueue = [];
}
