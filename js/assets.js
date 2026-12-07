/* ==========================================================================
   MiniSkylines — Assets Low-Poly Realistas 100% Procedurais (InstancedMesh)
   Árvores com copas variadas, rochas nas margens do rio e arbustos orgânicos
   ========================================================================== */
(function () {
  window.MiniSkylines = window.MiniSkylines || {};

  function createProceduralAssets(THREE, world, sharedUniforms) {
    const { createRNG, clamp, lerp } = window.MiniSkylines.Noise;
    const { applyFoliageWind } = window.MiniSkylines.Shaders;
    const rng = createRNG(104729);

    const assetsGroup = new THREE.Group();
    assetsGroup.name = 'ProceduralAssets';

    /* ----------------------------------------------------------------------
       Utilitários de Geometria Low-Poly com Cores por Vértice e Oclusão (AO)
       ---------------------------------------------------------------------- */
    function toNonIndexedWithColors(geo, baseColorHex, aoBottomY, aoTopY, jitterAmp = 0, jitterRng = rng) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      const pos = g.attributes.position;

      // Deformação coerente por posição (mantém vértices compartilhados unidos!)
      if (jitterAmp > 0) {
        for (let i = 0; i < pos.count; i++) {
          const vx = pos.getX(i);
          const vy = pos.getY(i);
          const vz = pos.getZ(i);
          // Hash determinístico espacial para não rasgar faces adjacentes
          const h1 = Math.sin(vx * 12.9898 + vy * 78.233 + vz * 37.719) * 43758.5453;
          const h2 = Math.sin(vx * 39.346 + vy * 11.135 + vz * 83.155) * 24634.6345;
          const h3 = Math.sin(vx * 73.156 + vy * 52.235 + vz * 19.874) * 19532.1234;
          const ox = ((h1 - Math.floor(h1)) - 0.5) * 2.0 * jitterAmp;
          const oy = ((h2 - Math.floor(h2)) - 0.5) * 1.5 * jitterAmp;
          const oz = ((h3 - Math.floor(h3)) - 0.5) * 2.0 * jitterAmp;
          pos.setXYZ(i, vx + ox, vy + oy, vz + oz);
        }
      }

      g.computeVertexNormals();

      const colors = new Float32Array(pos.count * 3);
      const baseCol = new THREE.Color(baseColorHex);
      const tempCol = new THREE.Color();

      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        const t = clamp((y - aoBottomY) / Math.max(aoTopY - aoBottomY, 0.001), 0.0, 1.0);
        // Escurece base interna (AO sutil) e ilumina suavemente o topo
        const shade = lerp(0.66, 1.10, t);
        tempCol.copy(baseCol).multiplyScalar(shade);
        colors[i * 3] = tempCol.r;
        colors[i * 3 + 1] = tempCol.g;
        colors[i * 3 + 2] = tempCol.b;
      }

      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      return g;
    }

    function mergeParts(parts) {
      let totalVerts = 0;
      for (const p of parts) totalVerts += p.attributes.position.count;

      const positions = new Float32Array(totalVerts * 3);
      const normals = new Float32Array(totalVerts * 3);
      const colors = new Float32Array(totalVerts * 3);

      let offset = 0;
      for (const p of parts) {
        const count = p.attributes.position.count;
        positions.set(p.attributes.position.array, offset * 3);
        normals.set(p.attributes.normal.array, offset * 3);
        colors.set(p.attributes.color.array, offset * 3);
        offset += count;
        p.dispose();
      }

      const merged = new THREE.BufferGeometry();
      merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      merged.computeBoundingSphere();
      return merged;
    }

    /* ----------------------------------------------------------------------
       1. Geometria: Abeto / Conífera Boreal em Camadas (Spruce)
       ---------------------------------------------------------------------- */
    function buildSpruceGeometry() {
      const parts = [];

      const trunk = new THREE.CylinderGeometry(0.11, 0.24, 2.2, 6);
      trunk.translate(0, 1.05, 0);
      parts.push(toNonIndexedWithColors(trunk, 0x4b382a, 0.0, 2.2, 0.02));

      const tiers = [
        { r: 1.48, h: 1.85, y: 2.15, col: 0x2a3e26 },
        { r: 1.22, h: 1.70, y: 3.18, col: 0x2f462a },
        { r: 0.94, h: 1.55, y: 4.12, col: 0x354e2e },
        { r: 0.62, h: 1.35, y: 4.95, col: 0x3c5733 }
      ];

      tiers.forEach((tier, idx) => {
        const cone = new THREE.ConeGeometry(tier.r, tier.h, 7, 1);
        cone.rotateY(idx * 0.55);
        cone.translate(0, tier.y, 0);
        parts.push(
          toNonIndexedWithColors(
            cone,
            tier.col,
            tier.y - tier.h * 0.5,
            tier.y + tier.h * 0.5,
            0.11
          )
        );
      });

      return mergeParts(parts);
    }

    /* ----------------------------------------------------------------------
       2. Geometria: Pinheiro Silvestre Alto (Scots Pine)
       ---------------------------------------------------------------------- */
    function buildTallPineGeometry() {
      const parts = [];

      // Tronco alto avermelhado/acinzentado sutilmente inclinado
      const trunkLow = new THREE.CylinderGeometry(0.14, 0.23, 3.2, 6);
      trunkLow.translate(0, 1.55, 0);
      parts.push(toNonIndexedWithColors(trunkLow, 0x5c4030, 0.0, 3.2, 0.025));

      const trunkHigh = new THREE.CylinderGeometry(0.08, 0.14, 2.1, 6);
      trunkHigh.rotateZ(0.05);
      trunkHigh.translate(0.06, 4.05, 0);
      parts.push(toNonIndexedWithColors(trunkHigh, 0x6b4936, 3.0, 5.1, 0.02));

      // Aglomerados poliédricos orgânicos na copa alta
      const crownClusters = [
        { x: 0.0, y: 5.15, z: 0.0, sx: 1.45, sy: 0.88, sz: 1.38, col: 0x33492c },
        { x: -0.62, y: 4.55, z: 0.35, sx: 1.05, sy: 0.68, sz: 0.98, col: 0x2e4328 },
        { x: 0.68, y: 4.72, z: -0.28, sx: 1.10, sy: 0.72, sz: 1.02, col: 0x385030 },
        { x: 0.15, y: 5.68, z: 0.12, sx: 0.96, sy: 0.66, sz: 0.92, col: 0x3e5835 }
      ];

      crownClusters.forEach((c) => {
        const ico = new THREE.DodecahedronGeometry(1.0, 0);
        ico.scale(c.sx, c.sy, c.sz);
        ico.translate(c.x, c.y, c.z);
        parts.push(toNonIndexedWithColors(ico, c.col, c.y - c.sy, c.y + c.sy, 0.11));
      });

      return mergeParts(parts);
    }

    /* ----------------------------------------------------------------------
       3. Geometria: Árvore Temperada Frondosa (Carvalho / Amieiro)
       ---------------------------------------------------------------------- */
    function buildBroadleafGeometry() {
      const parts = [];

      const trunk = new THREE.CylinderGeometry(0.16, 0.28, 2.1, 6);
      trunk.translate(0, 1.0, 0);
      parts.push(toNonIndexedWithColors(trunk, 0x524438, 0.0, 2.1, 0.025));

      const branchL = new THREE.CylinderGeometry(0.08, 0.13, 1.25, 5);
      branchL.rotateZ(0.46);
      branchL.translate(-0.32, 2.25, 0.06);
      parts.push(toNonIndexedWithColors(branchL, 0x524438, 1.7, 2.8, 0.01));

      const branchR = new THREE.CylinderGeometry(0.08, 0.12, 1.15, 5);
      branchR.rotateZ(-0.42);
      branchR.rotateX(0.22);
      branchR.translate(0.30, 2.22, -0.14);
      parts.push(toNonIndexedWithColors(branchR, 0x524438, 1.7, 2.8, 0.01));

      const lobes = [
        { x: 0.0, y: 3.45, z: 0.0, sx: 1.48, sy: 1.18, sz: 1.42, col: 0x3f542c },
        { x: -0.82, y: 2.95, z: 0.34, sx: 1.06, sy: 0.92, sz: 1.02, col: 0x394d28 },
        { x: 0.78, y: 3.05, z: -0.32, sx: 1.12, sy: 0.95, sz: 1.08, col: 0x455b30 },
        { x: 0.18, y: 3.02, z: 0.76, sx: 0.96, sy: 0.85, sz: 0.95, col: 0x3c512a },
        { x: -0.22, y: 4.12, z: -0.15, sx: 1.04, sy: 0.84, sz: 1.00, col: 0x4b6234 }
      ];

      lobes.forEach((l) => {
        const ico = new THREE.DodecahedronGeometry(1.0, 0);
        ico.scale(l.sx, l.sy, l.sz);
        ico.translate(l.x, l.y, l.z);
        parts.push(toNonIndexedWithColors(ico, l.col, l.y - l.sy, l.y + l.sy, 0.12));
      });

      return mergeParts(parts);
    }

    /* ----------------------------------------------------------------------
       4. Geometria: Rochas Low-Poly Facetadas (2 variantes angulares)
       ---------------------------------------------------------------------- */
    function buildRockGeometry(variantSeed, scaleX, scaleY, scaleZ) {
      const ico = new THREE.IcosahedronGeometry(1.0, 1);
      const g = ico.toNonIndexed();
      const pos = g.attributes.position;

      for (let i = 0; i < pos.count; i++) {
        let vx = pos.getX(i);
        let vy = pos.getY(i);
        let vz = pos.getZ(i);

        const n1 = Math.sin(vx * 3.7 + vz * 2.9 + variantSeed) * 0.18;
        const n2 = Math.cos(vy * 4.3 - vx * 3.1 + variantSeed * 1.7) * 0.14;
        const factor = 1.0 + n1 + n2;

        vx *= factor * scaleX;
        vy *= factor * scaleY;
        vz *= factor * scaleZ;

        // Achata levemente a base inferior para assentar naturalmente no solo
        if (vy < -0.15) vy = -0.15 + (vy + 0.15) * 0.32;

        pos.setXYZ(i, vx, vy + 0.22, vz);
      }

      g.computeVertexNormals();
      const colors = new Float32Array(pos.count * 3);
      const baseRock = new THREE.Color(0x6d7073);
      const mossTint = new THREE.Color(0x4b5143);
      const c = new THREE.Color();

      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        const ny = g.attributes.normal.getY(i);
        const ao = clamp((y + 0.25) / 1.15, 0.0, 1.0);
        c.copy(baseRock).lerp(mossTint, clamp(ny * 0.28, 0.0, 0.28) * (1.0 - ao * 0.3));
        c.multiplyScalar(lerp(0.62, 1.08, ao));
        colors[i * 3] = c.r;
        colors[i * 3 + 1] = c.g;
        colors[i * 3 + 2] = c.b;
      }

      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      return g;
    }

    /* ----------------------------------------------------------------------
       5. Geometria: Arbustos Low-Poly Naturais
       ---------------------------------------------------------------------- */
    function buildShrubGeometry() {
      const parts = [];
      const blobs = [
        { x: 0.0, y: 0.42, z: 0.0, sx: 0.68, sy: 0.50, sz: 0.65, col: 0x3b4f2b },
        { x: 0.38, y: 0.32, z: 0.22, sx: 0.48, sy: 0.38, sz: 0.46, col: 0x455a31 },
        { x: -0.35, y: 0.30, z: -0.18, sx: 0.50, sy: 0.36, sz: 0.48, col: 0x354827 }
      ];
      blobs.forEach((b) => {
        const d = new THREE.DodecahedronGeometry(1.0, 0);
        d.scale(b.sx, b.sy, b.sz);
        d.translate(b.x, b.y, b.z);
        parts.push(toNonIndexedWithColors(d, b.col, 0.0, 0.88, 0.08));
      });
      return mergeParts(parts);
    }

    /* ----------------------------------------------------------------------
       Materiais PBR (Rugosidade Natural + Flat Shading Low-Poly)
       ---------------------------------------------------------------------- */
    const foliageMat = applyFoliageWind(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.87,
        metalness: 0.01,
        flatShading: true
      }),
      sharedUniforms,
      1.0
    );

    const shrubMat = applyFoliageWind(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.90,
        metalness: 0.0,
        flatShading: true
      }),
      sharedUniforms,
      0.55
    );

    const rockMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.80,
      metalness: 0.04,
      flatShading: true
    });

    /* ----------------------------------------------------------------------
       Distribuição Natural Determinística pela Seed (bosques, clareiras e margens)
       ---------------------------------------------------------------------- */
    const { SimplexNoise2D } = window.MiniSkylines.Noise;

    const sharedGeometries = {
      spruce: buildSpruceGeometry(),
      pine: buildTallPineGeometry(),
      broadleaf: buildBroadleafGeometry(),
      rockA: buildRockGeometry(1.4, 1.18, 0.72, 0.96),
      rockB: buildRockGeometry(5.9, 0.92, 0.82, 1.24),
      shrub: buildShrubGeometry()
    };

    function scatterNatureForSeed(seedHash) {
      const halfBound = world.WORLD_SIZE * 0.465;
      const srng = createRNG((seedHash ^ 0x5bd1e995) >>> 0);
      const forestNoise = new SimplexNoise2D(Math.floor(srng() * 2147483647));
      const meadowNoise = new SimplexNoise2D(Math.floor(srng() * 2147483647));
      const out = {
        spruce: [],
        pine: [],
        broadleaf: [],
        rockA: [],
        rockB: [],
        shrub: []
      };

      // 1. Bosques com clareiras naturais (planícies centrais ficam mais abertas para a cidade)
      const treeAttempts = 7600;
      for (let i = 0; i < treeAttempts; i++) {
        const x = (srng() * 2 - 1) * halfBound;
        const z = (srng() * 2 - 1) * halfBound;
        const r1 = srng();
        const r2 = srng();
        const r3 = srng();
        const r4 = srng();

        const h = world.getTerrainHeight(x, z);
        if (h < world.WATER_LEVEL + 0.6) continue; // nunca na água ou abaixo da margem
        if (h > 42.0) continue; // linha alpina das árvores (picos altos ficam livres para rocha/neve)
        const slope = world.getTerrainSlope(x, z);
        if (slope > 0.12) continue; // nunca em paredões íngremes

        const info = world.getTerrainInfo(x, z);
        if (info.riverDist < 19.0) continue; // nada dentro do leito/margem molhada

        const forestDensity = forestNoise.fbm(x * 0.011, z * 0.011, 3) * 0.5 + 0.5;
        const radialBias = Math.hypot(x, z) / halfBound;
        const threshold = lerp(0.6, 0.33, clamp(radialBias, 0.0, 1.0));
        if (forestDensity + (r1 - 0.5) * 0.16 < threshold) continue;

        // Clareiras/campos abertos nas planícies
        const meadow = meadowNoise.fbm(x * 0.008, z * 0.008, 2);
        if (meadow > 0.18 && h < 5.0) continue;

        const scale = 0.78 + r2 * 0.56;
        const item = {
          x,
          y: h - 0.08,
          z,
          sx: scale,
          sy: scale * (0.92 + r3 * 0.2),
          sz: scale,
          rotY: r4 * Math.PI * 2,
          tiltX: (srng() - 0.5) * 0.06,
          tiltZ: (srng() - 0.5) * 0.06,
          color: new THREE.Color(0xffffff).offsetHSL(
            (srng() - 0.5) * 0.035,
            (srng() - 0.5) * 0.06,
            (srng() - 0.5) * 0.07
          )
        };

        const altitudePref = clamp((h - 1.5) / 14.0, 0.0, 1.0);
        const rChoice = srng();
        if (h > 34.0) {
          if (rChoice < 0.6) out.spruce.push(item);
          else out.pine.push(item);
        } else if (info.riverDist < 46 && rChoice < 0.68) {
          out.broadleaf.push(item);
        } else if (altitudePref > 0.35 && rChoice < 0.55) {
          out.spruce.push(item);
        } else if (rChoice < 0.42) {
          out.pine.push(item);
        } else if (rChoice < 0.74) {
          out.spruce.push(item);
        } else {
          out.broadleaf.push(item);
        }
      }

      // 2. Pedras nas margens do rio e nas encostas mais inclinadas
      const rockAttempts = 3400;
      for (let i = 0; i < rockAttempts; i++) {
        const x = (srng() * 2 - 1) * halfBound;
        const z = (srng() * 2 - 1) * halfBound;
        const rA = srng();
        const rB = srng();
        const h = world.getTerrainHeight(x, z);
        const slope = world.getTerrainSlope(x, z);
        const info = world.getTerrainInfo(x, z);

        const onRiverMargin = h > -0.45 && h < 2.1 && info.riverDist > 15.5 && info.riverDist < 34.0;
        const onRockySlope = h > 2.5 && slope > 0.05 && rA < 0.4;
        if (!onRiverMargin && !onRockySlope) continue;
        if (onRiverMargin && rB > 0.44) continue;

        const baseScale = onRiverMargin ? 0.38 + Math.pow(srng(), 1.8) * 1.15 : 0.65 + srng() * 1.45;
        const item = {
          x,
          y: h - 0.08,
          z,
          sx: baseScale * (0.85 + srng() * 0.4),
          sy: baseScale * (0.62 + srng() * 0.38),
          sz: baseScale * (0.85 + srng() * 0.4),
          rotY: srng() * Math.PI * 2,
          tiltX: (srng() - 0.5) * 0.25,
          tiltZ: (srng() - 0.5) * 0.25,
          color: new THREE.Color(0xffffff).offsetHSL(
            0.0,
            (srng() - 0.5) * 0.04,
            onRiverMargin && h < 0.35 ? -0.14 : (srng() - 0.5) * 0.1
          )
        };
        if (srng() < 0.5) out.rockA.push(item);
        else out.rockB.push(item);
      }

      // 3. Arbustos nas margens do rio, bordas de bosques e encostas suaves
      const shrubAttempts = 3600;
      for (let i = 0; i < shrubAttempts; i++) {
        const x = (srng() * 2 - 1) * halfBound;
        const z = (srng() * 2 - 1) * halfBound;
        const rA = srng();
        const h = world.getTerrainHeight(x, z);
        if (h < world.WATER_LEVEL + 0.25 || h > 36.0) continue;
        const slope = world.getTerrainSlope(x, z);
        if (slope > 0.16) continue;
        const info = world.getTerrainInfo(x, z);
        if (info.riverDist < 16.5) continue;

        const nearBank = info.riverDist < 38.0 && h < 2.8;
        const onSlope = slope > 0.04 && h > 3.0;
        const patch = forestNoise.fbm(x * 0.016 + 12.0, z * 0.016 - 6.0, 2) * 0.5 + 0.5;
        if (!nearBank && !onSlope && patch < 0.53) continue;
        if (rA > (nearBank ? 0.46 : 0.34)) continue;

        const s = 0.65 + srng() * 0.78;
        out.shrub.push({
          x,
          y: h - 0.05,
          z,
          sx: s * (0.9 + srng() * 0.25),
          sy: s * (0.8 + srng() * 0.3),
          sz: s * (0.9 + srng() * 0.25),
          rotY: srng() * Math.PI * 2,
          tiltX: (srng() - 0.5) * 0.08,
          tiltZ: (srng() - 0.5) * 0.08,
          color: new THREE.Color(0xffffff).offsetHSL((srng() - 0.5) * 0.04, 0, (srng() - 0.5) * 0.08)
        });
      }
      return out;
    }

    /* ----------------------------------------------------------------------
       Montagem Otimizada em InstancedMeshes com Capacidade Extra para Paisagismo
       ---------------------------------------------------------------------- */
    let instancedBuckets = [];
    let perfMode = false;
    const zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
    const whiteColor = new THREE.Color(0xffffff);
    const sharedDummy = new THREE.Object3D();

    function applyPerfLodToBucket(bucket) {
      let dirty = false;
      bucket.mesh.castShadow = !perfMode && bucket.defaultCastShadow;
      for (let i = 0; i < bucket.initialCount; i++) {
        const item = bucket.list[i];
        if (!item || item.removed) continue;
        if (perfMode && (i & 1) === 1) {
          bucket.mesh.setMatrixAt(i, zeroMatrix);
          dirty = true;
        } else {
          writeInstanceMatrix(bucket, i, item);
          dirty = true;
        }
      }
      bucket.mesh.count = bucket.list.length;
      if (dirty) bucket.mesh.instanceMatrix.needsUpdate = true;
    }

    function setPerformanceMode(enabled) {
      const next = Boolean(enabled);
      if (perfMode === next) return;
      perfMode = next;
      for (const bucket of instancedBuckets) {
        applyPerfLodToBucket(bucket);
      }
    }

    function buildInstanced(geometry, material, list, name, castShadow = true, extraRadius = 0.8, kind = 'tree', extraCapacity = 480) {
      const capacity = Math.max(list.length + extraCapacity, extraCapacity);
      const mesh = new THREE.InstancedMesh(geometry, material, capacity);
      mesh.name = name;
      mesh.castShadow = !perfMode && castShadow;
      mesh.receiveShadow = true;
      mesh.count = list.length;

      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        t.removed = false;
        if (perfMode && (i & 1) === 1) {
          mesh.setMatrixAt(i, zeroMatrix);
        } else {
          sharedDummy.position.set(t.x, t.y, t.z);
          sharedDummy.rotation.set(t.tiltX, t.rotY, t.tiltZ);
          sharedDummy.scale.set(t.sx, t.sy, t.sz);
          sharedDummy.updateMatrix();
          mesh.setMatrixAt(i, sharedDummy.matrix);
        }
        mesh.setColorAt(i, t.color);
      }

      // Inicializa slots livres para plantio dinâmico sem novos draw calls
      for (let i = list.length; i < capacity; i++) {
        mesh.setMatrixAt(i, zeroMatrix);
        mesh.setColorAt(i, whiteColor);
      }

      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      assetsGroup.add(mesh);

      const bucket = {
        mesh,
        list,
        extraRadius,
        kind,
        capacity,
        initialCount: list.length,
        defaultCastShadow: castShadow
      };
      instancedBuckets.push(bucket);
      return bucket;
    }

    let spruceBucket = null;
    let pineBucket = null;
    let broadleafBucket = null;
    let rockABucket = null;
    let rockBBucket = null;
    let shrubBucket = null;
    let treeBuckets = [];
    let natureBuckets = [];
    const counts = { trees: 0, rocks: 0, shrubs: 0 };

    // (Re)popula toda a natureza do mapa a partir da seed atual do mundo
    function populateFromSeed() {
      for (const b of instancedBuckets) {
        assetsGroup.remove(b.mesh);
        if (b.mesh.dispose) b.mesh.dispose(); // libera buffers de instância (geometria compartilhada é mantida)
      }
      instancedBuckets = [];

      const seedHash = world.getSeedHash ? world.getSeedHash() : 104729;
      const lists = scatterNatureForSeed(seedHash);

      spruceBucket = buildInstanced(sharedGeometries.spruce, foliageMat, lists.spruce, 'SpruceTrees', true, 1.3, 'tree', 520);
      pineBucket = buildInstanced(sharedGeometries.pine, foliageMat, lists.pine, 'TallPineTrees', true, 1.2, 'tree', 520);
      broadleafBucket = buildInstanced(sharedGeometries.broadleaf, foliageMat, lists.broadleaf, 'BroadleafTrees', true, 1.4, 'tree', 520);
      rockABucket = buildInstanced(sharedGeometries.rockA, rockMat, lists.rockA, 'RiverRocksA', true, 0.9, 'rock', 420);
      rockBBucket = buildInstanced(sharedGeometries.rockB, rockMat, lists.rockB, 'RiverRocksB', true, 0.9, 'rock', 420);
      shrubBucket = buildInstanced(sharedGeometries.shrub, shrubMat, lists.shrub, 'Shrubs', false, 0.7, 'shrub', 520);

      treeBuckets = [spruceBucket, pineBucket, broadleafBucket];
      natureBuckets = [rockABucket, rockBBucket, shrubBucket];

      counts.trees = lists.spruce.length + lists.pine.length + lists.broadleaf.length;
      counts.rocks = lists.rockA.length + lists.rockB.length;
      counts.shrubs = lists.shrub.length;
      return { ...counts };
    }

    populateFromSeed();

    function writeInstanceMatrix(bucket, idx, t) {
      sharedDummy.position.set(t.x, t.y, t.z);
      sharedDummy.rotation.set(t.tiltX, t.rotY, t.tiltZ);
      sharedDummy.scale.set(t.sx, t.sy, t.sz);
      sharedDummy.updateMatrix();
      bucket.mesh.setMatrixAt(idx, sharedDummy.matrix);
      if (t.color) bucket.mesh.setColorAt(idx, t.color);
    }

    function addInstanceToBucket(bucket, item) {
      let slot = -1;
      // Reaproveita primeiro slots livres após initialCount, depois qualquer slot removido
      for (let i = bucket.initialCount; i < bucket.list.length; i++) {
        if (bucket.list[i].removed) {
          slot = i;
          break;
        }
      }
      if (slot === -1) {
        if (bucket.list.length < bucket.capacity) {
          slot = bucket.list.length;
          bucket.list.push(item);
        } else {
          for (let i = 0; i < bucket.list.length; i++) {
            if (bucket.list[i].removed) {
              slot = i;
              break;
            }
          }
        }
      }
      if (slot === -1) return false;

      item.removed = false;
      bucket.list[slot] = item;
      bucket.mesh.count = bucket.list.length;
      writeInstanceMatrix(bucket, slot, item);
      bucket.mesh.instanceMatrix.needsUpdate = true;
      if (bucket.mesh.instanceColor) bucket.mesh.instanceColor.needsUpdate = true;
      return true;
    }

    function hasActivePropNear(buckets, x, z, minDist) {
      const rSq = minDist * minDist;
      for (const bucket of buckets) {
        for (let i = 0; i < bucket.list.length; i++) {
          const item = bucket.list[i];
          if (item.removed) continue;
          const dx = item.x - x;
          const dz = item.z - z;
          if (dx * dx + dz * dz < rSq) return true;
        }
      }
      return false;
    }

    // Pincel de Árvores (Paisagismo): planta espécies variadas low-poly dentro do raio
    function plantTreesAt(cx, cz, radius, isBlockedFn) {
      const attempts = Math.max(4, Math.min(18, Math.round(radius * 0.72)));
      let planted = 0;
      const limit = world.WORLD_SIZE * 0.485;

      for (let a = 0; a < attempts; a++) {
        const ang = Math.random() * Math.PI * 2;
        const dist = Math.sqrt(Math.random()) * Math.max(radius - 0.8, 1.0);
        const x = cx + Math.cos(ang) * dist;
        const z = cz + Math.sin(ang) * dist;
        if (Math.abs(x) > limit || Math.abs(z) > limit) continue;

        const h = world.getTerrainHeight(x, z);
        if (h < world.WATER_LEVEL + 0.45) continue;
        if (world.getTerrainSlope(x, z) > 0.48) continue;
        if (isBlockedFn && isBlockedFn(x, z)) continue;
        if (hasActivePropNear(treeBuckets, x, z, 3.2)) continue;

        const scale = 0.76 + Math.random() * 0.58;
        const item = {
          x,
          y: h - 0.08,
          z,
          sx: scale,
          sy: scale * (0.9 + Math.random() * 0.24),
          sz: scale,
          rotY: Math.random() * Math.PI * 2,
          tiltX: (Math.random() - 0.5) * 0.06,
          tiltZ: (Math.random() - 0.5) * 0.06,
          color: new THREE.Color(0xffffff).offsetHSL(
            (Math.random() - 0.5) * 0.04,
            (Math.random() - 0.5) * 0.07,
            (Math.random() - 0.5) * 0.08
          ),
          planted: true
        };

        const r = Math.random();
        const bucket = r < 0.36 ? broadleafBucket : r < 0.68 ? spruceBucket : pineBucket;
        if (addInstanceToBucket(bucket, item)) {
          planted++;
        }
      }
      return planted;
    }

    // Pincel de Pedras e Arbustos (Paisagismo)
    function plantRocksShrubsAt(cx, cz, radius, isBlockedFn) {
      const attempts = Math.max(5, Math.min(20, Math.round(radius * 0.85)));
      let planted = 0;
      const limit = world.WORLD_SIZE * 0.485;

      for (let a = 0; a < attempts; a++) {
        const ang = Math.random() * Math.PI * 2;
        const dist = Math.sqrt(Math.random()) * Math.max(radius - 0.5, 1.0);
        const x = cx + Math.cos(ang) * dist;
        const z = cz + Math.sin(ang) * dist;
        if (Math.abs(x) > limit || Math.abs(z) > limit) continue;

        const h = world.getTerrainHeight(x, z);
        if (isBlockedFn && isBlockedFn(x, z)) continue;
        if (hasActivePropNear(natureBuckets, x, z, 1.9)) continue;

        const isRock = Math.random() < 0.48;
        if (isRock) {
          if (h < world.WATER_LEVEL - 0.35) continue;
          const baseScale = 0.42 + Math.pow(Math.random(), 1.5) * 1.15;
          const item = {
            x,
            y: h - 0.08,
            z,
            sx: baseScale * (0.85 + Math.random() * 0.4),
            sy: baseScale * (0.62 + Math.random() * 0.38),
            sz: baseScale * (0.85 + Math.random() * 0.4),
            rotY: Math.random() * Math.PI * 2,
            tiltX: (Math.random() - 0.5) * 0.24,
            tiltZ: (Math.random() - 0.5) * 0.24,
            color: new THREE.Color(0xffffff).offsetHSL(
              0.0,
              (Math.random() - 0.5) * 0.04,
              h < 0.35 ? -0.14 : (Math.random() - 0.5) * 0.1
            ),
            planted: true
          };
          const bucket = Math.random() < 0.5 ? rockABucket : rockBBucket;
          if (addInstanceToBucket(bucket, item)) planted++;
        } else {
          if (h < world.WATER_LEVEL + 0.22) continue;
          if (world.getTerrainSlope(x, z) > 0.45) continue;
          const s = 0.68 + Math.random() * 0.8;
          const item = {
            x,
            y: h - 0.05,
            z,
            sx: s * (0.9 + Math.random() * 0.25),
            sy: s * (0.8 + Math.random() * 0.3),
            sz: s * (0.9 + Math.random() * 0.25),
            rotY: Math.random() * Math.PI * 2,
            tiltX: (Math.random() - 0.5) * 0.08,
            tiltZ: (Math.random() - 0.5) * 0.08,
            color: new THREE.Color(0xffffff).offsetHSL(
              (Math.random() - 0.5) * 0.04,
              0,
              (Math.random() - 0.5) * 0.08
            ),
            planted: true
          };
          if (addInstanceToBucket(shrubBucket, item)) planted++;
        }
      }
      return planted;
    }

    // Atualiza altura de árvores/pedras/arbustos quando o terreno é editado por Terraforming
    function updateHeightsInRegion(minX, maxX, minZ, maxZ) {
      let anyChanged = false;
      for (const bucket of instancedBuckets) {
        let bucketChanged = false;
        const yOffset = bucket.kind === 'shrub' ? 0.05 : 0.08;
        const submergeLimit = bucket.kind === 'rock' ? world.WATER_LEVEL - 1.2 : world.WATER_LEVEL + 0.25;

        for (let i = 0; i < bucket.list.length; i++) {
          const item = bucket.list[i];
          if (item.removed) continue;
          if (item.x < minX || item.x > maxX || item.z < minZ || item.z > maxZ) continue;

          const h = world.getTerrainHeight(item.x, item.z);
          if (h < submergeLimit) {
            item.removed = true;
            bucket.mesh.setMatrixAt(i, zeroMatrix);
            bucketChanged = true;
            anyChanged = true;
          } else {
            item.y = h - yOffset;
            writeInstanceMatrix(bucket, i, item);
            bucketChanged = true;
            anyChanged = true;
          }
        }
        if (bucketChanged) {
          bucket.mesh.instanceMatrix.needsUpdate = true;
        }
      }
      return anyChanged;
    }

    // Permite que a ferramenta Demolir remova árvores, pedras ou arbustos individualmente
    function removeNearestProp(wx, wz, maxDist = 4.2) {
      let bestBucket = null;
      let bestIdx = -1;
      let bestDistSq = maxDist * maxDist;

      for (const bucket of instancedBuckets) {
        for (let i = 0; i < bucket.list.length; i++) {
          const item = bucket.list[i];
          if (item.removed) continue;
          const dx = item.x - wx;
          const dz = item.z - wz;
          const dSq = dx * dx + dz * dz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestBucket = bucket;
            bestIdx = i;
          }
        }
      }

      if (!bestBucket || bestIdx === -1) return { removed: false };

      const target = bestBucket.list[bestIdx];
      target.removed = true;
      bestBucket.mesh.setMatrixAt(bestIdx, zeroMatrix);
      bestBucket.mesh.instanceMatrix.needsUpdate = true;
      return { removed: true, kind: bestBucket.kind, x: target.x, z: target.z };
    }

    // Distância quadrática de um ponto 2D (px, pz) ao segmento (ax, az) -> (bx, bz)
    function distToSegmentSq(px, pz, ax, az, bx, bz) {
      const vx = bx - ax;
      const vz = bz - az;
      const wx = px - ax;
      const wz = pz - az;
      const lenSq = vx * vx + vz * vz;
      let t = lenSq > 0.0001 ? (wx * vx + wz * vz) / lenSq : 0.0;
      t = t < 0.0 ? 0.0 : t > 1.0 ? 1.0 : t;
      const cx = ax + t * vx - px;
      const cz = az + t * vz - pz;
      return cx * cx + cz * cz;
    }

    // Oculta árvores/rochas/arbustos dentro da faixa de uma nova estrada (custo zero de geometria!)
    function clearAlongSegment(ax, az, bx, bz, halfWidth) {
      let anyRemoved = false;
      const minX = Math.min(ax, bx) - halfWidth - 3.0;
      const maxX = Math.max(ax, bx) + halfWidth + 3.0;
      const minZ = Math.min(az, bz) - halfWidth - 3.0;
      const maxZ = Math.max(az, bz) + halfWidth + 3.0;

      for (const bucket of instancedBuckets) {
        let bucketChanged = false;
        const rLimit = halfWidth + bucket.extraRadius;
        const rLimitSq = rLimit * rLimit;

        for (let i = 0; i < bucket.list.length; i++) {
          const item = bucket.list[i];
          if (item.removed) continue;
          if (item.x < minX || item.x > maxX || item.z < minZ || item.z > maxZ) continue;

          if (distToSegmentSq(item.x, item.z, ax, az, bx, bz) <= rLimitSq) {
            item.removed = true;
            bucket.mesh.setMatrixAt(i, zeroMatrix);
            bucketChanged = true;
            anyRemoved = true;
          }
        }
        if (bucketChanged) {
          bucket.mesh.instanceMatrix.needsUpdate = true;
        }
      }
      return anyRemoved;
    }

    function clearInRadius(cx, cz, radius) {
      let removedCount = 0;
      for (const bucket of instancedBuckets) {
        let bucketChanged = false;
        const rSq = (radius + bucket.extraRadius * 0.5) * (radius + bucket.extraRadius * 0.5);
        for (let i = 0; i < bucket.list.length; i++) {
          const item = bucket.list[i];
          if (item.removed) continue;
          const dx = item.x - cx;
          const dz = item.z - cz;
          if (dx * dx + dz * dz <= rSq) {
            item.removed = true;
            bucket.mesh.setMatrixAt(i, zeroMatrix);
            bucketChanged = true;
            removedCount++;
          }
        }
        if (bucketChanged) {
          bucket.mesh.instanceMatrix.needsUpdate = true;
        }
      }
      return removedCount;
    }

    function restoreAll() {
      for (const bucket of instancedBuckets) {
        let changed = false;
        const yOffset = bucket.kind === 'shrub' ? 0.05 : 0.08;
        for (let i = 0; i < bucket.list.length; i++) {
          const t = bucket.list[i];
          if (i >= bucket.initialCount || t.planted) {
            if (!t.removed) {
              t.removed = true;
              bucket.mesh.setMatrixAt(i, zeroMatrix);
              changed = true;
            }
            continue;
          }
          t.removed = false;
          t.y = world.getTerrainHeight(t.x, t.z) - yOffset;
          writeInstanceMatrix(bucket, i, t);
          changed = true;
        }
        if (changed) bucket.mesh.instanceMatrix.needsUpdate = true;
      }
    }

    function exportNatureDelta() {
      const removed = [];
      const planted = [];
      const r2 = (n) => Math.round(n * 100) / 100;

      for (let bIdx = 0; bIdx < instancedBuckets.length; bIdx++) {
        const bucket = instancedBuckets[bIdx];
        const remIds = [];
        for (let i = 0; i < bucket.initialCount; i++) {
          if (bucket.list[i] && bucket.list[i].removed) {
            remIds.push(i);
          }
        }
        if (remIds.length > 0) {
          removed.push([bIdx, ...remIds]);
        }
        for (let i = 0; i < bucket.list.length; i++) {
          const t = bucket.list[i];
          if (t && t.planted && !t.removed) {
            planted.push([bIdx, r2(t.x), r2(t.z), r2(t.sx), r2(t.sy), r2(t.sz), r2(t.rotY)]);
          }
        }
      }
      return { removed, planted };
    }

    function applyNatureDelta(delta) {
      if (!delta) return;
      if (Array.isArray(delta.removed)) {
        for (const entry of delta.removed) {
          if (!Array.isArray(entry) || entry.length < 2) continue;
          const bucket = instancedBuckets[entry[0]];
          if (!bucket) continue;
          let changed = false;
          for (let k = 1; k < entry.length; k++) {
            const idx = entry[k];
            if (idx >= 0 && idx < bucket.list.length && !bucket.list[idx].removed) {
              bucket.list[idx].removed = true;
              bucket.mesh.setMatrixAt(idx, zeroMatrix);
              changed = true;
            }
          }
          if (changed) bucket.mesh.instanceMatrix.needsUpdate = true;
        }
      }
      if (Array.isArray(delta.planted)) {
        for (const p of delta.planted) {
          if (!Array.isArray(p) || p.length < 7) continue;
          const bucket = instancedBuckets[p[0]];
          if (!bucket) continue;
          const x = p[1];
          const z = p[2];
          const h = world.getTerrainHeight(x, z);
          const yOffset = bucket.kind === 'shrub' ? 0.05 : 0.08;
          addInstanceToBucket(bucket, {
            x,
            y: h - yOffset,
            z,
            sx: p[3],
            sy: p[4],
            sz: p[5],
            rotY: p[6],
            tiltX: 0,
            tiltZ: 0,
            color: new THREE.Color(0xffffff),
            planted: true
          });
        }
      }
    }

    return {
      assetsGroup,
      clearAlongSegment,
      clearInRadius,
      restoreAll,
      plantTreesAt,
      plantRocksShrubsAt,
      updateHeightsInRegion,
      removeNearestProp,
      exportNatureDelta,
      applyNatureDelta,
      setPerformanceMode,
      regenerate: populateFromSeed,
      counts
    };
  }

  window.MiniSkylines.Assets = {
    createProceduralAssets
  };
})();
