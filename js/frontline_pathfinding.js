// Hệ thống tìm đường A* cho Bản đồ Mặt Trận 720x510 (v1.0.34):
// - Khớp đúng 4 cầu đặt vuông góc dòng sông (dirX, dirZ) của bản v1.0.32
// - 3 lớp lưới riêng: infantry (qua mọi cầu nguyên, đi được rừng), tank (cấm cầu phao/gỗ, vào rừng chậm), truck (cấm cầu phao/gỗ & rừng)
// - Tự động cập nhật lưới khi cầu sập hoặc được Đặc công sửa xong
// - Dùng Min-Heap để tìm đường đủ xa giữa 2 Sở chỉ huy (~400m) mượt 60 FPS
window.FrontlinePathfinding = (function () {
  var CELL_SIZE = 6;
  var cols = 0;
  var rows = 0;
  var halfW = 360;
  var halfH = 255;

  // Giá trị ô: 0 = chặn, 1 = đường nhựa, 2 = đất thường, 3 = cầu, 4 = rừng
  var gridInfantry = null;
  var gridTank = null;
  var gridTruck = null;
  var ready = false;

  function D() { return window.FrontlineMapData; }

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

  function isBlockedByObstacle(x, z, pad) {
    var d = D();
    if (!d || !d.getObstacles) return false;
    var obs = d.getObstacles();
    for (var i = 0; i < obs.length; i++) {
      var ob = obs[i];
      if (!ob.alive) continue;
      if (ob.refObj && ob.refObj.state >= 2) continue; // Nhà đã đổ nát vẫn chừa lối đi bộ qua gạch vụn nếu cần
      var lim = ob.radius + pad;
      var dx = x - ob.x, dz = z - ob.z;
      if (Math.abs(dx) > lim || Math.abs(dz) > lim) continue;
      if (dx * dx + dz * dz < lim * lim) return true;
    }
    return false;
  }

  function build() {
    ready = false;
    var d = D();
    if (!d) return;
    var cfg = (window.GameConfig && window.GameConfig.FRONTLINE && window.GameConfig.FRONTLINE.PATHFINDING) || {};
    CELL_SIZE = cfg.CELL_SIZE || 6;
    halfW = d.HALF_W || 360;
    halfH = d.HALF_H || 255;
    cols = Math.ceil((halfW * 2) / CELL_SIZE);
    rows = Math.ceil((halfH * 2) / CELL_SIZE);

    var total = cols * rows;
    gridInfantry = new Uint8Array(total);
    gridTank = new Uint8Array(total);
    gridTruck = new Uint8Array(total);

    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var wp = toWorld(c, r);
        var idx = r * cols + c;
        var cr = d.getCrossingAt(wp.x, wp.z);

        if (cr) {
          if (d.isBridgePassable(cr, "infantry")) gridInfantry[idx] = 3;
          if (d.isBridgePassable(cr, "tank")) gridTank[idx] = 3;
          if (d.isBridgePassable(cr, "truck")) gridTruck[idx] = 3;
          continue;
        }

        if (d.isWater(wp.x, wp.z) || d.isSteepSlope(wp.x, wp.z)) {
          continue;
        }

        var onRoad = d.isNearRoad(wp.x, wp.z, 1.8);
        var inForest = d.isInForest(wp.x, wp.z);

        if (!isBlockedByObstacle(wp.x, wp.z, 0.7)) {
          gridInfantry[idx] = onRoad ? 1 : (inForest ? 4 : 2);
        }
        if (!isBlockedByObstacle(wp.x, wp.z, 2.0)) {
          gridTank[idx] = onRoad ? 1 : (inForest ? 4 : 2);
        }
        if (!inForest && !isBlockedByObstacle(wp.x, wp.z, 1.8)) {
          gridTruck[idx] = onRoad ? 1 : 2;
        }
      }
    }

    // Nối liền 2 mố của các cầu đang nguyên vẹn theo đúng hướng xoay (dirX, dirZ)
    var crossings = d.CROSSINGS || [];
    for (var ci = 0; ci < crossings.length; ci++) {
      var b = crossings[ci];
      if (b.destroyed) continue;
      var halfLen = b.len * 0.62;
      var halfWBr = Math.max(2.5, b.w * 0.42);
      for (var along = -halfLen; along <= halfLen; along += 2.5) {
        for (var across = -halfWBr; across <= halfWBr; across += 2.5) {
          var bx = b.x + b.dirX * along + (-b.dirZ) * across;
          var bz = b.z + b.dirZ * along + (b.dirX) * across;
          var cell = toCell(bx, bz);
          var cIdx = cell.r * cols + cell.c;
          if (d.isBridgePassable(b, "infantry")) gridInfantry[cIdx] = 3;
          if (d.isBridgePassable(b, "tank")) gridTank[cIdx] = 3;
          if (d.isBridgePassable(b, "truck")) gridTruck[cIdx] = 3;
        }
      }
    }

    ready = true;
  }

  function getGrid(unitKind) {
    if (unitKind === "tank") return gridTank;
    if (unitKind === "truck") return gridTruck;
    return gridInfantry;
  }

  function findNearestWalkableCell(grid, c0, r0) {
    if (grid[r0 * cols + c0] > 0) return { c: c0, r: r0 };
    for (var rad = 1; rad <= 14; rad++) {
      for (var dr = -rad; dr <= rad; dr++) {
        for (var dc = -rad; dc <= rad; dc++) {
          var nc = c0 + dc, nr = r0 + dr;
          if (nc >= 0 && nc < cols && nr >= 0 && nr < rows && grid[nr * cols + nc] > 0) {
            return { c: nc, r: nr };
          }
        }
      }
    }
    return { c: c0, r: r0 };
  }

  function findNearestWalkableWorld(x, z, unitKind) {
    if (!ready) return { x: x, z: z };
    var grid = getGrid(unitKind);
    var c0 = toCell(x, z);
    var found = findNearestWalkableCell(grid, c0.c, c0.r);
    return toWorld(found.c, found.r);
  }

  function isWalkable(x, z, unitKind) {
    if (!ready) return true;
    var grid = getGrid(unitKind);
    var cell = toCell(x, z);
    return grid[cell.r * cols + cell.c] > 0;
  }

  function findPath(sx, sz, tx, tz, unitKind) {
    if (!ready) return [{ x: tx, z: tz }];
    var grid = getGrid(unitKind);
    if (!grid) return [{ x: tx, z: tz }];

    var start = findNearestWalkableCell(grid, toCell(sx, sz).c, toCell(sx, sz).r);
    var goal = findNearestWalkableCell(grid, toCell(tx, tz).c, toCell(tx, tz).r);
    var startIdx = start.r * cols + start.c;
    var goalIdx = goal.r * cols + goal.c;
    if (startIdx === goalIdx) return [{ x: tx, z: tz }];

    var total = cols * rows;
    var gScore = new Float32Array(total);
    var fScore = new Float32Array(total);
    var cameFrom = new Int32Array(total);
    var closed = new Uint8Array(total);

    for (var i = 0; i < total; i++) {
      gScore[i] = 1e9;
      fScore[i] = 1e9;
      cameFrom[i] = -1;
    }

    // Binary Min-Heap cho tốc độ tìm đường toàn bản đồ
    var heap = [];
    function heapPush(node) {
      heap.push(node);
      var idx = heap.length - 1;
      while (idx > 0) {
        var par = (idx - 1) >> 1;
        if (fScore[heap[par]] <= fScore[heap[idx]]) break;
        var tmp = heap[par]; heap[par] = heap[idx]; heap[idx] = tmp;
        idx = par;
      }
    }
    function heapPop() {
      var top = heap[0];
      var last = heap.pop();
      if (heap.length > 0) {
        heap[0] = last;
        var idx = 0, len = heap.length;
        while (true) {
          var l = (idx << 1) + 1, r = l + 1, sm = idx;
          if (l < len && fScore[heap[l]] < fScore[heap[sm]]) sm = l;
          if (r < len && fScore[heap[r]] < fScore[heap[sm]]) sm = r;
          if (sm === idx) break;
          var tmp = heap[idx]; heap[idx] = heap[sm]; heap[sm] = tmp;
          idx = sm;
        }
      }
      return top;
    }

    gScore[startIdx] = 0;
    fScore[startIdx] = Math.hypot(goal.c - start.c, goal.r - start.r);
    heapPush(startIdx);

    var dirs = [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414]
    ];

    var cfg = (window.GameConfig && window.GameConfig.FRONTLINE && window.GameConfig.FRONTLINE.PATHFINDING) || {};
    var MAX_STEPS = cfg.MAX_STEPS || 6000;
    var bestIdx = startIdx;
    var bestH = 1e9;
    var steps = 0;

    while (heap.length > 0 && steps < MAX_STEPS) {
      var cur = heapPop();
      if (closed[cur]) continue;
      closed[cur] = 1;
      steps++;

      if (cur === goalIdx) { bestIdx = cur; break; }

      var cc = cur % cols;
      var cr = Math.floor(cur / cols);
      var hCur = Math.hypot(goal.c - cc, goal.r - cr);
      if (hCur < bestH) { bestH = hCur; bestIdx = cur; }

      for (var di = 0; di < dirs.length; di++) {
        var nc = cc + dirs[di][0], nr = cr + dirs[di][1];
        if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
        var nIdx = nr * cols + nc;
        var cellVal = grid[nIdx];
        if (closed[nIdx] || cellVal === 0) continue;

        var terrainMult = cellVal === 1 ? 0.72 : (cellVal === 3 ? 0.80 : (cellVal === 4 && unitKind === "tank" ? 1.85 : 1.0));
        var tg = gScore[cur] + dirs[di][2] * terrainMult;
        if (tg < gScore[nIdx]) {
          cameFrom[nIdx] = cur;
          gScore[nIdx] = tg;
          fScore[nIdx] = tg + Math.hypot(goal.c - nc, goal.r - nr);
          heapPush(nIdx);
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
    if (bestIdx === goalIdx) rev[rev.length - 1] = { x: tx, z: tz };
    return rev;
  }

  // Kiểm tra kết nối giữa 2 Sở chỉ huy và 5 thị trấn (dùng cho tự kiểm tra & chống cầu sập khóa map)
  function verifyConnectivity() {
    var d = D();
    if (!ready || !d || !d.ZONES) return { ok: false, details: [] };
    var z = d.ZONES;
    var targets = [z.hqEnemy, z.port, z.south, z.bridge, z.pineHill, z.eastTown];
    var details = [];
    var allOk = true;
    for (var i = 0; i < targets.length; i++) {
      var t = targets[i];
      var pathInf = findPath(z.hqPlayer.x, z.hqPlayer.z, t.x, t.z, "infantry");
      var pathTank = findPath(z.hqPlayer.x, z.hqPlayer.z, t.x, t.z, "tank");
      var lastI = pathInf[pathInf.length - 1];
      var lastT = pathTank[pathTank.length - 1];
      var okI = Math.hypot(lastI.x - t.x, lastI.z - t.z) < 22;
      var okT = Math.hypot(lastT.x - t.x, lastT.z - t.z) < 26;
      if (!okI || !okT) allOk = false;
      details.push({ name: t.name, infantryOk: okI, tankOk: okT, steps: pathInf.length });
    }
    return { ok: allOk, details: details };
  }

  function clear() {
    ready = false;
    gridInfantry = null;
    gridTank = null;
    gridTruck = null;
  }

  return {
    build: build,
    rebuild: build,
    clear: clear,
    isReady: function () { return ready; },
    isWalkable: isWalkable,
    findPath: findPath,
    findNearestWalkableWorld: findNearestWalkableWorld,
    verifyConnectivity: verifyConnectivity
  };
})();