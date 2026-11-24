/* ==========================================================================
   MiniSkylines — Sistema de Tráfego Vivo Low-Poly Realista (InstancedMesh)
   - 4 classes procedurais: Sedã, SUV, Van e Caminhão Pequeno
   - Paleta automotiva sóbria, vidros reflexivos PBR, rodas, faróis e sombra de contato
   - Circulação contínua com C1 Bézier em curvas, cruzamentos, retornos e pontes
   ========================================================================== */
(function () {
  window.MiniSkylines = window.MiniSkylines || {};

  // Paleta automotiva realista e sóbria (sem cores saturadas de brinquedo)
  const SOBER_VEHICLE_COLORS = [
    0x2b3038, // Grafite chumbo
    0x464d56, // Cinza titânio
    0x7c848d, // Prata acetinado
    0xaeb4ba, // Prata claro metálico
    0xd8dcde, // Branco pérola sóbrio
    0x263647, // Azul ardósia escuro
    0x384b5e, // Azul petróleo acinzentado
    0x4d3134, // Bordô escuro executivo
    0x3b4339, // Verde oliva escuro
    0x524b43  // Taupe / bronze mineral
  ];

  function createTrafficSystem(THREE, roadSystem) {
    const { clamp, lerp, createRNG } = window.MiniSkylines.Noise;
    const rng = createRNG(60493);

    const trafficGroup = new THREE.Group();
    trafficGroup.name = 'LiveTraffic';

    /* ----------------------------------------------------------------------
       1. Construtores de Geometria Low-Poly Automotiva Realista
       Cada veículo é dividido em 3 sub-malhas instanciadas sincronizadas:
       - body: lataria pintada por instância
       - trim: rodas, calotas, para-choques, faróis, lanternas, baú e sombra de contato
       - glass: para-brisa e janelas com reflexo do céu PBR
       ---------------------------------------------------------------------- */
    function boxPart(sx, sy, sz, x, y, z, hexColor, shadeBottom = 0.78, topNarrowX = 1.0, topNarrowZ = 1.0) {
      const g = new THREE.BoxGeometry(sx, sy, sz).toNonIndexed();
      const pos = g.attributes.position;

      if (topNarrowX !== 1.0 || topNarrowZ !== 1.0) {
        for (let i = 0; i < pos.count; i++) {
          if (pos.getY(i) > 0) {
            pos.setX(i, pos.getX(i) * topNarrowX);
            pos.setZ(i, pos.getZ(i) * topNarrowZ);
          }
        }
      }

      g.translate(x, y, z);
      g.computeVertexNormals();

      const col = new THREE.Color(hexColor);
      const tmp = new THREE.Color();
      const colors = new Float32Array(pos.count * 3);
      const minY = y - sy * 0.5;
      const maxY = y + sy * 0.5;

      for (let i = 0; i < pos.count; i++) {
        const vy = pos.getY(i);
        const t = clamp((vy - minY) / Math.max(maxY - minY, 0.001), 0, 1);
        tmp.copy(col).multiplyScalar(lerp(shadeBottom, 1.06, t));
        colors[i * 3] = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      return g;
    }

    function buildWheelParts(wheelRadius, wheelWidth, trackX, frontZ, rearZ) {
      const parts = [];
      const wheelOffsets = [
        [-trackX, frontZ],
        [trackX, frontZ],
        [-trackX, rearZ],
        [trackX, rearZ]
      ];

      for (const [wx, wz] of wheelOffsets) {
        // Pneu de borracha escura (cilindro low-poly de 10 lados)
        const tire = new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 10).toNonIndexed();
        tire.rotateZ(Math.PI * 0.5);
        tire.translate(wx, wheelRadius, wz);
        tire.computeVertexNormals();
        const tCount = tire.attributes.position.count;
        const tCols = new Float32Array(tCount * 3);
        for (let i = 0; i < tCount; i++) {
          tCols[i * 3] = 0.11;
          tCols[i * 3 + 1] = 0.12;
          tCols[i * 3 + 2] = 0.13;
        }
        tire.setAttribute('color', new THREE.BufferAttribute(tCols, 3));
        parts.push(tire);

        // Calota / roda de liga leve prateada
        const hub = new THREE.CylinderGeometry(wheelRadius * 0.56, wheelRadius * 0.56, wheelWidth + 0.03, 8).toNonIndexed();
        hub.rotateZ(Math.PI * 0.5);
        hub.translate(wx, wheelRadius, wz);
        hub.computeVertexNormals();
        const hCount = hub.attributes.position.count;
        const hCols = new Float32Array(hCount * 3);
        for (let i = 0; i < hCount; i++) {
          hCols[i * 3] = 0.68;
          hCols[i * 3 + 1] = 0.71;
          hCols[i * 3 + 2] = 0.75;
        }
        hub.setAttribute('color', new THREE.BufferAttribute(hCols, 3));
        parts.push(hub);
      }
      return parts;
    }

    // Sombra suave de oclusão de contato sob o chassi (zero custo de shadowMap dinâmico!)
    function buildContactShadowPart(width, length) {
      const plane = new THREE.PlaneGeometry(width * 1.08, length * 1.06).toNonIndexed();
      plane.rotateX(-Math.PI * 0.5);
      plane.translate(0, 0.025, 0);
      const count = plane.attributes.position.count;
      const cols = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        cols[i * 3] = 0.06;
        cols[i * 3 + 1] = 0.07;
        cols[i * 3 + 2] = 0.08;
      }
      plane.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      return plane;
    }

    function addLightsAndBumpers(trimParts, halfW, length, bumperY, lightY) {
      const halfL = length * 0.5;
      // Para-choques dianteiro (+Z) e traseiro (-Z) + grade frontal
      trimParts.push(boxPart(halfW * 2.02, 0.18, 0.14, 0, bumperY, halfL - 0.03, 0x1e2126, 0.85));
      trimParts.push(boxPart(halfW * 2.02, 0.19, 0.14, 0, bumperY, -halfL + 0.03, 0x1e2126, 0.85));
      trimParts.push(boxPart(halfW * 1.10, 0.16, 0.06, 0, lightY, halfL + 0.01, 0x181b1f, 0.9));

      // Faróis dianteiros branco-quente (+Z)
      const lx = halfW * 0.72;
      trimParts.push(boxPart(0.28, 0.13, 0.06, -lx, lightY, halfL + 0.015, 0xfff5dc, 1.0));
      trimParts.push(boxPart(0.28, 0.13, 0.06, lx, lightY, halfL + 0.015, 0xfff5dc, 1.0));

      // Lanternas traseiras rubi (-Z)
      trimParts.push(boxPart(0.30, 0.13, 0.06, -lx, lightY + 0.02, -halfL - 0.015, 0xd92b2b, 1.0));
      trimParts.push(boxPart(0.30, 0.13, 0.06, lx, lightY + 0.02, -halfL - 0.015, 0xd92b2b, 1.0));
    }

    function mergeGeos(list) {
      let total = 0;
      for (const g of list) total += g.attributes.position.count;
      const pos = new Float32Array(total * 3);
      const norm = new Float32Array(total * 3);
      const col = new Float32Array(total * 3);
      let off = 0;
      for (const g of list) {
        const c = g.attributes.position.count;
        pos.set(g.attributes.position.array, off * 3);
        norm.set(g.attributes.normal.array, off * 3);
        col.set(g.attributes.color.array, off * 3);
        off += c;
        g.dispose();
      }
      const out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
      out.setAttribute('color', new THREE.BufferAttribute(col, 3));
      out.computeBoundingSphere();
      return out;
    }

    // Constrói lentes emissivas de faróis dianteiros, lanternas traseiras rubi e feixes de luz no asfalto
    function buildNightLightsGeo(halfW, length, lightY) {
      const halfL = length * 0.5;
      const lx = halfW * 0.72;
      const parts = [
        // Lentes dianteiras brilhantes (+Z)
        boxPart(0.30, 0.14, 0.08, -lx, lightY, halfL + 0.03, 0xfff6d6, 1.0),
        boxPart(0.30, 0.14, 0.08, lx, lightY, halfL + 0.03, 0xfff6d6, 1.0),
        // Lentes traseiras rubi (-Z)
        boxPart(0.32, 0.14, 0.08, -lx, lightY + 0.02, -halfL - 0.03, 0xff2828, 1.0),
        boxPart(0.32, 0.14, 0.08, lx, lightY + 0.02, -halfL - 0.03, 0xff2828, 1.0)
      ];

      // Dois feixes triangulares de farol projetados à frente no asfalto (y = 0.07m)
      const beamVerts = new Float32Array([
        -lx - 0.14, 0.07, halfL + 0.08,
        -lx - 0.58, 0.07, halfL + 3.4,
        -lx + 0.42, 0.07, halfL + 3.4,

        lx - 0.42, 0.07, halfL + 3.4,
        lx + 0.58, 0.07, halfL + 3.4,
        lx + 0.14, 0.07, halfL + 0.08
      ]);
      const beamCols = new Float32Array([
        0.55, 0.48, 0.30,   0.04, 0.03, 0.01,   0.04, 0.03, 0.01,
        0.04, 0.03, 0.01,   0.04, 0.03, 0.01,   0.55, 0.48, 0.30
      ]);
      const beamNorms = new Float32Array([
        0, 1, 0,  0, 1, 0,  0, 1, 0,
        0, 1, 0,  0, 1, 0,  0, 1, 0
      ]);
      const bg = new THREE.BufferGeometry();
      bg.setAttribute('position', new THREE.BufferAttribute(beamVerts, 3));
      bg.setAttribute('normal', new THREE.BufferAttribute(beamNorms, 3));
      bg.setAttribute('color', new THREE.BufferAttribute(beamCols, 3));
      parts.push(bg);

      return mergeGeos(parts);
    }

    // 1. SEDÃ EXECUTIVO (+Z = frente)
    function createSedanArchetype() {
      const body = [
        boxPart(1.50, 0.44, 3.76, 0, 0.48, 0.0, 0xffffff, 0.74, 0.97, 0.98),
        boxPart(1.34, 0.44, 1.88, 0, 0.90, -0.14, 0xffffff, 0.84, 0.84, 0.74)
      ];
      const glass = [
        // Bloco interno ligeiramente mais largo/longo nas janelas para vidros reflexivos nítidos
        boxPart(1.36, 0.32, 1.56, 0, 0.90, -0.14, 0xffffff, 0.9, 0.85, 0.80),
        boxPart(1.22, 0.31, 1.92, 0, 0.89, -0.14, 0xffffff, 0.9, 0.85, 0.75)
      ];
      const trim = [
        ...buildWheelParts(0.29, 0.20, 0.70, 1.14, -1.12),
        buildContactShadowPart(1.52, 3.78)
      ];
      addLightsAndBumpers(trim, 0.75, 3.76, 0.31, 0.52);
      const lights = buildNightLightsGeo(0.75, 3.76, 0.52);
      return { body: mergeGeos(body), glass: mergeGeos(glass), trim: mergeGeos(trim), lights, length: 3.9, speedFactor: 1.04 };
    }

    // 2. SUV URBANO
    function createSUVArchetype() {
      const body = [
        boxPart(1.62, 0.50, 3.98, 0, 0.56, 0.0, 0xffffff, 0.74, 0.97, 0.98),
        boxPart(1.46, 0.52, 2.48, 0, 1.05, -0.34, 0xffffff, 0.84, 0.88, 0.86)
      ];
      const glass = [
        boxPart(1.48, 0.36, 2.15, 0, 1.05, -0.34, 0xffffff, 0.9, 0.89, 0.88),
        boxPart(1.34, 0.36, 2.52, 0, 1.05, -0.34, 0xffffff, 0.9, 0.88, 0.87)
      ];
      const trim = [
        ...buildWheelParts(0.33, 0.22, 0.75, 1.22, -1.18),
        // Racks de teto discretos
        boxPart(0.07, 0.06, 1.85, -0.54, 1.33, -0.40, 0x262a30, 0.9),
        boxPart(0.07, 0.06, 1.85, 0.54, 1.33, -0.40, 0x262a30, 0.9),
        buildContactShadowPart(1.64, 4.0)
      ];
      addLightsAndBumpers(trim, 0.81, 3.98, 0.35, 0.62);
      const lights = buildNightLightsGeo(0.81, 3.98, 0.62);
      return { body: mergeGeos(body), glass: mergeGeos(glass), trim: mergeGeos(trim), lights, length: 4.1, speedFactor: 0.98 };
    }

    // 3. VAN UTILITÁRIA
    function createVanArchetype() {
      const body = [
        boxPart(1.64, 0.54, 4.22, 0, 0.58, 0.0, 0xffffff, 0.74, 0.98, 0.98),
        boxPart(1.56, 0.76, 3.45, 0, 1.20, -0.26, 0xffffff, 0.84, 0.93, 0.93)
      ];
      const glass = [
        // Para-brisa amplo frontal + janelas dianteiras e vigia traseira
        boxPart(1.44, 0.46, 0.92, 0, 1.22, 1.05, 0xffffff, 0.92, 0.92, 0.85),
        boxPart(1.58, 0.42, 1.15, 0, 1.22, 0.76, 0xffffff, 0.92, 0.94, 0.95),
        boxPart(1.36, 0.40, 0.20, 0, 1.24, -1.92, 0xffffff, 0.92, 0.92, 0.95)
      ];
      const trim = [
        ...buildWheelParts(0.32, 0.22, 0.76, 1.30, -1.26),
        buildContactShadowPart(1.66, 4.24)
      ];
      addLightsAndBumpers(trim, 0.82, 4.22, 0.35, 0.62);
      const lights = buildNightLightsGeo(0.82, 4.22, 0.62);
      return { body: mergeGeos(body), glass: mergeGeos(glass), trim: mergeGeos(trim), lights, length: 4.35, speedFactor: 0.91 };
    }

    // 4. CAMINHÃO PEQUENO DE CARGA URBANA (Cabine pintada + Baú cinza-gelo sóbrio)
    function createTruckArchetype() {
      const body = [
        // Cabine frontal pintada na cor da instância
        boxPart(1.74, 1.28, 1.42, 0, 0.98, 1.66, 0xffffff, 0.76, 0.94, 0.92)
      ];
      const glass = [
        boxPart(1.58, 0.50, 0.42, 0, 1.28, 2.20, 0xffffff, 0.92, 0.94, 0.88),
        boxPart(1.76, 0.46, 0.86, 0, 1.26, 1.72, 0xffffff, 0.92, 0.95, 0.95)
      ];
      const trim = [
        ...buildWheelParts(0.36, 0.25, 0.80, 1.62, -1.32),
        // Longarina / chassi escuro
        boxPart(1.42, 0.24, 4.75, 0, 0.44, -0.02, 0x22262b, 0.85),
        // Baú de alumínio fosco off-white (não afetado pela cor da cabine!)
        boxPart(1.86, 1.58, 3.28, 0, 1.35, -0.82, 0xd4d8dc, 0.82),
        // Frisos estruturais no topo/base do baú
        boxPart(1.89, 0.10, 3.31, 0, 0.60, -0.82, 0x8f969e, 0.90),
        buildContactShadowPart(1.88, 5.0)
      ];
      addLightsAndBumpers(trim, 0.86, 4.86, 0.40, 0.62);
      const lights = buildNightLightsGeo(0.86, 4.86, 0.62);
      return { body: mergeGeos(body), glass: mergeGeos(glass), trim: mergeGeos(trim), lights, length: 5.1, speedFactor: 0.82 };
    }

    /* ----------------------------------------------------------------------
       Materiais PBR dos Veículos + Pools de InstancedMesh
       ---------------------------------------------------------------------- */
    const bodyMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.34,
      metalness: 0.24,
      flatShading: true
    });

    const trimMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.12,
      flatShading: true
    });

    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x162430,
      roughness: 0.07,
      metalness: 0.88,
      envMapIntensity: 1.4,
      flatShading: true
    });

    const carLightsMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    const MAX_PER_TYPE = 36;
    const archetypes = [
      createSedanArchetype(),
      createSUVArchetype(),
      createVanArchetype(),
      createTruckArchetype()
    ];

    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    const pools = archetypes.map((arch, idx) => {
      const bodyMesh = new THREE.InstancedMesh(arch.body, bodyMat, MAX_PER_TYPE);
      const glassMesh = new THREE.InstancedMesh(arch.glass, glassMat, MAX_PER_TYPE);
      const trimMesh = new THREE.InstancedMesh(arch.trim, trimMat, MAX_PER_TYPE);
      const lightsMesh = new THREE.InstancedMesh(arch.lights, carLightsMat, MAX_PER_TYPE);
      lightsMesh.visible = false;
      lightsMesh.renderOrder = 4;

      for (const m of [bodyMesh, glassMesh, trimMesh, lightsMesh]) {
        m.frustumCulled = false;
        m.castShadow = false;
        m.receiveShadow = m !== lightsMesh;
        for (let i = 0; i < MAX_PER_TYPE; i++) m.setMatrixAt(i, zeroMat);
        m.instanceMatrix.needsUpdate = true;
        trafficGroup.add(m);
      }

      const defaultCol = new THREE.Color(0xffffff);
      for (let i = 0; i < MAX_PER_TYPE; i++) bodyMesh.setColorAt(i, defaultCol);
      if (bodyMesh.instanceColor) bodyMesh.instanceColor.needsUpdate = true;

      return {
        typeIndex: idx,
        arch,
        bodyMesh,
        glassMesh,
        trimMesh,
        lightsMesh,
        activeCount: 0
      };
    });

    function setNightFactor(nf) {
      const n = clamp(nf, 0, 1);
      const alpha = Math.max(0, (n - 0.18) / 0.82) * 0.92;
      carLightsMat.opacity = alpha;
      const show = alpha > 0.02;
      for (const p of pools) p.lightsMesh.visible = show;
    }

    /* ----------------------------------------------------------------------
       2. Grafo Direcionado de Faixas (Segment Lanes + Curvas Bézier C1)
       ---------------------------------------------------------------------- */
    let builtVersion = -1;
    let laneIdCounter = 1;
    let allLanes = [];
    let segmentSpawnLanes = [];
    const vehicles = [];

    function sampleLaneCurve(lane, dist) {
      const s = clamp(dist, 0, lane.length);
      if (lane.kind === 'segment') {
        const seg = lane.seg;
        const dOnSeg = lane.forward
          ? lane.dStart + s
          : lane.dEnd - s;
        const f = roadSystem.sampleFrameAlongSegment(seg, dOnSeg);
        // Faixa à direita da mão de direção
        const travelDirX = lane.forward ? f.dirX : -f.dirX;
        const travelDirZ = lane.forward ? f.dirZ : -f.dirZ;
        const rightX = -travelDirZ;
        const rightZ = travelDirX;

        // Inclinação longitudinal (pitch) suave em rampas de pontes e colinas
        const step = 1.2;
        const dAhead = clamp(dOnSeg + (lane.forward ? step : -step), 0, seg.profile.totalLen);
        const dBehind = clamp(dOnSeg - (lane.forward ? step : -step), 0, seg.profile.totalLen);
        const fAhead = roadSystem.sampleFrameAlongSegment(seg, dAhead);
        const fBehind = roadSystem.sampleFrameAlongSegment(seg, dBehind);
        const run = Math.max(Math.abs(dAhead - dBehind), 0.2);
        const pitch = Math.atan2(fAhead.y - fBehind.y, run);

        return {
          x: f.x + rightX * lane.lateralOffset,
          y: f.y + 0.02,
          z: f.z + rightZ * lane.lateralOffset,
          dirX: travelDirX,
          dirZ: travelDirZ,
          pitch
        };
      } else {
        // Conector Bézier Quadrático P0 -> PC -> P1 (curvas, cruzamentos e retornos)
        const t = lane.length > 0.001 ? s / lane.length : 0;
        const o = 1 - t;
        const x = o * o * lane.p0.x + 2 * o * t * lane.pc.x + t * t * lane.p1.x;
        const y = o * o * lane.p0.y + 2 * o * t * lane.pc.y + t * t * lane.p1.y;
        const z = o * o * lane.p0.z + 2 * o * t * lane.pc.z + t * t * lane.p1.z;

        let tx = 2 * o * (lane.pc.x - lane.p0.x) + 2 * t * (lane.p1.x - lane.pc.x);
        let ty = 2 * o * (lane.pc.y - lane.p0.y) + 2 * t * (lane.p1.y - lane.pc.y);
        let tz = 2 * o * (lane.pc.z - lane.p0.z) + 2 * t * (lane.p1.z - lane.pc.z);
        const horizLen = Math.hypot(tx, tz) || 1;

        return {
          x,
          y: y + 0.02,
          z,
          dirX: tx / horizLen,
          dirZ: tz / horizLen,
          pitch: Math.atan2(ty, horizLen)
        };
      }
    }

    function computeBezierLength(p0, pc, p1) {
      let len = 0;
      let prev = p0;
      const steps = 8;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const o = 1 - t;
        const curr = {
          x: o * o * p0.x + 2 * o * t * pc.x + t * t * p1.x,
          y: o * o * p0.y + 2 * o * t * pc.y + t * t * p1.y,
          z: o * o * p0.z + 2 * o * t * pc.z + t * t * p1.z
        };
        len += Math.hypot(curr.x - prev.x, curr.y - prev.y, curr.z - prev.z);
        prev = curr;
      }
      return Math.max(len, 0.4);
    }

    function rebuildLaneGraph() {
      allLanes = [];
      segmentSpawnLanes = [];
      const segmentLaneMap = new Map();

      const nodeIncoming = new Map(); // nodeId -> array of segment lanes arriving at node
      const nodeOutgoing = new Map(); // nodeId -> array of segment lanes departing from node

      for (const n of roadSystem.nodes.values()) {
        nodeIncoming.set(n.id, []);
        nodeOutgoing.set(n.id, []);
      }

      for (const seg of roadSystem.segments.values()) {
        const spec = roadSystem.getSegmentSpec(seg);
        const dStart = seg.trimStart || 0;
        const dEnd = Math.max(dStart + 0.4, seg.profile.totalLen - (seg.trimEnd || 0));
        const spanLen = dEnd - dStart;

        for (let lIdx = 0; lIdx < spec.lanesPerDir; lIdx++) {
          const offset = spec.laneOffsets[lIdx];

          // Mão Ida: startNode -> endNode
          const fwdLane = {
            id: laneIdCounter++,
            kind: 'segment',
            seg,
            forward: true,
            laneIndex: lIdx,
            lateralOffset: offset,
            dStart,
            dEnd,
            length: spanLen,
            speedLimit: spec.speedLimit,
            nextLanes: []
          };
          fwdLane.startSample = sampleLaneCurve(fwdLane, 0);
          fwdLane.endSample = sampleLaneCurve(fwdLane, spanLen);
          allLanes.push(fwdLane);
          segmentLaneMap.set(`${seg.id}:1:${lIdx}`, fwdLane);
          if (spanLen > 6.0) segmentSpawnLanes.push(fwdLane);
          nodeOutgoing.get(seg.startNode.id)?.push(fwdLane);
          nodeIncoming.get(seg.endNode.id)?.push(fwdLane);

          // Mão Volta: endNode -> startNode
          const revLane = {
            id: laneIdCounter++,
            kind: 'segment',
            seg,
            forward: false,
            laneIndex: lIdx,
            lateralOffset: offset,
            dStart,
            dEnd,
            length: spanLen,
            speedLimit: spec.speedLimit,
            nextLanes: []
          };
          revLane.startSample = sampleLaneCurve(revLane, 0);
          revLane.endSample = sampleLaneCurve(revLane, spanLen);
          allLanes.push(revLane);
          segmentLaneMap.set(`${seg.id}:0:${lIdx}`, revLane);
          if (spanLen > 6.0) segmentSpawnLanes.push(revLane);
          nodeOutgoing.get(seg.endNode.id)?.push(revLane);
          nodeIncoming.get(seg.startNode.id)?.push(revLane);
        }
      }

      // Conecta entradas e saídas em cada Nó com curvas suaves C1!
      for (const node of roadSystem.nodes.values()) {
        const incList = nodeIncoming.get(node.id) || [];
        const outList = nodeOutgoing.get(node.id) || [];
        if (!incList.length || !outList.length) continue;

        const isDeadEnd = node.segments.length === 1;

        for (const inc of incList) {
          for (const out of outList) {
            if (!isDeadEnd && inc.seg.id === out.seg.id) continue; // evita retorno no meio de cruzamentos

            // Casa faixa interna com interna / externa com externa de forma natural
            const targetMaxIdx = roadSystem.getSegmentSpec(out.seg).lanesPerDir - 1;
            if (out.laneIndex !== Math.min(inc.laneIndex, targetMaxIdx)) continue;

            const p0 = inc.endSample;
            const p1 = out.startSample;

            if (isDeadEnd) {
              // Retorno suave em 2 arcos de 90° no fim da rua (cul-de-sac)
              const apexDist = inc.lateralOffset * 1.15;
              const midPt = {
                x: (p0.x + p1.x) * 0.5 + p0.dirX * apexDist,
                y: (p0.y + p1.y) * 0.5,
                z: (p0.z + p1.z) * 0.5 + p0.dirZ * apexDist
              };
              const ctrlA = {
                x: p0.x + p0.dirX * apexDist,
                y: p0.y,
                z: p0.z + p0.dirZ * apexDist
              };
              const ctrlB = {
                x: p1.x - p1.dirX * apexDist,
                y: p1.y,
                z: p1.z - p1.dirZ * apexDist
              };

              const conn1 = {
                id: laneIdCounter++,
                kind: 'connector',
                p0,
                pc: ctrlA,
                p1: midPt,
                length: computeBezierLength(p0, ctrlA, midPt),
                speedLimit: 5.5,
                nextLanes: []
              };
              const conn2 = {
                id: laneIdCounter++,
                kind: 'connector',
                p0: midPt,
                pc: ctrlB,
                p1,
                length: computeBezierLength(midPt, ctrlB, p1),
                speedLimit: 5.5,
                nextLanes: [out]
              };
              conn1.nextLanes.push(conn2);
              inc.nextLanes.push(conn1);
              allLanes.push(conn1, conn2);
            } else {
              // Interseção dos raios tangentes p0 + s*T0 e p1 - u*T1 para continuidade C1!
              const rX = p0.dirX;
              const rZ = p0.dirZ;
              const sX = p1.dirX;
              const sZ = p1.dirZ;
              const denom = rX * sZ - rZ * sX;
              let cx, cz;

              if (Math.abs(denom) > 0.12) {
                const qpX = p1.x - p0.x;
                const qpZ = p1.z - p0.z;
                const sParam = (qpX * sZ - qpZ * sX) / denom;
                const chord = Math.hypot(qpX, qpZ);
                const clampedS = clamp(sParam, chord * 0.2, Math.max(chord * 0.85, 2.0));
                cx = p0.x + rX * clampedS;
                cz = p0.z + rZ * clampedS;
              } else {
                cx = (p0.x + p1.x) * 0.5;
                cz = (p0.z + p1.z) * 0.5;
              }

              const pc = { x: cx, y: (p0.y + p1.y) * 0.5, z: cz };
              const turnDot = clamp(p0.dirX * p1.dirX + p0.dirZ * p1.dirZ, -1, 1);
              const turnSpeed = lerp(7.2, Math.min(inc.speedLimit, out.speedLimit), (turnDot + 1) * 0.5);

              const conn = {
                id: laneIdCounter++,
                kind: 'connector',
                p0,
                pc,
                p1,
                length: computeBezierLength(p0, pc, p1),
                speedLimit: turnSpeed,
                nextLanes: [out]
              };
              inc.nextLanes.push(conn);
              allLanes.push(conn);
            }
          }
        }
      }

      // Remapeia veículos em vias intactas e remove IMEDIATAMENTE qualquer veículo de vias demolidas/alteradas!
      for (let i = vehicles.length - 1; i >= 0; i--) {
        const v = vehicles[i];
        if (v.lane && v.lane.kind === 'segment') {
          const key = `${v.lane.seg.id}:${v.lane.forward ? 1 : 0}:${v.lane.laneIndex}`;
          const freshLane = segmentLaneMap.get(key);
          if (freshLane) {
            v.lane = freshLane;
            v.dist = clamp(v.dist, 0, Math.max(0.01, freshLane.length - 0.1));
            v.nextLane = pickNextLane(freshLane);
            continue;
          }
        }
        // Estava em segmento demolido, dividido ou conector antigo -> remove na hora!
        vehicles.splice(i, 1);
      }

      builtVersion = roadSystem.getVersion();
    }

    function pickNextLane(lane) {
      if (!lane || !lane.nextLanes || lane.nextLanes.length === 0) return null;
      if (lane.nextLanes.length === 1) return lane.nextLanes[0];
      return lane.nextLanes[Math.floor(rng() * lane.nextLanes.length)];
    }

    function chooseArchetypeIndex() {
      const r = rng();
      if (r < 0.40) return 0; // 40% Sedã
      if (r < 0.70) return 1; // 30% SUV
      if (r < 0.87) return 2; // 17% Van
      return 3;               // 13% Caminhão pequeno
    }

    function reconcileVehiclePopulation() {
      // Calcula extensão total de faixas para escalar o tráfego organicamente
      let totalRoadMeters = 0;
      for (const seg of roadSystem.segments.values()) {
        totalRoadMeters += seg.profile.totalLen * roadSystem.getSegmentSpec(seg).lanesPerDir;
      }

      const targetCount =
        segmentSpawnLanes.length === 0
          ? 0
          : clamp(Math.floor(totalRoadMeters / 26) + 2, 2, 110);

      while (vehicles.length > targetCount) {
        vehicles.pop();
      }

      let attempts = 0;
      while (vehicles.length < targetCount && segmentSpawnLanes.length > 0 && attempts < 40) {
        attempts++;
        const typeIdx = chooseArchetypeIndex();
        const typeCount = vehicles.filter((v) => v.typeIdx === typeIdx).length;
        if (typeCount >= MAX_PER_TYPE) continue;

        const lane = segmentSpawnLanes[Math.floor(rng() * segmentSpawnLanes.length)];
        const d = rng() * lane.length;

        // Evita spawnar em cima de outro veículo na mesma faixa
        let clear = true;
        for (const other of vehicles) {
          if (other.lane === lane && Math.abs(other.dist - d) < 8.5) {
            clear = false;
            break;
          }
        }
        if (!clear) continue;

        const colorHex = SOBER_VEHICLE_COLORS[Math.floor(rng() * SOBER_VEHICLE_COLORS.length)];
        vehicles.push({
          typeIdx,
          color: new THREE.Color(colorHex),
          lane,
          nextLane: pickNextLane(lane),
          dist: d,
          speed: lane.speedLimit * (0.75 + rng() * 0.2),
          personalFactor: (0.92 + rng() * 0.16) * archetypes[typeIdx].speedFactor,
          halfLen: archetypes[typeIdx].length * 0.5
        });
      }
    }

    /* ----------------------------------------------------------------------
       3. Atualização por Quadro (Car-Following Suave + Matrizes Instanciadas)
       ---------------------------------------------------------------------- */
    const dummy = new THREE.Object3D();
    const rotEuler = new THREE.Euler(0, 0, 0, 'YXZ');

    function update(dt, simSpeedMultiplier) {
      if (roadSystem.getVersion() !== builtVersion) {
        rebuildLaneGraph();
        reconcileVehiclePopulation();
      }

      // Se pausado (0x), congela movimento mas mantém veículos visíveis
      const effectiveDt = dt * (simSpeedMultiplier === 0 ? 0 : simSpeedMultiplier === 1 ? 1.0 : simSpeedMultiplier === 2 ? 1.65 : 2.35);

      if (effectiveDt > 0 && vehicles.length > 0) {
        // Agrupa veículos por faixa para checagem rápida O(1) de distância à frente
        const byLane = new Map();
        for (const v of vehicles) {
          let arr = byLane.get(v.lane.id);
          if (!arr) {
            arr = [];
            byLane.set(v.lane.id, arr);
          }
          arr.push(v);
        }
        for (const arr of byLane.values()) {
          arr.sort((a, b) => a.dist - b.dist);
        }

        for (let i = vehicles.length - 1; i >= 0; i--) {
          const v = vehicles[i];
          const desiredSpeed = v.lane.speedLimit * v.personalFactor;

          // Verifica veículo imediatamente à frente na mesma faixa ou no início da próxima
          let gap = Infinity;
          let leaderSpeed = desiredSpeed;

          const laneCars = byLane.get(v.lane.id) || [];
          const idxInLane = laneCars.indexOf(v);
          if (idxInLane >= 0 && idxInLane < laneCars.length - 1) {
            const ahead = laneCars[idxInLane + 1];
            gap = (ahead.dist - v.dist) - (ahead.halfLen + v.halfLen);
            leaderSpeed = ahead.speed;
          } else if (v.nextLane) {
            const nextCars = byLane.get(v.nextLane.id);
            if (nextCars && nextCars.length > 0) {
              const firstNext = nextCars[0];
              gap = (v.lane.length - v.dist + firstNext.dist) - (firstNext.halfLen + v.halfLen);
              leaderSpeed = firstNext.speed;
            }
          }

          let targetSpeed = desiredSpeed;
          if (gap < 2.2) {
            targetSpeed = 0;
          } else if (gap < 9.5) {
            const tFollow = clamp((gap - 2.2) / 7.3, 0, 1);
            targetSpeed = Math.min(desiredSpeed, lerp(0, Math.max(leaderSpeed, 3.0), tFollow));
          }

          // Antecipa redução suave ao aproximar de curva lenta
          if (v.nextLane && v.lane.length - v.dist < 8.0) {
            const nextLimit = v.nextLane.speedLimit * v.personalFactor;
            if (nextLimit < targetSpeed) targetSpeed = lerp(targetSpeed, nextLimit, 0.55);
          }

          const accelRate = targetSpeed < v.speed ? 9.5 : 4.2;
          v.speed += (targetSpeed - v.speed) * (1.0 - Math.exp(-accelRate * effectiveDt));
          v.dist += v.speed * effectiveDt;

          // Avança continuamente para a próxima faixa ao completar a atual
          let guard = 0;
          while (v.dist >= v.lane.length && guard < 4) {
            guard++;
            const overflow = v.dist - v.lane.length;
            const nxt = v.nextLane || pickNextLane(v.lane);
            if (!nxt) {
              vehicles.splice(i, 1);
              break;
            }
            v.lane = nxt;
            v.nextLane = pickNextLane(nxt);
            v.dist = overflow;
          }
        }
      }

      if (Math.random() < 0.04) {
        reconcileVehiclePopulation();
      }

      // Escreve matrizes nos 4 pools de InstancedMesh
      for (const pool of pools) pool.activeCount = 0;

      for (const v of vehicles) {
        const pool = pools[v.typeIdx];
        if (pool.activeCount >= MAX_PER_TYPE) continue;

        const slot = pool.activeCount++;
        const pose = sampleLaneCurve(v.lane, v.dist);
        const yaw = Math.atan2(pose.dirX, pose.dirZ);

        dummy.position.set(pose.x, pose.y, pose.z);
        rotEuler.set(-pose.pitch, yaw, 0);
        dummy.quaternion.setFromEuler(rotEuler);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();

        pool.bodyMesh.setMatrixAt(slot, dummy.matrix);
        pool.glassMesh.setMatrixAt(slot, dummy.matrix);
        pool.trimMesh.setMatrixAt(slot, dummy.matrix);
        pool.lightsMesh.setMatrixAt(slot, dummy.matrix);
        pool.bodyMesh.setColorAt(slot, v.color);
      }

      for (const pool of pools) {
        // Zera instâncias excedentes sem realocar buffers
        for (let s = pool.activeCount; s < MAX_PER_TYPE; s++) {
          pool.bodyMesh.setMatrixAt(s, zeroMat);
          pool.glassMesh.setMatrixAt(s, zeroMat);
          pool.trimMesh.setMatrixAt(s, zeroMat);
          pool.lightsMesh.setMatrixAt(s, zeroMat);
        }
        pool.bodyMesh.instanceMatrix.needsUpdate = true;
        pool.glassMesh.instanceMatrix.needsUpdate = true;
        pool.trimMesh.instanceMatrix.needsUpdate = true;
        pool.lightsMesh.instanceMatrix.needsUpdate = true;
        if (pool.bodyMesh.instanceColor) pool.bodyMesh.instanceColor.needsUpdate = true;
      }
    }

    return {
      trafficGroup,
      update,
      setNightFactor,
      getVehicleCount: () => vehicles.length
    };
  }

  window.MiniSkylines.Traffic = {
    createTrafficSystem
  };
})();
