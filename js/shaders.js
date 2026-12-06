/* ==========================================================================
   MiniSkylines — Shaders Customizados GLSL (Versão Alta Performance GPU)
   - Usa DataTexture procedural 100% gerada em código (zero FBM pesado por pixel)
   - Céu renderizado no plano de fundo com Early-Z (sem overdraw atrás do terreno)
   ========================================================================== */
(function () {
  window.MiniSkylines = window.MiniSkylines || {};

  // Gera textura 256x256 RGBA perfeitamente seamless (periódica) 100% via código em ~4ms
  function createProceduralNoiseTexture(THREE) {
    const size = 256;
    const data = new Uint8Array(size * size * 4);

    function hash2(ix, iy, seed) {
      let n = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
      n = (n ^ (n >>> 13)) | 0;
      n = Math.imul(n, 1274126177);
      return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
    }

    function periodicNoise(u, v, period, seed) {
      const px = u * period;
      const py = v * period;
      const ix = Math.floor(px);
      const iy = Math.floor(py);
      const fx = px - ix;
      const fy = py - iy;

      const ux = fx * fx * (3.0 - 2.0 * fx);
      const uy = fy * fy * (3.0 - 2.0 * fy);

      const x0 = ((ix % period) + period) % period;
      const y0 = ((iy % period) + period) % period;
      const x1 = (x0 + 1) % period;
      const y1 = (y0 + 1) % period;

      const a = hash2(x0, y0, seed);
      const b = hash2(x1, y0, seed);
      const c = hash2(x0, y1, seed);
      const d = hash2(x1, y1, seed);

      const top = a + (b - a) * ux;
      const bot = c + (d - c) * ux;
      return top + (bot - top) * uy;
    }

    function periodicFbm(u, v, basePeriod, octaves, seed) {
      let sum = 0;
      let amp = 0.5;
      let norm = 0;
      let p = basePeriod;
      for (let o = 0; o < octaves; o++) {
        sum += amp * periodicNoise(u, v, p, seed + o * 31);
        norm += amp;
        p *= 2;
        amp *= 0.5;
      }
      return sum / norm;
    }

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const idx = (y * size + x) * 4;

        const r = periodicFbm(u, v, 5, 4, 101);  // FBM orgânico primário
        const g = periodicFbm(u, v, 7, 4, 509);  // FBM orgânico secundário desacoplado
        const b = periodicFbm(u, v, 18, 3, 919); // Micro-grão e espuma costeira
        const a = periodicNoise(u, v, 32, 1337); // Detalhe fino de alta frequência

        data[idx] = Math.round(r * 255);
        data[idx + 1] = Math.round(g * 255);
        data[idx + 2] = Math.round(b * 255);
        data[idx + 3] = Math.round(a * 255);
      }
    }

    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
  }

  /* ------------------------------------------------------------------------
     1. SHADER DO CÉU ATMOSFÉRICO (Com Early-Z no far plane para zero overdraw)
     ------------------------------------------------------------------------ */
  function createSkyMaterial(THREE, sharedUniforms, isEnvPass = false) {
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: !isEnvPass,
      depthFunc: THREE.LessEqualDepth,
      toneMapped: true,
      uniforms: {
        uSunDirection: sharedUniforms.uSunDirection,
        uTime: sharedUniforms.uTime,
        uNightFactor: sharedUniforms.uNightFactor,
        uNoiseTex: sharedUniforms.uNoiseTex,
        uZenithColor: { value: new THREE.Color(0x284b6e) },
        uMidSkyColor: { value: new THREE.Color(0x5b84a8) },
        uHorizonColor: { value: new THREE.Color(0xbacbd6) },
        uSunWarmTint: { value: new THREE.Color(0xffdfa8) },
        uGroundColor: { value: new THREE.Color(0x8899a4) }
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = position;
          ${
            isEnvPass
              ? 'gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);'
              : `
                // Ignora translação e projeta exatamente no far plane (z = w) para aproveitar Early-Z
                mat4 rotView = viewMatrix;
                rotView[3] = vec4(0.0, 0.0, 0.0, 1.0);
                vec4 clipPos = projectionMatrix * rotView * vec4(position, 1.0);
                gl_Position = clipPos.xyww;
              `
          }
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDirection;
        uniform float uTime;
        uniform float uNightFactor;
        uniform sampler2D uNoiseTex;
        uniform vec3 uZenithColor;
        uniform vec3 uMidSkyColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunWarmTint;
        uniform vec3 uGroundColor;

        varying vec3 vWorldDir;

        float starHash(vec2 p) {
          p = fract(p * vec2(234.34, 435.345));
          p += dot(p, p + 34.23);
          return fract(p.x * p.y);
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          vec3 sunDir = normalize(uSunDirection);

          float up = clamp(dir.y, 0.0, 1.0);
          float oms = 1.0 - up;
          float horizonBand = oms * oms * oms;

          vec3 sky = mix(uMidSkyColor, uZenithColor, smoothstep(0.10, 0.86, sqrt(up)));
          sky = mix(sky, uHorizonColor, horizonBand);

          float dayVisibility = 1.0 - smoothstep(0.55, 0.92, uNightFactor);
          float sunDot = max(dot(dir, sunDir), 0.0);
          float s2 = sunDot * sunDot;
          float s4 = s2 * s2;
          float lowSunFactor = 1.0 - clamp(sunDir.y * 1.35, 0.0, 1.0);
          vec3 warmGlow = uSunWarmTint * (0.24 + 0.65 * lowSunFactor) * dayVisibility;
          sky += warmGlow * (s4 * sunDot) * (0.35 + 0.65 * horizonBand);

          // Nuvens cirrus leves (escuras à noite, douradas no pôr do sol)
          if (dir.y > 0.02) {
            vec2 cloudUV = dir.xz / (dir.y + 0.18) * 0.14 + vec2(uTime * 0.0008, uTime * 0.0003);
            vec2 nSample = texture2D(uNoiseTex, cloudUV).rg;
            float wisps = smoothstep(0.53, 0.80, nSample.r * 0.68 + nSample.g * 0.35);
            float altitudeMask = smoothstep(0.02, 0.22, dir.y) * (1.0 - horizonBand * 0.75);
            vec3 dayCloud = mix(vec3(0.84, 0.88, 0.92), uSunWarmTint * 1.08, s2 * sunDot * 0.55 + lowSunFactor * 0.35);
            vec3 nightCloud = vec3(0.08, 0.13, 0.21);
            vec3 cloudCol = mix(dayCloud, nightCloud, uNightFactor);
            sky = mix(sky, cloudCol, wisps * altitudeMask * (0.26 - 0.10 * uNightFactor));
          }

          // Estrelas sutis e lua suave no céu noturno (custo mínimo)
          if (uNightFactor > 0.25 && dir.y > 0.06) {
            vec2 starGrid = floor(dir.xz / (dir.y + 0.35) * 140.0);
            float sh = starHash(starGrid);
            float star = step(0.9965, sh) * smoothstep(0.06, 0.32, dir.y);
            float twinkle = 0.65 + 0.35 * sin(uTime * 2.2 + sh * 80.0);
            sky += vec3(0.75, 0.85, 1.0) * star * twinkle * smoothstep(0.25, 0.85, uNightFactor) * 0.95;

            vec3 moonDir = normalize(vec3(-sunDir.x, max(0.32, -sunDir.y + 0.38), -sunDir.z));
            float mDot = max(dot(dir, moonDir), 0.0);
            float moonHalo = pow(mDot, 90.0) * 0.22;
            float moonDisc = smoothstep(0.99945, 0.99978, mDot) * 1.45;
            sky += vec3(0.78, 0.86, 1.0) * (moonHalo + moonDisc) * smoothstep(0.35, 0.85, uNightFactor);
          }

          float sunHalo = pow(sunDot, 64.0) * 0.42 + pow(sunDot, 360.0) * 1.15;
          float sunDisc = smoothstep(0.99935, 0.99978, dot(dir, sunDir)) * 3.0;
          sky += uSunWarmTint * (sunHalo + sunDisc) * smoothstep(-0.04, 0.03, dir.y) * dayVisibility;

          float below = smoothstep(0.0, -0.14, dir.y);
          sky = mix(sky, mix(uHorizonColor, uGroundColor, 0.55), below);

          gl_FragColor = vec4(sky, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    });
  }

  /* ------------------------------------------------------------------------
     2. SHADER DO TERRENO (PBR + Sombras + 2 amostras rápidas de textura)
     ------------------------------------------------------------------------ */
  function createTerrainMaterial(THREE, sharedUniforms) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.02,
      flatShading: false
    });

    mat.customProgramCacheKey = () => 'miniskylines-terrain-fast-v2';

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWaterLevel = sharedUniforms.uWaterLevel;
      shader.uniforms.uNoiseTex = sharedUniforms.uNoiseTex;
      shader.uniforms.uGridMix = sharedUniforms.uGridMix;
      shader.uniforms.uCursorPos = sharedUniforms.uCursorPos;
      shader.uniforms.uCursorRadius = sharedUniforms.uCursorRadius;
      shader.uniforms.uCursorColor = sharedUniforms.uCursorColor;
      shader.uniforms.uCursorActive = sharedUniforms.uCursorActive;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          attribute float aRiverDist;
          attribute float aAO;
          varying vec3 vWorldPos;
          varying float vSlope;
          varying float vRiverDist;
          varying float vAO;
          `
        )
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          #include <begin_vertex>
          vec4 msWorldPosition = modelMatrix * vec4(transformed, 1.0);
          vWorldPos = msWorldPosition.xyz;
          vec3 wNorm = normalize(mat3(modelMatrix) * objectNormal);
          vSlope = 1.0 - clamp(wNorm.y, 0.0, 1.0);
          vRiverDist = aRiverDist;
          vAO = aAO;
          `
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          uniform float uWaterLevel;
          uniform sampler2D uNoiseTex;
          uniform float uGridMix;
          uniform vec3 uCursorPos;
          uniform float uCursorRadius;
          uniform vec3 uCursorColor;
          uniform float uCursorActive;

          varying vec3 vWorldPos;
          varying float vSlope;
          varying float vRiverDist;
          varying float vAO;
          `
        )
        .replace(
          '#include <color_fragment>',
          /* glsl */ `
          #include <color_fragment>

          // Apenas 2 lookups filtrados substituem 9 oitavas pesadas de ruído ALU!
          vec4 nMacro = texture2D(uNoiseTex, vWorldPos.xz * 0.0055);
          vec4 nDetail = texture2D(uNoiseTex, vWorldPos.xz * 0.029 + vec2(0.37, 0.61));

          float macroPatch = nMacro.r;
          float midPatch   = nDetail.g;
          float microGrain = nDetail.b;

          float heightAboveWater = vWorldPos.y - uWaterLevel;
          float slope = vSlope;

          vec3 colRiverBed   = vec3(0.22, 0.23, 0.20);
          vec3 colWetSand    = vec3(0.39, 0.36, 0.29);
          vec3 colDrySand    = vec3(0.56, 0.51, 0.40);
          vec3 colRichSoil   = vec3(0.31, 0.26, 0.20);
          vec3 colLushGrass  = vec3(0.23, 0.33, 0.17);
          vec3 colOliveGrass = vec3(0.33, 0.38, 0.21);
          vec3 colDryMeadow  = vec3(0.42, 0.41, 0.25);
          vec3 colSlateRock  = vec3(0.34, 0.35, 0.36);

          vec3 grassMix = mix(colLushGrass, colOliveGrass, smoothstep(0.30, 0.70, macroPatch));
          grassMix = mix(grassMix, colDryMeadow, smoothstep(0.46, 0.80, midPatch) * smoothstep(2.0, 14.0, heightAboveWater));

          float soilMask = smoothstep(0.64, 0.85, midPatch * 0.75 + microGrain * 0.25) * 0.38;
          vec3 landColor = mix(grassMix, colRichSoil, soilMask);

          float bankProximity = 1.0 - smoothstep(10.0, 27.0, vRiverDist + (macroPatch - 0.5) * 6.0);
          // Qualquer área escavada perto do nível da água ganha areia/margem automaticamente (lagos e canais!)
          float waterEdgeSand = 1.0 - smoothstep(0.15, 2.25, heightAboveWater + (midPatch - 0.5) * 0.65);
          float beachBand = waterEdgeSand * max(bankProximity, smoothstep(2.6, 0.2, heightAboveWater));
          vec3 sandTone = mix(colDrySand, colWetSand, 1.0 - smoothstep(-0.15, 0.85, heightAboveWater));
          landColor = mix(landColor, sandTone, clamp(beachBand, 0.0, 1.0));

          float underwater = 1.0 - smoothstep(-1.4, 0.12, heightAboveWater);
          landColor = mix(landColor, mix(colWetSand, colRiverBed, smoothstep(0.0, -2.2, heightAboveWater)), underwater);

          float cliffMask = smoothstep(0.13, 0.36, slope + (midPatch - 0.5) * 0.08);
          vec3 slopeMaterial = mix(colRichSoil, colSlateRock, smoothstep(0.16, 0.42, slope));
          landColor = mix(landColor, slopeMaterial, cliffMask);

          // Altitude alpina: granito frio e leve cobertura de neve nos picos mais altos (> 32m)
          vec3 colAlpineRock = vec3(0.42, 0.44, 0.47);
          vec3 colAlpineSnow = vec3(0.83, 0.86, 0.89);
          float highRockMask = smoothstep(26.0, 44.0, heightAboveWater + (macroPatch - 0.5) * 8.0);
          landColor = mix(landColor, colAlpineRock, highRockMask * 0.58);
          float snowMask = smoothstep(38.0, 56.0, heightAboveWater + (midPatch - 0.5) * 9.0) *
                           (1.0 - smoothstep(0.18, 0.38, slope));
          landColor = mix(landColor, colAlpineSnow, clamp(snowMask * 0.88, 0.0, 0.88));

          landColor *= (0.93 + microGrain * 0.14) * mix(0.68, 1.04, vAO);

          vec2 fw8 = max(fwidth(vWorldPos.xz * 0.125), vec2(0.0001));
          vec2 fw32 = max(fwidth(vWorldPos.xz * 0.03125), vec2(0.0001));
          if (uGridMix > 0.001) {
            float buildable = (1.0 - smoothstep(0.18, 0.36, slope)) * smoothstep(0.35, 1.1, heightAboveWater);
            vec2 gridCell = abs(fract(vWorldPos.xz * 0.125 - 0.5) - 0.5) / fw8;
            float line8 = 1.0 - min(min(gridCell.x, gridCell.y), 1.0);
            vec2 majorCell = abs(fract(vWorldPos.xz * 0.03125 - 0.5) - 0.5) / fw32;
            float line32 = 1.0 - min(min(majorCell.x, majorCell.y), 1.0);
            float gridAlpha = (line8 * 0.14 + line32 * 0.26) * buildable * uGridMix;
            landColor = mix(landColor, vec3(0.62, 0.84, 0.98), gridAlpha);
          }

          if (uCursorActive > 0.5 && heightAboveWater > -8.0) {
            float distCursor = length(vWorldPos.xz - uCursorPos.xz);
            float edgeThick = max(0.45, uCursorRadius * 0.06);
            float ringEdge = smoothstep(uCursorRadius, uCursorRadius - edgeThick, distCursor) *
                             smoothstep(uCursorRadius - edgeThick * 2.2, uCursorRadius - edgeThick, distCursor);
            float innerFill = smoothstep(uCursorRadius, 0.0, distCursor) * 0.14;
            landColor = mix(landColor, uCursorColor, clamp(ringEdge * 0.88 + innerFill, 0.0, 0.92));
          }

          diffuseColor.rgb *= landColor;
          `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          /* glsl */ `
          #include <roughnessmap_fragment>
          float wetEdge = (1.0 - smoothstep(-0.2, 0.72, vWorldPos.y - uWaterLevel));
          float rockSlope = smoothstep(0.24, 0.48, vSlope);
          roughnessFactor = mix(0.93, 0.77, rockSlope);
          roughnessFactor = mix(roughnessFactor, 0.36, clamp(wetEdge, 0.0, 1.0));
          `
        );
    };

    return mat;
  }

  /* ------------------------------------------------------------------------
     3. SHADER DA ÁGUA DO RIO (2 lookups ultra-rápidos em vez de 19 FBMs!)
     ------------------------------------------------------------------------ */
  function createWaterMaterial(THREE, sharedUniforms) {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      toneMapped: true,
      uniforms: {
        uTime: sharedUniforms.uTime,
        uNoiseTex: sharedUniforms.uNoiseTex,
        uSunDirection: sharedUniforms.uSunDirection,
        uWaterLevel: sharedUniforms.uWaterLevel,
        uShallowColor: { value: new THREE.Color(0x3b635e) },
        uDeepColor: { value: new THREE.Color(0x132b3a) },
        uSkyZenith: { value: new THREE.Color(0x31587d) },
        uSkyHorizon: { value: new THREE.Color(0xbacbd6) },
        uSunSpecularColor: { value: new THREE.Color(0xfff0cc) },
        uFogColor: sharedUniforms.uFogColor,
        uFogDensity: sharedUniforms.uFogDensity
      },
      vertexShader: /* glsl */ `
        attribute float aBedHeight;
        attribute vec2 aFlowDir;

        uniform float uTime;
        uniform float uWaterLevel;

        varying vec3 vWorldPos;
        varying float vBedHeight;
        varying vec2 vFlowDir;

        void main() {
          vec3 pos = position;
          float depth = max(uWaterLevel - aBedHeight, 0.0);
          float waveAmp = smoothstep(0.05, 1.8, depth) * 0.07;

          vec2 flow = normalize(aFlowDir + vec2(0.0001));
          float flowCoord = pos.z * 0.92 + pos.x * 0.38;
          float offset = (sin(flowCoord * 0.55 - uTime * 1.65 + pos.x * 0.18) * 0.6 +
                          cos(pos.x * 0.42 - pos.z * 0.37 + uTime * 1.25) * 0.4) * waveAmp;
          pos.y += offset;

          vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
          vWorldPos = worldPosition.xyz;
          vBedHeight = aBedHeight;
          vFlowDir = flow;

          gl_Position = projectionMatrix * viewMatrix * worldPosition;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform sampler2D uNoiseTex;
        uniform vec3 uSunDirection;
        uniform float uWaterLevel;
        uniform vec3 uShallowColor;
        uniform vec3 uDeepColor;
        uniform vec3 uSkyZenith;
        uniform vec3 uSkyHorizon;
        uniform vec3 uSunSpecularColor;
        uniform vec3 uFogColor;
        uniform float uFogDensity;

        varying vec3 vWorldPos;
        varying float vBedHeight;
        varying vec2 vFlowDir;

        void main() {
          float waterDepth = vWorldPos.y - vBedHeight;
          if (waterDepth <= 0.005) discard;

          vec3 viewVec = cameraPosition - vWorldPos;
          float viewDist = length(viewVec);
          vec3 V = viewVec / max(viewDist, 0.0001);
          vec3 L = normalize(uSunDirection);

          // Duas camadas contínuas de ondas sem emendas em junções de rios, lagos, baías e mares
          vec2 uvA = vWorldPos.xz * 0.022 - vec2(0.16, 0.98) * (uTime * 0.022);
          vec2 uvB = vWorldPos.xz * 0.051 - vec2(-0.24, 0.92) * (uTime * 0.032) + vec2(0.29, -0.17);
          vec4 sA = texture2D(uNoiseTex, uvA);
          vec4 sB = texture2D(uNoiseTex, uvB);

          float distAtten = 1.0 / (1.0 + viewDist * 0.009);
          float normalStrength = 0.28 * smoothstep(0.02, 0.65, waterDepth) * distAtten;
          float r1 = cos(vWorldPos.z * 0.95 + vWorldPos.x * 0.35 - uTime * 1.85) * 0.14;
          float r2 = sin(vWorldPos.x * 0.85 - vWorldPos.z * 0.45 + uTime * 1.45) * 0.12;

          vec2 slopeXZ = ((sA.rg - 0.5) * 1.25 + (sB.gb - 0.5) * 0.95 + vec2(r2, r1)) * normalStrength;
          vec3 N = normalize(vec3(slopeXZ.x, 1.0, slopeXZ.y));

          // Profundidade óptica realista
          float depthFactor = 1.0 - exp(-waterDepth * 0.52);
          vec3 bodyColor = mix(uShallowColor, uDeepColor, smoothstep(0.0, 0.92, depthFactor));
          float sunUp = clamp(L.y, 0.05, 1.0);
          bodyColor *= (0.58 + 0.52 * sunUp);

          // Reflexo Fresnel do céu
          float oneMinusNV = 1.0 - clamp(dot(N, V), 0.0, 1.0);
          float om2 = oneMinusNV * oneMinusNV;
          float fresnel = 0.03 + 0.92 * (om2 * om2 * oneMinusNV);
          vec3 R = reflect(-V, N);
          vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, clamp(R.y * 1.35, 0.0, 1.0));
          vec3 waterCol = mix(bodyColor, skyRefl, clamp(fresnel * 0.78, 0.0, 0.85));

          // Brilho especular solar
          vec3 H = normalize(L + V);
          float NdotH = max(dot(N, H), 0.0);
          float specTight = pow(NdotH, 240.0) * 2.3;
          float specBroad = pow(NdotH, 24.0) * 0.21;
          waterCol += uSunSpecularColor * (specTight + specBroad) * smoothstep(0.04, 0.35, waterDepth);

          // Espuma orgânica nas margens reaproveitando sA.b e sB.a
          float foamNoise = sA.b * 0.6 + sB.a * 0.4;
          float shoreBand = 1.0 - smoothstep(0.03, 0.58, waterDepth);
          float shorelineFoam = smoothstep(0.42, 0.75, shoreBand + (foamNoise - 0.48) * 0.52) * shoreBand;
          float edgeLine = (1.0 - smoothstep(0.0, 0.11, waterDepth)) * (0.45 + 0.4 * foamNoise);
          float foamAmount = clamp(shorelineFoam * 0.55 + edgeLine * 0.55, 0.0, 0.78);
          vec3 foamColor = vec3(0.84, 0.88, 0.89) * (0.65 + 0.35 * sunUp);
          waterCol = mix(waterCol, foamColor, foamAmount);

          float alpha = clamp(smoothstep(0.0, 0.22, waterDepth) * (0.44 + 0.53 * depthFactor) + foamAmount * 0.35, 0.0, 0.96);

          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * viewDist * viewDist);
          waterCol = mix(waterCol, uFogColor, clamp(fogFactor, 0.0, 1.0));

          gl_FragColor = vec4(waterCol, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    });
  }

  /* ------------------------------------------------------------------------
     Balanço leve de vento nas copas
     ------------------------------------------------------------------------ */
  function applyFoliageWind(material, sharedUniforms, swayStrength = 0.12) {
    material.customProgramCacheKey = () => 'miniskylines-foliage-' + swayStrength;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = sharedUniforms.uTime;
      shader.uniforms.uSway = { value: swayStrength };
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          uniform float uTime;
          uniform float uSway;
          `
        )
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          #include <begin_vertex>
          #ifdef USE_INSTANCING
            vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          #else
            vec3 instOrigin = vec3(0.0);
          #endif
          float heightMask = max(transformed.y - 0.8, 0.0);
          float phase = instOrigin.x * 0.17 + instOrigin.z * 0.23 + uTime * 1.35;
          transformed.x += sin(phase) * 0.042 * heightMask * uSway;
          transformed.z += cos(phase * 0.83) * 0.032 * heightMask * uSway;
          `
        );
    };
    return material;
  }

  window.MiniSkylines.Shaders = {
    createProceduralNoiseTexture,
    createSkyMaterial,
    createTerrainMaterial,
    createWaterMaterial,
    applyFoliageWind
  };
})();
