(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const weapons = {
    red: '手裏剣', blue: 'クナイ', green: '衝撃波',
    yuzu: '爆発クナイ', fuma: '風魔手裏剣', hiyori: '居合い'
  };

  // All read functions are pure. Values can be read from the actual game or
  // from a preview inheriting its settings with just one upgrade advanced.
  const basic = {
    pierce: { title: '貫通強化', metric: '通常敵への最大命中数', icon: 'pierce', unit: '体', read: g => 1 + g.pierce },
    count: { title: '手裏剣増加', metric: '同時に投げる枚数', icon: 'star', unit: '枚', read: g => g.count },
    power: { title: '威力増加', metric: '攻撃力', icon: 'blade', read: g => g.power },
    rate: { title: '発射間隔', metric: '次の攻撃まで', icon: 'clock', unit: '秒', read: g => g.fireInterval().toFixed(2) }
  };
  const variants = {
    blue: {
      count: { title: 'クナイの連投', metric: '2本同時 × 連投回数', icon: 'kunai', unit: '回', read: g => g.count }
    },
    green: {
      pierce: { title: '巻き込み強化', metric: '通常敵への最大命中数', icon: 'pierce', unit: '体', read: g => 2 + 2 * g.pierce },
      count: { title: '衝撃波の範囲', metric: '横幅', icon: 'wave', unit: 'px', read: g => 2 * g.waveHalfWidth() },
      power: { title: '威力増加', metric: '通常敵への着弾ダメージ', icon: 'blade', read: g => g.hitDamage({ weapon: 'wave', power: g.power }, { type: 'normal' }) }
    },
    yuzu: {
      pierce: { title: '爆発範囲', metric: '爆発半径', icon: 'blast', unit: 'px', read: g => g.explosionRadius() },
      count: { title: 'クナイの連射', metric: '1本ずつ連射', icon: 'kunai', unit: '本', read: g => g.count },
      power: { title: '爆発威力', metric: '爆心のダメージ', icon: 'blast', read: g => g.power + 1 },
      rate: { ...basic.rate, metric: '最後の1本からの待ち時間' }
    },
    fuma: {
      pierce: { title: '飛翔強化', metric: '飛翔速度', icon: 'flight', unit: 'px/秒', read: g => g.fumaSpeed() },
      count: { title: '手裏剣サイズ', metric: '風魔手裏剣の直径', icon: 'star', unit: 'px', read: g => g.fumaDiameter() },
      rate: { title: '構え速度', metric: '薙ぎ払い後の待ち時間', icon: 'clock', unit: '秒', read: g => g.fumaSetInterval().toFixed(2) }
    },
    hiyori: {
      pierce: { title: '衝撃波の範囲', metric: '最大幅', icon: 'wave', unit: 'px', read: g => g.hiyoriWidth({ stage: 1, rangeLevel: g.pierce }) },
      rate: { ...basic.rate, metric: '発射後の待ち時間', read: g => g.fireInterval().toFixed(1) }
    }
  };

  function setCharacter(key, assets) {
    $('upgradeTitle').textContent = assets.name + 'の' + weapons[key] + 'を強化';
    $('upgrade-portrait').src = assets.idle;
    $('upgrade-face').dataset.character = key;
    $('up-count').hidden = key === 'hiyori';
    $('hiyori-branches').hidden = key !== 'hiyori';
  }

  function comparison(current, after, maxed) {
    return maxed ? String(current) : current + ' → ' + after;
  }

  function updateRow(game, kind) {
    const spec = variants[game.character]?.[kind] || basic[kind];
    const button = $('up-' + kind);
    const maxed = game[kind] >= game.upgradeCap(kind);
    const next = Object.create(game);
    if (!maxed) next[kind] = game[kind] + 1;
    const current = spec.read(game);
    const after = spec.read(next);
    let metric = spec.metric;
    if (game.character === 'fuma' && kind === 'pierce') {
      const frames = g => Math.round(g.fumaTickInterval() * 60);
      metric += ' ／ 再命中 ' + comparison(frames(game), frames(next), maxed) + 'F';
    }
    if (game.character === 'yuzu' && kind === 'power') {
      metric += ' ／ 直撃 ' + comparison(game.power, next.power, maxed);
    }
    if (game.character === 'hiyori' && kind === 'rate' && game.hiyoriMode !== 'burst') {
      metric += ' ／ 溜め ' + comparison(game.hiyoriChargeInterval().toFixed(1), next.hiyoriChargeInterval().toFixed(1), maxed) + '秒';
    }
    button.querySelector('use').setAttribute('href', '#up-icon-' + spec.icon);
    button.querySelector('strong').textContent = spec.title;
    button.querySelector('small').textContent = metric;
    button.querySelector('.from').textContent = maxed ? '' : current + ' → ';
    button.querySelector('b').textContent = after + (spec.unit ? ' ' + spec.unit : '');
    button.querySelector('.upgrade-rank').textContent = maxed ? '最大' : 'Lv.' + game.upgradeLevel(kind);
    button.disabled = maxed;
  }

  function updateBranches(game) {
    const names = { charge: 'チャージ', burst: '連射' };
    $('branch-note').textContent = game.hiyoriMode
      ? 'この出撃の型：' + names[game.hiyoriMode]
      : '選んだ型は、この出撃中は変更できません';
    for (const branch of Object.keys(names)) {
      const button = $('up-' + branch);
      const locked = Boolean(game.hiyoriMode && game.hiyoriMode !== branch);
      const maxed = game.count >= game.upgradeCap('count');
      const level = game.upgradeLevel('count');
      button.disabled = locked || maxed;
      button.dataset.locked = String(locked);
      let value, note;
      if (locked) {
        value = '選択不可';
        note = names[game.hiyoriMode] + 'を選択済み';
      } else if (branch === 'charge') {
        const nextLevel = maxed ? level : level + 1;
        const seconds = Number((game.hiyoriChargeInterval() * nextLevel).toFixed(1));
        value = maxed ? '最大 · 2段階' : comparison(level, nextLevel, false) + ' 段階';
        note = seconds + '秒で' + (nextLevel === 1 ? '3' : '7') + '倍撃 ／ 最大幅・減衰なし';
      } else {
        value = maxed ? '最大 · 3連撃' : comparison(game.count, game.count + 1, false) + ' 連撃';
        note = game.count === 1 ? '初撃の0.08秒後に追撃' : '2撃目の0.02秒後に追撃';
      }
      $('value-' + branch).textContent = value;
      button.querySelector('small').textContent = note;
    }
  }

  function render(game) {
    for (const kind of Object.keys(basic)) {
      if (kind !== 'count' || game.character !== 'hiyori') updateRow(game, kind);
    }
    if (game.character === 'hiyori') updateBranches(game);
  }

  window.upgradeMenu = { setCharacter, render };
})();
