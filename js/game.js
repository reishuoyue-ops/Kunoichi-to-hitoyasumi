(() => {
  const $ = id => document.getElementById(id);
  const panel = $('game');
  const c = $('battle');
  const screenContext = c.getContext('2d');
  let ctx = screenContext;
  const perspective = window.BattlePerspective;
  const worldCanvas = document.createElement('canvas');
  worldCanvas.width = 480;
  worldCanvas.height = 720 + perspective.worldPadding;
  const worldContext = worldCanvas.getContext('2d');
  worldContext.translate(0, perspective.worldPadding);
  const g = new DefenseGame();
  let active = false;
  let last = 0;
  let keys = {};
  const rearDisplaySize = 122 * 1.2;
  const rearFeetY = 717;
  let rear = null;
  let ended = false;
  let runId = 0;
  let introTimer = null;
  let rearVersion = 0;
  let battleBackground = null;
  const sceneryCanvas = $('battle-scenery');
  const sceneryContext = sceneryCanvas.getContext('2d');
  let sceneryKey = '';
  let lastDivineTotal = -1;
  window.gameAssets.background.then(im => battleBackground = im).catch(console.error);
  window.addEventListener('assetsready', () => {
    window.gameAssets.background.then(im => battleBackground = im).catch(console.error);
  });

  function renderRecords() {
    for (const key of ['red', 'blue', 'green', 'yuzu', 'fuma', 'hiyori']) {
      const record = window.gameRecords.get(key);
      $('record-' + key + '-score').textContent = record.score.toLocaleString();
      $('record-' + key + '-bosses').textContent = record.bosses.toLocaleString();
    }
  }

  function recordVisibleArt(role, id) {
    const character = id === 'intro' ? window.selectedCharacter : g.character;
    requestAnimationFrame(() => {
      const scene = $(id);
      const im = scene.querySelector('img');
      const record = () => {
        if (!panel.hidden && !scene.hidden && !document.hidden && im.complete && im.naturalWidth > 0 &&
            im.getAttribute('src') === window.characters[character][role]) {
          window.characterGuide?.recordShown(character, role);
        }
      };
      if (im.complete) record();
      else im.addEventListener('load', record, { once: true });
    });
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !panel.hidden) {
      for (const [role, id] of [['start', 'intro'], ['gameover', 'result'], ['bom', 'bomCutin']]) {
        if (!$(id).hidden) recordVisibleArt(role, id);
      }
    }
  });
  function saveRecord() {
    window.gameRecords.record(g.character, g.score, g.bosses);
    renderRecords();
  }
  renderRecords();
  window.addEventListener('pagehide', saveRecord);

  function applyCharacter() {
    const key = window.selectedCharacter;
    const assets = window.characters[key];
    const version = ++rearVersion;
    rear = null;
    for (const [selector, url] of [
        ['#intro img', assets.start],
        ['#result img', assets.gameover],
        ['#bomCutin img', assets.bom]
      ]) {
      document.querySelector(selector).src = url;
    }
    window.upgradeMenu.setCharacter(key, assets);
    rear = window.gameAssets.rears.get(key) || null;
    if (!rear) {
      window.gameAssets.ready.then(() => {
        if (version === rearVersion) {
          rear = window.gameAssets.rears.get(key);
        }
      }).catch(() => {});
    }
  }
  applyCharacter();
  window.addEventListener('characterchange', applyCharacter);
  const field = document.querySelector('.playfield');

  function fitBattle() {
    const {
      width,
      height
    } = field.getBoundingClientRect();
    if (!width || !height) {
      return;
    }
    const w = Math.min(width, height * 2 / 3);
    panel.style.setProperty('--battle-width', w + 'px');
    c.style.width = w + 'px';
    c.style.height = w * 1.5 + 'px';
  }
  new ResizeObserver(fitBattle).observe(field);

  function start() {
    clearFumaControl();
    $('pauseHelp').hidden = true;
    window.gameBgm?.setMode('battle');
    $('intro').hidden = true;
    $('upgrade').hidden = true;
    const id = ++runId;
    keys = {};
    g.reset(window.selectedCharacter);
    ended = false;
    active = true;
    panel.hidden = false;
    $('result').hidden = true;
    updatePauseButton();
    syncBattleAnnouncement();
    $('pause').disabled = false;
    last = performance.now();
    c.focus();
    requestAnimationFrame(now => loop(now, id));
  }

  function cancelIntro() {
    if (introTimer !== null) {
      clearTimeout(introTimer);
      introTimer = null;
    }
  }
  // Decode once; each departure gets a fresh source, avoiding media-element seek/play races.
  const VoiceContext = window.AudioContext || window.webkitAudioContext;
  let voiceContext;
  if (VoiceContext) {
    voiceContext = new VoiceContext();
  } else {
    voiceContext = null;
  }
  const voiceUrls = {
    red: 'sound/red-departure.wav',
    blue: 'sound/blue-departure.mp3',
    green: 'sound/green-departure.mp3',
    yuzu: 'sound/yuzu-departure.mp3',
    fuma: 'sound/fuma-departure.mp3',
    hiyori: 'sound/hiyori-departure.mp3'
  };
  async function decodeSound(url) {
    const response = await fetch(url);
    if (!response.ok) throw Error('Audio HTTP ' + response.status);
    return voiceContext.decodeAudioData(await response.arrayBuffer());
  }

  const departureVoices = Object.fromEntries(Object.entries(voiceUrls).map(([key, url]) => [key, voiceContext ? decodeSound(url).then(buffer => ({
    buffer
  }), error => ({
    error
  })) : Promise.resolve({
    error: Error('Web Audio unavailable')
  })]));
  let departureSource = null;
  let departureRequest = 0;

  function stopDepartureVoice() {
    departureRequest++;
    if (departureSource) {
      departureSource.stop();
      departureSource.disconnect();
      departureSource = null;
    }
  }

  function playDepartureVoice() {
    stopDepartureVoice();
    const request = departureRequest;
    const key = window.selectedCharacter;
    if (!voiceContext || !departureVoices[key]) {
      return;
    }
    const resumed = voiceContext.resume();
    Promise.all([resumed, departureVoices[key]]).then(([, decoded]) => {
      if (request !== departureRequest) {
        return;
      }
      if (decoded.error) {
        throw decoded.error;
      }
      const source = voiceContext.createBufferSource();
      source.buffer = decoded.buffer;
      source.connect(voiceContext.destination);
      departureSource = source;
      source.onended = () => {
        source.disconnect();
        if (departureSource === source) {
          departureSource = null;
        }
      };
      source.start();
    }).catch(error => console.warn('出発ボイスを再生できなかった', error));
  }

  const chargeSounds = [
    'sound/hiyori-charge-aura.mp3',
    'sound/hiyori-charge-one.mp3',
    'sound/hiyori-charge-two.mp3'
  ];
  const chargeBuffers = new Map();
  let auraSource = null;
  let chargeCueSource = null;
  let chargeCueStage = 0;
  const chargeFlashDuration = .22;
  let chargeFlashUntil = 0;

  function prepareChargeSounds() {
    if (!voiceContext || window.selectedCharacter !== 'hiyori') return;
    for (const [index, url] of chargeSounds.entries()) {
      if (chargeBuffers.has(index)) continue;
      chargeBuffers.set(index, null);
      decodeSound(url).then(buffer => chargeBuffers.set(index, buffer), error => {
        chargeBuffers.delete(index);
        console.warn('チャージ効果音を読み込めなかった', error);
      });
    }
  }

  function playChargeSound(index, loop = false) {
    const buffer = chargeBuffers.get(index);
    if (!buffer || voiceContext.state !== 'running') return null;

    const source = voiceContext.createBufferSource();
    const gain = voiceContext.createGain();
    source.buffer = buffer;
    source.loop = loop;
    gain.gain.value = loop ? .55 : 1;
    source.connect(gain);
    gain.connect(voiceContext.destination);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      if (auraSource === source) auraSource = null;
      if (chargeCueSource === source) chargeCueSource = null;
    };
    source.start();
    return source;
  }

  function isHiyoriCharging() {
    return g.character === 'hiyori' && g.hiyoriMode === 'charge' && g.hiyoriHeld &&
      g.shot <= 1e-9 && g.time + 1e-9 >= g.hiyoriResumeAt;
  }

  function syncChargeFeedback() {
    const charging = active && !g.paused && !g.over && !g.upgradePending && g.cutIn <= 0 && isHiyoriCharging();
    const stage = charging ? Math.floor(g.hiyoriCharge + 1e-9) : 0;
    const needsAura = charging && stage < g.count - 1;
    if (needsAura) {
      if (!auraSource) auraSource = playChargeSound(0, true);
    } else if (auraSource) {
      auraSource.stop();
      auraSource = null;
    }
    if (stage > chargeCueStage) {
      chargeFlashUntil = g.time + chargeFlashDuration;
      chargeCueSource?.stop();
      chargeCueSource = playChargeSound(stage);
    }
    if (!charging) chargeFlashUntil = 0;
    chargeCueStage = stage;
  }

  function showIntro() {
    if (!window.gameAssets.isReady) return;
    clearFumaControl();
    $('pauseHelp').hidden = true;
    window.gameBgm?.unlock();
    window.gameBgm?.setMode('idle', .2);
    playDepartureVoice();
    prepareChargeSounds();
    applyCharacter();
    $('bomCutin').hidden = true;
    $('upgrade').hidden = true;
    cancelIntro();
    active = false;
    syncBattleAnnouncement();
    const id = ++runId;
    keys = {};
    panel.hidden = false;
    $('result').hidden = true;
    $('intro').hidden = false;
    recordVisibleArt('start', 'intro');
    $('pause').disabled = true;
    $('intro').focus();
    introTimer = setTimeout(() => {
      introTimer = null;
      if (id !== runId || panel.hidden) {
        return;
      }
      start();
    }, 1000);
  }

  function updatePauseButton() {
    const button = $('pause');
    const label = g.paused ? '再開' : '一時停止';
    button.dataset.paused = String(g.paused);
    button.setAttribute('aria-label', label);
    button.title = label;
    syncPauseHelp();
  }

  function syncPauseHelp() {
    const help = $('pauseHelp');
    const visible = active && g.paused && !g.over && !g.upgradePending;
    if (help.hidden === !visible) return;
    help.hidden = !visible;
    $('pause').setAttribute('aria-expanded', String(visible));
    c.tabIndex = visible ? -1 : 0;
    if (!visible) return;

    soundMenu.open = false;
    window.battlePauseGuide.render(g, window.characters[g.character].name);
    help.querySelector('.pause-help-card').scrollTop = 0;
    $('resume-battle').focus({ preventScroll: true });
  }

  const soundMenu = $('battle-sound');
  document.addEventListener('pointerdown', event => {
    if (soundMenu.open && !soundMenu.contains(event.target)) soundMenu.open = false;
  });
  soundMenu.addEventListener('focusout', event => {
    if (event.relatedTarget && !soundMenu.contains(event.relatedTarget)) soundMenu.open = false;
  });

  function home() {
    soundMenu.open = false;
    clearFumaControl();
    saveRecord();
    window.gameBgm?.setMode('idle');
    stopDepartureVoice();
    $('bomCutin').hidden = true;
    $('upgrade').hidden = true;
    cancelIntro();
    active = false;
    ++runId;
    keys = {};
    syncPauseHelp();
    panel.hidden = true;
    $('intro').hidden = true;
    $('result').hidden = true;
    $('start').focus();
  }
  $('start').onclick = showIntro;
  $('retry').onclick = showIntro;
  $('home').onclick = home;
  $('resultHome').onclick = home;
  function togglePause() {
    if (!active || g.over || g.upgradePending) {
      return;
    }
    clearFumaControl();
    keys = {};
    g.paused = !g.paused;
    updatePauseButton();
    if (!g.paused) {
      last = performance.now();
      c.focus();
    }
  }
  $('pause').onclick = togglePause;
  $('resume-battle').onclick = togglePause;
  for (const kind of ['pierce', 'count', 'power', 'rate', 'charge', 'burst']) {
    $('up-' + kind).onclick = () => {
      if (g.chooseUpgrade(kind)) {
        clearFumaControl();
        keys = {};
        $('upgrade').hidden = true;
        last = performance.now();
        c.focus();
      }
    };
  }
  $('bomb').onclick = () => {
    if (active && g.useBomb()) {
      clearFumaControl();
      keys = {};
      $('bomCutin').hidden = false;
      recordVisibleArt('bom', 'bomCutin');
    }
  };
  $('heal').onclick = () => {
    if (active && g.heal()) {
      c.focus();
    }
  };

  function move(e) {
    if (!active || g.paused || g.upgradePending) {
      return;
    }
    const r = c.getBoundingClientRect();
    const screenX = (e.clientX - r.left) * 480 / r.width;
    // Player remains on the unchanged foreground plane; touches at any height
    // control that plane rather than the world depth beneath the finger.
    g.target = Math.max(35, Math.min(445, perspective.unproject(screenX, 620).x));
  }
  let heldPointer = null;

  function canControlFuma() {
    return active && (g.character === 'fuma' || (g.character === 'hiyori' && g.hiyoriMode === 'charge')) && !g.over && !g.paused && !g.upgradePending && g.cutIn <= 0;
  }

  function syncFumaHold() {
    const held = heldPointer !== null || !!keys[' '];
    g.setFumaHeld(held);
    g.setHiyoriHeld(held);
    if (g.hiyoriHeld && voiceContext && voiceContext.state !== 'running') {
      voiceContext.resume().catch(error => console.warn('チャージ効果音を再生できなかった', error));
    }
    syncChargeFeedback();
  }

  function clearFumaControl() {
    const pointer = heldPointer;
    heldPointer = null;
    keys[' '] = false;
    g.cancelFumaInput();
    g.cancelHiyoriInput();
    syncChargeFeedback();
    chargeCueSource?.stop();
    chargeCueSource = null;
    if (pointer !== null && c.hasPointerCapture?.(pointer)) c.releasePointerCapture(pointer);
  }

  c.addEventListener('pointerdown', e => {
    if (!active || g.over || g.paused || g.upgradePending || g.cutIn > 0) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (heldPointer !== null) return;
    c.setPointerCapture(e.pointerId);
    move(e);
    if (canControlFuma()) {
      heldPointer = e.pointerId;
      syncFumaHold();
    }
  });
  c.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse' || e.buttons || heldPointer === e.pointerId) move(e);
  });
  c.addEventListener('pointerup', e => {
    if (heldPointer !== e.pointerId) return;
    heldPointer = null;
    syncFumaHold();
    if (c.hasPointerCapture?.(e.pointerId)) c.releasePointerCapture(e.pointerId);
  });
  c.addEventListener('pointercancel', e => {
    if (heldPointer === e.pointerId) clearFumaControl();
  });
  c.addEventListener('lostpointercapture', e => {
    if (heldPointer === e.pointerId) clearFumaControl();
  });
  window.addEventListener('keydown', e => {
    if (soundMenu.open && e.key === 'Escape') {
      soundMenu.open = false;
      soundMenu.querySelector('summary').focus();
      e.preventDefault();
      return;
    }
    if (!active || e.target?.closest?.('#battle-sound')) return;
    if (g.upgradePending) {
      if (e.key === 'Tab') {
        const buttons = Array.from($('upgrade').querySelectorAll('button:enabled')).filter(b => b.getClientRects().length);
        const first = buttons[0], last = buttons[buttons.length - 1];
        if (e.shiftKey && e.target === first) { e.preventDefault(); last.focus(); }
        if (!e.shiftKey && e.target === last) { e.preventDefault(); first.focus(); }
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      togglePause();
      return;
    }
    if (g.paused || e.key === ' ' && e.target?.closest?.('button, summary')) return;
    if (['ArrowLeft', 'ArrowRight', 'a', 'd', ' '].includes(e.key)) {
      e.preventDefault();
      if (e.key === ' ' && ['fuma', 'hiyori'].includes(g.character) && !canControlFuma()) return;
      keys[e.key] = true;
      if (e.key === ' ') syncFumaHold();
    }
  });
  window.addEventListener('keyup', e => {
    keys[e.key] = false;
    if (e.key === ' ') syncFumaHold();
  });
  window.addEventListener('blur', () => {
    clearFumaControl();
    keys = {};
    if (active && !g.over && !g.upgradePending) {
      g.paused = true;
      updatePauseButton();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && active && !g.over && !g.upgradePending) {
      clearFumaControl();
      keys = {};
      g.paused = true;
      updatePauseButton();
    }
  });

  function star(x, y, size, rotation, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      let r;
      if (i % 2) {
        r = size * .28;
      } else {
        r = size;
      }
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#fff8eb';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 2, 0, 7);
    ctx.fillStyle = '#44334c';
    ctx.fill();
    ctx.restore();
  }

  function fumaView(x, y, radius) {
    const point = perspective.project(x, y);
    const size = radius * perspective.depthScale(y);
    const wallDistance = Math.abs(y - perspective.line);
    const rise = Math.max(0, 1 - wallDistance / (y < perspective.line ? 115 : 45));
    const lift = 28 * rise * rise * (3 - 2 * rise);
    return { x: point.x, y: Math.min(point.y - lift, 710 - size), groundY: point.y, size, rise };
  }

  function drawFuma(b) {
    const { x, y, groundY, size, rise } = fumaView(b.x, b.y, b.radius);
    ctx.save();
    if (rise > 0) {
      ctx.fillStyle = 'rgba(16,13,26,' + .23 * rise + ')';
      ctx.beginPath();
      ctx.ellipse(x, groundY + 4, size * .42, size * .10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowColor = '#bcecff';
    ctx.shadowBlur = 8;
    const rotation = b.phase === 'flight' ? g.time * 12 : 0;
    star(x, y, size, rotation, '#454751');
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#eaf3ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, size * .22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawSweep(b) {
    const endAngle = Math.PI * b.age / .50;
    const fromAngle = Math.max(0, endAngle - Math.PI * .14 / .50);
    const steps = 8;
    const first = g.fumaSweepPoint(fromAngle, b.radius, b.sweepStartSide);
    let from = fumaView(first.x, first.y, b.radius);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = 5;
    for (let i = 0; i < steps; i++) {
      const angle = fromAngle + (endAngle - fromAngle) * (i + 1) / steps;
      const point = g.fumaSweepPoint(angle, b.radius, b.sweepStartSide);
      const to = fumaView(point.x, point.y, b.radius);
      const edgeFade = Math.min(1, (Math.min(to.x, 480 - to.x) - to.size) / 32);
      ctx.strokeStyle = 'rgba(184,224,255,' + .48 * (i + 1) / steps * edgeFade + ')';
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
      from = to;
    }
    ctx.restore();
    drawFuma(b);
  }

  function flightOpacity(b) {
    return Math.max(0, Math.min(1, (b.y + 20) / (-b.vy * .20)));
  }

  function kunai(b) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(Math.atan2(b.vx, -b.vy));
    const explosive = b.weapon === 'explosive';
    if (explosive) {
      const opacity = ctx.globalAlpha;
      for (let i = 0; i < 7; i++) {
        const phase = (g.time * 5 + i / 7) % 1;
        const x = Math.sin(i * 2.4 + g.time * 8) * phase * 11;
        const y = 16 + phase * 30;
        ctx.globalAlpha = opacity * (1 - phase);
        ctx.fillStyle = i % 2 ? '#ff9e32' : '#ffe58a';
        ctx.fillRect(x - 1.5, y, 3, 3 + phase * 3);
      }
      ctx.globalAlpha = opacity;
    }
    ctx.fillStyle = explosive ? '#15151b' : '#c8e8ff';
    ctx.strokeStyle = explosive ? '#68626b' : '#324e7d';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(5, -2);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = explosive ? '#242129' : '#345787';
    ctx.fillRect(-2, 3, 4, 8);
    ctx.beginPath();
    ctx.arc(0, 13, 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function shockwave(b) {
    ctx.save();
    ctx.translate(b.x, b.y);
    const followUp = b.weapon === 'iai' && b.stage === 0 && b.comboIndex > 0;
    // Visual shear keeps horizontal width and collision geometry unchanged.
    if (followUp) ctx.transform(1, b.comboIndex === 1 ? .4 : -.4, 0, 1, 0, 0);
    if (b.weapon === 'iai') {
      const glow = ctx.createLinearGradient(0, -19, 0, 7);
      glow.addColorStop(0, '#fffef0');
      glow.addColorStop(.45, followUp ? '#fffef5' : '#fff7a0');
      glow.addColorStop(1, followUp ? '#fff5d5' : '#ffd438');
      ctx.fillStyle = glow;
      ctx.strokeStyle = followUp ? '#fffdf0' : '#ffe65a';
      ctx.shadowColor = followUp ? '#fff4cb' : '#ffe044';
      ctx.shadowBlur = b.stage > 0 ? 20 : 12;
    } else {
      ctx.fillStyle = '#9fe5a8';
      ctx.strokeStyle = '#386d4a';
    }
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-b.halfWidth, 7);
    ctx.quadraticCurveTo(0, -19, b.halfWidth, 7);
    ctx.quadraticCurveTo(0, -5, -b.halfWidth, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  const enemyColors = {
    priest: '#e6e4cc',
    blocker: '#79529c',
    armored: '#535764',
    runner: '#9d4c49',
    weaver: '#48677c',
    diagonal: '#776040'
  };

  function drawMeter(x, y, width, height, fraction, fill, rim) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, height / 2);
    ctx.fillStyle = '#171a2c';
    ctx.fill();
    if (fraction > 0) {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = fill;
      ctx.fillRect(x + 1, y + 1, (width - 2) * fraction, height - 2);
      ctx.restore();
    }
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  function drawEnemyHealth(e, view) {
    const width = e.boss ? Math.max(20, 67 * view.scale) : Math.max(19, 31 * view.scale);
    const height = e.boss ? Math.max(5.5, 7 * view.scale) : Math.max(4.5, 5 * view.scale);
    const headHeight = e.boss ? 34 : e.type === 'priest' ? 22 : e.type === 'runner' ? 17 : 12;
    const x = view.x - width / 2;
    const y = view.y - headHeight * view.scale - height - 4;
    ctx.save();
    if (e.boss) ctx.globalAlpha = Math.min(1, view.scale / .25);
    drawMeter(x, y, width, height, e.hp / e.max,
      e.boss ? '#df6476' : '#d77b85',
      e.boss ? '#dbb378' : '#746777');
    ctx.restore();
  }

  function drawChargeMeter(headY, stage) {
    const stages = g.count - 1;
    const width = stages === 1 ? 64 : 38;
    const gap = 4;
    const height = 8;
    const totalWidth = stages * width + (stages - 1) * gap;
    const margin = totalWidth / 2 + 5;
    const x = Math.max(margin, Math.min(c.width - margin, g.player)) - totalWidth / 2;
    const y = headY - height - 6;
    const gold = ctx.createLinearGradient(0, y, 0, y + height);
    gold.addColorStop(0, '#fff2c4');
    gold.addColorStop(1, '#d9a654');
    const pulse = Math.max(0, (chargeFlashUntil - g.time) / chargeFlashDuration);

    for (let index = 0; index < stages; index++) {
      const fraction = Math.max(0, Math.min(1, g.hiyoriCharge - index));
      ctx.save();
      if (index === stage - 1 && pulse > 0) {
        ctx.shadowColor = 'rgba(255,218,135,' + pulse * .8 + ')';
        ctx.shadowBlur = 9 * pulse;
      }
      drawMeter(x + index * (width + gap), y, width, height, fraction, gold,
        index < stage ? '#f5d8a1' : '#9b7b59');
      ctx.restore();
    }
  }

  function enemy(e, view) {
    const flash = g.hitEnemies.has(e) ? 1 - (g.time - e.hitAt) / DefenseGame.hitFlashDuration : 0;
    const tint = color => {
      if (flash <= 0) return color;
      const rgb = Number.parseInt(color.slice(1), 16);
      const brighten = channel => Math.round(channel + (255 - channel) * .72 * flash);
      return 'rgb(' + brighten(rgb >> 16) + ',' + brighten(rgb >> 8 & 255) + ',' + brighten(rgb & 255) + ')';
    };
    ctx.save();
    ctx.translate(view.x, view.y);
    ctx.scale(view.scale, view.scale);
    if (e.hp <= 0) ctx.globalAlpha = flash;
    if (e.boss) ctx.scale(2, 2);
    ctx.fillStyle = tint(e.boss ? '#6e354b' : enemyColors[e.type] || '#38334c');
    ctx.fillRect(-14, -12, 28, 23);
    ctx.fillRect(-11, 8, 22, 13);
    ctx.fillRect(-18, 3, 8, 15);
    ctx.fillRect(10, 3, 8, 15);
    ctx.fillRect(-10, 19, 7, 8);
    ctx.fillRect(3, 19, 7, 8);
    ctx.fillStyle = tint(e.boss ? '#f6c875' : '#c6878a');
    ctx.fillRect(-11, -4, 22, 7);
    ctx.fillStyle = tint('#251d30');
    ctx.fillRect(-8, -3, 4, 3);
    ctx.fillRect(4, -3, 4, 3);
    if (e.type === 'blocker') {
      ctx.strokeStyle = tint('#e7d8fa');
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-12, 5);
      ctx.lineTo(12, 5);
      ctx.lineTo(9, 20);
      ctx.lineTo(0, 25);
      ctx.lineTo(-9, 20);
      ctx.closePath();
      ctx.stroke();
    }
    if (e.type === 'armored') {
      ctx.fillStyle = tint('#aeb9c5');
      ctx.fillRect(-18, 0, 7, 17);
      ctx.fillRect(11, 0, 7, 17);
      ctx.fillRect(-10, 9, 20, 13);
      ctx.fillStyle = tint('#687489');
      ctx.fillRect(-2, 10, 4, 11);
    }
    if (e.type === 'priest') {
      ctx.fillStyle = tint('#43876c');
      ctx.fillRect(-11, 8, 22, 13);
      ctx.fillStyle = tint('#f5edc7');
      ctx.fillRect(-2, 9, 4, 12);
      ctx.fillRect(-6, 12, 12, 4);
      ctx.fillStyle = tint('#876440');
      ctx.fillRect(18, -12, 3, 38);
      ctx.strokeStyle = tint('#d6b766');
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(19, -14, 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = tint('#fff7df');
      ctx.fillRect(-14, -14, 28, 5);
    }
    if (e.type === 'runner') {
      ctx.fillStyle = tint('#ffd3a0');
      ctx.fillRect(-9, -17, 18, 3);
    }
    if (e.boss) {
      ctx.fillStyle = tint('#d7a96d');
      ctx.fillRect(-17, -17, 6, 8);
      ctx.fillRect(11, -17, 6, 8);
    }
    ctx.restore();
    if (e.hp > 0 && (e.boss || e.hp < e.max)) drawEnemyHealth(e, view);
  }

  function drawEnemies() {
    const visible = g.enemies.slice();
    for (const e of g.hitEnemies) {
      if (e.hp <= 0) visible.push(e);
    }
    // A boss has twice the sprite scale. Its feet can be nearer even when its center is higher.
    const order = visible.map(e => {
      const view = perspective.enemyAppearance(e);
      return { e, view, feetY: view.y + (e.boss ? 54 : 27) * view.scale };
    });
    order.sort((a, b) => a.feetY - b.feetY);
    for (const { e, view } of order) enemy(e, view);
  }

  function paintScenery() {
    const area = panel.getBoundingClientRect();
    const battle = c.getBoundingClientRect();
    if (!battleBackground || !area.width || !area.height || !battle.width || !battle.height) return;
    const key = [area.width, area.height, battle.left - area.left, battle.top - area.top, battle.width, battle.height, battleBackground.src].join(',');
    if (key === sceneryKey) return;
    sceneryKey = key;
    sceneryCanvas.width = Math.round(area.width);
    sceneryCanvas.height = Math.round(area.height);
    const target = sceneryContext;
    target.fillStyle = '#241e30';
    target.fillRect(0, 0, sceneryCanvas.width, sceneryCanvas.height);
    const imageWidth = battleBackground.naturalWidth;
    const imageHeight = battleBackground.naturalHeight;
    const fieldScale = battle.height / c.height;
    const fieldTop = battle.top - area.top;
    // These source rows are the gate sill and the top of the near battlement.
    const gateRow = 561;
    const wallRow = 1351;
    const scale = (perspective.line - perspective.entryY) * fieldScale / (wallRow - gateRow);
    const gateY = fieldTop + perspective.entryY * fieldScale;
    const imageTop = gateY - gateRow * scale;
    const left = battle.left - area.left;
    const sourceWidth = battle.width / scale;
    const sourceLeft = (imageWidth - sourceWidth) / 2;
    const projectedHeight = imageHeight * scale;

    target.drawImage(battleBackground, sourceLeft, 0, sourceWidth, imageHeight,
      left, imageTop, battle.width, projectedHeight);

    // On a tall phone or short landscape field, continue whole rows of tiles
    // behind the footer at exactly the same scale as the painted roof.
    const tileHeight = 104;
    const tileStart = imageHeight - tileHeight;
    for (let y = imageTop + projectedHeight; y < area.height; y += tileHeight * scale) {
      target.drawImage(battleBackground, sourceLeft, tileStart, sourceWidth, tileHeight,
        left, y, battle.width, tileHeight * scale);
    }
  }

  function syncBattleAnnouncement() {
    const opening = $('battle-opening');
    const notice = $('battle-notice');
    const visible = active && g.noticeTime > 0 && !g.paused && !g.upgradePending && !g.over && g.cutIn <= 0;
    const showOpening = visible && g.noticeKind === 'opening';
    const showNotice = visible && g.noticeKind !== 'opening';
    if (opening.hidden === showOpening) opening.hidden = !showOpening;
    if (notice.hidden === showNotice) notice.hidden = !showNotice;
    if (!visible) return;
    if (showNotice) {
      setHudText($('battle-notice-text'), g.notice);
      if (notice.dataset.kind !== g.noticeKind) notice.dataset.kind = g.noticeKind;
    }
    const element = showOpening ? opening : notice;
    const opacity = String(Math.min(1, g.noticeTime / .18));
    if (element.style.opacity !== opacity) element.style.opacity = opacity;
  }

  function drawEffectAccents() {
    for (const e of g.effects) {
      const { x, y } = perspective.project(e.x, e.y);
      const scale = perspective.depthScale(e.y);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.globalAlpha = Math.min(1, e.life / (e.type === 'heal' ? .65 : .35));
      if (e.type === 'explosion') {
        star(0, 0, 10, g.time * 5, '#fff1b0');
      } else if (e.type === 'heal') {
        ctx.fillStyle = '#247c55';
        ctx.strokeStyle = '#e1f5de';
        ctx.lineWidth = 2;
        ctx.font = 'bold 18px system-ui';
        ctx.textAlign = 'center';
        const floatY = -22 - (1 - ctx.globalAlpha) * 18;
        ctx.strokeText('+1', 0, floatY);
        ctx.fillText('+1', 0, floatY);
      } else {
        star(0, 0, (1 - ctx.globalAlpha) * 42, g.time * 5, e.boss ? '#dbad56' : '#b35265');
      }
      ctx.restore();
    }
  }

  function draw() {
    syncPauseHelp();
    syncBattleAnnouncement();
    ctx = screenContext;
    ctx.clearRect(0, 0, 480, 720);
    paintScenery();
    // Translucent defended area begins at the engine's breach threshold.
    ctx.save();
    ctx.fillStyle = 'rgba(185,45,65,0.12)';
    ctx.fillRect(0, 575, 480, 145);
    ctx.strokeStyle = 'rgba(170,40,60,0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 575, 478, 144);
    ctx.restore();
    const fuma = g.bullets.find(b => b.weapon === 'fuma');
    if (fuma?.phase === 'sweep') drawSweep(fuma);
    if (fuma?.phase === 'flight') drawFuma(fuma);

    ctx = worldContext;
    ctx.clearRect(0, -perspective.worldPadding, worldCanvas.width, worldCanvas.height);
    for (const b of g.bullets) {
      if (b.weapon === 'fuma') continue;
      ctx.save();
      ctx.globalAlpha = flightOpacity(b);
      if (b.weapon === 'wave' || b.weapon === 'iai') {
        shockwave(b);
      } else if (b.weapon === 'kunai' || b.weapon === 'explosive') {
        kunai(b);
      } else {
        star(b.x, b.y, 8 + Math.min(4, g.level), g.time * 17 + b.y * .04, g.level > 1 ? '#aa5360' : '#70667e');
      }
      ctx.restore();
    }
    for (const e of g.effects) {
      if (e.type === 'explosion') {
        ctx.save();
        ctx.globalAlpha = Math.max(0, e.life / .35);
        ctx.fillStyle = '#ffd05c55';
        ctx.strokeStyle = '#e8a82e';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius * (1.15 - e.life / .35 * .15), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        continue;
      }
      if (e.type === 'heal') {
        ctx.save();
        ctx.globalAlpha = Math.min(1, e.life / .65);
        ctx.strokeStyle = '#60cba0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(e.x, e.y, 18 + (1 - e.life / .65) * 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        continue;
      }
    }
    const charging = isHiyoriCharging();
    const chargeStage = charging ? Math.floor(g.hiyoriCharge + 1e-9) : 0;
    const releaseGlow = g.character === 'hiyori' ? Math.max(0, (g.hiyoriReleaseGlowUntil - g.time) / .18) : 0;
    if (charging && g.hiyoriCharge > 0) {
      ctx.save();
      for (let i = 0; i < 7; i++) {
        const phase = (g.time * .9 + i / 7) % 1;
        ctx.globalAlpha = (1 - phase) * .65;
        ctx.fillStyle = '#ffe59a';
        ctx.beginPath();
        ctx.arc(g.player + Math.sin(i * 2.4 + g.time) * (22 * (1 - phase)), 711 - phase * 58, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx = screenContext;
    perspective.composite(ctx, worldCanvas);
    drawEffectAccents();
    let playerTop = 625;
    if (rear) {
      ctx.imageSmoothingEnabled = false;
      const scale = rearDisplaySize / Math.max(rear.naturalWidth || rear.width, rear.naturalHeight || rear.height);
      const w = (rear.naturalWidth || rear.width) * scale;
      const h = (rear.naturalHeight || rear.height) * scale;
      playerTop = rearFeetY - h;
      ctx.save();
      if (chargeStage > 0 || releaseGlow > 0) {
        const pulse = chargeStage === 2 ? .5 + .5 * Math.sin(g.time * 4) : 0;
        ctx.shadowColor = '#ffd45c';
        ctx.shadowBlur = releaseGlow > 0 ? 22 * releaseGlow : chargeStage === 2 ? 10 + pulse * 6 : 7;
        ctx.drawImage(rear, g.player - w / 2, playerTop, w, h);
      }
      ctx.drawImage(rear, g.player - w / 2, playerTop, w, h);
      ctx.restore();
    } else {
      ctx.fillStyle = '#3c3048';
      ctx.fillRect(g.player - 12, playerTop, 24, 58);
    }
    if (charging) drawChargeMeter(playerTop, chargeStage);
    drawEnemies();
    if (g.flash > 0) {
      ctx.fillStyle = 'rgba(180,35,66,' + g.flash + ')';
      ctx.fillRect(0, 0, 480, 720);
    }
    if (g.bombFlash > 0) {
      ctx.fillStyle = 'rgba(255,220,140,' + g.bombFlash + ')';
      ctx.fillRect(0, 0, 480, 720);
    }
    if (g.paused) {
      ctx.fillStyle = '#2b2236aa';
      ctx.fillRect(0, 0, 480, 720);
    }
    updateHud();
  }

  function setHudText(element, text) {
    if (element.textContent !== text) element.textContent = text;
  }

  function updateHud() {
    const lives = 3 - g.damage;
    const lifeDisplay = $('lives');
    const hearts = '♥'.repeat(lives) + '♡'.repeat(g.damage);
    if (lifeDisplay.textContent !== hearts) {
      lifeDisplay.textContent = hearts;
      lifeDisplay.setAttribute('aria-label', '残りライフ ' + lives + '/3');
    }
    setHudText($('score'), String(g.score).padStart(5, '0'));
    setHudText($('wave'), '難度 ' + g.difficulty());

    let pierce = '貫', count = '数';
    switch (g.character) {
      case 'fuma': pierce = '飛'; count = '径'; break;
      case 'yuzu': pierce = '爆範'; break;
      case 'green': count = '範'; break;
      case 'hiyori':
        pierce = '範';
        count = g.hiyoriMode === 'charge' ? '溜' : g.hiyoriMode === 'burst' ? '連' : '未選択';
        break;
    }
    setHudText($('level-pierce'), pierce + ' Lv.' + g.upgradeLevel('pierce'));
    setHudText($('level-count'), count + ' Lv.' + g.upgradeLevel('count'));
    setHudText($('level-power'), '力 Lv.' + g.upgradeLevel('power'));
    setHudText($('level-rate'), '速 Lv.' + g.upgradeLevel('rate'));

    const total = g.divine * 5000 + g.divineProgress;
    const meter = $('divineMeter');
    if (total !== lastDivineTotal) {
      lastDivineTotal = total;
      setHudText($('divine-stock'), g.divine + '/2');
      $('divine-first').style.width = Math.min(100, total / 50) + '%';
      $('divine-second').style.width = Math.max(0, (total - 5000) / 50) + '%';
      meter.setAttribute('aria-valuenow', total);
      const remaining = g.divine === 2 ? '満タン' : '次の獲得まで' + (5000 - g.divineProgress) + '点';
      meter.setAttribute('aria-valuetext', '神力' + g.divine + '、' + remaining);
    }
    const canSpend = active && g.cutIn <= 0 && g.divine >= 1 && !g.over && !g.paused && !g.upgradePending;
    $('bomb').disabled = !canSpend;
    $('heal').disabled = !canSpend || lives === 3;
  }

  function loop(now, id) {
    if (!active || id !== runId) {
      return;
    }
    window.gameBgm?.setMode(g.over ? 'silent' : 'battle', g.paused ? .18 : g.upgradePending ? .35 : 1);
    const dt = Math.min(.05, (now - last) / 1000);
    last = now;
    if (!g.paused && !g.over && !g.upgradePending) {
      if (keys.ArrowLeft || keys.a) {
        g.target = Math.max(35, g.target - 320 * dt);
      }
      if (keys.ArrowRight || keys.d) {
        g.target = Math.min(445, g.target + 320 * dt);
      }
      g.update(dt);
    }
    syncChargeFeedback();
    draw();
    $('bomCutin').hidden = g.cutIn <= 0;
    if (g.upgradePending && !g.over && $('upgrade').hidden) {
      clearFumaControl();
      keys = {};
      soundMenu.open = false;
      window.upgradeMenu.render(g);
      const menu = $('upgrade');
      menu.hidden = false;
      menu.scrollTop = 0;
      menu.querySelector('button:not([disabled]):not([hidden])')?.focus({ preventScroll: true });
    }
    if (g.over && !ended) {
      soundMenu.open = false;
      clearFumaControl();
      saveRecord();
      ended = true;
      $('result').hidden = false;
      recordVisibleArt('gameover', 'result');
      $('finalScore').textContent = g.score + ' 点 ／ ボス ' + g.bosses + ' 体撃破';
      $('pause').disabled = true;
      $('retry').focus();
    }
    requestAnimationFrame(now => loop(now, id));
  }
})();
