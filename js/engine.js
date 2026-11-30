(function(root) {
  class DefenseGame {
    constructor(random = Math.random) {
      this.random = random;
      this.reset();
    }

    reset(character = "red") {
      Object.assign(this, {
        character,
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
        over: false,
        paused: false,
        bossActive: false,
        pendingBoss: null,
        notice: "防衛開始",
        noticeTime: 2,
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
        return Math.min(0.28, 0.04 + (this.difficulty() - 8) * 0.015);
      }
    }

    announce(s) {
      this.notice = s;
      this.noticeTime = 2.5;
    }

    spawnEnemy(boss = false, options = {}) {
      const t = this.difficultyTime();
      const roll = this.random();
      let type = options.type || "normal";
      if (!boss && !options.type) {
        if (roll < this.blockerChance()) {
          type = "blocker";
        } else if (t >= 40 && roll >= 1 - Math.min(0.32, 0.18 + (t - 40) / 650)) {
          type = "armored";
        } else if (t >= 45 && roll < 0.2) {
          type = "runner";
        } else if (t >= 28 && roll < 0.48) {
          type = "diagonal";
        } else if (t >= 12 && roll < 0.78) {
          type = "weaver";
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
        speed = Math.min(78, 30 + t * 0.24) + this.random() * 10;
      }
      const bonus = Math.floor(this.difficulty() / 10);
      let baseHp;
      if (boss) {
        baseHp = hp;
      } else if (type === "armored") {
        baseHp = armorHp;
      } else if (type === "blocker") {
        baseHp = 3;
      } else if (type === "priest") {
        baseHp = 2;
      } else if (type === "runner") {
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
        r: boss ? 37 : type === "armored" ? 21 : 16,
        hp: enemyHp,
        max: enemyMax,
        boss,
        type,
        speed: type === "armored" ? speed * 0.58 : type === "blocker" ? speed * 0.5 : speed,
        age: 0,
        vx: (this.random() < 0.5 ? -1 : 1) * (35 + Math.min(40, t * 0.25)),
        phase: this.random() * 6.28
      });
      if (!boss && type === "blocker") {
        const shield = this.enemies[this.enemies.length - 1];
        this.enemies.push({
          ...shield,
          type: "priest",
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
        this.announce(returning ? "ボス再出現（HP引継ぎ）" : "ボス出現");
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
          type: t >= 60 && i === 0 ? "armored" : "diagonal",
          x: start + i * spacing,
          y: -35 - i * 36
        });
      }
      this.announce("編隊接近！");
    }

    moveEnemy(e, dt) {
      e.age = (e.age || 0) + dt;
      let multiplier = 1;
      if (e.type === "runner" && e.age > 1.2) {
        const cycle = (e.age - 1.2) % 2.8;
        multiplier = (() => {
          if (cycle < 0.5) {
            return 0.55;
          } else if (cycle < 1.3) {
            return 2.2;
          } else {
            return 1;
          }
        })();
      }
      e.y += e.speed * dt * multiplier;
      if (e.boss) {
        e.x = 240 + Math.sin(this.time * (1.2 + Math.min(0.8, this.bosses * 0.12))) * (125 + Math.min(35, this.bosses * 5));
      } else if (e.type === "weaver") {
        e.x = Math.max(22, Math.min(458, e.baseX + Math.sin(e.age * 2.1 + e.phase) * 55));
      } else if (e.type === "diagonal") {
        e.x += e.vx * dt;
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
      return this[kind] - (["count", "power"].includes(kind) ? 1 : 0);
    }

    upgradeCap(kind) {
      if (this.character === "yuzu") {
        return {
          pierce: 3,
          count: 3,
          power: 3,
          rate: 1
        } [kind];
      }
      if (this.character === "green") {
        return {
          pierce: 2,
          count: 3,
          power: 4,
          rate: 1
        } [kind];
      }
      if (kind === "rate" && this.character === "blue") {
        return 3;
      }
      if (kind === "power") {
        if (this.character === "blue") {
          return 2;
        } else {
          return 3;
        }
      } else if (kind === "count") {
        return 3;
      } else {
        return 2;
      }
    }

    maxed() {
      return ["pierce", "count", "power", "rate"].every(k => this[k] === this.upgradeCap(k));
    }

    chooseUpgrade(kind) {
      const limits = {
        pierce: 2,
        count: 3,
        power: 3,
        rate: 2
      };
      if (!this.upgradePending || this.over || !Object.hasOwn(limits, kind) || this[kind] >= this.upgradeCap(kind)) {
        return false;
      }
      this[kind] += 1;
      this.level++;
      this.upgradePending = false;
      this.announce((this.character === "yuzu" ? {
        pierce: "爆発範囲",
        count: "クナイ数",
        power: "爆発威力",
        rate: "連射速度"
      } [kind] : this.character === "green" && kind === "count" ? "衝撃波の範囲" : {
        pierce: "貫通",
        count: "手裏剣数",
        power: "威力",
        rate: "連射速度"
      } [kind]) + " 強化！");
      return true;
    }

    useBomb() {
      if (this.cutIn > 0 || this.divine < 1 || this.paused || this.over || this.upgradePending) {
        return false;
      }
      this.spendDivine(1);
      for (const e of this.enemies) {
        if (e.boss && e.hp > 0) {
          e.hp /= 2;
        } else if (e.hp > 0 && e.y + e.r >= 0 && e.y - e.r <= 720) {
          e.hp = 0;
          this.defeat(e);
        }
      }
      this.enemies = this.enemies.filter(e => e.hp > 0);
      this.cutIn = 0.9;
      this.bombFlash = 0.55;
      this.announce("爆裂玉！");
      return true;
    }

    fireInterval() {
      if (this.character === "yuzu") {
        return [0.6, 0.5][this.rate];
      }
      if (this.character === "green") {
        return [0.7, 0.6][this.rate];
      }
      return (this.character === "blue" ? [0.7, 0.6, 0.5, 0.4] : [0.4, 0.32, 0.24])[this.rate];
    }

    explosionRadius() {
      return [50, 80, 110, 140][this.pierce];
    }

    waveHalfWidth() {
      return [15, 30, 45][this.count - 1];
    }

    hitsEnemy(b, e) {
      if (b.weapon === "wave") {
        return Math.hypot(Math.max(0, Math.abs(b.x - e.x) - b.halfWidth), b.y - e.y) < e.r + 7;
      } else {
        return Math.hypot(b.x - e.x, b.y - e.y) < e.r + 7;
      }
    }

    fire() {
      if (this.character === "green") {
        this.bullets.push({
          x: this.player,
          y: 620,
          vx: 0,
          vy: -460,
          weapon: "wave",
          halfWidth: this.waveHalfWidth(),
          power: this.power,
          remaining: 2 + 2 * this.pierce,
          hits: new Set()
        });
        return;
      }
      let n;
      if (this.character === "blue") {
        n = 2;
      } else if (this.character === "yuzu") {
        n = 1;
      } else {
        n = this.count;
      }
      for (let i = 0; i < n; i++) {
        const angle = (i - (n - 1) / 2) * (this.character === "yuzu" ? 0.07 : this.character === "blue" ? 0.1 : 0.14);
        this.bullets.push({
          x: this.player,
          y: 620,
          vx: Math.sin(angle) * 320,
          vy: -Math.cos(angle) * 460,
          weapon: this.character === "yuzu" ? "explosive" : this.character === "blue" ? "kunai" : "shuriken",
          power: this.character === "yuzu" ? 1 : this.power,
          explosionMultiplier: this.character === "yuzu" ? this.power : 1,
          explosionRadius: this.explosionRadius(),
          remaining: 1 + this.pierce,
          hits: new Set()
        });
      }
    }

    breach(e) {
      this.damage = Math.min(3, this.damage + (e.boss ? 2 : 1));
      this.flash = 0.35;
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
        this.announce("GAME OVER");
      } else {
        this.announce((e.boss ? "ボス突破！ 2ダメージ" : "突破された！") + " 残りHP " + (3 - this.damage));
      }
    }

    addScore(points, boss = false) {
      this.score += points;
      if (this.divine >= 2) {
        return;
      }
      this.divineProgress += this.character === "red" && !boss ? points * 2 : points;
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
      this.announce("神力でライフ回復！");
      return true;
    }

    explode(b, target) {
      b.dead = true;
      const x = b.x;
      const y = b.y;
      const radius = b.explosionRadius;
      // Resolve both impacts before awarding a defeat, including the direct target.
      target.hp -= this.hitDamage({
        power: 1
      }, target) * b.explosionMultiplier;
      for (const e of this.enemies) {
        if (e !== target && e.hp <= 0) {
          continue;
        }
        const distance = Math.hypot(e.x - x, e.y - y);
        if (e === target || distance <= radius + e.r) {
          let falloff;
          if (e === target || distance <= radius / 3) {
            falloff = 1;
          } else if (distance <= radius * 2 / 3) {
            falloff = 0.75;
          } else {
            falloff = 0.5;
          }
          let explosionDamage;
          if (e.type === "priest") {
            explosionDamage = 0;
          } else {
            explosionDamage = this.hitDamage({
              power: 1
            }, e) * (b.explosionMultiplier + 1);
          }
          e.hp -= Math.ceil(explosionDamage * falloff);
          if (e.hp <= 0) {
            this.defeat(e);
          }
        }
      }
      this.effects.push({
        x,
        y,
        radius,
        life: 0.35,
        type: "explosion"
      });
    }

    hitDamage(b, e) {
      const impact = b.power * (b.weapon === "wave" ? 3 : 1);
      if (e.type === "blocker") {
        return Math.max(1, impact - 3);
      } else {
        return impact;
      }
    }

    defeat(e) {
      this.addScore(e.boss ? 500 : e.type === "armored" ? 15 : e.type === "blocker" || e.type === "priest" ? 10 : 5, !!e.boss);
      if (e.boss) {
        this.bosses++;
        this.pendingBoss = null;
        this.bossActive = false;
        this.nextBoss = this.time + 22;
        if (!this.maxed()) {
          this.upgradePending = true;
          this.announce("強化を選択");
        } else {
          this.announce("ボス撃破！");
        }
      }
      this.effects.push({
        x: e.x,
        y: e.y,
        life: 0.35,
        boss: e.boss
      });
    }

    healNearby() {
      const priests = this.enemies.filter(e => e.type === "priest" && e.hp > 0 && e.y + e.r >= 0 && e.y - e.r < 575);
      for (const target of this.enemies) {
        if (target.hp <= 0 || target.hp >= target.max || target.y + target.r < 0 || target.y - target.r >= 575) {
          continue;
        }
        if (priests.some(priest => priest !== target && Math.hypot(priest.x - target.x, priest.y - target.y) <= 80)) {
          target.hp = Math.min(target.max, target.hp + 1);
          this.effects.push({
            x: target.x,
            y: target.y,
            life: 0.65,
            type: "heal"
          });
        }
      }
    }

    update(dt) {
      if (this.over || this.paused || this.upgradePending) {
        return;
      }
      dt = Math.min(0.05, dt);
      if (this.cutIn > 0) {
        this.cutIn = Math.max(0, this.cutIn - dt);
        return;
      }
      this.time += dt;
      this.noticeTime = Math.max(0, this.noticeTime - dt);
      this.flash = Math.max(0, this.flash - dt);
      this.bombFlash = Math.max(0, this.bombFlash - dt);
      this.player += (this.target - this.player) * Math.min(1, dt * 14);
      if (this.burstDelay !== null) {
        this.burstDelay -= dt;
        if (this.burstDelay <= 1e-9) {
          this.fire();
          this.burstRemaining--;
          if (this.burstRemaining > 0) {
            this.burstDelay += this.character === "yuzu" ? 0.1 : 0.08;
          } else {
            this.burstDelay = null;
          }
        }
      }
      this.shot -= dt;
      if (this.shot <= 0) {
        this.fire();
        if (this.character === "blue" || this.character === "yuzu") {
          this.burstRemaining = this.count - 1;
          this.burstDelay = (() => {
            if (this.burstRemaining > 0) {
              if (this.character === "yuzu") {
                return 0.1;
              } else {
                return 0.08;
              }
            } else {
              return null;
            }
          })();
        }
        this.shot += this.fireInterval() + (this.character === "yuzu" ? 0.1 * (this.count - 1) : 0);
      }
      this.spawn -= dt;
      if (this.spawn <= 0) {
        this.spawnEnemy();
        this.spawn = Math.max(0.28, 1.15 - this.difficultyTime() * 0.007) * (this.bossActive ? 1.7 : 1);
      }
      if (!this.bossActive && this.time >= this.nextBoss) {
        this.spawnEnemy(true);
      }
      if (this.time >= this.nextFormation && !this.bossActive) {
        this.formation();
        this.nextFormation = this.time + Math.max(12, 22 - this.difficultyTime() * 0.035);
      }
      for (const b of this.bullets) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
      }
      for (const e of this.enemies.sort((a, b) => b.y - a.y)) {
        this.moveEnemy(e, dt);
        for (const b of this.bullets) {
          if (!b.dead && e.hp > 0 && !b.hits.has(e) && this.hitsEnemy(b, e)) {
            if (b.weapon === "explosive") {
              this.explode(b, e);
              continue;
            }
            b.hits.add(e);
            b.remaining -= e.type === "blocker" ? 2 : 1;
            b.dead = b.remaining <= 0;
            e.hp -= this.hitDamage(b, e);
            if (e.hp <= 0) {
              this.defeat(e);
            }
          }
        }
        if (this.upgradePending) {
          break;
        }
        if (e.hp > 0 && e.y + e.r >= 575) {
          this.breach(e);
          if (this.over) {
            break;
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
      this.bullets = this.bullets.filter(b => !b.dead && b.y > -20 && b.x > -25 && b.x < 505);
      for (const e of this.effects) {
        e.life -= dt;
      }
      this.effects = this.effects.filter(e => e.life > 0);
    }
  }
  if (typeof module !== "undefined") {
    module.exports = DefenseGame;
  } else {
    root.DefenseGame = DefenseGame;
  }
})(typeof window !== "undefined" ? window : globalThis);
