/* ==========================================================================
   MiniSkylines — Modo Pilotar (5 Veículos: Sedan, Off-Road, Esportivo, Avião, Barco)
   - WASD / Setas: Acelerar, Frear/Ré e Esterçar
   - Shift: Turbo (Carros/Barco) ou Subir (Avião)
   - Espaço: Freio de Mão/Drift (Carros) ou Descer (Avião)
   - Tab: Trocar Veículo | C: Câmera | V: Cor | R: Reposicionar | E/H: Buzina
   - Esc: Sair do Modo Pilotar
   ========================================================================== */
(function () {
  window.MiniSkylines = window.MiniSkylines || {};

  const CAR_PALETTE = [
    { name: 'Azul Safira', hex: 0x1d4e89 },
    { name: 'Vermelho Carmim', hex: 0x9b2226 },
    { name: 'Prata Titânio', hex: 0x9aa5b1 },
    { name: 'Cinza Grafite', hex: 0x2d343e },
    { name: 'Verde Britânico', hex: 0x1f4e3d }
  ];

  const VEHICLE_ORDER = ['sedan', 'offroad', 'sport', 'plane', 'boat'];

  const VEHICLE_DEFS = {
    sedan: {
      id: 'sedan',
      name: 'Sedan',
      domain: 'ground',
      gears: 3,
      maxRoad: 42.0,       // ~151 km/h
      maxRoadTurbo: 50.0,  // ~180 km/h
      maxOffroad: 22.0,    // ~79 km/h
      maxOffroadTurbo: 27.0,
      maxReverse: -11.0,
      accel: 9.2,
      accelTurbo: 13.0,
      dragRoad: 3.4,
      dragOffroad: 6.5,
      wheelRadius: 0.36,
      chaseDist: 11.2,
      hoodOffset: { fwd: 0.65, y: 1.55 }
    },
    offroad: {
      id: 'offroad',
      name: 'Off-Road 4x4',
      domain: 'ground',
      gears: 3,
      maxRoad: 40.0,       // ~144 km/h
      maxRoadTurbo: 47.5,  // ~171 km/h
      maxOffroad: 39.0,    // ~140 km/h (muito mais rápido na terra)
      maxOffroadTurbo: 46.5,
      maxReverse: -12.0,
      accel: 10.6,
      accelTurbo: 14.8,
      dragRoad: 3.6,
      dragOffroad: 3.8,
      wheelRadius: 0.48,
      chaseDist: 12.2,
      hoodOffset: { fwd: 0.72, y: 1.92 }
    },
    sport: {
      id: 'sport',
      name: 'Esportivo',
      domain: 'ground',
      gears: 4,
      maxRoad: 72.22,      // ~260 km/h
      maxRoadTurbo: 83.33, // 300 km/h máximo
      maxOffroad: 18.0,    // ~65 km/h
      maxOffroadTurbo: 23.0,
      maxReverse: -13.0,
      accel: 14.0,
      accelTurbo: 20.5,
      dragRoad: 2.9,
      dragOffroad: 8.8,
      wheelRadius: 0.34,
      chaseDist: 11.6,
      hoodOffset: { fwd: 0.68, y: 1.28 }
    },
    plane: {
      id: 'plane',
      name: 'Avião',
      domain: 'air',
      gears: 1,
      maxSpeed: 72.0,      // ~259 km/h
      takeoffSpeed: 16.5,
      maxAlt: 125.0,
      accel: 12.2,
      chaseDist: 17.5,
      hoodOffset: { fwd: 1.35, y: 2.25 }
    },
    boat: {
      id: 'boat',
      name: 'Barco',
      domain: 'water',
      gears: 1,
      maxWater: 36.0,      // ~130 km/h
      maxWaterTurbo: 46.0, // ~166 km/h
      maxReverse: -10.0,
      accel: 8.8,
      accelTurbo: 13.0,
      dragWater: 3.2,
      chaseDist: 12.8,
      hoodOffset: { fwd: 0.55, y: 1.48 }
    }
  };

  function createDriveMode(THREE, world, roadSystem, domElement, camera) {
    const { clamp, lerp } = window.MiniSkylines.Noise;

    const driveGroup = new THREE.Group();
    driveGroup.name = 'PlayerDriveVehicle';
    driveGroup.visible = false;

    const carRoot = new THREE.Group();
    const carBodyTilt = new THREE.Group();
    carRoot.add(carBodyTilt);
    driveGroup.add(carRoot);

    /* ----------------------------------------------------------------------
       Materiais Compartilhados (trocar cor funciona em todos os 5 veículos)
       ---------------------------------------------------------------------- */
    let colorIdx = 0;
    const paintMat = new THREE.MeshStandardMaterial({
      color: CAR_PALETTE[colorIdx].hex,
      roughness: 0.28,
      metalness: 0.42
    });
    const whiteHullMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.32,
      metalness: 0.18
    });
    const darkTrimMat = new THREE.MeshStandardMaterial({
      color: 0x1d2229,
      roughness: 0.72,
      metalness: 0.15
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x162432,
      roughness: 0.08,
      metalness: 0.82
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.3,
      metalness: 0.78
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x17191d,
      roughness: 0.9,
      metalness: 0.05
    });
    const headlightMat = new THREE.MeshStandardMaterial({
      color: 0xfff8e6,
      emissive: 0xfff1c9,
      emissiveIntensity: 0.4,
      roughness: 0.2
    });
    const taillightMat = new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      emissive: 0xff2222,
      emissiveIntensity: 0.25,
      roughness: 0.25
    });
    const navGreenMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 1.6,
      roughness: 0.2
    });
    const navRedMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.6,
      roughness: 0.2
    });
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfff3cc,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    const wakeMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    function addPartTo(parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, cast = true) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.castShadow = cast;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    }

    function taperedBox(w, h, d, topScaleX, topScaleZ) {
      const geo = new THREE.BoxGeometry(w, h, d);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        if (pos.getY(i) > 0) {
          pos.setX(i, pos.getX(i) * topScaleX);
          pos.setZ(i, pos.getZ(i) * topScaleZ);
        }
      }
      geo.computeVertexNormals();
      return geo;
    }

    function buildWheelSet(parent, coords, radius, width) {
      const pivots = [];
      const spins = [];
      const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 12);
      tireGeo.rotateZ(Math.PI / 2);
      const rimGeo = new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width + 0.02, 10);
      rimGeo.rotateZ(Math.PI / 2);
      for (const wc of coords) {
        const pivot = new THREE.Group();
        pivot.position.set(wc.x, radius, wc.z);
        const spinGroup = new THREE.Group();
        const tire = new THREE.Mesh(tireGeo, tireMat);
        tire.castShadow = true;
        const rim = new THREE.Mesh(rimGeo, rimMat);
        spinGroup.add(tire);
        spinGroup.add(rim);
        pivot.add(spinGroup);
        parent.add(pivot);
        pivots.push({ pivot, front: wc.front });
        spins.push(spinGroup);
      }
      return { pivots, spins };
    }

    // Feixes de farol noturnos (compartilhados pelos veículos terrestres e barco)
    const beamsGroup = new THREE.Group();
    const beamGeo = new THREE.PlaneGeometry(1.6, 11.5);
    beamGeo.rotateX(-Math.PI / 2);
    const beamL = new THREE.Mesh(beamGeo, beamMat);
    beamL.position.set(-0.58, 0.18, 7.8);
    beamL.renderOrder = 4;
    beamsGroup.add(beamL);
    const beamR = new THREE.Mesh(beamGeo, beamMat);
    beamR.position.set(0.58, 0.18, 7.8);
    beamR.renderOrder = 4;
    beamsGroup.add(beamR);
    carBodyTilt.add(beamsGroup);

    const vehicleModels = {};
    const vehicleWheels = {};

    /* --- 1. SEDAN URBANO --- */
    const sedanBody = new THREE.Group();
    addPartTo(sedanBody, new THREE.BoxGeometry(1.88, 0.30, 4.24), darkTrimMat, 0, 0.44, 0);
    addPartTo(sedanBody, new THREE.BoxGeometry(1.90, 0.44, 4.18), paintMat, 0, 0.74, 0.02);
    addPartTo(sedanBody, new THREE.BoxGeometry(1.76, 0.16, 1.38), paintMat, 0, 0.97, 1.24, 0.08, 0, 0);
    addPartTo(sedanBody, taperedBox(1.62, 0.48, 2.08, 0.84, 0.66), paintMat, 0, 1.19, -0.18);
    addPartTo(sedanBody, taperedBox(1.40, 0.39, 2.08, 0.81, 0.72), glassMat, 0, 1.185, -0.18, 0, 0, 0, false);
    addPartTo(sedanBody, taperedBox(1.66, 0.35, 1.54, 0.88, 0.74), glassMat, 0, 1.18, -0.18, 0, 0, 0, false);
    addPartTo(sedanBody, new THREE.BoxGeometry(0.18, 0.10, 0.14), paintMat, 0.96, 1.00, 0.50);
    addPartTo(sedanBody, new THREE.BoxGeometry(0.18, 0.10, 0.14), paintMat, -0.96, 1.00, 0.50);
    addPartTo(sedanBody, new THREE.BoxGeometry(1.66, 0.06, 0.24), darkTrimMat, 0, 1.02, -1.96);
    addPartTo(sedanBody, new THREE.BoxGeometry(0.84, 0.18, 0.06), darkTrimMat, 0, 0.67, 2.112, 0, 0, 0, false);
    addPartTo(sedanBody, new THREE.BoxGeometry(0.34, 0.13, 0.06), headlightMat, 0.66, 0.78, 2.115, 0, 0, 0, false);
    addPartTo(sedanBody, new THREE.BoxGeometry(0.34, 0.13, 0.06), headlightMat, -0.66, 0.78, 2.115, 0, 0, 0, false);
    addPartTo(sedanBody, new THREE.BoxGeometry(1.68, 0.13, 0.08), taillightMat, 0, 0.80, -2.09, 0, 0, 0, false);
    carBodyTilt.add(sedanBody);
    const sedanWheelGroup = new THREE.Group();
    carRoot.add(sedanWheelGroup);
    vehicleModels.sedan = sedanBody;
    vehicleWheels.sedan = {
      group: sedanWheelGroup,
      ...buildWheelSet(
        sedanWheelGroup,
        [
          { x: 0.90, z: 1.32, front: true },
          { x: -0.90, z: 1.32, front: true },
          { x: 0.90, z: -1.30, front: false },
          { x: -0.90, z: -1.30, front: false }
        ],
        0.36,
        0.26
      )
    };

    /* --- 2. JIPE OFF-ROAD 4x4 --- */
    const offroadBody = new THREE.Group();
    offroadBody.visible = false;
    // Chassi elevado + para-choques reforçados e quebra-mato
    addPartTo(offroadBody, new THREE.BoxGeometry(2.04, 0.34, 4.38), darkTrimMat, 0, 0.66, 0);
    addPartTo(offroadBody, new THREE.BoxGeometry(1.96, 0.56, 4.12), paintMat, 0, 1.05, 0.02);
    // Para-lamas alargados
    addPartTo(offroadBody, new THREE.BoxGeometry(2.22, 0.16, 1.15), darkTrimMat, 0, 0.96, 1.34);
    addPartTo(offroadBody, new THREE.BoxGeometry(2.22, 0.16, 1.15), darkTrimMat, 0, 0.96, -1.30);
    // Cabine quadrada estilo 4x4 + rack de teto + barra de LED
    addPartTo(offroadBody, taperedBox(1.82, 0.68, 2.38, 0.94, 0.92), paintMat, 0, 1.62, -0.34);
    addPartTo(offroadBody, taperedBox(1.58, 0.48, 2.40, 0.92, 0.93), glassMat, 0, 1.62, -0.34, 0, 0, 0, false);
    addPartTo(offroadBody, taperedBox(1.86, 0.44, 1.98, 0.94, 0.94), glassMat, 0, 1.62, -0.34, 0, 0, 0, false);
    addPartTo(offroadBody, new THREE.BoxGeometry(1.52, 0.08, 1.85), darkTrimMat, 0, 2.02, -0.38);
    addPartTo(offroadBody, new THREE.BoxGeometry(1.16, 0.11, 0.10), headlightMat, 0, 2.05, 0.58, 0, 0, 0, false);
    // Quebra-mato dianteiro e grade
    addPartTo(offroadBody, new THREE.BoxGeometry(1.52, 0.32, 0.14), darkTrimMat, 0, 0.90, 2.20);
    addPartTo(offroadBody, new THREE.BoxGeometry(0.92, 0.24, 0.08), darkTrimMat, 0, 1.05, 2.09, 0, 0, 0, false);
    // Faróis redondos/quadrados altos e lanternas
    addPartTo(offroadBody, new THREE.BoxGeometry(0.32, 0.22, 0.08), headlightMat, 0.68, 1.08, 2.10, 0, 0, 0, false);
    addPartTo(offroadBody, new THREE.BoxGeometry(0.32, 0.22, 0.08), headlightMat, -0.68, 1.08, 2.10, 0, 0, 0, false);
    addPartTo(offroadBody, new THREE.BoxGeometry(0.28, 0.30, 0.08), taillightMat, 0.78, 1.08, -2.06, 0, 0, 0, false);
    addPartTo(offroadBody, new THREE.BoxGeometry(0.28, 0.30, 0.08), taillightMat, -0.78, 1.08, -2.06, 0, 0, 0, false);
    // Estepe traseiro montado na tampa
    const spareTire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.24, 12), tireMat);
    spareTire.rotation.x = Math.PI / 2;
    spareTire.position.set(0, 1.15, -2.18);
    spareTire.castShadow = true;
    offroadBody.add(spareTire);
    carBodyTilt.add(offroadBody);
    const offroadWheelGroup = new THREE.Group();
    offroadWheelGroup.visible = false;
    carRoot.add(offroadWheelGroup);
    vehicleModels.offroad = offroadBody;
    vehicleWheels.offroad = {
      group: offroadWheelGroup,
      ...buildWheelSet(
        offroadWheelGroup,
        [
          { x: 1.02, z: 1.34, front: true },
          { x: -1.02, z: 1.34, front: true },
          { x: 1.02, z: -1.30, front: false },
          { x: -1.02, z: -1.30, front: false }
        ],
        0.48,
        0.34
      )
    };

    /* --- 3. CARRO ESPORTIVO (SUPERCAR LOW-POLY) --- */
    const sportBody = new THREE.Group();
    sportBody.visible = false;
    // Chassi baixo e largo + difusor traseiro
    addPartTo(sportBody, new THREE.BoxGeometry(2.08, 0.22, 4.46), darkTrimMat, 0, 0.34, 0);
    addPartTo(sportBody, new THREE.BoxGeometry(2.06, 0.36, 4.38), paintMat, 0, 0.58, 0.02);
    // Frente em cunha aerodinâmica
    addPartTo(sportBody, taperedBox(1.94, 0.22, 1.65, 0.90, 0.72), paintMat, 0, 0.78, 1.28, 0.12, 0, 0);
    // Cabine baixa e alongada
    addPartTo(sportBody, taperedBox(1.56, 0.40, 2.02, 0.76, 0.54), paintMat, 0, 0.96, -0.10);
    addPartTo(sportBody, taperedBox(1.36, 0.33, 2.04, 0.74, 0.62), glassMat, 0, 0.955, -0.10, 0, 0, 0, false);
    addPartTo(sportBody, taperedBox(1.60, 0.28, 1.38, 0.80, 0.65), glassMat, 0, 0.95, -0.10, 0, 0, 0, false);
    // Entradas de ar laterais
    addPartTo(sportBody, new THREE.BoxGeometry(0.10, 0.22, 0.86), darkTrimMat, 1.04, 0.58, -0.45);
    addPartTo(sportBody, new THREE.BoxGeometry(0.10, 0.22, 0.86), darkTrimMat, -1.04, 0.58, -0.45);
    // Aerofólio GT alto com suportes duplos
    addPartTo(sportBody, new THREE.BoxGeometry(0.08, 0.34, 0.18), darkTrimMat, 0.62, 0.92, -1.98);
    addPartTo(sportBody, new THREE.BoxGeometry(0.08, 0.34, 0.18), darkTrimMat, -0.62, 0.92, -1.98);
    addPartTo(sportBody, new THREE.BoxGeometry(2.04, 0.07, 0.34), paintMat, 0, 1.10, -2.02, -0.1, 0, 0);
    // Faróis afiados e faixa de LED traseira
    addPartTo(sportBody, new THREE.BoxGeometry(0.46, 0.09, 0.08), headlightMat, 0.68, 0.64, 2.21, 0, 0, 0, false);
    addPartTo(sportBody, new THREE.BoxGeometry(0.46, 0.09, 0.08), headlightMat, -0.68, 0.64, 2.21, 0, 0, 0, false);
    addPartTo(sportBody, new THREE.BoxGeometry(1.88, 0.10, 0.08), taillightMat, 0, 0.68, -2.20, 0, 0, 0, false);
    carBodyTilt.add(sportBody);
    const sportWheelGroup = new THREE.Group();
    sportWheelGroup.visible = false;
    carRoot.add(sportWheelGroup);
    vehicleModels.sport = sportBody;
    vehicleWheels.sport = {
      group: sportWheelGroup,
      ...buildWheelSet(
        sportWheelGroup,
        [
          { x: 0.98, z: 1.38, front: true },
          { x: -0.98, z: 1.38, front: true },
          { x: 1.00, z: -1.36, front: false },
          { x: -1.00, z: -1.36, front: false }
        ],
        0.34,
        0.30
      )
    };

    /* --- 4. AVIÃO MONOMOTOR --- */
    const planeBody = new THREE.Group();
    planeBody.visible = false;
    // Fuselagem principal (z: -2.10..+2.30) + nariz afilado (+Z) + cauda afilada (-Z) encaixados sem folga
    addPartTo(planeBody, new THREE.BoxGeometry(1.22, 1.08, 4.4), paintMat, 0, 1.24, 0.1);
    addPartTo(planeBody, taperedBox(1.20, 1.35, 1.06, 0.50, 0.52), whiteHullMat, 0, 1.24, 2.92, Math.PI / 2, 0, 0);
    addPartTo(planeBody, taperedBox(1.20, 2.40, 1.06, 0.34, 0.38), paintMat, 0, 1.24, -3.25, -Math.PI / 2, 0, 0);
    // Cockpit panorâmico
    addPartTo(planeBody, taperedBox(1.04, 0.52, 2.1, 0.78, 0.62), glassMat, 0, 1.92, 0.35, 0, 0, 0, false);
    // Asas principais largas com pontas pintadas e luzes de navegação
    addPartTo(planeBody, new THREE.BoxGeometry(9.6, 0.16, 1.65), whiteHullMat, 0, 1.22, 0.55);
    addPartTo(planeBody, new THREE.BoxGeometry(0.6, 0.22, 1.45), paintMat, 4.95, 1.28, 0.50, 0, 0, 0.18);
    addPartTo(planeBody, new THREE.BoxGeometry(0.6, 0.22, 1.45), paintMat, -4.95, 1.28, 0.50, 0, 0, -0.18);
    addPartTo(planeBody, new THREE.BoxGeometry(0.22, 0.16, 0.22), navGreenMat, 5.2, 1.34, 0.85, 0, 0, 0, false);
    addPartTo(planeBody, new THREE.BoxGeometry(0.22, 0.16, 0.22), navRedMat, -5.2, 1.34, 0.85, 0, 0, 0, false);
    // Estabilizador horizontal e leme vertical encaixados na ponta da cauda
    addPartTo(planeBody, new THREE.BoxGeometry(3.4, 0.12, 0.92), whiteHullMat, 0, 1.30, -3.95);
    addPartTo(planeBody, new THREE.BoxGeometry(0.16, 1.38, 1.10), paintMat, 0, 1.92, -3.95);
    // Trem de pouso fixo (3 rodinhas)
    addPartTo(planeBody, new THREE.BoxGeometry(0.10, 0.68, 0.12), darkTrimMat, 0.88, 0.58, 0.95, 0, 0, -0.2);
    addPartTo(planeBody, new THREE.BoxGeometry(0.10, 0.68, 0.12), darkTrimMat, -0.88, 0.58, 0.95, 0, 0, 0.2);
    addPartTo(planeBody, new THREE.BoxGeometry(0.10, 0.58, 0.12), darkTrimMat, 0, 0.52, 2.55);
    const pWheelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.18, 10);
    pWheelGeo.rotateZ(Math.PI / 2);
    addPartTo(planeBody, pWheelGeo, tireMat, 0.96, 0.24, 0.95);
    addPartTo(planeBody, pWheelGeo, tireMat, -0.96, 0.24, 0.95);
    addPartTo(planeBody, pWheelGeo, tireMat, 0, 0.24, 2.55);
    // Hélice dianteira giratória encaixada no nariz
    const propellerGroup = new THREE.Group();
    propellerGroup.position.set(0, 1.24, 3.60);
    addPartTo(propellerGroup, new THREE.CylinderGeometry(0.18, 0.22, 0.32, 10), darkTrimMat, 0, 0, 0.05, Math.PI / 2, 0, 0);
    addPartTo(propellerGroup, new THREE.BoxGeometry(2.25, 0.16, 0.05), darkTrimMat, 0, 0, 0.08);
    addPartTo(propellerGroup, new THREE.BoxGeometry(0.16, 2.25, 0.05), darkTrimMat, 0, 0, 0.08);
    planeBody.add(propellerGroup);
    carBodyTilt.add(planeBody);
    vehicleModels.plane = planeBody;

    /* --- 5. BARCO / LANCHA (SOMENTE ÁGUA — casco contínuo com proa pontuda) --- */
    const boatBody = new THREE.Group();
    boatBody.visible = false;

    function createBoatHullGeometry(halfWidth, sternZ, shoulderZ, bowZ, height) {
      // Shape no plano XY onde -y vira +Z (proa) após rotateX(-PI/2) e extrusão sobe em +Y
      const shape = new THREE.Shape();
      shape.moveTo(-halfWidth * 0.92, -sternZ);
      shape.lineTo(halfWidth * 0.92, -sternZ);
      shape.lineTo(halfWidth, -shoulderZ);
      shape.quadraticCurveTo(halfWidth * 0.65, -(shoulderZ + bowZ) * 0.5, 0, -bowZ);
      shape.quadraticCurveTo(-halfWidth * 0.65, -(shoulderZ + bowZ) * 0.5, -halfWidth, -shoulderZ);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 8 });
      geo.rotateX(-Math.PI / 2);
      geo.computeVertexNormals();
      return geo;
    }

    // Casco inferior branco + faixa superior pintada + convés da proa
    addPartTo(boatBody, createBoatHullGeometry(1.06, -2.25, 1.05, 3.15, 0.54), whiteHullMat, 0, 0.08, 0);
    addPartTo(boatBody, createBoatHullGeometry(1.12, -2.28, 1.08, 3.22, 0.24), paintMat, 0, 0.60, 0);
    addPartTo(boatBody, createBoatHullGeometry(0.96, 0.65, 1.15, 2.95, 0.08), whiteHullMat, 0, 0.82, 0);
    // Convés interno + bancos + para-brisa envolvente
    addPartTo(boatBody, new THREE.BoxGeometry(1.74, 0.12, 2.75), darkTrimMat, 0, 0.72, -0.65);
    addPartTo(boatBody, new THREE.BoxGeometry(1.52, 0.34, 0.54), whiteHullMat, 0, 0.92, -1.55);
    addPartTo(boatBody, taperedBox(1.82, 0.42, 0.86, 0.84, 0.52), glassMat, 0, 1.04, 0.78, 0, 0, 0, false);
    // Motor de popa na traseira (-Z)
    addPartTo(boatBody, new THREE.BoxGeometry(0.46, 0.72, 0.58), darkTrimMat, 0, 0.78, -2.55);
    addPartTo(boatBody, new THREE.BoxGeometry(0.36, 0.55, 0.22), rimMat, 0, 0.28, -2.62);
    // Luzes de navegação e farol de proa
    addPartTo(boatBody, new THREE.BoxGeometry(0.24, 0.12, 0.14), headlightMat, 0, 0.94, 2.55, 0, 0, 0, false);
    addPartTo(boatBody, new THREE.BoxGeometry(0.14, 0.12, 0.14), navGreenMat, 1.05, 0.90, 1.15, 0, 0, 0, false);
    addPartTo(boatBody, new THREE.BoxGeometry(0.14, 0.12, 0.14), navRedMat, -1.05, 0.90, 1.15, 0, 0, 0, false);
    // Rastro de espuma na água atrás da popa
    const wakeGeo = new THREE.PlaneGeometry(2.8, 7.2);
    wakeGeo.rotateX(-Math.PI / 2);
    const wakeMesh = new THREE.Mesh(wakeGeo, wakeMat);
    wakeMesh.position.set(0, 0.08, -6.2);
    wakeMesh.renderOrder = 3;
    boatBody.add(wakeMesh);
    carBodyTilt.add(boatBody);
    vehicleModels.boat = boatBody;

    /* ----------------------------------------------------------------------
       Estado da Física & Câmera de Perseguição
       ---------------------------------------------------------------------- */
    const state = {
      active: false,
      vehicleType: 'sedan',
      x: 0,
      y: 2,
      z: 0,
      yaw: 0,
      pitch: 0,
      roll: 0,
      speed: 0,      // m/s
      steerAngle: 0, // rad
      wheelSpin: 0,
      propSpin: 0,
      wavePhase: 0,
      onRoad: false,
      isBridge: false,
      inWater: false,
      airborne: false,
      altitude: 0,
      nightFactor: 0,
      camView: 'chase', // 'chase' | 'hood'
      chaseYaw: 0,
      orbitOffset: 0,
      orbitPitch: 0.26,
      isOrbiting: false,
      lastMouseX: 0,
      lastMouseY: 0,
      camX: 0,
      camY: 8,
      camZ: -12
    };

    const keys = new Set();
    let onStateChangeCallback = null;

    function syncVehicleMeshVisibility() {
      for (const id of VEHICLE_ORDER) {
        if (vehicleModels[id]) vehicleModels[id].visible = id === state.vehicleType;
        if (vehicleWheels[id]) vehicleWheels[id].group.visible = id === state.vehicleType;
      }
      beamsGroup.visible = state.vehicleType !== 'plane';
    }

    function sampleDriveSurface(wx, wz) {
      if (roadSystem && roadSystem.segments && roadSystem.segments.size > 0) {
        const seg = roadSystem.findNearestSegment(wx, wz, 8.2);
        if (seg) {
          const ax = seg.startNode.x;
          const az = seg.startNode.z;
          const bx = seg.endNode.x;
          const bz = seg.endNode.z;
          const vx = bx - ax;
          const vz = bz - az;
          const lenSq = vx * vx + vz * vz;
          if (lenSq > 0.01) {
            const t = clamp(((wx - ax) * vx + (wz - az) * vz) / lenSq, 0, 1);
            const px = ax + vx * t;
            const pz = az + vz * t;
            const dist = Math.hypot(wx - px, wz - pz);
            const spec = roadSystem.getSegmentSpec(seg);
            const halfW = spec.roadHalfW + spec.sidewalkW + 0.9;
            if (dist <= halfW) {
              const f = roadSystem.sampleFrameAlongSegment(seg, t * seg.profile.totalLen);
              return { y: f.y + 0.02, onRoad: true, isBridge: Boolean(f.isBridge), seg, frame: f };
            }
          }
        }
      }
      const gY = world.getTerrainHeight(wx, wz);
      return { y: gY, onRoad: false, isBridge: false, seg: null, frame: null };
    }

    function findNearestWaterPoint(refX, refZ) {
      const bound = world.WORLD_SIZE * 0.45;
      const waterDepthThreshold = world.WATER_LEVEL - 0.35;

      // 1. Verifica o próprio ponto de referência
      if (world.getTerrainHeight(refX, refZ) < waterDepthThreshold) {
        return { x: refX, z: refZ };
      }

      // 2. Busca em anéis concêntricos a partir da posição atual
      let best = null;
      let bestD = Infinity;
      for (let r = 10; r <= world.WORLD_SIZE * 0.55; r += 12) {
        const steps = Math.max(16, Math.round((2 * Math.PI * r) / 14));
        for (let i = 0; i < steps; i++) {
          const ang = (i / steps) * Math.PI * 2;
          const cx = refX + Math.cos(ang) * r;
          const cz = refZ + Math.sin(ang) * r;
          if (Math.abs(cx) > bound || Math.abs(cz) > bound) continue;
          if (world.getTerrainHeight(cx, cz) < waterDepthThreshold) {
            const d = Math.hypot(cx - refX, cz - refZ);
            if (d < bestD) {
              bestD = d;
              best = { x: cx, z: cz };
            }
          }
        }
        if (best) return best;
      }

      // 3. Fallback: centro do rio se existir
      if (world.getRiverData) {
        const rd = world.getRiverData(clamp(refZ, -bound, bound));
        if (rd && world.getTerrainHeight(rd.centerX, clamp(refZ, -bound, bound)) < world.WATER_LEVEL - 0.15) {
          return { x: rd.centerX, z: clamp(refZ, -bound, bound) };
        }
      }
      return null;
    }

    function placeOnNearestWater(refX = state.x, refZ = state.z) {
      const safeX = Number.isFinite(refX) ? refX : 0;
      const safeZ = Number.isFinite(refZ) ? refZ : 0;
      const pt = findNearestWaterPoint(safeX, safeZ);
      if (!pt) return false;

      state.x = pt.x;
      state.z = pt.z;
      state.y = world.WATER_LEVEL + 0.05;
      state.onRoad = false;
      state.isBridge = false;
      state.inWater = true;
      state.airborne = false;
      state.altitude = 0;

      // Alinha a proa do barco para a direção com água mais aberta
      let bestYaw = state.yaw;
      let bestOpen = -1;
      for (let i = 0; i < 12; i++) {
        const yaw = (i / 12) * Math.PI * 2;
        let openScore = 0;
        for (let dist = 8; dist <= 32; dist += 8) {
          const sx = pt.x + Math.sin(yaw) * dist;
          const sz = pt.z + Math.cos(yaw) * dist;
          if (world.getTerrainHeight(sx, sz) < world.WATER_LEVEL - 0.25) openScore += 1;
          else break;
        }
        if (openScore > bestOpen) {
          bestOpen = openScore;
          bestYaw = yaw;
        }
      }
      state.yaw = bestYaw;
      state.speed = 0;
      state.steerAngle = 0;
      state.pitch = 0;
      state.roll = 0;
      state.chaseYaw = state.yaw;
      state.orbitOffset = 0;
      syncCarTransform();

      const backX = state.x - Math.sin(state.yaw) * 12.8;
      const backZ = state.z - Math.cos(state.yaw) * 12.8;
      state.camX = backX;
      state.camY = state.y + 4.8;
      state.camZ = backZ;
      return true;
    }

    function placeOnNearestRoadOrGround(refX = state.x, refZ = state.z) {
      const safeX = Number.isFinite(refX) ? refX : 0;
      const safeZ = Number.isFinite(refZ) ? refZ : 0;
      if (state.vehicleType === 'boat') {
        return placeOnNearestWater(safeX, safeZ);
      }
      refX = safeX;
      refZ = safeZ;

      let placed = false;
      if (roadSystem && roadSystem.segments && roadSystem.segments.size > 0) {
        let bestSeg = null;
        let bestDist = Infinity;
        let bestT = 0.5;
        for (const seg of roadSystem.segments.values()) {
          const ax = seg.startNode.x;
          const az = seg.startNode.z;
          const bx = seg.endNode.x;
          const bz = seg.endNode.z;
          const vx = bx - ax;
          const vz = bz - az;
          const lenSq = vx * vx + vz * vz;
          if (lenSq < 1.0) continue;
          const t = clamp(((refX - ax) * vx + (refZ - az) * vz) / lenSq, 0.15, 0.85);
          const px = ax + vx * t;
          const pz = az + vz * t;
          const d = Math.hypot(refX - px, refZ - pz);
          if (d < bestDist) {
            bestDist = d;
            bestSeg = seg;
            bestT = t;
          }
        }
        if (bestSeg) {
          const f = roadSystem.sampleFrameAlongSegment(bestSeg, bestT * bestSeg.profile.totalLen);
          const spec = roadSystem.getSegmentSpec(bestSeg);
          const laneOff = state.vehicleType === 'plane' ? 0 : spec.roadHalfW * 0.45;
          state.x = f.x + f.rightX * laneOff;
          state.z = f.z + f.rightZ * laneOff;
          state.y = f.y + 0.02;
          state.yaw = Math.atan2(f.dirX, f.dirZ);
          state.onRoad = true;
          state.isBridge = Boolean(f.isBridge);
          placed = true;
        }
      }

      if (!placed) {
        let sx = clamp(refX, -world.WORLD_SIZE * 0.42, world.WORLD_SIZE * 0.42);
        let sz = clamp(refZ, -world.WORLD_SIZE * 0.42, world.WORLD_SIZE * 0.42);
        let sy = world.getTerrainHeight(sx, sz);
        if (sy < world.WATER_LEVEL + 0.35) {
          const r = world.getRiverData ? world.getRiverData(sz) : { centerX: 0, halfWidth: 22 };
          sx = r.centerX + (r.halfWidth || 22) + 18;
          sy = world.getTerrainHeight(sx, sz);
        }
        state.x = sx;
        state.z = sz;
        state.y = Math.max(sy, world.WATER_LEVEL + 0.2);
        state.yaw = 0;
        state.onRoad = false;
        state.isBridge = false;
      }

      if (state.vehicleType === 'plane') {
        // Inicia o avião já em voo de cruzeiro suave acima da cidade para decolagem imediata
        const groundY = Math.max(world.WATER_LEVEL, world.getTerrainHeight(state.x, state.z));
        state.y = groundY + 26.0;
        state.speed = 28.0;
        state.airborne = true;
        state.altitude = 26.0;
      } else {
        state.speed = 0;
        state.airborne = false;
        state.altitude = 0;
      }

      state.inWater = false;
      state.steerAngle = 0;
      state.pitch = 0;
      state.roll = 0;
      state.chaseYaw = state.yaw;
      state.orbitOffset = 0;
      syncCarTransform();

      const def = VEHICLE_DEFS[state.vehicleType];
      const backDist = def ? def.chaseDist : 11.5;
      state.camX = state.x - Math.sin(state.yaw) * backDist;
      state.camY = state.y + 4.8;
      state.camZ = state.z - Math.cos(state.yaw) * backDist;
      return true;
    }

    function setVehicleType(typeId) {
      if (!VEHICLE_DEFS[typeId]) return { ok: false, name: '' };
      const prevType = state.vehicleType;
      state.vehicleType = typeId;
      syncVehicleMeshVisibility();

      if (typeId === 'boat') {
        const ok = placeOnNearestWater(state.x, state.z);
        if (!ok) {
          state.vehicleType = prevType;
          syncVehicleMeshVisibility();
          return { ok: false, reason: 'no_water', name: VEHICLE_DEFS[prevType].name };
        }
      } else if (typeId === 'plane') {
        const groundY = Math.max(world.WATER_LEVEL, world.getTerrainHeight(state.x, state.z));
        if (state.y < groundY + 14.0) {
          state.y = groundY + 24.0;
        }
        state.speed = Math.max(state.speed, 28.0);
        state.airborne = true;
        state.inWater = false;
        state.pitch = 0;
        state.roll = 0;
        syncCarTransform();
      } else {
        // Veículo terrestre: se estava no barco (água) ou no avião (ar), pousa na estrada/terra próxima
        const surf = sampleDriveSurface(state.x, state.z);
        if (prevType === 'boat' || prevType === 'plane' || (!surf.onRoad && surf.y < world.WATER_LEVEL + 0.1)) {
          placeOnNearestRoadOrGround(state.x, state.z);
        } else {
          state.y = surf.y;
          state.airborne = false;
          state.inWater = false;
          state.altitude = 0;
          state.roll = 0;
          carBodyTilt.rotation.z = 0;
          syncCarTransform();
        }
      }

      if (window.MiniSkylines.audio) {
        window.MiniSkylines.audio.playCarStart(state.vehicleType);
      }
      if (onStateChangeCallback) onStateChangeCallback(state.active, getTelemetry());
      return { ok: true, id: typeId, name: VEHICLE_DEFS[typeId].name };
    }

    function cycleVehicleType(dir = 1) {
      const idx = VEHICLE_ORDER.indexOf(state.vehicleType);
      for (let step = 1; step <= VEHICLE_ORDER.length; step++) {
        const nextId = VEHICLE_ORDER[(idx + dir * step + VEHICLE_ORDER.length * 2) % VEHICLE_ORDER.length];
        const res = setVehicleType(nextId);
        if (res.ok) return res;
      }
      return { ok: false, name: VEHICLE_DEFS[state.vehicleType].name };
    }

    function syncCarTransform() {
      carRoot.position.set(state.x, state.y, state.z);
      carRoot.rotation.set(state.pitch, state.yaw, state.roll, 'YXZ');
    }

    function enter(refX, refZ) {
      state.active = true;
      keys.clear();
      clearVirtualInput();
      syncVehicleMeshVisibility();
      driveGroup.visible = true;
      if (!placeOnNearestRoadOrGround(refX, refZ) && state.vehicleType === 'boat') {
        state.vehicleType = 'sedan';
        syncVehicleMeshVisibility();
        placeOnNearestRoadOrGround(refX, refZ);
      }
      if (onStateChangeCallback) onStateChangeCallback(true, getTelemetry());
    }

    function exit() {
      if (!state.active) return { x: state.x, z: state.z };
      state.active = false;
      state.isOrbiting = false;
      keys.clear();
      clearVirtualInput();
      driveGroup.visible = false;
      if (onStateChangeCallback) onStateChangeCallback(false, getTelemetry());
      return { x: state.x, z: state.z };
    }

    const virtualInput = {
      forward: false,
      backward: false,
      left: false,
      right: false,
      handbrake: false,
      turbo: false,
      rollLeft: false,
      rollRight: false
    };

    function clearVirtualInput() {
      virtualInput.forward = false;
      virtualInput.backward = false;
      virtualInput.left = false;
      virtualInput.right = false;
      virtualInput.handbrake = false;
      virtualInput.turbo = false;
      virtualInput.rollLeft = false;
      virtualInput.rollRight = false;
    }

    function setVirtualControl(key, pressed) {
      if (key in virtualInput) {
        virtualInput[key] = Boolean(pressed);
      }
    }

    function toggleCameraView() {
      state.camView = state.camView === 'chase' ? 'hood' : 'chase';
      state.orbitOffset = 0;
      if (onStateChangeCallback) onStateChangeCallback(state.active, getTelemetry());
    }

    function cycleCarColor() {
      colorIdx = (colorIdx + 1) % CAR_PALETTE.length;
      paintMat.color.setHex(CAR_PALETTE[colorIdx].hex);
      return CAR_PALETTE[colorIdx].name;
    }

    function setNightFactor(nf) {
      state.nightFactor = clamp(nf, 0, 1);
      headlightMat.emissiveIntensity = 0.4 + state.nightFactor * 4.5;
      beamMat.opacity = Math.max(0, (state.nightFactor - 0.25) / 0.75) * 0.24;
    }

    function getTelemetry() {
      const def = VEHICLE_DEFS[state.vehicleType] || VEHICLE_DEFS.sedan;
      const maxRefMs =
        def.domain === 'air'
          ? def.maxSpeed
          : def.domain === 'water'
          ? def.maxWater
          : def.maxRoad;
      let metaLabel = `${def.name} • ${state.camView === 'chase' ? '3ª Pessoa' : 'Cabine'}`;
      if (state.vehicleType === 'plane') {
        metaLabel = `${def.name} • Alt ${Math.round(state.altitude)}m`;
      } else if (state.vehicleType === 'boat') {
        metaLabel = `${def.name} • Água`;
      }
      return {
        vehicleType: state.vehicleType,
        vehicleName: def.name,
        gears: def.gears || 3,
        maxKmh: Math.round(maxRefMs * 3.6),
        speedKmh: Math.round(Math.abs(state.speed) * 3.6),
        altitude: Math.round(state.altitude),
        camLabel: metaLabel,
        onRoad: state.onRoad,
        isBridge: state.isBridge,
        inWater: state.inWater,
        airborne: state.airborne,
        colorName: CAR_PALETTE[colorIdx].name,
        accelerating: Boolean(state.accelerating),
        turbo: Boolean(state.turbo),
        drifting: Boolean(state.drifting),
        reverse: state.speed < -0.35
      };
    }

    // Eventos de teclado e órbita com botão direito durante o Modo Pilotar
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('keydown', (e) => {
        if (!state.active) return;
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) {
          return;
        }
        keys.add(e.code);
        if (
          e.code === 'Space' ||
          e.code === 'Tab' ||
          e.code === 'ArrowUp' ||
          e.code === 'ArrowDown' ||
          e.code === 'ArrowLeft' ||
          e.code === 'ArrowRight'
        ) {
          e.preventDefault();
        }
        if (e.code === 'Tab') {
          cycleVehicleType(1);
        } else if (e.code === 'KeyC') {
          toggleCameraView();
        } else if (e.code === 'KeyV') {
          cycleCarColor();
          if (window.MiniSkylines.audio) window.MiniSkylines.audio.playUiClick();
        } else if (e.code === 'KeyR') {
          placeOnNearestRoadOrGround(state.x, state.z);
          if (window.MiniSkylines.audio) window.MiniSkylines.audio.playSnap();
        } else if (e.code === 'KeyH') {
          if (window.MiniSkylines.audio) window.MiniSkylines.audio.playCarHorn(state.vehicleType);
        } else if (e.code === 'KeyE' && state.vehicleType !== 'plane') {
          if (window.MiniSkylines.audio) window.MiniSkylines.audio.playCarHorn(state.vehicleType);
        }
      });

      window.addEventListener('keyup', (e) => {
        keys.delete(e.code);
      });

      window.addEventListener('blur', () => {
        keys.clear();
        clearVirtualInput();
        state.isOrbiting = false;
      });
    }

    if (domElement && domElement.addEventListener) {
      domElement.addEventListener('mousedown', (e) => {
        if (!state.active || e.button !== 2) return;
        state.isOrbiting = true;
        state.lastMouseX = e.clientX;
        state.lastMouseY = e.clientY;
      });

      window.addEventListener('mousemove', (e) => {
        if (!state.active || !state.isOrbiting) return;
        const dx = e.clientX - state.lastMouseX;
        const dy = e.clientY - state.lastMouseY;
        state.lastMouseX = e.clientX;
        state.lastMouseY = e.clientY;
        state.orbitOffset -= dx * 0.0055;
        state.orbitPitch = clamp(state.orbitPitch + dy * 0.0035, 0.12, 0.72);
      });

      window.addEventListener('mouseup', (e) => {
        if (e.button === 2) state.isOrbiting = false;
      });

      domElement.addEventListener(
        'touchstart',
        (e) => {
          if (!state.active || e.touches.length !== 1) return;
          state.isOrbiting = true;
          state.lastMouseX = e.touches[0].clientX;
          state.lastMouseY = e.touches[0].clientY;
        },
        { passive: true }
      );

      domElement.addEventListener(
        'touchmove',
        (e) => {
          if (!state.active || !state.isOrbiting || e.touches.length !== 1) return;
          e.preventDefault();
          const t = e.touches[0];
          const dx = t.clientX - state.lastMouseX;
          const dy = t.clientY - state.lastMouseY;
          state.lastMouseX = t.clientX;
          state.lastMouseY = t.clientY;
          state.orbitOffset -= dx * 0.0065;
          state.orbitPitch = clamp(state.orbitPitch + dy * 0.004, 0.12, 0.72);
        },
        { passive: false }
      );

      domElement.addEventListener('touchend', () => {
        if (state.active) state.isOrbiting = false;
      });

      domElement.addEventListener('touchcancel', () => {
        if (state.active) state.isOrbiting = false;
      });
    }

    function updateGroundPhysics(def, stepDt, accelInput, steerInput, handbrake, turbo) {
      state.inWater = false;
      state.airborne = false;
      state.altitude = 0;
      state.accelerating = accelInput !== 0 && !handbrake;
      state.turbo = turbo && Math.abs(state.speed) > 1.5;
      state.drifting =
        (handbrake && Math.abs(state.speed) > 3.5) ||
        (Math.abs(steerInput) > 0 && Math.abs(state.speed) > 22.0);

      const maxForward = state.onRoad
        ? turbo ? def.maxRoadTurbo : def.maxRoad
        : turbo ? def.maxOffroadTurbo : def.maxOffroad;
      const accelRate = turbo ? def.accelTurbo : def.accel;
      const brakeRate = 32.0;
      const drag = state.onRoad ? def.dragRoad : def.dragOffroad;

      let braking = false;
      if (handbrake) {
        braking = true;
        const dec = 29.0 * stepDt;
        if (Math.abs(state.speed) <= dec) state.speed = 0;
        else state.speed -= Math.sign(state.speed) * dec;
      } else if (accelInput > 0) {
        if (state.speed < -0.4) {
          braking = true;
          state.speed += brakeRate * stepDt;
        } else {
          state.speed = Math.min(maxForward, state.speed + accelRate * stepDt);
        }
      } else if (accelInput < 0) {
        if (state.speed > 0.4) {
          braking = true;
          state.speed -= brakeRate * stepDt;
        } else {
          state.speed = Math.max(def.maxReverse, state.speed - accelRate * 0.75 * stepDt);
        }
      } else {
        const dec = drag * stepDt;
        if (Math.abs(state.speed) <= dec) state.speed = 0;
        else state.speed -= Math.sign(state.speed) * dec;
      }

      // Esterçamento responsivo à velocidade
      const targetSteer = steerInput * (handbrake ? 0.62 : 0.46);
      state.steerAngle = lerp(state.steerAngle, targetSteer, 1.0 - Math.exp(-12.0 * stepDt));

      if (Math.abs(state.speed) > 0.12) {
        const speedNorm = clamp(Math.abs(state.speed) / 34.0, 0.15, 1.0);
        const turnRate = state.steerAngle * (2.55 - speedNorm * 0.85) * (handbrake ? 1.35 : 1.0);
        const dirSign = state.speed >= 0 ? 1 : -1;
        state.yaw += turnRate * dirSign * Math.min(1.0, Math.abs(state.speed) / 5.0) * stepDt;
      }

      const sinY = Math.sin(state.yaw);
      const cosY = Math.cos(state.yaw);
      const bound = world.WORLD_SIZE * 0.475;
      const nextX = clamp(state.x + sinY * state.speed * stepDt, -bound, bound);
      const nextZ = clamp(state.z + cosY * state.speed * stepDt, -bound, bound);

      const nextSurf = sampleDriveSurface(nextX, nextZ);
      if (!nextSurf.onRoad && nextSurf.y < world.WATER_LEVEL - 0.12) {
        if (Math.abs(state.speed) > 2.2 && window.MiniSkylines.audio) {
          window.MiniSkylines.audio.playCarBump();
        }
        state.speed *= -0.25;
      } else {
        state.x = nextX;
        state.z = nextZ;
        state.onRoad = nextSurf.onRoad;
        state.isBridge = nextSurf.isBridge;
        state.y = lerp(state.y, nextSurf.y, 1.0 - Math.exp(-20.0 * stepDt));
      }

      const frontSurf = sampleDriveSurface(state.x + sinY * 1.8, state.z + cosY * 1.8);
      const backSurf = sampleDriveSurface(state.x - sinY * 1.8, state.z - cosY * 1.8);
      const targetPitch = -Math.atan2(frontSurf.y - backSurf.y, 3.6);
      state.pitch = lerp(state.pitch, clamp(targetPitch, -0.45, 0.45), 1.0 - Math.exp(-12.0 * stepDt));
      state.roll = lerp(state.roll, 0, 1.0 - Math.exp(-10.0 * stepDt));

      const rollScale = state.vehicleType === 'offroad' ? 0.11 : state.vehicleType === 'sport' ? 0.05 : 0.08;
      const bodyRoll = -state.steerAngle * clamp(state.speed / 24.0, -1, 1) * rollScale;
      carBodyTilt.rotation.z = lerp(carBodyTilt.rotation.z, bodyRoll, 1.0 - Math.exp(-10.0 * stepDt));

      const wSet = vehicleWheels[state.vehicleType];
      if (wSet) {
        state.wheelSpin += (state.speed / def.wheelRadius) * stepDt;
        for (const wp of wSet.pivots) {
          if (wp.front) wp.pivot.rotation.y = state.steerAngle * 0.72;
        }
        for (const ws of wSet.spins) {
          ws.rotation.x = state.wheelSpin;
        }
      }
      taillightMat.emissiveIntensity = braking ? 4.8 : 0.28 + state.nightFactor * 2.2;
    }

    let planeCrashCooldown = 0;

    function updatePlanePhysics(def, stepDt, accelInput, steerInput, climbDown, climbUp, rollInput) {
      state.onRoad = false;
      state.isBridge = false;
      state.inWater = false;
      state.drifting = false;
      state.accelerating = accelInput > 0;
      state.turbo = climbUp;

      if (planeCrashCooldown > 0) {
        planeCrashCooldown -= stepDt;
        state.propSpin += 8.0 * stepDt;
        propellerGroup.rotation.z = state.propSpin;
        if (planeCrashCooldown <= 0) {
          const groundY = Math.max(world.WATER_LEVEL, world.getTerrainHeight(state.x, state.z));
          state.y = groundY + 26.0;
          state.speed = 28.0;
          state.pitch = 0;
          state.roll = 0;
          state.airborne = true;
        }
        return;
      }

      // Aceleração progressiva: no ar nunca zera a velocidade (mínimo ~65 km/h); só para em 0 km/h pousado no chão
      const minAirSpeed = state.airborne ? 18.0 : 0.0;
      if (accelInput > 0) {
        state.speed = Math.min(def.maxSpeed, state.speed + def.accel * stepDt);
      } else if (accelInput < 0) {
        state.speed = Math.max(minAirSpeed, state.speed - def.accel * 1.15 * stepDt);
      } else if (state.airborne) {
        const cruiseTarget = 32.0;
        state.speed = lerp(state.speed, Math.max(minAirSpeed, cruiseTarget), 1.0 - Math.exp(-0.75 * stepDt));
      } else {
        state.speed = Math.max(0, state.speed - 5.0 * stepDt);
      }
      if (state.airborne && state.speed < minAirSpeed) {
        state.speed = minAirSpeed;
      }

      // Rolamento 360° livre (Q/E ou D-Pad ▲▼) + curvas com banking (A/D)
      if (state.airborne && rollInput !== 0) {
        state.roll += rollInput * 3.15 * stepDt;
        // Normaliza roll para [-PI, PI] sem travar o giro 360°
        if (state.roll > Math.PI) state.roll -= Math.PI * 2;
        if (state.roll < -Math.PI) state.roll += Math.PI * 2;
      } else {
        const targetBank = state.airborne ? -steerInput * 0.65 : 0;
        let rollDiff = targetBank - state.roll;
        while (rollDiff > Math.PI) rollDiff -= Math.PI * 2;
        while (rollDiff < -Math.PI) rollDiff += Math.PI * 2;
        state.roll += rollDiff * (1.0 - Math.exp(-5.5 * stepDt));
      }
      carBodyTilt.rotation.z = lerp(carBodyTilt.rotation.z, 0, 1.0 - Math.exp(-8.0 * stepDt));

      // Guinada (curva) acompanha esterçamento + inclinação lateral das asas
      const bankTurn = state.airborne ? -Math.sin(state.roll) * 0.55 : 0;
      const turnRate =
        (steerInput * (state.airborne ? 1.15 : 1.45) + bankTurn) *
        clamp(state.speed / 15.0, 0.2, 1.0);
      state.yaw += turnRate * stepDt;

      // Controle livre de subida/descida (pitch até ±52°): Shift/A sobe, Espaço/X desce
      let climbCmd = (climbUp ? 1 : 0) - (climbDown ? 1 : 0);
      if (climbCmd === 0 && !state.airborne && state.speed >= 22.0 && accelInput > 0) {
        climbCmd = 0.45;
      }
      if (state.speed < def.takeoffSpeed) {
        climbCmd = Math.min(0, climbCmd);
      }

      if (climbCmd !== 0) {
        state.pitch = clamp(state.pitch - climbCmd * 1.45 * stepDt, -0.92, 0.92);
      } else {
        // Estabiliza suavemente o nariz quando solta subir/descer
        state.pitch = lerp(state.pitch, 0, 1.0 - Math.exp(-2.8 * stepDt));
      }

      const sinY = Math.sin(state.yaw);
      const cosY = Math.cos(state.yaw);
      const horizSpeed = Math.cos(state.pitch) * state.speed;
      const vertSpeed = -Math.sin(state.pitch) * state.speed;

      const bound = world.WORLD_SIZE * 0.485;
      state.x = clamp(state.x + sinY * horizSpeed * stepDt, -bound, bound);
      state.z = clamp(state.z + cosY * horizSpeed * stepDt, -bound, bound);

      const terrainY = world.getTerrainHeight(state.x, state.z);
      const surfaceY = Math.max(world.WATER_LEVEL, terrainY);
      const hitWater = terrainY < world.WATER_LEVEL - 0.1;
      const nextY = state.y + vertSpeed * stepDt;

      // Colisão real com o terreno ou água
      if (nextY <= surfaceY + 0.35) {
        const steepDive = state.pitch > 0.24;
        const steepRoll = Math.abs(state.roll) > 0.78;
        const hardImpact = vertSpeed < -6.5;
        if (state.airborne && (hitWater || steepDive || steepRoll || hardImpact)) {
          // Colisão!
          state.y = surfaceY + 0.25;
          state.speed = 0;
          state.pitch = 0;
          state.airborne = false;
          state.altitude = 0;
          planeCrashCooldown = 0.75;
          if (window.MiniSkylines.audio) {
            window.MiniSkylines.audio.playCarBump();
            window.MiniSkylines.audio.playDemolish(true);
          }
          if (window.MiniSkylines.instance && window.MiniSkylines.instance.hud) {
            window.MiniSkylines.instance.hud.showToast(
              hitWater ? 'Colisão na água! Reposicionando avião...' : 'Colisão com o terreno! Reposicionando avião...'
            );
          }
        } else {
          // Pouso suave no solo
          state.y = surfaceY + 0.25;
          state.pitch = Math.min(0, state.pitch);
          state.altitude = 0;
          state.airborne = false;
        }
      } else {
        state.y = Math.min(def.maxAlt, nextY);
        state.altitude = Math.max(0, state.y - surfaceY);
        state.airborne = state.altitude > 1.2;
      }

      // Hélice gira proporcional à potência/velocidade
      state.propSpin += (14.0 + state.speed * 1.45) * stepDt;
      propellerGroup.rotation.z = state.propSpin;
    }

    function updateBoatPhysics(def, stepDt, accelInput, steerInput, handbrake, turbo) {
      state.onRoad = false;
      state.isBridge = false;
      state.inWater = true;
      state.airborne = false;
      state.altitude = 0;
      state.accelerating = accelInput !== 0 && !handbrake;
      state.turbo = turbo && Math.abs(state.speed) > 1.5;
      state.drifting = false;

      const maxForward = turbo ? def.maxWaterTurbo : def.maxWater;
      const accelRate = turbo ? def.accelTurbo : def.accel;

      if (handbrake) {
        const dec = 22.0 * stepDt;
        if (Math.abs(state.speed) <= dec) state.speed = 0;
        else state.speed -= Math.sign(state.speed) * dec;
      } else if (accelInput > 0) {
        state.speed = Math.min(maxForward, state.speed + accelRate * stepDt);
      } else if (accelInput < 0) {
        state.speed = Math.max(def.maxReverse, state.speed - accelRate * 0.85 * stepDt);
      } else {
        const dec = def.dragWater * stepDt;
        if (Math.abs(state.speed) <= dec) state.speed = 0;
        else state.speed -= Math.sign(state.speed) * dec;
      }

      const targetSteer = steerInput * 0.55;
      state.steerAngle = lerp(state.steerAngle, targetSteer, 1.0 - Math.exp(-8.5 * stepDt));
      if (Math.abs(state.speed) > 0.1) {
        const dirSign = state.speed >= 0 ? 1 : -1;
        state.yaw += state.steerAngle * 2.15 * dirSign * clamp(Math.abs(state.speed) / 6.0, 0.25, 1.0) * stepDt;
      }

      const sinY = Math.sin(state.yaw);
      const cosY = Math.cos(state.yaw);
      const bound = world.WORLD_SIZE * 0.475;
      const nextX = clamp(state.x + sinY * state.speed * stepDt, -bound, bound);
      const nextZ = clamp(state.z + cosY * state.speed * stepDt, -bound, bound);

      // Barco funciona SOMENTE na água (impede subir na margem/terra)
      const nextGround = world.getTerrainHeight(nextX, nextZ);
      if (nextGround >= world.WATER_LEVEL - 0.18) {
        if (Math.abs(state.speed) > 2.2 && window.MiniSkylines.audio) {
          window.MiniSkylines.audio.playCarBump();
        }
        state.speed *= -0.3;
      } else {
        state.x = nextX;
        state.z = nextZ;
      }

      // Balanço suave das ondas + empinada leve da proa ao acelerar + inclinação na curva
      state.wavePhase += stepDt * (2.6 + Math.abs(state.speed) * 0.12);
      const bobY = Math.sin(state.wavePhase) * 0.065;
      state.y = world.WATER_LEVEL + 0.05 + bobY;

      const bowLift = -clamp(state.speed / maxForward, -0.2, 1.0) * 0.12 + Math.cos(state.wavePhase * 0.8) * 0.02;
      state.pitch = lerp(state.pitch, bowLift, 1.0 - Math.exp(-7.0 * stepDt));
      state.roll = lerp(state.roll, -state.steerAngle * clamp(state.speed / 22.0, -1, 1) * 0.24, 1.0 - Math.exp(-7.0 * stepDt));
      carBodyTilt.rotation.z = lerp(carBodyTilt.rotation.z, 0, 1.0 - Math.exp(-8.0 * stepDt));

      // Rastro de espuma proporcional à velocidade
      const speedNorm = clamp(Math.abs(state.speed) / maxForward, 0, 1);
      wakeMat.opacity = speedNorm * 0.48;
      wakeMesh.scale.set(0.75 + speedNorm * 0.55, 1, 0.5 + speedNorm * 0.95);
    }

    function update(dt) {
      if (!state.active) return null;
      const stepDt = Math.min(dt, 0.05);

      const accelInput =
        (keys.has('KeyW') || keys.has('ArrowUp') || virtualInput.forward ? 1 : 0) -
        (keys.has('KeyS') || keys.has('ArrowDown') || virtualInput.backward ? 1 : 0);
      const steerInput =
        (keys.has('KeyA') || keys.has('ArrowLeft') || virtualInput.left ? 1 : 0) -
        (keys.has('KeyD') || keys.has('ArrowRight') || virtualInput.right ? 1 : 0);
      const handbrake = keys.has('Space') || virtualInput.handbrake;
      const turbo = keys.has('ShiftLeft') || keys.has('ShiftRight') || virtualInput.turbo;
      const rollInput =
        (keys.has('KeyQ') || virtualInput.rollLeft ? 1 : 0) -
        (keys.has('KeyE') || virtualInput.rollRight ? 1 : 0);

      const def = VEHICLE_DEFS[state.vehicleType] || VEHICLE_DEFS.sedan;
      if (def.domain === 'air') {
        updatePlanePhysics(def, stepDt, accelInput, steerInput, handbrake, turbo, rollInput);
      } else if (def.domain === 'water') {
        updateBoatPhysics(def, stepDt, accelInput, steerInput, handbrake, turbo);
      } else {
        updateGroundPhysics(def, stepDt, accelInput, steerInput, handbrake, turbo);
      }

      syncCarTransform();

      // Atualização da Câmera (3ª Pessoa Perseguição ou Capô/Cabine)
      if (camera) {
        const sinY = Math.sin(state.yaw);
        const cosY = Math.cos(state.yaw);
        if (!state.isOrbiting && Math.abs(state.speed) > 1.5) {
          state.orbitOffset = lerp(state.orbitOffset, 0, 1.0 - Math.exp(-3.2 * stepDt));
        }

        let yawDiff = state.yaw - state.chaseYaw;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        state.chaseYaw += yawDiff * (1.0 - Math.exp(-6.5 * stepDt));

        if (state.camView === 'hood') {
          const ho = def.hoodOffset || { fwd: 0.65, y: 1.55 };
          const hoodX = state.x + sinY * ho.fwd;
          const hoodZ = state.z + cosY * ho.fwd;
          const hoodY = state.y + ho.y;
          camera.position.set(hoodX, hoodY, hoodZ);
          camera.lookAt(
            state.x + sinY * 22.0,
            state.y + ho.y - 0.15 - Math.sin(state.pitch) * 22.0,
            state.z + cosY * 22.0
          );
        } else {
          const viewYaw = state.chaseYaw + state.orbitOffset;
          const chaseDist = def.chaseDist + clamp(Math.abs(state.speed) * 0.08, 0, 3.8);
          const desiredX = state.x - Math.sin(viewYaw) * chaseDist * Math.cos(state.orbitPitch);
          const desiredZ = state.z - Math.cos(viewYaw) * chaseDist * Math.cos(state.orbitPitch);
          let desiredY = state.y + (def.domain === 'air' ? 5.6 : 2.2) + chaseDist * Math.sin(state.orbitPitch);

          const gUnder = Math.max(world.WATER_LEVEL, world.getTerrainHeight(desiredX, desiredZ));
          if (desiredY < gUnder + 1.45) desiredY = gUnder + 1.45;

          const smoothCam = 1.0 - Math.exp(-10.5 * stepDt);
          state.camX = lerp(state.camX, desiredX, smoothCam);
          state.camY = lerp(state.camY, desiredY, smoothCam);
          state.camZ = lerp(state.camZ, desiredZ, smoothCam);

          camera.position.set(state.camX, state.camY, state.camZ);
          camera.lookAt(state.x + sinY * 4.2, state.y + (def.domain === 'air' ? 2.55 : 1.55), state.z + cosY * 4.2);
        }
      }

      return getTelemetry();
    }

    function applyOrbitInput(lookX, lookY, dt) {
      if (!state.active) return;
      const stepDt = Math.min(dt || 0.016, 0.06);
      if (Math.abs(lookX) > 0.001 || Math.abs(lookY) > 0.001) {
        state.isOrbiting = true;
        state.orbitOffset -= lookX * 2.1 * stepDt;
        state.orbitPitch = clamp(state.orbitPitch + lookY * 1.3 * stepDt, 0.08, 0.68);
      } else if (state.isOrbiting) {
        state.isOrbiting = false;
      }
    }

    return {
      driveGroup,
      state,
      isActive: () => state.active,
      enter,
      exit,
      setVehicleType,
      cycleVehicleType,
      toggleCameraView,
      cycleCarColor,
      placeOnNearestRoadOrGround,
      setNightFactor,
      setVirtualControl,
      applyOrbitInput,
      getTelemetry,
      onStateChange: (fn) => { onStateChangeCallback = fn; },
      update
    };
  }

  window.MiniSkylines.Drive = {
    VEHICLE_ORDER,
    VEHICLE_DEFS,
    createDriveMode
  };
})();
