/* ==========================================================================
   MiniSkylines — Suporte Nativo à Gamepad API (Padrão Xbox / Standard Gamepad)
   - Detecção automática (gamepadconnected / gamepaddisconnected) + loop rAF
   - Modo híbrido: ativa mira central e dicas de controle ao usar o gamepad;
     oculta automaticamente ao voltar para mouse, toque ou teclado
   - Mapeamento modular configurável (eixos, deadzone e botões Xbox)
   ========================================================================== */
(function () {
  window.MiniSkylines = window.MiniSkylines || {};

  // Configuração modular do mapeamento Standard Gamepad (Xbox)
  const DEFAULT_CONFIG = {
    deadzone: 0.15,
    triggerDeadzone: 0.08,
    mouseWakeThresholdPx: 8,
    axes: {
      moveX: 0, // Analógico Esquerdo X (Pan horizontal)
      moveY: 1, // Analógico Esquerdo Y (Pan vertical)
      lookX: 2, // Analógico Direito X (Orbit Yaw)
      lookY: 3  // Analógico Direito Y (Orbit Pitch)
    },
    buttons: {
      confirm: 0,       // A — Confirmar / Construir / Selecionar
      cancel: 1,        // B — Cancelar / Fechar menu / Voltar
      demolish: 2,      // X — Atalho rápido para Demolir
      buildMenu: 3,     // Y — Abrir/fechar menu inferior de construção
      prevCategory: 4,  // LB — Categoria anterior
      nextCategory: 5,  // RB — Próxima categoria
      zoomOut: 6,       // LT — Zoom out (ou Freio/Ré no Modo Dirigir)
      zoomIn: 7,        // RT — Zoom in (ou Acelerar no Modo Dirigir)
      newMap: 8,        // View / Back — Abrir Novo Mapa
      startMenu: 9,     // Start / Menu — Abrir Salvar / Carregar
      toggleGrid: 10,   // L3 — Alternar grade topográfica
      resetCamera: 11,  // R3 — Centralizar câmera
      dpadUp: 12,       // D-Pad Cima — Modo Reta/Curva, Pincel ou Velocidade+
      dpadDown: 13,     // D-Pad Baixo — Modo Reta/Curva, Pincel ou Velocidade-
      dpadLeft: 14,     // D-Pad Esquerda — Sub-ferramenta anterior / Velocidade-
      dpadRight: 15     // D-Pad Direita — Próxima sub-ferramenta / Velocidade+
    }
  };

  function applyDeadzone(val, dz) {
    if (typeof val !== 'number' || Number.isNaN(val)) return 0;
    const abs = Math.abs(val);
    if (abs < dz) return 0;
    const scaled = (abs - dz) / (1 - dz);
    return Math.sign(val) * Math.min(1, scaled);
  }

  function readButtonValue(gp, idx) {
    const b = gp && gp.buttons ? gp.buttons[idx] : null;
    if (!b) return 0;
    if (typeof b === 'number') return b;
    return typeof b.value === 'number' ? b.value : b.pressed ? 1 : 0;
  }

  function isButtonDown(gp, idx, threshold = 0.35) {
    const b = gp && gp.buttons ? gp.buttons[idx] : null;
    if (!b) return false;
    if (typeof b === 'number') return b >= threshold;
    return Boolean(b.pressed || (typeof b.value === 'number' && b.value >= threshold));
  }

  function createGamepadController(handlers = {}, customConfig = null) {
    const cfg = {
      ...DEFAULT_CONFIG,
      ...(customConfig || {}),
      axes: { ...DEFAULT_CONFIG.axes, ...(customConfig && customConfig.axes ? customConfig.axes : {}) },
      buttons: { ...DEFAULT_CONFIG.buttons, ...(customConfig && customConfig.buttons ? customConfig.buttons : {}) }
    };

    let activeIndex = null;
    let connected = false;
    let gamepadModeActive = false;
    let running = false;
    let rafId = null;
    let lastTime = 0;

    // Estado anterior dos botões para detecção precisa de borda (justPressed / justReleased)
    const prevPressed = new Array(20).fill(false);

    // Rastreamento de movimento do mouse para sair do modo controle apenas em movimento intencional
    let lastMouseX = null;
    let lastMouseY = null;

    function setGamepadMode(active) {
      const next = Boolean(active && connected);
      if (gamepadModeActive === next) return;
      gamepadModeActive = next;
      if (typeof document !== 'undefined' && document.body) {
        document.body.classList.toggle('gamepad-active', gamepadModeActive);
      }
      if (!gamepadModeActive) {
        // Solta ação de confirmação pendente ao voltar para mouse/teclado
        if (prevPressed[cfg.buttons.confirm] && handlers.onConfirmUp) {
          handlers.onConfirmUp();
        }
        prevPressed.fill(false);
      }
      if (handlers.onModeChange) handlers.onModeChange(gamepadModeActive);
    }

    function getActiveGamepad() {
      if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return null;
      const pads = navigator.getGamepads();
      if (!pads) return null;

      if (activeIndex !== null && pads[activeIndex] && pads[activeIndex].connected) {
        return pads[activeIndex];
      }
      for (let i = 0; i < pads.length; i++) {
        if (pads[i] && pads[i].connected) {
          activeIndex = i;
          return pads[i];
        }
      }
      activeIndex = null;
      return null;
    }

    function onGamepadConnected(e) {
      const gp = e && e.gamepad ? e.gamepad : null;
      if (gp) activeIndex = gp.index;
      connected = true;
      prevPressed.fill(false);
      setGamepadMode(true);
      if (handlers.onConnected) {
        handlers.onConnected(gp ? gp.id : 'Controle Xbox');
      }
    }

    function onGamepadDisconnected(e) {
      const gp = e && e.gamepad ? e.gamepad : null;
      if (gp && gp.index === activeIndex) {
        activeIndex = null;
      }
      const remaining = getActiveGamepad();
      if (!remaining) {
        connected = false;
        setGamepadMode(false);
        if (handlers.onDisconnected) handlers.onDisconnected();
      }
    }

    function handlePointerWake(e) {
      if (!gamepadModeActive) return;
      if (e.type === 'mousemove') {
        if (lastMouseX === null || lastMouseY === null) {
          lastMouseX = e.clientX;
          lastMouseY = e.clientY;
          return;
        }
        const dist = Math.hypot(e.clientX - lastMouseX, e.clientY - lastMouseY);
        if (dist < cfg.mouseWakeThresholdPx) return;
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
      }
      setGamepadMode(false);
    }

    function handleKeyOrTouchWake() {
      if (gamepadModeActive) {
        setGamepadMode(false);
      }
    }

    function tick(now) {
      if (!running) return;
      rafId = requestAnimationFrame(tick);

      const dt = lastTime > 0 ? Math.min((now - lastTime) / 1000, 0.08) : 0.016;
      lastTime = now;

      if (typeof document !== 'undefined' && document.hidden) return;

      const gp = getActiveGamepad();
      if (!gp) {
        if (connected) {
          connected = false;
          setGamepadMode(false);
        }
        return;
      }
      if (!connected) {
        connected = true;
      }

      const axes = gp.axes || [];
      const moveX = applyDeadzone(axes[cfg.axes.moveX] || 0, cfg.deadzone);
      const moveY = applyDeadzone(axes[cfg.axes.moveY] || 0, cfg.deadzone);
      const lookX = applyDeadzone(axes[cfg.axes.lookX] || 0, cfg.deadzone);
      const lookY = applyDeadzone(axes[cfg.axes.lookY] || 0, cfg.deadzone);

      const rawLT = readButtonValue(gp, cfg.buttons.zoomOut);
      const rawRT = readButtonValue(gp, cfg.buttons.zoomIn);
      const ltVal = rawLT > cfg.triggerDeadzone ? (rawLT - cfg.triggerDeadzone) / (1 - cfg.triggerDeadzone) : 0;
      const rtVal = rawRT > cfg.triggerDeadzone ? (rawRT - cfg.triggerDeadzone) / (1 - cfg.triggerDeadzone) : 0;

      // Detecta qualquer atividade no controle para reativar o modo controle (híbrido)
      let anyButtonPressed = false;
      const btnCount = Math.min(gp.buttons ? gp.buttons.length : 0, prevPressed.length);
      const currPressed = new Array(btnCount);
      for (let i = 0; i < btnCount; i++) {
        const down = isButtonDown(gp, i);
        currPressed[i] = down;
        if (down) anyButtonPressed = true;
      }

      const hasAnalogInput =
        moveX !== 0 || moveY !== 0 || lookX !== 0 || lookY !== 0 || ltVal > 0 || rtVal > 0;

      if (!gamepadModeActive) {
        if (hasAnalogInput || anyButtonPressed) {
          lastMouseX = null;
          lastMouseY = null;
          setGamepadMode(true);
        } else {
          return;
        }
      }

      const justPressed = (idx) => Boolean(currPressed[idx] && !prevPressed[idx]);
      const justReleased = (idx) => Boolean(!currPressed[idx] && prevPressed[idx]);

      const inDriveMode = Boolean(handlers.isDriveModeActive && handlers.isDriveModeActive());
      const inPhotoMode = Boolean(handlers.isPhotoModeActive && handlers.isPhotoModeActive());
      const modalOpen = Boolean(handlers.isModalOpen && handlers.isModalOpen());
      const uiFocusActive = Boolean(handlers.isUiFocusActive && handlers.isUiFocusActive());

      if (inDriveMode) {
        // Mapeamento estilo console no Modo Dirigir:
        // RT acelera, LT freia/ré, LS esterça, RS orbita câmera, A turbo, X freio de mão, Y câmera, B sair
        if (handlers.onDriveUpdate) {
          handlers.onDriveUpdate({
            forward: rtVal > 0.08,
            backward: ltVal > 0.08,
            left: moveX < -0.18,
            right: moveX > 0.18,
            moveY,
            turbo: Boolean(currPressed[cfg.buttons.confirm]),
            handbrake: Boolean(currPressed[cfg.buttons.demolish]),
            rollLeft: Boolean(currPressed[cfg.buttons.dpadUp]),
            rollRight: Boolean(currPressed[cfg.buttons.dpadDown]),
            lookX,
            lookY,
            dt
          });
        }
        if (justPressed(cfg.buttons.buildMenu) && handlers.onDriveToggleCam) handlers.onDriveToggleCam();
        if (justPressed(cfg.buttons.cancel) && handlers.onCancel) handlers.onCancel();
        if (justPressed(cfg.buttons.nextCategory) && handlers.onDriveColor) handlers.onDriveColor();
        if (justPressed(cfg.buttons.prevCategory) && handlers.onDriveReset) handlers.onDriveReset();
        if (justPressed(cfg.buttons.resetCamera) && handlers.onDriveHorn) handlers.onDriveHorn();
        if (justPressed(cfg.buttons.dpadLeft) && handlers.onDriveVehicle) handlers.onDriveVehicle(-1);
        if (justPressed(cfg.buttons.dpadRight) && handlers.onDriveVehicle) handlers.onDriveVehicle(1);
      } else if (inPhotoMode) {
        // Modo Foto: permite enquadrar a câmera normalmente, A salva PNG HD, B sai
        if (handlers.onCameraInput) {
          const zoomDelta = ltVal - rtVal;
          handlers.onCameraInput(moveX, moveY, lookX, lookY, zoomDelta, dt);
        }
        if (justPressed(cfg.buttons.confirm) && handlers.onPhotoSnap) {
          handlers.onPhotoSnap();
        }
        if (justPressed(cfg.buttons.cancel) && handlers.onCancel) {
          handlers.onCancel();
        }
      } else if (modalOpen || uiFocusActive) {
        // Navegação de UI (Barra Superior ou Modais abertos): D-Pad / LB-RB navega, A ativa, B fecha
        if (justPressed(cfg.buttons.cancel) && handlers.onCancel) {
          handlers.onCancel();
        }
        if (justPressed(cfg.buttons.startMenu) && handlers.onStartMenu) {
          handlers.onStartMenu();
        }
        if (justPressed(cfg.buttons.confirm) && handlers.onUiConfirm) {
          handlers.onUiConfirm();
        }
        if (justPressed(cfg.buttons.dpadLeft) && handlers.onUiNavigate) {
          handlers.onUiNavigate('left');
        }
        if (justPressed(cfg.buttons.dpadRight) && handlers.onUiNavigate) {
          handlers.onUiNavigate('right');
        }
        if (justPressed(cfg.buttons.dpadUp) && handlers.onUiNavigate) {
          handlers.onUiNavigate('up');
        }
        if (justPressed(cfg.buttons.dpadDown) && handlers.onUiNavigate) {
          handlers.onUiNavigate('down');
        }
        if (justPressed(cfg.buttons.prevCategory) && handlers.onUiNavigate) {
          handlers.onUiNavigate('left');
        }
        if (justPressed(cfg.buttons.nextCategory) && handlers.onUiNavigate) {
          handlers.onUiNavigate('right');
        }
      } else {
        // 1. Câmera (modo construção normal)
        if (handlers.onCameraInput) {
          const zoomDelta = ltVal - rtVal; // LT afasta (+), RT aproxima (-)
          handlers.onCameraInput(moveX, moveY, lookX, lookY, zoomDelta, dt);
        }

        // 2. Ação principal sob a mira central (Botão A)
        if (justPressed(cfg.buttons.confirm) && handlers.onConfirmDown) {
          handlers.onConfirmDown();
        } else if (justReleased(cfg.buttons.confirm) && handlers.onConfirmUp) {
          handlers.onConfirmUp();
        }

        // 3. Botões de navegação e atalhos (borda de subida)
        if (justPressed(cfg.buttons.cancel) && handlers.onCancel) {
          handlers.onCancel();
        }
        if (justPressed(cfg.buttons.demolish) && handlers.onDemolishShortcut) {
          handlers.onDemolishShortcut();
        }
        if (justPressed(cfg.buttons.buildMenu) && handlers.onToggleBuildMenu) {
          handlers.onToggleBuildMenu();
        }
        if (justPressed(cfg.buttons.prevCategory) && handlers.onCycleCategory) {
          handlers.onCycleCategory(-1);
        }
        if (justPressed(cfg.buttons.nextCategory) && handlers.onCycleCategory) {
          handlers.onCycleCategory(1);
        }
        if (justPressed(cfg.buttons.dpadLeft) && handlers.onDpad) {
          handlers.onDpad('left');
        }
        if (justPressed(cfg.buttons.dpadRight) && handlers.onDpad) {
          handlers.onDpad('right');
        }
        if (justPressed(cfg.buttons.dpadUp) && handlers.onDpad) {
          handlers.onDpad('up');
        }
        if (justPressed(cfg.buttons.dpadDown) && handlers.onDpad) {
          handlers.onDpad('down');
        }
        if (justPressed(cfg.buttons.toggleGrid) && handlers.onToggleGrid) {
          handlers.onToggleGrid();
        }
        if (justPressed(cfg.buttons.resetCamera) && handlers.onResetCamera) {
          handlers.onResetCamera();
        }

        // Start / Menu foca a barra superior; View abre ou fecha Novo Mapa
        if (justPressed(cfg.buttons.startMenu) && handlers.onStartMenu) {
          handlers.onStartMenu();
        }
        if (justPressed(cfg.buttons.newMap) && handlers.onNewMapMenu) {
          handlers.onNewMapMenu();
        }
      }

      for (let i = 0; i < btnCount; i++) {
        prevPressed[i] = currPressed[i];
      }
    }

    function start() {
      if (running || typeof window === 'undefined') return;
      running = true;
      window.addEventListener('gamepadconnected', onGamepadConnected);
      window.addEventListener('gamepaddisconnected', onGamepadDisconnected);
      window.addEventListener('mousemove', handlePointerWake, { passive: true });
      window.addEventListener('mousedown', handlePointerWake, { passive: true });
      window.addEventListener('wheel', handleKeyOrTouchWake, { passive: true });
      window.addEventListener('touchstart', handleKeyOrTouchWake, { passive: true });
      window.addEventListener('keydown', handleKeyOrTouchWake, { passive: true });

      // Detecta controle que já estava conectado antes da página carregar
      const existing = getActiveGamepad();
      if (existing) {
        connected = true;
        setGamepadMode(true);
      }

      lastTime = performance.now();
      rafId = requestAnimationFrame(tick);
    }

    function stop() {
      if (!running || typeof window === 'undefined') return;
      running = false;
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = null;
      window.removeEventListener('gamepadconnected', onGamepadConnected);
      window.removeEventListener('gamepaddisconnected', onGamepadDisconnected);
      window.removeEventListener('mousemove', handlePointerWake);
      window.removeEventListener('mousedown', handlePointerWake);
      window.removeEventListener('wheel', handleKeyOrTouchWake);
      window.removeEventListener('touchstart', handleKeyOrTouchWake);
      window.removeEventListener('keydown', handleKeyOrTouchWake);
      setGamepadMode(false);
    }

    return {
      config: cfg,
      start,
      stop,
      isConnected: () => connected,
      isActive: () => gamepadModeActive,
      setGamepadMode
    };
  }

  window.MiniSkylines.Gamepad = {
    DEFAULT_CONFIG,
    applyDeadzone,
    createGamepadController
  };
})();
