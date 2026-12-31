// Dữ liệu địa hình mềm mại, biển 1/3 bên trái (3 vịnh + mũi đá), sông cong chữ S đổ ra cửa sông hình phễu,
// 4 cầu đặt vuông góc sông (Đá vòm / Sắt giàn / Phao), núi cao mép trên & phải, đồi nhiều chỏm,
// mạng đường cong 3 cấp theo hạt giống cố định & hệ thống chỗ ẩn nấp công bằng 2 phe (v1.0.34)
// - Giữ nguyên 100% địa hình, đường, nhà, vị trí khu của v1.0.32
// - Bổ sung: vùng rừng, độ dốc núi, đồi cao, kiểm tra tầm nhìn (LOS) và trạng thái cầu sập/sửa
window.FrontlineMapData = (function () {
  var MAP_W = 720;
  var MAP_H = 510;
  var HALF_W = MAP_W * 0.5; // 360
  var HALF_H = MAP_H * 0.5; // 255
  var WATER_Y = 0.0;
  var MAP_SEED = 202604;

  var CHUNK_COLS = 6;
  var CHUNK_ROWS = 4;
  var CHUNK_W = MAP_W / CHUNK_COLS; // 120
  var CHUNK_H = MAP_H / CHUNK_ROWS; // 127.5

  function createRng(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function hash2(ix, iz) {
    var n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function smoothstep(e0, e1, x) {
    var t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  function noise2(x, z) {
    var ix = Math.floor(x), iz = Math.floor(z);
    var fx = x - ix, fz = z - iz;
    var ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    var uz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
    var a = hash2(ix, iz), b = hash2(ix + 1, iz);
    var c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  }

  function fbm(x, z, octaves) {
    var sum = 0, amp = 0.52, freq = 1.0, norm = 0;
    var oct = octaves || 4;
    for (var i = 0; i < oct; i++) {
      sum += (noise2(x * freq, z * freq) * 2 - 1) * amp;
      norm += amp;
      amp *= 0.5;
      freq *= 2.04;
    }
    return sum / norm;
  }

  function ridged(x, z) {
    var n = noise2(x, z) * 2 - 1;
    return 1.0 - Math.abs(n);
  }

  function buildCatmullCurve(ctrl, spacing) {
    var raw = [];
    var n = ctrl.length;
    for (var i = 0; i < n - 1; i++) {
      var p0 = ctrl[Math.max(0, i - 1)];
      var p1 = ctrl[i];
      var p2 = ctrl[i + 1];
      var p3 = ctrl[Math.min(n - 1, i + 2)];
      var segDist = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      var steps = Math.max(4, Math.ceil(segDist / (spacing || 2.4)));
      for (var s = 0; s < steps; s++) {
        var t = s / steps, t2 = t * t, t3 = t2 * t;
        var x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
        var z = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
        raw.push({ x: x, z: z });
      }
    }
    raw.push({ x: ctrl[n - 1][0], z: ctrl[n - 1][1] });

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
    return { pts: raw, totalLen: totalLen };
  }

  // ===================== 1. SÔNG CONG UỐN KHÚC TỪ NÚI TRÊN/PHẢI ĐỔ RA CỬA BIỂN HÌNH PHỄU =====================
  var RIVER_CURVE = buildCatmullCurve([
    [225, -260], [168, -210], [116, -158], [66, -104],
    [26, -48], [-6, 6], [-44, 48], [-98, 56],
    [-152, 42], [-208, 26], [-275, 16]
  ], 2.2);

  function makeCrossingAtTarget(id, name, kind, tx, tz, len, w, deckY) {
    var pts = RIVER_CURVE.pts;
    var bestD = 1e9, bestIdx = 0;
    for (var i = 0; i < pts.length; i++) {
      var d = Math.hypot(pts[i].x - tx, pts[i].z - tz);
      if (d < bestD) { bestD = d; bestIdx = i; }
    }
    var p = pts[bestIdx];
    var dx = -p.tz;
    var dz =  p.tx;
    if (dx < 0) { dx = -dx; dz = -dz; }
    return {
      id: id, name: name, kind: kind,
      x: p.x, z: p.z,
      dirX: dx, dirZ: dz,
      yaw: Math.atan2(dx, dz),
      len: len, w: w, deckY: deckY,
      startX: p.x - dx * (len * 0.5),
      startZ: p.z - dz * (len * 0.5),
      endX:   p.x + dx * (len * 0.5),
      endZ:   p.z + dz * (len * 0.5),
      hp: 450,
      maxHp: 450,
      destroyed: false,
      repairProgress: 0,
      groupRef: null
    };
  }

  // 4 chỗ qua sông đặt tại nơi sông hẹp, vuông góc với dòng chảy
  var CROSSINGS = [
    makeCrossingAtTarget("north_stone",  "Cầu Đá Bắc",   "stone",   116, -158, 24, 8.2, 2.85),
    makeCrossingAtTarget("mid_pontoon",  "Cầu Phao",     "pontoon",  52,  -86, 23, 6.4, 1.35),
    makeCrossingAtTarget("center_truss", "Cầu Giữa",     "truss",     2,  -12, 26, 8.6, 2.90),
    makeCrossingAtTarget("south_stone",  "Cầu Đá Nam",   "stone",   -34,   40, 26, 8.2, 2.85)
  ];

  function resetBridges() {
    var maxHp = (window.GameConfig && window.GameConfig.FRONTLINE && window.GameConfig.FRONTLINE.STRUCTURES && window.GameConfig.FRONTLINE.STRUCTURES.bridgeMaxHp) || 450;
    for (var i = 0; i < CROSSINGS.length; i++) {
      CROSSINGS[i].maxHp = maxHp;
      CROSSINGS[i].hp = maxHp;
      CROSSINGS[i].destroyed = false;
      CROSSINGS[i].repairProgress = 0;
      if (CROSSINGS[i].groupRef) {
        CROSSINGS[i].groupRef.visible = true;
        CROSSINGS[i].groupRef.position.y = CROSSINGS[i].deckY;
      }
    }
  }

  function setBridgeDestroyed(bridgeId, isDead) {
    for (var i = 0; i < CROSSINGS.length; i++) {
      var cr = CROSSINGS[i];
      if (cr.id === bridgeId) {
        cr.destroyed = Boolean(isDead);
        cr.hp = cr.destroyed ? 0 : cr.maxHp;
        cr.repairProgress = 0;
        if (cr.groupRef) {
          cr.groupRef.visible = !cr.destroyed;
        }
        return cr;
      }
    }
    return null;
  }

  function isBridgePassable(cr, unitKind) {
    if (!cr || cr.destroyed) return false;
    // Cầu phao / cầu gỗ nhẹ chỉ cho bộ binh (infantry / commando), cấm xe tăng & xe tải
    if ((cr.kind === "pontoon" || cr.kind === "wood") && (unitKind === "tank" || unitKind === "truck")) {
      return false;
    }
    return true;
  }

  // 5 thị trấn + 2 Sở chỉ huy ở 2 đầu (Ta bên trái: biển & cảng; Địch bên phải)
  var ZONES = {
    hqPlayer:  { id: "hq_player",  name: "Sở Chỉ Huy Ta",   x: -115, z: -28,  r: 30 },
    hqEnemy:   { id: "hq_enemy",   name: "Sở Chỉ Huy Địch", x: 242,  z: 10,   r: 30 },
    port:      { id: "port",       name: "Cảng",            x: -145, z: -130, r: 36 },
    south:     { id: "south",      name: "Bãi Nam",         x: -125, z: 148,  r: 34 },
    bridge:    { id: "bridge",     name: "Cầu Giữa",        x: CROSSINGS[2].x, z: CROSSINGS[2].z, r: 28 },
    pineHill:  { id: "pine_hill",  name: "Đồi Thông",       x: 158,  z: -86,  r: 38 },
    eastTown:  { id: "east_town",  name: "Thị Trấn Đông",   x: 148,  z: 106,  r: 42 }
  };

  var DEPLOY_ZONES = {
    player: {
      ground: { minX: -165, maxX: -80,  minZ: -85,  maxZ: 20 },
      sea:    { minX: -350, maxX: -225, minZ: -220, maxZ: 220 },
      air:    { minX: -340, maxX: -210, minZ: -230, maxZ: -110 }
    },
    enemy: {
      ground: { minX: 195, maxX: 295, minZ: -65, maxZ: 85 }
    }
  };

  // ===================== 2. MẠNG ĐƯỜNG CONG TỰ NHIÊN NỐI KÍN 4 CẦU & NGÃ BA =====================
  var cN = CROSSINGS[0], cP = CROSSINGS[1], cM = CROSSINGS[2], cS = CROSSINGS[3];

  var ROAD_DEFS = [
    {
      id: "center", tier: "main", width: 7.2,
      pts: [
        [-115, -28], [-74, -34], [-34, -26],
        [cM.startX - cM.dirX * 8, cM.startZ - cM.dirZ * 8],
        [cM.startX, cM.startZ], [cM.x, cM.z], [cM.endX, cM.endZ],
        [cM.endX + cM.dirX * 8, cM.endZ + cM.dirZ * 8],
        [56, 16], [108, 28], [164, 18], [208, 12], [242, 10]
      ]
    },
    {
      id: "north", tier: "main", width: 6.6,
      pts: [
        [-115, -28], [-128, -76], [-145, -130], [-95, -162], [-32, -172], [44, -172],
        [cN.startX - cN.dirX * 8, cN.startZ - cN.dirZ * 8],
        [cN.startX, cN.startZ], [cN.x, cN.z], [cN.endX, cN.endZ],
        [cN.endX + cN.dirX * 8, cN.endZ + cN.dirZ * 8],
        [158, -135], [198, -96], [224, -44], [242, 10]
      ]
    },
    {
      id: "south", tier: "main", width: 6.6,
      pts: [
        [-125, 148], [-88, 126], [-62, 86],
        [cS.startX - cS.dirX * 8, cS.startZ - cS.dirZ * 8],
        [cS.startX, cS.startZ], [cS.x, cS.z], [cS.endX, cS.endZ],
        [cS.endX + cS.dirX * 8, cS.endZ + cS.dirZ * 8],
        [24, 92], [86, 118], [148, 106], [202, 74], [228, 42], [242, 10]
      ]
    },
    {
      id: "pontoon_link", tier: "village", width: 5.0,
      pts: [
        [-145, -130], [-86, -118], [-22, -104],
        [cP.startX - cP.dirX * 7, cP.startZ - cP.dirZ * 7],
        [cP.startX, cP.startZ], [cP.x, cP.z], [cP.endX, cP.endZ],
        [cP.endX + cP.dirX * 7, cP.endZ + cP.dirZ * 7],
        [114, -64], [158, -86]
      ]
    },
    {
      id: "east_link", tier: "village", width: 5.0,
      pts: [
        [158, -86], [146, -34], [164, 18], [158, 66], [148, 106]
      ]
    },
    {
      id: "mid_south_link", tier: "village", width: 4.6,
      pts: [
        [56, 16], [42, 56], [24, 92]
      ]
    },
    { id: "trail_ne", tier: "trail", width: 3.2, pts: [[198, -96], [244, -132], [286, -162]] },
    { id: "trail_se", tier: "trail", width: 3.2, pts: [[148, 106], [198, 152], [254, 186]] },
    { id: "trail_sw", tier: "trail", width: 3.2, pts: [[-125, 148], [-92, 188], [-44, 212]] },
    { id: "trail_nw", tier: "trail", width: 3.2, pts: [[-95, -162], [-64, -202], [-16, -220]] }
  ];

  var ROAD_JUNCTIONS = [
    { x: -115, z: -28,  r: 6.6, tier: "main" },
    { x: -145, z: -130, r: 6.4, tier: "main" },
    { x: -125, z: 148,  r: 6.2, tier: "main" },
    { x: 158,  z: -86,  r: 5.8, tier: "village" },
    { x: 148,  z: 106,  r: 6.6, tier: "main" },
    { x: 242,  z: 10,   r: 6.8, tier: "main" },
    { x: 56,   z: 16,   r: 5.6, tier: "main" },
    { x: 164,  z: 18,   r: 5.8, tier: "main" },
    { x: 24,   z: 92,   r: 5.6, tier: "main" },
    { x: -95,  z: -162, r: 5.0, tier: "main" },
    { x: 198,  z: -96,  r: 5.2, tier: "main" }
  ];

  var CRATERS = [
    { x: -16, z: -2, r: 3.6 }, { x: 22, z: -26, r: 3.4 },
    { x: -24, z: 24, r: 3.2 }, { x: 34, z: 18, r: 3.4 },
    { x: 74, z: -64, r: 3.0 }, { x: 96, z: 98, r: 3.2 }
  ];

  var ROAD_ROUTES = [];
  var ROAD_ROUTE_MAP = {};
  (function buildAllRoutes() {
    var rng = createRng(MAP_SEED);
    for (var i = 0; i < ROAD_DEFS.length; i++) {
      var def = ROAD_DEFS[i];
      var built = buildCatmullCurve(def.pts, 2.5);
      var rt = { id: def.id, tier: def.tier, width: def.width, pts: built.pts, totalLen: built.totalLen };
      ROAD_ROUTES.push(rt);
      ROAD_ROUTE_MAP[rt.id] = rt;
    }
    rng();
  })();

  var staticObstacles = [];
  var coverSpots = [];
  var forestSpots = [];

  function clearObstacles() { staticObstacles = []; }
  function addObstacle(x, z, radius, label, refObj) {
    staticObstacles.push({ x: x, z: z, radius: radius || 3.0, label: label || "obstacle", refObj: refObj || null, alive: true });
  }
  function getObstacles() { return staticObstacles; }

  function clearForestSpots() { forestSpots = []; }
  function addForestSpot(x, z, r) {
    forestSpots.push({ x: x, z: z, r: r || 3.4 });
  }
  function isInForest(x, z) {
    for (var i = 0; i < forestSpots.length; i++) {
      var fs = forestSpots[i];
      var dx = x - fs.x, dz = z - fs.z;
      if (Math.abs(dx) > fs.r || Math.abs(dz) > fs.r) continue;
      if (dx * dx + dz * dz <= fs.r * fs.r) return true;
    }
    return false;
  }

  function clearCoverSpots() { coverSpots = []; }
  function addCoverSpot(x, z, rotY, kind, teamHint) {
    coverSpots.push({ x: x, z: z, rotY: rotY || 0, kind: kind || "sandbag", teamHint: teamHint || "neutral", damageReduction: 0.45 });
  }
  function getCoverSpots() { return coverSpots; }
  function findNearestCover(x, z, maxDist) {
    var best = null, bestD = maxDist || 18;
    for (var i = 0; i < coverSpots.length; i++) {
      var c = coverSpots[i];
      var d = Math.hypot(c.x - x, c.z - z);
      if (d < bestD) { bestD = d; best = c; }
    }
    return best;
  }

  // ===================== 3. BIỂN (1/3 BÊN TRÁI, 3 VỊNH + MŨI ĐÁ) & CỬA SÔNG HÌNH PHỄU =====================
  function getCoastX(z) {
    var bayNorth   =  24.0 * Math.exp(-Math.pow((z + 132) / 42, 2));
    var bayEstuary =  32.0 * Math.exp(-Math.pow((z - 30)  / 48, 2));
    var baySouth   =  26.0 * Math.exp(-Math.pow((z - 165) / 44, 2));
    var capeNorth  = -22.0 * Math.exp(-Math.pow((z + 55)  / 24, 2));
    var capeSouth  = -20.0 * Math.exp(-Math.pow((z - 102) / 24, 2));
    return -195.0 + bayNorth + bayEstuary + baySouth + capeNorth + capeSouth + fbm(0.25, z * 0.014, 3) * 10.0;
  }

  function queryRiver(x, z) {
    var pts = RIVER_CURVE.pts;
    var bestD2 = 1e9, bestIdx = 0;
    for (var i = 0; i < pts.length; i += 2) {
      var dx = x - pts[i].x, dz = z - pts[i].z;
      var d2 = dx * dx + dz * dz;
      if (d2 < bestD2) { bestD2 = d2; bestIdx = i; }
    }
    var lo = Math.max(0, bestIdx - 2), hi = Math.min(pts.length - 1, bestIdx + 2);
    for (var j = lo; j <= hi; j++) {
      var ddx = x - pts[j].x, ddz = z - pts[j].z;
      var dd2 = ddx * ddx + ddz * ddz;
      if (dd2 < bestD2) { bestD2 = dd2; bestIdx = j; }
    }
    var p = pts[bestIdx];
    var tMouth = smoothstep(-25, -165, p.x);
    var halfW = 6.2 + smoothstep(160, -35, p.x) * 2.2 + tMouth * tMouth * 24.0;
    return { dist: Math.sqrt(bestD2), halfW: halfW, tMouth: tMouth, pt: p };
  }

  function getCrossingAt(x, z) {
    for (var i = 0; i < CROSSINGS.length; i++) {
      var c = CROSSINGS[i];
      var rx = x - c.x, rz = z - c.z;
      var along = Math.abs(rx * c.dirX + rz * c.dirZ);
      var across = Math.abs(-rx * c.dirZ + rz * c.dirX);
      if (along <= c.len * 0.54 && across <= c.w * 0.62) return c;
    }
    return null;
  }

  function getRawTerrainHeight(x, z) {
    var coastX = getCoastX(z);
    var seaT = smoothstep(coastX - 36, coastX + 24, x);
    var seaFloor = -5.5 + fbm(x * 0.018, z * 0.018, 3) * 0.9;
    var plainH = 2.25 + fbm(x * 0.012, z * 0.012, 4) * 1.55 + fbm(x * 0.04, z * 0.04, 2) * 0.35;
    var h = seaFloor * (1 - seaT) + plainH * seaT;

    var capes = [[coastX - 6, -55], [coastX - 6, 102]];
    for (var cp = 0; cp < capes.length; cp++) {
      var cd = Math.hypot(x - capes[cp][0], z - capes[cp][1]);
      if (cd < 24) {
        h += (1 - smoothstep(4, 24, cd)) * (4.8 + ridged(x * 0.09, z * 0.09) * 2.5);
      }
    }

    var rv = queryRiver(x, z);
    var bankOuter = rv.halfW + 10.0 + rv.tMouth * 12.0;
    if (rv.dist < bankOuter) {
      var rMask = 1.0 - smoothstep(rv.halfW * 0.48, bankOuter, rv.dist);
      var riverBed = -2.4 - rv.tMouth * 1.8 + fbm(x * 0.06, z * 0.06, 2) * 0.3;
      h = h * (1 - rMask) + Math.min(h, riverBed) * rMask;
    }

    var ridges = [
      { x: 60,  z: -248, r: 68, peak: 17.0 },
      { x: 165, z: -240, r: 72, peak: 19.5 },
      { x: 285, z: -215, r: 82, peak: 22.0 },
      { x: -35, z: -252, r: 62, peak: 14.5 },
      { x: 335, z: -115, r: 72, peak: 19.0 },
      { x: 342, z:   15, r: 68, peak: 17.5 },
      { x: 332, z:  155, r: 76, peak: 19.5 },
      { x: 245, z:  235, r: 64, peak: 15.0 },
      { x: 158, z: -86,  r: 44, peak: 10.5 },
      { x: 180, z: -102, r: 30, peak: 8.2 },
      { x: 138, z: -74,  r: 26, peak: 6.4 },
      { x: -48, z: -88,  r: 34, peak: 6.8 },
      { x:  84, z:  54,  r: 32, peak: 6.2 },
      { x: -58, z:  156, r: 30, peak: 5.8 }
    ];
    for (var hi = 0; hi < ridges.length; hi++) {
      var rg = ridges[hi];
      var hd = Math.hypot(x - rg.x, z - rg.z);
      if (hd < rg.r) {
        var falloff = 1.0 - smoothstep(rg.r * 0.1, rg.r, hd);
        var crag = 0.72 + ridged(x * 0.048 + hi, z * 0.048) * 0.40 + fbm(x * 0.10, z * 0.10, 2) * 0.14;
        h += falloff * falloff * rg.peak * crag;
      }
    }

    var flats = [
      { x: 158,  z: -86,  r: 14, th: 9.6 },
      { x: -115, z: -28,  r: 24, th: 2.6 },
      { x: 242,  z:  10,  r: 24, th: 2.8 },
      { x: -145, z: -130, r: 26, th: 2.3 },
      { x: -125, z: 148,  r: 24, th: 2.5 },
      { x: 148,  z: 106,  r: 36, th: 2.6 }
    ];
    for (var f = 0; f < flats.length; f++) {
      var fl = flats[f];
      var fd = Math.hypot(x - fl.x, z - fl.z);
      if (fd < fl.r * 1.4) {
        var ff = 1 - smoothstep(fl.r * 0.55, fl.r * 1.4, fd);
        h = h * (1 - ff) + fl.th * ff;
      }
    }

    for (var c = 0; c < CRATERS.length; c++) {
      var cd2 = Math.hypot(x - CRATERS[c].x, z - CRATERS[c].z);
      if (cd2 < CRATERS[c].r) {
        h -= (1 - smoothstep(0, CRATERS[c].r, cd2)) * 1.05;
      }
    }
    return h;
  }

  function getHeightAt(x, z) {
    var h = getRawTerrainHeight(x, z);

    for (var ci = 0; ci < CROSSINGS.length; ci++) {
      var cr = CROSSINGS[ci];
      var ends = [[cr.startX, cr.startZ, -1], [cr.endX, cr.endZ, 1]];
      for (var e = 0; e < 2; e++) {
        var rx = x - ends[e][0], rz = z - ends[e][1], sign = ends[e][2];
        var along = (rx * cr.dirX + rz * cr.dirZ) * sign;
        var across = Math.abs(-rx * cr.dirZ + rz * cr.dirX);
        if (along >= -2.5 && along <= 13.0 && across <= cr.w * 1.35) {
          var aT = 1 - smoothstep(0, 13.0, Math.max(0, along));
          var cT = 1 - smoothstep(cr.w * 0.55, cr.w * 1.35, across);
          var blend = aT * cT;
          h = h * (1 - blend) + (cr.deckY - 0.10) * blend;
        }
      }
    }

    var rv = queryRiver(x, z);
    if (rv.dist > rv.halfW + 2.0 && h > 0.65) {
      var bestBlend = 0;
      for (var r = 0; r < ROAD_ROUTES.length; r++) {
        var rt = ROAD_ROUTES[r];
        var pts = rt.pts;
        var halfW = rt.width * 0.5;
        for (var p = 0; p < pts.length; p += 3) {
          var dx = x - pts[p].x, dz = z - pts[p].z;
          if (Math.abs(dx) > 13 || Math.abs(dz) > 13) continue;
          var d2 = dx * dx + dz * dz;
          var outerR = halfW + 4.2;
          if (d2 < outerR * outerR) {
            var b = 1 - smoothstep(halfW * 0.8, outerR, Math.sqrt(d2));
            if (b > bestBlend) bestBlend = b;
          }
        }
      }
      if (bestBlend > 0.01) {
        var avgH = (
          getRawTerrainHeight(x + 3.5, z) + getRawTerrainHeight(x - 3.5, z) +
          getRawTerrainHeight(x, z + 3.5) + getRawTerrainHeight(x, z - 3.5)
        ) * 0.25;
        h = h * (1 - bestBlend * 0.72) + Math.max(1.6, avgH) * (bestBlend * 0.72);
      }
    }
    return h;
  }

  function isWater(x, z) {
    var cr = getCrossingAt(x, z);
    if (cr && !cr.destroyed) return false;
    return getHeightAt(x, z) < WATER_Y + 0.15;
  }

  function getSurfaceHeightAt(x, z) {
    var cr = getCrossingAt(x, z);
    var h = getHeightAt(x, z);
    if (cr && !cr.destroyed) return Math.max(h, cr.deckY);
    return h;
  }

  // Độ dốc địa hình (chặn dốc núi dựng đứng, không chặn mặt đường & cầu)
  function getSlopeAt(x, z) {
    if (getCrossingAt(x, z) || isNearRoad(x, z, 2.0)) return 0;
    var hL = getHeightAt(x - 2.0, z), hR = getHeightAt(x + 2.0, z);
    var hD = getHeightAt(x, z - 2.0), hU = getHeightAt(x, z + 2.0);
    return Math.hypot((hR - hL) * 0.25, (hU - hD) * 0.25);
  }

  function isSteepSlope(x, z) {
    if (getCrossingAt(x, z) || isNearRoad(x, z, 2.0)) return false;
    var lim = (window.GameConfig && window.GameConfig.FRONTLINE && window.GameConfig.FRONTLINE.TERRAIN && window.GameConfig.FRONTLINE.TERRAIN.steepSlopeLimit) || 0.46;
    return getSlopeAt(x, z) > lim;
  }

  function isHighHill(x, z) {
    var minY = (window.GameConfig && window.GameConfig.FRONTLINE && window.GameConfig.FRONTLINE.TERRAIN && window.GameConfig.FRONTLINE.TERRAIN.highHillMinY) || 5.2;
    return getHeightAt(x, z) >= minY;
  }

  // Kiểm tra tầm nhìn (Line of Sight): nhà/công trình còn đứng và rừng cây dày chặn tầm nhìn & đạn thẳng
  function hasLineOfSight(x1, z1, x2, z2) {
    var dist = Math.hypot(x2 - x1, z2 - z1);
    if (dist < 6.0) return true;
    var steps = Math.max(3, Math.floor(dist / 5.0));
    var forestHits = 0;
    var elevated = Math.max(getHeightAt(x1, z1), getHeightAt(x2, z2)) >= 6.8;

    for (var s = 1; s < steps; s++) {
      var t = s / steps;
      var px = x1 + (x2 - x1) * t;
      var pz = z1 + (z2 - z1) * t;

      for (var o = 0; o < staticObstacles.length; o++) {
        var ob = staticObstacles[o];
        if (!ob.alive || ob.radius < 4.4) continue;
        // Nếu nhà đã đổ nát hoàn toàn (state >= 2) thì không còn chặn tầm nhìn
        if (ob.refObj && ob.refObj.state >= 2) continue;
        var dx = px - ob.x, dz = pz - ob.z;
        var rad = ob.radius * 0.80;
        if (dx * dx + dz * dz < rad * rad) return false;
      }

      if (!elevated && isInForest(px, pz)) {
        forestHits++;
        if (forestHits >= 2) return false;
      }
    }
    return true;
  }

  function sampleRouteAt(routeId, distS) {
    var rt = ROAD_ROUTE_MAP[routeId] || ROAD_ROUTES[0];
    var pts = rt.pts;
    var s = Math.max(0, Math.min(rt.totalLen, distS));
    var lo = 0, hi = pts.length - 1;
    while (lo < hi - 1) {
      var mid = (lo + hi) >> 1;
      if (pts[mid].s <= s) lo = mid; else hi = mid;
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

  function isNearRoad(x, z, extraPad) {
    var pad = extraPad || 2.0;
    for (var r = 0; r < ROAD_ROUTES.length; r++) {
      var rt = ROAD_ROUTES[r];
      var lim = rt.width * 0.5 + pad;
      var lim2 = lim * lim;
      var pts = rt.pts;
      for (var p = 0; p < pts.length; p += 2) {
        var dx = x - pts[p].x, dz = z - pts[p].z;
        if (Math.abs(dx) > lim || Math.abs(dz) > lim) continue;
        if (dx * dx + dz * dz < lim2) return true;
      }
    }
    return false;
  }

  function getNearestRoadPoint(x, z) {
    var bestD2 = 1e9, bestPt = null;
    for (var r = 0; r < ROAD_ROUTES.length; r++) {
      var pts = ROAD_ROUTES[r].pts;
      for (var p = 0; p < pts.length; p += 3) {
        var dx = x - pts[p].x, dz = z - pts[p].z;
        var d2 = dx * dx + dz * dz;
        if (d2 < bestD2) { bestD2 = d2; bestPt = pts[p]; }
      }
    }
    return bestPt;
  }

  function getChunkCoord(x, z) {
    var col = Math.floor((x + HALF_W) / CHUNK_W);
    var row = Math.floor((z + HALF_H) / CHUNK_H);
    return { col: Math.max(0, Math.min(CHUNK_COLS - 1, col)), row: Math.max(0, Math.min(CHUNK_ROWS - 1, row)) };
  }
  function getChunkKey(col, row) { return col + "_" + row; }

  return {
    MAP_W: MAP_W, MAP_H: MAP_H, HALF_W: HALF_W, HALF_H: HALF_H, WATER_Y: WATER_Y, MAP_SEED: MAP_SEED,
    CHUNK_COLS: CHUNK_COLS, CHUNK_ROWS: CHUNK_ROWS, CHUNK_W: CHUNK_W, CHUNK_H: CHUNK_H,
    RIVER_CURVE: RIVER_CURVE, CROSSINGS: CROSSINGS, ZONES: ZONES, DEPLOY_ZONES: DEPLOY_ZONES,
    ROAD_ROUTES: ROAD_ROUTES, ROAD_JUNCTIONS: ROAD_JUNCTIONS, CRATERS: CRATERS,
    resetBridges: resetBridges, setBridgeDestroyed: setBridgeDestroyed, isBridgePassable: isBridgePassable,
    createRng: createRng, fbm: fbm, ridged: ridged, smoothstep: smoothstep,
    getCoastX: getCoastX, queryRiver: queryRiver,
    getHeightAt: getHeightAt, getSurfaceHeightAt: getSurfaceHeightAt,
    getCrossingAt: getCrossingAt, isWater: isWater,
    getSlopeAt: getSlopeAt, isSteepSlope: isSteepSlope, isHighHill: isHighHill, hasLineOfSight: hasLineOfSight,
    sampleRouteAt: sampleRouteAt, isNearRoad: isNearRoad, getNearestRoadPoint: getNearestRoadPoint,
    clearObstacles: clearObstacles, addObstacle: addObstacle, getObstacles: getObstacles,
    clearForestSpots: clearForestSpots, addForestSpot: addForestSpot, isInForest: isInForest,
    clearCoverSpots: clearCoverSpots, addCoverSpot: addCoverSpot, getCoverSpots: getCoverSpots, findNearestCover: findNearestCover,
    getChunkCoord: getChunkCoord, getChunkKey: getChunkKey
  };
})();