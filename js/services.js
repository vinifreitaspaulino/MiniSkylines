/* ==========================================================================
   MiniSkylines — Energia, Água, Serviços Públicos & Cobertura via Rede Viária
   - Modelos 3D low-poly procedurais: Turbina Eólica (animada), Subestação,
     Torre de Água, Estação de Bombeamento, Clínica, Delegacia e Parque Urbano
   - Propagação automática de Energia e Água pelas estradas conectadas (BFS)
   - Sobreposição visual de raio (amarelo = energia, azul = água, verde = serviços)
   ========================================================================== */
(function () {
  window.MiniSkylines = window.MiniSkylines || {};

  const FACILITY_DEFS = {
    'util-wind': {
      id: 'util-wind',
      name: 'Turbina Eólica',
      category: 'utilities',
      utilityType: 'power',
      cost: 3200,
      upkeepPerMin: 35,
      powerSupply: 60,
      waterSupply: 0,
      radius: 70,
      footprint: 8.0,
      overlayColor: 0xfacc15
    },
    'util-substation': {
      id: 'util-substation',
      name: 'Subestação Elétrica',
      category: 'utilities',
      utilityType: 'power',
      cost: 1800,
      upkeepPerMin: 20,
      powerSupply: 28,
      waterSupply: 0,
      radius: 60,
      footprint: 8.0,
      overlayColor: 0xfacc15
    },
    'util-solar': {
      id: 'util-solar',
      name: 'Parque Solar',
      category: 'utilities',
      utilityType: 'power',
      cost: 4200,
      upkeepPerMin: 18,
      powerSupply: 95,
      waterSupply: 0,
      radius: 82,
      footprint: 9.2,
      overlayColor: 0xfacc15
    },
    'util-thermal': {
      id: 'util-thermal',
      name: 'Usina Termelétrica',
      category: 'utilities',
      utilityType: 'power',
      cost: 2800,
      upkeepPerMin: 55,
      powerSupply: 160,
      waterSupply: 0,
      radius: 96,
      pollutionRadius: 46,
      footprint: 9.6,
      overlayColor: 0xfacc15
    },
    'util-geothermal': {
      id: 'util-geothermal',
      name: 'Usina Geotérmica',
      category: 'utilities',
      utilityType: 'power',
      cost: 8500,
      upkeepPerMin: 48,
      powerSupply: 260,
      waterSupply: 0,
      radius: 118,
      footprint: 9.8,
      overlayColor: 0xfacc15
    },
    'util-water-tower': {
      id: 'util-water-tower',
      name: 'Torre de Água',
      category: 'utilities',
      utilityType: 'water',
      cost: 2600,
      upkeepPerMin: 28,
      powerSupply: 0,
      waterSupply: 60,
      radius: 68,
      footprint: 8.0,
      overlayColor: 0x38bdf8
    },
    'util-pump': {
      id: 'util-pump',
      name: 'Estação de Bombeamento',
      category: 'utilities',
      utilityType: 'water',
      cost: 2400,
      upkeepPerMin: 24,
      powerSupply: 0,
      waterSupply: 85,
      radius: 74,
      footprint: 8.5,
      overlayColor: 0x38bdf8
    },
    'srv-clinic': {
      id: 'srv-clinic',
      name: 'Clínica Médica',
      category: 'services',
      utilityType: 'service',
      serviceKind: 'health',
      cost: 4800,
      upkeepPerMin: 55,
      powerSupply: 0,
      waterSupply: 0,
      radius: 58,
      footprint: 9.0,
      overlayColor: 0x22c55e
    },
    'srv-police': {
      id: 'srv-police',
      name: 'Delegacia de Polícia',
      category: 'services',
      utilityType: 'service',
      serviceKind: 'police',
      cost: 5200,
      upkeepPerMin: 60,
      powerSupply: 0,
      waterSupply: 0,
      radius: 62,
      footprint: 9.0,
      overlayColor: 0x22c55e
    },
    'srv-park': {
      id: 'srv-park',
      name: 'Parque Urbano',
      category: 'services',
      utilityType: 'service',
      serviceKind: 'park',
      cost: 1400,
      upkeepPerMin: 15,
      powerSupply: 0,
      waterSupply: 0,
      radius: 50,
      footprint: 9.0,
      overlayColor: 0x22c55e
    }
  };

  function createServicesSystem(THREE, world, assets, roadSystem, onShadowDirty) {
    const { clamp, lerp } = window.MiniSkylines.Noise;

    const servicesGroup = new THREE.Group();
    servicesGroup.name = 'UtilitiesAndServices';

    const placedGroup = new THREE.Group();
    servicesGroup.add(placedGroup);

    const coverageGroup = new THREE.Group();
    coverageGroup.visible = false;
    servicesGroup.add(coverageGroup);

    const previewGroup = new THREE.Group();
    previewGroup.visible = false;
    servicesGroup.add(previewGroup);

    // Materiais compartilhados PBR low-poly realistas
    const matSolid = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.82,
      metalness: 0.06,
      flatShading: true
    });
    const matMetal = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.44,
      metalness: 0.52,
      flatShading: true
    });
    const matGlass = new THREE.MeshStandardMaterial({
      color: 0x20394d,
      roughness: 0.08,
      metalness: 0.86,
      envMapIntensity: 1.4
    });

    const matSmokeDark = new THREE.MeshBasicMaterial({
      color: 0x6b727a,
      transparent: true,
      opacity: 0.36,
      depthWrite: false
    });
    const matSteamLight = new THREE.MeshBasicMaterial({
      color: 0xdce6f0,
      transparent: true,
      opacity: 0.34,
      depthWrite: false
    });

    const previewValidMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.3,
      transparent: true,
      opacity: 0.56,
      depthWrite: false
    });
    const previewInvalidMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.56,
      depthWrite: false
    });

    /* ----------------------------------------------------------------------
       1. Construtores Procedurais de Geometria das Instalações
       ---------------------------------------------------------------------- */
    function boxPart(list, sx, sy, sz, x, y, z, hex, rotX = 0, rotY = 0, rotZ = 0) {
      const g = new THREE.BoxGeometry(sx, sy, sz).toNonIndexed();
      if (rotX) g.rotateX(rotX);
      if (rotY) g.rotateY(rotY);
      if (rotZ) g.rotateZ(rotZ);
      g.translate(x, y, z);
      g.computeVertexNormals();
      const pos = g.attributes.position;
      const col = new THREE.Color(hex);
      const tmp = new THREE.Color();
      const colors = new Float32Array(pos.count * 3);
      const minY = y - sy * 0.5;
      for (let i = 0; i < pos.count; i++) {
        const t = clamp((pos.getY(i) - minY) / Math.max(sy, 0.01), 0, 1);
        tmp.copy(col).multiplyScalar(lerp(0.78, 1.06, t));
        colors[i * 3] = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      list.push(g);
    }

    function cylPart(list, rT, rB, h, segs, x, y, z, hex, rotX = 0, rotZ = 0) {
      const g = new THREE.CylinderGeometry(rT, rB, h, segs).toNonIndexed();
      if (rotX) g.rotateX(rotX);
      if (rotZ) g.rotateZ(rotZ);
      g.translate(x, y, z);
      g.computeVertexNormals();
      const pos = g.attributes.position;
      const col = new THREE.Color(hex);
      const colors = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        colors[i * 3] = col.r;
        colors[i * 3 + 1] = col.g;
        colors[i * 3 + 2] = col.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      list.push(g);
    }

    function icoPart(list, radius, x, y, z, sx, sy, sz, hex) {
      const g = new THREE.DodecahedronGeometry(radius, 0).toNonIndexed();
      g.scale(sx, sy, sz);
      g.translate(x, y, z);
      g.computeVertexNormals();
      const pos = g.attributes.position;
      const col = new THREE.Color(hex);
      const tmp = new THREE.Color();
      const colors = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const t = clamp((pos.getY(i) - (y - radius * sy)) / Math.max(radius * sy * 2, 0.01), 0, 1);
        tmp.copy(col).multiplyScalar(lerp(0.72, 1.08, t));
        colors[i * 3] = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      list.push(g);
    }

    function mergeList(geos, withColor = true) {
      if (!geos.length) return null;
      let total = 0;
      for (const g of geos) total += g.attributes.position.count;
      const pos = new Float32Array(total * 3);
      const norm = new Float32Array(total * 3);
      const col = withColor ? new Float32Array(total * 3) : null;
      let off = 0;
      for (const g of geos) {
        const c = g.attributes.position.count;
        pos.set(g.attributes.position.array, off * 3);
        norm.set(g.attributes.normal.array, off * 3);
        if (withColor && g.attributes.color) col.set(g.attributes.color.array, off * 3);
        off += c;
        g.dispose();
      }
      const out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
      if (withColor) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
      out.computeBoundingSphere();
      return out;
    }

    function addBasePad(solid, size, topHex = 0x7b8085) {
      boxPart(solid, size - 0.2, 2.4, size - 0.2, 0, -1.16, 0, 0x4b4f54);
      boxPart(solid, size - 0.16, 0.10, size - 0.16, 0, 0.05, 0, topHex);
    }

    function buildFacilityObject(defId, isPreview = false) {
      const def = FACILITY_DEFS[defId];
      const solid = [];
      const metal = [];
      const glass = [];
      const group = new THREE.Group();
      let rotorPivot = null;
      const smokePuffs = [];

      function addSmokeEmitter(x, baseY, z, isCleanSteam) {
        if (isPreview) return;
        const puffGeo = new THREE.DodecahedronGeometry(0.45, 0);
        const mat = isCleanSteam ? matSteamLight : matSmokeDark;
        for (let i = 0; i < 4; i++) {
          const m = new THREE.Mesh(puffGeo, mat);
          m.position.set(x, baseY, z);
          group.add(m);
          smokePuffs.push({
            mesh: m,
            originX: x,
            originY: baseY,
            originZ: z,
            phase: i * 0.25,
            maxRise: isCleanSteam ? 4.2 : 5.6
          });
        }
      }

      if (defId === 'util-wind') {
        addBasePad(solid, def.footprint, 0x5c694c);
        cylPart(solid, 1.55, 1.85, 0.45, 8, 0, 0.28, 0, 0x868c92);
        // Torre cônica branca-gelo
        cylPart(metal, 0.34, 0.72, 13.8, 10, 0, 7.2, 0, 0xdbe0e5);
        // Nacele superior
        boxPart(metal, 1.15, 1.05, 2.35, 0, 14.3, 0.15, 0xcbd2d8);
        cylPart(metal, 0.42, 0.48, 0.75, 8, 0, 14.3, 1.48, 0xdbe0e5, Math.PI * 0.5);

        // Rotor animado (3 pás aerodinâmicas)
        const bladeGeos = [];
        for (let b = 0; b < 3; b++) {
          const ang = (b * Math.PI * 2) / 3;
          const g = new THREE.BoxGeometry(0.32, 5.4, 0.10).toNonIndexed();
          g.translate(0, 2.75, 0);
          g.rotateZ(ang);
          g.computeVertexNormals();
          const c = g.attributes.position.count;
          const cols = new Float32Array(c * 3);
          for (let i = 0; i < c; i++) {
            cols[i * 3] = 0.88;
            cols[i * 3 + 1] = 0.90;
            cols[i * 3 + 2] = 0.92;
          }
          g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
          bladeGeos.push(g);
        }
        rotorPivot = new THREE.Mesh(
          mergeList(bladeGeos, true),
          isPreview ? previewValidMat : matMetal
        );
        rotorPivot.position.set(0, 14.3, 1.78);
        rotorPivot.castShadow = !isPreview;
        group.add(rotorPivot);
      } else if (defId === 'util-substation') {
        addBasePad(solid, def.footprint, 0x6f7377);
        // Casa de controle
        boxPart(solid, 2.4, 2.3, 2.2, -2.1, 1.25, -1.4, 0x8e9399);
        boxPart(metal, 2.55, 0.18, 2.35, -2.1, 2.45, -1.4, 0x454c54);
        // Transformadores duplos + aletas + isoladores
        for (const tx of [1.1, 2.5]) {
          boxPart(metal, 1.15, 2.1, 1.85, tx, 1.15, -0.6, 0x5d6772);
          cylPart(solid, 0.11, 0.13, 1.05, 6, tx - 0.3, 2.65, -0.9, 0xa86b4a);
          cylPart(solid, 0.11, 0.13, 1.05, 6, tx + 0.3, 2.65, -0.9, 0xa86b4a);
        }
        // Pórtico metálico de alta tensão
        boxPart(metal, 0.18, 4.4, 0.18, -2.8, 2.3, 1.8, 0x4b535c);
        boxPart(metal, 0.18, 4.4, 0.18, 2.8, 2.3, 1.8, 0x4b535c);
        boxPart(metal, 5.9, 0.20, 0.20, 0, 4.4, 1.8, 0x4b535c);
      } else if (defId === 'util-solar') {
        // PARQUE SOLAR: 3 fileiras de painéis fotovoltaicos inclinados e reflexivos + inversor
        addBasePad(solid, def.footprint, 0x626b54);
        // Cabine de inversores no fundo direito
        boxPart(solid, 2.0, 1.65, 1.8, 2.9, 0.92, -2.9, 0xcad0d6);
        boxPart(metal, 2.15, 0.16, 1.95, 2.9, 1.82, -2.9, 0x48525c);
        // 3 fileiras de módulos solares fotovoltaicos inclinados para o sol
        const rowZ = [-2.4, 0.2, 2.7];
        for (const rz of rowZ) {
          const colsX = rz < -1.5 ? [-2.6, -0.3] : [-2.6, -0.3, 2.0];
          for (const rx of colsX) {
            // Suporte metálico
            boxPart(metal, 0.16, 0.95, 0.16, rx - 0.7, 0.55, rz, 0x5c646e);
            boxPart(metal, 0.16, 0.95, 0.16, rx + 0.7, 0.55, rz, 0x5c646e);
            // Moldura de alumínio inclinada
            boxPart(metal, 2.05, 0.10, 1.52, rx, 1.12, rz, 0x8d97a1, 0.44, 0, 0);
            // Superfície fotovoltaica reflexiva inclinada
            boxPart(glass, 1.92, 0.08, 1.38, rx, 1.18, rz + 0.02, 0xffffff, 0.44, 0, 0);
          }
        }
      } else if (defId === 'util-thermal') {
        // USINA TERMELÉTRICA: Casa de turbinas robusta + caldeira + 2 chaminés altas com fumaça sutil
        addBasePad(solid, def.footprint, 0x5f6368);
        // Hall principal das turbinas
        boxPart(solid, 5.4, 4.6, 5.2, -1.2, 2.4, 0.4, 0x6e7378);
        boxPart(metal, 5.6, 0.35, 5.4, -1.2, 4.85, 0.4, 0x3b4148);
        boxPart(glass, 3.8, 1.25, 0.12, -1.2, 3.2, 3.04, 0xffffff);
        // Estrutura de caldeira + bunker de combustível lateral
        boxPart(metal, 2.6, 3.6, 3.4, 2.9, 1.9, 0.8, 0x4c5259);
        boxPart(solid, 2.8, 1.4, 2.0, 2.9, 0.8, 3.2, 0x2c3035); // pilha/bunker escuro
        // Chaminés industriais gêmeas altas com faixas de segurança e fumaça sutil animada
        for (const cx of [-2.4, -0.3]) {
          cylPart(metal, 0.38, 0.58, 11.4, 10, cx, 5.8, -3.1, 0x555b62);
          cylPart(solid, 0.42, 0.45, 1.4, 10, cx, 9.8, -3.1, 0x9c4536);
          addSmokeEmitter(cx, 11.7, -3.1, false);
        }
      } else if (defId === 'util-geothermal') {
        // USINA GEOTÉRMICA: Alta capacidade limpa c/ 2 torres de resfriamento e tubulações de vapor
        addBasePad(solid, def.footprint, 0x677068);
        // Edifício moderno de turbinas geotérmicas
        boxPart(solid, 5.2, 4.2, 3.8, -1.4, 2.2, 1.8, 0xc4cacf);
        boxPart(metal, 5.4, 0.32, 4.0, -1.4, 4.45, 1.8, 0x39515e);
        boxPart(glass, 4.0, 1.6, 0.12, -1.4, 2.4, 3.74, 0xffffff);
        // Duas torres de resfriamento cônicas limpas com vapor branco sutil
        for (const [tx, tz] of [[2.2, -2.1], [-1.8, -2.3]]) {
          cylPart(solid, 1.15, 1.85, 6.2, 12, tx, 3.2, tz, 0xb2b8be);
          cylPart(metal, 1.18, 1.15, 0.42, 12, tx, 6.45, tz, 0x435b68);
          addSmokeEmitter(tx, 6.8, tz, true);
        }
        // Tubulações prateadas de vapor ligando as torres à casa de turbinas
        cylPart(metal, 0.24, 0.24, 3.6, 8, -1.8, 2.6, -0.3, 0xaab4be, Math.PI * 0.5, 0);
        cylPart(metal, 0.24, 0.24, 3.8, 8, 2.2, 2.2, 0.1, 0xaab4be, Math.PI * 0.5, 0);
        cylPart(metal, 0.24, 0.24, 1.6, 8, 1.5, 2.2, 1.8, 0xaab4be, 0, Math.PI * 0.5);
      } else if (defId === 'util-water-tower') {
        addBasePad(solid, def.footprint, 0x5d6b4f);
        cylPart(solid, 1.8, 2.1, 0.4, 8, 0, 0.25, 0, 0x7c8288);
        // 4 pernas metálicas inclinadas + coluna central
        cylPart(metal, 0.42, 0.48, 7.6, 8, 0, 4.0, 0, 0x5c6670);
        const legOff = 1.45;
        for (const [lx, lz] of [[-legOff, -legOff], [legOff, -legOff], [-legOff, legOff], [legOff, legOff]]) {
          cylPart(metal, 0.16, 0.22, 7.8, 6, lx * 0.85, 4.0, lz * 0.85, 0x4a535c);
        }
        // Anel intermediário de travamento
        boxPart(metal, 2.9, 0.16, 0.16, 0, 4.2, legOff * 0.85, 0x4a535c);
        boxPart(metal, 2.9, 0.16, 0.16, 0, 4.2, -legOff * 0.85, 0x4a535c);
        // Reservatório elevado cilíndrico-cônico azul-ardósia sóbrio
        cylPart(metal, 2.35, 1.75, 1.1, 12, 0, 7.9, 0, 0x5a768a);
        cylPart(metal, 2.38, 2.35, 2.75, 12, 0, 9.8, 0, 0x6c8a9e);
        cylPart(metal, 0.35, 2.52, 1.15, 12, 0, 11.75, 0, 0x465d6e);
      } else if (defId === 'util-pump') {
        addBasePad(solid, def.footprint, 0x767c82);
        // Casa de bombas principal
        boxPart(solid, 5.2, 3.4, 3.8, -0.6, 1.8, -0.8, 0x9aa2aa);
        boxPart(metal, 5.4, 0.28, 4.0, -0.6, 3.6, -0.8, 0x3b586e);
        boxPart(glass, 2.8, 1.25, 0.12, -0.6, 2.1, 1.14, 0xffffff);
        // Tanques de filtragem e tubulações azuis
        cylPart(metal, 0.88, 0.88, 3.2, 10, 2.6, 1.7, -1.2, 0x4a7591);
        cylPart(metal, 0.88, 0.88, 3.2, 10, 2.6, 1.7, 0.9, 0x4a7591);
        cylPart(metal, 0.24, 0.24, 2.8, 8, 1.4, 2.6, 0.9, 0x365b73, 0, Math.PI * 0.5);
      } else if (defId === 'srv-clinic') {
        addBasePad(solid, def.footprint, 0x84898f);
        // Corpo principal branco-gelo moderno (2 pavimentos)
        boxPart(solid, 6.8, 5.4, 4.8, 0, 2.8, -0.6, 0xdce0e3);
        // Faixa arquitetônica superior cinza-azulado + marquise frontal
        boxPart(metal, 7.0, 0.65, 5.0, 0, 5.75, -0.6, 0x4b5c6b);
        boxPart(metal, 3.8, 0.22, 1.8, 0, 2.85, 2.5, 0x5c6e7e);
        boxPart(metal, 0.18, 2.75, 0.18, -1.7, 1.45, 3.2, 0x5c6e7e);
        boxPart(metal, 0.18, 2.75, 0.18, 1.7, 1.45, 3.2, 0x5c6e7e);
        // Cruz médica vermelha nítida na fachada frontal (+Z)
        boxPart(solid, 1.35, 0.34, 0.14, 0, 4.45, 1.86, 0xc93b3b);
        boxPart(solid, 0.34, 1.35, 0.14, 0, 4.45, 1.86, 0xc93b3b);
        // Vidros reflexivos da clínica
        boxPart(glass, 2.6, 2.2, 0.12, 0, 1.2, 1.82, 0xffffff);
        boxPart(glass, 1.4, 1.3, 0.12, -2.2, 4.2, 1.82, 0xffffff);
        boxPart(glass, 1.4, 1.3, 0.12, 2.2, 4.2, 1.82, 0xffffff);
        // Ar-condicionado no topo
        boxPart(metal, 1.3, 0.65, 1.0, -1.6, 6.4, -0.8, 0x9aa2aa);
      } else if (defId === 'srv-police') {
        addBasePad(solid, def.footprint, 0x7b8086);
        // Edifício cívico sóbrio em pedra clara + faixa azul-marinho policial
        boxPart(solid, 7.0, 5.8, 5.0, 0, 3.0, -0.5, 0xb8bec4);
        boxPart(solid, 7.16, 1.15, 5.16, 0, 5.7, -0.5, 0x1e3554);
        boxPart(solid, 3.6, 0.38, 1.4, 0, 0.28, 2.6, 0x8f959c); // escadaria frontal
        // Marquise de entrada com barra de luz azul policial identificável de longe
        boxPart(metal, 3.4, 0.22, 1.15, 0, 2.95, 2.52, 0x223b5c);
        boxPart(solid, 1.8, 0.14, 0.14, 0, 3.12, 3.06, 0x38bdf8);

        // DISTINTIVO POLICIAL 3D BEM VISÍVEL NA FACHADA PRINCIPAL (Escudo azul + Estrela dourada)
        // Base do escudo policial (parte superior larga + ponta inferior afunilada)
        boxPart(solid, 1.42, 0.96, 0.18, 0, 4.78, 2.08, 0x1c3557);
        boxPart(solid, 0.98, 0.44, 0.18, 0, 4.18, 2.08, 0x1c3557);
        boxPart(solid, 0.48, 0.28, 0.18, 0, 3.92, 2.08, 0x1c3557);
        // Borda dourada + estrela policial dourada central (2 quadrados rotacionados a 45° formando estrela 8 pontas!)
        boxPart(metal, 0.64, 0.64, 0.14, 0, 4.58, 2.18, 0xe8b948, 0, 0, 0);
        boxPart(metal, 0.64, 0.64, 0.14, 0, 4.58, 2.18, 0xe8b948, 0, 0, Math.PI * 0.25);
        cylPart(solid, 0.20, 0.20, 0.16, 8, 0, 4.58, 2.21, 0x1e3554, Math.PI * 0.5, 0);

        // Vidros reflexivos
        boxPart(glass, 2.4, 2.3, 0.12, 0, 1.55, 2.04, 0xffffff);
        boxPart(glass, 1.5, 1.35, 0.12, -2.2, 3.85, 2.04, 0xffffff);
        boxPart(glass, 1.5, 1.35, 0.12, 2.2, 3.85, 2.04, 0xffffff);
        // Antena de rádio + sala técnica no teto
        boxPart(solid, 2.6, 1.2, 2.2, 1.4, 6.8, -0.8, 0x8b9198);
        cylPart(metal, 0.05, 0.09, 3.8, 6, 1.8, 9.2, -0.8, 0xb0b8c0);
      } else if (defId === 'srv-park') {
        // Parque Urbano: gramado verde sóbrio + calçamento + fonte central + árvores + bancos!
        addBasePad(solid, def.footprint, 0x4e663b);
        // Caminhos em cruz de pedra clara + praça central
        boxPart(solid, 1.65, 0.07, def.footprint - 0.5, 0, 0.12, 0, 0xb0aba0);
        boxPart(solid, def.footprint - 0.5, 0.07, 1.65, 0, 0.12, 0, 0xb0aba0);
        cylPart(solid, 1.65, 1.75, 0.22, 10, 0, 0.18, 0, 0xa8a49b);
        // Espelho d'água / fonte central
        cylPart(glass, 1.25, 1.25, 0.16, 10, 0, 0.26, 0, 0xffffff);
        cylPart(solid, 0.24, 0.34, 0.95, 8, 0, 0.65, 0, 0x9fa4aa);
        // 4 Árvores low-poly realistas nos quadrantes do parque
        const treeSpots = [[-2.6, -2.5, 1.0], [2.7, -2.4, 0.88], [-2.5, 2.5, 0.85], [2.6, 2.6, 0.96]];
        for (const [tx, tz, sc] of treeSpots) {
          cylPart(solid, 0.12 * sc, 0.18 * sc, 1.8 * sc, 6, tx, 0.9 * sc, tz, 0x574334);
          icoPart(solid, 1.15 * sc, tx, 2.35 * sc, tz, 1.0, 0.88, 1.0, 0x3b542c);
          icoPart(solid, 0.78 * sc, tx + 0.35 * sc, 2.7 * sc, tz - 0.25 * sc, 1.0, 0.85, 1.0, 0x486234);
        }
        // Bancos de madeira e ferro ao redor da praça central
        const benches = [[0, 2.35, 0], [0, -2.35, 0], [2.35, 0, Math.PI * 0.5], [-2.35, 0, Math.PI * 0.5]];
        for (const [bx, bz, ry] of benches) {
          boxPart(solid, 1.25, 0.10, 0.42, bx, 0.48, bz, 0x7c583c, 0, ry); // assento madeira
          boxPart(metal, 1.15, 0.36, 0.08, bx, 0.30, bz, 0x2c3238, 0, ry); // pés metálicos
        }
      }

      const sGeo = mergeList(solid, true);
      if (sGeo) {
        const m = new THREE.Mesh(sGeo, isPreview ? previewValidMat : matSolid);
        m.castShadow = !isPreview;
        m.receiveShadow = !isPreview;
        group.add(m);
      }
      const mGeo = mergeList(metal, true);
      if (mGeo) {
        const m = new THREE.Mesh(mGeo, isPreview ? previewValidMat : matMetal);
        m.castShadow = !isPreview;
        m.receiveShadow = !isPreview;
        group.add(m);
      }
      const gGeo = mergeList(glass, false);
      if (gGeo) {
        const m = new THREE.Mesh(gGeo, isPreview ? previewValidMat : matGlass);
        m.receiveShadow = !isPreview;
        group.add(m);
      }

      return { group, rotorPivot, smokePuffs };
    }

    /* ----------------------------------------------------------------------
       2. Sobreposição de Raio de Cobertura (Amarelo / Azul / Verde)
       ---------------------------------------------------------------------- */
    function createCoverageDisc(radius, colorHex) {
      const grp = new THREE.Group();
      const fillGeo = new THREE.CircleGeometry(radius, 40);
      fillGeo.rotateX(-Math.PI / 2);
      const fillMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.16,
        depthWrite: false
      });
      const fill = new THREE.Mesh(fillGeo, fillMat);

      const ringGeo = new THREE.RingGeometry(Math.max(0.5, radius - 0.85), radius, 40);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.05;

      grp.add(fill, ring);
      grp.renderOrder = 3;
      return grp;
    }

    const placedFacilities = []; // { id, defId, def, x, y, z, yaw, segId, mesh, rotorPivot, coverageDisc }
    let nextFacId = 1;

    // Prévia ativa ao posicionar
    let activePreviewDefId = null;
    let previewModel = null;
    let previewDisc = null;

    // Realce laranja de demolição
    const demolishBox = new THREE.Mesh(
      new THREE.BoxGeometry(9.2, 6.5, 9.2),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.42, depthWrite: false })
    );
    demolishBox.visible = false;
    demolishBox.renderOrder = 5;
    servicesGroup.add(demolishBox);

    function setCoverageFilter(utilityType) {
      // utilityType: null | 'power' | 'water' | 'service'
      coverageGroup.visible = utilityType !== null;
      for (const fac of placedFacilities) {
        if (fac.coverageDisc) {
          fac.coverageDisc.visible = utilityType === fac.def.utilityType;
        }
      }
    }

    function clearPreview() {
      previewGroup.visible = false;
      setCoverageFilter(null);
    }

    function ensurePreviewFor(defId) {
      if (activePreviewDefId === defId && previewModel) return;
      while (previewGroup.children.length > 0) {
        const c = previewGroup.children[0];
        previewGroup.remove(c);
        c.traverse((o) => {
          if (o.isMesh && o.geometry) o.geometry.dispose();
        });
      }
      const def = FACILITY_DEFS[defId];
      if (!def) return;
      const built = buildFacilityObject(defId, true);
      previewModel = built.group;
      previewDisc = createCoverageDisc(def.radius, def.overlayColor);
      previewDisc.position.y = 0.25;
      previewGroup.add(previewModel, previewDisc);
      activePreviewDefId = defId;
    }

    /* ----------------------------------------------------------------------
       3. Snap na Beira das Estradas & Validação de Posicionamento
       ---------------------------------------------------------------------- */
    function evaluatePlacement(wx, wz, defId, availableMoney) {
      const def = FACILITY_DEFS[defId];
      if (!def) return { valid: false, reason: 'Construção inválida' };

      // Procura estrada urbana mais próxima para encaixar na lateral (raio 16m)
      let bestSeg = null;
      let bestDist = 16.0;
      let bestT = 0.5;
      let bestSide = 1;

      for (const seg of roadSystem.segments.values()) {
        const spec = roadSystem.getSegmentSpec(seg);
        if (spec.isHighway) continue;
        const ax = seg.startNode.x;
        const az = seg.startNode.z;
        const bx = seg.endNode.x;
        const bz = seg.endNode.z;
        const vx = bx - ax;
        const vz = bz - az;
        const lenSq = vx * vx + vz * vz;
        if (lenSq < 1) continue;

        const t = clamp(((wx - ax) * vx + (wz - az) * vz) / lenSq, 0.08, 0.92);
        const px = ax + vx * t;
        const pz = az + vz * t;
        const d = Math.hypot(wx - px, wz - pz);

        if (d < bestDist) {
          bestDist = d;
          bestSeg = seg;
          bestT = t;
          const len = Math.sqrt(lenSq);
          const rx = -vz / len;
          const rz = vx / len;
          bestSide = (wx - px) * rx + (wz - pz) * rz >= 0 ? 1 : -1;
        }
      }

      if (!bestSeg) {
        const gy = world.getTerrainHeight(wx, wz);
        return {
          valid: false,
          reason: 'Posicione ao lado de uma estrada urbana',
          x: wx,
          y: Math.max(gy, world.WATER_LEVEL + 0.2),
          z: wz,
          yaw: 0,
          def
        };
      }

      const spec = roadSystem.getSegmentSpec(bestSeg);
      const distAlong = bestT * bestSeg.profile.totalLen;
      const f = roadSystem.sampleFrameAlongSegment(bestSeg, distAlong);
      const lat = bestSide * (spec.roadHalfW + spec.sidewalkW + def.footprint * 0.5 + 0.2);
      const cx = f.x + f.rightX * lat;
      const cz = f.z + f.rightZ * lat;
      const toRoadX = -f.rightX * bestSide;
      const toRoadZ = -f.rightZ * bestSide;
      const yaw = Math.atan2(toRoadX, toRoadZ);
      const groundY = world.getTerrainHeight(cx, cz);

      let valid = true;
      let reason = '';

      if (f.isBridge) {
        valid = false;
        reason = 'Não é possível construir ao lado de pontes';
      } else if (groundY < world.WATER_LEVEL + 0.30) {
        valid = false;
        reason = 'Terreno submerso';
      } else if (def.cost > availableMoney) {
        valid = false;
        reason = 'Orçamento insuficiente';
      } else {
        // Verifica colisão com outra instalação já construída
        for (const fac of placedFacilities) {
          if (Math.hypot(fac.x - cx, fac.z - cz) < (fac.def.footprint + def.footprint) * 0.48) {
            valid = false;
            reason = 'Espaço ocupado por outra construção';
            break;
          }
        }
      }

      return {
        valid,
        reason,
        x: cx,
        y: Math.max(groundY + 0.04, f.y - 0.06),
        z: cz,
        yaw,
        segId: bestSeg.id,
        def
      };
    }

    function updatePreview(placement) {
      if (!placement || !placement.def) {
        clearPreview();
        return;
      }
      ensurePreviewFor(placement.def.id);
      setCoverageFilter(placement.def.utilityType);

      previewGroup.visible = true;
      previewGroup.position.set(placement.x, placement.y, placement.z);
      previewModel.rotation.y = placement.yaw;

      const mat = placement.valid ? previewValidMat : previewInvalidMat;
      previewModel.traverse((o) => {
        if (o.isMesh) o.material = mat;
      });
    }

    function placeFacility(placement) {
      if (!placement || !placement.valid) return null;

      if (assets && assets.clearInRadius) {
        assets.clearInRadius(placement.x, placement.z, placement.def.footprint * 0.65);
      }

      const built = buildFacilityObject(placement.def.id, false);
      built.group.position.set(placement.x, placement.y, placement.z);
      built.group.rotation.y = placement.yaw;
      placedGroup.add(built.group);

      const disc = createCoverageDisc(placement.def.radius, placement.def.overlayColor);
      disc.position.set(placement.x, placement.y + 0.22, placement.z);
      disc.visible = false;
      coverageGroup.add(disc);

      const fac = {
        id: nextFacId++,
        defId: placement.def.id,
        def: placement.def,
        x: placement.x,
        y: placement.y,
        z: placement.z,
        yaw: placement.yaw,
        segId: placement.segId,
        mesh: built.group,
        rotorPivot: built.rotorPivot,
        smokePuffs: built.smokePuffs || [],
        coverageDisc: disc
      };
      placedFacilities.push(fac);
      recomputeCoverage();
      if (onShadowDirty) onShadowDirty();
      return fac;
    }

    function findFacilityNear(wx, wz, maxDist = 5.5) {
      let best = null;
      let bestD = maxDist;
      for (const fac of placedFacilities) {
        const d = Math.hypot(fac.x - wx, fac.z - wz);
        if (d < bestD) {
          bestD = d;
          best = fac;
        }
      }
      return best;
    }

    function setDemolishHighlight(fac) {
      if (!fac) {
        demolishBox.visible = false;
        return;
      }
      demolishBox.position.set(fac.x, fac.y + 3.2, fac.z);
      demolishBox.rotation.y = fac.yaw;
      demolishBox.visible = true;
    }

    function demolishFacility(facId) {
      const idx = placedFacilities.findIndex((f) => f.id === facId);
      if (idx < 0) return false;
      const fac = placedFacilities[idx];
      placedGroup.remove(fac.mesh);
      fac.mesh.traverse((o) => {
        if (o.isMesh && o.geometry) o.geometry.dispose();
      });
      if (fac.coverageDisc) {
        coverageGroup.remove(fac.coverageDisc);
        fac.coverageDisc.traverse((o) => {
          if (o.isMesh && o.geometry) o.geometry.dispose();
        });
      }
      placedFacilities.splice(idx, 1);
      demolishBox.visible = false;
      recomputeCoverage();
      if (onShadowDirty) onShadowDirty();
      return true;
    }

    function demolishInRadius(wx, wz, radius) {
      let removed = 0;
      for (let i = placedFacilities.length - 1; i >= 0; i--) {
        const fac = placedFacilities[i];
        if (Math.hypot(fac.x - wx, fac.z - wz) <= radius) {
          demolishFacility(fac.id);
          removed++;
        }
      }
      return removed;
    }

    /* ----------------------------------------------------------------------
       4. Propagação de Energia & Água pela Rede de Estradas Conectadas (BFS)
       ---------------------------------------------------------------------- */
    let lastRoadVer = -1;
    let poweredSegIds = new Set();
    let wateredSegIds = new Set();
    let networkStats = {
      powerSupply: 0,
      waterSupply: 0,
      powerUpkeep: 0,
      waterUpkeep: 0,
      serviceUpkeep: 0
    };

    function collectConnectedSegmentsFrom(startSegId, originX, originZ, maxRadius) {
      const visitedSegs = new Set();
      const startSeg = roadSystem.segments.get(startSegId);
      if (!startSeg) return visitedSegs;

      const queueNodes = [startSeg.startNode, startSeg.endNode];
      const visitedNodes = new Set([startSeg.startNode.id, startSeg.endNode.id]);
      visitedSegs.add(startSeg.id);

      while (queueNodes.length > 0) {
        const node = queueNodes.shift();
        for (const sid of node.segments) {
          if (visitedSegs.has(sid)) continue;
          const seg = roadSystem.segments.get(sid);
          if (!seg) continue;

          // Verifica se o segmento está dentro do alcance da fonte conectada pela rede viária
          const midX = (seg.startNode.x + seg.endNode.x) * 0.5;
          const midZ = (seg.startNode.z + seg.endNode.z) * 0.5;
          const dStart = Math.hypot(seg.startNode.x - originX, seg.startNode.z - originZ);
          const dEnd = Math.hypot(seg.endNode.x - originX, seg.endNode.z - originZ);
          const dMid = Math.hypot(midX - originX, midZ - originZ);

          if (Math.min(dStart, dEnd, dMid) <= maxRadius) {
            visitedSegs.add(sid);
            for (const nextN of [seg.startNode, seg.endNode]) {
              if (!visitedNodes.has(nextN.id)) {
                visitedNodes.add(nextN.id);
                queueNodes.push(nextN);
              }
            }
          }
        }
      }
      return visitedSegs;
    }

    function recomputeCoverage() {
      poweredSegIds = new Set();
      wateredSegIds = new Set();

      let powerSupply = 0;
      let waterSupply = 0;
      let powerUpkeep = 0;
      let waterUpkeep = 0;
      let serviceUpkeep = 0;

      // Remove instalações cujas estradas de apoio foram demolidas? Melhor: mantém instaladas mas reconecta se houver via próxima!
      for (const fac of placedFacilities) {
        if (!roadSystem.segments.has(fac.segId)) {
          const near = roadSystem.findNearestSegment(fac.x, fac.z, 12.0);
          fac.segId = near ? near.id : null;
        }

        if (fac.def.utilityType === 'power') {
          powerSupply += fac.def.powerSupply;
          powerUpkeep += fac.def.upkeepPerMin;
          if (fac.segId) {
            const reach = collectConnectedSegmentsFrom(fac.segId, fac.x, fac.z, fac.def.radius);
            for (const sid of reach) poweredSegIds.add(sid);
          }
        } else if (fac.def.utilityType === 'water') {
          waterSupply += fac.def.waterSupply;
          waterUpkeep += fac.def.upkeepPerMin;
          if (fac.segId) {
            const reach = collectConnectedSegmentsFrom(fac.segId, fac.x, fac.z, fac.def.radius);
            for (const sid of reach) wateredSegIds.add(sid);
          }
        } else {
          serviceUpkeep += fac.def.upkeepPerMin;
        }
      }

      networkStats = {
        powerSupply,
        waterSupply,
        powerUpkeep,
        waterUpkeep,
        serviceUpkeep
      };
      lastRoadVer = roadSystem.getVersion();
    }

    // Avalia se um lote recebe Energia, Água (via estrada conectada + alcance) e bônus de Serviços Públicos
    function evaluateLotCoverage(lot, totalPowerDemand = 0, totalWaterDemand = 0) {
      if (roadSystem.getVersion() !== lastRoadVer) recomputeCoverage();

      const hasPowerCap = networkStats.powerSupply > 0 && networkStats.powerSupply >= totalPowerDemand * 0.85;
      const hasWaterCap = networkStats.waterSupply > 0 && networkStats.waterSupply >= totalWaterDemand * 0.85;

      let hasPower = false;
      let hasWater = false;

      if (hasPowerCap && poweredSegIds.has(lot.segId)) {
        for (const fac of placedFacilities) {
          if (fac.def.utilityType === 'power' && Math.hypot(fac.x - lot.x, fac.z - lot.z) <= fac.def.radius + 6.0) {
            hasPower = true;
            break;
          }
        }
      }

      if (hasWaterCap && wateredSegIds.has(lot.segId)) {
        for (const fac of placedFacilities) {
          if (fac.def.utilityType === 'water' && Math.hypot(fac.x - lot.x, fac.z - lot.z) <= fac.def.radius + 6.0) {
            hasWater = true;
            break;
          }
        }
      }

      let hasHealth = false;
      let hasPolice = false;
      let hasPark = false;
      let pollutionPenalty = 0;

      for (const fac of placedFacilities) {
        const dist = Math.hypot(fac.x - lot.x, fac.z - lot.z);
        if (fac.def.utilityType === 'service' && dist <= fac.def.radius) {
          if (fac.def.serviceKind === 'health') hasHealth = true;
          else if (fac.def.serviceKind === 'police') hasPolice = true;
          else if (fac.def.serviceKind === 'park') hasPark = true;
        }
        // Usina Termelétrica reduz levemente a satisfação/valor de terrenos residenciais próximos
        if (lot.zone === 'res' && fac.def.pollutionRadius && dist <= fac.def.pollutionRadius) {
          const factor = 1.0 - dist / fac.def.pollutionRadius;
          pollutionPenalty = Math.max(pollutionPenalty, Math.round(10 + factor * 14));
        }
      }

      const serviceScore = (hasHealth ? 1 : 0) + (hasPolice ? 1 : 0) + (hasPark ? 1 : 0);
      let satisfaction = 45;
      if (hasPower) satisfaction += 15;
      else satisfaction -= 20;
      if (hasWater) satisfaction += 15;
      else satisfaction -= 20;
      satisfaction += serviceScore * 8.5 - pollutionPenalty;

      return {
        hasPower,
        hasWater,
        hasHealth,
        hasPolice,
        hasPark,
        serviceBonus: Math.max(-0.22, serviceScore * 0.35 - (pollutionPenalty > 0 ? 0.25 : 0)),
        satisfaction: clamp(Math.round(satisfaction), 10, 100)
      };
    }

    function computeRoadUpkeepPerMin() {
      let total = 0;
      for (const seg of roadSystem.segments.values()) {
        const spec = roadSystem.getSegmentSpec(seg);
        const rate = spec.id === 'road-small' ? 0.32 : spec.id === 'road-medium' ? 0.58 : 0.85;
        const landM = Math.max(0, seg.profile.totalLen - seg.profile.bridgeLength);
        total += landM * rate + seg.profile.bridgeLength * rate * 1.45;
      }
      return Math.round(total);
    }

    function update(dt, simSpeed) {
      if (roadSystem.getVersion() !== lastRoadVer) recomputeCoverage();
      const spinRate = simSpeed === 0 ? 0.15 : simSpeed === 1 ? 1.55 : simSpeed === 2 ? 2.4 : 3.4;
      const smokeRate = simSpeed === 0 ? 0.05 : simSpeed === 1 ? 0.22 : simSpeed === 2 ? 0.36 : 0.52;

      for (const fac of placedFacilities) {
        if (fac.rotorPivot) {
          fac.rotorPivot.rotation.z -= dt * spinRate;
        }
        if (fac.smokePuffs && fac.smokePuffs.length > 0) {
          for (const p of fac.smokePuffs) {
            p.phase = (p.phase + dt * smokeRate) % 1.0;
            const s = 0.55 + p.phase * 1.45;
            p.mesh.position.set(
              p.originX + Math.sin(p.phase * Math.PI * 2) * 0.35 + p.phase * 0.9,
              p.originY + p.phase * p.maxRise,
              p.originZ + p.phase * 0.45
            );
            p.mesh.scale.set(s, s * 0.82, s);
          }
        }
      }
    }

    function setNightFactor(nf) {
      const n = clamp(nf, 0, 1);
      matGlass.emissive = matGlass.emissive || new THREE.Color(0xffdfa0);
      matGlass.emissive.setHex(0xffdfa0);
      matGlass.emissiveIntensity = n * 1.15;
    }

    function clearAll() {
      for (let i = placedFacilities.length - 1; i >= 0; i--) {
        demolishFacility(placedFacilities[i].id);
      }
      clearPreview();
    }

    return {
      FACILITY_DEFS,
      servicesGroup,
      placedFacilities,
      evaluatePlacement,
      updatePreview,
      clearPreview,
      placeFacility,
      findFacilityNear,
      setDemolishHighlight,
      demolishFacility,
      demolishInRadius,
      recomputeCoverage,
      evaluateLotCoverage,
      computeRoadUpkeepPerMin,
      getNetworkStats: () => networkStats,
      setNightFactor,
      clearAll,
      update
    };
  }

  window.MiniSkylines.Services = {
    FACILITY_DEFS,
    createServicesSystem
  };
})();
