// Dữ liệu địa hình, sông (4 chỗ qua), 5 tuyến đường spline liền mạch, phân ô (Chunk 6x4) & va chạm cứng
// Bản đồ Mặt Trận mở rộng 660m x 480m (v1.0.27) — san phẳng đất dưới đường, khớp đầu cầu & dẫn đường cho xe
window.FrontlineMapData = (function () {
  // Tỉ lệ 720x510 khớp màn hình ngang 20:9 khi nhìn nghiêng 3D (720 / (510 * sinTilt) ≈ 2.22 = 20:9)
  var MAP_W = 720;
  var MAP_H = 510;
  var HALF_W = MAP_W * 0.5; // 360
  var HALF_H = MAP_H * 0.5; // 255

  var CHUNK_COLS = 6;
  var CHUNK_ROWS = 4;
  var CHUNK_W = MAP_W / CHUNK_COLS; // 120
  var CHUNK_H = MAP_H / CHUNK_ROWS; // 127.5

  // 4 chỗ qua sông (Cầu Bắc, Cầu Gỗ Phụ, Cầu Giữa sắt giàn, Cầu Nam)
  var CROSSINGS = [
    { id: "north_bridge", name: "Cầu Bắc",    kind: "concrete", x: -4,  z: -125, len: 30, w: 8.4, deckY: 2.80 },
    { id: "wood_bridge",  name: "Cầu Gỗ Phụ", kind: "wood",     x: 6,   z: -38,  len: 26, w: 4.2, deckY: 2.40 },
    { id: "mid_bridge",   name: "Cầu Giữa",   kind: "truss",    x: 0,   z: 0,    len: 32, w: 8.6, deckY: 2.86 },
    { id: "south_bridge", name: "Cầu Nam",    kind: "concrete", x: -6,  z: 115,  len: 30, w: 8.4, deckY: 2.80 }
  ];

  // Vùng đặt quân khớp bản đồ 720x510 (Ta bên trái: biển, cảng, HQ; Địch bên phải)
  var DEPLOY_ZONES = {
    player: {
      ground: { minX: -245, maxX: -165, minZ: -65,  maxZ: 85 },
      sea:    { minX: -350, maxX: -265, minZ: -210, maxZ: 210 },
      air:    { minX: -340, maxX: -230, minZ: -220, maxZ: -110 }
    },
    enemy: {
      ground: { minX: 195, maxX: 310, minZ: -95, maxZ: 95 }
    }
  };

  // 5 thị trấn mở rộng + 2 Sở chỉ huy ở 2 đầu
  var ZONES = {
    hqPlayer:  { id: "hq_player",  name: "Sở Chỉ Huy Ta",   x: -230, z: 8,    r: 32 },
    hqEnemy:   { id: "hq_enemy",   name: "Sở Chỉ Huy Địch", x: 245,  z: -8,   r: 32 },
    port:      { id: "port",       name: "Cảng",            x: -145, z: -115, r: 38 },
    south:     { id: "south",      name: "Bãi Nam",         x: -135, z: 120,  r: 36 },
    bridge:    { id: "bridge",     name: "Cầu Giữa",        x: 0,    z: 0,    r: 30 },
    pineHill:  { id: "pine_hill",  name: "Đồi Thông",       x: 155,  z: -125, r: 40 },
    eastTown:  { id: "east_town",  name: "Thị Trấn Đông",   x: 175,  z: 110,  r: 44 }
  };

  // 5 tuyến đường cong spline liền mạch (3 hướng tiến quân + 2 tuyến nối dọc)
  var ROAD_DEFS = [
    {
      id: "center", width: 7.6,
      pts: [
        [-230, 8], [-175, 6], [-110, 3], [-45, 1], [-16, 0],
        [0, 0], [16, 0], [65, -2], [130, -4], [190, -6], [245, -8]
      ]
    },
    {
      id: "north", width: 6.8,
      pts: [
        [-230, 8], [-200, -45], [-170, -90], [-145, -115], [-90, -123],
        [-35, -125], [-19, -125], [-4, -125], [11, -125], [55, -125],
        [110, -125], [155, -125], [195, -95], [225, -50], [245, -8]
      ]
    },
    {
      id: "south", width: 6.8,
      pts: [
        [-230, 8], [-198, 58], [-168, 98], [-135, 120], [-82, 118],
        [-36, 116], [-21, 115], [-6, 115], [9, 115], [58, 114],
        [120, 112], [175, 110], [210, 75], [232, 35], [245, -8]
      ]
    },
    {
      id: "west_link", width: 5.6,
      pts: [
        [-145, -115], [-143, -55], [-140, 4], [-138, 62], [-135, 120]
      ]
    },
    {
      id: "east_link", width: 5.8,
      pts: [
        [155, -125], [160, -65], [165, -5], [170, 52], [175, 110]
      ]
    }
  ];

  // Các nút giao (ngã ba / ngã tư) cần đắp kín nhựa đường
  var ROAD_JUNCTIONS = [
    { x: -230, z: 8,    r: 6.8 },
    { x: 245,  z: -8,   r: 6.8 },
    { x: -145, z: -115, r: 6.2 },
    { x: -135, z: 120,  r: 6.2 },
    { x: 155,  z: -125, r: 6.2 },
    { x: 175,  z: 110,  r: 6.5 },
    { x: -140, z: 4,    r: 5.8 },
    { x: 165,  z: -5,   r: 5.8 }
  ];

  var staticObstacles = [];

  function clearObstacles() { staticObstacles = []; }
  function addObstacle(x, z, radius, label) {
    staticObstacles.push({ x: x, z: z, radius: radius || 3.0, label: label || "obstacle" });
  }
  function getObstacles() { return staticObstacles; }

  function hash2(ix, iz) {
    var n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }
  function noise2(x, z) {
    var ix = Math.floor(x), iz = Math.floor(z);
    var fx = x - ix, fz = z - iz;
    var ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
    var a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  }
  function fbm(x, z) {
    return (noise2(x, z) * 2 - 1) * 0.55 +
           (noise2(x * 2.1, z * 2.1) * 2 - 1) * 0.30 +
           (noise2(x * 4.3, z * 4.3) * 2 - 1) * 0.15;
  }
  function smoothstep(e0, e1, x) {
    var t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  }

  // Nội suy Catmull-Rom tạo dải điểm mượt cách nhau ~2.5m
  function buildSampledRoute(def) {
    var ctrl = def.pts;
    var raw = [];
    var n = ctrl.length;
    for (var i = 0; i < n - 1; i++) {
      var p0 = ctrl[Math.max(0, i - 1)];
      var p1 = ctrl[i];
      var p2 = ctrl[i + 1];
      var p3 = ctrl[Math.min(n - 1, i + 2)];
      var segDist = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      var steps = Math.max(4, Math.ceil(segDist / 2.5));
      for (var s = 0; s < steps; s++) {
        var t = s / steps, t2 = t * t, t3 = t2 * t;
        var x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
        var z = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
        raw.push({ x: x, z: z });
      }
    }
    raw.push({ x: ctrl[n - 1][0], z: ctrl[n - 1][1] });

    // Tính chiều dài tích lũy & vector tiếp tuyến (tx, tz)
    var totalLen = 0;
    for (var k = 0; k < raw.length; k++) {
      if (k > 0) totalLen += Math.hypot(raw[k].x - raw[k - 1].x, raw[k].z - raw[k - 1].z);
      raw[k].s = totalLen;
      var prev = raw[Math.max(0, k - 1)];
      var next = raw[Math.min(raw.length - 1, k + 1)];
      var dx = next.x - prev.x, dz = next.z - prev.z;
      var dl = Math.hypot(dx, dz) || 1;
      raw[k].tx = dx / dl;
      raw[k].tz = dz / dl;
    }
    return { id: def.id, width: def.width, pts: raw, totalLen: totalLen };
  }

  var ROAD_ROUTES = [];
  var ROAD_ROUTE_MAP = {};
  for (var ri = 0; ri < ROAD_DEFS.length; ri++) {
    var built = buildSampledRoute(ROAD_DEFS[ri]);
    ROAD_ROUTES.push(built);
    ROAD_ROUTE_MAP[built.id] = built;
  }

  // Lấy vị trí & hướng xe tại khoảng cách s dọc theo 1 tuyến đường spline
  function sampleRouteAt(routeId, distS) {
    var rt = ROAD_ROUTE_MAP[routeId] || ROAD_ROUTES[0];
    var pts = rt.pts;
    var s = Math.max(0, Math.min(rt.totalLen, distS));
    // Tìm kiếm nhị phân
    var lo = 0, hi = pts.length - 1;
    while (lo < hi - 1) {
      var mid = (lo + hi) >> 1;
      if (pts[mid].s <= s) lo = mid;
      else hi = mid;
    }
    var a = pts[lo], b = pts[hi];
    var span = Math.max(0.0001, b.s - a.s);
    var f = (s - a.s) / span;
    return {
      x: a.x + (b.x - a.x) * f,
      z: a.z + (b.z - a.z) * f,
      tx: a.tx + (b.tx - a.tx) * f,
      tz: a.tz + (b.tz - a.tz) * f,
      totalLen: rt.totalLen
    };
  }

  // Bờ biển phía Tây (bên trái màn hình: vịnh biển ôm sát 3 cầu tàu của Cảng tại z=-115)
  function getCoastX(z) {
    var portBay = 92.0 * Math.exp(-Math.pow((z + 115.0) / 48.0, 2));
    return -255.0 + Math.sin(z * 0.015) * 12.0 + portBay;
  }

  // Sông dài uốn lượn dọc trục Z
  function getRiverCenterX(z) {
    return Math.sin(z * 0.018) * 12.0 + Math.cos(z * 0.037) * 5.0;
  }

  // Tính độ cao đất nền thô (chưa san đường)
  function getRawTerrainHeight(x, z) {
    var coastX = getCoastX(z);
    if (x < coastX) return Math.max(-4.2, (x - coastX) * 0.22);
    var coastRise = smoothstep(coastX, coastX + 14, x);

    var distRiv = Math.abs(x - getRiverCenterX(z));
    var bankT = smoothstep(8.5, 17.5, distRiv);
    var baseLand = 2.4 + fbm(x * 0.018, z * 0.018) * 2.2 + fbm(x * 0.045, z * 0.045) * 0.6;
    var h = (-2.8 * (1 - bankT) + baseLand * bankT) * coastRise + (-3.0) * (1 - coastRise);

    var hills = [
      { x: 155, z: -125, r: 46, peak: 8.5 },
      { x: 78,  z: -68,  r: 28, peak: 4.5 },
      { x: -75, z: -55,  r: 26, peak: 3.8 },
      { x: 85,  z: 58,   r: 26, peak: 3.6 },
      { x: 285, z: -165, r: 58, peak: 12.0 },
      { x: 295, z: 165,  r: 55, peak: 10.5 }
    ];
    for (var hi = 0; hi < hills.length; hi++) {
      var hl = hills[hi];
      var hd = Math.hypot(x - hl.x, z - hl.z);
      if (hd < hl.r) h += (1 - smoothstep(hl.r * 0.25, hl.r, hd)) * hl.peak;
    }

    var flats = [
      { x: -230, z: 8,    r: 30, th: 2.5 },
      { x: 245,  z: -8,   r: 30, th: 2.6 },
      { x: -145, z: -115, r: 34, th: 2.3 },
      { x: -135, z: 120,  r: 32, th: 2.4 },
      { x: 175,  z: 110,  r: 40, th: 2.6 }
    ];
    for (var f = 0; f < flats.length; f++) {
      var fl = flats[f];
      var fd = Math.hypot(x - fl.x, z - fl.z);
      if (fd < fl.r * 1.35) {
        var ff = 1 - smoothstep(fl.r * 0.6, fl.r * 1.35, fd);
        h = h * (1 - ff) + fl.th * ff;
      }
    }
    return h;
  }

  // Hàm địa hình chính thức: san phẳng & làm mượt mặt đất dưới các tuyến đường + nối êm vào đầu cầu
  function getHeightAt(x, z) {
    var h = getRawTerrainHeight(x, z);

    // 1. Nối êm bờ đất 2 đầu cầu lên đúng độ cao deckY của từng cây cầu
    for (var ci = 0; ci < CROSSINGS.length; ci++) {
      var cr = CROSSINGS[ci];
      var dxC = Math.abs(x - cr.x);
      var dzC = Math.abs(z - cr.z);
      var halfLen = cr.len * 0.5;
      if (dxC >= halfLen - 2.0 && dxC <= halfLen + 14.0 && dzC <= cr.w * 1.15) {
        var rxT = 1 - smoothstep(halfLen, halfLen + 14.0, dxC);
        var rzT = 1 - smoothstep(cr.w * 0.55, cr.w * 1.15, dzC);
        var rampF = rxT * rzT;
        h = h * (1 - rampF) + (cr.deckY - 0.12) * rampF;
      }
    }

    // 2. Làm phẳng & mượt mặt đất ngay dưới các tuyến đường (chỉ trên phần đất liền)
    var distRiv = Math.abs(x - getRiverCenterX(z));
    if (distRiv > 13.0) {
      var bestBlend = 0;
      for (var r = 0; r < ROAD_ROUTES.length; r++) {
        var rt = ROAD_ROUTES[r];
        var pts = rt.pts;
        var halfW = rt.width * 0.5;
        for (var p = 0; p < pts.length; p += 3) {
          var dx = x - pts[p].x;
          var dz = z - pts[p].z;
          if (Math.abs(dx) > 16 || Math.abs(dz) > 16) continue;
          var d2 = dx * dx + dz * dz;
          var outerR = halfW + 5.0;
          if (d2 < outerR * outerR) {
            var b = 1 - smoothstep(halfW * 0.85, outerR, Math.sqrt(d2));
            if (b > bestBlend) bestBlend = b;
          }
        }
      }
      if (bestBlend > 0.01) {
        // Làm mượt cao độ địa hình dưới đường bằng trung bình 4 điểm lân cận
        var avgH = (
          getRawTerrainHeight(x + 4, z) + getRawTerrainHeight(x - 4, z) +
          getRawTerrainHeight(x, z + 4) + getRawTerrainHeight(x, z - 4)
        ) * 0.25;
        var smoothH = Math.max(2.15, avgH);
        h = h * (1 - bestBlend * 0.75) + smoothH * (bestBlend * 0.75);
      }
    }
    return h;
  }

  function getCrossingAt(x, z) {
    for (var i = 0; i < CROSSINGS.length; i++) {
      var c = CROSSINGS[i];
      if (Math.abs(x - c.x) <= c.len * 0.52 && Math.abs(z - c.z) <= c.w * 0.55) {
        return c;
      }
    }
    return null;
  }

  function isWater(x, z) {
    if (getCrossingAt(x, z)) return false;
    return getHeightAt(x, z) < 0.25;
  }

  function getSurfaceHeightAt(x, z) {
    var cr = getCrossingAt(x, z);
    var h = getHeightAt(x, z);
    if (cr) return Math.max(h, cr.deckY);
    return h;
  }

  function getChunkCoord(x, z) {
    var col = Math.floor((x + HALF_W) / CHUNK_W);
    var row = Math.floor((z + HALF_H) / CHUNK_H);
    return {
      col: Math.max(0, Math.min(CHUNK_COLS - 1, col)),
      row: Math.max(0, Math.min(CHUNK_ROWS - 1, row))
    };
  }

  function getChunkKey(col, row) { return col + "_" + row; }

  return {
    MAP_W: MAP_W,
    MAP_H: MAP_H,
    HALF_W: HALF_W,
    HALF_H: HALF_H,
    CHUNK_COLS: CHUNK_COLS,
    CHUNK_ROWS: CHUNK_ROWS,
    CHUNK_W: CHUNK_W,
    CHUNK_H: CHUNK_H,
    CROSSINGS: CROSSINGS,
    ZONES: ZONES,
    DEPLOY_ZONES: DEPLOY_ZONES,
    ROAD_ROUTES: ROAD_ROUTES,
    ROAD_JUNCTIONS: ROAD_JUNCTIONS,
    sampleRouteAt: sampleRouteAt,
    clearObstacles: clearObstacles,
    addObstacle: addObstacle,
    getObstacles: getObstacles,
    fbm: fbm,
    smoothstep: smoothstep,
    getCoastX: getCoastX,
    getRiverCenterX: getRiverCenterX,
    getHeightAt: getHeightAt,
    getSurfaceHeightAt: getSurfaceHeightAt,
    getCrossingAt: getCrossingAt,
    isWater: isWater,
    getChunkCoord: getChunkCoord,
    getChunkKey: getChunkKey
  };
})();
