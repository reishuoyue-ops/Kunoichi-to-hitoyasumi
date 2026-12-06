(function(root) {
  'use strict';
  const roles = ['idle', 'curious', 'start', 'gameover', 'bom'];
  class GuideRecords {
    constructor(storage, records, characters) {
      this.storage = storage;
      this.characters = characters;
      this.data = {};
      let saved = {};
      try { saved = JSON.parse(storage?.getItem('kunoichi-guide-v1') || '{}') || {}; } catch {}
      for (const key of Object.keys(characters)) {
        this.data[key] = {};
        for (const role of roles.slice(2)) this.data[key][role] = saved[key]?.[role] === true;
        // Historical scores do not record exact viewed scenes. One-time, permissive
        // migration grants departure/defeat for characters with a saved play record.
        const record = records?.get(key);
        if (saved.__migrated !== true && record && (record.score > 0 || record.bosses > 0)) {
          this.data[key].start = true;
          this.data[key].gameover = true;
        }
      }
      this.data.__migrated = true;
      this.save();
    }
    save() {
      try { this.storage?.setItem('kunoichi-guide-v1', JSON.stringify(this.data)); } catch {}
    }
    isUnlocked(key, role) {
      return Object.hasOwn(this.characters, key) && roles.includes(role) &&
        (role === 'idle' || role === 'curious' || this.data[key]?.[role] === true);
    }
    unlock(key, role) {
      if (!Object.hasOwn(this.characters, key) || !roles.slice(2).includes(role)) return false;
      if (this.data[key][role]) return false;
      this.data[key][role] = true;
      this.save();
      return true;
    }
  }
  if (typeof module !== 'undefined') module.exports = GuideRecords;
  else {
    let storage;
    try { storage = root.localStorage; } catch {}
    root.guideRecords = new GuideRecords(storage, root.gameRecords, root.characters);
  }
})(typeof window !== 'undefined' ? window : globalThis);
