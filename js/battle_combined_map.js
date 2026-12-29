// Chiến trường Tổng Hợp quy mô 4x (480 x 296, tràn viền 4800 x 3600) - v1.0.9
// Dùng cho: Trung Quốc, Mỹ, Úc (cả Tấn công & Phòng thủ)
// - Thành phố cảng nhiều nhà cao tầng, đê chắn sóng, cầu cảng lớn
// - Sông lớn uốn lượn với 4 cây cầu, tuyến đường sắt xuyên bản đồ
// - Sân bay lớn, ruộng ô màu, làng mái đỏ, đồi chiến hào, dãy núi viền Đông Bắc
window.BattleCombinedMap = (function () {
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

  // Đường cong sông lớn từ góc Bắc-Đông đổ ra vịnh phía Tây-Bắc
  var RIVER_CTRL = [
    { x: 180, z: -148, w: 16 },
    { x: 118, z: -98,  w: 19 },
    { x: 54,  z: -56,  w: 22 },
    { x: -12, z: -34,  w: 24 },
    { x: -66, z: -48,  w: 26 },
    { x: -118, z: -64, w: 30 }
  ];

  // 4 cây cầu lớn bắc qua sông
  var BRIDGES = [
    { id: "cb_b1", x: -42, z: -40, angle: -0.25, width: 12.5, length: 30, y: 2.0 },
    { id: "cb_b2", x: 18,  z: -42, angle: 0.32,  width: 13.0, length: 28, y: 2.0 },
    { id: "cb_b3", x: 82,  z: -74, angle: 0.55,  width: 12.0, length: 26, y: 2.0 }, // Cầu đường sắt + bộ
    { id: "cb_b4", x: 142, z: -116, angle: 0.62, width: 11.5, length: 24, y: 2.0 }
  ];

  // 3 bãi đổ bộ phía Tây & Tây Nam (cạnh thành phố cảng và đê chắn sóng)
  var BEACHES = [
    { id: "cb_beach_n", x: -102, z: -98, seaX: -132, seaZ: -98, radius: 22 },
    { id: "cb_beach_m", x: -96,  z: 18,  seaX: -126, seaZ: 18,  radius: 22 },
    { id: "cb_beach_s", x: -78,  z: 102, seaX: -112, seaZ: 102, radius: 24 }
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

  function getCoastX(z) {
    var com = C();
    var base = -102;
    var wave = Math.sin(z * 0.022) * 14 + Math.cos(z * 0.045) * 7;
    var southPeninsula = 24 * (com ? com.smoothstep(45, 130, z) : 0);
    var micro = com ? com.fbm(z * 0.03, 2.1, 2) * 4.5 : 0;
    return base + wave + southPeninsula + micro;
  }

  function getRiverInfo(x, z) {
    var bestD2 = 1e9, bestW = 20;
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
      if (Math.abs(lx) <= b.width * 0.6 && Math.abs(lz) <= b.length * 0.56) return true;
    }
    return false;
  }

  function getHeightAt(x, z) {
    var com = C();
    if (!com) return 0;

    var coastX = getCoastX(z);
    var inland = x - coastX;

    var h;
    if (inland < 0) {
      h = Math.max(-9.5, inland * 0.16);
    } else {
      h = Math.min(3.8, inland * 0.14) + com.smoothstep(24, 200, inland) * 3.5;
    }

    if (inland > 4) {
      var lMask = com.smoothstep(4, 24, inland);
      h += (com.fbm(x * 0.013, z * 0.013, 4) * 4.2 + com.fbm(x * 0.035, z * 0.035, 2) * 1.1) * lMask;
    }

    // Dãy núi viền phía Đông & Đông Bắc (x > 168)
    if (x > 165) {
      var mMask = com.smoothstep(165, 238, x);
      var ridge = Math.abs(com.fbm(x * 0.022 + 5.2, z * 0.022 - 3.4, 4));
      h += mMask * (10.5 + ridge * 22.0);
    }

    // Cụm đồi chiến hào ở trung tâm-Đông (x=88, z=18)
    var hillMid = 1 - com.smoothstep(14, 46, Math.hypot(x - 88, z - 18));
    h += hillMid * 9.0;

    // San phẳng khu Thành phố cảng, Sân bay lớn, Thủ đô và 2 vùng đặt Bộ (Tấn công / Phòng thủ)
    var flats = [
      { x: -62, z: -4,   r: 36, targetH: 2.6 }, // Thành phố cảng
      { x: 56,  z: 84,   r: 34, targetH: 3.2 }, // Sân bay lớn
      { x: 154, z: -96,  r: 34, targetH: 4.2 }, // Thủ đô địch / Sở chỉ huy phòng thủ
      { x: -24, z: 98,   r: 46, targetH: 2.9 }, // Vùng đặt Bộ (Tấn công)
      { x: 122, z: -78,  r: 48, targetH: 3.8 }  // Vùng đặt Bộ (Phòng thủ)
    ];
    for (var f = 0; f < flats.length; f++) {
      var fl = flats[f];
      var fd = Math.hypot(x - fl.x, z - fl.z);
      if (fd < fl.r * 1.45) {
        var ff = 1 - com.smoothstep(fl.r * 0.55, fl.r * 1.45, fd);
        h = h * (1 - ff) + fl.targetH * ff;
      }
    }

    // Đào lòng sông lớn
    var riv = getRiverInfo(x, z);
    if (riv.dist < riv.halfWidth * 2.0) {
      var rf = 1 - com.smoothstep(riv.halfWidth * 0.55, riv.halfWidth * 2.0, riv.dist);
      h = h * (1 - rf) + (-3.6) * rf;
    }

    return h;
  }

  function isOcean(x, z) { return x < getCoastX(z) - 1.5; }
  function isWater(x, z) {
    if (isBridge(x, z)) return false;
    return getHeightAt(x, z) < WATER_LEVEL + 0.08;
  }
  function isHighMountain(x, z) {
    if (isBridge(x, z)) return false;
    return getHeightAt(x, z) > 13.8;
  }

  function computeVertexColor(x, z, h, targetColor) {
    var com = C();
    var n = com.fbm(x * 0.045, z * 0.045, 2) * 0.5 + 0.5;
    if (h < -0.6) {
      var dT = com.smoothstep(-0.6, -8.5, h);
      targetColor.setRGB(0.09 * (1 - dT) + 0.03 * dT, 0.24 * (1 - dT) + 0.11 * dT, 0.30 * (1 - dT) + 0.18 * dT);
      return;
    }
    if (h < 1.2) {
      var sT = com.smoothstep(-0.6, 1.2, h);
      targetColor.setRGB(0.54 + sT * 0.15, 0.49 + sT * 0.13, 0.36 + sT * 0.09);
      return;
    }
    // Nền bê tông xám nhẹ cho khu vực Thành phố cảng
    if (Math.hypot(x + 62, z + 4) < 34 && h > 1.5) {
      targetColor.setRGB(0.42, 0.44, 0.45);
      return;
    }
    if (h < 7.2) {
      var gT = com.smoothstep(1.2, 3.0, h);
      var fMix = com.smoothstep(0.45, 0.78, n);
      targetColor.setRGB(
        (0.68 * (1 - gT) + 0.25 * gT) * (1 - fMix * 0.22),
        (0.62 * (1 - gT) + 0.38 * gT) * (1 - fMix * 0.18),
        (0.44 * (1 - gT) + 0.20 * gT) * (1 - fMix * 0.15)
      );
      return;
    }
    if (h < 15.5) {
      var rT = com.smoothstep(7.2, 15.5, h);
      targetColor.setRGB(0.25 * (1 - rT) + 0.39 * rT, 0.36 * (1 - rT) + 0.36 * rT, 0.20 * (1 - rT) + 0.32 * rT);
      return;
    }
    var pT = com.smoothstep(15.5, 28.0, h);
    targetColor.setRGB(0.39 + pT * 0.14, 0.36 + pT * 0.14, 0.32 + pT * 0.13);
  }

  function buildPortCityAndBreakwater(group) {
    var com = C();
    var concMat = new THREE.MeshStandardMaterial({ color: 0x6b7075, roughness: 0.9 });
    var glassTowerMat = new THREE.MeshStandardMaterial({ color: 0x566c80, roughness: 0.45, metalness: 0.35 });
    var towerMat = new THREE.MeshStandardMaterial({ color: 0x8d959e, roughness: 0.8 });
    var roofMat = new THREE.MeshStandardMaterial({ color: 0x3f464e, roughness: 0.85 });

    // Đê chắn sóng cong bọc ngoài vịnh cảng phía Tây
    var bwMat = new THREE.MeshStandardMaterial({ color: 0x73706a, roughness: 0.92 });
    group.add(com.makeBox(4.5, 2.2, 54, bwMat, -138, 0.6, -24));
    group.add(com.makeBox(24, 2.2, 4.5, bwMat, -128, 0.6, -51));
    group.add(com.makeBox(22, 2.2, 4.5, bwMat, -128, 0.6, 4));
    if (window.BattleMap && window.BattleMap.addStaticObstacle) {
      for (var bz = -50; bz <= 4; bz += 9) window.BattleMap.addStaticObstacle(-138, bz, 5.2, "both");
      for (var bx = -136; bx <= -116; bx += 8) {
        window.BattleMap.addStaticObstacle(bx, -51, 4.8, "both");
        window.BattleMap.addStaticObstacle(bx, 4, 4.8, "both");
      }
    }

    // 3 cầu cảng lớn
    com.buildPortPierMesh(group, -110, -28, 0);
    com.buildPortPierMesh(group, -110, -12, 0);
    com.buildPortPierMesh(group, -108, 4, 0);

    // Thành phố cảng nhiều nhà cao tầng
    var towers = [
      { x: -78, z: -20, w: 8, h: 16, d: 8, g: true },
      { x: -64, z: -18, w: 9, h: 22, d: 8, g: true },
      { x: -50, z: -14, w: 7, h: 14, d: 7, g: false },
      { x: -74, z: -4,  w: 8, h: 19, d: 9, g: true },
      { x: -58, z: 0,   w: 10, h: 26, d: 9, g: true },
      { x: -44, z: 4,   w: 8, h: 13, d: 7, g: false },
      { x: -72, z: 12,  w: 8, h: 15, d: 8, g: false },
      { x: -56, z: 16,  w: 7, h: 18, d: 8, g: true },
      { x: -84, z: -6,  w: 7, h: 11, d: 7, g: false }
    ];
    for (var i = 0; i < towers.length; i++) {
      var tw = towers[i];
      var ty = getHeightAt(tw.x, tw.z);
      group.add(com.makeBox(tw.w, tw.h, tw.d, tw.g ? glassTowerMat : towerMat, tw.x, ty + tw.h * 0.5, tw.z));
      group.add(com.makeBox(tw.w + 0.4, 0.5, tw.d + 0.4, roofMat, tw.x, ty + tw.h + 0.25, tw.z));
      if (window.BattleMap && window.BattleMap.addStaticObstacle) {
        window.BattleMap.addStaticObstacle(tw.x, tw.z, Math.max(tw.w, tw.d) * 0.68, "ground");
      }
    }
    // Bến bãi bê tông ven cảng
    group.add(com.makeBox(26, 0.3, 46, concMat, -90, 2.5, -10, false));
  }

  function buildRailway(group) {
    var com = C();
    var railMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.7 });
    var tieMat = new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.95 });
    // Tuyến đường sắt chạy chéo từ Nam-Tây qua cầu số 3 lên Đông-Bắc
    var x0 = -30, z0 = 138, x1 = 152, z1 = -138;
    var steps = 58;
    var ang = Math.atan2(x1 - x0, z1 - z0);
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      var rx = x0 + (x1 - x0) * t;
      var rz = z0 + (z1 - z0) * t;
      var ry = isBridge(rx, rz) ? 2.42 : (getHeightAt(rx, rz) + 0.16);
      if (ry < 0.2) continue;
      var tie = com.makeBox(3.6, 0.18, 0.65, tieMat, rx, ry, rz, false);
      tie.rotation.y = ang;
      group.add(tie);
    }
    var railLen = Math.hypot(x1 - x0, z1 - z0);
    var railL = com.makeBox(0.24, 0.24, railLen, railMat, (x0 + x1) * 0.5 - 1.1, 3.3, (z0 + z1) * 0.5, false);
    railL.rotation.y = ang;
    group.add(railL);
  }

  function buildFieldsVillagesTrenches(group) {
    var com = C();
    // Ruộng ô màu
    var fCols = [0x6e8541, 0x8c9648, 0x5d7839, 0xa39752];
    var fields = [
      { x: 10, z: 32, w: 26, d: 18 }, { x: 40, z: 26, w: 22, d: 16 },
      { x: 122, z: 48, w: 24, d: 18 }, { x: 124, z: 72, w: 22, d: 16 }
    ];
    for (var f = 0; f < fields.length; f++) {
      var fl = fields[f];
      var fm = new THREE.Mesh(
        new THREE.PlaneGeometry(fl.w, fl.d),
        new THREE.MeshStandardMaterial({ color: fCols[f % fCols.length], roughness: 0.95 })
      );
      fm.rotation.x = -Math.PI / 2;
      fm.position.set(fl.x, getHeightAt(fl.x, fl.z) + 0.15, fl.z);
      fm.receiveShadow = true;
      group.add(fm);
    }

    // 2 làng mái đỏ
    var villages = [{ x: 24, z: -102 }, { x: 128, z: 18 }];
    var houses = [];
    for (var v = 0; v < villages.length; v++) {
      for (var k = 0; k < 10; k++) {
        var ang = (k / 10) * Math.PI * 2 + v;
        var rad = 5 + (k % 3) * 5;
        var hx = villages[v].x + Math.cos(ang) * rad;
        var hz = villages[v].z + Math.sin(ang) * rad;
        if (!isWater(hx, hz)) houses.push({ x: hx, z: hz, rot: ang, s: 0.9 + (k % 3) * 0.2 });
      }
    }
    if (houses.length > 0) {
      var wInst = new THREE.InstancedMesh(new THREE.BoxGeometry(3.2, 2.2, 2.8), new THREE.MeshStandardMaterial({ color: 0xe5dfd3, roughness: 0.88 }), houses.length);
      var rInst = new THREE.InstancedMesh(new THREE.ConeGeometry(2.6, 1.5, 4), new THREE.MeshStandardMaterial({ color: 0xa63c2e, roughness: 0.82 }), houses.length);
      var dummy = new THREE.Object3D();
      for (var h = 0; h < houses.length; h++) {
        var hs = houses[h], hy = getHeightAt(hs.x, hs.z);
        dummy.position.set(hs.x, hy + 1.1 * hs.s, hs.z); dummy.rotation.set(0, hs.rot, 0); dummy.scale.set(hs.s, hs.s, hs.s); dummy.updateMatrix();
        wInst.setMatrixAt(h, dummy.matrix);
        dummy.position.set(hs.x, hy + 2.85 * hs.s, hs.z); dummy.rotation.set(0, hs.rot + Math.PI * 0.25, 0); dummy.updateMatrix();
        rInst.setMatrixAt(h, dummy.matrix);
      }
      wInst.instanceMatrix.needsUpdate = true; rInst.instanceMatrix.needsUpdate = true;
      group.add(wInst); group.add(rInst);
      if (window.BattleMap && window.BattleMap.addStaticObstacle) {
        for (var vi = 0; vi < villages.length; vi++) window.BattleMap.addStaticObstacle(villages[vi].x, villages[vi].z, 12.5, "ground");
      }
    }

    // Chiến hào trên đồi trung tâm
    var tMat = new THREE.MeshStandardMaterial({ color: 0x4a3d2d, roughness: 0.95 });
    var bMat = new THREE.MeshStandardMaterial({ color: 0x9c8b68, roughness: 0.92 });
    var flip = 1;
    for (var tz = -8; tz <= 44; tz += 8) {
      var tx = 80 + flip * 3.5; flip = -flip;
      var ty = getHeightAt(tx, tz);
      var seg = com.makeBox(1.8, 0.55, 8.6, tMat, tx, ty + 0.15, tz); seg.rotation.y = flip * 0.3;
      group.add(seg);
      var bag = com.makeBox(0.9, 0.65, 8.2, bMat, tx - 1.2, ty + 0.45, tz); bag.rotation.y = flip * 0.3;
      group.add(bag);
    }
  }

  function build(parentGroup) {
    var com = C();
    rootGroup = new THREE.Group();
    rootGroup.name = "combined_map_4x";
    fleetShips = [];
    smokeColumns = [];
    distantArtilleryTimer = 2.5;

    // 1. Lưới địa hình liên tục tràn viền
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

    // 2. Biển nền vô tận + mặt nước 2 tông màu
    var outerOcean = new THREE.Mesh(
      new THREE.PlaneGeometry(4800, 3600),
      new THREE.MeshStandardMaterial({ color: 0x134a72, roughness: 0.35, metalness: 0.1 })
    );
    outerOcean.rotation.x = -Math.PI / 2; outerOcean.position.y = WATER_LEVEL - 0.16;
    rootGroup.add(outerOcean);

    var wGeo = new THREE.PlaneGeometry(MAP_WIDTH + 1500, MAP_HEIGHT + 1200, 120, 84);
    wGeo.rotateX(-Math.PI / 2);
    var wPos = wGeo.attributes.position;
    var wCols = new Float32Array(wPos.count * 3);
    for (var w = 0; w < wPos.count; w++) {
      var sh = com.smoothstep(-7.5, -0.2, getHeightAt(wPos.getX(w), wPos.getZ(w)));
      wCols[w * 3] = 0.08 * (1 - sh) + 0.18 * sh;
      wCols[w * 3 + 1] = 0.30 * (1 - sh) + 0.66 * sh;
      wCols[w * 3 + 2] = 0.48 * (1 - sh) + 0.70 * sh;
    }
    wGeo.setAttribute("color", new THREE.BufferAttribute(wCols, 3));
    waterTex = com.createWaterTexture();
    waterMesh = new THREE.Mesh(wGeo, new THREE.MeshStandardMaterial({ map: waterTex, vertexColors: true, transparent: true, opacity: 0.86, roughness: 0.28, metalness: 0.12 }));
    waterMesh.position.y = WATER_LEVEL; waterMesh.receiveShadow = true;
    rootGroup.add(waterMesh);

    // 3. 4 cầu qua sông, thành phố cảng, sân bay lớn, đường sắt, ruộng, làng, chiến hào
    for (var b = 0; b < BRIDGES.length; b++) com.buildBridgeMesh(rootGroup, BRIDGES[b]);
    buildPortCityAndBreakwater(rootGroup);
    com.buildAirfieldMesh(rootGroup, 56, getHeightAt(56, 84), 84, -0.25, 1.32); // Sân bay lớn
    buildRailway(rootGroup);
    buildFieldsVillagesTrenches(rootGroup);

    // 4. Rừng cây (thưa trong vùng đặt Bộ & Thành phố cảng)
    var spots = [];
    var seed = 4096;
    function rand() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
    for (var t = 0; t < 820; t++) {
      var tx = -95 + rand() * 480;
      var tz = -240 + rand() * 480;
      if (isWater(tx, tz) || isBridge(tx, tz)) continue;
      var th = getHeightAt(tx, tz);
      if (th < 2.0 || th > 13.0) continue;
      if (Math.hypot(tx + 62, tz + 4) < 42) continue;
      if (Math.hypot(tx - 56, tz - 84) < 38) continue;
      if (Math.hypot(tx - 154, tz + 96) < 34) continue;
      if (tx >= -68 && tx <= 24 && tz >= 66 && tz <= 134 && rand() < 0.85) continue;
      if (tx >= 78 && tx <= 178 && tz >= -126 && tz <= -34 && rand() < 0.85) continue;
      spots.push({ x: tx, y: th, z: tz, s: 0.75 + rand() * 1.1, rot: rand() * 6.28 });
    }
    com.buildForestInstanced(rootGroup, spots, 0x36522b);

    // 5. Hạm đội cảnh nền phía Tây
    fleetShips = com.buildBackgroundFleet(rootGroup, [
      { x: -206, z: -18, scale: 1.55, isCarrier: true },
      { x: -188, z: -64, scale: 1.05, isCarrier: false },
      { x: -192, z: 36,  scale: 1.05, isCarrier: false },
      { x: -178, z: 88,  scale: 1.0,  isCarrier: false }
    ]);

    if (parentGroup) parentGroup.add(rootGroup);
    return rootGroup;
  }

  function update(elapsedSec, dt) {
    if (waterTex) {
      waterTex.offset.x = (elapsedSec * 0.014) % 1;
      waterTex.offset.y = (elapsedSec * 0.009) % 1;
    }
    if (waterMesh) waterMesh.position.y = WATER_LEVEL + Math.sin(elapsedSec * 1.6) * 0.06;
    for (var i = 0; i < fleetShips.length; i++) {
      var fs = fleetShips[i];
      fs.mesh.position.y = 0.35 + Math.sin(elapsedSec * 1.5 + fs.phase) * 0.14;
      fs.mesh.rotation.z = Math.sin(elapsedSec * 1.1 + fs.phase) * 0.025;
    }
    if (dt > 0 && window.BattleFX) {
      distantArtilleryTimer -= dt;
      if (distantArtilleryTimer <= 0) {
        distantArtilleryTimer = 4.0 + Math.random() * 4.5;
        var rx = -40 + Math.random() * 160;
        var rz = -110 + Math.random() * 220;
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
