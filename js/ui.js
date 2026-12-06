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
    const btnDriveColor = document.getElementById('btn-drive-color');
    const btnDriveReset = document.getElementById('btn-drive-reset');
    const btnDriveCam = document.getElementById('btn-drive-cam');
    const btnDriveExit = document.getElementById('btn-drive-exit');
    const driveTouchBtns = document.querySelectorAll('.drive-touch-btn');
    const driveSpeedVal = document.getElementById('drive-speed-val');
    const driveCamLabel = document.getElementById('drive-cam-label');
    const seedValueEl = document.getElementById('seed-value');
    const btnCopySeed = document.getElementById('btn-copy-seed');
    const newMapModal = document.getElementById('newmap-modal');
    const newMapClose = document.getElementById('newmap-close');
    const newMapStyle = document.getElementById('newmap-style');
    const newMapInput = document.getElementById('newmap-seed-input');
    const newMapDice = document.getElementById('newmap-dice');
    const newMapGenerate = document.getElementById('newmap-generate');
    const hudRoot = document.getElementById('hud');
    const hudBottom = document.querySelector('.hud-bottom');
    const btnMobileMenu = document.getElementById('btn-mobile-menu');
    const hudToast = document.getElementById('hud-toast');
    let mobileMenuOpen = false;

    function syncBottomOffset() {
      if (!hudRoot || !hudBottom || !hudBottom.getBoundingClientRect) return;
      const rect = hudBottom.getBoundingClientRect();
      if (rect.height <= 0) return;
      const offset = Math.max(76, Math.ceil(window.innerHeight - rect.top + 8));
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

    function openNewMapModal(open = true) {
      newMapModalOpen = Boolean(open);
      if (!newMapModal) return;
      newMapModal.classList.toggle('hidden', !newMapModalOpen);
      if (newMapModalOpen) {
        if (newMapStyle) newMapStyle.value = '';
        if (newMapInput) {
          newMapInput.value = '';
          requestAnimationFrame(() => newMapInput.focus());
        }
      } else {
        if (newMapInput) newMapInput.blur();
        if (newMapStyle) newMapStyle.blur();
      }
    }

    function setPhotoMode(active) {
      photoModeActive = Boolean(active);
      if (hudRoot) hudRoot.classList.toggle('photo-hidden', photoModeActive || driveModeActive);
      if (photoExitBar) photoExitBar.classList.toggle('hidden', !photoModeActive);
      if (photoModeActive) {
        closeCategory();
        toggleBudgetPanel(false);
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
      }
    }

    function updateDriveTelemetry(tel) {
      if (!tel) return;
      if (driveSpeedVal) driveSpeedVal.textContent = String(tel.speedKmh || 0);
      if (driveCamLabel) driveCamLabel.textContent = tel.camLabel || 'Câmera: 3ª Pessoa';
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

    function updateBudget(b) {
      if (!b || !bpIncRes) return;
      simState.netPerMin = b.netPerMin;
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

      const dSign = b.netPerMin > 0 ? '+' : '';
      statDelta.textContent = `${dSign}${formatMoney(b.netPerMin)}/min`;
      statDelta.classList.toggle('positive', b.netPerMin > 0);
      statDelta.classList.toggle('negative', b.netPerMin < 0);
    }

    function toggleBudgetPanel(forceVal) {
      simState.budgetOpen = typeof forceVal === 'boolean' ? forceVal : !simState.budgetOpen;
      if (simState.budgetOpen) syncBottomOffset();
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

    function openCategory(categoryKey) {
      if (simState.activeCategory === categoryKey) {
        closeCategory();
        return;
      }

      const cat = TOOL_CATEGORIES[categoryKey];
      if (!cat) return;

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
      if (style && World && World.findSeedForArchetype) {
        return World.findSeedForArchetype(style);
      }
      return Noise && Noise.randomReadableSeed ? Noise.randomReadableSeed() : String(Date.now());
    }

    if (newMapStyle) {
      newMapStyle.addEventListener('change', () => {
        if (newMapStyle.value && newMapInput) {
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
      openNewMapModal(false);
      if (callbacks.onGenerateNewMap) callbacks.onGenerateNewMap(seed);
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

    if (btnSave) btnSave.addEventListener('click', () => { toggleMobileMenu(false); if (callbacks.onSaveCity) callbacks.onSaveCity(); });
    if (btnLoad) btnLoad.addEventListener('click', () => { toggleMobileMenu(false); if (callbacks.onLoadCity) callbacks.onLoadCity(); });
    if (btnExample) btnExample.addEventListener('click', () => { toggleMobileMenu(false); if (callbacks.onLoadExample) callbacks.onLoadExample(); });
    if (btnDrive) btnDrive.addEventListener('click', () => { toggleMobileMenu(false); if (callbacks.onEnterDriveMode) callbacks.onEnterDriveMode(); });
    if (btnDriveColor) btnDriveColor.addEventListener('click', () => callbacks.onDriveColor && callbacks.onDriveColor());
    if (btnDriveReset) btnDriveReset.addEventListener('click', () => callbacks.onDriveReset && callbacks.onDriveReset());
    if (btnDriveCam) btnDriveCam.addEventListener('click', () => callbacks.onToggleDriveCam && callbacks.onToggleDriveCam());
    if (btnDriveExit) btnDriveExit.addEventListener('click', () => callbacks.onExitDriveMode && callbacks.onExitDriveMode());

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
      setRoadMode,
      toggleGrid,
      updateCursorCoords,
      updateSimulation,
      updateBudget,
      toggleBudgetPanel,
      showToast,
      setSeedLabel,
      openNewMapModal,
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
