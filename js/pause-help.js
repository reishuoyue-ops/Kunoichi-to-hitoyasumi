(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const instructions = {
    red: {
      weapon: '手裏剣',
      action: '正面に手裏剣を自動で投げる。',
      trait: 'ボス以外の撃破で、神力の蓄積が2倍。',
      stats: [
        '発射間隔は0.40 → 0.32 → 0.24秒。',
        '手裏剣は1 → 2 → 3枚を同時に投げる。',
        '命中数は1 → 2 → 3体。攻撃力は1 → 2 → 3。'
      ]
    },
    blue: {
      weapon: 'クナイ',
      action: 'クナイを2本ずつ自動で投げる。',
      trait: '連投を強化すると、2本ずつ続けて投げる。',
      stats: [
        '発射間隔は0.70 → 0.60 → 0.50 → 0.40秒。',
        '連投は1 → 2 → 3回。',
        'クナイ1本の命中数は1 → 2 → 3体。攻撃力は1 → 2。'
      ]
    },
    green: {
      weapon: '衝撃波',
      action: '正面に衝撃波を自動で放つ。',
      trait: '横幅と巻き込みを強化すると、敵をまとめて攻撃できる。',
      stats: [
        '発射間隔は0.70 → 0.60秒。衝撃波の横幅は30 → 60 → 90px。',
        '巻き込む敵は2 → 4 → 6体。',
        '命中時は攻撃力の3倍。紫盾は倍率をかけた後に軽減。'
      ]
    },
    yuzu: {
      weapon: '爆発クナイ',
      action: '自動で投げるクナイが、命中時に爆発。',
      trait: '爆心に近いほど強い。僧侶には直撃が有効。',
      stats: [
        '発射後の待ち時間は0.60 → 0.50秒。強化で最大3連射（各0.1秒間隔）。',
        '直撃1 → 2 → 3、爆心2 → 3 → 4ダメージ。半径は50 → 80 → 110 → 140px。',
        '爆風は半径の3分の1ごとに100% → 75% → 50%（切り上げ）。直撃した敵への爆風は100%。紫盾の軽減は直撃と爆風で個別に処理。'
      ]
    },
    fuma: {
      weapon: '風魔手裏剣',
      action: '押したまま右に薙ぎ払う。離すと正面へ射出。',
      trait: '未入力時は自動射出。PCではスペースキーでも操作できる。',
      stats: [
        '薙ぎ払いは半径185px、0.5秒。次の薙ぎ払いまでは0.70 → 0.50秒。',
        '直径は100 → 150 → 200px。飛翔速度は180 → 220 → 260px/秒。再命中間隔は12 → 10 → 8フレーム（60fps）。',
        '薙ぎ払いも飛翔も通常ダメージの2倍。飛翔中は貫通を消費しない。'
      ]
    },
    hiyori: {
      weapon: '居合い',
      action: '正面に居合いの衝撃波を自動で放つ。',
      trait: 'ボス撃破後にチャージか連射を選べる。選んだ型は出撃中固定。',
      stats: [
        '発射後の待ち時間は1.2 → 1.0 → 0.8秒。幅は60pxから80 → 100 → 120pxまで広がる。通常は最大4体に命中。',
        '通常は攻撃力の4倍から120pxごとに0.8倍分減衰（最低1）。連射は0.08秒後、さらに0.02秒後に追撃。追撃は幅70%、3倍から0.6倍分ずつ減衰。',
        'チャージは1段階が1.0 → 0.8 → 0.6秒。1段階で3倍、2段階で7倍の補正。最大幅・距離減衰なし・速度2倍で、最大7／10体に命中。'
      ]
    }
  };

  function render(game, name) {
    const { weapon, action, trait, stats } = instructions[game.character];
    $('pause-character').textContent = name + ' ／ ' + weapon;
    $('pause-action').textContent = action;
    $('pause-trait').textContent = trait;
    if (game.character === 'hiyori' && game.hiyoriMode === 'charge') {
      $('pause-action').textContent = '長押しで溜め、離して発射。スペースキーでも操作できる。';
      $('pause-trait').textContent = '移動しながら溜められる。1段階まで溜まる前に離すと通常攻撃。';
    } else if (game.character === 'hiyori' && game.hiyoriMode === 'burst') {
      $('pause-action').textContent = '居合いから白い追撃へ、自動で' + game.count + '連撃。';
      $('pause-trait').textContent = '最後の追撃から、次の居合いまでの待ち時間を数える。';
    }
    stats.forEach((stat, index) => {
      $('pause-stat-' + (index + 1)).textContent = stat;
    });
    for (const id of ['pause-enemies', 'pause-divine', 'pause-numbers']) $(id).open = false;
  }

  window.battlePauseGuide = { render };
})();
