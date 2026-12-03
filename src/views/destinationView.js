import { S, DEST_PRESETS } from '../state/store.js';
import { hdr, ic } from './icons.js';

export function renderDestinationView() {
  return hdr('Tujuan Saya & Rute Searah') + `
  <div class="body pad">
    <div class="card">
      <h2>Cari Lokasi Jabodetabek</h2>
      <div class="row" style="gap:7px">
        <input class="inp grow" id="dest-query" type="text" placeholder="Cari Jagakarsa, Depok, Bogor, Bekasi...">
        <button class="btn sm" data-act="search-jabodetabek" ${S.destSearching ? 'disabled' : ''}>${S.destSearching ? 'Cari...' : 'Cari'}</button>
      </div>
      ${S.destSearchResults.length ? `
        <div class="search-res-list">
          ${S.destSearchResults.map((it, i) => `
            <div class="search-res-item">
              <b>${it.name}</b>
              <div class="sm muted">${it.addr}</div>
              <div class="row" style="gap:6px;margin-top:6px">
                <button class="btn sm" data-act="apply-search-dest" data-v="${i}">Set Tujuan Searah</button>
              </div>
            </div>
          `).join('')}
        </div>
      ` : ''}
      ${S.destination ? `
        <div class="hero-stop-card" style="margin-top:9px">
          <div class="between-h"><b>Aktif: ${S.destination.name}</b><button class="btn sm danger" data-act="clear-dest">Matikan</button></div>
          <span class="sm muted">${S.destination.addr}</span>
        </div>
      ` : ''}
    </div>
    <div class="card">
      <h2>Tujuan Cepat Tersimpan</h2>
      ${DEST_PRESETS.map((d, i) => `
        <button class="li" data-act="pick-preset-dest" data-v="${i}">
          <span class="ico">${ic('pin', 17)}</span>
          <span class="t"><b>${d.name}</b><span>${d.addr}</span></span>
          <span class="chip blue">Pilih</span>
        </button>
      `).join('')}
    </div>
  </div>`;
}
