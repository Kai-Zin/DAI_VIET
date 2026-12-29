// Quản lý toàn bộ đơn vị & công trình trong trận đánh thời gian thực (v1.0.1):
// - Bỏ vòng tròn dưới chân và mọi thanh máu trên đơn vị, lô cốt, căn cứ
// - Phân biệt ta và địch bằng màu sơn khác hẳn nhau và cờ nhỏ; giữ bóng dưới máy bay
// - Dưới 50% máu bốc khói; AI tự chiến đấu thông minh cho cả ta và địch (cập nhật ~3 lần/giây)
// - Vẫn hỗ trợ chạm ra lệnh trực tiếp khi muốn, xong lệnh quân tự đánh tiếp
window.BattleUnits = (function () {
  var unitsGroup = null;
  var units = [];
  var nextId = 1;
  var totalEnemyBases = 0;
  var onUnitDestroyed = null;
  var currentAirSuperiority = { owner: "none", bonus: 0, playerPower: 0, enemyPower: 0 };

  var battleMode = "attack"; // "attack" | "defense"
  var enemyAiStyle = "balanced";
  var defenseKind = "territory";

  var shared = null;

  function ensureShared() {
    if (shared) return shared;
    var vnFlagMat = (window.GameTextures && window.GameTextures.getVietnamFlag)
      ? new THREE.MeshBasicMaterial({ map: window.GameTextures.getVietnamFlag(), side: THREE.DoubleSide })
      : new THREE.MeshBasicMaterial({ color: 0xda251d, side: THREE.DoubleSide });

    shared = {
      flagPoleGeo: new THREE.CylinderGeometry(0.045, 0.055, 2.2, 5),
      flagClothGeo: new THREE.PlaneGeometry(1.35, 0.85),
      poleMat: new THREE.MeshLambertMaterial({ color: 0xf8fafc }),
      vnFlagMat: vnFlagMat,
      enemyFlagMat: new THREE.MeshBasicMaterial({ color: 0x7f1d1d, side: THREE.DoubleSide }),
      shadowGeo: new THREE.CircleGeometry(1, 18),
      shadowMat: new THREE.MeshBasicMaterial({ color: 0x05080b, transparent: true, opacity: 0.36, depthWrite: false })
    };
    return shared;
  }

  function getCombatCfg(type) {
    var map = window.GameConfig && window.GameConfig.BATTLE && window.GameConfig.BATTLE.UNIT_COMBAT;
    if (map && map[type]) return map[type];
    if (type === "enemy_base") {
      return {
        category: "fort",
        hp: 520,
        damage: 18,
        fireRate: 1.4,
        range: 18.0,
        aggroRange: 20.0,
        speed: 0,
        radius: 3.6,
        projectileType: "bullet",
        projectileSpeed: 42.0,
        splashRadius: 0
      };
    }
    if (type === "player_hq") {
      return {
        category: "fort",
        hp: 1800,
        damage: 28,
        fireRate: 1.1,
        range: 22.0,
        aggroRange: 24.0,
        canTargetAir: true,
        speed: 0,
        radius: 4.8,
        projectileType: "autocannon",
        projectileSpeed: 48.0,
        splashRadius: 1.0
      };
    }
    return {
      category: "infantry",
      hp: 100,
      damage: 12,
      fireRate: 1.0,
      range: 14,
      aggroRange: 24,
      speed: 3.5,
      radius: 1.6,
      projectileType: "bullet",
      projectileSpeed: 40,
      splashRadius: 0
    };
  }

  function lerpAngle(current, target, alpha) {
    var diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * Math.min(1, alpha);
  }

  function tagUnit(obj, unitId) {
    obj.userData.battleUnitId = unitId;
    obj.traverse(function (child) {
      child.userData.battleUnitId = unitId;
    });
  }

  function isSquadType(type) {
    return type === "infantry" || type === "commando" || type === "engineer";
  }

  function isAirType(type) {
    return type === "uav" || type === "helicopter" || type === "fighter";
  }

  function isNavalType(type) {
    return type === "landing_craft" || type === "patrol_boat" || type === "warship" ||
           type === "submarine" || type === "destroyer" || type === "aircraft_carrier";
  }

  function isArtilleryType(type) {
    return type === "howitzer" || type === "spg" || type === "mlrs";
  }

  // Dựng mô hình 3D quân sự chi tiết với màu thực tế (ô liu, xám hải quân, xám không quân)
  function createDetailedBattleModel(type) {
    var g = new THREE.Group();
    var oliveMat = new THREE.MeshStandardMaterial({ color: 0x4b5d3b, roughness: 0.85, metalness: 0.08 });
    var oliveDark = new THREE.MeshStandardMaterial({ color: 0x354229, roughness: 0.9 });
    var steelMat = new THREE.MeshStandardMaterial({ color: 0x2f353b, roughness: 0.7, metalness: 0.3 });
    var rubberMat = new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.95 });
    var navalHull = new THREE.MeshStandardMaterial({ color: 0x5c6873, roughness: 0.72, metalness: 0.18 });
    var navalDeck = new THREE.MeshStandardMaterial({ color: 0x424a52, roughness: 0.85 });
    var airGrey = new THREE.MeshStandardMaterial({ color: 0x7c8791, roughness: 0.65, metalness: 0.25 });
    var airDark = new THREE.MeshStandardMaterial({ color: 0x3d464f, roughness: 0.7 });
    var canopyMat = new THREE.MeshStandardMaterial({ color: 0x263848, roughness: 0.25, metalness: 0.5 });
    var skinMat = new THREE.MeshLambertMaterial({ color: 0xd9a77e });

    function box(w, h, d, mat, x, y, z) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x || 0, y || 0, z || 0);
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    }
    function cyl(rt, rb, h, seg, mat, x, y, z) {
      var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 8), mat);
      m.position.set(x || 0, y || 0, z || 0);
      m.castShadow = true;
      return m;
    }

    // 1. Lính (Bộ binh / Đặc công / Công binh): mũ sắt, súng, ba lô
    if (type === "infantry" || type === "commando" || type === "engineer") {
      var soldiers = [];
      var offsets = [[-0.65, -0.55], [0.65, -0.55], [-0.55, 0.55], [0.55, 0.55]];
      var uniMat = type === "commando" ? oliveDark : oliveMat;
      var helmMat = type === "engineer" ? new THREE.MeshStandardMaterial({ color: 0x8a7d4a, roughness: 0.8 }) : oliveDark;
      for (var i = 0; i < 4; i++) {
        var sg = new THREE.Group();
        sg.position.set(offsets[i][0], 0, offsets[i][1]);
        sg.add(box(0.36, 0.52, 0.24, uniMat, 0, 0.72, 0)); // thân
        sg.add(box(0.28, 0.34, 0.16, oliveDark, 0, 0.74, -0.18)); // ba lô
        sg.add(cyl(0.14, 0.14, 0.22, 8, skinMat, 0, 1.1, 0)); // đầu
        sg.add(cyl(0.18, 0.17, 0.14, 8, helmMat, 0, 1.2, 0)); // mũ sắt
        var lLeg = box(0.13, 0.46, 0.14, oliveDark, -0.09, 0.23, 0);
        var rLeg = box(0.13, 0.46, 0.14, oliveDark, 0.09, 0.23, 0);
        var lArm = box(0.11, 0.38, 0.12, uniMat, -0.23, 0.76, 0.08);
        var rArm = box(0.11, 0.38, 0.12, uniMat, 0.23, 0.76, 0.08);
        sg.add(lLeg); sg.add(rLeg); sg.add(lArm); sg.add(rArm);
        // Súng trường
        var gun = box(0.06, 0.08, 0.68, steelMat, 0.16, 0.78, 0.34);
        sg.add(gun);
        sg.userData = { leftLeg: lLeg, rightLeg: rLeg, leftArm: lArm, rightArm: rArm };
        g.add(sg);
        soldiers.push(sg);
      }
      g.userData.soldiers = soldiers;
      return g;
    }

    // 2. Xe tăng chủ lực & Xe tăng hạng nặng: xích, bánh, thân vát, tháp pháo, nòng dài
    if (type === "tank" || type === "heavy_tank") {
      var isH = type === "heavy_tank";
      var sc = isH ? 1.18 : 1.0;
      g.add(box(2.1 * sc, 0.72 * sc, 3.6 * sc, oliveMat, 0, 0.68 * sc, 0)); // thân
      g.add(box(0.42 * sc, 0.65 * sc, 3.8 * sc, rubberMat, -1.12 * sc, 0.38 * sc, 0)); // xích trái
      g.add(box(0.42 * sc, 0.65 * sc, 3.8 * sc, rubberMat, 1.12 * sc, 0.38 * sc, 0)); // xích phải
      var wheels = [];
      for (var w = -1.35; w <= 1.35; w += 0.68) {
        var wl = cyl(0.28 * sc, 0.28 * sc, 0.48 * sc, 8, steelMat, -1.12 * sc, 0.32 * sc, w * sc); wl.rotation.z = Math.PI / 2;
        var wr = cyl(0.28 * sc, 0.28 * sc, 0.48 * sc, 8, steelMat, 1.12 * sc, 0.32 * sc, w * sc); wr.rotation.z = Math.PI / 2;
        g.add(wl); g.add(wr); wheels.push(wl, wr);
      }
      var turret = new THREE.Group();
      turret.position.set(0, 1.25 * sc, -0.15 * sc);
      turret.add(box(1.55 * sc, 0.56 * sc, 1.85 * sc, oliveDark, 0, 0, 0));
      var barrelGroup = new THREE.Group();
      barrelGroup.position.set(0, 0.05 * sc, 0.95 * sc);
      var barrel = cyl(0.09 * sc, 0.12 * sc, 2.75 * sc, 8, steelMat, 0, 0, 1.35 * sc);
      barrel.rotation.x = Math.PI / 2;
      barrelGroup.add(barrel);
      barrelGroup.add(box(0.26 * sc, 0.22 * sc, 0.32 * sc, steelMat, 0, 0, 2.65 * sc)); // loa che lửa
      turret.add(barrelGroup);
      g.add(turret);
      g.userData.turret = turret;
      g.userData.barrelGroup = barrelGroup;
      g.userData.wheels = wheels;
      return g;
    }

    // 3. Thiết giáp (APC) & Phòng không (AA Gun)
    if (type === "apc" || type === "aa_gun") {
      g.add(box(1.9, 0.85, 3.5, oliveMat, 0, 0.8, 0));
      var apcWheels = [];
      for (var aw = -1.2; aw <= 1.2; aw += 0.8) {
        var al = cyl(0.36, 0.36, 0.28, 10, rubberMat, -1.02, 0.36, aw); al.rotation.z = Math.PI / 2;
        var ar = cyl(0.36, 0.36, 0.28, 10, rubberMat, 1.02, 0.36, aw); ar.rotation.z = Math.PI / 2;
        g.add(al); g.add(ar); apcWheels.push(al, ar);
      }
      var t2 = new THREE.Group();
      t2.position.set(0, 1.4, 0.1);
      t2.add(box(1.05, 0.45, 1.15, oliveDark, 0, 0, 0));
      if (type === "aa_gun") {
        var b1 = cyl(0.055, 0.065, 1.9, 6, steelMat, -0.22, 0.35, 0.9); b1.rotation.x = Math.PI / 3;
        var b2 = cyl(0.055, 0.065, 1.9, 6, steelMat, 0.22, 0.35, 0.9); b2.rotation.x = Math.PI / 3;
        t2.add(b1); t2.add(b2);
        t2.add(box(0.95, 0.42, 0.1, airGrey, 0, 0.55, -0.5)); // radar phòng không
      } else {
        var ac = cyl(0.06, 0.075, 1.7, 6, steelMat, 0, 0.04, 1.15); ac.rotation.x = Math.PI / 2;
        t2.add(ac);
      }
      g.add(t2);
      g.userData.turret = t2;
      g.userData.wheels = apcWheels;
      return g;
    }

    // 4. Pháo mặt đất (có càng, khiên, bánh), Pháo tự hành (SPG), MLRS
    if (type === "howitzer") {
      // 2 càng pháo mở hình chữ V phía sau
      var legL = box(0.22, 0.18, 2.3, oliveDark, -0.65, 0.22, -1.1); legL.rotation.y = 0.28;
      var legR = box(0.22, 0.18, 2.3, oliveDark, 0.65, 0.22, -1.1); legR.rotation.y = -0.28;
      g.add(legL); g.add(legR);
      var hwL = cyl(0.45, 0.45, 0.24, 10, rubberMat, -0.95, 0.45, 0.15); hwL.rotation.z = Math.PI / 2;
      var hwR = cyl(0.45, 0.45, 0.24, 10, rubberMat, 0.95, 0.45, 0.15); hwR.rotation.z = Math.PI / 2;
      g.add(hwL); g.add(hwR);
      // Khiên chắn pháo thủ
      var shield = box(1.75, 0.95, 0.12, oliveMat, 0, 0.85, 0.45); shield.rotation.x = -0.2;
      g.add(shield);
      var bg = new THREE.Group(); bg.position.set(0, 0.95, 0.45);
      var hBar = cyl(0.09, 0.12, 2.8, 8, steelMat, 0, 0.25, 1.25); hBar.rotation.x = Math.PI / 2 - 0.22;
      bg.add(hBar); g.add(bg);
      g.userData.barrelGroup = bg;
      return g;
    }
    if (type === "spg" || type === "mlrs") {
      g.add(box(2.05, 0.82, 3.9, oliveMat, 0, 0.72, 0));
      g.add(box(0.4, 0.62, 3.8, rubberMat, -1.1, 0.36, 0));
      g.add(box(0.4, 0.62, 3.8, rubberMat, 1.1, 0.36, 0));
      var t3 = new THREE.Group(); t3.position.set(0, 1.38, -0.45);
      if (type === "mlrs") {
        g.add(box(1.85, 0.95, 1.25, oliveDark, 0, 1.45, 1.2)); // cabin trước
        var pod = box(1.55, 0.85, 2.35, steelMat, 0, 0.45, 0); pod.rotation.x = -0.42;
        t3.add(pod);
      } else {
        t3.add(box(1.75, 0.82, 2.1, oliveDark, 0, 0.1, 0));
        var sBar = cyl(0.1, 0.13, 3.5, 8, steelMat, 0, 0.35, 2.2); sBar.rotation.x = Math.PI / 2 - 0.18;
        t3.add(sBar);
      }
      g.add(t3); g.userData.turret = t3;
      return g;
    }

    // 5. Không quân: UAV, Trực thăng, Tiêm kích (xám không quân chuẩn dáng)
    if (type === "uav") {
      g.add(box(0.55, 0.36, 2.8, airGrey, 0, 0, 0));
      g.add(box(4.2, 0.08, 0.55, airGrey, 0, 0.02, 0.1));
      var tailL = box(0.08, 0.65, 0.55, airDark, -0.35, 0.28, -1.25); tailL.rotation.z = 0.45;
      var tailR = box(0.08, 0.65, 0.55, airDark, 0.35, 0.28, -1.25); tailR.rotation.z = -0.45;
      g.add(tailL); g.add(tailR);
      return g;
    }
    if (type === "helicopter") {
      g.add(box(1.15, 0.95, 3.2, oliveDark, 0, 0, 0.2));
      g.add(box(0.95, 0.55, 1.2, canopyMat, 0, 0.1, 1.65)); // buồng lái kính
      g.add(box(0.32, 0.38, 2.8, oliveDark, 0, 0.18, -2.5)); // đuôi
      g.add(box(3.2, 0.12, 0.65, oliveMat, 0, -0.1, 0.35)); // cánh phụ treo rocket
      g.add(cyl(0.16, 0.16, 0.95, 6, steelMat, -1.35, -0.25, 0.35));
      g.add(cyl(0.16, 0.16, 0.95, 6, steelMat, 1.35, -0.25, 0.35));
      var mainRotor = new THREE.Group(); mainRotor.position.set(0, 0.72, 0.2);
      mainRotor.add(box(5.6, 0.06, 0.22, steelMat, 0, 0, 0));
      mainRotor.add(box(0.22, 0.06, 5.6, steelMat, 0, 0, 0));
      g.add(mainRotor);
      var tailRotor = box(0.08, 1.2, 0.18, steelMat, 0.24, 0.32, -3.75);
      g.add(tailRotor);
      g.userData.mainRotor = mainRotor;
      g.userData.tailRotor = tailRotor;
      return g;
    }
    if (type === "fighter") {
      g.add(cyl(0.22, 0.52, 5.2, 8, airGrey, 0, 0, 0.2));
      g.children[0].rotation.x = Math.PI / 2;
      g.add(box(0.62, 0.42, 1.6, canopyMat, 0, 0.38, 0.95)); // buồng lái
      // Cánh tam giác xuôi sau
      g.add(box(4.8, 0.1, 1.65, airGrey, 0, 0, -0.35));
      g.add(box(2.4, 0.09, 0.85, airDark, 0, 0.02, -2.1));
      // 2 cánh đuôi đứng
      var fL = box(0.1, 1.15, 0.95, airDark, -0.52, 0.58, -2.0); fL.rotation.z = 0.22;
      var fR = box(0.1, 1.15, 0.95, airDark, 0.52, 0.58, -2.0); fR.rotation.z = -0.22;
      g.add(fL); g.add(fR);
      return g;
    }

    // 6. Hải quân: xám hải quân, đài chỉ huy, pháo, radar
    if (type === "aircraft_carrier") {
      var deckLine = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
      var yellowLine = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
      g.add(box(4.8, 1.8, 16.5, navalHull, 0, 0.85, 0));
      g.add(box(6.4, 0.28, 18.2, navalDeck, 0, 1.85, 0));
      g.add(box(0.24, 0.05, 16.4, deckLine, -0.5, 2.02, 0));
      g.add(box(0.2, 0.05, 16.4, yellowLine, 2.2, 2.02, 0));
      // Đài chỉ huy đảo bên mạn phải + tháp radar
      g.add(box(1.6, 2.8, 4.2, navalHull, 2.4, 3.25, -1.2));
      g.add(box(1.1, 1.6, 1.6, airDark, 2.4, 5.2, -1.4));
      g.add(cyl(0.08, 0.12, 2.4, 6, airGrey, 2.4, 6.8, -1.4));
      g.add(box(1.3, 0.2, 0.2, airGrey, 2.4, 7.8, -1.4));
      // 2 máy bay đậu sẵn trên boong
      var deckJets = new THREE.Group();
      for (var dj = 0; dj < 2; dj++) {
        var jz = -5.2 + dj * 4.8;
        deckJets.add(box(0.75, 0.35, 2.3, airGrey, -1.4, 2.18, jz));
        deckJets.add(box(2.2, 0.1, 0.9, airGrey, -1.4, 2.18, jz - 0.2));
      }
      g.add(deckJets);
      g.userData.deckJets = deckJets;
      return g;
    }
    if (type === "submarine") {
      var subBody = cyl(0.68, 0.72, 6.2, 12, steelMat, 0, 0.15, 0);
      subBody.rotation.x = Math.PI / 2;
      g.add(subBody);
      g.add(box(0.65, 1.25, 1.65, steelMat, 0, 0.95, 0.4)); // tháp chỉ huy
      g.add(cyl(0.05, 0.05, 0.95, 6, airGrey, 0, 1.85, 0.6)); // kính tiềm vọng
      return g;
    }
    var shipLen = type === "destroyer" ? 9.2 : (type === "warship" ? 7.4 : (type === "landing_craft" ? 5.8 : 5.2));
    var shipW = type === "destroyer" ? 2.4 : (type === "landing_craft" ? 2.3 : 1.85);
    g.add(box(shipW, 1.05, shipLen, navalHull, 0, 0.45, 0));
    g.add(box(shipW * 0.92, 0.15, shipLen * 0.94, navalDeck, 0, 1.0, 0));
    if (type === "landing_craft") {
      g.add(box(shipW * 0.82, 1.1, 1.4, navalHull, 0, 1.55, -shipLen * 0.34));
      var ramp = box(shipW * 0.88, 1.1, 0.18, steelMat, 0, 0.95, shipLen * 0.5);
      g.add(ramp);
      g.userData.ramp = ramp;
    } else {
      // Đài chỉ huy + cột radar + tháp pháo hạm
      g.add(box(shipW * 0.68, 1.45, shipLen * 0.32, navalHull, 0, 1.75, -0.4));
      g.add(box(shipW * 0.45, 0.95, 1.2, airDark, 0, 2.85, -0.5));
      g.add(cyl(0.07, 0.1, 2.2, 6, airGrey, 0, 3.85, -0.5)); // cột radar
      g.add(box(1.1, 0.18, 0.18, airGrey, 0, 4.75, -0.5)); // thanh radar
      var navTurret = new THREE.Group(); navTurret.position.set(0, 1.25, shipLen * 0.32);
      navTurret.add(box(0.85, 0.52, 0.95, navalHull, 0, 0, 0));
      var navBar = cyl(0.065, 0.08, 1.85, 6, steelMat, 0, 0.08, 1.1); navBar.rotation.x = Math.PI / 2;
      navTurret.add(navBar);
      g.add(navTurret);
      g.userData.turret = navTurret;
    }
    return g;
  }

  // Không tô màu đỏ/xanh ngọc hay viền sáng: giữ nguyên màu quân sự thực tế, phân biệt phe bằng cờ nhỏ
  function applyTeamPaint() {}

  // Chuẩn hóa tỷ lệ tương đối giữa lính, xe, pháo, máy bay, tàu chiến, tàu sân bay
  function getUnitModelScale(type) {
    if (type === "infantry" || type === "commando" || type === "engineer") return 0.96;
    if (type === "aircraft_carrier") return 1.32;
    if (type === "destroyer" || type === "warship") return 1.24;
    if (type === "fighter" || type === "helicopter" || type === "uav") return 1.22;
    return 1.16;
  }

  // Tách va chạm cứng giữa các đơn vị cùng tầng (tuyệt đối không đẩy lính/xe rơi khỏi cầu xuống nước)
  function resolveHardUnitSeparation(u) {
    if (!u || !u.alive || u.isBuilding || u.isMine) return;
    var tMod = (window.BattleMap && window.BattleMap.getActiveTerrainMod) ? window.BattleMap.getActiveTerrainMod() : null;
    var onBridge = Boolean(!u.isAir && !u.isNaval && tMod && tMod.isBridge && tMod.isBridge(u.x, u.z));

    for (var i = 0; i < units.length; i++) {
      var o = units[i];
      if (!o.alive || o === u || o.isMine) continue;
      if (Boolean(o.isAir) !== Boolean(u.isAir)) continue;
      if (Boolean(o.isNaval) !== Boolean(u.isNaval)) continue;
      var dx = u.x - o.x;
      var dz = u.z - o.z;
      var minDist = u.radius + o.radius + (u.isAir ? 1.6 : (onBridge ? 0.15 : 0.35));
      var d2 = dx * dx + dz * dz;
      if (d2 < minDist * minDist) {
        var d = Math.sqrt(d2);
        var nx = d > 0.001 ? dx / d : Math.cos(u.bobPhase);
        var nz = d > 0.001 ? dz / d : Math.sin(u.bobPhase);
        var overlap = (minDist - d) * (o.isBuilding ? 1.0 : (onBridge ? 0.25 : 0.55));
        var candX = u.x + nx * overlap;
        var candZ = u.z + nz * overlap;
        if (!u.isAir && !u.isNaval && window.BattleMap && window.BattleMap.isWater && window.BattleMap.isWater(candX, candZ)) {
          continue;
        }
        u.x = candX;
        u.z = candZ;
      }
    }
  }

  function createUnitFlag(team, yBase, xOff, zOff, scale) {
    var S = ensureShared();
    var g = new THREE.Group();
    g.position.set(xOff || 0, yBase || 1.2, zOff || 0);
    if (scale) g.scale.set(scale, scale, scale);

    var pole = new THREE.Mesh(S.flagPoleGeo, S.poleMat);
    pole.position.y = 1.1;
    g.add(pole);

    var cloth = new THREE.Mesh(S.flagClothGeo, team === "player" ? S.vnFlagMat : S.enemyFlagMat);
    cloth.position.set(0.7, 1.75, 0);
    g.add(cloth);

    return { group: g, cloth: cloth };
  }

  function init(parentGroup) {
    clear();
    unitsGroup = new THREE.Group();
    unitsGroup.name = "battle_units_group";
    parentGroup.add(unitsGroup);
  }

  function clear() {
    if (unitsGroup && unitsGroup.parent) {
      unitsGroup.parent.remove(unitsGroup);
    }
    unitsGroup = null;
    units = [];
    nextId = 1;
    totalEnemyBases = 0;
    battleMode = "attack";
    enemyAiStyle = "balanced";
    defenseKind = "territory";
    currentAirSuperiority = { owner: "none", bonus: 0, playerPower: 0, enemyPower: 0 };
  }

  function setBattleContext(ctx) {
    var c = ctx || {};
    battleMode = c.mode === "defense" ? "defense" : "attack";
    enemyAiStyle = c.aiStyle || "balanced";
    defenseKind = c.defenseKind === "base" ? "base" : "territory";
  }

  function setOnUnitDestroyed(fn) {
    onUnitDestroyed = typeof fn === "function" ? fn : null;
  }

  function spawn(opts) {
    if (!unitsGroup || !opts || !opts.type) return null;
    var type = opts.type;
    var team = opts.team || "player";
    var isEnemy = team === "enemy";
    var cfg = getCombatCfg(type);
    var id = "bu_" + (nextId++);

    var isAir = Boolean(cfg.isAir || isAirType(type));
    var isNaval = Boolean(cfg.isNaval || isNavalType(type));
    var spawnX = opts.x || 0;
    var spawnZ = opts.z || 0;
    // Đơn vị mặt đất KHÔNG BAO GIỜ xuất hiện dưới nước: nếu sai vị trí thì tự dời vào đất gần nhất
    if (!isAir && !isNaval && type !== "mine" && window.BattleMap && window.BattleMap.isLand && !window.BattleMap.isLand(spawnX, spawnZ)) {
      var safeLand = window.BattleMap.findNearestLandPoint ? window.BattleMap.findNearestLandPoint(spawnX, spawnZ, 80) : null;
      if (safeLand) { spawnX = safeLand.x; spawnZ = safeLand.z; }
    }
    opts.x = spawnX;
    opts.z = spawnZ;
    var baseY = isNaval ? 0.04 : (window.BattleMap && window.BattleMap.getHeightAt ? window.BattleMap.getHeightAt(spawnX, spawnZ) : 0);

    var root = new THREE.Group();
    root.position.set(spawnX, isAir ? 0 : baseY, spawnZ);

    var model = null;
    var flyHeight = isAir ? (cfg.flyHeight || 8.5) : 0;
    var shadowMesh = null;

    if (type === "bunker") {
      model = window.BattleMap.createBunkerMesh();
    } else if (type === "at_gun") {
      model = window.BattleMap.createATGunMesh();
    } else if (type === "mine") {
      model = window.BattleMap.createMineMesh();
    } else if (type === "enemy_base") {
      model = window.BattleMap.createEnemyBaseMesh();
      totalEnemyBases++;
    } else if (type === "capital") {
      model = window.BattleMap.createCapitalMesh();
    } else if (type === "player_hq") {
      model = window.BattleMap.createPlayerHQMesh
        ? window.BattleMap.createPlayerHQMesh(opts.defenseKind || defenseKind)
        : window.BattleMap.createCapitalMesh();
    } else {
      model = createDetailedBattleModel(type);
      var uSc = getUnitModelScale(type);
      model.scale.set(uSc, uSc, uSc);
    }

    if (!model) return null;

    var isStruct = type === "bunker" || type === "at_gun" || type === "mine" ||
                   type === "enemy_base" || type === "capital" || type === "player_hq";
    applyTeamPaint(model, team, isNaval, isStruct);

    var initRot = typeof opts.rotY === "number" ? opts.rotY : (isEnemy ? -Math.PI / 2 : Math.PI / 2);
    model.rotation.order = "YXZ";
    model.rotation.y = initRot;

    if (isAir) {
      model.position.y = flyHeight;
      var S = ensureShared();
      var shadowRad = type === "fighter" ? 2.9 : (type === "helicopter" ? 2.45 : 1.9);
      shadowMesh = new THREE.Mesh(S.shadowGeo, S.shadowMat);
      shadowMesh.rotation.x = -Math.PI / 2;
      shadowMesh.scale.set(shadowRad * 1.15, shadowRad * 0.9, 1);
      shadowMesh.position.set(-flyHeight * 0.14, 0.36, -flyHeight * 0.1);
      root.add(shadowMesh);
    }
    root.add(model);

    // Gắn cờ nhỏ phân biệt ta / địch cho tất cả đơn vị (kể cả lô cốt phòng thủ)
    var flagRef = null;
    if (type !== "mine" && type !== "capital" && type !== "player_hq" && type !== "enemy_base") {
      if (type === "bunker" || type === "at_gun") {
        flagRef = createUnitFlag(team, 2.35, -0.9, -0.9, 0.95);
      } else if (isAir) {
        flagRef = createUnitFlag(team, 0.65, 0, -0.8, 0.72);
      } else if (isSquadType(type)) {
        flagRef = createUnitFlag(team, 0.95, -0.78, -0.62, 0.95);
      } else if (isNaval) {
        flagRef = createUnitFlag(team, 1.6, 0, -1.6, 1.05);
      } else {
        flagRef = createUnitFlag(team, 1.5, -0.58, -0.68, 0.95);
      }
      model.add(flagRef.group);
    }

    var uInfo = window.GameConfig && window.GameConfig.UNITS && window.GameConfig.UNITS[type];
    var defaultLabel = type === "capital"
      ? "Thủ đô địch"
      : (type === "player_hq"
        ? ((opts.defenseKind || defenseKind) === "base" ? "Sở chỉ huy Quân khu" : "Sở chỉ huy phòng thủ")
        : (type === "enemy_base"
          ? "Căn cứ địch"
          : (type === "bunker"
            ? (isEnemy ? "Lô cốt địch" : "Lô cốt phòng thủ")
            : (type === "at_gun"
              ? "Công sự chống tăng"
              : (type === "mine" ? "Mìn" : (uInfo ? uInfo.name : type))))));

    var maxHp = typeof opts.maxHp === "number" ? opts.maxHp : (cfg.hp || 100);
    var unit = {
      id: id,
      type: type,
      category: cfg.category || (isAir ? "air" : (isNaval ? "naval" : (isSquadType(type) ? "infantry" : "vehicle"))),
      isVehicle: Boolean(cfg.isVehicle),
      isAir: isAir,
      isNaval: isNaval,
      isTransport: Boolean(cfg.isTransport),
      isCarrier: Boolean(cfg.isCarrier),
      deepWaterOnly: Boolean(cfg.deepWaterOnly),
      deckAircraft: cfg.isCarrier ? ["fighter", "helicopter", "fighter", "helicopter"] : [],
      launchTimer: 3.0,
      launchInterval: cfg.launchInterval || 4.0,
      isSubmarine: Boolean(cfg.isSubmarine),
      cargoUnits: Array.isArray(cfg.cargoUnits) ? cfg.cargoUnits.slice() : [],
      hasUnloaded: false,
      isDisembarked: Boolean(opts.isDisembarked),
      baseY: isAir ? 0 : baseY,
      flyHeight: flyHeight,
      canTargetAir: Boolean(cfg.canTargetAir),
      prioritizeAir: Boolean(cfg.prioritizeAir),
      canDetectMine: Boolean(cfg.canDetectMine),
      shadowMesh: shadowMesh,
      orbitDir: Math.random() < 0.5 ? 1 : -1,
      bobPhase: Math.random() * 6.28,
      team: team,
      label: opts.label || defaultLabel,
      isBuilding: type === "bunker" || type === "at_gun" || type === "enemy_base" || type === "capital" || type === "player_hq",
      isMine: type === "mine",
      detected: false,
      isReinforcement: Boolean(opts.isReinforcement),
      root: root,
      model: model,
      flagRef: flagRef,
      x: opts.x || 0,
      z: opts.z || 0,
      homeX: opts.x || 0,
      homeZ: opts.z || 0,
      rotY: initRot,
      hp: maxHp,
      maxHp: maxHp,
      damage: cfg.damage || 0,
      fireRate: cfg.fireRate || 1.2,
      fireCooldown: Math.random() * 0.45,
      range: cfg.range || 15,
      aggroRange: cfg.aggroRange || 25,
      speed: cfg.speed || 0,
      radius: cfg.radius || 1.6,
      projectileType: cfg.projectileType || "bullet",
      projectileSpeed: cfg.projectileSpeed || 40,
      arcHeight: cfg.arcHeight || 0,
      splashRadius: cfg.splashRadius || 0,
      salvoCount: cfg.salvoCount || 1,
      salvoDelay: cfg.salvoDelay || 0.14,
      salvoLeft: 0,
      salvoTimer: 0,
      salvoTargetPos: null,
      closeRangeThreshold: cfg.closeRangeThreshold || 0,
      closeRangeDamageMult: cfg.closeRangeDamageMult || 1.0,
      closeRangeTakenMult: cfg.closeRangeTakenMult || 1.0,
      vsMult: cfg.vsMult || {},
      canDefuseMine: Boolean(cfg.canDefuseMine),
      mineDetectRange: cfg.mineDetectRange || 0,
      mineDefuseRange: cfg.mineDefuseRange || 0,
      mineDefuseRate: cfg.mineDefuseRate || 1.2,
      defuseCooldown: 0,
      canRepair: Boolean(cfg.canRepair),
      repairRange: cfg.repairRange || 0,
      repairAmount: cfg.repairAmount || 0,
      repairCooldownMax: cfg.repairCooldown || 1.2,
      repairCooldown: 0,
      triggerRadius: cfg.triggerRadius || 2.6,
      selected: false,
      alive: true,
      // Lệnh thủ công từ người chơi (nếu có)
      moveTarget: null,
      orderTargetId: null,
      // Trạng thái AI tự chiến đấu (cập nhật định kỳ vài lần/giây)
      aiTimer: Math.random() * 0.3,
      aiTargetId: null,
      aiMoveGoal: null,
      aiAction: "advance", // "advance" | "attack" | "retreat" | "kite" | "repair" | "defuse" | "regroup" | "unload"
      lastAttackerId: null,
      lastHitTime: -99,
      stuckCheckTimer: 0,
      lastCheckX: opts.x || 0,
      lastCheckZ: opts.z || 0,
      unstickGoal: null,
      recoilOffset: 0,
      walkPhase: Math.random() * 6.28,
      smokeTimer: 0.3 + Math.random() * 0.45
    };

    tagUnit(root, id);
    unitsGroup.add(root);
    units.push(unit);
    resolveHardUnitSeparation(unit);
    unit.root.position.set(unit.x, unit.baseY, unit.z);
    updateSquadCountVisual(unit);
    return unit;
  }

  function getById(id) {
    for (var i = 0; i < units.length; i++) {
      if (units[i].id === id) return units[i];
    }
    return null;
  }

  function getAll() { return units; }

  function getAliveByTeam(team) {
    var out = [];
    for (var i = 0; i < units.length; i++) {
      if (units[i].alive && units[i].team === team && !units[i].isMine) out.push(units[i]);
    }
    return out;
  }

  function getAliveMobileByTeam(team) {
    var out = [];
    for (var i = 0; i < units.length; i++) {
      if (units[i].alive && units[i].team === team && !units[i].isMine && !units[i].isBuilding) {
        out.push(units[i]);
      }
    }
    return out;
  }

  function getCapital() {
    for (var i = 0; i < units.length; i++) {
      if (units[i].type === "capital") return units[i];
    }
    return null;
  }

  function getPlayerHQ() {
    for (var i = 0; i < units.length; i++) {
      if (units[i].type === "player_hq") return units[i];
    }
    return null;
  }

  function getAliveEnemyBases() {
    var out = [];
    for (var i = 0; i < units.length; i++) {
      if (units[i].alive && units[i].team === "enemy" && units[i].type === "enemy_base") {
        out.push(units[i]);
      }
    }
    return out;
  }

  function getEnemyBaseStatus() {
    return { alive: getAliveEnemyBases().length, total: totalEnemyBases };
  }

  function getAliveEnemySpawnPoints() {
    var points = [];
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      if (!u.alive || u.team !== "enemy") continue;
      if (u.type !== "enemy_base" && u.type !== "capital") continue;

      var outDist = u.radius + (u.type === "capital" ? 2.4 : 1.9);
      var rawX = u.x + Math.sin(u.rotY) * outDist;
      var rawZ = u.z + Math.cos(u.rotY) * outDist;
      var safe = (window.BattleMap && window.BattleMap.resolveObstaclePush)
        ? window.BattleMap.resolveObstaclePush(rawX, rawZ, 2.2)
        : { x: rawX, z: rawZ };

      points.push({
        id: u.id,
        type: u.type,
        label: u.label || (u.type === "capital" ? "Thủ đô địch" : "Căn cứ địch"),
        x: safe.x,
        z: safe.z,
        unitX: u.x,
        unitZ: u.z,
        rotY: u.rotY
      });
    }
    return points;
  }

  function getAliveCommandPoints(team) {
    var targetTeam = team || "player";
    var total = 0;
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      if (!u.alive || u.team !== targetTeam || u.isBuilding || u.isMine || u.isDisembarked) continue;
      var cp = (window.GameState && window.GameState.getUnitCommandPoints)
        ? window.GameState.getUnitCommandPoints(u.type)
        : 1;
      total += cp;
    }
    return total;
  }

  function getAirPower(team) {
    var power = 0;
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      if (!u.alive || u.team !== team || !u.isAir) continue;
      var cp = (window.GameState && window.GameState.getUnitCommandPoints)
        ? window.GameState.getUnitCommandPoints(u.type)
        : 2;
      power += cp;
    }
    return power;
  }

  function computeAirSuperiority() {
    var supCfg = (window.GameConfig && window.GameConfig.BATTLE && window.GameConfig.BATTLE.AIR_SUPERIORITY) || {};
    var bonus = typeof supCfg.GROUND_DAMAGE_BONUS === "number" ? supCfg.GROUND_DAMAGE_BONUS : 0.20;
    var ratio = typeof supCfg.DOMINANCE_RATIO === "number" ? supCfg.DOMINANCE_RATIO : 1.5;

    var pPow = getAirPower("player");
    var ePow = getAirPower("enemy");
    var owner = "none";
    if (pPow > 0 && (ePow === 0 || pPow >= ePow * ratio)) owner = "player";
    else if (ePow > 0 && (pPow === 0 || ePow >= pPow * ratio)) owner = "enemy";
    else if (pPow > 0 && ePow > 0) owner = "contested";

    currentAirSuperiority = {
      owner: owner,
      bonus: (owner === "player" || owner === "enemy") ? bonus : 0,
      playerPower: pPow,
      enemyPower: ePow
    };
    return currentAirSuperiority;
  }

  function getAirSuperiorityStatus() {
    return computeAirSuperiority();
  }

  function clearSelection() {
    for (var i = 0; i < units.length; i++) {
      units[i].selected = false;
    }
  }

  function setSelected(unit, isSelected) {
    if (!unit || !unit.alive || unit.team !== "player" || unit.isBuilding) return;
    unit.selected = Boolean(isSelected);
  }

  function selectByDomain(domain) {
    clearSelection();
    var count = 0;
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      if (!u.alive || u.team !== "player" || u.isBuilding || u.isMine) continue;
      var match = (domain === "air" && u.isAir) ||
                  (domain === "sea" && u.isNaval) ||
                  (domain === "ground" && !u.isAir && !u.isNaval);
      if (match) { u.selected = true; count++; }
    }
    return count;
  }

  function selectByFilter(filterType) {
    clearSelection();
    var count = 0;
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      if (!u.alive || u.team !== "player" || u.isBuilding || u.isMine) continue;
      if (filterType === "all" || u.type === filterType) {
        u.selected = true;
        count++;
      }
    }
    return count;
  }

  function getSelectedPlayerUnits() {
    var out = [];
    for (var i = 0; i < units.length; i++) {
      if (units[i].alive && units[i].team === "player" && units[i].selected && !units[i].isBuilding) {
        out.push(units[i]);
      }
    }
    return out;
  }

  function repositionUnit(unit, x, z) {
    if (!unit || !unit.alive || unit.isBuilding) return;
    var clamped = window.BattleMap.clampToDeployZone(x, z, unit.radius, unit.type);
    unit.x = clamped.x;
    unit.z = clamped.z;
    unit.homeX = clamped.x;
    unit.homeZ = clamped.z;
    unit.root.position.set(unit.x, unit.baseY, unit.z);
  }

  function commandMove(selectedList, tx, tz) {
    var n = selectedList.length;
    if (n === 0) return;

    var cols = Math.ceil(Math.sqrt(n));
    var spacing = 3.8;
    for (var i = 0; i < n; i++) {
      var u = selectedList[i];
      if (u.isBuilding) continue;
      var r = Math.floor(i / cols);
      var c = i % cols;
      var ox = (c - (cols - 1) * 0.5) * spacing;
      var oz = (r - (Math.ceil(n / cols) - 1) * 0.5) * spacing;
      var dest;
      if (u.isAir || u.isNaval) {
        dest = window.BattleMap.clampToMap(tx + ox, tz + oz, u.radius);
      } else {
        dest = window.BattleMap.resolveObstaclePush(tx + ox, tz + oz, u.radius, u.x, u.z);
      }
      u.moveTarget = { x: dest.x, z: dest.z };
      u.orderTargetId = null;
      u.unstickGoal = null;
    }
  }

  function commandAttack(selectedList, targetUnit) {
    if (!targetUnit || !targetUnit.alive) return 0;
    var accepted = 0;
    for (var i = 0; i < selectedList.length; i++) {
      var u = selectedList[i];
      if (u.isBuilding) continue;
      if (targetUnit.isAir && !u.canTargetAir) continue;
      u.orderTargetId = targetUnit.id;
      u.moveTarget = null;
      u.unstickGoal = null;
      accepted++;
    }
    return accepted;
  }

  function updateSquadCountVisual(u) {
    if (!u || !isSquadType(u.type) || !u.model || !u.model.userData || !u.model.userData.soldiers) return;
    var ratio = Math.max(0, Math.min(1, u.hp / Math.max(1, u.maxHp)));
    var soldiers = u.model.userData.soldiers;
    var visibleCount = Math.max(1, Math.ceil(ratio * soldiers.length));
    for (var s = 0; s < soldiers.length; s++) {
      soldiers[s].visible = u.alive && s < visibleCount;
    }
  }

  function computeDamage(attacker, defender) {
    var dmg = attacker.damage;
    var cat = defender.category || "infantry";
    if (attacker.vsMult && typeof attacker.vsMult[cat] === "number") {
      dmg *= attacker.vsMult[cat];
    }
    // UAV chỉ điểm mục tiêu cho Pháo (+25% sát thương khi có UAV đồng minh gần mục tiêu)
    if (attacker.type === "spg") {
      for (var ui = 0; ui < units.length; ui++) {
        var uav = units[ui];
        if (uav.alive && uav.team === attacker.team && uav.type === "uav") {
          if (Math.hypot(defender.x - uav.x, defender.z - uav.z) <= 26.0) {
            dmg *= 1.25;
            break;
          }
        }
      }
    }

    if (!attacker.isAir && !attacker.isMine && !attacker.isBuilding &&
        currentAirSuperiority && currentAirSuperiority.owner === attacker.team &&
        currentAirSuperiority.bonus > 0) {
      dmg *= (1 + currentAirSuperiority.bonus);
    }

    var dx = defender.x - attacker.x;
    var dz = defender.z - attacker.z;
    var dist = Math.sqrt(dx * dx + dz * dz);

    if (attacker.closeRangeThreshold > 0 && dist < attacker.closeRangeThreshold) {
      dmg *= attacker.closeRangeDamageMult || 0.45;
    }
    if (defender.closeRangeThreshold > 0 && dist < defender.closeRangeThreshold) {
      dmg *= defender.closeRangeTakenMult || 1.5;
    }

    return Math.max(2, Math.round(dmg));
  }

  function applyDamage(target, amount, attacker, nowSec) {
    if (!target || !target.alive) return;
    // Màn khói của Tướng Lục quân khiến địch bắn trượt 65%
    if (attacker && attacker.team !== target.team && window.BattleSkills && window.BattleSkills.getSmokeMissChance) {
      var miss = window.BattleSkills.getSmokeMissChance(target);
      if (miss > 0 && Math.random() < miss) return;
    }
    target.hp = Math.max(0, target.hp - amount);
    updateSquadCountVisual(target);

    if (attacker && attacker.alive && attacker.team !== target.team && !attacker.isMine) {
      target.lastAttackerId = attacker.id;
      target.lastHitTime = typeof nowSec === "number" ? nowSec : 0;
    }

    if (target.hp <= 0) {
      destroyUnit(target);
    }
  }

  function applyDirectDamage(target, amount) {
    applyDamage(target, amount, null, 0);
  }

  function destroyUnit(u) {
    if (!u || !u.alive) return;
    u.alive = false;
    u.selected = false;
    u.root.visible = false;

    if (u.isMine) return;

    var pos = { x: u.x, y: (u.type === "capital" || u.type === "player_hq") ? 1.8 : (u.type === "enemy_base" ? 1.2 : 0.7), z: u.z };
    if (window.BattleFX) {
      if (u.isAir) {
        window.BattleFX.spawnExplosion({ x: u.x, y: u.model.position.y || u.flyHeight, z: u.z }, u.type === "uav" ? "medium" : "large");
        window.BattleFX.spawnExplosion({ x: u.x, y: 0.45, z: u.z }, "air_crash");
        window.BattleFX.spawnWreck({ x: u.x, y: 0, z: u.z }, u.rotY, "tank");
      } else if (u.isNaval) {
        window.BattleFX.spawnExplosion(pos, (u.type === "destroyer" || u.type === "aircraft_carrier") ? "naval" : "large");
        window.BattleFX.spawnWreck(pos, u.rotY, "naval");
        if (u.isCarrier && u.deckAircraft && u.deckAircraft.length > 0 && u.team === "player" && window.GameUI) {
          window.GameUI.showToast("⚠️ Tàu sân bay chìm! Mất " + u.deckAircraft.length + " máy bay còn trên boong.");
        }
      } else if (u.type === "capital" || u.type === "player_hq") {
        window.BattleFX.spawnExplosion(pos, "capital");
        window.BattleFX.spawnWreck(pos, u.rotY, "capital");
      } else if (u.type === "enemy_base") {
        window.BattleFX.spawnExplosion(pos, "large");
        window.BattleFX.spawnExplosion({ x: u.x + 1.4, y: 1.0, z: u.z - 1.1 }, "medium");
        window.BattleFX.spawnWreck(pos, u.rotY, "bunker");
      } else if (u.type === "bunker" || u.type === "at_gun") {
        window.BattleFX.spawnExplosion(pos, "large");
        window.BattleFX.spawnWreck(pos, u.rotY, "bunker");
      } else if (u.isVehicle) {
        window.BattleFX.spawnExplosion(pos, u.type === "heavy_tank" ? "large" : "medium");
        window.BattleFX.spawnWreck(pos, u.rotY, "tank");
      } else {
        window.BattleFX.spawnExplosion(pos, "small");
      }
    }

    if (onUnitDestroyed) {
      try {
        onUnitDestroyed(u);
      } catch (e) {
        console.error("Lỗi callback tiêu diệt đơn vị:", e);
      }
    }
  }

  function detonateMine(mine) {
    if (!mine || !mine.alive) return;
    mine.alive = false;
    mine.root.visible = false;

    var pos = { x: mine.x, y: 0.35, z: mine.z };
    if (window.BattleFX) {
      window.BattleFX.spawnExplosion(pos, "mine");
    }

    var splash = mine.splashRadius || 4.5;
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      if (!u.alive || u.isMine || u.isAir || u.isNaval || u.team === mine.team) continue;
      var dx = u.x - mine.x;
      var dz = u.z - mine.z;
      var d = Math.sqrt(dx * dx + dz * dz);
      if (d <= splash + u.radius * 0.5) {
        var mult = (mine.vsMult && mine.vsMult[u.category]) ? mine.vsMult[u.category] : 1.0;
        var falloff = Math.max(0.35, 1 - d / (splash + u.radius + 1));
        applyDamage(u, Math.round(mine.damage * mult * falloff), mine, 0);
      }
    }
  }

  function tryUnloadLandingCraft(ship) {
    if (!ship || !ship.alive || !ship.isTransport || ship.hasUnloaded || ship.cargoUnits.length === 0) return false;
    if (!window.BattleMap || !window.BattleMap.findNearestLandPoint) return false;
    if (ship.team === "player" && !(window.BattleMap && window.BattleMap.isCoastal4x && window.BattleMap.isCoastal4x()) && ship.x < -16) return false;
    if (ship.team === "enemy" && ship.x > 16) return false;

    var landSpot = window.BattleMap.findNearestLandPoint(ship.x, ship.z, 8.2);
    if (!landSpot) return false;

    ship.hasUnloaded = true;
    if (ship.model && ship.model.userData) {
      if (ship.model.userData.cargoGroup) ship.model.userData.cargoGroup.visible = false;
      if (ship.model.userData.ramp) ship.model.userData.ramp.rotation.x = 1.25;
    }

    var spawnedCount = 0;
    for (var i = 0; i < ship.cargoUnits.length; i++) {
      var cType = ship.cargoUnits[i];
      var ox = (i - 1) * 2.4;
      var oz = -1.6 - (i % 2) * 1.4;
      var pos = window.BattleMap.resolveObstaclePush(landSpot.x + ox, landSpot.z + oz, 1.8);
      var troop = spawn({
        type: cType,
        team: ship.team,
        x: pos.x,
        z: pos.z,
        rotY: ship.team === "player" ? Math.PI / 2 : -Math.PI / 2,
        isDisembarked: true,
        isReinforcement: true
      });
      if (troop) {
        spawnedCount++;
        if (window.BattleFX) {
          window.BattleFX.spawnOrderMarker({ x: pos.x, z: pos.z }, ship.team === "enemy");
        }
      }
    }

    if (spawnedCount > 0 && ship.team === "player" && window.GameUI) {
      window.GameUI.showToast("⚓ Tàu đổ bộ đã thả " + spawnedCount + " đơn vị lên bờ!");
    }
    return true;
  }

  function getMuzzleWorldPos(u, target) {
    var dx = target.x - u.x;
    var dz = target.z - u.z;
    var dist = Math.sqrt(dx * dx + dz * dz) || 1;
    var nx = dx / dist;
    var nz = dz / dist;

    if (u.isAir) {
      return {
        x: u.x + nx * 1.4,
        y: Math.max(2.0, (u.model.position.y || u.flyHeight) - 0.35),
        z: u.z + nz * 1.4
      };
    }
    if (u.isNaval) {
      return {
        x: u.x + nx * 2.6,
        y: u.isSubmarine ? 0.2 : 1.55,
        z: u.z + nz * 2.6
      };
    }
    if (u.type === "player_hq") {
      return { x: u.x + nx * 2.6, y: u.baseY + 4.8, z: u.z + nz * 2.6 };
    }
    if (u.type === "tank" || u.type === "heavy_tank" || u.type === "spg") {
      return { x: u.x + nx * 2.9, y: u.baseY + 1.45, z: u.z + nz * 2.9 };
    }
    if (u.type === "mlrs") {
      return { x: u.x + nx * 1.8, y: u.baseY + 1.9, z: u.z + nz * 1.8 };
    }
    if (u.type === "howitzer" || u.type === "at_gun") {
      return { x: u.x + nx * 2.4, y: u.baseY + 1.15, z: u.z + nz * 2.4 };
    }
    if (u.type === "apc" || u.type === "aa_gun") {
      return { x: u.x + nx * 2.0, y: u.baseY + 1.65, z: u.z + nz * 2.0 };
    }
    if (u.type === "bunker") {
      return { x: u.x + nx * 2.0, y: u.baseY + 2.35, z: u.z + nz * 2.0 };
    }
    if (u.type === "enemy_base") {
      var cosR = Math.cos(u.rotY);
      var sinR = Math.sin(u.rotY);
      var tx = u.x + 1.85 * cosR + (-0.25) * sinR;
      var tz = u.z - 1.85 * sinR + (-0.25) * cosR;
      return { x: tx + nx * 1.45, y: u.baseY + 3.65, z: tz + nz * 1.45 };
    }
    return { x: u.x + nx * 0.9, y: u.baseY + 0.95, z: u.z + nz * 0.9 };
  }

  function getExplosionSizeForProjectile(pKind) {
    if (pKind === "torpedo") return "torpedo";
    if (pKind === "naval_shell") return "naval";
    if (pKind === "air_bomb") return "air_bomb";
    if (pKind === "air_rocket") return "air_rocket";
    if (pKind === "artillery_shell") return "artillery";
    if (pKind === "rocket") return "rocket";
    if (pKind === "heavy_shell") return "heavy";
    if (pKind === "shell") return "medium";
    if (pKind === "commando_burst") return "commando";
    if (pKind === "autocannon") return "autocannon";
    if (pKind === "aa_burst") return "aa";
    return "small";
  }

  function launchSingleProjectile(attacker, target, overrideHitPos, nowSec) {
    var pKind = attacker.projectileType || "bullet";
    if (attacker.type === "fighter" && target && target.isAir) {
      pKind = "air_rocket";
    } else if ((attacker.isNaval || attacker.type === "player_hq") && target && target.isAir) {
      pKind = "aa_burst";
    } else if (attacker.isSubmarine && target && !target.isNaval) {
      pKind = "shell";
    }

    var muzzle = getMuzzleWorldPos(attacker, target || { x: overrideHitPos.x, z: overrideHitPos.z });
    var isHeavyArc = (pKind === "shell" || pKind === "heavy_shell" || pKind === "artillery_shell" || pKind === "naval_shell" || pKind === "rocket");

    var spread = pKind === "rocket" ? 3.2 : (pKind === "artillery_shell" || pKind === "air_bomb" || pKind === "naval_shell" ? 1.5 : (isHeavyArc ? 0.9 : 0.45));
    var targetY = target
      ? (target.isAir ? (target.model.position.y || target.flyHeight) : ((target.type === "capital" || target.type === "player_hq") ? 2.2 : (target.type === "enemy_base" ? 1.5 : 0.7)))
      : 0.6;
    var hitPos = overrideHitPos || {
      x: target.x + (Math.random() - 0.5) * spread,
      y: targetY,
      z: target.z + (Math.random() - 0.5) * spread
    };

    var flashScale = (pKind === "artillery_shell" || pKind === "heavy_shell" || pKind === "rocket" || pKind === "naval_shell")
      ? 1.55
      : (pKind === "air_bomb" || pKind === "torpedo" ? 0.5 : (pKind === "shell" ? 1.3 : 0.7));
    var expSize = getExplosionSizeForProjectile(pKind);
    var splashRad = attacker.splashRadius || 0;
    var attackerTeam = attacker.team;
    var canHitAirSplash = (pKind === "aa_burst");
    var mainDmg = target ? computeDamage(attacker, target) : attacker.damage;

    if (window.BattleFX) {
      if (pKind !== "air_bomb" && pKind !== "torpedo") {
        window.BattleFX.spawnMuzzleFlash(muzzle, flashScale);
      }
      window.BattleFX.spawnProjectile({
        kind: pKind,
        start: muzzle,
        target: hitPos,
        speed: pKind === "aa_burst" ? 64.0 : (attacker.type === "fighter" && target && target.isAir ? 54.0 : attacker.projectileSpeed),
        arcHeight: attacker.arcHeight,
        color: attackerTeam === "player"
          ? (pKind === "aa_burst" ? 0x7dd3fc : (pKind === "rocket" || pKind === "air_rocket" ? 0xf97316 : (isHeavyArc ? 0xffb703 : 0xffe066)))
          : (pKind === "rocket" || pKind === "air_rocket" ? 0xef4444 : (isHeavyArc ? 0xff6b35 : 0xfca5a5)),
        onHit: function (impactPos) {
          if (window.BattleFX) {
            window.BattleFX.spawnExplosion(impactPos, expSize);
          }
          if (target && target.alive && !overrideHitPos) {
            applyDamage(target, mainDmg, attacker, nowSec);
          }
          if (splashRad > 0) {
            for (var i = 0; i < units.length; i++) {
              var other = units[i];
              if (!other.alive || other.isMine || other.team === attackerTeam) continue;
              if (other === target && !overrideHitPos) continue;
              if (other.isAir && !canHitAirSplash) continue;
              if (!other.isAir && canHitAirSplash && target && target.isAir) continue;
              var sdx = other.x - impactPos.x;
              var sdz = other.z - impactPos.z;
              var sDist = Math.sqrt(sdx * sdx + sdz * sdz);
              if (sDist <= splashRad + other.radius * 0.5) {
                var falloff = Math.max(0.3, 1 - sDist / (splashRad + other.radius + 0.5));
                var splashDmg = computeDamage(attacker, other);
                applyDamage(other, Math.round(splashDmg * (overrideHitPos ? 0.9 : 0.52) * falloff), attacker, nowSec);
              }
            }
          }
        }
      });
    } else if (target && target.alive) {
      applyDamage(target, mainDmg, attacker, nowSec);
    }
  }

  function fireAtTarget(attacker, target, nowSec) {
    if (!attacker || !target || !attacker.alive || !target.alive) return;
    attacker.fireCooldown = attacker.fireRate * (0.92 + Math.random() * 0.16);

    if (attacker.model && attacker.model.userData && attacker.model.userData.barrelGroup) {
      attacker.recoilOffset = 0.52;
    }

    if (attacker.salvoCount > 1) {
      attacker.salvoLeft = attacker.salvoCount - 1;
      attacker.salvoTimer = attacker.salvoDelay;
      attacker.salvoTargetPos = {
        x: target.x,
        y: target.isAir ? (target.model.position.y || target.flyHeight) : 0.6,
        z: target.z
      };
      launchSingleProjectile(attacker, target, {
        x: target.x + (Math.random() - 0.5) * 3.0,
        y: attacker.salvoTargetPos.y,
        z: target.z + (Math.random() - 0.5) * 3.0
      }, nowSec);
      return;
    }

    launchSingleProjectile(attacker, target, null, nowSec);
  }

  // ===================== AI TỰ CHIẾN ĐẤU THÔNG MINH (CẬP NHẬT ~3 LẦN/GIÂY) =====================
  function getCounterScore(u, cand) {
    var score = 1.0;
    var cat = cand.category || "infantry";
    if (u.vsMult && typeof u.vsMult[cat] === "number") {
      score *= u.vsMult[cat];
    }

    if (u.type === "infantry" && cand.type === "commando") {
      score *= 2.1;
    } else if (u.type === "commando" && (cand.type === "bunker" || cand.type === "at_gun" || cand.type === "enemy_base" || isArtilleryType(cand.type))) {
      score *= 2.5;
    } else if (u.type === "tank" && (cat === "infantry" || cat === "aa")) {
      score *= 2.0;
    } else if ((u.type === "aa_gun" || u.type === "fighter") && cand.isAir) {
      score *= 3.6;
    } else if (u.type === "helicopter" && (cat === "tank" || cat === "submarine")) {
      score *= 2.4;
    } else if (u.isSubmarine && (cand.isNaval || cat === "carrier")) {
      score *= 3.0;
    } else if (u.type === "destroyer" && (cand.isAir || cand.isBuilding)) {
      score *= 2.0;
    } else if (isArtilleryType(u.type) && (cand.isBuilding || cat === "infantry")) {
      score *= 1.7;
    }

    // Ưu tiên mục tiêu sắp chết để kết liễu nhanh
    if (cand.hp < cand.maxHp * 0.35) score *= 1.25;
    return score;
  }

  function findBestTarget(u, maxRange) {
    var limit = maxRange || 9999;
    var best = null;
    var bestScore = -1;

    for (var i = 0; i < units.length; i++) {
      var cand = units[i];
      if (!cand.alive || cand.isMine || cand.team === u.team) continue;
      if (cand.isAir && !u.canTargetAir) continue;
      var dx = cand.x - u.x;
      var dz = cand.z - u.z;
      var dist = Math.sqrt(dx * dx + dz * dz) - cand.radius;
      if (dist > limit) continue;

      var counter = getCounterScore(u, cand);
      var distFactor = 1 / Math.max(4, dist + 8);
      var inRangeBonus = dist <= u.range ? 1.45 : 1.0;
      var totalScore = counter * distFactor * inRangeBonus;

      if (totalScore > bestScore) {
        bestScore = totalScore;
        best = cand;
      }
    }
    return best;
  }

  function findNearestThreat(u, maxDist) {
    var best = null;
    var bestD = maxDist || 9999;
    for (var i = 0; i < units.length; i++) {
      var cand = units[i];
      if (!cand.alive || cand.isMine || cand.team === u.team || cand.type === "capital") continue;
      var d = Math.hypot(cand.x - u.x, cand.z - u.z) - cand.radius;
      if (d < bestD) {
        bestD = d;
        best = cand;
      }
    }
    return best ? { unit: best, dist: bestD } : null;
  }

  function countNearby(x, z, radius, team, excludeId) {
    var cnt = 0;
    var r2 = radius * radius;
    for (var i = 0; i < units.length; i++) {
      var o = units[i];
      if (!o.alive || o.isMine || o.team !== team || o.id === excludeId) continue;
      var dx = o.x - x;
      var dz = o.z - z;
      if (dx * dx + dz * dz <= r2) cnt++;
    }
    return cnt;
  }

  function findNearestAlly(u, onlyDamagedVehicle) {
    var best = null;
    var bestD = 9999;
    for (var i = 0; i < units.length; i++) {
      var a = units[i];
      if (!a.alive || a === u || a.team !== u.team || a.isMine || a.isBuilding) continue;
      if (onlyDamagedVehicle) {
        if (!a.isVehicle || a.hp >= a.maxHp * 0.92) continue;
      }
      var d = Math.hypot(a.x - u.x, a.z - u.z);
      if (d < bestD) {
        bestD = d;
        best = a;
      }
    }
    return best ? { unit: best, dist: bestD } : null;
  }

  function findNearestEnemyMine(u, maxDist) {
    var best = null;
    var bestD = maxDist || 22;
    for (var i = 0; i < units.length; i++) {
      var m = units[i];
      if (!m.alive || !m.isMine || m.team === u.team) continue;
      var d = Math.hypot(m.x - u.x, m.z - u.z);
      if (d < bestD) {
        bestD = d;
        best = m;
      }
    }
    return best;
  }

  function findPrimaryObjective(u, capital, playerHq) {
    if (u.team === "player") {
      if (battleMode === "defense") {
        return findBestTarget(u, 9999);
      }
      // Ưu tiên căn cứ địch gần nhất trước, xong mới tới Thủ đô
      var bases = getAliveEnemyBases();
      var bestBase = null;
      var bestBD = 9999;
      for (var i = 0; i < bases.length; i++) {
        var d = Math.hypot(bases[i].x - u.x, bases[i].z - u.z);
        if (d < bestBD) {
          bestBD = d;
          bestBase = bases[i];
        }
      }
      if (bestBase && bestBD < 55) return bestBase;
      if (capital && capital.alive) return capital;
      return findBestTarget(u, 9999);
    } else {
      if (battleMode === "defense") {
        if (playerHq && playerHq.alive) return playerHq;
        return findBestTarget(u, 9999);
      }
      return findBestTarget(u, 9999);
    }
  }

  function thinkAI(u, capital, playerHq, nowSec) {
    u.aiAction = "advance";
    u.aiMoveGoal = null;
    u.aiTargetId = null;

    if (u.isBuilding) {
      var bt = findBestTarget(u, u.range + 2);
      if (bt) u.aiTargetId = bt.id;
      return;
    }

    // 1. Tàu đổ bộ chưa thả quân: tự tìm bãi biển gần bờ địch để cập bờ
    if (u.isTransport && !u.hasUnloaded && window.BattleMap && window.BattleMap.hasWater()) {
      u.aiAction = "unload";
      if (window.BattleMap && window.BattleMap.isCoastal4x && window.BattleMap.isCoastal4x() && window.BattlePathfinding) {
        var bSpot = window.BattlePathfinding.getNearestBeach(u.x, u.z);
        u.aiMoveGoal = { x: bSpot.seaX, z: bSpot.seaZ };
      } else {
        var beachX = u.team === "player" ? 22 : -22;
        var beachZ = window.BattleMap.getTerrainType() === "archipelago" ? 11.5 : 8.2;
        u.aiMoveGoal = { x: beachX, z: beachZ };
      }
      var nearT = findBestTarget(u, u.range);
      if (nearT) u.aiTargetId = nearT.id;
      return;
    }

    // 2. Bị đánh phía sau (trong 3.5s gần đây) -> quay lại đỡ ngay
    if (u.lastAttackerId && (nowSec - u.lastHitTime) < 3.5) {
      var attacker = getById(u.lastAttackerId);
      if (attacker && attacker.alive && (!attacker.isAir || u.canTargetAir)) {
        var aDist = Math.hypot(attacker.x - u.x, attacker.z - u.z) - attacker.radius;
        if (aDist <= Math.max(u.range * 1.35, 22)) {
          u.aiTargetId = attacker.id;
          u.aiAction = "attack";
          return;
        }
      }
    }

    // 3. Công binh: ưu tiên gỡ mìn gần nhất, hoặc đi sửa xe đồng minh bị thương
    if (u.canDefuseMine) {
      var mine = findNearestEnemyMine(u, 22);
      if (mine) {
        u.aiAction = "defuse";
        u.aiMoveGoal = { x: mine.x, z: mine.z };
        return;
      }
    }
    if (u.canRepair) {
      var dmgAlly = findNearestAlly(u, true);
      if (dmgAlly && dmgAlly.dist < 28) {
        u.aiAction = "repair";
        u.aiMoveGoal = { x: dmgAlly.unit.x, z: dmgAlly.unit.z };
        var selfDef = findBestTarget(u, u.range);
        if (selfDef) u.aiTargetId = selfDef.id;
        return;
      }
    }

    // 4. Máu thấp (< 28%) -> lùi ra sau tìm vị trí an toàn (không áp dụng cho máy bay)
    if (!u.isAir && u.hp < u.maxHp * 0.28) {
      var threat = findNearestThreat(u, 22);
      if (threat) {
        var rx = u.x - threat.unit.x;
        var rz = u.z - threat.unit.z;
        var rLen = Math.hypot(rx, rz) || 1;
        u.aiAction = "retreat";
        u.aiMoveGoal = { x: u.x + (rx / rLen) * 14, z: u.z + (rz / rLen) * 14 };
        if (threat.dist <= u.range && (!threat.unit.isAir || u.canTargetAir)) {
          u.aiTargetId = threat.unit.id;
        }
        return;
      }
    }

    // 5. Pháo binh tự giữ khoảng cách an toàn khi địch áp sát
    if (isArtilleryType(u.type)) {
      var closeEnemy = findNearestThreat(u, (u.closeRangeThreshold || 12) + 4.5);
      if (closeEnemy) {
        var kx = u.x - closeEnemy.unit.x;
        var kz = u.z - closeEnemy.unit.z;
        var kLen = Math.hypot(kx, kz) || 1;
        u.aiAction = "kite";
        u.aiMoveGoal = { x: u.x + (kx / kLen) * 12, z: u.z + (kz / kLen) * 12 };
        var bestArtTarget = findBestTarget(u, u.range);
        if (bestArtTarget) u.aiTargetId = bestArtTarget.id;
        return;
      }
    }

    // 6. Chọn mục tiêu tốt nhất theo khắc chế
    var searchRange = u.team === "enemy" && battleMode === "attack" && enemyAiStyle === "fortress"
      ? u.aggroRange * 0.95
      : Math.max(u.aggroRange, 34);
    var target = findBestTarget(u, searchRange);

    // 7. Không lao đơn độc vào ổ hỏa lực (>= 2 địch gần mục tiêu mà không có đồng minh đi cùng)
    if (target && !u.isAir && !u.isNaval && u.type !== "heavy_tank") {
      var enemiesAtTarget = countNearby(target.x, target.z, 13, target.team, null);
      var alliesNearMe = countNearby(u.x, u.z, 14, u.team, u.id);
      if (enemiesAtTarget >= 2 && alliesNearMe === 0) {
        var nearestAlly = findNearestAlly(u, false);
        if (nearestAlly && nearestAlly.dist > 10 && nearestAlly.dist < 42) {
          u.aiAction = "regroup";
          u.aiMoveGoal = { x: nearestAlly.unit.x, z: nearestAlly.unit.z };
          if (Math.hypot(target.x - u.x, target.z - u.z) - target.radius <= u.range) {
            u.aiTargetId = target.id;
          }
          return;
        }
      }
    }

    // Áp dụng lệnh Chỉ huy quân chủng (Tấn công / Giữ / Cánh trái / Cánh phải / Rút về / Chiếm cứ điểm)
    if (window.BattleCommanders && window.BattleCommanders.getOrder) {
      var uDom = u.isAir ? "air" : (u.isNaval ? "sea" : "ground");
      var cmdObj = window.BattleCommanders.getTargetObjective ? window.BattleCommanders.getTargetObjective(u.team, uDom) : null;
      if (cmdObj && cmdObj.owner !== u.team) {
        if (target && Math.hypot(target.x - u.x, target.z - u.z) - target.radius <= u.range) {
          u.aiTargetId = target.id;
        }
        u.aiAction = "regroup";
        u.aiMoveGoal = { x: cmdObj.x, z: cmdObj.z };
        return;
      }
      var cmdOrder = window.BattleCommanders.getOrder(u.team, uDom);
      if (cmdOrder === "hold") {
        if (target && Math.hypot(target.x - u.x, target.z - u.z) - target.radius <= u.range) {
          u.aiTargetId = target.id;
          u.aiAction = "attack";
        } else {
          u.aiAction = "regroup";
          u.aiMoveGoal = { x: u.homeX, z: u.homeZ };
        }
        return;
      } else if (cmdOrder === "retreat") {
        u.aiAction = "retreat";
        u.aiMoveGoal = { x: u.homeX, z: u.homeZ };
        if (target && Math.hypot(target.x - u.x, target.z - u.z) - target.radius <= u.range) {
          u.aiTargetId = target.id;
        }
        return;
      } else if (cmdOrder === "left" || cmdOrder === "right") {
        var flankZ = cmdOrder === "left" ? -92 : 92;
        if (!target || Math.hypot(target.x - u.x, target.z - u.z) - target.radius > u.range) {
          u.aiAction = "regroup";
          u.aiMoveGoal = { x: u.team === "player" ? Math.min(140, u.x + 35) : Math.max(-140, u.x - 35), z: flankZ };
          if (target) u.aiTargetId = target.id;
          return;
        }
      }
    }

    // 7b. Bộ binh & Đặc công chủ động đi chiếm/giành lại cứ điểm gần nhất chưa thuộc phe mình
    if ((u.type === "infantry" || u.type === "commando") && window.BattleObjectives && window.BattleObjectives.getNearestUncapturedForTeam) {
      var nearObj = window.BattleObjectives.getNearestUncapturedForTeam(u.team, u.x, u.z);
      if (nearObj && (!target || Math.hypot(nearObj.x - u.x, nearObj.z - u.z) < 75)) {
        u.aiAction = "regroup";
        u.aiMoveGoal = { x: nearObj.x, z: nearObj.z };
        if (target && Math.hypot(target.x - u.x, target.z - u.z) - target.radius <= u.range) {
          u.aiTargetId = target.id;
        }
        return;
      }
    }

    // 8. Hết địch gần -> tiến đến mục tiêu chính (Căn cứ / Thủ đô / Sở chỉ huy) để không đơn vị nào đứng yên vô cớ
    if (!target) {
      target = findPrimaryObjective(u, capital, playerHq);
    }

    if (target) {
      u.aiTargetId = target.id;
      u.aiAction = "attack";
    }
  }

  // Điều hướng né vật cản & đi đúng tâm cầu hẹp trên bản đồ Quần đảo
  function getSteeredWaypoint(u, tx, tz, dt) {
    if (u.isAir) return { x: tx, z: tz };
    if (window.BattlePathfinding && window.BattlePathfinding.isReady && window.BattlePathfinding.isReady()) {
      var dom = u.deepWaterOnly ? "deep_sea" : (u.isNaval ? "sea" : "ground");
      u.pathTimer = (u.pathTimer || 0) - (dt || 0.016);
      var goalMoved = Math.hypot((u.pathGoalX || 0) - tx, (u.pathGoalZ || 0) - tz) > 10.0;
      if (!u.pathWaypoints || u.pathWaypoints.length === 0 || u.pathTimer <= 0 || goalMoved) {
        u.pathWaypoints = window.BattlePathfinding.findPath(u.x, u.z, tx, tz, dom);
        u.pathIndex = 0;
        u.pathTimer = 0.85 + Math.random() * 0.35;
        u.pathGoalX = tx;
        u.pathGoalZ = tz;
      }
      while (u.pathWaypoints && u.pathIndex < u.pathWaypoints.length - 1) {
        var pCur = u.pathWaypoints[u.pathIndex];
        if (Math.hypot(pCur.x - u.x, pCur.z - u.z) < 4.2) {
          u.pathIndex++;
        } else {
          break;
        }
      }
      if (u.pathWaypoints && u.pathIndex < u.pathWaypoints.length) {
        return u.pathWaypoints[u.pathIndex];
      }
      return { x: tx, z: tz };
    }
    if (u.isNaval) return { x: tx, z: tz };

    // 1. Xử lý đi qua 2 cầu hẹp trên bản đồ Quần đảo (z = -2.5)
    if (window.BattleMap && window.BattleMap.getTerrainType && window.BattleMap.getTerrainType() === "archipelago") {
      var bridgeZ = -2.5;
      var crossingLeft = (u.x < -27 && tx > -15) || (u.x > -15 && tx < -27);
      var crossingRight = (u.x < 11 && tx > 21) || (u.x > 21 && tx < 11);
      if (crossingLeft && Math.abs(u.z - bridgeZ) > 2.6) {
        return { x: u.x < -21 ? -27.5 : -14.5, z: bridgeZ };
      }
      if (crossingRight && Math.abs(u.z - bridgeZ) > 2.6) {
        return { x: u.x < 17 ? 11.5 : 22.5, z: bridgeZ };
      }
    }

    // 2. Né vật cản phía trước (đồi, đá)
    var obs = (window.BattleMap && window.BattleMap.getObstacles) ? window.BattleMap.getObstacles() : [];
    var dx = tx - u.x;
    var dz = tz - u.z;
    var dist = Math.hypot(dx, dz);
    if (dist > 1.0 && obs.length > 0) {
      var nx = dx / dist;
      var nz = dz / dist;
      for (var i = 0; i < obs.length; i++) {
        var ob = obs[i];
        var ox = ob.x - u.x;
        var oz = ob.z - u.z;
        var proj = ox * nx + oz * nz;
        if (proj <= 0 || proj >= dist) continue;
        var perpX = ox - nx * proj;
        var perpZ = oz - nz * proj;
        var perpDist = Math.hypot(perpX, perpZ);
        var safeR = ob.radius + u.radius + 1.4;
        if (perpDist < safeR) {
          var side = (ox * nz - oz * nx) >= 0 ? 1 : -1;
          return {
            x: ob.x + (-nz * side) * (safeR + 1.8),
            z: ob.z + (nx * side) * (safeR + 1.8)
          };
        }
      }
    }

    return { x: tx, z: tz };
  }

  function aimAt(u, target, dt) {
    var dx = target.x - u.x;
    var dz = target.z - u.z;
    var worldAngle = Math.atan2(dx, dz);

    if (u.model && u.model.userData && u.model.userData.turret) {
      var turret = u.model.userData.turret;
      var localDesired = worldAngle - u.rotY;
      turret.rotation.y = lerpAngle(turret.rotation.y, localDesired, dt * 6.5);
    } else if (!u.isBuilding) {
      u.rotY = lerpAngle(u.rotY, worldAngle, dt * 7.0);
      u.model.rotation.y = u.rotY;
    }
  }

  function moveUnitToward(u, rawTx, rawTz, dt) {
    if (u.isBuilding || u.speed <= 0) return false;

    var wp = u.unstickGoal ? u.unstickGoal : getSteeredWaypoint(u, rawTx, rawTz, dt);
    var dx = wp.x - u.x;
    var dz = wp.z - u.z;
    var dist = Math.sqrt(dx * dx + dz * dz);
    if (dist < 0.45) {
      if (u.unstickGoal) u.unstickGoal = null;
      return false;
    }

    var dirX = dx / dist;
    var dirZ = dz / dist;

    var sepX = 0;
    var sepZ = 0;
    for (var i = 0; i < units.length; i++) {
      var other = units[i];
      if (!other.alive || other === u || other.isMine) continue;
      if (Boolean(other.isAir) !== Boolean(u.isAir)) continue;
      if (Boolean(other.isNaval) !== Boolean(u.isNaval)) continue;
      var ox = u.x - other.x;
      var oz = u.z - other.z;
      var minSep = u.radius + other.radius + (u.isAir ? 1.8 : (u.isNaval ? 1.2 : 0.45));
      var dSq = ox * ox + oz * oz;
      if (dSq > 0.0001 && dSq < minSep * minSep) {
        var d = Math.sqrt(dSq);
        var push = (minSep - d) / minSep;
        sepX += (ox / d) * push * 2.2;
        sepZ += (oz / d) * push * 2.2;
      }
    }

    var vx = dirX * u.speed + sepX;
    var vz = dirZ * u.speed + sepZ;
    var vLen = Math.sqrt(vx * vx + vz * vz) || 1;
    var step = Math.min(dist, u.speed * dt);

    var nextX = u.x + (vx / vLen) * step;
    var nextZ = u.z + (vz / vLen) * step;
    var resolved;
    if (u.isAir) {
      resolved = window.BattleMap.clampToMap(nextX, nextZ, u.radius);
    } else if (u.isNaval) {
      resolved = window.BattleMap.resolveNavalMove(nextX, nextZ, u.radius, u.x, u.z);
    } else {
      resolved = window.BattleMap.resolveObstaclePush(nextX, nextZ, u.radius, u.x, u.z);
    }

    u.x = resolved.x;
    u.z = resolved.z;
    resolveHardUnitSeparation(u);
    if (!u.isAir && !u.isNaval && window.BattleMap && window.BattleMap.getHeightAt) {
      u.baseY = window.BattleMap.getHeightAt(u.x, u.z);
    }
    u.root.position.set(u.x, u.baseY, u.z);
    // Vệt bọt nước sau tàu khi chạy trên biển
    if (u.isNaval && window.BattleFX && Math.random() < dt * 8.5) {
      window.BattleFX.spawnDamageSmoke({ x: u.x - Math.sin(u.rotY) * 2.2, y: 0.14, z: u.z - Math.cos(u.rotY) * 2.2 });
    }

    // Kẹt quá 3 giây thì xóa đường cũ và tìm đường A* lại
    u.stuckCheckTimer += dt;
    if (u.stuckCheckTimer >= 1.0) {
      var movedDist = Math.hypot(u.x - u.lastCheckX, u.z - u.lastCheckZ);
      u.lastCheckX = u.x;
      u.lastCheckZ = u.z;
      u.stuckCheckTimer = 0;
      if (movedDist < 0.55 && !u.isAir) {
        u.stuckDuration = (u.stuckDuration || 0) + 1.0;
        if (u.stuckDuration >= 3.0) {
          u.stuckDuration = 0;
          u.pathWaypoints = null;
          u.pathTimer = 0;
          u.unstickGoal = null;
        }
      } else {
        u.stuckDuration = 0;
        u.unstickGoal = null;
      }
    }

    var moveAngle = Math.atan2(vx, vz);
    var prevRot = u.rotY;
    u.rotY = lerpAngle(u.rotY, moveAngle, dt * (u.isAir ? 4.8 : (u.isNaval ? 3.2 : 6.0)));
    u.model.rotation.y = u.rotY;

    if (u.isAir) {
      var turnDiff = u.rotY - prevRot;
      while (turnDiff > Math.PI) turnDiff -= Math.PI * 2;
      while (turnDiff < -Math.PI) turnDiff += Math.PI * 2;
      var targetRoll = Math.max(-0.42, Math.min(0.42, -turnDiff * 4.5));
      u.model.rotation.z += (targetRoll - u.model.rotation.z) * Math.min(1, dt * 6.0);
      var targetPitch = u.type === "helicopter" ? 0.14 : 0.04;
      u.model.rotation.x += (targetPitch - u.model.rotation.x) * Math.min(1, dt * 5.0);
    }

    if (isSquadType(u.type) && u.model.userData && u.model.userData.soldiers) {
      u.walkPhase += dt * (u.type === "commando" ? 12.0 : 9.5);
      var swing = Math.sin(u.walkPhase) * 0.58;
      var soldiers = u.model.userData.soldiers;
      for (var s = 0; s < soldiers.length; s++) {
        var sud = soldiers[s].userData;
        if (sud.leftLeg) sud.leftLeg.rotation.x = swing;
        if (sud.rightLeg) sud.rightLeg.rotation.x = -swing;
        if (sud.leftArm) sud.leftArm.rotation.x = -swing * 0.7;
        if (sud.rightArm) sud.rightArm.rotation.x = swing * 0.35;
      }
    }

    if (u.isVehicle && u.model.userData && u.model.userData.wheels) {
      var wheels = u.model.userData.wheels;
      for (var w = 0; w < wheels.length; w++) {
        wheels[w].rotation.x += step * 1.4;
      }
    }
    return true;
  }

  function resetSoldierPose(u) {
    if (!u || !isSquadType(u.type) || !u.model || !u.model.userData || !u.model.userData.soldiers) return;
    var soldiers = u.model.userData.soldiers;
    for (var s = 0; s < soldiers.length; s++) {
      var sud = soldiers[s].userData;
      if (sud.leftLeg) sud.leftLeg.rotation.x = 0;
      if (sud.rightLeg) sud.rightLeg.rotation.x = 0;
      if (sud.leftArm) sud.leftArm.rotation.x = 0;
      if (sud.rightArm) sud.rightArm.rotation.x = 0;
    }
  }

  function updateVisualsOnly(dt, elapsedSec) {
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      if (!u.alive) continue;

      if (u.isAir && u.model) {
        var ud = u.model.userData || {};
        if (ud.mainRotor) ud.mainRotor.rotation.y += Math.max(dt, 0.016) * 20.0;
        if (ud.tailRotor) ud.tailRotor.rotation.x += Math.max(dt, 0.016) * 28.0;
        if (ud.props) {
          for (var pr = 0; pr < ud.props.length; pr++) {
            ud.props[pr].rotation.z += Math.max(dt, 0.016) * 26.0;
          }
        }
        if (ud.afterburners) {
          var flick = 0.85 + Math.sin(elapsedSec * 36 + i) * 0.28;
          for (var af = 0; af < ud.afterburners.length; af++) {
            ud.afterburners[af].scale.set(1, flick, 1);
          }
        }
        var gH = (window.BattleMap && window.BattleMap.getHeightAt) ? window.BattleMap.getHeightAt(u.x, u.z) : 0;
        var minAirY = gH + (u.type === "fighter" ? 9.5 : 7.5);
        var desiredAirY = Math.max(u.flyHeight, minAirY) + Math.sin(elapsedSec * (u.type === "helicopter" ? 3.2 : 2.1) + u.bobPhase) * 0.26;
        u.model.position.y += (desiredAirY - u.model.position.y) * Math.min(1, Math.max(dt, 0.016) * 5.0);
        if (u.shadowMesh) {
          u.shadowMesh.position.y = gH + 0.36;
        }
      } else if (u.isNaval && u.model) {
        u.model.position.y = Math.sin(elapsedSec * 2.2 + u.bobPhase) * 0.08;
        u.model.rotation.z = Math.sin(elapsedSec * 1.6 + u.bobPhase) * 0.03;
      }

      if (u.flagRef && u.flagRef.cloth) {
        u.flagRef.cloth.rotation.y = Math.sin(elapsedSec * 4.5 + i) * 0.18;
      }

      if (u.recoilOffset > 0 && u.model && u.model.userData && u.model.userData.barrelGroup) {
        u.recoilOffset = Math.max(0, u.recoilOffset - dt * 1.9);
        var baseZ = u.type === "heavy_tank" ? 1.1 : (u.type === "at_gun" ? 0.45 : (u.isNaval ? 0.32 : 0.95));
        u.model.userData.barrelGroup.position.z = baseZ - u.recoilOffset;
      }

      if (u.isMine && u.detected && u.model && u.model.userData && u.model.userData.warnRing) {
        u.model.userData.warnRing.visible = true;
        var mPulse = 0.95 + Math.sin(elapsedSec * 7.5 + i) * 0.12;
        u.model.userData.warnRing.scale.set(mPulse, mPulse, 1);
      }
    }
  }

  function handleEngineerAbilities(eng, dt) {
    if (eng.defuseCooldown > 0) eng.defuseCooldown = Math.max(0, eng.defuseCooldown - dt);
    if (eng.repairCooldown > 0) eng.repairCooldown = Math.max(0, eng.repairCooldown - dt);

    if (eng.canDefuseMine || eng.canDetectMine) {
      for (var m = 0; m < units.length; m++) {
        var mine = units[m];
        if (!mine.alive || !mine.isMine || mine.team === eng.team) continue;
        var mdx = mine.x - eng.x;
        var mdz = mine.z - eng.z;
        var md = Math.sqrt(mdx * mdx + mdz * mdz);
        if (md <= eng.mineDetectRange) {
          mine.detected = true;
          if (mine.model && mine.model.userData && mine.model.userData.warnRing) {
            mine.model.userData.warnRing.visible = true;
          }
        }
        if (eng.canDefuseMine && md <= eng.mineDefuseRange && eng.defuseCooldown <= 0) {
          mine.alive = false;
          mine.root.visible = false;
          eng.defuseCooldown = eng.mineDefuseRate;
          if (window.BattleFX && window.BattleFX.spawnDefuseEffect) {
            window.BattleFX.spawnDefuseEffect({ x: mine.x, y: 0.3, z: mine.z });
          }
          break;
        }
      }
    }

    if (eng.canRepair && eng.repairCooldown <= 0) {
      var bestAlly = null;
      var lowestRatio = 0.99;
      for (var a = 0; a < units.length; a++) {
        var ally = units[a];
        if (!ally.alive || ally === eng || ally.team !== eng.team || !ally.isVehicle) continue;
        if (ally.hp >= ally.maxHp) continue;
        var adx = ally.x - eng.x;
        var adz = ally.z - eng.z;
        if (adx * adx + adz * adz <= eng.repairRange * eng.repairRange) {
          var ratio = ally.hp / Math.max(1, ally.maxHp);
          if (ratio < lowestRatio) {
            lowestRatio = ratio;
            bestAlly = ally;
          }
        }
      }
      if (bestAlly) {
        bestAlly.hp = Math.min(bestAlly.maxHp, bestAlly.hp + eng.repairAmount);
        eng.repairCooldown = eng.repairCooldownMax;
        if (window.BattleFX && window.BattleFX.spawnRepairEffect) {
          window.BattleFX.spawnRepairEffect({ x: bestAlly.x, y: 1.0, z: bestAlly.z });
        }
      }
    }
  }

  function updateCombat(dt, elapsedSec) {
    computeAirSuperiority();
    updateVisualsOnly(dt, elapsedSec);

    var capital = getCapital();
    var playerHq = getPlayerHQ();

    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      if (!u.alive) continue;

      if (u.isMine) {
        for (var j = 0; j < units.length; j++) {
          var stepper = units[j];
          if (!stepper.alive || stepper.isMine || stepper.isBuilding || stepper.isAir || stepper.isNaval || stepper.team === u.team) continue;
          if (stepper.canDefuseMine) continue;
          var sdx = stepper.x - u.x;
          var sdz = stepper.z - u.z;
          var trig = (u.triggerRadius || 2.6) + stepper.radius * 0.4;
          if (sdx * sdx + sdz * sdz <= trig * trig) {
            detonateMine(u);
            break;
          }
        }
        continue;
      }

      if (u.fireCooldown > 0) u.fireCooldown = Math.max(0, u.fireCooldown - dt);

      if (u.salvoLeft > 0 && u.salvoTargetPos) {
        u.salvoTimer -= dt;
        if (u.salvoTimer <= 0) {
          u.salvoTimer = u.salvoDelay;
          u.salvoLeft--;
          launchSingleProjectile(u, null, {
            x: u.salvoTargetPos.x + (Math.random() - 0.5) * 4.0,
            y: typeof u.salvoTargetPos.y === "number" ? u.salvoTargetPos.y : 0.6,
            z: u.salvoTargetPos.z + (Math.random() - 0.5) * 4.0
          }, elapsedSec);
        }
      }

      if (u.canDefuseMine || u.canRepair || u.canDetectMine) {
        handleEngineerAbilities(u, dt);
      }

      if (u.isTransport && !u.hasUnloaded) {
        tryUnloadLandingCraft(u);
      }
      // Tàu sân bay phóng máy bay cất cánh tuần tự từ boong
      if (u.isCarrier && u.deckAircraft && u.deckAircraft.length > 0 && dt > 0) {
        u.launchTimer -= dt;
        if (u.launchTimer <= 0) {
          u.launchTimer = u.launchInterval;
          var airType = u.deckAircraft.shift();
          var launched = spawn({
            type: airType, team: u.team, x: u.x, z: u.z, rotY: u.rotY,
            isDisembarked: true, isReinforcement: true
          });
          if (launched && u.deckAircraft.length === 0 && u.model && u.model.userData && u.model.userData.deckJets) {
            u.model.userData.deckJets.visible = false;
          }
        }
      }

      // Bốc khói khi dưới 50% máu
      if (u.hp < u.maxHp * 0.5) {
        u.smokeTimer -= dt;
        if (u.smokeTimer <= 0) {
          u.smokeTimer = (u.type === "capital" || u.type === "player_hq") ? 0.32 : (u.isBuilding ? 0.42 : 0.55);
          if (window.BattleFX) {
            var smokeY = u.isAir
              ? (u.model.position.y || u.flyHeight)
              : ((u.type === "capital" || u.type === "player_hq") ? 3.8 : (u.type === "enemy_base" ? 2.6 : 1.25));
            window.BattleFX.spawnDamageSmoke({ x: u.x, y: smokeY, z: u.z });
          }
        }
      }

      if (u.type === "capital") continue;

      // Cập nhật quyết định AI định kỳ (~3 lần/giây) khi không có lệnh thủ công
      u.aiTimer -= dt;
      if (u.aiTimer <= 0) {
        u.aiTimer = 0.28 + Math.random() * 0.1;
        if (!u.moveTarget && !u.orderTargetId) {
          thinkAI(u, capital, playerHq, elapsedSec);
        }
      }

      // Xác định mục tiêu hiện tại (ưu tiên lệnh thủ công nếu có)
      var target = null;
      if (u.orderTargetId) {
        var ordered = getById(u.orderTargetId);
        if (ordered && ordered.alive && (!ordered.isAir || u.canTargetAir)) {
          target = ordered;
        } else {
          u.orderTargetId = null;
          thinkAI(u, capital, playerHq, elapsedSec);
        }
      }
      if (!target && u.aiTargetId) {
        var aiT = getById(u.aiTargetId);
        if (aiT && aiT.alive) target = aiT;
        else u.aiTargetId = null;
      }

      var moved = false;

      // Ưu tiên 1: Lệnh di chuyển thủ công từ người chơi
      if (u.moveTarget) {
        var mdx = u.moveTarget.x - u.x;
        var mdz = u.moveTarget.z - u.z;
        if (mdx * mdx + mdz * mdz < 2.2) {
          u.moveTarget = null;
          u.unstickGoal = null;
          thinkAI(u, capital, playerHq, elapsedSec);
        } else {
          moved = moveUnitToward(u, u.moveTarget.x, u.moveTarget.z, dt);
        }

        if (target) {
          var tDist = Math.hypot(target.x - u.x, target.z - u.z) - target.radius;
          if (tDist <= u.range) {
            aimAt(u, target, dt);
            if (u.fireCooldown <= 0) fireAtTarget(u, target, elapsedSec);
          }
        }
      } else if (u.aiMoveGoal && (u.aiAction === "retreat" || u.aiAction === "kite" || u.aiAction === "defuse" || u.aiAction === "repair" || u.aiAction === "regroup" || u.aiAction === "unload")) {
        // Ưu tiên 2: Di chuyển chiến thuật của AI (lùi, giữ cự ly pháo, gỡ mìn, sửa xe, tập hợp, đổ bộ)
        moved = moveUnitToward(u, u.aiMoveGoal.x, u.aiMoveGoal.z, dt);
        if (u.aiAction === "unload") tryUnloadLandingCraft(u);
        if (target) {
          var kDist = Math.hypot(target.x - u.x, target.z - u.z) - target.radius;
          if (kDist <= u.range) {
            aimAt(u, target, dt);
            if (u.fireCooldown <= 0) fireAtTarget(u, target, elapsedSec);
          }
        }
      } else if (target) {
        // Ưu tiên 3: Tiến công & giao chiến mục tiêu
        var distToEdge = Math.hypot(target.x - u.x, target.z - u.z) - target.radius;
        if (distToEdge <= u.range) {
          if (u.type === "fighter") {
            var curAng = Math.atan2(u.z - target.z, u.x - target.x);
            var orbitAng = curAng + u.orbitDir * 0.55;
            var orbitR = Math.max(12.0, Math.min(20.0, u.range * 0.68));
            moved = moveUnitToward(u, target.x + Math.cos(orbitAng) * orbitR, target.z + Math.sin(orbitAng) * orbitR, dt);
          } else {
            aimAt(u, target, dt);
          }
          if (u.fireCooldown <= 0) {
            fireAtTarget(u, target, elapsedSec);
          }
        } else if (!u.isBuilding) {
          moved = moveUnitToward(u, target.x, target.z, dt);
          if (!u.isAir && !u.isNaval) aimAt(u, target, dt);
        }
      }

      if (u.isAir && !moved && u.model) {
        u.model.rotation.z *= Math.max(0, 1 - dt * 5.0);
        u.model.rotation.x *= Math.max(0, 1 - dt * 5.0);
      }
      if (!moved) {
        resetSoldierPose(u);
      }
    }
  }

  function getPlayerSurvivorCounts() {
    var counts = {};
    var allowed = (window.GameConfig && window.GameConfig.BATTLE && window.GameConfig.BATTLE.ALLOWED_UNITS) || ["infantry", "tank"];
    for (var a = 0; a < allowed.length; a++) {
      counts[allowed[a]] = 0;
    }
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      if (u.alive && u.team === "player" && !u.isBuilding && !u.isMine && !u.isDisembarked) {
        counts[u.type] = (counts[u.type] || 0) + 1;
      }
    }
    return counts;
  }

  return {
    init: init,
    clear: clear,
    setBattleContext: setBattleContext,
    setOnUnitDestroyed: setOnUnitDestroyed,
    spawn: spawn,
    getById: getById,
    getAll: getAll,
    getAliveByTeam: getAliveByTeam,
    getAliveMobileByTeam: getAliveMobileByTeam,
    getCapital: getCapital,
    getPlayerHQ: getPlayerHQ,
    getAliveEnemyBases: getAliveEnemyBases,
    getEnemyBaseStatus: getEnemyBaseStatus,
    getAliveEnemySpawnPoints: getAliveEnemySpawnPoints,
    getAliveCommandPoints: getAliveCommandPoints,
    getAirSuperiorityStatus: getAirSuperiorityStatus,
    isAirType: isAirType,
    isNavalType: isNavalType,
    clearSelection: clearSelection,
    setSelected: setSelected,
    selectByDomain: selectByDomain,
    selectByFilter: selectByFilter,
    getSelectedPlayerUnits: getSelectedPlayerUnits,
    repositionUnit: repositionUnit,
    commandMove: commandMove,
    commandAttack: commandAttack,
    applyDirectDamage: applyDirectDamage,
    updateVisualsOnly: updateVisualsOnly,
    updateCombat: updateCombat,
    getPlayerSurvivorCounts: getPlayerSurvivorCounts
  };
})();
