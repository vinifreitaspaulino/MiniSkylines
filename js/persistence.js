/* ==========================================================================
   MiniSkylines — Persistência (localStorage) & Gerador de Cidade Exemplo
   - Salva e carrega estradas, pontes, infraestrutura, serviços, lotes e finanças
   - Gera uma Cidade Exemplo próspera nos dois lados do rio com 2 pontes e bairros
   ========================================================================== */
(function () {
  window.MiniSkylines = window.MiniSkylines || {};

  const STORAGE_KEY = 'miniskylines_save_v1';

  function createPersistenceManager(world, assets, roadSystem, servicesSystem, zoningSystem, hud, onAfterLoad) {
    function clearCityWorld() {
      servicesSystem.clearAll();
      zoningSystem.clearAll();
      roadSystem.clearAll();
      world.resetTerrainHeights();
      if (assets && assets.restoreAll) assets.restoreAll();
    }

    function exportSnapshot() {
      const roadList = [];
      for (const seg of roadSystem.segments.values()) {
        roadList.push({
          ax: Number(seg.startNode.x.toFixed(2)),
          az: Number(seg.startNode.z.toFixed(2)),
          bx: Number(seg.endNode.x.toFixed(2)),
          bz: Number(seg.endNode.z.toFixed(2)),
          type: seg.type
        });
      }

      const facilityList = servicesSystem.placedFacilities.map((f) => ({
        defId: f.defId,
        x: Number(f.x.toFixed(2)),
        z: Number(f.z.toFixed(2))
      }));

      return {
        version: 3,
        seed: world.getSeed ? world.getSeed() : '',
        savedAt: Date.now(),
        money: Math.round(hud.simState.money),
        day: hud.simState.day,
        minutesOfDay: hud.simState.minutesOfDay,
        rci: { ...hud.simState.rci },
        terrainDeltas: world.exportTerrainDeltas ? world.exportTerrainDeltas() : [],
        natureDelta: assets && assets.exportNatureDelta ? assets.exportNatureDelta() : null,
        roads: roadList,
        facilities: facilityList,
        lots: zoningSystem.serializeLots()
      };
    }

    function applySnapshot(data) {
      if (!data || !Array.isArray(data.roads)) return false;

      servicesSystem.clearAll();
      zoningSystem.clearAll();
      roadSystem.clearAll();

      // 1. Restaura mapa base da seed (índices naturais idênticos)
      if (data.seed && world.regenerate) {
        world.regenerate(data.seed);
        if (assets && assets.regenerate) assets.regenerate();
      } else {
        world.resetTerrainHeights();
        if (assets && assets.restoreAll) assets.restoreAll();
      }

      // 2. Aplica edições de relevo (Terraforming) e sincroniza alturas da vegetação
      if (Array.isArray(data.terrainDeltas) && data.terrainDeltas.length > 0 && world.applyTerrainDeltas) {
        world.applyTerrainDeltas(data.terrainDeltas);
        if (assets && assets.updateHeightsInRegion) {
          const half = world.WORLD_SIZE * 0.5;
          assets.updateHeightsInRegion(-half, half, -half, half);
        }
      }

      // 3. Aplica árvores/pedras/arbustos removidos e plantados pelo jogador
      if (data.natureDelta && assets && assets.applyNatureDelta) {
        assets.applyNatureDelta(data.natureDelta);
      }

      // 4. Reconstrói estradas e pontes (com snap automático nos nós coincidentes)
      for (const r of data.roads) {
        const sA = roadSystem.findSnapPoint(r.ax, r.az);
        const sB = roadSystem.findSnapPoint(r.bx, r.bz);
        roadSystem.buildRoad(sA, sB, r.type || 'road-small');
      }

      // 2. Reconstrói infraestrutura e serviços públicos
      if (Array.isArray(data.facilities)) {
        for (const f of data.facilities) {
          const pl = servicesSystem.evaluatePlacement(f.x, f.z, f.defId, 9999999);
          if (pl.valid) {
            servicesSystem.placeFacility(pl);
          }
        }
      }

      // 3. Restaura lotes zoneados e edifícios evoluídos
      zoningSystem.restoreLotState(data.lots || []);
      servicesSystem.recomputeCoverage();

      // 4. Restaura tesouro, relógio e demanda
      if (typeof data.money === 'number') hud.simState.money = data.money;
      if (typeof data.day === 'number') hud.simState.day = data.day;
      if (typeof data.minutesOfDay === 'number') hud.simState.minutesOfDay = data.minutesOfDay;
      if (data.rci) {
        hud.simState.rci.r = data.rci.r ?? 70;
        hud.simState.rci.c = data.rci.c ?? 50;
        hud.simState.rci.i = data.rci.i ?? 55;
      }

      if (hud.setSeedLabel && world.getSeed) {
        const st = world.getMapStats ? world.getMapStats() : null;
        hud.setSeedLabel(world.getSeed(), st ? st.archetypeName : '');
      }
      hud.renderStats();
      if (hud.renderClock) hud.renderClock();
      if (onAfterLoad) onAfterLoad();
      return true;
    }

    // Gera um mapa procedural virgem a partir de uma seed e limpa completamente a cidade anterior
    function generateNewMap(seedInput) {
      servicesSystem.clearAll();
      zoningSystem.clearAll();
      roadSystem.clearAll();

      const stats = world.regenerate ? world.regenerate(seedInput) : { seed: '' };
      if (assets && assets.regenerate) assets.regenerate();
      zoningSystem.syncLotsWithRoads();

      hud.simState.money = 100000;
      hud.simState.netPerMin = 0;
      hud.simState.population = 0;
      hud.simState.day = 1;
      hud.simState.minutesOfDay = 8 * 60;
      hud.simState.rci = { r: 74, c: 46, i: 58 };

      if (hud.updateBudget) {
        hud.updateBudget({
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
        });
      }
      if (hud.setSeedLabel && world.getSeed) {
        const st = world.getMapStats ? world.getMapStats() : null;
        hud.setSeedLabel(world.getSeed(), st ? st.archetypeName : '');
      }
      hud.renderStats();
      if (hud.renderClock) hud.renderClock();
      if (onAfterLoad) onAfterLoad();
      return { ok: true, ...stats };
    }

    function saveCity() {
      try {
        const snap = exportSnapshot();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(snap));
        return { ok: true, count: snap.roads.length };
      } catch (err) {
        return { ok: false, error: err && err.message ? err.message : 'Erro ao salvar' };
      }
    }

    function loadCity() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return { ok: false, reason: 'Nenhuma cidade salva encontrada' };
        const data = JSON.parse(raw);
        const ok = applySnapshot(data);
        return { ok, reason: ok ? '' : 'Arquivo salvo inválido' };
      } catch (err) {
        return { ok: false, reason: 'Falha ao ler cidade salva' };
      }
    }

    function hasSavedCity() {
      try {
        return Boolean(localStorage.getItem(STORAGE_KEY));
      } catch {
        return false;
      }
    }

    // Constrói uma Cidade Exemplo cênica e próspera nos DOIS lados do rio com 2 pontes!
    function loadExampleCity() {
      clearCityWorld();

      function buildSeg(ax, az, bx, bz, type) {
        const sA = roadSystem.findSnapPoint(ax, az);
        const sB = roadSystem.findSnapPoint(bx, bz);
        return roadSystem.buildRoad(sA, sB, type);
      }

      // Referência dinâmica à curva real do rio para encaixar perfeitamente nas duas margens
      const rS = world.getRiverData(78).centerX;
      const rM1 = world.getRiverData(34).centerX;
      const rC = world.getRiverData(2).centerX;
      const rN = world.getRiverData(-36).centerX;
      const rNN = world.getRiverData(-68).centerX;

      // === MARGEM OESTE (Acesso Regional + Distrito Industrial & Comercial) ===
      const wSouthX = rS - 44;
      const wMidX = rM1 - 41;
      const wCentX = rC - 39;
      const wNorthX = rN - 39;
      const wFarX = wCentX - 28;

      buildSeg(wSouthX, 82, wMidX, 34, 'road-highway');   // Rodovia expressa de entrada
      buildSeg(wMidX, 34, wCentX, 2, 'road-medium');      // Transição suave para Avenida
      buildSeg(wCentX, 2, wNorthX, -36, 'road-medium');   // Avenida marginal Oeste
      buildSeg(wFarX, 2, wCentX, 2, 'road-small');        // Rua industrial transversal
      buildSeg(wFarX, -36, wNorthX, -36, 'road-small');   // Rua industrial norte
      buildSeg(wFarX, 2, wFarX, -36, 'road-small');       // Fechamento da quadra Oeste

      // === DUAS PONTES 3D SOBRE O RIO ===
      const eCentX = rC + 39;
      const eNorthX = rN + 39;
      const eFarX = eCentX + 28;
      const eSouthX = rM1 + 40;

      buildSeg(wCentX, 2, eCentX, 2, 'road-medium');      // Ponte Principal (Avenida 4 faixas)
      buildSeg(wNorthX, -36, eNorthX, -36, 'road-small'); // Ponte Norte (2 faixas)

      // === MARGEM LESTE (Centro Comercial + Bairro Residencial Completo) ===
      buildSeg(eSouthX, 34, eCentX, 2, 'road-medium');
      buildSeg(eCentX, 2, eNorthX, -36, 'road-medium');
      buildSeg(eNorthX, -36, rNN + 40, -68, 'road-small');

      buildSeg(eCentX, 2, eFarX, 2, 'road-medium');
      buildSeg(eNorthX, -36, eFarX, -36, 'road-small');
      buildSeg(eSouthX, 34, eFarX, 34, 'road-small');
      buildSeg(eFarX, 34, eFarX, 2, 'road-small');
      buildSeg(eFarX, 2, eFarX, -36, 'road-small');

      // === INFRAESTRUTURA (ENERGIA & ÁGUA) E SERVIÇOS PÚBLICOS ===
      const facilitiesToPlace = [
        ['util-wind', wFarX - 6, -16],
        ['util-substation', wCentX - 6, 16],
        ['util-pump', wNorthX - 6, -24],
        ['util-water-tower', eFarX + 6, -18],
        ['srv-clinic', eCentX + 12, 8],
        ['srv-police', eCentX + 12, -8],
        ['srv-park', eFarX - 6, 18],
        ['srv-park', eNorthX + 12, -28]
      ];

      for (const [defId, fx, fz] of facilitiesToPlace) {
        const pl = servicesSystem.evaluatePlacement(fx, fz, defId, 9999999);
        if (pl.valid) servicesSystem.placeFacility(pl);
      }

      // === ZONEAMENTO & PRÉDIOS EVOLUÍDOS NOS DOIS LADOS DO RIO ===
      zoningSystem.syncLotsWithRoads();

      // Pinta Margem Oeste: Industrial + Comércio de apoio
      zoningSystem.paintAt(wFarX, -18, 'ind', 20);
      zoningSystem.paintAt(wCentX - 10, -18, 'ind', 18);
      zoningSystem.paintAt(wMidX, 18, 'com', 16);

      // Pinta Margem Leste: Centro Comercial perto da Ponte Principal + Residencial ao redor
      zoningSystem.paintAt(eCentX + 12, 2, 'com', 18);
      zoningSystem.paintAt(eCentX + 6, -18, 'com', 16);
      zoningSystem.paintAt(eFarX, 18, 'res', 22);
      zoningSystem.paintAt(eFarX, -18, 'res', 22);
      zoningSystem.paintAt(eSouthX + 12, 30, 'res', 20);
      zoningSystem.paintAt(eNorthX + 8, -50, 'res', 18);

      // Evolui diretamente os lotes pintados para níveis variados (Níveis 1, 2 e 3) para impacto visual imediato!
      const painted = zoningSystem.serializeLots();
      const evolved = painted.map((l, idx) => {
        // Centro comercial e avenidas ganham torres Nível 3; bordas ficam com casas/sobrados Nível 1-2
        const distCenter = Math.hypot(l.x - eCentX, l.z - 2);
        let level = 1;
        if (l.zone === 'com') level = distCenter < 22 ? 3 : 2;
        else if (l.zone === 'res') level = distCenter < 28 ? (idx % 2 === 0 ? 3 : 2) : (idx % 3 === 0 ? 2 : 1);
        else if (l.zone === 'ind') level = idx % 3 === 0 ? 3 : idx % 2 === 0 ? 2 : 1;
        return { ...l, level };
      });
      zoningSystem.restoreLotState(evolved);
      servicesSystem.recomputeCoverage();

      hud.simState.money = 64500;
      hud.simState.day = 12;
      hud.simState.minutesOfDay = 17 * 60 + 35; // Pôr do sol dourado cinematográfico ao carregar!
      hud.renderStats();
      if (hud.renderClock) hud.renderClock();

      if (onAfterLoad) onAfterLoad();
      return { ok: true, buildings: zoningSystem.getBuiltCount() };
    }

    return {
      saveCity,
      loadCity,
      hasSavedCity,
      loadExampleCity,
      generateNewMap,
      exportSnapshot,
      applySnapshot
    };
  }

  window.MiniSkylines.Persistence = {
    createPersistenceManager
  };
})();
