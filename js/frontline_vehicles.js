// Hệ thống Phương tiện chi tiết - Chế độ "Mặt Trận" (Bước 3 - v1.0.24)
// - Xe tăng (dài ~7m x 1.2): xích từng mắt, bánh quay, tháp xoay, nòng giật, ăng-ten rung, chớp nòng
// - Xe tải tiếp tế: cabin, thùng bạt vải canvas, thùng hàng bên trong, bánh quay & đánh lái bánh trước
// - Chung: bóng tiếp đất, nghiêng theo dốc địa hình, nhún thân xe khi phanh, trạng thái hỏng (cháy + xác đen)
window.FrontlineVehicles = (function () {
  var mats = null;

  function makeCanvasTarpTex() {
    var c = document.createElement("canvas");
    c.width = 128; c.height = 128;
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#5c6244";
    ctx.fillRect(0, 0, 128, 128);
    // Nếp gấp vải bạt
    for (var x = 0; x < 128; x += 24) {
      ctx.fillStyle = "rgba(30,34,22,0.22)";
      ctx.fillRect(x, 0, 6, 128);
      ctx.fillStyle = "rgba(145,152,118,0.14)";
      ctx.fillRect(x + 6, 0, 5, 128);
    }
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  function getMats() {
    if (mats) return mats;
    mats = {
      oliveHull: new THREE.MeshStandardMaterial({ color: 0x475639, roughness: 0.82, metalness: 0.14 }),
      oliveDark: new THREE.MeshStandardMaterial({ color: 0x333f29, roughness: 0.88, metalness: 0.12 }),
      tarp: new THREE.MeshStandardMaterial({ map: makeCanvasTarpTex(), roughness: 0.94, metalness: 0.02 }),
      steel: new THREE.MeshStandardMaterial({ color: 0x2c3136, roughness: 0.62, metalness: 0.45 }),
      rubber: new THREE.MeshStandardMaterial({ color: 0x1d1f21, roughness: 0.95, metalness: 0.02 }),
      trackLink: new THREE.MeshStandardMaterial({ color: 0x262829, roughness: 0.82, metalness: 0.35 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x2a3f4d, roughness: 0.2, metalness: 0.55 }),
      woodCrate: new THREE.MeshStandardMaterial({ color: 0x7b5d3b, roughness: 0.9 }),
      charred: new THREE.MeshStandardMaterial({ color: 0x1c1b1a, roughness: 0.96, metalness: 0.1 }),
      muzzleFlash: new THREE.MeshBasicMaterial({ color: 0xffd166 }),
      fireCore: new THREE.MeshBasicMaterial({ color: 0xff6b1a }),
      shadow: new THREE.MeshBasicMaterial({ color: 0x090b0c, transparent: true, opacity: 0.38, depthWrite: false })
    };
    return mats;
  }

  function box(w, h, d, mat, x, y, z) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  function cyl(rt, rb, h, seg, mat, x, y, z) {
    var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 10), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true;
    return m;
  }

  // ===================== 1. XE TĂNG (dài 7m chuẩn, phóng 1.2x) =====================
  function createTank(opts) {
    var o = opts || {};
    var M = getMats();
    var root = new THREE.Group();
    root.position.set(o.x || 0, o.y || 0, o.z || 0);
    root.rotation.y = o.rotY || 0;

    // Bóng tiếp đất
    var shadow = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 8.8), M.shadow);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.05;
    root.add(shadow);

    // Nhóm thân xe có thể nghiêng dốc & nhún khi phanh (chassis)
    var chassis = new THREE.Group();
    chassis.scale.set(1.2, 1.2, 1.2);
    root.add(chassis);

    // Thân xe tăng dài 5.8m (x1.2 = ~7m), giáp trước vát
    chassis.add(box(2.5, 0.85, 5.4, M.oliveHull, 0, 0.85, 0));
    var glacis = box(2.45, 0.45, 1.2, M.oliveDark, 0, 0.82, 2.85);
    glacis.rotation.x = 0.48;
    chassis.add(glacis);
    // Tấm chắn bùn 2 bên
    chassis.add(box(0.58, 0.14, 5.8, M.oliveDark, -1.42, 0.96, 0));
    chassis.add(box(0.58, 0.14, 5.8, M.oliveDark, 1.42, 0.96, 0));

    // 12 bánh tỳ 2 bên (6 trái, 6 phải)
    var wheels = [];
    for (var wz = -2.25; wz <= 2.25; wz += 0.9) {
      var wl = cyl(0.36, 0.36, 0.48, 12, M.rubber, -1.42, 0.40, wz);
      wl.rotation.z = Math.PI / 2;
      var wlHub = cyl(0.18, 0.18, 0.52, 8, M.steel, -1.42, 0.40, wz);
      wlHub.rotation.z = Math.PI / 2;
      chassis.add(wl); chassis.add(wlHub);
      wheels.push(wl, wlHub);

      var wr = cyl(0.36, 0.36, 0.48, 12, M.rubber, 1.42, 0.40, wz);
      wr.rotation.z = Math.PI / 2;
      var wrHub = cyl(0.18, 0.18, 0.52, 8, M.steel, 1.42, 0.40, wz);
      wrHub.rotation.z = Math.PI / 2;
      chassis.add(wr); chassis.add(wrHub);
      wheels.push(wr, wrHub);
    }

    // Xích từng mắt chạy quanh 2 bên bánh (mỗi bên 24 mắt xích rời)
    var trackLinks = [];
    var linkCount = 24;
    var sideX = [-1.42, 1.42];
    for (var s = 0; s < 2; s++) {
      for (var li = 0; li < linkCount; li++) {
        var link = box(0.52, 0.08, 0.36, M.trackLink, sideX[s], 0.06, 0);
        chassis.add(link);
        trackLinks.push({ mesh: link, side: s, idx: li });
      }
    }

    // Tháp pháo xoay
    var turret = new THREE.Group();
    turret.position.set(0, 1.52, -0.15);
    turret.add(box(1.95, 0.68, 2.35, M.oliveDark, 0, 0, 0));
    turret.add(cyl(0.35, 0.38, 0.22, 10, M.oliveHull, -0.42, 0.42, -0.25)); // nắp chỉ huy

    // Nòng pháo giật + loa che lửa + chớp nòng
    var barrelGroup = new THREE.Group();
    barrelGroup.position.set(0, 0.05, 1.15);
    var barrel = cyl(0.10, 0.13, 3.6, 10, M.steel, 0, 0, 1.8);
    barrel.rotation.x = Math.PI / 2;
    barrelGroup.add(barrel);
    barrelGroup.add(box(0.28, 0.24, 0.38, M.steel, 0, 0, 3.55));
    var flash = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), M.muzzleFlash);
    flash.position.set(0, 0, 4.1);
    flash.visible = false;
    barrelGroup.add(flash);
    turret.add(barrelGroup);

    // Ăng-ten rung trên tháp pháo
    var antenna = new THREE.Group();
    antenna.position.set(0.68, 0.34, -0.85);
    antenna.add(cyl(0.015, 0.025, 2.1, 6, M.steel, 0, 1.05, 0));
    turret.add(antenna);
    chassis.add(turret);

    // Lửa & đèn khi bị hỏng cháy
    var fireMesh = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.4, 7), M.fireCore);
    fireMesh.position.set(0, 1.9, -0.4);
    fireMesh.visible = false;
    chassis.add(fireMesh);
    var fireLight = new THREE.PointLight(0xff7722, 0, 14);
    fireLight.position.set(0, 2.8, -0.4);
    chassis.add(fireLight);

    return {
      kind: "tank",
      root: root,
      chassis: chassis,
      turret: turret,
      barrelGroup: barrelGroup,
      flash: flash,
      antenna: antenna,
      wheels: wheels,
      trackLinks: trackLinks,
      fireMesh: fireMesh,
      fireLight: fireLight,
      trackPhase: 0,
      recoil: 0,
      brakePitch: 0,
      speed: 0,
      destroyed: false
    };
  }

  // Cập nhật vị trí từng mắt xích chạy vòng quanh bánh tỳ
  function updateTankTracks(v, dt) {
    v.trackPhase = (v.trackPhase + v.speed * dt * 0.45) % 1;
    if (v.trackPhase < 0) v.trackPhase += 1;
    var sideX = [-1.42, 1.42];
    var total = 24;
    for (var i = 0; i < v.trackLinks.length; i++) {
      var tl = v.trackLinks[i];
      var u = (tl.idx / total + v.trackPhase) % 1;
      var z = 0, y = 0.06, rx = 0;
      if (u < 0.42) {
        // Đoạn dưới tiếp đất
        var k = u / 0.42;
        z = -2.45 + k * 4.9;
        y = 0.06;
        rx = 0;
      } else if (u < 0.50) {
        // Vòng cung bánh trước
        var a1 = ((u - 0.42) / 0.08) * Math.PI;
        z = 2.45 + Math.sin(a1) * 0.40;
        y = 0.46 - Math.cos(a1) * 0.40;
        rx = a1;
      } else if (u < 0.92) {
        // Đoạn trên chạy ngược về sau
        var k2 = (u - 0.50) / 0.42;
        z = 2.45 - k2 * 4.9;
        y = 0.86;
        rx = 0;
      } else {
        // Vòng cung bánh sau
        var a2 = ((u - 0.92) / 0.08) * Math.PI;
        z = -2.45 - Math.sin(a2) * 0.40;
        y = 0.46 + Math.cos(a2) * 0.40;
        rx = -a2;
      }
      tl.mesh.position.set(sideX[tl.side], y, z);
      tl.mesh.rotation.x = rx;
    }
  }

  // ===================== 2. XE TẢI TIẾP TẾ (thùng bạt, bánh lái, thùng hàng) =====================
  function createTruck(opts) {
    var o = opts || {};
    var M = getMats();
    var root = new THREE.Group();
    root.position.set(o.x || 0, o.y || 0, o.z || 0);
    root.rotation.y = o.rotY || 0;

    var shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 7.6), M.shadow);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.05;
    root.add(shadow);

    var chassis = new THREE.Group();
    chassis.scale.set(1.2, 1.2, 1.2);
    root.add(chassis);

    // Khung gầm thép
    chassis.add(box(1.85, 0.28, 5.4, M.steel, 0, 0.62, 0));
    // Cabin trước + kính lái + nắp ca-pô
    chassis.add(box(1.95, 1.25, 1.55, M.oliveHull, 0, 1.38, 1.55));
    chassis.add(box(1.75, 0.52, 0.12, M.glass, 0, 1.55, 2.34));
    chassis.add(box(1.65, 0.65, 0.95, M.oliveDark, 0, 1.08, 2.65)); // nắp ca-pô

    // Thùng xe gỗ/sắt + 3 thùng hàng tiếp tế bên trong + mui vải bạt cong
    chassis.add(box(2.05, 0.65, 3.35, M.oliveDark, 0, 1.08, -0.95));
    chassis.add(box(0.75, 0.62, 0.85, M.woodCrate, -0.45, 1.32, -1.6));
    chassis.add(box(0.75, 0.62, 0.85, M.woodCrate, 0.45, 1.32, -1.5));
    chassis.add(box(0.85, 0.55, 0.85, M.woodCrate, 0.0, 1.30, -0.4));
    // Mui vải bạt hở đuôi để nhìn thấy thùng hàng
    var tarpTop = cyl(1.04, 1.04, 3.25, 10, M.tarp, 0, 1.95, -0.95);
    tarpTop.rotation.x = Math.PI / 2;
    tarpTop.scale.set(1.0, 1.0, 0.65);
    chassis.add(tarpTop);

    // 2 bánh trước (có trục xoay đánh lái frontSteerPivots) + 4 bánh sau
    var wheels = [];
    var frontPivots = [];
    var fX = [-1.05, 1.05];
    for (var fi = 0; fi < 2; fi++) {
      var piv = new THREE.Group();
      piv.position.set(fX[fi], 0.46, 2.05);
      var fw = cyl(0.46, 0.46, 0.34, 12, M.rubber, 0, 0, 0);
      fw.rotation.z = Math.PI / 2;
      var fh = cyl(0.22, 0.22, 0.38, 8, M.steel, 0, 0, 0);
      fh.rotation.z = Math.PI / 2;
      piv.add(fw); piv.add(fh);
      chassis.add(piv);
      frontPivots.push(piv);
      wheels.push(fw, fh);
    }
    var rZ = [-0.65, -1.85];
    for (var rz = 0; rz < rZ.length; rz++) {
      for (var rx = 0; rx < 2; rx++) {
        var rw = cyl(0.46, 0.46, 0.38, 12, M.rubber, fX[rx], 0.46, rZ[rz]);
        rw.rotation.z = Math.PI / 2;
        var rh = cyl(0.22, 0.22, 0.42, 8, M.steel, fX[rx], 0.46, rZ[rz]);
        rh.rotation.z = Math.PI / 2;
        chassis.add(rw); chassis.add(rh);
        wheels.push(rw, rh);
      }
    }

    var fireMesh = new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.2, 7), M.fireCore);
    fireMesh.position.set(0, 1.85, 1.8);
    fireMesh.visible = false;
    chassis.add(fireMesh);
    var fireLight = new THREE.PointLight(0xff7722, 0, 14);
    fireLight.position.set(0, 2.6, 1.8);
    chassis.add(fireLight);

    return {
      kind: "truck",
      root: root,
      chassis: chassis,
      wheels: wheels,
      frontPivots: frontPivots,
      fireMesh: fireMesh,
      fireLight: fireLight,
      steerAngle: 0,
      brakePitch: 0,
      speed: 0,
      destroyed: false
    };
  }

  function triggerFire(v) {
    if (!v || v.kind !== "tank" || v.destroyed) return;
    v.recoil = 0.55;
    v.brakePitch = -0.055; // giật thân nhẹ khi bắn
    if (v.flash) v.flash.visible = true;
  }

  function triggerBrake(v) {
    if (!v || v.destroyed) return;
    v.brakePitch = 0.085; // chúi mũi nhún xuống khi phanh gấp
  }

  function setDestroyed(v, isDead) {
    if (!v) return;
    v.destroyed = Boolean(isDead);
    var M = getMats();
    v.chassis.traverse(function (child) {
      if (child.isMesh && child !== v.fireMesh && child !== v.flash) {
        if (!child.userData.origMat) child.userData.origMat = child.material;
        child.material = v.destroyed ? M.charred : child.userData.origMat;
      }
    });
    if (v.fireMesh) v.fireMesh.visible = v.destroyed;
    if (v.fireLight) v.fireLight.intensity = v.destroyed ? 2.2 : 0;
  }

  function updateVehicle(v, dt, elapsedSec, slopePitch) {
    if (!v) return;
    if (v.destroyed) {
      if (v.fireMesh) v.fireMesh.scale.set(1, 0.85 + Math.sin(elapsedSec * 16) * 0.25, 1);
      if (v.fireLight) v.fireLight.intensity = 1.8 + Math.sin(elapsedSec * 14) * 0.5;
      return;
    }

    // Quay bánh xe theo vận tốc
    if (v.wheels && Math.abs(v.speed) > 0.01) {
      for (var w = 0; w < v.wheels.length; w++) {
        v.wheels[w].rotation.x += v.speed * dt * 2.1;
      }
    }

    // Hồi nhún phanh & nghiêng theo dốc địa hình
    v.brakePitch *= Math.max(0, 1 - dt * 5.5);
    v.chassis.rotation.x = (slopePitch || 0) + v.brakePitch;

    if (v.kind === "tank") {
      updateTankTracks(v, dt);
      // Xoay tháp pháo quét mục tiêu nhẹ
      v.turret.rotation.y = Math.sin(elapsedSec * 0.6) * 0.45;
      // Nòng giật hồi về vị trí cũ
      if (v.recoil > 0) {
        v.recoil = Math.max(0, v.recoil - dt * 1.8);
        v.barrelGroup.position.z = 1.15 - v.recoil;
        if (v.flash && v.recoil < 0.42) v.flash.visible = false;
      }
      // Ăng-ten rung theo tốc độ & độ nhún
      var vib = (Math.abs(v.speed) > 0.1 ? 0.14 : 0.03) + Math.abs(v.brakePitch) * 2.2;
      v.antenna.rotation.x = Math.sin(elapsedSec * 14) * vib;
      v.antenna.rotation.z = Math.cos(elapsedSec * 11) * vib * 0.7;
    } else if (v.kind === "truck" && v.frontPivots) {
      // Đánh lái 2 bánh trước
      for (var f = 0; f < v.frontPivots.length; f++) {
        v.frontPivots[f].rotation.y = v.steerAngle || 0;
      }
    }
  }


  // ===================== 3. PHÁO MẶT ĐẤT (càng chống, khiên, pháo thủ thao tác) =====================
  function createHowitzer(opts) {
    var o = opts || {};
    var M = getMats();
    var root = new THREE.Group();
    root.position.set(o.x || 0, o.y || 0, o.z || 0);
    root.rotation.y = o.rotY || 0;

    var shadow = new THREE.Mesh(new THREE.CircleGeometry(2.4, 16), M.shadow);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.05;
    root.add(shadow);

    var chassis = new THREE.Group();
    chassis.scale.set(1.2, 1.2, 1.2);
    root.add(chassis);

    // 2 càng chống chữ V phía sau
    var legL = box(0.22, 0.18, 2.5, M.oliveDark, -0.65, 0.2, -1.15); legL.rotation.y = 0.30;
    var legR = box(0.22, 0.18, 2.5, M.oliveDark,  0.65, 0.2, -1.15); legR.rotation.y = -0.30;
    chassis.add(legL); chassis.add(legR);
    // 2 bánh pháo
    var wL = cyl(0.46, 0.46, 0.26, 12, M.rubber, -0.98, 0.46, 0.15); wL.rotation.z = Math.PI / 2;
    var wR = cyl(0.46, 0.46, 0.26, 12, M.rubber,  0.98, 0.46, 0.15); wR.rotation.z = Math.PI / 2;
    chassis.add(wL); chassis.add(wR);
    // Khiên chắn pháo thủ
    var shield = box(1.85, 1.0, 0.12, M.oliveHull, 0, 0.9, 0.48); shield.rotation.x = -0.18;
    chassis.add(shield);
    // Nòng pháo giật + chớp nòng
    var barrelGroup = new THREE.Group();
    barrelGroup.position.set(0, 0.98, 0.48);
    var bar = cyl(0.09, 0.12, 3.0, 10, M.steel, 0, 0.22, 1.35); bar.rotation.x = Math.PI / 2 - 0.18;
    barrelGroup.add(bar);
    var flash = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), M.muzzleFlash);
    flash.position.set(0, 0.52, 2.95);
    flash.visible = false;
    barrelGroup.add(flash);
    chassis.add(barrelGroup);

    // 2 pháo thủ thao tác bên càng pháo
    var crew = [];
    if (window.FrontlineSoldiers && window.FrontlineSoldiers.createSoldier) {
      var c1 = window.FrontlineSoldiers.createSoldier({ team: o.team || "player", role: "rifleman", x: -1.15, y: 0, z: -0.95, rotY: 0.3 });
      c1.state = "crouch";
      var c2 = window.FrontlineSoldiers.createSoldier({ team: o.team || "player", role: "rifleman", x:  1.15, y: 0, z: -0.95, rotY: -0.3 });
      c2.state = "reload";
      root.add(c1.root); root.add(c2.root);
      crew.push(c1, c2);
    }

    return {
      kind: "howitzer", root: root, chassis: chassis, barrelGroup: barrelGroup,
      flash: flash, crew: crew, recoil: 0, fireTimer: 1.5 + Math.random() * 2.5, destroyed: false
    };
  }

  // ===================== 4. TRỰC THĂNG, TIÊM KÍCH, UAV (có bóng dưới đất) =====================
  function createAircraft(kind, opts) {
    var o = opts || {};
    var M = getMats();
    var root = new THREE.Group();
    root.position.set(o.x || 0, 0, o.z || 0);
    var flyY = o.flyY || (kind === "fighter" ? 18 : (kind === "uav" ? 14 : 11));

    var shadowRad = kind === "fighter" ? 3.2 : (kind === "helicopter" ? 2.8 : 1.8);
    var shadow = new THREE.Mesh(new THREE.CircleGeometry(shadowRad, 16), M.shadow);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(-2.2, 0.08, -1.6);
    root.add(shadow);

    var airGroup = new THREE.Group();
    airGroup.position.y = flyY;
    airGroup.scale.set(1.2, 1.2, 1.2);
    root.add(airGroup);

    var mainRotor = null, tailRotor = null;
    if (kind === "helicopter") {
      airGroup.add(box(1.2, 0.95, 3.3, M.oliveDark, 0, 0, 0.2));
      airGroup.add(box(0.95, 0.55, 1.2, M.glass, 0, 0.1, 1.65));
      airGroup.add(box(0.32, 0.36, 2.9, M.oliveDark, 0, 0.18, -2.5));
      airGroup.add(box(3.3, 0.12, 0.65, M.oliveHull, 0, -0.1, 0.35));
      mainRotor = new THREE.Group(); mainRotor.position.set(0, 0.72, 0.2);
      mainRotor.add(box(5.8, 0.05, 0.22, M.steel, 0, 0, 0));
      mainRotor.add(box(0.22, 0.05, 5.8, M.steel, 0, 0, 0));
      airGroup.add(mainRotor);
      tailRotor = box(0.08, 1.2, 0.16, M.steel, 0.24, 0.32, -3.75);
      airGroup.add(tailRotor);
    } else if (kind === "fighter") {
      var fus = cyl(0.22, 0.50, 5.4, 8, M.steel, 0, 0, 0.2); fus.rotation.x = Math.PI / 2;
      airGroup.add(fus);
      airGroup.add(box(0.60, 0.42, 1.6, M.glass, 0, 0.38, 0.95));
      airGroup.add(box(4.8, 0.10, 1.65, M.steel, 0, 0, -0.35));
      airGroup.add(box(2.4, 0.09, 0.85, M.oliveDark, 0, 0.02, -2.1));
      var fL = box(0.10, 1.15, 0.95, M.oliveDark, -0.52, 0.58, -2.0); fL.rotation.z = 0.22;
      var fR = box(0.10, 1.15, 0.95, M.oliveDark,  0.52, 0.58, -2.0); fR.rotation.z = -0.22;
      airGroup.add(fL); airGroup.add(fR);
    } else {
      // UAV
      airGroup.add(box(0.50, 0.32, 2.6, M.steel, 0, 0, 0));
      airGroup.add(box(4.0, 0.08, 0.50, M.steel, 0, 0.02, 0.1));
      var tL = box(0.08, 0.60, 0.50, M.oliveDark, -0.32, 0.26, -1.15); tL.rotation.z = 0.45;
      var tR = box(0.08, 0.60, 0.50, M.oliveDark,  0.32, 0.26, -1.15); tR.rotation.z = -0.45;
      airGroup.add(tL); airGroup.add(tR);
    }

    return {
      kind: kind, root: root, airGroup: airGroup, shadow: shadow,
      mainRotor: mainRotor, tailRotor: tailRotor,
      flyY: flyY, orbitCx: o.orbitCx || 0, orbitCz: o.orbitCz || 0,
      orbitRx: o.orbitRx || 42, orbitRz: o.orbitRz || 28,
      orbitSpeed: o.orbitSpeed || (kind === "fighter" ? 0.55 : 0.28),
      phase: o.phase || 0
    };
  }

  // ===================== 5. TÀU CHIẾN (thân, đài chỉ huy, pháo, radar quay, vệt sóng) =====================
  function createWarship(opts) {
    var o = opts || {};
    var M = getMats();
    var root = new THREE.Group();
    root.position.set(o.x || 0, 0.15, o.z || 0);
    root.rotation.y = o.rotY || 0;

    var navalHull = new THREE.MeshStandardMaterial({ color: 0x56636e, roughness: 0.72, metalness: 0.22 });
    var navalDeck = new THREE.MeshStandardMaterial({ color: 0x3e474f, roughness: 0.85 });
    var wakeMat = new THREE.MeshBasicMaterial({ color: 0xdceef2, transparent: true, opacity: 0.45, depthWrite: false });

    var hull = new THREE.Group();
    hull.scale.set(1.25, 1.25, 1.25);
    root.add(hull);

    hull.add(box(2.6, 1.2, 10.5, navalHull, 0, 0.5, 0));
    hull.add(box(2.4, 0.16, 10.0, navalDeck, 0, 1.12, 0));
    hull.add(box(1.7, 1.6, 3.2, navalHull, 0, 1.95, -0.5));
    hull.add(box(1.2, 1.0, 1.3, M.steel, 0, 3.15, -0.6));
    // Cột radar xoay liên tục
    var radar = new THREE.Group();
    radar.position.set(0, 4.15, -0.6);
    radar.add(cyl(0.08, 0.1, 1.2, 6, M.steel, 0, 0.4, 0));
    radar.add(box(1.4, 0.18, 0.18, M.steel, 0, 1.0, 0));
    hull.add(radar);
    // Tháp pháo mũi
    var turret = new THREE.Group();
    turret.position.set(0, 1.35, 3.4);
    turret.add(box(0.95, 0.55, 1.05, navalHull, 0, 0, 0));
    var nBar = cyl(0.07, 0.085, 2.0, 8, M.steel, 0, 0.08, 1.2); nBar.rotation.x = Math.PI / 2;
    turret.add(nBar);
    hull.add(turret);

    // Vệt sóng trắng phía sau đuôi tàu
    var wake = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 9.5), wakeMat);
    wake.rotation.x = -Math.PI / 2;
    wake.position.set(0, 0.04, -10.5);
    root.add(wake);

    return {
      kind: "warship", root: root, hull: hull, radar: radar, turret: turret, wake: wake,
      baseZ: o.z || 0, phase: o.phase || 0
    };
  }

  return {
    createTank: createTank,
    createHowitzer: createHowitzer,
    createAircraft: createAircraft,
    createWarship: createWarship,
    createTruck: createTruck,
    triggerFire: triggerFire,
    triggerBrake: triggerBrake,
    setDestroyed: setDestroyed,
    updateVehicle: updateVehicle
  };
})();
