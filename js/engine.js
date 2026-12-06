(function(root) {
  const noticeStyles = {
    info: { duration: 1.25, priority: 0 },
    opening: { duration: .8, priority: 1 },
    reinforcement: { duration: 1, priority: 2 },
    boss: { duration: 1.5, priority: 3 },
    breach: { duration: 1.5, priority: 4 },
    result: { duration: 0, priority: 5 }
  };
  const defenseLineY = 575;
  const fumaHandY = 620;
  const fumaBladeMargin = 10;
  const nodePerspective = typeof module !== 'undefined' && module.exports ? require('./perspective.js') : null;

  function fumaBladeX(center, offset, y, radius) {
    const perspective = nodePerspective || root.BattlePerspective;
    const scale = perspective.depthScale(y);
    const halfSpan = Math.min(240, (240 - fumaBladeMargin) / scale - radius);
    const left = 240 - halfSpan;
    const right = 240 + halfSpan;
    const anchor = Math.max(left, Math.min(right, center));
    const room = offset < 0 ? anchor - left : right - anchor;
    const distance = Math.abs(offset);
    const easing = Math.min(24, room);
    const straight = room - easing;
    if (distance <= straight) return anchor + offset;
    if (easing === 0) return anchor;
    const bend = room - easing * Math.exp((straight - distance) / easing);
    return anchor + Math.sign(offset) * bend;
  }

  function buildFumaOrbit(originX, direction, radius) {
    const perspective = nodePerspective || root.BattlePerspective;
    const roadTop = perspective.project(240, 0).y;
    const roadStretch = (perspective.line - roadTop) / perspective.line;
    const turnY = (radius + 8) / roadStretch;
    const points = [{ x: originX, y: fumaHandY, distance: 0 }];
    const steps = 96;
    for (let i = 1; i <= steps; i++) {
      const angle = 2 * Math.PI * i / steps;
      const rise = (1 - Math.cos(angle)) / 2;
      const y = fumaHandY + (turnY - fumaHandY) * rise;
      const offset = i === steps ? 0 : direction * 60 * Math.sin(angle);
      const x = fumaBladeX(originX, offset, y, radius);
      const previous = points[i - 1];
      points.push({ x, y, distance: previous.distance + Math.hypot(x - previous.x, y - previous.y) });
    }
    return points;
  }

  class DefenseGame {
    static hitFlashDuration = .1;

    constructor(random = Math.random) {
      this.random = random;
      this.reset();
    }

    reset(character = 'red') {
      Object.assign(this, {
        character,
        hiyoriMode: null,
        hiyoriHeld: false,
        hiyoriCharge: 0,
        hiyoriReleaseGlowUntil: 0,
        hiyoriResumeAt: 0,
        fumaHeld: false,
        fumaReleasePending: false,
        fumaResumeAt: 0,
        burstDelay: null,
        burstRemaining: 0,
        time: 0,
        healClock: 0,
        score: 0,
        damage: 0,
        level: 1,
        pierce: 0,
        count: 1,
        power: 1,
        rate: 0,
        divine: 0,
        divineProgress: 0,
        cutIn: 0,
        upgradePending: false,
        bombFlash: 0,
        bosses: 0,
        nextBoss: 20,
        spawn: 1,
        nextFormation: 35,
        shot: 0,
        player: 240,
        target: 240,
        enemies: [],
        bullets: [],
        effects: [],
        hitEnemies: new Set(),
        over: false,
        paused: false,
        bossActive: false,
        pendingBoss: null,
        notice: '防衛開始',
        noticeKind: 'opening',
        noticeTime: noticeStyles.opening.duration,
        flash: 0
      });
    }

    difficulty() {
      return 1 + Math.floor(this.score / 600);
    }

    difficultyTime() {
      return (this.difficulty() - 1) * 20;
    }

    blockerChance() {
      if (this.difficulty() < 8) {
        return 0;
      } else {
        return Math.min(.25, .04 + (this.difficulty() - 8) * .015);
      }
    }

    enemySpawnRates() {
      const difficulty = this.difficulty();
      if (difficulty === 1) return { normal: 1 };
      if (difficulty === 2) return { normal: .22, weaver: .78 };

      const t = this.difficultyTime();
      const armored = Math.min(.25, .05 + (difficulty - 3) * .03);
      const blocker = this.blockerChance();
      const runner = difficulty < 4 ? 0 : Math.max(.08, .20 - blocker);
      // Preserve the agreed transition of weavers through difficulties 3–7.
      const previousArmor = Math.min(.32, .18 + (t - 40) / 650);
      const weaver = Math.min(.30, Math.max(.20, .52 - previousArmor));
      const diagonal = Math.min(difficulty === 3 ? .48 : .28,
        Math.max(0, 1 - armored - blocker - runner - weaver));
      const normal = Math.max(0, 1 - armored - blocker - runner - weaver - diagonal);
      return { blocker, armored, runner, diagonal, weaver, normal };
    }

    announce(message, kind = 'info') {
      const { duration, priority } = noticeStyles[kind];
      if (this.noticeTime > 0 && noticeStyles[this.noticeKind].priority > priority) return;
      this.notice = message;
      this.noticeKind = kind;
      this.noticeTime = duration;
    }

    spawnEnemy(boss = false, options = {}) {
      const t = this.difficultyTime();
      const roll = this.random();
      let type = options.type || 'normal';
      if (!boss && !options.type) {
        let cumulative = 0;
        for (const [candidate, probability] of Object.entries(this.enemySpawnRates())) {
          cumulative += probability;
          if (roll < cumulative) {
            type = candidate;
            break;
          }
        }
      }
      const x = options.x ?? (boss ? 240 : 45 + this.random() * 390);
      let hp;
      if (boss) {
        hp = this.pendingBoss?.hp ?? 35 + this.bosses * 24;
      } else {
        hp = Math.min(4, 1 + Math.floor(t / 65));
      }
      const power = this.power;
      const armorHits = 5 + Math.min(5, Math.floor(t / 60)) + Math.floor(Math.min(5, this.level) / 2);
      const armorHp = power * armorHits;
      let speed;
      if (boss) {
        speed = Math.min(22, 10 + this.bosses * 2);
      } else {
        speed = Math.min(78, 30 + t * .24) + this.random() * 10;
      }
      const bonus = Math.floor(this.difficulty() / 10);
      let baseHp;
      if (boss) {
        baseHp = hp;
      } else if (type === 'armored') {
        baseHp = armorHp;
      } else if (type === 'blocker') {
        baseHp = 3;
      } else if (type === 'priest') {
        baseHp = 2;
      } else if (type === 'runner') {
        baseHp = 1;
      } else {
        baseHp = hp;
      }
      let enemyHp;
      if (boss && this.pendingBoss) {
        enemyHp = this.pendingBoss.hp;
      } else {
        enemyHp = baseHp + bonus;
      }
      let enemyMax;
      if (boss && this.pendingBoss) {
        enemyMax = this.pendingBoss.max;
      } else {
        enemyMax = baseHp + bonus;
      }
      this.enemies.push({
        x,
        baseX: x,
        y: options.y ?? -35,
        r: boss ? 37 : type === 'armored' ? 21 : 16,
        hp: enemyHp,
        max: enemyMax,
        boss,
        type,
        speed: type === 'armored' ? speed * .58 : type === 'blocker' ? speed * .5 : speed,
        age: 0,
        entranceDuration: 1,
        vx: (this.random() < .5 ? -1 : 1) * (35 + Math.min(40, t * .25)),
        phase: this.random() * 6.28
      });
      if (!boss && type === 'blocker') {
        const shield = this.enemies[this.enemies.length - 1];
        this.enemies.push({
          ...shield,
          type: 'priest',
          y: shield.y - 50,
          hp: 2 + bonus,
          max: 2 + bonus,
          r: 16
        });
      }
      if (boss) {
        const returning = !!this.pendingBoss;
        this.pendingBoss = null;
        this.bossActive = true;
        this.announce(returning ? 'ボス再出現（HP引き継ぎ）' : 'ボス出現', 'boss');
      }
    }

    formation() {
      const t = this.difficultyTime();
      let count;
      if (t >= 90) {
        count = 4;
      } else {
        count = 3;
      }
      const spacing = 76;
      const start = 70 + this.random() * 90;
      for (let i = 0; i < count; i++) {
        this.spawnEnemy(false, {
          type: t >= 100 && i === 0 ? 'armored' : 'diagonal',
          x: start + i * spacing,
          y: -35 - i * 36
        });
      }
      this.announce('増援出現！', 'reinforcement');
    }

    moveEnemy(e, dt) {
      const previousAge = e.age || 0;
      e.age = previousAge + dt;
      // The gate animation moves continuously on the entrance clock. Start
      // the original route half a second later, preserving its movement steps.
      const delay = Math.max(0, (e.entranceDuration || 0) - .5);
      let travelDt = dt;
      if (previousAge < delay - 1e-9) {
        travelDt = e.age <= delay + 1e-9 ? 0 : e.age - delay;
      }
      const travelAge = (e.travelAge ?? Math.max(0, previousAge - delay)) + travelDt;
      e.travelAge = travelAge;
      let multiplier = 1;
      if (e.type === 'runner' && travelAge > 1.2) {
        const cycle = (travelAge - 1.2) % 2.8;
        multiplier = (() => {
          if (cycle < .5) {
            return .55;
          } else if (cycle < 1.3) {
            return 2.2;
          } else {
            return 1;
          }
        })();
      }
      e.y += e.speed * travelDt * multiplier;
      if (e.boss) {
        const routeTime = this.time - (e.age - travelAge);
        e.x = 240 + Math.sin(routeTime * (1.2 + Math.min(.8, this.bosses * .12))) * (125 + Math.min(35, this.bosses * 5));
      } else if (e.type === 'weaver') {
        e.x = Math.max(22, Math.min(458, e.baseX + Math.sin(travelAge * 2.1 + e.phase) * 55));
      } else if (e.type === 'diagonal') {
        e.x += e.vx * travelDt;
        if (e.x < 22) {
          e.x = 22;
          e.vx = Math.abs(e.vx);
        }
        if (e.x > 458) {
          e.x = 458;
          e.vx = -Math.abs(e.vx);
        }
      }
    }

    upgradeLevel(kind) {
      return this[kind] - (['count', 'power'].includes(kind) ? 1 : 0);
    }

    upgradeCap(kind) {
      if (this.character === 'hiyori') return { pierce: 2, count: 3, power: 3, rate: 2 }[kind];
      if (this.character === 'fuma') {
        return {
          pierce: 2,
          count: 3,
          power: 3,
          rate: 2
        } [kind];
      }
      if (this.character === 'yuzu') {
        return {
          pierce: 3,
          count: 3,
          power: 3,
          rate: 1
        } [kind];
      }
      if (this.character === 'green') {
        return {
          pierce: 2,
          count: 3,
          power: 4,
          rate: 1
        } [kind];
      }
      if (kind === 'rate' && this.character === 'blue') {
        return 3;
      }
      if (kind === 'power') {
        if (this.character === 'blue') {
          return 2;
        } else {
          return 3;
        }
      } else if (kind === 'count') {
        return 3;
      } else {
        return 2;
      }
    }

    maxed() {
      return ['pierce', 'count', 'power', 'rate'].every(k => this[k] === this.upgradeCap(k));
    }

    chooseUpgrade(kind) {
      let branch = null;
      if (this.character === 'hiyori') {
        if (kind === 'charge' || kind === 'burst') {
          branch = kind;
          if (this.hiyoriMode && this.hiyoriMode !== branch) return false;
          kind = 'count';
        } else if (kind === 'count') return false;
      }
      const limits = {
        pierce: 2,
        count: 3,
        power: 3,
        rate: 2
      };
      if (!this.upgradePending || this.over || !Object.hasOwn(limits, kind) || this[kind] >= this.upgradeCap(kind)) {
        return false;
      }
      if (branch) this.hiyoriMode = branch;
      this[kind] += 1;
      this.level++;
      this.upgradePending = false;
      if (this.character === 'fuma') {
        this.cancelFumaInput();
        this.fumaResumeAt = Math.max(this.fumaResumeAt, this.time + .30);
      }
      if (this.character === 'hiyori') {
        this.cancelHiyoriInput();
        this.burstRemaining = 0;
        this.burstDelay = null;
        this.hiyoriResumeAt = this.time + .30;
        this.announce(({ pierce: '範囲', count: this.hiyoriMode === 'charge' ? 'チャージ' : '連射', power: '威力', rate: '発射間隔' })[kind] + ' 強化！');
        return true;
      }
      this.announce((this.character === 'fuma' ? {
        pierce: '飛翔',
        count: 'サイズ',
        power: '威力',
        rate: '構え速度'
      } [kind] : this.character === 'yuzu' ? {
        pierce: '爆発範囲',
        count: 'クナイ数',
        power: '爆発威力',
        rate: '連射速度'
      } [kind] : this.character === 'green' && kind === 'count' ? '衝撃波の範囲' : {
        pierce: '貫通',
        count: '手裏剣数',
        power: '威力',
        rate: '連射速度'
      } [kind]) + ' 強化！');
      return true;
    }

    useBomb() {
      if (this.cutIn > 0 || this.divine < 1 || this.paused || this.over || this.upgradePending) {
        return false;
      }
      this.spendDivine(1);
      for (const e of this.enemies) {
        if (this.enemyEntering(e)) continue;
        if (e.boss && e.hp > 0) {
          e.hp /= 2;
        } else if (e.hp > 0 && e.y + e.r >= 0 && e.y - e.r <= 720) {
          e.hp = 0;
          this.defeat(e);
        }
      }
      this.enemies = this.enemies.filter(e => e.hp > 0);
      this.cutIn = .9;
      this.bombFlash = .55;
      this.announce('爆裂玉！');
      return true;
    }

    fireInterval() {
      if (this.character === 'hiyori') return [1.2, 1.0, .8][this.rate];
      if (this.character === 'yuzu') {
        return [.60, .50][this.rate];
      }
      if (this.character === 'green') {
        return [.70, .60][this.rate];
      }
      return (this.character === 'blue' ? [.70, .60, .50, .40] : [.40, .32, .24])[this.rate];
    }

    explosionRadius() {
      return [50, 80, 110, 140][this.pierce];
    }

    waveHalfWidth() {
      return [15, 30, 45][this.count - 1];
    }

    enemyEntering(e) {
      return !!e.entranceDuration && (e.age || 0) + 1e-9 < e.entranceDuration;
    }

    hitsEnemy(b, e) {
      if (this.enemyEntering(e)) return false;
      if (b.weapon === 'iai') {
        const y = Math.max(Math.min(b.previousY, b.y), Math.min(Math.max(b.previousY, b.y), e.y));
        const width = this.hiyoriWidth(b, y) / 2;
        return Math.hypot(Math.max(0, Math.abs(b.x - e.x) - width), e.y - y) < e.r + 7;
      }
      if (b.weapon === 'wave') {
        return Math.hypot(Math.max(0, Math.abs(b.x - e.x) - b.halfWidth), b.y - e.y) < e.r + 7;
      } else {
        return Math.hypot(b.x - e.x, b.y - e.y) < e.r + 7;
      }
    }

    fire() {
      if (this.character === 'hiyori') { this.fireHiyori(); return; }
      if (this.character === 'fuma') {
        this.updateFumaInput();
        return;
      }
      if (this.character === 'green') {
        this.bullets.push({
          x: this.player,
          y: 620,
          vx: 0,
          vy: -460,
          weapon: 'wave',
          halfWidth: this.waveHalfWidth(),
          power: this.power,
          remaining: 2 + 2 * this.pierce,
          hits: new Set()
        });
        return;
      }
      let n;
      if (this.character === 'blue') {
        n = 2;
      } else if (this.character === 'yuzu') {
        n = 1;
      } else {
        n = this.count;
      }
      for (let i = 0; i < n; i++) {
        const angle = (i - (n - 1) / 2) * (this.character === 'yuzu' ? .07 : this.character === 'blue' ? .10 : .14);
        this.bullets.push({
          x: this.player,
          y: 620,
          vx: Math.sin(angle) * 320,
          vy: -Math.cos(angle) * 460,
          weapon: this.character === 'yuzu' ? 'explosive' : this.character === 'blue' ? 'kunai' : 'shuriken',
          power: this.character === 'yuzu' ? 1 : this.power,
          explosionMultiplier: this.character === 'yuzu' ? this.power : 1,
          explosionRadius: this.explosionRadius(),
          remaining: 1 + this.pierce,
          hits: new Set()
        });
      }
    }
    cancelHiyoriInput() {
      this.hiyoriHeld = false;
      this.hiyoriCharge = 0;
    }

    setHiyoriHeld(held) {
      if (this.character !== 'hiyori' || this.hiyoriMode !== 'charge') return;
      if (this.over || this.paused || this.upgradePending || this.cutIn > 0) {
        this.cancelHiyoriInput();
        return;
      }
      const releasing = this.hiyoriHeld && !held;
      this.hiyoriHeld = !!held;
      if (releasing) {
        if (this.shot <= 1e-9 && this.time + 1e-9 >= this.hiyoriResumeAt) {
          const stage = Math.min(this.count - 1, Math.floor(this.hiyoriCharge + 1e-9));
          this.fireHiyori(stage);
          if (stage > 0) this.hiyoriReleaseGlowUntil = this.time + .18;
          this.shot = this.fireInterval();
        }
        this.hiyoriCharge = 0;
      }
    }

    hiyoriChargeInterval() {
      return [1.0, .8, .6][this.rate];
    }
    hiyoriWidth(b, y = b.y) {
      const max = [80, 100, 120][b.rangeLevel];
      const width = b.stage > 0 ? max : 60 + (max - 60) * Math.min(1, Math.max(0, (b.startY - y) / (b.startY - 100)));
      return width * (b.stage === 0 && b.comboIndex > 0 ? .7 : 1);
    }

    fireHiyori(stage = 0, comboIndex = 0) {
      const b = {
        weapon: 'iai', x: this.player, y: 620, previousY: 620, startY: 620,
        vx: 0, vy: stage > 0 ? -920 : -460,
        power: this.power, rangeLevel: this.pierce, stage, comboIndex,
        remaining: 4 + stage * 3, hits: new Set()
      };
      b.halfWidth = this.hiyoriWidth(b) / 2;
      this.bullets.push(b);
    }

    updateHiyori(dt) {
      this.shot = Math.max(0, this.shot - dt);
      if (this.time + 1e-9 < this.hiyoriResumeAt) return;
      if (this.hiyoriMode === 'charge') {
        if (this.hiyoriHeld) {
          if (this.shot <= 1e-9) this.hiyoriCharge = Math.min(this.count - 1, this.hiyoriCharge + dt / this.hiyoriChargeInterval());
          return;
        }
      }
      if (this.burstDelay !== null) {
        this.burstDelay -= dt;
        if (this.burstDelay <= 1e-9) {
          this.fireHiyori(0, this.count - this.burstRemaining);
          this.burstRemaining--;
          this.burstDelay = this.burstRemaining > 0 ? this.burstDelay + .02 : null;
          if (this.burstRemaining === 0) this.shot = this.fireInterval();
        }
      }
      if (this.shot <= 1e-9) {
        this.fireHiyori();
        this.shot = this.fireInterval();
        this.burstRemaining = this.hiyoriMode === 'burst' ? this.count - 1 : 0;
        this.burstDelay = this.burstRemaining > 0 ? .08 : null;
        this.shot += this.burstRemaining > 0 ? .08 + .02 * (this.burstRemaining - 1) : 0;
      }
    }

    fumaDiameter() {
      return [100, 150, 200][this.count - 1];
    }

    fumaSweepRadius() {
      return 185;
    }

    fumaSweepPoint(angle, radius, startSide) {
      const reach = this.fumaSweepRadius();
      const y = fumaHandY - Math.sin(angle) * reach;
      const x = fumaBladeX(this.player, startSide * Math.cos(angle) * reach, y, radius);
      return { x, y };
    }

    fumaSpeed() {
      return 360;
    }

    fumaTickInterval() {
      return [9, 6, 4][this.pierce] / 60;
    }

    fumaSetInterval() {
      return [.50, .40, .30][this.rate];
    }

    setFumaHeld(held) {
      if (this.character !== 'fuma') return;
      if (this.over || this.paused || this.upgradePending || this.cutIn > 0) {
        this.cancelFumaInput();
        return;
      }
      const wasHeld = this.fumaHeld;
      this.fumaHeld = !!held;
      const flying = this.bullets.some(b => b.weapon === 'fuma' && b.phase === 'flight' && !b.dead);
      if (wasHeld && !held && !flying && this.time + 1e-9 >= this.fumaResumeAt) this.fumaReleasePending = true;
    }

    cancelFumaInput() {
      this.fumaHeld = false;
      this.fumaReleasePending = false;
      // Interruptions clear held/release input. A flying weapon remains; idle auto-fire resumes only when gameplay resumes.
      this.bullets = this.bullets.filter(b => b.weapon !== 'fuma' || b.phase === 'flight');
    }

    updateFumaInput() {
      if (this.time + 1e-9 < this.fumaResumeAt) {
        this.fumaReleasePending = false;
        return;
      }
      const weapon = this.bullets.find(b => b.weapon === 'fuma' && !b.dead);
      if (weapon?.phase === 'flight') {
        this.fumaReleasePending = false;
        return;
      }
      if (this.fumaReleasePending) {
        this.fumaReleasePending = false;
        this.launchFuma();
      } else if (!weapon) {
        if (this.fumaHeld) {
          this.startFuma();
        } else {
          this.launchFuma();
        }
      }
    }

    startFuma() {
      const b = {
        weapon: 'fuma',
        phase: 'sweep',
        age: 0,
        radius: this.fumaDiameter() / 2,
        power: this.power,
        speed: this.fumaSpeed(),
        tickInterval: this.fumaTickInterval(),
        sweepHits: new Set(),
        nextHits: new Map(),
        dead: false
      };
      this.beginFumaLeg(b);
      this.bullets.push(b);
    }

    beginFumaLeg(b) {
      b.phase = 'sweep';
      b.sweepStartSide = this.fumaTargetSide(enemy => defenseLineY - (enemy.y + enemy.r)) || -1;
      b.age = 0;
      b.sweepHits.clear();
      b.radius = this.fumaDiameter() / 2;
      b.power = this.power;
      const start = this.fumaSweepPoint(0, b.radius, b.sweepStartSide);
      b.x = start.x;
      b.y = start.y;
      // Reset the collision segment when a new sweep starts on either side.
      b.previousX = b.x;
      b.previousY = b.y;
    }

    fumaTargetSide(distanceToTarget) {
      let offsetToNearest = 0;
      let nearestDistance = Infinity;
      for (const enemy of this.enemies) {
        if (enemy.hp <= 0 || this.enemyEntering(enemy)) continue;
        const distance = distanceToTarget(enemy);
        if (distance < nearestDistance) {
          offsetToNearest = enemy.x - this.player;
          nearestDistance = distance;
        }
      }
      return Math.sign(offsetToNearest);
    }

    launchFuma() {
      const targetSide = this.fumaTargetSide(enemy => Math.hypot(enemy.x - this.player, enemy.y - fumaHandY));
      const direction = targetSide || (this.player <= 240 ? 1 : -1);
      const radius = this.fumaDiameter() / 2;
      const handX = fumaBladeX(this.player, 0, fumaHandY, radius);
      this.bullets = this.bullets.filter(b => b.weapon !== 'fuma');
      this.bullets.push({
        weapon: 'fuma',
        phase: 'flight',
        age: 0,
        x: handX,
        y: fumaHandY,
        previousX: handX,
        previousY: fumaHandY,
        orbit: buildFumaOrbit(handX, direction, radius),
        flightDistance: 0,
        orbitIndex: 1,
        caught: false,
        radius,
        power: this.power,
        speed: this.fumaSpeed(),
        tickInterval: this.fumaTickInterval(),
        sweepHits: new Set(),
        nextHits: new Map(),
        dead: false
      });
    }

    moveFuma(b, dt) {
      b.previousX = b.x;
      b.previousY = b.y;
      if (b.phase === 'sweep') {
        b.age = Math.min(.50, b.age + dt);
        const progress = b.age / .50;
        const angle = Math.PI * progress;
        const point = this.fumaSweepPoint(angle, b.radius, b.sweepStartSide);
        b.x = point.x;
        b.y = point.y;
      } else if (b.phase === 'rest') {
        b.age += dt;
        b.x = this.player;
        b.y = fumaHandY;
        b.previousX = b.x;
        b.previousY = b.y;
      } else {
        this.moveFumaFlight(b, dt);
      }
    }

    moveFumaFlight(b, dt) {
      const { orbit } = b;
      const last = orbit.length - 1;
      const totalDistance = orbit[last].distance;
      const step = b.speed * dt;
      b.flightDistance = Math.min(totalDistance, b.flightDistance + step);
      while (b.orbitIndex < last && orbit[b.orbitIndex].distance < b.flightDistance) b.orbitIndex++;
      const from = orbit[b.orbitIndex - 1];
      const to = orbit[b.orbitIndex];
      const fraction = (b.flightDistance - from.distance) / (to.distance - from.distance);
      const x = from.x + (to.x - from.x) * fraction;
      const y = from.y + (to.y - from.y) * fraction;

      // Ease into the current hand position over the last 140px. If the hand
      // moves farther, finish the catch at the same speed before reusing it.
      const catchProgress = Math.max(0, 1 - (totalDistance - b.flightDistance) / 140);
      const follow = catchProgress * catchProgress * (3 - 2 * catchProgress);
      const handX = fumaBladeX(this.player, 0, fumaHandY, b.radius);
      const targetX = fumaBladeX(x + (handX - orbit[0].x) * follow, 0, y, b.radius);
      const gap = Math.hypot(targetX - b.x, y - b.y);
      if (gap <= step + 1e-9) {
        b.x = targetX;
        b.y = y;
        b.caught = b.flightDistance === totalDistance;
      } else {
        b.x += (targetX - b.x) * step / gap;
        b.y += (y - b.y) * step / gap;
      }
    }

    finishFumaPhase(b) {
      if (b.phase === 'flight' && b.caught) {
        b.dead = true;
        this.fumaResumeAt = Math.max(this.fumaResumeAt, this.time + this.fumaSetInterval());
      } else if (b.phase === 'sweep' && b.age >= .50 - 1e-9) {
        // A harmless wait separates consecutive sweeps.
        b.phase = 'rest';
        b.age = 0;
        b.x = this.player;
        b.y = fumaHandY;
        b.previousX = b.x;
        b.previousY = b.y;
      } else if (b.phase === 'rest' && b.age >= this.fumaSetInterval() - 1e-9 && this.fumaHeld) {
        this.beginFumaLeg(b);
      }
    }

    fumaTouches(b, e) {
      const dx = b.x - b.previousX;
      const dy = b.y - b.previousY;
      const length = dx * dx + dy * dy;
      let t;
      if (length) {
        t = Math.max(0, Math.min(1, ((e.x - b.previousX) * dx + (e.y - b.previousY) * dy) / length));
      } else {
        t = 0;
      }
      return Math.hypot(e.x - (b.previousX + t * dx), e.y - (b.previousY + t * dy)) <= e.r + b.radius;
    }

    hitFuma(b, e) {
      if (this.enemyEntering(e)) return;
      if (b.phase === 'rest') return;
      if (!this.fumaTouches(b, e)) {
        return;
      }
      if (b.phase === 'sweep') {
        if (b.sweepHits.has(e)) {
          return;
        }
        b.sweepHits.add(e);
      } else {
        if (this.time + 1e-9 < (b.nextHits.get(e) ?? -Infinity)) {
          return;
        }
        b.nextHits.set(e, this.time + b.tickInterval);
      }
      // Apply the damage multiplier after the normal attack/armor calculation.
      const multiplier = b.phase === 'flight' ? 2 : 3;
      this.damageWithImpact(e, this.hitDamage({ power: b.power }, e) * multiplier);
      if (e.hp <= 0) {
        this.defeat(e);
      }
    }

    breach(e) {
      const previousDamage = this.damage;
      this.damage = Math.min(3, this.damage + (e.boss ? 2 : 1));
      this.flash = .35;
      if (e.boss) {
        this.pendingBoss = {
          hp: e.hp,
          max: e.max
        };
        this.bossActive = false;
        this.nextBoss = this.time + 2;
      }
      e.hp = 0;
      if (this.damage >= 3) {
        this.over = true;
        this.announce('GAME OVER', 'result');
      } else {
        const label = e.boss ? 'ボスが防衛線を突破' : '防衛線突破';
        this.announce(label + '　ライフ −' + (this.damage - previousDamage), 'breach');
      }
    }

    addScore(points, boss = false) {
      this.score += points;
      if (this.divine >= 2) {
        return;
      }
      this.divineProgress += this.character === 'red' && !boss ? points * 2 : points;
      while (this.divineProgress >= 5000 && this.divine < 2) {
        this.divineProgress -= 5000;
        this.divine++;
      }
      if (this.divine === 2) {
        this.divineProgress = 0;
      }
    }

    spendDivine(cost) {
      if (this.divine < cost) {
        return false;
      }
      this.divine -= cost;
      return true;
    }

    heal() {
      if (this.cutIn > 0 || this.divine < 1 || this.damage === 0 || this.paused || this.over || this.upgradePending) {
        return false;
      }
      this.spendDivine(1);
      this.damage--;
      this.announce('神力でライフ回復！');
      return true;
    }

    explode(b, target) {
      b.dead = true;
      const x = b.x;
      const y = b.y;
      const radius = b.explosionRadius;
      // Resolve both impacts before awarding a defeat, including the direct target.
      this.damageWithImpact(target, this.hitDamage({
        power: 1
      }, target) * b.explosionMultiplier);
      for (const e of this.enemies) {
        if (this.enemyEntering(e)) continue;
        if (e !== target && e.hp <= 0) {
          continue;
        }
        const distance = Math.hypot(e.x - x, e.y - y);
        if (e === target || distance <= radius + e.r) {
          let falloff;
          if (e === target || distance <= radius / 3) {
            falloff = 1;
          } else if (distance <= radius * 2 / 3) {
            falloff = .75;
          } else {
            falloff = .5;
          }
          let explosionDamage;
          if (e.type === 'priest') {
            explosionDamage = 0;
          } else {
            explosionDamage = this.hitDamage({
              power: 1
            }, e) * (b.explosionMultiplier + 1);
          }
          this.damageWithImpact(e, Math.ceil(explosionDamage * falloff));
          if (e.hp <= 0) {
            this.defeat(e);
          }
        }
      }
      this.effects.push({
        x,
        y,
        radius,
        life: .35,
        type: 'explosion'
      });
    }

    damageWithImpact(enemy, damage) {
      enemy.hp -= damage;
      if (damage > 0) {
        enemy.hitAt = this.time;
        this.hitEnemies.add(enemy);
      }
    }

    hitDamage(b, e) {
      if (b.weapon === 'iai') {
        const distance = Math.max(0, b.startY - b.y);
        const followUp = b.stage === 0 && b.comboIndex > 0;
        const multiplier = b.stage > 0 ? 4 : Math.max(0, (followUp ? 15 : 20) - (followUp ? 3 : 4) * Math.floor((distance + 1e-9) / 120)) / 5;
        const impact = Math.max(1, Math.ceil(b.power * multiplier * [1, 3, 7][b.stage]));
        return e.type === 'blocker' ? Math.max(1, impact - 3) : impact;
      }
      const impact = b.power * (b.weapon === 'wave' ? 3 : 1);
      if (e.type === 'blocker') {
        return Math.max(1, impact - 3);
      } else {
        return impact;
      }
    }

    defeat(e) {
      this.addScore(e.boss ? 500 : e.type === 'armored' ? 15 : e.type === 'blocker' || e.type === 'priest' ? 10 : 5, !!e.boss);
      if (e.boss) {
        this.bosses++;
        this.pendingBoss = null;
        this.bossActive = false;
        this.nextBoss = this.time + 22;
        if (!this.maxed()) {
          this.upgradePending = true;
          this.announce('強化を選択');
        } else {
          this.announce('ボス撃破！');
        }
      }
      this.effects.push({
        x: e.x,
        y: e.y,
        life: .35,
        boss: e.boss
      });
    }

    healNearby() {
      const priests = this.enemies.filter(e => e.type === 'priest' && e.hp > 0 && e.y + e.r >= 0 && e.y - e.r < 575);
      for (const target of this.enemies) {
        if (target.hp <= 0 || target.hp >= target.max || target.y + target.r < 0 || target.y - target.r >= 575) {
          continue;
        }
        if (priests.some(priest => priest !== target && Math.hypot(priest.x - target.x, priest.y - target.y) <= 80)) {
          target.hp = Math.min(target.max, target.hp + 1);
          this.effects.push({
            x: target.x,
            y: target.y,
            life: .65,
            type: 'heal'
          });
        }
      }
    }

    update(dt) {
      if (this.over || this.paused || this.upgradePending) {
        return;
      }
      dt = Math.min(.05, dt);
      if (this.cutIn > 0) {
        this.cutIn = Math.max(0, this.cutIn - dt);
        return;
      }
      this.time += dt;
      this.noticeTime = Math.max(0, this.noticeTime - dt);
      this.flash = Math.max(0, this.flash - dt);
      this.bombFlash = Math.max(0, this.bombFlash - dt);
      this.player += (this.target - this.player) * Math.min(1, dt * 14);
      if (this.character === 'hiyori') {
        this.updateHiyori(dt);
      } else if (this.character === 'fuma') {
        this.fire();
      } else {
        if (this.burstDelay !== null) {
          this.burstDelay -= dt;
          if (this.burstDelay <= 1e-9) {
            this.fire();
            this.burstRemaining--;
            if (this.burstRemaining > 0) {
              this.burstDelay += this.character === 'yuzu' ? .1 : .08;
            } else {
              this.burstDelay = null;
            }
          }
        }
        this.shot -= dt;
        if (this.shot <= 0) {
          this.fire();
          if (this.character === 'blue' || this.character === 'yuzu') {
            this.burstRemaining = this.count - 1;
            this.burstDelay = (() => {
              if (this.burstRemaining > 0) {
                if (this.character === 'yuzu') {
                  return .1;
                } else {
                  return .08;
                }
              } else {
                return null;
              }
            })();
          }
          this.shot += this.fireInterval() + (this.character === 'yuzu' ? .1 * (this.count - 1) : 0);
        }
      }
      this.spawn -= dt;
      if (this.spawn <= 0) {
        this.spawnEnemy();
        this.spawn = Math.max(.28, 1.15 - this.difficultyTime() * .007) * (this.bossActive ? 1.7 : 1);
      }
      if (!this.bossActive && this.time >= this.nextBoss) {
        this.spawnEnemy(true);
      }
      if (this.time >= this.nextFormation && !this.bossActive) {
        this.formation();
        this.nextFormation = this.time + Math.max(12, 22 - this.difficultyTime() * .035);
      }
      for (const b of this.bullets) {
        if (b.weapon === 'fuma') {
          this.moveFuma(b, dt);
        } else {
          b.previousY = b.y;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (b.weapon === 'iai') b.halfWidth = this.hiyoriWidth(b) / 2;
        }
      }
      for (const e of this.enemies.sort((a, b) => b.y - a.y)) {
        this.moveEnemy(e, dt);
        for (const b of this.bullets) {
          if (b.weapon === 'fuma') {
            if (!b.dead && e.hp > 0) {
              this.hitFuma(b, e);
            }
            continue;
          }
          if (!b.dead && e.hp > 0 && !b.hits.has(e) && this.hitsEnemy(b, e)) {
            if (b.weapon === 'explosive') {
              this.explode(b, e);
              continue;
            }
            b.hits.add(e);
            b.remaining -= e.type === 'blocker' ? 2 : 1;
            b.dead = b.remaining <= 0;
            this.damageWithImpact(e, this.hitDamage(b, e));
            if (e.hp <= 0) {
              this.defeat(e);
            }
          }
        }
        if (this.upgradePending) {
          break;
        }
        if (e.hp > 0 && e.y + e.r >= defenseLineY) {
          this.breach(e);
          if (this.over) {
            break;
          }
        }
      }
      for (const b of this.bullets) {
        if (b.weapon === 'fuma') {
          this.finishFumaPhase(b);
          for (const enemy of b.nextHits.keys()) {
            if (enemy.hp <= 0) {
              b.nextHits.delete(enemy);
            }
          }
        }
      }
      this.healClock += dt;
      if (this.healClock >= 1) {
        this.healClock -= 1;
        if (!this.over && !this.upgradePending) {
          this.healNearby();
        }
      }
      this.enemies = this.enemies.filter(e => e.hp > 0);
      this.bullets = this.bullets.filter(b => !b.dead && (b.weapon === 'fuma' || b.y > -20 && b.x > -25 && b.x < 505));
      for (const e of this.effects) {
        e.life -= dt;
      }
      this.effects = this.effects.filter(e => e.life > 0);
      for (const enemy of this.hitEnemies) {
        if (this.time - enemy.hitAt >= DefenseGame.hitFlashDuration) this.hitEnemies.delete(enemy);
      }
    }
  }
  if (typeof module !== 'undefined') {
    module.exports = DefenseGame;
  } else {
    root.DefenseGame = DefenseGame;
  }
})(typeof window !== 'undefined' ? window : globalThis);
