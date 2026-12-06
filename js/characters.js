window.characters = {
  red: {
    name: 'りんね',
    idle: 'image/idle-transparent_small.png',
    curious: 'image/curious-transparent_small.png',
    rear: 'image/rinne-rear_small.png',
    start: 'image/start-cutscene.png',
    gameover: 'image/gameover-cutscene.png',
    bom: 'image/bom-cutin.png'
  },
  blue: {
    name: 'さくら',
    idle: 'image/blue/idle_small.png',
    curious: 'image/blue/curious_small.png',
    rear: 'image/blue/rear_small.png',
    start: 'image/blue/start.png',
    gameover: 'image/blue/gameover.png',
    bom: 'image/blue/bom.png'
  }
};
window.characters.green = {
  name: 'ゆうぎり',
  idle: 'image/green/idle_small.png',
  curious: 'image/green/curious_small.png',
  rear: 'image/green/rear-pixel_small.png',
  start: 'image/green/start.png',
  bom: 'image/green/bom.png',
  gameover: 'image/green/gameover.png'
};
window.characters.yuzu = {
  name: 'ゆず',
  idle: 'image/yuzu/idle_small.png',
  curious: 'image/yuzu/curious_small.png',
  rear: 'image/yuzu/rear_small.png',
  start: 'image/yuzu/start.png',
  gameover: 'image/yuzu/gameover.png',
  bom: 'image/yuzu/bom.png'
};
window.characters.fuma = {
  name: 'さくや',
  idle: 'image/fuma/idle_small.png',
  curious: 'image/fuma/curious_small.png',
  rear: 'image/fuma/rear_small.png',
  start: 'image/fuma/start.png',
  bom: 'image/fuma/bom.png',
  gameover: 'image/fuma/gameover.png'
};
window.characters.hiyori = { name: 'ひより', idle: 'image/hiyori/idle_small.png', curious: 'image/hiyori/curious_small.png', rear: 'image/hiyori/rear_small.png', start: 'image/hiyori/start.png?v=20261202-final', bom: 'image/hiyori/bom.png?v=20261202-final', gameover: 'image/hiyori/gameover.png?v=20261202-final' };
window.selectedCharacter = 'red';
for (const key of ['red', 'blue', 'green', 'yuzu', 'fuma', 'hiyori']) {
  document.getElementById('select-' + key).onclick = () => {
    if (window.gameAssets?.isReady === false || !document.getElementById('game').hidden) {
      return;
    }
    window.selectedCharacter = key;
    for (const k of ['red', 'blue', 'green', 'yuzu', 'fuma', 'hiyori']) {
      document.getElementById('select-' + k).setAttribute('aria-pressed', String(k === key));
    }
    document.getElementById('characterInfo').textContent = (() => {
      if (key === 'hiyori') {
        return '居合い衝撃波 · 距離で減衰 · チャージ／連射を選択強化';
      } else if (key === 'fuma') {
        return '風魔手裏剣 · 長押しで右薙ぎ払い／未タップで自動射出 · 無限貫通';
      } else if (key === 'yuzu') {
        return '爆発クナイ · 直撃1＋爆発 · 爆発範囲Lv.3まで';
      } else if (key === 'green') {
        return '衝撃波 · 着弾時3倍 · 威力Lv.3まで · 巻き込み2→4→6体';
      } else if (key === 'blue') {
        return '2本同時×最大3連投 · 威力Lv.1まで';
      } else {
        return '手裏剣 · 威力Lv.2まで · 神力蓄積2倍（ボス除く）';
      }
    })();
    document.body.dataset.character = key;
    window.dispatchEvent(new CustomEvent('characterchange'));
  };
}
