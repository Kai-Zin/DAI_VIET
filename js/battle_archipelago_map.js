// Chiến trường Quần Đảo quy mô 4x (480 x 296, tràn viền 4800 x 3600) - v1.0.8
// Dùng cho: Sri Lanka, Nhật Bản, Cuba, New Zealand (cả Tấn công & Phòng thủ)
// - 5 đảo khác hình nối bằng 5 cây cầu dài, biển xanh ngọc, rạn san hô ven đảo
// - Đảo có sân bay, cảng, pháo đài, rừng cây; luồng nước rộng cho hạm đội
window.BattleArchipelagoMap = (function () {
  var MAP_WIDTH = 480;
  var MAP_HEIGHT = 296;
  var HALF_W = MAP_WIDTH * 0.5;   // 240
  var HALF_H = MAP_HEIGHT * 0.5;  // 148
  var WATER_LEVEL = 0.0;

  var rootGroup = null;
  var waterMesh = null;
  var waterTex = null;
  var fleetShips = [];
  var smokeColumns = [];
  var distantArtilleryTimer = 3.0;

  // 5 đảo khác hình (tâm, bán kính elip, góc xoay, chiều cao đỉnh)
  var ISLANDS = [
    { id: "sw", name: "Đảo Tây Nam (Ta)",    x: -138, z: 74,  rx: 66, rz: 48, rot: -0.22, peak: 7.5,  flat: true  },
    { id: "nw", name: "Đảo Tây Bắc",         x: -128, z: -76, rx: 58, rz: 44, rot: 0.30,  peak: 10.5, flat: false },
    { id: "ce", name: "Đảo Trung Tâm",       x: 0,    z: 0,   rx: 64, rz: 52, rot: 0.15,  peak: 14.5, flat: false },
    { id: "se", name: "Đảo Đông Nam",        x: 132,  z: 78,  rx: 62, rz: 46, rot: 0.25,  peak: 11.0, flat: false },
    { id: "ne", name: "Đảo Đông Bắc (Địch)", x: 138,  z: -74, rx: 68, rz: 50, rot: -0.18, peak: 9.0,  flat: true  }
  ];

  // 5 cây cầu dài nối 5 đảo thành mạng lưới chiến thuật
  var BRIDGES = [
    makeBridgeDef("b_sw_ce", -102, 50,  -36, 18,  12.0), // Tây Nam -> Trung tâm
    makeBridgeDef("b_nw_ce", -92,  -52, -34, -20, 11.5), // Tây Bắc -> Trung tâm
    makeBridgeDef("b_ce_ne", 36,   -18, 100, -50, 12.0), // Trung tâm -> Đông Bắc
    makeBridgeDef("b_ce_se", 34,   20,  94,  52,  11.5), // Trung tâm -> Đông Nam
    makeBridgeDef("b_se_ne", 136,  40,  140, -34, 11.0)  // Đông Nam -> Đông Bắc
  ];

  // 4 bãi đổ bộ quanh các đảo địch & trung tâm
  var BEACHES = [
    { id: "arch_b1", x: -34, z: 32,  seaX: -56, seaZ: 54,  radius: 18 },
    { id: "arch_b2", x: -96, z: -48, seaX: -72, seaZ: -32, radius: 18 },
    { id: "arch_b3", x: 96,  z: 56,  seaX: 68,  seaZ: 82,  radius: 18 },
    { id: "arch_b4", x: 102, z: -46, seaX: 74,  seaZ: -68, radius: 18 }
  ];

  function makeBridgeDef(id, x1, z1, x2, z2, width) {
    var dx = x2 - x1;
    var dz = z2 - z1;
    return {
      id: id,
      x: (x1 + x2) * 0.5,
      z: (z1 + z2) * 0.5,
      y: 2.1,
      angle: Math.atan2(dx, dz),
      width: width || 11.5,
      length: Math.hypot(dx, dz) + 12
    };
  }

  function C() {
    return window.BattleMapCommon;
  }

  function isBridge(x, z) {
    for (var i = 0; i < BRIDGES.length; i++) {
      var b = BRIDGES[i];
      var dx = x - b.x;
      var dz = z - b.z;
      var ca = Math.cos(-b.angle);
      var sa = Math.sin(-b.angle);
      var lx = dx * ca - dz * sa;
      var lz = dx * sa + dz * ca;
      if (Math.abs(lx) <= b.width * 0.62 && Math.abs(lz) <= b.length * 0.54) {
        return true;
      }
    }
    return false;
  }

  function getHeightAt(x, z) {
    var com = C();
    if (!com) return 0;

    var maxH = -8.5;
    for (var i = 0; i < ISLANDS.length; i++) {
      var isl = ISLANDS[i];
      var dx = x - isl.x;
      var dz = z - isl.z;
      var ca = Math.cos(-isl.rot);
      var sa = Math.sin(-isl.rot);
      var lx = (dx * ca - dz * sa) / isl.rx;
      var lz = (dx * sa + dz * ca) / isl.rz;
      var r = Math.hypot(lx, lz);
      if (r > 1.55) continue;

      // Làm méo nhẹ bờ đảo bằng noise để 5 đảo có hình dáng tự nhiên khác nhau
      var angNoise = com.fbm(x * 0.025 + i * 7.1, z * 0.025 - i * 4.3, 3) * 0.22;
      var effR = r + angNoise;
      var mask = 1 - com.smoothstep(0.28, 1.15, effR);
      if (mask <= 0) continue;

      var h;
      if (isl.flat) {
        // Đảo đặt quân & Thủ đô: phần lõi bằng phẳng, rìa dốc nhẹ xuống bãi cát
        h = -8.5 + mask * (11.8 + com.fbm(x * 0.02, z * 0.02, 2) * 1.1);
      } else {
        // Đảo có đồi/núi ở giữa
        var hill = Math.pow(Math.max(0, 1 - effR * 0.95), 1.6) * isl.peak;
        var detail = com.fbm(x * 0.03, z * 0.03, 3) * 2.2;
        h = -8.5 + mask * 11.4 + hill + detail * mask;
      }
      if (h > maxH) maxH = h;
    }

    // San phẳng khu vực sân bay trên Đảo Tây Nam, Tây Bắc, Đông Nam, Đông Bắc
    var flatZones = [
      { x: -138, z: 74,  r: 36, targetH: 3.1 },
      { x: -128, z: -76, r: 24, targetH: 3.2 },
      { x: 132,  z: 78,  r: 24, targetH: 3.2 },
      { x: 138,  z: -74, r: 36, targetH: 3.3 }
    ];
    for (var f = 0; f < flatZones.length; f++) {
      var fz = flatZones[f];
      var fd = Math.hypot(x - fz.x, z - fz.z);
      if (fd < fz.r * 1.4) {
        var ff = 1 - com.smoothstep(fz.r * 0.55, fz.r * 1.4, fd);
        maxH = maxH * (1 - ff) + fz.targetH * ff;
      }
    }

    return maxH;
  }

  function isWater(x, z) {
    if (isBridge(x, z)) return false;
    return getHeightAt(x, z) < WATER_LEVEL + 0.08;
  }

  function isOcean(x, z) {
    return isWater(x, z);
  }

  function isHighMountain(x, z) {
    if (isBridge(x, z)) return false;
    return getHeightAt(x, z) > 13.5;
  }

  function computeVertexColor(x, z, h, targetColor) {
    var com = C();
    var n = com.fbm(x * 0.045, z * 0.045, 2) * 0.5 + 0.5;
    if (h < -0.5) {
      // Rạn san hô ven đảo (vàng ngọc/xanh lơ ở độ sâu -0.5 -> -3.8) -> biển sâu
      var reefT = com.smoothstep(-4.8, -0.6, h);
      targetColor.setRGB(
        0.04 + reefT * 0.22,
        0.18 + reefT * 0.42,
        0.28 + reefT * 0.34
      );
      return;
    }
    if (h < 1.35) {
      var sandT = com.smoothstep(-0.5, 1.35, h);
      targetColor.setRGB(0.56 + sandT * 0.16, 0.51 + sandT * 0.14, 0.36 + sandT * 0.10);
      return;
    }
    if (h < 8.5) {
      var gT = com.smoothstep(1.35, 3.0, h);
      var fMix = com.smoothstep(0.42, 0.78, n);
      targetColor.setRGB(
        (0.70 * (1 - gT) + 0.24 * gT) * (1 - fMix * 0.22),
        (0.64 * (1 - gT) + 0.39 * gT) * (1 - fMix * 0.18),
        (0.45 * (1 - gT) + 0.20 * gT) * (1 - fMix * 0.15)
      );
      return;
    }
    var rockT = com.smoothstep(8.5, 16.5, h);
    targetColor.setRGB(
      0.26 * (1 - rockT) + 0.42 * rockT,
      0.36 * (1 - rockT) + 0.39 * rockT,
      0.20 * (1 - rockT) + 0.35 * rockT
    );
  }

  function build(parentGroup) {
    var com = C();
    rootGroup = new THREE.Group();
    rootGroup.name = "archipelago_map_4x";
    fleetShips = [];
    smokeColumns = [];
    distantArtilleryTimer = 2.5;

    // 1. Lưới địa hình liên tục 5 đảo (1600 x 1200 tràn viền)
    var geo = new THREE.PlaneGeometry(MAP_WIDTH + 1120, MAP_HEIGHT + 900, 210, 145);
    geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position;
    var colors = new Float32Array(pos.count * 3);
    var tmp = new THREE.Color();

    for (var i = 0; i < pos.count; i++) {
      var vx = pos.getX(i);
      var vz = pos.getZ(i);
      var vh = getHeightAt(vx, vz);
      pos.setY(i, vh);
      computeVertexColor(vx, vz, vh, tmp);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    var terrainMesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.04, flatShading: false })
    );
    terrainMesh.receiveShadow = true;
    terrainMesh.castShadow = true;
    rootGroup.add(terrainMesh);

    // 2. Biển nền vô tận (4800 x 3600) + Mặt biển xanh ngọc & rạn san hô ven đảo
    var outerOcean = new THREE.Mesh(
      new THREE.PlaneGeometry(4800, 3600),
      new THREE.MeshStandardMaterial({ color: 0x0f4769, roughness: 0.34, metalness: 0.12 })
    );
    outerOcean.rotation.x = -Math.PI / 2;
    outerOcean.position.y = WATER_LEVEL - 0.18;
    rootGroup.add(outerOcean);

    var wGeo = new THREE.PlaneGeometry(MAP_WIDTH + 1200, MAP_HEIGHT + 960, 120, 84);
    wGeo.rotateX(-Math.PI / 2);
    var wPos = wGeo.attributes.position;
    var wCols = new Float32Array(wPos.count * 3);
    for (var w = 0; w < wPos.count; w++) {
      var gh = getHeightAt(wPos.getX(w), wPos.getZ(w));
      var sh = com.smoothstep(-6.8, -0.2, gh);
      wCols[w * 3]     = 0.06 * (1 - sh) + 0.14 * sh;
      wCols[w * 3 + 1] = 0.28 * (1 - sh) + 0.72 * sh;
      wCols[w * 3 + 2] = 0.44 * (1 - sh) + 0.74 * sh;
    }
    wGeo.setAttribute("color", new THREE.BufferAttribute(wCols, 3));

    waterTex = com.createWaterTexture();
    waterMesh = new THREE.Mesh(
      wGeo,
      new THREE.MeshStandardMaterial({
        map: waterTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.84,
        roughness: 0.25,
        metalness: 0.14
      })
    );
    waterMesh.position.y = WATER_LEVEL;
    waterMesh.receiveShadow = true;
    rootGroup.add(waterMesh);

    // 3. 5 cây cầu dài nối 5 đảo
    for (var b = 0; b < BRIDGES.length; b++) {
      com.buildBridgeMesh(rootGroup, BRIDGES[b]);
    }

    // 4. Sân bay, cầu cảng và pháo đài trên các đảo
    com.buildAirfieldMesh(rootGroup, -142, getHeightAt(-142, 74), 74, -0.2, 0.85);
    com.buildAirfieldMesh(rootGroup, -132, getHeightAt(-132, -78), -78, 0.35, 0.82);
    com.buildAirfieldMesh(rootGroup, 134, getHeightAt(134, 80), 80, 0.28, 0.85);

    com.buildPortPierMesh(rootGroup, -94, 96, -0.5);
    com.buildPortPierMesh(rootGroup, -18, 42, -0.3);
    com.buildPortPierMesh(rootGroup, 94, -84, 0.4);

    com.buildFortressMesh(rootGroup, 0, getHeightAt(0, -6), -6, 0.3);
    com.buildFortressMesh(rootGroup, 152, getHeightAt(152, -96), -96, -0.4);

    // 5. Rừng cây nhiệt đới trên 5 đảo (thưa ở vùng đặt quân SW & NE)
    var treeSpots = [];
    var seed = 2026;
    function rand() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
    for (var t = 0; t < 560; t++) {
      var tx = -210 + rand() * 420;
      var tz = -135 + rand() * 270;
      if (isWater(tx, tz) || isBridge(tx, tz)) continue;
      var th = getHeightAt(tx, tz);
      if (th < 1.8 || th > 11.5) continue;
      if (Math.hypot(tx + 142, tz - 74) < 34) continue;
      if (Math.hypot(tx + 132, tz + 78) < 26) continue;
      if (Math.hypot(tx - 134, tz - 80) < 26) continue;
      if (Math.hypot(tx - 138, tz + 74) < 34) continue;
      treeSpots.push({ x: tx, y: th, z: tz, s: 0.72 + rand() * 1.0, rot: rand() * 6.28 });
    }
    com.buildForestInstanced(rootGroup, treeSpots, 0x2f5a2d);

    // 6. Hạm đội cảnh nền trên các luồng biển rộng ngoài rìa
    fleetShips = com.buildBackgroundFleet(rootGroup, [
      { x: -208, z: 12,   scale: 1.45, rot: 0.2,  isCarrier: true },
      { x: -195, z: -28,  scale: 1.0,  rot: 0.15, isCarrier: false },
      { x: 205,  z: 18,   scale: 1.05, rot: -2.9, isCarrier: false },
      { x: 14,   z: 118,  scale: 1.0,  rot: -0.4, isCarrier: false }
    ]);

    // Xe cháy tạo không khí chiến trường
    var burnt = [{ x: -14, z: 12 }, { x: 18, z: -12 }, { x: 108, z: 62 }];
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
      waterTex.offset.x = (elapsedSec * 0.014) % 1;
      waterTex.offset.y = (elapsedSec * 0.009) % 1;
    }
    if (waterMesh) {
      waterMesh.position.y = WATER_LEVEL + Math.sin(elapsedSec * 1.6) * 0.06;
    }
    for (var i = 0; i < fleetShips.length; i++) {
      var fs = fleetShips[i];
      fs.mesh.position.y = 0.35 + Math.sin(elapsedSec * 1.5 + fs.phase) * 0.14;
      fs.mesh.rotation.z = Math.sin(elapsedSec * 1.1 + fs.phase) * 0.025;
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
        var isl = ISLANDS[Math.floor(Math.random() * ISLANDS.length)];
        var rx = isl.x + (Math.random() - 0.5) * 40;
        var rz = isl.z + (Math.random() - 0.5) * 30;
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
    getBeaches: function () { return BEACHES; },
    getBridges: function () { return BRIDGES; },
    build: build,
    update: update
  };
})();
