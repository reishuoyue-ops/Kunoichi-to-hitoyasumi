// The engine still simulates the original 480 × 720 field.
(function (root) {
  const width = 480, height = 720, line = 575, farScale = .50;
  const spawnScale = .05;
  const enemyScaleAtLine = 1.10;
  const entryY = 90;
  // The formation can start at world y = -143. Draw this approach on the
  // first eight pixels of road, including any projectiles and effects there.
  const worldPadding = 160;
  const approach = 8;
  const roadY = entryY + approach;
  const roadStretch = (line - roadY) / line;
  const approachDepth = approach / (farScale * roadStretch);

  function depthScale(y) {
    return farScale / (1 - (1 - farScale) * Math.max(0, Math.min(line, y)) / line);
  }
  function project(x, y) {
    if (y >= line) return { x, y };
    const scale = depthScale(y);
    // Join the distant approach and the road with the same forward speed at y = 0.
    const screenY = y < 0 ? entryY + approach / (1 - y / approachDepth) : roadY + roadStretch * y * scale;
    return { x: width / 2 + (x - width / 2) * scale, y: screenY };
  }
  function unproject(x, y) {
    if (y >= line) return { x, y };
    if (y < roadY) {
      const worldY = y <= entryY ? -worldPadding : approachDepth * (1 - approach / (y - entryY));
      return { x: width / 2 + (x - width / 2) / farScale, y: Math.max(-worldPadding, worldY) };
    }
    const roadDepth = (y - roadY) / roadStretch;
    const scale = farScale + (1 - farScale) * roadDepth / line;
    return { x: width / 2 + (x - width / 2) / scale, y: roadDepth / scale };
  }
  // Cache the inverse map once, including the part above logical y = 0.
  const rows = Array.from({length: line - entryY}, (_, index) => {
    const y = entryY + index;
    const sourceY = unproject(0, y).y;
    const sourceHeight = unproject(0, y + 1).y - sourceY;
    const scale = depthScale(unproject(0, y + .5).y);
    return { y, sourceY: sourceY + worldPadding, sourceHeight, x: width * (1 - scale) / 2, width: width * scale };
  }).filter(row => row.sourceHeight > 0);
  function composite(ctx, world, sidePadding = 0, firstRow = entryY) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const sourceWidth = width + sidePadding * 2;
    for (let index = Math.max(0, firstRow - entryY); index < rows.length; index++) {
      const row = rows[index];
      const margin = sidePadding * row.width / width;
      ctx.drawImage(world, 0, row.sourceY, sourceWidth, row.sourceHeight,
        row.x - margin, row.y, row.width + margin * 2, 1);
    }
    ctx.drawImage(world, 0, line + worldPadding, sourceWidth, height - line,
      -sidePadding, line, sourceWidth, height - line);
    ctx.restore();
  }
  function enemyAppearance(e) {
    const point = project(e.x, e.y);
    const depth = (depthScale(e.y) - farScale) / (1 - farScale);
    let scale = farScale + depth * (enemyScaleAtLine - farScale);
    if (e.entranceDuration > 0) {
      const progress = Math.max(0, e.age / e.entranceDuration);
      // Keep the existing post-gate growth rate for fast enemies that have
      // already advanced beyond the far plane when they become hittable.
      const growth = progress <= 1 ? progress : 1 + (e.age - e.entranceDuration) / .5;
      scale = Math.min(scale, spawnScale + (farScale - spawnScale) * growth);
      if (progress < 1) {
        // Start with the feet on the sill. Blend into the moving destination
        // with zero relative velocity at the end, including on curved routes.
        const gateX = width / 2;
        const gateY = entryY - (e.boss ? 54 : 27) * spawnScale;
        const blend = progress * progress * (3 - 2 * progress);
        return {
          x: gateX + (point.x - gateX) * blend,
          y: gateY + (point.y - gateY) * blend,
          scale
        };
      }
    }
    return { x: point.x, y: point.y, scale };
  }
  const api = { project, unproject, depthScale, composite, enemyAppearance, line, farScale, entryY, worldPadding };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BattlePerspective = api;
})(typeof window !== 'undefined' ? window : globalThis);
