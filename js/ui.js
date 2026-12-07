/* ==========================================================================
   MiniSkylines — Interface HUD (Inspirada em Cities: Skylines II)
   Gerencia abas de construção, controles de velocidade, dinheiro, população e RCI
   ========================================================================== */
(function () {
  window.MiniSkylines = window.MiniSkylines || {};

  // Catálogo preparado para receber as ferramentas de construção nas próximas etapas
  const TOOL_CATEGORIES = {
    roads: {
      title: 'Estradas & Pontes Automáticas',
      desc: 'Clique para iniciar, mova para pré-visualizar e clique novamente para construir (pontes surgem automaticamente ao cruzar o rio)',
      cursorRadius: 3.6,
      cursorColor: 0x38bdf8,
      items: [
        { id: 'road-small', name: 'Rua Local (2 Faixas)', cost: 12, unit: '/metro' },
        { id: 'road-medium', name: 'Avenida (4 Faixas)', cost: 22, unit: '/metro' },
        { id: 'road-highway', name: 'Rodovia Expressa', cost: 34, unit: '/metro' }
      ]
    },
    zoning: {
      title: 'Zoneamento Urbano (RCI)',
      desc: 'Clique ou arraste sobre os lotes ao lado das ruas para pintar zonas (edifícios surgem e evoluem conforme a demanda)',
      cursorRadius: 6.2,
      cursorColor: 0x22c55e,
      items: [
        { id: 'zone-res', name: 'Residencial (R)', cost: 0, unit: 'Casas → Prédios', color: 0x22c55e, zoneKey: 'res' },
        { id: 'zone-com', name: 'Comercial (C)', cost: 0, unit: 'Lojas → Torres', color: 0x38bdf8, zoneKey: 'com' },
        { id: 'zone-ind', name: 'Industrial (I)', cost: 0, unit: 'Galpões → Fábricas', color: 0xeab308, zoneKey: 'ind' },
        { id: 'zone-clear', name: 'Deszonear', cost: 0, unit: 'Limpar Lotes', color: 0x94a3b8, zoneKey: null }
      ]
    },
    utilities: {
      title: 'Energia & Água',
      desc: 'Passe o mouse sobre uma usina para ver custo, geração e manutenção • A rede de estradas conduz automaticamente',
      cursorRadius: 5.5,
      cursorColor: 0xfacc15,
      items: [
        {
          id: 'util-wind',
          name: 'Turbina Eólica',
          cost: 3200,
          unit: '+60 MW',
          color: 0xfacc15,
          hoverDetail: 'Turbina Eólica — Custo: $3.200 • Geração: +60 MW • Manutenção: -$35/min • Energia limpa'
        },
        {
          id: 'util-solar',
          name: 'Parque Solar',
          cost: 4200,
          unit: '+95 MW',
          color: 0xfacc15,
          hoverDetail: 'Parque Solar — Custo: $4.200 • Geração: +95 MW • Manutenção: -$18/min • Limpa e econômica'
        },
        {
          id: 'util-thermal',
          name: 'Usina Termelétrica',
          cost: 2800,
          unit: '+160 MW',
          color: 0xfacc15,
          hoverDetail: 'Usina Termelétrica — Custo: $2.800 • Geração: +160 MW • Manutenção: -$55/min • ⚠ Reduz satisfação residencial próxima'
        },
        {
          id: 'util-geothermal',
          name: 'Usina Geotérmica',
          cost: 8500,
          unit: '+260 MW',
          color: 0xfacc15,
          hoverDetail: 'Usina Geotérmica — Custo: $8.500 • Geração: +260 MW • Manutenção: -$48/min • Alta capacidade limpa'
        },
        {
          id: 'util-substation',
          name: 'Subestação Elétrica',
          cost: 1800,
          unit: '+28 MW',
          color: 0xfacc15,
          hoverDetail: 'Subestação Elétrica — Custo: $1.800 • Reforço: +28 MW • Manutenção: -$20/min • Expande rede elétrica'
        },
        {
          id: 'util-water-tower',
          name: 'Torre de Água',
          cost: 2600,
          unit: '+60 m³',
          color: 0x38bdf8,
          hoverDetail: 'Torre de Água — Custo: $2.600 • Abastecimento: +60 m³ • Manutenção: -$28/min'
        },
        {
          id: 'util-pump',
          name: 'Estação de Bombeamento',
          cost: 2400,
          unit: '+85 m³',
          color: 0x38bdf8,
          hoverDetail: 'Estação de Bombeamento — Custo: $2.400 • Abastecimento: +85 m³ • Manutenção: -$24/min'
        }
      ]
    },
    services: {
      title: 'Serviços Públicos',
      desc: 'Cobertura verde que eleva a satisfação dos moradores e acelera a evolução dos prédios ao redor',
      cursorRadius: 6.0,
      cursorColor: 0x22c55e,
      items: [
        { id: 'srv-clinic', name: 'Clínica Médica', cost: 4800, unit: 'Saúde • -$55/m', color: 0x22c55e },
        { id: 'srv-police', name: 'Delegacia de Polícia', cost: 5200, unit: 'Ordem • -$60/m', color: 0x22c55e },
        { id: 'srv-park', name: 'Parque Urbano', cost: 1400, unit: 'Lazer • -$15/m', color: 0x22c55e }
      ]
    },
    landscaping: {
      title: 'Paisagismo & Relevo',
      desc: 'Clique e segure para esculpir o relevo (escavar abaixo de 0m cria lagos/canais) ou pintar vegetação',
      cursorRadius: 16.0,
      cursorColor: 0x38bdf8,
      items: [
        {
          id: 'land-raise',
          name: 'Elevar Terreno',
          cost: 0,
          unit: 'Morros & Platôs',
          color: 0x38bdf8,
          hoverDetail: 'Elevar Terreno — Clique e segure para criar morros e platôs suaves • Protege estradas e prédios'
        },
        {
          id: 'land-lower',
          name: 'Rebaixar Terreno',
          cost: 0,
          unit: 'Vales & Lagos',
          color: 0x0ea5e9,
          hoverDetail: 'Rebaixar Terreno — Escava vales; abaixo do nível da água (0m) cria lagos e canais naturalmente'
        },
        {
          id: 'land-level',
          name: 'Nivelar Terreno',
          cost: 0,
          unit: 'Igualar Altura',
          color: 0xf59e0b,
          hoverDetail: 'Nivelar Terreno — Iguala a área arrastada à altura exata onde o clique começou'
        },
        {
          id: 'land-smooth',
          name: 'Suavizar Relevo',
          cost: 0,
          unit: 'Arredondar',
          color: 0xa78bfa,
          hoverDetail: 'Suavizar Relevo — Arredonda degraus e encostas íngremes para facilitar a construção'
        },
        {
          id: 'land-trees',
          name: 'Plantar Árvores',
          cost: 0,
          unit: 'Bosques Low-Poly',
          color: 0x22c55e,
          hoverDetail: 'Plantar Árvores — Clique ou arraste para plantar árvores variadas (remova com Demolir)'
        },
        {
          id: 'land-nature',
          name: 'Pedras & Arbustos',
          cost: 0,
          unit: 'Detalhes Naturais',
          color: 0x84cc16,
          hoverDetail: 'Pedras & Arbustos — Clique ou arraste para adicionar pedras e arbustos (remova com Demolir)'
        }
      ]
    },
    demolish: {
      title: 'Demolir & Limpar',
      desc: 'Modo de remoção de estruturas, vias, árvores, pedras e arbustos',
      cursorRadius: 5.2,
      cursorColor: 0xf97316,
      items: [
        { id: 'demolish-single', name: 'Demolição Precisa', cost: 15, unit: 'Unidade / Prop' },
        { id: 'demolish-brush', name: 'Limpar Área (Pincel)', cost: 50, unit: 'Raio 10m' }
      ]
    }
  };

  const BRUSH_SIZES = {
    small: 8.0,
    medium: 16.0,
    large: 28.0
  };

  function createHUD(callbacks) {
    const simState = {
      cityName: 'Vale do Rio Claro',
      money: 100000,
      netPerMin: 0,
      population: 0,
      speed: 1,
      lastNonZeroSpeed: 1,
      day: 1,
      minutesOfDay: 8 * 60, // 08:00
      rci: { r: 74, c: 46, i: 58 },
      activeCategory: null,
      activeTool: null,
      roadMode: 'straight',
      brushSize: 'medium',
      brushRadius: BRUSH_SIZES.medium,
      gridEnabled: false,
      budgetOpen: false
    };

    // Referências DOM
    const dockTabs = Array.from(document.querySelectorAll('.dock-tab'));
    const speedBtns = Array.from(document.querySelectorAll('.speed-btn'));
    const drawer = document.getElementById('tool-drawer');
    const drawerTitle = document.getElementById('drawer-title');
    const drawerDesc = document.getElementById('drawer-desc');
    const drawerItems = document.getElementById('drawer-items');
    const drawerClose = document.getElementById('drawer-close');
    const roadModeGroup = document.getElementById('road-mode-group');
    const roadModeBtns = Array.from(document.querySelectorAll('[data-road-mode]'));
    const brushSizeGroup = document.getElementById('brush-size-group');
    const brushSizeBtns = Array.from(document.querySelectorAll('.brush-size-btn'));

    const activeBanner = document.getElementById('active-tool-banner');
    const activeToolText = document.getElementById('active-tool-text');
    const toolPulse = document.getElementById('tool-pulse');
    const coordsReadout = document.getElementById('coords-readout');

    const buildTooltip = document.getElementById('build-tooltip');
    const btTitle = document.getElementById('bt-title');
    const btMeta = document.getElementById('bt-meta');

    const statMoney = document.getElementById('stat-money');
    const statDelta = document.getElementById('stat-delta');
    const statPop = document.getElementById('stat-pop');
    const simDate = document.getElementById('sim-date');
    const simBadge = document.getElementById('sim-state-badge');

    const btnBudget = document.getElementById('btn-budget');
    const budgetPanel = document.getElementById('budget-panel');
    const budgetClose = document.getElementById('budget-close');
    const bpIncRes = document.getElementById('bp-inc-res');
    const bpIncCom = document.getElementById('bp-inc-com');
    const bpIncInd = document.getElementById('bp-inc-ind');
    const bpExpRoads = document.getElementById('bp-exp-roads');
    const bpExpPower = document.getElementById('bp-exp-power');
    const bpExpWater = document.getElementById('bp-exp-water');
    const bpExpServices = document.getElementById('bp-exp-services');
    const bpPowerStat = document.getElementById('bp-power-stat');
    const bpWaterStat = document.getElementById('bp-water-stat');
    const bpSatStat = document.getElementById('bp-sat-stat');
    const bpNetTotal = document.getElementById('bp-net-total');

    const rciBarR = document.getElementById('rci-bar-r');
    const rciBarC = document.getElementById('rci-bar-c');
    const rciBarI = document.getElementById('rci-bar-i');

    const btnGrid = document.getElementById('btn-grid');
    const btnResetCam = document.getElementById('btn-reset-cam');
    const sunSlider = document.getElementById('sun-slider');
    const timePhaseLabel = document.getElementById('time-phase-label');
    const closeHint = document.getElementById('close-hint');
    const controlsHint = document.getElementById('controls-hint');

    const btnNewMap = document.getElementById('btn-new-map');
    const btnSave = document.getElementById('btn-save');
    const btnLoad = document.getElementById('btn-load');
    const btnExample = document.getElementById('btn-example');
    const btnDrive = document.getElementById('btn-drive');
    const btnPhoto = document.getElementById('btn-photo');
    const btnPhotoSnap = document.getElementById('btn-photo-snap');
    const btnPhotoExit = document.getElementById('btn-photo-exit');
    const photoExitBar = document.getElementById('photo-exit-bar');
    const driveHud = document.getElementById('drive-hud');
    const btnDriveVehicle = document.getElementById('btn-drive-vehicle');
    const btnDriveColor = document.getElementById('btn-drive-color');
    const btnDriveReset = document.getElementById('btn-drive-reset');
    const btnDriveCam = document.getElementById('btn-drive-cam');
    const btnDriveExit = document.getElementById('btn-drive-exit');
    const btnFullscreen = document.getElementById('btn-fullscreen');
    const driveTouchBtns = document.querySelectorAll('.drive-touch-btn');
    const driveTouchTurboBtn = document.querySelector('.drive-touch-btn.turbo');
    const driveTouchBrakeBtn = document.querySelector('.drive-touch-btn.brake');
    const driveSpeedVal = document.getElementById('drive-speed-val');
    const driveCamLabel = document.getElementById('drive-cam-label');
    const seedValueEl = document.getElementById('seed-value');
    const btnCopySeed = document.getElementById('btn-copy-seed');
    const newMapModal = document.getElementById('newmap-modal');
    const newMapClose = document.getElementById('newmap-close');
    const newMapStyle = document.getElementById('newmap-style');
    const newMapSize = document.getElementById('newmap-size');
    const newMapInput = document.getElementById('newmap-seed-input');
    const newMapDice = document.getElementById('newmap-dice');
    const newMapGenerate = document.getElementById('newmap-generate');
    const cityNameBtn = document.getElementById('city-name-btn');
    const cityNameText = document.getElementById('city-name-text');
    const savesModal = document.getElementById('saves-modal');
    const savesClose = document.getElementById('saves-close');
    const saveNameInput = document.getElementById('save-name-input');
    const btnApplyCityName = document.getElementById('btn-apply-city-name');
    const btnSaveNew = document.getElementById('btn-save-new');
    const btnSaveOverwrite = document.getElementById('btn-save-overwrite');
    const savesCount = document.getElementById('saves-count');
    const savesListEl = document.getElementById('saves-list');
    const btnPerf = document.getElementById('btn-perf');
    const btnAudio = document.getElementById('btn-audio');
    const btnTutorial = document.getElementById('btn-tutorial');
    const tutorialModal = document.getElementById('tutorial-modal');
    const tutorialClose = document.getElementById('tutorial-close');
    const tutorialOk = document.getElementById('tutorial-ok');
    const exampleConfirmModal = document.getElementById('example-confirm-modal');
    const exampleConfirmClose = document.getElementById('example-confirm-close');
    const exampleConfirmCancel = document.getElementById('example-confirm-cancel');
    const exampleConfirmOk = document.getElementById('example-confirm-ok');
    const hudRoot = document.getElementById('hud');
    const hudBottom = document.querySelector('.hud-bottom');
    const btnMobileMenu = document.getElementById('btn-mobile-menu');
    const hudToast = document.getElementById('hud-toast');
    let mobileMenuOpen = false;

    function syncBottomOffset() {
      if (!hudRoot || !hudBottom || !hudBottom.getBoundingClientRect) return;
      const rect = hudBottom.getBoundingClientRect();
      if (rect.height <= 0) return;
      const offset = Math.max(48, Math.ceil(window.innerHeight - rect.top + 8));
      hudRoot.style.setProperty('--hud-bottom-offset', `${offset}px`);
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', syncBottomOffset);
      if (typeof ResizeObserver !== 'undefined' && hudBottom) {
        try {
          const ro = new ResizeObserver(syncBottomOffset);
          ro.observe(hudBottom);
        } catch (_) {}
      }
      if (typeof requestAnimationFrame !== 'undefined') {
        requestAnimationFrame(syncBottomOffset);
      }
    }

    function toggleMobileMenu(force) {
      mobileMenuOpen = typeof force === 'boolean' ? force : !mobileMenuOpen;
      if (hudRoot) hudRoot.classList.toggle('mobile-menu-open', mobileMenuOpen);
      if (btnMobileMenu) {
        btnMobileMenu.classList.toggle('active', mobileMenuOpen);
        btnMobileMenu.setAttribute('aria-expanded', String(mobileMenuOpen));
      }
    }
    let toastTimer = null;
    let photoModeActive = false;
    let driveModeActive = false;
    let currentSeedText = '';
    let newMapModalOpen = false;
    let savesModalOpen = false;
    let tutorialModalOpen = false;
    let exampleConfirmOpen = false;
    const TUTORIAL_SEEN_KEY = 'miniskylines_tutorial_seen_v1';
    let editingSaveId = null;
    let confirmDeleteId = null;
    let confirmDeleteTimer = null;
    let cachedSaves = [];
    let cachedActiveSaveId = null;

    function setCityName(name) {
      const clean = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 36) || 'Vale do Rio Claro';
      simState.cityName = clean;
      if (cityNameText) cityNameText.textContent = clean;
      if (saveNameInput && !savesModalOpen) saveNameInput.value = clean;
    }

    function formatSaveDate(ts) {
      if (!ts) return 'Data indisponível';
      try {
        const d = new Date(ts);
        const dd = String(d.getDate()).padStart(2, '0');
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const yyyy = d.getFullYear();
        const hh = String(d.getHours()).padStart(2, '0');
        const min = String(d.getMinutes()).padStart(2, '0');
        return `${dd}/${mm}/${yyyy} • ${hh}:${min}`;
      } catch (_) {
        return '';
      }
    }

    function escapeHtml(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function renderSavesList(saves, activeId) {
      cachedSaves = Array.isArray(saves) ? saves : [];
      cachedActiveSaveId = activeId || null;

      if (savesCount) savesCount.textContent = String(cachedSaves.length);
      if (btnSaveOverwrite) {
        const hasActive = Boolean(cachedActiveSaveId && cachedSaves.some((s) => s.id === cachedActiveSaveId));
        btnSaveOverwrite.classList.toggle('hidden', !hasActive);
      }
      if (!savesListEl) return;

      savesListEl.innerHTML = '';
      if (cachedSaves.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'saves-empty';
        empty.textContent = 'Nenhuma cidade salva ainda. Escolha um nome acima e clique em "Salvar Novo".';
        savesListEl.appendChild(empty);
        return;
      }

      cachedSaves.forEach((slot) => {
        const isCurrent = slot.id === cachedActiveSaveId;
        const isEditing = slot.id === editingSaveId;
        const isConfirmDel = slot.id === confirmDeleteId;

        const card = document.createElement('div');
        card.className = 'save-slot-item' + (isCurrent ? ' active-slot' : '');
        card.setAttribute('role', 'listitem');

        const popText = (slot.population || 0).toLocaleString('pt-BR');
        const moneyText = formatMoney(typeof slot.money === 'number' ? slot.money : 100000);
        const dayText = `Dia ${slot.day || 1}`;
        const dateText = formatSaveDate(slot.savedAt);
        const seedMeta = slot.seed ? ` • ${escapeHtml(slot.seed)}` : '';

        if (isEditing) {
          card.innerHTML = `
            <div class="save-slot-edit-row">
              <input type="text" class="newmap-input save-inline-input" maxlength="36" value="${escapeHtml(slot.name)}" aria-label="Novo nome do save" />
              <button type="button" class="save-act-btn primary save-inline-ok">Salvar</button>
              <button type="button" class="save-act-btn save-inline-cancel">Cancelar</button>
            </div>
            <div class="save-slot-meta">${dateText} • ${popText} hab • ${moneyText} • ${dayText}${seedMeta}</div>
          `;
          const inp = card.querySelector('.save-inline-input');
          const btnOk = card.querySelector('.save-inline-ok');
          const btnCancel = card.querySelector('.save-inline-cancel');

          const commitRename = () => {
            const val = inp ? inp.value.trim() : '';
            if (!val) {
              showToast('Digite um nome válido.');
              return;
            }
            editingSaveId = null;
            if (callbacks.onRenameSlot) callbacks.onRenameSlot(slot.id, val);
          };
          if (btnOk) btnOk.addEventListener('click', commitRename);
          if (btnCancel) {
            btnCancel.addEventListener('click', () => {
              editingSaveId = null;
              renderSavesList(cachedSaves, cachedActiveSaveId);
            });
          }
          if (inp) {
            inp.addEventListener('keydown', (e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitRename();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                editingSaveId = null;
                renderSavesList(cachedSaves, cachedActiveSaveId);
              }
            });
            requestAnimationFrame(() => {
              inp.focus();
              inp.select();
            });
          }
        } else {
          card.innerHTML = `
            <div class="save-slot-top">
              <div class="save-slot-title-wrap">
                <span class="save-slot-name">${escapeHtml(slot.name)}</span>
                ${isCurrent ? '<span class="save-current-badge">Atual</span>' : ''}
              </div>
              <span class="save-slot-date">${dateText}</span>
            </div>
            <div class="save-slot-meta">${popText} hab • ${moneyText} • ${dayText}${seedMeta}</div>
            <div class="save-slot-actions">
              <button type="button" class="save-act-btn primary" data-act="load">Carregar</button>
              <button type="button" class="save-act-btn" data-act="overwrite">Sobrescrever</button>
              <button type="button" class="save-act-btn" data-act="rename">Renomear</button>
              <button type="button" class="save-act-btn danger${isConfirmDel ? ' confirming' : ''}" data-act="delete">${isConfirmDel ? 'Confirmar?' : 'Excluir'}</button>
            </div>
          `;

          card.querySelector('[data-act="load"]').addEventListener('click', () => {
            openSavesModal(false);
            if (callbacks.onLoadSlot) callbacks.onLoadSlot(slot.id, slot.name);
          });
          card.querySelector('[data-act="overwrite"]').addEventListener('click', () => {
            const customName = saveNameInput && isCurrent ? saveNameInput.value.trim() : '';
            if (callbacks.onOverwriteSlot) callbacks.onOverwriteSlot(slot.id, customName || slot.name);
          });
          card.querySelector('[data-act="rename"]').addEventListener('click', () => {
            confirmDeleteId = null;
            editingSaveId = slot.id;
            renderSavesList(cachedSaves, cachedActiveSaveId);
          });
          card.querySelector('[data-act="delete"]').addEventListener('click', () => {
            if (confirmDeleteId === slot.id) {
              clearTimeout(confirmDeleteTimer);
              confirmDeleteId = null;
              if (callbacks.onDeleteSlot) callbacks.onDeleteSlot(slot.id, slot.name);
            } else {
              confirmDeleteId = slot.id;
              clearTimeout(confirmDeleteTimer);
              confirmDeleteTimer = setTimeout(() => {
                if (confirmDeleteId === slot.id) {
                  confirmDeleteId = null;
                  renderSavesList(cachedSaves, cachedActiveSaveId);
                }
              }, 3200);
              renderSavesList(cachedSaves, cachedActiveSaveId);
            }
          });
        }

        savesListEl.appendChild(card);
      });
    }

    function openSavesModal(open = true, mode = 'save') {
      savesModalOpen = Boolean(open);
      if (!savesModal) return;
      if (savesModalOpen) {
        if (newMapModalOpen) openNewMapModal(false);
        if (tutorialModalOpen) openTutorialModal(false);
        if (exampleConfirmOpen) openExampleConfirmModal(false);
        toggleBudgetPanel(false);
        toggleMobileMenu(false);
        editingSaveId = null;
        confirmDeleteId = null;
        if (saveNameInput) saveNameInput.value = simState.cityName || 'Vale do Rio Claro';
        if (callbacks.onRequestSavesList) {
          const info = callbacks.onRequestSavesList();
          if (info) renderSavesList(info.saves, info.activeId);
        }
        savesModal.classList.remove('hidden');
        if (mode === 'save' && saveNameInput) {
          requestAnimationFrame(() => {
            saveNameInput.focus();
            saveNameInput.select();
          });
        }
      } else {
        savesModal.classList.add('hidden');
        editingSaveId = null;
        confirmDeleteId = null;
        if (saveNameInput) saveNameInput.blur();
        if (document.activeElement && savesModal.contains(document.activeElement)) {
          document.activeElement.blur();
        }
      }
    }

    function showToast(msg) {
      if (!hudToast) return;
      hudToast.textContent = msg;
      hudToast.classList.remove('hidden');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => hudToast.classList.add('hidden'), 2600);
    }

    function setSeedLabel(seed, archetypeName = '') {
      currentSeedText = seed ? String(seed) : '';
      if (seedValueEl) {
        seedValueEl.textContent = currentSeedText || '—';
        if (seedValueEl.parentElement) {
          seedValueEl.parentElement.title = archetypeName
            ? `${archetypeName} • Mesma seed sempre gera o mesmo mapa`
            : 'Seed do mapa atual (mesma seed = mesmo mapa)';
        }
      }
    }

    function setPerfModeState(enabled) {
      if (!btnPerf) return;
      btnPerf.classList.toggle('active', Boolean(enabled));
      btnPerf.setAttribute('aria-pressed', String(Boolean(enabled)));
      btnPerf.title = enabled
        ? 'Modo Desempenho ATIVO (clique para voltar à qualidade padrão)'
        : 'Ativar Modo Desempenho (reduz uso de CPU/GPU para ~25% ou menos)';
    }

    function setAudioMuted(isMuted) {
      if (!btnAudio) return;
      btnAudio.classList.toggle('muted', Boolean(isMuted));
      btnAudio.setAttribute('aria-pressed', String(Boolean(isMuted)));
      btnAudio.title = isMuted ? 'Ativar som (M)' : 'Silenciar som (M)';
    }

    function openExampleConfirmModal(open = true) {
      exampleConfirmOpen = Boolean(open);
      if (!exampleConfirmModal) return;
      if (exampleConfirmOpen) {
        if (newMapModalOpen) openNewMapModal(false);
        if (savesModalOpen) openSavesModal(false);
        if (tutorialModalOpen) openTutorialModal(false);
        toggleBudgetPanel(false);
        toggleMobileMenu(false);
        exampleConfirmModal.classList.remove('hidden');
      } else {
        exampleConfirmModal.classList.add('hidden');
      }
    }

    function openTutorialModal(open = true) {
      tutorialModalOpen = Boolean(open);
      if (!tutorialModal) return;
      if (tutorialModalOpen) {
        if (newMapModalOpen) openNewMapModal(false);
        if (savesModalOpen) openSavesModal(false);
        if (exampleConfirmOpen) openExampleConfirmModal(false);
        toggleBudgetPanel(false);
        toggleMobileMenu(false);
        tutorialModal.classList.remove('hidden');
      } else {
        tutorialModal.classList.add('hidden');
        try {
          localStorage.setItem(TUTORIAL_SEEN_KEY, '1');
        } catch (_) {}
      }
    }

    const perfChoiceModal = document.getElementById('perf-choice-modal');
    const btnChoosePerf = document.getElementById('btn-choose-perf');
    const btnChooseQuality = document.getElementById('btn-choose-quality');
    let perfChoiceModalOpen = false;

    function openPerfChoiceModal(open = true) {
      perfChoiceModalOpen = Boolean(open);
      if (!perfChoiceModal) return;
      perfChoiceModal.classList.toggle('hidden', !perfChoiceModalOpen);
      if (perfChoiceModalOpen) {
        if (tutorialModalOpen) openTutorialModal(false);
        if (savesModalOpen) openSavesModal(false);
        if (newMapModalOpen) openNewMapModal(false);
        if (exampleConfirmOpen) openExampleConfirmModal(false);
      }
    }

    if (btnChoosePerf) {
      btnChoosePerf.addEventListener('click', () => {
        openPerfChoiceModal(false);
        if (callbacks.onChoosePerfMode) callbacks.onChoosePerfMode(true);
      });
    }
    if (btnChooseQuality) {
      btnChooseQuality.addEventListener('click', () => {
        openPerfChoiceModal(false);
        if (callbacks.onChoosePerfMode) callbacks.onChoosePerfMode(false);
      });
    }

    function openNewMapModal(open = true) {
      newMapModalOpen = Boolean(open);
      if (!newMapModal) return;
      newMapModal.classList.toggle('hidden', !newMapModalOpen);
      if (newMapModalOpen) {
        if (tutorialModalOpen) openTutorialModal(false);
        if (savesModalOpen) openSavesModal(false);
        if (exampleConfirmOpen) openExampleConfirmModal(false);
        if (newMapStyle) newMapStyle.value = '';
        if (newMapSize) newMapSize.value = '1';
        if (newMapInput) {
          newMapInput.value = '';
          requestAnimationFrame(() => newMapInput.focus());
        }
      } else {
        if (newMapInput) newMapInput.blur();
        if (newMapStyle) newMapStyle.blur();
        if (newMapSize) newMapSize.blur();
      }
    }

    function setPhotoMode(active) {
      photoModeActive = Boolean(active);
      if (hudRoot) hudRoot.classList.toggle('photo-hidden', photoModeActive || driveModeActive);
      if (photoExitBar) photoExitBar.classList.toggle('hidden', !photoModeActive);
      if (photoModeActive) {
        closeCategory();
        toggleBudgetPanel(false);
        openSavesModal(false);
        openTutorialModal(false);
        openExampleConfirmModal(false);
      }
    }

    function setDriveMode(active) {
      driveModeActive = Boolean(active);
      if (hudRoot) hudRoot.classList.toggle('photo-hidden', driveModeActive || photoModeActive);
      if (driveHud) driveHud.classList.toggle('hidden', !driveModeActive);
      if (driveModeActive) {
        closeCategory();
        toggleBudgetPanel(false);
        openNewMapModal(false);
        openSavesModal(false);
        openTutorialModal(false);
        openExampleConfirmModal(false);
      }
    }

    function updateDriveTelemetry(tel) {
      if (!tel) return;
      if (driveSpeedVal) driveSpeedVal.textContent = String(tel.speedKmh || 0);
      if (driveCamLabel) driveCamLabel.textContent = tel.camLabel || 'Câmera: 3ª Pessoa';
      if (btnDriveVehicle && tel.vehicleName) {
        btnDriveVehicle.textContent = `Veículo: ${tel.vehicleName}`;
      }
      const isPlane = tel.vehicleType === 'plane';
      if (driveTouchTurboBtn) driveTouchTurboBtn.textContent = isPlane ? 'SUBIR' : 'TURBO';
      if (driveTouchBrakeBtn) driveTouchBrakeBtn.textContent = isPlane ? 'DESCER' : 'FREIO';
    }

    function setTimePhaseLabel(label) {
      if (timePhaseLabel && label) timePhaseLabel.textContent = label;
    }

    function formatMoney(val) {
      const sign = val < 0 ? '-' : '';
      const abs = Math.abs(Math.round(val));
      return sign + '$' + abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    }

    function renderStats() {
      statMoney.textContent = formatMoney(simState.money);
      const net = Math.round(simState.netPerMin || 0);
      const dSign = net > 0 ? '+' : '';
      statDelta.textContent = `${dSign}${formatMoney(net)}/min`;
      statDelta.classList.toggle('positive', net > 0);
      statDelta.classList.toggle('negative', net < 0);
      statPop.textContent = simState.population.toLocaleString('pt-BR');

      rciBarR.style.height = `${simState.rci.r}%`;
      rciBarC.style.height = `${simState.rci.c}%`;
      rciBarI.style.height = `${simState.rci.i}%`;
    }

    let lastBudgetData = null;
    let lastDeltaStr = '';

    function renderBudgetPanel(b) {
      if (!b || !bpIncRes) return;
      bpIncRes.textContent = `+${formatMoney(b.incomeRes)}`;
      bpIncCom.textContent = `+${formatMoney(b.incomeCom)}`;
      bpIncInd.textContent = `+${formatMoney(b.incomeInd)}`;
      bpExpRoads.textContent = `-${formatMoney(b.expRoads)}`;
      bpExpPower.textContent = `-${formatMoney(b.expPower)}`;
      bpExpWater.textContent = `-${formatMoney(b.expWater)}`;
      bpExpServices.textContent = `-${formatMoney(b.expServices)}`;
      bpPowerStat.textContent = `${b.powerDemand}/${b.powerSupply} MW`;
      bpWaterStat.textContent = `${b.waterDemand}/${b.waterSupply} m³`;
      bpSatStat.textContent = `${b.avgSatisfaction}%`;

      const sign = b.netPerMin > 0 ? '+' : '';
      bpNetTotal.textContent = `${sign}${formatMoney(b.netPerMin)}/min`;
      bpNetTotal.style.color = b.netPerMin >= 0 ? 'var(--money-green)' : '#fda4af';
    }

    function updateBudget(b) {
      if (!b) return;
      lastBudgetData = b;
      simState.netPerMin = b.netPerMin;

      // Só escreve nos 13 nós DOM do painel financeiro quando ele está aberto!
      if (simState.budgetOpen) {
        renderBudgetPanel(b);
      }

      const dSign = b.netPerMin > 0 ? '+' : '';
      const nextDeltaStr = `${dSign}${formatMoney(b.netPerMin)}/min`;
      if (nextDeltaStr !== lastDeltaStr) {
        lastDeltaStr = nextDeltaStr;
        statDelta.textContent = nextDeltaStr;
        statDelta.classList.toggle('positive', b.netPerMin > 0);
        statDelta.classList.toggle('negative', b.netPerMin < 0);
      }
    }

    function toggleBudgetPanel(forceVal) {
      simState.budgetOpen = typeof forceVal === 'boolean' ? forceVal : !simState.budgetOpen;
      if (simState.budgetOpen) {
        syncBottomOffset();
        if (lastBudgetData) renderBudgetPanel(lastBudgetData);
      }
      if (budgetPanel) budgetPanel.classList.toggle('hidden', !simState.budgetOpen);
      if (btnBudget) btnBudget.classList.toggle('active', simState.budgetOpen);
    }

    function renderClock() {
      const totalMins = Math.floor(simState.minutesOfDay);
      const hh = String(Math.floor(totalMins / 60) % 24).padStart(2, '0');
      const mm = String(totalMins % 60).padStart(2, '0');
      simDate.textContent = `Dia ${simState.day} • ${hh}:${mm}`;
    }

    function setSpeed(speed) {
      if (speed > 0) simState.lastNonZeroSpeed = speed;
      simState.speed = speed;

      speedBtns.forEach((btn) => {
        btn.classList.toggle('active', Number(btn.dataset.speed) === speed);
      });

      if (speed === 0) {
        simBadge.textContent = 'PAUSADO';
        simBadge.classList.add('paused');
      } else {
        simBadge.textContent = `${speed}x`;
        simBadge.classList.remove('paused');
      }

      if (callbacks.onSpeedChange) callbacks.onSpeedChange(speed);
    }

    function selectTool(categoryKey, toolItem) {
      simState.activeTool = toolItem;
      const cat = TOOL_CATEGORIES[categoryKey];

      Array.from(drawerItems.querySelectorAll('.tool-card')).forEach((card) => {
        const isSel = card.dataset.toolId === toolItem.id;
        card.classList.toggle('selected', isSel && categoryKey !== 'demolish');
        card.classList.toggle('demolish-selected', isSel && categoryKey === 'demolish');
      });

      activeBanner.classList.remove('hidden');
      activeToolText.textContent = `${toolItem.name}`;
      toolPulse.classList.toggle('demolish', categoryKey === 'demolish');

      const colorHex = toolItem.color || cat.cursorColor;
      const effectiveRadius = categoryKey === 'landscaping' ? simState.brushRadius : cat.cursorRadius;
      if (callbacks.onToolChange) {
        callbacks.onToolChange({
          category: categoryKey,
          tool: toolItem,
          radius: effectiveRadius,
          colorHex,
          showGrid: categoryKey !== 'demolish' && categoryKey !== 'landscaping'
        });
      }
    }

    function setBrushSize(sizeKey) {
      if (!BRUSH_SIZES[sizeKey]) return;
      simState.brushSize = sizeKey;
      simState.brushRadius = BRUSH_SIZES[sizeKey];
      brushSizeBtns.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.brushSize === sizeKey);
      });
      if (callbacks.onBrushSizeChange) {
        callbacks.onBrushSizeChange(simState.brushRadius, sizeKey);
      }
      if (simState.activeCategory === 'landscaping' && simState.activeTool) {
        selectTool('landscaping', simState.activeTool);
      }
    }

    function setRoadMode(mode) {
      if (mode !== 'straight' && mode !== 'curve') return;
      simState.roadMode = mode;
      roadModeBtns.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.roadMode === mode);
      });
      if (simState.activeCategory === 'roads' && drawerDesc) {
        drawerDesc.textContent =
          mode === 'curve'
            ? 'Modo Curva: Clique 1 para início, Clique 2 para puxar a curva e Clique 3 para finalizar'
            : TOOL_CATEGORIES.roads.desc;
      }
      if (callbacks.onRoadModeChange) callbacks.onRoadModeChange(mode);
    }

    let lastOpenedCategory = 'roads';

    function openCategory(categoryKey) {
      if (simState.activeCategory === categoryKey) {
        closeCategory();
        return;
      }

      const cat = TOOL_CATEGORIES[categoryKey];
      if (!cat) return;

      lastOpenedCategory = categoryKey;
      simState.activeCategory = categoryKey;
      syncBottomOffset();

      dockTabs.forEach((t) => {
        t.classList.toggle('active', t.dataset.category === categoryKey);
      });

      drawerTitle.textContent = cat.title;
      drawerDesc.textContent =
        categoryKey === 'roads' && simState.roadMode === 'curve'
          ? 'Modo Curva: Clique 1 para início, Clique 2 para puxar a curva e Clique 3 para finalizar'
          : cat.desc;
      drawerItems.innerHTML = '';
      if (roadModeGroup) {
        roadModeGroup.classList.toggle('hidden', categoryKey !== 'roads');
      }
      if (brushSizeGroup) {
        brushSizeGroup.classList.toggle('hidden', categoryKey !== 'landscaping');
      }

      cat.items.forEach((item, index) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tool-card';
        btn.dataset.toolId = item.id;
        if (item.hoverDetail) btn.title = item.hoverDetail;
        const costLabel = item.cost > 0 ? formatMoney(item.cost) : 'Gratuito';
        btn.innerHTML = `
          <span class="tool-card-name">${item.name}</span>
          <div class="tool-card-meta">
            <span class="tool-card-cost">${costLabel}</span>
            <span>${item.unit}</span>
          </div>
        `;
        btn.addEventListener('mouseenter', () => {
          if (item.hoverDetail) drawerDesc.textContent = item.hoverDetail;
        });
        btn.addEventListener('mouseleave', () => {
          const activeItem = simState.activeTool;
          drawerDesc.textContent =
            activeItem && activeItem.hoverDetail ? activeItem.hoverDetail : cat.desc;
        });
        btn.addEventListener('click', () => {
          selectTool(categoryKey, item);
          if (item.hoverDetail) drawerDesc.textContent = item.hoverDetail;
        });
        drawerItems.appendChild(btn);

        if (index === 0) {
          selectTool(categoryKey, item);
          if (item.hoverDetail) drawerDesc.textContent = item.hoverDetail;
        }
      });

      drawer.classList.remove('hidden');
    }

    function closeCategory() {
      simState.activeCategory = null;
      simState.activeTool = null;
      dockTabs.forEach((t) => t.classList.remove('active'));
      drawer.classList.add('hidden');
      if (roadModeGroup) roadModeGroup.classList.add('hidden');
      if (brushSizeGroup) brushSizeGroup.classList.add('hidden');
      activeBanner.classList.add('hidden');
      setBuildTooltip(null);

      if (callbacks.onToolChange) {
        callbacks.onToolChange(null);
      }
    }

    function canAfford(cost) {
      return simState.money >= cost;
    }

    function spendMoney(cost) {
      if (cost <= 0) return true;
      if (simState.money < cost) return false;
      simState.money -= Math.round(cost);
      renderStats();
      statMoney.classList.remove('money-flash');
      void statMoney.offsetWidth;
      statMoney.classList.add('money-flash');
      return true;
    }

    function setBuildTooltip(info) {
      if (!buildTooltip) return;
      if (!info || !info.visible) {
        buildTooltip.classList.add('hidden');
        return;
      }
      buildTooltip.classList.remove('hidden', 'status-bridge', 'status-invalid', 'status-demolish');
      if (info.status === 'bridge') buildTooltip.classList.add('status-bridge');
      else if (info.status === 'invalid') buildTooltip.classList.add('status-invalid');
      else if (info.status === 'demolish') buildTooltip.classList.add('status-demolish');

      btTitle.textContent = info.title || '';
      btMeta.textContent = info.meta || '';

      const x = Math.min(window.innerWidth - 190, Math.max(12, (info.x || 0) + 16));
      const y = Math.min(window.innerHeight - 105, Math.max(12, (info.y || 0) - 18));
      buildTooltip.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
    }

    function toggleGrid(forceValue) {
      simState.gridEnabled = typeof forceValue === 'boolean' ? forceValue : !simState.gridEnabled;
      btnGrid.classList.toggle('active', simState.gridEnabled);
      btnGrid.setAttribute('aria-pressed', String(simState.gridEnabled));
      if (callbacks.onGridToggle) callbacks.onGridToggle(simState.gridEnabled);
    }

    // Eventos da UI
    dockTabs.forEach((tab) => {
      tab.addEventListener('click', () => openCategory(tab.dataset.category));
    });

    drawerClose.addEventListener('click', closeCategory);

    roadModeBtns.forEach((btn) => {
      btn.addEventListener('click', () => setRoadMode(btn.dataset.roadMode));
    });

    brushSizeBtns.forEach((btn) => {
      btn.addEventListener('click', () => setBrushSize(btn.dataset.brushSize));
    });

    speedBtns.forEach((btn) => {
      btn.addEventListener('click', () => setSpeed(Number(btn.dataset.speed)));
    });

    btnGrid.addEventListener('click', () => toggleGrid());
    btnResetCam.addEventListener('click', () => {
      if (callbacks.onResetCamera) callbacks.onResetCamera();
    });

    sunSlider.addEventListener('input', (e) => {
      const hours = Number(e.target.value);
      simState.minutesOfDay = hours * 60;
      renderClock();
      if (callbacks.onTimeOfDayChange) {
        callbacks.onTimeOfDayChange(hours, true);
      }
    });

    if (btnNewMap) btnNewMap.addEventListener('click', () => openNewMapModal(true));
    if (newMapClose) newMapClose.addEventListener('click', () => openNewMapModal(false));
    if (newMapModal) {
      newMapModal.addEventListener('click', (e) => {
        if (e.target === newMapModal) openNewMapModal(false);
      });
    }
    function pickRandomSeedForSelection() {
      const Noise = window.MiniSkylines.Noise;
      const World = window.MiniSkylines.World;
      const style = newMapStyle ? newMapStyle.value : '';
      const scale = newMapSize ? Number(newMapSize.value) || 1 : 1;
      if (style && World && World.findSeedForArchetype) {
        return World.findSeedForArchetype(style, scale);
      }
      return Noise && Noise.randomReadableSeed ? Noise.randomReadableSeed(scale) : String(Date.now());
    }

    if (newMapStyle) {
      newMapStyle.addEventListener('change', () => {
        if (newMapStyle.value && newMapInput) {
          newMapInput.value = pickRandomSeedForSelection();
        }
      });
    }
    if (newMapSize) {
      newMapSize.addEventListener('change', () => {
        if (newMapInput) {
          newMapInput.value = pickRandomSeedForSelection();
        }
      });
    }
    if (newMapDice) {
      newMapDice.addEventListener('click', () => {
        if (newMapInput) {
          newMapInput.value = pickRandomSeedForSelection();
          newMapInput.focus();
        }
      });
    }
    function submitNewMap() {
      const typed = newMapInput ? newMapInput.value.trim() : '';
      const seed = typed || pickRandomSeedForSelection();
      const mapScale = newMapSize ? Number(newMapSize.value) || 1 : 1;
      openNewMapModal(false);
      if (callbacks.onGenerateNewMap) callbacks.onGenerateNewMap(seed, mapScale);
    }
    if (newMapGenerate) newMapGenerate.addEventListener('click', submitNewMap);
    if (newMapInput) {
      newMapInput.addEventListener('input', () => {
        if (newMapStyle && newMapStyle.value) {
          const World = window.MiniSkylines.World;
          const typed = newMapInput.value.trim();
          if (!typed || (World && World.getArchetypeForSeed && World.getArchetypeForSeed(typed).id !== newMapStyle.value)) {
            newMapStyle.value = '';
          }
        }
      });
      newMapInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          submitNewMap();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          openNewMapModal(false);
        }
      });
    }
    if (btnCopySeed) {
      btnCopySeed.addEventListener('click', () => {
        if (!currentSeedText) return;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(currentSeedText).then(
            () => showToast(`Seed "${currentSeedText}" copiada!`),
            () => showToast(`Seed: ${currentSeedText}`)
          );
        } else {
          showToast(`Seed: ${currentSeedText}`);
        }
      });
    }

    if (cityNameBtn) {
      cityNameBtn.addEventListener('click', () => {
        toggleMobileMenu(false);
        openSavesModal(true, 'save');
      });
    }
    if (savesClose) savesClose.addEventListener('click', () => openSavesModal(false));
    if (savesModal) {
      savesModal.addEventListener('click', (e) => {
        if (e.target === savesModal) openSavesModal(false);
      });
    }
    if (btnApplyCityName) {
      btnApplyCityName.addEventListener('click', () => {
        const val = saveNameInput ? saveNameInput.value.trim() : '';
        if (!val) {
          showToast('Digite um nome para a cidade.');
          return;
        }
        setCityName(val);
        if (callbacks.onRenameCurrentCity) callbacks.onRenameCurrentCity(val);
      });
    }
    if (btnSaveNew) {
      btnSaveNew.addEventListener('click', () => {
        const val = saveNameInput ? saveNameInput.value.trim() : simState.cityName;
        if (callbacks.onSaveNewSlot) callbacks.onSaveNewSlot(val);
      });
    }
    if (btnSaveOverwrite) {
      btnSaveOverwrite.addEventListener('click', () => {
        if (!cachedActiveSaveId) return;
        const val = saveNameInput ? saveNameInput.value.trim() : simState.cityName;
        if (callbacks.onOverwriteSlot) callbacks.onOverwriteSlot(cachedActiveSaveId, val);
      });
    }
    if (saveNameInput) {
      saveNameInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const val = saveNameInput.value.trim() || simState.cityName;
          if (callbacks.onSaveNewSlot) callbacks.onSaveNewSlot(val);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          openSavesModal(false);
        }
      });
    }

    if (btnSave) btnSave.addEventListener('click', () => { toggleMobileMenu(false); openSavesModal(true, 'save'); });
    if (btnLoad) btnLoad.addEventListener('click', () => { toggleMobileMenu(false); openSavesModal(true, 'load'); });
    if (btnPerf) {
      btnPerf.addEventListener('click', () => {
        if (callbacks.onTogglePerfMode) callbacks.onTogglePerfMode();
      });
    }
    if (btnAudio) {
      btnAudio.addEventListener('click', () => {
        if (callbacks.onToggleMute) callbacks.onToggleMute();
      });
    }
    if (btnTutorial) btnTutorial.addEventListener('click', () => { toggleMobileMenu(false); if (callbacks.onUiClick) callbacks.onUiClick(); openTutorialModal(true); });
    if (tutorialClose) tutorialClose.addEventListener('click', () => openTutorialModal(false));
    if (tutorialOk) tutorialOk.addEventListener('click', () => openTutorialModal(false));
    if (tutorialModal) {
      tutorialModal.addEventListener('click', (e) => {
        if (e.target === tutorialModal) openTutorialModal(false);
      });
    }

    // Abre o tutorial automaticamente apenas na primeira visita (quando ainda não há saves nem flag visto)
    if (tutorialModal && typeof localStorage !== 'undefined') {
      try {
        const seen = localStorage.getItem(TUTORIAL_SEEN_KEY);
        const hasAnySave = localStorage.getItem('miniskylines_saves_index_v2') || localStorage.getItem('miniskylines_save_v1');
        if (!seen && !hasAnySave) {
          setTimeout(() => {
            if (!driveModeActive && !photoModeActive && !newMapModalOpen && !savesModalOpen) {
              openTutorialModal(true);
            }
          }, 700);
        }
      } catch (_) {}
    }
    if (btnExample) {
      btnExample.addEventListener('click', () => {
        toggleMobileMenu(false);
        if (callbacks.onUiClick) callbacks.onUiClick();
        if (exampleConfirmModal) {
          openExampleConfirmModal(true);
        } else if (callbacks.onLoadExample) {
          callbacks.onLoadExample();
        }
      });
    }
    if (exampleConfirmClose) exampleConfirmClose.addEventListener('click', () => openExampleConfirmModal(false));
    if (exampleConfirmCancel) exampleConfirmCancel.addEventListener('click', () => openExampleConfirmModal(false));
    if (exampleConfirmModal) {
      exampleConfirmModal.addEventListener('click', (e) => {
        if (e.target === exampleConfirmModal) openExampleConfirmModal(false);
      });
    }
    if (exampleConfirmOk) {
      exampleConfirmOk.addEventListener('click', () => {
        openExampleConfirmModal(false);
        if (callbacks.onLoadExample) callbacks.onLoadExample();
      });
    }
    if (btnDrive) btnDrive.addEventListener('click', () => { toggleMobileMenu(false); if (callbacks.onEnterDriveMode) callbacks.onEnterDriveMode(); });
    if (btnDriveVehicle) btnDriveVehicle.addEventListener('click', () => callbacks.onDriveVehicle && callbacks.onDriveVehicle(1));
    if (btnDriveColor) btnDriveColor.addEventListener('click', () => callbacks.onDriveColor && callbacks.onDriveColor());
    if (btnDriveReset) btnDriveReset.addEventListener('click', () => callbacks.onDriveReset && callbacks.onDriveReset());
    if (btnDriveCam) btnDriveCam.addEventListener('click', () => callbacks.onToggleDriveCam && callbacks.onToggleDriveCam());
    if (btnDriveExit) btnDriveExit.addEventListener('click', () => callbacks.onExitDriveMode && callbacks.onExitDriveMode());

    function syncFullscreenBtn() {
      if (!btnFullscreen) return;
      const isFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
      btnFullscreen.classList.toggle('active', isFs);
      btnFullscreen.setAttribute('aria-pressed', String(isFs));
      btnFullscreen.title = isFs ? 'Sair da Tela Cheia (Esc / F11)' : 'Alternar Tela Cheia (F11)';
    }

    if (btnFullscreen) {
      btnFullscreen.addEventListener('click', () => {
        const isFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
        if (isFs) {
          const exitFn = document.exitFullscreen || document.webkitExitFullscreen;
          if (exitFn) exitFn.call(document).catch && exitFn.call(document).catch(() => {});
        } else {
          const el = document.documentElement;
          const reqFn = el.requestFullscreen || el.webkitRequestFullscreen;
          if (reqFn) {
            try {
              const p = reqFn.call(el);
              if (p && p.catch) p.catch(() => showToast('Tela cheia bloqueada pelo navegador'));
            } catch (_) {}
          }
        }
      });
      document.addEventListener('fullscreenchange', syncFullscreenBtn);
      document.addEventListener('webkitfullscreenchange', syncFullscreenBtn);
      syncFullscreenBtn();
    }

    // Botões táteis multi-toque do Modo Dirigir (Pointer Events permitem acelerar + virar juntos)
    driveTouchBtns.forEach((btn) => {
      const ctrl = btn.dataset.driveCtrl;
      if (!ctrl) return;
      const release = () => {
        btn.classList.remove('pressed');
        if (callbacks.onDriveControl) callbacks.onDriveControl(ctrl, false);
      };
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (btn.setPointerCapture) {
          try { btn.setPointerCapture(e.pointerId); } catch (_) {}
        }
        btn.classList.add('pressed');
        if (callbacks.onDriveControl) callbacks.onDriveControl(ctrl, true);
      });
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', release);
    });
    if (btnPhoto) btnPhoto.addEventListener('click', () => {
      toggleMobileMenu(false);
      if (callbacks.onEnterPhotoMode) callbacks.onEnterPhotoMode();
    });
    if (btnMobileMenu) {
      btnMobileMenu.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleMobileMenu();
      });
    }
    document.addEventListener('pointerdown', (e) => {
      if (!mobileMenuOpen) return;
      if (!e.target || !e.target.closest('.hud-top')) {
        toggleMobileMenu(false);
      }
    });
    if (btnPhotoSnap) btnPhotoSnap.addEventListener('click', () => callbacks.onCapturePhoto && callbacks.onCapturePhoto());
    if (btnPhotoExit) btnPhotoExit.addEventListener('click', () => setPhotoMode(false));

    closeHint.addEventListener('click', () => {
      controlsHint.classList.add('hidden');
    });

    if (btnBudget) {
      btnBudget.addEventListener('click', () => toggleBudgetPanel());
    }
    if (budgetClose) {
      budgetClose.addEventListener('click', () => toggleBudgetPanel(false));
    }

    // Atalhos rápidos de teclado estilo Cities: Skylines II
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;

      if (driveModeActive) {
        if (e.code === 'Escape' && callbacks.onExitDriveMode) {
          callbacks.onExitDriveMode();
        }
        return;
      }

      if (e.code === 'Escape') {
        if (perfChoiceModalOpen) {
          openPerfChoiceModal(false);
          if (callbacks.onChoosePerfMode) callbacks.onChoosePerfMode(true);
          return;
        }
        if (exampleConfirmOpen) {
          openExampleConfirmModal(false);
          return;
        }
        if (tutorialModalOpen) {
          openTutorialModal(false);
          return;
        }
        if (savesModalOpen) {
          openSavesModal(false);
          return;
        }
        if (newMapModalOpen) {
          openNewMapModal(false);
          return;
        }
        if (photoModeActive) {
          setPhotoMode(false);
          return;
        }
        if (callbacks.onCancelSubAction && callbacks.onCancelSubAction()) {
          return;
        }
        closeCategory();
      } else if (e.code === 'KeyH') {
        openTutorialModal(!tutorialModalOpen);
      } else if (e.code === 'KeyM') {
        if (callbacks.onToggleMute) callbacks.onToggleMute();
      } else if (e.code === 'KeyF') {
        if (callbacks.onEnterDriveMode) callbacks.onEnterDriveMode();
      } else if (e.code === 'KeyP') {
        if (photoModeActive) setPhotoMode(false);
        else if (callbacks.onEnterPhotoMode) callbacks.onEnterPhotoMode();
      } else if (e.code === 'Space') {
        e.preventDefault();
        setSpeed(simState.speed === 0 ? simState.lastNonZeroSpeed : 0);
      } else if (e.code === 'Digit1') {
        setSpeed(1);
      } else if (e.code === 'Digit2') {
        setSpeed(2);
      } else if (e.code === 'Digit3') {
        setSpeed(3);
      } else if (e.code === 'KeyG') {
        toggleGrid();
      } else if (e.code === 'KeyC' && simState.activeCategory === 'roads') {
        setRoadMode(simState.roadMode === 'curve' ? 'straight' : 'curve');
      } else if (e.code === 'KeyR') {
        openCategory('roads');
      } else if (e.code === 'KeyZ') {
        openCategory('zoning');
      } else if (e.code === 'KeyT') {
        openCategory('landscaping');
      } else if (e.code === 'KeyB') {
        openCategory('demolish');
      }
    });

    function updateCursorCoords(x, z, valid) {
      if (!simState.activeTool) return;
      if (valid) {
        coordsReadout.textContent = `X: ${Math.round(x)}m, Z: ${Math.round(z)}m`;
      } else {
        coordsReadout.textContent = 'Fora do terreno';
      }
    }

    function updateSimulation(dt) {
      if (simState.speed === 0) return;

      // Ciclo Dia/Noite dinâmico fluido (~5.5 min de jogo por segundo em 1x; ~16 min/s em 3x)
      const simMinutesPerSec = 5.5 * simState.speed;
      simState.minutesOfDay += simMinutesPerSec * dt;
      if (simState.minutesOfDay >= 1440) {
        simState.minutesOfDay -= 1440;
        simState.day += 1;
      }
      renderClock();
      if (sunSlider && document.activeElement !== sunSlider) {
        sunSlider.value = (simState.minutesOfDay / 60).toFixed(2);
      }
    }

    const CATEGORY_ORDER = Object.keys(TOOL_CATEGORIES);
    const BRUSH_ORDER = ['small', 'medium', 'large'];

    function cycleCategory(dir = 1) {
      if (!CATEGORY_ORDER.length) return;
      if (!simState.activeCategory) {
        openCategory(dir >= 0 ? CATEGORY_ORDER[0] : CATEGORY_ORDER[CATEGORY_ORDER.length - 1]);
        return;
      }
      const idx = CATEGORY_ORDER.indexOf(simState.activeCategory);
      const nextIdx = (idx + dir + CATEGORY_ORDER.length) % CATEGORY_ORDER.length;
      openCategory(CATEGORY_ORDER[nextIdx]);
    }

    function cycleToolInCategory(dir = 1) {
      const catKey = simState.activeCategory;
      if (!catKey || !TOOL_CATEGORIES[catKey]) return false;
      const items = TOOL_CATEGORIES[catKey].items;
      if (!items || !items.length) return false;
      const curIdx = simState.activeTool
        ? items.findIndex((it) => it.id === simState.activeTool.id)
        : 0;
      const nextIdx = (Math.max(0, curIdx) + dir + items.length) % items.length;
      const nextItem = items[nextIdx];
      selectTool(catKey, nextItem);
      if (nextItem.hoverDetail && drawerDesc) {
        drawerDesc.textContent = nextItem.hoverDetail;
      }
      if (drawerItems) {
        const card = drawerItems.querySelector(`[data-tool-id="${nextItem.id}"]`);
        if (card && card.scrollIntoView) {
          card.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
        }
      }
      return true;
    }

    function toggleBuildMenu() {
      if (simState.activeCategory) {
        closeCategory();
      } else {
        openCategory(lastOpenedCategory || 'roads');
      }
    }

    function triggerDemolishShortcut() {
      openCategory('demolish');
    }

    function cycleSpeed(dir = 1) {
      const nextSpeed = Math.max(0, Math.min(3, simState.speed + dir));
      if (nextSpeed !== simState.speed) {
        setSpeed(nextSpeed);
      }
    }

    function toggleRoadMode() {
      setRoadMode(simState.roadMode === 'curve' ? 'straight' : 'curve');
    }

    function cycleBrushSize(dir = 1) {
      const idx = Math.max(0, BRUSH_ORDER.indexOf(simState.brushSize));
      const nextIdx = (idx + dir + BRUSH_ORDER.length) % BRUSH_ORDER.length;
      setBrushSize(BRUSH_ORDER[nextIdx]);
    }

    function hasOpenModal() {
      return Boolean(
        perfChoiceModalOpen ||
        newMapModalOpen ||
        savesModalOpen ||
        tutorialModalOpen ||
        exampleConfirmOpen ||
        simState.budgetOpen
      );
    }

    const gpFocusBar = document.getElementById('gp-focus-bar');
    const gpFocusLabel = document.getElementById('gp-focus-label');

    const TOP_BAR_ITEMS = [
      { id: 'sun-slider', label: 'Horário do Dia (▲▼ ajusta)' },
      { id: 'btn-new-map', label: 'Novo Mapa' },
      { id: 'btn-save', label: 'Salvar Cidade' },
      { id: 'btn-load', label: 'Carregar Cidade' },
      { id: 'btn-example', label: 'Cidade Exemplo' },
      { id: 'btn-drive', label: 'Modo Dirigir' },
      { id: 'btn-photo', label: 'Modo Foto' },
      { id: 'btn-grid', label: 'Grade Topográfica' },
      { id: 'btn-reset-cam', label: 'Centralizar Câmera' },
      { id: 'btn-perf', label: 'Modo Desempenho' },
      { id: 'btn-audio', label: 'Som / Mudo' },
      { id: 'btn-tutorial', label: 'Tutorial (Como Jogar)' },
      { id: 'btn-github', label: 'GitHub' },
      { id: 'btn-fullscreen', label: 'Tela Cheia' }
    ];
    const KEEP_TOPBAR_FOCUS_IDS = new Set(['btn-grid', 'btn-reset-cam', 'btn-perf', 'btn-audio', 'btn-fullscreen']);

    let topBarFocusActive = false;
    let gpFocusedEl = null;
    let lastTopBarId = 'btn-new-map';

    function isFocusableVisible(el) {
      return Boolean(el && !el.disabled && el.getClientRects && el.getClientRects().length > 0);
    }

    function clearGamepadFocus() {
      if (gpFocusedEl) {
        gpFocusedEl.classList.remove('gp-focused');
        gpFocusedEl = null;
      }
      if (gpFocusBar) gpFocusBar.classList.add('hidden');
      if (document.body) document.body.classList.remove('gamepad-topbar-focus');
    }

    function setGamepadFocusedElement(el, labelText) {
      if (gpFocusedEl && gpFocusedEl !== el) {
        gpFocusedEl.classList.remove('gp-focused');
      }
      gpFocusedEl = el || null;
      if (gpFocusedEl) {
        gpFocusedEl.classList.add('gp-focused');
        if (gpFocusedEl.scrollIntoView) {
          gpFocusedEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
        }
      }
      if (gpFocusLabel && labelText) {
        gpFocusLabel.textContent = labelText;
      }
    }

    function getVisibleTopBarEntries() {
      const list = [];
      for (const item of TOP_BAR_ITEMS) {
        const el = document.getElementById(item.id);
        if (isFocusableVisible(el)) {
          list.push({ el, item });
        }
      }
      return list;
    }

    function getActiveModalElement() {
      if (perfChoiceModalOpen && perfChoiceModal) return perfChoiceModal;
      if (exampleConfirmOpen && exampleConfirmModal) return exampleConfirmModal;
      if (tutorialModalOpen && tutorialModal) return tutorialModal;
      if (savesModalOpen && savesModal) return savesModal;
      if (newMapModalOpen && newMapModal) return newMapModal;
      if (simState.budgetOpen && budgetPanel) return budgetPanel;
      return null;
    }

    function getModalFocusables(modalEl) {
      if (!modalEl) return [];
      const nodes = Array.from(modalEl.querySelectorAll('button, select, input:not([type="hidden"])'));
      return nodes.filter(isFocusableVisible);
    }

    function syncModalGamepadFocus() {
      const modalEl = getActiveModalElement();
      if (!modalEl) {
        if (!topBarFocusActive) clearGamepadFocus();
        return;
      }
      const focusables = getModalFocusables(modalEl);
      if (!focusables.length) return;
      if (gpFocusedEl && focusables.includes(gpFocusedEl)) return;
      // Prioriza o botão principal do modal aberto
      const preferred =
        modalEl.querySelector('#btn-choose-perf, #example-confirm-ok, #tutorial-ok, #newmap-generate, #btn-save-new, #budget-close') ||
        focusables[0];
      setGamepadFocusedElement(isFocusableVisible(preferred) ? preferred : focusables[0]);
    }

    function setTopBarFocus(active) {
      const next = Boolean(active);
      if (!next) {
        topBarFocusActive = false;
        clearGamepadFocus();
        return;
      }
      const entries = getVisibleTopBarEntries();
      if (!entries.length) return;
      topBarFocusActive = true;
      if (document.body) document.body.classList.add('gamepad-topbar-focus');
      if (gpFocusBar) gpFocusBar.classList.remove('hidden');
      const found = entries.find((e) => e.item.id === lastTopBarId) || entries[0];
      lastTopBarId = found.item.id;
      setGamepadFocusedElement(found.el, found.item.label);
    }

    function adjustSunSliderBy(deltaHours) {
      if (!sunSlider) return;
      let val = Number(sunSlider.value) + deltaHours;
      if (val < 0) val += 24;
      if (val >= 24) val -= 24;
      sunSlider.value = val.toFixed(2);
      sunSlider.dispatchEvent(new Event('input', { bubbles: true }));
      if (gpFocusLabel) {
        const hh = Math.floor(val);
        const mm = Math.round((val - hh) * 60);
        gpFocusLabel.textContent = `Horário: ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} (▲▼ ajusta)`;
      }
    }

    function navigateGamepadUi(dir) {
      const modalEl = getActiveModalElement();
      if (modalEl) {
        const focusables = getModalFocusables(modalEl);
        if (!focusables.length) return;
        if (!gpFocusedEl || !focusables.includes(gpFocusedEl)) {
          syncModalGamepadFocus();
          return;
        }
        if (gpFocusedEl.tagName === 'SELECT' && (dir === 'left' || dir === 'right')) {
          const step = dir === 'right' ? 1 : -1;
          gpFocusedEl.selectedIndex =
            (gpFocusedEl.selectedIndex + step + gpFocusedEl.options.length) % gpFocusedEl.options.length;
          gpFocusedEl.dispatchEvent(new Event('change', { bubbles: true }));
          return;
        }
        const curIdx = focusables.indexOf(gpFocusedEl);
        const step = dir === 'right' || dir === 'down' ? 1 : -1;
        const nextIdx = (curIdx + step + focusables.length) % focusables.length;
        setGamepadFocusedElement(focusables[nextIdx]);
        return;
      }

      if (!topBarFocusActive) return;
      if (gpFocusedEl && gpFocusedEl.id === 'sun-slider' && (dir === 'up' || dir === 'down')) {
        adjustSunSliderBy(dir === 'up' ? 0.5 : -0.5);
        return;
      }
      const entries = getVisibleTopBarEntries();
      if (!entries.length) return;
      const curIdx = entries.findIndex((e) => e.el === gpFocusedEl);
      const step = dir === 'right' || dir === 'down' ? 1 : -1;
      const nextIdx = (Math.max(0, curIdx) + step + entries.length) % entries.length;
      lastTopBarId = entries[nextIdx].item.id;
      setGamepadFocusedElement(entries[nextIdx].el, entries[nextIdx].item.label);
    }

    function confirmGamepadUi() {
      const modalEl = getActiveModalElement();
      if (modalEl) {
        syncModalGamepadFocus();
        if (!gpFocusedEl) return;
        if (gpFocusedEl.tagName === 'SELECT') {
          gpFocusedEl.selectedIndex = (gpFocusedEl.selectedIndex + 1) % gpFocusedEl.options.length;
          gpFocusedEl.dispatchEvent(new Event('change', { bubbles: true }));
          return;
        }
        if (gpFocusedEl.tagName === 'INPUT') {
          gpFocusedEl.focus();
          return;
        }
        const target = gpFocusedEl;
        target.click();
        if (!hasOpenModal()) {
          clearGamepadFocus();
        } else {
          syncModalGamepadFocus();
        }
        return;
      }

      if (!topBarFocusActive || !gpFocusedEl) return;
      if (gpFocusedEl.id === 'sun-slider') {
        adjustSunSliderBy(2.0);
        return;
      }
      const target = gpFocusedEl;
      const keepFocus = KEEP_TOPBAR_FOCUS_IDS.has(target.id);
      if (!keepFocus) {
        setTopBarFocus(false);
      }
      target.click();
      if (hasOpenModal()) {
        syncModalGamepadFocus();
      }
    }

    function closeTopModal() {
      if (perfChoiceModalOpen) {
        openPerfChoiceModal(false);
        clearGamepadFocus();
        if (callbacks.onChoosePerfMode) callbacks.onChoosePerfMode(true);
        return true;
      }
      if (exampleConfirmOpen) {
        openExampleConfirmModal(false);
        clearGamepadFocus();
        return true;
      }
      if (tutorialModalOpen) {
        openTutorialModal(false);
        clearGamepadFocus();
        return true;
      }
      if (savesModalOpen) {
        openSavesModal(false);
        clearGamepadFocus();
        return true;
      }
      if (newMapModalOpen) {
        openNewMapModal(false);
        clearGamepadFocus();
        return true;
      }
      if (simState.budgetOpen) {
        toggleBudgetPanel(false);
        clearGamepadFocus();
        return true;
      }
      return false;
    }

    renderStats();
    renderClock();

    return {
      simState,
      formatMoney,
      canAfford,
      spendMoney,
      setBuildTooltip,
      setSpeed,
      openCategory,
      closeCategory,
      cycleCategory,
      cycleToolInCategory,
      toggleBuildMenu,
      triggerDemolishShortcut,
      cycleSpeed,
      toggleRoadMode,
      cycleBrushSize,
      hasOpenModal,
      closeTopModal,
      isTopBarFocusActive: () => topBarFocusActive,
      setTopBarFocus,
      navigateGamepadUi,
      confirmGamepadUi,
      syncModalGamepadFocus,
      clearGamepadFocus,
      isSavesModalOpen: () => savesModalOpen,
      isNewMapModalOpen: () => newMapModalOpen,
      isPhotoModeActive: () => photoModeActive,
      isDriveModeActive: () => driveModeActive,
      setRoadMode,
      toggleGrid,
      updateCursorCoords,
      updateSimulation,
      updateBudget,
      toggleBudgetPanel,
      showToast,
      setCityName,
      setSeedLabel,
      openNewMapModal,
      openSavesModal,
      openTutorialModal,
      openPerfChoiceModal,
      setAudioMuted,
      setPerfModeState,
      renderSavesList,
      setPhotoMode,
      setDriveMode,
      updateDriveTelemetry,
      setTimePhaseLabel,
      renderStats,
      renderClock
    };
  }

  window.MiniSkylines.UI = {
    createHUD
  };
})();
