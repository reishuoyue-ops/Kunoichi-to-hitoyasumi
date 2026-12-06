(() => {
  'use strict';

  let canvas = document.getElementById('canvas');
  let ctx = null;
  const stage = document.getElementById('stage');
  const hint = document.getElementById('hint');
  const question = document.getElementById('question');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let gl = null;
  try {
    gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      preserveDrawingBuffer: true
    });
  } catch (error) {
    console.warn('WebGLを使えないため2D表示を使用する', error);
  }
  let busy = false;
  let ready = false;
  let reactionStart = 0;
  let current = null;
  const duration = 2.8;

  function shader(type, source) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      throw Error(gl.getShaderInfoLog(s));
    }
    return s;
  }
  const vs = `attribute vec2 pos;varying vec2 uv;void main(){uv=pos*.5+.5;gl_Position=vec4(pos.x,-pos.y,0.,1.);}`;
  const fs = `precision highp float;varying vec2 uv;uniform sampler2D idle;uniform sampler2D curious;uniform float time;uniform float reaction;uniform float motion;
void main(){vec2 p=uv;float up=clamp((.967-p.y)/.625,0.,1.);float head=exp(-pow((p.y-.25)/.20,4.));float wave=sin(time*1.0472);p.x-=motion*(.0035*wave*up+.002*wave*head*(p.y-.36)/.16);p.y+=motion*.0028*(1.-cos(time*2.0944))*up;float scarf=clamp((p.x-.53)/.285,0.,1.)*exp(-pow((p.y-.60)/.167,4.));p.y-=motion*scarf*.01*sin(time*2.0944-(p.x-.53)*8.);float hair=clamp((p.x-.55)/.17,0.,1.)*exp(-pow((p.y-.3)/.18,4.));p.x-=motion*hair*.0039*sin(time*1.0472-.7);vec4 a=texture2D(idle,p);vec4 b=texture2D(curious,p);vec4 color=mix(a,b,reaction);gl_FragColor=vec4(mix(vec3(1.,.973,.922),color.rgb,color.a),1.);}`;
  // Use one uniform scale and transparent padding; never stretch a portrait to a square.
  function fitImage(im, factor = 1) {
    const surface = document.createElement('canvas');
    surface.width = surface.height = 1024;
    const c = surface.getContext('2d');
    c.imageSmoothingEnabled = false;
    const scale = Math.min(1024 / im.naturalWidth, 1024 / im.naturalHeight) * factor;
    const w = im.naturalWidth * scale;
    const h = im.naturalHeight * scale;
    c.drawImage(im, (1024 - w) / 2, (1024 - h) / 2 + 1024 * (1 - factor) / 2, w, h);
    return surface;
  }

  function image(url, key) {
    return window.gameAssets.load(url).then(im => fitImage(im, key === 'hiyori' ? .94 : key === 'blue' ? .9 : key === 'yuzu' ? .93 : key === 'red' ? .97 : 1));
  }
  const cache = new Map();
  let program;

  function use2D() {
    const replacement = canvas.cloneNode(false);
    canvas.replaceWith(replacement);
    canvas = replacement;
    gl = null;
    ctx = canvas.getContext('2d');
    if (ctx) ctx.imageSmoothingEnabled = false;
  }

  try {
    if (gl) {
      program = gl.createProgram();
      gl.attachShader(program, shader(gl.VERTEX_SHADER, vs));
      gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fs));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw Error(gl.getProgramInfoLog(program));
      }
      gl.useProgram(program);
      let buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(program, 'pos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1i(gl.getUniformLocation(program, 'idle'), 0);
      gl.uniform1i(gl.getUniformLocation(program, 'curious'), 1);
    }
  } catch (error) {
    console.warn('WebGLを使えないため2D表示へ切り替えた', error);
    use2D();
  }

  function texture(im) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
    return t;
  }

  function select() {
    const entry = cache.get(window.selectedCharacter);
    busy = false;
    question.classList.remove('show');
    stage.removeAttribute('aria-busy');
    ready = !!entry?.images;
    if (!ready) {
      if (window.gameAssets.isReady) hint.textContent = entry?.error ? '画像を読み込めなかったよ' : '読み込み中…';
      return;
    }
    if (gl) {
      for (const other of cache.values()) {
        if (other !== entry && other.textures) {
          other.textures.forEach(tex => gl.deleteTexture(tex));
          other.textures = null;
        }
      }
      if (!entry.textures) {
        try {
          entry.textures = entry.images.map(texture);
        } catch (error) {
          console.warn(error);
          use2D();
        }
      }
    }
    current = entry;
    if (window.gameAssets.isReady) hint.textContent = 'タップして、話しかける';
  }

  function preload(key) {
    const a = window.characters[key];
    const entry = {};
    cache.set(key, entry);
    entry.promise = Promise.all([image(a.idle, key), image(a.curious, key)]).then(images => {
      entry.images = images;
      if (window.selectedCharacter === key) {
        select();
      }
    }).catch(e => {
      entry.error = e;
      if (window.selectedCharacter === key) {
        select();
      }
      console.error(e);
      throw e;
    });
    entry.promise.catch(() => {});
    return entry.promise;
  }

  function prepare(key, retry = false) {
    if (retry && cache.get(key)?.error) cache.delete(key);
    if (!cache.has(key)) return preload(key);
    return cache.get(key).promise;
  }
  window.prepareIdleCharacter = prepare;
  window.addEventListener('characterchange', () => {
    window.idleImagesReady = prepare(window.selectedCharacter);
    select();
  });

  function react() {
    if (!window.gameAssets.isReady || !ready || busy) {
      return;
    }
    busy = true;
    reactionStart = performance.now() / 1000;
    stage.setAttribute('aria-busy', 'true');
    hint.textContent = '……？';
    question.classList.remove('show');
    void question.offsetWidth;
    question.classList.add('show');
  }
  stage.addEventListener('click', react);
  stage.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      react();
    }
  });
  if (gl) {
    ctx = null;
  } else {
    ctx = canvas.getContext('2d');
  }
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
  }
  let uniforms;
  if (gl) {
    uniforms = Object.fromEntries(['time', 'reaction', 'motion'].map(k => [k, gl.getUniformLocation(program, k)]));
  } else {
    uniforms = null;
  }

  function draw(now) {
    const t = now / 1000;
    let weight = 0;
    if (busy) {
      const elapsed = t - reactionStart;
      weight = Math.min(1, elapsed / .22) * Math.min(1, (duration - elapsed) / .38);
      if (elapsed >= duration) {
        busy = false;
        weight = 0;
        question.classList.remove('show');
        stage.removeAttribute('aria-busy');
        if (window.gameAssets.isReady) hint.textContent = 'タップして、話しかける';
      }
    }
    if (current) {
      if (gl) {
        current.textures.forEach((tex, i) => {
          gl.activeTexture(gl.TEXTURE0 + i);
          gl.bindTexture(gl.TEXTURE_2D, tex);
        });
        gl.uniform1f(uniforms.time, t);
        gl.uniform1f(uniforms.reaction, Math.max(0, weight));
        gl.uniform1f(uniforms.motion, reduced ? 0 : 1);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      } else {
        ctx.clearRect(0, 0, 1024, 1024);
        ctx.drawImage(current.images[busy ? 1 : 0], 0, 0);
      }
    }
    requestAnimationFrame(draw);
  }
  // CPU-side images for every character are prepared by the loading gate.
  // Only the selected character receives GPU textures.
  window.idleImagesReady = prepare(window.selectedCharacter);
  requestAnimationFrame(draw);
})();
