import { S } from '../state/store.js';
import { logo, googleSvg, ic } from './icons.js';

function docUploadBox(key, label, dataUrl) {
  return `
    <div class="kyc-doc-box ${dataUrl ? 'has-img' : ''}">
      <div class="between-h" style="gap:4px">
        <span class="sm"><b>${label}</b></span>
        <span class="chip ${dataUrl ? 'ok' : 'sun'}" style="font-size:10px;padding:2px 6px">${dataUrl ? 'OK' : 'Wajib'}</span>
      </div>
      ${dataUrl ? `
        <div class="kyc-thumb-wrap">
          <img src="${dataUrl}" alt="${label}" />
          <button type="button" class="kyc-clear-btn" data-act="clear-kyc-photo" data-v="${key}">Hapus</button>
        </div>
      ` : `
        <label class="kyc-pick-btn">
          ${ic('camera', 14)}
          <span>Foto ${label}</span>
          <input type="file" accept="image/*" capture="environment" data-kyc-file="${key}" style="display:none" />
        </label>
      `}
    </div>
  `;
}

export function renderAuthView() {
  const kp = S.kycProfile || {};
  const isReg = S.authTab === 'register';
  const step = S.authStep || 1;
  const allVerified = !!(kp.fotoKtpUrl && kp.fotoSimUrl && kp.fotoStnkUrl && kp.fotoWajahUrl);

  return `
  <div class="auth-wrap">
    <div style="text-align:center">
      <div style="display:inline-flex;justify-content:center">${logo(48)}</div>
      <div class="sm muted" style="margin-top:8px">Mulai dari <b>Rp 0</b> · Potongan <b>8%–10%</b></div>
    </div>

    <div class="card">
      <div class="auth-tabs" style="margin-bottom:12px">
        <button class="auth-tab ${!isReg ? 'on' : ''}" data-act="auth-tab" data-v="login">Masuk</button>
        <button class="auth-tab ${isReg ? 'on' : ''}" data-act="auth-tab" data-v="register">Daftar Mitra</button>
      </div>

      ${!isReg ? `
        <div class="field"><label>Email</label><input class="inp" id="auth-email" type="email" placeholder="email@contoh.com" value="${S.email || ''}"></div>
        <div class="field"><label>Kata Sandi</label><input class="inp" id="auth-pass" type="password" placeholder="Minimal 6 karakter" value=""></div>
        <button class="btn" data-act="submit-auth">Masuk</button>
        <div class="divider">atau</div>
        <button class="btn google" data-act="google-auth">
          ${googleSvg()}
          <span>Lanjut dengan Google</span>
        </button>
      ` : step === 1 ? `
        <div class="between-h" style="margin-bottom:8px">
          <span class="sm"><b>Tahap 1 dari 2 · Data & Pencairan</b></span>
          <span class="chip blue">Langkah 1/2</span>
        </div>
        <div class="field"><label>Nama Sesuai KTP</label><input class="inp" id="auth-nama-ktp" type="text" placeholder="Nama lengkap sesuai KTP" value="${kp.namaKtp || ''}"></div>
        <div class="row" style="gap:7px">
          <div class="field grow"><label>Nama SIM</label><input class="inp" id="auth-nama-sim" type="text" placeholder="Nama di SIM" value="${kp.namaSim || ''}"></div>
          <div class="field grow"><label>Nama STNK</label><input class="inp" id="auth-nama-stnk" type="text" placeholder="Nama di STNK" value="${kp.namaStnk || ''}"></div>
        </div>
        <div class="row" style="gap:7px">
          <div class="field grow"><label>No. HP / WA</label><input class="inp" id="auth-phone" type="tel" placeholder="08xxxxxxxxxx" value="${S.phone || ''}"></div>
          <div class="field grow"><label>Plat Nomor</label><input class="inp" id="auth-plate" type="text" placeholder="Contoh: B 3797 ESK" value="${S.plate || ''}"></div>
        </div>
        <div class="field"><label>Jenis Motor</label><input class="inp" id="auth-motor" type="text" placeholder="Contoh: Honda Supra X 125 FI" value="${S.motorType || ''}"></div>
        <div class="row" style="gap:7px">
          <div class="field grow">
            <label>Tujuan Cair</label>
            <select class="inp" id="auth-payout-provider">
              <option value="DANA" ${S.payoutConfig?.providerName === 'DANA' ? 'selected' : ''}>DANA</option>
              <option value="OVO" ${S.payoutConfig?.providerName === 'OVO' ? 'selected' : ''}>OVO</option>
              <option value="GoPay" ${S.payoutConfig?.providerName === 'GoPay' ? 'selected' : ''}>GoPay</option>
              <option value="BCA" ${S.payoutConfig?.providerName === 'BCA' ? 'selected' : ''}>BCA</option>
              <option value="BRI" ${S.payoutConfig?.providerName === 'BRI' ? 'selected' : ''}>BRI</option>
              <option value="Mandiri" ${S.payoutConfig?.providerName === 'Mandiri' ? 'selected' : ''}>Mandiri</option>
              <option value="Bank BJB (Jabar Banten)" ${S.payoutConfig?.providerName === 'Bank BJB (Jabar Banten)' ? 'selected' : ''}>Bank BJB</option>
              <option value="Bank DKI" ${S.payoutConfig?.providerName === 'Bank DKI' ? 'selected' : ''}>Bank DKI</option>
              <option value="Bank Jateng" ${S.payoutConfig?.providerName === 'Bank Jateng' ? 'selected' : ''}>Bank Jateng</option>
              <option value="Bank Jatim" ${S.payoutConfig?.providerName === 'Bank Jatim' ? 'selected' : ''}>Bank Jatim</option>
            </select>
          </div>
          <div class="field grow">
            <label>No. Rekening / E-Wallet</label>
            <input class="inp" id="auth-payout-account" type="text" placeholder="08xxxx / No. Rek" value="${S.payoutConfig?.accountNumber || ''}">
          </div>
        </div>
        <div class="field"><label>Email</label><input class="inp" id="auth-email" type="email" placeholder="email@contoh.com" value="${S.email || ''}"></div>
        <div class="field"><label>Kata Sandi</label><input class="inp" id="auth-pass" type="password" placeholder="Minimal 6 karakter" value=""></div>
        <button class="btn" data-act="next-auth-step">Lanjut Verifikasi Foto & Wajah →</button>
      ` : `
        <div class="between-h" style="margin-bottom:8px">
          <span class="sm"><b>Tahap 2 dari 2 · Verifikasi Dokumen & Wajah</b></span>
          <span class="chip ${allVerified ? 'ok' : 'sun'}">${allVerified ? 'Lengkap ✓' : 'Langkah 2/2'}</span>
        </div>

        <div class="kyc-grid-3">
          ${docUploadBox('fotoKtpUrl', 'KTP', kp.fotoKtpUrl)}
          ${docUploadBox('fotoSimUrl', 'SIM', kp.fotoSimUrl)}
          ${docUploadBox('fotoStnkUrl', 'STNK', kp.fotoStnkUrl)}
        </div>

        <div class="face-verify-box ${kp.fotoWajahUrl ? 'ok' : ''}">
          <div class="between-h">
            <div>
              <div class="sm"><b>Verifikasi Wajah (Selfie)</b></div>
              <div class="sm muted">${kp.fotoWajahUrl ? 'Foto wajah tersimpan' : 'Ambil foto wajah untuk kecocokan KTP'}</div>
            </div>
            <label class="btn sm ${kp.fotoWajahUrl ? 'green' : 'ghost'}" style="width:auto">
              ${ic('camera', 14)}
              <span>${kp.fotoWajahUrl ? 'Ulangi Wajah' : 'Ambil Wajah'}</span>
              <input type="file" accept="image/*" capture="user" data-kyc-file="fotoWajahUrl" style="display:none" />
            </label>
          </div>
          ${kp.fotoWajahUrl ? `
            <div class="face-preview-row">
              <img src="${kp.fotoWajahUrl}" alt="Foto Wajah" />
              <span class="chip ok">Wajah Terverifikasi ✓</span>
            </div>
          ` : ''}
        </div>

        <div class="row" style="gap:8px;margin-top:10px">
          <button class="btn ghost" style="flex:1" data-act="prev-auth-step">← Kembali</button>
          <button class="btn green" style="flex:2" data-act="submit-auth">Selesaikan Daftar (Mulai Rp 0)</button>
        </div>
      `}
    </div>
  </div>`;
}
