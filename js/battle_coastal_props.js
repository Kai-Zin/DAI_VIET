// Cảnh quan, công trình & không khí chiến trường Ven Biển 4x - File 2/14
// - Tối ưu bằng InstancedMesh + texture Canvas sắc nét
// - Gồm: 2 pháo đài mũi đá, thị trấn cảng + cầu cảng, 5 cầu qua sông, đường cao tốc cong + nút giao,
//   2 sân bay, ruộng ô màu, 3 làng mái đỏ, chiến hào zigzag, rừng cây nhiều cỡ,
//   cột khói, xe cháy, hố đạn, pháo nổ phía xa, hạm đội ngoài khơi
window.BattleCoastalProps = (function () {
  var propsGroup = null;
  var smokeColumns = [];
  var distantArtilleryTimer = 2.5;
  var fleetShips = [];
  var runwayTex = null;
  var roadTex = null;

  function getTerrain() {
    return window.BattleCoastalTerrain;
  }

  function getH(x, z) {
    var T = getTerrain();
    return T ? T.getHeightAt(x, z) : 0;
  }

  function makeBox(w, h, d, mat, x, y, z, shadow) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = shadow !== false;
    m.receiveShadow = true;
    return m;
  }

  function createRunwayTexture() {
    if (runwayTex) return runwayTex;
    var c = document.createElement("canvas");
    c.width = 256;
    c.height = 512;
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#4b5054";
    ctx.fillRect(0, 0, 256, 512);
    // Viền trắng 2 bên
    ctx.fillStyle = "#cbd5e1";
    ctx.fillRect(14, 0, 6, 512);
    ctx.fillRect(236, 0, 6, 512);
    // Vạch tim đường băng đứt khúc
    ctx.fillStyle = "#f8fafc";
    for (var y = 36; y < 480; y += 34) {
      ctx.fillRect(123, y, 10, 18);
    }
    // Vạch ngưỡng đầu/cuối đường băng
    for (var k = 0; k < 6; k++) {
      var sx = 32 + k * 34;
      ctx.fillRect(sx, 12, 18, 28);
      ctx.fillRect(sx, 472, 18, 28);
    }
    runwayTex = new THREE.CanvasTexture(c);
    runwayTex.anisotropy = 4;
    return runwayTex;
  }

  function createRoadTexture() {
    if (roadTex) return roadTex;
    var c = document.createElement("canvas");
    c.width = 128;
    c.height = 256;
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#3f4448";
    ctx.fillRect(0, 0, 128, 256);
    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(8, 0, 4, 256);
    ctx.fillRect(116, 0, 4, 256);
    ctx.fillStyle = "#facc15";
    for (var y = 8; y < 256; y += 32) {
      ctx.fillRect(61, y, 6, 16);
    }
    roadTex = new THREE.CanvasTexture(c);
    roadTex.wrapS = THREE.RepeatWrapping;
    roadTex.wrapT = THREE.RepeatWrapping;
    roadTex.repeat.set(1, 22);
    return roadTex;
  }

  // 1. Vẽ 5 cây cầu qua sông: gầm cao, 2 nhịp dốc nối êm mặt đất, nhịp giữa rộng cho tàu qua
  function buildBridges(group) {
    var T = getTerrain();
    if (!T) return;
    var bridges = T.getBridges();
    for (var i = 0; i < bridges.length; i++) {
      var b = bridges[i];
      if (window.BattleMapCommon && window.BattleMapCommon.buildBridgeMesh) {
        window.BattleMapCommon.buildBridgeMesh(group, {
          x: b.x, z: b.z, angle: b.angle, width: b.width, length: b.length + 6, deckY: 4.5
        });
      }
    }
  }

  // 2. Đường cao tốc cong từ trên xuống + nút giao vòng xuyến
  function buildHighway(group) {
    var T = getTerrain();
    if (!T) return;
    var pts = T.getHighwayPoints();
    var curvePts = [];
    for (var i = 0; i < pts.length; i++) {
      var y = Math.max(1.6, getH(pts[i].x, pts[i].z) + 0.22);
      curvePts.push(new THREE.Vector3(pts[i].x, y, pts[i].z));
    }
    var curve = new THREE.CatmullRomCurve3(curvePts);
    var tubeGeo = new THREE.TubeGeometry(curve, 110, 3.6, 5, false);
    tubeGeo.scale(1, 0.08, 1);
    var roadMat = new THREE.MeshStandardMaterial({
      map: createRoadTexture(),
      roughness: 0.88
    });
    var roadMesh = new THREE.Mesh(tubeGeo, roadMat);
    roadMesh.receiveShadow = true;
    group.add(roadMesh);

    // Nút giao vòng xuyến ở trung tâm đường cao tốc (x=76, z=12)
    var jx = 76, jz = 12;
    var jy = getH(jx, jz) + 0.26;
    var ring = new THREE.Mesh(
      new THREE.RingGeometry(5.5, 11.5, 28),
      new THREE.MeshStandardMaterial({ color: 0x3f4448, roughness: 0.9, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(jx, jy, jz);
    ring.receiveShadow = true;
    group.add(ring);

    var island = new THREE.Mesh(
      new THREE.CylinderGeometry(5.2, 5.5, 0.6, 20),
      new THREE.MeshStandardMaterial({ color: 0x4c6b3a, roughness: 0.9 })
    );
    island.position.set(jx, jy + 0.2, jz);
    group.add(island);
  }

  // 3. 2 pháo đài trên 2 mũi đá cao (Bắc & Nam)
  function buildHeadlandForts(group) {
    var T = getTerrain();
    if (!T) return;
    var heads = T.getHeadlands();
    var stoneMat = new THREE.MeshStandardMaterial({ color: 0x78746c, roughness: 0.9 });
    var darkMat = new THREE.MeshStandardMaterial({ color: 0x33383b, roughness: 0.8 });
    var roofMat = new THREE.MeshStandardMaterial({ color: 0x5c3632, roughness: 0.85 });

    for (var i = 0; i < heads.length; i++) {
      var hd = heads[i];
      var y = getH(hd.x, hd.z);
      var fg = new THREE.Group();
      fg.position.set(hd.x, y - 0.6, hd.z);

      // Tường thành bát giác + 4 tháp góc + ụ pháo bờ biển
      fg.add(new THREE.Mesh(new THREE.CylinderGeometry(9.5, 11.2, 3.6, 8), stoneMat));
      fg.children[0].position.y = 1.8;
      fg.children[0].castShadow = true;
      fg.children[0].receiveShadow = true;

      fg.add(makeBox(7.2, 4.4, 7.2, stoneMat, 0, 4.2, 0));
      fg.add(makeBox(7.8, 0.7, 7.8, roofMat, 0, 6.6, 0));

      // Nòng pháo bờ biển hướng ra biển Tây
      var turret = makeBox(3.2, 1.8, 3.2, darkMat, -2.5, 7.6, 0);
      fg.add(turret);
      var barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 6.5, 8), darkMat);
      barrel.rotation.z = Math.PI / 2;
      barrel.position.set(-6.5, 7.8, 0);
      fg.add(barrel);

      group.add(fg);
      if (window.BattleMap && window.BattleMap.addStaticObstacle) {
        window.BattleMap.addStaticObstacle(hd.x, hd.z, 11.5);
      }
    }
  }

  // 4. Thị trấn cảng giữa bờ + 3 cầu cảng vươn ra biển
  function buildPortTown(group) {
    var pierMat = new THREE.MeshStandardMaterial({ color: 0x6b665e, roughness: 0.9 });
    var craneMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.7 });
    var wallMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.85 });
    var roofMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 });
    var containerColors = [0xb91c1c, 0x1d4ed8, 0x15803d, 0xd97706];

    // 3 cầu cảng nhô ra vịnh
    var pierZ = [-26, -16, -6];
    for (var i = 0; i < pierZ.length; i++) {
      var pz = pierZ[i];
      var px = -46;
      group.add(makeBox(26, 1.3, 4.8, pierMat, px, 0.75, pz));
      // Cần cẩu cảng
      group.add(makeBox(1.2, 6.2, 1.2, craneMat, px - 4, 4.2, pz - 1.2));
      group.add(makeBox(7.5, 0.8, 0.9, craneMat, px - 6.5, 7.0, pz - 1.2));
      // Container
      var cMat = new THREE.MeshStandardMaterial({ color: containerColors[i % containerColors.length], roughness: 0.8 });
      group.add(makeBox(4.2, 1.6, 1.8, cMat, px + 5, 2.2, pz + 1.0));
      if (window.BattleMap && window.BattleMap.addStaticObstacle) {
        window.BattleMap.addStaticObstacle(px - 8, pz, 4.8, "both");
        window.BattleMap.addStaticObstacle(px, pz, 4.8, "both");
        window.BattleMap.addStaticObstacle(px + 8, pz, 4.8, "both");
      }
    }

    // Các khối nhà kho & nhà thị trấn cảng
    var townHouses = [
      { x: -24, z: -26, w: 6, h: 4.5, d: 5 }, { x: -16, z: -26, w: 7, h: 5.5, d: 5 },
      { x: -22, z: -16, w: 8, h: 4.0, d: 6 }, { x: -12, z: -15, w: 6, h: 6.2, d: 6 },
      { x: -20, z: -7,  w: 7, h: 3.8, d: 5 }, { x: -8,  z: -24, w: 6, h: 4.8, d: 5 }
    ];
    for (var h = 0; h < townHouses.length; h++) {
      var th = townHouses[h];
      var ty = getH(th.x, th.z);
      group.add(makeBox(th.w, th.h, th.d, wallMat, th.x, ty + th.h * 0.5, th.z));
      group.add(makeBox(th.w + 0.5, 0.5, th.d + 0.5, roofMat, th.x, ty + th.h + 0.25, th.z));
      if (window.BattleMap && window.BattleMap.addStaticObstacle) {
        window.BattleMap.addStaticObstacle(th.x, th.z, Math.max(th.w, th.d) * 0.62);
      }
    }
  }

  // 5. 2 sân bay có đường băng texture + nhà chứa máy bay + đài không lưu
  function buildAirfields(group) {
    var spots = [
      { x: 46,  z: -88, rot: 0.18 },
      { x: 112, z: 32,  rot: -0.25 }
    ];
    var rMat = new THREE.MeshStandardMaterial({ map: createRunwayTexture(), roughness: 0.85 });
    var hangarMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.78 });
    var towerMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.8 });

    for (var i = 0; i < spots.length; i++) {
      var sp = spots[i];
      var y = getH(sp.x, sp.z) + 0.18;
      var ag = new THREE.Group();
      ag.position.set(sp.x, y, sp.z);
      ag.rotation.y = sp.rot;

      var runway = new THREE.Mesh(new THREE.PlaneGeometry(13, 44), rMat);
      runway.rotation.x = -Math.PI / 2;
      runway.receiveShadow = true;
      ag.add(runway);

      // 2 nhà vòm hangar bên cạnh đường băng
      ag.add(makeBox(8.5, 4.2, 10.5, hangarMat, 12.5, 2.1, -8));
      ag.add(makeBox(8.5, 4.2, 10.5, hangarMat, 12.5, 2.1, 8));
      // Đài chỉ huy không lưu
      ag.add(makeBox(3.4, 8.2, 3.4, towerMat, -10.5, 4.1, 0));
      ag.add(makeBox(4.4, 1.8, 4.4, new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3 }), -10.5, 8.8, 0));

      group.add(ag);
      if (window.BattleMap && window.BattleMap.addStaticObstacle) {
        var ca = Math.cos(sp.rot), sa = Math.sin(sp.rot);
        window.BattleMap.addStaticObstacle(sp.x + 12.5 * ca - 8 * sa, sp.z - 12.5 * sa - 8 * ca, 6.5, "ground");
        window.BattleMap.addStaticObstacle(sp.x + 12.5 * ca + 8 * sa, sp.z - 12.5 * sa + 8 * ca, 6.5, "ground");
        window.BattleMap.addStaticObstacle(sp.x - 10.5 * ca, sp.z + 10.5 * sa, 3.6, "ground");
      }
    }
  }

  // 6. Ruộng ô màu & 3 làng mái đỏ
  function buildFieldsAndVillages(group) {
    // Ruộng ô màu nông thôn
    var fieldColors = [0x6e8541, 0x8c9648, 0x5d7839, 0xa39752];
    var fields = [
      { x: 26, z: 54, w: 22, d: 16 }, { x: 52, z: 58, w: 18, d: 14 },
      { x: 22, z: 76, w: 20, d: 15 }, { x: 118, z: -20, w: 24, d: 16 },
      { x: 142, z: -8, w: 18, d: 16 }
    ];
    for (var f = 0; f < fields.length; f++) {
      var fl = fields[f];
      var fy = getH(fl.x, fl.z) + 0.14;
      var fm = new THREE.Mesh(
        new THREE.PlaneGeometry(fl.w, fl.d),
        new THREE.MeshStandardMaterial({ color: fieldColors[f % fieldColors.length], roughness: 0.95 })
      );
      fm.rotation.x = -Math.PI / 2;
      fm.position.set(fl.x, fy, fl.z);
      fm.receiveShadow = true;
      group.add(fm);
    }

    // 3 làng mái đỏ (dùng InstancedMesh cho tường & mái)
    var villages = [
      { x: 12,  z: -68 },
      { x: 34,  z: 36  },
      { x: 114, z: 86  }
    ];
    var houseSpots = [];
    for (var v = 0; v < villages.length; v++) {
      for (var k = 0; k < 10; k++) {
        var ang = (k / 10) * Math.PI * 2 + v * 0.5;
        var rad = 4.5 + (k % 3) * 4.8;
        var hx = villages[v].x + Math.cos(ang) * rad;
        var hz = villages[v].z + Math.sin(ang) * rad;
        if (getH(hx, hz) > 1.2) {
          houseSpots.push({ x: hx, z: hz, rot: ang + 0.4, s: 0.85 + (k % 3) * 0.22 });
        }
      }
    }
    if (houseSpots.length > 0) {
      var wallInst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(3.2, 2.2, 2.8),
        new THREE.MeshStandardMaterial({ color: 0xe5dfd3, roughness: 0.88 }),
        houseSpots.length
      );
      var roofInst = new THREE.InstancedMesh(
        new THREE.ConeGeometry(2.6, 1.5, 4),
        new THREE.MeshStandardMaterial({ color: 0xa63c2e, roughness: 0.82 }),
        houseSpots.length
      );
      wallInst.castShadow = true;
      wallInst.receiveShadow = true;
      roofInst.castShadow = true;
      var dummy = new THREE.Object3D();
      for (var h = 0; h < houseSpots.length; h++) {
        var hs = houseSpots[h];
        var hy = getH(hs.x, hs.z);
        dummy.position.set(hs.x, hy + 1.1 * hs.s, hs.z);
        dummy.rotation.set(0, hs.rot, 0);
        dummy.scale.set(hs.s, hs.s, hs.s);
        dummy.updateMatrix();
        wallInst.setMatrixAt(h, dummy.matrix);

        dummy.position.set(hs.x, hy + 2.85 * hs.s, hs.z);
        dummy.rotation.set(0, hs.rot + Math.PI * 0.25, 0);
        dummy.updateMatrix();
        roofInst.setMatrixAt(h, dummy.matrix);
      }
      wallInst.instanceMatrix.needsUpdate = true;
      roofInst.instanceMatrix.needsUpdate = true;
      group.add(wallInst);
      group.add(roofInst);
      if (window.BattleMap && window.BattleMap.addStaticObstacle) {
        for (var vi = 0; vi < villages.length; vi++) window.BattleMap.addStaticObstacle(villages[vi].x, villages[vi].z, 12.5, "ground");
      }
    }
  }

  // 7. Chiến hào zigzag phía sau bãi biển
  function buildTrenches(group) {
    var trenchMat = new THREE.MeshStandardMaterial({ color: 0x4a3d2d, roughness: 0.95 });
    var bagMat = new THREE.MeshStandardMaterial({ color: 0x9c8b68, roughness: 0.92 });
    var lines = [
      { x: -18, zStart: -96, zEnd: -44 },
      { x: -12, zStart: 12,  zEnd: 62  },
      { x: -24, zStart: 76,  zEnd: 112 }
    ];
    for (var l = 0; l < lines.length; l++) {
      var ln = lines[l];
      var flip = 1;
      for (var z = ln.zStart; z < ln.zEnd; z += 8) {
        var tx = ln.x + flip * 3.5;
        flip = -flip;
        var ty = getH(tx, z);
        if (ty < 1.2) continue;
        var seg = makeBox(1.8, 0.55, 8.6, trenchMat, tx, ty + 0.15, z);
        seg.rotation.y = flip * 0.35;
        group.add(seg);
        var bag = makeBox(0.9, 0.65, 8.2, bagMat, tx - 1.2, ty + 0.45, z);
        bag.rotation.y = flip * 0.35;
        group.add(bag);
      }
    }
  }

  // 8. Rừng cây mảng tán nhiều cỡ (InstancedMesh - đẹp & nhẹ GPU)
  function buildForests(group) {
    var T = getTerrain();
    if (!T) return;
    var spots = [];
    var seed = 1337;
    function rand() {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }

    for (var i = 0; i < 980; i++) {
      var x = -55 + rand() * 460;
      var z = -260 + rand() * 520;
      if (T.isWater(x, z) || T.isBridge(x, z)) continue;
      var h = getH(x, z);
      if (h < 2.2 || h > 13.2) continue;
      // Tránh sân bay, Thủ đô, thị trấn cảng
      if (Math.hypot(x - 158, z + 102) < 28) continue;
      if (Math.hypot(x - 46, z + 88) < 25) continue;
      if (Math.hypot(x - 112, z - 32) < 25) continue;
      if (Math.hypot(x + 16, z + 16) < 24) continue;
      // Giữ cây thưa hẳn trong vùng đặt Bộ (Tấn công & Phòng thủ) để dễ quan sát khi thả quân
      if (x >= -30 && x <= 64 && z >= 72 && z <= 138 && rand() < 0.85) continue;
      if (x >= 68 && x <= 182 && z >= -134 && z <= -36 && rand() < 0.82) continue;
      spots.push({ x: x, y: h, z: z, s: 0.75 + rand() * 1.15, rot: rand() * 6.28 });
    }
    if (spots.length === 0) return;

    var trunkInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.24, 0.38, 1.8, 6),
      new THREE.MeshStandardMaterial({ color: 0x4f3b2a, roughness: 0.95 }),
      spots.length
    );
    var crownInst = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1.75, 1),
      new THREE.MeshStandardMaterial({ color: 0x3a542c, roughness: 0.9, flatShading: false }),
      spots.length
    );
    crownInst.castShadow = true;
    crownInst.receiveShadow = true;

    var dummy = new THREE.Object3D();
    for (var k = 0; k < spots.length; k++) {
      var sp = spots[k];
      dummy.position.set(sp.x, sp.y + 0.85 * sp.s, sp.z);
      dummy.rotation.set(0, sp.rot, 0);
      dummy.scale.set(sp.s, sp.s, sp.s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(k, dummy.matrix);

      dummy.position.set(sp.x, sp.y + 2.55 * sp.s, sp.z);
      dummy.scale.set(sp.s * 1.18, sp.s * 0.88, sp.s * 1.18);
      dummy.updateMatrix();
      crownInst.setMatrixAt(k, dummy.matrix);
    }
    trunkInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;
    group.add(trunkInst);
    group.add(crownInst);
  }

  // 9. Không khí trận đánh: hạm đội ngoài khơi, xe cháy, cột khói & hố đạn sẵn
  function buildBattleAtmosphere(group) {
    // Hạm đội cảnh nền ngoài khơi (gồm tàu sân bay & khu trục hạm lớn phía Tây)
    var hullMat = new THREE.MeshStandardMaterial({ color: 0x4f5b66, roughness: 0.72 });
    var deckMat = new THREE.MeshStandardMaterial({ color: 0x3b4248, roughness: 0.85 });
    var superMat = new THREE.MeshStandardMaterial({ color: 0x65737e, roughness: 0.75 });
    var darkMat = new THREE.MeshStandardMaterial({ color: 0x262c32, roughness: 0.8 });
    var lineMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
    var yellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

    var shipDefs = [
      { x: -195, z: -22, scale: 1.55, isCarrier: true },
      { x: -175, z: -64, scale: 1.05, isCarrier: false },
      { x: -182, z: 32,  scale: 1.1,  isCarrier: false },
      { x: -165, z: 78,  scale: 1.0,  isCarrier: false }
    ];
    for (var i = 0; i < shipDefs.length; i++) {
      var sd = shipDefs[i];
      var sg = new THREE.Group();
      sg.position.set(sd.x, 0.35, sd.z);
      if (sd.isCarrier) {
        var sc = sd.scale;
        sg.add(makeBox(26 * sc, 2.4, 7.6 * sc, hullMat, 0, 1.1, 0));
        sg.add(makeBox(29 * sc, 0.38, 10.2 * sc, deckMat, 0, 2.45, 0));
        sg.add(makeBox(26 * sc, 0.06, 0.32, lineMat, 0, 2.66, 0.8 * sc, false));
        sg.add(makeBox(26 * sc, 0.06, 0.25, yellowMat, 0, 2.66, -3.6 * sc, false));
        // Đài chỉ huy đảo (island) + tháp radar
        sg.add(makeBox(6.4, 4.2, 2.6, superMat, 3.0, 4.6, -3.8 * sc));
        sg.add(makeBox(2.2, 2.8, 1.8, darkMat, 3.4, 7.8, -3.8 * sc));
        sg.add(makeBox(0.35, 3.2, 0.35, lineMat, 3.6, 10.2, -3.8 * sc, false));
        // 3 tiêm kích đậu trên boong tàu sân bay
        for (var j = 0; j < 3; j++) {
          var jx = -11 + j * 7.5;
          sg.add(makeBox(3.0, 0.45, 0.9, superMat, jx, 2.85, 2.8 * sc));
          sg.add(makeBox(1.1, 0.14, 2.8, superMat, jx - 0.3, 2.85, 2.8 * sc));
        }
      } else {
        var es = sd.scale;
        sg.add(makeBox(17 * es, 1.8, 3.4 * es, hullMat, 0, 0.85, 0));
        sg.add(makeBox(5.6 * es, 2.6, 2.4 * es, superMat, -1.2 * es, 2.6, 0));
        sg.add(makeBox(1.8 * es, 2.4, 1.6 * es, darkMat, -2.0 * es, 4.6, 0));
        // Tháp pháo mũi & đuôi + radar
        sg.add(makeBox(1.6 * es, 0.9, 1.4 * es, superMat, 5.2 * es, 2.1, 0));
        sg.add(makeBox(2.6 * es, 0.22, 0.22, darkMat, 6.8 * es, 2.2, 0));
        sg.add(makeBox(0.25, 2.6, 0.25, lineMat, -1.8 * es, 6.4, 0, false));
      }
      group.add(sg);
      fleetShips.push({ mesh: sg, phase: i * 1.4 });
    }

    // Xe cháy & cột khói chiến trường cố định tạo không khí khốc liệt
    var burntSpots = [
      { x: -30, z: -66 }, { x: -24, z: 32 }, { x: 22, z: -12 }, { x: 64, z: 24 }
    ];
    var charMat = new THREE.MeshStandardMaterial({ color: 0x22201e, roughness: 0.95 });
    for (var b = 0; b < burntSpots.length; b++) {
      var bs = burntSpots[b];
      var by = getH(bs.x, bs.z);
      var wreck = makeBox(3.4, 1.1, 2.2, charMat, bs.x, by + 0.55, bs.z);
      wreck.rotation.y = b * 1.1;
      group.add(wreck);
      smokeColumns.push({ x: bs.x, y: by + 1.4, z: bs.z, timer: b * 0.25 });
    }
  }

  function build(parentGroup) {
    propsGroup = new THREE.Group();
    propsGroup.name = "coastal_props_4x";
    smokeColumns = [];
    fleetShips = [];
    distantArtilleryTimer = 2.0;

    buildBridges(propsGroup);
    buildHighway(propsGroup);
    buildHeadlandForts(propsGroup);
    buildPortTown(propsGroup);
    buildAirfields(propsGroup);
    buildFieldsAndVillages(propsGroup);
    buildTrenches(propsGroup);
    buildForests(propsGroup);
    buildBattleAtmosphere(propsGroup);

    if (parentGroup) parentGroup.add(propsGroup);
    return propsGroup;
  }

  function update(dt, elapsedSec) {
    // Hạm đội ngoài khơi dập dềnh theo sóng
    for (var i = 0; i < fleetShips.length; i++) {
      var fs = fleetShips[i];
      fs.mesh.position.y = 0.35 + Math.sin(elapsedSec * 1.5 + fs.phase) * 0.14;
      fs.mesh.rotation.z = Math.sin(elapsedSec * 1.1 + fs.phase) * 0.025;
    }

    if (dt <= 0 || !window.BattleFX) return;

    // Cột khói đen bốc lên từ các xe cháy
    for (var s = 0; s < smokeColumns.length; s++) {
      var sc = smokeColumns[s];
      sc.timer -= dt;
      if (sc.timer <= 0) {
        sc.timer = 0.55 + Math.random() * 0.35;
        window.BattleFX.spawnDamageSmoke({ x: sc.x, y: sc.y, z: sc.z });
      }
    }

    // Pháo nổ phía xa ngoài rìa chiến trường tạo không khí trận đánh lớn
    distantArtilleryTimer -= dt;
    if (distantArtilleryTimer <= 0) {
      distantArtilleryTimer = 3.8 + Math.random() * 4.5;
      var rx = -15 + Math.random() * 140;
      var rz = -115 + Math.random() * 230;
      var ry = getH(rx, rz);
      if (ry > 0.5) {
        window.BattleFX.spawnExplosion({ x: rx, y: ry + 0.4, z: rz }, "medium");
      }
    }
  }

  return {
    build: build,
    update: update
  };
})();
