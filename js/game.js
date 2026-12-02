(() => {
  const $ = id => document.getElementById(id);
  const panel = $('game');
  const c = $('battle');
  const ctx = c.getContext('2d');
  const g = new DefenseGame();
  let active = false;
  let last = 0;
  let keys = {};
  let rear = null;
  let ended = false;
  let runId = 0;
  let introTimer = null;
  let rearVersion = 0;
  let battleBackground = null;
  window.gameAssets.background.then(im => battleBackground = im).catch(console.error);
  window.addEventListener('assetsready', () => {
    window.gameAssets.background.then(im => battleBackground = im).catch(console.error);
  });

  function renderRecords() {
    for (const key of ['red', 'blue', 'green', 'yuzu', 'fuma']) {
      const record = window.gameRecords.get(key);
      $('record-' + key + '-score').textContent = record.score.toLocaleString();
      $('record-' + key + '-bosses').textContent = record.bosses.toLocaleString();
    }
  }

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
    $('up-pierce').querySelector('strong').textContent = key === 'yuzu' ? '爆発範囲拡大' : '貫通強化';
    $('up-power').querySelector('strong').textContent = key === 'yuzu' ? '爆発威力増加' : '威力増加';
    $('up-pierce').querySelector('small').textContent = (() => {
      if (key === 'yuzu') {
        return '爆発半径 50 → 80 → 110 → 140px（最大Lv.3）';
      } else if (key === 'green') {
        return '巻き込み数 2体 → 4体 → 6体（最大Lv.2）';
      } else {
        return '+1ごとに、さらに1体を貫通';
      }
    })();
    $('up-count').querySelector('strong').textContent = (() => {
      if (key === 'yuzu') {
        return 'クナイ連射数増加';
      } else if (key === 'green') {
        return '衝撃波の範囲拡大';
      } else if (key === 'blue') {
        return '連投回数増加';
      } else {
        return '手裏剣増加';
      }
    })();
    $('up-count').querySelector('small').textContent = (() => {
      if (key === 'yuzu') {
        return '1連射 → 2連射 → 3連射（0.1秒間隔）';
      } else if (key === 'green') {
        return '横幅 30 → 60 → 90';
      } else if (key === 'blue') {
        return '2本同時投げを1回追加（最大3連投）';
      } else {
        return '同時に投げる手裏剣を1枚追加';
      }
    })();
    $('up-power').querySelector('small').textContent = (() => {
      if (key === 'yuzu') {
        return '直撃1 → 2 → 3・爆発は攻撃力＋1（距離で100%／75%／50%、最後に切り上げ）。僧侶は爆発無効';
      } else if (key === 'green') {
        return '基本威力 +1・着弾時3倍（3・6・9・12ダメージ）';
      } else {
        return '1発のダメージを1増加';
      }
    })();
    $('up-rate').querySelector('small').textContent = (() => {
      if (key === 'yuzu') {
        return '連射後の待ち時間 0.60秒 → 0.50秒';
      } else if (key === 'green') {
        return '発射間隔 0.7秒 → 0.6秒';
      } else if (key === 'blue') {
        return '発射間隔 0.7 → 0.6 → 0.5 → 0.4秒';
      } else {
        return '発射間隔を短縮（自動では上昇しない）';
      }
    })();
    $('upgradeTitle').textContent = (() => {
      if (key === 'yuzu') {
        return '爆発クナイを強化';
      } else if (key === 'green') {
        return '衝撃波を強化';
      } else if (key === 'blue') {
        return 'クナイを強化';
      } else {
        return '手裏剣を強化';
      }
    })();
    if (key === 'fuma') {
      $('up-pierce').querySelector('strong').textContent = '飛翔強化';
      $('up-pierce').querySelector('small').textContent = '速度180→220→260px/秒・再命中0.200→約0.167→約0.133秒（60fpsで12→10→8フレーム）';
      $('up-count').querySelector('strong').textContent = '手裏剣サイズ';
      $('up-count').querySelector('small').textContent = '直径100→150→200px（常に1枚）';
      $('up-power').querySelector('strong').textContent = '威力増加';
      $('up-power').querySelector('small').textContent = '攻撃力1→2→3→4・薙ぎ払い2倍／飛翔2倍';
      $('up-rate').querySelector('strong').textContent = '構え速度';
      $('up-rate').querySelector('small').textContent = '右薙ぎ払い後の待ち時間0.70→0.50秒';
      $('upgradeTitle').textContent = '風魔手裏剣を強化';
    } else {
      $('up-rate').querySelector('strong').textContent = '連射速度';
    }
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
    g.announce('Go');
    g.noticeTime = .8;
    ended = false;
    active = true;
    panel.hidden = false;
    $('result').hidden = true;
    $('pause').textContent = '一時停止';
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
    fuma: 'sound/fuma-departure.mp3'
  };
  const departureVoices = Object.fromEntries(Object.entries(voiceUrls).map(([key, url]) => [key, voiceContext ? fetch(url).then(response => {
    if (!response.ok) {
      throw Error('Voice HTTP ' + response.status);
    }
    return response.arrayBuffer();
  }).then(data => voiceContext.decodeAudioData(data)).then(buffer => ({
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
    if (!voiceContext) {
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

  function showIntro() {
    clearFumaControl();
    $('pauseHelp').hidden = true;
    window.gameBgm?.unlock();
    window.gameBgm?.setMode('idle', .2);
    playDepartureVoice();
    applyCharacter();
    $('bomCutin').hidden = true;
    $('upgrade').hidden = true;
    cancelIntro();
    active = false;
    const id = ++runId;
    keys = {};
    panel.hidden = false;
    $('result').hidden = true;
    $('intro').hidden = false;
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

  function home() {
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
    panel.hidden = true;
    $('intro').hidden = true;
    $('result').hidden = true;
    $('start').focus();
  }
  $('start').onclick = showIntro;
  $('retry').onclick = showIntro;
  $('home').onclick = home;
  $('resultHome').onclick = home;
  $('pause').onclick = () => {
    if (!active || g.over || g.upgradePending) {
      return;
    }
    clearFumaControl();
    g.paused = !g.paused;
    $('pause').textContent = g.paused ? '再開' : '一時停止';
  };
  for (const kind of ['pierce', 'count', 'power', 'rate']) {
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
    }
  };
  $('heal').onclick = () => {
    if (active && g.heal()) {
      c.focus();
    }
  };

  function move(e) {
    if (!active || g.upgradePending) {
      return;
    }
    const r = c.getBoundingClientRect();
    g.target = Math.max(35, Math.min(445, (e.clientX - r.left) * 480 / r.width));
  }
  let heldPointer = null;

  function canControlFuma() {
    return active && g.character === 'fuma' && !g.over && !g.paused && !g.upgradePending && g.cutIn <= 0;
  }

  function syncFumaHold() {
    g.setFumaHeld(heldPointer !== null || !!keys[' ']);
  }

  function clearFumaControl() {
    const pointer = heldPointer;
    heldPointer = null;
    keys[' '] = false;
    g.cancelFumaInput();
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
    if (!active) return;
    if (['ArrowLeft', 'ArrowRight', 'a', 'd', ' '].includes(e.key)) {
      e.preventDefault();
      if (e.key === ' ' && g.character === 'fuma' && !canControlFuma()) return;
      keys[e.key] = true;
      if (e.key === ' ') syncFumaHold();
    }
    if (e.key === 'Escape') $('pause').click();
  });
  window.addEventListener('keyup', e => {
    keys[e.key] = false;
    if (e.key === ' ') syncFumaHold();
  });
  window.addEventListener('blur', () => {
    clearFumaControl();
    keys = {};
    if (active && !g.over) {
      g.paused = true;
      $('pause').textContent = '再開';
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && active && !g.over) {
      clearFumaControl();
      keys = {};
      g.paused = true;
      $('pause').textContent = '再開';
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

  function kunai(b) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(Math.atan2(b.vx, -b.vy));
    const explosive = b.weapon === 'explosive';
    if (explosive) {
      for (let i = 0; i < 7; i++) {
        const phase = (g.time * 5 + i / 7) % 1;
        const x = Math.sin(i * 2.4 + g.time * 8) * phase * 11;
        const y = 16 + phase * 30;
        ctx.globalAlpha = 1 - phase;
        ctx.fillStyle = i % 2 ? '#ff9e32' : '#ffe58a';
        ctx.fillRect(x - 1.5, y, 3, 3 + phase * 3);
      }
      ctx.globalAlpha = 1;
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
    ctx.fillStyle = '#9fe5a8';
    ctx.strokeStyle = '#386d4a';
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

  function enemy(e) {
    ctx.save();
    ctx.translate(e.x, e.y);
    let s;
    if (e.boss) {
      s = 2;
    } else {
      s = 1;
    }
    ctx.scale(s, s);
    ctx.fillStyle = (() => {
      if (e.boss) {
        return '#6e354b';
      } else if (e.type === 'priest') {
        return '#e6e4cc';
      } else if (e.type === 'blocker') {
        return '#79529c';
      } else if (e.type === 'armored') {
        return '#535764';
      } else if (e.type === 'runner') {
        return '#9d4c49';
      } else if (e.type === 'weaver') {
        return '#48677c';
      } else if (e.type === 'diagonal') {
        return '#776040';
      } else {
        return '#38334c';
      }
    })();
    ctx.fillRect(-14, -12, 28, 23);
    ctx.fillRect(-11, 8, 22, 13);
    ctx.fillRect(-18, 3, 8, 15);
    ctx.fillRect(10, 3, 8, 15);
    ctx.fillRect(-10, 19, 7, 8);
    ctx.fillRect(3, 19, 7, 8);
    ctx.fillStyle = e.boss ? '#f6c875' : '#c6878a';
    ctx.fillRect(-11, -4, 22, 7);
    ctx.fillStyle = '#251d30';
    ctx.fillRect(-8, -3, 4, 3);
    ctx.fillRect(4, -3, 4, 3);
    if (e.type === 'blocker') {
      ctx.strokeStyle = '#e7d8fa';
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
      ctx.fillStyle = '#aeb9c5';
      ctx.fillRect(-18, 0, 7, 17);
      ctx.fillRect(11, 0, 7, 17);
      ctx.fillRect(-10, 9, 20, 13);
      ctx.fillStyle = '#687489';
      ctx.fillRect(-2, 10, 4, 11);
    }
    if (e.type === 'priest') {
      ctx.fillStyle = '#43876c';
      ctx.fillRect(-11, 8, 22, 13);
      ctx.fillStyle = '#f5edc7';
      ctx.fillRect(-2, 9, 4, 12);
      ctx.fillRect(-6, 12, 12, 4);
      ctx.fillStyle = '#876440';
      ctx.fillRect(18, -12, 3, 38);
      ctx.strokeStyle = '#d6b766';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(19, -14, 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fff7df';
      ctx.fillRect(-14, -14, 28, 5);
    }
    if (e.type === 'runner') {
      ctx.fillStyle = '#ffd3a0';
      ctx.fillRect(-9, -17, 18, 3);
    }
    if (e.boss) {
      ctx.fillStyle = '#d7a96d';
      ctx.fillRect(-17, -17, 6, 8);
      ctx.fillRect(11, -17, 6, 8);
    }
    ctx.restore();
    if (e.max > 1) {
      ctx.fillStyle = '#d7c7c5';
      ctx.fillRect(e.x - e.r, e.y - e.r - 10, e.r * 2, 4);
      ctx.fillStyle = e.boss ? '#a9475e' : '#635878';
      ctx.fillRect(e.x - e.r, e.y - e.r - 10, e.r * 2 * e.hp / e.max, 4);
    }
  }

  function divineGauge() {
    const x = 27.5;
    const y = 68;
    const w = 13;
    const h = 130;
    const full = g.divine === 2;
    let fill;
    if (full) {
      fill = 1;
    } else {
      fill = g.divineProgress / 5000;
    }
    const blue = ctx.createLinearGradient(x, y + h, x, y);
    blue.addColorStop(0, '#609ec1');
    blue.addColorStop(1, '#e3fbff');
    const gold = ctx.createLinearGradient(x, y + h, x, y);
    gold.addColorStop(0, '#bb792e');
    gold.addColorStop(1, '#ffe99a');
    const rainbow = ctx.createLinearGradient(x, y + h, x, y);
    for (const [stop, color] of [
        [0, '#ffe99a'],
        [.25, '#ffb9d7'],
        [.5, '#c9c3ff'],
        [.75, '#b7f7ef'],
        [1, '#ffe99a']
      ]) {
      rainbow.addColorStop(stop, color);
    }
    ctx.save();
    ctx.textAlign = 'center';
    ctx.shadowColor = '#382d39';
    ctx.shadowBlur = 3;
    ctx.fillStyle = g.divine ? '#ffdc80' : '#d6f6ff';
    ctx.font = 'bold 14px system-ui';
    ctx.fillText('神力', 34, 27);
    star(34, 43, 11, Math.PI / 4, ctx.fillStyle);
    ctx.font = 'bold 16px system-ui';
    ctx.fillText(g.divine + '/2', 34, 63);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#413b5026';
    ctx.fillRect(x, y, w, h);
    // Keep the earned first charge visible beneath the next charge's fill.
    if (g.divine >= 1) {
      ctx.fillStyle = blue;
      ctx.fillRect(x, y, w, h);
    }
    ctx.fillStyle = (() => {
      if (full) {
        return rainbow;
      } else if (g.divine === 1) {
        return gold;
      } else {
        return blue;
      }
    })();
    ctx.fillRect(x, y + h * (1 - fill), w, h * fill);
    ctx.strokeStyle = g.divine ? '#ffdc80' : '#d6f6ff';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
    ctx.font = 'bold 11px system-ui';
    ctx.fillStyle = g.divine ? '#99631f' : '#416f8b';
    ctx.fillText(full ? 'MAX' : Math.floor(fill * 100) + '%', 34, 210);
    ctx.restore();
  }

  function draw() {
    $('pauseHelp').hidden = !g.paused || g.over;
    ctx.clearRect(0, 0, 480, 720);
    if (battleBackground) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(battleBackground, 0, 0, 480, 720);
    } else {
      ctx.fillStyle = '#eee5d7';
      ctx.fillRect(0, 0, 480, 720);
    }
    // Translucent defended area begins at the engine's breach threshold.
    ctx.save();
    ctx.fillStyle = 'rgba(185,45,65,0.12)';
    ctx.fillRect(0, 575, 480, 145);
    ctx.strokeStyle = 'rgba(170,40,60,0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 575, 478, 144);
    ctx.restore();
    for (const e of g.enemies) {
      enemy(e);
    }
    for (const b of g.bullets) {
      if (b.weapon === 'fuma') {
        if (b.phase === 'rest') continue;
        ctx.save();
        ctx.shadowColor = '#bcecff';
        ctx.shadowBlur = 8;
        const rotation = b.phase === 'flight' ? g.time * 12 : 0;
        star(b.x, b.y, b.radius, rotation, '#454751');
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#eaf3ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius * .22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (b.weapon === 'wave') {
        shockwave(b);
      } else if (b.weapon === 'kunai' || b.weapon === 'explosive') {
        kunai(b);
      } else {
        star(b.x, b.y, 8 + Math.min(4, g.level), g.time * 17 + b.y * .04, g.level > 1 ? '#aa5360' : '#70667e');
      }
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
        star(e.x, e.y, 10, g.time * 5, '#fff1b0');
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
        ctx.fillStyle = '#247c55';
        ctx.font = 'bold 18px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText('+1', e.x, e.y - 22 - (1 - e.life / .65) * 18);
        ctx.restore();
        continue;
      }
      ctx.globalAlpha = e.life / .35;
      star(e.x, e.y, (1 - e.life / .35) * 42, g.time * 5, e.boss ? '#dbad56' : '#b35265');
      ctx.globalAlpha = 1;
    }
    if (rear) {
      ctx.imageSmoothingEnabled = false;
      const scale = 122 / Math.max(rear.naturalWidth || rear.width, rear.naturalHeight || rear.height);
      const w = (rear.naturalWidth || rear.width) * scale;
      const h = (rear.naturalHeight || rear.height) * scale;
      ctx.drawImage(rear, g.player - w / 2, 717 - h, w, h);
    } else {
      ctx.fillStyle = '#3c3048';
      ctx.fillRect(g.player - 12, 625, 24, 58);
    }
    divineGauge();
    if (g.noticeTime > 0) {
      ctx.fillStyle = '#fff8ebed';
      ctx.fillRect(78, 94, 354, 48);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#95485c';
      ctx.font = 'bold 22px system-ui';
      ctx.fillText(g.notice, 255, 125);
      ctx.textAlign = 'left';
    }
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
    $('lives').textContent = '♥'.repeat(3 - g.damage) + '♡'.repeat(g.damage);
    $('score').textContent = String(g.score).padStart(5, '0');
    $('level').textContent = (g.character === 'fuma' ? '飛Lv.' : g.character === 'yuzu' ? '爆範Lv.' : '貫Lv.') + g.upgradeLevel('pierce') + (g.character === 'fuma' ? ' 径Lv.' : g.character === 'green' ? ' 範Lv.' : ' 数Lv.') + g.upgradeLevel('count') + ' 力Lv.' + g.upgradeLevel('power') + ' 速Lv.' + g.upgradeLevel('rate');
    $('bomb').setAttribute('aria-label', '爆裂玉 神力1消費 現在' + g.divine);
    $('bomb').disabled = !active || g.cutIn > 0 || g.divine < 1 || g.over || g.paused || g.upgradePending;
    $('heal').disabled = !active || g.cutIn > 0 || g.divine < 1 || g.damage === 0 || g.over || g.paused || g.upgradePending;
    $('divineMeter').setAttribute('aria-valuenow', g.divineProgress);
    $('divineMeter').setAttribute('aria-valuetext', '神力' + g.divine + '、次の獲得まで' + (g.divine === 2 ? '満タン' : 5000 - g.divineProgress + '点'));
    $('wave').textContent = '難度 ' + g.difficulty();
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
    draw();
    $('bomCutin').hidden = g.cutIn <= 0;
    if (g.upgradePending && !g.over) {
      const opening = $('upgrade').hidden;
      $('upgrade').hidden = false;
      const caps = Object.fromEntries(['pierce', 'count', 'power', 'rate'].map(k => [k, g.upgradeCap(k)]));
      for (const kind of Object.keys(caps)) {
        const button = $('up-' + kind);
        button.disabled = g[kind] >= caps[kind];
        $('value-' + kind).textContent = 'Lv.' + g.upgradeLevel(kind) + ' / Lv.' + (caps[kind] - (['count', 'power'].includes(kind) ? 1 : 0));
      }
      if (opening) {
        clearFumaControl();
        keys = {};
        ['pierce', 'count', 'power', 'rate'].map(k => $('up-' + k)).find(b => !b.disabled)?.focus();
      }
    }
    if (g.over && !ended) {
      clearFumaControl();
      saveRecord();
      ended = true;
      $('result').hidden = false;
      $('finalScore').textContent = g.score + ' 点 ／ ボス ' + g.bosses + ' 体撃破';
      $('pause').disabled = true;
      $('retry').focus();
    }
    requestAnimationFrame(now => loop(now, id));
  }
})();
