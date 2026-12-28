// Khu Dưới Trái (-36, 36) mở ra mép Tây Nam bản đồ: Quân cảng 5 cấp kèm vùng nước biển,
// cầu tàu, cần cẩu giàn, hải đăng, radar biển và hạm đội tàu chiến / tàu ngầm:
// - Luôn có đủ tàu đỗ tại cảng (khi thay phiên luôn giữ >= 75% bến có tàu)
// - Tự động thay phiên chậm (mỗi 40-65 giây): tàu đỗ lâu nhất rời bến ra khơi rồi tàu mới vào đúng bến đó
// - Tàu người chơi mới đóng luôn được ưu tiên tiến vào cảng trước
// - Chỉ là hình ảnh, không làm đổi quân số đã lưu
window.ZonePort = (function () {
  var CENTER_X = -36;
  var CENTER_Z = 36;

  var rootGroup = null;
  var waterMesh = null;
  var foamStrips = [];
  var rotatingRadars = [];
  var rotatingCranes = [];
  var beacons = [];
  var animatedFlags = [];

  var ships = [];
  var pendingShips = [];
  var lastElapsedSec = 0;
  var nextShipId = 1;
  var currentLevel = 1;
  var shipRotationTimer = 36.0;

  // 4 bến đỗ cố định trong vịnh Quân cảng (tọa độ cục bộ)
  var BERTHS = [
    { id: 0, x: -4.2,  z: 3.1,  rotY: Math.PI / 2, outX: -95.0, outZ: 18.0, occupiedBy: null },
    { id: 1, x: -4.5,  z: 10.6, rotY: Math.PI / 2, outX: -95.0, outZ: 28.0, occupiedBy: null },
    { id: 2, x: -13.6, z: 1.5,  rotY: 0,           outX: -95.0, outZ: 38.0, occupiedBy: null },
    { id: 3, x: -15.0, z: 10.8, rotY: Math.PI / 2, outX: -95.0, outZ: 48.0, occupiedBy: null }
  ];

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function makeBox(w, h, d, mat, x, y, z, shadow) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = shadow !== false;
    m.receiveShadow = true;
    return m;
  }

  function makeCyl(rt, rb, h, segs, mat, x, y, z, shadow) {
    var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs || 10), mat);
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

  function lerpAngle(current, target, alpha) {
    var diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * Math.min(1, alpha);
  }

  var waterTex = null;
  function getWaterTexture() {
    if (waterTex) return waterTex;
    var c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    var ctx = c.getContext("2d");

    ctx.fillStyle = "#1d4e66";
    ctx.fillRect(0, 0, 256, 256);

    for (var i = 0; i < 60; i++) {
      var x = (i * 47) % 256;
      var y = (i * 29) % 256;
      var w = 22 + (i % 24);
      ctx.fillStyle = i % 2 === 0 ? "rgba(62, 134, 163, 0.28)" : "rgba(18, 52, 72, 0.35)";
      ctx.fillRect(x, y, w, 4);
    }

    waterTex = new THREE.CanvasTexture(c);
    waterTex.wrapS = THREE.RepeatWrapping;
    waterTex.wrapT = THREE.RepeatWrapping;
    waterTex.repeat.set(16, 16);
    return waterTex;
  }

  function createNavalVesselMesh(unitType) {
    var g = new THREE.Group();
    var hullDark = new THREE.MeshLambertMaterial({ color: 0x3b444b });
    var hullGrey = new THREE.MeshLambertMaterial({ color: 0x647078 });
    var deckMat = new THREE.MeshLambertMaterial({ color: 0x4b545a });
    var accentMat = new THREE.MeshLambertMaterial({ color: 0x8b2e26 });
    var glassMat = new THREE.MeshLambertMaterial({ color: 0x1c2e38 });
    var subBlack = new THREE.MeshLambertMaterial({ color: 0x262c30 });
    var whiteMat = new THREE.MeshLambertMaterial({ color: 0xd9dee0 });

    if (unitType === "submarine") {
      var body = makeCyl(0.75, 0.72, 6.2, 12, subBlack, 0, 0.25, 0);
      body.rotation.x = Math.PI / 2;
      g.add(body);
      var nose = new THREE.Mesh(new THREE.SphereGeometry(0.74, 10, 8), subBlack);
      nose.position.set(0, 0.25, 3.1);
      nose.scale.set(1, 0.9, 1.45);
      g.add(nose);
      var stern = makeCyl(0.22, 0.72, 1.4, 10, subBlack, 0, 0.25, -3.7);
      stern.rotation.x = Math.PI / 2;
      g.add(stern);

      g.add(makeBox(0.56, 1.15, 1.55, subBlack, 0, 1.12, 0.7));
      g.add(makeBox(1.45, 0.08, 0.42, hullDark, 0, 1.15, 0.85, false));
      g.add(makeCyl(0.04, 0.04, 0.65, 6, whiteMat, 0, 1.95, 0.95, false));
      g.add(makeBox(0.1, 0.85, 0.55, hullDark, 0, 0.55, -3.95, false));
      return g;
    }

    var isBig = unitType === "destroyer";
    var isMed = unitType === "warship";
    var len = isBig ? 9.2 : (isMed ? 7.2 : 4.8);
    var wid = isBig ? 1.9 : (isMed ? 1.55 : 1.18);
    var hullH = isBig ? 0.95 : (isMed ? 0.78 : 0.56);

    g.add(makeBox(wid, hullH, len * 0.76, hullGrey, 0, hullH / 2 + 0.05, -len * 0.08));
    g.add(makeBox(wid + 0.04, 0.16, len * 0.78, accentMat, 0, 0.14, -len * 0.08, false));

    var bow = makeBox(wid * 0.72, hullH, len * 0.28, hullGrey, 0, hullH / 2 + 0.05, len * 0.36);
    bow.scale.set(0.75, 1, 1);
    g.add(bow);

    g.add(makeBox(wid * 0.86, 0.12, len * 0.74, deckMat, 0, hullH + 0.1, -len * 0.08, false));
    var supH = isBig ? 1.35 : (isMed ? 1.05 : 0.72);
    var supL = len * 0.34;
    g.add(makeBox(wid * 0.72, supH, supL, hullGrey, 0, hullH + 0.12 + supH / 2, 0.15));
    g.add(makeBox(wid * 0.64, 0.28, 0.16, glassMat, 0, hullH + supH * 0.75, 0.15 + supL / 2 + 0.04, false));

    g.add(makeCyl(0.06, 0.1, supH + 0.9, 6, hullDark, 0, hullH + supH + 0.45, 0.05));
    g.add(makeBox(0.85, 0.1, 0.12, whiteMat, 0, hullH + supH + 0.72, 0.05, false));

    g.add(makeBox(0.48, 0.34, 0.58, hullDark, 0, hullH + 0.28, len * 0.28));
    var gun = makeCyl(0.04, 0.05, isBig ? 1.15 : 0.85, 6, hullDark, 0, hullH + 0.36, len * 0.28 + 0.55);
    gun.rotation.x = Math.PI / 2 - 0.12;
    g.add(gun);

    if (isBig) {
      g.add(makeBox(wid * 0.74, 0.06, 1.8, deckMat, 0, hullH + 0.16, -len * 0.34, false));
      g.add(makeBox(0.72, 0.08, 0.12, whiteMat, 0, hullH + 0.2, -len * 0.34, false));
    }

    return g;
  }

  function createPortCrane(scale) {
    var s = scale || 1;
    var g = new THREE.Group();
    var yellowMat = new THREE.MeshLambertMaterial({ color: 0xd99b26 });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x363b3e });
    var cabMat = new THREE.MeshLambertMaterial({ color: 0xc9cdd0 });

    g.add(makeBox(0.2 * s, 2.2 * s, 0.2 * s, darkMat, -0.75 * s, 1.1 * s, -0.75 * s));
    g.add(makeBox(0.2 * s, 2.2 * s, 0.2 * s, darkMat, 0.75 * s, 1.1 * s, -0.75 * s));
    g.add(makeBox(0.2 * s, 2.2 * s, 0.2 * s, darkMat, -0.75 * s, 1.1 * s, 0.75 * s));
    g.add(makeBox(0.2 * s, 2.2 * s, 0.2 * s, darkMat, 0.75 * s, 1.1 * s, 0.75 * s));
    g.add(makeBox(1.8 * s, 0.25 * s, 1.8 * s, yellowMat, 0, 2.2 * s, 0));

    var rotor = new THREE.Group();
    rotor.position.set(0, 2.4 * s, 0);
    rotor.add(makeBox(1.1 * s, 1.0 * s, 1.2 * s, cabMat, 0, 0.5 * s, 0));
    var boom = makeBox(0.28 * s, 0.28 * s, 4.6 * s, yellowMat, 0, 1.7 * s, -1.7 * s);
    boom.rotation.x = 0.42;
    rotor.add(boom);
    rotor.add(makeCyl(0.03 * s, 0.03 * s, 2.0 * s, 5, darkMat, 0, 1.3 * s, -3.5 * s, false));

    g.add(rotor);
    rotatingCranes.push({ rotor: rotor, phase: Math.random() * 6.28 });
    return g;
  }

  function addBeacon(parent, x, y, z, colorHex, phase) {
    var mat = new THREE.MeshBasicMaterial({ color: colorHex });
    var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), mat);
    bulb.position.set(x, y, z);
    parent.add(bulb);
    beacons.push({ mesh: bulb, mat: mat, colorOn: colorHex, phase: phase || 0 });
  }

  function buildSeaAndQuay(group, lv) {
    var hitPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(28.0, 28.0),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hitPlane.rotation.x = -Math.PI / 2;
    hitPlane.position.set(-2.0, 0.22, 2.0);
    group.add(hitPlane);

    var seaW = 152;
    var seaD = 160;
    var seaMat = new THREE.MeshLambertMaterial({
      map: getWaterTexture(),
      color: 0x2a6f8f
    });
    waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(seaW, seaD), seaMat);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.set(-72.0, 0.08, 68.0);
    waterMesh.receiveShadow = true;
    group.add(waterMesh);

    var foamMat = new THREE.MeshBasicMaterial({ color: 0xcbe8f5, transparent: true, opacity: 0.55 });
    var foamN = new THREE.Mesh(new THREE.PlaneGeometry(24.0, 0.45), foamMat);
    foamN.rotation.x = -Math.PI / 2;
    foamN.position.set(-14.0, 0.11, -3.5);
    group.add(foamN);
    foamStrips.push({ mesh: foamN, baseZ: -3.5, axis: "z", phase: 0 });

    var foamE = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 22.0), foamMat);
    foamE.rotation.x = -Math.PI / 2;
    foamE.position.set(3.4, 0.11, 7.5);
    group.add(foamE);
    foamStrips.push({ mesh: foamE, baseX: 3.4, axis: "x", phase: 1.8 });

    var concMat = new THREE.MeshLambertMaterial({ map: window.GameTextures.getConcrete(5, 5) });
    var wallMat = new THREE.MeshLambertMaterial({ color: 0x777973 });
    var hazardMat = new THREE.MeshLambertMaterial({ color: 0xd9a82e });

    group.add(makeBox(24.0, 0.45, 8.6, concMat, 0, 0.22, -7.8));
    group.add(makeBox(24.0, 0.55, 0.45, wallMat, 0, 0.28, -3.5));

    group.add(makeBox(8.6, 0.45, 24.0, concMat, 7.8, 0.22, 0));
    group.add(makeBox(0.45, 0.55, 24.0, wallMat, 3.5, 0.28, 0));

    group.add(makeBox(15.2, 0.06, 0.2, hazardMat, -4.2, 0.48, -3.8, false));
    group.add(makeBox(0.2, 0.06, 15.2, hazardMat, 3.8, 0.48, 4.0, false));

    var roadMat = new THREE.MeshLambertMaterial({ color: 0x626668 });
    var linkN = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 5.8), roadMat);
    linkN.rotation.x = -Math.PI / 2;
    linkN.position.set(7.8, 0.06, -14.2);
    group.add(linkN);

    var linkE = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 5.4), roadMat);
    linkE.rotation.x = -Math.PI / 2;
    linkE.position.set(14.2, 0.06, -7.8);
    group.add(linkE);
  }

  function buildPiers(group, lv) {
    var pierMat = new THREE.MeshLambertMaterial({ color: lv >= 3 ? 0x999b96 : 0x877b68 });
    var pileMat = new THREE.MeshLambertMaterial({ color: 0x3a3d3c });
    var bollardMat = new THREE.MeshLambertMaterial({ color: 0xd9a82e });

    function addPier(x, z, w, d) {
      group.add(makeBox(w, 0.34, d, pierMat, x, 0.32, z));
      var sx = Math.max(1, Math.floor(w / 3.5));
      var sz = Math.max(1, Math.floor(d / 3.5));
      for (var ix = 0; ix <= sx; ix++) {
        for (var iz = 0; iz <= sz; iz++) {
          var px = x - w / 2 + 0.35 + (ix / sx) * (w - 0.7);
          var pz = z - d / 2 + 0.35 + (iz / sz) * (d - 0.7);
          group.add(makeCyl(0.16, 0.18, 0.55, 6, pileMat, px, 0.14, pz, false));
        }
      }
      group.add(makeCyl(0.14, 0.16, 0.32, 6, bollardMat, x - w / 2 + 0.6, 0.56, z, false));
      group.add(makeCyl(0.14, 0.16, 0.32, 6, bollardMat, x + w / 2 - 0.6, 0.56, z, false));
    }

    addPier(-3.8, 0.2, 14.6, 2.3);
    if (lv >= 2) addPier(-3.8, 7.4, 14.6, 2.3);
    if (lv >= 3) addPier(-11.2, -0.5, 2.4, 7.2);

    if (lv >= 4) {
      var roofMat = new THREE.MeshLambertMaterial({
        map: window.GameTextures.getMetalRoof("#505c61")
      });
      group.add(makeBox(4.8, 0.24, 7.0, roofMat, -11.2, 3.6, 0.2));
      group.add(makeBox(0.22, 3.3, 0.22, pileMat, -13.2, 1.9, -2.8));
      group.add(makeBox(0.22, 3.3, 0.22, pileMat, -13.2, 1.9, 3.2));
      group.add(makeBox(0.22, 3.3, 0.22, pileMat, -9.2, 1.9, -2.8));
      group.add(makeBox(0.22, 3.3, 0.22, pileMat, -9.2, 1.9, 3.2));
    }
  }

  function buildPortBuildings(group, lv) {
    var wallMat = new THREE.MeshLambertMaterial({ color: 0xc9cdd0 });
    var roofMat = new THREE.MeshLambertMaterial({ color: 0x3b4d5c });
    var metalRoof = new THREE.MeshLambertMaterial({
      map: window.GameTextures.getMetalRoof("#5c686e")
    });
    var whiteMat = new THREE.MeshLambertMaterial({ color: 0xebeef0 });
    var redMat = new THREE.MeshLambertMaterial({ color: 0xb83227 });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x32383c });

    var floors = lv === 1 ? 1 : (lv <= 3 ? 2 : 3);
    var hqH = floors * 1.45;
    var facade = new THREE.MeshLambertMaterial({
      map: window.GameTextures.getBuildingFacade(4, floors, "#cfd4d8")
    });
    var hqBody = new THREE.Mesh(
      new THREE.BoxGeometry(6.4, hqH, 4.4),
      [facade, facade, roofMat, roofMat, facade, facade]
    );
    hqBody.position.set(7.8, 0.45 + hqH / 2, -8.0);
    hqBody.castShadow = true;
    hqBody.receiveShadow = true;
    group.add(hqBody);
    group.add(makeBox(6.8, 0.24, 4.8, roofMat, 7.8, 0.45 + hqH + 0.12, -8.0));

    var whW = lv >= 3 ? 8.6 : 6.2;
    group.add(makeBox(whW, 2.6, 4.2, wallMat, -2.2, 1.75, -8.2));
    group.add(makeBox(whW + 0.5, 0.24, 4.6, metalRoof, -2.2, 3.16, -8.2));

    if (lv >= 2) {
      var crane1 = createPortCrane(lv >= 4 ? 1.15 : 0.92);
      crane1.position.set(5.4, 0.45, 0.2);
      group.add(crane1);
    }
    if (lv >= 5) {
      var crane2 = createPortCrane(1.05);
      crane2.position.set(5.4, 0.45, 7.4);
      group.add(crane2);
    }

    if (lv >= 3) {
      var lhX = -10.8, lhZ = -7.6;
      group.add(makeCyl(0.55, 0.85, 2.2, 10, whiteMat, lhX, 1.55, lhZ));
      group.add(makeCyl(0.46, 0.55, 1.6, 10, redMat, lhX, 3.45, lhZ));
      group.add(makeCyl(0.42, 0.46, 1.2, 10, whiteMat, lhX, 4.85, lhZ));
      group.add(makeCyl(0.54, 0.54, 0.22, 10, darkMat, lhX, 5.55, lhZ));
      addBeacon(group, lhX, 5.95, lhZ, 0xfff3b0, 0.3);
      group.add(makeCyl(0.08, 0.48, 0.5, 10, redMat, lhX, 6.42, lhZ));
    }

    if (lv >= 4) {
      var rBaseY = 0.45 + hqH + 0.25;
      group.add(makeCyl(0.18, 0.28, 0.9, 8, darkMat, 7.8, rBaseY + 0.45, -8.0));
      var rotor = new THREE.Group();
      rotor.position.set(7.8, rBaseY + 0.98, -8.0);
      rotor.add(makeBox(2.2, 0.32, 0.14, whiteMat, 0, 0.14, 0));
      rotor.add(makeBox(0.32, 0.26, 0.32, darkMat, 0, 0, 0));
      group.add(rotor);
      rotatingRadars.push({ rotor: rotor, speed: 1.6 });
    }

    if (lv >= 5) {
      var poleMat = new THREE.MeshLambertMaterial({ color: 0xd8dce0 });
      var flagMat = new THREE.MeshLambertMaterial({
        map: window.GameTextures.getVietnamFlag(),
        side: THREE.DoubleSide
      });
      group.add(makeCyl(0.05, 0.08, 5.2, 6, poleMat, 8.2, 3.0, -3.2));
      var flag = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.0), flagMat);
      flag.position.set(9.0, 5.0, -3.2);
      flag.castShadow = true;
      group.add(flag);
      animatedFlags.push({ mesh: flag, phase: 1.1 });

      var lampMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
      var lamps = [[5.2, -3.8], [5.2, 4.0], [-6.8, -4.2]];
      for (var i = 0; i < lamps.length; i++) {
        group.add(makeCyl(0.06, 0.09, 3.8, 6, darkMat, lamps[i][0], 2.35, lamps[i][1]));
        group.add(makeBox(0.45, 0.14, 0.22, lampMat, lamps[i][0], 4.2, lamps[i][1], false));
      }
    }
  }

  // =========================================================================
  // QUẢN LÝ BẾN ĐỖ & THAY PHIÊN FIFO CHO TÀU CHIẾN / TÀU NGẦM
  // =========================================================================
  function getFreeBerth() {
    for (var i = 0; i < BERTHS.length; i++) {
      if (!BERTHS[i].occupiedBy) return BERTHS[i];
    }
    return null;
  }

  function countDockedShips() {
    var c = 0;
    for (var i = 0; i < ships.length; i++) {
      if (ships[i].phase === "docked") c++;
    }
    return c;
  }

  function isAnyBerthVacating() {
    for (var i = 0; i < ships.length; i++) {
      if (ships[i].vacatingBerth) return true;
    }
    return false;
  }

  function findOldestDockedShip() {
    var oldest = null;
    for (var i = 0; i < ships.length; i++) {
      var s = ships[i];
      if (s.phase === "docked" && s.berth) {
        if (!oldest || s.dockedAt < oldest.dockedAt) {
          oldest = s;
        }
      }
    }
    return oldest;
  }

  function commandShipToDepart(s) {
    if (!s || s.phase !== "docked" || !s.berth) return false;
    s.vacatingBerth = s.berth;
    s.berth = null;
    s.phase = "departing";
    return true;
  }

  function placeDockedShip(unitType, berthIndex, orderIdx) {
    if (!rootGroup) return false;
    var berth = BERTHS[berthIndex];
    if (!berth || berth.occupiedBy) return false;

    var shipId = "ship_" + (nextShipId++);
    berth.occupiedBy = shipId;

    var mesh = createNavalVesselMesh(unitType);
    mesh.position.set(berth.x, 0.06, berth.z);
    mesh.rotation.y = berth.rotY;
    tagBuilding(mesh, "port");
    rootGroup.add(mesh);

    ships.push({
      id: shipId,
      type: unitType,
      mesh: mesh,
      berth: berth,
      vacatingBerth: null,
      speed: unitType === "patrol_boat" ? 7.5 : 5.4,
      phase: "docked",
      dockedAt: (orderIdx || 0) * 0.01,
      bobPhase: (orderIdx || 0) * 1.6
    });
    return true;
  }

  function buildInitialFleet(lv) {
    // Đỗ sẵn đầy đủ 4/4 bến để khi 1 tàu thay phiên luôn còn 3/4 (75% >= 70%) tàu tại cảng
    placeDockedShip("patrol_boat", 0, 1);
    placeDockedShip(lv >= 2 ? "warship" : "patrol_boat", 1, 2);
    placeDockedShip(lv >= 3 ? "submarine" : "warship", 2, 3);
    placeDockedShip(lv >= 4 ? "destroyer" : (lv >= 2 ? "warship" : "patrol_boat"), 3, 4);
  }

  function pickAmbientShipType() {
    var pool = ["patrol_boat", "warship"];
    if (currentLevel >= 3) pool.push("submarine");
    if (currentLevel >= 4) pool.push("destroyer");
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function trySpawnShipToFreeBerth(unitId) {
    if (!rootGroup) return false;
    var berth = getFreeBerth();
    if (!berth) return false;

    var shipId = "ship_" + (nextShipId++);
    berth.occupiedBy = shipId;

    var type = unitId || "warship";
    var mesh = createNavalVesselMesh(type);
    var startX = -82.0;
    var startZ = berth.z + 20.0;

    mesh.position.set(startX, 0.08, startZ);
    mesh.rotation.y = Math.atan2(berth.x - startX, berth.z - startZ);
    tagBuilding(mesh, "port");
    rootGroup.add(mesh);

    ships.push({
      id: shipId,
      type: type,
      mesh: mesh,
      berth: berth,
      vacatingBerth: null,
      speed: type === "patrol_boat" ? 7.5 : 5.4,
      phase: "arriving",
      dockedAt: 0,
      bobPhase: Math.random() * 6.28
    });
    return true;
  }

  // Gọi tàu mới vào cảng (mặc định priority = true khi người chơi đóng mới tàu)
  function dispatchShip(unitId, options) {
    if (!rootGroup) return false;
    var opts = options || {};
    var type = unitId || "warship";
    var isPriority = opts.priority !== false;

    if (getFreeBerth()) {
      return trySpawnShipToFreeBerth(type);
    }

    var req = { unitId: type, priority: isPriority, evicted: false };
    // Luôn giữ ít nhất 3/4 bến (75%) có tàu: chỉ gọi tàu rời bến khi đủ 4/4 bến và chưa có tàu nào đang rời
    if (!isAnyBerthVacating() && countDockedShips() >= BERTHS.length) {
      var oldest = findOldestDockedShip();
      if (oldest && commandShipToDepart(oldest)) {
        req.evicted = true;
      }
    }

    if (isPriority) {
      // Thay thế đợt thay phiên tự động nếu đang chờ để tàu mới đóng được vào trước
      for (var r = pendingShips.length - 1; r >= 0; r--) {
        if (!pendingShips[r].priority) {
          if (pendingShips[r].evicted) req.evicted = true;
          pendingShips.splice(r, 1);
          break;
        }
      }
      var idx = 0;
      while (idx < pendingShips.length && pendingShips[idx].priority) idx++;
      pendingShips.splice(idx, 0, req);
    } else {
      pendingShips.push(req);
    }
    return true;
  }

  function processPendingShips() {
    if (pendingShips.length === 0) return;
    for (var i = 0; i < pendingShips.length; i++) {
      var req = pendingShips[i];
      if (getFreeBerth()) {
        if (trySpawnShipToFreeBerth(req.unitId)) {
          pendingShips.splice(i, 1);
          i--;
        }
      } else if (!req.evicted && !isAnyBerthVacating() && countDockedShips() >= BERTHS.length) {
        var oldest = findOldestDockedShip();
        if (oldest && commandShipToDepart(oldest)) {
          req.evicted = true;
        }
      }
    }
  }

  function build(level) {
    waterMesh = null;
    foamStrips = [];
    rotatingRadars = [];
    rotatingCranes = [];
    beacons = [];
    animatedFlags = [];
    ships = [];
    pendingShips = [];
    shipRotationTimer = randRange(32.0, 50.0);
    for (var b = 0; b < BERTHS.length; b++) {
      BERTHS[b].occupiedBy = null;
    }

    var lv = Math.max(1, Math.min(5, level || 1));
    currentLevel = lv;
    var group = new THREE.Group();
    group.name = "zone_port";
    group.position.set(CENTER_X, 0, CENTER_Z);
    rootGroup = group;

    buildSeaAndQuay(group, lv);
    buildPiers(group, lv);
    buildPortBuildings(group, lv);
    buildInitialFleet(lv);

    tagBuilding(group, "port");
    return group;
  }

  function update(elapsedSec) {
    var dt = Math.max(0, Math.min(0.2, elapsedSec - lastElapsedSec));
    lastElapsedSec = elapsedSec;

    if (waterTex) {
      waterTex.offset.x = (elapsedSec * 0.018) % 1;
      waterTex.offset.y = (elapsedSec * 0.012) % 1;
    }
    for (var s = 0; s < foamStrips.length; s++) {
      var fm = foamStrips[s];
      var wave = Math.sin(elapsedSec * 2.2 + fm.phase) * 0.14;
      if (fm.axis === "z") fm.mesh.position.z = fm.baseZ + wave;
      else fm.mesh.position.x = fm.baseX + wave;
    }

    for (var r = 0; r < rotatingRadars.length; r++) {
      rotatingRadars[r].rotor.rotation.y = elapsedSec * rotatingRadars[r].speed;
    }
    for (var c = 0; c < rotatingCranes.length; c++) {
      var cr = rotatingCranes[c];
      cr.rotor.rotation.y = Math.sin(elapsedSec * 0.38 + cr.phase) * 0.55;
    }

    for (var b = 0; b < beacons.length; b++) {
      var bk = beacons[b];
      var on = Math.sin(elapsedSec * 3.0 + bk.phase) > -0.15;
      bk.mat.color.setHex(on ? bk.colorOn : 0x4a4532);
    }

    for (var f = 0; f < animatedFlags.length; f++) {
      var fl = animatedFlags[f];
      fl.mesh.rotation.y = Math.sin(elapsedSec * 3.2 + fl.phase) * 0.15;
    }

    // Tự động thay phiên tàu chậm (mỗi 40-65 giây) nếu chưa có tàu nào đang chờ hoặc rời bến
    shipRotationTimer -= dt;
    if (shipRotationTimer <= 0) {
      if (pendingShips.length === 0 && !isAnyBerthVacating() && countDockedShips() >= BERTHS.length) {
        dispatchShip(pickAmbientShipType(), { priority: false });
      }
      shipRotationTimer = randRange(40.0, 65.0);
    }

    processPendingShips();

    for (var i = ships.length - 1; i >= 0; i--) {
      var sh = ships[i];
      sh.mesh.position.y = 0.06 + Math.sin(elapsedSec * 2.0 + sh.bobPhase) * 0.06;
      sh.mesh.rotation.z = Math.sin(elapsedSec * 1.5 + sh.bobPhase) * 0.025;

      if (sh.phase === "arriving" && sh.berth) {
        var dx = sh.berth.x - sh.mesh.position.x;
        var dz = sh.berth.z - sh.mesh.position.z;
        var dist = Math.sqrt(dx * dx + dz * dz);
        if (dist < 0.7) {
          sh.mesh.position.x = sh.berth.x;
          sh.mesh.position.z = sh.berth.z;
          sh.phase = "docked";
          sh.dockedAt = elapsedSec;
        } else {
          var step = Math.min(dist, sh.speed * dt);
          sh.mesh.position.x += (dx / dist) * step;
          sh.mesh.position.z += (dz / dist) * step;
          sh.mesh.rotation.y = lerpAngle(sh.mesh.rotation.y, Math.atan2(dx, dz), dt * 3.5);
        }
      } else if (sh.phase === "docked" && sh.berth) {
        sh.mesh.rotation.y = lerpAngle(sh.mesh.rotation.y, sh.berth.rotY, dt * 3.0);
      } else if (sh.phase === "departing") {
        // Nhả bến trống khi tàu cũ đã chạy ra khỏi vịnh Quân cảng -> tàu mới mới vào đúng bến đó
        if (sh.vacatingBerth && sh.mesh.position.x <= -56.0) {
          sh.vacatingBerth.occupiedBy = null;
          sh.vacatingBerth = null;
        }

        var outX = sh.vacatingBerth ? sh.vacatingBerth.outX : -96.0;
        var outZ = sh.vacatingBerth ? sh.vacatingBerth.outZ : 42.0;
        var odx = outX - sh.mesh.position.x;
        var odz = outZ - sh.mesh.position.z;
        var odist = Math.sqrt(odx * odx + odz * odz);
        if (odist < 3.5) {
          if (sh.vacatingBerth) {
            sh.vacatingBerth.occupiedBy = null;
            sh.vacatingBerth = null;
          }
          if (rootGroup) rootGroup.remove(sh.mesh);
          ships.splice(i, 1);
        } else {
          sh.mesh.position.x += (odx / odist) * sh.speed * dt;
          sh.mesh.position.z += (odz / odist) * sh.speed * dt;
          sh.mesh.rotation.y = lerpAngle(sh.mesh.rotation.y, Math.atan2(odx, odz), dt * 3.5);
        }
      }
    }
  }

  return {
    CENTER_X: CENTER_X,
    CENTER_Z: CENTER_Z,
    build: build,
    update: update,
    dispatchShip: dispatchShip
  };
})();