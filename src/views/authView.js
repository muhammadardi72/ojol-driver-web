import { S } from '../state/store.js';
import { FIREBASE_CONFIG } from '../config/firebase.js';
import { logo, googleSvg } from './icons.js';

export function renderAuthView() {
  return `
  <div class="auth-wrap">
    <div style="text-align:center">
      <div style="display:inline-flex">${logo(34)}</div>
      <div style="font-weight:800;font-size:17px;margin-top:6px">Portal Mitra Pengemudi</div>
      <div class="sm muted">Autentikasi Asli Firebase · <b>${FIREBASE_CONFIG.projectId}</b></div>
    </div>

    <div class="card">
      <div class="auth-tabs">
        <button class="auth-tab ${S.authTab === 'login' ? 'on' : ''}" data-act="auth-tab" data-v="login">Masuk (Login)</button>
        <button class="auth-tab ${S.authTab === 'register' ? 'on' : ''}" data-act="auth-tab" data-v="register">Daftar Mitra Baru</button>
      </div>

      <div style="margin-top:11px">
        ${S.authTab === 'register' ? `
          <div class="field"><label>Nama Lengkap Sesuai KTP</label><input class="inp" id="auth-name" type="text" placeholder="Nama lengkap Anda"></div>
          <div class="row" style="gap:7px">
            <div class="field grow"><label>Nomor HP / WA</label><input class="inp" id="auth-phone" type="tel" placeholder="0812xxxx"></div>
            <div class="field grow"><label>Plat Nomor</label><input class="inp" id="auth-plate" type="text" placeholder="B 4821 KXZ"></div>
          </div>
        ` : ''}
        <div class="field"><label>Email Asli Terdaftar</label><input class="inp" id="auth-email" type="email" placeholder="nama@gmail.com" autocomplete="email"></div>
        <div class="field"><label>Kata Sandi (Min. 6 Karakter)</label><input class="inp" id="auth-pass" type="password" placeholder="Masukkan kata sandi asli" autocomplete="current-password"></div>

        <button class="btn" data-act="submit-auth" ${S.authLoading ? 'disabled' : ''}>
          ${S.authLoading ? 'Memverifikasi Firebase...' : (S.authTab === 'login' ? 'Masuk dengan Email & Password' : 'Daftar Akun Email Baru')}
        </button>

        <div class="divider">atau masuk dengan akun Google asli</div>

        <button class="btn google" data-act="google-auth" ${S.authLoading ? 'disabled' : ''}>
          ${googleSvg()}
          <span>${S.authTab === 'login' ? 'Lanjutkan dengan Google' : 'Daftar dengan Akun Google'}</span>
        </button>
      </div>
    </div>
  </div>`;
}
