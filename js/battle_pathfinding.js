// Lưới tìm đường A* sinh tự động từ địa hình & vật cản (v1.0.12):
// - Ô lưới 6x6, MAX_STEPS = 3000 giúp tìm đường trọn vẹn qua mọi cây cầu trên map 4x
// - Mở rộng vùng đầu cầu khi dựng lưới để KHÔNG BAO GIỜ bị khe nước chắn giữa đất và cầu
// - Trả về mảng waypoint đầy đủ (findPath) để đơn vị cache và bám đường mượt qua cầu
window.BattlePathfinding = (function () {
  var CELL_SIZE = 6;
  var cols = 0;
  var rows = 0;
  var halfW = 240;
  var halfH = 148;
  var gridLand = null;    // 0 = chặn, 1 = đất, 2 = cầu
  var gridSea = null;     // 0 = chặn, 1 = biển
  var gridDeepSea = null; // 0 = chặn, 1 = nước sâu (Tàu sân bay)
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

  function isBlockedByStaticObstacle(x, z, pad, dom) {
    if (!window.BattleMap || !window.BattleMap.getStaticObstacles) return false;
    var list = window.BattleMap.getStaticObstacles();
    var p = pad || 1.2;
    for (var i = 0; i < list.length; i++) {
      var ob = list[i];
      if (dom === "sea" && ob.domain !== "sea" && ob.domain !== "both") continue;
      if (dom === "ground" && ob.domain === "sea") continue;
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

        var cellType = (window.BattleMap && window.BattleMap.getTerrainCellType)
          ? window.BattleMap.getTerrainCellType(wp.x, wp.z)
          : "land";
        if (cellType === "bridge") {
          gridLand[idx] = 2;
          gridSea[idx] = (terrainMod.isOcean && terrainMod.isOcean(wp.x, wp.z)) ? 1 : 0;
          gridDeepSea[idx] = 0;
        } else if (cellType === "water") {
          gridLand[idx] = 0;
          var isOc = terrainMod.isOcean ? terrainMod.isOcean(wp.x, wp.z) : true;
          var seaBlocked = isBlockedByStaticObstacle(wp.x, wp.z, 2.2, "sea");
          gridSea[idx] = (isOc && !seaBlocked) ? 1 : 0;
          gridDeepSea[idx] = (isOc && !seaBlocked && h < -3.2) ? 1 : 0;
        } else if (cellType === "mountain") {
          gridLand[idx] = 0;
          gridSea[idx] = 0;
          gridDeepSea[idx] = 0;
        } else if (isBlockedByStaticObstacle(wp.x, wp.z, 1.4, "ground")) {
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

    // Đảm bảo hành lang cầu nối liền hoàn toàn với đất liền ở cả 2 đầu cầu (chống khe nước 1 ô)
    if (terrainMod.getBridges) {
      var bridges = terrainMod.getBridges();
      for (var bi = 0; bi < bridges.length; bi++) {
        var b = bridges[bi];
        var halfLen = (b.length || 30) * 0.62;
        var steps = Math.ceil((halfLen * 2) / 3);
        var sinA = Math.sin(b.angle || 0);
        var cosA = Math.cos(b.angle || 0);
        for (var s = 0; s <= steps; s++) {
          var along = -halfLen + (s / Math.max(1, steps)) * (halfLen * 2);
          for (var lat = -3.5; lat <= 3.5; lat += 3.5) {
            var bx = b.x + sinA * along + cosA * lat;
            var bz = b.z + cosA * along - sinA * lat;
            var bc = toCell(bx, bz);
            gridLand[bc.r * cols + bc.c] = 2;
          }
        }
      }
    }

    ready = true;
  }

  function findNearestWalkable(grid, c0, r0) {
    if (grid[r0 * cols + c0] > 0) return { c: c0, r: r0 };
    for (var rad = 1; rad <= 10; rad++) {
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

  // Tìm toàn bộ danh sách điểm đi A* từ (sx, sz) tới (tx, tz)
  function findPath(sx, sz, tx, tz, domain) {
    if (!ready || domain === "air") return [{ x: tx, z: tz }];
    var grid = domain === "deep_sea" ? gridDeepSea : (domain === "sea" ? gridSea : gridLand);
    if (!grid) return [{ x: tx, z: tz }];

    var start = findNearestWalkable(grid, toCell(sx, sz).c, toCell(sx, sz).r);
    var goal = findNearestWalkable(grid, toCell(tx, tz).c, toCell(tx, tz).r);
    var startIdx = start.r * cols + start.c;
    var goalIdx = goal.r * cols + goal.c;
    if (startIdx === goalIdx) return [{ x: tx, z: tz }];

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
    var MAX_STEPS = 3000;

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

        // Ưu tiên nhẹ ô cầu để xe bám tim cầu ổn định
        var stepCost = dirs[d][2] * (grid[nIdx] === 2 ? 0.85 : 1.0);
        var tg = gScore[cur] + stepCost;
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

    var rev = [];
    var trace = bestIdx;
    while (trace !== -1 && trace !== startIdx) {
      rev.push(toWorld(trace % cols, Math.floor(trace / cols)));
      trace = cameFrom[trace];
    }
    if (rev.length === 0) return [{ x: tx, z: tz }];

    rev.reverse();
    // Thay điểm cuối bằng đúng tọa độ đích nếu tìm tới đích
    if (bestIdx === goalIdx) {
      rev[rev.length - 1] = { x: tx, z: tz };
    }
    return rev;
  }

  function findNextWaypoint(sx, sz, tx, tz, domain) {
    var path = findPath(sx, sz, tx, tz, domain);
    if (!path || path.length === 0) return { x: tx, z: tz };
    return path.length >= 2 ? path[1] : path[0];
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
    findPath: findPath,
    findNextWaypoint: findNextWaypoint,
    isDeepWater: isDeepWater,
    getNearestBeach: getNearestBeach,
    isReady: function () { return ready; },
    getGridDebugInfo: function () { return { cols: cols, rows: rows, halfW: halfW, halfH: halfH, cellSize: CELL_SIZE, gridLand: gridLand }; },
    clear: clear
  };
})();
