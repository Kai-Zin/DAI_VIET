// Khu nền tổng thể: đất cỏ mở rộng gấp >3 lần quân khu, đường nhựa rộng 2 làn, tường rào, đồi thấp, đường đất và rừng cây (InstancedMesh)
window.ZoneGround = (function () {
  // Quân khu tường rào rộng 104x104 (±52); đường rộng 7.2 tại ±18; 8 ô công trình ngoài ở ±36
  var LAYOUT = {
    CELL_STEP: 36,
    ROAD_POS: [-18, 18],
    ROAD_WIDTH: 7.2,
    WALL_HALF: 52,
    GROUND_SIZE: 360
  };

  function makeBox(w, h, d, mat, x, y, z, castShadow) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = Boolean(castShadow);
    m.receiveShadow = true;
    return m;
  }

  // Kiểm tra tọa độ có nằm trên 2 trục đường nhựa chính không
  function isNearAsphalt(x, z, margin) {
    var m = margin || 6.5;
    return Math.abs(x - 18) < m || Math.abs(x + 18) < m ||
           Math.abs(z - 18) < m || Math.abs(z + 18) < m;
  }

  // Kiểm tra tọa độ có nằm trong vùng nước biển vịnh Quân cảng (góc Tây Nam) không
  function isInSeaBay(x, z, pad) {
    var p = pad || 0;
    return x < -30 + p && z > 24 - p;
  }

  // 1. Mặt đất cỏ & đất trầm rộng 360x360 cùng hệ thống đường đất bao quanh ngoài tường
  function buildTerrain(group) {
    var grassTex = window.GameTextures.getGrass(40, 40);
    var mat = new THREE.MeshLambertMaterial({ map: grassTex });
    var ground = new THREE.Mesh(new THREE.PlaneGeometry(LAYOUT.GROUND_SIZE, LAYOUT.GROUND_SIZE), mat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0;
    ground.receiveShadow = true;
    ground.name = "base_terrain";
    group.add(ground);

    // Các tuyến đường đất chạy vòng ngoài tường và rẽ nhánh ra xa (tránh vùng nước vịnh Tây Nam)
    var dirtMat = new THREE.MeshLambertMaterial({ color: 0x7c7053 });
    var dirtSegments = [
      // Đường tuần tra chạy dọc ngoài tường rào
      { x: 0, z: -61, w: 132, l: 3.4, rot: 0 },
      { x: 20, z: 62, w: 92, l: 3.2, rot: 0 },
      { x: -61, z: -20, w: 3.4, l: 82, rot: 0 },
      { x: 62, z: 0, w: 3.2, l: 132, rot: 0 },
      // Nhánh đường đất rẽ chéo ra vùng đồi rừng xa
      { x: -86, z: -80, w: 3.2, l: 64, rot: 0.55 },
      { x: 88, z: -78, w: 3.0, l: 68, rot: -0.48 },
      { x: 92, z: 84, w: 3.0, l: 64, rot: 0.52 }
    ];

    for (var i = 0; i < dirtSegments.length; i++) {
      var seg = dirtSegments[i];
      var dMesh = new THREE.Mesh(new THREE.PlaneGeometry(seg.w, seg.l), dirtMat);
      dMesh.rotation.x = -Math.PI / 2;
      dMesh.rotation.z = seg.rot || 0;
      dMesh.position.set(seg.x, 0.02, seg.z);
      dMesh.receiveShadow = true;
      group.add(dMesh);
    }
  }

  // 2. Hệ thống đường nhựa 2 làn rộng có vạch đôi chạy xuyên qua quân khu và kéo dài ra tận xa
  function buildRoads(group) {
    var rw = LAYOUT.ROAD_WIDTH;
    var span = LAYOUT.GROUND_SIZE;
    var roadMatV = new THREE.MeshLambertMaterial({ map: window.GameTextures.getRoad(34) });
    var roadMatH = new THREE.MeshLambertMaterial({ map: window.GameTextures.getRoad(34) });
    var interMat = new THREE.MeshLambertMaterial({ color: 0x565a5c });
    var stripeMat = new THREE.MeshLambertMaterial({ color: 0xd8d5c8 });

    // Hai trục đường chạy dọc Z tại x = -18 và x = +18
    for (var i = 0; i < LAYOUT.ROAD_POS.length; i++) {
      var rx = LAYOUT.ROAD_POS[i];
      var rV = new THREE.Mesh(new THREE.PlaneGeometry(rw, span), roadMatV);
      rV.rotation.x = -Math.PI / 2;
      rV.position.set(rx, 0.04, 0);
      rV.receiveShadow = true;
      group.add(rV);
    }

    // Hai trục đường chạy dọc X tại z = -18 và z = +18
    for (var j = 0; j < LAYOUT.ROAD_POS.length; j++) {
      var rz = LAYOUT.ROAD_POS[j];
      var rH = new THREE.Mesh(new THREE.PlaneGeometry(rw, span), roadMatH);
      rH.rotation.x = -Math.PI / 2;
      rH.rotation.z = Math.PI / 2;
      rH.position.set(0, 0.045, rz);
      rH.receiveShadow = true;
      group.add(rH);
    }

    // 4 ngã tư nhựa phẳng mở rộng + vạch dừng xe rõ ràng ở cả 4 hướng
    for (var a = 0; a < LAYOUT.ROAD_POS.length; a++) {
      for (var b = 0; b < LAYOUT.ROAD_POS.length; b++) {
        var ix = LAYOUT.ROAD_POS[a];
        var iz = LAYOUT.ROAD_POS[b];
        var pad = new THREE.Mesh(new THREE.PlaneGeometry(rw + 0.35, rw + 0.35), interMat);
        pad.rotation.x = -Math.PI / 2;
        pad.position.set(ix, 0.055, iz);
        pad.receiveShadow = true;
        group.add(pad);

        var stop1 = new THREE.Mesh(new THREE.PlaneGeometry(rw - 1.4, 0.4), stripeMat);
        stop1.rotation.x = -Math.PI / 2;
        stop1.position.set(ix, 0.06, iz + rw * 0.56);
        group.add(stop1);

        var stop2 = new THREE.Mesh(new THREE.PlaneGeometry(rw - 1.4, 0.4), stripeMat);
        stop2.rotation.x = -Math.PI / 2;
        stop2.position.set(ix, 0.06, iz - rw * 0.56);
        group.add(stop2);

        var stop3 = new THREE.Mesh(new THREE.PlaneGeometry(0.4, rw - 1.4), stripeMat);
        stop3.rotation.x = -Math.PI / 2;
        stop3.position.set(ix + rw * 0.56, 0.06, iz);
        group.add(stop3);

        var stop4 = new THREE.Mesh(new THREE.PlaneGeometry(0.4, rw - 1.4), stripeMat);
        stop4.rotation.x = -Math.PI / 2;
        stop4.position.set(ix - rw * 0.56, 0.06, iz);
        group.add(stop4);
      }
    }
  }

  // 3. Tường rào bê tông + trụ rào bao quanh quân khu dùng InstancedMesh
  function buildPerimeterWall(group) {
    var half = LAYOUT.WALL_HALF;
    var segLen = 4.0;
    var panels = [];
    var posts = [];

    function isGateGap(coord) {
      return Math.abs(coord - 18) < 4.7 || Math.abs(coord + 18) < 4.7;
    }

    for (var pos = -half + segLen / 2; pos < half; pos += segLen) {
      if (!isGateGap(pos)) {
        panels.push({ x: pos, z: -half, rotY: 0 });
        // Chừa luồng nước mặt Nam cho Quân cảng (x < -28)
        if (pos > -28) {
          panels.push({ x: pos, z: half, rotY: 0 });
        }
        // Chừa luồng nước mặt Tây cho tàu chiến & tàu ngầm ra vào (z > 24)
        if (pos < 24) {
          panels.push({ x: -half, z: pos, rotY: Math.PI / 2 });
        }
        panels.push({ x: half, z: pos, rotY: Math.PI / 2 });
      }
    }
    for (var p = -half; p <= half; p += segLen) {
      if (!isGateGap(p)) {
        posts.push({ x: p, z: -half });
        if (p > -28) {
          posts.push({ x: p, z: half });
        }
        if (p < 24) {
          posts.push({ x: -half, z: p });
        }
        posts.push({ x: half, z: p });
      }
    }

    var dummy = new THREE.Object3D();

    var panelGeo = new THREE.BoxGeometry(segLen - 0.12, 2.2, 0.35);
    var panelMat = new THREE.MeshLambertMaterial({ color: 0x9c9a8e });
    var panelInst = new THREE.InstancedMesh(panelGeo, panelMat, panels.length);
    panelInst.castShadow = true;
    panelInst.receiveShadow = true;

    for (var i = 0; i < panels.length; i++) {
      dummy.position.set(panels[i].x, 1.1, panels[i].z);
      dummy.rotation.set(0, panels[i].rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      panelInst.setMatrixAt(i, dummy.matrix);
    }
    panelInst.instanceMatrix.needsUpdate = true;
    group.add(panelInst);

    var postGeo = new THREE.BoxGeometry(0.48, 2.7, 0.48);
    var postMat = new THREE.MeshLambertMaterial({ color: 0x7c7a70 });
    var postInst = new THREE.InstancedMesh(postGeo, postMat, posts.length);
    postInst.castShadow = true;
    postInst.receiveShadow = true;

    for (var j = 0; j < posts.length; j++) {
      dummy.position.set(posts[j].x, 1.35, posts[j].z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postInst.setMatrixAt(j, dummy.matrix);
    }
    postInst.instanceMatrix.needsUpdate = true;
    group.add(postInst);

    buildGate(group, 18, half, 0, "gate_se");
    buildGate(group, -18, half, 0, "gate_sw");
    buildGate(group, half, 18, Math.PI / 2, "gate_es");
    buildGate(group, -half, -18, Math.PI / 2, "gate_wn");
  }

  function buildGate(group, x, z, rotY, gateId) {
    var gate = new THREE.Group();
    var pillarMat = new THREE.MeshLambertMaterial({ color: 0x8a887d });
    var barMat = new THREE.MeshLambertMaterial({ color: 0xb83227 });
    var boothMat = new THREE.MeshLambertMaterial({ color: 0xc2bcab });
    var roofMat = new THREE.MeshLambertMaterial({ color: 0x4f5a49 });

    // Trụ cổng và barie mở rộng tương xứng mặt đường 7.2
    gate.add(makeBox(0.95, 3.2, 0.95, pillarMat, -4.3, 1.6, 0, true));
    gate.add(makeBox(0.95, 3.2, 0.95, pillarMat, 4.3, 1.6, 0, true));

    // Khớp xoay barie gắn tại trụ trái để TrafficSystem nâng/hạ mượt mà
    var pivot = new THREE.Group();
    pivot.position.set(-3.85, 1.25, 0);
    pivot.add(makeBox(7.7, 0.24, 0.24, barMat, 3.85, 0, 0, true));
    gate.add(pivot);

    gate.add(makeBox(1.9, 2.2, 1.9, boothMat, 5.7, 1.1, -0.9, true));
    gate.add(makeBox(2.3, 0.28, 2.3, roofMat, 5.7, 2.34, -0.9, true));

    gate.position.set(x, 0, z);
    gate.rotation.y = rotY;
    group.add(gate);

    if (window.TrafficSystem && gateId) {
      var barriers = window.TrafficSystem.__barriers || {};
      barriers[gateId] = { pivot: pivot, openTimer: 0, angle: 0 };
      window.TrafficSystem.__barriers = barriers;
      window.TrafficSystem.registerGateBarriers(barriers);
    }
  }

  // 4. Bốn tháp canh quân sự tại 4 góc tường rào (góc Tây Nam dời lên rìa bờ Bắc quân cảng)
  function buildWatchtowers(group) {
    var c = LAYOUT.WALL_HALF - 2.2;
    var corners = [[-c, -c], [c, -c], [-c, 22.8], [c, c]];
    var legMat = new THREE.MeshLambertMaterial({ color: 0x5c5b52 });
    var cabinMat = new THREE.MeshLambertMaterial({ color: 0x727864 });
    var roofMat = new THREE.MeshLambertMaterial({ color: 0x485042 });

    for (var i = 0; i < corners.length; i++) {
      var t = new THREE.Group();
      t.add(makeBox(0.28, 4.2, 0.28, legMat, -0.9, 2.1, -0.9, true));
      t.add(makeBox(0.28, 4.2, 0.28, legMat, 0.9, 2.1, -0.9, true));
      t.add(makeBox(0.28, 4.2, 0.28, legMat, -0.9, 2.1, 0.9, true));
      t.add(makeBox(0.28, 4.2, 0.28, legMat, 0.9, 2.1, 0.9, true));
      t.add(makeBox(2.5, 0.25, 2.5, legMat, 0, 4.2, 0, true));
      t.add(makeBox(2.1, 1.4, 2.1, cabinMat, 0, 5.0, 0, true));
      t.add(makeBox(2.8, 0.32, 2.8, roofMat, 0, 5.9, 0, true));

      t.position.set(corners[i][0], 0, corners[i][1]);
      group.add(t);
    }
  }

  // 4b. Bãi tên lửa đạn đạo tại ô đất Giữa Trên (0, -36)
  function buildMissilePad(group) {
    var padGroup = new THREE.Group();
    padGroup.name = "zone_icbm_pad";

    var concMat = new THREE.MeshLambertMaterial({ map: window.GameTextures.getConcrete(6, 5) });
    var darkConcMat = new THREE.MeshLambertMaterial({ color: 0x7b7a72 });
    var hazardMat = new THREE.MeshLambertMaterial({ color: 0xd9a82e });
    var stripeDarkMat = new THREE.MeshLambertMaterial({ color: 0x383a39 });
    var bunkerMat = new THREE.MeshLambertMaterial({ color: 0x989588 });
    var roofMat = new THREE.MeshLambertMaterial({ color: 0x565d4f });
    var poleMat = new THREE.MeshLambertMaterial({ color: 0x3b3e3d });
    var lampMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });

    // Sân bê tông chính rộng 24.6 x 19.6 (đủ chỗ cho cả đoàn: Jeep đầu + ICBM + Jeep sau)
    var mainPad = new THREE.Mesh(new THREE.PlaneGeometry(24.6, 19.6), concMat);
    mainPad.rotation.x = -Math.PI / 2;
    mainPad.position.set(0, 0.044, -35.8);
    mainPad.receiveShadow = true;
    padGroup.add(mainPad);

    // Hai nhánh đường bê tông nối rộng ra trục đường nhựa z = -18 (vào bên trái, ra bên phải)
    var entryRamp = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.2), darkConcMat);
    entryRamp.rotation.x = -Math.PI / 2;
    entryRamp.position.set(-9.4, 0.043, -23.4);
    entryRamp.receiveShadow = true;
    padGroup.add(entryRamp);

    var exitRamp = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.2), darkConcMat);
    exitRamp.rotation.x = -Math.PI / 2;
    exitRamp.position.set(9.4, 0.043, -23.4);
    exitRamp.receiveShadow = true;
    padGroup.add(exitRamp);

    // Bệ đỗ chịu tải trung tâm cho xe ICBM tại (0, -36)
    var launchBay = new THREE.Mesh(new THREE.PlaneGeometry(14.8, 4.8), darkConcMat);
    launchBay.rotation.x = -Math.PI / 2;
    launchBay.position.set(0, 0.052, -36.0);
    launchBay.receiveShadow = true;
    padGroup.add(launchBay);

    // Viền vạch cảnh báo màu vàng quanh bệ phóng
    var topLine = new THREE.Mesh(new THREE.PlaneGeometry(15.2, 0.32), hazardMat);
    topLine.rotation.x = -Math.PI / 2;
    topLine.position.set(0, 0.058, -38.45);
    padGroup.add(topLine);

    var botLine = new THREE.Mesh(new THREE.PlaneGeometry(15.2, 0.32), hazardMat);
    botLine.rotation.x = -Math.PI / 2;
    botLine.position.set(0, 0.058, -33.55);
    padGroup.add(botLine);

    var leftLine = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 5.2), hazardMat);
    leftLine.rotation.x = -Math.PI / 2;
    leftLine.position.set(-7.45, 0.058, -36.0);
    padGroup.add(leftLine);

    var rightLine = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 5.2), hazardMat);
    rightLine.rotation.x = -Math.PI / 2;
    rightLine.position.set(7.45, 0.058, -36.0);
    padGroup.add(rightLine);

    // Chữ thập định vị bệ phóng ở đuôi xe (vị trí ống phóng dựng thẳng đứng)
    var crossA = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.24), hazardMat);
    crossA.rotation.x = -Math.PI / 2;
    crossA.position.set(-4.5, 0.06, -36.0);
    padGroup.add(crossA);

    var crossB = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 2.4), hazardMat);
    crossB.rotation.x = -Math.PI / 2;
    crossB.position.set(-4.5, 0.06, -36.0);
    padGroup.add(crossB);

    // Hầm điều khiển phóng thấp & cột ăng-ten sát mép Bắc (không cản lối xe)
    padGroup.add(makeBox(6.8, 1.5, 3.2, bunkerMat, 0, 0.75, -47.4, true));
    padGroup.add(makeBox(7.2, 0.24, 3.5, roofMat, 0, 1.62, -47.4, true));
    padGroup.add(makeBox(1.8, 0.45, 0.14, stripeDarkMat, 0, 0.98, -45.78, false));

    var mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 4.2, 6), poleMat);
    mast.position.set(2.4, 3.7, -47.4);
    mast.castShadow = true;
    padGroup.add(mast);
    padGroup.add(makeBox(1.4, 0.08, 0.08, poleMat, 2.4, 5.1, -47.4, false));

    // Các khối bê tông chắn bảo vệ mép Tây & mép Đông
    for (var bz = -43.5; bz <= -28.5; bz += 3.0) {
      padGroup.add(makeBox(0.45, 0.75, 2.2, bunkerMat, -12.45, 0.38, bz, true));
      padGroup.add(makeBox(0.45, 0.75, 2.2, bunkerMat, 12.45, 0.38, bz, true));
    }

    // 4 cột đèn pha cao tại 4 góc bãi tên lửa
    var lamps = [[-11.8, -44.8], [11.8, -44.8], [-11.8, -26.6], [11.8, -26.6]];
    for (var i = 0; i < lamps.length; i++) {
      var lx = lamps[i][0];
      var lz = lamps[i][1];
      var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 4.4, 6), poleMat);
      pole.position.set(lx, 2.2, lz);
      pole.castShadow = true;
      padGroup.add(pole);
      padGroup.add(makeBox(0.65, 0.18, 0.28, poleMat, lx, 4.42, lz, false));
      padGroup.add(makeBox(0.55, 0.16, 0.26, lampMat, lx, 4.3, lz, false));
    }

    group.add(padGroup);
  }

  // 5. Các mô đồi thấp thoai thoải bên ngoài tường rào bằng InstancedMesh
  function buildHills(group) {
    var hills = [];
    var seed = 109;
    function rand() {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }

    for (var i = 0; i < 65; i++) {
      var x = (rand() * 2 - 1) * 150;
      var z = (rand() * 2 - 1) * 150;
      var nearBase = Math.abs(x) < LAYOUT.WALL_HALF + 14 && Math.abs(z) < LAYOUT.WALL_HALF + 14;
      if (!nearBase && !isNearAsphalt(x, z, 15) && !isInSeaBay(x, z, 16)) {
        hills.push({
          x: x,
          z: z,
          rx: 9 + rand() * 11,
          rz: 8 + rand() * 10,
          ry: 2.2 + rand() * 2.8,
          rot: rand() * Math.PI
        });
      }
    }

    var dummy = new THREE.Object3D();
    var hillGeo = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.52);
    var hillMat = new THREE.MeshLambertMaterial({ color: 0x58663d });
    var hillInst = new THREE.InstancedMesh(hillGeo, hillMat, hills.length);
    hillInst.receiveShadow = true;

    for (var k = 0; k < hills.length; k++) {
      var h = hills[k];
      dummy.position.set(h.x, -0.15, h.z);
      dummy.rotation.set(0, h.rot, 0);
      dummy.scale.set(h.rx, h.ry, h.rz);
      dummy.updateMatrix();
      hillInst.setMatrixAt(k, dummy.matrix);
    }
    hillInst.instanceMatrix.needsUpdate = true;
    group.add(hillInst);
  }

  // 6. Rừng cây dày phủ kín vùng ngoài tường ra tận xa bằng InstancedMesh (2 draw calls)
  function buildTrees(group) {
    var spots = [];
    var half = LAYOUT.WALL_HALF;
    var seed = 42;
    function rand() {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }

    for (var i = 0; i < 620; i++) {
      var x = (rand() * 2 - 1) * 155;
      var z = (rand() * 2 - 1) * 155;
      var insideWall = Math.abs(x) < half + 3.5 && Math.abs(z) < half + 3.5;
      if (!insideWall && !isNearAsphalt(x, z, 6.8) && !isInSeaBay(x, z, 6.5)) {
        spots.push({ x: x, z: z, s: 0.85 + rand() * 0.85 });
      }
    }

    var dummy = new THREE.Object3D();
    var trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 1.7, 6);
    var trunkMat = new THREE.MeshLambertMaterial({ color: 0x5c4734 });
    var trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length);

    var crownGeo = new THREE.DodecahedronGeometry(1.65, 0);
    var crownMat = new THREE.MeshLambertMaterial({ color: 0x485b33 });
    var crownInst = new THREE.InstancedMesh(crownGeo, crownMat, spots.length);
    crownInst.castShadow = true;
    crownInst.receiveShadow = true;

    for (var k = 0; k < spots.length; k++) {
      var sp = spots[k];
      dummy.position.set(sp.x, 0.85 * sp.s, sp.z);
      dummy.rotation.set(0, k * 1.1, 0);
      dummy.scale.set(sp.s, sp.s, sp.s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(k, dummy.matrix);

      dummy.position.set(sp.x, 2.5 * sp.s, sp.z);
      dummy.scale.set(sp.s * 1.18, sp.s * 0.95, sp.s * 1.18);
      dummy.updateMatrix();
      crownInst.setMatrixAt(k, dummy.matrix);
    }
    trunkInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;

    group.add(trunkInst);
    group.add(crownInst);
  }

  function build() {
    var group = new THREE.Group();
    group.name = "zone_ground";
    buildTerrain(group);
    buildRoads(group);
    buildPerimeterWall(group);
    buildWatchtowers(group);
    buildMissilePad(group);
    buildHills(group);
    buildTrees(group);
    return group;
  }

  return {
    LAYOUT: LAYOUT,
    build: build
  };
})();