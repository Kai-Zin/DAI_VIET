// Khu Trên Trái (-36, -36): Doanh trại đổi hình qua 5 cấp độ nâng cấp
// Gồm các tòa nhà 3 tầng mái ngói đỏ, sân tập, đường chạy, bãi vượt vật cản và đội lính huấn luyện
window.ZoneBarracks = (function () {
  var CENTER_X = -36;
  var CENTER_Z = -36;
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

  // Gắn nhãn để người chơi chạm vào bất kỳ tòa nhà hoặc sân nào trong khu đều mở bảng Doanh trại
  function tagBuilding(obj, id) {
    obj.userData.buildingId = id;
    obj.traverse(function (child) {
      child.userData.buildingId = id;
    });
  }

  // Dựng 1 tòa nhà doanh trại 3 tầng mái ngói đỏ (có bậc thềm, hành lang, mái dốc 2 chiều)
  function createBarracksBlock(width, depth, floors, rotY, hasPorch) {
    var block = new THREE.Group();
    var h = floors * 1.32;

    var facadeLong = new THREE.MeshLambertMaterial({
      map: window.GameTextures.getBuildingFacade(Math.max(4, Math.round(width * 0.75)), floors, "#d4ccb8")
    });
    var facadeShort = new THREE.MeshLambertMaterial({
      map: window.GameTextures.getBuildingFacade(2, floors, "#c6bea8")
    });
    var redRoofMat = new THREE.MeshLambertMaterial({
      map: window.GameTextures.getRedRoof()
    });
    var trimMat = new THREE.MeshLambertMaterial({ color: 0xa6a090 });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x3b3e3d });
    var pillarMat = new THREE.MeshLambertMaterial({ color: 0xd8d2c2 });

    // Nền móng bê tông
    block.add(makeBox(width + 0.6, 0.32, depth + 0.6, trimMat, 0, 0.16, 0));

    // Khối thân nhà 3 tầng có hàng cửa sổ
    var body = new THREE.Mesh(
      new THREE.BoxGeometry(width, h, depth),
      [facadeShort, facadeShort, trimMat, trimMat, facadeLong, facadeLong]
    );
    body.position.set(0, 0.32 + h / 2, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    block.add(body);

    // Mái ngói đỏ kiểu giật cấp / dốc hai mái gọn nhẹ cho GPU điện thoại
    var roofBaseY = 0.32 + h;
    block.add(makeBox(width + 0.8, 0.22, depth + 0.8, redRoofMat, 0, roofBaseY + 0.11, 0));

    var slopeDepth = depth * 0.54;
    var slopeTilt = 0.34;
    var slopeFront = makeBox(width + 0.65, 0.16, slopeDepth, redRoofMat, 0, roofBaseY + 0.56, depth * 0.24);
    slopeFront.rotation.x = slopeTilt;
    block.add(slopeFront);

    var slopeBack = makeBox(width + 0.65, 0.16, slopeDepth, redRoofMat, 0, roofBaseY + 0.56, -depth * 0.24);
    slopeBack.rotation.x = -slopeTilt;
    block.add(slopeBack);

    // Bờ nóc mái ngói
    block.add(makeBox(width + 0.72, 0.22, 0.28, redRoofMat, 0, roofBaseY + 0.94, 0));

    // Cửa chính tầng trệt
    block.add(makeBox(1.3, 1.15, 0.12, darkMat, 0, 0.9, depth / 2 + 0.04, false));

    // Mái hiên sảnh trước (cho tòa nhà chỉ huy / Cấp cao)
    if (hasPorch) {
      block.add(makeBox(2.8, 0.18, 1.25, trimMat, 0, 1.72, depth / 2 + 0.6));
      block.add(makeCyl(0.08, 0.09, 1.4, 6, pillarMat, -1.1, 1.0, depth / 2 + 1.05));
      block.add(makeCyl(0.08, 0.09, 1.4, 6, pillarMat, 1.1, 1.0, depth / 2 + 1.05));
    }

    block.rotation.y = rotY || 0;
    return block;
  }

  // 1. Nền khu đất, sân tập, đường chạy (Cấp 4+), bãi đỗ xe góc Đông Nam & hàng rào bao quanh
  function buildGroundAndYard(group, lv) {
    var dirtMat = new THREE.MeshLambertMaterial({ color: 0x827556 });
    var concMat = new THREE.MeshLambertMaterial({ map: window.GameTextures.getConcrete(6, 5) });
    var parkMat = new THREE.MeshLambertMaterial({ color: 0x8d8b80 });
    var trackMat = new THREE.MeshLambertMaterial({ color: 0x9c553d });
    var grassYardMat = new THREE.MeshLambertMaterial({ color: 0x5c7340 });

    // Nền sân chính bao trùm khu Doanh trại (24 x 24)
    var basePad = new THREE.Mesh(
      new THREE.PlaneGeometry(24.0, 24.0),
      lv === 1 ? dirtMat : concMat
    );
    basePad.rotation.x = -Math.PI / 2;
    basePad.position.set(0, 0.04, 0);
    basePad.receiveShadow = true;
    group.add(basePad);

    // Lối xe nối từ đường nhựa phía Đông (lx = +14.4, lz = +6.5) vào bãi đỗ góc Đông Nam
    var driveway = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 4.8), parkMat);
    driveway.rotation.x = -Math.PI / 2;
    driveway.position.set(11.8, 0.046, 6.5);
    driveway.receiveShadow = true;
    group.add(driveway);

    // Sân đỗ xe tải chở lính / xe cứu thương ở góc Đông Nam (chừa thoáng không đặt nhà)
    var parkBay = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 8.2), parkMat);
    parkBay.rotation.x = -Math.PI / 2;
    parkBay.position.set(7.6, 0.048, 7.2);
    parkBay.receiveShadow = true;
    group.add(parkBay);

    // Vạch kẻ 3 ô đỗ xe gọn gàng
    var lineMat = new THREE.MeshLambertMaterial({ color: 0xd9d6c8 });
    for (var s = 0; s < 4; s++) {
      var lz = 4.2 + s * 2.3;
      var line = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.14), lineMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(8.2, 0.054, lz);
      group.add(line);
    }

    // Sân tập thể lực & đội ngũ ở khu trung tâm (lx = 0.5, lz = 1.2)
    if (lv >= 4) {
      // Cấp 4+: đường chạy điền kinh đất nung viền quanh bãi cỏ tập luyện
      var trackOuter = new THREE.Mesh(new THREE.PlaneGeometry(11.2, 9.0), trackMat);
      trackOuter.rotation.x = -Math.PI / 2;
      trackOuter.position.set(0.2, 0.052, 0.8);
      trackOuter.receiveShadow = true;
      group.add(trackOuter);

      var innerGrass = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 6.4), grassYardMat);
      innerGrass.rotation.x = -Math.PI / 2;
      innerGrass.position.set(0.2, 0.056, 0.8);
      innerGrass.receiveShadow = true;
      group.add(innerGrass);
    } else {
      var drillPad = new THREE.Mesh(new THREE.PlaneGeometry(10.0, 8.0), lv === 1 ? grassYardMat : dirtMat);
      drillPad.rotation.x = -Math.PI / 2;
      drillPad.position.set(0.2, 0.052, 0.8);
      drillPad.receiveShadow = true;
      group.add(drillPad);
    }

    // Hàng rào trụ bê tông bao quanh khu Doanh trại (InstancedMesh, chừa cổng lối xe phía Đông)
    var posts = [];
    var half = 12.2;
    for (var p = -half; p <= half; p += 2.44) {
      posts.push({ x: -half, z: p });
      posts.push({ x: p, z: -half });
      posts.push({ x: p, z: half });
      // Chừa rộng cổng phía Đông quanh lz = +6.5 để xe và lính hành quân vào mượt
      if (Math.abs(p - 6.5) > 2.9) {
        posts.push({ x: half, z: p });
      }
    }

    var dummy = new THREE.Object3D();
    var postMat = new THREE.MeshLambertMaterial({ color: lv === 1 ? 0x736855 : 0xb0aca0 });
    var postInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.95, 0.3), postMat, posts.length);
    postInst.castShadow = true;
    for (var i = 0; i < posts.length; i++) {
      dummy.position.set(posts[i].x, 0.48, posts[i].z);
      dummy.updateMatrix();
      postInst.setMatrixAt(i, dummy.matrix);
    }
    postInst.instanceMatrix.needsUpdate = true;
    group.add(postInst);

    // Bốt gác cổng doanh trại (Cấp 2+)
    if (lv >= 2) {
      var wallMat = new THREE.MeshLambertMaterial({ color: 0xc9c3b2 });
      var roofMat = new THREE.MeshLambertMaterial({ map: window.GameTextures.getRedRoof() });
      group.add(makeBox(1.8, 2.0, 1.8, wallMat, 10.6, 1.0, 2.6));
      group.add(makeBox(2.2, 0.28, 2.2, roofMat, 10.6, 2.12, 2.6));
    }
  }

  // 2. Các tòa nhà doanh trại 3 tầng mái đỏ tăng dần từ 1 -> 5 tòa theo cấp
  function buildDormitories(group, lv) {
    // Tòa 1 (Cấp 1+): Tòa chính 3 tầng mái đỏ phía Tây Bắc
    var b1 = createBarracksBlock(9.4, 4.0, 3, 0, lv >= 3);
    b1.position.set(-5.2, 0, -8.4);
    group.add(b1);

    // Tòa 2 (Cấp 2+): Tòa 3 tầng mái đỏ phía Đông Bắc
    if (lv >= 2) {
      var b2 = createBarracksBlock(8.4, 3.8, 3, 0, false);
      b2.position.set(6.2, 0, -8.4);
      group.add(b2);
    }

    // Tòa 3 (Cấp 3+): Tòa 3 tầng mái đỏ chạy dọc phía Tây
    if (lv >= 3) {
      var b3 = createBarracksBlock(8.2, 3.6, 3, Math.PI / 2, false);
      b3.position.set(-8.8, 0, 0.6);
      group.add(b3);
    }

    // Tòa 4 (Cấp 4+): Tòa nhà ăn / hội trường 2 tầng mái đỏ phía Tây Nam
    if (lv >= 4) {
      var b4 = createBarracksBlock(8.8, 3.8, 2, 0, true);
      b4.position.set(-4.6, 0, 8.8);
      group.add(b4);
    }

    // Tòa 5 (Cấp 5): Tòa nhà huấn luyện & chỉ huy doanh trại phía Đông (trên bãi xe) + cột ăng-ten
    if (lv >= 5) {
      var b5 = createBarracksBlock(5.8, 3.4, 3, Math.PI / 2, true);
      b5.position.set(8.6, 0, -1.6);
      group.add(b5);

      var darkMat = new THREE.MeshLambertMaterial({ color: 0x3b3e3d });
      group.add(makeCyl(0.05, 0.1, 3.0, 6, darkMat, -5.2, 6.6, -8.4));
      group.add(makeBox(1.3, 0.08, 0.08, darkMat, -5.2, 7.6, -8.4, false));
    }
  }

  // 3. Bãi vượt vật cản, cột cờ đơn vị, khẩu hiệu, cây xanh & đèn sân
  function buildTrainingProps(group, lv) {
    var woodMat = new THREE.MeshLambertMaterial({ color: 0x7c5a38 });
    var metalMat = new THREE.MeshLambertMaterial({ color: 0x4b514e });
    var poleMat = new THREE.MeshLambertMaterial({ color: 0xd8dce0 });
    var flagMat = new THREE.MeshLambertMaterial({
      map: window.GameTextures.getVietnamFlag(),
      side: THREE.DoubleSide
    });
    var redBoardMat = new THREE.MeshLambertMaterial({ color: 0xa82522 });
    var yellowMat = new THREE.MeshLambertMaterial({ color: 0xe6be3c });

    // Cột cờ tại đầu sân tập (Cấp 2+)
    if (lv >= 2) {
      group.add(makeBox(1.5, 0.25, 1.5, new THREE.MeshLambertMaterial({ color: 0xb0aca0 }), 0.2, 0.12, -4.6));
      group.add(makeCyl(0.05, 0.07, 4.8, 6, poleMat, 0.2, 2.55, -4.6));
      var flag = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.0), flagMat);
      flag.position.set(1.0, 4.35, -4.6);
      flag.castShadow = true;
      group.add(flag);
      animatedFlags.push({ mesh: flag, phase: 1.4 });
    }

    // Bãi vượt vật cản: tường gỗ, xà đơn, cọc nhảy (Cấp 3+)
    if (lv >= 3) {
      // Tường gỗ leo vượt
      group.add(makeBox(2.2, 1.35, 0.22, woodMat, -2.6, 0.68, 3.2));
      // Giàn xà đơn thể lực
      group.add(makeCyl(0.06, 0.06, 1.9, 6, metalMat, 2.0, 0.95, 3.2));
      group.add(makeCyl(0.06, 0.06, 1.9, 6, metalMat, 3.8, 0.95, 3.2));
      group.add(makeBox(1.9, 0.08, 0.08, metalMat, 2.9, 1.85, 3.2, false));
      // Hàng rào nhảy thấp (3 thanh)
      for (var h = 0; h < 3; h++) {
        group.add(makeBox(1.6, 0.12, 0.14, woodMat, -2.6 + h * 1.4, 0.45, -1.6));
        group.add(makeBox(0.12, 0.48, 0.12, metalMat, -3.3 + h * 1.4, 0.24, -1.6));
        group.add(makeBox(0.12, 0.48, 0.12, metalMat, -1.9 + h * 1.4, 0.24, -1.6));
      }
    }

    // Bảng khẩu hiệu quân đội & đèn pha sân tập (Cấp 4+)
    if (lv >= 4) {
      group.add(makeBox(3.4, 1.15, 0.18, redBoardMat, 0.2, 1.35, 5.8));
      group.add(makeBox(2.6, 0.18, 0.22, yellowMat, 0.2, 1.4, 5.8, false));
      group.add(makeCyl(0.07, 0.07, 1.2, 6, metalMat, -1.1, 0.6, 5.8));
      group.add(makeCyl(0.07, 0.07, 1.2, 6, metalMat, 1.5, 0.6, 5.8));

      var lampMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
      var lampCoords = [[-5.6, -4.4], [5.8, -4.4], [-5.6, 5.6], [5.8, 5.6]];
      for (var k = 0; k < lampCoords.length; k++) {
        var lx = lampCoords[k][0], lz = lampCoords[k][1];
        group.add(makeCyl(0.06, 0.1, 3.3, 6, metalMat, lx, 1.65, lz));
        group.add(makeBox(0.48, 0.14, 0.22, metalMat, lx, 3.32, lz, false));
        group.add(makeBox(0.4, 0.14, 0.22, lampMat, lx, 3.22, lz, false));
      }
    }

    // Cây xanh bóng mát quanh doanh trại (Cấp 5)
    if (lv >= 5) {
      var trunkMat = new THREE.MeshLambertMaterial({ color: 0x5c4734 });
      var crownMat = new THREE.MeshLambertMaterial({ color: 0x476433 });
      var trees = [[-10.8, -10.8], [10.8, -10.8], [-10.8, 10.6], [1.6, 10.6], [10.8, -5.6]];
      for (var t = 0; t < trees.length; t++) {
        var tx = trees[t][0], tz = trees[t][1];
        group.add(makeCyl(0.14, 0.2, 1.2, 6, trunkMat, tx, 0.6, tz));
        group.add(makeCyl(0.12, 0.95, 1.6, 7, crownMat, tx, 1.75, tz));
      }
    }
  }

  // 4. Đội lính đang tập luyện trên sân (tăng số lượng theo cấp, dùng InstancedMesh nhẹ GPU)
  function buildTrainingSoldiers(group, lv) {
    var formations = {
      1: [{ cx: 0.2, cz: 0.6, rows: 2, cols: 4 }],
      2: [{ cx: 0.2, cz: 0.6, rows: 3, cols: 5 }],
      3: [{ cx: -1.4, cz: 0.8, rows: 3, cols: 4 }, { cx: 2.2, cz: 0.8, rows: 3, cols: 4 }],
      4: [{ cx: -1.6, cz: 0.5, rows: 3, cols: 5 }, { cx: 2.2, cz: 0.5, rows: 3, cols: 5 }],
      5: [
        { cx: -1.8, cz: -0.2, rows: 4, cols: 5 },
        { cx: 2.2, cz: -0.2, rows: 4, cols: 5 },
        { cx: 0.2, cz: 2.4, rows: 2, cols: 6 }
      ]
    };
    var blocks = formations[lv] || formations[1];
    var coords = [];
    for (var b = 0; b < blocks.length; b++) {
      var bk = blocks[b];
      for (var r = 0; r < bk.rows; r++) {
        for (var c = 0; c < bk.cols; c++) {
          coords.push({
            x: bk.cx + (c - (bk.cols - 1) / 2) * 0.62,
            z: bk.cz + (r - (bk.rows - 1) / 2) * 0.66
          });
        }
      }
    }

    var count = coords.length;
    var dummy = new THREE.Object3D();
    var bodyInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.3, 0.54, 0.2),
      new THREE.MeshLambertMaterial({ color: 0x435737 }),
      count
    );
    var headInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.2, 0.2, 0.2),
      new THREE.MeshLambertMaterial({ color: 0xdcb48a }),
      count
    );
    var hatInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.13, 0.17, 0.11, 6),
      new THREE.MeshLambertMaterial({ color: 0x33442a }),
      count
    );
    bodyInst.castShadow = true;

    for (var i = 0; i < count; i++) {
      var p = coords[i];
      dummy.position.set(p.x, 0.31, p.z);
      dummy.updateMatrix();
      bodyInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, 0.68, p.z);
      dummy.updateMatrix();
      headInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, 0.82, p.z);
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
    group.name = "zone_barracks";
    group.position.set(CENTER_X, 0, CENTER_Z);

    buildGroundAndYard(group, lv);
    buildDormitories(group, lv);
    buildTrainingProps(group, lv);
    buildTrainingSoldiers(group, lv);

    tagBuilding(group, "barracks");
    return group;
  }

  function update(elapsedSec) {
    for (var i = 0; i < animatedFlags.length; i++) {
      var f = animatedFlags[i];
      f.mesh.rotation.y = Math.sin(elapsedSec * 3.4 + f.phase) * 0.15;
    }
  }

  return {
    CENTER_X: CENTER_X,
    CENTER_Z: CENTER_Z,
    build: build,
    update: update
  };
})();