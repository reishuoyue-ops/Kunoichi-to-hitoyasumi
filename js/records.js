(function(root) {
  class GameRecords {
    constructor(storage) {
      this.storage = storage;
      this.data = {};
      try {
        const saved = JSON.parse(storage?.getItem('kunoichi-records-v1') || '{}');
        for (const key of ['red', 'blue', 'green', 'yuzu', 'fuma', 'hiyori']) {
          const r = saved?.[key];
          this.data[key] = {
            score: this.clean(r?.score),
            bosses: this.clean(r?.bosses)
          };
        }
      } catch {}
    }

    clean(value) {
      if (Number.isSafeInteger(value) && value >= 0) {
        return value;
      } else {
        return 0;
      }
    }

    get(key) {
      return this.data[key] || {
        score: 0,
        bosses: 0
      };
    }

    record(key, score, bosses) {
      if (!['red', 'blue', 'green', 'yuzu', 'fuma', 'hiyori'].includes(key)) {
        return false;
      }
      const old = this.get(key);
      const next = {
        score: Math.max(old.score, this.clean(score)),
        bosses: Math.max(old.bosses, this.clean(bosses))
      };
      if (next.score === old.score && next.bosses === old.bosses) {
        return false;
      }
      this.data[key] = next;
      try {
        this.storage?.setItem('kunoichi-records-v1', JSON.stringify(this.data));
      } catch {}
      return true;
    }
  }
  if (typeof module !== 'undefined') {
    module.exports = GameRecords;
  } else {
    let storage;
    try {
      storage = root.localStorage;
    } catch {}
    root.gameRecords = new GameRecords(storage);
  }
})(typeof window !== 'undefined' ? window : globalThis);
