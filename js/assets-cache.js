(() => {
  'use strict';

  const images = new Map();
  const rears = new Map();
  const charactersReady = new Map();
  const start = document.getElementById('start');
  const hint = document.getElementById('hint');
  const controls = [start, ...document.querySelectorAll('.character-select button')];
  const loadedUrls = new Set();
  const failedUrls = new Map();
  const allUrls = [...new Set([
    ...Object.values(window.characters).flatMap(assets => Object.entries(assets)
      .filter(([role]) => role !== 'name').map(([, url]) => url)),
    'image/battle-castle.png',
    ...Array.from(document.querySelectorAll('img[src]'), img => img.getAttribute('src'))
    .filter(url => url && !url.startsWith('data:'))
  ])];
  const progress = document.createElement('p');
  progress.id = 'asset-progress';
  progress.setAttribute('role', 'status');
  progress.setAttribute('aria-live', 'polite');
  hint.after(progress);
  let allReady = null;
  let allComplete = false;

  function updateProgress() {
    const count = allUrls.filter(url => loadedUrls.has(url)).length;
    progress.textContent = '画像読み込み ' + count + ' / ' + allUrls.length;
  }
  updateProgress();
  controls.forEach(button => button.disabled = true);
  let selectionRequest = 0;
  start.disabled = true;

  const imageQueue = [];
  let activeImages = 0;
  const simultaneousImages = 3;

  function runImageQueue() {
    while (activeImages < simultaneousImages && imageQueue.length) {
      activeImages++;
      const task = imageQueue.shift();
      task();
    }
  }

  function load(url) {
    if (images.has(url)) return images.get(url);
    const promise = new Promise((resolve, reject) => {
      imageQueue.push(() => {
        const im = new Image();
        im.decoding = 'async';
        let settled = false;
        const finish = error => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          im.onload = im.onerror = null;
          if (error) {
            error.assetUrl = url;
            failedUrls.set(url, error);
            reject(error);
          } else {
            loadedUrls.add(url);
            failedUrls.delete(url);
            resolve(im);
          }
          updateProgress();
          activeImages--;
          runImageQueue();
        };
        // Start the timeout only after this request leaves our queue.
        const timer = setTimeout(() => {
          if (im.complete && im.naturalWidth > 0) finish();
          else {
            const error = Error('画像の読み込みが時間切れになった: ' + url);
            error.loadReason = 'timeout';
            im.src = '';
            finish(error);
          }
        }, 60000);
        im.onload = async () => {
          try {
            if (typeof im.decode === 'function') await im.decode();
            finish();
          } catch (error) {
            if (im.complete && im.naturalWidth > 0) finish();
            else finish(error);
          }
        };
        im.onerror = () => {
          const error = Error('画像を取得できなかった: ' + url);
          error.loadReason = 'fetch';
          finish(error);
        };
        im.src = url;
      });
    });
    images.set(url, promise);
    promise.catch(() => {
      if (images.get(url) === promise) images.delete(url);
    });
    runImageQueue();
    return promise;
  }

  function prepareRear(key, im) {
    if (key !== 'red') return im;
    const cut = document.createElement('canvas');
    cut.width = im.naturalWidth;
    cut.height = im.naturalHeight;
    const cx = cut.getContext('2d');
    cx.drawImage(im, 0, 0);
    const data = cx.getImageData(0, 0, cut.width, cut.height);
    for (let i = 0; i < data.data.length; i += 4) {
      if (data.data[i] > 205 && data.data[i + 1] > 200 && data.data[i + 2] > 180) data.data[i + 3] = 0;
    }
    cx.putImageData(data, 0, 0);
    return cut;
  }

  function readyFor(key) {
    if (!charactersReady.has(key)) {
      const promise = Promise.all(Object.entries(window.characters[key])
        .filter(([role]) => role !== 'name')
        .map(async ([role, url]) => {
          const im = await load(url);
          if (role === 'rear') rears.set(key, prepareRear(key, im));
        }));
      charactersReady.set(key, promise);
      promise.catch(() => {
        if (charactersReady.get(key) === promise) charactersReady.delete(key);
      });
    }
    return charactersReady.get(key);
  }

  const background = load('image/battle-castle.png');
  background.catch(() => {});
  window.gameAssets = {
    load,
    images,
    rears,
    readyFor,
    background,
    ready: readyFor(window.selectedCharacter),
    isReady: false
  };

  const retry = document.createElement('button');
  retry.id = 'retry-assets';
  retry.type = 'button';
  retry.textContent = '読み込みを再試行';
  retry.hidden = true;
  hint.after(retry);

  async function loadAll(retryFailed = false) {
    controls.forEach(button => button.disabled = true);
    allComplete = false;
    window.gameAssets.isReady = false;
    retry.hidden = true;
    progress.hidden = false;
    hint.textContent = 'すべての画像を準備中…';
    updateProgress();

    const tasks = allUrls.map(load);
    tasks.push(...Object.keys(window.characters).map(readyFor));
    const idleReady = Promise.all(Object.keys(window.characters)
      .map(key => window.prepareIdleCharacter(key, retryFailed)));
    idleReady.catch(() => {});
    window.idleImagesReady = idleReady;
    tasks.push(idleReady);
    window.gameAssets.background = load('image/battle-castle.png');

    allReady = Promise.allSettled(tasks).then(results => {
      const rejected = results.filter(result => result.status === 'rejected');
      if (rejected.length) {
        const names = [...new Set([
          ...failedUrls.keys(),
          ...rejected.map(result => result.reason?.assetUrl).filter(Boolean)
        ])];
        const error = rejected[0].reason;
        hint.textContent = names.length ?
          '読み込めない画像: ' + names.map(url => url + (failedUrls.get(url)?.loadReason === 'timeout' ? '（時間切れ）' : '（取得失敗）')).join('、') :
          '画像の準備に失敗した: ' + error.message;
        retry.hidden = false;
        throw error;
      }
      allComplete = true;
      window.gameAssets.isReady = true;
      controls.forEach(button => button.disabled = false);
      progress.hidden = true;
      hint.textContent = 'タップして、話しかける';
      window.dispatchEvent(new CustomEvent('assetsready'));
    });
    window.gameAssets.ready = allReady;
    allReady.catch(error => console.error(error));
    return allReady;
  }

  async function selectAssets() {
    if (!allComplete) return;
    const request = ++selectionRequest;
    const key = window.selectedCharacter;
    start.disabled = true;
    await Promise.resolve();
    try {
      await Promise.all([allReady, window.prepareIdleCharacter(key)]);
      if (request !== selectionRequest || key !== window.selectedCharacter) return;
      start.disabled = false;
      hint.textContent = 'タップして、話しかける';
      window.dispatchEvent(new CustomEvent('assetsready'));
    } catch (error) {
      hint.textContent = '画像の準備に失敗した: ' + error.message;
      retry.hidden = false;
    }
  }

  retry.onclick = () => {
    loadAll(true).catch(() => {});
  };
  window.addEventListener('characterchange', selectAssets);
  const begin = () => {
    loadAll().catch(() => {});
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin, {
    once: true
  });
  else queueMicrotask(begin);
})();
