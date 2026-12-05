import { S } from '../state/store.js';
import { FIREBASE_CONFIG } from '../config/firebase.js';
import { logo, googleSvg } from './icons.js';

export function renderAuthView() {
  return `
  <div class="auth-wrap">
    <div style="text-align:center">
      <div style="display:inline-flex">${logo(34)}</div>
      <div style="font-weight:800;font-size:17px;margin-top:6px">Portal Mitra Pengemudi</div>
      <div class="sm muted">Firebase Project: <b>${FIREBASE_CONFIG.projectId}</b></div>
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
          <div class="field"><label>Nama Lengkap Sesuai KTP</label><input class="inp" id="auth-name" type="text" placeholder="Contoh: Budi Santoso" value="Budi Santoso"></div>
          <div class="row" style="gap:7px">
            <div class="field grow"><label>Nomor HP / WA</label><input class="inp" id="auth-phone" type="tel" placeholder="0812xxxx" value="0812-8890-4412"></div>
            <div class="field grow"><label>Plat Nomor</label><input class="inp" id="auth-plate" type="text" placeholder="B 4821 KXZ" value="B 4821 KXZ"></div>
          </div>
        ` : ''}
        <div class="field"><label>Email Mitra</label><input class="inp" id="auth-email" type="email" placeholder="driver@ojol.id" value="budi.driver@ojol.id"></div>
        <div class="field"><label>Kata Sandi</label><input class="inp" id="auth-pass" type="password" placeholder="••••••••" value="12345678"></div>

        <button class="btn" data-act="submit-auth">
          ${S.authTab === 'login' ? 'Masuk ke Akun Mitra' : 'Daftar & Mulai Narik'}
        </button>
      </div>
    </div>
  </div>`;
}
