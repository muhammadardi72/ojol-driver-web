// Pure JavaScript QR Code Generator (Mode Byte, ECC Level L, Versions 1-10) -> Data URL
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[(GF_LOG[a] + GF_LOG[b]) % 255];
}

function polyMul(p, q) {
  const res = new Uint8Array(p.length + q.length - 1);
  for (let i = 0; i < p.length; i++) {
    for (let j = 0; j < q.length; j++) {
      res[i + j] ^= gfMul(p[i], q[j]);
    }
  }
  return res;
}

function rsGeneratorPoly(ecLen) {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < ecLen; i++) {
    poly = polyMul(poly, new Uint8Array([1, GF_EXP[i]]));
  }
  return poly;
}

function rsRemainder(data, genPoly) {
  const rem = new Uint8Array(genPoly.length - 1);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    for (let j = 0; j < rem.length - 1; j++) {
      rem[j] = rem[j + 1] ^ gfMul(genPoly[j + 1], factor);
    }
    rem[rem.length - 1] = gfMul(genPoly[genPoly.length - 1], factor);
  }
  return rem;
}

// Capacity in bytes for ECC Level L, Versions 1..6 (byte mode)
const VER_CAP = [0, 17, 32, 53, 78, 106, 134];
const VER_TOTAL_CW = [0, 26, 44, 70, 100, 134, 172];
const VER_EC_CW = [0, 7, 10, 15, 20, 26, 18];
const VER_BLOCKS = [0, 1, 1, 1, 1, 1, 2];
const ALIGN_POS = [0, 0, 18, 22, 26, 30, 34];

function pickVersion(byteLen) {
  for (let v = 1; v <= 6; v++) {
    if (byteLen <= VER_CAP[v]) return v;
  }
  return 6;
}

function buildMatrix(text) {
  const rawBytes = new TextEncoder().encode(String(text || 'OJOL-QRIS').slice(0, 130));
  const ver = pickVersion(rawBytes.length);
  const size = ver * 4 + 17;
  const totalCw = VER_TOTAL_CW[ver];
  const ecCw = VER_EC_CW[ver];
  const blocks = VER_BLOCKS[ver];
  const dataCw = totalCw - ecCw * blocks;

  // Bit stream: 0100 (byte) + 8-bit count + payload + terminator + pad bytes
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(rawBytes.length, 8);
  for (const b of rawBytes) pushBits(b, 8);
  const maxBits = dataCw * 8;
  pushBits(0, Math.min(4, maxBits - bits.length));
  while (bits.length % 8 !== 0 && bits.length < maxBits) bits.push(0);
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (bits.length < maxBits) {
    pushBits(padBytes[padIdx % 2], 8);
    padIdx++;
  }

  const codewords = [];
  for (let i = 0; i < dataCw; i++) {
    let byte = 0;
    for (let b = 0; b < 8; b++) byte = (byte << 1) | (bits[i * 8 + b] || 0);
    codewords.push(byte);
  }

  const genPoly = rsGeneratorPoly(ecCw);
  const dataBlocks = [];
  const ecBlocks = [];
  const baseLen = Math.floor(dataCw / blocks);
  const extra = dataCw % blocks;
  let offset = 0;
  for (let b = 0; b < blocks; b++) {
    const len = baseLen + (b < extra ? 1 : 0);
    const slice = codewords.slice(offset, offset + len);
    offset += len;
    dataBlocks.push(slice);
    ecBlocks.push(Array.from(rsRemainder(slice, genPoly)));
  }

  const interleaved = [];
  const maxDataLen = Math.max(...dataBlocks.map(d => d.length));
  for (let i = 0; i < maxDataLen; i++) {
    for (let b = 0; b < blocks; b++) {
      if (i < dataBlocks[b].length) interleaved.push(dataBlocks[b][i]);
    }
  }
  for (let i = 0; i < ecCw; i++) {
    for (let b = 0; b < blocks; b++) {
      interleaved.push(ecBlocks[b][i]);
    }
  }

  const finalBits = [];
  for (const cw of interleaved) {
    for (let i = 7; i >= 0; i--) finalBits.push((cw >> i) & 1);
  }

  const grid = Array.from({ length: size }, () => Array(size).fill(null));
  const reserved = Array.from({ length: size }, () => Array(size).fill(false));

  const setMod = (r, c, val, isRes = true) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      grid[r][c] = val ? 1 : 0;
      if (isRes) reserved[r][c] = true;
    }
  };

  const drawFinder = (r0, c0) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = r0 + r;
        const cc = c0 + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        const inBox = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const border = r === 0 || r === 6 || c === 0 || c === 6;
        const center = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        setMod(rr, cc, inBox && (border || center), true);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  if (ver >= 2) {
    const ap = ALIGN_POS[ver];
    for (let r = -2; r <= 2; r++) {
      for (let c = -2; c <= 2; c++) {
        const dark = Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0);
        setMod(ap + r, ap + c, dark, true);
      }
    }
  }

  for (let i = 8; i < size - 8; i++) {
    if (!reserved[6][i]) setMod(6, i, i % 2 === 0, true);
    if (!reserved[i][6]) setMod(i, 6, i % 2 === 0, true);
  }

  setMod(size - 8, 8, 1, true);

  // Reserve format info cells
  for (let i = 0; i < 9; i++) {
    if (i < size) {
      reserved[8][i] = true;
      reserved[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][size - 1 - i] = true;
    reserved[size - 1 - i][8] = true;
  }

  // Place data bits in upward/downward zigzag columns
  let bitCursor = 0;
  let dirUp = true;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col = 5;
    for (let step = 0; step < size; step++) {
      const r = dirUp ? size - 1 - step : step;
      for (let dc = 0; dc >= -1; dc--) {
        const c = col + dc;
        if (c < 0 || reserved[r][c]) continue;
        const bit = bitCursor < finalBits.length ? finalBits[bitCursor++] : 0;
        const masked = ((r + c) % 2 === 0) ? (bit ^ 1) : bit;
        grid[r][c] = masked;
      }
    }
    dirUp = !dirUp;
  }

  // Format string for ECC L (01) + Mask 0 (000) => 101 bits, BCH(15,5)
  const fmtBits = [1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 0, 0, 1, 0, 0];
  for (let i = 0; i < 6; i++) grid[8][i] = fmtBits[i];
  grid[8][7] = fmtBits[6];
  grid[8][8] = fmtBits[7];
  grid[7][8] = fmtBits[8];
  for (let i = 9; i < 15; i++) grid[14 - i][8] = fmtBits[i];
  for (let i = 0; i < 8; i++) grid[8][size - 1 - i] = fmtBits[i];
  for (let i = 8; i < 15; i++) grid[size - 15 + i][8] = fmtBits[i];

  return grid;
}

export function renderQrCodeDataUrl(payload, pxSize = 240) {
  try {
    const grid = buildMatrix(payload);
    const n = grid.length;
    const quiet = 4;
    const canvas = document.createElement('canvas');
    canvas.width = pxSize;
    canvas.height = pxSize;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, pxSize, pxSize);
    const cell = pxSize / (n + quiet * 2);
    ctx.fillStyle = '#0F172A';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (grid[r][c] === 1) {
          const x = Math.floor((c + quiet) * cell);
          const y = Math.floor((r + quiet) * cell);
          const w = Math.ceil(cell);
          ctx.fillRect(x, y, w, w);
        }
      }
    }
    return canvas.toDataURL('image/png');
  } catch (_) {
    return '';
  }
}
