/* ==========================================================================
   MiniSkylines — Modo Dirigir (Estilo Cities: Skylines Console Edition)
   Pilote um carro low-poly realista pelas ruas, pontes, curvas e colinas!
   - WASD / Setas: Acelerar, Frear/Ré e Esterçar
   - Shift: Modo Esportivo (Turbo) | Espaço: Freio de Mão (Drift)
   - C: Alternar Câmera (3ª Pessoa / Capô) | V: Trocar Cor | R: Voltar à Estrada
   - Esc: Sair do Modo Dirigir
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

  function createDriveMode(THREE, world, roadSystem, domElement, camera) {
    const { clamp, lerp } = window.MiniSkylines.Noise;

    const driveGroup = new THREE.Group();
    driveGroup.name = 'PlayerDriveCar';
    driveGroup.visible = false;

    const carRoot = new THREE.Group();
    const carBodyTilt = new THREE.Group();
    carRoot.add(carBodyTilt);
    driveGroup.add(carRoot);

    /* ----------------------------------------------------------------------
       Construção Procedural do Carro do Jogador (Low-Poly Realista)
       Frente do carro aponta para +Z local
       ---------------------------------------------------------------------- */
    let colorIdx = 0;
    const paintMat = new THREE.MeshStandardMaterial({
      color: CAR_PALETTE[colorIdx].hex,
      roughness: 0.28,
      metalness: 0.42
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
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfff3cc,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });

    function addPart(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, cast = true) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.castShadow = cast;
      m.receiveShadow = true;
      carBodyTilt.add(m);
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

    // Chassi inferior, para-choques e saias laterais
    addPart(new THREE.BoxGeometry(1.88, 0.30, 4.24), darkTrimMat, 0, 0.44, 0);
    // Carroceria principal
    addPart(new THREE.BoxGeometry(1.90, 0.44, 4.18), paintMat, 0, 0.74, 0.02);
    // Capô levemente inclinado para frente (+Z)
    addPart(new THREE.BoxGeometry(1.76, 0.16, 1.38), paintMat, 0, 0.97, 1.24, 0.08, 0, 0);
    // Cabine e teto em trapézio com colunas A/C e caimento esportivo
    addPart(taperedBox(1.62, 0.48, 2.08, 0.84, 0.66), paintMat, 0, 1.19, -0.18);
    // Para-brisa dianteiro e vidro traseiro inclinados rentes à cabine (com colunas visíveis)
    addPart(taperedBox(1.40, 0.39, 2.08, 0.81, 0.72), glassMat, 0, 1.185, -0.18, 0, 0, 0, false);
    // Janelas laterais acompanhando a inclinação da cabine
    addPart(taperedBox(1.66, 0.35, 1.54, 0.88, 0.74), glassMat, 0, 1.18, -0.18, 0, 0, 0, false);
    // Retrovisores
    addPart(new THREE.BoxGeometry(0.18, 0.10, 0.14), paintMat, 0.96, 1.00, 0.50);
    addPart(new THREE.BoxGeometry(0.18, 0.10, 0.14), paintMat, -0.96, 1.00, 0.50);
    // Aerofólio discreto traseiro e grade dianteira (posicionada entre os faróis sem sobrepor)
    addPart(new THREE.BoxGeometry(1.66, 0.06, 0.24), darkTrimMat, 0, 1.02, -1.96);
    addPart(new THREE.BoxGeometry(0.84, 0.18, 0.06), darkTrimMat, 0, 0.67, 2.112, 0, 0, 0, false);

    // Faróis dianteiros (+Z) e lanternas traseiras (-Z)
    addPart(new THREE.BoxGeometry(0.34, 0.13, 0.06), headlightMat, 0.66, 0.78, 2.115, 0, 0, 0, false);
    addPart(new THREE.BoxGeometry(0.34, 0.13, 0.06), headlightMat, -0.66, 0.78, 2.115, 0, 0, 0, false);
    addPart(new THREE.BoxGeometry(1.68, 0.13, 0.08), taillightMat, 0, 0.80, -2.09, 0, 0, 0, false);

    // Feixes de farol noturnos sobre o asfalto
    const beamGeo = new THREE.PlaneGeometry(1.6, 11.5);
    beamGeo.rotateX(-Math.PI / 2);
    const beamL = new THREE.Mesh(beamGeo, beamMat);
    beamL.position.set(-0.58, 0.18, 7.8);
    beamL.renderOrder = 4;
    carBodyTilt.add(beamL);
    const beamR = new THREE.Mesh(beamGeo, beamMat);
    beamR.position.set(0.58, 0.18, 7.8);
    beamR.renderOrder = 4;
    carBodyTilt.add(beamR);

    // 4 Rodas com esterçamento dianteiro e rotação de rolagem
    const wheelPivots = [];
    const wheelSpinMeshes = [];
    const tireGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 12);
    tireGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.28, 10);
    rimGeo.rotateZ(Math.PI / 2);

    const wheelCoords = [
      { x: 0.90, z: 1.32, front: true },
      { x: -0.90, z: 1.32, front: true },
      { x: 0.90, z: -1.30, front: false },
      { x: -0.90, z: -1.30, front: false }
    ];
    for (const wc of wheelCoords) {
      const pivot = new THREE.Group();
      pivot.position.set(wc.x, 0.36, wc.z);
      const spinGroup = new THREE.Group();
      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.castShadow = true;
      const rim = new THREE.Mesh(rimGeo, rimMat);
      spinGroup.add(tire);
      spinGroup.add(rim);
      pivot.add(spinGroup);
      carRoot.add(pivot);
      wheelPivots.push({ pivot, front: wc.front });
      wheelSpinMeshes.push(spinGroup);
    }

    /* ----------------------------------------------------------------------
       Estado da Física & Câmera de Perseguição
       ---------------------------------------------------------------------- */
    const state = {
      active: false,
      x: 0,
      y: 2,
      z: 0,
      yaw: 0,
      pitch: 0,
      roll: 0,
      speed: 0,      // m/s (positivo = frente, negativo = ré)
      steerAngle: 0, // rad
      wheelSpin: 0,
      onRoad: false,
      isBridge: false,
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

    function placeOnNearestRoadOrGround(refX, refZ) {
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
          const laneOff = spec.roadHalfW * 0.45;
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
        // Procura ponto seco próximo à câmera se ainda não houver estradas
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

      state.speed = 0;
      state.steerAngle = 0;
      state.pitch = 0;
      state.roll = 0;
      state.chaseYaw = state.yaw;
      state.orbitOffset = 0;
      syncCarTransform();

      const backX = state.x - Math.sin(state.yaw) * 11.5;
      const backZ = state.z - Math.cos(state.yaw) * 11.5;
      state.camX = backX;
      state.camY = state.y + 4.4;
      state.camZ = backZ;
    }

    function syncCarTransform() {
      carRoot.position.set(state.x, state.y, state.z);
      carRoot.rotation.set(state.pitch, state.yaw, state.roll, 'YXZ');
    }

    function enter(refX, refZ) {
      state.active = true;
      keys.clear();
      clearVirtualInput();
      driveGroup.visible = true;
      placeOnNearestRoadOrGround(refX, refZ);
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
      turbo: false
    };

    function clearVirtualInput() {
      virtualInput.forward = false;
      virtualInput.backward = false;
      virtualInput.left = false;
      virtualInput.right = false;
      virtualInput.handbrake = false;
      virtualInput.turbo = false;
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
      return {
        speedKmh: Math.round(Math.abs(state.speed) * 3.6),
        camLabel: state.camView === 'chase' ? 'Câmera: 3ª Pessoa' : 'Câmera: Capô',
        onRoad: state.onRoad,
        isBridge: state.isBridge,
        colorName: CAR_PALETTE[colorIdx].name,
        accelerating: Boolean(state.accelerating),
        turbo: Boolean(state.turbo),
        drifting: Boolean(state.drifting)
      };
    }

    // Eventos de teclado e órbita com botão direito durante o Modo Dirigir
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('keydown', (e) => {
        if (!state.active) return;
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) {
          return;
        }
        keys.add(e.code);
        if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
          e.preventDefault();
        }
        if (e.code === 'KeyC') {
          toggleCameraView();
        } else if (e.code === 'KeyV') {
          cycleCarColor();
          if (window.MiniSkylines.audio) window.MiniSkylines.audio.playUiClick();
        } else if (e.code === 'KeyR') {
          placeOnNearestRoadOrGround(state.x, state.z);
          if (window.MiniSkylines.audio) window.MiniSkylines.audio.playSnap();
        } else if (e.code === 'KeyE' || e.code === 'KeyH') {
          if (window.MiniSkylines.audio) window.MiniSkylines.audio.playCarHorn();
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

      // Órbita por toque (arrastar 1 dedo no cenário durante o Modo Dirigir)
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
      state.accelerating = accelInput !== 0 && !handbrake;
      state.turbo = turbo && Math.abs(state.speed) > 1.5;
      state.drifting = (handbrake && Math.abs(state.speed) > 3.5) || (Math.abs(steerInput) > 0 && Math.abs(state.speed) > 20.0);

      const maxForward = state.onRoad ? (turbo ? 38.0 : 28.0) : turbo ? 22.0 : 16.5;
      const maxReverse = -10.5;
      const accelRate = turbo ? 22.0 : 15.5;
      const brakeRate = 30.0;
      const drag = state.onRoad ? 4.2 : 7.5;

      let braking = false;
      if (handbrake) {
        braking = true;
        const dec = 28.0 * stepDt;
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
          state.speed = Math.max(maxReverse, state.speed - accelRate * 0.75 * stepDt);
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
        const speedNorm = clamp(Math.abs(state.speed) / 26.0, 0.15, 1.0);
        const turnRate = state.steerAngle * (2.55 - speedNorm * 0.85) * (handbrake ? 1.35 : 1.0);
        const dirSign = state.speed >= 0 ? 1 : -1;
        state.yaw += turnRate * dirSign * Math.min(1.0, Math.abs(state.speed) / 5.0) * stepDt;
      }

      // Movimento no plano XZ com proteção contra água profunda e bordas do mapa
      const sinY = Math.sin(state.yaw);
      const cosY = Math.cos(state.yaw);
      const bound = world.WORLD_SIZE * 0.475;
      const nextX = clamp(state.x + sinY * state.speed * stepDt, -bound, bound);
      const nextZ = clamp(state.z + cosY * state.speed * stepDt, -bound, bound);

      const nextSurf = sampleDriveSurface(nextX, nextZ);
      if (!nextSurf.onRoad && nextSurf.y < world.WATER_LEVEL - 0.12) {
        // Borda d'água segura (não deixa o carro afundar no rio/lago/mar)
        if (Math.abs(state.speed) > 2.2 && window.MiniSkylines.audio) {
          window.MiniSkylines.audio.playCarBump();
        }
        state.speed *= -0.25;
      } else {
        state.x = nextX;
        state.z = nextZ;
        state.onRoad = nextSurf.onRoad;
        state.isBridge = nextSurf.isBridge;
        const targetY = nextSurf.y;
        state.y = lerp(state.y, targetY, 1.0 - Math.exp(-20.0 * stepDt));
      }

      // Inclinação natural (pitch/roll) acompanhando rampas, pontes e colinas
      const frontSurf = sampleDriveSurface(state.x + sinY * 1.8, state.z + cosY * 1.8);
      const backSurf = sampleDriveSurface(state.x - sinY * 1.8, state.z - cosY * 1.8);
      const targetPitch = -Math.atan2(frontSurf.y - backSurf.y, 3.6);
      state.pitch = lerp(state.pitch, clamp(targetPitch, -0.45, 0.45), 1.0 - Math.exp(-12.0 * stepDt));

      // Leve rolagem lateral da carroceria nas curvas
      const bodyRoll = -state.steerAngle * clamp(state.speed / 24.0, -1, 1) * 0.08;
      carBodyTilt.rotation.z = lerp(carBodyTilt.rotation.z, bodyRoll, 1.0 - Math.exp(-10.0 * stepDt));

      // Animação das rodas e luzes de freio
      state.wheelSpin += (state.speed / 0.36) * stepDt;
      for (const wp of wheelPivots) {
        if (wp.front) wp.pivot.rotation.y = state.steerAngle * 0.72;
      }
      for (const ws of wheelSpinMeshes) {
        ws.rotation.x = state.wheelSpin;
      }
      taillightMat.emissiveIntensity = braking ? 4.8 : 0.28 + state.nightFactor * 2.2;

      syncCarTransform();

      // Atualização da Câmera (3ª Pessoa Perseguição ou Capô)
      if (camera) {
        if (!state.isOrbiting && Math.abs(state.speed) > 1.5) {
          state.orbitOffset = lerp(state.orbitOffset, 0, 1.0 - Math.exp(-3.2 * stepDt));
        }

        // Suaviza o ângulo de perseguição sem dar volta de 360°
        let yawDiff = state.yaw - state.chaseYaw;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        state.chaseYaw += yawDiff * (1.0 - Math.exp(-6.5 * stepDt));

        if (state.camView === 'hood') {
          const hoodX = state.x + sinY * 0.65;
          const hoodZ = state.z + cosY * 0.65;
          const hoodY = state.y + 1.55;
          camera.position.set(hoodX, hoodY, hoodZ);
          camera.lookAt(
            state.x + sinY * 18.0,
            state.y + 1.35 - Math.sin(state.pitch) * 18.0,
            state.z + cosY * 18.0
          );
        } else {
          const viewYaw = state.chaseYaw + state.orbitOffset;
          const chaseDist = 11.2 + clamp(Math.abs(state.speed) * 0.08, 0, 2.8);
          const desiredX = state.x - Math.sin(viewYaw) * chaseDist * Math.cos(state.orbitPitch);
          const desiredZ = state.z - Math.cos(viewYaw) * chaseDist * Math.cos(state.orbitPitch);
          let desiredY = state.y + 2.2 + chaseDist * Math.sin(state.orbitPitch);

          const gUnder = Math.max(world.WATER_LEVEL, world.getTerrainHeight(desiredX, desiredZ));
          if (desiredY < gUnder + 1.45) desiredY = gUnder + 1.45;

          const smoothCam = 1.0 - Math.exp(-10.5 * stepDt);
          state.camX = lerp(state.camX, desiredX, smoothCam);
          state.camY = lerp(state.camY, desiredY, smoothCam);
          state.camZ = lerp(state.camZ, desiredZ, smoothCam);

          camera.position.set(state.camX, state.camY, state.camZ);
          camera.lookAt(state.x + sinY * 3.8, state.y + 1.45, state.z + cosY * 3.8);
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
    createDriveMode
  };
})();
