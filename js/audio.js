/* ==========================================================================
   MiniSkylines — Motor de Áudio Procedural 100% Web Audio API
   - Zero arquivos externos (.mp3/.wav): toda ambiência e SFX gerados em código
   - Ambiência dinâmica: vento de altitude, água do rio/mar, pássaros (dia),
     grilos (noite) e murmúrio urbano/tráfego proporcional à população
   - SFX táteis: estradas, pontes, zoneamento, crescimento de prédios, energia,
     água, serviços, paisagismo/relevo, demolição, câmera, saves e HUD
   - Modo Dirigir: motor dinâmico (RPM + turbo), partida, derrapagem e buzina
   ========================================================================== */
(function () {
  window.MiniSkylines = window.MiniSkylines || {};

  const MUTE_STORAGE_KEY = 'miniskylines_muted_v1';

  function createAudioEngine() {
    let ctx = null;
    let masterGain = null;
    let ambienceBus = null;
    let sfxBus = null;
    let driveBus = null;

    let whiteNoiseBuf = null;
    let pinkNoiseBuf = null;

    let muted = false;
    try {
      muted = localStorage.getItem(MUTE_STORAGE_KEY) === '1';
    } catch (_) {}

    let unlocked = false;
    let pageHidden = false;

    // Nós contínuos de ambiência
    let windGain = null;
    let windFilter = null;
    let waterGain = null;
    let waterFilter = null;
    let cityGain = null;
    let cityFilter = null;

    // Nós contínuos do Modo Dirigir (motor + derrapagem)
    let driveNodesActive = false;
    let engineOsc1 = null;
    let engineOsc2 = null;
    let engineFilter = null;
    let engineGain = null;
    let tireGain = null;
    let tireFilter = null;

    // Timers de sons periódicos naturais e cooldowns anti-spam
    let birdTimer = 2.4;
    let cricketTimer = 1.6;
    const lastPlayed = Object.create(null);

    function canPlay(key, cooldownMs) {
      const now = performance.now();
      const prev = lastPlayed[key] || 0;
      if (now - prev < cooldownMs) return false;
      lastPlayed[key] = now;
      return true;
    }

    function createNoiseBuffers(audioCtx) {
      const sampleRate = audioCtx.sampleRate;
      const len = sampleRate * 2;

      const wBuf = audioCtx.createBuffer(1, len, sampleRate);
      const wData = wBuf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        wData[i] = Math.random() * 2 - 1;
      }

      const pBuf = audioCtx.createBuffer(1, len, sampleRate);
      const pData = pBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        pData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.095;
        b6 = white * 0.115926;
      }

      whiteNoiseBuf = wBuf;
      pinkNoiseBuf = pBuf;
    }

    function setupAmbienceGraph() {
      if (!ctx || !ambienceBus || !pinkNoiseBuf || !whiteNoiseBuf) return;

      // 1. Vento atmosférico do vale
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = pinkNoiseBuf;
      windSrc.loop = true;
      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'lowpass';
      windFilter.frequency.value = 340;
      windFilter.Q.value = 0.7;
      windGain = ctx.createGain();
      windGain.gain.value = 0.0;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(ambienceBus);
      windSrc.start();

      // 2. Água corrente do rio / margens com modulação suave (LFO)
      const waterSrc = ctx.createBufferSource();
      waterSrc.buffer = whiteNoiseBuf;
      waterSrc.loop = true;
      waterFilter = ctx.createBiquadFilter();
      waterFilter.type = 'bandpass';
      waterFilter.frequency.value = 920;
      waterFilter.Q.value = 0.9;
      waterGain = ctx.createGain();
      waterGain.gain.value = 0.0;

      const waterLfo = ctx.createOscillator();
      const waterLfoGain = ctx.createGain();
      waterLfo.frequency.value = 0.28;
      waterLfoGain.gain.value = 210;
      waterLfo.connect(waterLfoGain);
      waterLfoGain.connect(waterFilter.frequency);
      waterLfo.start();

      waterSrc.connect(waterFilter);
      waterFilter.connect(waterGain);
      waterGain.connect(ambienceBus);
      waterSrc.start();

      // 3. Murmúrio urbano / tráfego distante
      const citySrc = ctx.createBufferSource();
      citySrc.buffer = pinkNoiseBuf;
      citySrc.loop = true;
      cityFilter = ctx.createBiquadFilter();
      cityFilter.type = 'bandpass';
      cityFilter.frequency.value = 185;
      cityFilter.Q.value = 0.65;
      cityGain = ctx.createGain();
      cityGain.gain.value = 0.0;
      citySrc.connect(cityFilter);
      cityFilter.connect(cityGain);
      cityGain.connect(ambienceBus);
      citySrc.start();
    }

    function setupDriveGraph() {
      if (!ctx || !driveBus || driveNodesActive) return;
      driveNodesActive = true;

      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 220;
      engineFilter.Q.value = 1.6;

      engineGain = ctx.createGain();
      engineGain.gain.value = 0.0;

      engineOsc1 = ctx.createOscillator();
      engineOsc1.type = 'sawtooth';
      engineOsc1.frequency.value = 54;

      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'triangle';
      engineOsc2.frequency.value = 108;

      const subGain = ctx.createGain();
      subGain.gain.value = 0.55;

      engineOsc1.connect(engineFilter);
      engineOsc2.connect(subGain);
      subGain.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(driveBus);

      engineOsc1.start();
      engineOsc2.start();

      // Chiado de pneu (freio de mão / drift)
      const tireSrc = ctx.createBufferSource();
      tireSrc.buffer = whiteNoiseBuf;
      tireSrc.loop = true;
      tireFilter = ctx.createBiquadFilter();
      tireFilter.type = 'bandpass';
      tireFilter.frequency.value = 1750;
      tireFilter.Q.value = 4.2;
      tireGain = ctx.createGain();
      tireGain.gain.value = 0.0;

      tireSrc.connect(tireFilter);
      tireFilter.connect(tireGain);
      tireGain.connect(driveBus);
      tireSrc.start();
    }

    function applyMasterVolume() {
      if (!ctx || !masterGain) return;
      const target = muted || pageHidden ? 0.0 : 0.72;
      masterGain.gain.setTargetAtTime(target, ctx.currentTime, 0.04);
    }

    function ensureContext() {
      if (typeof window === 'undefined') return null;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;

      if (!ctx) {
        try {
          ctx = new AudioCtx();
          masterGain = ctx.createGain();
          masterGain.gain.value = muted || pageHidden ? 0.0 : 0.72;
          masterGain.connect(ctx.destination);

          ambienceBus = ctx.createGain();
          ambienceBus.gain.value = 0.58;
          ambienceBus.connect(masterGain);

          sfxBus = ctx.createGain();
          sfxBus.gain.value = 0.85;
          sfxBus.connect(masterGain);

          driveBus = ctx.createGain();
          driveBus.gain.value = 0.52;
          driveBus.connect(masterGain);

          createNoiseBuffers(ctx);
          setupAmbienceGraph();
        } catch (_) {
          ctx = null;
          return null;
        }
      }

      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      unlocked = true;
      return ctx;
    }

    // Desbloqueio automático no primeiro toque/clique/tecla (política de autoplay dos navegadores)
    if (typeof window !== 'undefined') {
      const unlockHandler = () => {
        ensureContext();
        if (unlocked) {
          window.removeEventListener('pointerdown', unlockHandler);
          window.removeEventListener('keydown', unlockHandler);
          window.removeEventListener('touchstart', unlockHandler);
        }
      };
      window.addEventListener('pointerdown', unlockHandler, { passive: true });
      window.addEventListener('keydown', unlockHandler, { passive: true });
      window.addEventListener('touchstart', unlockHandler, { passive: true });

      document.addEventListener('visibilitychange', () => {
        pageHidden = Boolean(document.hidden);
        applyMasterVolume();
      });
    }

    /* ----------------------------------------------------------------------
       Helpers de Síntese Procedural (tons limpos e ruídos sem clique)
       ---------------------------------------------------------------------- */
    function playTone(freqStart, freqEnd, duration, type, peakGain, bus = null, delay = 0) {
      const c = ensureContext();
      if (!c || muted || pageHidden) return;
      const t0 = c.currentTime + delay;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(Math.max(24, freqStart), t0);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(24, freqEnd), t0 + duration);
      }
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peakGain, t0 + Math.min(0.014, duration * 0.25));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

      osc.connect(g);
      g.connect(bus || sfxBus);
      osc.start(t0);
      osc.stop(t0 + duration + 0.02);
    }

    function playNoiseBurst(duration, filterType, freqStart, freqEnd, q, peakGain, usePink = false, delay = 0) {
      const c = ensureContext();
      if (!c || muted || pageHidden || !whiteNoiseBuf) return;
      const t0 = c.currentTime + delay;
      const src = c.createBufferSource();
      src.buffer = usePink ? pinkNoiseBuf : whiteNoiseBuf;
      const offset = Math.random() * 1.1;

      const filter = c.createBiquadFilter();
      filter.type = filterType || 'lowpass';
      filter.frequency.setValueAtTime(Math.max(40, freqStart), t0);
      if (freqEnd !== freqStart) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + duration);
      }
      filter.Q.value = q || 1.0;

      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peakGain, t0 + Math.min(0.015, duration * 0.2));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

      src.connect(filter);
      filter.connect(g);
      g.connect(sfxBus);
      src.start(t0, offset, duration + 0.04);
    }

    /* ----------------------------------------------------------------------
       1. Ambiência Dinâmica (Vento, Água, Pássaros, Grilos e Cidade)
       ---------------------------------------------------------------------- */
    function playBirdChirp(volume) {
      const c = ctx;
      if (!c || muted || pageHidden) return;
      const base = 2400 + Math.random() * 1300;
      const notes = Math.random() > 0.45 ? 2 : 3;
      for (let i = 0; i < notes; i++) {
        const d = i * (0.085 + Math.random() * 0.04);
        const f1 = base * (0.94 + Math.random() * 0.14);
        const f2 = f1 * (1.16 + Math.random() * 0.16);
        playTone(f1, f2, 0.075, 'sine', volume * 0.045, ambienceBus, d);
      }
    }

    function playCricketChirp(volume) {
      const c = ctx;
      if (!c || muted || pageHidden) return;
      const freq = 4050 + Math.random() * 320;
      const pulses = 3 + Math.floor(Math.random() * 2);
      for (let i = 0; i < pulses; i++) {
        playTone(freq, freq * 0.99, 0.032, 'sine', volume * 0.022, ambienceBus, i * 0.055);
      }
    }

    function updateAmbience(dt, info) {
      if (!ctx || !windGain || !waterGain || !cityGain) return;
      const now = ctx.currentTime;
      const camDist = info.camDist || 110;
      const camY = info.camY || 40;
      const waterProx = Math.max(0, Math.min(1, info.waterProximity || 0));
      const nightFactor = Math.max(0, Math.min(1, info.nightFactor || 0));
      const pop = info.population || 0;
      const vehicles = info.vehicleCount || 0;
      const speed = info.speed || 0;
      const inDrive = Boolean(info.driveActive);

      // Vento suave aumenta em altitudes altas (zoom-out)
      const altFactor = Math.max(0, Math.min(1, (camDist - 25) / 280));
      const windTarget = (0.04 + altFactor * 0.14) * (inDrive ? 0.55 : 1.0);
      windGain.gain.setTargetAtTime(windTarget, now, 0.25);
      windFilter.frequency.setTargetAtTime(240 + altFactor * 420, now, 0.25);

      // Água do rio/lago/mar fica audível quando a câmera se aproxima da superfície
      const heightFade = Math.max(0, Math.min(1, 1.0 - (camY - 12) / 140));
      const waterTarget = waterProx * heightFade * 0.11 * (inDrive ? 0.65 : 1.0);
      waterGain.gain.setTargetAtTime(waterTarget, now, 0.2);

      // Murmúrio urbano proporcional à população + tráfego ativo (silencia quando pausado)
      const urbanDensity = Math.min(1, pop / 450 + vehicles / 28);
      const closeFactor = Math.max(0.15, Math.min(1, 1.0 - (camDist - 30) / 240));
      const simPlay = speed > 0 ? 1.0 : 0.18;
      const cityTarget = urbanDensity * closeFactor * simPlay * 0.14 * (inDrive ? 0.45 : 1.0);
      cityGain.gain.setTargetAtTime(cityTarget, now, 0.3);
      cityFilter.frequency.setTargetAtTime(150 + urbanDensity * 160, now, 0.3);

      // Pássaros de dia e grilos à noite
      if (!muted && !pageHidden && !inDrive) {
        if (nightFactor < 0.45 && camDist < 220) {
          birdTimer -= dt;
          if (birdTimer <= 0) {
            birdTimer = 3.2 + Math.random() * 5.2;
            const vol = Math.max(0.25, 1.0 - camDist / 240) * (1.0 - nightFactor * 1.8);
            if (vol > 0.12) playBirdChirp(vol);
          }
        } else if (nightFactor > 0.55 && camDist < 210) {
          cricketTimer -= dt;
          if (cricketTimer <= 0) {
            cricketTimer = 2.0 + Math.random() * 3.6;
            const vol = Math.max(0.25, 1.0 - camDist / 230) * ((nightFactor - 0.45) / 0.55);
            if (vol > 0.12) playCricketChirp(vol);
          }
        }
      }
    }

    /* ----------------------------------------------------------------------
       2. SFX de Construção, Zoneamento, Serviços, Relevo, HUD & Saves
       ---------------------------------------------------------------------- */
    function playUiClick() {
      if (!canPlay('uiClick', 45)) return;
      playTone(620, 480, 0.045, 'triangle', 0.08);
    }

    function playTabOpen() {
      if (!canPlay('tabOpen', 65)) return;
      playTone(420, 580, 0.07, 'sine', 0.09);
    }

    function playSpeedChange(speed) {
      if (!canPlay('speed', 60)) return;
      if (speed === 0) {
        playTone(420, 290, 0.09, 'sine', 0.1);
      } else {
        const base = 360 + speed * 95;
        playTone(base, base * 1.18, 0.075, 'triangle', 0.095);
      }
    }

    function playError() {
      if (!canPlay('error', 180)) return;
      playTone(190, 135, 0.14, 'sawtooth', 0.09);
      playTone(150, 110, 0.14, 'triangle', 0.08, null, 0.05);
    }

    function playSnap() {
      if (!canPlay('snap', 70)) return;
      playTone(540, 720, 0.055, 'triangle', 0.11);
    }

    function playBuildRoad(isBridge = false) {
      if (!canPlay('buildRoad', 90)) return;
      if (isBridge) {
        // Ponte metálica/concreto encorpada
        playNoiseBurst(0.22, 'lowpass', 520, 140, 1.1, 0.24, true);
        playTone(145, 78, 0.2, 'triangle', 0.22);
        playTone(330, 440, 0.11, 'sine', 0.09, null, 0.04);
      } else {
        // Asfalto compactado + confirmação limpa
        playNoiseBurst(0.16, 'bandpass', 420, 180, 0.9, 0.2, true);
        playTone(130, 82, 0.13, 'triangle', 0.18);
        playTone(392, 494, 0.09, 'sine', 0.07, null, 0.03);
      }
    }

    function playPaintZone(zoneKey) {
      if (!canPlay('paintZone', 65)) return;
      const baseMap = { res: 460, com: 560, ind: 340, clear: 240 };
      const f = (baseMap[zoneKey] || 440) * (0.95 + Math.random() * 0.1);
      playTone(f, f * 1.09, 0.065, 'sine', 0.085);
      playNoiseBurst(0.05, 'bandpass', 1400, 900, 1.4, 0.045);
    }

    function playBuildingGrow(level = 1) {
      if (!canPlay('bldGrow', 320)) return;
      if (level <= 1) {
        // Surgimento discreto de construção (madeira/alvenaria suave)
        playNoiseBurst(0.07, 'bandpass', 720, 360, 1.2, 0.055, true);
        playTone(330, 392, 0.09, 'triangle', 0.065);
      } else {
        // Evolução Nível 2 / 3 (acorde curto ascendente satisfatório)
        const root = level >= 3 ? 523.25 : 440;
        playTone(root, root, 0.12, 'sine', 0.065, null, 0);
        playTone(root * 1.25, root * 1.25, 0.14, 'sine', 0.06, null, 0.06);
        if (level >= 3) {
          playTone(root * 1.5, root * 1.5, 0.18, 'sine', 0.055, null, 0.12);
        }
      }
    }

    function playPlaceFacility(category, defId) {
      if (!canPlay('facility', 120)) return;
      const id = String(defId || '');
      if (id.includes('water') || id.includes('pump')) {
        // Hidráulico / bolha d'água
        playTone(260, 520, 0.14, 'sine', 0.14);
        playTone(380, 660, 0.11, 'sine', 0.1, null, 0.07);
        playNoiseBurst(0.14, 'bandpass', 1100, 600, 1.6, 0.09);
      } else if (category === 'utilities') {
        // Energia (Eólica / Solar / Termelétrica / Geotérmica / Subestação)
        playTone(110, 220, 0.18, 'sawtooth', 0.075);
        playTone(440, 660, 0.14, 'sine', 0.1, null, 0.04);
      } else if (id.includes('park')) {
        // Parque urbano (folhas + acorde natural)
        playNoiseBurst(0.18, 'bandpass', 1800, 1100, 1.1, 0.09, true);
        playTone(440, 554, 0.14, 'sine', 0.085);
      } else if (id.includes('police')) {
        // Delegacia (tom duplo firme discreto)
        playTone(580, 580, 0.08, 'triangle', 0.1);
        playTone(740, 740, 0.11, 'triangle', 0.095, null, 0.08);
      } else {
        // Clínica e outros serviços (sino limpo e reconfortante)
        playTone(523.25, 523.25, 0.15, 'sine', 0.11);
        playTone(659.25, 659.25, 0.2, 'sine', 0.09, null, 0.07);
      }
    }

    function playTerraform(toolId, hitWater = false) {
      if (!canPlay('terraform', 115)) return;
      const lowFreq = toolId === 'land-raise' ? 230 : toolId === 'land-lower' ? 160 : 200;
      playNoiseBurst(0.13, 'lowpass', lowFreq * 1.9, lowFreq * 0.85, 0.9, 0.15, true);
      if (hitWater) {
        playTone(320, 480, 0.09, 'sine', 0.06, null, 0.02);
      }
    }

    function playPlantTree() {
      if (!canPlay('plantTree', 90)) return;
      playNoiseBurst(0.11, 'bandpass', 2100, 1200, 1.2, 0.085, true);
      playTone(340 + Math.random() * 60, 440, 0.06, 'sine', 0.055);
    }

    function playPlantRock() {
      if (!canPlay('plantRock', 90)) return;
      playNoiseBurst(0.08, 'bandpass', 650, 260, 1.5, 0.13);
      playTone(170, 105, 0.07, 'triangle', 0.1);
    }

    function playDemolish(isArea = false) {
      if (!canPlay('demolish', 100)) return;
      if (isArea) {
        playNoiseBurst(0.32, 'lowpass', 680, 110, 0.8, 0.3, true);
        playTone(115, 42, 0.28, 'sawtooth', 0.18);
      } else {
        playNoiseBurst(0.2, 'lowpass', 780, 150, 1.0, 0.23, true);
        playTone(150, 58, 0.16, 'triangle', 0.16);
      }
    }

    function playRemoveProp() {
      if (!canPlay('remProp', 85)) return;
      playNoiseBurst(0.1, 'bandpass', 950, 380, 1.3, 0.11);
      playTone(230, 130, 0.08, 'triangle', 0.09);
    }

    function playCameraShutter() {
      if (!canPlay('shutter', 200)) return;
      playNoiseBurst(0.035, 'highpass', 1800, 900, 1.2, 0.2);
      playNoiseBurst(0.045, 'bandpass', 2400, 1200, 1.5, 0.16, false, 0.055);
    }

    function playSaveSuccess() {
      if (!canPlay('save', 200)) return;
      playTone(523.25, 523.25, 0.11, 'sine', 0.11, null, 0);
      playTone(659.25, 659.25, 0.13, 'sine', 0.11, null, 0.075);
      playTone(783.99, 783.99, 0.22, 'sine', 0.1, null, 0.15);
    }

    function playLoadComplete() {
      if (!canPlay('load', 250)) return;
      playTone(392.0, 392.0, 0.12, 'sine', 0.1, null, 0);
      playTone(523.25, 523.25, 0.2, 'sine', 0.11, null, 0.09);
    }

    /* ----------------------------------------------------------------------
       3. Áudio do Modo Pilotar (3 Marchas + Sons Específicos por Veículo)
       ---------------------------------------------------------------------- */
    function playCarStart(vehicleType = 'sedan') {
      ensureContext();
      setupDriveGraph();
      if (vehicleType === 'offroad') {
        // Motor V6/diesel grave ligando
        playTone(52, 118, 0.28, 'sawtooth', 0.14, driveBus);
        playTone(105, 78, 0.20, 'triangle', 0.11, driveBus, 0.18);
      } else if (vehicleType === 'sport') {
        // Ignição esportiva com ronco agudo rápido
        playTone(110, 280, 0.22, 'sawtooth', 0.12, driveBus);
        playTone(260, 145, 0.20, 'sawtooth', 0.10, driveBus, 0.16);
      } else if (vehicleType === 'plane') {
        // Hélice ganhando rotação + fluxo de ar
        playTone(46, 132, 0.36, 'sawtooth', 0.11, driveBus);
        playNoiseBurst(0.28, 'bandpass', 520, 960, 1.4, 0.08, false);
      } else if (vehicleType === 'boat') {
        // Motor de popa ligando + borbulho na água
        playTone(58, 108, 0.24, 'triangle', 0.12, driveBus);
        playNoiseBurst(0.22, 'bandpass', 780, 420, 1.2, 0.11, false);
      } else {
        playTone(75, 165, 0.22, 'sawtooth', 0.11, driveBus);
        playTone(150, 110, 0.16, 'triangle', 0.09, driveBus, 0.16);
      }
    }

    function playCarHorn(vehicleType = 'sedan') {
      if (!canPlay('horn', 260)) return;
      if (vehicleType === 'boat') {
        // Buzina marítima grave (foghorn)
        playTone(185, 182, 0.42, 'sawtooth', 0.12, driveBus);
        playTone(233, 230, 0.42, 'triangle', 0.10, driveBus);
      } else if (vehicleType === 'offroad') {
        // Buzina encorpada 4x4
        playTone(310, 310, 0.28, 'sawtooth', 0.11, driveBus);
        playTone(390, 390, 0.28, 'sawtooth', 0.10, driveBus);
      } else if (vehicleType === 'sport') {
        // Buzina esportiva mais aguda
        playTone(510, 510, 0.20, 'sawtooth', 0.10, driveBus);
        playTone(640, 640, 0.20, 'sawtooth', 0.09, driveBus);
      } else if (vehicleType === 'plane') {
        // Sinal sonoro de cabine (double chime)
        playTone(880, 880, 0.10, 'sine', 0.09, driveBus);
        playTone(1174, 1174, 0.14, 'sine', 0.09, driveBus, 0.11);
      } else {
        playTone(415, 415, 0.24, 'sawtooth', 0.1, driveBus);
        playTone(523, 523, 0.24, 'sawtooth', 0.09, driveBus);
      }
    }

    function playCarBump() {
      if (!canPlay('carBump', 220)) return;
      playNoiseBurst(0.14, 'lowpass', 340, 85, 1.0, 0.22, true);
      playTone(105, 44, 0.14, 'triangle', 0.2);
    }

    // Câmbio de 3 marchas (Sedan / Off-Road) e 4 marchas (Esportivo até 300 km/h)
    const CAR_GEARS_3 = [
      { min: 0.00, max: 0.40, up: 0.37, down: -1.0 },
      { min: 0.22, max: 0.75, up: 0.71, down: 0.27 },
      { min: 0.52, max: 1.25, up: 9.99, down: 0.59 }
    ];
    const CAR_GEARS_4 = [
      { min: 0.00, max: 0.30, up: 0.28, down: -1.0 },
      { min: 0.16, max: 0.56, up: 0.53, down: 0.20 },
      { min: 0.38, max: 0.84, up: 0.80, down: 0.44 },
      { min: 0.64, max: 1.20, up: 9.99, down: 0.70 }
    ];
    let currentGear = 0; // 0..2 (1ª, 2ª, 3ª marcha)
    let lastVehicleType = 'sedan';
    let lastGearChangeTime = 0;
    let shiftCutUntil = 0;
    let shiftDir = 0;

    function playGearShift(isUpshift, isTurbo, vehicleType) {
      if (!ctx || !driveBus || muted) return;
      if (isUpshift) {
        if (vehicleType === 'sport') {
          // Estouro esportivo seco + sopro turbo na troca
          playNoiseBurst(0.075, 'bandpass', 1800, 720, 1.8, 0.085, false);
          playTone(168, 84, 0.06, 'sawtooth', 0.075, driveBus);
        } else if (vehicleType === 'offroad') {
          // Engate mecânico mais grave e pesado
          playTone(105, 48, 0.08, 'triangle', 0.10, driveBus);
        } else {
          playTone(135, 62, 0.065, 'triangle', 0.085, driveBus);
          if (isTurbo) {
            playNoiseBurst(0.085, 'bandpass', 2400, 1200, 2.2, 0.055, false);
          }
        }
      } else {
        const base = vehicleType === 'sport' ? 128 : vehicleType === 'offroad' ? 76 : 95;
        playTone(base, base * 1.45, 0.075, 'sawtooth', 0.06, driveBus);
      }
    }

    function updateDriveAudio(active, tel) {
      if (!ctx) return;
      if (active && !driveNodesActive) {
        setupDriveGraph();
      }
      if (!driveNodesActive || !engineGain || !tireGain) return;

      const now = ctx.currentTime;
      if (!active || !tel) {
        currentGear = 0;
        shiftCutUntil = 0;
        shiftDir = 0;
        engineGain.gain.setTargetAtTime(0.0, now, 0.08);
        tireGain.gain.setTargetAtTime(0.0, now, 0.06);
        return;
      }

      const vType = tel.vehicleType || 'sedan';
      if (vType !== lastVehicleType) {
        lastVehicleType = vType;
        currentGear = 0;
        shiftCutUntil = 0;
        shiftDir = 0;
      }

      const speedKmh = Math.abs(tel.speedKmh || 0);
      const maxKmh = Math.max(60, tel.maxKmh || 100);
      const speedRatio = Math.min(1.4, speedKmh / maxKmh);
      const isTurbo = Boolean(tel.turbo);
      const isAccel = Boolean(tel.accelerating);

      // --- 1. AVIÃO (hélice contínua + vento aerodinâmico, sem marchas) ---
      if (vType === 'plane') {
        const airNorm = Math.min(1.15, speedKmh / 195);
        const propFreq = 50 + airNorm * 78 + (isAccel ? 8 : 0) + (isTurbo ? 7 : 0);
        engineOsc1.frequency.setTargetAtTime(propFreq, now, 0.08);
        engineOsc2.frequency.setTargetAtTime(propFreq * 1.5, now, 0.08);
        engineFilter.frequency.setTargetAtTime(240 + airNorm * 620, now, 0.08);
        engineGain.gain.setTargetAtTime(0.085 + airNorm * 0.095, now, 0.08);

        // Fluxo de vento proporcional à velocidade no ar
        tireFilter.frequency.setTargetAtTime(420 + airNorm * 580, now, 0.08);
        tireGain.gain.setTargetAtTime(airNorm * 0.075, now, 0.08);
        return;
      }

      // --- 2. BARCO (motor de popa grave + rastro/espuma na água, sem marchas) ---
      if (vType === 'boat') {
        const waterNorm = Math.min(1.2, speedKmh / 115);
        const boatFreq = 38 + waterNorm * 72 * (isTurbo ? 1.12 : 1.0) + (isAccel ? 5 : 0);
        engineOsc1.frequency.setTargetAtTime(boatFreq, now, 0.07);
        engineOsc2.frequency.setTargetAtTime(boatFreq * 2.0, now, 0.07);
        engineFilter.frequency.setTargetAtTime(160 + waterNorm * 480, now, 0.07);
        engineGain.gain.setTargetAtTime(0.08 + waterNorm * 0.11 + (isTurbo ? 0.025 : 0), now, 0.07);

        // Som de água cortando o casco + espuma atrás da popa
        tireFilter.frequency.setTargetAtTime(680 + waterNorm * 680, now, 0.07);
        tireGain.gain.setTargetAtTime(waterNorm * 0.105, now, 0.06);
        return;
      }

      // --- 3. VEÍCULOS TERRESTRES (Sedan/Off-Road: 3 marchas | Esportivo: 4 marchas) ---
      const gearTable = tel.gears === 4 || vType === 'sport' ? CAR_GEARS_4 : CAR_GEARS_3;
      if (currentGear >= gearTable.length) currentGear = gearTable.length - 1;
      const isReverse = Boolean(tel.reverse);
      let rpmNorm = 0.08;
      if (isReverse) {
        currentGear = 0;
        rpmNorm = Math.min(1.0, 0.14 + (speedKmh / 38) * 0.82);
      } else {
        const stretch = isTurbo ? 1.12 : 1.0;
        const canShift = now - lastGearChangeTime > 0.30;
        if (canShift) {
          if (
            currentGear < gearTable.length - 1 &&
            speedRatio >= gearTable[currentGear].up * stretch &&
            isAccel
          ) {
            currentGear += 1;
            lastGearChangeTime = now;
            shiftCutUntil = now + (vType === 'sport' ? 0.105 : 0.135);
            shiftDir = 1;
            playGearShift(true, isTurbo, vType);
          } else if (currentGear > 0 && speedRatio <= gearTable[currentGear].down) {
            currentGear -= 1;
            lastGearChangeTime = now;
            shiftCutUntil = now + 0.09;
            shiftDir = -1;
            playGearShift(false, false, vType);
          }
        }
        if (speedKmh < 2.0) currentGear = 0;

        const g = gearTable[currentGear];
        const span = Math.max(0.18, g.max * stretch - g.min);
        const gearProgress = Math.max(0, Math.min(1.08, (speedRatio - g.min) / span));
        const baseIdle = currentGear === 0 ? 0.08 : 0.25;
        rpmNorm = baseIdle + gearProgress * (0.98 - baseIdle);
      }

      const inShiftCut = now < shiftCutUntil;
      if (inShiftCut && shiftDir === -1) {
        rpmNorm = Math.min(1.08, rpmNorm + 0.14);
      }

      // Timbre específico de cada carro terrestre
      let baseHz = 42;
      let spanHz = 112;
      let harmRatio = 2.01;
      let filterBase = 165;
      let filterSpan = 740;
      if (vType === 'offroad') {
        baseHz = 33;
        spanHz = 84;
        harmRatio = 1.5;
        filterBase = 135;
        filterSpan = 520;
      } else if (vType === 'sport') {
        baseHz = 56;
        spanHz = 158;
        harmRatio = 2.48;
        filterBase = 230;
        filterSpan = 1020;
      }

      const turboMul = isTurbo ? 1.1 : 1.0;
      const throttleMul = isAccel ? 1.05 : 0.94;
      const rpmFreq = (baseHz + rpmNorm * spanHz) * turboMul * throttleMul;
      const freqTau = inShiftCut ? 0.045 : 0.06;

      engineOsc1.frequency.setTargetAtTime(rpmFreq, now, freqTau);
      engineOsc2.frequency.setTargetAtTime(rpmFreq * (isReverse ? 2.65 : harmRatio), now, freqTau);

      const cutGainMul = inShiftCut && shiftDir === 1 ? 0.50 : 1.0;
      const cutFilterMul = inShiftCut && shiftDir === 1 ? 0.66 : 1.0;
      const filterTarget = (filterBase + rpmNorm * filterSpan * (isAccel ? 1.16 : 0.8)) * turboMul * cutFilterMul;
      const gainTarget = (0.075 + rpmNorm * 0.125 + (isAccel ? 0.025 : 0) + (isTurbo ? 0.03 : 0)) * cutGainMul;

      engineFilter.frequency.setTargetAtTime(filterTarget, now, inShiftCut ? 0.035 : 0.065);
      engineGain.gain.setTargetAtTime(gainTarget, now, inShiftCut ? 0.03 : 0.06);

      // Pneus: chiado no drift ou ruído de cascalho/terra no off-road
      if (tel.drifting) {
        const screech = Math.min(1, speedKmh / 45);
        tireFilter.frequency.setTargetAtTime(1550 + screech * 550, now, 0.05);
        tireGain.gain.setTargetAtTime(screech * 0.11, now, 0.04);
      } else if (!tel.onRoad && speedKmh > 6) {
        const dirtNorm = Math.min(1, speedKmh / 85);
        tireFilter.frequency.setTargetAtTime(520 + dirtNorm * 320, now, 0.07);
        tireGain.gain.setTargetAtTime(dirtNorm * (vType === 'offroad' ? 0.065 : 0.045), now, 0.06);
      } else {
        tireGain.gain.setTargetAtTime(0.0, now, 0.05);
      }
    }

    function isMuted() {
      return muted;
    }

    function setMuted(val) {
      muted = Boolean(val);
      try {
        localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
      } catch (_) {}
      applyMasterVolume();
      if (!muted) ensureContext();
      return muted;
    }

    function toggleMute() {
      return setMuted(!muted);
    }

    return {
      unlock: ensureContext,
      isMuted,
      setMuted,
      toggleMute,
      updateAmbience,
      updateDriveAudio,
      playUiClick,
      playTabOpen,
      playSpeedChange,
      playError,
      playSnap,
      playBuildRoad,
      playPaintZone,
      playBuildingGrow,
      playPlaceFacility,
      playTerraform,
      playPlantTree,
      playPlantRock,
      playDemolish,
      playRemoveProp,
      playCameraShutter,
      playSaveSuccess,
      playLoadComplete,
      playCarStart,
      playCarHorn,
      playCarBump
    };
  }

  window.MiniSkylines.Audio = {
    createAudioEngine
  };
})();
