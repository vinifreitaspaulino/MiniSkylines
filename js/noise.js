/* ==========================================================================
   MiniSkylines — Matemática Procedural & Ruído Determinístico (Simplex / FBM)
   ========================================================================== */
(function () {
  window.MiniSkylines = window.MiniSkylines || {};

  // Gerador pseudo-aleatório determinístico (Mulberry32)
  function createRNG(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Implementação limpa e rápida de Simplex Noise 2D determinístico
  class SimplexNoise2D {
    constructor(seed = 2026) {
      const rng = createRNG(seed);
      this.p = new Uint8Array(256);
      for (let i = 0; i < 256; i++) this.p[i] = i;
      for (let i = 255; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = this.p[i];
        this.p[i] = this.p[j];
        this.p[j] = tmp;
      }
      this.perm = new Uint8Array(512);
      this.permMod12 = new Uint8Array(512);
      for (let i = 0; i < 512; i++) {
        this.perm[i] = this.p[i & 255];
        this.permMod12[i] = this.perm[i] % 12;
      }
    }

    noise2D(xin, yin) {
      const F2 = 0.5 * (Math.sqrt(3.0) - 1.0);
      const G2 = (3.0 - Math.sqrt(3.0)) / 6.0;
      const grad3 = [
        1, 1, -1, 1, 1, -1, -1, -1,
        1, 0, -1, 0, 1, 0, -1, 0,
        0, 1, 0, -1, 0, 1, 0, -1
      ];

      let n0 = 0, n1 = 0, n2 = 0;
      const s = (xin + yin) * F2;
      const i = Math.floor(xin + s);
      const j = Math.floor(yin + s);
      const t = (i + j) * G2;
      const X0 = i - t;
      const Y0 = j - t;
      const x0 = xin - X0;
      const y0 = yin - Y0;

      let i1, j1;
      if (x0 > y0) { i1 = 1; j1 = 0; }
      else { i1 = 0; j1 = 1; }

      const x1 = x0 - i1 + G2;
      const y1 = y0 - j1 + G2;
      const x2 = x0 - 1.0 + 2.0 * G2;
      const y2 = y0 - 1.0 + 2.0 * G2;

      const ii = i & 255;
      const jj = j & 255;
      const gi0 = this.permMod12[ii + this.perm[jj]] * 2;
      const gi1 = this.permMod12[ii + i1 + this.perm[jj + j1]] * 2;
      const gi2 = this.permMod12[ii + 1 + this.perm[jj + 1]] * 2;

      let t0 = 0.5 - x0 * x0 - y0 * y0;
      if (t0 >= 0) {
        t0 *= t0;
        n0 = t0 * t0 * (grad3[gi0] * x0 + grad3[gi0 + 1] * y0);
      }
      let t1 = 0.5 - x1 * x1 - y1 * y1;
      if (t1 >= 0) {
        t1 *= t1;
        n1 = t1 * t1 * (grad3[gi1] * x1 + grad3[gi1 + 1] * y1);
      }
      let t2 = 0.5 - x2 * x2 - y2 * y2;
      if (t2 >= 0) {
        t2 *= t2;
        n2 = t2 * t2 * (grad3[gi2] * x2 + grad3[gi2 + 1] * y2);
      }
      return 70.0 * (n0 + n1 + n2); // [-1, 1]
    }

    fbm(x, y, octaves = 4, lacunarity = 2.02, gain = 0.5) {
      let sum = 0;
      let amp = 0.5;
      let freq = 1.0;
      let norm = 0;
      for (let i = 0; i < octaves; i++) {
        sum += amp * this.noise2D(x * freq, y * freq);
        norm += amp;
        freq *= lacunarity;
        amp *= gain;
      }
      return sum / norm;
    }

    ridged(x, y, octaves = 4) {
      let sum = 0;
      let amp = 0.5;
      let freq = 1.0;
      let norm = 0;
      for (let i = 0; i < octaves; i++) {
        const n = 1.0 - Math.abs(this.noise2D(x * freq, y * freq));
        sum += amp * n * n;
        norm += amp;
        freq *= 2.07;
        amp *= 0.48;
      }
      return sum / norm;
    }
  }

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0);
    return t * t * (3.0 - 2.0 * t);
  }

  /* ----------------------------------------------------------------------
     Seeds Determinísticas (texto ou número -> uint32 estável via cyrb53)
     ---------------------------------------------------------------------- */
  function normalizeSeed(input) {
    const s = String(input == null ? '' : input).trim().toUpperCase().replace(/\s+/g, '-');
    return s.slice(0, 32);
  }

  function hashSeed(input) {
    const str = normalizeSeed(input);
    let h1 = 0xdeadbeef ^ str.length;
    let h2 = 0x41c6ce57 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h1 ^ h2) >>> 0;
  }

  const SEED_WORDS = [
    'VALE', 'SERRA', 'RIO', 'LAGO', 'CAMPO', 'MORRO', 'BOSQUE', 'PEDRA', 'AURORA', 'BRISA',
    'COLINA', 'PLANALTO', 'MARGEM', 'CEDRO', 'IPE', 'NEBLINA', 'ALVORADA', 'PRAIA', 'CHAPADA', 'VEREDA'
  ];

  const SEED_WORDS_LARGE = [
    'PLANALTO', 'CHAPADA', 'ESTUARIO', 'MIRANTE', 'ALVORADA', 'CERRADO',
    'CANYON', 'PAMPAS', 'CRISTA', 'VEREDAO', 'BALSAMO', 'CORDEIRA'
  ];

  const SEED_WORDS_GIANT = [
    'CONTINENTE', 'ALTIPLANO', 'CORDILHEIRA', 'PANTANAL', 'PATAGONIA', 'HORIZONTE',
    'ARQUIPELAGO', 'COLOSSO', 'OCEANICA', 'IMPERIO', 'AMAZONIA', 'METROPOL'
  ];

  // Seed legível aleatória específica por escala:
  // 1x: "SERRA-4821" | 2x: "CHAPADA-2X4821" | 4x: "HORIZONTE-4X9104"
  function randomReadableSeed(mapScale = 1) {
    const r = Math.random;
    const scale = Number(mapScale);
    const num = String(Math.floor(r() * 9000) + 1000);
    if (scale === 4) {
      const word = SEED_WORDS_GIANT[Math.floor(r() * SEED_WORDS_GIANT.length)];
      return `${word}-4X${num}`;
    }
    if (scale === 2) {
      const word = SEED_WORDS_LARGE[Math.floor(r() * SEED_WORDS_LARGE.length)];
      return `${word}-2X${num}`;
    }
    const word = SEED_WORDS[Math.floor(r() * SEED_WORDS.length)];
    return `${word}-${num}`;
  }

  window.MiniSkylines.Noise = {
    createRNG,
    SimplexNoise2D,
    clamp,
    lerp,
    smoothstep,
    normalizeSeed,
    hashSeed,
    randomReadableSeed
  };
})();
