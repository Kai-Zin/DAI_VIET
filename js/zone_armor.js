// Khu Trên Phải (36, -36): Xưởng tăng đổi hình qua 5 cấp độ nâng cấp
// Gồm nhà xe mái tôn, dãy gara cơ giới, giàn cẩu trục di chuyển, bồn dầu và sân đỗ 6 ô khớp TrafficGraph
window.ZoneArmor = (function () {
  var CENTER_X = 36;
  var CENTER_Z = -36;

  var animatedCranes = [];
  var animatedFlags = [];
  var warningBeacons = [];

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

  function createMetalGarage(width, depth, height, bays, roofTint, openDoorFront) {
    var g = new THREE.Group();

    var wallMat = new THREE.MeshLambertMaterial({ color: 0x9b988d });
    var trimMat = new THREE.MeshLambertMaterial({ color: 0x565c59 });
    var roofMat = new THREE.MeshLambertMaterial({
      map: window.GameTextures.getMetalRoof(roofTint || "#6e7776")
    });
    var doorMat = new THREE.MeshLambertMaterial({ color: 0x4b524f });
    var darkBayMat = new THREE.MeshLambertMaterial({ color: 0x262a29 });
    var hazardMat = new THREE.MeshLambertMaterial({ color: 0xd9a82e });

    g.add(makeBox(width + 0.5, 0.28, depth + 0.5, trimMat, 0, 0.14, 0));
    g.add(makeBox(width, height, depth, wallMat, 0, 0.28 + height / 2, 0));

    var bayW = width / Math.max(1, bays);
    for (var i = 0; i <= bays; i++) {
      var px = -width / 2 + i * bayW;
      g.add(makeBox(0.24, height + 0.1, depth + 0.16, trimMat, px, 0.28 + height / 2, 0));
    }

    var topY = 0.28 + height;
    g.add(makeBox(width + 0.7, 0.22, depth + 0.7, roofMat, 0, topY + 0.11, 0));

    var slopeD = depth * 0.54;
    var slopeF = makeBox(width + 0.6, 0.14, slopeD, roofMat, 0, topY + 0.44, depth * 0.24);
    slopeF.rotation.x = 0.24;
    g.add(slopeF);

    var slopeB = makeBox(width + 0.6, 0.14, slopeD, roofMat, 0, topY + 0.44, -depth * 0.24);
    slopeB.rotation.x = -0.24;
    g.add(slopeB);

    g.add(makeBox(width + 0.65, 0.18, 0.28, trimMat, 0, topY + 0.72, 0));

    var doorH = Math.min(height - 0.65, 2.75);
    var doorW = bayW - 0.65;
    for (var b = 0; b < bays; b++) {
      var bx = -width / 2 + (b + 0.5) * bayW;
      g.add(makeBox(doorW + 0.2, 0.18, 0.14, hazardMat, bx, 0.28 + doorH + 0.14, depth / 2 + 0.04, false));

      if (openDoorFront && b === 0) {
        g.add(makeBox(doorW, doorH, 0.1, darkBayMat, bx, 0.28 + doorH / 2, depth / 2 + 0.03, false));
        g.add(makeBox(doorW, doorH * 0.32, 0.14, doorMat, bx, 0.28 + doorH * 0.84, depth / 2 + 0.06, false));
      } else {
        g.add(makeBox(doorW, doorH, 0.12, doorMat, bx, 0.28 + doorH / 2, depth / 2 + 0.04, false));
        for (var sy = 0.7; sy < doorH; sy += 0.55) {
          g.add(makeBox(doorW - 0.12, 0.06, 0.14, trimMat, bx, 0.28 + sy, depth / 2 + 0.05, false));
        }
      }
    }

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

    var dirtMat = new THREE.MeshLambertMaterial({ color: 0x7b725a });
    var concMat = new THREE.MeshLambertMaterial({ map: window.GameTextures.getConcrete(6, 6) });
    var apronMat = new THREE.MeshLambertMaterial({ color: 0x7a7b75 });
    var lineMat = new THREE.MeshLambertMaterial({ color: 0xd9a82e });

    var basePad = new THREE.Mesh(
      new THREE.PlaneGeometry(24.0, 24.0),
      lv === 1 ? dirtMat : concMat
    );
    basePad.rotation.x = -Math.PI / 2;
    basePad.position.set(0, 0.04, 0);
    basePad.receiveShadow = true;
    group.add(basePad);

    var driveway = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 5.4), apronMat);
    driveway.rotation.x = -Math.PI / 2;
    driveway.position.set(-11.8, 0.046, 2.0);
    driveway.receiveShadow = true;
    group.add(driveway);

    var parkApron = new THREE.Mesh(new THREE.PlaneGeometry(13.6, 14.2), apronMat);
    parkApron.rotation.x = -Math.PI / 2;
    parkApron.position.set(-3.0, 0.048, 1.5);
    parkApron.receiveShadow = true;
    group.add(parkApron);

    var colXs = [-6.5, 0.5];
    var rowZs = [-3.5, 1.5, 6.5];
    for (var c = 0; c < colXs.length; c++) {
      for (var r = 0; r < rowZs.length; r++) {
        var sx = colXs[c];
        var sz = rowZs[r];
        var topL = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.14), lineMat);
        topL.rotation.x = -Math.PI / 2;
        topL.position.set(sx, 0.054, sz - 1.7);
        group.add(topL);

        var botL = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.14), lineMat);
        botL.rotation.x = -Math.PI / 2;
        botL.position.set(sx, 0.054, sz + 1.7);
        group.add(botL);
      }
    }

    var posts = [];
    var half = 12.2;
    for (var p = -half; p <= half; p += 2.44) {
      posts.push({ x: half, z: p });
      posts.push({ x: p, z: -half });
      posts.push({ x: p, z: half });
      if (Math.abs(p - 2.0) > 3.2) {
        posts.push({ x: -half, z: p });
      }
    }

    var dummy = new THREE.Object3D();
    var postMat = new THREE.MeshLambertMaterial({ color: lv === 1 ? 0x6f685a : 0xa5a296 });
    var postInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.32, 1.1, 0.32), postMat, posts.length);
    postInst.castShadow = true;
    for (var i = 0; i < posts.length; i++) {
      dummy.position.set(posts[i].x, 0.55, posts[i].z);
      dummy.updateMatrix();
      postInst.setMatrixAt(i, dummy.matrix);
    }
    postInst.instanceMatrix.needsUpdate = true;
    group.add(postInst);

    if (lv >= 2) {
      var wallMat = new THREE.MeshLambertMaterial({ color: 0xbfb9a8 });
      var roofMat = new THREE.MeshLambertMaterial({ map: window.GameTextures.getMetalRoof("#58625d") });
      group.add(makeBox(1.8, 2.0, 1.8, wallMat, -10.5, 1.0, -2.5));
      group.add(makeBox(2.2, 0.24, 2.2, roofMat, -10.5, 2.12, -2.5));
    }
  }

  function buildWorkshops(group, lv) {
    var mainW = lv === 1 ? 11.4 : (lv <= 3 ? 14.8 : 18.2);
    var mainD = lv >= 4 ? 4.8 : 4.2;
    var mainH = 3.2 + (lv >= 3 ? 0.6 : 0) + (lv >= 5 ? 0.5 : 0);
    var mainBays = lv === 1 ? 3 : (lv <= 3 ? 4 : 5);
    var mainTint = lv >= 4 ? "#5a6661" : "#707a78";

    var mainHall = createMetalGarage(mainW, mainD, mainH, mainBays, mainTint, true);
    mainHall.position.set(-1.0, 0, -8.9);
    group.add(mainHall);

    if (lv >= 3) {
      var skyMat = new THREE.MeshLambertMaterial({ color: 0x505957 });
      var glassMat = new THREE.MeshLambertMaterial({ color: 0x2f434a });
      var skyY = 0.28 + mainH + 0.88;
      group.add(makeBox(mainW * 0.72, 0.62, 1.4, skyMat, -1.0, skyY, -8.9));
      group.add(makeBox(mainW * 0.68, 0.34, 1.48, glassMat, -1.0, skyY + 0.04, -8.9, false));
    }

    if (lv >= 2) {
      var eastLen = lv >= 4 ? 11.2 : 8.2;
      var eastBays = lv >= 4 ? 3 : 2;
      var eastGarage = createMetalGarage(eastLen, 4.0, 3.0, eastBays, "#66706b", false);
      eastGarage.rotation.y = -Math.PI / 2;
      eastGarage.position.set(8.8, 0, 0.8);
      group.add(eastGarage);
    }

    if (lv >= 4) {
      var weldHall = createMetalGarage(6.2, 3.8, 2.9, 2, "#59615e", true);
      weldHall.rotation.y = Math.PI;
      weldHall.position.set(7.6, 0, 9.4);
      group.add(weldHall);

      var stackMat = new THREE.MeshLambertMaterial({ color: 0x4b4f4d });
      var bandMat = new THREE.MeshLambertMaterial({ color: 0xb83c28 });
      group.add(makeCyl(0.28, 0.38, 5.4, 8, stackMat, 10.6, 2.7, -9.6));
      group.add(makeCyl(0.32, 0.32, 0.45, 8, bandMat, 10.6, 4.6, -9.6, false));
    }

    if (lv >= 5) {
      var officeFacade = new THREE.MeshLambertMaterial({
        map: window.GameTextures.getBuildingFacade(3, 2, "#c6c1b2")
      });
      var roofMat = new THREE.MeshLambertMaterial({ color: 0x5c6360 });
      var office = new THREE.Mesh(
        new THREE.BoxGeometry(4.8, 3.2, 3.6),
        [officeFacade, officeFacade, roofMat, roofMat, officeFacade, officeFacade]
      );
      office.position.set(-8.6, 1.6, 9.5);
      office.castShadow = true;
      office.receiveShadow = true;
      group.add(office);
      group.add(makeBox(5.2, 0.24, 4.0, roofMat, -8.6, 3.3, 9.5));

      var beaconMat = new THREE.MeshBasicMaterial({ color: 0xffb703 });
      var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), beaconMat);
      bulb.position.set(-1.0, 0.28 + mainH + 1.4, -8.9);
      group.add(bulb);
      warningBeacons.push({ mesh: bulb, mat: beaconMat, phase: 0.4 });
    }
  }

  function buildIndustrialProps(group, lv) {
    var yellowMat = new THREE.MeshLambertMaterial({ color: 0xd9a82e });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x353938 });
    var barrelMat = new THREE.MeshLambertMaterial({ color: 0x4e5c3e });
    var tankMat = new THREE.MeshLambertMaterial({ color: 0x9c988a });
    var stripeMat = new THREE.MeshLambertMaterial({ color: 0xb84a27 });

    group.add(makeBox(2.6, 0.2, 1.4, darkMat, -1.5, 0.1, 10.2));
    for (var b = 0; b < 3; b++) {
      group.add(makeCyl(0.24, 0.24, 0.72, 8, barrelMat, -2.2 + b * 0.7, 0.54, 10.2));
    }

    if (lv >= 2) {
      var fuelCyl = makeCyl(0.68, 0.68, 3.2, 10, tankMat, 2.0, 0.95, 10.2);
      fuelCyl.rotation.z = Math.PI / 2;
      group.add(fuelCyl);
      var ring = makeCyl(0.7, 0.7, 0.28, 10, stripeMat, 2.0, 0.95, 10.2, false);
      ring.rotation.z = Math.PI / 2;
      group.add(ring);
      group.add(makeBox(0.32, 0.48, 1.1, darkMat, 0.9, 0.24, 10.2));
      group.add(makeBox(0.32, 0.48, 1.1, darkMat, 3.1, 0.24, 10.2));
    }

    if (lv >= 3) {
      var craneXMin = -8.4;
      var craneXMax = 5.4;
      var railZ1 = -6.15;
      var railZ2 = -5.15;
      var craneH = 4.6;

      var ends = [craneXMin, craneXMax];
      for (var e = 0; e < ends.length; e++) {
        group.add(makeBox(0.24, craneH, 0.24, darkMat, ends[e], craneH / 2, railZ1));
        group.add(makeBox(0.24, craneH, 0.24, darkMat, ends[e], craneH / 2, railZ2));
      }
      var span = craneXMax - craneXMin;
      var midX = (craneXMin + craneXMax) / 2;
      group.add(makeBox(span + 0.4, 0.24, 0.22, yellowMat, midX, craneH, railZ1));
      group.add(makeBox(span + 0.4, 0.24, 0.22, yellowMat, midX, craneH, railZ2));

      var trolley = new THREE.Group();
      trolley.position.set(midX, craneH - 0.1, (railZ1 + railZ2) / 2);
      trolley.add(makeBox(1.1, 0.34, 1.35, yellowMat, 0, 0, 0));
      trolley.add(makeBox(0.55, 0.35, 0.55, darkMat, 0, -0.32, 0));
      trolley.add(makeCyl(0.03, 0.03, 1.25, 5, darkMat, 0, -1.05, 0, false));
      trolley.add(makeBox(0.28, 0.24, 0.18, yellowMat, 0, -1.72, 0, false));
      group.add(trolley);

      animatedCranes.push({
        mesh: trolley,
        centerX: midX,
        amp: span * 0.36,
        speed: 0.45
      });
    }

    if (lv >= 4) {
      var lampMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
      var lamps = [[-10.6, -6.2], [5.8, -6.2], [-10.6, 8.2], [5.8, 8.2]];
      for (var k = 0; k < lamps.length; k++) {
        var lx = lamps[k][0], lz = lamps[k][1];
        group.add(makeCyl(0.07, 0.11, 3.8, 6, darkMat, lx, 1.9, lz));
        group.add(makeBox(0.55, 0.14, 0.24, darkMat, lx, 3.82, lz, false));
        group.add(makeBox(0.46, 0.14, 0.24, lampMat, lx, 3.7, lz, false));
      }
    }

    if (lv >= 5) {
      var poleMat = new THREE.MeshLambertMaterial({ color: 0xd8dce0 });
      var flagMat = new THREE.MeshLambertMaterial({
        map: window.GameTextures.getVietnamFlag(),
        side: THREE.DoubleSide
      });
      group.add(makeCyl(0.05, 0.08, 5.0, 6, poleMat, -10.5, 2.5, 6.2));
      var flag = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.0), flagMat);
      flag.position.set(-9.7, 4.4, 6.2);
      flag.castShadow = true;
      group.add(flag);
      animatedFlags.push({ mesh: flag, phase: 2.1 });
    }
  }

  function build(level) {
    animatedCranes = [];
    animatedFlags = [];
    warningBeacons = [];

    var lv = Math.max(1, Math.min(5, level || 1));
    var group = new THREE.Group();
    group.name = "zone_armor";
    group.position.set(CENTER_X, 0, CENTER_Z);

    buildGroundAndYard(group, lv);
    buildWorkshops(group, lv);
    buildIndustrialProps(group, lv);

    tagBuilding(group, "armor");
    return group;
  }

  function update(elapsedSec) {
    for (var i = 0; i < animatedCranes.length; i++) {
      var c = animatedCranes[i];
      c.mesh.position.x = c.centerX + Math.sin(elapsedSec * c.speed) * c.amp;
    }

    for (var f = 0; f < animatedFlags.length; f++) {
      var fl = animatedFlags[f];
      fl.mesh.rotation.y = Math.sin(elapsedSec * 3.2 + fl.phase) * 0.15;
    }

    for (var b = 0; b < warningBeacons.length; b++) {
      var bk = warningBeacons[b];
      var on = Math.sin(elapsedSec * 3.8 + bk.phase) > 0;
      bk.mat.color.setHex(on ? 0xffc83d : 0x6b4e16);
    }
  }

  return {
    CENTER_X: CENTER_X,
    CENTER_Z: CENTER_Z,
    build: build,
    update: update
  };
})();