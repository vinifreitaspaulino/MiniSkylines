/* ==========================================================================
   MiniSkylines — Câmera 3D Fluida Estilo Construtor de Cidades
   - Botão Direito: Rotacionar (Yaw / Pitch)
   - Botão do Meio ou WASD / Setas: Mover pelo plano do vale
   - Rodinha do Mouse (Scroll): Zoom suave com amortecimento
   ========================================================================== */
(function () {
  window.MiniSkylines = window.MiniSkylines || {};

  function createCityCamera(THREE, domElement, world) {
    const { clamp, lerp } = window.MiniSkylines.Noise;

    const camera = new THREE.PerspectiveCamera(
      46,
      window.innerWidth / window.innerHeight,
      0.8,
      3200
    );

    // Posição inicial enquadrando a curva principal do rio e o vale edificável
    const startRiverX = world.getRiverData ? world.getRiverData(-6).centerX : 8;
    const INITIAL_VIEW = {
      targetX: startRiverX,
      targetZ: -6,
      yaw: -0.66,
      pitch: 0.60,
      distance: 115
    };

    const state = {
      targetX: INITIAL_VIEW.targetX,
      targetZ: INITIAL_VIEW.targetZ,
      yaw: INITIAL_VIEW.yaw,
      pitch: INITIAL_VIEW.pitch,
      distance: INITIAL_VIEW.distance,

      curX: INITIAL_VIEW.targetX,
      curY: 1.5,
      curZ: INITIAL_VIEW.targetZ,
      curYaw: INITIAL_VIEW.yaw,
      curPitch: INITIAL_VIEW.pitch,
      curDist: INITIAL_VIEW.distance
    };

    const limits = {
      minDist: 14,
      maxDist: 440,
      minPitch: 0.17,
      maxPitch: 1.38,
      panBound: world.WORLD_SIZE * 0.46
    };

    const pointer = {
      isRotating: false,
      isPanning: false,
      lastX: 0,
      lastY: 0,
      movedDistance: 0
    };

    const keys = new Set();
    let enabled = true;
    let canSingleTouchPanFn = () => true;

    const touchState = {
      mode: 'none',
      lastX: 0,
      lastY: 0,
      lastMidX: 0,
      lastMidY: 0,
      lastDist: 0,
      lastAngle: 0,
      lastTiltY: 0
    };

    function setSingleTouchPan(fn) {
      canSingleTouchPanFn = typeof fn === 'function' ? fn : () => true;
    }

    function setEnabled(val) {
      enabled = Boolean(val);
      if (!enabled) {
        keys.clear();
        pointer.isRotating = false;
        pointer.isPanning = false;
        touchState.mode = 'none';
        domElement.style.cursor = '';
      }
    }

    function panByScreenDelta(dx, dy) {
      const panScale = state.curDist * 0.00145;
      const forwardX = -Math.sin(state.curYaw);
      const forwardZ = -Math.cos(state.curYaw);
      const rightX = Math.cos(state.curYaw);
      const rightZ = -Math.sin(state.curYaw);

      state.targetX -= (rightX * dx - forwardX * dy) * panScale;
      state.targetZ -= (rightZ * dx - forwardZ * dy) * panScale;
      state.targetX = clamp(state.targetX, -limits.panBound, limits.panBound);
      state.targetZ = clamp(state.targetZ, -limits.panBound, limits.panBound);
    }

    function resetView() {
      const rx = world.getRiverData ? world.getRiverData(-6).centerX : INITIAL_VIEW.targetX;
      state.targetX = clamp(rx, -limits.panBound * 0.6, limits.panBound * 0.6);
      state.targetZ = INITIAL_VIEW.targetZ;
      state.yaw = INITIAL_VIEW.yaw;
      state.pitch = INITIAL_VIEW.pitch;
      state.distance = INITIAL_VIEW.distance;
    }

    // Previne menu de contexto ao clicar com botão direito no canvas
    domElement.addEventListener('contextmenu', (e) => e.preventDefault());

    domElement.addEventListener('mousedown', (e) => {
      if (!enabled) return;
      if (e.button === 2) {
        pointer.isRotating = true;
        pointer.lastX = e.clientX;
        pointer.lastY = e.clientY;
        pointer.movedDistance = 0;
        domElement.style.cursor = 'grabbing';
      } else if (e.button === 1) {
        e.preventDefault();
        pointer.isPanning = true;
        pointer.lastX = e.clientX;
        pointer.lastY = e.clientY;
        domElement.style.cursor = 'move';
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (!pointer.isRotating && !pointer.isPanning) return;

      const dx = e.clientX - pointer.lastX;
      const dy = e.clientY - pointer.lastY;
      pointer.lastX = e.clientX;
      pointer.lastY = e.clientY;
      pointer.movedDistance += Math.hypot(dx, dy);

      if (pointer.isRotating) {
        state.yaw -= dx * 0.0052;
        state.pitch = clamp(state.pitch + dy * 0.0046, limits.minPitch, limits.maxPitch);
      }

      if (pointer.isPanning) {
        panByScreenDelta(dx, dy);
      }
    });

    function getTouchPairMetrics(t0, t1) {
      const dx = t1.clientX - t0.clientX;
      const dy = t1.clientY - t0.clientY;
      return {
        midX: (t0.clientX + t1.clientX) * 0.5,
        midY: (t0.clientY + t1.clientY) * 0.5,
        dist: Math.hypot(dx, dy),
        angle: Math.atan2(dy, dx)
      };
    }

    domElement.addEventListener(
      'touchstart',
      (e) => {
        if (!enabled) return;
        if (e.touches.length >= 3) {
          e.preventDefault();
          touchState.mode = 'tilt3';
          touchState.lastTiltY =
            (e.touches[0].clientY + e.touches[1].clientY + e.touches[2].clientY) / 3;
        } else if (e.touches.length === 2) {
          e.preventDefault();
          const m = getTouchPairMetrics(e.touches[0], e.touches[1]);
          touchState.mode = 'multi';
          touchState.lastMidX = m.midX;
          touchState.lastMidY = m.midY;
          touchState.lastDist = m.dist;
          touchState.lastAngle = m.angle;
        } else if (e.touches.length === 1) {
          if (canSingleTouchPanFn()) {
            touchState.mode = 'pan1';
            touchState.lastX = e.touches[0].clientX;
            touchState.lastY = e.touches[0].clientY;
          } else {
            touchState.mode = 'none';
          }
        }
      },
      { passive: false }
    );

    domElement.addEventListener(
      'touchmove',
      (e) => {
        if (!enabled) return;
        if (e.touches.length >= 3) {
          e.preventDefault();
          const avgY = (e.touches[0].clientY + e.touches[1].clientY + e.touches[2].clientY) / 3;
          if (touchState.mode !== 'tilt3') {
            touchState.mode = 'tilt3';
            touchState.lastTiltY = avgY;
            return;
          }
          const dy = avgY - touchState.lastTiltY;
          touchState.lastTiltY = avgY;
          state.pitch = clamp(state.pitch + dy * 0.0062, limits.minPitch, limits.maxPitch);
        } else if (e.touches.length === 2 && touchState.mode !== 'tilt3') {
          e.preventDefault();
          const m = getTouchPairMetrics(e.touches[0], e.touches[1]);
          if (touchState.mode !== 'multi') {
            touchState.mode = 'multi';
            touchState.lastMidX = m.midX;
            touchState.lastMidY = m.midY;
            touchState.lastDist = m.dist;
            touchState.lastAngle = m.angle;
            return;
          }

          // Pan com o ponto médio dos dois dedos
          panByScreenDelta(m.midX - touchState.lastMidX, m.midY - touchState.lastMidY);

          // Pinça para Zoom
          if (touchState.lastDist > 8 && m.dist > 8) {
            const zoomRatio = touchState.lastDist / m.dist;
            state.distance = clamp(state.distance * zoomRatio, limits.minDist, limits.maxDist);
          }

          // Torção para rotação da câmera (Yaw)
          let dAngle = m.angle - touchState.lastAngle;
          if (dAngle > Math.PI) dAngle -= Math.PI * 2;
          if (dAngle < -Math.PI) dAngle += Math.PI * 2;
          state.yaw -= dAngle * 1.05;

          touchState.lastMidX = m.midX;
          touchState.lastMidY = m.midY;
          touchState.lastDist = m.dist;
          touchState.lastAngle = m.angle;
        } else if (touchState.mode === 'pan1' && e.touches.length === 1) {
          e.preventDefault();
          const t = e.touches[0];
          const dx = t.clientX - touchState.lastX;
          const dy = t.clientY - touchState.lastY;
          touchState.lastX = t.clientX;
          touchState.lastY = t.clientY;
          panByScreenDelta(dx, dy);
        }
      },
      { passive: false }
    );

    domElement.addEventListener('touchend', (e) => {
      if (touchState.mode === 'tilt3' && e.touches.length < 3) {
        touchState.mode = 'none';
      } else if (touchState.mode === 'multi' && e.touches.length < 2) {
        touchState.mode = 'none';
      } else if (e.touches.length === 0) {
        touchState.mode = 'none';
      }
    });

    domElement.addEventListener('touchcancel', () => {
      touchState.mode = 'none';
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 2) pointer.isRotating = false;
      if (e.button === 1) pointer.isPanning = false;
      if (!pointer.isRotating && !pointer.isPanning) {
        domElement.style.cursor = '';
      }
    });

    domElement.addEventListener(
      'wheel',
      (e) => {
        if (!enabled) return;
        e.preventDefault();
        const zoomFactor = Math.exp(e.deltaY * 0.00105);
        state.distance = clamp(state.distance * zoomFactor, limits.minDist, limits.maxDist);
      },
      { passive: false }
    );

    window.addEventListener('keydown', (e) => {
      if (!enabled) return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
      keys.add(e.code);
      if (e.code === 'Home') resetView();
    });

    window.addEventListener('keyup', (e) => {
      keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      keys.clear();
      pointer.isRotating = false;
      pointer.isPanning = false;
      domElement.style.cursor = '';
    });

    function update(dt) {
      // Movimento contínuo suave por teclado (WASD / Setas + Q/E opcional para rotação)
      let moveForward = 0;
      let moveRight = 0;
      if (keys.has('KeyW') || keys.has('ArrowUp')) moveForward += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) moveForward -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) moveRight += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) moveRight -= 1;

      if (keys.has('KeyQ')) state.yaw += 1.45 * dt;
      if (keys.has('KeyE')) state.yaw -= 1.45 * dt;

      if (moveForward !== 0 || moveRight !== 0) {
        const len = Math.hypot(moveForward, moveRight);
        moveForward /= len;
        moveRight /= len;

        const boost = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1.85 : 1.0;
        const speed = (24 + state.curDist * 0.58) * boost * dt;

        const forwardX = -Math.sin(state.curYaw);
        const forwardZ = -Math.cos(state.curYaw);
        const rightX = Math.cos(state.curYaw);
        const rightZ = -Math.sin(state.curYaw);

        state.targetX += (forwardX * moveForward + rightX * moveRight) * speed;
        state.targetZ += (forwardZ * moveForward + rightZ * moveRight) * speed;
        state.targetX = clamp(state.targetX, -limits.panBound, limits.panBound);
        state.targetZ = clamp(state.targetZ, -limits.panBound, limits.panBound);
      }

      // Amortecimento exponencial independente de FPS
      const smoothPos = 1.0 - Math.exp(-11.5 * dt);
      const smoothRot = 1.0 - Math.exp(-14.0 * dt);
      const smoothZoom = 1.0 - Math.exp(-10.5 * dt);

      state.curX = lerp(state.curX, state.targetX, smoothPos);
      state.curZ = lerp(state.curZ, state.targetZ, smoothPos);
      state.curYaw = lerp(state.curYaw, state.yaw, smoothRot);
      state.curPitch = lerp(state.curPitch, state.pitch, smoothRot);
      state.curDist = lerp(state.curDist, state.distance, smoothZoom);

      // Acompanha suavemente a elevação do terreno no ponto focal
      const groundAtTarget = Math.max(world.WATER_LEVEL, world.getTerrainHeight(state.curX, state.curZ));
      state.curY = lerp(state.curY, groundAtTarget, 1.0 - Math.exp(-8.0 * dt));

      const horizDist = state.curDist * Math.cos(state.curPitch);
      const camX = state.curX + horizDist * Math.sin(state.curYaw);
      const camZ = state.curZ + horizDist * Math.cos(state.curYaw);
      let camY = state.curY + state.curDist * Math.sin(state.curPitch);

      // Evita que a lente atravesse colinas próximas em ângulos rasos
      const groundUnderCam = Math.max(world.WATER_LEVEL, world.getTerrainHeight(camX, camZ));
      if (camY < groundUnderCam + 2.6) {
        camY = groundUnderCam + 2.6;
      }

      camera.position.set(camX, camY, camZ);
      camera.lookAt(state.curX, state.curY + 0.6, state.curZ);
    }

    function applyGamepadInput(panX, panY, lookX, lookY, zoomDelta, dt) {
      if (!enabled) return;
      const stepDt = Math.min(dt, 0.05);

      if (panX !== 0 || panY !== 0) {
        const speed = (28 + state.curDist * 0.64) * stepDt;
        const forwardX = -Math.sin(state.curYaw);
        const forwardZ = -Math.cos(state.curYaw);
        const rightX = Math.cos(state.curYaw);
        const rightZ = -Math.sin(state.curYaw);
        const moveForward = -panY;
        const moveRight = panX;

        state.targetX += (forwardX * moveForward + rightX * moveRight) * speed;
        state.targetZ += (forwardZ * moveForward + rightZ * moveRight) * speed;
        state.targetX = clamp(state.targetX, -limits.panBound, limits.panBound);
        state.targetZ = clamp(state.targetZ, -limits.panBound, limits.panBound);
      }

      if (lookX !== 0) {
        state.yaw -= lookX * 2.05 * stepDt;
      }
      if (lookY !== 0) {
        state.pitch = clamp(state.pitch + lookY * 1.45 * stepDt, limits.minPitch, limits.maxPitch);
      }
      if (zoomDelta !== 0) {
        const factor = Math.exp(zoomDelta * 1.75 * stepDt);
        state.distance = clamp(state.distance * factor, limits.minDist, limits.maxDist);
      }
    }

    function onResize() {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
    }

    // Inicializa posição imediatamente no primeiro frame
    update(0.16);

    return {
      camera,
      state,
      pointer,
      update,
      setEnabled,
      setSingleTouchPan,
      applyGamepadInput,
      resetView,
      onResize
    };
  }

  window.MiniSkylines.Camera = {
    createCityCamera
  };
})();
