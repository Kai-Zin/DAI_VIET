// Khu Dưới Giữa (0, 36): Kho hậu cần đổi hình qua 5 cấp độ nâng cấp
// Gồm hệ thống kho hàng mái tôn có cửa bốc dỡ, cụm bồn dầu dự trữ cỡ lớn, đường ống dẫn,
// bãi container (InstancedMesh) và sân đỗ 6 ô khớp TrafficGraph.PARKING_ZONES.logistics
window.ZoneLogistics = (function () {
  var CENTER_X = 0;
  var CENTER_Z = 36;

  var warningBeacons = [];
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

  function createWarehouse(width, depth, height, docks, roofTint) {
    var g = new THREE.Group();
    var wallMat = new THREE.MeshLambertMaterial({ color: 0xb6b2a3 });
    var trimMat = new THREE.MeshLambertMaterial({ color: 0x5d625e });
    var roofMat = new THREE.MeshLambertMaterial({
      map: window.GameTextures.getMetalRoof(roofTint || "#64706c")
    });
    var doorMat = new THREE.MeshLambertMaterial({ color: 0x454c49 });
    var dockMat = new THREE.MeshLambertMaterial({ color: 0x87857c });
    var hazardMat = new THREE.MeshLambertMaterial({ color: 0xd9a82e });

    g.add(makeBox(width + 0.5, 0.36, depth + 0.5, trimMat, 0, 0.18, 0));
    g.add(makeBox(width - 0.4, 0.42, 0.85, dockMat, 0, 0.21, -depth / 2 - 0.45));
    g.add(makeBox(width, height, depth, wallMat, 0, 0.36 + height / 2, 0));

    var topY = 0.36 + height;
    g.add(makeBox(width + 0.7, 0.2, depth + 0.7, roofMat, 0, topY + 0.1, 0));
    var slopeD = depth * 0.54;
    var s1 = makeBox(width + 0.6, 0.14, slopeD, roofMat, 0, topY + 0.42, depth * 0.24);
    s1.rotation.x = 0.22;
    g.add(s1);
    var s2 = makeBox(width + 0.6, 0.14, slopeD, roofMat, 0, topY + 0.42, -depth * 0.24);
    s2.rotation.x = -0.22;
    g.add(s2);
    g.add(makeBox(width + 0.65, 0.16, 0.26, trimMat, 0, topY + 0.68, 0));

    var bayW = width / Math.max(1, docks);
    var doorW = Math.min(2.2, bayW - 0.8);
    var doorH = Math.min(height - 0.65, 2.2);
    for (var i = 0; i < docks; i++) {
      var dx = -width / 2 + (i + 0.5) * bayW;
      g.add(makeBox(doorW, doorH, 0.12, doorMat, dx, 0.36 + doorH / 2, -depth / 2 - 0.04, false));
      g.add(makeBox(doorW + 0.2, 0.16, 0.14, hazardMat, dx, 0.36 + doorH + 0.12, -depth / 2 - 0.04, false));
      g.add(makeBox(doorW + 0.4, 0.1, 0.75, trimMat, dx, 0.36 + doorH + 0.3, -depth / 2 - 0.38));
    }

    return g;
  }

  function createOilTank(radius, height) {
    var g = new THREE.Group();
    var baseMat = new THREE.MeshLambertMaterial({ color: 0x76746b });
    var tankMat = new THREE.MeshLambertMaterial({ color: 0xd8d5ca });
    var stripeMat = new THREE.MeshLambertMaterial({ color: 0xb84a27 });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x3b403e });

    g.add(makeCyl(radius + 0.18, radius + 0.22, 0.26, 12, baseMat, 0, 0.13, 0));
    g.add(makeCyl(radius, radius, height, 14, tankMat, 0, 0.26 + height / 2, 0));
    g.add(makeCyl(radius + 0.03, radius + 0.03, 0.26, 14, stripeMat, 0, 0.26 + height * 0.72, 0, false));
    g.add(makeCyl(radius * 0.25, radius + 0.04, 0.35, 12, tankMat, 0, 0.26 + height + 0.17, 0));
    g.add(makeCyl(0.14, 0.14, 0.25, 6, darkMat, 0, 0.26 + height + 0.42, 0, false));
    g.add(makeBox(0.12, height, 0.38, darkMat, radius + 0.04, 0.26 + height / 2, 0, false));

    return g;
  }

  function buildGroundAndYard(group, lv) {
    var hitPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(24.4, 24.4),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hitPlane.rotation.x = -Math.PI / 2;
    hitPlane.position.set(0, 0.09, 0);
    group.add(hitPlane);

    var dirtMat = new THREE.MeshLambertMaterial({ color: 0x7d745c });
    var concMat = new THREE.MeshLambertMaterial({ map: window.GameTextures.getConcrete(6, 6) });
    var apronMat = new THREE.MeshLambertMaterial({ color: 0x797b74 });
    var lineMat = new THREE.MeshLambertMaterial({ color: 0xd9a82e });

    var basePad = new THREE.Mesh(
      new THREE.PlaneGeometry(24.0, 24.0),
      lv === 1 ? dirtMat : concMat
    );
    basePad.rotation.x = -Math.PI / 2;
    basePad.position.set(0, 0.04, 0);
    basePad.receiveShadow = true;
    group.add(basePad);

    var driveway = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 7.2), apronMat);
    driveway.rotation.x = -Math.PI / 2;
    driveway.position.set(2.0, 0.046, -11.4);
    driveway.receiveShadow = true;
    group.add(driveway);

    var parkApron = new THREE.Mesh(new THREE.PlaneGeometry(13.6, 13.8), apronMat);
    parkApron.rotation.x = -Math.PI / 2;
    parkApron.position.set(0, 0.048, -1.8);
    parkApron.receiveShadow = true;
    group.add(parkApron);

    var colXs = [-4.5, 0.0, 4.5];
    var rowZs = [-5.5, 2.0];
    for (var c = 0; c < colXs.length; c++) {
      for (var r = 0; r < rowZs.length; r++) {
        var sx = colXs[c];
        var sz = rowZs[r];
        var l1 = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 4.8), lineMat);
        l1.rotation.x = -Math.PI / 2;
        l1.position.set(sx - 1.55, 0.054, sz);
        group.add(l1);

        var l2 = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 4.8), lineMat);
        l2.rotation.x = -Math.PI / 2;
        l2.position.set(sx + 1.55, 0.054, sz);
        group.add(l2);
      }
    }

    var posts = [];
    var half = 12.2;
    for (var p = -half; p <= half; p += 2.44) {
      posts.push({ x: -half, z: p });
      posts.push({ x: half, z: p });
      posts.push({ x: p, z: half });
      if (Math.abs(p - 2.0) > 3.2) {
        posts.push({ x: p, z: -half });
      }
    }

    var dummy = new THREE.Object3D();
    var postMat = new THREE.MeshLambertMaterial({ color: lv === 1 ? 0x70695b : 0xa6a398 });
    var postInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 1.05, 0.3), postMat, posts.length);
    postInst.castShadow = true;
    for (var i = 0; i < posts.length; i++) {
      dummy.position.set(posts[i].x, 0.52, posts[i].z);
      dummy.updateMatrix();
      postInst.setMatrixAt(i, dummy.matrix);
    }
    postInst.instanceMatrix.needsUpdate = true;
    group.add(postInst);

    if (lv >= 2) {
      var wallMat = new THREE.MeshLambertMaterial({ color: 0xc5bfb0 });
      var roofMat = new THREE.MeshLambertMaterial({ map: window.GameTextures.getMetalRoof("#58625d") });
      group.add(makeBox(1.9, 2.0, 1.9, wallMat, -3.2, 1.0, -10.5));
      group.add(makeBox(2.3, 0.24, 2.3, roofMat, -3.2, 2.12, -10.5));
    }
  }

  function buildWarehouses(group, lv) {
    var mainW = lv === 1 ? 10.6 : (lv <= 3 ? 14.4 : 18.0);
    var mainD = lv >= 4 ? 4.4 : 3.8;
    var mainH = 2.8 + (lv >= 3 ? 0.55 : 0) + (lv >= 5 ? 0.45 : 0);
    var mainDocks = lv === 1 ? 3 : (lv <= 3 ? 4 : 5);
    var mainTint = lv >= 4 ? "#55635e" : "#6b7774";

    var mainWh = createWarehouse(mainW, mainD, mainH, mainDocks, mainTint);
    mainWh.position.set(0.4, 0, 8.8);
    group.add(mainWh);

    if (lv >= 2) {
      var eastLen = lv >= 4 ? 10.4 : 7.4;
      var eastDocks = lv >= 4 ? 3 : 2;
      var eastWh = createWarehouse(eastLen, 3.4, 2.7, eastDocks, "#626d69");
      eastWh.rotation.y = Math.PI / 2;
      eastWh.position.set(9.4, 0, -0.8);
      group.add(eastWh);
    }

    if (lv >= 5) {
      var facade = new THREE.MeshLambertMaterial({
        map: window.GameTextures.getBuildingFacade(3, 2, "#ccc7b8")
      });
      var roofMat = new THREE.MeshLambertMaterial({ color: 0x59615e });
      var office = new THREE.Mesh(
        new THREE.BoxGeometry(4.4, 3.1, 3.4),
        [facade, facade, roofMat, roofMat, facade, facade]
      );
      office.position.set(8.8, 1.55, -9.2);
      office.castShadow = true;
      office.receiveShadow = true;
      group.add(office);
      group.add(makeBox(4.8, 0.24, 3.8, roofMat, 8.8, 3.22, -9.2));
    }
  }

  function buildOilTankFarm(group, lv) {
    var pipeMat = new THREE.MeshLambertMaterial({ color: 0x5c6360 });
    var valveMat = new THREE.MeshLambertMaterial({ color: 0xb83828 });
    var bermMat = new THREE.MeshLambertMaterial({ color: 0x8a877d });

    var farmLen = lv <= 2 ? 9.4 : 16.4;
    var farmCenterZ = lv <= 2 ? -5.0 : -1.5;
    group.add(makeBox(4.4, 0.34, 0.24, bermMat, -9.4, 0.17, farmCenterZ - farmLen / 2, false));
    group.add(makeBox(4.4, 0.34, 0.24, bermMat, -9.4, 0.17, farmCenterZ + farmLen / 2, false));
    group.add(makeBox(0.24, 0.34, farmLen, bermMat, -11.5, 0.17, farmCenterZ, false));
    group.add(makeBox(0.24, 0.34, farmLen, bermMat, -7.3, 0.17, farmCenterZ, false));

    var tankSpots = [
      { z: -7.2, r: 1.45, h: 2.8 },
      { z: -3.2, r: 1.45, h: 2.8 }
    ];
    if (lv >= 3) tankSpots.push({ z: 0.8, r: 1.55, h: 3.3 });
    if (lv >= 4) tankSpots.push({ z: 4.8, r: 1.55, h: 3.6 });

    for (var i = 0; i < tankSpots.length; i++) {
      var ts = tankSpots[i];
      var hScale = lv >= 5 ? 1.15 : 1.0;
      var tank = createOilTank(ts.r, ts.h * hScale);
      tank.position.set(-9.4, 0, ts.z);
      group.add(tank);
      group.add(makeBox(1.2, 0.18, 0.18, pipeMat, -8.1, 0.65, ts.z, false));
    }

    var firstZ = tankSpots[0].z;
    var lastZ = tankSpots[tankSpots.length - 1].z;
    var pipeLen = (lastZ - firstZ) + 1.0;
    group.add(makeBox(0.22, 0.22, pipeLen, pipeMat, -7.6, 0.65, (firstZ + lastZ) / 2, false));
    group.add(makeBox(0.65, 0.72, 0.9, valveMat, -7.6, 0.36, firstZ - 0.8));

    if (lv >= 4) {
      var bMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
      var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), bMat);
      var topH = tankSpots[tankSpots.length - 1].h * (lv >= 5 ? 1.15 : 1.0);
      bulb.position.set(-9.4, topH + 0.95, tankSpots[tankSpots.length - 1].z);
      group.add(bulb);
      warningBeacons.push({ mesh: bulb, mat: bMat, phase: 1.2 });
    }
  }

  function buildContainersAndProps(group, lv) {
    var boxes = [
      { x: -9.4, y: 0.6, z: 8.8, rot: 0 },
      { x: -9.4, y: 0.6, z: 10.4, rot: 0 }
    ];
    if (lv >= 2) boxes.push({ x: -9.4, y: 1.8, z: 9.6, rot: 0 });
    if (lv >= 3) {
      boxes.push({ x: 8.8, y: 0.6, z: -6.8, rot: Math.PI / 2 });
      boxes.push({ x: 10.4, y: 0.6, z: -6.8, rot: Math.PI / 2 });
    }
    if (lv >= 4) boxes.push({ x: 9.6, y: 1.8, z: -6.8, rot: Math.PI / 2 });

    var dummy = new THREE.Object3D();
    var cGeo = new THREE.BoxGeometry(2.8, 1.16, 1.35);
    var cMat = new THREE.MeshLambertMaterial({ color: 0x4f6348 });
    var cInst = new THREE.InstancedMesh(cGeo, cMat, boxes.length);
    cInst.castShadow = true;
    cInst.receiveShadow = true;

    for (var i = 0; i < boxes.length; i++) {
      var b = boxes[i];
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, b.rot, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      cInst.setMatrixAt(i, dummy.matrix);
    }
    cInst.instanceMatrix.needsUpdate = true;
    group.add(cInst);

    if (lv >= 4) {
      var darkMat = new THREE.MeshLambertMaterial({ color: 0x353938 });
      var lampMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
      var lamps = [[-6.8, -9.6], [6.8, -9.6], [-6.8, 5.6], [6.8, 5.6]];
      for (var k = 0; k < lamps.length; k++) {
        var lx = lamps[k][0], lz = lamps[k][1];
        group.add(makeCyl(0.06, 0.1, 3.7, 6, darkMat, lx, 1.85, lz));
        group.add(makeBox(0.52, 0.14, 0.22, darkMat, lx, 3.72, lz, false));
        group.add(makeBox(0.42, 0.14, 0.22, lampMat, lx, 3.6, lz, false));
      }
    }

    if (lv >= 5) {
      var poleMat = new THREE.MeshLambertMaterial({ color: 0xd8dce0 });
      var flagMat = new THREE.MeshLambertMaterial({
        map: window.GameTextures.getVietnamFlag(),
        side: THREE.DoubleSide
      });
      group.add(makeCyl(0.05, 0.08, 4.8, 6, poleMat, -5.8, 2.4, -10.5));
      var flag = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 0.95), flagMat);
      flag.position.set(-5.05, 4.2, -10.5);
      flag.castShadow = true;
      group.add(flag);
      animatedFlags.push({ mesh: flag, phase: 0.7 });
    }
  }

  function build(level) {
    warningBeacons = [];
    animatedFlags = [];

    var lv = Math.max(1, Math.min(5, level || 1));
    var group = new THREE.Group();
    group.name = "zone_logistics";
    group.position.set(CENTER_X, 0, CENTER_Z);

    buildGroundAndYard(group, lv);
    buildWarehouses(group, lv);
    buildOilTankFarm(group, lv);
    buildContainersAndProps(group, lv);

    tagBuilding(group, "logistics");
    return group;
  }

  function update(elapsedSec) {
    for (var i = 0; i < warningBeacons.length; i++) {
      var bk = warningBeacons[i];
      var on = Math.sin(elapsedSec * 3.6 + bk.phase) > 0;
      bk.mat.color.setHex(on ? 0xff3b30 : 0x5c1916);
    }
    for (var f = 0; f < animatedFlags.length; f++) {
      var fl = animatedFlags[f];
      fl.mesh.rotation.y = Math.sin(elapsedSec * 3.1 + fl.phase) * 0.15;
    }
  }

  return {
    CENTER_X: CENTER_X,
    CENTER_Z: CENTER_Z,
    build: build,
    update: update
  };
})();