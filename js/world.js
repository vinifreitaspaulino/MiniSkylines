/* ==========================================================================
   MiniSkylines — Geração do Mundo, Bordas Geológicas Seladas e Iluminação PBR
   ========================================================================== */
(function () {
  window.MiniSkylines = window.MiniSkylines || {};

  const WORLD_SIZE = 640; // 2x maior em largura e comprimento (4x mais área jogável!)
  const TERRAIN_SEGMENTS = 196;
  const WATER_LEVEL = 0.0;
  const SKIRT_BASE_Y = -30.0;

  const MAP_ARCHETYPES = [
    { id: 'meander', name: 'Vale Sinuoso' },
    { id: 'lakes', name: 'Região dos Lagos' },
    { id: 'coastal', name: 'Costa & Mar' },
    { id: 'alpine', name: 'Cordilheira Alpina' },
    { id: 'bay', name: 'Baía & Ilha Fluvial' }
  ];

  function getArchetypeForSeed(seedInput) {
    const { hashSeed, normalizeSeed } = window.MiniSkylines.Noise;
    const norm = normalizeSeed(seedInput);
    const h = hashSeed(norm);
    return MAP_ARCHETYPES[h % MAP_ARCHETYPES.length];
  }

  function findSeedForArchetype(archId, mapScale = 1) {
    const { randomReadableSeed, hashSeed } = window.MiniSkylines.Noise;
    for (let i = 0; i < 64; i++) {
      const candidate = randomReadableSeed(mapScale);
      const arch = MAP_ARCHETYPES[hashSeed(candidate) % MAP_ARCHETYPES.length];
      if (arch.id === archId) return candidate;
    }
    return randomReadableSeed(mapScale);
  }

  function createWorld(THREE, renderer, sharedUniforms, initialSeed) {
    const { SimplexNoise2D, createRNG, clamp, lerp, smoothstep, normalizeSeed, hashSeed, randomReadableSeed } =
      window.MiniSkylines.Noise;
    const Shaders = window.MiniSkylines.Shaders;
    const TAU = Math.PI * 2;

    let simplex = null;
    let detailNoise = null;
    let massifNoise = null;
    let currentSeed = '';
    let currentSeedHash = 0;
    let gen = null; // parâmetros geomorfológicos derivados da seed
    const mapStats = {
      buildablePct: 0,
      waterPct: 0,
      attempts: 0,
      archetype: 'meander',
      archetypeName: 'Vale Sinuoso'
    };

    const worldGroup = new THREE.Group();
    worldGroup.name = 'MiniSkylinesWorld';

    /* ----------------------------------------------------------------------
       Configuração Determinística da Seed (5 Arquétipos Geográficos Distintos!)
       ---------------------------------------------------------------------- */
    let mapScale = 1;
    let worldSize = WORLD_SIZE;

    function configureSeed(seedInput) {
      currentSeed = normalizeSeed(seedInput) || randomReadableSeed(mapScale);
      currentSeedHash = hashSeed(currentSeed);
      const archetypeObj = MAP_ARCHETYPES[currentSeedHash % MAP_ARCHETYPES.length];
      const arch = archetypeObj.id;

      // Em 1x mantém o hash exato (100% compatível com saves antigos); em 2x/4x aplica salt dedicado para terreno único
      const scaleSalt = mapScale === 4 ? 0x6c8e9cf5 : mapScale === 2 ? 0x3a5f2b19 : 0;
      const rng = createRNG((currentSeedHash ^ scaleSalt) >>> 0);
      const nextSeedInt = () => Math.floor(rng() * 2147483647);

      simplex = new SimplexNoise2D(nextSeedInt());
      detailNoise = new SimplexNoise2D(nextSeedInt());
      massifNoise = new SimplexNoise2D(nextSeedInt());

      const s = mapScale;
      const featScale = s === 4 ? 1.9 : s === 2 ? 1.38 : 1.0;
      const freqDiv = s === 4 ? 1.95 : s === 2 ? 1.4 : 1.0;

      const isMeander = arch === 'meander';
      const isLakes = arch === 'lakes';
      const isCoastal = arch === 'coastal';
      const isAlpine = arch === 'alpine';
      const isBay = arch === 'bay';

      const coastSides = ['north', 'south', 'east', 'west'];
      const coastSide = isCoastal ? coastSides[Math.floor(rng() * coastSides.length)] : null;
      const coastPos = isCoastal ? (148 + rng() * 34) * s : 0;
      const coastPhase = rng() * TAU;

      let riverOffset = (rng() - 0.5) * (isBay ? 34.0 : 76.0) * s;
      if (coastSide === 'east') riverOffset = (-55 - rng() * 45) * s;
      if (coastSide === 'west') riverOffset = (55 + rng() * 45) * s;

      const river = {
        offset: riverOffset,
        tilt: (rng() - 0.5) * (isMeander ? 0.28 : 0.18),
        amp1: (isMeander ? 72.0 + rng() * 34.0 : isCoastal ? 24.0 + rng() * 28.0 : 32.0 + rng() * 34.0) * featScale,
        freq1: (isMeander ? 0.0085 + rng() * 0.0042 : 0.0062 + rng() * 0.004) / freqDiv,
        phase1: rng() * TAU,
        amp2: (isMeander ? 18.0 + rng() * 18.0 : 9.0 + rng() * 14.0) * featScale,
        freq2: (isMeander ? 0.0175 + rng() * 0.0075 : 0.0145 + rng() * 0.007) / freqDiv,
        phase2: rng() * TAU,
        meander: (isMeander ? 16.0 + rng() * 14.0 : 8.0 + rng() * 11.0) * featScale,
        noiseOff: rng() * 200.0,
        baseHW: isLakes ? 15.0 + rng() * 3.5 : isBay ? 18.5 + rng() * 4.0 : 17.5 + rng() * 4.2,
        widthVar: 2.4 + rng() * 2.5,
        depth: 3.5 + rng() * 0.8
      };

      // Lagos naturais (mais lagos espalhados em mapas 2x e 4x)
      const lakes = [];
      const extraLakes = s === 4 ? 3 : s === 2 ? 1 : 0;
      const lakeCount = isLakes
        ? 2 + Math.floor(rng() * 2) + extraLakes
        : rng() < (s > 1 ? 0.45 : 0.28) && !isCoastal && !isBay
        ? 1 + (s === 4 ? 1 : 0)
        : 0;
      for (let l = 0; l < lakeCount; l++) {
        for (let attempt = 0; attempt < 48; attempt++) {
          const lx = (rng() * 2 - 1) * 200 * s;
          const lz = (rng() * 2 - 1) * 200 * s;
          const rx = (isLakes ? 74 + rng() * 36 : 40 + rng() * 22) * featScale;
          const rz = (isLakes ? 60 + rng() * 32 : 32 + rng() * 20) * featScale;
          const rc = riverCenterRaw(river, lz);
          if (Math.abs(lx - rc) < Math.max(rx, rz) * 0.42 + 16 * featScale) continue;
          let overlaps = false;
          for (const o of lakes) {
            if (Math.hypot(o.x - lx, o.z - lz) < (Math.max(o.rx, o.rz) + Math.max(rx, rz)) * 0.72 + 18 * featScale) {
              overlaps = true;
            }
          }
          if (overlaps) continue;
          lakes.push({
            x: lx,
            z: lz,
            rx,
            rz,
            rot: rng() * TAU,
            depth: 4.0 + rng() * 1.6
          });
          break;
        }
      }

      // Baía & Ilha Fluvial Central
      let bayFeature = null;
      if (isBay) {
        const bz = (rng() - 0.5) * 90 * s;
        const bx = riverCenterRaw(river, bz);
        bayFeature = {
          x: bx,
          z: bz,
          outerR: (112 + rng() * 28) * featScale,
          islandR: (40 + rng() * 10) * featScale,
          islandH: 2.0 + rng() * 1.4,
          depth: 4.2 + rng() * 1.1
        };
      }

      // Maciços montanhosos (mais cadeia de montanhas em mapas 2x/4x)
      const massifs = [];
      const extraMassifs = s === 4 ? 4 : s === 2 ? 2 : 0;
      const massifCount = (isAlpine ? 2 + Math.floor(rng() * 3) : 1 + Math.floor(rng() * 3)) + extraMassifs;
      for (let m = 0; m < massifCount; m++) {
        for (let attempt = 0; attempt < 28; attempt++) {
          const ang = rng() * TAU;
          const dist = (isAlpine ? 185 + rng() * 100 : 165 + rng() * 110) * s;
          const mx = Math.cos(ang) * dist;
          const mz = Math.sin(ang) * dist;
          if (Math.abs(mx) > 290 * s || Math.abs(mz) > 290 * s) continue;
          if (coastSide === 'north' && mz < -coastPos + 70 * featScale) continue;
          if (coastSide === 'south' && mz > coastPos - 70 * featScale) continue;
          if (coastSide === 'east' && mx > coastPos - 70 * featScale) continue;
          if (coastSide === 'west' && mx < -coastPos + 70 * featScale) continue;

          const radius = (isAlpine ? 64 + rng() * 32 : 48 + rng() * 38) * featScale;
          const rc = riverCenterRaw(river, mz);
          if (Math.abs(mx - rc) < radius + 58 * featScale) continue;

          let nearWaterFeature = false;
          for (const lk of lakes) {
            if (Math.hypot(lk.x - mx, lk.z - mz) < Math.max(lk.rx, lk.rz) + radius * 0.72) nearWaterFeature = true;
          }
          if (bayFeature && Math.hypot(bayFeature.x - mx, bayFeature.z - mz) < bayFeature.outerR + radius * 0.7) {
            nearWaterFeature = true;
          }
          if (nearWaterFeature) continue;

          let overlaps = false;
          for (const o of massifs) {
            if (Math.hypot(o.x - mx, o.z - mz) < (o.r + radius) * 0.72) overlaps = true;
          }
          if (overlaps) continue;

          const peakH = isAlpine ? 52.0 + rng() * 22.0 : isCoastal ? 18.0 + rng() * 20.0 : 14.0 + rng() * 18.0;
          massifs.push({ x: mx, z: mz, r: radius, h: peakH, ridged: isAlpine || rng() < 0.45 });
          break;
        }
      }

      gen = {
        archetype: arch,
        archetypeName: archetypeObj.name,
        river,
        lakes,
        bayFeature,
        coast: isCoastal ? { side: coastSide, pos: coastPos, phase: coastPhase } : null,
        massifs,
        plainAmp: isAlpine ? 1.4 + rng() * 0.8 : 1.9 + rng() * 1.5,
        plainFreq: 0.0034 + rng() * 0.0016,
        offX: rng() * 500.0,
        offZ: rng() * 500.0,
        rimStrength: isAlpine ? 2.0 + rng() * 0.55 : isCoastal ? 1.05 + rng() * 0.45 : 0.85 + rng() * 0.5,
        rimBiasAngle: rng() * TAU,
        rimBiasAmt: isAlpine ? 0.16 + rng() * 0.24 : 0.25 + rng() * 0.5,
        foothillAmp: isAlpine ? 2.8 + rng() * 2.4 : 5.0 + rng() * 5.5,
        targetBuildMin: isCoastal ? 0.45 : isAlpine ? 0.48 : isLakes || isBay ? 0.50 : 0.56,
        targetBuildMax: isCoastal ? 0.60 : isAlpine ? 0.60 : isLakes || isBay ? 0.63 : 0.66,
        reliefScale: 1.0
      };
    }

    function riverCenterRaw(r, z) {
      const meanderNoise = simplex ? simplex.noise2D(z * 0.0048 + r.noiseOff, 3.7) : 0.0;
      const raw =
        r.offset +
        r.tilt * z +
        Math.sin(z * r.freq1 + r.phase1) * r.amp1 +
        Math.cos(z * r.freq2 + r.phase2) * r.amp2 +
        meanderNoise * r.meander;
      const maxOff = 180.0 * mapScale;
      return clamp(raw, -maxOff, maxOff);
    }

    // Rio principal contínuo cruzando o mapa de borda a borda (Norte -> Sul) com meandro da seed
    function getRiverData(z) {
      const r = gen.river;
      const centerX = riverCenterRaw(r, z);
      const dz = 0.8;
      const nextX = riverCenterRaw(r, z + dz);
      const prevX = riverCenterRaw(r, z - dz);
      const dx = nextX - centerX;
      const len = Math.hypot(dx, dz) || 1.0;

      // Alargamento natural na foz quando o rio encontra o mar
      let estuaryBonus = 0.0;
      if (gen.coast && (gen.coast.side === 'north' || gen.coast.side === 'south')) {
        const distToCoast = gen.coast.side === 'south' ? gen.coast.pos - z : gen.coast.pos + z;
        estuaryBonus = smoothstep(95.0, -10.0, distToCoast) * 14.0;
      }

      // Em mapas 2x/4x amplia proporcionalmente a largura do rio para manter margens lisas (1x idêntico aos saves antigos)
      const widthScale = mapScale === 4 ? 2.4 : mapScale === 2 ? 1.5 : 1.0;
      const halfWidth = clamp(
        (r.baseHW + simplex.noise2D(z * 0.0075 + r.noiseOff, -11.2) * r.widthVar + estuaryBonus) * widthScale,
        14.5 * widthScale,
        36.0 * widthScale
      );

      return {
        centerX,
        halfWidth,
        flowX: dx / len,
        flowZ: dz / len,
        curvature: nextX - 2.0 * centerX + prevX
      };
    }

    // Distância assinada à linha costeira (> 0 = mar aberto, < 0 = terra firme)
    function getCoastSignedDist(x, z) {
      const c = gen.coast;
      if (!c) return -999.0;
      const along = c.side === 'north' || c.side === 'south' ? x : z;
      const wave =
        Math.sin(along * 0.012 + c.phase) * 26.0 +
        simplex.fbm(x * 0.0075 + 11.3, z * 0.0075 - 5.1, 3) * 34.0;
      const line = c.pos + wave;
      if (c.side === 'south') return z - line;
      if (c.side === 'north') return -z - line;
      if (c.side === 'east') return x - line;
      return -x - line;
    }

    // Suavização de piso: impede poças aleatórias fora de rios/lagos/mar
    function softFloor(h, floor) {
      return h >= floor ? h : floor - (floor - h) * 0.22;
    }

    // Elevação determinística contínua (5 arquétipos + regras de jogabilidade)
    function getTerrainInfo(x, z) {
      const river = getRiverData(z);
      const signedOffset = x - river.centerX;
      const absDist = Math.abs(signedOffset);
      const g = gen;
      const relief = g.reliefScale;
      const isAlpine = g.archetype === 'alpine';

      // 1. Planícies suaves e levemente onduladas
      const valleyBase =
        1.75 + simplex.fbm(x * g.plainFreq + g.offX, z * g.plainFreq + g.offZ, 4) * g.plainAmp;
      const microUndulation = detailNoise.fbm(x * 0.016, z * 0.016, 3) * 0.55;

      // 2. Serras nas bordas (mais altas na Cordilheira Alpina; suprimidas no lado do mar)
      const half = worldSize * 0.5;
      const radial = Math.max(Math.abs(x), Math.abs(z)) / half;
      const angle = Math.atan2(z, x);
      const sideBias = 1.0 - g.rimBiasAmt * 0.5 * (1.0 + Math.cos(angle - g.rimBiasAngle));
      const coastDist = getCoastSignedDist(x, z);
      const inlandMask = g.coast ? smoothstep(20.0, -95.0, coastDist) : 1.0;

      const borderStart = isAlpine ? 0.72 : 0.68;
      const borderRiseMask = smoothstep(borderStart, 1.0, radial) * sideBias * inlandMask;
      const rimShape =
        (isAlpine ? 0.35 : 0.55) * (0.5 + 0.5 * simplex.fbm(x * 0.0058 + 8.0, z * 0.0058 + 5.0, 4)) +
        (isAlpine ? 0.65 : 0.45) * simplex.ridged(x * 0.0055 + 3.0, z * 0.0055 - 7.0, 4);
      const mountainRim =
        borderRiseMask * (11.0 + rimShape * (isAlpine ? 30.0 : 22.0)) * g.rimStrength * smoothstep(38.0, 102.0, absDist);

      // 3. Contrafortes suaves afastados do rio
      const foothills =
        smoothstep(90.0, 285.0, absDist) *
        g.foothillAmp *
        smoothstep(0.32, 0.84, radial) *
        inlandMask *
        (0.5 + 0.5 * simplex.fbm(x * 0.0062 + 4.1, z * 0.0062 - 2.3, 3));

      // 4. Maciços montanhosos (picos alpinos altos e cristas suaves)
      let massifH = 0.0;
      for (let i = 0; i < g.massifs.length; i++) {
        const m = g.massifs[i];
        const d = Math.hypot(x - m.x, z - m.z);
        if (d >= m.r * 1.18) continue;
        const wobble = 0.80 + 0.20 * massifNoise.fbm(x * 0.018, z * 0.018, 2);
        const t = smoothstep(m.r * 1.18 * wobble, 0.0, d);
        const ridgeMod = m.ridged
          ? 0.68 + 0.42 * massifNoise.ridged(x * 0.012 + i * 2.1, z * 0.012 - i, 3)
          : 0.80 + 0.22 * massifNoise.fbm(x * 0.011 + i, z * 0.011, 3);
        massifH += m.h * Math.pow(t, m.ridged ? 1.65 : 2.0) * ridgeMod;
      }
      massifH *= smoothstep(30.0, 78.0, absDist) * inlandMask;

      let height = softFloor(valleyBase + microUndulation, 1.05) + (mountainRim + foothills + massifH) * relief;

      // 5. Várzea plana + margens rebaixadas gradualmente até o leito do rio
      const asymBias = clamp(signedOffset * river.curvature * 14.0, -0.25, 0.25);
      const normRiverDist = absDist / river.halfWidth;
      let effectiveWaterDist = normRiverDist * 15.0;

      const floodplainFlatten = 1.0 - smoothstep(1.15, 3.4, normRiverDist);
      height = lerp(height, 1.40 + microUndulation * 0.45, floodplainFlatten * 0.72);

      if (normRiverDist < 1.6) {
        const channelProfile = 1.0 - smoothstep(0.0, 1.0, normRiverDist);
        const bankTransition = 1.0 - smoothstep(0.82, 1.55, normRiverDist);
        const bedIrregularity = detailNoise.fbm(x * 0.032, z * 0.032, 2) * 0.35;
        const maxDepth = -g.river.depth + asymBias * 1.4 + bedIrregularity;
        height = lerp(height, 0.55, bankTransition * 0.68);
        height = lerp(height, maxDepth, Math.pow(channelProfile, 1.32));
      }

      // 6. Baía & Ilha Fluvial Central (arquétipo 'bay')
      if (g.bayFeature) {
        const bf = g.bayFeature;
        const bd = Math.hypot(x - bf.x, z - bf.z);
        const bayWarp = 0.86 + 0.14 * massifNoise.fbm(x * 0.016, z * 0.016, 2);
        const normBay = bd / (bf.outerR * bayWarp);
        if (normBay < 1.35) {
          const bayShore = 1.0 - smoothstep(0.84, 1.32, normBay);
          const bayBasin = 1.0 - smoothstep(0.32, 0.98, normBay);
          height = lerp(height, 0.65, bayShore * 0.72);
          height = Math.min(height, lerp(height, -bf.depth, Math.pow(bayBasin, 1.15)));
          effectiveWaterDist = Math.min(effectiveWaterDist, normBay * 15.0);

          const islWarp = 0.88 + 0.12 * detailNoise.fbm(x * 0.024, z * 0.024, 2);
          const normIsl = bd / (bf.islandR * islWarp);
          if (normIsl < 1.35) {
            const islMask = 1.0 - smoothstep(0.72, 1.30, normIsl);
            const islHeight = bf.islandH + microUndulation * 0.55;
            height = lerp(height, islHeight, Math.pow(islMask, 1.15));
          }
        }
      }

      // 7. Lagos Naturais (arquétipo 'lakes' e lagos ocasionais)
      for (let i = 0; i < g.lakes.length; i++) {
        const lk = g.lakes[i];
        const dx = x - lk.x;
        const dz = z - lk.z;
        const cosR = Math.cos(lk.rot);
        const sinR = Math.sin(lk.rot);
        const lx = (dx * cosR - dz * sinR) / lk.rx;
        const lz = (dx * sinR + dz * cosR) / lk.rz;
        const warp = 0.80 + 0.24 * massifNoise.fbm(x * 0.017 + i * 3.7, z * 0.017 - i * 2.3, 3);
        const normLake = Math.hypot(lx, lz) / warp;
        if (normLake < 1.5) {
          const shoreMask = 1.0 - smoothstep(0.82, 1.48, normLake);
          const basinMask = 1.0 - smoothstep(0.0, 1.0, normLake);
          height = lerp(height, 0.55 + microUndulation * 0.35, shoreMask * 0.7);
          const lakeBed = -lk.depth + detailNoise.fbm(x * 0.028, z * 0.028, 2) * 0.4;
          height = lerp(height, lakeBed, Math.pow(basinMask, 1.28));
          effectiveWaterDist = Math.min(effectiveWaterDist, normLake * 15.0);
        }
      }

      // 8. Mar & Costa (arquétipo 'coastal')
      if (g.coast && coastDist > -65.0) {
        const beachFlatten = smoothstep(-65.0, -5.0, coastDist);
        height = lerp(height, 1.35 + microUndulation * 0.35, beachFlatten * 0.78);
        if (coastDist > -16.0) {
          const seaDrop = smoothstep(-16.0, 62.0, coastDist);
          const seaFloor = -6.2 + detailNoise.fbm(x * 0.02, z * 0.02, 2) * 0.55;
          height = lerp(height, seaFloor, Math.pow(seaDrop, 1.15));
          const seaNorm = clamp(1.0 - coastDist / 26.0, 0.0, 2.0);
          effectiveWaterDist = Math.min(effectiveWaterDist, seaNorm * 15.0);
        }
      }

      return {
        height,
        riverDist: effectiveWaterDist,
        isWater: height < WATER_LEVEL + 0.02,
        river
      };
    }

    configureSeed(initialSeed);

    let heightGrid = null;
    const cols = TERRAIN_SEGMENTS + 1;
    let halfWorld = worldSize * 0.5;
    let cellSize = worldSize / TERRAIN_SEGMENTS;

    function getTerrainHeight(x, z) {
      if (heightGrid) {
        const fx = (x + halfWorld) / cellSize;
        const fz = (z + halfWorld) / cellSize;
        if (fx >= 0 && fx <= TERRAIN_SEGMENTS && fz >= 0 && fz <= TERRAIN_SEGMENTS) {
          const ix0 = Math.min(TERRAIN_SEGMENTS - 1, Math.floor(fx));
          const iz0 = Math.min(TERRAIN_SEGMENTS - 1, Math.floor(fz));
          const tx = fx - ix0;
          const tz = fz - iz0;
          const row0 = iz0 * cols;
          const row1 = (iz0 + 1) * cols;
          const h00 = heightGrid[row0 + ix0];
          const h10 = heightGrid[row0 + ix0 + 1];
          const h01 = heightGrid[row1 + ix0];
          const h11 = heightGrid[row1 + ix0 + 1];
          const top = h00 + (h10 - h00) * tx;
          const bot = h01 + (h11 - h01) * tx;
          return top + (bot - top) * tz;
        }
      }
      return getTerrainInfo(x, z).height;
    }

    function getTerrainSlope(x, z) {
      const e = 1.2;
      const hL = getTerrainHeight(x - e, z);
      const hR = getTerrainHeight(x + e, z);
      const hD = getTerrainHeight(x, z - e);
      const hU = getTerrainHeight(x, z + e);
      const dx = (hR - hL) / (2 * e);
      const dz = (hU - hD) / (2 * e);
      const ny = 1.0 / Math.sqrt(dx * dx + 1.0 + dz * dz);
      return 1.0 - ny;
    }

    /* ----------------------------------------------------------------------
       1. Malha Principal do Terreno
       ---------------------------------------------------------------------- */
    const terrainGeo = new THREE.PlaneGeometry(
      WORLD_SIZE,
      WORLD_SIZE,
      TERRAIN_SEGMENTS,
      TERRAIN_SEGMENTS
    );
    terrainGeo.rotateX(-Math.PI / 2);

    const posAttr = terrainGeo.attributes.position;
    const vertexCount = posAttr.count;
    const riverDistArray = new Float32Array(vertexCount);
    const aoArray = new Float32Array(vertexCount);
    const originalHeightGrid = new Float32Array(vertexCount);
    const rawHeights = new Float32Array(vertexCount);
    const vertX = new Float32Array(vertexCount);
    const vertZ = new Float32Array(vertexCount);
    for (let i = 0; i < vertexCount; i++) {
      vertX[i] = posAttr.getX(i);
      vertZ[i] = posAttr.getZ(i);
    }

    // Limitador de declive (erosão térmica): elimina paredes verticais e degraus bruscos
    function limitSlopes(h, iterations, maxDelta) {
      for (let it = 0; it < iterations; it++) {
        for (let iz = 0; iz < cols; iz++) {
          const row = iz * cols;
          for (let ix = 0; ix < cols; ix++) {
            const a = row + ix;
            if (ix + 1 < cols) {
              const b = a + 1;
              const d = h[a] - h[b];
              const ad = Math.abs(d);
              if (ad > maxDelta) {
                const ex = (ad - maxDelta) * 0.5 * Math.sign(d);
                h[a] -= ex;
                h[b] += ex;
              }
            }
            if (iz + 1 < cols) {
              const b = a + cols;
              const d = h[a] - h[b];
              const ad = Math.abs(d);
              if (ad > maxDelta) {
                const ex = (ad - maxDelta) * 0.5 * Math.sign(d);
                h[a] -= ex;
                h[b] += ex;
              }
            }
          }
        }
      }
    }

    // Arredonda cristas e topos (somente acima das planícies, preservando rio e várzea)
    function softenPeaks(h, passes) {
      const tmp = new Float32Array(h.length);
      for (let p = 0; p < passes; p++) {
        tmp.set(h);
        for (let iz = 1; iz < cols - 1; iz++) {
          const row = iz * cols;
          for (let ix = 1; ix < cols - 1; ix++) {
            const idx = row + ix;
            if (tmp[idx] < 3.0) continue;
            const avg = (tmp[idx - 1] + tmp[idx + 1] + tmp[idx - cols] + tmp[idx + cols]) * 0.25;
            h[idx] = lerp(tmp[idx], avg, 0.55);
          }
        }
      }
    }

    // Percentual do mapa realmente construível (terra firme e inclinação <= ~8°)
    function measureBuildable(h) {
      let buildable = 0;
      let water = 0;
      let total = 0;
      const maxGrad = 0.14;
      for (let iz = 1; iz < cols - 1; iz++) {
        const row = iz * cols;
        for (let ix = 1; ix < cols - 1; ix++) {
          const idx = row + ix;
          total++;
          if (h[idx] < WATER_LEVEL + 0.05) {
            water++;
            continue;
          }
          if (h[idx] < WATER_LEVEL + 0.4) continue;
          const gx = (h[idx + 1] - h[idx - 1]) / (2 * cellSize);
          const gz = (h[idx + cols] - h[idx - cols]) / (2 * cellSize);
          if (Math.hypot(gx, gz) <= maxGrad) buildable++;
        }
      }
      return { buildable: buildable / total, water: water / total };
    }

    function computeHeightField() {
      for (let i = 0; i < vertexCount; i++) {
        const info = getTerrainInfo(vertX[i], vertZ[i]);
        rawHeights[i] = info.height;
        riverDistArray[i] = info.riverDist;
      }
      const slopeCap = gen.archetype === 'alpine' ? cellSize * 0.92 : cellSize * 0.78;
      limitSlopes(rawHeights, 5, slopeCap);
      softenPeaks(rawHeights, 2);
      return measureBuildable(rawHeights);
    }

    // Gera o relevo garantindo ampla área construível conforme o arquétipo do mapa
    function generateBalancedHeightField() {
      gen.reliefScale = 1.0;
      let stats = null;
      let attempts = 0;
      const minB = gen.targetBuildMin || 0.56;
      const maxB = gen.targetBuildMax || 0.65;
      for (let attempt = 0; attempt < 8; attempt++) {
        attempts++;
        stats = computeHeightField();
        if (stats.buildable < minB && gen.reliefScale > (gen.archetype === 'alpine' ? 0.72 : 0.25)) {
          gen.reliefScale *= gen.archetype === 'alpine' ? 0.88 : 0.80;
          gen.plainAmp *= 0.9;
          continue;
        }
        if (stats.buildable > maxB && attempt < 5 && gen.reliefScale < 1.85) {
          gen.reliefScale *= 1.22;
          continue;
        }
        break;
      }
      mapStats.buildablePct = Math.round(stats.buildable * 1000) / 10;
      mapStats.waterPct = Math.round(stats.water * 1000) / 10;
      mapStats.attempts = attempts;
      mapStats.archetype = gen.archetype;
      mapStats.archetypeName = gen.archetypeName;

      for (let i = 0; i < vertexCount; i++) {
        const h = rawHeights[i];
        posAttr.setY(i, h);
        heightGrid[i] = h;
        originalHeightGrid[i] = h;
      }
    }

    function computeAllAO() {
      for (let iz = 0; iz < cols; iz++) {
        for (let ix = 0; ix < cols; ix++) {
          const idx = iz * cols + ix;
          const hCenter = heightGrid[idx];
          let sumNeighbors = 0;
          let count = 0;
          for (let dz = -1; dz <= 1; dz++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (dx === 0 && dz === 0) continue;
              const nx = clamp(ix + dx, 0, cols - 1);
              const nz = clamp(iz + dz, 0, cols - 1);
              sumNeighbors += heightGrid[nz * cols + nx];
              count++;
            }
          }
          const diff = sumNeighbors / count - hCenter;
          aoArray[idx] = clamp(1.0 - diff * 0.28, 0.48, 1.04);
        }
      }
    }

    heightGrid = new Float32Array(vertexCount);
    generateBalancedHeightField();

    function resetTerrainHeights() {
      for (let i = 0; i < vertexCount; i++) {
        heightGrid[i] = originalHeightGrid[i];
        posAttr.setY(i, originalHeightGrid[i]);
      }
      posAttr.needsUpdate = true;
      computeAllAO();
      if (terrainGeo.attributes.aAO) terrainGeo.attributes.aAO.needsUpdate = true;
      terrainGeo.computeVertexNormals();
      syncWaterBedRegion(-halfWorld, halfWorld, -halfWorld, halfWorld);
    }

    // Exporta apenas vértices alterados em relação à seed original (delta esparso em centímetros)
    function exportTerrainDeltas() {
      const deltas = [];
      for (let i = 0; i < vertexCount; i++) {
        const dhCm = Math.round((heightGrid[i] - originalHeightGrid[i]) * 100);
        if (Math.abs(dhCm) >= 2) {
          deltas.push(i, dhCm);
        }
      }
      return deltas;
    }

    function applyTerrainDeltas(deltas) {
      if (!Array.isArray(deltas) || deltas.length < 2) return false;
      let changed = false;
      for (let k = 0; k < deltas.length - 1; k += 2) {
        const idx = deltas[k];
        if (idx < 0 || idx >= vertexCount) continue;
        const newH = clamp(originalHeightGrid[idx] + deltas[k + 1] * 0.01, -6.5, 85.0);
        heightGrid[idx] = newH;
        posAttr.setY(idx, newH);
        changed = true;
      }
      if (changed) {
        posAttr.needsUpdate = true;
        computeAllAO();
        if (terrainGeo.attributes.aAO) terrainGeo.attributes.aAO.needsUpdate = true;
        terrainGeo.computeVertexNormals();
        syncWaterBedRegion(-halfWorld, halfWorld, -halfWorld, halfWorld);
      }
      return changed;
    }

    computeAllAO();

    terrainGeo.setAttribute('aRiverDist', new THREE.BufferAttribute(riverDistArray, 1));
    terrainGeo.setAttribute('aAO', new THREE.BufferAttribute(aoArray, 1));
    terrainGeo.computeVertexNormals();

    const terrainMat = Shaders.createTerrainMaterial(THREE, sharedUniforms);
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.name = 'Terrain';
    terrainMesh.receiveShadow = true;
    terrainMesh.castShadow = false; // Evita renderizar 37k triângulos extras no shadow map!
    worldGroup.add(terrainMesh);

    // Terraplenagem / Planificação suave do terreno sob e ao redor de estradas terrestres
    function gradeTerrainAlongSamples(samples, roadHalfWidth, shoulderWidth = 7.6) {
      if (!samples || samples.length < 2) return false;

      // Coleta apenas trechos apoiados em solo (nunca altera leito do rio sob pontes)
      const landSpans = [];
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;

      for (let i = 0; i < samples.length - 1; i++) {
        const a = samples[i];
        const b = samples[i + 1];
        if (a.isBridge || b.isBridge) continue;
        landSpans.push([a, b]);
        minX = Math.min(minX, a.x, b.x);
        maxX = Math.max(maxX, a.x, b.x);
        minZ = Math.min(minZ, a.z, b.z);
        maxZ = Math.max(maxZ, a.z, b.z);
      }
      if (landSpans.length === 0) return false;

      const outerR = roadHalfWidth + shoulderWidth;
      // Margem de 1 célula inteira do terreno (~2.6m) além da calçada garante que nenhum triângulo fure a pista!
      const coreR = roadHalfWidth + cellSize * 1.15;

      const ixMin = clamp(Math.floor((minX - outerR + halfWorld) / cellSize), 2, TERRAIN_SEGMENTS - 2);
      const ixMax = clamp(Math.ceil((maxX + outerR + halfWorld) / cellSize), 2, TERRAIN_SEGMENTS - 2);
      const izMin = clamp(Math.floor((minZ - outerR + halfWorld) / cellSize), 2, TERRAIN_SEGMENTS - 2);
      const izMax = clamp(Math.ceil((maxZ + outerR + halfWorld) / cellSize), 2, TERRAIN_SEGMENTS - 2);

      let modified = false;
      for (let iz = izMin; iz <= izMax; iz++) {
        const vz = -halfWorld + iz * cellSize;
        const row = iz * cols;
        for (let ix = ixMin; ix <= ixMax; ix++) {
          const idx = row + ix;
          const curH = heightGrid[idx];
          if (curH < WATER_LEVEL + 0.14) continue; // protege margens/leito do rio

          const vx = -halfWorld + ix * cellSize;
          let bestDistSq = outerR * outerR;
          let targetY = curH;
          let found = false;

          for (let s = 0; s < landSpans.length; s++) {
            const a = landSpans[s][0];
            const b = landSpans[s][1];
            const dx = b.x - a.x;
            const dz = b.z - a.z;
            const lenSq = dx * dx + dz * dz;
            const t = lenSq > 0.0001 ? clamp(((vx - a.x) * dx + (vz - a.z) * dz) / lenSq, 0, 1) : 0;
            const cx = a.x + dx * t;
            const cz = a.z + dz * t;
            const dSq = (vx - cx) * (vx - cx) + (vz - cz) * (vz - cz);
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              targetY = lerp(a.y, b.y, t) - 0.18;
              found = true;
            }
          }

          if (!found) continue;
          const dist = Math.sqrt(bestDistSq);
          let newH;
          if (dist <= coreR) {
            // Rebaixa qualquer morro acima da pista (e só preenche depressões dentro da própria faixa)
            newH = curH > targetY ? targetY : lerp(curH, targetY, 0.65);
          } else {
            const falloff = smoothstep(outerR, coreR, dist);
            // Na borda externa, nunca levanta o terreno acima do que já era para não soterrar vias vizinhas!
            newH = curH > targetY ? lerp(curH, targetY, falloff * 0.85) : curH;
          }

          newH = Math.max(WATER_LEVEL + 0.16, newH);
          if (Math.abs(newH - curH) > 0.002) {
            heightGrid[idx] = newH;
            posAttr.setY(idx, newH);
            modified = true;
          }
        }
      }

      if (modified) {
        posAttr.needsUpdate = true;
        terrainGeo.computeVertexNormals();
      }
      return modified;
    }

    // Rebaixa estritamente o terreno sob praças de cruzamentos (nunca levanta terra sobre vias vizinhas!)
    function gradeTerrainAtNode(cx, cz, targetRoadY, coreRadius, shoulderWidth = 7.5) {
      const coreR = coreRadius + cellSize * 1.15;
      const outerR = coreR + shoulderWidth;
      const targetY = targetRoadY - 0.22;

      const ixMin = clamp(Math.floor((cx - outerR + halfWorld) / cellSize), 2, TERRAIN_SEGMENTS - 2);
      const ixMax = clamp(Math.ceil((cx + outerR + halfWorld) / cellSize), 2, TERRAIN_SEGMENTS - 2);
      const izMin = clamp(Math.floor((cz - outerR + halfWorld) / cellSize), 2, TERRAIN_SEGMENTS - 2);
      const izMax = clamp(Math.ceil((cz + outerR + halfWorld) / cellSize), 2, TERRAIN_SEGMENTS - 2);

      let modified = false;
      for (let iz = izMin; iz <= izMax; iz++) {
        const vz = -halfWorld + iz * cellSize;
        const row = iz * cols;
        for (let ix = ixMin; ix <= ixMax; ix++) {
          const idx = row + ix;
          const curH = heightGrid[idx];
          if (curH < WATER_LEVEL + 0.14 || curH <= targetY) continue;

          const vx = -halfWorld + ix * cellSize;
          const dist = Math.hypot(vx - cx, vz - cz);
          if (dist > outerR) continue;

          let newH;
          if (dist <= coreR) {
            newH = targetY;
          } else {
            const falloff = smoothstep(outerR, coreR, dist);
            newH = lerp(curH, targetY, falloff * 0.85);
          }

          newH = Math.max(WATER_LEVEL + 0.16, newH);
          if (Math.abs(newH - curH) > 0.002) {
            heightGrid[idx] = newH;
            posAttr.setY(idx, newH);
            modified = true;
          }
        }
      }

      if (modified) {
        posAttr.needsUpdate = true;
        terrainGeo.computeVertexNormals();
      }
      return modified;
    }

    /* ----------------------------------------------------------------------
       2. Paredes Laterais Geológicas (Skirt 100% Selado nos Montes e Fundo)
       Conecta cada vértice exato da borda do terreno até SKIRT_BASE_Y (-26m)
       ---------------------------------------------------------------------- */
    let borderWallMesh = null;
    let riverCapMesh = null;

    function disposeBorderMesh(mesh) {
      if (!mesh) return;
      worldGroup.remove(mesh);
      if (mesh.geometry && mesh.geometry.dispose) mesh.geometry.dispose();
      if (mesh.material && mesh.material.dispose) mesh.material.dispose();
    }

    function buildSealedBorderWalls() {
      disposeBorderMesh(borderWallMesh);
      disposeBorderMesh(riverCapMesh);
      borderWallMesh = null;
      riverCapMesh = null;

      const positions = [];
      const normals = [];
      const colors = [];

      const colMountainCrust = new THREE.Color(0x4b4e50);
      const colSoilCrust = new THREE.Color(0x3d3429);
      const colMidStrata = new THREE.Color(0x2a2b2e);
      const colDeepBedrock = new THREE.Color(0x16191d);
      const tmpTopA = new THREE.Color();
      const tmpTopB = new THREE.Color();

      function pushVertex(x, y, z, nx, ny, nz, col) {
        positions.push(x, y, z);
        normals.push(nx, ny, nz);
        colors.push(col.r, col.g, col.b);
      }

      function pushQuad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, nx, ny, nz, colTopA, colTopB, colBotA, colBotB) {
        // Triângulo 1: A -> C -> D
        pushVertex(ax, ay, az, nx, ny, nz, colTopA);
        pushVertex(cx, cy, cz, nx, ny, nz, colBotA);
        pushVertex(dx, dy, dz, nx, ny, nz, colBotB);
        // Triângulo 2: A -> D -> B
        pushVertex(ax, ay, az, nx, ny, nz, colTopA);
        pushVertex(dx, dy, dz, nx, ny, nz, colBotB);
        pushVertex(bx, by, bz, nx, ny, nz, colTopB);
      }

      function topCrustColor(heightY, target) {
        const rockMix = smoothstep(3.5, 11.0, heightY);
        return target.copy(colSoilCrust).lerp(colMountainCrust, rockMix);
      }

      function buildEdgeStrip(indexGetter, nx, nz) {
        for (let i = 0; i < TERRAIN_SEGMENTS; i++) {
          const idx0 = indexGetter(i);
          const idx1 = indexGetter(i + 1);

          const x0 = posAttr.getX(idx0);
          const y0 = posAttr.getY(idx0);
          const z0 = posAttr.getZ(idx0);

          const x1 = posAttr.getX(idx1);
          const y1 = posAttr.getY(idx1);
          const z1 = posAttr.getZ(idx1);

          const midY0 = Math.max(y0 - 2.6, SKIRT_BASE_Y + 4.0);
          const midY1 = Math.max(y1 - 2.6, SKIRT_BASE_Y + 4.0);

          topCrustColor(y0, tmpTopA);
          topCrustColor(y1, tmpTopB);

          // Faixa superior (crosta de terra/rocha colada nos montes sem qualquer fresta)
          pushQuad(
            x0, y0, z0,
            x1, y1, z1,
            x0, midY0, z0,
            x1, midY1, z1,
            nx, 0, nz,
            tmpTopA, tmpTopB, colMidStrata, colMidStrata
          );

          // Faixa inferior (rocha matriz escura até a base profunda do bloco)
          pushQuad(
            x0, midY0, z0,
            x1, midY1, z1,
            x0, SKIRT_BASE_Y, z0,
            x1, SKIRT_BASE_Y, z1,
            nx, 0, nz,
            colMidStrata, colMidStrata, colDeepBedrock, colDeepBedrock
          );
        }
      }

      // 4 paredes percorrendo o perímetro em sentido anti-horário visto de cima (+Y)
      // Oeste (ix = 0, iz: 0 -> N), normal (-1, 0, 0)
      buildEdgeStrip((i) => i * cols + 0, -1, 0);
      // Sul (iz = N, ix: 0 -> N), normal (0, 0, +1)
      buildEdgeStrip((i) => TERRAIN_SEGMENTS * cols + i, 0, 1);
      // Leste (ix = N, iz: N -> 0), normal (+1, 0, 0)
      buildEdgeStrip((i) => (TERRAIN_SEGMENTS - i) * cols + TERRAIN_SEGMENTS, 1, 0);
      // Norte (iz = 0, ix: N -> 0), normal (0, 0, -1)
      buildEdgeStrip((i) => 0 * cols + (TERRAIN_SEGMENTS - i), 0, -1);

      // Tampa inferior sólida fechando 100% a base do bloco
      const half = worldSize * 0.5;
      pushQuad(
        -half, SKIRT_BASE_Y,  half,
         half, SKIRT_BASE_Y,  half,
        -half, SKIRT_BASE_Y, -half,
         half, SKIRT_BASE_Y, -half,
        0, -1, 0,
        colDeepBedrock, colDeepBedrock, colDeepBedrock, colDeepBedrock
      );

      const skirtGeo = new THREE.BufferGeometry();
      skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      skirtGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      skirtGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      skirtGeo.computeBoundingSphere();

      const skirtMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.94,
        metalness: 0.02,
        side: THREE.DoubleSide // Garante bloqueio visual absoluto por fora e por dentro
      });

      const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
      skirtMesh.name = 'TerrainBorderWalls';
      skirtMesh.receiveShadow = true;
      worldGroup.add(skirtMesh);
      borderWallMesh = skirtMesh;

      // Fechamento lateral da lâmina d'água nas 4 bordas (rios e costas marítimas em qualquer direção)
      const waterCapVerts = [];
      const waterCapNorms = [];
      function addWaterEdgeCap(edgeGetter, nx, nz) {
        for (let i = 0; i < TERRAIN_SEGMENTS; i++) {
          const idx0 = edgeGetter(i);
          const idx1 = edgeGetter(i + 1);
          const y0 = posAttr.getY(idx0);
          const y1 = posAttr.getY(idx1);
          if (y0 >= WATER_LEVEL && y1 >= WATER_LEVEL) continue;

          const x0 = posAttr.getX(idx0);
          const z0 = posAttr.getZ(idx0);
          const x1 = posAttr.getX(idx1);
          const z1 = posAttr.getZ(idx1);
          const b0 = Math.min(y0, WATER_LEVEL);
          const b1 = Math.min(y1, WATER_LEVEL);

          waterCapVerts.push(
            x0, WATER_LEVEL, z0,
            x0, b0, z0,
            x1, b1, z1,
            x0, WATER_LEVEL, z0,
            x1, b1, z1,
            x1, WATER_LEVEL, z1
          );
          for (let k = 0; k < 6; k++) waterCapNorms.push(nx, 0, nz);
        }
      }
      addWaterEdgeCap((i) => TERRAIN_SEGMENTS * cols + i, 0, 1);                      // Sul
      addWaterEdgeCap((i) => (TERRAIN_SEGMENTS - i), 0, -1);                         // Norte
      addWaterEdgeCap((i) => i * cols + 0, -1, 0);                                   // Oeste
      addWaterEdgeCap((i) => (TERRAIN_SEGMENTS - i) * cols + TERRAIN_SEGMENTS, 1, 0); // Leste

      if (waterCapVerts.length > 0) {
        const capGeo = new THREE.BufferGeometry();
        capGeo.setAttribute('position', new THREE.Float32BufferAttribute(waterCapVerts, 3));
        capGeo.setAttribute('normal', new THREE.Float32BufferAttribute(waterCapNorms, 3));
        const capMat = new THREE.MeshStandardMaterial({
          color: 0x163242,
          roughness: 0.25,
          transparent: true,
          opacity: 0.88,
          side: THREE.DoubleSide
        });
        const capMesh = new THREE.Mesh(capGeo, capMat);
        capMesh.name = 'RiverBorderCap';
        capMesh.renderOrder = 2;
        worldGroup.add(capMesh);
        riverCapMesh = capMesh;
      }
    }

    buildSealedBorderWalls();

    /* ----------------------------------------------------------------------
       3. Malha Global da Água (alinhada 1:1 com TERRAIN_SEGMENTS = sem triângulos cruzando margens!)
       ---------------------------------------------------------------------- */
    const waterSegs = TERRAIN_SEGMENTS;
    const waterGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, waterSegs, waterSegs);
    waterGeo.rotateX(-Math.PI / 2);

    const wPos = waterGeo.attributes.position;
    const bedHeightArr = new Float32Array(wPos.count);
    const flowDirArr = new Float32Array(wPos.count * 2);
    const waterCols = waterSegs + 1;
    let waterCell = worldSize / waterSegs;

    function fillWaterFlowAndBed() {
      for (let i = 0; i < wPos.count; i++) {
        const worldX = wPos.getX(i);
        const z = wPos.getZ(i);
        wPos.setY(i, WATER_LEVEL);
        const river = getRiverData(z);
        bedHeightArr[i] = getTerrainHeight(worldX, z);
        flowDirArr[i * 2] = river.flowX;
        flowDirArr[i * 2 + 1] = river.flowZ;
      }
    }
    fillWaterFlowAndBed();

    const bedHeightAttr = new THREE.BufferAttribute(bedHeightArr, 1);
    const flowDirAttr = new THREE.BufferAttribute(flowDirArr, 2);
    waterGeo.setAttribute('aBedHeight', bedHeightAttr);
    waterGeo.setAttribute('aFlowDir', flowDirAttr);
    waterGeo.computeBoundingSphere();

    function syncWaterBedRegion(minX, maxX, minZ, maxZ) {
      const ix0 = clamp(Math.floor((minX + halfWorld) / waterCell) - 1, 0, waterSegs);
      const ix1 = clamp(Math.ceil((maxX + halfWorld) / waterCell) + 1, 0, waterSegs);
      const iz0 = clamp(Math.floor((minZ + halfWorld) / waterCell) - 1, 0, waterSegs);
      const iz1 = clamp(Math.ceil((maxZ + halfWorld) / waterCell) + 1, 0, waterSegs);

      for (let iz = iz0; iz <= iz1; iz++) {
        const vz = -halfWorld + iz * waterCell;
        const row = iz * waterCols;
        for (let ix = ix0; ix <= ix1; ix++) {
          const vx = -halfWorld + ix * waterCell;
          bedHeightArr[row + ix] = getTerrainHeight(vx, vz);
        }
      }
      bedHeightAttr.needsUpdate = true;
    }

    // Ferramenta de Edição de Relevo (Terraforming em tempo real com proteção a construções)
    function applyTerraformBrush({ mode, cx, cz, radius, dt, targetY = 0, isProtectedFn = null }) {
      const ixMin = clamp(Math.floor((cx - radius + halfWorld) / cellSize), 2, TERRAIN_SEGMENTS - 2);
      const ixMax = clamp(Math.ceil((cx + radius + halfWorld) / cellSize), 2, TERRAIN_SEGMENTS - 2);
      const izMin = clamp(Math.floor((cz - radius + halfWorld) / cellSize), 2, TERRAIN_SEGMENTS - 2);
      const izMax = clamp(Math.ceil((cz + radius + halfWorld) / cellSize), 2, TERRAIN_SEGMENTS - 2);

      // Snapshot necessário para o pincel Suavizar (Laplaciano)
      const prevCopy = mode === 'smooth' ? heightGrid.slice() : null;
      const rate = clamp(dt, 0.008, 0.06);
      let modified = false;

      for (let iz = izMin; iz <= izMax; iz++) {
        const vz = -halfWorld + iz * cellSize;
        const row = iz * cols;
        for (let ix = ixMin; ix <= ixMax; ix++) {
          const vx = -halfWorld + ix * cellSize;
          const dist = Math.hypot(vx - cx, vz - cz);
          if (dist > radius) continue;
          if (isProtectedFn && isProtectedFn(vx, vz)) continue;

          const idx = row + ix;
          const curH = heightGrid[idx];
          const falloff = smoothstep(radius, 0, dist);
          let newH = curH;

          if (mode === 'raise') {
            newH = clamp(curH + falloff * 11.5 * rate, -5.5, 85.0);
          } else if (mode === 'lower') {
            newH = clamp(curH - falloff * 11.5 * rate, -5.5, 85.0);
          } else if (mode === 'level') {
            const blend = clamp(falloff * 6.5 * rate, 0, 1);
            newH = clamp(lerp(curH, targetY, blend), -5.5, 85.0);
          } else if (mode === 'smooth') {
            const avg =
              (prevCopy[idx - 1] +
                prevCopy[idx + 1] +
                prevCopy[idx - cols] +
                prevCopy[idx + cols]) *
              0.25;
            const blend = clamp(falloff * 7.5 * rate, 0, 1);
            newH = lerp(curH, avg, blend);
          }

          if (Math.abs(newH - curH) > 0.001) {
            heightGrid[idx] = newH;
            posAttr.setY(idx, newH);
            modified = true;
          }
        }
      }

      if (modified) {
        // Recalcula AO topográfica na região editada + normais + profundidade do shader da água!
        const aoAttr = terrainGeo.attributes.aAO;
        const aIx0 = Math.max(1, ixMin - 1);
        const aIx1 = Math.min(TERRAIN_SEGMENTS - 1, ixMax + 1);
        const aIz0 = Math.max(1, izMin - 1);
        const aIz1 = Math.min(TERRAIN_SEGMENTS - 1, izMax + 1);
        for (let iz = aIz0; iz <= aIz1; iz++) {
          const r = iz * cols;
          for (let ix = aIx0; ix <= aIx1; ix++) {
            const idx = r + ix;
            const avg =
              (heightGrid[idx - 1] +
                heightGrid[idx + 1] +
                heightGrid[idx - cols] +
                heightGrid[idx + cols]) *
              0.25;
            aoArray[idx] = clamp(1.0 - (avg - heightGrid[idx]) * 0.30, 0.48, 1.04);
          }
        }
        posAttr.needsUpdate = true;
        if (aoAttr) aoAttr.needsUpdate = true;
        terrainGeo.computeVertexNormals();
        syncWaterBedRegion(cx - radius - 4, cx + radius + 4, cz - radius - 4, cz + radius + 4);
      }

      return {
        modified,
        minX: cx - radius - 2,
        maxX: cx + radius + 2,
        minZ: cz - radius - 2,
        maxZ: cz + radius + 2
      };
    }

    const waterMat = Shaders.createWaterMaterial(THREE, sharedUniforms);
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.name = 'RiverWater';
    waterMesh.renderOrder = 2;
    worldGroup.add(waterMesh);

    function applyMapScaleGeometry(scaleInput) {
      const nextScale = scaleInput === 2 || scaleInput === 4 ? scaleInput : 1;
      if (nextScale === mapScale) return false;
      mapScale = nextScale;
      worldSize = WORLD_SIZE * mapScale;
      halfWorld = worldSize * 0.5;
      cellSize = worldSize / TERRAIN_SEGMENTS;
      waterCell = worldSize / waterSegs;

      // Recalcula coordenadas X/Z da malha do terreno para o novo tamanho (mantendo 196x196 segmentos)
      for (let iz = 0; iz < cols; iz++) {
        const wz = -halfWorld + iz * cellSize;
        const row = iz * cols;
        for (let ix = 0; ix < cols; ix++) {
          const i = row + ix;
          const wx = -halfWorld + ix * cellSize;
          vertX[i] = wx;
          vertZ[i] = wz;
          posAttr.setX(i, wx);
          posAttr.setZ(i, wz);
        }
      }

      // Recalcula coordenadas X/Z da malha de água para cobrir 100% do novo mapa
      for (let iz = 0; iz < waterCols; iz++) {
        const wz = -halfWorld + iz * waterCell;
        const row = iz * waterCols;
        for (let ix = 0; ix < waterCols; ix++) {
          const i = row + ix;
          const wx = -halfWorld + ix * waterCell;
          wPos.setX(i, wx);
          wPos.setZ(i, wz);
        }
      }
      wPos.needsUpdate = true;
      waterGeo.computeBoundingSphere();

      // Expande volume da câmera de sombra proporcionalmente (com limite para manter nitidez)
      if (sunLight && sunLight.shadow && sunLight.shadow.camera) {
        const sb = 295 * Math.min(2.2, mapScale);
        sunLight.shadow.camera.left = -sb;
        sunLight.shadow.camera.right = sb;
        sunLight.shadow.camera.top = sb;
        sunLight.shadow.camera.bottom = -sb;
        sunLight.shadow.camera.far = 920 * Math.min(2.2, mapScale);
        sunLight.shadow.camera.updateProjectionMatrix();
      }
      return true;
    }

    // Gera um mapa totalmente novo a partir de uma seed e escala (1x = 640m, 2x = 1280m, 4x = 2560m)
    function regenerate(seedInput, scaleInput = 1) {
      applyMapScaleGeometry(Number(scaleInput) || 1);
      configureSeed(seedInput);
      generateBalancedHeightField();
      computeAllAO();
      posAttr.needsUpdate = true;
      terrainGeo.attributes.aRiverDist.needsUpdate = true;
      terrainGeo.attributes.aAO.needsUpdate = true;
      terrainGeo.computeVertexNormals();
      if (terrainGeo.computeBoundingSphere) terrainGeo.computeBoundingSphere();
      if (terrainGeo.computeBoundingBox) terrainGeo.computeBoundingBox();

      fillWaterFlowAndBed();
      bedHeightAttr.needsUpdate = true;
      flowDirAttr.needsUpdate = true;
      if (waterGeo.computeBoundingSphere) waterGeo.computeBoundingSphere();

      buildSealedBorderWalls();
      if (renderer && renderer.shadowMap) renderer.shadowMap.needsUpdate = true;
      return { seed: currentSeed, mapScale, worldSize, ...mapStats };
    }

    /* ----------------------------------------------------------------------
       4. Domo do Céu Atmosférico + Iluminação PBR Otimizada (Escala 640x640)
       ---------------------------------------------------------------------- */
    const skyGeo = new THREE.SphereGeometry(50, 32, 20);
    const skyMat = Shaders.createSkyMaterial(THREE, sharedUniforms, false);
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    skyMesh.name = 'AtmosphericSky';
    skyMesh.frustumCulled = false;
    skyMesh.renderOrder = 1;
    worldGroup.add(skyMesh);

    const hemiLight = new THREE.HemisphereLight(0x8cb4d8, 0x4d523d, 0.80);
    worldGroup.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.55);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 20;
    sunLight.shadow.camera.far = 920;
    const shadowBound = 295;
    sunLight.shadow.camera.left = -shadowBound;
    sunLight.shadow.camera.right = shadowBound;
    sunLight.shadow.camera.top = shadowBound;
    sunLight.shadow.camera.bottom = -shadowBound;
    sunLight.shadow.bias = -0.00045;
    sunLight.shadow.normalBias = 0.05;
    worldGroup.add(sunLight);
    worldGroup.add(sunLight.target);

    const fillLight = new THREE.DirectionalLight(0x90b4d4, 0.32);
    worldGroup.add(fillLight);

    // Environment Map PBR leve gerado sob demanda
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    pmremGenerator.compileEquirectangularShader();
    const envSkyMat = Shaders.createSkyMaterial(THREE, sharedUniforms, true);
    const envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(40, 16, 12), envSkyMat));
    let envRenderTarget = null;
    let pmremTimer = null;

    function rebuildEnvironment(scene) {
      if (envRenderTarget) envRenderTarget.dispose();
      envRenderTarget = pmremGenerator.fromScene(envScene, 0.04);
      if (scene) {
        scene.environment = envRenderTarget.texture;
        scene.environmentIntensity = 0.42;
      }
    }

    let lastShadowSunDir = new THREE.Vector3(0, 1, 0);
    let lastEnvHours = -99;

    const cDayZenith = new THREE.Color(0x284b6e);
    const cDayMid = new THREE.Color(0x5b84a8);
    const cDayHorizon = new THREE.Color(0xb6c8d4);
    const cDaySun = new THREE.Color(0xfff4df);

    const cSunsetZenith = new THREE.Color(0x273052);
    const cSunsetMid = new THREE.Color(0x8c5666);
    const cSunsetHorizon = new THREE.Color(0xe59058);
    const cSunsetSun = new THREE.Color(0xff9c52);

    const cNightZenith = new THREE.Color(0x070d19);
    const cNightMid = new THREE.Color(0x101c2f);
    const cNightHorizon = new THREE.Color(0x18273c);
    const cMoonCol = new THREE.Color(0x9ab8dc);

    const tmpZenith = new THREE.Color();
    const tmpMid = new THREE.Color();
    const tmpHorizon = new THREE.Color();
    const tmpSun = new THREE.Color();
    const tmpGround = new THREE.Color();
    const tmpHemiSky = new THREE.Color();
    const tmpHemiGnd = new THREE.Color();
    const tmpShallow = new THREE.Color();
    const tmpDeep = new THREE.Color();
    const tmpColShallowNight = new THREE.Color(0x162936);
    const tmpColDeepNight = new THREE.Color(0x09131e);
    const tmpColHemiTw = new THREE.Color(0xd48e76);
    const tmpColHemiNt = new THREE.Color(0x283e5e);
    const tmpColGndNt = new THREE.Color(0x131822);
    const tmpSunDir = new THREE.Vector3();
    const tmpLightDir = new THREE.Vector3();
    let perfMode = false;

    function setPerformanceMode(enabled) {
      perfMode = Boolean(enabled);
      sunLight.castShadow = !perfMode;
      terrainMesh.receiveShadow = !perfMode;
    }

    // Ciclo completo de 24h (Dia / Pôr do Sol / Noite) otimizado para baixo uso de GPU!
    function updateTimeOfDay(hours, scene, forceImmediate = false) {
      const h = ((hours % 24) + 24) % 24;

      // Arco solar natural: nasce ~06:00, pico 12:30, põe-se ~19:00
      const sunPhase = ((h - 6.0) / 13.0) * Math.PI; // 0 em 06:00, pi/2 em 12:30, pi em 19:00
      const rawSunY = Math.sin(sunPhase);
      const sunElev = Math.max(-0.22, rawSunY) * 0.92;
      const sunAzim = THREE.MathUtils.degToRad(lerp(-58, 128, clamp((h - 5.5) / 14.0, 0, 1)));

      const horizLen = Math.sqrt(Math.max(0.001, 1.0 - sunElev * sunElev));
      const sunDir = tmpSunDir.set(
        horizLen * Math.cos(sunAzim),
        sunElev,
        horizLen * Math.sin(sunAzim)
      ).normalize();

      sharedUniforms.uSunDirection.value.copy(sunDir);

      // Fatores suaves de pôr/nascer do sol e noite
      const nightFactor = 1.0 - smoothstep(-0.06, 0.16, rawSunY);
      const twilightFactor = Math.exp(-Math.pow((rawSunY - 0.08) / 0.24, 2.0));
      sharedUniforms.uNightFactor.value = nightFactor;

      // Interpola cores do céu (Dia -> Pôr do Sol -> Noite)
      tmpZenith.copy(cDayZenith).lerp(cSunsetZenith, twilightFactor).lerp(cNightZenith, nightFactor);
      tmpMid.copy(cDayMid).lerp(cSunsetMid, twilightFactor).lerp(cNightMid, nightFactor);
      tmpHorizon.copy(cDayHorizon).lerp(cSunsetHorizon, twilightFactor * 0.92).lerp(cNightHorizon, nightFactor);
      tmpSun.copy(cDaySun).lerp(cSunsetSun, twilightFactor).lerp(cMoonCol, nightFactor);
      tmpGround.copy(tmpHorizon).multiplyScalar(0.72);

      skyMat.uniforms.uZenithColor.value.copy(tmpZenith);
      skyMat.uniforms.uMidSkyColor.value.copy(tmpMid);
      skyMat.uniforms.uHorizonColor.value.copy(tmpHorizon);
      skyMat.uniforms.uSunWarmTint.value.copy(tmpSun);
      skyMat.uniforms.uGroundColor.value.copy(tmpGround);

      envSkyMat.uniforms.uZenithColor.value.copy(tmpZenith);
      envSkyMat.uniforms.uMidSkyColor.value.copy(tmpMid);
      envSkyMat.uniforms.uHorizonColor.value.copy(tmpHorizon);
      envSkyMat.uniforms.uSunWarmTint.value.copy(tmpSun);

      // Atualiza reflexos e cores da água do rio coerentes com o horário
      waterMat.uniforms.uSkyZenith.value.copy(tmpZenith);
      waterMat.uniforms.uSkyHorizon.value.copy(tmpHorizon);
      waterMat.uniforms.uSunSpecularColor.value.copy(tmpSun);
      tmpShallow.setHex(0x3b635e).lerp(tmpColShallowNight, nightFactor);
      tmpDeep.setHex(0x132b3a).lerp(tmpColDeepNight, nightFactor);
      waterMat.uniforms.uShallowColor.value.copy(tmpShallow);
      waterMat.uniforms.uDeepColor.value.copy(tmpDeep);

      // Luz direcional (Sol de dia/pôr do sol, Lua suave à noite)
      const lightDir =
        nightFactor > 0.72
          ? tmpLightDir.set(-sunDir.x, Math.max(0.38, -sunDir.y + 0.35), -sunDir.z).normalize()
          : tmpLightDir.set(sunDir.x, Math.max(0.14, sunDir.y), sunDir.z).normalize();

      sunLight.position.copy(lightDir).multiplyScalar(360);
      sunLight.target.position.set(0, 0, 0);
      sunLight.color.copy(tmpSun);
      sunLight.intensity = lerp(lerp(2.65, 1.95, twilightFactor), 0.55, nightFactor);

      tmpHemiSky.setHex(0x8cb4d8).lerp(tmpColHemiTw, twilightFactor * 0.65).lerp(tmpColHemiNt, nightFactor);
      tmpHemiGnd.setHex(0x4d523d).lerp(tmpColGndNt, nightFactor);
      hemiLight.color.copy(tmpHemiSky);
      hemiLight.groundColor.copy(tmpHemiGnd);
      hemiLight.intensity = lerp(0.82, 0.34, nightFactor);

      fillLight.position.set(-lightDir.x * 120, 65, -lightDir.z * 120);
      fillLight.intensity = lerp(0.32, 0.16, nightFactor);

      // Neblina atmosférica acompanha o horizonte
      sharedUniforms.uFogColor.value.copy(tmpHorizon);
      if (scene) {
        if (scene.fog) scene.fog.color.copy(tmpHorizon);
        scene.background = tmpHorizon;
        scene.environmentIntensity = lerp(0.42, 0.22, nightFactor);
      }

      // Atualiza shadow map SOMENTE quando o sol/lua gira >= 2.5° e sombras estão ativas
      if (!perfMode) {
        const angleDiff = lastShadowSunDir.dot(lightDir);
        if (forceImmediate || angleDiff < 0.999) {
          lastShadowSunDir.copy(lightDir);
          renderer.shadowMap.needsUpdate = true;
        }
      }

      if (!perfMode && (forceImmediate || Math.abs(h - lastEnvHours) >= 0.75)) {
        lastEnvHours = h;
        clearTimeout(pmremTimer);
        if (forceImmediate) {
          rebuildEnvironment(scene);
        } else {
          pmremTimer = setTimeout(() => rebuildEnvironment(scene), 60);
        }
      }

      const phaseLabel =
        nightFactor > 0.65
          ? 'Noite'
          : twilightFactor > 0.38
          ? h < 12
            ? 'Amanhecer'
            : 'Pôr do Sol'
          : 'Dia';

      return { nightFactor, phaseLabel };
    }

    function updateSunElevation(elevationDeg, scene, immediateEnv = false) {
      // Mapeia compatibilidade legada para hora equivalente
      const hours = lerp(6.2, 12.5, clamp((elevationDeg - 10) / 62, 0, 1));
      return updateTimeOfDay(hours, scene, immediateEnv);
    }

    return {
      get WORLD_SIZE() {
        return worldSize;
      },
      get mapScale() {
        return mapScale;
      },
      getMapScale: () => mapScale,
      WATER_LEVEL,
      worldGroup,
      terrainMesh,
      waterMesh,
      skyMesh,
      getTerrainInfo,
      getTerrainHeight,
      getTerrainSlope,
      getRiverData,
      gradeTerrainAlongSamples,
      gradeTerrainAtNode,
      applyTerraformBrush,
      syncWaterBedRegion,
      resetTerrainHeights,
      exportTerrainDeltas,
      applyTerrainDeltas,
      regenerate,
      setPerformanceMode,
      getSeed: () => currentSeed,
      getSeedHash: () => currentSeedHash,
      getArchetype: () => (gen ? gen.archetype : 'meander'),
      getBayFeature: () => (gen && gen.bayFeature ? { ...gen.bayFeature } : null),
      getMapStats: () => ({ seed: currentSeed, mapScale, worldSize, ...mapStats }),
      updateTimeOfDay,
      updateSunElevation
    };
  }

  window.MiniSkylines.World = {
    WORLD_SIZE,
    WATER_LEVEL,
    MAP_ARCHETYPES,
    getArchetypeForSeed,
    findSeedForArchetype,
    createWorld
  };
})();
