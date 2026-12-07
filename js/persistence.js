/* ==========================================================================
   MiniSkylines — Persistência (localStorage) & Gerador de Cidade Exemplo
   - Salva e carrega estradas, pontes, infraestrutura, serviços, lotes e finanças
   - Gera uma Cidade Exemplo próspera nos dois lados do rio com 2 pontes e bairros
   ========================================================================== */
(function () {
  window.MiniSkylines = window.MiniSkylines || {};

  const LEGACY_STORAGE_KEY = 'miniskylines_save_v1';
  const INDEX_STORAGE_KEY = 'miniskylines_saves_index_v2';
  const SLOT_PREFIX = 'miniskylines_save_slot_';
  const DEFAULT_CITY_NAME = 'Vale do Rio Claro';
  const RES_POP_BY_LEVEL = [0, 8, 24, 58];

  function computePopulationFromLots(lotsArr) {
    if (!Array.isArray(lotsArr)) return 0;
    let total = 0;
    for (const l of lotsArr) {
      if (l && l.zone === 'res' && l.level >= 1) {
        const idx = Math.min(3, Math.max(1, Math.round(l.level)));
        total += RES_POP_BY_LEVEL[idx] || 0;
      }
    }
    return total;
  }

  function sanitizeCityName(raw, fallback = DEFAULT_CITY_NAME) {
    const cleaned = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 36);
    return cleaned || fallback;
  }

  function createPersistenceManager(world, assets, roadSystem, servicesSystem, zoningSystem, hud, onAfterLoad) {
    let activeSaveId = null;

    function getCurrentCityName() {
      return sanitizeCityName(hud && hud.simState ? hud.simState.cityName : DEFAULT_CITY_NAME);
    }

    function readIndex() {
      try {
        const rawIndex = localStorage.getItem(INDEX_STORAGE_KEY);
        if (rawIndex) {
          const parsed = JSON.parse(rawIndex);
          if (Array.isArray(parsed)) {
            let dirty = false;
            // Repara automaticamente saves antigos cujo índice salvou population = 0
            for (const entry of parsed) {
              if (!entry || !entry.id) continue;
              if (!entry.population) {
                try {
                  const slotRaw = localStorage.getItem(SLOT_PREFIX + entry.id);
                  if (slotRaw) {
                    const slotData = JSON.parse(slotRaw);
                    const realPop =
                      (typeof slotData.population === 'number' && slotData.population > 0)
                        ? Math.round(slotData.population)
                        : computePopulationFromLots(slotData.lots);
                    if (realPop > 0) {
                      entry.population = realPop;
                      dirty = true;
                    }
                  }
                } catch (_) {}
              }
            }
            const sorted = parsed.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
            if (dirty) {
              try { localStorage.setItem(INDEX_STORAGE_KEY, JSON.stringify(sorted)); } catch (_) {}
            }
            return sorted;
          }
        }

        // Migração automática do save único legado (v1) para o sistema multi-save
        const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
        if (legacyRaw) {
          const legacyData = JSON.parse(legacyRaw);
          if (legacyData && Array.isArray(legacyData.roads)) {
            const migId = 'save_legacy_' + (legacyData.savedAt || Date.now());
            const migName = sanitizeCityName(legacyData.cityName || DEFAULT_CITY_NAME);
            const migPop =
              typeof legacyData.population === 'number' && legacyData.population > 0
                ? Math.round(legacyData.population)
                : computePopulationFromLots(legacyData.lots);
            legacyData.cityName = migName;
            legacyData.population = migPop;
            localStorage.setItem(SLOT_PREFIX + migId, JSON.stringify(legacyData));
            const entry = {
              id: migId,
              name: migName,
              savedAt: legacyData.savedAt || Date.now(),
              seed: legacyData.seed || '',
              archetypeName: legacyData.archetypeName || '',
              population: migPop,
              money: typeof legacyData.money === 'number' ? Math.round(legacyData.money) : 100000,
              day: typeof legacyData.day === 'number' ? legacyData.day : 1,
              roadsCount: legacyData.roads.length
            };
            localStorage.setItem(INDEX_STORAGE_KEY, JSON.stringify([entry]));
            return [entry];
          }
        }
      } catch (_) {}
      return [];
    }

    function writeIndex(list) {
      const sorted = [...list].sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
      localStorage.setItem(INDEX_STORAGE_KEY, JSON.stringify(sorted));
      return sorted;
    }

    function clearCityWorld() {
      servicesSystem.clearAll();
      zoningSystem.clearAll();
      roadSystem.clearAll();
      world.resetTerrainHeights();
      if (assets && assets.restoreAll) assets.restoreAll();
    }

    function exportSnapshot(cityNameOverride) {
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

      const mapStats = world.getMapStats ? world.getMapStats() : null;
      const finalName = sanitizeCityName(cityNameOverride || getCurrentCityName());
      const serializedLots = zoningSystem.serializeLots();
      const livePop = zoningSystem.getPopulation
        ? zoningSystem.getPopulation()
        : computePopulationFromLots(serializedLots);

      return {
        version: 5,
        cityName: finalName,
        seed: world.getSeed ? world.getSeed() : '',
        mapScale: world.getMapScale ? world.getMapScale() : 1,
        archetypeName: mapStats ? mapStats.archetypeName || '' : '',
        savedAt: Date.now(),
        money: Math.round(hud.simState.money),
        population: Math.round(livePop > 0 ? livePop : hud.simState.population || 0),
        day: hud.simState.day,
        minutesOfDay: hud.simState.minutesOfDay,
        rci: { ...hud.simState.rci },
        terrainDeltas: world.exportTerrainDeltas ? world.exportTerrainDeltas() : [],
        natureDelta: assets && assets.exportNatureDelta ? assets.exportNatureDelta() : null,
        roads: roadList,
        facilities: facilityList,
        lots: serializedLots
      };
    }

    function applySnapshot(data, fallbackName) {
      if (!data || !Array.isArray(data.roads)) return false;

      servicesSystem.clearAll();
      zoningSystem.clearAll();
      roadSystem.clearAll();

      // 1. Restaura mapa base da seed e escala (saves antigos sem mapScale usam 1x = 640m)
      const targetScale = data.mapScale === 2 || data.mapScale === 4 ? data.mapScale : 1;
      const curScale = world.getMapScale ? world.getMapScale() : 1;
      if ((data.seed || curScale !== targetScale) && world.regenerate) {
        const seedToUse = data.seed || (world.getSeed ? world.getSeed() : '');
        world.regenerate(seedToUse, targetScale);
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

      // 5. Reconstrói infraestrutura e serviços públicos
      if (Array.isArray(data.facilities)) {
        for (const f of data.facilities) {
          const pl = servicesSystem.evaluatePlacement(f.x, f.z, f.defId, 9999999);
          if (pl.valid) {
            servicesSystem.placeFacility(pl);
          }
        }
      }

      // 6. Restaura lotes zoneados e edifícios evoluídos
      zoningSystem.restoreLotState(data.lots || []);
      servicesSystem.recomputeCoverage();

      // 7. Restaura nome da cidade, tesouro, relógio e demanda
      const restoredName = sanitizeCityName(data.cityName || fallbackName || DEFAULT_CITY_NAME);
      if (hud.setCityName) hud.setCityName(restoredName);
      else if (hud.simState) hud.simState.cityName = restoredName;

      if (typeof data.money === 'number') hud.simState.money = data.money;
      if (typeof data.day === 'number') hud.simState.day = data.day;
      if (typeof data.minutesOfDay === 'number') hud.simState.minutesOfDay = data.minutesOfDay;
      if (data.rci) {
        hud.simState.rci.r = data.rci.r ?? 70;
        hud.simState.rci.c = data.rci.c ?? 50;
        hud.simState.rci.i = data.rci.i ?? 55;
      }

      // Recalcula população e orçamento reais imediatamente (mesmo com o jogo pausado!)
      if (zoningSystem.refreshMetrics) {
        zoningSystem.refreshMetrics(hud);
      } else {
        const computedPop = computePopulationFromLots(data.lots);
        hud.simState.population = computedPop > 0 ? computedPop : (typeof data.population === 'number' ? data.population : 0);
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

    // Gera um mapa procedural virgem a partir de uma seed e escala (1x, 2x ou 4x) e limpa a cidade anterior
    function generateNewMap(seedInput, cityNameInput, mapScaleInput = 1) {
      activeSaveId = null;
      servicesSystem.clearAll();
      zoningSystem.clearAll();
      roadSystem.clearAll();

      const scale = mapScaleInput === 2 || mapScaleInput === 4 ? mapScaleInput : 1;
      const stats = world.regenerate ? world.regenerate(seedInput, scale) : { seed: '', mapScale: scale };
      if (assets && assets.regenerate) assets.regenerate();
      zoningSystem.syncLotsWithRoads();

      const nextName = sanitizeCityName(cityNameInput || DEFAULT_CITY_NAME);
      if (hud.setCityName) hud.setCityName(nextName);
      else if (hud.simState) hud.simState.cityName = nextName;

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

    function listSaves() {
      return readIndex();
    }

    function saveCity(options) {
      try {
        const opts = typeof options === 'string' ? { name: options, createNew: true } : options || {};
        const createNew = Boolean(opts.createNew);
        const list = readIndex();

        let targetId = !createNew ? opts.id || activeSaveId : null;
        const existingIdx = targetId ? list.findIndex((item) => item.id === targetId) : -1;
        if (existingIdx < 0) {
          targetId = 'save_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
        }

        const existingEntry = existingIdx >= 0 ? list[existingIdx] : null;
        const finalName = sanitizeCityName(
          opts.name !== undefined ? opts.name : existingEntry ? existingEntry.name : getCurrentCityName()
        );

        if (hud.setCityName) hud.setCityName(finalName);
        else if (hud.simState) hud.simState.cityName = finalName;

        const snap = exportSnapshot(finalName);
        localStorage.setItem(SLOT_PREFIX + targetId, JSON.stringify(snap));

        const entry = {
          id: targetId,
          name: finalName,
          savedAt: snap.savedAt,
          seed: snap.seed,
          mapScale: snap.mapScale || 1,
          archetypeName: snap.archetypeName,
          population: snap.population,
          money: snap.money,
          day: snap.day,
          roadsCount: snap.roads.length
        };

        const nextList = list.filter((item) => item.id !== targetId);
        nextList.unshift(entry);
        writeIndex(nextList);

        activeSaveId = targetId;
        return { ok: true, id: targetId, entry, count: snap.roads.length };
      } catch (err) {
        const isQuota = err && (err.name === 'QuotaExceededError' || err.code === 22);
        return {
          ok: false,
          error: isQuota
            ? 'Espaço do navegador cheio — exclua algum save antigo.'
            : err && err.message
            ? err.message
            : 'Erro ao salvar'
        };
      }
    }

    function loadCity(slotId) {
      try {
        const list = readIndex();
        let targetId = slotId || (list.length > 0 ? list[0].id : null);
        let raw = targetId ? localStorage.getItem(SLOT_PREFIX + targetId) : null;
        let meta = targetId ? list.find((item) => item.id === targetId) : null;

        if (!raw) {
          raw = localStorage.getItem(LEGACY_STORAGE_KEY);
          if (!raw) return { ok: false, reason: 'Nenhuma cidade salva encontrada' };
          targetId = null;
        }

        const data = JSON.parse(raw);
        const ok = applySnapshot(data, meta ? meta.name : undefined);
        if (!ok) return { ok: false, reason: 'Arquivo salvo inválido' };

        activeSaveId = targetId;
        return {
          ok: true,
          id: targetId,
          name: sanitizeCityName(data.cityName || (meta ? meta.name : DEFAULT_CITY_NAME)),
          savedAt: data.savedAt || (meta ? meta.savedAt : Date.now())
        };
      } catch (err) {
        return { ok: false, reason: 'Falha ao ler cidade salva' };
      }
    }

    function renameSave(slotId, newName) {
      const cleanName = sanitizeCityName(newName, '');
      if (!slotId || !cleanName) {
        return { ok: false, reason: 'Digite um nome válido.' };
      }
      try {
        const list = readIndex();
        const idx = list.findIndex((item) => item.id === slotId);
        if (idx < 0) return { ok: false, reason: 'Save não encontrado.' };

        list[idx] = { ...list[idx], name: cleanName };
        writeIndex(list);

        const raw = localStorage.getItem(SLOT_PREFIX + slotId);
        if (raw) {
          try {
            const payload = JSON.parse(raw);
            payload.cityName = cleanName;
            localStorage.setItem(SLOT_PREFIX + slotId, JSON.stringify(payload));
          } catch (_) {}
        }

        if (activeSaveId === slotId) {
          if (hud.setCityName) hud.setCityName(cleanName);
          else if (hud.simState) hud.simState.cityName = cleanName;
        }
        return { ok: true, id: slotId, name: cleanName };
      } catch (err) {
        return { ok: false, reason: 'Não foi possível renomear o save.' };
      }
    }

    function deleteSave(slotId) {
      if (!slotId) return { ok: false, reason: 'Save inválido.' };
      try {
        localStorage.removeItem(SLOT_PREFIX + slotId);
        const list = readIndex().filter((item) => item.id !== slotId);
        writeIndex(list);
        if (activeSaveId === slotId) activeSaveId = null;
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: 'Não foi possível excluir o save.' };
      }
    }

    function hasSavedCity() {
      return readIndex().length > 0;
    }

    function getActiveSaveId() {
      return activeSaveId;
    }

    // Constrói uma Cidade Exemplo adaptativa para TODOS os 5 arquétipos (inclusive Baía & Ilha Fluvial!)
    // com energia e água abundantes em todas as margens/ilhas!
    function loadExampleCity() {
      activeSaveId = null;
      clearCityWorld();
      if (hud.setCityName) hud.setCityName('Cidade Exemplo');
      else if (hud.simState) hud.simState.cityName = 'Cidade Exemplo';

      const mapLimit = world.WORLD_SIZE * 0.43;

      function isDryBuildable(x, z, maxSlope = 0.34) {
        if (Math.abs(x) > mapLimit || Math.abs(z) > mapLimit) return false;
        const h = world.getTerrainHeight(x, z);
        if (h < world.WATER_LEVEL + 0.55) return false;
        if (world.getTerrainSlope && world.getTerrainSlope(x, z) > maxSlope) return false;
        return true;
      }

      // Varre a partir de startX na direção dir (+1 leste / -1 oeste) até achar margem seca estável
      function scanDryShore(startX, z, dir, minStartDist = 26, maxDist = 220, blockDepth = 30) {
        for (let d = minStartDist; d <= maxDist; d += 4) {
          const x = startX + dir * d;
          if (Math.abs(x) > mapLimit - blockDepth) break;
          if (
            isDryBuildable(x, z) &&
            isDryBuildable(x + dir * 10, z) &&
            isDryBuildable(x + dir * blockDepth, z)
          ) {
            return x + dir * 6;
          }
        }
        return null;
      }

      function buildSeg(ax, az, bx, bz, type) {
        if (Math.abs(ax) > mapLimit || Math.abs(az) > mapLimit || Math.abs(bx) > mapLimit || Math.abs(bz) > mapLimit) {
          return null;
        }
        if (Math.hypot(bx - ax, bz - az) < 10) return null;
        const sA = roadSystem.findSnapPoint(ax, az);
        const sB = roadSystem.findSnapPoint(bx, bz);
        return roadSystem.buildRoad(sA, sB, type);
      }

      // Posiciona usinas, água e serviços tentando o ponto ideal e buscando em espiral próxima caso bloqueado
      function placeFacilitySmart(defId, targetX, targetZ) {
        const direct = servicesSystem.evaluatePlacement(targetX, targetZ, defId, 9999999);
        if (direct.valid) {
          servicesSystem.placeFacility(direct);
          return true;
        }
        for (let r = 6; r <= 44; r += 6) {
          const steps = 12;
          for (let k = 0; k < steps; k++) {
            const ang = (k / steps) * Math.PI * 2;
            const px = targetX + Math.cos(ang) * r;
            const pz = targetZ + Math.sin(ang) * r;
            const pl = servicesSystem.evaluatePlacement(px, pz, defId, 9999999);
            if (pl.valid) {
              servicesSystem.placeFacility(pl);
              return true;
            }
          }
        }
        return false;
      }

      const bay = world.getBayFeature ? world.getBayFeature() : null;
      const arch = world.getArchetype ? world.getArchetype() : 'meander';
      const facilityPlan = [];
      const zonePlan = []; // { x, z, zone, r }
      let cityCenterX = 0;
      let cityCenterZ = 0;

      if (arch === 'bay' && bay) {
        // =====================================================================
        // LAYOUT DEDICADO PARA BAÍA & ILHA FLUVIAL:
        // Ilha Central (Centro Comercial + Parques) ligada por 2 pontes às
        // margens Oeste (Distrito Industrial & Usinas) e Leste (Residencial)!
        // =====================================================================
        const bx = bay.x;
        const bz = bay.z;
        cityCenterX = bx;
        cityCenterZ = bz;

        // Raio seco seguro da ilha central
        let islSpanX = Math.min(24, Math.max(15, bay.islandR * 0.56));
        while (islSpanX > 12 && (!isDryBuildable(bx - islSpanX, bz) || !isDryBuildable(bx + islSpanX, bz))) {
          islSpanX -= 2;
        }
        let islSpanZ = Math.min(22, Math.max(14, bay.islandR * 0.52));
        while (islSpanZ > 11 && (!isDryBuildable(bx, bz - islSpanZ) || !isDryBuildable(bx, bz + islSpanZ))) {
          islSpanZ -= 2;
        }

        const wShore = scanDryShore(bx, bz, -1, Math.max(70, bay.outerR * 0.85), 250, 32);
        const eShore = scanDryShore(bx, bz, +1, Math.max(70, bay.outerR * 0.85), 250, 32);

        // Malha viária limpa na Ilha Central (Avenida Leste-Oeste + Cruzamento Norte-Sul)
        buildSeg(bx - islSpanX, bz, bx + islSpanX, bz, 'road-medium');
        buildSeg(bx, bz - islSpanZ, bx, bz + islSpanZ, 'road-small');

        // Margem Oeste (Distrito Industrial & Energia Limpa + Ponte Oeste -> Ilha)
        if (wShore !== null) {
          const wFar = wShore - 30;
          const zN = bz - 36;
          const zS = bz + 36;
          buildSeg(wShore, bz, bx - islSpanX, bz, 'road-medium'); // Ponte Oeste sobre o canal da baía!
          buildSeg(wShore, zS + 38, wShore, zS, 'road-highway');
          buildSeg(wShore, zS, wShore, bz, 'road-medium');
          buildSeg(wShore, bz, wShore, zN, 'road-medium');
          buildSeg(wFar, bz, wShore, bz, 'road-small');
          buildSeg(wFar, zN, wShore, zN, 'road-small');
          buildSeg(wFar, zS, wShore, zS, 'road-small');
          buildSeg(wFar, zS, wFar, bz, 'road-small');
          buildSeg(wFar, bz, wFar, zN, 'road-small');

          zonePlan.push({ x: (wFar + wShore) * 0.5, z: bz - 18, zone: 'ind', r: 22 });
          zonePlan.push({ x: (wFar + wShore) * 0.5, z: bz + 18, zone: 'ind', r: 22 });
          zonePlan.push({ x: wShore - 8, z: bz, zone: 'com', r: 16 });

          facilityPlan.push(['util-geothermal', wFar - 6, bz - 16]);
          facilityPlan.push(['util-thermal', wFar - 6, bz + 16]);
          facilityPlan.push(['util-pump', wShore - 6, zN + 10]);
          facilityPlan.push(['srv-police', wShore - 8, bz + 10]);
        }

        // Margem Leste (Bairro Residencial + Serviços + Ponte Ilha -> Leste)
        if (eShore !== null) {
          const eFar = eShore + 30;
          const zN = bz - 36;
          const zS = bz + 36;
          buildSeg(bx + islSpanX, bz, eShore, bz, 'road-medium'); // Ponte Leste sobre o canal da baía!
          buildSeg(eShore, zS, eShore, bz, 'road-medium');
          buildSeg(eShore, bz, eShore, zN, 'road-medium');
          buildSeg(eShore, bz, eFar, bz, 'road-medium');
          buildSeg(eShore, zN, eFar, zN, 'road-small');
          buildSeg(eShore, zS, eFar, zS, 'road-small');
          buildSeg(eFar, zS, eFar, bz, 'road-small');
          buildSeg(eFar, bz, eFar, zN, 'road-small');

          zonePlan.push({ x: eShore + 8, z: bz, zone: 'com', r: 18 });
          zonePlan.push({ x: eFar, z: bz - 18, zone: 'res', r: 24 });
          zonePlan.push({ x: eFar, z: bz + 18, zone: 'res', r: 24 });
          zonePlan.push({ x: (eShore + eFar) * 0.5, z: zN - 4, zone: 'res', r: 20 });
          zonePlan.push({ x: (eShore + eFar) * 0.5, z: zS + 4, zone: 'res', r: 20 });

          facilityPlan.push(['util-solar', eFar + 6, bz - 16]);
          facilityPlan.push(['util-wind', eShore + 6, zN - 6]);
          facilityPlan.push(['util-water-tower', eFar + 6, bz + 16]);
          facilityPlan.push(['util-water-tower', eShore + 6, zS + 6]);
          facilityPlan.push(['srv-clinic', eShore + 12, bz + 8]);
          facilityPlan.push(['srv-police', eShore + 12, bz - 8]);
          facilityPlan.push(['srv-park', eFar - 6, bz + 14]);
          facilityPlan.push(['srv-park', eFar - 6, bz - 14]);
        }

        // Centro comercial e parque panorâmico na Ilha Central
        zonePlan.push({ x: bx, z: bz, zone: 'com', r: 20 });
        zonePlan.push({ x: bx, z: bz - 14, zone: 'res', r: 14 });
        facilityPlan.push(['srv-park', bx + 8, bz + 8]);
        facilityPlan.push(['util-solar', bx - 8, bz - 8]);
        facilityPlan.push(['util-water-tower', bx - 8, bz + 8]);
      } else {
        // =====================================================================
        // LAYOUT ADAPTATIVO PARA VALE SINUOSO, LAGOS, COSTA & MAR E ALPINO:
        // Escaneia a faixa Z mais plana e seca com margens reais do rio!
        // =====================================================================
        const zCandidates = [0, -36, 36, -72, 72, -108, 108];
        let bestPlan = null;

        for (const z0 of zCandidates) {
          const rC = world.getRiverData(z0).centerX;
          const rN = world.getRiverData(z0 - 38).centerX;
          const rS = world.getRiverData(z0 + 34).centerX;

          const wC = scanDryShore(rC, z0, -1, 26, 170, 30);
          const wN = scanDryShore(rN, z0 - 38, -1, 26, 170, 30);
          const eC = scanDryShore(rC, z0, +1, 26, 170, 30);
          const eN = scanDryShore(rN, z0 - 38, +1, 26, 170, 30);

          let score = 0;
          if (wC !== null && wN !== null) score += 3;
          if (eC !== null && eN !== null) score += 3;
          if (wC !== null && eC !== null && Math.abs(eC - wC) <= 135) score += 4; // Ponte natural atravessável
          if (wC !== null && isDryBuildable(wC - 28, z0 - 18)) score += 2;
          if (eC !== null && isDryBuildable(eC + 28, z0 - 18)) score += 2;
          if (eC !== null && isDryBuildable(eC + 28, z0 + 18)) score += 2;
          score -= Math.abs(z0) * 0.015; // prefere centro do mapa em caso de empate

          if (!bestPlan || score > bestPlan.score) {
            bestPlan = { score, z0, rC, rN, rS, wC, wN, eC, eN };
          }
        }

        const z0 = bestPlan.z0;
        const zN = z0 - 38;
        const zS = z0 + 34;
        const hasWest = bestPlan.wC !== null && bestPlan.wN !== null;
        const hasEast = bestPlan.eC !== null && bestPlan.eN !== null;
        const canBridgeMain = hasWest && hasEast && Math.abs(bestPlan.eC - bestPlan.wC) <= 165;
        const canBridgeNorth = hasWest && hasEast && Math.abs(bestPlan.eN - bestPlan.wN) <= 165;

        cityCenterZ = z0;
        if (hasWest && hasEast) cityCenterX = (bestPlan.wC + bestPlan.eC) * 0.5;
        else if (hasEast) cityCenterX = bestPlan.eC + 18;
        else if (hasWest) cityCenterX = bestPlan.wC - 18;

        // === MARGEM OESTE (Distrito Industrial, Acesso Rodoviário & Energia) ===
        if (hasWest) {
          const wCentX = bestPlan.wC;
          const wNorthX = bestPlan.wN;
          const wMidX = scanDryShore(bestPlan.rS, zS, -1, 26, 170, 22) ?? wCentX;
          const wFarX = Math.min(wCentX, wNorthX) - 28;

          if (isDryBuildable(wMidX - 4, zS + 44)) {
            buildSeg(wMidX - 4, zS + 44, wMidX, zS, 'road-highway');
          }
          buildSeg(wMidX, zS, wCentX, z0, 'road-medium');
          buildSeg(wCentX, z0, wNorthX, zN, 'road-medium');
          buildSeg(wFarX, z0, wCentX, z0, 'road-small');
          buildSeg(wFarX, zN, wNorthX, zN, 'road-small');
          buildSeg(wFarX, z0, wFarX, zN, 'road-small');

          zonePlan.push({ x: wFarX, z: (z0 + zN) * 0.5, zone: 'ind', r: 22 });
          zonePlan.push({ x: wCentX - 10, z: (z0 + zN) * 0.5, zone: 'ind', r: 18 });
          zonePlan.push({ x: wMidX, z: (z0 + zS) * 0.5, zone: 'com', r: 18 });

          // Se só existe margem Oeste (ex.: mar ao Leste), expande bairro residencial seguro mais a Oeste
          if (!hasEast) {
            const wResX = wFarX - 30;
            buildSeg(wFarX, zS, wMidX, zS, 'road-small');
            buildSeg(wFarX, zS, wFarX, z0, 'road-small');
            buildSeg(wResX, z0, wFarX, z0, 'road-medium');
            buildSeg(wResX, zS, wFarX, zS, 'road-small');
            buildSeg(wResX, zS, wResX, z0, 'road-small');
            zonePlan.push({ x: wResX, z: (z0 + zS) * 0.5, zone: 'res', r: 24 });
            zonePlan.push({ x: wFarX, z: zS + 6, zone: 'res', r: 20 });
            facilityPlan.push(['srv-clinic', wFarX - 8, zS - 8]);
            facilityPlan.push(['srv-park', wResX + 8, z0 + 14]);
          }

          facilityPlan.push(['util-geothermal', wFarX - 6, z0 - 16]);
          facilityPlan.push(['util-thermal', wFarX - 6, zN + 8]);
          facilityPlan.push(['util-wind', wMidX - 6, zS - 10]);
          facilityPlan.push(['util-pump', wNorthX - 6, zN + 12]);
          facilityPlan.push(['srv-police', wCentX - 8, z0 + 10]);
        }

        // === PONTES 3D SOBRE O RIO ===
        if (canBridgeMain) buildSeg(bestPlan.wC, z0, bestPlan.eC, z0, 'road-medium');
        if (canBridgeNorth) buildSeg(bestPlan.wN, zN, bestPlan.eN, zN, 'road-small');

        // === MARGEM LESTE (Centro Comercial + Bairro Residencial + Energia Solar & Serviços) ===
        if (hasEast) {
          const eCentX = bestPlan.eC;
          const eNorthX = bestPlan.eN;
          const eSouthX = scanDryShore(bestPlan.rS, zS, +1, 26, 170, 22) ?? eCentX;
          const eFarX = Math.max(eCentX, eNorthX) + 28;

          buildSeg(eSouthX, zS, eCentX, z0, 'road-medium');
          buildSeg(eCentX, z0, eNorthX, zN, 'road-medium');
          if (isDryBuildable(eNorthX, zN - 30)) {
            buildSeg(eNorthX, zN, eNorthX, zN - 30, 'road-small');
          }
          buildSeg(eCentX, z0, eFarX, z0, 'road-medium');
          buildSeg(eNorthX, zN, eFarX, zN, 'road-small');
          buildSeg(eSouthX, zS, eFarX, zS, 'road-small');
          buildSeg(eFarX, zS, eFarX, z0, 'road-small');
          buildSeg(eFarX, z0, eFarX, zN, 'road-small');

          zonePlan.push({ x: eCentX + 12, z: z0, zone: 'com', r: 18 });
          zonePlan.push({ x: eCentX + 6, z: (z0 + zN) * 0.5, zone: 'com', r: 16 });
          zonePlan.push({ x: eFarX, z: (z0 + zS) * 0.5, zone: 'res', r: 22 });
          zonePlan.push({ x: eFarX, z: (z0 + zN) * 0.5, zone: 'res', r: 22 });
          zonePlan.push({ x: eSouthX + 12, z: zS - 4, zone: 'res', r: 20 });
          zonePlan.push({ x: eNorthX + 8, z: zN - 14, zone: 'res', r: 18 });

          // Se só existe margem Leste (ex.: mar ao Oeste), adiciona distrito industrial ao norte/leste
          if (!hasWest) {
            const eIndX = eFarX + 28;
            buildSeg(eFarX, zN, eIndX, zN, 'road-small');
            buildSeg(eFarX, z0, eIndX, z0, 'road-small');
            buildSeg(eIndX, z0, eIndX, zN, 'road-small');
            zonePlan.push({ x: eIndX, z: (z0 + zN) * 0.5, zone: 'ind', r: 22 });
            facilityPlan.push(['util-geothermal', eIndX + 6, zN + 12]);
            facilityPlan.push(['util-pump', eIndX + 6, z0 - 8]);
          }

          facilityPlan.push(['util-solar', eFarX + 6, zN + 14]);
          facilityPlan.push(['util-wind', eNorthX + 6, zN - 18]);
          facilityPlan.push(['util-water-tower', eFarX + 6, z0 + 14]);
          facilityPlan.push(['util-water-tower', eSouthX + 6, zS + 6]);
          facilityPlan.push(['srv-clinic', eCentX + 12, z0 + 8]);
          facilityPlan.push(['srv-police', eCentX + 12, z0 - 8]);
          facilityPlan.push(['srv-park', eFarX - 6, z0 + 16]);
          facilityPlan.push(['srv-park', eNorthX + 12, zN + 8]);
        }
      }

      // === INFRAESTRUTURA (ENERGIA ABUNDANTE, ÁGUA E SERVIÇOS) ===
      for (const [defId, fx, fz] of facilityPlan) {
        placeFacilitySmart(defId, fx, fz);
      }

      // === ZONEAMENTO & PRÉDIOS EVOLUÍDOS ===
      zoningSystem.syncLotsWithRoads();
      for (const z of zonePlan) {
        zoningSystem.paintAt(z.x, z.z, z.zone, z.r);
      }

      const painted = zoningSystem.serializeLots();
      const evolved = painted.map((l, idx) => {
        const distCenter = Math.hypot(l.x - cityCenterX, l.z - cityCenterZ);
        let level = 1;
        if (l.zone === 'com') level = distCenter < 34 ? 3 : 2;
        else if (l.zone === 'res') level = distCenter < 56 ? (idx % 2 === 0 ? 3 : 2) : (idx % 3 === 0 ? 2 : 1);
        else if (l.zone === 'ind') level = idx % 3 === 0 ? 3 : idx % 2 === 0 ? 2 : 1;
        return { ...l, level };
      });
      zoningSystem.restoreLotState(evolved);
      servicesSystem.recomputeCoverage();

      // Garantia final de folga energética e hídrica (> 25% de sobra mesmo após evolução!)
      if (zoningSystem.refreshMetrics) {
        let m = zoningSystem.refreshMetrics(hud);
        let extraTries = 0;
        while (m && m.budget && m.budget.powerSupply < m.budget.powerDemand * 1.25 && extraTries < 3) {
          if (!placeFacilitySmart('util-geothermal', cityCenterX + (extraTries - 1) * 35, cityCenterZ)) break;
          servicesSystem.recomputeCoverage();
          m = zoningSystem.refreshMetrics(hud);
          extraTries++;
        }
        extraTries = 0;
        while (m && m.budget && m.budget.waterSupply < m.budget.waterDemand * 1.25 && extraTries < 3) {
          if (!placeFacilitySmart('util-pump', cityCenterX + (extraTries - 1) * 35, cityCenterZ + 12)) break;
          servicesSystem.recomputeCoverage();
          m = zoningSystem.refreshMetrics(hud);
          extraTries++;
        }
      }

      hud.simState.money = 50000;
      hud.simState.day = 12;
      hud.simState.minutesOfDay = 17 * 60 + 35; // Pôr do sol dourado cinematográfico ao carregar!
      if (zoningSystem.refreshMetrics) {
        zoningSystem.refreshMetrics(hud);
      }
      hud.renderStats();
      if (hud.renderClock) hud.renderClock();

      if (onAfterLoad) onAfterLoad();
      return { ok: true, buildings: zoningSystem.getBuiltCount() };
    }

    return {
      saveCity,
      loadCity,
      listSaves,
      renameSave,
      deleteSave,
      getActiveSaveId,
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
