// Pure-TypeScript ISO/IEC 18004 QR Code Encoder (Byte Mode, Error Correction Level L, Versions 1-8)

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

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data: number[], ecCount: number): number[] {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Array(data.length + ecCount).fill(0);
  for (let i = 0; i < data.length; i++) res[i] = data[i];
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(coef, gen[j]);
      }
    }
  }
  return res.slice(data.length);
}

interface VersionSpec {
  version: number;
  size: number;
  dataCodewords: number;
  ecPerBlock: number;
  blocks: number;
  align: number[];
}

// ISO/IEC 18004 Level L tables for Versions 1..8 (all uniform blocks!)
const VERSION_SPECS: VersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 19, ecPerBlock: 7, blocks: 1, align: [] },
  { version: 2, size: 25, dataCodewords: 34, ecPerBlock: 10, blocks: 1, align: [6, 18] },
  { version: 3, size: 29, dataCodewords: 55, ecPerBlock: 15, blocks: 1, align: [6, 22] },
  { version: 4, size: 33, dataCodewords: 80, ecPerBlock: 20, blocks: 1, align: [6, 26] },
  { version: 5, size: 37, dataCodewords: 108, ecPerBlock: 26, blocks: 1, align: [6, 30] },
  { version: 6, size: 41, dataCodewords: 136, ecPerBlock: 18, blocks: 2, align: [6, 34] },
  { version: 7, size: 45, dataCodewords: 156, ecPerBlock: 20, blocks: 2, align: [6, 22, 38] },
  { version: 8, size: 49, dataCodewords: 194, ecPerBlock: 24, blocks: 2, align: [6, 24, 42] },
];

// BCH format strings for EC Level L (01) and Mask 0..7, masked with 0x5412
const FORMAT_BITS_L = [
  0x77c4, 0x72f3, 0x7daa, 0x789d, 0x662f, 0x6318, 0x6c41, 0x6976,
];

const VERSION_INFO_BITS: Record<number, number> = {
  7: 0x07c94,
  8: 0x085bc,
};

function buildCodewords(bytes: Uint8Array, spec: VersionSpec): number[] {
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  };

  // Mode indicator 0100 (Byte), 8-bit character count (Versions 1..9)
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);

  const maxBits = spec.dataCodewords * 8;
  const term = Math.min(4, maxBits - bits.length);
  for (let i = 0; i < term; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
    data.push(byte);
  }
  const padBytes = [0xec, 0x11];
  let pIdx = 0;
  while (data.length < spec.dataCodewords) {
    data.push(padBytes[pIdx % 2]);
    pIdx++;
  }

  const blockSize = Math.floor(spec.dataCodewords / spec.blocks);
  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  for (let b = 0; b < spec.blocks; b++) {
    const slice = data.slice(b * blockSize, (b + 1) * blockSize);
    dataBlocks.push(slice);
    ecBlocks.push(rsEncode(slice, spec.ecPerBlock));
  }

  const out: number[] = [];
  for (let i = 0; i < blockSize; i++) {
    for (let b = 0; b < spec.blocks; b++) out.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) out.push(ecBlocks[b][i]);
  }
  return out;
}

export function generateQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const spec =
    VERSION_SPECS.find((v) => bytes.length + 2 <= v.dataCodewords) ||
    VERSION_SPECS[VERSION_SPECS.length - 1];

  const truncated =
    bytes.length + 2 <= spec.dataCodewords
      ? bytes
      : bytes.slice(0, spec.dataCodewords - 2);

  const n = spec.size;
  const grid: Array<Array<boolean | null>> = Array.from({ length: n }, () =>
    Array(n).fill(null)
  );
  const reserved: boolean[][] = Array.from({ length: n }, () =>
    Array(n).fill(false)
  );

  const setModule = (r: number, c: number, dark: boolean, isFunc = true) => {
    if (r < 0 || c < 0 || r >= n || c >= n) return;
    grid[r][c] = dark;
    if (isFunc) reserved[r][c] = true;
  };

  // Finder patterns + separators
  const drawFinder = (topR: number, leftC: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = topR + dr;
        const c = leftC + dc;
        if (r < 0 || c < 0 || r >= n || c >= n) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark =
          inOuter &&
          (dr === 0 ||
            dr === 6 ||
            dc === 0 ||
            dc === 6 ||
            (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setModule(r, c, dark);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  // Alignment patterns
  const centers = spec.align;
  for (const ar of centers) {
    for (const ac of centers) {
      if (reserved[ar][ac]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark =
            Math.max(Math.abs(dr), Math.abs(dc)) === 2 ||
            (dr === 0 && dc === 0);
          setModule(ar + dr, ac + dc, dark);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    if (!reserved[6][i]) setModule(6, i, i % 2 === 0);
    if (!reserved[i][6]) setModule(i, 6, i % 2 === 0);
  }

  // Dark module
  setModule(n - 8, 8, true);

  // Reserve format info coordinates (filled after mask chosen)
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      reserved[8][i] = true;
      reserved[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][n - 1 - i] = true;
    if (i < 7) reserved[n - 1 - i][8] = true;
  }

  // Reserve version info area for V7+
  if (spec.version >= 7) {
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 3; j++) {
        reserved[i][n - 11 + j] = true;
        reserved[n - 11 + j][i] = true;
      }
    }
  }

  // Place data bits in zigzag
  const codewords = buildCodewords(truncated, spec);
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let dirUp = true;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right--;
    for (let step = 0; step < n; step++) {
      const r = dirUp ? n - 1 - step : step;
      for (const c of [right, right - 1]) {
        if (!reserved[r][c]) {
          let dark = false;
          if (bitIdx < totalBits) {
            const cw = codewords[bitIdx >> 3];
            dark = ((cw >> (7 - (bitIdx & 7))) & 1) === 1;
            bitIdx++;
          }
          grid[r][c] = dark;
        }
      }
    }
    dirUp = !dirUp;
  }

  // Evaluate best mask pattern (0..7) via simplified balance & run penalty
  let bestMask = 0;
  let bestScore = Infinity;
  const maskFn = (mask: number, r: number, c: number) => {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    }
  };

  for (let mask = 0; mask < 8; mask++) {
    let darkCount = 0;
    let penalty = 0;
    for (let r = 0; r < n; r++) {
      let run = 0;
      let prev: boolean | null = null;
      for (let c = 0; c < n; c++) {
        const val = reserved[r][c]
          ? Boolean(grid[r][c])
          : Boolean(grid[r][c]) !== maskFn(mask, r, c);
        if (val) darkCount++;
        if (val === prev) {
          run++;
          if (run === 5) penalty += 3;
          else if (run > 5) penalty += 1;
        } else {
          run = 1;
          prev = val;
        }
      }
    }
    const pct = (darkCount * 100) / (n * n);
    penalty += Math.abs(pct - 50) * 2;
    if (penalty < bestScore) {
      bestScore = penalty;
      bestMask = mask;
    }
  }

  // Apply chosen mask
  const finalMatrix: boolean[][] = Array.from({ length: n }, (_, r) =>
    Array.from({ length: n }, (_, c) =>
      reserved[r][c]
        ? Boolean(grid[r][c])
        : Boolean(grid[r][c]) !== maskFn(bestMask, r, c)
    )
  );

  // Write 15-bit format string
  const fmt = FORMAT_BITS_L[bestMask];
  const bit = (i: number) => ((fmt >> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) finalMatrix[8][i] = bit(14 - i);
  finalMatrix[8][7] = bit(8);
  finalMatrix[8][8] = bit(7);
  finalMatrix[7][8] = bit(6);
  for (let i = 9; i <= 14; i++) finalMatrix[14 - i][8] = bit(14 - i);

  for (let i = 0; i < 8; i++) finalMatrix[8][n - 1 - i] = bit(i);
  for (let i = 0; i < 7; i++) finalMatrix[n - 1 - i][8] = bit(14 - i);

  // Write 18-bit version info for V7+
  const vInfo = VERSION_INFO_BITS[spec.version];
  if (vInfo !== undefined) {
    for (let i = 0; i < 18; i++) {
      const dark = ((vInfo >> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = (i % 3) + n - 11;
      finalMatrix[a][b] = dark;
      finalMatrix[b][a] = dark;
    }
  }

  return finalMatrix;
}
