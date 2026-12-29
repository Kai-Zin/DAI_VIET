// Chiến trường Nội Lục quy mô 4x (480 x 296, tràn viền 4800 x 3600) - v1.0.10
// Dùng cho: Mông Cổ & Phòng thủ Quân khu Việt Nam (chỉ Bộ & Không, không có Hải quân)
// - Dãy núi đá bao quanh, thung lũng trung tâm, đèo hẹp chiến thuật
// - Sông uốn lượn cắt ngang thung lũng với 4 cây cầu, thị trấn trung tâm, 3 sân bay, chiến hào nhiều lớp
window.BattleInlandMap = (function () {
  var MAP_WIDTH = 480;
  var MAP_HEIGHT = 296;
  var HALF_W = MAP_WIDTH * 0.5;   // 240
  var HALF_H = MAP_HEIGHT * 0.5;  // 148
  var WATER_LEVEL = 0.0;

  var rootGroup = null;
  var waterMesh = null;
  var waterTex = null;
  var smokeColumns = [];
  var distantArtilleryTimer = 3.0;

  // Đường cong sông cắt ngang thung lũng từ Bắc xuống Nam
  var RIVER_CTRL = [
    { x: 34,  z: -158, w: 14 },
    { x: 18,  z: -98,  w: 16 },
    { x: -8,  z: -36,  w: 18 },
    { x: 14,  z: 26,   w: 18 },
    { x: -12, z: 88,   w: 16 },
    { x: -28, z: 158,  w: 15 }
  ];

  // 4 cây cầu bắc qua sông
  var BRIDGES = [
    { id: "in_b1", x: 16,  z: -96, angle: 1.42, width: 12.0, length: 26, y: 2.0 },
    { id: "in_b2", x: -6,  z: -34, angle: 1.52, width: 13.0, length: 28, y: 2.0 },
    { id: "in_b3", x: 12,  z: 28,  angle: 1.48, width: 12.5, length: 28, y: 2.0 },
    { id: "in_b4", x: -12, z: 88,  angle: 1.62, width: 12.0, length: 26, y: 2.0 }
  ];

  function C() {
    return window.BattleMapCommon;
  }

  function sampleRiver(ctrl) {
    var out = [];
    var steps = 12;
    for (var i = 0; i < ctrl.length - 1; i++) {
      var p0 = ctrl[Math.max(0, i - 1)];
      var p1 = ctrl[i];
      var p2 = ctrl[i + 1];
      var p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
      for (var s = 0; s < steps; s++) {
        var t = s / steps, t2 = t * t, t3 = t2 * t;
        var x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
        var z = 0.5 * ((2 * p1.z) + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3);
        var w = p1.w + (p2.w - p1.w) * t;
        out.push({ x: x, z: z, w: w });
      }
    }
    out.push(ctrl[ctrl.length - 1]);
    return out;
  }

  var riverSamples = sampleRiver(RIVER_CTRL);

  function getRiverInfo(x, z) {
    var bestD2 = 1e9, bestW = 16;
    for (var i = 0; i < riverSamples.length; i++) {
      var p = riverSamples[i];
      var dx = x - p.x, dz = z - p.z;
      var d2 = dx * dx + dz * dz;
      if (d2 < bestD2) { bestD2 = d2; bestW = p.w; }
    }
    return { dist: Math.sqrt(bestD2), halfWidth: bestW * 0.5 };
  }

  function isBridge(x, z) {
    for (var i = 0; i < BRIDGES.length; i++) {
      var b = BRIDGES[i];
      var dx = x - b.x, dz = z - b.z;
      var ca = Math.cos(-b.angle), sa = Math.sin(-b.angle);
      var lx = dx * ca - dz * sa;
      var lz = dx * sa + dz * ca;
      if (Math.abs(lx) <= b.width * 0.62 && Math.abs(lz) <= b.length * 0.56) return true;
    }
    return false;
  }

  function getHeightAt(x, z) {
    var com = C();
    if (!com) return 2.5;

    // 1. Nền thung lũng thảo nguyên gợn sóng nhẹ
    var h = 3.2 + com.fbm(x * 0.012, z * 0.012, 4) * 3.2 + com.fbm(x * 0.032, z * 0.032, 2) * 0.9;

    // 2. Dãy núi đá bao quanh 4 viền bản đồ (tạo lòng chảo thung lũng)
    var edgeX = com.smoothstep(172, 245, Math.abs(x));
    var edgeZ = com.smoothstep(106, 156, Math.abs(z));
    var rim = Math.max(edgeX, edgeZ);
    if (rim > 0) {
      var ridge = Math.abs(com.fbm(x * 0.022 + 4.1, z * 0.022 - 2.7, 4));
      h += rim * (12.0 + ridge * 22.0);
    }

    // 3. 2 khối núi tạo đèo hẹp chiến thuật ở cánh Bắc-Giữa và Nam-Giữa
    var passNorth = 1 - com.smoothstep(12, 38, Math.hypot(x - 76, z + 64));
    var passSouth = 1 - com.smoothstep(12, 38, Math.hypot(x - 68, z - 66));
    var westHill  = 1 - com.smoothstep(14, 42, Math.hypot(x + 76, z + 52));
    h += passNorth * 14.5 + passSouth * 14.0 + westHill * 11.5;

    // 4. San phẳng 3 sân bay, thị trấn trung tâm, Thủ đô và 2 vùng đặt Bộ (Tấn công / Phòng thủ)
    var flats = [
      { x: -124, z: 74,  r: 32, targetH: 3.2 }, // Sân bay Tây Nam
      { x: 118,  z: 86,  r: 32, targetH: 3.4 }, // Sân bay Đông Nam
      { x: 118,  z: -88, r: 32, targetH: 3.4 }, // Sân bay Đông Bắc
      { x: -46,  z: -4,  r: 28, targetH: 3.0 }, // Thị trấn trung tâm
      { x: 152,  z: 0,   r: 34, targetH: 3.8 }, // Thủ đô địch
      { x: -142, z: 0,   r: 48, targetH: 3.0 }, // Vùng đặt Bộ (Tấn công)
      { x: 136,  z: 0,   r: 48, targetH: 3.6 }  // Vùng đặt Bộ (Phòng thủ)
    ];
    for (var f = 0; f < flats.length; f++) {
      var fl = flats[f];
      var fd = Math.hypot(x - fl.x, z - fl.z);
      if (fd < fl.r * 1.4) {
        var ff = 1 - com.smoothstep(fl.r * 0.55, fl.r * 1.4, fd);
        h = h * (1 - ff) + fl.targetH * ff;
      }
    }

    // 5. Đào lòng sông cắt ngang thung lũng
    var riv = getRiverInfo(x, z);
    if (riv.dist < riv.halfWidth * 2.0) {
      var rf = 1 - com.smoothstep(riv.halfWidth * 0.55, riv.halfWidth * 2.0, riv.dist);
      h = h * (1 - rf) + (-3.2) * rf;
    }

    return h;
  }

  function isOcean() { return false; }
  function isWater(x, z) {
    if (isBridge(x, z)) return false;
    return getHeightAt(x, z) < WATER_LEVEL + 0.08;
  }
  function isHighMountain(x, z) {
    if (isBridge(x, z)) return false;
    return getHeightAt(x, z) > 13.5;
  }

  function computeVertexColor(x, z, h, targetColor) {
    var com = C();
    var n = com.fbm(x * 0.042, z * 0.042, 2) * 0.5 + 0.5;
    if (h < -0.4) {
      targetColor.setRGB(0.08, 0.24, 0.30);
      return;
    }
    if (h < 1.2) {
      var sT = com.smoothstep(-0.4, 1.2, h);
      targetColor.setRGB(0.48 + sT * 0.12, 0.44 + sT * 0.11, 0.32 + sT * 0.08);
      return;
    }
    if (h < 7.5) {
      // Thảo nguyên nội lục: xanh đậm hòa chút vàng cỏ khô tự nhiên
      var gT = com.smoothstep(1.2, 3.2, h);
      var fMix = com.smoothstep(0.45, 0.80, n);
      targetColor.setRGB(
        (0.58 * (1 - gT) + 0.30 * gT) * (1 - fMix * 0.18),
        (0.54 * (1 - gT) + 0.40 * gT) * (1 - fMix * 0.16),
        (0.36 * (1 - gT) + 0.20 * gT) * (1 - fMix * 0.14)
      );
      return;
    }
    if (h < 16.0) {
      var rT = com.smoothstep(7.5, 16.0, h);
      targetColor.setRGB(0.30 * (1 - rT) + 0.41 * rT, 0.38 * (1 - rT) + 0.38 * rT, 0.21 * (1 - rT) + 0.33 * rT);
      return;
    }
    var pT = com.smoothstep(16.0, 29.0, h);
    targetColor.setRGB(0.41 + pT * 0.13, 0.38 + pT * 0.13, 0.33 + pT * 0.12);
  }

  function buildTownAndTrenches(group) {
    var com = C();
    // Thị trấn trung tâm (-46, -4)
    var wallMat = new THREE.MeshStandardMaterial({ color: 0xd9d2c5, roughness: 0.88 });
    var roofMat = new THREE.MeshStandardMaterial({ color: 0x8f3a2e, roughness: 0.84 });
    var houses = [
      { x: -56, z: -12, w: 6, h: 4.5, d: 5 }, { x: -46, z: -14, w: 7, h: 5.2, d: 6 },
      { x: -36, z: -10, w: 6, h: 4.0, d: 5 }, { x: -54, z: 2,   w: 7, h: 5.8, d: 6 },
      { x: -42, z: 4,   w: 6, h: 4.6, d: 5 }, { x: -48, z: 12,  w: 7, h: 4.2, d: 5 }
    ];
    for (var i = 0; i < houses.length; i++) {
      var hs = houses[i], hy = getHeightAt(hs.x, hs.z);
      group.add(com.makeBox(hs.w, hs.h, hs.d, wallMat, hs.x, hy + hs.h * 0.5, hs.z));
      group.add(com.makeBox(hs.w + 0.5, 0.55, hs.d + 0.5, roofMat, hs.x, hy + hs.h + 0.28, hs.z));
      if (window.BattleMap && window.BattleMap.addStaticObstacle) {
        window.BattleMap.addStaticObstacle(hs.x, hs.z, Math.max(hs.w, hs.d) * 0.65, "ground");
      }
    }

    // Chiến hào nhiều lớp chắn ngang thung lũng (3 tuyến phòng ngự)
    var tMat = new THREE.MeshStandardMaterial({ color: 0x4a3d2d, roughness: 0.95 });
    var bMat = new THREE.MeshStandardMaterial({ color: 0x9c8b68, roughness: 0.92 });
    var lines = [
      { x: -24, zStart: -82, zEnd: 78 },
      { x: 42,  zStart: -72, zEnd: 72 },
      { x: 96,  zStart: -52, zEnd: 52 }
    ];
    for (var l = 0; l < lines.length; l++) {
      var ln = lines[l], flip = 1;
      for (var z = ln.zStart; z < ln.zEnd; z += 9) {
        var tx = ln.x + flip * 3.2; flip = -flip;
        if (isWater(tx, z) || isHighMountain(tx, z)) continue;
        var ty = getHeightAt(tx, z);
        var seg = com.makeBox(1.8, 0.55, 8.8, tMat, tx, ty + 0.15, z); seg.rotation.y = flip * 0.3;
        group.add(seg);
        var bag = com.makeBox(0.9, 0.65, 8.4, bMat, tx - 1.2, ty + 0.45, z); bag.rotation.y = flip * 0.3;
        group.add(bag);
      }
    }
  }

  function build(parentGroup) {
    var com = C();
    rootGroup = new THREE.Group();
    rootGroup.name = "inland_map_4x";
    smokeColumns = [];
    distantArtilleryTimer = 2.5;

    // 1. Lưới địa hình liên tục tràn viền cực rộng (1880 x 1400)
    var geo = new THREE.PlaneGeometry(MAP_WIDTH + 1400, MAP_HEIGHT + 1100, 210, 145);
    geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position;
    var colors = new Float32Array(pos.count * 3);
    var tmp = new THREE.Color();
    for (var i = 0; i < pos.count; i++) {
      var vx = pos.getX(i), vz = pos.getZ(i);
      var vh = getHeightAt(vx, vz);
      pos.setY(i, vh);
      computeVertexColor(vx, vz, vh, tmp);
      colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    var terrainMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.04, flatShading: false }));
    terrainMesh.receiveShadow = true; terrainMesh.castShadow = true;
    rootGroup.add(terrainMesh);

    // 2. Mặt nước sông trong thung lũng (chỉ hiện ở lòng sông nơi địa hình < 0)
    waterTex = com.createWaterTexture();
    waterMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(180, MAP_HEIGHT + 420),
      new THREE.MeshStandardMaterial({ map: waterTex, color: 0x266a88, transparent: true, opacity: 0.86, roughness: 0.28 })
    );
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.set(0, WATER_LEVEL, 0);
    waterMesh.receiveShadow = true;
    rootGroup.add(waterMesh);

    // 3. 4 cây cầu, 3 sân bay, thị trấn, chiến hào nhiều lớp
    for (var b = 0; b < BRIDGES.length; b++) com.buildBridgeMesh(rootGroup, BRIDGES[b]);
    com.buildAirfieldMesh(rootGroup, -124, getHeightAt(-124, 74), 74, 0.15, 0.95);
    com.buildAirfieldMesh(rootGroup, 118,  getHeightAt(118, 86),  86, -0.22, 0.95);
    com.buildAirfieldMesh(rootGroup, 118,  getHeightAt(118, -88), -88, 0.25, 0.95);
    buildTownAndTrenches(rootGroup);

    // 4. Rừng cây thông/thảo nguyên rải quanh sườn đồi (thưa trong vùng đặt Bộ)
    var spots = [];
    var seed = 8899;
    function rand() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
    for (var t = 0; t < 860; t++) {
      var tx = -260 + rand() * 520;
      var tz = -220 + rand() * 440;
      if (isWater(tx, tz) || isBridge(tx, tz)) continue;
      var th = getHeightAt(tx, tz);
      if (th < 2.0 || th > 13.0) continue;
      if (Math.hypot(tx + 124, tz - 74) < 34) continue;
      if (Math.hypot(tx - 118, tz - 86) < 34) continue;
      if (Math.hypot(tx - 118, tz + 88) < 34) continue;
      if (Math.hypot(tx + 46, tz + 4) < 28) continue;
      if (Math.hypot(tx - 152, tz) < 34) continue;
      if (tx >= -184 && tx <= -96 && tz >= -48 && tz <= 48 && rand() < 0.86) continue;
      if (tx >= 90 && tx <= 182 && tz >= -48 && tz <= 48 && rand() < 0.86) continue;
      spots.push({ x: tx, y: th, z: tz, s: 0.72 + rand() * 1.05, rot: rand() * 6.28 });
    }
    com.buildForestInstanced(rootGroup, spots, 0x35502a);

    // 5. Xe cháy tạo không khí chiến trường
    var burnt = [{ x: -64, z: 22 }, { x: 26, z: -16 }, { x: 78, z: 8 }];
    var charMat = new THREE.MeshStandardMaterial({ color: 0x22201e, roughness: 0.95 });
    for (var k = 0; k < burnt.length; k++) {
      var by = getHeightAt(burnt[k].x, burnt[k].z);
      rootGroup.add(com.makeBox(3.2, 1.0, 2.0, charMat, burnt[k].x, by + 0.5, burnt[k].z));
      smokeColumns.push({ x: burnt[k].x, y: by + 1.3, z: burnt[k].z, timer: k * 0.3 });
    }

    if (parentGroup) parentGroup.add(rootGroup);
    return rootGroup;
  }

  function update(elapsedSec, dt) {
    if (waterTex) {
      waterTex.offset.y = (elapsedSec * 0.018) % 1;
    }
    if (dt > 0 && window.BattleFX) {
      for (var s = 0; s < smokeColumns.length; s++) {
        smokeColumns[s].timer -= dt;
        if (smokeColumns[s].timer <= 0) {
          smokeColumns[s].timer = 0.6 + Math.random() * 0.35;
          window.BattleFX.spawnDamageSmoke(smokeColumns[s]);
        }
      }
      distantArtilleryTimer -= dt;
      if (distantArtilleryTimer <= 0) {
        distantArtilleryTimer = 4.2 + Math.random() * 4.5;
        var rx = -100 + Math.random() * 200;
        var rz = -90 + Math.random() * 180;
        var ry = getHeightAt(rx, rz);
        if (ry > 0.5) window.BattleFX.spawnExplosion({ x: rx, y: ry + 0.4, z: rz }, "medium");
      }
    }
  }

  return {
    MAP_WIDTH: MAP_WIDTH,
    MAP_HEIGHT: MAP_HEIGHT,
    HALF_W: HALF_W,
    HALF_H: HALF_H,
    WATER_LEVEL: WATER_LEVEL,
    getHeightAt: getHeightAt,
    isWater: isWater,
    isOcean: isOcean,
    isBridge: isBridge,
    isHighMountain: isHighMountain,
    getBridges: function () { return BRIDGES; },
    build: build,
    update: update
  };
})();
