// Khu Dưới Phải (36, 36): Viện nghiên cứu công nghệ quân sự đổi hình qua 5 cấp độ nâng cấp
// Gồm tòa nhà thí nghiệm hiện đại, mái vòm quan trắc (radome), chảo vệ tinh quay,
// dàn pin mặt trời, vườn cảnh quan và sân đỗ 3 ô phía Bắc khớp TrafficGraph.PARKING_ZONES.training
window.ZoneResearch = (function () {
  var CENTER_X = 36;
  var CENTER_Z = 36;

  var rotatingDishes = [];
  var techBeacons = [];
  var animatedFlags = [];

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

  function addSatelliteDish(parent, x, y, z, scale) {
    var s = scale || 1;
    var baseMat = new THREE.MeshLambertMaterial({ color: 0x626b70 });
    var dishMat = new THREE.MeshLambertMaterial({ color: 0xe2e6ea });
    var accentMat = new THREE.MeshLambertMaterial({ color: 0x38bdf8 });

    var unit = new THREE.Group();
    unit.position.set(x, y, z);
    unit.add(makeCyl(0.18 * s, 0.28 * s, 0.9 * s, 8, baseMat, 0, 0.45 * s, 0));

    var rotor = new THREE.Group();
    rotor.position.set(0, 0.96 * s, 0);
    var dish = new THREE.Mesh(new THREE.CylinderGeometry(0.95 * s, 0.2 * s, 0.28 * s, 12), dishMat);
    dish.position.set(0, 0.26 * s, 0.2 * s);
    dish.rotation.x = Math.PI * 0.36;
    dish.castShadow = true;
    rotor.add(dish);
    rotor.add(makeCyl(0.04 * s, 0.04 * s, 0.68 * s, 6, accentMat, 0, 0.38 * s, 0.52 * s, false));

    unit.add(rotor);
    parent.add(unit);
    rotatingDishes.push({ rotor: rotor, speed: 0.75 / s, phase: x * 0.3 + z * 0.2 });
  }

  function addTechBeacon(parent, x, y, z, phase) {
    var mat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), mat);
    bulb.position.set(x, y, z);
    parent.add(bulb);
    techBeacons.push({ mesh: bulb, mat: mat, phase: phase || 0 });
  }

  function buildGroundAndParking(group, lv) {
    var hitPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(24.4, 24.4),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hitPlane.rotation.x = -Math.PI / 2;
    hitPlane.position.set(0, 0.09, 0);
    group.add(hitPlane);

    var concMat = new THREE.MeshLambertMaterial({ map: window.GameTextures.getConcrete(6, 6) });
    var plazaMat = new THREE.MeshLambertMaterial({ color: lv >= 3 ? 0xb4b8ba : 0x9c9e99 });
    var driveMat = new THREE.MeshLambertMaterial({ color: 0x73787a });
    var lineMat = new THREE.MeshLambertMaterial({ color: 0xe2e6e8 });

    var basePad = new THREE.Mesh(new THREE.PlaneGeometry(24.0, 24.0), concMat);
    basePad.rotation.x = -Math.PI / 2;
    basePad.position.set(0, 0.04, 0);
    basePad.receiveShadow = true;
    group.add(basePad);

    var driveway = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 7.2), driveMat);
    driveway.rotation.x = -Math.PI / 2;
    driveway.position.set(-2.0, 0.046, -11.4);
    driveway.receiveShadow = true;
    group.add(driveway);

    var parkApron = new THREE.Mesh(new THREE.PlaneGeometry(15.6, 6.2), driveMat);
    parkApron.rotation.x = -Math.PI / 2;
    parkApron.position.set(-0.5, 0.048, -6.2);
    parkApron.receiveShadow = true;
    group.add(parkApron);

    var slotXs = [-6.0, -0.5, 5.0];
    for (var s = 0; s < slotXs.length; s++) {
      var l1 = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 4.4), lineMat);
      l1.rotation.x = -Math.PI / 2;
      l1.position.set(slotXs[s] - 1.5, 0.054, -6.0);
      group.add(l1);

      var l2 = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 4.4), lineMat);
      l2.rotation.x = -Math.PI / 2;
      l2.position.set(slotXs[s] + 1.5, 0.054, -6.0);
      group.add(l2);
    }

    var plaza = new THREE.Mesh(new THREE.PlaneGeometry(18.0, 5.2), plazaMat);
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.set(0, 0.047, 0.0);
    plaza.receiveShadow = true;
    group.add(plaza);

    var posts = [];
    var half = 12.2;
    for (var p = -half; p <= half; p += 2.44) {
      posts.push({ x: -half, z: p });
      posts.push({ x: half, z: p });
      posts.push({ x: p, z: half });
      if (Math.abs(p + 2.0) > 3.1) {
        posts.push({ x: p, z: -half });
      }
    }
    var dummy = new THREE.Object3D();
    var postMat = new THREE.MeshLambertMaterial({ color: 0xaab0b2 });
    var postInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 1.05, 0.28), postMat, posts.length);
    postInst.castShadow = true;
    for (var i = 0; i < posts.length; i++) {
      dummy.position.set(posts[i].x, 0.52, posts[i].z);
      dummy.updateMatrix();
      postInst.setMatrixAt(i, dummy.matrix);
    }
    postInst.instanceMatrix.needsUpdate = true;
    group.add(postInst);

    if (lv >= 2) {
      var wallMat = new THREE.MeshLambertMaterial({ color: 0xd4d8da });
      var roofMat = new THREE.MeshLambertMaterial({ color: 0x435361 });
      group.add(makeBox(1.8, 2.0, 1.8, wallMat, -6.8, 1.0, -10.5));
      group.add(makeBox(2.2, 0.22, 2.2, roofMat, -6.8, 2.1, -10.5));
    }
  }

  function buildLabBuildings(group, lv) {
    var floors = lv === 1 ? 2 : (lv <= 3 ? 3 : 4);
    var mainW = lv === 1 ? 9.6 : (lv <= 3 ? 11.4 : 13.0);
    var mainD = lv >= 4 ? 5.4 : 4.6;
    var mainH = floors * 1.4;

    var facadeMain = new THREE.MeshLambertMaterial({
      map: window.GameTextures.getBuildingFacade(lv === 1 ? 5 : 7, floors, "#d4d9dc")
    });
    var facadeSide = new THREE.MeshLambertMaterial({
      map: window.GameTextures.getBuildingFacade(2, floors, "#c4cbd0")
    });
    var roofMat = new THREE.MeshLambertMaterial({ color: 0x5c6870 });
    var trimMat = new THREE.MeshLambertMaterial({ color: 0x9aa4aa });
    var glassBlueMat = new THREE.MeshLambertMaterial({ color: 0x244c63 });
    var accentMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    var lab = new THREE.Group();
    lab.position.set(0, 0, 6.6);

    lab.add(makeBox(mainW + 0.9, 0.36, mainD + 0.9, trimMat, 0, 0.18, 0));
    var body = new THREE.Mesh(
      new THREE.BoxGeometry(mainW, mainH, mainD),
      [facadeSide, facadeSide, roofMat, roofMat, facadeMain, facadeMain]
    );
    body.position.set(0, 0.36 + mainH / 2, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    lab.add(body);

    var topY = 0.36 + mainH;
    lab.add(makeBox(mainW + 0.4, 0.26, mainD + 0.4, trimMat, 0, topY + 0.13, 0));

    lab.add(makeBox(3.4, 2.2, 0.9, glassBlueMat, 0, 1.46, -mainD / 2 - 0.35));
    lab.add(makeBox(3.8, 0.2, 1.4, trimMat, 0, 2.62, -mainD / 2 - 0.55));
    if (lv >= 3) {
      lab.add(makeBox(mainW - 0.8, 0.12, 0.12, accentMat, 0, topY + 0.15, -mainD / 2 - 0.22, false));
    }

    if (lv >= 2) {
      var wingH = Math.max(2.6, mainH - 1.2);
      var wingMat = new THREE.MeshLambertMaterial({
        map: window.GameTextures.getBuildingFacade(3, Math.max(2, floors - 1), "#ccd2d6")
      });
      var wingW = new THREE.Mesh(
        new THREE.BoxGeometry(4.2, wingH, 5.2),
        [wingMat, wingMat, roofMat, roofMat, wingMat, wingMat]
      );
      wingW.position.set(-mainW / 2 - 1.8, 0.36 + wingH / 2, -1.0);
      wingW.castShadow = true;
      wingW.receiveShadow = true;
      lab.add(wingW);
      lab.add(makeBox(4.5, 0.22, 5.5, trimMat, -mainW / 2 - 1.8, 0.36 + wingH + 0.11, -1.0));
    }

    if (lv >= 3) {
      var eastWingH = Math.max(2.6, mainH - 1.4);
      lab.add(makeBox(4.2, eastWingH, 4.6, trimMat, mainW / 2 + 1.8, 0.36 + eastWingH / 2, -0.8));

      var domeMat = new THREE.MeshLambertMaterial({ color: 0xe6eaed });
      var domeY = 0.36 + eastWingH + 0.15;
      var dome = new THREE.Mesh(new THREE.SphereGeometry(1.75, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), domeMat);
      dome.position.set(mainW / 2 + 1.8, domeY, -0.8);
      dome.castShadow = true;
      lab.add(dome);
      addTechBeacon(lab, mainW / 2 + 1.8, domeY + 1.85, -0.8, 0.6);
    }

    if (lv >= 4) {
      var solarMat = new THREE.MeshLambertMaterial({ color: 0x1d3b58 });
      for (var sp = -3.2; sp <= 3.2; sp += 1.6) {
        var panel = makeBox(1.3, 0.08, 2.2, solarMat, sp, topY + 0.55, 0.5);
        panel.rotation.x = 0.25;
        lab.add(panel);
      }
      addSatelliteDish(lab, -mainW / 2 + 1.4, topY + 0.25, -1.0, 0.95);
    }

    if (lv >= 5) {
      lab.add(makeBox(4.4, 1.8, 3.2, glassBlueMat, 0, topY + 1.15, -0.2));
      lab.add(makeBox(4.8, 0.22, 3.6, trimMat, 0, topY + 2.15, -0.2));
      lab.add(makeBox(4.6, 0.1, 3.4, accentMat, 0, topY + 2.3, -0.2, false));

      addSatelliteDish(lab, 0, topY + 2.32, -0.2, 1.15);
      addTechBeacon(lab, -2.2, topY + 2.45, -1.6, 1.5);
      addTechBeacon(lab, 2.2, topY + 2.45, -1.6, 4.2);
    }

    group.add(lab);
  }

  function buildCampusProps(group, lv) {
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x3b4247 });
    var tankMat = new THREE.MeshLambertMaterial({ color: 0xd9dee0 });
    var borderMat = new THREE.MeshLambertMaterial({ color: 0xaab0b2 });
    var trunkMat = new THREE.MeshLambertMaterial({ color: 0x5c4734 });
    var crownMat = new THREE.MeshLambertMaterial({ color: 0x466636 });

    group.add(makeBox(2.2, 1.2, 1.6, tankMat, -9.8, 0.6, -2.2));
    group.add(makeCyl(0.42, 0.42, 1.5, 10, darkMat, -9.8, 0.75, -0.2));

    if (lv >= 2) {
      group.add(makeBox(2.0, 0.35, 2.0, borderMat, 9.6, 0.18, -9.4));
      addSatelliteDish(group, 9.6, 0.35, -9.4, lv >= 4 ? 1.15 : 0.85);
    }

    if (lv >= 3) {
      var trees = [[-9.6, 1.2], [9.6, 1.2], [-9.6, -6.2], [9.6, -4.6]];
      for (var t = 0; t < trees.length; t++) {
        var tx = trees[t][0], tz = trees[t][1];
        group.add(makeBox(1.4, 0.24, 1.4, borderMat, tx, 0.12, tz, false));
        group.add(makeCyl(0.12, 0.18, 1.1, 6, trunkMat, tx, 0.65, tz));
        group.add(makeCyl(0.1, 0.82, 1.35, 7, crownMat, tx, 1.65, tz));
      }
    }

    if (lv >= 4) {
      var lampMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
      var lamps = [[-7.2, -1.8], [7.2, -1.8], [-7.2, 2.2], [7.2, 2.2]];
      for (var k = 0; k < lamps.length; k++) {
        var lx = lamps[k][0], lz = lamps[k][1];
        group.add(makeCyl(0.06, 0.09, 3.5, 6, darkMat, lx, 1.75, lz));
        group.add(makeBox(0.48, 0.12, 0.2, darkMat, lx, 3.52, lz, false));
        group.add(makeBox(0.4, 0.12, 0.2, lampMat, lx, 3.42, lz, false));
      }
    }

    if (lv >= 5) {
      var poleMat = new THREE.MeshLambertMaterial({ color: 0xd8dce0 });
      var flagMat = new THREE.MeshLambertMaterial({
        map: window.GameTextures.getVietnamFlag(),
        side: THREE.DoubleSide
      });
      group.add(makeBox(1.5, 0.24, 1.5, borderMat, 0, 0.12, -1.2));
      group.add(makeCyl(0.05, 0.07, 4.9, 6, poleMat, 0, 2.55, -1.2));
      var flag = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 0.95), flagMat);
      flag.position.set(0.76, 4.4, -1.2);
      flag.castShadow = true;
      group.add(flag);
      animatedFlags.push({ mesh: flag, phase: 1.8 });
    }
  }

  function build(level) {
    rotatingDishes = [];
    techBeacons = [];
    animatedFlags = [];

    var lv = Math.max(1, Math.min(5, level || 1));
    var group = new THREE.Group();
    group.name = "zone_research";
    group.position.set(CENTER_X, 0, CENTER_Z);

    buildGroundAndParking(group, lv);
    buildLabBuildings(group, lv);
    buildCampusProps(group, lv);

    tagBuilding(group, "research");
    return group;
  }

  function update(elapsedSec) {
    for (var i = 0; i < rotatingDishes.length; i++) {
      var d = rotatingDishes[i];
      d.rotor.rotation.y = Math.sin(elapsedSec * d.speed + d.phase) * 1.15;
    }
    for (var b = 0; b < techBeacons.length; b++) {
      var bk = techBeacons[b];
      var on = Math.sin(elapsedSec * 3.4 + bk.phase) > -0.1;
      bk.mat.color.setHex(on ? 0x38bdf8 : 0x164e63);
    }
    for (var f = 0; f < animatedFlags.length; f++) {
      var fl = animatedFlags[f];
      fl.mesh.rotation.y = Math.sin(elapsedSec * 3.2 + fl.phase) * 0.15;
    }
  }

  return {
    CENTER_X: CENTER_X,
    CENTER_Z: CENTER_Z,
    build: build,
    update: update
  };
})();