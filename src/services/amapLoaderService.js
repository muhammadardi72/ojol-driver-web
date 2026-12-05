let amapLoadPromise = null;
let loadedKey = '';

export function toAmapLngLat(AMap, coord) {
  if (!AMap || !Array.isArray(coord) || coord.length < 2) return null;
  return new AMap.LngLat(Number(coord[1]), Number(coord[0]));
}

export function loadAmapSdk(apiKey, securityJsCode = '') {
  const key = (apiKey || '').trim();
  if (!key) return Promise.resolve(null);
  if (typeof window !== 'undefined' && window.AMap && loadedKey === key) {
    return Promise.resolve(window.AMap);
  }
  if (amapLoadPromise && loadedKey === key) {
    return amapLoadPromise;
  }

  loadedKey = key;
  window._AMapSecurityConfig = {
    securityJsCode: (securityJsCode || '').trim()
  };

  amapLoadPromise = new Promise((resolve, reject) => {
    const existing = document.getElementById('amap-jsapi-script');
    if (existing) existing.remove();

    const script = document.createElement('script');
    script.id = 'amap-jsapi-script';
    script.async = true;
    script.defer = true;
    script.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(key)}&plugin=AMap.Driving,AMap.HeatMap,AMap.Scale,AMap.ToolBar`;
    script.onload = () => {
      if (window.AMap) resolve(window.AMap);
      else reject(new Error('AMap SDK dimuat tetapi objek AMap tidak tersedia'));
    };
    script.onerror = () => {
      amapLoadPromise = null;
      reject(new Error('Gagal memuat AMap JS API. Periksa API Key atau izin domain/overseas.'));
    };
    document.head.appendChild(script);
  });

  return amapLoadPromise;
}
