/* ==========================================================================
   MiniSkylines — Inicialização Principal + Ferramentas de Estradas, Pontes e Tráfego
   ========================================================================== */
(function () {
  window.MiniSkylines = window.MiniSkylines || {};

  function boot(THREE) {
    const viewport = document.getElementById('viewport');
    const loaderFill = document.getElementById('loader-fill');
    const loaderSubtitle = document.getElementById('loader-subtitle');
    const loadingOverlay = document.getElementById('loading-overlay');
    let loadingBusy = false;

    function runWithLoading(subtitle, taskFn) {
      if (loadingBusy) return;
      loadingBusy = true;
      if (loaderSubtitle && subtitle) loaderSubtitle.textContent = subtitle;
      if (loaderFill) {
        loaderFill.style.transition = 'none';
        loaderFill.style.width = '18%';
        void loaderFill.offsetWidth;
        loaderFill.style.transition = 'width 0.25s ease';
        loaderFill.style.width = '38%';
      }
      if (loadingOverlay) loadingOverlay.classList.remove('fade-out');

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setTimeout(() => {
            if (loaderFill) loaderFill.style.width = '76%';
            try {
              taskFn();
            } finally {
              if (loaderFill) loaderFill.style.width = '100%';
              renderer.shadowMap.needsUpdate = true;
              renderer.render(scene, camCtrl.camera);
              setTimeout(() => {
                if (loadingOverlay) loadingOverlay.classList.add('fade-out');
                loadingBusy = false;
              }, 220);
            }
          }, 50);
        });
      });
    }

    if (loaderFill) loaderFill.style.width = '38%';

    const PERF_STORAGE_KEY = 'miniskylines_perf_mode_v1';
    let perfMode = true;
    let isFirstVisitPerfPrompt = false;
    try {
      const savedPerf = localStorage.getItem(PERF_STORAGE_KEY);
      if (savedPerf === null) {
        perfMode = true; // Primeira visita: inicia no Modo Desempenho até o jogador escolher
        isFirstVisitPerfPrompt = true;
      } else {
        perfMode = savedPerf === '1';
      }
    } catch (_) {
      perfMode = true;
    }

    function getTargetPixelRatio() {
      return perfMode ? 0.82 : Math.min(window.devicePixelRatio || 1, 1.25);
    }

    // 1. Renderizador WebGL otimizado (pixelRatio equilibrado + sombras sob demanda)
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false
    });
    renderer.setPixelRatio(getTargetPixelRatio());
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = !perfMode;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    viewport.appendChild(renderer.domElement);

    // 2. Cena e Neblina Atmosférica Suave (ajustada para mapa amplo 640x640)
    const scene = new THREE.Scene();
    const initialFogColor = new THREE.Color(0xb6c8d4);
    const fogDensity = 0.00105;
    scene.fog = new THREE.FogExp2(initialFogColor, fogDensity);
    scene.background = initialFogColor;

    const proceduralNoiseTex = window.MiniSkylines.Shaders.createProceduralNoiseTexture(THREE);

    const sharedUniforms = {
      uTime: { value: 0.0 },
      uNightFactor: { value: 0.0 },
      uNoiseTex: { value: proceduralNoiseTex },
      uSunDirection: { value: new THREE.Vector3(0.6, 0.55, 0.58).normalize() },
      uWaterLevel: { value: window.MiniSkylines.World.WATER_LEVEL },
      uFogColor: { value: initialFogColor.clone() },
      uFogDensity: { value: fogDensity },
      uGridMix: { value: 0.0 },
      uCursorPos: { value: new THREE.Vector3(0, 0, 0) },
      uCursorRadius: { value: 5.0 },
      uCursorColor: { value: new THREE.Color(0x38bdf8) },
      uCursorActive: { value: 0.0 }
    };

    // 3. Construção do Mundo e Assets Naturais
    const world = window.MiniSkylines.World.createWorld(THREE, renderer, sharedUniforms);
    scene.add(world.worldGroup);
    world.updateTimeOfDay(9.5, scene, true);

    if (loaderFill) loaderFill.style.width = '68%';

    const assets = window.MiniSkylines.Assets.createProceduralAssets(THREE, world, sharedUniforms);
    scene.add(assets.assetsGroup);

    function requestShadowUpdate() {
      if (!perfMode && renderer.shadowMap.enabled) {
        renderer.shadowMap.needsUpdate = true;
      }
    }

    // 4. Sistema de Estradas/Pontes + Tráfego Vivo Low-Poly (Início Limpo — sem estradas pré-existentes)
    const roadSystem = window.MiniSkylines.Roads.createRoadSystem(
      THREE,
      renderer,
      world,
      assets,
      requestShadowUpdate
    );
    scene.add(roadSystem.roadGroup);

    const servicesSystem = window.MiniSkylines.Services.createServicesSystem(
      THREE,
      world,
      assets,
      roadSystem,
      requestShadowUpdate
    );
    scene.add(servicesSystem.servicesGroup);

    const zoningSystem = window.MiniSkylines.Zoning.createZoningSystem(
      THREE,
      renderer,
      world,
      assets,
      roadSystem,
      requestShadowUpdate,
      servicesSystem
    );
    scene.add(zoningSystem.zoningGroup);
    zoningSystem.syncLotsWithRoads();

    const trafficSystem = window.MiniSkylines.Traffic.createTrafficSystem(THREE, roadSystem);
    scene.add(trafficSystem.trafficGroup);
    trafficSystem.update(0.016, 1);

    requestShadowUpdate();
    if (loaderFill) loaderFill.style.width = '92%';

    // 5. Câmera Fluida Estilo Construtor de Cidades + Modo Dirigir
    const camCtrl = window.MiniSkylines.Camera.createCityCamera(THREE, renderer.domElement, world);
    const driveSystem = window.MiniSkylines.Drive
      ? window.MiniSkylines.Drive.createDriveMode(THREE, world, roadSystem, renderer.domElement, camCtrl.camera)
      : null;
    if (driveSystem) scene.add(driveSystem.driveGroup);

    // 6. Estado Interativo de Construção & Demolição
    let manualGrid = false;
    let toolGrid = false;
    let targetGridMix = 0.0;
    let activeToolConfig = null;
    if (camCtrl.setSingleTouchPan) {
      camCtrl.setSingleTouchPan(() => !activeToolConfig);
    }
    let raycastDirty = true;

    let roadStartSnap = null;
    let roadCurveCtrl = null;
    let currentProposal = null;
    let currentFacilityPlacement = null;
    let hoveredDemolishSeg = null;
    let hoveredDemolishLot = null;
    let hoveredDemolishFac = null;
    let lastHoverPoint = null;
    let terraformLevelY = 0.0;
    let terraformDirty = false;
    let natureBrushCooldown = 0.0;
    let naturePlantedDirty = false;

    const pointerScreen = { x: 0, y: 0, downX: 0, downY: 0, isLeftDown: false };

    // Proteção contra bugs de Terraforming e plantio sobre estradas/prédios/serviços já construídos
    function isTerrainProtected(vx, vz) {
      // 1. Estradas e pontes (com margem de proteção para evitar flutuarem ou afundarem)
      for (const seg of roadSystem.segments.values()) {
        const pad = (seg.spec ? seg.spec.totalHW : 4.2) + 5.2;
        const frames = seg.profile && seg.profile.frames;
        if (frames && frames.length >= 2) {
          let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
          for (let i = 0; i < frames.length; i++) {
            const fx = frames[i].x;
            const fz = frames[i].z;
            if (fx < minX) minX = fx;
            if (fx > maxX) maxX = fx;
            if (fz < minZ) minZ = fz;
            if (fz > maxZ) maxZ = fz;
          }
          if (vx < minX - pad || vx > maxX + pad || vz < minZ - pad || vz > maxZ + pad) continue;
          const padSq = pad * pad;
          for (let i = 0; i < frames.length - 1; i++) {
            const a = frames[i];
            const b = frames[i + 1];
            const dx = b.x - a.x;
            const dz = b.z - a.z;
            const lenSq = dx * dx + dz * dz;
            let t = lenSq > 0.0001 ? ((vx - a.x) * dx + (vz - a.z) * dz) / lenSq : 0;
            if (t < 0) t = 0;
            else if (t > 1) t = 1;
            const cx = a.x + dx * t - vx;
            const cz = a.z + dz * t - vz;
            if (cx * cx + cz * cz <= padSq) return true;
          }
        }
      }

      // 2. Infraestrutura e serviços públicos
      for (let i = 0; i < servicesSystem.placedFacilities.length; i++) {
        const f = servicesSystem.placedFacilities[i];
        const r = (f.def ? f.def.footprint * 0.65 : 5.5) + 4.0;
        const dx = vx - f.x;
        const dz = vz - f.z;
        if (dx * dx + dz * dz <= r * r) return true;
      }

      // 3. Edifícios RCI já construídos
      if (zoningSystem.findBuildingLotNear(vx, vz, 6.2)) return true;

      return false;
    }

    function isNatureBlocked(vx, vz) {
      for (const seg of roadSystem.segments.values()) {
        const pad = (seg.spec ? seg.spec.totalHW : 4.2) + 2.2;
        const frames = seg.profile && seg.profile.frames;
        if (!frames || frames.length < 2) continue;
        const padSq = pad * pad;
        for (let i = 0; i < frames.length - 1; i++) {
          const a = frames[i];
          const b = frames[i + 1];
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const lenSq = dx * dx + dz * dz;
          let t = lenSq > 0.0001 ? ((vx - a.x) * dx + (vz - a.z) * dz) / lenSq : 0;
          if (t < 0) t = 0;
          else if (t > 1) t = 1;
          const cx = a.x + dx * t - vx;
          const cz = a.z + dz * t - vz;
          if (cx * cx + cz * cz <= padSq) return true;
        }
      }
      for (let i = 0; i < servicesSystem.placedFacilities.length; i++) {
        const f = servicesSystem.placedFacilities[i];
        const r = (f.def ? f.def.footprint * 0.6 : 5.0) + 1.5;
        const dx = vx - f.x;
        const dz = vz - f.z;
        if (dx * dx + dz * dz <= r * r) return true;
      }
      if (zoningSystem.findBuildingLotNear(vx, vz, 4.8)) return true;
      return false;
    }

    function resetActiveSubAction(forceFull = false) {
      let hadSubAction = false;
      if (roadCurveCtrl) {
        roadCurveCtrl = null;
        currentProposal = null;
        hadSubAction = true;
        if (!forceFull) {
          roadSystem.clearPreview();
          if (hud) hud.setBuildTooltip(null);
          raycastDirty = true;
          return true;
        }
      }
      if (roadStartSnap) {
        roadStartSnap = null;
        currentProposal = null;
        hadSubAction = true;
      }
      currentFacilityPlacement = null;
      hoveredDemolishSeg = null;
      hoveredDemolishLot = null;
      hoveredDemolishFac = null;
      roadSystem.clearPreview();
      roadSystem.setDemolishHighlight(null);
      servicesSystem.clearPreview();
      servicesSystem.setDemolishHighlight(null);
      zoningSystem.setDemolishBuildingHighlight(null);
      if (hud) hud.setBuildTooltip(null);
      raycastDirty = true;
      return hadSubAction;
    }

    function syncDayNightLighting(hours, forceImmediate = false) {
      const info = world.updateTimeOfDay(hours, scene, forceImmediate);
      const nf = info.nightFactor;
      roadSystem.setNightFactor(nf);
      zoningSystem.setNightFactor(nf);
      servicesSystem.setNightFactor(nf);
      trafficSystem.setNightFactor(nf);
      if (driveSystem) driveSystem.setNightFactor(nf);
      if (hud && hud.setTimePhaseLabel) hud.setTimePhaseLabel(info.phaseLabel);
    }

    const audio = window.MiniSkylines.Audio ? window.MiniSkylines.Audio.createAudioEngine() : null;
    window.MiniSkylines.audio = audio;

    function captureHighResPhoto() {
      if (audio) audio.playCameraShutter();
      const prevRatio = renderer.getPixelRatio();
      const hiResRatio = Math.min(Math.max(window.devicePixelRatio || 1, 2.0), 2.5);
      renderer.setPixelRatio(hiResRatio);
      renderer.setSize(window.innerWidth, window.innerHeight, false);
      renderer.render(scene, camCtrl.camera);

      try {
        const dataURL = renderer.domElement.toDataURL('image/png');
        const link = document.createElement('a');
        const totalMins = Math.floor(hud.simState.minutesOfDay);
        const hh = String(Math.floor(totalMins / 60) % 24).padStart(2, '0');
        const mm = String(totalMins % 60).padStart(2, '0');
        link.download = `MiniSkylines-Dia${hud.simState.day}-${hh}h${mm}.png`;
        link.href = dataURL;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } finally {
        renderer.setPixelRatio(prevRatio);
        renderer.setSize(window.innerWidth, window.innerHeight, false);
        renderer.render(scene, camCtrl.camera);
      }
    }

    let persistence = null;

    function syncWorldCameraAndFog() {
      const scale = world.getMapScale ? world.getMapScale() : 1;
      if (camCtrl && camCtrl.syncWorldBounds) camCtrl.syncWorldBounds();
      if (scene && scene.fog && scene.fog.isFogExp2) {
        scene.fog.density = fogDensity / Math.sqrt(scale);
      }
    }

    function exitDriveMode() {
      if (!driveSystem || !driveSystem.isActive()) return;
      const pos = driveSystem.exit();
      hud.setDriveMode(false);
      camCtrl.setEnabled(true);
      camCtrl.state.targetX = pos.x;
      camCtrl.state.targetZ = pos.z;
      if (audio) {
        audio.updateDriveAudio(false, null);
        audio.playUiClick();
      }
      requestShadowUpdate();
    }

    const hud = window.MiniSkylines.UI.createHUD({
      onUiClick: () => {
        if (audio) audio.playUiClick();
      },
      onTogglePerfMode: () => {
        applyPerformanceMode(!perfMode, true);
      },
      onChoosePerfMode: (usePerf) => {
        applyPerformanceMode(Boolean(usePerf), true, true);
      },
      onToggleMute: () => {
        if (!audio) return;
        const m = audio.toggleMute();
        hud.setAudioMuted(m);
        if (!m) audio.playUiClick();
        hud.showToast(m ? 'Som silenciado' : 'Som ativado');
      },
      onSpeedChange: (spd) => {
        if (audio) audio.playSpeedChange(spd);
      },
      onGridToggle: (enabled) => {
        manualGrid = enabled;
        targetGridMix = manualGrid || toolGrid ? 1.0 : 0.0;
        if (audio) audio.playUiClick();
      },
      onResetCamera: () => {
        camCtrl.resetView();
        raycastDirty = true;
        if (audio) audio.playUiClick();
      },
      onTimeOfDayChange: (hours, forceImm) => {
        syncDayNightLighting(hours, forceImm);
      },
      onRequestSavesList: () => {
        if (!persistence) return { saves: [], activeId: null };
        return {
          saves: persistence.listSaves(),
          activeId: persistence.getActiveSaveId()
        };
      },
      onRenameCurrentCity: (newName) => {
        if (!persistence) return;
        const activeId = persistence.getActiveSaveId();
        if (activeId) {
          const res = persistence.renameSave(activeId, newName);
          if (res.ok) {
            hud.renderSavesList(persistence.listSaves(), persistence.getActiveSaveId());
            hud.showToast(`Cidade renomeada para "${res.name}"!`);
            return;
          }
        }
        hud.showToast(`Cidade renomeada para "${hud.simState.cityName}"!`);
      },
      onSaveNewSlot: (name) => {
        if (!persistence) return;
        const res = persistence.saveCity({ name, createNew: true });
        if (res.ok) {
          if (audio) audio.playSaveSuccess();
          hud.renderSavesList(persistence.listSaves(), persistence.getActiveSaveId());
          hud.showToast(`Save "${res.entry.name}" criado com sucesso!`);
        } else {
          if (audio) audio.playError();
          hud.showToast(res.error || 'Erro ao salvar a cidade.');
        }
      },
      onOverwriteSlot: (slotId, name) => {
        if (!persistence) return;
        const res = persistence.saveCity({ id: slotId, name, createNew: false });
        if (res.ok) {
          if (audio) audio.playSaveSuccess();
          hud.renderSavesList(persistence.listSaves(), persistence.getActiveSaveId());
          hud.showToast(`Save "${res.entry.name}" atualizado!`);
        } else {
          if (audio) audio.playError();
          hud.showToast(res.error || 'Erro ao atualizar o save.');
        }
      },
      onLoadSlot: (slotId, slotName) => {
        if (!persistence) return;
        resetActiveSubAction(true);
        hud.closeCategory();
        const label = slotName ? `Carregando "${slotName}"...` : 'Carregando cidade salva...';
        runWithLoading(label, () => {
          const res = persistence.loadCity(slotId);
          if (res.ok) {
            syncWorldCameraAndFog();
            syncDayNightLighting(hud.simState.minutesOfDay / 60, true);
            camCtrl.resetView();
            raycastDirty = true;
            if (audio) audio.playLoadComplete();
            hud.showToast(`Cidade "${res.name}" carregada!`);
          } else {
            if (audio) audio.playError();
            hud.showToast(res.reason || 'Falha ao carregar o save.');
          }
        });
      },
      onRenameSlot: (slotId, newName) => {
        if (!persistence) return;
        const res = persistence.renameSave(slotId, newName);
        if (res.ok) {
          hud.renderSavesList(persistence.listSaves(), persistence.getActiveSaveId());
          hud.showToast(`Save renomeado para "${res.name}"!`);
        } else {
          hud.showToast(res.reason || 'Não foi possível renomear.');
        }
      },
      onDeleteSlot: (slotId, slotName) => {
        if (!persistence) return;
        const res = persistence.deleteSave(slotId);
        if (res.ok) {
          hud.renderSavesList(persistence.listSaves(), persistence.getActiveSaveId());
          hud.showToast(`Save "${slotName || ''}" excluído.`);
        } else {
          hud.showToast(res.reason || 'Não foi possível excluir.');
        }
      },
      onSaveCity: () => {
        if (!persistence) return;
        const res = persistence.saveCity();
        hud.showToast(res.ok ? 'Cidade salva com sucesso no navegador!' : res.error || 'Erro ao salvar a cidade.');
      },
      onLoadCity: () => {
        if (!persistence) return;
        runWithLoading('Carregando cidade salva...', () => {
          const res = persistence.loadCity();
          if (res.ok) {
            syncWorldCameraAndFog();
            syncDayNightLighting(hud.simState.minutesOfDay / 60, true);
            camCtrl.resetView();
            raycastDirty = true;
            hud.showToast(`Cidade "${res.name}" carregada!`);
          } else {
            hud.showToast(res.reason || 'Nenhuma cidade salva encontrada.');
          }
        });
      },
      onLoadExample: () => {
        if (!persistence) return;
        resetActiveSubAction(true);
        hud.closeCategory();
        runWithLoading('Construindo Cidade Exemplo nos dois lados do rio...', () => {
          persistence.loadExampleCity();
          syncDayNightLighting(hud.simState.minutesOfDay / 60, true);
          camCtrl.resetView();
          raycastDirty = true;
          if (audio) audio.playLoadComplete();
          hud.showToast('Cidade Exemplo carregada nos dois lados do rio!');
        });
      },
      onGenerateNewMap: (seedInput, mapScale = 1) => {
        if (!persistence) return;
        resetActiveSubAction(true);
        hud.closeCategory();
        runWithLoading('Gerando novo relevo, rio e florestas procedurais...', () => {
          const res = persistence.generateNewMap(seedInput, null, mapScale);
          syncWorldCameraAndFog();
          syncDayNightLighting(hud.simState.minutesOfDay / 60, true);
          camCtrl.resetView();
          raycastDirty = true;
          if (audio) audio.playLoadComplete();
          const sizeTag = res.mapScale > 1 ? ` (${res.mapScale}x)` : '';
          hud.showToast(`Novo mapa${sizeTag} • ${res.archetypeName} • Seed: ${res.seed} (${res.buildablePct}% edificável)`);
        });
      },
      onEnterDriveMode: () => {
        if (!driveSystem) return;
        resetActiveSubAction(true);
        hud.closeCategory();
        camCtrl.setEnabled(false);
        hud.setDriveMode(true);
        driveSystem.enter(camCtrl.state.curX, camCtrl.state.curZ);
        if (audio) audio.playCarStart(driveSystem.state.vehicleType);
        requestShadowUpdate();
      },
      onExitDriveMode: () => {
        exitDriveMode();
      },
      onDriveVehicle: (dir = 1) => {
        if (!driveSystem || !driveSystem.isActive()) return;
        const res = driveSystem.cycleVehicleType(dir);
        if (res && res.ok) {
          hud.showToast(`Veículo: ${res.name}`);
          requestShadowUpdate();
        }
      },
      onToggleDriveCam: () => {
        if (driveSystem) driveSystem.toggleCameraView();
        if (audio) audio.playUiClick();
      },
      onDriveColor: () => {
        if (!driveSystem || !driveSystem.isActive()) return;
        const name = driveSystem.cycleCarColor();
        if (audio) audio.playUiClick();
        hud.showToast(`Cor: ${name}`);
      },
      onDriveReset: () => {
        if (!driveSystem || !driveSystem.isActive()) return;
        driveSystem.placeOnNearestRoadOrGround(driveSystem.state.x, driveSystem.state.z);
        if (audio) audio.playSnap();
        hud.showToast('Carro reposicionado na estrada');
      },
      onDriveControl: (ctrl, pressed) => {
        if (!driveSystem || !driveSystem.isActive()) return;
        driveSystem.setVirtualControl(ctrl, pressed);
      },
      onEnterPhotoMode: () => {
        resetActiveSubAction(true);
        hud.setPhotoMode(true);
        requestAnimationFrame(() => captureHighResPhoto());
      },
      onCapturePhoto: () => {
        captureHighResPhoto();
      },
      onCancelSubAction: () => {
        return resetActiveSubAction(false);
      },
      onRoadModeChange: () => {
        resetActiveSubAction(true);
      },
      onBrushSizeChange: (radius) => {
        if (activeToolConfig && activeToolConfig.category === 'landscaping') {
          sharedUniforms.uCursorRadius.value = radius;
        }
      },
      onToolChange: (toolCfg) => {
        resetActiveSubAction(true);
        activeToolConfig = toolCfg;
        raycastDirty = true;
        zoningSystem.setZoningModeActive(Boolean(toolCfg && toolCfg.category === 'zoning'));

        if (toolCfg) {
          if (audio) audio.playTabOpen();
          toolGrid = Boolean(toolCfg.showGrid);
          const radius =
            toolCfg.category === 'demolish' && toolCfg.tool.id === 'demolish-brush'
              ? 10.0
              : toolCfg.radius;
          sharedUniforms.uCursorRadius.value = radius;
          sharedUniforms.uCursorColor.value.setHex(toolCfg.colorHex);
          sharedUniforms.uCursorActive.value = 1.0;
        } else {
          toolGrid = false;
          sharedUniforms.uCursorActive.value = 0.0;
        }
        targetGridMix = manualGrid || toolGrid ? 1.0 : 0.0;
      }
    });

    if (audio && hud.setAudioMuted) {
      hud.setAudioMuted(audio.isMuted());
    }

    // Clique direito rápido cancela primeiro o traçado em andamento; se já estiver livre, fecha a aba
    renderer.domElement.addEventListener('mouseup', (e) => {
      if (e.button === 2 && camCtrl.pointer.movedDistance < 5) {
        if (!resetActiveSubAction() && activeToolConfig) {
          hud.closeCategory();
        }
      }
    });

    const raycaster = new THREE.Raycaster();
    const mouseNDC = new THREE.Vector2();
    const raycastTargets = [world.terrainMesh, world.waterMesh];
    let pointerInside = false;

    function refreshToolHover() {
      if (!activeToolConfig || !pointerInside) {
        sharedUniforms.uCursorActive.value = 0.0;
        roadSystem.clearPreview();
        roadSystem.setDemolishHighlight(null);
        hud.setBuildTooltip(null);
        return;
      }

      raycaster.setFromCamera(mouseNDC, camCtrl.camera);
      const hits = raycaster.intersectObjects(raycastTargets, false);

      if (hits.length === 0) {
        lastHoverPoint = null;
        sharedUniforms.uCursorActive.value = 0.0;
        roadSystem.clearPreview();
        roadSystem.setDemolishHighlight(null);
        hud.updateCursorCoords(0, 0, false);
        hud.setBuildTooltip(null);
        return;
      }

      // Escolhe o impacto mais alto (superfície da água no rio ou solo seco)
      let bestHit = hits[0];
      for (const h of hits) {
        if (h.point.y > bestHit.point.y) bestHit = h;
      }
      const p = bestHit.point;
      lastHoverPoint = p;

      const groundY = world.getTerrainHeight(p.x, p.z);
      const isDryLand = groundY > world.WATER_LEVEL + 0.08;

      sharedUniforms.uCursorPos.value.set(p.x, groundY, p.z);
      hud.updateCursorCoords(p.x, p.z, true);

      // --- MODO ESTRADAS ---
      if (activeToolConfig.category === 'roads') {
        const roadTypeId = activeToolConfig.tool.id;
        const isCurveMode = hud.simState.roadMode === 'curve';
        const excludeId = roadStartSnap && roadStartSnap.node ? roadStartSnap.node.id : null;
        const snap = roadSystem.findSnapPoint(p.x, p.z, excludeId);
        roadSystem.setSnapIndicator(snap);

        if (!roadStartSnap) {
          // Etapa 1: Aguardando primeiro clique
          currentProposal = null;
          const groundCheck =
            snap.type !== 'ground'
              ? { ok: true, reason: '' }
              : roadSystem.isGroundBuildable(snap.x, snap.z, roadTypeId);
          const canStart = groundCheck.ok;

          sharedUniforms.uCursorActive.value = snap.type === 'ground' && canStart ? 1.0 : 0.0;

          hud.setBuildTooltip({
            visible: true,
            x: pointerScreen.x,
            y: pointerScreen.y,
            title:
              snap.type === 'node'
                ? 'Conectar ao cruzamento / ponta'
                : snap.type === 'segment'
                ? 'Conectar à via existente'
                : canStart
                ? activeToolConfig.tool.name
                : groundCheck.reason,
            meta: canStart
              ? isCurveMode
                ? 'Clique 1: início da curva (C = Reta)'
                : 'Clique para iniciar traçado (C = Curva)'
              : 'Escolha um terreno mais plano',
            status: canStart ? 'valid' : 'invalid'
          });
        } else if (isCurveMode && !roadCurveCtrl) {
          // Etapa 2 (Modo Curva): definindo ponto de controle da curvatura
          sharedUniforms.uCursorActive.value = 0.0;
          const ctrlPt = { x: p.x, y: Math.max(world.WATER_LEVEL + 0.2, groundY), z: p.z };
          const distCtrl = Math.hypot(ctrlPt.x - roadStartSnap.x, ctrlPt.z - roadStartSnap.z);
          const guideProposal = roadSystem.evaluateProposal(
            roadStartSnap,
            { type: 'node', node: roadStartSnap.node, x: ctrlPt.x, y: ctrlPt.y, z: ctrlPt.z },
            roadTypeId,
            Infinity
          );
          guideProposal.valid = distCtrl >= 5.0;
          roadSystem.renderProposalPreview(guideProposal);
          roadSystem.setCurveControlIndicator(ctrlPt, roadStartSnap);

          hud.setBuildTooltip({
            visible: true,
            x: pointerScreen.x,
            y: pointerScreen.y,
            title: `Ponto de Curvatura • ${Math.round(distCtrl)}m`,
            meta: distCtrl >= 5.0 ? 'Clique 2: definir direção da curva' : 'Afaste mais o cursor (mín. 5m)',
            status: distCtrl >= 5.0 ? 'valid' : 'invalid'
          });
        } else {
          // Arrastando prévia final (Modo Reta: Clique 2 | Modo Curva: Clique 3)
          sharedUniforms.uCursorActive.value = 0.0;
          currentProposal = isCurveMode
            ? roadSystem.evaluateCurveProposal(
                roadStartSnap,
                roadCurveCtrl,
                snap,
                roadTypeId,
                hud.simState.money
              )
            : roadSystem.evaluateProposal(
                roadStartSnap,
                snap,
                roadTypeId,
                hud.simState.money
              );
          roadSystem.renderProposalPreview(currentProposal);

          const lenStr = `${Math.round(currentProposal.totalLen)}m`;
          const costStr = hud.formatMoney(currentProposal.cost);

          if (currentProposal.valid) {
            hud.setBuildTooltip({
              visible: true,
              x: pointerScreen.x,
              y: pointerScreen.y,
              title: currentProposal.isBridge
                ? `Ponte ${isCurveMode ? 'em Curva ' : 'Automática '}• ${lenStr}`
                : `${currentProposal.spec.name}${isCurveMode ? ' (Curva)' : ''} • ${lenStr}`,
              meta: isCurveMode ? `-${costStr} (Clique 3 para construir)` : `-${costStr} (Clique para construir)`,
              status: currentProposal.isBridge ? 'bridge' : 'valid'
            });
          } else {
            hud.setBuildTooltip({
              visible: true,
              x: pointerScreen.x,
              y: pointerScreen.y,
              title: currentProposal.reason,
              meta: `Custo estimado: ${costStr}`,
              status: 'invalid'
            });
          }
        }
        return;
      }

      // --- MODO ZONEAMENTO (RCI) ---
      if (activeToolConfig.category === 'zoning') {
        roadSystem.clearPreview();
        sharedUniforms.uCursorActive.value = isDryLand ? 1.0 : 0.0;
        if (pointerScreen.isLeftDown && isDryLand) {
          if (zoningSystem.paintAt(p.x, p.z, activeToolConfig.tool.zoneKey, 6.2) > 0 && audio) {
            audio.playPaintZone(activeToolConfig.tool.zoneKey || 'clear');
          }
        }
        hud.setBuildTooltip({
          visible: true,
          x: pointerScreen.x,
          y: pointerScreen.y,
          title: activeToolConfig.tool.name,
          meta: 'Clique ou arraste nos lotes ao lado das ruas',
          status: 'valid'
        });
        return;
      }

      // --- MODO ENERGIA & ÁGUA / SERVIÇOS PÚBLICOS ---
      if (activeToolConfig.category === 'utilities' || activeToolConfig.category === 'services') {
        roadSystem.clearPreview();
        sharedUniforms.uCursorActive.value = 0.0;
        currentFacilityPlacement = servicesSystem.evaluatePlacement(
          p.x,
          p.z,
          activeToolConfig.tool.id,
          hud.simState.money
        );
        servicesSystem.updatePreview(currentFacilityPlacement);

        if (currentFacilityPlacement.valid) {
          const def = currentFacilityPlacement.def;
          const outputStr =
            def.powerSupply > 0
              ? ` • +${def.powerSupply} MW`
              : def.waterSupply > 0
              ? ` • +${def.waterSupply} m³`
              : '';
          hud.setBuildTooltip({
            visible: true,
            x: pointerScreen.x,
            y: pointerScreen.y,
            title: `${def.name}${outputStr} (Raio ${def.radius}m)`,
            meta: `-${hud.formatMoney(def.cost)} • Manut. $${def.upkeepPerMin}/min`,
            status: 'valid'
          });
        } else {
          hud.setBuildTooltip({
            visible: true,
            x: pointerScreen.x,
            y: pointerScreen.y,
            title: currentFacilityPlacement.reason,
            meta: `Custo: ${hud.formatMoney(activeToolConfig.tool.cost)}`,
            status: 'invalid'
          });
        }
        return;
      }

      // --- MODO PAISAGISMO & EDIÇÃO DE RELEVO (TERRAFORMING / NATUREZA) ---
      if (activeToolConfig.category === 'landscaping') {
        roadSystem.clearPreview();
        servicesSystem.clearPreview();
        sharedUniforms.uCursorRadius.value = hud.simState.brushRadius;
        sharedUniforms.uCursorActive.value = 1.0;

        const toolId = activeToolConfig.tool.id;
        const elevLabel =
          groundY < world.WATER_LEVEL
            ? `Submerso (${groundY.toFixed(1)}m)`
            : `Elevação: ${groundY.toFixed(1)}m`;
        const isNature = toolId === 'land-trees' || toolId === 'land-nature';

        hud.setBuildTooltip({
          visible: true,
          x: pointerScreen.x,
          y: pointerScreen.y,
          title: `${activeToolConfig.tool.name} • Raio ${Math.round(hud.simState.brushRadius)}m`,
          meta: isNature
            ? `${elevLabel} • Clique ou arraste para plantar`
            : `${elevLabel} • Segure botão esquerdo`,
          status: groundY < world.WATER_LEVEL ? 'bridge' : 'valid'
        });
        return;
      }

      // --- MODO DEMOLIR ---
      if (activeToolConfig.category === 'demolish') {
        roadSystem.clearPreview();
        servicesSystem.clearPreview();
        if (activeToolConfig.tool.id === 'demolish-single') {
          hoveredDemolishFac = servicesSystem.findFacilityNear(p.x, p.z, 5.6);
          hoveredDemolishLot = hoveredDemolishFac ? null : zoningSystem.findBuildingLotNear(p.x, p.z, 4.8);
          hoveredDemolishSeg =
            hoveredDemolishFac || hoveredDemolishLot
              ? null
              : roadSystem.findNearestSegment(p.x, p.z, 6.4);

          servicesSystem.setDemolishHighlight(hoveredDemolishFac);
          zoningSystem.setDemolishBuildingHighlight(hoveredDemolishLot);
          roadSystem.setDemolishHighlight(hoveredDemolishSeg);
          sharedUniforms.uCursorActive.value =
            hoveredDemolishFac || hoveredDemolishLot || hoveredDemolishSeg ? 0.0 : isDryLand ? 1.0 : 0.0;

          if (hoveredDemolishFac) {
            hud.setBuildTooltip({
              visible: true,
              x: pointerScreen.x,
              y: pointerScreen.y,
              title: `Demolir ${hoveredDemolishFac.def.name}`,
              meta: '-$15 (Clique para remover)',
              status: 'demolish'
            });
          } else if (hoveredDemolishLot) {
            const zLabel =
              hoveredDemolishLot.zone === 'res'
                ? 'Residencial'
                : hoveredDemolishLot.zone === 'com'
                ? 'Comercial'
                : 'Industrial';
            hud.setBuildTooltip({
              visible: true,
              x: pointerScreen.x,
              y: pointerScreen.y,
              title: `Demolir Edifício ${zLabel} (Nív. ${hoveredDemolishLot.level})`,
              meta: '-$15 (Clique para remover)',
              status: 'demolish'
            });
          } else if (hoveredDemolishSeg) {
            const spec = roadSystem.getSegmentSpec(hoveredDemolishSeg);
            const isBr = hoveredDemolishSeg.profile.bridgeLength > 1.5;
            hud.setBuildTooltip({
              visible: true,
              x: pointerScreen.x,
              y: pointerScreen.y,
              title: isBr ? `Demolir Ponte (${spec.name})` : `Demolir ${spec.name}`,
              meta: '-$15 (Clique para remover)',
              status: 'demolish'
            });
          } else {
            hud.setBuildTooltip({
              visible: true,
              x: pointerScreen.x,
              y: pointerScreen.y,
              title: 'Demolição Precisa',
              meta: 'Aponte para via, prédio, árvore ou pedra',
              status: 'demolish'
            });
          }
        } else {
          // Pincel de limpeza de área (estradas + edifícios + árvores/pedras num raio de 10m)
          hoveredDemolishSeg = null;
          hoveredDemolishLot = null;
          roadSystem.setDemolishHighlight(null);
          zoningSystem.setDemolishBuildingHighlight(null);
          sharedUniforms.uCursorActive.value = 1.0;
          hud.setBuildTooltip({
            visible: true,
            x: pointerScreen.x,
            y: pointerScreen.y,
            title: 'Limpar Área (Raio 10m)',
            meta: '-$50 • Remove vias, prédios e vegetação',
            status: 'demolish'
          });
        }
        return;
      }

      // Outras abas futuras (Energia, Serviços)
      sharedUniforms.uCursorActive.value = isDryLand ? 1.0 : 0.0;
      hud.setBuildTooltip(null);
    }

    function beginPrimaryAction(clientX, clientY) {
      pointerScreen.isLeftDown = true;
      pointerScreen.downX = clientX;
      pointerScreen.downY = clientY;
      if (activeToolConfig && activeToolConfig.category === 'zoning' && lastHoverPoint) {
        if (zoningSystem.paintAt(lastHoverPoint.x, lastHoverPoint.z, activeToolConfig.tool.zoneKey, 6.2) > 0 && audio) {
          audio.playPaintZone(activeToolConfig.tool.zoneKey || 'clear');
        }
      } else if (activeToolConfig && activeToolConfig.category === 'landscaping' && lastHoverPoint) {
        const toolId = activeToolConfig.tool.id;
        const radius = hud.simState.brushRadius;
        if (toolId === 'land-level') {
          terraformLevelY = world.getTerrainHeight(lastHoverPoint.x, lastHoverPoint.z);
        } else if (toolId === 'land-trees') {
          if (assets.plantTreesAt(lastHoverPoint.x, lastHoverPoint.z, radius, isNatureBlocked) > 0) {
            naturePlantedDirty = true;
            if (audio) audio.playPlantTree();
          }
          natureBrushCooldown = 0.11;
        } else if (toolId === 'land-nature') {
          if (assets.plantRocksShrubsAt(lastHoverPoint.x, lastHoverPoint.z, radius, isNatureBlocked) > 0) {
            naturePlantedDirty = true;
            if (audio) audio.playPlantRock();
          }
          natureBrushCooldown = 0.11;
        }
      }
    }

    renderer.domElement.addEventListener('mousedown', (e) => {
      if (performance.now() - lastTouchTime < 450) return;
      if (e.button === 0) {
        beginPrimaryAction(e.clientX, e.clientY);
      }
    });

    function finishLandscapeStroke() {
      if (terraformDirty) {
        zoningSystem.syncLotsWithRoads();
        requestShadowUpdate();
        terraformDirty = false;
      }
      if (naturePlantedDirty) {
        requestShadowUpdate();
        naturePlantedDirty = false;
      }
    }

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0 && pointerScreen.isLeftDown) {
        pointerScreen.isLeftDown = false;
        finishLandscapeStroke();
      }
    });

    window.addEventListener('blur', () => {
      pointerScreen.isLeftDown = false;
      finishLandscapeStroke();
    });

    function executePrimaryClickAction() {
      if (!activeToolConfig || !lastHoverPoint) return;

      // 1. Ação de Construção de Estradas / Pontes (Reta: 2 cliques | Curva: 3 cliques)
      if (activeToolConfig.category === 'roads') {
        const isCurveMode = hud.simState.roadMode === 'curve';
        const excludeId = roadStartSnap && roadStartSnap.node ? roadStartSnap.node.id : null;
        const snap = roadSystem.findSnapPoint(lastHoverPoint.x, lastHoverPoint.z, excludeId);

        if (!roadStartSnap) {
          const groundCheck =
            snap.type !== 'ground'
              ? { ok: true }
              : roadSystem.isGroundBuildable(snap.x, snap.z, activeToolConfig.tool.id);
          if (groundCheck.ok) {
            roadStartSnap = snap;
            roadCurveCtrl = null;
            if (audio) audio.playSnap();
            raycastDirty = true;
            refreshToolHover();
          } else if (audio) {
            audio.playError();
          }
        } else if (isCurveMode && !roadCurveCtrl) {
          const distCtrl = Math.hypot(lastHoverPoint.x - roadStartSnap.x, lastHoverPoint.z - roadStartSnap.z);
          if (distCtrl >= 5.0) {
            const gy = world.getTerrainHeight(lastHoverPoint.x, lastHoverPoint.z);
            roadCurveCtrl = {
              x: lastHoverPoint.x,
              y: Math.max(world.WATER_LEVEL + 0.2, gy),
              z: lastHoverPoint.z
            };
            if (audio) audio.playSnap();
            raycastDirty = true;
            refreshToolHover();
          }
        } else if (isCurveMode && roadCurveCtrl) {
          const proposal = roadSystem.evaluateCurveProposal(
            roadStartSnap,
            roadCurveCtrl,
            snap,
            activeToolConfig.tool.id,
            hud.simState.money
          );
          if (proposal.valid && hud.spendMoney(proposal.cost)) {
            roadSystem.buildCurvedRoad(roadStartSnap, roadCurveCtrl, snap, activeToolConfig.tool.id);
            if (audio) audio.playBuildRoad(proposal.isBridge);
            roadStartSnap = null;
            roadCurveCtrl = null;
            currentProposal = null;
            roadSystem.clearPreview();
            raycastDirty = true;
            refreshToolHover();
          } else if (audio) {
            audio.playError();
          }
        } else {
          const proposal = roadSystem.evaluateProposal(
            roadStartSnap,
            snap,
            activeToolConfig.tool.id,
            hud.simState.money
          );
          if (proposal.valid && hud.spendMoney(proposal.cost)) {
            roadSystem.buildRoad(roadStartSnap, snap, activeToolConfig.tool.id);
            if (audio) audio.playBuildRoad(proposal.isBridge);
            roadStartSnap = null;
            currentProposal = null;
            roadSystem.clearPreview();
            raycastDirty = true;
            refreshToolHover();
          } else if (audio) {
            audio.playError();
          }
        }
        return;
      }

      // 2. Posicionamento de Energia, Água e Serviços Públicos
      if (activeToolConfig.category === 'utilities' || activeToolConfig.category === 'services') {
        const placement = servicesSystem.evaluatePlacement(
          lastHoverPoint.x,
          lastHoverPoint.z,
          activeToolConfig.tool.id,
          hud.simState.money
        );
        if (placement.valid && hud.spendMoney(placement.def.cost)) {
          zoningSystem.demolishBuildingsInRadius(placement.x, placement.z, placement.def.footprint * 0.55);
          servicesSystem.placeFacility(placement);
          if (audio) audio.playPlaceFacility(activeToolConfig.category, activeToolConfig.tool.id);
          raycastDirty = true;
          refreshToolHover();
        } else if (audio) {
          audio.playError();
        }
        return;
      }

      // 3. Ação da Ferramenta Demolir
      if (activeToolConfig.category === 'demolish') {
        if (activeToolConfig.tool.id === 'demolish-single') {
          if (hoveredDemolishFac && hud.canAfford(15)) {
            if (servicesSystem.demolishFacility(hoveredDemolishFac.id)) {
              hud.spendMoney(15);
              if (audio) audio.playDemolish(false);
              hoveredDemolishFac = null;
              raycastDirty = true;
              refreshToolHover();
            }
          } else if (hoveredDemolishLot && hud.canAfford(15)) {
            if (zoningSystem.demolishBuildingLot(hoveredDemolishLot)) {
              hud.spendMoney(15);
              if (audio) audio.playDemolish(false);
              hoveredDemolishLot = null;
              raycastDirty = true;
              refreshToolHover();
            }
          } else if (hoveredDemolishSeg && hud.canAfford(15)) {
            if (roadSystem.demolishSegment(hoveredDemolishSeg.id)) {
              hud.spendMoney(15);
              if (audio) audio.playDemolish(false);
              hoveredDemolishSeg = null;
              raycastDirty = true;
              refreshToolHover();
            }
          } else {
            // Remove árvores, pedras ou arbustos individuais com a Demolição Precisa
            const remProp = assets.removeNearestProp(lastHoverPoint.x, lastHoverPoint.z, 4.4);
            if (remProp && remProp.removed) {
              if (audio) audio.playRemoveProp();
              requestShadowUpdate();
              raycastDirty = true;
              refreshToolHover();
            }
          }
        } else if (activeToolConfig.tool.id === 'demolish-brush') {
          if (hud.canAfford(50)) {
            const remRoads = roadSystem.demolishInRadius(lastHoverPoint.x, lastHoverPoint.z, 10.0);
            const remFacs = servicesSystem.demolishInRadius(lastHoverPoint.x, lastHoverPoint.z, 10.0);
            const remBlds = zoningSystem.demolishBuildingsInRadius(lastHoverPoint.x, lastHoverPoint.z, 10.0);
            const remProps = assets.clearInRadius(lastHoverPoint.x, lastHoverPoint.z, 10.0);
            if (remRoads > 0 || remFacs > 0 || remBlds > 0 || remProps > 0) {
              hud.spendMoney(50);
              if (audio) audio.playDemolish(true);
              requestShadowUpdate();
              raycastDirty = true;
              refreshToolHover();
            }
          } else if (audio) {
            audio.playError();
          }
        }
      }
    }

    renderer.domElement.addEventListener('mouseup', (e) => {
      if (performance.now() - lastTouchTime < 450) return;
      if (e.button !== 0 || !pointerScreen.isLeftDown) return;
      pointerScreen.isLeftDown = false;
      finishLandscapeStroke();

      const dragDist = Math.hypot(e.clientX - pointerScreen.downX, e.clientY - pointerScreen.downY);
      if (dragDist > 8) return;
      executePrimaryClickAction();
    });

    function updatePointerNDC(clientX, clientY) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerScreen.x = clientX;
      pointerScreen.y = clientY;
      mouseNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      mouseNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      pointerInside = true;
      raycastDirty = true;
    }

    let lastTouchTime = -1000;
    let touchGestureMulti = false;
    let multiTouchCooldownUntil = 0;
    let pendingTouchTimer = null;
    let pendingTouchStart = null;

    function cancelPendingSingleTouch() {
      if (pendingTouchTimer !== null) {
        clearTimeout(pendingTouchTimer);
        pendingTouchTimer = null;
      }
      pendingTouchStart = null;
      if (pointerScreen.isLeftDown) {
        pointerScreen.isLeftDown = false;
        finishLandscapeStroke();
      }
      pointerInside = false;
      sharedUniforms.uCursorActive.value = 0.0;
      roadSystem.clearPreview();
      roadSystem.setDemolishHighlight(null);
      hud.setBuildTooltip(null);
    }

    renderer.domElement.addEventListener(
      'touchstart',
      (e) => {
        lastTouchTime = performance.now();
        if (driveSystem && driveSystem.state.active) return;

        // 2+ dedos: prioridade total para câmera (pinça zoom, pan, rotação ou 3 dedos perspectiva)
        if (e.touches.length >= 2) {
          touchGestureMulti = true;
          multiTouchCooldownUntil = performance.now() + 260;
          cancelPendingSingleTouch();
          return;
        }

        if (e.touches.length === 1 && activeToolConfig) {
          if (performance.now() < multiTouchCooldownUntil) {
            touchGestureMulti = true;
            return;
          }
          touchGestureMulti = false;
          e.preventDefault();
          const t = e.touches[0];
          pendingTouchStart = { x: t.clientX, y: t.clientY };
          if (pendingTouchTimer !== null) clearTimeout(pendingTouchTimer);

          // Janela curta (75ms) para detectar chegada do 2º dedo na pinça sem interagir com o mapa
          pendingTouchTimer = setTimeout(() => {
            pendingTouchTimer = null;
            if (!pendingTouchStart || touchGestureMulti || !activeToolConfig) return;
            const pt = pendingTouchStart;
            pendingTouchStart = null;
            updatePointerNDC(pt.x, pt.y);
            refreshToolHover();
            beginPrimaryAction(pt.x, pt.y);
          }, 75);
        }
      },
      { passive: false }
    );

    renderer.domElement.addEventListener(
      'touchmove',
      (e) => {
        lastTouchTime = performance.now();
        if (driveSystem && driveSystem.state.active) return;

        if (e.touches.length >= 2) {
          touchGestureMulti = true;
          multiTouchCooldownUntil = performance.now() + 260;
          cancelPendingSingleTouch();
          return;
        }

        if (e.touches.length === 1 && activeToolConfig && !touchGestureMulti) {
          if (performance.now() < multiTouchCooldownUntil) return;
          e.preventDefault();
          const t = e.touches[0];
          if (pendingTouchStart) {
            // Ainda na janela de 75ms: apenas atualiza a posição para quando confirmar 1 dedo
            pendingTouchStart.x = t.clientX;
            pendingTouchStart.y = t.clientY;
            return;
          }
          updatePointerNDC(t.clientX, t.clientY);
          refreshToolHover();
        }
      },
      { passive: false }
    );

    renderer.domElement.addEventListener('touchend', (e) => {
      lastTouchTime = performance.now();
      if (driveSystem && driveSystem.state.active) return;

      if (touchGestureMulti) {
        multiTouchCooldownUntil = performance.now() + 220;
        cancelPendingSingleTouch();
        if (e.touches.length === 0) {
          touchGestureMulti = false;
        }
        return;
      }

      if (e.touches.length === 0) {
        if (activeToolConfig && performance.now() >= multiTouchCooldownUntil) {
          if (pendingTouchStart) {
            // Toque rápido (< 75ms) com 1 único dedo
            const pt = pendingTouchStart;
            if (pendingTouchTimer !== null) {
              clearTimeout(pendingTouchTimer);
              pendingTouchTimer = null;
            }
            pendingTouchStart = null;
            updatePointerNDC(pt.x, pt.y);
            refreshToolHover();
            if (activeToolConfig.category === 'zoning' || activeToolConfig.category === 'landscaping') {
              beginPrimaryAction(pt.x, pt.y);
              pointerScreen.isLeftDown = false;
              finishLandscapeStroke();
            } else {
              executePrimaryClickAction();
            }
          } else {
            if (pointerScreen.isLeftDown) {
              pointerScreen.isLeftDown = false;
              finishLandscapeStroke();
            }
            refreshToolHover();
            executePrimaryClickAction();
          }
        } else {
          cancelPendingSingleTouch();
        }
        pointerInside = false;
        hud.setBuildTooltip(null);
      }
    });

    renderer.domElement.addEventListener('touchcancel', () => {
      lastTouchTime = performance.now();
      touchGestureMulti = false;
      cancelPendingSingleTouch();
    });

    let gamepadCtrl = null;

    function setCenterScreenPointer() {
      mouseNDC.set(0, 0);
      pointerScreen.x = window.innerWidth * 0.5;
      pointerScreen.y = window.innerHeight * 0.5;
      pointerInside = true;
    }

    function syncGamepadCrosshairState() {
      if (!gamepadCtrl || !gamepadCtrl.isActive()) return;
      const hideCrosshair = Boolean(
        (driveSystem && driveSystem.isActive()) ||
        (hud.isPhotoModeActive && hud.isPhotoModeActive()) ||
        (hud.hasOpenModal && hud.hasOpenModal()) ||
        (hud.isTopBarFocusActive && hud.isTopBarFocusActive())
      );
      document.body.classList.toggle('gamepad-hide-crosshair', hideCrosshair);
      document.body.classList.toggle(
        'gamepad-demolish',
        Boolean(activeToolConfig && activeToolConfig.category === 'demolish')
      );
    }

    renderer.domElement.addEventListener('mousemove', (e) => {
      if (gamepadCtrl && gamepadCtrl.isActive()) return;
      updatePointerNDC(e.clientX, e.clientY);
    });

    renderer.domElement.addEventListener('mouseleave', () => {
      if (gamepadCtrl && gamepadCtrl.isActive()) return;
      pointerInside = false;
      sharedUniforms.uCursorActive.value = 0.0;
      hud.setBuildTooltip(null);
    });

    window.addEventListener('resize', () => {
      camCtrl.onResize();
      renderer.setPixelRatio(getTargetPixelRatio());
      renderer.setSize(window.innerWidth, window.innerHeight);
      raycastDirty = true;
    });

    let minFrameIntervalMs = perfMode ? 1000 / 32 : 1000 / 60;

    function applyPerformanceMode(enabled, notify = false, save = true) {
      perfMode = Boolean(enabled);
      if (save) {
        try {
          localStorage.setItem(PERF_STORAGE_KEY, perfMode ? '1' : '0');
        } catch (_) {}
      }

      minFrameIntervalMs = perfMode ? 1000 / 32 : 1000 / 60;
      renderer.setPixelRatio(getTargetPixelRatio());
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.shadowMap.enabled = !perfMode;
      if (world.setPerformanceMode) world.setPerformanceMode(perfMode);
      if (assets.setPerformanceMode) assets.setPerformanceMode(perfMode);
      if (hud.setPerfModeState) hud.setPerfModeState(perfMode);

      // Recompila materiais com/sem shadowMap e renderiza imediatamente
      scene.traverse((obj) => {
        if (obj.isMesh && obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m && m.isMaterial) m.needsUpdate = true;
          }
        }
      });
      if (!perfMode) requestShadowUpdate();
      renderer.render(scene, camCtrl.camera);

      if (notify) {
        if (audio) audio.playUiClick();
        hud.showToast(
          perfMode
            ? 'Modo Desempenho ATIVO (32 FPS, sem sombras, menor carga na GPU/CPU)'
            : 'Modo Qualidade Padrão restaurado (60 FPS + sombras)'
        );
      }
    }

    if (perfMode) {
      applyPerformanceMode(true, false, !isFirstVisitPerfPrompt);
    } else if (hud.setPerfModeState) {
      hud.setPerfModeState(false);
    }

    persistence = window.MiniSkylines.Persistence.createPersistenceManager(
      world,
      assets,
      roadSystem,
      servicesSystem,
      zoningSystem,
      hud,
      () => {
        trafficSystem.update(0.016, 1);
        requestShadowUpdate();
      }
    );

    if (hud.setSeedLabel && world.getSeed) {
      const st = world.getMapStats ? world.getMapStats() : null;
      hud.setSeedLabel(world.getSeed(), st ? st.archetypeName : '');
    }
    syncDayNightLighting(hud.simState.minutesOfDay / 60, true);

    if (loaderFill) loaderFill.style.width = '100%';
    renderer.render(scene, camCtrl.camera);
    requestAnimationFrame(() => {
      if (loadingOverlay) loadingOverlay.classList.add('fade-out');
      if (isFirstVisitPerfPrompt && hud.openPerfChoiceModal) {
        hud.openPerfChoiceModal(true);
        if (gamepadCtrl && gamepadCtrl.isActive()) {
          hud.syncModalGamepadFocus();
        }
      }
    });

    if (window.MiniSkylines.Gamepad) {
      gamepadCtrl = window.MiniSkylines.Gamepad.createGamepadController({
        isDriveModeActive: () => Boolean(driveSystem && driveSystem.isActive()),
        isPhotoModeActive: () => Boolean(hud.isPhotoModeActive && hud.isPhotoModeActive()),
        isModalOpen: () => Boolean(hud.hasOpenModal && hud.hasOpenModal()),
        isUiFocusActive: () => Boolean(hud.isTopBarFocusActive && hud.isTopBarFocusActive()),
        onConnected: () => {
          hud.showToast('Controle conectado — Mira Central ativa');
        },
        onDisconnected: () => {
          hud.setTopBarFocus(false);
          hud.clearGamepadFocus();
          document.body.classList.remove('gamepad-hide-crosshair', 'gamepad-demolish');
          hud.showToast('Controle desconectado — Modo Mouse/Teclado');
        },
        onModeChange: (active) => {
          if (active) {
            setCenterScreenPointer();
            syncGamepadCrosshairState();
            raycastDirty = true;
            if (hud.hasOpenModal && hud.hasOpenModal()) hud.syncModalGamepadFocus();
            if (activeToolConfig) refreshToolHover();
          } else {
            hud.setTopBarFocus(false);
            hud.clearGamepadFocus();
            document.body.classList.remove('gamepad-hide-crosshair', 'gamepad-demolish');
            if (driveSystem && driveSystem.isActive()) {
              driveSystem.setVirtualControl('forward', false);
              driveSystem.setVirtualControl('backward', false);
              driveSystem.setVirtualControl('left', false);
              driveSystem.setVirtualControl('right', false);
              driveSystem.setVirtualControl('turbo', false);
              driveSystem.setVirtualControl('handbrake', false);
            }
          }
        },
        onCameraInput: (panX, panY, lookX, lookY, zoomDelta, dt) => {
          camCtrl.applyGamepadInput(panX, panY, lookX, lookY, zoomDelta, dt);
        },
        onPhotoSnap: () => {
          captureHighResPhoto();
        },
        onUiNavigate: (dir) => {
          hud.navigateGamepadUi(dir);
        },
        onUiConfirm: () => {
          hud.confirmGamepadUi();
        },
        onConfirmDown: () => {
          if (!activeToolConfig) return;
          setCenterScreenPointer();
          refreshToolHover();
          beginPrimaryAction(pointerScreen.x, pointerScreen.y);
        },
        onConfirmUp: () => {
          if (!pointerScreen.isLeftDown) return;
          pointerScreen.isLeftDown = false;
          finishLandscapeStroke();
          if (
            activeToolConfig &&
            activeToolConfig.category !== 'zoning' &&
            activeToolConfig.category !== 'landscaping'
          ) {
            setCenterScreenPointer();
            refreshToolHover();
            executePrimaryClickAction();
          }
        },
        onCancel: () => {
          if (driveSystem && driveSystem.isActive()) {
            exitDriveMode();
            return;
          }
          if (hud.isPhotoModeActive && hud.isPhotoModeActive()) {
            hud.setPhotoMode(false);
            return;
          }
          if (hud.closeTopModal && hud.closeTopModal()) {
            return;
          }
          if (hud.isTopBarFocusActive && hud.isTopBarFocusActive()) {
            hud.setTopBarFocus(false);
            if (audio) audio.playUiClick();
            return;
          }
          if (roadStartSnap || roadCurveCtrl) {
            roadStartSnap = null;
            roadCurveCtrl = null;
            currentProposal = null;
            roadSystem.clearPreview();
            hud.setBuildTooltip(null);
            if (audio) audio.playUiClick();
            return;
          }
          if (activeToolConfig) {
            hud.closeCategory();
          }
        },
        onDemolishShortcut: () => {
          hud.triggerDemolishShortcut();
          setCenterScreenPointer();
          raycastDirty = true;
        },
        onToggleBuildMenu: () => {
          hud.toggleBuildMenu();
          setCenterScreenPointer();
          raycastDirty = true;
        },
        onCycleCategory: (dir) => {
          hud.cycleCategory(dir);
          setCenterScreenPointer();
          raycastDirty = true;
        },
        onDpad: (dir) => {
          if (activeToolConfig) {
            if (dir === 'left' || dir === 'right') {
              hud.cycleToolInCategory(dir === 'right' ? 1 : -1);
              setCenterScreenPointer();
              raycastDirty = true;
              return;
            }
            if (activeToolConfig.category === 'roads') {
              hud.toggleRoadMode();
              raycastDirty = true;
              return;
            }
            if (activeToolConfig.category === 'landscaping') {
              hud.cycleBrushSize(dir === 'up' ? 1 : -1);
              raycastDirty = true;
              return;
            }
          }
          hud.cycleSpeed(dir === 'up' || dir === 'right' ? 1 : -1);
        },
        onStartMenu: () => {
          if (hud.hasOpenModal && hud.hasOpenModal()) {
            hud.closeTopModal();
            return;
          }
          const next = !(hud.isTopBarFocusActive && hud.isTopBarFocusActive());
          hud.setTopBarFocus(next);
          if (audio) audio.playUiClick();
        },
        onNewMapMenu: () => {
          if (hud.isTopBarFocusActive && hud.isTopBarFocusActive()) {
            hud.setTopBarFocus(false);
          }
          if (hud.isSavesModalOpen && hud.isSavesModalOpen()) {
            hud.openSavesModal(false);
          }
          const open = !(hud.isNewMapModalOpen && hud.isNewMapModalOpen());
          hud.openNewMapModal(open);
          if (open) hud.syncModalGamepadFocus();
        },
        onToggleGrid: () => hud.toggleGrid(),
        onResetCamera: () => camCtrl.resetView(),
        onDriveUpdate: (d) => {
          if (!driveSystem) return;
          const isPlane = driveSystem.state.vehicleType === 'plane';
          driveSystem.setVirtualControl('forward', d.forward);
          driveSystem.setVirtualControl('backward', d.backward);
          driveSystem.setVirtualControl('left', d.left);
          driveSystem.setVirtualControl('right', d.right);
          driveSystem.setVirtualControl('turbo', isPlane ? d.moveY < -0.18 : d.turbo);
          driveSystem.setVirtualControl('handbrake', isPlane ? d.moveY > 0.18 : d.handbrake);
          driveSystem.setVirtualControl('rollLeft', Boolean(d.rollLeft));
          driveSystem.setVirtualControl('rollRight', Boolean(d.rollRight));
          driveSystem.applyOrbitInput(d.lookX, d.lookY, d.dt);
        },
        onDriveToggleCam: () => {
          if (driveSystem) driveSystem.toggleCameraView();
        },
        onDriveColor: () => {
          if (driveSystem) {
            const name = driveSystem.cycleCarColor();
            if (audio) audio.playUiClick();
            hud.showToast(`Cor: ${name}`);
          }
        },
        onDriveReset: () => {
          if (!driveSystem || !driveSystem.isActive()) return;
          driveSystem.placeOnNearestRoadOrGround(driveSystem.state.x, driveSystem.state.z);
          if (audio) audio.playSnap();
          hud.showToast('Veículo reposicionado');
        },
        onDriveHorn: () => {
          if (audio && audio.playCarHorn) {
            audio.playCarHorn(driveSystem ? driveSystem.state.vehicleType : 'sedan');
          }
        },
        onDriveVehicle: (dir) => {
          if (!driveSystem || !driveSystem.isActive()) return;
          const res = driveSystem.cycleVehicleType(dir);
          if (res && res.ok) {
            hud.showToast(`Veículo: ${res.name}`);
            requestShadowUpdate();
          }
        }
      });
      gamepadCtrl.start();
    }

    window.MiniSkylines.instance = {
      scene,
      renderer,
      world,
      assets,
      roads: roadSystem,
      services: servicesSystem,
      zoning: zoningSystem,
      traffic: trafficSystem,
      drive: driveSystem,
      persistence,
      camera: camCtrl,
      gamepad: gamepadCtrl,
      hud,
      sharedUniforms,
      requestShadowUpdate,
      captureHighResPhoto
    };

    // 7. Loop Principal (60 FPS no modo padrão / 32 FPS no Modo Desempenho)
    let lastFrameTime = performance.now();
    let dayNightTimer = 0;
    let prevCamX = camCtrl.camera.position.x;
    let prevCamZ = camCtrl.camera.position.z;
    let prevCamYaw = camCtrl.state.curYaw;
    let prevCamPitch = camCtrl.state.curPitch;

    function animate(now) {
      requestAnimationFrame(animate);

      if (document.hidden) {
        lastFrameTime = now;
        return;
      }

      const elapsedMs = now - lastFrameTime;
      if (elapsedMs < minFrameIntervalMs) return;

      const dt = Math.min(elapsedMs / 1000, 0.1);
      lastFrameTime = now;

      const envRate =
        hud.simState.speed === 0
          ? 0.22
          : hud.simState.speed === 1
          ? 1.0
          : hud.simState.speed === 2
          ? 1.55
          : 2.2;
      sharedUniforms.uTime.value += dt * envRate;

      sharedUniforms.uGridMix.value +=
        (targetGridMix - sharedUniforms.uGridMix.value) * (1.0 - Math.exp(-9.0 * dt));

      if (driveSystem && driveSystem.isActive()) {
        const tel = driveSystem.update(dt);
        hud.updateDriveTelemetry(tel);
        if (audio) audio.updateDriveAudio(true, tel);
      } else {
        camCtrl.update(dt);
        if (audio) audio.updateDriveAudio(false, null);
      }
      hud.updateSimulation(dt);
      if (hud.simState.speed > 0) {
        dayNightTimer += dt;
        if (dayNightTimer >= 0.25) {
          dayNightTimer = 0;
          syncDayNightLighting(hud.simState.minutesOfDay / 60, false);
        }
      }
      servicesSystem.update(dt, hud.simState.speed);
      zoningSystem.update(dt, hud.simState.speed, hud);
      trafficSystem.update(dt, hud.simState.speed);

      if (audio) {
        const targetH = world.getTerrainHeight(camCtrl.state.curX, camCtrl.state.curZ);
        const waterProx = Math.max(0, Math.min(1, 1.0 - Math.max(0, targetH - world.WATER_LEVEL) / 6.0));
        audio.updateAmbience(dt, {
          camDist: camCtrl.state.curDist,
          camY: camCtrl.camera.position.y,
          waterProximity: waterProx,
          nightFactor: sharedUniforms.uNightFactor.value,
          population: hud.simState.population,
          vehicleCount: trafficSystem.getVehicleCount ? trafficSystem.getVehicleCount() : 0,
          speed: hud.simState.speed,
          driveActive: Boolean(driveSystem && driveSystem.isActive())
        });
      }

      const camMoved =
        Math.abs(camCtrl.camera.position.x - prevCamX) > 0.02 ||
        Math.abs(camCtrl.camera.position.z - prevCamZ) > 0.02 ||
        Math.abs(camCtrl.state.curYaw - prevCamYaw) > 0.002 ||
        Math.abs(camCtrl.state.curPitch - prevCamPitch) > 0.002;
      prevCamX = camCtrl.camera.position.x;
      prevCamZ = camCtrl.camera.position.z;
      prevCamYaw = camCtrl.state.curYaw;
      prevCamPitch = camCtrl.state.curPitch;

      if (gamepadCtrl && gamepadCtrl.isActive()) {
        syncGamepadCrosshairState();
        setCenterScreenPointer();
      }

      if (activeToolConfig && pointerInside && (raycastDirty || camMoved)) {
        raycastDirty = false;
        refreshToolHover();
      }

      // Ação contínua de Terraforming e Pincel de Natureza enquanto o botão esquerdo estiver pressionado
      if (
        pointerScreen.isLeftDown &&
        pointerInside &&
        activeToolConfig &&
        activeToolConfig.category === 'landscaping' &&
        lastHoverPoint
      ) {
        const toolId = activeToolConfig.tool.id;
        const radius = hud.simState.brushRadius;
        if (
          toolId === 'land-raise' ||
          toolId === 'land-lower' ||
          toolId === 'land-level' ||
          toolId === 'land-smooth'
        ) {
          const mode = toolId.slice(5); // 'raise' | 'lower' | 'level' | 'smooth'
          const res = world.applyTerraformBrush({
            mode,
            cx: lastHoverPoint.x,
            cz: lastHoverPoint.z,
            radius,
            dt,
            targetY: terraformLevelY,
            isProtectedFn: isTerrainProtected
          });
          if (res.modified) {
            assets.updateHeightsInRegion(res.minX, res.maxX, res.minZ, res.maxZ);
            if (audio) {
              const curH = world.getTerrainHeight(lastHoverPoint.x, lastHoverPoint.z);
              audio.playTerraform(toolId, curH <= world.WATER_LEVEL + 0.12);
            }
            terraformDirty = true;
            raycastDirty = true;
          }
        } else if (toolId === 'land-trees' || toolId === 'land-nature') {
          natureBrushCooldown -= dt;
          if (natureBrushCooldown <= 0) {
            const count =
              toolId === 'land-trees'
                ? assets.plantTreesAt(lastHoverPoint.x, lastHoverPoint.z, radius, isNatureBlocked)
                : assets.plantRocksShrubsAt(lastHoverPoint.x, lastHoverPoint.z, radius, isNatureBlocked);
            if (count > 0) {
              naturePlantedDirty = true;
              if (audio) {
                if (toolId === 'land-trees') audio.playPlantTree();
                else audio.playPlantRock();
              }
            }
            natureBrushCooldown = 0.11;
          }
        }
      }

      renderer.render(scene, camCtrl.camera);
    }

    requestAnimationFrame(animate);
  }

  window.MiniSkylines.boot = boot;
})();
