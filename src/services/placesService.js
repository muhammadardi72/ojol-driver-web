import { DEST_PRESETS } from '../state/store.js';

export async function searchJabodetabekPlaces(query) {
  const q = (query || '').trim();
  if (q.length < 3) return { error: 'Ketik minimal 3 huruf lokasi', items: [] };
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(q)}&countrycodes=id&viewbox=106.55,-6.10,107.22,-6.72&bounded=1&limit=4`,
      { headers: { 'Accept-Language': 'id' }, signal: controller.signal }
    );
    clearTimeout(timer);
    const list = await res.json();
    const items = Array.isArray(list) && list.length
      ? list.map(it => ({
          name: (it.name || it.display_name.split(',')[0]).trim(),
          addr: it.display_name,
          coord: [parseFloat(it.lat), parseFloat(it.lon)]
        }))
      : DEST_PRESETS;
    return { error: null, items };
  } catch (_) {
    return { error: null, items: DEST_PRESETS };
  }
}
