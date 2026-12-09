import { DEST_PRESETS } from '../state/store.js';

const JABODETABEK_DIRECTORY = [
  ...DEST_PRESETS,
  { name: 'Stasiun Universitas Indonesia (UI)', addr: 'Pondok Cina, Beji, Kota Depok', coord: [-6.3606, 106.8317] },
  { name: 'Terminal Jatijajar Depok', addr: 'Jl. Raya Bogor Km. 37, Tapos, Kota Depok', coord: [-6.4152, 106.8689] },
  { name: 'Margo City & Detos', addr: 'Jl. Margonda Raya No. 358, Beji, Kota Depok', coord: [-6.3728, 106.8327] },
  { name: 'Stasiun Lenteng Agung', addr: 'Jl. Raya Lenteng Agung, Jagakarsa, Jakarta Selatan', coord: [-6.3340, 106.8318] },
  { name: 'Terminal Blok M & MRT', addr: 'Melawai, Kebayoran Baru, Jakarta Selatan', coord: [-6.2442, 106.8006] },
  { name: 'Stasiun Sudirman / Dukuh Atas', addr: 'Jl. Kendal, Menteng, Jakarta Pusat', coord: [-6.2024, 106.8232] },
  { name: 'Stasiun Bogor & Kebun Raya', addr: 'Jl. Nyi Raja Permas, Bogor Tengah, Kota Bogor', coord: [-6.5950, 106.7905] },
  { name: 'Cibinong City Mall (CCM)', addr: 'Jl. Tegar Beriman No. 1, Cibinong, Kab. Bogor', coord: [-6.4816, 106.8540] },
  { name: 'Summarecon Mall Bekasi', addr: 'Jl. Bulevar Ahmad Yani, Bekasi Utara, Kota Bekasi', coord: [-6.2261, 107.0011] },
  { name: 'Kawasan Industri Jababeka Cikarang', addr: 'Cikarang Utara, Kab. Bekasi', coord: [-6.2865, 107.1705] },
  { name: 'BSD City / AEON Mall', addr: 'Pagedangan, Tangerang Selatan', coord: [-6.3045, 106.6438] },
  { name: 'Stasiun Tanah Abang', addr: 'Kampung Bali, Tanah Abang, Jakarta Pusat', coord: [-6.1856, 106.8108] }
];

export async function searchJabodetabekPlaces(query) {
  const q = (query || '').trim().toLowerCase();
  if (q.length < 2) return { error: 'Ketik minimal 2 huruf lokasi', items: [] };
  const matches = JABODETABEK_DIRECTORY.filter(
    it => it.name.toLowerCase().includes(q) || it.addr.toLowerCase().includes(q)
  );
  return {
    error: null,
    items: matches.length ? matches : JABODETABEK_DIRECTORY.slice(0, 5)
  };
}
