(() => {
  'use strict';

  let ctx;
  let master;
  let unlocked = false;
  let mode = 'idle';
  let duck = 1;
  let hidden = document.hidden;
  let loading;
  let volume = .45;
  let muted = false;
  try {
    volume = Math.max(0, Math.min(1, Number(localStorage.getItem('kunoichi-bgm-volume') ?? .45)));
    muted = localStorage.getItem('kunoichi-bgm-muted') === 'true';
  } catch {}
  const tracks = {
    idle: {
      url: 'sound/bgm-idle.wav'
    },
    battle: {
      url: 'sound/bgm-battle.wav'
    }
  };

  function ramp(param, value, seconds) {
    const now = ctx.currentTime;
    if (param.cancelAndHoldAtTime) {
      param.cancelAndHoldAtTime(now);
    } else {
      param.cancelScheduledValues(now);
      param.setValueAtTime(param.value, now);
    }
    param.linearRampToValueAtTime(value, now + seconds);
  }

  function update(seconds = .7) {
    if (!ctx) {
      return;
    }
    for (const [key, track] of Object.entries(tracks)) {
      if (track.gain) {
        ramp(track.gain.gain, !hidden && mode === key ? duck : 0, seconds);
      }
    }
    ramp(master.gain, muted ? 0 : volume, .12);
  }
  async function unlock() {
    // A gesture on a disabled button still reaches document pointer listeners.
    // Never start audio downloads/decoding while image preload owns the connection.
    if (!window.gameAssets?.isReady) return;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) {
        return;
      }
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);
    }
    try {
      await ctx.resume();
      unlocked = true;
      if (!loading) {
        loading = Promise.all(Object.values(tracks).map(async track => {
          try {
            const response = await fetch(track.url);
            if (!response.ok) {
              throw Error(response.status);
            }
            const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
            const source = ctx.createBufferSource();
            track.gain = ctx.createGain();
            track.gain.gain.value = 0;
            source.buffer = buffer;
            source.loop = true;
            source.loopStart = 0;
            source.loopEnd = buffer.duration;
            source.connect(track.gain);
            track.gain.connect(master);
            source.start();
            track.source = source;
            update();
          } catch (e) {
            console.warn('BGMを読み込めなかった', e);
          }
        }));
      }
      update();
    } catch (e) {
      console.warn('BGMを開始できなかった', e);
    }
  }

  function sync() {
    document.querySelectorAll('[data-bgm-mute]').forEach(b => {
      b.textContent = muted ? 'BGM OFF' : 'BGM ON';
      b.setAttribute('aria-pressed', String(!muted));
      b.setAttribute('aria-label', muted ? 'BGMをオンにする' : 'BGMをミュートする');
    });
    document.querySelectorAll('[data-bgm-volume]').forEach(i => i.value = String(Math.round(volume * 100)));
    try {
      localStorage.setItem('kunoichi-bgm-volume', String(volume));
      localStorage.setItem('kunoichi-bgm-muted', String(muted));
    } catch {}
  }
  document.querySelectorAll('[data-bgm-mute]').forEach(b => b.addEventListener('click', () => {
    if (!window.gameAssets?.isReady) return;
    muted = !muted;
    sync();
    unlock();
    update();
  }));
  document.querySelectorAll('[data-bgm-volume]').forEach(i => i.addEventListener('input', () => {
    if (!window.gameAssets?.isReady) return;
    volume = Number(i.value) / 100;
    sync();
    unlock();
    update();
  }));
  for (const event of ['pointerdown', 'keydown']) {
    document.addEventListener(event, () => {
      if (!unlocked || ctx?.state !== 'running') {
        unlock();
      }
    }, {
      capture: true
    });
  }
  document.addEventListener('visibilitychange', () => {
    hidden = document.hidden;
    update(hidden ? .12 : .6);
  });
  window.gameBgm = {
    setMode(next, level = 1) {
      if (mode === next && duck === level) {
        return;
      }
      mode = next;
      duck = level;
      update(next === 'silent' ? .9 : .8);
    },
    unlock
  };
  sync();
})();
