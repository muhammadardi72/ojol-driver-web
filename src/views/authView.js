import { S } from '../state/store.js';
import { FIREBASE_CONFIG } from '../config/firebase.js';
import { logo, googleSvg, ic } from './icons.js';

function docUploadBox(key, label, dataUrl) {
  return `
    <div class="kyc-doc-box ${dataUrl ? 'has-img' : ''}">
      <div class="between-h" style="gap:6px">
        <span class="sm"><b>${label}</b></span>
        <span class="chip ${dataUrl ? 'ok' : 'sun'}" style="font-size:10px;padding:2px 7px">${dataUrl ? 'Terupload ✓' : 'Wajib Foto'}</span>
      </div>
      ${dataUrl ? `
        <div class="kyc-thumb-wrap">
          <img src="${dataUrl}" alt="${label}" />
          <button type="button" class="kyc-clear-btn" data-act="clear-kyc-photo" data-v="${key}">Hapus</button>
        </div>
      ` : `
        <label class="kyc-pick-btn">
          ${ic('camera', 14)}
          <span>Pilih / Foto ${label}</span>
          <input type="file" accept="image/*" capture="environment" data-kyc-file="${key}" style="display:none" />
        </label>
      `}
    </div>
  `;
}

export function renderAuthView() {
  const kp = S.kycProfile || {};
  return `
  <div class="auth-wrap">
    <div style="text-align:center">
      <div style="display:inline-flex">${logo(34)}</div>
      <div style="font-weight:800;font-size:17px;margin-top:6px">Portal Mitra Pengemudi</div>
      <div class="sm muted">Akun baru otomatis mulai dari <b>Rp 0</b> & title <b>Anggota</b> · Firebase: <b>${FIREBASE_CONFIG.projectId}</b></div>
    </div>

    <div class="card">
      <button class="btn google" data-act="google-auth" style="margin-bottom:10px">
        ${googleSvg()}
        <span>${S.authTab === 'login' ? 'Masuk dengan Google' : 'Daftar dengan Google'}</span>
      </button>

      <div class="divider">atau pakai email & kata sandi</div>

      <div class="auth-tabs" style="margin-top:8px">
        <button class="auth-tab ${S.authTab === 'login' ? 'on' : ''}" data-act="auth-tab" data-v="login">Masuk (Login)</button>
        <button class="auth-tab ${S.authTab === 'register' ? 'on' : ''}" data-act="auth-tab" data-v="register">Daftar Mitra Baru</button>
      </div>

      <div style="margin-top:11px">
        ${S.authTab === 'register' ? `
          <div class="field"><label>Nama Sesuai KTP</label><input class="inp" id="auth-nama-ktp" type="text" placeholder="Nama lengkap sesuai KTP" value="${kp.namaKtp || ''}"></div>
          <div class="row" style="gap:7px">
            <div class="field grow"><label>Nama Sesuai SIM</label><input class="inp" id="auth-nama-sim" type="text" placeholder="Nama sesuai SIM C" value="${kp.namaSim || ''}"></div>
            <div class="field grow"><label>Nama Sesuai STNK</label><input class="inp" id="auth-nama-stnk" type="text" placeholder="Nama sesuai STNK" value="${kp.namaStnk || ''}"></div>
          </div>
          <div class="row" style="gap:7px">
            <div class="field grow"><label>Nomor HP / WA</label><input class="inp" id="auth-phone" type="tel" placeholder="0812xxxx" value="${S.phone || ''}"></div>
            <div class="field grow"><label>Plat Nomor</label><input class="inp" id="auth-plate" type="text" placeholder="Contoh: B 3797 ESK" value="${S.plate || ''}"></div>
          </div>
          <div class="field">
            <label>Jenis Motor</label>
            <input class="inp" id="auth-motor" type="text" placeholder="Contoh: Honda Supra X 125 FI / Vario 125 / NMAX" value="${S.motorType || ''}">
          </div>

          <div class="kyc-grid-3">
            ${docUploadBox('fotoSimUrl', 'Foto SIM', kp.fotoSimUrl)}
            ${docUploadBox('fotoKtpUrl', 'Foto KTP', kp.fotoKtpUrl)}
            ${docUploadBox('fotoStnkUrl', 'Foto STNK', kp.fotoStnkUrl)}
          </div>
        ` : ''}
        
          <div class="card" style="padding:10px;margin-bottom:10px;background:rgba(10,132,255,0.05)">
            <div class="between-h" style="margin-bottom:6px">
              <span class="sm"><b>Tujuan Pencairan Dana Awal (Konsisten)</b></span>
              <span class="chip blue" style="font-size:10px">Wajib 1 Tujuan</span>
            </div>
            <div class="field" style="margin-bottom:8px">
              <label>Jenis Tujuan Pencairan</label>
              <select class="inp" id="auth-payout-type">
                <option value="EWALLET" selected>E-Wallet (Utama: DANA)</option>
                <option value="BANK">Rekening Bank (Bank Besar & Bank Daerah / BPD)</option>
              </select>
            </div>
            <div class="field" style="margin-bottom:8px">
              <label>Pilih E-Wallet atau Bank (Termasuk Bank Daerah)</label>
              <select class="inp" id="auth-payout-provider">
                <optgroup label="E-Wallet (Rekomendasi: DANA)">
                  <option value="DANA" selected>DANA</option>
                  <option value="OVO">OVO</option>
                  <option value="GoPay">GoPay</option>
                </optgroup>
                <optgroup label="Bank Nasional / ATM">
                  <option value="BCA">BCA</option>
                  <option value="BRI">BRI</option>
                  <option value="Mandiri">Mandiri</option>
                  <option value="BNI">BNI</option>
                  <option value="BSI">BSI</option>
                  <option value="CIMB Niaga">CIMB Niaga</option>
                </optgroup>
                <optgroup label="Bank Daerah (BPD)">
                  <option value="Bank DKI">Bank DKI</option>
                  <option value="Bank BJB (Jabar Banten)">Bank BJB (Jabar Banten)</option>
                  <option value="Bank Jateng">Bank Jateng</option>
                  <option value="Bank Jatim">Bank Jatim</option>
                  <option value="Bank BPD DIY">Bank BPD DIY</option>
                  <option value="Bank Sumut">Bank Sumut</option>
                  <option value="Bank Nagari (Sumbar)">Bank Nagari (Sumbar)</option>
                  <option value="Bank Riau Kepri Syariah">Bank Riau Kepri Syariah</option>
                  <option value="Bank Sumsel Babel">Bank Sumsel Babel</option>
                  <option value="Bank Lampung">Bank Lampung</option>
                  <option value="Bank Kalsel">Bank Kalsel</option>
                  <option value="Bank Kaltimtara">Bank Kaltimtara</option>
                  <option value="Bank Kalbar">Bank Kalbar</option>
                  <option value="Bank Kalteng">Bank Kalteng</option>
                  <option value="Bank Sulselbar">Bank Sulselbar</option>
                  <option value="Bank SulutGo">Bank SulutGo</option>
                  <option value="Bank NTB Syariah">Bank NTB Syariah</option>
                  <option value="Bank BPD Bali">Bank BPD Bali</option>
                  <option value="Bank Papua">Bank Papua</option>
                </optgroup>
              </select>
            </div>
            <div class="field" style="margin-bottom:0">
              <label>Nomor HP E-Wallet (jika DANA/OVO/GoPay) atau Nomor Rekening Bank</label>
              <input class="inp" id="auth-payout-account" type="text" placeholder="Contoh: 0812xxxxxxxx (DANA) atau no. rekening bank">
            </div>
          </div>

        <div class="field"><label>Email Mitra</label><input class="inp" id="auth-email" type="email" placeholder="mitra@ojol.id" value="${S.email || ''}"></div>
        <div class="field"><label>Kata Sandi</label><input class="inp" id="auth-pass" type="password" placeholder="Minimal 6 karakter" value=""></div>

        <button class="btn" data-act="submit-auth">
          ${S.authTab === 'login' ? 'Masuk ke Akun Mitra' : 'Daftar Akun (Mulai Anggota · Rp 0)'}
        </button>
      </div>
    </div>
  </div>`;
}
