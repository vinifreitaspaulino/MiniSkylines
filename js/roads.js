/* ==========================================================================
   MiniSkylines — Sistema Completo de Estradas, Curvas, Cruzamentos e Pontes 3D
   - Texturas procedurais via HTML5 Canvas (asfalto granulado, faixas, calçadas)
   - Grafo inteligente com snap, curvas Bézier automáticas e cruzamentos 3D
   - Pontes automáticas sobre o rio (viga caixão, pilares na água, guard-rails e luzes)
   - Malhas consolidadas em poucos draw calls para manter uso mínimo de GPU
   ========================================================================== */
(function () {
  window.MiniSkylines = window.MiniSkylines || {};

  const ROAD_TYPES = {
    'road-small': {
      id: 'road-small',
      name: 'Rua Local (2 Faixas)',
      roadHalfW: 2.35,      // 4.7m de pista
      sidewalkW: 0.95,      // calçadas de 0.95m de cada lado (total 6.6m)
      curbH: 0.14,
      lanesPerDir: 1,
      laneOffsets: [1.18],  // distância do centro para cada faixa (mão direita)
      speedLimit: 11.5,
      costPerMeter: 12,
      bridgeCostMult: 2.2
    },
    'road-medium': {
      id: 'road-medium',
      name: 'Avenida (4 Faixas)',
      roadHalfW: 3.80,      // 7.6m de pista
      sidewalkW: 1.15,      // total 9.9m
      curbH: 0.15,
      lanesPerDir: 2,
      laneOffsets: [1.05, 2.68],
      speedLimit: 14.5,
      costPerMeter: 22,
      bridgeCostMult: 2.3
    },
    'road-highway': {
      id: 'road-highway',
      name: 'Rodovia Expressa',
      roadHalfW: 4.85,      // 9.7m de pista expressa com acostamentos + canteiro central 3D
      sidewalkW: 0.65,      // ombro lateral com guard-rail metálico contínuo (sem calçada de pedestres!)
      curbH: 0.08,
      isHighway: true,
      lanesPerDir: 2,
      laneOffsets: [1.55, 3.25],
      speedLimit: 23.0,
      costPerMeter: 34,
      bridgeCostMult: 2.3
    }
  };

  /* ------------------------------------------------------------------------
     1. GERADOR DE TEXTURAS PROCEDURAIS VIA CANVAS (Asfalto, Faixas e Calçadas)
     ------------------------------------------------------------------------ */
  function createRoadTextures(THREE, renderer) {
    const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);

    function makeCanvasTex(w, h, drawFn, repeatV = true) {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      drawFn(ctx, w, h);

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = repeatV ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      tex.anisotropy = maxAniso;
      tex.needsUpdate = true;
      return tex;
    }

    // Preenche granulação mineral sutil de asfalto / concreto de forma determinística
    function fillAsphaltBase(ctx, w, h, seedOffset = 0) {
      ctx.fillStyle = '#2b2f35';
      ctx.fillRect(0, 0, w, h);

      const img = ctx.getImageData(0, 0, w, h);
      const d = img.data;
      let s = (1337 + seedOffset * 7919) >>> 0;
      for (let i = 0; i < d.length; i += 4) {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        const n = ((s >>> 24) / 255 - 0.5) * 18;
        // Pedrisco claro ocasional de agregado mineral
        const spec = (s & 1023) === 511 ? 14 : 0;
        d[i] = Math.min(255, Math.max(0, 43 + n + spec));
        d[i + 1] = Math.min(255, Math.max(0, 47 + n + spec));
        d[i + 2] = Math.min(255, Math.max(0, 53 + n + spec));
        d[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    }

    function paintSidewalksAndCurbs(ctx, w, h, swFrac, isHighway) {
      const swPx = Math.round(w * swFrac);
      const curbPx = Math.max(4, Math.round(w * 0.024));

      // Calçada / Acostamento esquerdo e direito
      ctx.fillStyle = isHighway ? '#5b6066' : '#8a8f94';
      ctx.fillRect(0, 0, swPx, h);
      ctx.fillRect(w - swPx, 0, swPx, h);

      // Granulação sutil no concreto da calçada
      ctx.fillStyle = 'rgba(255,255,255,0.045)';
      for (let y = 0; y < h; y += 4) {
        if ((y * 7) % 12 === 0) {
          ctx.fillRect(0, y, swPx, 2);
          ctx.fillRect(w - swPx, y, swPx, 2);
        }
      }

      // Juntas transversais das placas de concreto da calçada
      if (!isHighway) {
        ctx.fillStyle = 'rgba(35, 40, 46, 0.34)';
        const slabs = 8;
        const step = h / slabs;
        for (let i = 0; i < slabs; i++) {
          const y = Math.round(i * step);
          ctx.fillRect(0, y, swPx, 2);
          ctx.fillRect(w - swPx, y, swPx, 2);
        }
        // Junta longitudinal interna
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.fillRect(Math.round(swPx * 0.5), 0, 1, h);
        ctx.fillRect(w - Math.round(swPx * 0.5), 0, 1, h);
      }

      // Topo iluminado do meio-fio (curb)
      ctx.fillStyle = isHighway ? '#9ea4aa' : '#aeb3b8';
      ctx.fillRect(swPx - curbPx, 0, curbPx, h);
      ctx.fillRect(w - swPx, 0, curbPx, h);

      // Sarjeta escura (oclusão junto ao meio-fio)
      const leftGutter = ctx.createLinearGradient(swPx, 0, swPx + 12, 0);
      leftGutter.addColorStop(0, 'rgba(12, 14, 17, 0.65)');
      leftGutter.addColorStop(1, 'rgba(12, 14, 17, 0.0)');
      ctx.fillStyle = leftGutter;
      ctx.fillRect(swPx, 0, 12, h);

      const rightGutter = ctx.createLinearGradient(w - swPx - 12, 0, w - swPx, 0);
      rightGutter.addColorStop(0, 'rgba(12, 14, 17, 0.0)');
      rightGutter.addColorStop(1, 'rgba(12, 14, 17, 0.65)');
      ctx.fillStyle = rightGutter;
      ctx.fillRect(w - swPx - 12, 0, 12, h);

      return swPx;
    }

    function paintTireTracks(ctx, centerX, h, spreadPx) {
      ctx.fillStyle = 'rgba(14, 16, 19, 0.22)';
      ctx.fillRect(centerX - spreadPx - 5, 0, 10, h);
      ctx.fillRect(centerX + spreadPx - 5, 0, 10, h);
    }

    // 1. Textura Rua Local (2 Faixas)
    const texSmall = makeCanvasTex(256, 512, (ctx, w, h) => {
      fillAsphaltBase(ctx, w, h, 1);
      const swPx = paintSidewalksAndCurbs(ctx, w, h, 0.155, false);

      // Trilhas sutis de pneus nas duas mãos
      paintTireTracks(ctx, w * 0.34, h, 11);
      paintTireTracks(ctx, w * 0.66, h, 11);

      // Linhas brancas contínuas de bordo
      ctx.fillStyle = 'rgba(226, 230, 234, 0.68)';
      ctx.fillRect(swPx + 7, 0, 3, h);
      ctx.fillRect(w - swPx - 10, 0, 3, h);

      // Faixa central tracejada amarelo-ocre sóbria
      ctx.fillStyle = 'rgba(226, 184, 88, 0.88)';
      const dashes = 4;
      const period = h / dashes;
      for (let i = 0; i < dashes; i++) {
        ctx.fillRect(w * 0.5 - 2, i * period + 14, 4, period * 0.54);
      }
    });

    // 2. Textura Avenida (4 Faixas)
    const texMedium = makeCanvasTex(256, 512, (ctx, w, h) => {
      fillAsphaltBase(ctx, w, h, 2);
      const swPx = paintSidewalksAndCurbs(ctx, w, h, 0.125, false);

      paintTireTracks(ctx, w * 0.24, h, 8);
      paintTireTracks(ctx, w * 0.39, h, 8);
      paintTireTracks(ctx, w * 0.61, h, 8);
      paintTireTracks(ctx, w * 0.76, h, 8);

      // Linhas de bordo contínuas
      ctx.fillStyle = 'rgba(226, 230, 234, 0.72)';
      ctx.fillRect(swPx + 6, 0, 3, h);
      ctx.fillRect(w - swPx - 9, 0, 3, h);

      // Dupla faixa amarela central contínua
      ctx.fillStyle = 'rgba(228, 184, 82, 0.90)';
      ctx.fillRect(w * 0.5 - 5, 0, 3, h);
      ctx.fillRect(w * 0.5 + 2, 0, 3, h);

      // Divisórias brancas tracejadas entre faixas da mesma mão
      ctx.fillStyle = 'rgba(232, 236, 240, 0.82)';
      const dashes = 4;
      const period = h / dashes;
      for (let i = 0; i < dashes; i++) {
        const y = i * period + 16;
        const len = period * 0.48;
        ctx.fillRect(Math.round(w * 0.315) - 1, y, 3, len);
        ctx.fillRect(Math.round(w * 0.685) - 2, y, 3, len);
      }
    });

    // 3. Textura Rodovia Expressa (4 Faixas Rápidas — visual distinto sem calçada de pedestres)
    const texHighway = makeCanvasTex(256, 512, (ctx, w, h) => {
      fillAsphaltBase(ctx, w, h, 3);
      // Asfalto mais escuro e uniforme de rodovia expressa
      ctx.fillStyle = 'rgba(10, 13, 18, 0.28)';
      ctx.fillRect(0, 0, w, h);

      // Ombros laterais estreitos de acostamento asfaltado + linha contínua de bordo
      const shPx = Math.round(w * 0.075);
      ctx.fillStyle = '#373c43';
      ctx.fillRect(0, 0, shPx, h);
      ctx.fillRect(w - shPx, 0, shPx, h);

      // Trilhas de rodagem nas 4 faixas expressas
      paintTireTracks(ctx, w * 0.20, h, 8);
      paintTireTracks(ctx, w * 0.36, h, 8);
      paintTireTracks(ctx, w * 0.64, h, 8);
      paintTireTracks(ctx, w * 0.80, h, 8);

      // Faixas brancas contínuas de acostamento
      ctx.fillStyle = 'rgba(240, 244, 248, 0.92)';
      ctx.fillRect(shPx + 4, 0, 4, h);
      ctx.fillRect(w - shPx - 8, 0, 4, h);

      // Base do canteiro central (recebe mureta Jersey 3D por cima!) + faixas amarelas internas
      ctx.fillStyle = '#4e545c';
      ctx.fillRect(w * 0.5 - 11, 0, 22, h);
      ctx.fillStyle = 'rgba(236, 188, 72, 0.94)';
      ctx.fillRect(w * 0.5 - 15, 0, 3, h);
      ctx.fillRect(w * 0.5 + 12, 0, 3, h);

      // Tracejado longo de alta velocidade entre faixas
      ctx.fillStyle = 'rgba(240, 244, 248, 0.90)';
      const dashes = 3;
      const period = h / dashes;
      for (let i = 0; i < dashes; i++) {
        const y = i * period + 14;
        const len = period * 0.54;
        ctx.fillRect(Math.round(w * 0.28) - 1, y, 3, len);
        ctx.fillRect(Math.round(w * 0.72) - 2, y, 3, len);
      }
    });

    // 4. Textura de Cruzamento / Asfalto Neutro + Faixa de Pedestres
    // ATENÇÃO: CanvasTexture usa flipY=true -> Topo do canvas (y=0..h/2) = v ∈ [0.5..1.0] (Asfalto limpo)
    // Fundo do canvas (y=h/2..h) = v ∈ [0.0..0.5] (Faixa de pedestres + linha de parada)
    const texJunction = makeCanvasTex(256, 256, (ctx, w, h) => {
      fillAsphaltBase(ctx, w, h, 4);
      // Metade inferior do canvas (v ∈ [0.05..0.44]): faixa de pedestres + linha de retenção!
      ctx.fillStyle = 'rgba(232, 236, 240, 0.82)';
      // Linha de parada (stop bar) perto de v=0.08 (y=0.92*h)
      ctx.fillRect(10, Math.round(h * 0.89), w - 20, 6);
      // Zebras da faixa de pedestres entre y=0.58*h e y=0.83*h (v ∈ [0.17..0.42])
      const stripes = 7;
      const step = (w - 28) / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillRect(16 + i * step, Math.round(h * 0.58), step * 0.54, Math.round(h * 0.24));
      }
    }, false);

    // 5. Textura de Concreto Estrutural (Calçadas de esquina, vigas e pilares da ponte)
    const texConcrete = makeCanvasTex(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#8b9096';
      ctx.fillRect(0, 0, w, h);
      const img = ctx.getImageData(0, 0, w, h);
      const d = img.data;
      let s = 98765;
      for (let i = 0; i < d.length; i += 4) {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        const n = ((s >>> 24) / 255 - 0.5) * 16;
        d[i] = Math.min(255, Math.max(0, 138 + n));
        d[i + 1] = Math.min(255, Math.max(0, 143 + n));
        d[i + 2] = Math.min(255, Math.max(0, 148 + n));
        d[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      ctx.fillStyle = 'rgba(40, 45, 52, 0.16)';
      for (let y = 0; y < h; y += 32) {
        ctx.fillRect(0, y, w, 2);
      }
    });

    return {
      'road-small': texSmall,
      'road-medium': texMedium,
      'road-highway': texHighway,
      junction: texJunction,
      concrete: texConcrete
    };
  }

  /* ------------------------------------------------------------------------
     2. SISTEMA DE REDE VIÁRIA, PONTES AUTOMÁTICAS, PRÉVIA E DEMOLIÇÃO
     ------------------------------------------------------------------------ */
  function createRoadSystem(THREE, renderer, world, assets, onShadowDirty) {
    const { clamp, lerp, smoothstep } = window.MiniSkylines.Noise;
    const textures = createRoadTextures(THREE, renderer);

    const roadGroup = new THREE.Group();
    roadGroup.name = 'RoadNetwork';

    const previewGroup = new THREE.Group();
    previewGroup.name = 'RoadPreview';
    roadGroup.add(previewGroup);

    // Materiais PBR otimizados com polygonOffset leve contra Z-fighting
    const materials = {
      'road-small': new THREE.MeshStandardMaterial({
        map: textures['road-small'],
        roughness: 0.86,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
      }),
      'road-medium': new THREE.MeshStandardMaterial({
        map: textures['road-medium'],
        roughness: 0.85,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
      }),
      'road-highway': new THREE.MeshStandardMaterial({
        map: textures['road-highway'],
        roughness: 0.83,
        metalness: 0.05,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
      }),
      junction: new THREE.MeshStandardMaterial({
        map: textures.junction,
        roughness: 0.87,
        metalness: 0.03,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2
      }),
      concrete: new THREE.MeshStandardMaterial({
        map: textures.concrete,
        vertexColors: true,
        roughness: 0.84,
        metalness: 0.06,
        side: THREE.DoubleSide
      }),
      steel: new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.42,
        metalness: 0.62,
        side: THREE.DoubleSide
      }),
      lampEmissive: new THREE.MeshStandardMaterial({
        color: 0xfff3d1,
        emissive: 0xffd28a,
        emissiveIntensity: 0.4,
        roughness: 0.2
      }),
      lampGlow: new THREE.MeshBasicMaterial({
        map: (function () {
          const c = document.createElement('canvas');
          c.width = 64;
          c.height = 64;
          const ctx = c.getContext('2d');
          const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
          g.addColorStop(0, 'rgba(255, 224, 152, 0.95)');
          g.addColorStop(0.45, 'rgba(255, 198, 110, 0.38)');
          g.addColorStop(1, 'rgba(255, 180, 90, 0.0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, 64, 64);
          const t = new THREE.CanvasTexture(c);
          t.colorSpace = THREE.SRGBColorSpace;
          return t;
        })(),
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4
      }),
      previewValid: new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.35,
        transparent: true,
        opacity: 0.56,
        depthWrite: false
      }),
      previewBridge: new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.42,
        transparent: true,
        opacity: 0.62,
        depthWrite: false
      }),
      previewInvalid: new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xe11d48,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.58,
        depthWrite: false
      }),
      demolishHighlight: new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xea580c,
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.65,
        depthWrite: false
      })
    };

    // Malhas consolidadas (toda a malha urbana roda em apenas 8 draw calls estáticos!)
    const BATCH_KEYS = [
      'road-small',
      'road-medium',
      'road-highway',
      'junction',
      'concrete',
      'steel',
      'lampEmissive',
      'lampGlow'
    ];
    const networkMeshes = {};
    for (const key of BATCH_KEYS) {
      const m = new THREE.Mesh(new THREE.BufferGeometry(), materials[key]);
      m.name = 'RoadBatch_' + key;
      m.receiveShadow = key !== 'lampEmissive' && key !== 'lampGlow';
      m.castShadow = key === 'concrete' || key === 'steel';
      if (key === 'lampGlow') m.renderOrder = 3;
      m.frustumCulled = false;
      roadGroup.add(m);
      networkMeshes[key] = m;
    }

    // Malhas dinâmicas de prévia e realce de demolição
    const previewDeckMesh = new THREE.Mesh(new THREE.BufferGeometry(), materials.previewValid);
    previewDeckMesh.renderOrder = 4;
    previewDeckMesh.frustumCulled = false;
    previewGroup.add(previewDeckMesh);

    const previewStructMesh = new THREE.Mesh(new THREE.BufferGeometry(), materials.previewBridge);
    previewStructMesh.renderOrder = 4;
    previewStructMesh.frustumCulled = false;
    previewGroup.add(previewStructMesh);

    const snapRingGeo = new THREE.RingGeometry(1.4, 2.2, 24);
    snapRingGeo.rotateX(-Math.PI / 2);
    const snapRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthTest: false
    });
    const snapIndicator = new THREE.Mesh(snapRingGeo, snapRingMat);
    snapIndicator.visible = false;
    snapIndicator.renderOrder = 6;
    previewGroup.add(snapIndicator);

    const curveCtrlGeo = new THREE.RingGeometry(1.0, 1.75, 24);
    curveCtrlGeo.rotateX(-Math.PI / 2);
    const curveCtrlIndicator = new THREE.Mesh(curveCtrlGeo, snapRingMat);
    curveCtrlIndicator.visible = false;
    curveCtrlIndicator.renderOrder = 6;
    previewGroup.add(curveCtrlIndicator);

    let curveGuideLine = null;
    if (THREE.Line && THREE.LineBasicMaterial) {
      const guideGeo = new THREE.BufferGeometry();
      guideGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3));
      const guideMat = new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.65,
        depthTest: false
      });
      curveGuideLine = new THREE.Line(guideGeo, guideMat);
      curveGuideLine.visible = false;
      curveGuideLine.frustumCulled = false;
      curveGuideLine.renderOrder = 6;
      previewGroup.add(curveGuideLine);
    }

    const demolishMesh = new THREE.Mesh(new THREE.BufferGeometry(), materials.demolishHighlight);
    demolishMesh.visible = false;
    demolishMesh.renderOrder = 5;
    demolishMesh.frustumCulled = false;
    roadGroup.add(demolishMesh);

    // Estado do Grafo Viário
    let nextNodeId = 1;
    let nextSegId = 1;
    const nodes = new Map();
    const segments = new Map();
    let networkVersion = 0;

    /* ----------------------------------------------------------------------
       Construtor Leve de Buffers (Acumulador de Triângulos)
       ---------------------------------------------------------------------- */
    function createBatchCollector() {
      const b = {};
      for (const k of BATCH_KEYS) {
        b[k] = { pos: [], norm: [], uv: [], col: [] };
      }
      return b;
    }

    function pushVert(target, x, y, z, nx, ny, nz, u, v, r = 1, g = 1, bl = 1) {
      target.pos.push(x, y, z);
      target.norm.push(nx, ny, nz);
      target.uv.push(u, v);
      target.col.push(r, g, bl);
    }

    function pushQuadVerts(target, a, b, c, d, nx, ny, nz, uA, vA, uB, vB, uC, vC, uD, vD, col = [1, 1, 1]) {
      // a(TL) -> c(BL) -> d(BR) & a(TL) -> d(BR) -> b(TR)
      pushVert(target, a.x, a.y, a.z, nx, ny, nz, uA, vA, col[0], col[1], col[2]);
      pushVert(target, c.x, c.y, c.z, nx, ny, nz, uC, vC, col[0], col[1], col[2]);
      pushVert(target, d.x, d.y, d.z, nx, ny, nz, uD, vD, col[0], col[1], col[2]);

      pushVert(target, a.x, a.y, a.z, nx, ny, nz, uA, vA, col[0], col[1], col[2]);
      pushVert(target, d.x, d.y, d.z, nx, ny, nz, uD, vD, col[0], col[1], col[2]);
      pushVert(target, b.x, b.y, b.z, nx, ny, nz, uB, vB, col[0], col[1], col[2]);
    }

    function pushBox(target, cx, cy, cz, sx, sy, sz, yaw, col = [1, 1, 1]) {
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      const hx = sx * 0.5;
      const hy = sy * 0.5;
      const hz = sz * 0.5;

      function tr(lx, ly, lz) {
        return {
          x: cx + lx * cos + lz * sin,
          y: cy + ly,
          z: cz - lx * sin + lz * cos
        };
      }
      function nr(nx, ny, nz) {
        return [nx * cos + nz * sin, ny, -nx * sin + nz * cos];
      }

      const p000 = tr(-hx, -hy, -hz);
      const p100 = tr(hx, -hy, -hz);
      const p010 = tr(-hx, hy, -hz);
      const p110 = tr(hx, hy, -hz);
      const p001 = tr(-hx, -hy, hz);
      const p101 = tr(hx, -hy, hz);
      const p011 = tr(-hx, hy, hz);
      const p111 = tr(hx, hy, hz);

      const nFront = nr(0, 0, 1);
      const nBack = nr(0, 0, -1);
      const nRight = nr(1, 0, 0);
      const nLeft = nr(-1, 0, 0);

      pushQuadVerts(target, p011, p111, p001, p101, nFront[0], nFront[1], nFront[2], 0, 1, 1, 1, 0, 0, 1, 0, col);
      pushQuadVerts(target, p110, p010, p100, p000, nBack[0], nBack[1], nBack[2], 0, 1, 1, 1, 0, 0, 1, 0, col);
      pushQuadVerts(target, p111, p110, p101, p100, nRight[0], nRight[1], nRight[2], 0, 1, 1, 1, 0, 0, 1, 0, col);
      pushQuadVerts(target, p010, p011, p000, p001, nLeft[0], nLeft[1], nLeft[2], 0, 1, 1, 1, 0, 0, 1, 0, col);
      pushQuadVerts(target, p010, p110, p011, p111, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, col);
    }

    /* ----------------------------------------------------------------------
       Cálculo de Perfil Altimétrico Transversal & Detecção Automática de Ponte
       ---------------------------------------------------------------------- */
    function getTerrainGrade(x, z) {
      const e = 1.4;
      const hL = world.getTerrainHeight(x - e, z);
      const hR = world.getTerrainHeight(x + e, z);
      const hD = world.getTerrainHeight(x, z - e);
      const hU = world.getTerrainHeight(x, z + e);
      const gx = (hR - hL) / (2 * e);
      const gz = (hU - hD) / (2 * e);
      return Math.hypot(gx, gz); // tan(theta): 0.25 ≈ 14°, 0.36 ≈ 20°
    }

    function getMaxGroundAcrossWidth(x, z, rightX, rightZ, halfSpan) {
      const hC = world.getTerrainHeight(x, z);
      const hL = world.getTerrainHeight(x - rightX * halfSpan, z - rightZ * halfSpan);
      const hR = world.getTerrainHeight(x + rightX * halfSpan, z + rightZ * halfSpan);
      return {
        centerY: hC,
        maxY: Math.max(hC, hL, hR),
        minY: Math.min(hC, hL, hR)
      };
    }

    function isGroundBuildable(x, z, roadTypeId = 'road-small') {
      const spec = ROAD_TYPES[roadTypeId] || ROAD_TYPES['road-small'];
      const gY = world.getTerrainHeight(x, z);
      const maxGrade = spec.isHighway ? 0.34 : 0.45; // ~19° rodovia, ~24° vias urbanas em encostas
      const grade = getTerrainGrade(x, z);
      if (gY < world.WATER_LEVEL + 0.16) {
        return { ok: false, reason: 'Inicie a via em terra firme' };
      }
      if (grade > maxGrade) {
        return {
          ok: false,
          reason: spec.isHighway
            ? 'Terreno muito íngreme para rodovia (máx. 19°)'
            : 'Terreno muito íngreme (máx. 24°)'
        };
      }
      return { ok: true, reason: '' };
    }

    // Compartilhado entre reta e curva: calcula arco automático de ponte, suavização longitudinal e declives
    function finalizeSpanProfile(raw, totalLen, wetMinIdx, wetMaxIdx, startYOverride = null, endYOverride = null) {
      const steps = raw.length - 1;
      const crossesWater = wetMinIdx <= wetMaxIdx;
      let maxGroundNearWet = world.WATER_LEVEL + 1.2;
      let bridgeLength = 0;

      if (crossesWater) {
        const rampMeters = Math.min(15.0, totalLen * 0.28);
        const dWetStart = raw[wetMinIdx].d;
        const dWetEnd = raw[wetMaxIdx].d;
        const dBridgeStart = Math.max(0, dWetStart - rampMeters);
        const dBridgeEnd = Math.min(totalLen, dWetEnd + rampMeters);

        for (const p of raw) {
          if (Math.abs(p.d - dBridgeStart) < 3.5 || Math.abs(p.d - dBridgeEnd) < 3.5) {
            maxGroundNearWet = Math.max(maxGroundNearWet, p.clearGroundY);
          }
        }

        const targetDeckY = Math.max(world.WATER_LEVEL + 4.35, maxGroundNearWet + 1.65);
        const spanLen = Math.max(dBridgeEnd - dBridgeStart, 1.0);

        for (let i = 0; i <= steps; i++) {
          const p = raw[i];
          if (p.d >= dBridgeStart && p.d <= dBridgeEnd) {
            const u = (p.d - dBridgeStart) / spanLen;
            const arch = smoothstep(0.0, 0.24, u) * smoothstep(1.0, 0.76, u);
            const crest = Math.sin(u * Math.PI) * 0.55;
            const bridgeY = lerp(p.clearGroundY + 0.14, targetDeckY + crest, arch);
            if (bridgeY > p.y + 0.04 || p.isWet) {
              p.y = Math.max(p.clearGroundY + 0.14, bridgeY);
              if (p.y - p.groundY > 0.72 || p.isWet) {
                p.isBridge = true;
              }
            }
          }
        }
      }

      if (startYOverride !== null) {
        const delta0 = startYOverride - raw[0].y;
        for (let i = 0; i <= steps; i++) {
          const w = 1.0 - smoothstep(0, Math.min(14.0, totalLen * 0.5), raw[i].d);
          raw[i].y += delta0 * w;
        }
      }
      if (endYOverride !== null) {
        const delta1 = endYOverride - raw[steps].y;
        for (let i = 0; i <= steps; i++) {
          const w = 1.0 - smoothstep(0, Math.min(14.0, totalLen * 0.5), totalLen - raw[i].d);
          raw[i].y += delta1 * w;
        }
      }

      // Suavização longitudinal de 4 passadas para encarar colinas com curvas verticais suaves!
      for (let pass = 0; pass < 4; pass++) {
        const copyY = raw.map((r) => r.y);
        for (let i = 1; i < steps; i++) {
          const avg = (copyY[i - 1] + copyY[i] * 2 + copyY[i + 1]) * 0.25;
          raw[i].y = Math.max(raw[i].groundY + 0.10, avg);
          if (raw[i].y - raw[i].groundY > 1.35 || raw[i].isWet) {
            raw[i].isBridge = true;
          }
        }
      }

      let maxLandTerrainGrade = 0;
      let maxRoadGrade = 0;
      for (let i = 0; i <= steps; i++) {
        const p = raw[i];
        if (!p.isBridge && !p.isWet) {
          const g = getTerrainGrade(p.x, p.z);
          if (g > maxLandTerrainGrade) maxLandTerrainGrade = g;
        }
        if (i < steps) {
          const ds = Math.max(raw[i + 1].d - p.d, 0.01);
          const grade = Math.abs(raw[i + 1].y - p.y) / ds;
          const isBridgeStep = p.isBridge || raw[i + 1].isBridge;
          if (!isBridgeStep && grade > maxRoadGrade) maxRoadGrade = grade;
          if (isBridgeStep) {
            bridgeLength += ds;
          }
        }
      }

      return {
        points: raw,
        totalLen,
        crossesWater,
        bridgeLength,
        maxLandTerrainGrade,
        maxRoadGrade
      };
    }

    // Avalia perfil completo entre A(ax, az) e B(bx, bz), amostrando largura transversal para evitar clipping!
    function evaluateSpanProfile(ax, az, bx, bz, startYOverride = null, endYOverride = null, roadHalfSpan = 4.2) {
      const dx = bx - ax;
      const dz = bz - az;
      const totalLen = Math.hypot(dx, dz);
      const lenSafe = totalLen || 1;
      const rightX = -dz / lenSafe;
      const rightZ = dx / lenSafe;
      const steps = Math.max(5, Math.ceil(totalLen / 1.6));

      const raw = [];
      let wetMinIdx = Infinity;
      let wetMaxIdx = -Infinity;

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = lerp(ax, bx, t);
        const z = lerp(az, bz, t);
        const cross = getMaxGroundAcrossWidth(x, z, rightX, rightZ, roadHalfSpan);
        const isWet = cross.centerY < world.WATER_LEVEL + 0.42;

        // Usa média ponderada entre centro e borda superior (a terraplenagem nivela a encosta ao construir!)
        const idealLandY = lerp(cross.centerY, cross.maxY, 0.52) + 0.14;
        raw.push({
          t,
          d: t * totalLen,
          x,
          z,
          groundY: cross.centerY,
          clearGroundY: idealLandY,
          isWet,
          y: idealLandY,
          isBridge: false
        });
        if (isWet) {
          if (i < wetMinIdx) wetMinIdx = i;
          if (i > wetMaxIdx) wetMaxIdx = i;
        }
      }

      return finalizeSpanProfile(raw, totalLen, wetMinIdx, wetMaxIdx, startYOverride, endYOverride);
    }

    // Avalia perfil altimétrico ao longo de uma Curva Bézier Quadrática A -> C -> B
    function evaluateCurveProfile(ax, az, cx, cz, bx, bz, startYOverride = null, endYOverride = null, roadHalfSpan = 4.2) {
      function quadPoint(t) {
        const u = 1.0 - t;
        return {
          x: u * u * ax + 2 * u * t * cx + t * t * bx,
          z: u * u * az + 2 * u * t * cz + t * t * bz
        };
      }
      function quadTangent(t) {
        const u = 1.0 - t;
        let tx = 2 * u * (cx - ax) + 2 * t * (bx - cx);
        let tz = 2 * u * (cz - az) + 2 * t * (bz - cz);
        let len = Math.hypot(tx, tz);
        if (len < 0.001) {
          tx = bx - ax;
          tz = bz - az;
          len = Math.hypot(tx, tz) || 1;
        }
        return { dirX: tx / len, dirZ: tz / len };
      }

      // Medição inicial de comprimento de arco para amostragem homogênea
      const arcSamples = 28;
      let totalLen = 0;
      let prevP = quadPoint(0);
      for (let i = 1; i <= arcSamples; i++) {
        const curP = quadPoint(i / arcSamples);
        totalLen += Math.hypot(curP.x - prevP.x, curP.z - prevP.z);
        prevP = curP;
      }

      const steps = Math.max(8, Math.ceil(totalLen / 1.6));
      const raw = [];
      let wetMinIdx = Infinity;
      let wetMaxIdx = -Infinity;
      let cumD = 0;
      let lastX = ax;
      let lastZ = az;

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const p = quadPoint(t);
        if (i > 0) cumD += Math.hypot(p.x - lastX, p.z - lastZ);
        lastX = p.x;
        lastZ = p.z;

        const tan = quadTangent(t);
        const rightX = -tan.dirZ;
        const rightZ = tan.dirX;
        const cross = getMaxGroundAcrossWidth(p.x, p.z, rightX, rightZ, roadHalfSpan);
        const isWet = cross.centerY < world.WATER_LEVEL + 0.42;
        const idealLandY = lerp(cross.centerY, cross.maxY, 0.52) + 0.14;

        raw.push({
          t,
          d: cumD,
          x: p.x,
          z: p.z,
          dirX: tan.dirX,
          dirZ: tan.dirZ,
          rightX,
          rightZ,
          groundY: cross.centerY,
          clearGroundY: idealLandY,
          isWet,
          y: idealLandY,
          isBridge: false
        });
        if (isWet) {
          if (i < wetMinIdx) wetMinIdx = i;
          if (i > wetMaxIdx) wetMaxIdx = i;
        }
      }

      return finalizeSpanProfile(raw, Math.max(cumD, totalLen), wetMinIdx, wetMaxIdx, startYOverride, endYOverride);
    }

    /* ----------------------------------------------------------------------
       Construção da Fita 3D da Estrada + Calçadas Elevadas + Estrutura de Ponte
       ---------------------------------------------------------------------- */
    function buildRibbonIntoBatches(batches, frames, roadSpec, includeBridgeDetails = true) {
      if (frames.length < 2) return;

      const roadBatch = batches[roadSpec.id];
      const concBatch = batches.concrete;
      const steelBatch = batches.steel;
      const lampBatch = batches.lampEmissive;
      const glowBatch = batches.lampGlow;

      function pushLampPool(cx, cy, cz, radius = 4.4) {
        const p0 = { x: cx - radius, y: cy + 0.06, z: cz - radius };
        const p1 = { x: cx + radius, y: cy + 0.06, z: cz - radius };
        const p2 = { x: cx - radius, y: cy + 0.06, z: cz + radius };
        const p3 = { x: cx + radius, y: cy + 0.06, z: cz + radius };
        pushQuadVerts(glowBatch, p0, p1, p2, p3, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0);
      }

      const rHW = roadSpec.roadHalfW;
      const swW = roadSpec.sidewalkW;
      const totalHW = rHW + swW;
      const curbH = roadSpec.curbH;
      const swFrac = roadSpec.id === 'road-small' ? 0.155 : roadSpec.id === 'road-medium' ? 0.125 : 0.085;

      // Perfil transversal de 7 pontos (suporta largura variável por estação para transições suaves Rua <-> Avenida!)
      function stationVerts(f) {
        const rx = f.rightX;
        const rz = f.rightZ;
        const px = f.x;
        const py = f.y;
        const pz = f.z;
        const frHW = f.roadHalfW !== undefined ? f.roadHalfW : rHW;
        const fswW = f.sidewalkW !== undefined ? f.sidewalkW : swW;
        const fTotHW = frHW + fswW;
        const fCurbH = f.curbH !== undefined ? f.curbH : curbH;

        function off(lat, dy) {
          return { x: px + rx * lat, y: py + dy, z: pz + rz * lat };
        }

        return {
          swOutL: off(-fTotHW, fCurbH),
          curbTopL: off(-frHW - 0.07, fCurbH),
          gutterL: off(-frHW, 0.0),
          crown: off(0.0, 0.025),
          gutterR: off(frHW, 0.0),
          curbTopR: off(frHW + 0.07, fCurbH),
          swOutR: off(fTotHW, fCurbH),
          embankL: off(-fTotHW - 1.15, -2.15),
          embankR: off(fTotHW + 1.15, -2.15),
          deckBotL: off(-fTotHW + 0.12, -0.78),
          deckBotR: off(fTotHW - 0.12, -0.78)
        };
      }

      const stList = frames.map(stationVerts);
      let arcV = 0;

      for (let i = 0; i < frames.length - 1; i++) {
        const f0 = frames[i];
        const f1 = frames[i + 1];
        const s0 = stList[i];
        const s1 = stList[i + 1];

        const segStep = Math.hypot(f1.x - f0.x, f1.y - f0.y, f1.z - f0.z);
        const v0 = arcV / 7.5;
        arcV += segStep;
        const v1 = arcV / 7.5;

        // 1. Calçada Esquerda
        pushQuadVerts(roadBatch, s1.swOutL, s1.curbTopL, s0.swOutL, s0.curbTopL, 0, 1, 0, 0.0, v1, swFrac * 0.88, v1, 0.0, v0, swFrac * 0.88, v0);
        // 2. Face inclinada do Meio-Fio Esquerdo
        pushQuadVerts(roadBatch, s1.curbTopL, s1.gutterL, s0.curbTopL, s0.gutterL, f0.rightX * 0.7, 0.7, f0.rightZ * 0.7, swFrac * 0.88, v1, swFrac, v1, swFrac * 0.88, v0, swFrac, v0);
        // 3. Pista Esquerda -> Centro
        pushQuadVerts(roadBatch, s1.gutterL, s1.crown, s0.gutterL, s0.crown, 0, 1, 0, swFrac, v1, 0.5, v1, swFrac, v0, 0.5, v0);
        // 4. Centro -> Pista Direita
        pushQuadVerts(roadBatch, s1.crown, s1.gutterR, s0.crown, s0.gutterR, 0, 1, 0, 0.5, v1, 1.0 - swFrac, v1, 0.5, v0, 1.0 - swFrac, v0);
        // 5. Face inclinada do Meio-Fio Direito
        pushQuadVerts(roadBatch, s1.gutterR, s1.curbTopR, s0.gutterR, s0.curbTopR, -f0.rightX * 0.7, 0.7, -f0.rightZ * 0.7, 1.0 - swFrac, v1, 1.0 - swFrac * 0.88, v1, 1.0 - swFrac, v0, 1.0 - swFrac * 0.88, v0);
        // 6. Calçada Direita
        pushQuadVerts(roadBatch, s1.curbTopR, s1.swOutR, s0.curbTopR, s0.swOutR, 0, 1, 0, 1.0 - swFrac * 0.88, v1, 1.0, v1, 1.0 - swFrac * 0.88, v0, 1.0, v0);

        const isBridgeSpan = f0.isBridge || f1.isBridge;

        if (!isBridgeSpan) {
          // Talude / aterro lateral profundo até o terreno para estradas nunca flutuarem em encostas
          const embCol = [0.50, 0.48, 0.45];
          pushQuadVerts(concBatch, s1.swOutL, s0.swOutL, s1.embankL, s0.embankL, -f0.rightX, 0.4, -f0.rightZ, 0, 1, 1, 1, 0, 0, 1, 0, embCol);
          pushQuadVerts(concBatch, s0.swOutR, s1.swOutR, s0.embankR, s1.embankR, f0.rightX, 0.4, f0.rightZ, 0, 1, 1, 1, 0, 0, 1, 0, embCol);

          // Rodovia Expressa em terra firme: guard-rails metálicos contínuos nos acostamentos!
          if (roadSpec.isHighway && includeBridgeDetails) {
            for (const side of [-1, 1]) {
              const lat = side * (totalHW - 0.12);
              const rA1 = { x: f0.x + f0.rightX * lat, y: f0.y + curbH + 0.44, z: f0.z + f0.rightZ * lat };
              const rB1 = { x: f1.x + f1.rightX * lat, y: f1.y + curbH + 0.44, z: f1.z + f1.rightZ * lat };
              const rA2 = { x: rA1.x, y: rA1.y + 0.24, z: rA1.z };
              const rB2 = { x: rB1.x, y: rB1.y + 0.24, z: rB1.z };
              pushQuadVerts(steelBatch, rA2, rB2, rA1, rB1, side * f0.rightX, 0.15, side * f0.rightZ, 0, 1, 1, 1, 0, 0, 1, 0, [0.58, 0.62, 0.66]);
            }
          }
        } else {
          // Viga-caixão estrutural de concreto sob o tabuleiro da ponte
          const sideCol = [0.76, 0.78, 0.80];
          const botCol = [0.54, 0.56, 0.59];
          pushQuadVerts(concBatch, s1.swOutL, s0.swOutL, s1.deckBotL, s0.deckBotL, -f0.rightX, -0.15, -f0.rightZ, 0, 1, 1, 1, 0, 0, 1, 0, sideCol);
          pushQuadVerts(concBatch, s0.swOutR, s1.swOutR, s0.deckBotR, s1.deckBotR, f0.rightX, -0.15, f0.rightZ, 0, 1, 1, 1, 0, 0, 1, 0, sideCol);
          pushQuadVerts(concBatch, s0.deckBotL, s1.deckBotL, s0.deckBotR, s1.deckBotR, 0, -1, 0, 0, 1, 1, 1, 0, 0, 1, 0, botCol);

          if (includeBridgeDetails) {
            // Guard-rails contínuos nas duas bordas externas da ponte (duplo trilho metálico + mureta baixa)
            for (const side of [-1, 1]) {
              const lat = side * (totalHW - 0.08);
              const pA_low = { x: f0.x + f0.rightX * lat, y: f0.y + curbH, z: f0.z + f0.rightZ * lat };
              const pB_low = { x: f1.x + f1.rightX * lat, y: f1.y + curbH, z: f1.z + f1.rightZ * lat };
              const pA_parapet = { x: pA_low.x, y: pA_low.y + 0.34, z: pA_low.z };
              const pB_parapet = { x: pB_low.x, y: pB_low.y + 0.34, z: pB_low.z };

              // Mureta de concreto de base do guarda-corpo (faces interna e externa)
              pushQuadVerts(concBatch, pA_parapet, pB_parapet, pA_low, pB_low, side * f0.rightX, 0.1, side * f0.rightZ, 0, 1, 1, 1, 0, 0, 1, 0, [0.80, 0.82, 0.84]);
              pushQuadVerts(concBatch, pB_parapet, pA_parapet, pB_low, pA_low, -side * f0.rightX, 0.1, -side * f0.rightZ, 0, 1, 1, 1, 0, 0, 1, 0, [0.74, 0.76, 0.78]);

              // Corrimão tubular superior de aço nos dois lados
              const rA1 = { x: pA_low.x, y: pA_low.y + 0.76, z: pA_low.z };
              const rB1 = { x: pB_low.x, y: pB_low.y + 0.76, z: pB_low.z };
              const rA2 = { x: pA_low.x, y: pA_low.y + 0.85, z: pA_low.z };
              const rB2 = { x: pB_low.x, y: pB_low.y + 0.85, z: pB_low.z };
              pushQuadVerts(steelBatch, rA2, rB2, rA1, rB1, side * f0.rightX, 0.2, side * f0.rightZ, 0, 1, 1, 1, 0, 0, 1, 0, [0.52, 0.56, 0.60]);
              pushQuadVerts(steelBatch, rB2, rA2, rB1, rA1, -side * f0.rightX, 0.2, -side * f0.rightZ, 0, 1, 1, 1, 0, 0, 1, 0, [0.52, 0.56, 0.60]);
            }
          }
        }
        // Barreira central 3D estilo Jersey na Rodovia Expressa (omite na zona de transição com ruas urbanas!)
        if (roadSpec.isHighway && includeBridgeDetails && !f0.noMedian && !f1.noMedian) {
          const jBase = 0.24;
          const jTop = 0.11;
          const jH = 0.60;
          const bL0 = { x: f0.x - f0.rightX * jBase, y: f0.y + 0.02, z: f0.z - f0.rightZ * jBase };
          const bL1 = { x: f1.x - f1.rightX * jBase, y: f1.y + 0.02, z: f1.z - f1.rightZ * jBase };
          const tL0 = { x: f0.x - f0.rightX * jTop, y: f0.y + jH, z: f0.z - f0.rightZ * jTop };
          const tL1 = { x: f1.x - f1.rightX * jTop, y: f1.y + jH, z: f1.z - f1.rightZ * jTop };
          const tR0 = { x: f0.x + f0.rightX * jTop, y: f0.y + jH, z: f0.z + f0.rightZ * jTop };
          const tR1 = { x: f1.x + f1.rightX * jTop, y: f1.y + jH, z: f1.z + f1.rightZ * jTop };
          const bR0 = { x: f0.x + f0.rightX * jBase, y: f0.y + 0.02, z: f0.z + f0.rightZ * jBase };
          const bR1 = { x: f1.x + f1.rightX * jBase, y: f1.y + 0.02, z: f1.z + f1.rightZ * jBase };

          pushQuadVerts(concBatch, tL1, tL0, bL1, bL0, -f0.rightX, 0.25, -f0.rightZ, 0, 1, 1, 1, 0, 0, 1, 0, [0.76, 0.78, 0.80]);
          pushQuadVerts(concBatch, tR0, tR1, bR0, bR1, f0.rightX, 0.25, f0.rightZ, 0, 1, 1, 1, 0, 0, 1, 0, [0.76, 0.78, 0.80]);
          pushQuadVerts(concBatch, tL1, tR1, tL0, tR0, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, [0.86, 0.88, 0.90]);
        }
      }

      if (!includeBridgeDetails) return;

      // Pilares de Concreto na Água, Cabeceiras, Guard-Rails, e Postes de Rodovia/Ponte
      let distAcc = 0;
      let nextPierDist = 7.5;
      let nextPostDist = 1.5;
      let nextLampDist = 6.0;
      let nextHwyPostDist = 2.0;
      let nextHwyLampDist = 8.0;
      let nextUrbanLampDist = 9.0;
      let urbanLampSide = 1;

      for (let i = 0; i < frames.length - 1; i++) {
        const f0 = frames[i];
        const f1 = frames[i + 1];
        const segLen = Math.hypot(f1.x - f0.x, f1.z - f0.z);
        if (segLen < 0.001) continue;

        const yaw = Math.atan2(f1.x - f0.x, f1.z - f0.z);

        // Cabeceira de concreto na transição terra <-> ponte
        if (f0.isBridge !== f1.isBridge) {
          const fb = f0.isBridge ? f0 : f1;
          const abH = Math.max(2.2, fb.y - fb.groundY + 1.4);
          pushBox(concBatch, fb.x, fb.y - abH * 0.5 - 0.15, fb.z, totalHW * 2.04, abH, 1.6, yaw, [0.68, 0.70, 0.72]);
        }

        // Montantes laterais e postes duplos centrais exclusivos da Rodovia Expressa (em terra firme)
        if (roadSpec.isHighway && !f0.isBridge && !f1.isBridge) {
          while (nextHwyPostDist <= distAcc + segLen) {
            const localT = clamp((nextHwyPostDist - distAcc) / segLen, 0, 1);
            const px = lerp(f0.x, f1.x, localT);
            const py = lerp(f0.y, f1.y, localT);
            const pz = lerp(f0.z, f1.z, localT);
            for (const side of [-1, 1]) {
              const lat = side * (totalHW - 0.12);
              pushBox(steelBatch, px + f0.rightX * lat, py + curbH + 0.34, pz + f0.rightZ * lat, 0.09, 0.62, 0.09, yaw, [0.42, 0.46, 0.50]);
            }
            nextHwyPostDist += 4.2;
          }
          while (nextHwyLampDist <= distAcc + segLen) {
            const localT = clamp((nextHwyLampDist - distAcc) / segLen, 0, 1);
            const px = lerp(f0.x, f1.x, localT);
            const py = lerp(f0.y, f1.y, localT);
            const pz = lerp(f0.z, f1.z, localT);
            const poleH = 4.6;
            pushBox(steelBatch, px, py + 0.55 + poleH * 0.5, pz, 0.14, poleH, 0.14, yaw, [0.30, 0.34, 0.39]);
            pushBox(steelBatch, px, py + 0.55 + poleH, pz, 2.2, 0.10, 0.12, yaw, [0.34, 0.38, 0.44]);
            for (const side of [-1, 1]) {
              pushBox(lampBatch, px + f0.rightX * side * 0.98, py + 0.55 + poleH - 0.06, pz + f0.rightZ * side * 0.98, 0.34, 0.08, 0.22, yaw, [1.0, 0.94, 0.78]);
            }
            pushLampPool(px, py, pz, 5.8);
            nextHwyLampDist += 18.0;
          }
        } else {
          nextHwyPostDist = distAcc + segLen + 2.0;
          nextHwyLampDist = distAcc + segLen + 6.0;
        }

        // Postes urbanos elegantes nas calçadas de Ruas Locais e Avenidas (alternados a cada 18m)
        if (!roadSpec.isHighway && !f0.isBridge && !f1.isBridge) {
          while (nextUrbanLampDist <= distAcc + segLen) {
            const localT = clamp((nextUrbanLampDist - distAcc) / segLen, 0, 1);
            const px = lerp(f0.x, f1.x, localT);
            const py = lerp(f0.y, f1.y, localT);
            const pz = lerp(f0.z, f1.z, localT);
            const poleH = 3.7;
            const lat = urbanLampSide * (totalHW - 0.22);
            const bx = px + f0.rightX * lat;
            const bz = pz + f0.rightZ * lat;
            pushBox(steelBatch, bx, py + curbH + poleH * 0.5, bz, 0.11, poleH, 0.11, yaw, [0.28, 0.32, 0.37]);
            const armCx = bx - f0.rightX * urbanLampSide * 0.45;
            const armCz = bz - f0.rightZ * urbanLampSide * 0.45;
            pushBox(steelBatch, armCx, py + curbH + poleH, armCz, 0.92, 0.08, 0.10, yaw, [0.32, 0.36, 0.42]);
            const lx = bx - f0.rightX * urbanLampSide * 0.85;
            const lz = bz - f0.rightZ * urbanLampSide * 0.85;
            pushBox(lampBatch, lx, py + curbH + poleH - 0.05, lz, 0.32, 0.08, 0.20, yaw, [1.0, 0.94, 0.78]);
            pushLampPool(lx, py, lz, 4.5);
            urbanLampSide *= -1;
            nextUrbanLampDist += 18.0;
          }
        } else {
          nextUrbanLampDist = distAcc + segLen + 8.0;
        }

        if (f0.isBridge || f1.isBridge) {
          // Montantes verticais do guard-rail a cada 3.2m
          while (nextPostDist <= distAcc + segLen) {
            const localT = clamp((nextPostDist - distAcc) / segLen, 0, 1);
            const px = lerp(f0.x, f1.x, localT);
            const py = lerp(f0.y, f1.y, localT);
            const pz = lerp(f0.z, f1.z, localT);
            const rx = f0.rightX;
            const rz = f0.rightZ;
            for (const side of [-1, 1]) {
              const lat = side * (totalHW - 0.08);
              pushBox(steelBatch, px + rx * lat, py + curbH + 0.58, pz + rz * lat, 0.10, 0.58, 0.10, yaw, [0.44, 0.48, 0.53]);
            }
            nextPostDist += 3.2;
          }

          // Postes de iluminação elegantes da ponte a cada 14m (em ambos os lados)
          while (nextLampDist <= distAcc + segLen) {
            const localT = clamp((nextLampDist - distAcc) / segLen, 0, 1);
            const px = lerp(f0.x, f1.x, localT);
            const py = lerp(f0.y, f1.y, localT);
            const pz = lerp(f0.z, f1.z, localT);
            const rx = f0.rightX;
            const rz = f0.rightZ;
            const poleH = 3.85;

            for (const side of [-1, 1]) {
              const lat = side * (totalHW - 0.18);
              const bx = px + rx * lat;
              const bz = pz + rz * lat;
              // Coluna metálica escura
              pushBox(steelBatch, bx, py + curbH + poleH * 0.5, bz, 0.13, poleH, 0.13, yaw, [0.28, 0.31, 0.35]);
              // Braço horizontal projetado sobre a pista
              const armLen = 1.05;
              const armCx = bx - rx * side * (armLen * 0.48);
              const armCz = bz - rz * side * (armLen * 0.48);
              pushBox(steelBatch, armCx, py + curbH + poleH + 0.04, armCz, armLen, 0.09, 0.11, yaw, [0.30, 0.33, 0.38]);
              // Luminária LED quente emissiva
              const lampX = bx - rx * side * (armLen * 0.88);
              const lampZ = bz - rz * side * (armLen * 0.88);
              pushBox(lampBatch, lampX, py + curbH + poleH - 0.04, lampZ, 0.34, 0.08, 0.22, yaw, [1.0, 0.94, 0.78]);
              pushLampPool(lampX, py, lampZ, 4.6);
            }
            nextLampDist += 14.0;
          }

          // Pilares duplos de concreto estrutural dentro do rio / vãos altos a cada ~15.5m
          while (nextPierDist <= distAcc + segLen) {
            const localT = clamp((nextPierDist - distAcc) / segLen, 0, 1);
            const px = lerp(f0.x, f1.x, localT);
            const py = lerp(f0.y, f1.y, localT);
            const pz = lerp(f0.z, f1.z, localT);
            const groundY = lerp(f0.groundY, f1.groundY, localT);
            const clearance = py - groundY;

            if (clearance > 1.75) {
              const rx = f0.rightX;
              const rz = f0.rightZ;
              // Travessa superior (cap beam) sob a viga
              pushBox(concBatch, px, py - 0.96, pz, totalHW * 1.78, 0.52, 1.18, yaw, [0.70, 0.72, 0.75]);

              // Duas colunas de concreto descendo até o fundo do leito do rio + sapata submersa
              const botY = groundY - 0.95;
              const colTopY = py - 1.18;
              const colH = Math.max(0.8, colTopY - botY);
              const colCy = botY + colH * 0.5;
              const colOffset = Math.max(1.4, rHW * 0.68);

              for (const side of [-1, 1]) {
                const cx = px + rx * side * colOffset;
                const cz = pz + rz * side * colOffset;
                pushBox(concBatch, cx, colCy, cz, 0.88, colH, 1.05, yaw, [0.64, 0.67, 0.70]);
              }

              // Sapata / bloco de fundação na linha d'água / leito do rio (corta-mar)
              const footingY = Math.min(py - 1.5, Math.max(groundY + 0.35, world.WATER_LEVEL - 0.12));
              const footingH = Math.max(1.2, footingY - (groundY - 1.0));
              pushBox(concBatch, px, (groundY - 1.0) + footingH * 0.5, pz, totalHW * 1.62, footingH, 2.05, yaw, [0.48, 0.51, 0.53]);
            }
            nextPierDist += 15.5;
          }
        } else {
          nextPostDist = distAcc + segLen + 1.2;
          nextLampDist = distAcc + segLen + 5.0;
          nextPierDist = distAcc + segLen + 6.5;
        }

        distAcc += segLen;
      }
    }

    /* ----------------------------------------------------------------------
       Utilitários de Topologia do Grafo (Nós, Segmentos, Trim e Curvas)
       ---------------------------------------------------------------------- */
    function getSegmentSpec(seg) {
      return ROAD_TYPES[seg.type] || ROAD_TYPES['road-small'];
    }

    function sampleFrameAlongSegment(seg, distFromStart) {
      const pts = seg.profile.points;
      const total = seg.profile.totalLen;
      const d = clamp(distFromStart, 0, total);
      let idx = 0;
      while (idx < pts.length - 2 && pts[idx + 1].d < d) idx++;

      const p0 = pts[idx];
      const p1 = pts[idx + 1];
      const span = Math.max(p1.d - p0.d, 0.0001);
      const t = clamp((d - p0.d) / span, 0, 1);

      const x = lerp(p0.x, p1.x, t);
      const y = lerp(p0.y, p1.y, t);
      const z = lerp(p0.z, p1.z, t);
      const groundY = lerp(p0.groundY, p1.groundY, t);

      const dx = seg.endNode.x - seg.startNode.x;
      const dz = seg.endNode.z - seg.startNode.z;
      const len = Math.hypot(dx, dz) || 1;
      const dirX = dx / len;
      const dirZ = dz / len;
      // Right vector: forward(dirX, 0, dirZ) × up(0,1,0) = (-dirZ, 0, dirX)
      const rightX = -dirZ;
      const rightZ = dirX;

      return {
        x,
        y,
        z,
        groundY,
        isBridge: p0.isBridge || p1.isBridge,
        dirX,
        dirZ,
        rightX,
        rightZ
      };
    }

    // Calcula quanto cada segmento recua (trim) ao chegar em um nó para abrir espaço para curvas ou cruzamentos
    function computeNodeLayout(node) {
      const armEntries = [];
      for (const segId of node.segments) {
        const seg = segments.get(segId);
        if (!seg) continue;
        const isStart = seg.startNode.id === node.id;
        const other = isStart ? seg.endNode : seg.startNode;
        const dx = other.x - node.x;
        const dz = other.z - node.z;
        const len = Math.hypot(dx, dz) || 1;
        const spec = getSegmentSpec(seg);
        armEntries.push({
          seg,
          isStart,
          spec,
          totalHW: spec.roadHalfW + spec.sidewalkW,
          roadHW: spec.roadHalfW,
          ux: dx / len,
          uz: dz / len,
          angle: Math.atan2(dz, dx),
          segLen: seg.profile.totalLen,
          trim: 0
        });
      }

      // Ordena no sentido anti-horário
      armEntries.sort((a, b) => a.angle - b.angle);

      if (armEntries.length === 1) {
        armEntries[0].trim = 0.0;
      } else if (armEntries.length === 2) {
        const a0 = armEntries[0];
        const a1 = armEntries[1];
        const dot = clamp(a0.ux * a1.ux + a0.uz * a1.uz, -0.999, 0.999);
        const angleBetween = Math.acos(dot); // pi = linha reta, menor = curva fechada
        const maxHW = Math.max(a0.totalHW, a1.totalHW);
        const halfAng = Math.max(0.24, angleBetween * 0.5);
        const typeMismatch = a0.spec.id !== a1.spec.id;
        // Transição entre tipos diferentes (ex: Rua Local -> Avenida) ganha trecho cônico suave de ~11m!
        const minTrim = typeMismatch ? 5.6 : 2.2;
        const idealTrim = Math.max(minTrim, maxHW / Math.tan(halfAng) + 3.4);
        const maxAllowed = Math.min(a0.segLen, a1.segLen) * 0.42;
        const trim = clamp(idealTrim, minTrim, Math.max(minTrim, maxAllowed));
        a0.trim = trim;
        a1.trim = trim;
      } else if (armEntries.length >= 3) {
        let maxHW = 0;
        for (const a of armEntries) maxHW = Math.max(maxHW, a.totalHW);

        for (let i = 0; i < armEntries.length; i++) {
          const curr = armEntries[i];
          const prev = armEntries[(i - 1 + armEntries.length) % armEntries.length];
          const next = armEntries[(i + 1) % armEntries.length];

          let angPrev = curr.angle - prev.angle;
          if (angPrev <= 0) angPrev += Math.PI * 2;
          let angNext = next.angle - curr.angle;
          if (angNext <= 0) angNext += Math.PI * 2;

          const minNeighborAng = Math.max(0.38, Math.min(angPrev, angNext));
          const needed = maxHW / Math.tan(minNeighborAng * 0.5) + 3.1;
          const minNeeded = maxHW + 3.0;
          curr.trim = clamp(needed, minNeeded, Math.max(minNeeded, curr.segLen * 0.44));
        }
      }

      node.arms = armEntries;
      for (const arm of armEntries) {
        if (arm.isStart) arm.seg.trimStart = arm.trim;
        else arm.seg.trimEnd = arm.trim;
      }
    }

    // Constrói geometria 3D de um Nó: Cul-de-sac (grau 1), Curva Bézier (grau 2) ou Cruzamento com Faixas (grau 3+)
    function buildNodeGeometry(node) {
      const batches = createBatchCollector();
      const arms = node.arms || [];
      if (arms.length === 0) return batches;

      // Caso 1: Fim de rua arredondado (Cul-de-sac) com calçada e meio-fio contínuos
      if (arms.length === 1) {
        const arm = arms[0];
        const spec = arm.spec;
        const endDist = arm.isStart ? 0 : arm.seg.profile.totalLen;
        const f = sampleFrameAlongSegment(arm.seg, endDist);
        // Vetor apontando PARA FORA do fim da rua
        const outX = -arm.ux;
        const outZ = -arm.uz;
        const rightX = -outZ;
        const rightZ = outX;

        const rRoad = spec.roadHalfW;
        const rTotal = spec.roadHalfW + spec.sidewalkW;
        const curbH = spec.curbH;
        const steps = 10;
        const jBatch = batches.junction;
        const cBatch = batches.concrete;

        for (let i = 0; i < steps; i++) {
          const a0 = -Math.PI * 0.5 + (i / steps) * Math.PI;
          const a1 = -Math.PI * 0.5 + ((i + 1) / steps) * Math.PI;

          const dir0X = rightX * Math.sin(a0) + outX * Math.cos(a0);
          const dir0Z = rightZ * Math.sin(a0) + outZ * Math.cos(a0);
          const dir1X = rightX * Math.sin(a1) + outX * Math.cos(a1);
          const dir1Z = rightZ * Math.sin(a1) + outZ * Math.cos(a1);

          // Setor de asfalto
          pushVert(jBatch, f.x, f.y + 0.015, f.z, 0, 1, 0, 0.5, 0.75);
          pushVert(jBatch, f.x + dir1X * rRoad, f.y, f.z + dir1Z * rRoad, 0, 1, 0, 0.7, 0.85);
          pushVert(jBatch, f.x + dir0X * rRoad, f.y, f.z + dir0Z * rRoad, 0, 1, 0, 0.3, 0.85);

          // Meio-fio e calçada circular contornando o fim da via
          const g0 = { x: f.x + dir0X * rRoad, y: f.y, z: f.z + dir0Z * rRoad };
          const g1 = { x: f.x + dir1X * rRoad, y: f.y, z: f.z + dir1Z * rRoad };
          const c0 = { x: f.x + dir0X * (rRoad + 0.07), y: f.y + curbH, z: f.z + dir0Z * (rRoad + 0.07) };
          const c1 = { x: f.x + dir1X * (rRoad + 0.07), y: f.y + curbH, z: f.z + dir1Z * (rRoad + 0.07) };
          const s0 = { x: f.x + dir0X * rTotal, y: f.y + curbH, z: f.z + dir0Z * rTotal };
          const s1 = { x: f.x + dir1X * rTotal, y: f.y + curbH, z: f.z + dir1Z * rTotal };
          const e0 = { x: f.x + dir0X * (rTotal + 0.42), y: f.y - 0.55, z: f.z + dir0Z * (rTotal + 0.42) };
          const e1 = { x: f.x + dir1X * (rTotal + 0.42), y: f.y - 0.55, z: f.z + dir1Z * (rTotal + 0.42) };

          pushQuadVerts(cBatch, c0, c1, g0, g1, -dir0X * 0.7, 0.7, -dir0Z * 0.7, 0, 1, 1, 1, 0, 0, 1, 0, [0.92, 0.93, 0.95]);
          pushQuadVerts(cBatch, s0, s1, c0, c1, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, [0.96, 0.97, 0.98]);
          pushQuadVerts(cBatch, e0, e1, s0, s1, dir0X, 0.4, dir0Z, 0, 0, 1, 0, 0, 1, 1, 1, [0.54, 0.52, 0.49]);
        }
        return batches;
      }

      // Caso 2: Curva Suave Bézier Quadrática + Transição Cônica Suave entre Tipos de Via!
      if (arms.length === 2) {
        const a0 = arms[0];
        const a1 = arms[1];
        const isTransition = a0.spec.id !== a1.spec.id;
        // Usa a textura da via mais larga (em transição cônica as bordas e faixas se alargam/estreitam suavemente!)
        const dominantSpec = a0.roadHW >= a1.roadHW ? a0.spec : a1.spec;

        const d0 = a0.isStart ? a0.trim : a0.seg.profile.totalLen - a0.trim;
        const d1 = a1.isStart ? a1.trim : a1.seg.profile.totalLen - a1.trim;
        const fStart = sampleFrameAlongSegment(a0.seg, d0);
        const fEnd = sampleFrameAlongSegment(a1.seg, d1);

        const curveSteps = isTransition ? 12 : 10;
        const frames = [];
        for (let i = 0; i <= curveSteps; i++) {
          const t = i / curveSteps;
          const omt = 1 - t;
          const blend = smoothstep(0, 1, t);

          const x = omt * omt * fStart.x + 2 * omt * t * node.x + t * t * fEnd.x;
          const z = omt * omt * fStart.z + 2 * omt * t * node.z + t * t * fEnd.z;
          const y = omt * omt * fStart.y + 2 * omt * t * node.y + t * t * fEnd.y;

          let tx = 2 * omt * (node.x - fStart.x) + 2 * t * (fEnd.x - node.x);
          let tz = 2 * omt * (node.z - fStart.z) + 2 * t * (fEnd.z - node.z);
          const tLen = Math.hypot(tx, tz) || 1;
          tx /= tLen;
          tz /= tLen;

          const curRoadHW = lerp(a0.spec.roadHalfW, a1.spec.roadHalfW, blend);
          const curSidewalkW = lerp(a0.spec.sidewalkW, a1.spec.sidewalkW, blend);
          const curCurbH = lerp(a0.spec.curbH, a1.spec.curbH, blend);

          const groundCross = getMaxGroundAcrossWidth(x, z, -tz, tx, curRoadHW + curSidewalkW);
          const groundY = groundCross.centerY;
          const safeY = Math.max(y, lerp(groundCross.centerY, groundCross.maxY, 0.52) + 0.14);
          const isBridge = (fStart.isBridge && fEnd.isBridge) || safeY - groundY > 1.25 || groundY < world.WATER_LEVEL + 0.35;

          frames.push({
            x,
            y: safeY,
            z,
            groundY,
            isBridge,
            rightX: -tz,
            rightZ: tx,
            roadHalfW: curRoadHW,
            sidewalkW: curSidewalkW,
            curbH: curCurbH,
            noMedian: isTransition
          });
        }

        buildRibbonIntoBatches(batches, frames, dominantSpec, !isTransition);
        // Rebaixa o terreno acompanhando exatamente a inclinação 3D da curva Bézier!
        if (world.gradeTerrainAlongSamples) {
          world.gradeTerrainAlongSamples(frames, dominantSpec.roadHalfW + dominantSpec.sidewalkW, 6.5);
        }
        return batches;
      }

      // Caso 3: Cruzamento Urbano (T, 4 vias ou mais) com Faixas de Pedestres e Esquinas Arredondadas!
      const jBatch = batches.junction;
      const cBatch = batches.concrete;

      // Calcula os portais de entrada de cada braço no cruzamento
      const portals = arms.map((arm) => {
        const dist = arm.isStart ? arm.trim : arm.seg.profile.totalLen - arm.trim;
        const f = sampleFrameAlongSegment(arm.seg, dist);
        // Direção OLHANDO DO NÓ PARA O BRAÇO = (arm.ux, arm.uz)
        // Olhando de cima (+Y), à esquerda dessa direção (sentido horário ou anti-horário):
        // Com arm ordenado por atan2(dz, dx) crescente:
        // cross((ux, 0, uz), up(0,1,0)) = (-uz, 0, ux) -> aponta para ângulo MENOR (horário),
        // enquanto (+uz, 0, -ux) aponta para ângulo MAIOR (próximo braço `i+1`!)
        const ccwX = -arm.uz; // wait: let's check atan2(dz, dx)!
        // Se ux=1, uz=0 (angle=0): próximo angle > 0 tem dz > 0 => vetor (0, +1) = (-uz, ux)? Wait: -uz = 0, ux = 1 -> (0, 1)!
        // Verificação: ux=1, uz=0 -> (-uz, ux) = (0, 1) que tem atan2(1, 0) = +pi/2 > 0! SIM!
        // Logo `ccwSide = (-arm.uz, arm.ux)` aponta para o vizinho `i+1`, e `cwSide = (arm.uz, -arm.ux)` aponta para `i-1`!
        const nextSideX = -arm.uz;
        const nextSideZ = arm.ux;
        const prevSideX = arm.uz;
        const prevSideZ = -arm.ux;

        const rHW = arm.roadHW;
        const totHW = arm.totalHW;
        const curbH = arm.spec.curbH;

        // Recuo curto de 2.1m para pintar a faixa de pedestres na boca da rua
        const cwDepth = Math.min(2.1, arm.trim * 0.45);
        const innerX = f.x - arm.ux * cwDepth;
        const innerZ = f.z - arm.uz * cwDepth;
        const innerY = lerp(f.y, node.y, 0.35);

        return {
          arm,
          f,
          curbH,
          rHW,
          totHW,
          nextSideX,
          nextSideZ,
          prevSideX,
          prevSideZ,
          // Boca externa (conectada exatamente ao segmento trimado!)
          outerPrevRoad: { x: f.x + prevSideX * rHW, y: f.y, z: f.z + prevSideZ * rHW },
          outerNextRoad: { x: f.x + nextSideX * rHW, y: f.y, z: f.z + nextSideZ * rHW },
          outerPrevCurb: { x: f.x + prevSideX * (rHW + 0.07), y: f.y + curbH, z: f.z + prevSideZ * (rHW + 0.07) },
          outerNextCurb: { x: f.x + nextSideX * (rHW + 0.07), y: f.y + curbH, z: f.z + nextSideZ * (rHW + 0.07) },
          outerPrevSW: { x: f.x + prevSideX * totHW, y: f.y + curbH, z: f.z + prevSideZ * totHW },
          outerNextSW: { x: f.x + nextSideX * totHW, y: f.y + curbH, z: f.z + nextSideZ * totHW },
          // Linha interna após a faixa de pedestres
          innerPrevRoad: { x: innerX + prevSideX * rHW, y: innerY, z: innerZ + prevSideZ * rHW },
          innerNextRoad: { x: innerX + nextSideX * rHW, y: innerY, z: innerZ + nextSideZ * rHW },
          innerPrevCurb: { x: innerX + prevSideX * (rHW + 0.07), y: innerY + curbH, z: innerZ + prevSideZ * (rHW + 0.07) },
          innerNextCurb: { x: innerX + nextSideX * (rHW + 0.07), y: innerY + curbH, z: innerZ + nextSideZ * (rHW + 0.07) },
          innerPrevSW: { x: innerX + prevSideX * totHW, y: innerY + curbH, z: innerZ + prevSideZ * totHW },
          innerNextSW: { x: innerX + nextSideX * totHW, y: innerY + curbH, z: innerZ + nextSideZ * totHW }
        };
      });

      const centerPt = { x: node.x, y: node.y + 0.02, z: node.z };

      // 1. Faixas de pedestres (somente vias urbanas; rodovias usam asfalto limpo) e calçadas na boca de cada braço
      for (const p of portals) {
        const isHwyArm = Boolean(p.arm.spec.isHighway);
        // v ∈ [0.05..0.44] = faixa de pedestres; v ∈ [0.60..0.90] = asfalto limpo
        const vTop = isHwyArm ? 0.88 : 0.44;
        const vBot = isHwyArm ? 0.62 : 0.06;
        pushQuadVerts(
          jBatch,
          p.innerNextRoad,
          p.innerPrevRoad,
          p.outerNextRoad,
          p.outerPrevRoad,
          0, 1, 0,
          0.04, vTop,
          0.96, vTop,
          0.04, vBot,
          0.96, vBot
        );

        // Calçadas curtas laterais acompanhando a faixa de pedestres (ambos os lados + saia de aterro)
        pushQuadVerts(cBatch, p.innerPrevCurb, p.innerPrevSW, p.outerPrevCurb, p.outerPrevSW, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, [0.96, 0.97, 0.98]);
        pushQuadVerts(cBatch, p.innerPrevRoad, p.innerPrevCurb, p.outerPrevRoad, p.outerPrevCurb, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, [0.88, 0.90, 0.92]);
        const inPrevEmb = { x: p.innerPrevSW.x + p.prevSideX * 0.35, y: p.innerPrevSW.y - p.curbH - 0.55, z: p.innerPrevSW.z + p.prevSideZ * 0.35 };
        const outPrevEmb = { x: p.outerPrevSW.x + p.prevSideX * 0.35, y: p.outerPrevSW.y - p.curbH - 0.55, z: p.outerPrevSW.z + p.prevSideZ * 0.35 };
        pushQuadVerts(cBatch, p.innerPrevSW, inPrevEmb, p.outerPrevSW, outPrevEmb, p.prevSideX, 0.3, p.prevSideZ, 0, 1, 1, 1, 0, 0, 1, 0, [0.54, 0.52, 0.49]);

        pushQuadVerts(cBatch, p.innerNextSW, p.innerNextCurb, p.outerNextSW, p.outerNextCurb, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, [0.96, 0.97, 0.98]);
        pushQuadVerts(cBatch, p.innerNextCurb, p.innerNextRoad, p.outerNextCurb, p.outerNextRoad, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, [0.88, 0.90, 0.92]);
        const inNextEmb = { x: p.innerNextSW.x + p.nextSideX * 0.35, y: p.innerNextSW.y - p.curbH - 0.55, z: p.innerNextSW.z + p.nextSideZ * 0.35 };
        const outNextEmb = { x: p.outerNextSW.x + p.nextSideX * 0.35, y: p.outerNextSW.y - p.curbH - 0.55, z: p.outerNextSW.z + p.nextSideZ * 0.35 };
        pushQuadVerts(cBatch, inNextEmb, p.innerNextSW, outNextEmb, p.outerNextSW, p.nextSideX, 0.3, p.nextSideZ, 0, 0, 1, 0, 0, 1, 1, 1, [0.54, 0.52, 0.49]);

        // Triângulo central de asfalto em frente à boca da via (v >= 0.55 = asfalto granulado limpo)
        pushVert(jBatch, centerPt.x, centerPt.y, centerPt.z, 0, 1, 0, 0.5, 0.75);
        pushVert(jBatch, p.innerNextRoad.x, p.innerNextRoad.y, p.innerNextRoad.z, 0, 1, 0, 0.8, 0.85);
        pushVert(jBatch, p.innerPrevRoad.x, p.innerPrevRoad.y, p.innerPrevRoad.z, 0, 1, 0, 0.2, 0.85);
      }

      // Interseção 2D exata das retas tangentes dos dois meios-fios/calçadas (C¹ contínua nas esquinas e reta em T de 180°)
      function intersectCornerLines(p0, dir0x, dir0z, p1, dir1x, dir1z, maxDist) {
        const mid = {
          x: (p0.x + p1.x) * 0.5,
          y: (p0.y + p1.y) * 0.5,
          z: (p0.z + p1.z) * 0.5
        };
        const det = dir0x * (-dir1z) - dir0z * (-dir1x);
        if (Math.abs(det) < 0.08) return mid;
        const dx = p1.x - p0.x;
        const dz = p1.z - p0.z;
        const t = (dx * (-dir1z) - dz * (-dir1x)) / det;
        const s = (dir0x * dz - dir0z * dx) / det;
        if (t < 0.0 || s < 0.0 || t > maxDist || s > maxDist) return mid;
        return {
          x: p0.x + dir0x * t,
          y: mid.y,
          z: p0.z + dir0z * t
        };
      }

      function qBez(P0, PC, P1, t) {
        const o = 1 - t;
        return {
          x: o * o * P0.x + 2 * o * t * PC.x + t * t * P1.x,
          y: o * o * P0.y + 2 * o * t * PC.y + t * t * P1.y,
          z: o * o * P0.z + 2 * o * t * PC.z + t * t * P1.z
        };
      }

      // 2. Esquinas arredondadas tangentes (Bézier) entre cada braço `i` (lado Next) e o braço `i+1` (lado Prev)
      for (let i = 0; i < portals.length; i++) {
        const pA = portals[i];
        const pB = portals[(i + 1) % portals.length];

        // Direções entrando no cruzamento ao longo das bordas dos braços A e B
        const inAx = -pA.arm.ux;
        const inAz = -pA.arm.uz;
        const inBx = -pB.arm.ux;
        const inBz = -pB.arm.uz;

        const maxPull = Math.max(pA.arm.trim, pB.arm.trim) * 1.45;
        const cornerCtrlRoad = intersectCornerLines(pA.innerNextRoad, inAx, inAz, pB.innerPrevRoad, inBx, inBz, maxPull);
        const cornerCtrlCurb = intersectCornerLines(pA.innerNextCurb, inAx, inAz, pB.innerPrevCurb, inBx, inBz, maxPull);
        const cornerCtrlSW = intersectCornerLines(pA.innerNextSW, inAx, inAz, pB.innerPrevSW, inBx, inBz, maxPull);

        const avgCurbH = (pA.curbH + pB.curbH) * 0.5;
        const arcSteps = 8;

        for (let s = 0; s < arcSteps; s++) {
          const t0 = s / arcSteps;
          const t1 = (s + 1) / arcSteps;

          const r0 = qBez(pA.innerNextRoad, cornerCtrlRoad, pB.innerPrevRoad, t0);
          const r1 = qBez(pA.innerNextRoad, cornerCtrlRoad, pB.innerPrevRoad, t1);
          const c0 = qBez(pA.innerNextCurb, cornerCtrlCurb, pB.innerPrevCurb, t0);
          const c1 = qBez(pA.innerNextCurb, cornerCtrlCurb, pB.innerPrevCurb, t1);
          const sw0 = qBez(pA.innerNextSW, cornerCtrlSW, pB.innerPrevSW, t0);
          const sw1 = qBez(pA.innerNextSW, cornerCtrlSW, pB.innerPrevSW, t1);

          // Normal externa da saia de aterro acompanhando a curvatura real da calçada
          let out0x = sw0.x - r0.x;
          let out0z = sw0.z - r0.z;
          const out0Len = Math.hypot(out0x, out0z) || 1;
          out0x /= out0Len;
          out0z /= out0Len;

          let out1x = sw1.x - r1.x;
          let out1z = sw1.z - r1.z;
          const out1Len = Math.hypot(out1x, out1z) || 1;
          out1x /= out1Len;
          out1z /= out1Len;

          const emb0 = { x: sw0.x + out0x * 0.35, y: sw0.y - avgCurbH - 0.55, z: sw0.z + out0z * 0.35 };
          const emb1 = { x: sw1.x + out1x * 0.35, y: sw1.y - avgCurbH - 0.55, z: sw1.z + out1z * 0.35 };

          // Fatia de asfalto conectando o centro do cruzamento ao arco da esquina
          pushVert(jBatch, centerPt.x, centerPt.y, centerPt.z, 0, 1, 0, 0.5, 0.75);
          pushVert(jBatch, r1.x, r1.y, r1.z, 0, 1, 0, 0.7, 0.85);
          pushVert(jBatch, r0.x, r0.y, r0.z, 0, 1, 0, 0.3, 0.85);

          // Meio-fio + Calçada elevada da esquina + Aterro
          pushQuadVerts(cBatch, c0, c1, r0, r1, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, [0.90, 0.91, 0.93]);
          pushQuadVerts(cBatch, sw0, sw1, c0, c1, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, [0.96, 0.97, 0.98]);
          pushQuadVerts(cBatch, emb0, emb1, sw0, sw1, (out0x + out1x) * 0.5, 0.3, (out0z + out1z) * 0.5, 0, 0, 1, 0, 0, 1, 1, 1, [0.54, 0.52, 0.49]);
        }
      }

      return batches;
    }

    // Constrói geometria 3D da parte reta/arqueada de um Segmento entre [trimStart .. totalLen - trimEnd]
    function buildSegmentGeometry(seg) {
      const batches = createBatchCollector();
      const spec = getSegmentSpec(seg);
      const dStart = seg.trimStart || 0;
      const dEnd = Math.max(dStart + 0.25, seg.profile.totalLen - (seg.trimEnd || 0));

      const span = dEnd - dStart;
      const steps = Math.max(2, Math.ceil(span / 2.2));
      const frames = [];
      for (let i = 0; i <= steps; i++) {
        const d = lerp(dStart, dEnd, i / steps);
        frames.push(sampleFrameAlongSegment(seg, d));
      }

      buildRibbonIntoBatches(batches, frames, spec, true);
      return batches;
    }

    // Consolida todos os batches cacheados de nós e segmentos nos 7 BufferGeometries globais
    function flushNetworkMeshes() {
      for (const key of BATCH_KEYS) {
        let vertCount = 0;
        for (const seg of segments.values()) {
          if (seg.batches) vertCount += seg.batches[key].pos.length / 3;
        }
        for (const node of nodes.values()) {
          if (node.batches) vertCount += node.batches[key].pos.length / 3;
        }

        const mesh = networkMeshes[key];
        const oldGeo = mesh.geometry;
        const newGeo = new THREE.BufferGeometry();

        if (vertCount > 0) {
          const pos = new Float32Array(vertCount * 3);
          const norm = new Float32Array(vertCount * 3);
          const uv = new Float32Array(vertCount * 2);
          const col = new Float32Array(vertCount * 3);

          let vOff = 0;
          const copyFrom = (bucket) => {
            const count = bucket.pos.length / 3;
            if (!count) return;
            pos.set(bucket.pos, vOff * 3);
            norm.set(bucket.norm, vOff * 3);
            uv.set(bucket.uv, vOff * 2);
            col.set(bucket.col, vOff * 3);
            vOff += count;
          };

          for (const seg of segments.values()) {
            if (seg.batches) copyFrom(seg.batches[key]);
          }
          for (const node of nodes.values()) {
            if (node.batches) copyFrom(node.batches[key]);
          }

          newGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
          newGeo.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
          newGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
          newGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
          newGeo.computeBoundingSphere();
        }

        mesh.geometry = newGeo;
        if (oldGeo) oldGeo.dispose();
      }

      networkVersion++;
      if (onShadowDirty) onShadowDirty();
    }

    function rebuildTopologyAround(nodeIds, segIds) {
      const affectedNodes = new Set(nodeIds);
      const affectedSegs = new Set(segIds);

      for (const nid of affectedNodes) {
        const n = nodes.get(nid);
        if (!n) continue;
        computeNodeLayout(n);
        for (const sid of n.segments) affectedSegs.add(sid);
      }

      // Garante que a outra ponta dos segmentos afetados também esteja com trim consistente
      for (const sid of affectedSegs) {
        const s = segments.get(sid);
        if (!s) continue;
        affectedNodes.add(s.startNode.id);
        affectedNodes.add(s.endNode.id);
      }

      for (const nid of affectedNodes) {
        const n = nodes.get(nid);
        if (n) computeNodeLayout(n);
      }

      for (const sid of affectedSegs) {
        const s = segments.get(sid);
        if (s) s.batches = buildSegmentGeometry(s);
      }

      for (const nid of affectedNodes) {
        const n = nodes.get(nid);
        if (n) {
          n.batches = buildNodeGeometry(n);
          // Para cruzamentos (grau 3+), rebaixa o terreno na menor cota dos portais para nunca invadir o asfalto!
          if (world.gradeTerrainAtNode && n.arms && n.arms.length >= 3) {
            const groundH = world.getTerrainHeight(n.x, n.z);
            if (groundH > world.WATER_LEVEL + 0.25 && n.y - groundH < 1.8) {
              let maxR = 4.5;
              let minY = n.y;
              for (const arm of n.arms) {
                maxR = Math.max(maxR, arm.trim + arm.totalHW * 0.65);
                const d = arm.isStart ? arm.trim : arm.seg.profile.totalLen - arm.trim;
                const f = sampleFrameAlongSegment(arm.seg, d);
                if (f.y < minY) minY = f.y;
              }
              world.gradeTerrainAtNode(n.x, n.z, minY, maxR, 7.0);
            }
          }
        }
      }

      flushNetworkMeshes();
    }

    /* ----------------------------------------------------------------------
       Snap Inteligente (Nós, Meio de Segmento T-Junction e Cruzamento 4 Vias)
       ---------------------------------------------------------------------- */
    function createOrGetNode(x, z, yOverride = null) {
      for (const n of nodes.values()) {
        if (Math.hypot(n.x - x, n.z - z) < 1.5) return n;
      }
      const gY = world.getTerrainHeight(x, z);
      const node = {
        id: nextNodeId++,
        x,
        y: yOverride !== null ? yOverride : Math.max(gY + 0.10, world.WATER_LEVEL + 0.2),
        z,
        segments: [],
        arms: [],
        batches: null
      };
      nodes.set(node.id, node);
      return node;
    }

    function findSnapPoint(wx, wz, excludeNodeId = null) {
      // 1. Prioridade: Snap em Nó existente (raio 5.8m)
      let bestNode = null;
      let bestNodeDist = 5.8;
      for (const n of nodes.values()) {
        if (n.id === excludeNodeId) continue;
        const d = Math.hypot(n.x - wx, n.z - wz);
        if (d < bestNodeDist) {
          bestNodeDist = d;
          bestNode = n;
        }
      }
      if (bestNode) {
        return {
          type: 'node',
          x: bestNode.x,
          y: bestNode.y,
          z: bestNode.z,
          node: bestNode
        };
      }

      // 2. Snap ao longo de um Segmento existente para criar entroncamento T (raio 5.0m)
      let bestSeg = null;
      let bestSegDist = 5.0;
      let bestHit = null;

      for (const seg of segments.values()) {
        const ax = seg.startNode.x;
        const az = seg.startNode.z;
        const bx = seg.endNode.x;
        const bz = seg.endNode.z;
        const vx = bx - ax;
        const vz = bz - az;
        const lenSq = vx * vx + vz * vz;
        const segLen = Math.sqrt(lenSq);
        if (segLen < 4.0) continue;

        let t = ((wx - ax) * vx + (wz - az) * vz) / lenSq;
        t = clamp(t, 0, 1);
        const px = ax + vx * t;
        const pz = az + vz * t;
        const d = Math.hypot(wx - px, wz - pz);

        if (d < bestSegDist) {
          const distAlong = t * segLen;
          // Se estiver muito perto das extremidades, faz snap direto no nó da ponta
          if (distAlong < 4.5 && seg.startNode.id !== excludeNodeId) {
            return {
              type: 'node',
              x: seg.startNode.x,
              y: seg.startNode.y,
              z: seg.startNode.z,
              node: seg.startNode
            };
          }
          if (segLen - distAlong < 4.5 && seg.endNode.id !== excludeNodeId) {
            return {
              type: 'node',
              x: seg.endNode.x,
              y: seg.endNode.y,
              z: seg.endNode.z,
              node: seg.endNode
            };
          }
          const frame = sampleFrameAlongSegment(seg, distAlong);
          bestSegDist = d;
          bestSeg = seg;
          bestHit = { x: frame.x, y: frame.y, z: frame.z, distAlong, isBridge: frame.isBridge };
        }
      }

      if (bestSeg && bestHit) {
        return {
          type: 'segment',
          x: bestHit.x,
          y: bestHit.y,
          z: bestHit.z,
          seg: bestSeg,
          distAlong: bestHit.distAlong
        };
      }

      const gY = world.getTerrainHeight(wx, wz);
      return {
        type: 'ground',
        x: wx,
        y: gY + 0.10,
        z: wz,
        groundY: gY
      };
    }

    function createRawSegment(nodeA, nodeB, roadTypeId) {
      if (nodeA.id === nodeB.id) return null;
      const spec = ROAD_TYPES[roadTypeId] || ROAD_TYPES['road-small'];
      const halfSpan = spec.roadHalfW + spec.sidewalkW;

      // Verifica se já existe segmento conectando os mesmos 2 nós
      for (const sid of nodeA.segments) {
        const existing = segments.get(sid);
        if (!existing) continue;
        if (
          (existing.startNode.id === nodeA.id && existing.endNode.id === nodeB.id) ||
          (existing.startNode.id === nodeB.id && existing.endNode.id === nodeA.id)
        ) {
          existing.type = roadTypeId;
          existing.profile = evaluateSpanProfile(
            existing.startNode.x,
            existing.startNode.z,
            existing.endNode.x,
            existing.endNode.z,
            existing.startNode.y,
            existing.endNode.y,
            halfSpan
          );
          return existing;
        }
      }

      const profile = evaluateSpanProfile(nodeA.x, nodeA.z, nodeB.x, nodeB.z, nodeA.y, nodeB.y, halfSpan);
      nodeA.y = profile.points[0].y;
      nodeB.y = profile.points[profile.points.length - 1].y;

      const seg = {
        id: nextSegId++,
        type: roadTypeId,
        startNode: nodeA,
        endNode: nodeB,
        profile,
        trimStart: 0,
        trimEnd: 0,
        batches: null
      };
      segments.set(seg.id, seg);
      nodeA.segments.push(seg.id);
      nodeB.segments.push(seg.id);
      return seg;
    }

    function splitSegmentAt(seg, px, pz) {
      if (!segments.has(seg.id)) return createOrGetNode(px, pz);
      const ax = seg.startNode.x;
      const az = seg.startNode.z;
      const bx = seg.endNode.x;
      const bz = seg.endNode.z;
      const segLen = Math.hypot(bx - ax, bz - az);

      if (Math.hypot(px - ax, pz - az) < 4.2) return seg.startNode;
      if (Math.hypot(px - bx, pz - bz) < 4.2) return seg.endNode;

      const t = clamp(((px - ax) * (bx - ax) + (pz - az) * (bz - az)) / Math.max(segLen * segLen, 0.001), 0.1, 0.9);
      const frame = sampleFrameAlongSegment(seg, t * seg.profile.totalLen);
      const midNode = createOrGetNode(frame.x, frame.z, frame.y);

      const oldStart = seg.startNode;
      const oldEnd = seg.endNode;
      const oldType = seg.type;

      // Remove segmento original
      oldStart.segments = oldStart.segments.filter((id) => id !== seg.id);
      oldEnd.segments = oldEnd.segments.filter((id) => id !== seg.id);
      segments.delete(seg.id);

      createRawSegment(oldStart, midNode, oldType);
      createRawSegment(midNode, oldEnd, oldType);
      return midNode;
    }

    // Interseção 2D entre o traçado novo (A -> B) e segmentos existentes para criar cruzamentos 4 vias automaticamente
    function findCrossingsAlongLine(ax, az, bx, bz, newProfile) {
      const crossings = [];
      const rX = bx - ax;
      const rZ = bz - az;

      for (const seg of Array.from(segments.values())) {
        const cx = seg.startNode.x;
        const cz = seg.startNode.z;
        const dx = seg.endNode.x;
        const dz = seg.endNode.z;
        const sX = dx - cx;
        const sZ = dz - cz;

        const denom = rX * sZ - rZ * sX;
        if (Math.abs(denom) < 0.001) continue;

        const qpX = cx - ax;
        const qpZ = cz - az;
        const t = (qpX * sZ - qpZ * sX) / denom;
        const u = (qpX * rZ - qpZ * rX) / denom;

        if (t > 0.06 && t < 0.94 && u > 0.06 && u < 0.94) {
          const ix = ax + t * rX;
          const iz = az + t * rZ;

          // Verifica diferença de altura (só cruza em nível se não for viaduto alto sobre outra via)
          const idxP = Math.min(newProfile.points.length - 1, Math.round(t * (newProfile.points.length - 1)));
          const newY = newProfile.points[idxP].y;
          const existFrame = sampleFrameAlongSegment(seg, u * seg.profile.totalLen);

          if (Math.abs(newY - existFrame.y) < 2.2) {
            crossings.push({ t, x: ix, z: iz, seg });
          }
        }
      }

      crossings.sort((a, b) => a.t - b.t);
      return crossings;
    }

    /* ----------------------------------------------------------------------
       Prévia Translúcida em Tempo Real + Cálculo de Orçamento
       ---------------------------------------------------------------------- */
    function setSnapIndicator(snapInfo) {
      if (!snapInfo) {
        snapIndicator.visible = false;
        return;
      }
      if (snapInfo.type === 'node' || snapInfo.type === 'segment') {
        snapIndicator.position.set(snapInfo.x, snapInfo.y + 0.16, snapInfo.z);
        snapIndicator.visible = true;
      } else {
        snapIndicator.visible = false;
      }
    }

    function setCurveControlIndicator(ctrlPoint, startPoint = null) {
      if (!ctrlPoint) {
        curveCtrlIndicator.visible = false;
        if (curveGuideLine) curveGuideLine.visible = false;
        return;
      }
      curveCtrlIndicator.position.set(ctrlPoint.x, (ctrlPoint.y || 0.2) + 0.18, ctrlPoint.z);
      curveCtrlIndicator.visible = true;
      if (curveGuideLine && startPoint) {
        const pos = curveGuideLine.geometry.attributes.position;
        pos.setXYZ(0, startPoint.x, (startPoint.y || 0.2) + 0.22, startPoint.z);
        pos.setXYZ(1, ctrlPoint.x, (ctrlPoint.y || 0.2) + 0.22, ctrlPoint.z);
        pos.setXYZ(2, ctrlPoint.x, (ctrlPoint.y || 0.2) + 0.22, ctrlPoint.z);
        pos.needsUpdate = true;
        curveGuideLine.visible = true;
      }
    }

    function clearPreview() {
      previewDeckMesh.visible = false;
      previewStructMesh.visible = false;
      snapIndicator.visible = false;
      curveCtrlIndicator.visible = false;
      if (curveGuideLine) curveGuideLine.visible = false;
    }

    const MIN_JUNCTION_ANGLE_DEG = 48;
    const MAX_JUNCTION_COS = Math.cos((MIN_JUNCTION_ANGLE_DEG * Math.PI) / 180);

    function checkJunctionAngleValid(snap, dirX, dirZ) {
      if (!snap) return true;
      if (snap.type === 'node' && snap.node) {
        for (const sid of snap.node.segments) {
          const seg = segments.get(sid);
          if (!seg) continue;
          const other = seg.startNode.id === snap.node.id ? seg.endNode : seg.startNode;
          const ox = other.x - snap.node.x;
          const oz = other.z - snap.node.z;
          const oLen = Math.hypot(ox, oz) || 1;
          const dot = (ox / oLen) * dirX + (oz / oLen) * dirZ;
          if (dot > MAX_JUNCTION_COS) return false;
        }
        return true;
      }
      if (snap.type === 'segment' && snap.seg) {
        const seg = snap.seg;
        const ox = seg.endNode.x - seg.startNode.x;
        const oz = seg.endNode.z - seg.startNode.z;
        const oLen = Math.hypot(ox, oz) || 1;
        // Ao dividir um segmento no meio, criam-se dois braços opostos (+o e -o): ambos devem respeitar o ângulo mínimo
        const absDot = Math.abs((ox / oLen) * dirX + (oz / oLen) * dirZ);
        if (absDot > MAX_JUNCTION_COS) return false;
      }
      return true;
    }

    function checkCrossingsAnglesValid(ax, az, bx, bz, profile) {
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz) || 1;
      const dirX = dx / len;
      const dirZ = dz / len;
      const crossings = findCrossingsAlongLine(ax, az, bx, bz, profile);
      for (const cross of crossings) {
        const seg = cross.seg;
        if (!seg) continue;
        const ox = seg.endNode.x - seg.startNode.x;
        const oz = seg.endNode.z - seg.startNode.z;
        const oLen = Math.hypot(ox, oz) || 1;
        const absDot = Math.abs((ox / oLen) * dirX + (oz / oLen) * dirZ);
        if (absDot > MAX_JUNCTION_COS) return false;
      }
      return true;
    }

    function evaluateProposal(startSnap, endSnap, roadTypeId, availableMoney) {
      const spec = ROAD_TYPES[roadTypeId] || ROAD_TYPES['road-small'];
      const dx = endSnap.x - startSnap.x;
      const dz = endSnap.z - startSnap.z;
      const totalLen = Math.hypot(dx, dz);
      const lenSafe = totalLen || 1;
      const dirX = dx / lenSafe;
      const dirZ = dz / lenSafe;

      const startCheck =
        startSnap.type !== 'ground'
          ? { ok: true, reason: '' }
          : isGroundBuildable(startSnap.x, startSnap.z, spec.id);
      const endCheck =
        endSnap.type !== 'ground'
          ? { ok: true, reason: '' }
          : isGroundBuildable(endSnap.x, endSnap.z, spec.id);

      const startY = startSnap.type !== 'ground' ? startSnap.y : null;
      const endY = endSnap.type !== 'ground' ? endSnap.y : null;
      const halfSpan = spec.roadHalfW + spec.sidewalkW;
      const profile = evaluateSpanProfile(startSnap.x, startSnap.z, endSnap.x, endSnap.z, startY, endY, halfSpan);

      const landMeters = Math.max(0, profile.totalLen - profile.bridgeLength);
      const cost = Math.max(
        30,
        Math.round(
          landMeters * spec.costPerMeter +
            profile.bridgeLength * spec.costPerMeter * spec.bridgeCostMult
        )
      );

      const maxTerrainGrade = spec.isHighway ? 0.35 : 0.46; // ~19° rodovia, ~24.5° vias urbanas
      const maxRampGrade = spec.isHighway ? 0.28 : 0.35;
      const minLength = 14.0;

      const angleOkStart = checkJunctionAngleValid(startSnap, dirX, dirZ);
      const angleOkEnd = checkJunctionAngleValid(endSnap, -dirX, -dirZ);
      const crossingsAngleOk = checkCrossingsAnglesValid(startSnap.x, startSnap.z, endSnap.x, endSnap.z, profile);

      let valid = true;
      let reason = '';

      if (totalLen < minLength) {
        valid = false;
        reason = `Estrada muito curta (mín. ${minLength}m)`;
      } else if (!startCheck.ok) {
        valid = false;
        reason = startCheck.reason;
      } else if (!endCheck.ok) {
        valid = false;
        reason = profile.crossesWater && world.getTerrainHeight(endSnap.x, endSnap.z) < world.WATER_LEVEL + 0.16
          ? 'Clique na margem oposta para apoiar a ponte'
          : endCheck.reason;
      } else if (profile.maxLandTerrainGrade > maxTerrainGrade) {
        valid = false;
        reason = spec.isHighway
          ? 'Terreno muito íngreme para rodovia (máx. 19°)'
          : 'Terreno muito íngreme (máx. 24°)';
      } else if (profile.maxRoadGrade > maxRampGrade) {
        valid = false;
        reason = 'Inclinação da rampa muito acentuada';
      } else if (!angleOkStart || !angleOkEnd || !crossingsAngleOk) {
        valid = false;
        reason = `Ângulo de cruzamento muito fechado (mín. ${MIN_JUNCTION_ANGLE_DEG}°)`;
      } else if (totalLen > 210) {
        valid = false;
        reason = 'Trecho muito longo (máx. 210m por lance)';
      } else if (cost > availableMoney) {
        valid = false;
        reason = 'Orçamento insuficiente';
      }

      return {
        valid,
        reason,
        cost,
        totalLen,
        isBridge: profile.bridgeLength > 1.5,
        bridgeLength: profile.bridgeLength,
        roadTypeId: spec.id,
        spec,
        startSnap,
        endSnap,
        profile
      };
    }

    function evaluateCurveProposal(startSnap, ctrlPoint, endSnap, roadTypeId, availableMoney) {
      const spec = ROAD_TYPES[roadTypeId] || ROAD_TYPES['road-small'];
      const ax = startSnap.x;
      const az = startSnap.z;
      const bx = endSnap.x;
      const bz = endSnap.z;
      const cx = ctrlPoint.x;
      const cz = ctrlPoint.z;

      const startCheck =
        startSnap.type !== 'ground'
          ? { ok: true, reason: '' }
          : isGroundBuildable(ax, az, spec.id);
      const endCheck =
        endSnap.type !== 'ground'
          ? { ok: true, reason: '' }
          : isGroundBuildable(bx, bz, spec.id);

      const startY = startSnap.type !== 'ground' ? startSnap.y : null;
      const endY = endSnap.type !== 'ground' ? endSnap.y : null;
      const halfSpan = spec.roadHalfW + spec.sidewalkW;
      const profile = evaluateCurveProfile(ax, az, cx, cz, bx, bz, startY, endY, halfSpan);
      const totalLen = profile.totalLen;

      const landMeters = Math.max(0, totalLen - profile.bridgeLength);
      const cost = Math.max(
        30,
        Math.round(
          landMeters * spec.costPerMeter +
            profile.bridgeLength * spec.costPerMeter * spec.bridgeCostMult
        )
      );

      const maxTerrainGrade = spec.isHighway ? 0.35 : 0.46;
      const maxRampGrade = spec.isHighway ? 0.28 : 0.35;
      const minLength = 16.0;

      // Subdivide a curva em segmentos suaves de ~18m para encaixar perfeitamente em pontes, tráfego e lotes RCI
      const abx = bx - ax;
      const abz = bz - az;
      const abLen = Math.hypot(abx, abz) || 1;
      const chordDev = Math.abs(abx * (cz - az) - abz * (cx - ax)) / abLen;
      const numChords = chordDev < 1.5 ? 1 : clamp(Math.round(totalLen / 18.0), 2, 10);

      const pts = profile.points;
      const waypoints = [];
      for (let c = 0; c <= numChords; c++) {
        const targetD = (c / numChords) * totalLen;
        let idx = 0;
        while (idx < pts.length - 2 && pts[idx + 1].d < targetD) idx++;
        const p0 = pts[idx];
        const p1 = pts[idx + 1];
        const span = Math.max(p1.d - p0.d, 0.0001);
        const f = clamp((targetD - p0.d) / span, 0, 1);
        waypoints.push({
          x: lerp(p0.x, p1.x, f),
          y: lerp(p0.y, p1.y, f),
          z: lerp(p0.z, p1.z, f),
          isBridge: p0.isBridge || p1.isBridge
        });
      }

      // Tangentes nas duas extremidades + direção real do primeiro/último trecho da curva
      let sdx = cx - ax;
      let sdz = cz - az;
      let sLen = Math.hypot(sdx, sdz);
      if (sLen < 0.05) { sdx = bx - ax; sdz = bz - az; sLen = Math.hypot(sdx, sdz) || 1; }
      let edx = cx - bx;
      let edz = cz - bz;
      let eLen = Math.hypot(edx, edz);
      if (eLen < 0.05) { edx = ax - bx; edz = az - bz; eLen = Math.hypot(edx, edz) || 1; }

      const w0 = waypoints[0];
      const w1 = waypoints[1] || { x: bx, z: bz };
      const wEnd = waypoints[waypoints.length - 1];
      const wPrev = waypoints[waypoints.length - 2] || { x: ax, z: az };
      const cStartLen = Math.hypot(w1.x - w0.x, w1.z - w0.z) || 1;
      const cEndLen = Math.hypot(wPrev.x - wEnd.x, wPrev.z - wEnd.z) || 1;

      const angleOkStart =
        checkJunctionAngleValid(startSnap, sdx / sLen, sdz / sLen) &&
        checkJunctionAngleValid(startSnap, (w1.x - w0.x) / cStartLen, (w1.z - w0.z) / cStartLen);
      const angleOkEnd =
        checkJunctionAngleValid(endSnap, edx / eLen, edz / eLen) &&
        checkJunctionAngleValid(endSnap, (wPrev.x - wEnd.x) / cEndLen, (wPrev.z - wEnd.z) / cEndLen);

      let crossingsAngleOk = true;
      for (let c = 0; c < waypoints.length - 1; c++) {
        const a = waypoints[c];
        const b = waypoints[c + 1];
        const chordProf = evaluateSpanProfile(a.x, a.z, b.x, b.z, a.y, b.y, halfSpan);
        if (!checkCrossingsAnglesValid(a.x, a.z, b.x, b.z, chordProf)) {
          crossingsAngleOk = false;
          break;
        }
      }

      let valid = true;
      let reason = '';
      if (totalLen < minLength) {
        valid = false;
        reason = `Curva muito curta (mín. ${minLength}m)`;
      } else if (!startCheck.ok) {
        valid = false;
        reason = startCheck.reason;
      } else if (!endCheck.ok) {
        valid = false;
        reason = profile.crossesWater && world.getTerrainHeight(bx, bz) < world.WATER_LEVEL + 0.16
          ? 'Clique na margem oposta para apoiar a ponte'
          : endCheck.reason;
      } else if (profile.maxLandTerrainGrade > maxTerrainGrade) {
        valid = false;
        reason = spec.isHighway
          ? 'Terreno muito íngreme para rodovia (máx. 19°)'
          : 'Terreno muito íngreme (máx. 24°)';
      } else if (profile.maxRoadGrade > maxRampGrade) {
        valid = false;
        reason = 'Inclinação da rampa muito acentuada';
      } else if (!angleOkStart || !angleOkEnd || !crossingsAngleOk) {
        valid = false;
        reason = `Ângulo de cruzamento muito fechado (mín. ${MIN_JUNCTION_ANGLE_DEG}°)`;
      } else if (totalLen > 240) {
        valid = false;
        reason = 'Curva muito longa (máx. 240m por lance)';
      } else if (cost > availableMoney) {
        valid = false;
        reason = 'Orçamento insuficiente';
      }

      return {
        valid,
        reason,
        cost,
        totalLen,
        isBridge: profile.bridgeLength > 1.5,
        bridgeLength: profile.bridgeLength,
        roadTypeId: spec.id,
        spec,
        startSnap,
        ctrlPoint,
        endSnap,
        profile,
        waypoints,
        isCurve: true
      };
    }

    function renderProposalPreview(proposal) {
      if (!proposal || proposal.totalLen < 1.2) {
        previewDeckMesh.visible = false;
        previewStructMesh.visible = false;
        if (curveGuideLine) curveGuideLine.visible = false;
        return;
      }

      const batches = createBatchCollector();
      const pts = proposal.profile.points;
      const dx = proposal.endSnap.x - proposal.startSnap.x;
      const dz = proposal.endSnap.z - proposal.startSnap.z;
      const len = Math.hypot(dx, dz) || 1;
      const rightX = -dz / len;
      const rightZ = dx / len;

      const frames = pts.map((p) => ({
        x: p.x,
        y: p.y + 0.08,
        z: p.z,
        groundY: p.groundY,
        isBridge: p.isBridge,
        rightX: p.rightX !== undefined ? p.rightX : rightX,
        rightZ: p.rightZ !== undefined ? p.rightZ : rightZ
      }));

      if (proposal.isCurve && proposal.ctrlPoint) {
        const sy = proposal.profile.points[0].y + 0.22;
        const ey = proposal.profile.points[proposal.profile.points.length - 1].y + 0.22;
        const cy = Math.max(proposal.ctrlPoint.y || 0.2, (sy + ey) * 0.5) + 0.22;
        curveCtrlIndicator.position.set(proposal.ctrlPoint.x, cy, proposal.ctrlPoint.z);
        curveCtrlIndicator.visible = true;
        if (curveGuideLine) {
          const pos = curveGuideLine.geometry.attributes.position;
          pos.setXYZ(0, proposal.startSnap.x, sy, proposal.startSnap.z);
          pos.setXYZ(1, proposal.ctrlPoint.x, cy, proposal.ctrlPoint.z);
          pos.setXYZ(2, proposal.endSnap.x, ey, proposal.endSnap.z);
          pos.needsUpdate = true;
          curveGuideLine.visible = true;
        }
      } else {
        curveCtrlIndicator.visible = false;
        if (curveGuideLine) curveGuideLine.visible = false;
      }

      buildRibbonIntoBatches(batches, frames, proposal.spec, true);

      // Atualiza malha de pista da prévia
      const rBucket = batches[proposal.spec.id];
      const oldDeck = previewDeckMesh.geometry;
      const newDeck = new THREE.BufferGeometry();
      if (rBucket.pos.length > 0) {
        newDeck.setAttribute('position', new THREE.Float32BufferAttribute(rBucket.pos, 3));
        newDeck.setAttribute('normal', new THREE.Float32BufferAttribute(rBucket.norm, 3));
      }
      previewDeckMesh.geometry = newDeck;
      previewDeckMesh.material = proposal.valid ? materials.previewValid : materials.previewInvalid;
      previewDeckMesh.visible = rBucket.pos.length > 0;
      if (oldDeck) oldDeck.dispose();

      // Atualiza malha estrutural da ponte na prévia (pilares + guarda-corpos)
      const cBucket = batches.concrete;
      const sBucket = batches.steel;
      const combPos = cBucket.pos.concat(sBucket.pos);
      const combNorm = cBucket.norm.concat(sBucket.norm);

      const oldStruct = previewStructMesh.geometry;
      const newStruct = new THREE.BufferGeometry();
      if (combPos.length > 0 && proposal.isBridge) {
        newStruct.setAttribute('position', new THREE.Float32BufferAttribute(combPos, 3));
        newStruct.setAttribute('normal', new THREE.Float32BufferAttribute(combNorm, 3));
        previewStructMesh.visible = true;
      } else {
        previewStructMesh.visible = false;
      }
      previewStructMesh.geometry = newStruct;
      previewStructMesh.material = proposal.valid ? materials.previewBridge : materials.previewInvalid;
      if (oldStruct) oldStruct.dispose();
    }

    /* ----------------------------------------------------------------------
       Construção Efetiva de Estrada / Ponte no Grafo
       ---------------------------------------------------------------------- */
    function buildRoad(startInput, endInput, roadTypeId = 'road-small') {
      const spec = ROAD_TYPES[roadTypeId] || ROAD_TYPES['road-small'];

      function resolveEndpoint(inp) {
        if (inp.type === 'node' && inp.node && nodes.has(inp.node.id)) {
          return inp.node;
        }
        if (inp.type === 'segment' && inp.seg && segments.has(inp.seg.id)) {
          return splitSegmentAt(inp.seg, inp.x, inp.z);
        }
        return createOrGetNode(inp.x, inp.z, inp.yOverride !== undefined ? inp.yOverride : null);
      }

      const nodeStart = resolveEndpoint(startInput);
      const nodeEnd = resolveEndpoint(endInput);
      if (!nodeStart || !nodeEnd || nodeStart.id === nodeEnd.id) return null;

      const baseProfile = evaluateSpanProfile(
        nodeStart.x,
        nodeStart.z,
        nodeEnd.x,
        nodeEnd.z,
        nodeStart.y,
        nodeEnd.y
      );

      // Divide automaticamente segmentos existentes cruzados em nível (cruzamentos 4 vias!)
      const crossings = findCrossingsAlongLine(
        nodeStart.x,
        nodeStart.z,
        nodeEnd.x,
        nodeEnd.z,
        baseProfile
      );

      const waypointNodes = [nodeStart];
      for (const cross of crossings) {
        if (segments.has(cross.seg.id)) {
          const mid = splitSegmentAt(cross.seg, cross.x, cross.z);
          if (mid && mid.id !== waypointNodes[waypointNodes.length - 1].id && mid.id !== nodeEnd.id) {
            waypointNodes.push(mid);
          }
        }
      }
      waypointNodes.push(nodeEnd);

      const touchedNodeIds = new Set();
      const touchedSegIds = new Set();

      for (let i = 0; i < waypointNodes.length - 1; i++) {
        const nA = waypointNodes[i];
        const nB = waypointNodes[i + 1];
        const seg = createRawSegment(nA, nB, spec.id);
        if (seg) {
          touchedSegIds.add(seg.id);
          touchedNodeIds.add(nA.id);
          touchedNodeIds.add(nB.id);

          // Planifica suavemente o terreno sob e ao lado da via (terraplenagem realista!)
          if (world.gradeTerrainAlongSamples) {
            world.gradeTerrainAlongSamples(seg.profile.points, spec.roadHalfW + spec.sidewalkW, 7.8);
          }

          // Limpa árvores, pedras e arbustos no corredor terrestre da estrada!
          if (assets && assets.clearAlongSegment) {
            const pts = seg.profile.points;
            for (let k = 0; k < pts.length - 1; k++) {
              if (!pts[k].isBridge || !pts[k + 1].isBridge) {
                assets.clearAlongSegment(
                  pts[k].x,
                  pts[k].z,
                  pts[k + 1].x,
                  pts[k + 1].z,
                  spec.roadHalfW + spec.sidewalkW + 0.6
                );
              }
            }
          }
        }
      }

      // Inclui todos os nós vizinhos dos segmentos divididos para atualizar trims e esquinas
      for (const n of nodes.values()) {
        for (const sid of n.segments) {
          if (touchedSegIds.has(sid)) touchedNodeIds.add(n.id);
        }
      }
      for (const wp of waypointNodes) {
        touchedNodeIds.add(wp.id);
        for (const sid of wp.segments) {
          touchedSegIds.add(sid);
          const s = segments.get(sid);
          if (s) {
            touchedNodeIds.add(s.startNode.id);
            touchedNodeIds.add(s.endNode.id);
          }
        }
      }

      rebuildTopologyAround(touchedNodeIds, touchedSegIds);
      return { startNode: nodeStart, endNode: nodeEnd };
    }

    // Constrói uma estrada ou ponte em curva suave encadeando trechos ao longo da Bézier
    function buildCurvedRoad(startSnap, ctrlPoint, endSnap, roadTypeId = 'road-small') {
      const proposal = evaluateCurveProposal(startSnap, ctrlPoint, endSnap, roadTypeId, Infinity);
      const wps = proposal.waypoints || [];
      if (wps.length <= 2) {
        return buildRoad(startSnap, endSnap, roadTypeId);
      }

      let firstStart = null;
      let prevEndNode = null;
      let segCount = 0;

      for (let i = 0; i < wps.length - 1; i++) {
        const isFirst = i === 0;
        const isLast = i === wps.length - 2;

        const epA = isFirst
          ? startSnap
          : prevEndNode
          ? { type: 'node', node: prevEndNode, x: prevEndNode.x, y: prevEndNode.y, z: prevEndNode.z }
          : { type: 'ground', x: wps[i].x, z: wps[i].z, yOverride: wps[i].y };

        const epB = isLast
          ? endSnap
          : { type: 'ground', x: wps[i + 1].x, z: wps[i + 1].z, yOverride: wps[i + 1].y };

        const res = buildRoad(epA, epB, roadTypeId);
        if (res) {
          if (!firstStart) firstStart = res.startNode;
          prevEndNode = res.endNode;
          segCount++;
        }
      }

      return firstStart && prevEndNode ? { startNode: firstStart, endNode: prevEndNode, segmentCount: segCount } : null;
    }

    /* ----------------------------------------------------------------------
       Ferramenta Demolir ( Seleção, Realce e Remoção Limpa de Estradas/Pontes )
       ---------------------------------------------------------------------- */
    function findNearestSegment(wx, wz, maxDist = 6.5) {
      let best = null;
      let bestDist = maxDist;

      for (const seg of segments.values()) {
        const ax = seg.startNode.x;
        const az = seg.startNode.z;
        const bx = seg.endNode.x;
        const bz = seg.endNode.z;
        const vx = bx - ax;
        const vz = bz - az;
        const lenSq = vx * vx + vz * vz;
        if (lenSq < 0.01) continue;

        const t = clamp(((wx - ax) * vx + (wz - az) * vz) / lenSq, 0, 1);
        const px = ax + vx * t;
        const pz = az + vz * t;
        const spec = getSegmentSpec(seg);
        const hitMargin = Math.max(maxDist, spec.roadHalfW + spec.sidewalkW + 1.0);
        const d = Math.hypot(wx - px, wz - pz);

        if (d <= hitMargin && d < bestDist) {
          bestDist = d;
          best = seg;
        }
      }
      return best;
    }

    function setDemolishHighlight(seg) {
      if (!seg || !segments.has(seg.id)) {
        demolishMesh.visible = false;
        return;
      }

      const spec = getSegmentSpec(seg);
      const b = createBatchCollector();
      const steps = Math.max(3, Math.ceil(seg.profile.totalLen / 3.0));
      const frames = [];
      for (let i = 0; i <= steps; i++) {
        const f = sampleFrameAlongSegment(seg, (i / steps) * seg.profile.totalLen);
        f.y += 0.14;
        frames.push(f);
      }
      buildRibbonIntoBatches(b, frames, spec, false);

      const rb = b[spec.id];
      const oldG = demolishMesh.geometry;
      const newG = new THREE.BufferGeometry();
      if (rb.pos.length > 0) {
        newG.setAttribute('position', new THREE.Float32BufferAttribute(rb.pos, 3));
        newG.setAttribute('normal', new THREE.Float32BufferAttribute(rb.norm, 3));
        demolishMesh.visible = true;
      } else {
        demolishMesh.visible = false;
      }
      demolishMesh.geometry = newG;
      if (oldG) oldG.dispose();
    }

    function demolishSegment(segId) {
      const seg = segments.get(segId);
      if (!seg) return false;

      const nA = seg.startNode;
      const nB = seg.endNode;
      segments.delete(segId);

      nA.segments = nA.segments.filter((id) => id !== segId);
      nB.segments = nB.segments.filter((id) => id !== segId);

      const affectedNodes = new Set();
      const affectedSegs = new Set();

      for (const n of [nA, nB]) {
        if (n.segments.length === 0) {
          nodes.delete(n.id);
        } else {
          affectedNodes.add(n.id);
          for (const sid of n.segments) affectedSegs.add(sid);
        }
      }

      demolishMesh.visible = false;
      rebuildTopologyAround(affectedNodes, affectedSegs);
      return true;
    }

    function demolishInRadius(wx, wz, radius) {
      const toRemove = [];
      for (const seg of segments.values()) {
        const ax = seg.startNode.x;
        const az = seg.startNode.z;
        const bx = seg.endNode.x;
        const bz = seg.endNode.z;
        const vx = bx - ax;
        const vz = bz - az;
        const lenSq = Math.max(vx * vx + vz * vz, 0.01);
        const t = clamp(((wx - ax) * vx + (wz - az) * vz) / lenSq, 0, 1);
        const d = Math.hypot(wx - (ax + vx * t), wz - (az + vz * t));
        if (d <= radius) toRemove.push(seg.id);
      }

      const affectedNodes = new Set();
      const affectedSegs = new Set();
      for (const sid of toRemove) {
        const seg = segments.get(sid);
        if (!seg) continue;
        segments.delete(sid);
        seg.startNode.segments = seg.startNode.segments.filter((id) => id !== sid);
        seg.endNode.segments = seg.endNode.segments.filter((id) => id !== sid);
        affectedNodes.add(seg.startNode.id);
        affectedNodes.add(seg.endNode.id);
      }

      for (const nid of Array.from(affectedNodes)) {
        const n = nodes.get(nid);
        if (!n) continue;
        if (n.segments.length === 0) {
          nodes.delete(nid);
          affectedNodes.delete(nid);
        } else {
          for (const sid of n.segments) affectedSegs.add(sid);
        }
      }

      if (toRemove.length > 0) {
        demolishMesh.visible = false;
        rebuildTopologyAround(affectedNodes, affectedSegs);
      }
      return toRemove.length;
    }

    function setNightFactor(nf) {
      const n = clamp(nf, 0, 1);
      materials.lampEmissive.emissiveIntensity = 0.35 + n * 4.2;
      materials.lampGlow.opacity = Math.max(0, (n - 0.22) / 0.78) * 0.38;
    }

    function clearAll() {
      nodes.clear();
      segments.clear();
      nextNodeId = 1;
      nextSegId = 1;
      clearPreview();
      demolishMesh.visible = false;
      flushNetworkMeshes();
    }

    return {
      ROAD_TYPES,
      roadGroup,
      nodes,
      segments,
      getVersion: () => networkVersion,
      getSegmentSpec,
      isGroundBuildable,
      sampleFrameAlongSegment,
      findSnapPoint,
      setSnapIndicator,
      setCurveControlIndicator,
      clearPreview,
      evaluateProposal,
      evaluateCurveProposal,
      renderProposalPreview,
      buildRoad,
      buildCurvedRoad,
      findNearestSegment,
      setDemolishHighlight,
      demolishSegment,
      demolishInRadius,
      setNightFactor,
      clearAll
    };
  }

  window.MiniSkylines.Roads = {
    ROAD_TYPES,
    createRoadSystem
  };
})();

