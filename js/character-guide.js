(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const profiles = {
    red: {
      title: '静かに支える、手裏剣のくの一',
      text: '大きな赤いリボンと、長い黒髪のポニーテールが目印。言葉は多くないけれど、仲間の様子にはよく気づく。ひとやすみの時間にも、次の任務の支度を忘れない。',
      weapon: '手裏剣', personality: '落ち着きがあり、面倒見がよい',
      combat: '手裏剣の数・威力・貫通・発射間隔を強化する基本型。ボス以外の撃破では神力が２倍たまる。'
    },
    blue: {
      title: '軽やかに駆ける、元気な速攻役',
      text: '金色のショートヘアと青い瞳、桜の髪飾りが印象的なくの一。考え込むより、まず一歩を踏み出す性格。仲間を明るく励ましながら、素早い身のこなしで道を切り開く。',
      weapon: 'クナイ', personality: '明るく元気で、行動が早い',
      combat: '２本のクナイを同時に投げる速攻型。数の強化は連投回数を増やし、手数で敵を押し返す。'
    },
    green: {
      title: '涙もろくて心優しい、衝撃波使い',
      text: '茶色の長いウェーブヘアに、緑を基調とした振袖風の忍び装束。心配性で涙もろいけれど、仲間を守る場面では踏みとどまる。やわらかな物腰の奥に、大きな力を秘めている。',
      weapon: '鞭から放つ衝撃波', personality: '穏やかで涙もろい、仲間思い',
      combat: '着弾時３倍の衝撃波で敵を巻き込むパワー型。範囲と巻き込み数を強化し、集団に対応する。'
    },
    yuzu: {
      title: '素直になれない、爆発クナイの使い手',
      text: '淡い青色の毛先を持つ銀髪のツインテールと、メイド風の忍び装束。つい強がってしまうけれど、仲間への気遣いは細やか。猫の飾りには、かわいいものへの好みがのぞく。さくやとは姉妹。',
      weapon: '爆発クナイ', personality: '強がりで、照れ屋',
      combat: 'クナイの直撃に加えて周囲へ爆発ダメージ。爆発は外側ほど弱く、僧侶には効かない。範囲・威力・連射を強化する。'
    },
    fuma: {
      title: '凛々しい横顔に、かわいい秘密',
      text: '青いメッシュが入った、銀色にも見える薄青のベリーショート。白と黒の装束が似合う長身のくの一。ゆずとは姉妹で、涼しげな見た目に反してかわいいものが好き。犬のキーホルダーを大切にしている。',
      weapon: '巨大な風魔手裏剣', personality: '凛々しく落ち着いた、かわいいもの好き',
      combat: '長押しで、防衛ラインに最も近い攻撃可能な敵の側から薙ぎ払い。離すと、さくやに最も近い攻撃可能な敵の側へ投げ、手裏剣は０字を描いて戻る。待機明けに押していれば薙ぎ払い、離していれば自動で投げ直す。'
    },
    hiyori: {
      title: 'のんびりした瞳の奥に、鋭い一閃',
      text: '薄桃色から淡い金色へ変わる、長く太い一本の三つ編み。白い侍風の装束と青いマフラーが目印。普段は眠たげでのんびりしているが、刀を抜くと目が据わり、戦いを楽しむような鋭い表情へ豹変する居合いの達人。',
      weapon: '居合いと、刀から放つ衝撃波', personality: '普段はのんびり、抜刀すると攻撃的',
      combat: '初撃の黄色い居合い衝撃波は遠くほど減衰し、連射の２・３撃目は白く小さな追撃になる。チャージ型と連射型は選択後に固定。溜めた一撃は高速・最大幅・減衰なし。'
    }
  };
  const pages = [
    { role: 'idle', label: '待機', hint: '' },
    { role: 'curious', label: 'タップ差分', hint: '' },
    { role: 'start', label: '出発', hint: 'このキャラでゲームをスタートすると解放' },
    { role: 'gameover', label: 'ゲームオーバー', hint: 'このキャラのゲームオーバー画面を見ると解放' },
    { role: 'bom', label: '爆裂', hint: 'このキャラで爆裂玉を使うと解放' }
  ];
  const root = $('character-guide');
  const entry = $('open-guide');
  const list = $('guide-list');
  const detail = $('guide-detail');
  const image = $('guide-art');
  const background = [document.querySelector('body > header'), $('stage'), document.querySelector('body > footer')];
  let key = null;
  let index = 0;
  let swipe = null;
  let previousFocus = null;
  let scrollTop = 0;

  for (const [character, assets] of Object.entries(window.characters)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'guide-face-card';
    button.setAttribute('aria-label', assets.name + 'の紹介を見る');
    const crop = document.createElement('span');
    crop.className = 'guide-face';
    crop.dataset.character = character;
    const face = document.createElement('img');
    face.src = assets.idle;
    face.alt = '';
    face.draggable = false;
    crop.append(face);
    const name = document.createElement('span');
    name.textContent = assets.name;
    button.append(crop, name);
    button.onclick = () => navigate('#guide/' + character);
    $('guide-grid').append(button);
  }
  for (const [i, page] of pages.entries()) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = page.label;
    button.onclick = () => showPage(i);
    $('guide-tabs').append(button);
  }

  function navigate(hash) {
    history.pushState(null, '', location.pathname + location.search + hash);
    route();
  }
  function showPage(next) {
    index = Math.max(0, Math.min(pages.length - 1, next));
    const page = pages[index];
    const unlocked = window.guideRecords.isUnlocked(key, page.role);
    // Never assign an unseen cut-in to a hidden image element.
    image.hidden = !unlocked;
    $('guide-locked').hidden = unlocked;
    image.removeAttribute('src');
    if (unlocked) {
      image.src = window.characters[key][page.role];
      image.alt = window.characters[key].name + '・' + page.label;
      image.classList.toggle('guide-pixel-art', index < 2);
    }
    $('guide-page').textContent = page.label + '　' + (index + 1) + ' / ' + pages.length;
    $('guide-unlock-hint').textContent = unlocked ? '左右にスワイプしてイラストを切り替え' : page.hint;
    $('guide-prev').disabled = index === 0;
    $('guide-next').disabled = index === pages.length - 1;
    [...$('guide-tabs').children].forEach((button, i) => {
      button.setAttribute('aria-pressed', String(index === i));
      button.setAttribute('aria-label', pages[i].label + (window.guideRecords.isUnlocked(key, pages[i].role) ? '' : '・未解放'));
    });
  }
  function route() {
    const match = /^#guide(?:\/([a-z]+))?$/.exec(location.hash);
    const canOpen = match && $('game').hidden && window.gameAssets.isReady;
    if (!canOpen) {
      if (!root.hidden) {
        root.hidden = true;
        background.forEach(el => { if (el) el.inert = false; });
        document.body.classList.remove('guide-is-open');
        window.scrollTo(0, scrollTop);
        (previousFocus || entry).focus();
      }
      return;
    }
    if (root.hidden) {
      previousFocus = document.activeElement;
      scrollTop = window.scrollY;
      root.hidden = false;
      background.forEach(el => { if (el) el.inert = true; });
      document.body.classList.add('guide-is-open');
    }
    key = match[1] && Object.hasOwn(window.characters, match[1]) ? match[1] : null;
    list.hidden = !!key;
    detail.hidden = !key;
    root.scrollTop = 0;
    if (key) {
      const profile = profiles[key];
      $('guide-name').textContent = window.characters[key].name;
      $('guide-title').textContent = profile.title;
      $('guide-profile').textContent = profile.text;
      $('guide-weapon').textContent = profile.weapon;
      $('guide-personality').textContent = profile.personality;
      $('guide-combat').textContent = profile.combat;
      showPage(0);
      $('guide-name').focus();
    } else $('guide-heading').focus();
  }
  entry.onclick = () => {
    if (!window.gameAssets.isReady || !$('game').hidden) return;
    navigate('#guide');
  };
  $('guide-close').onclick = () => navigate('');
  $('guide-back').onclick = () => navigate('#guide');
  $('guide-prev').onclick = () => showPage(index - 1);
  $('guide-next').onclick = () => showPage(index + 1);
  $('guide-art-stage').addEventListener('pointerdown', e => {
    if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
    swipe = { id: e.pointerId, x: e.clientX, y: e.clientY };
    $('guide-art-stage').setPointerCapture?.(e.pointerId);
  });
  $('guide-art-stage').addEventListener('pointerup', e => {
    if (!swipe || swipe.id !== e.pointerId) return;
    if ($('guide-art-stage').hasPointerCapture?.(e.pointerId)) $('guide-art-stage').releasePointerCapture(e.pointerId);
    const dx = e.clientX - swipe.x;
    const dy = e.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.3) showPage(index + (dx < 0 ? 1 : -1));
  });
  $('guide-art-stage').addEventListener('pointercancel', () => { swipe = null; });
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      navigate(key ? '#guide' : '');
    } else if (key && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      showPage(index + (e.key === 'ArrowRight' ? 1 : -1));
    }
  });
  window.addEventListener('popstate', route);
  window.addEventListener('hashchange', route);
  window.addEventListener('assetsready', () => { entry.disabled = false; route(); });
  window.characterGuide = {
    recordShown(character, role) {
      if (!window.gameAssets.isReady || document.hidden) return;
      window.guideRecords.unlock(character, role);
    }
  };
  route();
})();
