import { S, DRV_COORDS, setDriverCoords } from '../state/store.js';

let watchId = null;
let wakeLockSentinel = null;
let lastSyncTs = 0;

export function distanceMeters(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b)) return 9999;
  const R = 6371000;
  const toRad = d => (d * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const x =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

export function getActiveTargetCoord(order) {
  if (!order) return null;
  if (order.isMulti && Array.isArray(order.waypoints)) {
    const wp = order.waypoints[order.wpIdx] || order.waypoints[order.waypoints.length - 1];
    return wp ? wp.coord : null;
  }
  const isPickup = order.status === 'to_pickup' || order.status === 'at_pickup';
  return isPickup ? order.pCoord : order.dCoord;
}

export function getGeofenceInfo(order) {
  const target = getActiveTargetCoord(order);
  if (!target) return { meters: null, inside: true, radiusM: 50 };
  const currentPos = (order && Array.isArray(order.driverPos)) ? order.driverPos : DRV_COORDS;
  const meters = Math.round(distanceMeters(currentPos, target));
  return { meters, inside: meters <= 50, radiusM: 50 };
}

export function startLiveGPSWatch({ onPosition, onSyncPresence }) {
  stopLiveGPSWatch();
  if (!navigator.geolocation) {
    S.gpsLiveActive = false;
    return;
  }

  watchId = navigator.geolocation.watchPosition(
    pos => {
      const nextCoord = [pos.coords.latitude, pos.coords.longitude];
      setDriverCoords(nextCoord);
      S.gpsLiveActive = true;
      S.gpsAccuracyM = Math.round(pos.coords.accuracy || 10);
      S.gpsStreet = `GPS Live (±${S.gpsAccuracyM}m) · ${nextCoord[0].toFixed(4)}, ${nextCoord[1].toFixed(4)}`;

      if (typeof pos.coords.speed === 'number' && !Number.isNaN(pos.coords.speed) && pos.coords.speed >= 0) {
        S.gpsSpeedKmh = Math.round(pos.coords.speed * 3.6);
      }
      if (typeof pos.coords.heading === 'number' && !Number.isNaN(pos.coords.heading) && pos.coords.heading >= 0) {
        S.navBearing = pos.coords.heading;
      }
      if (S.order && S.order.status !== 'done') {
        S.order.driverPos = [...nextCoord];
      }
      if (onPosition) onPosition(nextCoord);

      const now = Date.now();
      if (onSyncPresence && now - lastSyncTs > 4000) {
        lastSyncTs = now;
        onSyncPresence();
      }
    },
    () => {
      S.gpsLiveActive = false;
    },
    {
      enableHighAccuracy: true,
      maximumAge: 2500,
      timeout: 7000
    }
  );
}

export function stopLiveGPSWatch() {
  if (watchId !== null && navigator.geolocation) {
    try { navigator.geolocation.clearWatch(watchId); } catch (_) {}
  }
  watchId = null;
  S.gpsLiveActive = false;
}

export async function syncWakeLock() {
  if (!S.keepScreenOn || !S.authed) {
    await releaseWakeLock();
    return;
  }
  if (!('wakeLock' in navigator)) {
    S.wakeLockActive = false;
    return;
  }
  try {
    if (!wakeLockSentinel) {
      wakeLockSentinel = await navigator.wakeLock.request('screen');
      wakeLockSentinel.addEventListener('release', () => {
        S.wakeLockActive = false;
        wakeLockSentinel = null;
      });
    }
    S.wakeLockActive = true;
  } catch (_) {
    S.wakeLockActive = false;
  }
}

export async function releaseWakeLock() {
  if (wakeLockSentinel) {
    try { await wakeLockSentinel.release(); } catch (_) {}
    wakeLockSentinel = null;
  }
  S.wakeLockActive = false;
}
