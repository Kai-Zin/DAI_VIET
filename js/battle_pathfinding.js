// Lưới tìm đường A* sinh tự động từ địa hình & vật cản (v1.0.11):
// - Ô lưới mịn 6x6: lục quân bám địa hình, tránh núi cao, sông và toàn bộ nhà/công trình/pháo đài
// - Tàu thường đi trên biển; Tàu sân bay (domain = "deep_sea") chỉ đi vùng nước sâu (h < -3.2)
// - Tàu đổ bộ tự tìm bãi đổ bộ gần nhất
window.BattlePathfinding = (function () {
  var CELL_SIZE = 6;
  var cols = 0;
  var rows = 0;
  var halfW = 240;
  var halfH = 148;
  var gridLand = null;    // 0 = chặn, 1 = đi được, 2 = cầu
  var gridSea = null;     // 0 = chặn, 1 = biển đi được
  var gridDeepSea = null; // 0 = chặn, 1 = nước sâu cho tàu sân bay
  var ready = false;

  function toCell(x, z) {
    var c = Math.floor((x + halfW) / CELL_SIZE);
    var r = Math.floor((z + halfH) / CELL_SIZE);
    return {
      c: Math.max(0, Math.min(cols - 1, c)),
      r: Math.max(0, Math.min(rows - 1, r))
    };
  }

  function toWorld(c, r) {
    return {
      x: -halfW + (c + 0.5) * CELL_SIZE,
      z: -halfH + (r + 0.5) * CELL_SIZE
    };
  }

  function isBlockedByStaticObstacle(x, z, pad) {
    if (!window.BattleMap || !window.BattleMap.getStaticObstacles) return false;
    var list = window.BattleMap.getStaticObstacles();
    var p = pad || 1.5;
    for (var i = 0; i < list.length; i++) {
      var ob = list[i];
      var dx = x - ob.x;
      var dz = z - ob.z;
      var lim = ob.radius + p;
      if (dx * dx + dz * dz < lim * lim) return true;
    }
    return false;
  }

  function buildFromTerrain(terrainMod) {
    ready = false;
    if (!terrainMod) return;
    halfW = terrainMod.HALF_W || 240;
    halfH = terrainMod.HALF_H || 148;
    cols = Math.ceil((halfW * 2) / CELL_SIZE);
    rows = Math.ceil((halfH * 2) / CELL_SIZE);

    gridLand = new Uint8Array(cols * rows);
    gridSea = new Uint8Array(cols * rows);
    gridDeepSea = new Uint8Array(cols * rows);

    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var wp = toWorld(c, r);
        var idx = r * cols + c;
        var h = terrainMod.getHeightAt ? terrainMod.getHeightAt(wp.x, wp.z) : 0;

        if (terrainMod.isBridge && terrainMod.isBridge(wp.x, wp.z)) {
          gridLand[idx] = 2;
          // Dưới gầm cầu cao: tàu thường qua được nếu là biển, tàu sân bay không chui qua cầu hẹp
          gridSea[idx] = (terrainMod.isOcean && terrainMod.isOcean(wp.x, wp.z)) ? 1 : 0;
          gridDeepSea[idx] = 0;
        } else if (terrainMod.isOcean && terrainMod.isOcean(wp.x, wp.z)) {
          gridLand[idx] = 0;
          gridSea[idx] = 1;
          gridDeepSea[idx] = h < -3.2 ? 1 : 0;
        } else if (terrainMod.isWater && terrainMod.isWater(wp.x, wp.z)) {
          gridLand[idx] = 0;
          gridSea[idx] = 0;
          gridDeepSea[idx] = 0;
        } else if (terrainMod.isHighMountain && terrainMod.isHighMountain(wp.x, wp.z)) {
          gridLand[idx] = 0;
          gridSea[idx] = 0;
          gridDeepSea[idx] = 0;
        } else if (isBlockedByStaticObstacle(wp.x, wp.z, 1.2)) {
          gridLand[idx] = 0;
          gridSea[idx] = 0;
          gridDeepSea[idx] = 0;
        } else {
          gridLand[idx] = 1;
          gridSea[idx] = 0;
          gridDeepSea[idx] = 0;
        }
      }
    }
    ready = true;
  }

  function findNearestWalkable(grid, c0, r0) {
    if (grid[r0 * cols + c0] > 0) return { c: c0, r: r0 };
    for (var rad = 1; rad <= 8; rad++) {
      for (var dr = -rad; dr <= rad; dr++) {
        for (var dc = -rad; dc <= rad; dc++) {
          var nc = c0 + dc;
          var nr = r0 + dr;
          if (nc >= 0 && nc < cols && nr >= 0 && nr < rows && grid[nr * cols + nc] > 0) {
            return { c: nc, r: nr };
          }
        }
      }
    }
    return { c: c0, r: r0 };
  }

  function findNextWaypoint(sx, sz, tx, tz, domain) {
    if (!ready || domain === "air") return { x: tx, z: tz };
    var grid = domain === "deep_sea" ? gridDeepSea : (domain === "sea" ? gridSea : gridLand);
    if (!grid) return { x: tx, z: tz };

    var start = findNearestWalkable(grid, toCell(sx, sz).c, toCell(sx, sz).r);
    var goal = findNearestWalkable(grid, toCell(tx, tz).c, toCell(tx, tz).r);
    var startIdx = start.r * cols + start.c;
    var goalIdx = goal.r * cols + goal.c;
    if (startIdx === goalIdx) return { x: tx, z: tz };

    var total = cols * rows;
    var gScore = new Float32Array(total);
    var fScore = new Float32Array(total);
    var cameFrom = new Int32Array(total);
    var closed = new Uint8Array(total);
    var inOpen = new Uint8Array(total);

    for (var i = 0; i < total; i++) {
      gScore[i] = 1e9;
      fScore[i] = 1e9;
      cameFrom[i] = -1;
    }

    var open = [startIdx];
    inOpen[startIdx] = 1;
    gScore[startIdx] = 0;
    fScore[startIdx] = Math.hypot(goal.c - start.c, goal.r - start.r);

    var dirs = [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414]
    ];

    var bestIdx = startIdx;
    var bestH = 1e9;
    var steps = 0;
    var MAX_STEPS = 560;

    while (open.length > 0 && steps < MAX_STEPS) {
      steps++;
      var bestPos = 0;
      var cur = open[0];
      var minF = fScore[cur];
      for (var k = 1; k < open.length; k++) {
        if (fScore[open[k]] < minF) {
          minF = fScore[open[k]];
          cur = open[k];
          bestPos = k;
        }
      }
      open.splice(bestPos, 1);
      inOpen[cur] = 0;
      closed[cur] = 1;

      if (cur === goalIdx) {
        bestIdx = cur;
        break;
      }

      var cc = cur % cols;
      var cr = Math.floor(cur / cols);
      var hCur = Math.hypot(goal.c - cc, goal.r - cr);
      if (hCur < bestH) {
        bestH = hCur;
        bestIdx = cur;
      }

      for (var d = 0; d < dirs.length; d++) {
        var nc = cc + dirs[d][0];
        var nr = cr + dirs[d][1];
        if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
        var nIdx = nr * cols + nc;
        if (closed[nIdx] || grid[nIdx] === 0) continue;

        var tg = gScore[cur] + dirs[d][2];
        if (tg < gScore[nIdx]) {
          cameFrom[nIdx] = cur;
          gScore[nIdx] = tg;
          fScore[nIdx] = tg + Math.hypot(goal.c - nc, goal.r - nr);
          if (!inOpen[nIdx]) {
            open.push(nIdx);
            inOpen[nIdx] = 1;
          }
        }
      }
    }

    var path = [];
    var trace = bestIdx;
    while (trace !== -1 && trace !== startIdx) {
      path.push(trace);
      trace = cameFrom[trace];
    }
    if (path.length === 0) return { x: tx, z: tz };
    var pick = path.length >= 2 ? path[path.length - 2] : path[0];
    return toWorld(pick % cols, Math.floor(pick / cols));
  }

  function isDeepWater(x, z) {
    if (!ready || !gridDeepSea) return false;
    var cell = toCell(x, z);
    return gridDeepSea[cell.r * cols + cell.c] === 1;
  }

  function getNearestBeach(x, z) {
    var T = (window.BattleMap && window.BattleMap.getActiveTerrainMod)
      ? window.BattleMap.getActiveTerrainMod()
      : window.BattleCoastalTerrain;
    if (!T || !T.getBeaches) return { x: -48, z: 0, seaX: -72, seaZ: 0 };
    var list = T.getBeaches();
    if (!list || list.length === 0) return { x: -48, z: 0, seaX: -72, seaZ: 0 };
    var best = list[0];
    var bestD = 1e9;
    for (var i = 0; i < list.length; i++) {
      var d = Math.hypot(list[i].seaX - x, list[i].seaZ - z);
      if (d < bestD) {
        bestD = d;
        best = list[i];
      }
    }
    return best;
  }

  function clear() {
    ready = false;
    gridLand = null;
    gridSea = null;
    gridDeepSea = null;
  }

  return {
    buildFromTerrain: buildFromTerrain,
    findNextWaypoint: findNextWaypoint,
    isDeepWater: isDeepWater,
    getNearestBeach: getNearestBeach,
    isReady: function () { return ready; },
    clear: clear
  };
})();
