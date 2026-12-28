// Khu Giữa (0, 0): Sở chỉ huy đổi hình rõ rệt qua 5 cấp độ nâng cấp
window.ZoneHQ = (function () {
  var animatedFlags = [];

  function makeBox(w, h, d, mat, x, y, z, shadow) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = shadow !== false;
    m.receiveShadow = true;
    return m;
  }

  function makeCyl(rt, rb, h, segs, mat, x, y, z, shadow) {
    var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs || 8), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = shadow !== false;
    m.receiveShadow = true;
    return m;
  }

  function tagBuilding(obj, id) {
    obj.userData.buildingId = id;
    obj.traverse(function (child) {
      child.userData.buildingId = id;
    });
  }

  // 1. Mặt sân, hàng rào, vườn cây (Cấp 5) và đèn sân (Cấp 5)
  function buildCompound(group, lv) {
    var dirtMat = new THREE.MeshLambertMaterial({ color: 0x807254 });
    var concMat = new THREE.MeshLambertMaterial({ map: window.GameTextures.getConcrete(6, 5) });
    var padMat = new THREE.MeshLambertMaterial({ color: 0x99978c });

    // Cấp 1: sân đất; Cấp 2+: sân xi măng lát ô
    var yardMat = lv === 1 ? dirtMat : concMat;
    var plaza = new THREE.Mesh(new THREE.PlaneGeometry(15.5, 11.5), yardMat);
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.set(-0.5, 0.05, 2.8);
    plaza.receiveShadow = true;
    group.add(plaza);

    // Nền dưới tòa nhà chính & lối xe vào
    var hqPad = new THREE.Mesh(new THREE.PlaneGeometry(18.5, 9.5), lv === 1 ? dirtMat : padMat);
    hqPad.rotation.x = -Math.PI / 2;
    hqPad.position.set(2.2, 0.045, -5.8);
    hqPad.receiveShadow = true;
    group.add(hqPad);

    // Kéo dài lối xe nối thẳng ra mép đường nhựa mới (x = 14.4)
    var drive = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 3.6), lv === 1 ? dirtMat : padMat);
    drive.rotation.x = -Math.PI / 2;
    drive.position.set(11.4, 0.048, 2.8);
    drive.receiveShadow = true;
    group.add(drive);

    // Hàng rào trụ bê tông bao quanh khu giữa (InstancedMesh)
    var posts = [];
    var half = 12.8;
    for (var p = -half; p <= half; p += 2.56) {
      if (Math.abs(p - 2.8) > 2.2) posts.push({ x: half, z: p });
      posts.push({ x: -half, z: p });
      posts.push({ x: p, z: -half });
      if (Math.abs(p + 0.5) > 2.4) posts.push({ x: p, z: half });
    }
    var dummy = new THREE.Object3D();
    var postMat = new THREE.MeshLambertMaterial({ color: lv === 1 ? 0x6e6452 : 0xb5b1a4 });
    var postInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.32, 1.05, 0.32), postMat, posts.length);
    postInst.castShadow = true;
    for (var i = 0; i < posts.length; i++) {
      dummy.position.set(posts[i].x, 0.52, posts[i].z);
      dummy.updateMatrix();
      postInst.setMatrixAt(i, dummy.matrix);
    }
    postInst.instanceMatrix.needsUpdate = true;
    group.add(postInst);

    // Cấp 5: thêm vườn cây tiểu cảnh và hệ thống đèn chiếu sáng quanh sân
    if (lv >= 5) {
      buildGardenAndLamps(group);
    }
  }

  function buildGardenAndLamps(group) {
    var borderMat = new THREE.MeshLambertMaterial({ color: 0xb2aea1 });
    var bushMat = new THREE.MeshLambertMaterial({ color: 0x456332 });
    var trunkMat = new THREE.MeshLambertMaterial({ color: 0x5c4734 });
    var poleMat = new THREE.MeshLambertMaterial({ color: 0x3b3e3d });
    var lampMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });

    // Hai bồn hoa & hàng cây cảnh hai bên sân duyệt binh
    var treeSpots = [
      [-9.8, -3.4], [-9.8, 6.2], [-9.8, 9.2],
      [8.6, 5.2], [8.6, 8.6], [-5.2, 9.6], [4.2, 9.6]
    ];
    for (var i = 0; i < treeSpots.length; i++) {
      var tx = treeSpots[i][0], tz = treeSpots[i][1];
      group.add(makeBox(1.5, 0.28, 1.5, borderMat, tx, 0.14, tz, false));
      group.add(makeCyl(0.14, 0.2, 1.1, 6, trunkMat, tx, 0.7, tz));
      group.add(makeCyl(0.1, 0.85, 1.35, 7, bushMat, tx, 1.65, tz));
    }

    // 6 trụ đèn sân chiếu sáng
    var lampSpots = [
      [-8.4, -2.5], [7.5, -2.5], [-8.4, 8.4],
      [7.5, 8.4], [-3.8, -2.5], [7.8, 3.0]
    ];
    for (var k = 0; k < lampSpots.length; k++) {
      var lx = lampSpots[k][0], lz = lampSpots[k][1];
      group.add(makeCyl(0.07, 0.11, 3.4, 6, poleMat, lx, 1.7, lz));
      group.add(makeBox(0.55, 0.14, 0.22, poleMat, lx, 3.42, lz, false));
      group.add(makeBox(0.45, 0.16, 0.24, lampMat, lx, 3.3, lz, false));
    }
  }

  // 2. Tòa nhà Sở chỉ huy đổi hình qua từng cấp 1 -> 5
  function buildHQBuilding(group, lv) {
    var hq = new THREE.Group();
    var floors = lv === 1 ? 2 : (lv === 2 ? 3 : 4);
    var w = lv === 1 ? 8.6 : (lv === 2 ? 10.0 : 11.4);
    var d = lv === 1 ? 4.0 : 4.6;
    var h = floors * 1.42;

    var wallHex = lv === 1 ? "#bfb7a2" : "#cfc9b8";
    var facadeMain = new THREE.MeshLambertMaterial({
      map: window.GameTextures.getBuildingFacade(lv === 1 ? 4 : 6, floors, wallHex)
    });
    var facadeSide = new THREE.MeshLambertMaterial({
      map: window.GameTextures.getBuildingFacade(2, floors, "#c2bcab")
    });
    var roofMat = lv === 1
      ? new THREE.MeshLambertMaterial({ map: window.GameTextures.getMetalRoof("#6c7574") })
      : new THREE.MeshLambertMaterial({ color: 0x807e75 });
    var wallPlain = new THREE.MeshLambertMaterial({ color: 0xc2bcab });
    var trimMat = new THREE.MeshLambertMaterial({ color: 0x9c988a });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x3b3e3d });
    var emblemMat = new THREE.MeshLambertMaterial({ color: 0xd4a83b });

    // Bậc nền và khối nhà chính
    hq.add(makeBox(w + 1.2, 0.4, d + 1.2, trimMat, 0, 0.2, 0));
    var mainBody = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      [facadeSide, facadeSide, roofMat, roofMat, facadeMain, facadeMain]
    );
    mainBody.position.set(0, 0.4 + h / 2, 0);
    mainBody.castShadow = true;
    mainBody.receiveShadow = true;
    hq.add(mainBody);

    var topY = 0.4 + h;
    if (lv === 1) {
      // Cấp 1: mái tôn dốc nhẹ nhô viền
      hq.add(makeBox(w + 0.7, 0.26, d + 0.7, roofMat, 0, topY + 0.13, 0));
      hq.add(makeBox(1.5, 1.35, 0.14, darkMat, 0, 1.08, d / 2 + 0.05, false));
    } else {
      // Cấp 2+: mái bằng có gờ bê tông
      hq.add(makeBox(w + 0.4, 0.32, d + 0.4, trimMat, 0, topY + 0.15, 0));
      hq.add(makeBox(1.8, 1.5, 0.15, darkMat, 0, 1.15, d / 2 + 0.05, false));
    }

    // Cấp 3+: thêm hai cánh nhà nhô hai bên và cột ăng-ten trên mái
    if (lv >= 3) {
      var wingH = h - 0.35;
      var wingMats = [facadeSide, facadeSide, roofMat, roofMat, facadeSide, facadeSide];
      var wingL = new THREE.Mesh(new THREE.BoxGeometry(2.8, wingH, 1.2), wingMats);
      wingL.position.set(-4.3, 0.4 + wingH / 2, 2.7);
      wingL.castShadow = true;
      wingL.receiveShadow = true;
      hq.add(wingL);

      var wingR = new THREE.Mesh(new THREE.BoxGeometry(2.8, wingH, 1.2), wingMats);
      wingR.position.set(4.3, 0.4 + wingH / 2, 2.7);
      wingR.castShadow = true;
      wingR.receiveShadow = true;
      hq.add(wingR);

      // Ăng-ten liên lạc trên mái
      hq.add(makeCyl(0.06, 0.12, 3.4, 6, darkMat, -2.2, topY + 1.8, -0.4));
      hq.add(makeBox(1.5, 0.08, 0.08, darkMat, -2.2, topY + 2.8, -0.4, false));
    }

    // Cấp 4+: thêm sảnh cột phía trước, quốc huy vàng và 2 chảo radar
    if (lv >= 4) {
      hq.add(makeBox(3.8, 0.28, 1.7, trimMat, 0, 2.05, 3.0));
      hq.add(makeBox(3.5, 0.3, 1.9, wallPlain, 0, 0.15, 3.05));
      for (var c = -1.35; c <= 1.35; c += 0.9) {
        hq.add(makeCyl(0.1, 0.12, 1.8, 6, wallPlain, c, 1.1, 3.6));
      }
      var emblem = makeCyl(0.45, 0.45, 0.12, 12, emblemMat, 0, topY - 0.65, 2.38, false);
      emblem.rotation.x = Math.PI / 2;
      hq.add(emblem);

      addRadarDish(hq, -3.8, topY + 0.3, 0.4, 0.5);
      addRadarDish(hq, 3.8, topY + 0.3, -0.3, -0.6);
    }

    // Cấp 5: thêm tháp chỉ huy trung tâm tầng 5 có cửa sổ & cột thu phát cao
    if (lv >= 5) {
      var towerFacade = new THREE.MeshLambertMaterial({
        map: window.GameTextures.getBuildingFacade(3, 1, "#d6d0be")
      });
      var tower = new THREE.Mesh(
        new THREE.BoxGeometry(4.8, 2.0, 3.2),
        [towerFacade, towerFacade, roofMat, roofMat, towerFacade, towerFacade]
      );
      tower.position.set(0, topY + 1.2, -0.2);
      tower.castShadow = true;
      tower.receiveShadow = true;
      hq.add(tower);

      hq.add(makeBox(5.1, 0.28, 3.5, trimMat, 0, topY + 2.3, -0.2));
      hq.add(makeCyl(0.06, 0.15, 3.8, 6, darkMat, 0, topY + 4.2, -0.2));
      hq.add(makeBox(1.8, 0.08, 0.08, emblemMat, 0, topY + 5.1, -0.2, false));
    }

    hq.position.set(2.0, 0, -6.2);
    tagBuilding(hq, "hq");
    group.add(hq);
  }

  function addRadarDish(parent, x, y, z, rotY) {
    var dishGroup = new THREE.Group();
    dishGroup.add(makeCyl(0.18, 0.25, 0.7, 6, new THREE.MeshLambertMaterial({ color: 0x6f7370 }), 0, 0.35, 0));
    var dish = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.15, 0.28, 10),
      new THREE.MeshLambertMaterial({ color: 0xd8d5cb })
    );
    dish.position.set(0, 0.9, 0.15);
    dish.rotation.x = Math.PI / 3;
    dish.castShadow = true;
    dishGroup.add(dish);
    dishGroup.position.set(x, y, z);
    dishGroup.rotation.y = rotY;
    parent.add(dishGroup);
  }

  // 3. Cột cờ Việt Nam (từ Cấp 2 trở lên)
  function buildFlags(group, lv) {
    if (lv < 2) return;
    var stoneMat = new THREE.MeshLambertMaterial({ color: 0xb2aea1 });
    var poleMat = new THREE.MeshLambertMaterial({ color: 0xd9dce0 });
    var vnMat = new THREE.MeshLambertMaterial({
      map: window.GameTextures.getVietnamFlag(),
      side: THREE.DoubleSide
    });
    var unitMat = new THREE.MeshLambertMaterial({ color: 0xb52626, side: THREE.DoubleSide });

    group.add(makeBox(6.2, 0.3, 2.4, stoneMat, -0.5, 0.15, 9.6));
    addFlag(group, -0.5, 0.3, 9.6, 6.2, 1.9, 1.25, poleMat, vnMat);

    if (lv >= 4) {
      addFlag(group, -2.4, 0.3, 9.6, 4.8, 1.35, 0.9, poleMat, unitMat);
      addFlag(group, 1.4, 0.3, 9.6, 4.8, 1.35, 0.9, poleMat, unitMat);
      addFlag(group, -0.6, 0.05, -2.4, 4.4, 1.25, 0.85, poleMat, vnMat);
      addFlag(group, 4.6, 0.05, -2.4, 4.4, 1.25, 0.85, poleMat, vnMat);
    }
  }

  function addFlag(parent, x, y, z, poleH, fw, fh, poleMat, flagMat) {
    parent.add(makeCyl(0.05, 0.08, poleH, 6, poleMat, x, y + poleH / 2, z));
    var flag = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh), flagMat);
    flag.position.set(x + fw / 2 + 0.04, y + poleH - fh / 2 - 0.15, z);
    flag.castShadow = true;
    parent.add(flag);
    animatedFlags.push({ mesh: flag, phase: x * 0.7 + z * 0.3 });
  }

  // 4. Nhà phụ, khán đài duyệt binh (Cấp 4+) và xe quân sự (tăng mạnh ở Cấp 5)
  function buildStandAndVehicles(group, lv) {
    var wallMat = new THREE.MeshLambertMaterial({ color: 0xc2bcab });
    var roofMat = new THREE.MeshLambertMaterial({ color: 0x7a786e });

    if (lv >= 4) {
      // Nhà phụ 2 tầng bên trái
      var annexMat = new THREE.MeshLambertMaterial({
        map: window.GameTextures.getBuildingFacade(4, 2, "#c8c2b0")
      });
      var annex = new THREE.Mesh(
        new THREE.BoxGeometry(5.2, 2.7, 3.2),
        [annexMat, annexMat, roofMat, roofMat, annexMat, annexMat]
      );
      annex.position.set(-8.2, 1.35, -7.2);
      annex.castShadow = true;
      annex.receiveShadow = true;
      tagBuilding(annex, "hq");
      group.add(annex);

      // Khán đài duyệt binh
      var stand = new THREE.Group();
      stand.add(makeBox(2.2, 0.9, 5.4, wallMat, 0, 0.45, 0));
      stand.add(makeBox(1.4, 0.45, 4.8, new THREE.MeshLambertMaterial({ color: 0x8f332c }), -0.25, 1.05, 0));
      stand.add(makeBox(2.4, 0.18, 5.8, roofMat, 0, 2.45, 0));
      stand.add(makeBox(0.16, 1.6, 0.16, wallMat, 0.95, 1.65, -2.5));
      stand.add(makeBox(0.16, 1.6, 0.16, wallMat, 0.95, 1.65, 2.5));
      stand.position.set(-9.6, 0, 1.2);
      group.add(stand);

      // Bốt gác cổng phải
      group.add(makeBox(2.0, 2.1, 2.0, wallMat, 10.6, 1.05, 6.2));
      group.add(makeBox(2.4, 0.25, 2.4, roofMat, 10.6, 2.2, 6.2));
    }

    // Xe Jeep chỉ huy: Cấp 1-2 có 1 xe, Cấp 3-4 có 2 xe, Cấp 5 có 4 xe + 1 xe tải chỉ huy
    var jeepSpots = [[8.6, -2.2], [8.6, -0.2], [10.4, -4.4], [10.4, -6.4]];
    var jeepCount = lv <= 2 ? 1 : (lv <= 4 ? 2 : 4);
    for (var i = 0; i < jeepCount; i++) {
      addVehicle(group, jeepSpots[i][0], jeepSpots[i][1], Math.PI / 2, false);
    }
    if (lv >= 5) {
      addVehicle(group, -6.2, -3.2, 0, true);
    }
  }

  function addVehicle(parent, x, z, rotY, isTruck) {
    var v = new THREE.Group();
    var bodyMat = new THREE.MeshLambertMaterial({ color: 0x525c42 });
    var topMat = new THREE.MeshLambertMaterial({ color: 0x424a36 });
    var wheelMat = new THREE.MeshLambertMaterial({ color: 0x262826 });

    if (isTruck) {
      v.add(makeBox(1.6, 0.6, 3.6, bodyMat, 0, 0.5, 0));
      v.add(makeBox(1.5, 0.9, 1.1, topMat, 0, 1.2, 1.1));
      v.add(makeBox(1.55, 1.1, 2.2, bodyMat, 0, 1.3, -0.6));
    } else {
      v.add(makeBox(1.2, 0.45, 2.3, bodyMat, 0, 0.42, 0));
      v.add(makeBox(1.1, 0.48, 1.2, topMat, 0, 0.86, -0.2));
    }
    var wx = isTruck ? [-0.82, 0.82] : [-0.62, 0.62];
    var wz = isTruck ? [-1.15, 1.15] : [-0.72, 0.72];
    for (var i = 0; i < 2; i++) {
      for (var j = 0; j < 2; j++) {
        var w = makeCyl(0.24, 0.24, 0.2, 8, wheelMat, wx[i], 0.24, wz[j], false);
        w.rotation.z = Math.PI / 2;
        v.add(w);
      }
    }
    v.position.set(x, 0, z);
    v.rotation.y = rotY;
    parent.add(v);
  }

  // 5. Đội hình lính trên sân (tăng dần từ 6 lính ở Cấp 1 đến 80 lính ở Cấp 5, dùng InstancedMesh)
  function buildParadeSoldiers(group, lv) {
    var blocksByLv = {
      1: [{ cx: -0.5, cz: 1.5, rows: 2, cols: 3 }],
      2: [{ cx: -0.5, cz: 1.8, rows: 3, cols: 5 }],
      3: [{ cx: -2.6, cz: 1.5, rows: 3, cols: 4 }, { cx: 1.8, cz: 1.5, rows: 3, cols: 4 }],
      4: [{ cx: -3.2, cz: 0.2, rows: 3, cols: 5 }, { cx: 2.2, cz: 0.2, rows: 3, cols: 5 }, { cx: -0.5, cz: 4.6, rows: 3, cols: 5 }],
      5: [
        { cx: -3.4, cz: 0.0, rows: 4, cols: 5 }, { cx: 2.4, cz: 0.0, rows: 4, cols: 5 },
        { cx: -3.4, cz: 4.8, rows: 4, cols: 5 }, { cx: 2.4, cz: 4.8, rows: 4, cols: 5 }
      ]
    };
    var blocks = blocksByLv[lv] || blocksByLv[1];
    var coords = [];
    for (var b = 0; b < blocks.length; b++) {
      var bk = blocks[b];
      for (var r = 0; r < bk.rows; r++) {
        for (var c = 0; c < bk.cols; c++) {
          coords.push({
            x: bk.cx + (c - (bk.cols - 1) / 2) * 0.68,
            z: bk.cz + (r - (bk.rows - 1) / 2) * 0.72
          });
        }
      }
    }

    var count = coords.length;
    var dummy = new THREE.Object3D();
    var bodyInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.32, 0.56, 0.22), new THREE.MeshLambertMaterial({ color: 0x445738 }), count);
    var headInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), new THREE.MeshLambertMaterial({ color: 0xdcb48a }), count);
    var hatInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.18, 0.12, 6), new THREE.MeshLambertMaterial({ color: 0x36472c }), count);
    bodyInst.castShadow = true;

    for (var i = 0; i < count; i++) {
      var p = coords[i];
      dummy.position.set(p.x, 0.33, p.z);
      dummy.updateMatrix();
      bodyInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(p.x, 0.72, p.z);
      dummy.updateMatrix();
      headInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(p.x, 0.86, p.z);
      dummy.updateMatrix();
      hatInst.setMatrixAt(i, dummy.matrix);
    }
    bodyInst.instanceMatrix.needsUpdate = true;
    headInst.instanceMatrix.needsUpdate = true;
    hatInst.instanceMatrix.needsUpdate = true;

    group.add(bodyInst);
    group.add(headInst);
    group.add(hatInst);
  }

  function build(level) {
    animatedFlags = [];
    var lv = Math.max(1, Math.min(5, level || 1));
    var group = new THREE.Group();
    group.name = "zone_hq";

    buildCompound(group, lv);
    buildHQBuilding(group, lv);
    buildFlags(group, lv);
    buildStandAndVehicles(group, lv);
    buildParadeSoldiers(group, lv);
    return group;
  }

  function update(elapsedSec) {
    for (var i = 0; i < animatedFlags.length; i++) {
      var f = animatedFlags[i];
      f.mesh.rotation.y = Math.sin(elapsedSec * 3.2 + f.phase) * 0.14;
    }
  }

  return {
    build: build,
    update: update
  };
})();