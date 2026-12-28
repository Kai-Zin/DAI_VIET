// Khu Trái (-36, 0): Sân bay quân sự đổi hình qua 5 cấp độ nâng cấp
// Gồm đường băng có vạch kẻ & đèn viền, bãi đáp trực thăng chữ H, nhà vòm mái tôn cong,
// đài chỉ huy không lưu có radar quay, ống gió và khu tiếp nhiên liệu hàng không
window.ZoneAirfield = (function () {
  var CENTER_X = -36;
  var CENTER_Z = 0;

  var rotatingRadars = [];
  var runwayLights = [];
  var warningBeacons = [];
  var windsocks = [];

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

  function addBeacon(parent, x, y, z, phase) {
    var mat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
    var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), mat);
    bulb.position.set(x, y, z);
    parent.add(bulb);
    warningBeacons.push({ mesh: bulb, mat: mat, phase: phase || 0 });
  }

  function createHelipad(radius, withCornerLights) {
    var g = new THREE.Group();
    var padMat = new THREE.MeshLambertMaterial({ color: 0x565a5c });
    var yellowMat = new THREE.MeshLambertMaterial({ color: 0xe6b82e });
    var whiteMat = new THREE.MeshLambertMaterial({ color: 0xe5e3d8 });

    var disc = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.04, 16), padMat);
    disc.position.y = 0.035;
    disc.receiveShadow = true;
    g.add(disc);

    var ring = new THREE.Mesh(new THREE.RingGeometry(radius * 0.78, radius * 0.9, 20), yellowMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.062;
    g.add(ring);

    var hBarW = radius * 0.16;
    var hLen = radius * 0.96;
    var hGap = radius * 0.34;
    var leftLeg = new THREE.Mesh(new THREE.PlaneGeometry(hBarW, hLen), whiteMat);
    leftLeg.rotation.x = -Math.PI / 2;
    leftLeg.position.set(-hGap, 0.064, 0);
    g.add(leftLeg);

    var rightLeg = new THREE.Mesh(new THREE.PlaneGeometry(hBarW, hLen), whiteMat);
    rightLeg.rotation.x = -Math.PI / 2;
    rightLeg.position.set(hGap, 0.064, 0);
    g.add(rightLeg);

    var cross = new THREE.Mesh(new THREE.PlaneGeometry(hGap * 2, hBarW), whiteMat);
    cross.rotation.x = -Math.PI / 2;
    cross.position.set(0, 0.064, 0);
    g.add(cross);

    if (withCornerLights) {
      var d = radius * 0.92;
      var corners = [[-d, -d], [d, -d], [-d, d], [d, d]];
      for (var i = 0; i < corners.length; i++) {
        var lMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
        var lMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.18), lMat);
        lMesh.position.set(corners[i][0], 0.08, corners[i][1]);
        g.add(lMesh);
        runwayLights.push({ mat: lMat, phase: i * 1.2, hexOn: 0x38bdf8, hexOff: 0x164e63 });
      }
    }

    return g;
  }

  function createArchHangar(width, depth, wallH, roofTint, openFront) {
    var g = new THREE.Group();
    var radius = width / 2;

    var wallMat = new THREE.MeshLambertMaterial({ color: 0x9b998e });
    var roofMat = new THREE.MeshLambertMaterial({
      map: window.GameTextures.getMetalRoof(roofTint || "#687370")
    });
    var trimMat = new THREE.MeshLambertMaterial({ color: 0x4b524f });
    var darkInsideMat = new THREE.MeshLambertMaterial({ color: 0x242827 });
    var doorMat = new THREE.MeshLambertMaterial({ color: 0x565e5b });
    var hazardMat = new THREE.MeshLambertMaterial({ color: 0xd9a82e });

    g.add(makeBox(width + 0.4, 0.24, depth + 0.4, trimMat, 0, 0.12, 0));
    g.add(makeBox(0.32, wallH, depth, wallMat, -radius + 0.16, 0.24 + wallH / 2, 0));
    g.add(makeBox(0.32, wallH, depth, wallMat, radius - 0.16, 0.24 + wallH / 2, 0));

    var archGeo = new THREE.CylinderGeometry(radius, radius, depth, 14, 1, false, 0, Math.PI);
    var arch = new THREE.Mesh(archGeo, roofMat);
    arch.rotation.z = Math.PI / 2;
    arch.rotation.x = Math.PI / 2;
    arch.position.set(0, 0.24 + wallH, 0);
    arch.castShadow = true;
    arch.receiveShadow = true;
    g.add(arch);

    var ribs = 3;
    for (var r = 0; r < ribs; r++) {
      var rz = -depth * 0.42 + (r / (ribs - 1)) * (depth * 0.84);
      var ribGeo = new THREE.CylinderGeometry(radius + 0.08, radius + 0.08, 0.16, 14, 1, false, 0, Math.PI);
      var rib = new THREE.Mesh(ribGeo, trimMat);
      rib.rotation.z = Math.PI / 2;
      rib.rotation.x = Math.PI / 2;
      rib.position.set(0, 0.24 + wallH, rz);
      g.add(rib);
    }

    g.add(makeBox(width - 0.3, wallH + radius * 0.72, 0.24, wallMat, 0, 0.24 + (wallH + radius * 0.72) / 2, -depth / 2 + 0.12));

    var doorW = width * 0.78;
    var doorH = wallH + radius * 0.56;
    g.add(makeBox(width - 0.2, 0.22, 0.24, hazardMat, 0, 0.24 + doorH + 0.12, depth / 2 - 0.06, false));

    if (openFront) {
      g.add(makeBox(doorW, doorH, 0.12, darkInsideMat, 0, 0.24 + doorH / 2, depth / 2 - 0.12, false));
      g.add(makeBox(doorW * 0.22, doorH, 0.18, doorMat, -doorW * 0.42, 0.24 + doorH / 2, depth / 2 - 0.04));
      g.add(makeBox(doorW * 0.22, doorH, 0.18, doorMat, doorW * 0.42, 0.24 + doorH / 2, depth / 2 - 0.04));
    } else {
      g.add(makeBox(doorW, doorH, 0.16, doorMat, 0, 0.24 + doorH / 2, depth / 2 - 0.08));
    }

    return g;
  }

  function addAirRadar(parent, x, y, z, scale) {
    var s = scale || 1;
    var baseMat = new THREE.MeshLambertMaterial({ color: 0x5c6360 });
    var dishMat = new THREE.MeshLambertMaterial({ color: 0xe2dfd5 });
    var accentMat = new THREE.MeshLambertMaterial({ color: 0xb83828 });

    var unit = new THREE.Group();
    unit.position.set(x, y, z);
    unit.add(makeCyl(0.18 * s, 0.26 * s, 0.85 * s, 8, baseMat, 0, 0.42 * s, 0));

    var rotor = new THREE.Group();
    rotor.position.set(0, 0.92 * s, 0);
    rotor.add(makeBox(2.0 * s, 0.52 * s, 0.16 * s, dishMat, 0, 0.18 * s, 0));
    rotor.add(makeBox(2.05 * s, 0.1 * s, 0.2 * s, accentMat, 0, 0.45 * s, 0, false));
    rotor.add(makeBox(0.32 * s, 0.28 * s, 0.36 * s, baseMat, 0, 0, 0));

    unit.add(rotor);
    parent.add(unit);
    rotatingRadars.push({ rotor: rotor, speed: 1.9 / s });
  }

  function buildRunwayAndApron(group, lv) {
    var hitPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(24.4, 24.4),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hitPlane.rotation.x = -Math.PI / 2;
    hitPlane.position.set(0, 0.09, 0);
    group.add(hitPlane);

    var concMat = new THREE.MeshLambertMaterial({ map: window.GameTextures.getConcrete(6, 6) });
    var asphaltMat = new THREE.MeshLambertMaterial({ color: 0x4b4f52 });
    var apronMat = new THREE.MeshLambertMaterial({ color: 0x7a7b74 });
    var whiteMat = new THREE.MeshLambertMaterial({ color: 0xe6e4da });
    var yellowMat = new THREE.MeshLambertMaterial({ color: 0xd9a82e });

    var basePad = new THREE.Mesh(new THREE.PlaneGeometry(24.0, 24.0), concMat);
    basePad.rotation.x = -Math.PI / 2;
    basePad.position.set(0, 0.04, 0);
    basePad.receiveShadow = true;
    group.add(basePad);

    var rwW = lv >= 4 ? 6.6 : 5.8;
    var runway = new THREE.Mesh(new THREE.PlaneGeometry(rwW, 22.8), asphaltMat);
    runway.rotation.x = -Math.PI / 2;
    runway.position.set(-6.8, 0.048, 0);
    runway.receiveShadow = true;
    group.add(runway);

    for (var z = -7.2; z <= 7.2; z += 2.4) {
      var dash = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 1.3), whiteMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(-6.8, 0.054, z);
      group.add(dash);
    }

    var ends = [-10.0, 10.0];
    for (var e = 0; e < ends.length; e++) {
      for (var k = -2; k <= 2; k++) {
        var keyBar = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 1.8), whiteMat);
        keyBar.rotation.x = -Math.PI / 2;
        keyBar.position.set(-6.8 + k * 0.95, 0.054, ends[e]);
        group.add(keyBar);
      }
    }

    var taxi1 = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 3.0), apronMat);
    taxi1.rotation.x = -Math.PI / 2;
    taxi1.position.set(-1.5, 0.046, -4.4);
    taxi1.receiveShadow = true;
    group.add(taxi1);

    var taxiLine = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 0.16), yellowMat);
    taxiLine.rotation.x = -Math.PI / 2;
    taxiLine.position.set(-1.5, 0.054, -4.4);
    group.add(taxiLine);

    var fuelDrive = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 7.2), apronMat);
    fuelDrive.rotation.x = -Math.PI / 2;
    fuelDrive.position.set(7.4, 0.046, 11.4);
    fuelDrive.receiveShadow = true;
    group.add(fuelDrive);

    var fuelZs = [5.2, 8.8];
    for (var f = 0; f < fuelZs.length; f++) {
      var fl1 = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.14), yellowMat);
      fl1.rotation.x = -Math.PI / 2;
      fl1.position.set(7.8, 0.054, fuelZs[f] - 1.35);
      group.add(fl1);
      var fl2 = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.14), yellowMat);
      fl2.rotation.x = -Math.PI / 2;
      fl2.position.set(7.8, 0.054, fuelZs[f] + 1.35);
      group.add(fl2);
    }

    var heli1 = createHelipad(2.85, lv >= 3);
    heli1.position.set(1.8, 0, 6.8);
    group.add(heli1);

    if (lv >= 2) {
      var heli2 = createHelipad(2.85, lv >= 4);
      heli2.position.set(1.8, 0, -0.2);
      group.add(heli2);
    }

    if (lv >= 3) {
      var sideXs = [-6.8 - rwW / 2 - 0.35, -6.8 + rwW / 2 + 0.35];
      for (var sx = 0; sx < sideXs.length; sx++) {
        for (var lz = -9.5; lz <= 9.5; lz += 3.8) {
          var isEnd = Math.abs(lz) > 8.0;
          var onHex = isEnd ? 0x22c55e : 0xfef08a;
          var offHex = isEnd ? 0x14532d : 0x713f12;
          var lMat = new THREE.MeshBasicMaterial({ color: onHex });
          var lamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), lMat);
          lamp.position.set(sideXs[sx], 0.1, lz);
          group.add(lamp);
          runwayLights.push({ mat: lMat, phase: lz * 0.4, hexOn: onHex, hexOff: offHex });
        }
      }
    }

    var posts = [];
    var half = 12.2;
    for (var p = -half; p <= half; p += 2.44) {
      posts.push({ x: -half, z: p });
      posts.push({ x: half, z: p });
      posts.push({ x: p, z: -half });
      if (Math.abs(p - 7.0) > 3.0) {
        posts.push({ x: p, z: half });
      }
    }
    var dummy = new THREE.Object3D();
    var postMat = new THREE.MeshLambertMaterial({ color: 0x98968b });
    var postInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 1.0, 0.28), postMat, posts.length);
    postInst.castShadow = true;
    for (var i = 0; i < posts.length; i++) {
      dummy.position.set(posts[i].x, 0.5, posts[i].z);
      dummy.updateMatrix();
      postInst.setMatrixAt(i, dummy.matrix);
    }
    postInst.instanceMatrix.needsUpdate = true;
    group.add(postInst);
  }

  function buildHangars(group, lv) {
    var h1W = lv >= 4 ? 6.4 : 5.4;
    var h1D = lv >= 4 ? 5.6 : 4.8;
    var h1Wall = lv >= 4 ? 1.55 : 1.2;
    var h1Tint = lv >= 4 ? "#5a6664" : "#707a78";
    var hangar1 = createArchHangar(h1W, h1D, h1Wall, h1Tint, true);
    hangar1.position.set(1.8, 0, -8.4);
    group.add(hangar1);

    if (lv >= 3) {
      var h2W = lv >= 5 ? 5.6 : 4.8;
      var h2D = lv >= 5 ? 5.4 : 4.8;
      var hangar2 = createArchHangar(h2W, h2D, 1.35, "#646f6c", lv >= 5);
      hangar2.position.set(8.4, 0, -8.4);
      group.add(hangar2);
    }
  }

  function buildControlTower(group, lv) {
    var tower = new THREE.Group();
    tower.position.set(9.0, 0, -0.8);

    var wallMat = new THREE.MeshLambertMaterial({ color: 0xc8c3b4 });
    var trimMat = new THREE.MeshLambertMaterial({ color: 0x7e7c73 });
    var roofMat = new THREE.MeshLambertMaterial({ color: 0x525a57 });
    var glassMat = new THREE.MeshLambertMaterial({ color: 0x20353d });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x353938 });

    var baseW = lv >= 3 ? 4.2 : 3.2;
    var baseD = lv >= 3 ? 3.8 : 3.0;
    var baseH = lv >= 4 ? 2.4 : 1.8;
    tower.add(makeBox(baseW, baseH, baseD, wallMat, 0, baseH / 2, 0));
    tower.add(makeBox(baseW + 0.3, 0.22, baseD + 0.3, trimMat, 0, baseH + 0.11, 0));

    var shaftH = 1.8 + lv * 0.85;
    var shaftW = lv >= 4 ? 2.1 : 1.7;
    var shaftBaseY = baseH + 0.2;
    tower.add(makeBox(shaftW, shaftH, shaftW, wallMat, 0, shaftBaseY + shaftH / 2, 0));

    var cabY = shaftBaseY + shaftH;
    var cabW = shaftW + 1.1;
    tower.add(makeBox(cabW + 0.45, 0.22, cabW + 0.45, trimMat, 0, cabY + 0.11, 0));
    tower.add(makeBox(cabW, 1.25, cabW, glassMat, 0, cabY + 0.84, 0));
    var cw = cabW / 2 - 0.06;
    var cPos = [[-cw, -cw], [cw, -cw], [-cw, cw], [cw, cw]];
    for (var c = 0; c < cPos.length; c++) {
      tower.add(makeBox(0.18, 1.28, 0.18, trimMat, cPos[c][0], cabY + 0.84, cPos[c][1], false));
    }

    var roofY = cabY + 1.56;
    tower.add(makeBox(cabW + 0.65, 0.26, cabW + 0.65, roofMat, 0, roofY, 0));

    if (lv >= 2) {
      addAirRadar(tower, 0, roofY + 0.14, 0, lv >= 4 ? 1.0 : 0.78);
    }

    tower.add(makeCyl(0.04, 0.08, 2.2, 6, darkMat, -cabW * 0.35, roofY + 1.2, -cabW * 0.35));
    addBeacon(tower, -cabW * 0.35, roofY + 2.38, -cabW * 0.35, 0.5);

    if (lv >= 5) {
      var domeMat = new THREE.MeshLambertMaterial({ color: 0xe2dfd5 });
      var dome = new THREE.Mesh(new THREE.SphereGeometry(0.92, 10, 8), domeMat);
      dome.position.set(cabW * 0.35, roofY + 0.75, cabW * 0.35);
      dome.castShadow = true;
      tower.add(dome);
    }

    group.add(tower);
  }

  function buildAirfieldProps(group, lv) {
    var poleMat = new THREE.MeshLambertMaterial({ color: 0xd8dce0 });
    var sockMat = new THREE.MeshLambertMaterial({ color: 0xe85d22 });
    var tankMat = new THREE.MeshLambertMaterial({ color: 0xd9d6cb });
    var stripeMat = new THREE.MeshLambertMaterial({ color: 0xb83828 });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x383c3b });

    group.add(makeCyl(0.05, 0.08, 3.4, 6, poleMat, -10.8, 1.7, -9.6));
    var sockPivot = new THREE.Group();
    sockPivot.position.set(-10.8, 3.25, -9.6);
    var cone = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.1, 1.35, 8), sockMat);
    cone.rotation.z = -Math.PI / 2;
    cone.position.set(0.72, 0, 0);
    sockPivot.add(cone);
    group.add(sockPivot);
    windsocks.push({ pivot: sockPivot, phase: 0.9 });

    if (lv >= 2) {
      var count = lv >= 4 ? 2 : 1;
      for (var t = 0; t < count; t++) {
        var tz = 2.6 + t * 1.45;
        var fuelCyl = makeCyl(0.55, 0.55, 2.8, 10, tankMat, 10.6, 0.82, tz);
        fuelCyl.rotation.x = Math.PI / 2;
        group.add(fuelCyl);
        var ring = makeCyl(0.57, 0.57, 0.24, 10, stripeMat, 10.6, 0.82, tz, false);
        ring.rotation.x = Math.PI / 2;
        group.add(ring);
      }
    }

    if (lv >= 4) {
      var lampMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
      var lamps = [[-2.2, -10.8], [11.0, -4.6], [-2.2, 10.8], [11.0, 10.8]];
      for (var k = 0; k < lamps.length; k++) {
        var lx = lamps[k][0], lz = lamps[k][1];
        group.add(makeCyl(0.06, 0.1, 3.8, 6, darkMat, lx, 1.9, lz));
        group.add(makeBox(0.52, 0.14, 0.22, darkMat, lx, 3.82, lz, false));
        group.add(makeBox(0.42, 0.14, 0.22, lampMat, lx, 3.7, lz, false));
      }
    }
  }

  function build(level) {
    rotatingRadars = [];
    runwayLights = [];
    warningBeacons = [];
    windsocks = [];

    var lv = Math.max(1, Math.min(5, level || 1));
    var group = new THREE.Group();
    group.name = "zone_airfield";
    group.position.set(CENTER_X, 0, CENTER_Z);

    buildRunwayAndApron(group, lv);
    buildHangars(group, lv);
    buildControlTower(group, lv);
    buildAirfieldProps(group, lv);

    tagBuilding(group, "airfield");
    return group;
  }

  function update(elapsedSec) {
    for (var i = 0; i < rotatingRadars.length; i++) {
      var r = rotatingRadars[i];
      r.rotor.rotation.y = elapsedSec * r.speed;
    }
    for (var w = 0; w < windsocks.length; w++) {
      var ws = windsocks[w];
      ws.pivot.rotation.y = Math.sin(elapsedSec * 2.2 + ws.phase) * 0.28;
      ws.pivot.rotation.z = Math.sin(elapsedSec * 4.5 + ws.phase) * 0.08;
    }
    for (var b = 0; b < warningBeacons.length; b++) {
      var bk = warningBeacons[b];
      var on = Math.sin(elapsedSec * 4.0 + bk.phase) > 0;
      bk.mat.color.setHex(on ? 0xff3b30 : 0x5c1916);
    }
    for (var l = 0; l < runwayLights.length; l++) {
      var rl = runwayLights[l];
      var lit = Math.sin(elapsedSec * 3.2 - rl.phase) > -0.2;
      rl.mat.color.setHex(lit ? rl.hexOn : rl.hexOff);
    }
  }

  return {
    CENTER_X: CENTER_X,
    CENTER_Z: CENTER_Z,
    build: build,
    update: update
  };
})();