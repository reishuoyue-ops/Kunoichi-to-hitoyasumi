window.characters = {
  red: {
    name: "りんね",
    idle: "image/idle-transparent.png",
    curious: "image/curious-transparent.png",
    rear: "image/rear.png",
    start: "image/start-cutscene.png",
    gameover: "image/gameover-cutscene.png",
    bom: "image/bom-cutin.png"
  },
  blue: {
    name: "さくら",
    idle: "image/blue/idle.png",
    curious: "image/blue/curious.png",
    rear: "image/blue/rear.png",
    start: "image/blue/start.png",
    gameover: "image/blue/gameover.png",
    bom: "image/blue/bom.png"
  }
};
window.characters.green = {
  name: "ゆうぎり",
  idle: "image/green/idle.png?v=2",
  curious: "image/green/curious.png?v=2",
  rear: "image/green/rear-pixel.png",
  start: "image/green/start.png",
  bom: "image/green/bom.png",
  gameover: "image/green/gameover.png"
};
window.characters.yuzu = {
  name: "ゆず",
  idle: "image/yuzu/idle.png",
  curious: "image/yuzu/curious.png",
  rear: "image/yuzu/rear.png",
  start: "image/yuzu/start.png",
  gameover: "image/yuzu/gameover.png",
  bom: "image/yuzu/bom.png"
};
window.selectedCharacter = "red";
for (const key of ["red", "blue", "green", "yuzu"]) {
  document.getElementById("select-" + key).onclick = () => {
    if (!document.getElementById("game").hidden) {
      return;
    }
    window.selectedCharacter = key;
    for (const k of ["red", "blue", "green", "yuzu"]) {
      document.getElementById("select-" + k).setAttribute("aria-pressed", String(k === key));
    }
    document.getElementById("characterInfo").textContent = (() => {
      if (key === "yuzu") {
        return "爆発クナイ · 直撃1＋爆発 · 爆発範囲Lv.3まで";
      } else if (key === "green") {
        return "衝撃波 · 着弾時3倍 · 威力Lv.3まで · 巻き込み2→4→6体";
      } else if (key === "blue") {
        return "2本同時×最大3連投 · 威力Lv.1まで";
      } else {
        return "手裏剣 · 威力Lv.2まで · 神力蓄積2倍（ボス除く）";
      }
    })();
    document.body.dataset.character = key;
    window.dispatchEvent(new CustomEvent("characterchange"));
  };
}
