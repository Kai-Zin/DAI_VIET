// Tạo mô hình 3D quân sự bằng khối cơ bản cho cả Quân khu (giao thông) và Trận đánh (GĐ1-GĐ4B):
// - Phương tiện Quân khu: truck, jeep, tank, apc, spg, mlrs, fuel, ambulance, icbm, helicopter, plane, squad
// - Chiến đấu (phe ta & phe địch):
//   + Lục quân (10): infantry, commando, engineer, apc, tank, heavy_tank, howitzer, spg, mlrs, aa_gun
//   + Không quân (3): uav, helicopter, fighter
//   + Hải quân (5): landing_craft, patrol_boat, warship, submarine, destroyer
window.VehicleModels = (function () {
  var mats = null;

  function getMats() {
    if (mats) return mats;
    mats = {
      oliveDark: new THREE.MeshLambertMaterial({ color: 0x454f38 }),
      oliveMain: new THREE.MeshLambertMaterial({ color: 0x556143 }),
      oliveLight: new THREE.MeshLambertMaterial({ color: 0x677452 }),
      uniform: new THREE.MeshLambertMaterial({ color: 0x445738 }),
      helmet: new THREE.MeshLambertMaterial({ color: 0x33442a }),
      commandoUniform: new THREE.MeshLambertMaterial({ color: 0x263324 }),
      commandoBeret: new THREE.MeshLambertMaterial({ color: 0x8f1d1d }),
      engineerVest: new THREE.MeshLambertMaterial({ color: 0xd99b26 }),

      enemyDark: new THREE.MeshLambertMaterial({ color: 0x3e3a38 }),
      enemyMain: new THREE.MeshLambertMaterial({ color: 0x59534e }),
      enemyLight: new THREE.MeshLambertMaterial({ color: 0x6e665f }),
      enemyStripe: new THREE.MeshLambertMaterial({ color: 0x9e2a2b }),
      enemyUniform: new THREE.MeshLambertMaterial({ color: 0x5c4f47 }),
      enemyHelmet: new THREE.MeshLambertMaterial({ color: 0x3d3530 }),
      enemyCommando: new THREE.MeshLambertMaterial({ color: 0x2b2524 }),

      // Vật liệu Hải quân (ta: xám xanh hải quân; địch: xám thép tối + vạch đỏ)
      navalHull: new THREE.MeshLambertMaterial({ color: 0x5d6e7a }),
      navalDeck: new THREE.MeshLambertMaterial({ color: 0x3e4c56 }),
      navalDark: new THREE.MeshLambertMaterial({ color: 0x283238 }),
      navalEnemyHull: new THREE.MeshLambertMaterial({ color: 0x484344 }),
      navalEnemyDeck: new THREE.MeshLambertMaterial({ color: 0x302b2c }),
      subPlayer: new THREE.MeshLambertMaterial({ color: 0x1e2c35 }),
      subEnemy: new THREE.MeshLambertMaterial({ color: 0x2a2325 }),
      wakeFoam: new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.65 }),

      metalDark: new THREE.MeshLambertMaterial({ color: 0x2d3130 }),
      metalGrey: new THREE.MeshLambertMaterial({ color: 0x5a605e }),
      tire: new THREE.MeshLambertMaterial({ color: 0x1e2020 }),
      hub: new THREE.MeshLambertMaterial({ color: 0x636866 }),
      glass: new THREE.MeshLambertMaterial({ color: 0x20323a }),
      canvas: new THREE.MeshLambertMaterial({ color: 0x6f7354 }),
      whiteBody: new THREE.MeshLambertMaterial({ color: 0xe2e4e0 }),
      redCross: new THREE.MeshLambertMaterial({ color: 0xc82828 }),
      fuelTank: new THREE.MeshLambertMaterial({ color: 0xc8c3b2 }),
      fuelStripe: new THREE.MeshLambertMaterial({ color: 0xb84a27 }),
      missileBody: new THREE.MeshLambertMaterial({ color: 0x3d4834 }),
      missileTip: new THREE.MeshLambertMaterial({ color: 0xb53228 }),
      starGold: new THREE.MeshBasicMaterial({ color: 0xf4d03f }),
      headlight: new THREE.MeshBasicMaterial({ color: 0xfff5c2 }),
      taillight: new THREE.MeshBasicMaterial({ color: 0xd63636 }),
      beaconAmber: new THREE.MeshBasicMaterial({ color: 0xffb703 }),
      skin: new THREE.MeshLambertMaterial({ color: 0xdcb48a }),
      boots: new THREE.MeshLambertMaterial({ color: 0x242625 }),
      planeBody: new THREE.MeshLambertMaterial({ color: 0x6d777c }),
      planeDark: new THREE.MeshLambertMaterial({ color: 0x3b4347 }),
      heliBody: new THREE.MeshLambertMaterial({ color: 0x424d39 }),
      uavBody: new THREE.MeshLambertMaterial({ color: 0xd8dee4 }),
      enemyAirBody: new THREE.MeshLambertMaterial({ color: 0x4b4646 }),
      enemyAirDark: new THREE.MeshLambertMaterial({ color: 0x2b2829 }),
      afterburner: new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
      enemyAfterburner: new THREE.MeshBasicMaterial({ color: 0xf97316 })
    };
    return mats;
  }

  function box(w, h, d, mat, x, y, z, shadow) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = shadow !== false;
    m.receiveShadow = true;
    return m;
  }

  function cyl(rt, rb, h, segs, mat, x, y, z, shadow) {
    var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs || 8), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = shadow !== false;
    m.receiveShadow = true;
    return m;
  }

  function addWheelPair(parent, halfWidth, radius, width, zPos) {
    var M = getMats();
    var sides = [-halfWidth, halfWidth];
    for (var i = 0; i < sides.length; i++) {
      var w = cyl(radius, radius, width, 10, M.tire, sides[i], radius, zPos, false);
      w.rotation.z = Math.PI / 2;
      parent.add(w);
      var h = cyl(radius * 0.48, radius * 0.48, width + 0.04, 8, M.hub, sides[i], radius, zPos, false);
      h.rotation.z = Math.PI / 2;
      parent.add(h);
    }
  }

  function addLights(parent, xOff, frontY, frontZ, backY, backZ) {
    var M = getMats();
    parent.add(box(0.2, 0.14, 0.08, M.headlight, -xOff, frontY, frontZ, false));
    parent.add(box(0.2, 0.14, 0.08, M.headlight, xOff, frontY, frontZ, false));
    parent.add(box(0.2, 0.14, 0.08, M.taillight, -xOff, backY, backZ, false));
    parent.add(box(0.2, 0.14, 0.08, M.taillight, xOff, backY, backZ, false));
  }

  function addTracks(parent, halfWidth, trackLen, trackH, trackW, wheelCount, trackMat, wheelOutList) {
    var M = getMats();
    var sides = [-halfWidth, halfWidth];
    for (var s = 0; s < sides.length; s++) {
      var sx = sides[s];
      parent.add(box(trackW, trackH, trackLen, M.tire, sx, trackH * 0.52, 0));
      parent.add(box(trackW + 0.06, 0.12, trackLen + 0.14, trackMat, sx, trackH + 0.04, 0));

      var n = wheelCount || 5;
      for (var i = 0; i < n; i++) {
        var wz = -trackLen * 0.4 + (i / Math.max(1, n - 1)) * (trackLen * 0.8);
        var wh = cyl(trackH * 0.36, trackH * 0.36, trackW + 0.06, 8, M.hub, sx, trackH * 0.42, wz, false);
        wh.rotation.z = Math.PI / 2;
        parent.add(wh);
        if (wheelOutList) wheelOutList.push(wh);
      }
    }
  }

  function createTruck() {
    var M = getMats();
    var g = new THREE.Group();
    g.add(box(1.56, 0.28, 4.15, M.metalDark, 0, 0.46, 0));
    g.add(box(1.56, 1.05, 1.25, M.oliveMain, 0, 1.12, 1.35));
    g.add(box(1.42, 0.42, 0.08, M.glass, 0, 1.32, 1.98, false));
    g.add(box(1.62, 0.12, 1.3, M.oliveDark, 0, 1.68, 1.35));
    g.add(box(1.62, 0.56, 2.55, M.oliveDark, 0, 0.92, -0.68));
    g.add(box(1.56, 0.88, 2.48, M.canvas, 0, 1.56, -0.68));
    addWheelPair(g, 0.82, 0.36, 0.26, 1.32);
    addWheelPair(g, 0.82, 0.36, 0.26, -0.42);
    addWheelPair(g, 0.82, 0.36, 0.26, -1.36);
    addLights(g, 0.55, 0.78, 2.02, 0.65, -2.06);
    g.userData.vehicleType = "truck";
    g.userData.isTracked = false;
    g.userData.length = 4.4;
    return g;
  }

  function createJeep() {
    var M = getMats();
    var g = new THREE.Group();
    g.add(box(1.36, 0.44, 2.55, M.oliveMain, 0, 0.52, 0));
    g.add(box(1.26, 0.54, 1.25, M.oliveDark, 0, 1.0, -0.25));
    g.add(box(1.14, 0.34, 0.08, M.glass, 0, 1.02, 0.38, false));
    g.add(box(1.24, 0.18, 0.85, M.oliveLight, 0, 0.78, 0.82));
    addWheelPair(g, 0.72, 0.3, 0.22, 0.82);
    addWheelPair(g, 0.72, 0.3, 0.22, -0.82);
    addLights(g, 0.46, 0.58, 1.3, 0.58, -1.3);
    g.userData.vehicleType = "jeep";
    g.userData.isTracked = false;
    g.userData.length = 2.8;
    return g;
  }

  function createTank(isEnemy) {
    var M = getMats();
    var cMain = isEnemy ? M.enemyMain : M.oliveMain;
    var cDark = isEnemy ? M.enemyDark : M.oliveDark;
    var cLight = isEnemy ? M.enemyLight : M.oliveLight;
    var g = new THREE.Group();
    var wheels = [];

    addTracks(g, 0.96, 3.85, 0.62, 0.46, 5, cDark, wheels);
    g.add(box(1.66, 0.54, 3.65, cMain, 0, 0.65, -0.05));
    var glacis = box(1.6, 0.24, 0.95, cLight, 0, 0.78, 1.52);
    glacis.rotation.x = 0.35;
    g.add(glacis);
    if (isEnemy) {
      g.add(box(1.7, 0.14, 0.32, M.enemyStripe, 0, 0.84, 1.32, false));
    }

    var turret = new THREE.Group();
    turret.position.set(0, 1.18, 0.1);
    turret.add(box(1.42, 0.52, 1.72, cMain, 0, 0, 0));
    turret.add(box(1.15, 0.16, 1.35, cLight, 0, 0.32, -0.08));
    turret.add(box(0.46, 0.32, 0.48, cDark, 0, 0.04, 0.92));
    if (isEnemy) {
      turret.add(box(1.46, 0.14, 0.34, M.enemyStripe, 0, 0.06, -0.35, false));
    }

    var barrelGroup = new THREE.Group();
    barrelGroup.position.set(0, 0.04, 0.95);
    var barrel = cyl(0.08, 0.105, 2.55, 8, M.metalDark, 0, 0, 1.28);
    barrel.rotation.x = Math.PI / 2;
    barrelGroup.add(barrel);
    barrelGroup.add(box(0.24, 0.18, 0.3, M.metalGrey, 0, 0, 2.55));
    turret.add(barrelGroup);
    g.add(turret);

    g.userData.turret = turret;
    g.userData.barrelGroup = barrelGroup;
    g.userData.wheels = wheels;
    g.userData.vehicleType = "tank";
    g.userData.isTracked = true;
    g.userData.length = 4.6;
    return g;
  }

  function createAPC(isEnemy) {
    var M = getMats();
    var cMain = isEnemy ? M.enemyMain : M.oliveMain;
    var cDark = isEnemy ? M.enemyDark : M.oliveDark;
    var cLight = isEnemy ? M.enemyLight : M.oliveLight;
    var g = new THREE.Group();

    g.add(box(1.76, 0.58, 4.1, cMain, 0, 0.72, 0));
    g.add(box(1.6, 0.48, 3.25, cLight, 0, 1.22, -0.25));
    var nose = box(1.56, 0.44, 0.92, cMain, 0, 1.02, 1.72);
    nose.rotation.x = 0.42;
    g.add(nose);
    g.add(box(0.42, 0.18, 0.08, M.glass, -0.34, 1.22, 1.4, false));
    g.add(box(0.42, 0.18, 0.08, M.glass, 0.34, 1.22, 1.4, false));
    if (isEnemy) {
      g.add(box(1.8, 0.14, 0.35, M.enemyStripe, 0, 0.96, 1.15, false));
    }

    var turret = new THREE.Group();
    turret.position.set(0, 1.62, 0.35);
    turret.add(cyl(0.45, 0.56, 0.36, 8, cDark, 0, 0, 0));
    var barrelGroup = new THREE.Group();
    barrelGroup.position.set(0, 0.04, 0.25);
    var gun = cyl(0.05, 0.06, 1.4, 6, M.metalDark, 0, 0, 0.72);
    gun.rotation.x = Math.PI / 2;
    barrelGroup.add(gun);
    turret.add(barrelGroup);
    g.add(turret);

    addWheelPair(g, 0.88, 0.38, 0.28, 1.38);
    addWheelPair(g, 0.88, 0.38, 0.28, 0.46);
    addWheelPair(g, 0.88, 0.38, 0.28, -0.46);
    addWheelPair(g, 0.88, 0.38, 0.28, -1.38);
    addLights(g, 0.62, 0.86, 2.08, 0.86, -2.06);

    g.userData.turret = turret;
    g.userData.barrelGroup = barrelGroup;
    g.userData.vehicleType = "apc";
    g.userData.isTracked = true;
    g.userData.length = 4.5;
    return g;
  }

  function createSPG(isEnemy) {
    var M = getMats();
    var cMain = isEnemy ? M.enemyMain : M.oliveMain;
    var cDark = isEnemy ? M.enemyDark : M.oliveDark;
    var cLight = isEnemy ? M.enemyLight : M.oliveLight;
    var g = new THREE.Group();
    var wheels = [];

    addTracks(g, 0.96, 4.15, 0.64, 0.46, 6, cDark, wheels);
    g.add(box(1.66, 0.62, 3.95, cMain, 0, 0.68, 0));
    g.add(box(1.5, 0.22, 1.25, cDark, 0, 1.06, 1.2));
    if (isEnemy) {
      g.add(box(1.7, 0.14, 0.36, M.enemyStripe, 0, 0.95, 1.25, false));
    }

    var turret = new THREE.Group();
    turret.position.set(0, 1.48, -0.58);
    turret.add(box(1.62, 0.96, 2.05, cLight, 0, 0, 0));
    turret.add(box(1.54, 0.14, 1.9, cDark, 0, 0.52, 0));

    var barrelGroup = new THREE.Group();
    barrelGroup.position.set(0, 0.08, 0.95);
    barrelGroup.rotation.x = -0.22;
    var barrel = cyl(0.09, 0.12, 3.0, 8, M.metalDark, 0, 0, 1.55);
    barrel.rotation.x = Math.PI / 2;
    barrelGroup.add(barrel);
    barrelGroup.add(box(0.28, 0.22, 0.36, M.metalGrey, 0, 0, 3.05));
    turret.add(barrelGroup);
    g.add(turret);

    g.add(box(0.14, 0.56, 0.14, M.metalDark, -0.35, 1.25, 1.65));
    g.add(box(0.14, 0.56, 0.14, M.metalDark, 0.35, 1.25, 1.65));

    g.userData.turret = turret;
    g.userData.barrelGroup = barrelGroup;
    g.userData.wheels = wheels;
    g.userData.vehicleType = "spg";
    g.userData.isTracked = true;
    g.userData.length = 5.0;
    return g;
  }

  function createMLRS(isEnemy) {
    var M = getMats();
    var cMain = isEnemy ? M.enemyMain : M.oliveMain;
    var cDark = isEnemy ? M.enemyDark : M.oliveDark;
    var g = new THREE.Group();

    g.add(box(1.58, 0.3, 4.5, M.metalDark, 0, 0.48, 0));
    g.add(box(1.64, 1.18, 1.38, cMain, 0, 1.18, 1.5));
    g.add(box(1.48, 0.42, 0.08, M.glass, 0, 1.38, 2.2, false));
    g.add(box(1.68, 0.12, 1.42, cDark, 0, 1.8, 1.5));
    if (isEnemy) {
      g.add(box(1.68, 0.16, 0.3, M.enemyStripe, 0, 1.0, 2.18, false));
    }

    var turret = new THREE.Group();
    turret.position.set(0, 1.35, -0.85);
    var pod = new THREE.Group();
    pod.rotation.x = -0.28;
    pod.add(box(1.48, 0.88, 2.35, cDark, 0, 0, 0));

    for (var r = 0; r < 3; r++) {
      for (var c = 0; c < 4; c++) {
        var ox = (c - 1.5) * 0.32;
        var oy = (r - 1) * 0.26;
        var tube = cyl(0.1, 0.1, 2.52, 6, M.metalGrey, ox, oy, 0, false);
        tube.rotation.x = Math.PI / 2;
        pod.add(tube);
        var tip = cyl(0.04, 0.09, 0.16, 6, M.missileTip, ox, oy, 1.3, false);
        tip.rotation.x = Math.PI / 2;
        pod.add(tip);
      }
    }
    turret.add(pod);
    g.add(turret);

    addWheelPair(g, 0.82, 0.36, 0.28, 1.55);
    addWheelPair(g, 0.82, 0.36, 0.28, -0.55);
    addWheelPair(g, 0.82, 0.36, 0.28, -1.55);
    addLights(g, 0.58, 0.82, 2.22, 0.65, -2.26);

    g.userData.turret = turret;
    g.userData.vehicleType = "mlrs";
    g.userData.isTracked = false;
    g.userData.length = 4.8;
    return g;
  }

  function createHeavyTank(isEnemy) {
    var M = getMats();
    var cMain = isEnemy ? M.enemyMain : M.oliveMain;
    var cDark = isEnemy ? M.enemyDark : M.oliveDark;
    var cLight = isEnemy ? M.enemyLight : M.oliveLight;
    var g = new THREE.Group();
    var wheels = [];

    addTracks(g, 1.12, 4.45, 0.72, 0.52, 6, cDark, wheels);
    g.add(box(0.12, 0.48, 4.3, cDark, -1.4, 0.65, 0));
    g.add(box(0.12, 0.48, 4.3, cDark, 1.4, 0.65, 0));
    g.add(box(1.92, 0.66, 4.2, cMain, 0, 0.74, -0.05));
    var glacis = box(1.84, 0.28, 1.1, cLight, 0, 0.88, 1.75);
    glacis.rotation.x = 0.34;
    g.add(glacis);
    if (isEnemy) {
      g.add(box(1.96, 0.16, 0.34, M.enemyStripe, 0, 0.96, 1.45, false));
    }

    var turret = new THREE.Group();
    turret.position.set(0, 1.35, 0.12);
    turret.add(box(1.75, 0.64, 2.1, cMain, 0, 0, 0));
    turret.add(box(1.45, 0.2, 1.65, cLight, 0, 0.38, -0.08));
    turret.add(box(0.56, 0.4, 0.55, cDark, 0, 0.04, 1.12));
    if (isEnemy) {
      turret.add(box(1.8, 0.16, 0.38, M.enemyStripe, 0, 0.08, -0.42, false));
    }

    var barrelGroup = new THREE.Group();
    barrelGroup.position.set(0, 0.05, 1.1);
    var barrel = cyl(0.11, 0.135, 2.95, 8, M.metalDark, 0, 0, 1.5);
    barrel.rotation.x = Math.PI / 2;
    barrelGroup.add(barrel);
    barrelGroup.add(box(0.32, 0.24, 0.42, M.metalGrey, 0, 0, 2.95));
    turret.add(barrelGroup);
    g.add(turret);

    g.userData.turret = turret;
    g.userData.barrelGroup = barrelGroup;
    g.userData.wheels = wheels;
    g.userData.vehicleType = "heavy_tank";
    g.userData.isTracked = true;
    g.userData.length = 5.4;
    return g;
  }

  function createBattleHowitzer(isEnemy) {
    var M = getMats();
    var cMain = isEnemy ? M.enemyMain : M.oliveMain;
    var cDark = isEnemy ? M.enemyDark : M.oliveDark;
    var g = new THREE.Group();

    var trailL = box(0.2, 0.18, 2.2, cDark, -0.62, 0.18, -0.95);
    trailL.rotation.y = -0.34;
    g.add(trailL);
    var trailR = box(0.2, 0.18, 2.2, cDark, 0.62, 0.18, -0.95);
    trailR.rotation.y = 0.34;
    g.add(trailR);

    addWheelPair(g, 0.85, 0.4, 0.24, 0.18);

    var turret = new THREE.Group();
    turret.position.set(0, 0.72, 0.18);
    turret.add(box(1.45, 0.84, 0.14, cMain, 0, 0.14, 0.32));
    if (isEnemy) {
      turret.add(box(1.48, 0.16, 0.16, M.enemyStripe, 0, 0.42, 0.34, false));
    }
    var barrelGroup = new THREE.Group();
    barrelGroup.position.set(0, 0.14, 0.25);
    barrelGroup.rotation.x = -0.3;
    var barrel = cyl(0.08, 0.11, 2.85, 8, M.metalDark, 0, 0, 1.45);
    barrel.rotation.x = Math.PI / 2;
    barrelGroup.add(barrel);
    barrelGroup.add(box(0.26, 0.2, 0.32, M.metalGrey, 0, 0, 2.85));
    turret.add(barrelGroup);
    g.add(turret);

    var crew1 = createSoldierRig(isEnemy, "infantry");
    crew1.position.set(-0.95, 0, -0.75);
    g.add(crew1);
    var crew2 = createSoldierRig(isEnemy, "infantry");
    crew2.position.set(0.95, 0, -0.75);
    g.add(crew2);

    g.userData.turret = turret;
    g.userData.barrelGroup = barrelGroup;
    g.userData.soldiers = [crew1, crew2];
    g.userData.vehicleType = "howitzer";
    return g;
  }

  function createBattleAAGun(isEnemy) {
    var M = getMats();
    var cMain = isEnemy ? M.enemyMain : M.oliveMain;
    var cDark = isEnemy ? M.enemyDark : M.oliveDark;
    var cLight = isEnemy ? M.enemyLight : M.oliveLight;
    var g = new THREE.Group();
    var wheels = [];

    addTracks(g, 0.88, 3.6, 0.56, 0.4, 5, cDark, wheels);
    g.add(box(1.58, 0.56, 3.5, cMain, 0, 0.64, 0));
    if (isEnemy) {
      g.add(box(1.62, 0.14, 0.32, M.enemyStripe, 0, 0.88, 1.25, false));
    }

    var turret = new THREE.Group();
    turret.position.set(0, 1.15, -0.05);
    turret.add(box(1.32, 0.62, 1.45, cLight, 0, 0.18, 0));
    turret.add(box(0.95, 0.36, 0.1, M.whiteBody, 0, 0.78, -0.52));

    var barrelGroup = new THREE.Group();
    barrelGroup.position.set(0, 0.25, 0.68);
    barrelGroup.rotation.x = -0.35;
    var bL = cyl(0.05, 0.06, 2.05, 6, M.metalDark, -0.22, 0, 1.0);
    bL.rotation.x = Math.PI / 2;
    barrelGroup.add(bL);
    var bR = cyl(0.05, 0.06, 2.05, 6, M.metalDark, 0.22, 0, 1.0);
    bR.rotation.x = Math.PI / 2;
    barrelGroup.add(bR);
    turret.add(barrelGroup);
    g.add(turret);

    g.userData.turret = turret;
    g.userData.barrelGroup = barrelGroup;
    g.userData.wheels = wheels;
    g.userData.vehicleType = "aa_gun";
    return g;
  }

  function createFuelTruck() {
    var M = getMats();
    var g = new THREE.Group();
    g.add(box(1.56, 0.28, 4.35, M.metalDark, 0, 0.46, 0));
    g.add(box(1.56, 1.05, 1.22, M.oliveMain, 0, 1.12, 1.45));
    g.add(box(1.42, 0.4, 0.08, M.glass, 0, 1.3, 2.08, false));
    var tank = cyl(0.72, 0.72, 2.7, 12, M.fuelTank, 0, 1.25, -0.68);
    tank.rotation.x = Math.PI / 2;
    g.add(tank);
    var band = cyl(0.74, 0.74, 0.28, 12, M.fuelStripe, 0, 1.25, -0.68, false);
    band.rotation.x = Math.PI / 2;
    g.add(band);
    addWheelPair(g, 0.82, 0.36, 0.26, 1.4);
    addWheelPair(g, 0.82, 0.36, 0.26, -0.45);
    addWheelPair(g, 0.82, 0.36, 0.26, -1.45);
    addLights(g, 0.55, 0.78, 2.1, 0.65, -2.18);
    g.userData.vehicleType = "fuel";
    g.userData.isTracked = false;
    g.userData.length = 4.6;
    return g;
  }

  function createAmbulance() {
    var M = getMats();
    var g = new THREE.Group();
    g.add(box(1.52, 0.24, 3.65, M.metalDark, 0, 0.42, 0));
    g.add(box(1.52, 1.08, 1.05, M.whiteBody, 0, 1.08, 1.15));
    g.add(box(1.38, 0.38, 0.08, M.glass, 0, 1.24, 1.68, false));
    g.add(box(1.58, 1.28, 2.25, M.whiteBody, 0, 1.18, -0.58));
    g.add(box(0.06, 0.46, 0.16, M.redCross, -0.8, 1.24, -0.58, false));
    g.add(box(0.06, 0.16, 0.46, M.redCross, -0.8, 1.24, -0.58, false));
    g.add(box(0.06, 0.46, 0.16, M.redCross, 0.8, 1.24, -0.58, false));
    g.add(box(0.06, 0.16, 0.46, M.redCross, 0.8, 1.24, -0.58, false));
    g.add(box(0.42, 0.06, 0.16, M.redCross, 0, 1.85, -0.58, false));
    g.add(box(0.16, 0.06, 0.42, M.redCross, 0, 1.85, -0.58, false));
    addWheelPair(g, 0.78, 0.32, 0.24, 1.12);
    addWheelPair(g, 0.78, 0.32, 0.24, -1.02);
    addLights(g, 0.52, 0.72, 1.72, 0.72, -1.78);
    g.userData.vehicleType = "ambulance";
    g.userData.isTracked = false;
    g.userData.length = 3.8;
    return g;
  }

  function createICBM() {
    var M = getMats();
    var g = new THREE.Group();
    g.add(box(2.2, 0.46, 10.6, M.metalDark, 0, 0.72, 0));
    g.add(box(2.26, 1.32, 2.35, M.oliveMain, 0, 1.56, 4.05));
    g.add(box(2.05, 0.44, 0.08, M.glass, 0, 1.76, 5.24, false));
    g.add(box(2.3, 0.14, 2.4, M.oliveDark, 0, 2.26, 4.05));
    g.add(box(0.05, 0.34, 0.52, M.redCross, -1.14, 1.48, 4.1, false));
    g.add(box(0.06, 0.16, 0.16, M.starGold, -1.16, 1.48, 4.1, false));
    g.add(box(0.05, 0.34, 0.52, M.redCross, 1.14, 1.48, 4.1, false));
    g.add(box(0.06, 0.16, 0.16, M.starGold, 1.16, 1.48, 4.1, false));

    var launcherPivot = new THREE.Group();
    launcherPivot.position.set(0, 1.48, -4.5);
    var canister = cyl(0.68, 0.72, 8.8, 12, M.missileBody, 0, 0.45, 4.4);
    canister.rotation.x = Math.PI / 2;
    launcherPivot.add(canister);
    var nose = cyl(0.14, 0.68, 1.35, 12, M.missileTip, 0, 0.45, 9.45);
    nose.rotation.x = Math.PI / 2;
    launcherPivot.add(nose);
    launcherPivot.add(box(1.56, 0.24, 0.38, M.oliveDark, 0, 0.15, 2.2));
    launcherPivot.add(box(1.56, 0.24, 0.38, M.oliveDark, 0, 0.15, 6.2));
    g.add(launcherPivot);

    var axleZs = [4.4, 3.1, 1.7, 0.4, -0.9, -2.2, -3.5, -4.7];
    for (var i = 0; i < axleZs.length; i++) {
      addWheelPair(g, 1.14, 0.46, 0.34, axleZs[i]);
    }
    addLights(g, 0.82, 1.12, 5.26, 0.96, -5.32);

    g.userData.launcherPivot = launcherPivot;
    g.userData.vehicleType = "icbm";
    g.userData.isTracked = false;
    g.userData.length = 11.6;
    return g;
  }

  function createHelicopter() {
    var M = getMats();
    var g = new THREE.Group();
    g.add(box(1.18, 0.92, 3.4, M.heliBody, 0, 0.95, 0.25));
    g.add(box(1.02, 0.56, 1.05, M.glass, 0, 1.04, 1.85, false));
    g.add(box(0.36, 0.36, 3.2, M.heliBody, 0, 1.05, -2.65));
    g.add(box(0.16, 0.9, 0.52, M.oliveDark, 0, 1.48, -4.15));
    g.add(box(3.1, 0.12, 0.65, M.oliveDark, 0, 0.85, 0.35));
    g.add(box(0.1, 0.1, 2.6, M.metalDark, -0.75, 0.12, 0.35));
    g.add(box(0.1, 0.1, 2.6, M.metalDark, 0.75, 0.12, 0.35));

    var mainRotor = new THREE.Group();
    mainRotor.position.set(0, 1.62, 0.2);
    mainRotor.add(cyl(0.1, 0.12, 0.36, 6, M.metalDark, 0, -0.08, 0));
    mainRotor.add(box(5.8, 0.05, 0.22, M.metalDark, 0, 0.12, 0, false));
    mainRotor.add(box(0.22, 0.05, 5.8, M.metalDark, 0, 0.12, 0, false));
    g.add(mainRotor);

    var tailRotor = new THREE.Group();
    tailRotor.position.set(0.24, 1.48, -4.15);
    tailRotor.add(box(0.05, 1.15, 0.14, M.metalDark, 0, 0, 0, false));
    g.add(tailRotor);

    g.userData.mainRotor = mainRotor;
    g.userData.tailRotor = tailRotor;
    g.userData.vehicleType = "helicopter";
    return g;
  }

  function createPlane() {
    var M = getMats();
    var g = new THREE.Group();
    var fuse = cyl(0.42, 0.52, 6.2, 10, M.planeBody, 0, 0.92, 0);
    fuse.rotation.x = Math.PI / 2;
    g.add(fuse);
    var nose = cyl(0.08, 0.42, 1.4, 10, M.planeDark, 0, 0.92, 3.8);
    nose.rotation.x = Math.PI / 2;
    g.add(nose);
    g.add(box(0.56, 0.36, 1.45, M.glass, 0, 1.32, 1.65, false));
    g.add(box(7.2, 0.12, 1.65, M.planeBody, 0, 0.92, 0.25));
    g.add(box(2.7, 0.1, 0.9, M.planeDark, 0, 0.96, -2.55));
    g.add(box(0.14, 1.45, 1.15, M.planeDark, 0, 1.62, -2.55));

    var props = [];
    var sideXs = [-1.6, 1.6];
    for (var i = 0; i < sideXs.length; i++) {
      var pGroup = new THREE.Group();
      pGroup.position.set(sideXs[i], 0.85, 1.2);
      pGroup.add(box(0.95, 0.1, 0.05, M.metalDark, 0, 0, 0, false));
      pGroup.add(box(0.1, 0.95, 0.05, M.metalDark, 0, 0, 0, false));
      g.add(pGroup);
      props.push(pGroup);
    }

    g.userData.props = props;
    g.userData.vehicleType = "plane";
    return g;
  }

  // ===================== KHÔNG QUÂN CHIẾN ĐẤU (GĐ4A) =====================
  function createBattleUAV(isEnemy) {
    var M = getMats();
    var bodyMat = isEnemy ? M.enemyAirBody : M.uavBody;
    var darkMat = isEnemy ? M.enemyAirDark : M.planeDark;
    var g = new THREE.Group();

    var fuse = cyl(0.22, 0.28, 3.3, 8, bodyMat, 0, 0, 0);
    fuse.rotation.x = Math.PI / 2;
    g.add(fuse);
    var nose = cyl(0.05, 0.22, 0.85, 8, bodyMat, 0, 0, 2.05);
    nose.rotation.x = Math.PI / 2;
    g.add(nose);

    g.add(box(5.4, 0.08, 0.62, bodyMat, 0, 0.02, 0.15));
    if (isEnemy) {
      g.add(box(1.1, 0.1, 0.66, M.enemyStripe, -1.65, 0.04, 0.15, false));
      g.add(box(1.1, 0.1, 0.66, M.enemyStripe, 1.65, 0.04, 0.15, false));
    } else {
      g.add(box(0.55, 0.1, 0.36, M.redCross, -1.65, 0.04, 0.15, false));
      g.add(box(0.55, 0.1, 0.36, M.redCross, 1.65, 0.04, 0.15, false));
    }

    var vTailL = box(0.08, 0.85, 0.45, darkMat, -0.32, 0.28, -1.52);
    vTailL.rotation.z = 0.52;
    g.add(vTailL);
    var vTailR = box(0.08, 0.85, 0.45, darkMat, 0.32, 0.28, -1.52);
    vTailR.rotation.z = -0.52;
    g.add(vTailR);
    g.add(cyl(0.16, 0.16, 0.24, 8, M.glass, 0, -0.28, 1.15, false));

    var prop = new THREE.Group();
    prop.position.set(0, 0, -1.78);
    prop.add(box(0.95, 0.08, 0.04, M.metalDark, 0, 0, 0, false));
    prop.add(box(0.08, 0.95, 0.04, M.metalDark, 0, 0, 0, false));
    g.add(prop);

    g.userData.props = [prop];
    g.userData.vehicleType = "uav";
    return g;
  }

  function createBattleHelicopter(isEnemy) {
    var M = getMats();
    var cMain = isEnemy ? M.enemyAirBody : M.heliBody;
    var cDark = isEnemy ? M.enemyAirDark : M.oliveDark;
    var g = new THREE.Group();

    g.add(box(1.18, 0.92, 3.55, cMain, 0, 0.25, 0.2));
    g.add(box(1.02, 0.56, 1.15, M.glass, 0, 0.34, 1.88, false));
    g.add(box(0.36, 0.36, 3.25, cMain, 0, 0.35, -2.65));
    g.add(box(0.16, 0.95, 0.55, cDark, 0, 0.78, -4.15));

    g.add(box(3.3, 0.12, 0.68, cDark, 0, 0.15, 0.32));
    var podL = cyl(0.22, 0.22, 1.15, 8, M.metalDark, -1.35, -0.05, 0.45, false);
    podL.rotation.x = Math.PI / 2;
    g.add(podL);
    var podR = cyl(0.22, 0.22, 1.15, 8, M.metalDark, 1.35, -0.05, 0.45, false);
    podR.rotation.x = Math.PI / 2;
    g.add(podR);

    if (isEnemy) {
      g.add(box(1.22, 0.16, 0.65, M.enemyStripe, 0, 0.45, -0.45, false));
    } else {
      g.add(box(1.22, 0.2, 0.45, M.redCross, 0, 0.45, -0.45, false));
    }

    g.add(box(0.1, 0.1, 2.6, M.metalDark, -0.75, -0.45, 0.32, false));
    g.add(box(0.1, 0.1, 2.6, M.metalDark, 0.75, -0.45, 0.32, false));

    var mainRotor = new THREE.Group();
    mainRotor.position.set(0, 0.95, 0.2);
    mainRotor.add(cyl(0.1, 0.12, 0.34, 6, M.metalDark, 0, -0.08, 0, false));
    mainRotor.add(box(6.0, 0.05, 0.24, M.metalDark, 0, 0.12, 0, false));
    mainRotor.add(box(0.24, 0.05, 6.0, M.metalDark, 0, 0.12, 0, false));
    g.add(mainRotor);

    var tailRotor = new THREE.Group();
    tailRotor.position.set(0.24, 0.78, -4.15);
    tailRotor.add(box(0.05, 1.15, 0.14, M.metalDark, 0, 0, 0, false));
    g.add(tailRotor);

    g.userData.mainRotor = mainRotor;
    g.userData.tailRotor = tailRotor;
    g.userData.vehicleType = "helicopter";
    return g;
  }

  function createBattleFighter(isEnemy) {
    var M = getMats();
    var cBody = isEnemy ? M.enemyAirBody : M.planeBody;
    var cDark = isEnemy ? M.enemyAirDark : M.planeDark;
    var flameMat = isEnemy ? M.enemyAfterburner : M.afterburner;
    var g = new THREE.Group();

    var fuse = cyl(0.36, 0.5, 6.4, 10, cBody, 0, 0, 0);
    fuse.rotation.x = Math.PI / 2;
    g.add(fuse);
    var nose = cyl(0.05, 0.36, 1.9, 10, cDark, 0, 0, 4.15);
    nose.rotation.x = Math.PI / 2;
    g.add(nose);
    g.add(box(0.56, 0.38, 1.75, M.glass, 0, 0.42, 1.75, false));

    var wingL = box(3.6, 0.1, 2.0, cBody, -1.9, -0.02, -0.2);
    wingL.rotation.y = 0.36;
    g.add(wingL);
    var wingR = box(3.6, 0.1, 2.0, cBody, 1.9, -0.02, -0.2);
    wingR.rotation.y = -0.36;
    g.add(wingR);

    g.add(box(3.1, 0.08, 0.95, cDark, 0, 0.04, -2.55));
    var finL = box(0.12, 1.25, 1.15, cDark, -0.62, 0.65, -2.45);
    finL.rotation.z = 0.22;
    g.add(finL);
    var finR = box(0.12, 1.25, 1.15, cDark, 0.62, 0.65, -2.45);
    finR.rotation.z = -0.22;
    g.add(finR);

    if (isEnemy) {
      g.add(box(1.1, 0.12, 0.45, M.enemyStripe, -2.2, 0.06, -0.45, false));
      g.add(box(1.1, 0.12, 0.45, M.enemyStripe, 2.2, 0.06, -0.45, false));
    } else {
      g.add(box(0.65, 0.12, 0.42, M.redCross, -2.2, 0.06, -0.45, false));
      g.add(box(0.65, 0.12, 0.42, M.redCross, 2.2, 0.06, -0.45, false));
    }

    var bombL = cyl(0.12, 0.12, 1.2, 6, M.metalDark, -1.55, -0.24, 0.1, false);
    bombL.rotation.x = Math.PI / 2;
    g.add(bombL);
    var bombR = cyl(0.12, 0.12, 1.2, 6, M.metalDark, 1.55, -0.24, 0.1, false);
    bombR.rotation.x = Math.PI / 2;
    g.add(bombR);

    var flameL = cyl(0.05, 0.22, 1.15, 6, flameMat, -0.28, 0, -3.75, false);
    flameL.rotation.x = -Math.PI / 2;
    g.add(flameL);
    var flameR = cyl(0.05, 0.22, 1.15, 6, flameMat, 0.28, 0, -3.75, false);
    flameR.rotation.x = -Math.PI / 2;
    g.add(flameR);

    g.userData.afterburners = [flameL, flameR];
    g.userData.vehicleType = "fighter";
    return g;
  }

  // ===================== HẢI QUÂN CHIẾN ĐẤU (GĐ4 Đợt B) =====================
  function createBattleLandingCraft(isEnemy) {
    var M = getMats();
    var hullMat = isEnemy ? M.navalEnemyHull : M.navalHull;
    var deckMat = isEnemy ? M.navalEnemyDeck : M.navalDeck;
    var g = new THREE.Group();

    // Thân tàu đổ bộ rộng bằng, khoang hở chở xe tăng & bộ binh ở giữa
    g.add(box(2.7, 0.72, 5.2, hullMat, 0, 0.38, 0));
    g.add(box(2.2, 0.16, 3.6, deckMat, 0, 0.78, 0.35, false));
    // Thành mạn tàu hai bên & cửa đổ bộ mở gập phía mũi (+Z)
    g.add(box(0.24, 0.65, 4.4, hullMat, -1.24, 0.95, 0.2));
    g.add(box(0.24, 0.65, 4.4, hullMat, 1.24, 0.95, 0.2));
    var ramp = box(2.25, 0.95, 0.2, M.metalDark, 0, 0.92, 2.58);
    ramp.rotation.x = 0.22;
    g.add(ramp);

    // Cabin lái phía sau (-Z)
    g.add(box(2.1, 1.05, 1.35, hullMat, 0, 1.25, -1.75));
    g.add(box(1.75, 0.36, 0.12, M.glass, 0, 1.48, -1.04, false));
    if (isEnemy) {
      g.add(box(2.74, 0.18, 0.55, M.enemyStripe, 0, 0.68, -1.6, false));
    } else {
      g.add(box(0.9, 0.18, 0.55, M.beaconAmber, 0, 0.76, 1.85, false));
    }

    // Hình bóng hàng quân nhỏ trên khoang tàu (ẩn đi sau khi đổ bộ xong)
    var cargoGroup = new THREE.Group();
    cargoGroup.add(box(1.15, 0.45, 1.65, isEnemy ? M.enemyMain : M.oliveMain, 0, 1.05, 0.55, false));
    cargoGroup.add(box(0.75, 0.28, 0.85, isEnemy ? M.enemyDark : M.oliveDark, 0, 1.38, 0.55, false));
    g.add(cargoGroup);

    g.userData.cargoGroup = cargoGroup;
    g.userData.ramp = ramp;
    g.userData.vehicleType = "landing_craft";
    return g;
  }

  function createBattleSubmarine(isEnemy) {
    var M = getMats();
    var subMat = isEnemy ? M.subEnemy : M.subPlayer;
    var g = new THREE.Group();

    // Thân tàu ngầm chìm một nửa dưới mặt nước
    var body = cyl(0.72, 0.72, 5.4, 12, subMat, 0, 0.14, 0);
    body.rotation.x = Math.PI / 2;
    g.add(body);
    var nose = new THREE.Mesh(new THREE.SphereGeometry(0.72, 10, 8), subMat);
    nose.position.set(0, 0.14, 2.7);
    nose.scale.set(1, 0.85, 1.4);
    g.add(nose);
    var stern = cyl(0.2, 0.7, 1.25, 10, subMat, 0, 0.14, -3.25);
    stern.rotation.x = Math.PI / 2;
    g.add(stern);

    // Tháp chỉ huy (Sail) & kính tiềm vọng nhô rõ khỏi mặt nước
    g.add(box(0.56, 1.15, 1.55, subMat, 0, 0.92, 0.65));
    g.add(box(1.5, 0.08, 0.38, M.metalDark, 0, 0.96, 0.78, false));
    g.add(cyl(0.05, 0.05, 0.72, 6, M.whiteBody, 0, 1.78, 0.92, false));
    if (isEnemy) {
      g.add(box(0.6, 0.18, 0.48, M.enemyStripe, 0, 1.15, 0.65, false));
    }

    g.userData.vehicleType = "submarine";
    return g;
  }

  function createBattleSurfaceShip(unitType, isEnemy) {
    var M = getMats();
    var hullMat = isEnemy ? M.navalEnemyHull : M.navalHull;
    var deckMat = isEnemy ? M.navalEnemyDeck : M.navalDeck;
    var isBig = unitType === "destroyer";
    var isMed = unitType === "warship";
    var len = isBig ? 7.8 : (isMed ? 6.2 : 4.4);
    var wid = isBig ? 1.85 : (isMed ? 1.5 : 1.18);
    var hullH = isBig ? 0.92 : (isMed ? 0.76 : 0.56);

    var g = new THREE.Group();
    g.add(box(wid, hullH, len * 0.78, hullMat, 0, hullH * 0.5, -len * 0.06));
    var bow = box(wid * 0.68, hullH, len * 0.28, hullMat, 0, hullH * 0.5, len * 0.36);
    bow.scale.set(0.72, 1, 1);
    g.add(bow);
    g.add(box(wid * 0.88, 0.1, len * 0.75, deckMat, 0, hullH + 0.04, -len * 0.06, false));

    if (isEnemy) {
      g.add(box(wid + 0.06, 0.18, len * 0.26, M.enemyStripe, 0, hullH * 0.72, len * 0.05, false));
    } else {
      g.add(box(wid + 0.06, 0.14, len * 0.78, M.redCross, 0, 0.12, -len * 0.06, false));
    }

    // Thượng tầng & đài chỉ huy
    var supH = isBig ? 1.35 : (isMed ? 1.05 : 0.72);
    var supL = len * 0.34;
    g.add(box(wid * 0.72, supH, supL, hullMat, 0, hullH + supH * 0.5, 0.08));
    g.add(box(wid * 0.64, 0.28, 0.14, M.glass, 0, hullH + supH * 0.74, 0.08 + supL * 0.5 + 0.04, false));
    g.add(cyl(0.06, 0.1, supH + 0.85, 6, M.metalDark, 0, hullH + supH + 0.42, 0.0));
    g.add(box(0.9, 0.1, 0.12, M.whiteBody, 0, hullH + supH + 0.68, 0.0, false));

    // Tháp pháo mũi xoay khóa mục tiêu
    var turret = new THREE.Group();
    turret.position.set(0, hullH + 0.28, len * 0.27);
    turret.add(box(isBig ? 0.66 : 0.48, 0.38, isBig ? 0.76 : 0.56, M.metalDark, 0, 0, 0));
    var barrelGroup = new THREE.Group();
    barrelGroup.position.set(0, 0.06, 0.32);
    var gunLen = isBig ? 1.65 : (isMed ? 1.25 : 0.9);
    var barrel = cyl(0.05, 0.065, gunLen, 6, M.metalGrey, 0, 0, gunLen * 0.5);
    barrel.rotation.x = Math.PI / 2;
    barrelGroup.add(barrel);
    turret.add(barrelGroup);
    g.add(turret);

    // Sân đáp trực thăng & bệ phóng tên lửa đuôi cho Khu trục hạm
    if (isBig) {
      g.add(box(wid * 0.76, 0.12, 1.75, deckMat, 0, hullH + 0.1, -len * 0.34, false));
      g.add(box(0.85, 0.45, 0.85, M.metalDark, 0, hullH + 0.32, -len * 0.16));
    }

    // Vệt sóng trắng nhỏ phía mũi & đuôi
    g.add(box(wid * 0.8, 0.04, 0.55, M.wakeFoam, 0, 0.06, -len * 0.48, false));

    g.userData.turret = turret;
    g.userData.barrelGroup = barrelGroup;
    g.userData.vehicleType = unitType;
    return g;
  }

  // ===================== CHIẾN SĨ & TIỂU ĐỘI =====================
  function createSoldierRig(isEnemy, variant) {
    var M = getMats();
    var uMat = isEnemy ? M.enemyUniform : M.uniform;
    var hMat = isEnemy ? M.enemyHelmet : M.helmet;

    if (variant === "commando") {
      uMat = isEnemy ? M.enemyCommando : M.commandoUniform;
      hMat = isEnemy ? M.enemyStripe : M.commandoBeret;
    } else if (variant === "engineer") {
      hMat = M.engineerVest;
    }

    var s = new THREE.Group();
    s.add(box(0.32, 0.44, 0.2, uMat, 0, 0.68, 0, true));
    if (variant === "engineer") {
      s.add(box(0.24, 0.34, 0.14, M.engineerVest, 0, 0.7, -0.16, false));
    }
    s.add(box(0.2, 0.2, 0.2, M.skin, 0, 1.0, 0, false));
    s.add(cyl(0.13, 0.17, 0.11, 6, hMat, 0, 1.13, 0, false));

    var leftLeg = new THREE.Group();
    leftLeg.position.set(-0.08, 0.46, 0);
    leftLeg.add(box(0.11, 0.36, 0.12, uMat, 0, -0.18, 0, false));
    leftLeg.add(box(0.12, 0.1, 0.16, M.boots, 0, -0.41, 0.02, false));
    s.add(leftLeg);

    var rightLeg = new THREE.Group();
    rightLeg.position.set(0.08, 0.46, 0);
    rightLeg.add(box(0.11, 0.36, 0.12, uMat, 0, -0.18, 0, false));
    rightLeg.add(box(0.12, 0.1, 0.16, M.boots, 0, -0.41, 0.02, false));
    s.add(rightLeg);

    var leftArm = new THREE.Group();
    leftArm.position.set(-0.21, 0.84, 0);
    leftArm.add(box(0.09, 0.32, 0.1, uMat, 0, -0.15, 0, false));
    s.add(leftArm);

    var rightArm = new THREE.Group();
    rightArm.position.set(0.21, 0.84, 0);
    rightArm.add(box(0.09, 0.32, 0.1, uMat, 0, -0.15, 0, false));
    rightArm.add(box(0.05, 0.06, variant === "engineer" ? 0.72 : 0.56, M.metalDark, 0.03, -0.22, 0.22, false));
    if (variant === "engineer") {
      rightArm.add(cyl(0.12, 0.12, 0.04, 8, M.beaconAmber, 0.03, -0.28, 0.56, false));
    }
    s.add(rightArm);

    s.userData.leftLeg = leftLeg;
    s.userData.rightLeg = rightLeg;
    s.userData.leftArm = leftArm;
    s.userData.rightArm = rightArm;
    return s;
  }

  function createMarchingSquad(rows, cols) {
    var rCount = rows || 4;
    var cCount = cols || 2;
    var squad = new THREE.Group();
    var soldiers = [];

    for (var r = 0; r < rCount; r++) {
      for (var c = 0; c < cCount; c++) {
        var soldier = createSoldierRig(false, "infantry");
        soldier.position.set(
          (c - (cCount - 1) * 0.5) * 0.72,
          0,
          (r - (rCount - 1) * 0.5) * 0.82
        );
        squad.add(soldier);
        soldiers.push(soldier);
      }
    }

    squad.userData.soldiers = soldiers;
    squad.userData.vehicleType = "squad";
    return squad;
  }

  function createBattleSquad(count, isEnemy, variant) {
    var n = count || 4;
    var squad = new THREE.Group();
    var soldiers = [];
    var offsets = [
      { x: -0.58, z: 0.48 },
      { x: 0.58, z: 0.42 },
      { x: -0.52, z: -0.52 },
      { x: 0.54, z: -0.56 }
    ];

    for (var i = 0; i < n; i++) {
      var soldier = createSoldierRig(Boolean(isEnemy), variant || "infantry");
      var pos = offsets[i] || { x: (i % 2 - 0.5) * 1.0, z: -Math.floor(i / 2) * 0.9 };
      soldier.position.set(pos.x, 0, pos.z);
      soldier.scale.set(1.15, 1.15, 1.15);
      squad.add(soldier);
      soldiers.push(soldier);
    }

    squad.userData.soldiers = soldiers;
    squad.userData.vehicleType = variant || "infantry";
    return squad;
  }

  function createBattleTank(isEnemy) {
    return createTank(Boolean(isEnemy));
  }

  // Hàm tạo mô hình 3D chiến đấu cho đủ Bộ (10) + Không (3) + Biển (5)
  function createBattleUnit(unitType, isEnemy) {
    var e = Boolean(isEnemy);
    switch (unitType) {
      case "infantry": return createBattleSquad(4, e, "infantry");
      case "commando": return createBattleSquad(4, e, "commando");
      case "engineer": return createBattleSquad(4, e, "engineer");
      case "apc": return createAPC(e);
      case "tank": return createTank(e);
      case "heavy_tank": return createHeavyTank(e);
      case "howitzer": return createBattleHowitzer(e);
      case "spg": return createSPG(e);
      case "mlrs": return createMLRS(e);
      case "aa_gun": return createBattleAAGun(e);
      case "uav": return createBattleUAV(e);
      case "helicopter": return createBattleHelicopter(e);
      case "fighter": return createBattleFighter(e);
      case "landing_craft": return createBattleLandingCraft(e);
      case "patrol_boat": return createBattleSurfaceShip("patrol_boat", e);
      case "warship": return createBattleSurfaceShip("warship", e);
      case "submarine": return createBattleSubmarine(e);
      case "destroyer": return createBattleSurfaceShip("destroyer", e);
      default: return createBattleSquad(4, e, "infantry");
    }
  }

  function createVehicle(type) {
    switch (type) {
      case "truck": return createTruck();
      case "jeep": return createJeep();
      case "tank": return createTank(false);
      case "heavy_tank": return createHeavyTank(false);
      case "apc": return createAPC(false);
      case "spg": return createSPG(false);
      case "mlrs": return createMLRS(false);
      case "fuel": return createFuelTruck();
      case "ambulance": return createAmbulance();
      case "icbm": return createICBM();
      case "helicopter": return createHelicopter();
      case "plane": return createPlane();
      case "squad": return createMarchingSquad(4, 2);
      default: return createTruck();
    }
  }

  return {
    createVehicle: createVehicle,
    createMarchingSquad: createMarchingSquad,
    createBattleTank: createBattleTank,
    createBattleSquad: createBattleSquad,
    createBattleUnit: createBattleUnit
  };
})();