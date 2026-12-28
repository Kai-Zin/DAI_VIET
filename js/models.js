// Dựng mô hình 3D tối giản (Low-poly) nhẹ cho điện thoại tầm trung
window.GameModels = (function () {
  // Hàm tạo khối hộp nhanh dùng MeshLambertMaterial (nhẹ, có bóng đổ)
  function makeBox(w, h, d, color, x, y, z) {
    var geo = new THREE.BoxGeometry(w, h, d);
    var mat = new THREE.MeshLambertMaterial({ color: color });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x || 0, y || 0, z || 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  // Hàm tạo khối trụ nhanh
  function makeCyl(rt, rb, h, color, x, y, z) {
    var geo = new THREE.CylinderGeometry(rt, rb, h, 8);
    var mat = new THREE.MeshLambertMaterial({ color: color });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x || 0, y || 0, z || 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  // Gắn mã công trình cho toàn bộ khối con để chạm vào đâu cũng nhận
  function tagBuilding(group, buildingId) {
    group.userData.buildingId = buildingId;
    group.traverse(function (child) {
      child.userData.buildingId = buildingId;
    });
  }

  // 1. Sở chỉ huy (cấp 1 đến 5: lên cấp càng to và nhiều chi tiết)
  function createHQ(level) {
    var lv = Math.max(1, Math.min(5, level || 1));
    var group = new THREE.Group();

    // Nền bê tông
    var baseSize = 7 + lv * 0.6;
    group.add(makeBox(baseSize, 0.4, baseSize, 0x8d99ae, 0, 0.2, 0));

    // Khối nhà chính
    var mainH = 2.6 + lv * 0.55;
    group.add(makeBox(5.2, mainH, 4.4, 0x52796f, 0, 0.4 + mainH / 2, 0));

    // Mái nhà & viền
    group.add(makeBox(5.6, 0.35, 4.8, 0x354f52, 0, 0.4 + mainH + 0.15, 0));

    // Cửa chính
    group.add(makeBox(1.4, 1.5, 0.2, 0x2b2d42, 0, 1.15, 2.22));

    // Cột cờ đỏ sao vàng phía trước
    group.add(makeCyl(0.08, 0.1, 5.2, 0xe2e8f0, 2.4, 2.6, 2.4));
    group.add(makeBox(1.4, 0.85, 0.08, 0xd90429, 3.1, 4.7, 2.4));
    group.add(makeBox(0.32, 0.32, 0.1, 0xffd166, 3.1, 4.7, 2.4));

    // Cấp 2+: thêm 2 cánh nhà hai bên
    if (lv >= 2) {
      group.add(makeBox(1.8, 2.0, 3.2, 0x6b8f71, -3.4, 1.4, 0));
      group.add(makeBox(1.8, 2.0, 3.2, 0x6b8f71, 3.4, 1.4, 0));
    }

    // Cấp 3+: thêm trạm ra-đa trên mái
    if (lv >= 3) {
      group.add(makeCyl(0.25, 0.35, 1.4, 0xcbd5e1, -1.2, 0.4 + mainH + 1.0, -0.5));
      group.add(makeBox(1.5, 0.7, 0.25, 0xf8fafc, -1.2, 0.4 + mainH + 1.8, -0.5));
    }

    // Cấp 4+: thêm tháp chỉ huy tầng trên
    if (lv >= 4) {
      group.add(makeBox(2.8, 1.4, 2.4, 0x3d5a80, 0.8, 0.4 + mainH + 1.0, 0));
      group.add(makeBox(3.0, 0.25, 2.6, 0x293241, 0.8, 0.4 + mainH + 1.8, 0));
    }

    // Cấp 5: thêm ăng-ten vệ tinh và chòi gác góc
    if (lv >= 5) {
      group.add(makeCyl(0.06, 0.12, 2.4, 0xffd166, 0.8, 0.4 + mainH + 3.0, 0));
      group.add(makeBox(1.2, 2.6, 1.2, 0x4a5759, -3.8, 1.5, 3.2));
      group.add(makeBox(1.2, 2.6, 1.2, 0x4a5759, 3.8, 1.5, -3.2));
    }

    tagBuilding(group, "hq");
    return group;
  }

  // 2. Doanh trại (cấp 1 đến 5)
  function createBarracks(level) {
    var lv = Math.max(1, Math.min(5, level || 1));
    var group = new THREE.Group();

    // Sân thao trường
    var yardSize = 7.5 + lv * 0.5;
    group.add(makeBox(yardSize, 0.25, yardSize, 0x9c8974, 0, 0.12, 0));

    // Nhà lính chính
    var houseH = 2.0 + lv * 0.35;
    group.add(makeBox(4.8, houseH, 2.8, 0x606c38, 0, 0.25 + houseH / 2, -1.4));
    group.add(makeBox(5.1, 0.3, 3.1, 0x3a4a23, 0, 0.25 + houseH + 0.15, -1.4));

    // Bãi tập nhỏ phía trước
    group.add(makeBox(3.6, 0.08, 2.2, 0xb09e80, 0, 0.28, 1.8));

    // Cấp 2+: thêm nhà lính phụ
    if (lv >= 2) {
      group.add(makeBox(2.2, 1.8, 2.4, 0x718355, -3.0, 1.15, 1.2));
    }

    // Cấp 3+: thêm chòi gác
    if (lv >= 3) {
      group.add(makeBox(1.1, 3.4, 1.1, 0x582f0e, 3.1, 1.8, 2.2));
      group.add(makeBox(1.5, 0.3, 1.5, 0x386641, 3.1, 3.6, 2.2));
    }

    // Cấp 4+: thêm nhà kho vũ khí
    if (lv >= 4) {
      group.add(makeBox(2.4, 2.1, 2.2, 0x495057, 3.0, 1.3, -1.5));
    }

    // Cấp 5: thêm tầng 2 cho nhà lính chính
    if (lv >= 5) {
      group.add(makeBox(3.6, 1.3, 2.2, 0x4f772d, 0, 0.25 + houseH + 0.9, -1.4));
      group.add(makeBox(3.9, 0.25, 2.5, 0x31572c, 0, 0.25 + houseH + 1.65, -1.4));
    }

    tagBuilding(group, "barracks");
    return group;
  }

  // 3. Mô hình Bộ binh đơn giản (dùng cho lính đi tuần ở Quân khu và chiến đấu)
  function createInfantry(isEnemy) {
    var group = new THREE.Group();
    var bodyColor = isEnemy ? 0xb91c1c : 0x2d6a4f;
    var helmetColor = isEnemy ? 0x7f1d1d : 0x1b4332;

    // Thân
    group.add(makeBox(0.55, 0.85, 0.4, bodyColor, 0, 0.55, 0));
    // Đầu & mũ cối
    group.add(makeBox(0.42, 0.42, 0.42, 0xf1c27d, 0, 1.15, 0));
    group.add(makeCyl(0.28, 0.34, 0.2, helmetColor, 0, 1.4, 0));
    // Súng
    group.add(makeBox(0.12, 0.14, 0.8, 0x2b2d42, 0.32, 0.65, 0.25));

    return group;
  }

  // 4. Cây xanh trang trí doanh trại
  function createTree(x, z, scale) {
    var s = scale || 1;
    var group = new THREE.Group();
    group.add(makeCyl(0.2 * s, 0.28 * s, 1.4 * s, 0x6f4e37, 0, 0.7 * s, 0));
    group.add(makeCyl(0.1 * s, 1.2 * s, 2.2 * s, 0x2d6a4f, 0, 2.1 * s, 0));
    group.position.set(x, 0, z);
    return group;
  }

  // Tạo vài cụm cây và cổng gác quanh Quân khu cho sinh động
  function createBaseDecorations() {
    var group = new THREE.Group();
    var treeSpots = [
      [-18, -14, 1.1], [-16, -17, 0.9], [16, -15, 1.2], [19, -12, 0.95],
      [-20, 16, 1.0], [18, 16, 1.15], [14, 18, 0.85], [-10, -18, 1.0]
    ];
    for (var i = 0; i < treeSpots.length; i++) {
      var t = treeSpots[i];
      group.add(createTree(t[0], t[1], t[2]));
    }

    // Cổng gác phía Nam con đường chính
    group.add(makeBox(0.8, 2.6, 0.8, 0x6c757d, -2.5, 1.3, 18));
    group.add(makeBox(0.8, 2.6, 0.8, 0x6c757d, 2.5, 1.3, 18));
    group.add(makeBox(6.2, 0.5, 1.0, 0xb91c1c, 0, 2.8, 18));

    return group;
  }

  return {
    createHQ: createHQ,
    createBarracks: createBarracks,
    createInfantry: createInfantry,
    createBaseDecorations: createBaseDecorations
  };
})();