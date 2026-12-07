/* ==========================================================================
   MiniSkylines — Sistema de Zoneamento RCI Encaixado nas Estradas
   - Gera lotes 7m×7m alinhados às calçadas de estradas urbanas (sem pontes/rodovias)
   - Pintura R (verde), C (azul), I (amarelo) e Deszonear
   - Surgimento e evolução automática (Nível 1 -> 2 -> 3) por demanda RCI e velocidade
   ========================================================================== */
(function () {
  window.MiniSkylines = window.MiniSkylines || {};

  const LOT_SIZE = 7.0;
  const LOT_STEP = 7.28;
  const MAX_LOTS = 900;

  const ZONE_COLORS = {
    empty: 0xd8e8f5,
    res: 0x22c55e,
    com: 0x38bdf8,
    ind: 0xeab308
  };

  const BUILDING_STATS = {
    res: [
      { pop: 8, jobs: 0, taxPerMin: 22, powerUse: 2, waterUse: 2 },
      { pop: 24, jobs: 0, taxPerMin: 56, powerUse: 4, waterUse: 4 },
      { pop: 58, jobs: 0, taxPerMin: 128, powerUse: 7, waterUse: 7 }
    ],
    com: [
      { pop: 0, jobs: 10, taxPerMin: 32, powerUse: 3, waterUse: 2 },
      { pop: 0, jobs: 30, taxPerMin: 82, powerUse: 5, waterUse: 4 },
      { pop: 0, jobs: 76, taxPerMin: 184, powerUse: 9, waterUse: 7 }
    ],
    ind: [
      { pop: 0, jobs: 12, taxPerMin: 36, powerUse: 4, waterUse: 3 },
      { pop: 0, jobs: 32, taxPerMin: 92, powerUse: 7, waterUse: 5 },
      { pop: 0, jobs: 68, taxPerMin: 196, powerUse: 11, waterUse: 8 }
    ]
  };

  function createZoningSystem(THREE, renderer, world, assets, roadSystem, onShadowDirty, servicesSystem = null) {
    const { clamp, lerp } = window.MiniSkylines.Noise;
    const buildingGen = window.MiniSkylines.Buildings.createBuildingGenerator(THREE, renderer);

    const zoningGroup = new THREE.Group();
    zoningGroup.name = 'ZoningAndBuildings';

    const buildingsGroup = new THREE.Group();
    buildingsGroup.name = 'ProceduralBuildings';
    zoningGroup.add(buildingsGroup);

    // Malhas estáticas globais: agrupa TODOS os prédios assentados em apenas 4 draw calls!
    const STATIC_KEYS = ['wall', 'metal', 'glass', 'shopGlass'];
    const staticBatchMeshes = {};
    let staticBatchDirty = false;
    if (buildingGen.materials) {
      for (const key of STATIC_KEYS) {
        const m = new THREE.Mesh(new THREE.BufferGeometry(), buildingGen.materials[key]);
        m.name = 'BatchedBuildings_' + key;
        m.castShadow = key === 'wall' || key === 'metal';
        m.receiveShadow = true;
        m.frustumCulled = false;
        m.visible = false;
        buildingsGroup.add(m);
        staticBatchMeshes[key] = m;
      }
    }

    function flushStaticBuildingBatches() {
      if (!staticBatchDirty || !buildingGen.materials) return;
      staticBatchDirty = false;

      const counts = { wall: 0, metal: 0, glass: 0, shopGlass: 0 };
      for (const lot of lots) {
        if (!lot.buildingMesh || !lot.isBatched) continue;
        const children = lot.buildingMesh.children;
        for (let c = 0; c < children.length; c++) {
          const ch = children[c];
          const k = ch.userData && ch.userData.matKey;
          if (k && ch.geometry && ch.geometry.attributes && ch.geometry.attributes.position) {
            counts[k] += ch.geometry.attributes.position.count;
          }
        }
      }

      const buffers = {};
      for (const key of STATIC_KEYS) {
        const n = counts[key];
        const needsCol = key === 'wall' || key === 'metal';
        if (n > 0) {
          buffers[key] = {
            pos: new Float32Array(n * 3),
            norm: new Float32Array(n * 3),
            uv: new Float32Array(n * 2),
            col: needsCol ? new Float32Array(n * 3) : null,
            off: 0
          };
        }
      }

      for (const lot of lots) {
        if (!lot.buildingMesh || !lot.isBatched) continue;
        const lx = lot.x;
        const ly = lot.y;
        const lz = lot.z;
        const cosY = Math.cos(lot.yaw);
        const sinY = Math.sin(lot.yaw);

        const children = lot.buildingMesh.children;
        for (let c = 0; c < children.length; c++) {
          const ch = children[c];
          const k = ch.userData && ch.userData.matKey;
          const b = k ? buffers[k] : null;
          if (!b || !ch.geometry || !ch.geometry.attributes || !ch.geometry.attributes.position) continue;

          const pAttr = ch.geometry.attributes.position.array;
          const nAttr = ch.geometry.attributes.normal.array;
          const uvAttr = ch.geometry.attributes.uv ? ch.geometry.attributes.uv.array : null;
          const cAttr = b.col && ch.geometry.attributes.color ? ch.geometry.attributes.color.array : null;
          const vCount = ch.geometry.attributes.position.count;

          let o3 = b.off * 3;
          let o2 = b.off * 2;
          for (let i = 0; i < vCount; i++) {
            const i3 = i * 3;
            const px = pAttr[i3];
            const py = pAttr[i3 + 1];
            const pz = pAttr[i3 + 2];
            b.pos[o3] = lx + px * cosY + pz * sinY;
            b.pos[o3 + 1] = ly + py;
            b.pos[o3 + 2] = lz - px * sinY + pz * cosY;

            const nx = nAttr[i3];
            const ny = nAttr[i3 + 1];
            const nz = nAttr[i3 + 2];
            b.norm[o3] = nx * cosY + nz * sinY;
            b.norm[o3 + 1] = ny;
            b.norm[o3 + 2] = -nx * sinY + nz * cosY;

            if (b.col) {
              if (cAttr) {
                b.col[o3] = cAttr[i3];
                b.col[o3 + 1] = cAttr[i3 + 1];
                b.col[o3 + 2] = cAttr[i3 + 2];
              } else {
                b.col[o3] = 1;
                b.col[o3 + 1] = 1;
                b.col[o3 + 2] = 1;
              }
            }
            if (uvAttr) {
              const i2 = i * 2;
              b.uv[o2] = uvAttr[i2];
              b.uv[o2 + 1] = uvAttr[i2 + 1];
            }
            o3 += 3;
            o2 += 2;
          }
          b.off += vCount;
        }
      }

      for (const key of STATIC_KEYS) {
        const mesh = staticBatchMeshes[key];
        if (!mesh) continue;
        const oldGeo = mesh.geometry;
        const b = buffers[key];
        if (b && b.off > 0) {
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.BufferAttribute(b.pos, 3));
          g.setAttribute('normal', new THREE.BufferAttribute(b.norm, 3));
          g.setAttribute('uv', new THREE.BufferAttribute(b.uv, 2));
          if (b.col) g.setAttribute('color', new THREE.BufferAttribute(b.col, 3));
          g.computeBoundingSphere();
          mesh.geometry = g;
          mesh.visible = true;
        } else {
          mesh.geometry = new THREE.BufferGeometry();
          mesh.visible = false;
        }
        if (oldGeo && oldGeo.dispose) oldGeo.dispose();
      }
    }

    const alertsGroup = new THREE.Group();
    alertsGroup.name = 'UtilityAlerts';
    zoningGroup.add(alertsGroup);

    // Texturas procedurais via Canvas para os ícones flutuantes discretos (Sem Energia / Sem Água / Ambos)
    function createAlertMaterial(mode) {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 64;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, 128, 64);

      const pillW = mode === 'both' ? 112 : 64;
      const pillX = (128 - pillW) * 0.5;
      ctx.fillStyle = 'rgba(13, 19, 28, 0.86)';
      ctx.strokeStyle = mode === 'power' ? '#facc15' : mode === 'water' ? '#38bdf8' : '#f97316';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(pillX, 8, pillW, 48, 24) : ctx.rect(pillX, 8, pillW, 48);
      ctx.fill();
      ctx.stroke();

      function drawBolt(cx, cy) {
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.moveTo(cx + 3, cy - 15);
        ctx.lineTo(cx - 10, cy + 2);
        ctx.lineTo(cx - 1, cy + 2);
        ctx.lineTo(cx - 4, cy + 16);
        ctx.lineTo(cx + 10, cy - 2);
        ctx.lineTo(cx + 1, cy - 2);
        ctx.closePath();
        ctx.fill();
      }

      function drawDrop(cx, cy) {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(cx, cy - 15);
        ctx.quadraticCurveTo(cx + 12, cy + 2, cx, cy + 15);
        ctx.quadraticCurveTo(cx - 12, cy + 2, cx, cy - 15);
        ctx.closePath();
        ctx.fill();
      }

      if (mode === 'power') {
        drawBolt(64, 32);
      } else if (mode === 'water') {
        drawDrop(64, 32);
      } else {
        drawBolt(42, 32);
        drawDrop(86, 32);
      }

      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        depthTest: true,
        depthWrite: false
      });
    }

    const alertMaterials = {
      power: createAlertMaterial('power'),
      water: createAlertMaterial('water'),
      both: createAlertMaterial('both')
    };

    /* ----------------------------------------------------------------------
       1. Textura Procedural dos Lotes de Zoneamento (Borda + Faixa Frontal)
       ---------------------------------------------------------------------- */
    function createLotOverlayTexture() {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d');

      ctx.clearRect(0, 0, 128, 128);
      // Preenchimento translúcido suave
      ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.fillRect(6, 6, 116, 116);

      // Grade interna sutil (2x2 sub-quadrantes estilo CS2)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(64, 8);
      ctx.lineTo(64, 120);
      ctx.moveTo(8, 64);
      ctx.lineTo(120, 64);
      ctx.stroke();

      // Borda externa nítida do lote
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.lineWidth = 6;
      ctx.strokeRect(5, 5, 118, 118);

      // Barra mais intensa no lado voltado para a rua (+Z = parte inferior do canvas)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.fillRect(8, 114, 112, 8);

      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    }

    const lotPlaneGeo = new THREE.PlaneGeometry(LOT_SIZE - 0.22, LOT_SIZE - 0.22);
    lotPlaneGeo.rotateX(-Math.PI / 2);

    const lotOverlayMat = new THREE.MeshBasicMaterial({
      map: createLotOverlayTexture(),
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3
    });

    const lotOverlayMesh = new THREE.InstancedMesh(lotPlaneGeo, lotOverlayMat, MAX_LOTS);
    lotOverlayMesh.name = 'ZoningLotOverlay';
    lotOverlayMesh.frustumCulled = false;
    lotOverlayMesh.renderOrder = 3;
    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    const defaultCol = new THREE.Color(0xffffff);
    for (let i = 0; i < MAX_LOTS; i++) {
      lotOverlayMesh.setMatrixAt(i, zeroMat);
      lotOverlayMesh.setColorAt(i, defaultCol);
    }
    lotOverlayMesh.instanceMatrix.needsUpdate = true;
    if (lotOverlayMesh.instanceColor) lotOverlayMesh.instanceColor.needsUpdate = true;
    zoningGroup.add(lotOverlayMesh);

    // Realce laranja de demolição sobre edifício selecionado
    const demolishBoxGeo = new THREE.BoxGeometry(LOT_SIZE + 0.1, 1.0, LOT_SIZE + 0.1);
    demolishBoxGeo.translate(0, 0.5, 0);
    const demolishBuildingMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    });
    const demolishBuildingHighlight = new THREE.Mesh(demolishBoxGeo, demolishBuildingMat);
    demolishBuildingHighlight.visible = false;
    demolishBuildingHighlight.renderOrder = 5;
    zoningGroup.add(demolishBuildingHighlight);

    /* ----------------------------------------------------------------------
       2. Geração e Sincronização dos Lotes Encaixados nas Estradas
       ---------------------------------------------------------------------- */
    let builtRoadVersion = -1;
    let zoningModeActive = false;
    let lots = [];
    let nextSeedCounter = 101;
    const animatingBuildings = [];

    function distPointToSeg2D(px, pz, ax, az, bx, bz) {
      const vx = bx - ax;
      const vz = bz - az;
      const lenSq = vx * vx + vz * vz;
      if (lenSq < 0.001) return Math.hypot(px - ax, pz - az);
      const t = clamp(((px - ax) * vx + (pz - az) * vz) / lenSq, 0, 1);
      return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
    }

    function computeLotFootprintElevation(cx, cz, yaw) {
      const half = LOT_SIZE * 0.46;
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      const offsets = [
        [0, 0],
        [-half, -half],
        [half, -half],
        [-half, half],
        [half, half]
      ];
      let minH = Infinity;
      let maxH = -Infinity;
      let centerH = 0;

      for (let i = 0; i < offsets.length; i++) {
        const lx = offsets[i][0];
        const lz = offsets[i][1];
        const wx = cx + lx * cos + lz * sin;
        const wz = cz - lx * sin + lz * cos;
        const h = world.getTerrainHeight(wx, wz);
        if (i === 0) centerH = h;
        if (h < minH) minH = h;
        if (h > maxH) maxH = h;
      }

      return { centerH, minH, maxH };
    }

    function syncLotsWithRoads() {
      const oldLots = lots;
      const matchedOld = new Set();
      const newLots = [];

      const allSegs = Array.from(roadSystem.segments.values());

      for (const seg of allSegs) {
        const spec = roadSystem.getSegmentSpec(seg);
        // Rodovias expressas não têm zoneamento lateral!
        if (spec.isHighway) continue;

        const dStart = (seg.trimStart || 0) + 1.8;
        const dEnd = seg.profile.totalLen - (seg.trimEnd || 0) - 1.8;
        const usableLen = dEnd - dStart;
        if (usableLen < LOT_SIZE * 0.85) continue;

        const count = Math.floor(usableLen / LOT_STEP);
        const startOffset = dStart + (usableLen - count * LOT_STEP) * 0.5 + LOT_STEP * 0.5;
        const roadTotalHW = spec.roadHalfW + spec.sidewalkW;
        const centerLat = roadTotalHW + LOT_SIZE * 0.5 + 0.14;

        for (let slot = 0; slot < count; slot++) {
          const d = startOffset + slot * LOT_STEP;
          const f = roadSystem.sampleFrameAlongSegment(seg, d);
          const fA = roadSystem.sampleFrameAlongSegment(seg, Math.max(0, d - LOT_SIZE * 0.45));
          const fB = roadSystem.sampleFrameAlongSegment(seg, Math.min(seg.profile.totalLen, d + LOT_SIZE * 0.45));

          // Não cria lotes ao lado de pontes!
          if (f.isBridge || fA.isBridge || fB.isBridge) continue;

          for (const side of [-1, 1]) {
            const cx = f.x + f.rightX * (side * centerLat);
            const cz = f.z + f.rightZ * (side * centerLat);

            // Direção do lote olhando para a rua (+Z local do edifício)
            const toRoadX = -f.rightX * side;
            const toRoadZ = -f.rightZ * side;
            const yaw = Math.atan2(toRoadX, toRoadZ);

            // Checa se terreno do lote está seco e dentro da tolerância de encosta (prédios têm fundação profunda!)
            const elev = computeLotFootprintElevation(cx, cz, yaw);
            if (elev.minH < world.WATER_LEVEL + 0.25) continue;
            if (elev.maxH - elev.minH > 3.85) continue;

            // Checa sobreposição com outras estradas (ex: em cruzamentos ou vias paralelas próximas)
            let hitsOtherRoad = false;
            for (const otherSeg of allSegs) {
              if (otherSeg.id === seg.id) continue;
              const oSpec = roadSystem.getSegmentSpec(otherSeg);
              const minClear = oSpec.roadHalfW + oSpec.sidewalkW + LOT_SIZE * 0.46;
              const dist = distPointToSeg2D(
                cx,
                cz,
                otherSeg.startNode.x,
                otherSeg.startNode.z,
                otherSeg.endNode.x,
                otherSeg.endNode.z
              );
              if (dist < minClear) {
                hitsOtherRoad = true;
                break;
              }
            }
            if (hitsOtherRoad) continue;

            // Checa sobreposição com outro lote já aceito
            let overlapsLot = false;
            for (const existing of newLots) {
              if (Math.hypot(existing.x - cx, existing.z - cz) < LOT_SIZE * 0.85) {
                overlapsLot = true;
                break;
              }
            }
            if (overlapsLot) continue;

            // Tenta preservar lote/edifício anterior se já existia na mesma posição
            let reused = null;
            for (const old of oldLots) {
              if (matchedOld.has(old)) continue;
              if (Math.hypot(old.x - cx, old.z - cz) < 2.2) {
                reused = old;
                matchedOld.add(old);
                break;
              }
            }

            const padY = Math.max(elev.maxH - 0.06, f.y - 0.06);

            if (reused) {
              const moved =
                Math.abs(reused.x - cx) > 0.01 ||
                Math.abs(reused.y - padY) > 0.01 ||
                Math.abs(reused.z - cz) > 0.01 ||
                Math.abs(reused.yaw - yaw) > 0.005;
              reused.segId = seg.id;
              reused.roadType = seg.type;
              reused.x = cx;
              reused.y = padY;
              reused.z = cz;
              reused.yaw = yaw;
              if (reused.buildingMesh) {
                reused.buildingMesh.position.set(cx, padY, cz);
                reused.buildingMesh.rotation.y = yaw;
                if (reused.isBatched && moved) staticBatchDirty = true;
              }
              newLots.push(reused);
            } else {
              newLots.push({
                segId: seg.id,
                roadType: seg.type,
                x: cx,
                y: padY,
                z: cz,
                yaw,
                seed: nextSeedCounter++,
                zone: null,        // null | 'res' | 'com' | 'ind'
                level: 0,          // 0 (vazio) | 1 | 2 | 3
                maturity: 0,
                buildingMesh: null,
                approxHeight: 4.0
              });
            }

            if (newLots.length >= MAX_LOTS) break;
          }
          if (newLots.length >= MAX_LOTS) break;
        }
        if (newLots.length >= MAX_LOTS) break;
      }

      // Descarta edifícios e alertas de lotes cujas estradas foram demolidas!
      let removedAnyBuilding = false;
      for (const old of oldLots) {
        if (!matchedOld.has(old)) {
          if (clearBuildingOnLot(old)) {
            removedAnyBuilding = true;
          }
        }
      }

      lots = newLots;
      if (staticBatchDirty) flushStaticBuildingBatches();
      builtRoadVersion = roadSystem.getVersion();
      refreshLotOverlayMesh();
      if (removedAnyBuilding && onShadowDirty) onShadowDirty();
    }

    const dummy = new THREE.Object3D();
    const tmpColor = new THREE.Color();

    function refreshLotOverlayMesh() {
      let idx = 0;
      for (const lot of lots) {
        if (idx >= MAX_LOTS) break;

        // Quando a aba Zoneamento está aberta, mostra todos os lotes encaixados nas vias.
        // Quando está fechada, mostra discretamente apenas lotes já pintados que ainda aguardam construção!
        const shouldShow = zoningModeActive || (lot.zone !== null && lot.level === 0);
        if (!shouldShow) continue;

        dummy.position.set(lot.x, lot.y + 0.14, lot.z);
        dummy.rotation.set(0, lot.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lotOverlayMesh.setMatrixAt(idx, dummy.matrix);

        const hex = lot.zone ? ZONE_COLORS[lot.zone] : ZONE_COLORS.empty;
        tmpColor.setHex(hex);
        if (!zoningModeActive) tmpColor.multiplyScalar(0.85);
        lotOverlayMesh.setColorAt(idx, tmpColor);
        idx++;
      }

      for (let i = idx; i < MAX_LOTS; i++) {
        lotOverlayMesh.setMatrixAt(i, zeroMat);
      }

      lotOverlayMesh.visible = idx > 0;
      lotOverlayMesh.instanceMatrix.needsUpdate = true;
      if (lotOverlayMesh.instanceColor) lotOverlayMesh.instanceColor.needsUpdate = true;
    }

    function setZoningModeActive(active) {
      if (zoningModeActive === active) return;
      zoningModeActive = active;
      refreshLotOverlayMesh();
    }

    /* ----------------------------------------------------------------------
       3. Pintura de Zonas R/C/I e Demolição de Edifícios
       ---------------------------------------------------------------------- */
    function clearAlertOnLot(lot) {
      if (lot && lot.alertSprite) {
        alertsGroup.remove(lot.alertSprite);
        lot.alertSprite = null;
        lot.alertMode = null;
      }
    }

    function updateAlertOnLot(lot, hasPower, hasWater, timeSec) {
      if (!lot || !lot.buildingMesh || (hasPower && hasWater)) {
        clearAlertOnLot(lot);
        return;
      }
      const mode = !hasPower && !hasWater ? 'both' : !hasPower ? 'power' : 'water';
      if (!lot.alertSprite) {
        const sp = new THREE.Sprite(alertMaterials[mode]);
        sp.scale.set(3.2, 1.6, 1);
        sp.renderOrder = 6;
        alertsGroup.add(sp);
        lot.alertSprite = sp;
        lot.alertMode = mode;
      } else if (lot.alertMode !== mode) {
        lot.alertSprite.material = alertMaterials[mode];
        lot.alertMode = mode;
      }
      const bob = Math.sin(timeSec * 2.8 + lot.seed) * 0.22;
      lot.alertSprite.position.set(lot.x, lot.y + lot.approxHeight + 2.15 + bob, lot.z);
    }

    function clearBuildingOnLot(lot) {
      clearAlertOnLot(lot);
      if (!lot || !lot.buildingMesh) return false;
      if (lot.isBatched) {
        lot.isBatched = false;
        staticBatchDirty = true;
      } else {
        buildingsGroup.remove(lot.buildingMesh);
        for (let i = animatingBuildings.length - 1; i >= 0; i--) {
          if (animatingBuildings[i].mesh === lot.buildingMesh) {
            animatingBuildings.splice(i, 1);
          }
        }
      }
      buildingGen.disposeBuildingMesh(lot.buildingMesh);
      lot.buildingMesh = null;
      lot.level = 0;
      lot.maturity = 0;
      return true;
    }

    function paintAt(wx, wz, zoneType, brushRadius = 6.2) {
      if (roadSystem.getVersion() !== builtRoadVersion) syncLotsWithRoads();

      let changed = 0;
      let shadowsChanged = false;

      for (const lot of lots) {
        if (Math.hypot(lot.x - wx, lot.z - wz) > brushRadius) continue;

        if (zoneType === null) {
          // Deszonear
          if (lot.zone !== null || lot.buildingMesh) {
            lot.zone = null;
            if (clearBuildingOnLot(lot)) shadowsChanged = true;
            changed++;
          }
        } else if (lot.zone !== zoneType) {
          // Trocar ou pintar zona
          if (lot.buildingMesh && lot.zone !== zoneType) {
            if (clearBuildingOnLot(lot)) shadowsChanged = true;
          }
          lot.zone = zoneType;
          lot.maturity = 0;
          changed++;
        }
      }

      if (changed > 0) {
        refreshLotOverlayMesh();
        if (shadowsChanged && onShadowDirty) onShadowDirty();
      }
      return changed;
    }

    function findBuildingLotNear(wx, wz, maxDist = 4.8) {
      let best = null;
      let bestD = maxDist;
      for (const lot of lots) {
        if (!lot.buildingMesh) continue;
        const d = Math.hypot(lot.x - wx, lot.z - wz);
        if (d < bestD) {
          bestD = d;
          best = lot;
        }
      }
      return best;
    }

    function setDemolishBuildingHighlight(lot) {
      if (!lot || !lot.buildingMesh) {
        demolishBuildingHighlight.visible = false;
        return;
      }
      demolishBuildingHighlight.position.set(lot.x, lot.y, lot.z);
      demolishBuildingHighlight.rotation.set(0, lot.yaw, 0);
      demolishBuildingHighlight.scale.set(1, lot.approxHeight + 0.6, 1);
      demolishBuildingHighlight.visible = true;
    }

    function demolishBuildingLot(lot) {
      if (!lot || !lot.buildingMesh) return false;
      clearBuildingOnLot(lot);
      demolishBuildingHighlight.visible = false;
      refreshLotOverlayMesh();
      if (onShadowDirty) onShadowDirty();
      return true;
    }

    function demolishBuildingsInRadius(wx, wz, radius) {
      let count = 0;
      for (const lot of lots) {
        if (Math.hypot(lot.x - wx, lot.z - wz) <= radius) {
          if (lot.buildingMesh) {
            clearBuildingOnLot(lot);
            count++;
          }
          lot.zone = null;
        }
      }
      if (count > 0) {
        refreshLotOverlayMesh();
        if (onShadowDirty) onShadowDirty();
      }
      return count;
    }

    /* ----------------------------------------------------------------------
       4. Construção & Evolução Automática por Demanda RCI + Economia
       ---------------------------------------------------------------------- */
    function spawnOrUpgradeLot(lot, targetLevel, immediate = false) {
      if (lot.buildingMesh) {
        if (lot.isBatched) {
          lot.isBatched = false;
          staticBatchDirty = true;
        } else {
          buildingsGroup.remove(lot.buildingMesh);
          for (let i = animatingBuildings.length - 1; i >= 0; i--) {
            if (animatingBuildings[i].mesh === lot.buildingMesh) {
              animatingBuildings.splice(i, 1);
            }
          }
        }
        buildingGen.disposeBuildingMesh(lot.buildingMesh);
      }

      // Garante que árvores/arbustos remanescentes no lote sejam limpos antes do prédio surgir
      if (assets && assets.clearInRadius) {
        assets.clearInRadius(lot.x, lot.z, LOT_SIZE * 0.58);
      }

      const mesh = buildingGen.buildBuildingMesh(lot.zone, targetLevel, lot.seed, LOT_SIZE);
      mesh.position.set(lot.x, lot.y, lot.z);
      mesh.rotation.y = lot.yaw;

      lot.buildingMesh = mesh;
      lot.level = targetLevel;
      lot.maturity = 0;
      lot.approxHeight =
        lot.zone === 'res'
          ? targetLevel === 1 ? 4.4 : targetLevel === 2 ? 8.8 : 16.5
          : lot.zone === 'com'
          ? targetLevel === 1 ? 5.0 : targetLevel === 2 ? 11.5 : 22.0
          : targetLevel === 1 ? 5.6 : targetLevel === 2 ? 9.2 : 12.8;

      if (immediate && buildingGen.materials) {
        mesh.scale.set(1, 1, 1);
        lot.isBatched = true;
        staticBatchDirty = true;
      } else {
        mesh.scale.set(1, 0.14, 1);
        lot.isBatched = false;
        buildingsGroup.add(mesh);
        animatingBuildings.push({ lot, mesh, progress: 0 });
      }
      refreshLotOverlayMesh();
      if (onShadowDirty) onShadowDirty();
    }

    let spawnTimer = 0;
    let economyTimer = 0;
    let metricsTimer = 0;
    let cachedMetrics = null;
    let alertAnimTime = 0;
    let lastBudgetSnapshot = {
      incomeRes: 0,
      incomeCom: 0,
      incomeInd: 0,
      totalIncome: 0,
      expRoads: 0,
      expPower: 0,
      expWater: 0,
      expServices: 0,
      totalExpenses: 0,
      netPerMin: 0,
      powerSupply: 0,
      powerDemand: 0,
      waterSupply: 0,
      waterDemand: 0,
      avgSatisfaction: 70
    };

    function computeCityMetrics(timeSec) {
      let population = 0;
      let comJobs = 0;
      let indJobs = 0;
      let emptyRes = 0;
      let emptyCom = 0;
      let emptyInd = 0;
      let builtCount = 0;
      let powerDemand = 0;
      let waterDemand = 0;

      for (const lot of lots) {
        if (!lot.zone) continue;
        if (lot.level === 0) {
          if (lot.zone === 'res') emptyRes++;
          else if (lot.zone === 'com') emptyCom++;
          else if (lot.zone === 'ind') emptyInd++;
        } else {
          builtCount++;
          const st = BUILDING_STATS[lot.zone][lot.level - 1];
          population += st.pop;
          powerDemand += st.powerUse;
          waterDemand += st.waterUse;
          if (lot.zone === 'com') comJobs += st.jobs;
          else if (lot.zone === 'ind') indJobs += st.jobs;
        }
      }

      let incomeRes = 0;
      let incomeCom = 0;
      let incomeInd = 0;
      let satSum = 0;

      for (const lot of lots) {
        if (!lot.zone || lot.level === 0) {
          clearAlertOnLot(lot);
          continue;
        }
        const st = BUILDING_STATS[lot.zone][lot.level - 1];
        const cov = servicesSystem
          ? servicesSystem.evaluateLotCoverage(lot, powerDemand, waterDemand)
          : { hasPower: true, hasWater: true, serviceBonus: 0, satisfaction: 75 };

        lot.coverage = cov;
        updateAlertOnLot(lot, cov.hasPower, cov.hasWater, timeSec);
        satSum += cov.satisfaction;

        // Prédios sem energia ou água pagam menos imposto até receberem infraestrutura
        const utilFactor = cov.hasPower && cov.hasWater ? 1.0 : cov.hasPower || cov.hasWater ? 0.65 : 0.40;
        const tax = st.taxPerMin * utilFactor;
        if (lot.zone === 'res') incomeRes += tax;
        else if (lot.zone === 'com') incomeCom += tax;
        else if (lot.zone === 'ind') incomeInd += tax;
      }

      const netStats = servicesSystem
        ? servicesSystem.getNetworkStats()
        : { powerSupply: 0, waterSupply: 0, powerUpkeep: 0, waterUpkeep: 0, serviceUpkeep: 0 };
      const expRoads = servicesSystem ? servicesSystem.computeRoadUpkeepPerMin() : 0;

      const rInc = Math.round(incomeRes);
      const cInc = Math.round(incomeCom);
      const iInc = Math.round(incomeInd);
      const totalIncome = rInc + cInc + iInc;
      const totalExpenses = expRoads + netStats.powerUpkeep + netStats.waterUpkeep + netStats.serviceUpkeep;
      const netPerMin = totalIncome - totalExpenses;
      const avgSatisfaction = builtCount > 0 ? Math.round(satSum / builtCount) : 70;

      lastBudgetSnapshot = {
        incomeRes: rInc,
        incomeCom: cInc,
        incomeInd: iInc,
        totalIncome,
        expRoads,
        expPower: netStats.powerUpkeep,
        expWater: netStats.waterUpkeep,
        expServices: netStats.serviceUpkeep,
        totalExpenses,
        netPerMin,
        powerSupply: netStats.powerSupply,
        powerDemand,
        waterSupply: netStats.waterSupply,
        waterDemand,
        avgSatisfaction
      };

      const totalJobs = comJobs + indJobs;
      const targetR = clamp(76 + (totalJobs - population * 0.65) * 0.85 - emptyRes * 1.1, 10, 96);
      const targetC = clamp(44 + (population * 0.50 - comJobs) * 1.35 - emptyCom * 0.9, 8, 95);
      const targetI = clamp(56 + (population * 0.42 - indJobs) * 1.25 + (comJobs * 0.30 - indJobs * 0.20) - emptyInd * 0.9, 8, 95);

      return {
        population,
        comJobs,
        indJobs,
        builtCount,
        budget: lastBudgetSnapshot,
        targetR,
        targetC,
        targetI
      };
    }

    function update(dt, simSpeed, hud) {
      if (roadSystem.getVersion() !== builtRoadVersion) {
        syncLotsWithRoads();
      }

      alertAnimTime += dt;

      // Animação suave de surgimento/evolução dos prédios -> depois assenta no batch global (4 draw calls!)
      for (let i = animatingBuildings.length - 1; i >= 0; i--) {
        const anim = animatingBuildings[i];
        anim.progress = Math.min(1, anim.progress + dt * 3.2);
        const t = anim.progress;
        const ease = 1 - Math.pow(1 - t, 3);
        anim.mesh.scale.set(1, lerp(0.14, 1.0, ease), 1);
        if (anim.progress >= 1) {
          anim.mesh.scale.set(1, 1, 1);
          if (anim.lot && anim.lot.buildingMesh === anim.mesh && buildingGen.materials) {
            buildingsGroup.remove(anim.mesh);
            anim.lot.isBatched = true;
            staticBatchDirty = true;
          }
          animatingBuildings.splice(i, 1);
        }
      }

      if (staticBatchDirty) {
        flushStaticBuildingBatches();
        if (onShadowDirty) onShadowDirty();
      }

      // Otimização CPU: recalcula métricas completas (cobertura + orçamento) a ~3 Hz em vez de 60 Hz!
      metricsTimer -= dt;
      if (!cachedMetrics || metricsTimer <= 0) {
        metricsTimer = 0.34;
        cachedMetrics = computeCityMetrics(alertAnimTime);

        if (hud) {
          const s = hud.simState;
          const popChanged = s.population !== cachedMetrics.population;
          s.population = cachedMetrics.population;
          s.netPerMin = cachedMetrics.budget.netPerMin;
          if (hud.updateBudget) hud.updateBudget(cachedMetrics.budget);
          if (popChanged) hud.renderStats();
        }
      }
      const metrics = cachedMetrics;

      if (simSpeed === 0) return;

      const simDt = dt * (simSpeed === 1 ? 1.0 : simSpeed === 2 ? 2.1 : 3.5);

      // Atualiza suavemente as barras de demanda RCI e credita/debita saldo líquido por minuto
      if (hud) {
        const s = hud.simState;
        const smooth = 1.0 - Math.exp(-2.2 * dt);
        s.rci.r = lerp(s.rci.r, metrics.targetR, smooth);
        s.rci.c = lerp(s.rci.c, metrics.targetC, smooth);
        s.rci.i = lerp(s.rci.i, metrics.targetI, smooth);

        economyTimer += simDt;
        if (economyTimer >= 2.0) {
          const minutesElapsed = economyTimer / 60.0;
          economyTimer = 0;
          const deltaCash = Math.round(metrics.budget.netPerMin * minutesElapsed * 2.5);
          if (deltaCash !== 0) {
            s.money += deltaCash;
          }
          hud.renderStats();
        }
      }

      const demandMap = {
        res: hud ? hud.simState.rci.r : metrics.targetR,
        com: hud ? hud.simState.rci.c : metrics.targetC,
        ind: hud ? hud.simState.rci.i : metrics.targetI
      };

      // 1. Surgimento automático de novos edifícios (Nível 1) conforme a demanda RCI
      spawnTimer += simDt;
      if (spawnTimer >= 1.55) {
        spawnTimer = 0;
        const candidates = lots.filter(
          (l) => l.zone !== null && l.level === 0 && demandMap[l.zone] >= 18
        );
        if (candidates.length > 0) {
          candidates.sort((a, b) => demandMap[b.zone] - demandMap[a.zone]);
          const topSlice = Math.min(candidates.length, 6);
          const pick = candidates[Math.floor(Math.random() * topSlice)];
          spawnOrUpgradeLot(pick, 1);
          if (window.MiniSkylines.audio) window.MiniSkylines.audio.playBuildingGrow(1);
          if (hud) hud.renderStats();
        }
      }

      // 2. Evolução automática (requer Energia + Água conectadas e acelera com Serviços Públicos!)
      let upgradedThisFrame = false;
      for (const lot of lots) {
        if (!lot.zone || lot.level === 0 || lot.level >= 3) continue;

        const cov = lot.coverage || { hasPower: true, hasWater: true, serviceBonus: 0 };
        if (!cov.hasPower || !cov.hasWater) continue; // Sem luz ou água não evolui!

        if (lot.level === 1 && metrics.population < 16 && metrics.builtCount < 4) continue;
        if (lot.level === 2 && metrics.population < 56 && metrics.builtCount < 9) continue;

        const dFactor = clamp(demandMap[lot.zone] / 60.0, 0.25, 1.65);
        const avenueBonus = lot.roadType === 'road-medium' ? 1.35 : 1.0;
        const serviceBoost = 1.0 + cov.serviceBonus * 0.95; // Clínica, Delegacia e Parque aceleram a evolução!
        lot.maturity += simDt * 4.4 * dFactor * avenueBonus * serviceBoost;

        if (lot.maturity >= 100 && !upgradedThisFrame) {
          const nextLv = lot.level + 1;
          spawnOrUpgradeLot(lot, nextLv);
          if (window.MiniSkylines.audio) window.MiniSkylines.audio.playBuildingGrow(nextLv);
          upgradedThisFrame = true;
          if (hud) hud.renderStats();
        }
      }
    }

    function setNightFactor(nf) {
      buildingGen.setNightFactor(nf);
    }

    function clearAll() {
      for (const lot of lots) {
        clearBuildingOnLot(lot);
        lot.zone = null;
      }
      lots = [];
      animatingBuildings.length = 0;
      cachedMetrics = null;
      staticBatchDirty = true;
      flushStaticBuildingBatches();
      demolishBuildingHighlight.visible = false;
      refreshLotOverlayMesh();
      if (onShadowDirty) onShadowDirty();
    }

    function restoreLotState(savedLots) {
      syncLotsWithRoads();
      if (!Array.isArray(savedLots)) return;
      for (const sl of savedLots) {
        let best = null;
        let bestD = 3.2;
        for (const lot of lots) {
          const d = Math.hypot(lot.x - sl.x, lot.z - sl.z);
          if (d < bestD) {
            bestD = d;
            best = lot;
          }
        }
        if (best) {
          best.zone = sl.zone || null;
          if (sl.seed) best.seed = sl.seed;
          if (best.zone && sl.level > 0) {
            spawnOrUpgradeLot(best, clamp(sl.level, 1, 3), true);
          }
        }
      }
      cachedMetrics = null;
      flushStaticBuildingBatches();
      refreshLotOverlayMesh();
    }

    function serializeLots() {
      return lots
        .filter((l) => l.zone !== null)
        .map((l) => ({
          x: Number(l.x.toFixed(2)),
          z: Number(l.z.toFixed(2)),
          zone: l.zone,
          level: l.level,
          seed: l.seed
        }));
    }

    function getPopulation() {
      let pop = 0;
      for (const lot of lots) {
        if (!lot.zone || lot.level <= 0) continue;
        const st = BUILDING_STATS[lot.zone] && BUILDING_STATS[lot.zone][lot.level - 1];
        if (st) pop += st.pop;
      }
      return pop;
    }

    function refreshMetrics(hud) {
      const metrics = computeCityMetrics(alertAnimTime);
      cachedMetrics = metrics;
      metricsTimer = 0.34;
      if (hud) {
        hud.simState.population = metrics.population;
        hud.simState.netPerMin = metrics.budget.netPerMin;
        if (hud.updateBudget) hud.updateBudget(metrics.budget);
        hud.renderStats();
      }
      return metrics;
    }

    return {
      zoningGroup,
      syncLotsWithRoads,
      setZoningModeActive,
      paintAt,
      findBuildingLotNear,
      setDemolishBuildingHighlight,
      demolishBuildingLot,
      demolishBuildingsInRadius,
      setNightFactor,
      clearAll,
      restoreLotState,
      serializeLots,
      update,
      refreshMetrics,
      getPopulation,
      getBudgetSnapshot: () => lastBudgetSnapshot,
      getLotCount: () => lots.length,
      getBuiltCount: () => lots.filter((l) => l.level > 0).length
    };
  }

  window.MiniSkylines.Zoning = {
    createZoningSystem
  };
})();
