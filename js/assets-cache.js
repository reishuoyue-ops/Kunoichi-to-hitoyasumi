(() => {
  "use strict";

  // Keep decoded images alive for the entire session, shared by every renderer.
  const images = new Map();
  const rears = new Map();

  function load(url) {
    if (!images.has(url)) {
      const im = new Image();
      im.decoding = "async";
      images.set(url, new Promise((resolve, reject) => {
        im.onload = async () => {
          try {
            await im.decode();
            resolve(im);
          } catch (error) {
            reject(error);
          }
        };
        im.onerror = () => reject(Error("Image load failed: " + url));
        im.src = url;
      }));
    }
    return images.get(url);
  }

  function prepareRear(key, im) {
    if (key !== "red") {
      return im;
    }
    const cut = document.createElement("canvas");
    cut.width = im.naturalWidth;
    cut.height = im.naturalHeight;
    const cx = cut.getContext("2d");
    cx.drawImage(im, 0, 0);
    const data = cx.getImageData(0, 0, cut.width, cut.height);
    for (let i = 0; i < data.data.length; i += 4) {
      if (data.data[i] > 205 && data.data[i + 1] > 200 && data.data[i + 2] > 180) {
        data.data[i + 3] = 0;
      }
    }
    cx.putImageData(data, 0, 0);
    return cut;
  }
  const controls = [document.getElementById("start"), ...document.querySelectorAll(".character-select button")];
  controls.forEach(button => button.disabled = true);
  const characterReady = Promise.all(Object.entries(window.characters).map(async ([key, assets]) => {
    await Promise.all(Object.entries(assets).filter(([role]) => role !== "name").map(async ([role, url]) => {
      const im = await load(url);
      if (role === "rear") {
        rears.set(key, prepareRear(key, im));
      }
    }));
  }));
  const background = load("image/battle-castle.png");
  const ready = Promise.all([characterReady, background]);
  window.gameAssets = {
    load,
    images,
    rears,
    ready,
    background
  };
  window.addEventListener("load", async () => {
    try {
      await Promise.all([ready, window.idleImagesReady]);
      controls.forEach(button => button.disabled = false);
    } catch (error) {
      document.getElementById("hint").textContent = "画像を読み込めなかったよ。ページを再読み込みしてね";
      console.error(error);
    }
  });
})();
