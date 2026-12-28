// Khu Phải (36, 0): Trận địa pháo đổi hình qua 5 cấp độ nâng cấp
// Gồm các ụ công sự bao cát (InstancedMesh), lưới ngụy trang, pháo & phòng không trực chiến,
// hầm đạn, radar dẫn bắn quay và sân đỗ 6 ô khớp TrafficGraph.PARKING_ZONES.artillery
window.ZoneArtillery = (function () {
  var CENTER_X = 36;
  var CENTER_Z = 0;

  var rotatingRadars = [];
  var trackingTurrets = [];
  var warningBeacons = [];
  var camoNetTex = null;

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

  function getCamoNetTexture() {
    if (camoNetTex) return camoNetTex;
    var c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    var ctx = c.getContext("2d");

    ctx.fillStyle = "#485735";
    ctx.fillRect(0, 0, 128, 128);

    var colors = ["#384629", "#645a3d", "#55643d", "#3f4a2e"];
    for (var i = 0; i < 42; i++) {
      ctx.fillStyle = colors[i % colors.length];
      var rx = (i * 37) % 128;
      var ry = (i * 53) % 128;
      ctx.beginPath();
      ctx.ellipse(rx, ry, 14 + (i % 9), 9 + (i % 7), (i % 5) * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = "rgba(25, 30, 18, 0.35)";
    ctx.lineWidth = 2;
    for (var p = 0; p < 128; p += 16) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p + 128, 128);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(p, 128);
      ctx.lineTo(p + 128, 0);
      ctx.stroke();
    }

    camoNetTex = new THREE.CanvasTexture(c);
    camoNetTex.wrapS = THREE.RepeatWrapping;
    camoNetTex.wrapT = THREE.RepeatWrapping;
    camoNetTex.repeat.set(2, 2);
    return camoNetTex;
  }

  function createCamoCanopy(w, d, h) {
    var g = new THREE.Group();
    var poleMat = new THREE.MeshLambertMaterial({ color: 0x3b4039 });
    var netMat = new THREE.MeshLambertMaterial({
      map: getCamoNetTexture(),
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide
    });

    var hw = w / 2;
    var hd = d / 2;
    var corners = [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd]];
    for (var i = 0; i < corners.length; i++) {
      g.add(makeCyl(0.06, 0.08, h, 5, poleMat, corners[i][0], h / 2, corners[i][1]));
    }

    var topNet = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.5, d + 0.5), netMat);
    topNet.rotation.x = -Math.PI / 2;
    topNet.position.set(0, h, 0);
    topNet.castShadow = true;
    topNet.receiveShadow = true;
    g.add(topNet);

    var drapeH = 0.55;
    var drapeF = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.4, drapeH), netMat);
    drapeF.position.set(0, h - drapeH / 2, hd + 0.15);
    g.add(drapeF);

    var drapeB = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.4, drapeH), netMat);
    drapeB.position.set(0, h - drapeH / 2, -hd - 0.15);
    g.add(drapeB);

    return g;
  }

  function createStaticHowitzer() {
    var g = new THREE.Group();
    var oliveMat = new THREE.MeshLambertMaterial({ color: 0x4d593c });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x2e3330 });
    var wheelMat = new THREE.MeshLambertMaterial({ color: 0x222423 });

    var trailL = makeBox(0.18, 0.16, 1.9, oliveMat, -0.52, 0.16, -0.85);
    trailL.rotation.y = -0.32;
    g.add(trailL);
    var trailR = makeBox(0.18, 0.16, 1.9, oliveMat, 0.52, 0.16, -0.85);
    trailR.rotation.y = 0.32;
    g.add(trailR);

    var wL = makeCyl(0.34, 0.34, 0.2, 8, wheelMat, -0.68, 0.34, 0.15, false);
    wL.rotation.z = Math.PI / 2;
    g.add(wL);
    var wR = makeCyl(0.34, 0.34, 0.2, 8, wheelMat, 0.68, 0.34, 0.15, false);
    wR.rotation.z = Math.PI / 2;
    g.add(wR);

    var gunPivot = new THREE.Group();
    gunPivot.position.set(0, 0.66, 0.15);
    gunPivot.add(makeBox(1.18, 0.72, 0.12, oliveMat, 0, 0.12, 0.25));
    gunPivot.add(makeBox(0.36, 0.34, 0.95, darkMat, 0, 0.08, 0.05));

    var barrel = makeCyl(0.075, 0.1, 2.5, 8, darkMat, 0, 0.52, 1.25);
    barrel.rotation.x = Math.PI / 2 - 0.34;
    gunPivot.add(barrel);
    g.add(gunPivot);

    g.rotation.y = Math.PI * 0.5;
    return g;
  }

  function createStaticAAGun() {
    var g = new THREE.Group();
    var baseMat = new THREE.MeshLambertMaterial({ color: 0x565d53 });
    var oliveMat = new THREE.MeshLambertMaterial({ color: 0x4b573b });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x2d3230 });
    var tipMat = new THREE.MeshLambertMaterial({ color: 0xa63429 });

    g.add(makeCyl(0.85, 1.0, 0.36, 10, baseMat, 0, 0.18, 0));

    var turret = new THREE.Group();
    turret.position.set(0, 0.55, 0);
    turret.add(makeBox(1.05, 0.62, 1.15, oliveMat, 0, 0.25, 0));

    var bL = makeCyl(0.05, 0.06, 1.8, 6, darkMat, -0.22, 0.78, 0.72);
    bL.rotation.x = Math.PI / 2 - 0.68;
    turret.add(bL);
    var bR = makeCyl(0.05, 0.06, 1.8, 6, darkMat, 0.22, 0.78, 0.72);
    bR.rotation.x = Math.PI / 2 - 0.68;
    turret.add(bR);

    var mL = makeCyl(0.11, 0.11, 1.2, 6, oliveMat, -0.68, 0.58, 0.32, false);
    mL.rotation.x = Math.PI / 2 - 0.55;
    turret.add(mL);
    var mR = makeCyl(0.11, 0.11, 1.2, 6, oliveMat, 0.68, 0.58, 0.32, false);
    mR.rotation.x = Math.PI / 2 - 0.55;
    turret.add(mR);
    turret.add(makeBox(0.14, 0.14, 0.16, tipMat, -0.68, 0.9, 0.78, false));
    turret.add(makeBox(0.14, 0.14, 0.16, tipMat, 0.68, 0.9, 0.78, false));

    g.add(turret);
    trackingTurrets.push({ mesh: turret, phase: Math.random() * 6.28 });
    return g;
  }

  function addFireControlRadar(parent, x, y, z, scale) {
    var s = scale || 1;
    var baseMat = new THREE.MeshLambertMaterial({ color: 0x4f5748 });
    var dishMat = new THREE.MeshLambertMaterial({ color: 0xc8c5b6 });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x313634 });

    var unit = new THREE.Group();
    unit.position.set(x, y, z);
    unit.add(makeCyl(0.2 * s, 0.3 * s, 1.0 * s, 8, baseMat, 0, 0.5 * s, 0));

    var rotor = new THREE.Group();
    rotor.position.set(0, 1.08 * s, 0);
    rotor.add(makeBox(0.32 * s, 0.34 * s, 0.32 * s, darkMat, 0, 0, 0));
    rotor.add(makeBox(1.9 * s, 0.65 * s, 0.14 * s, dishMat, 0, 0.25 * s, 0.18 * s));
    rotor.add(makeBox(1.95 * s, 0.1 * s, 0.18 * s, darkMat, 0, 0.58 * s, 0.18 * s, false));
    rotor.add(makeBox(1.95 * s, 0.1 * s, 0.18 * s, darkMat, 0, -0.06 * s, 0.18 * s, false));

    unit.add(rotor);
    parent.add(unit);
    rotatingRadars.push({ rotor: rotor, speed: 1.75 / s });
  }

  function buildGroundAndSandbags(group, lv) {
    var hitPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(24.4, 24.4),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hitPlane.rotation.x = -Math.PI / 2;
    hitPlane.position.set(0, 0.09, 0);
    group.add(hitPlane);

    var dirtMat = new THREE.MeshLambertMaterial({ color: 0x6f684c });
    var gravelMat = new THREE.MeshLambertMaterial({ color: 0x7b786a });
    var concMat = new THREE.MeshLambertMaterial({ map: window.GameTextures.getConcrete(6, 6) });
    var lineMat = new THREE.MeshLambertMaterial({ color: 0xd9a82e });

    var basePad = new THREE.Mesh(
      new THREE.PlaneGeometry(24.0, 24.0),
      lv <= 2 ? dirtMat : concMat
    );
    basePad.rotation.x = -Math.PI / 2;
    basePad.position.set(0, 0.04, 0);
    basePad.receiveShadow = true;
    group.add(basePad);

    var driveway = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 5.4), gravelMat);
    driveway.rotation.x = -Math.PI / 2;
    driveway.position.set(-11.8, 0.046, -4.0);
    driveway.receiveShadow = true;
    group.add(driveway);

    var parkApron = new THREE.Mesh(new THREE.PlaneGeometry(13.2, 15.8), gravelMat);
    parkApron.rotation.x = -Math.PI / 2;
    parkApron.position.set(-3.0, 0.048, -2.0);
    parkApron.receiveShadow = true;
    group.add(parkApron);

    var colXs = [-6.5, 0.5];
    var rowZs = [-7.5, -2.0, 3.5];
    for (var c = 0; c < colXs.length; c++) {
      for (var r = 0; r < rowZs.length; r++) {
        var sx = colXs[c];
        var sz = rowZs[r];
        var l1 = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.14), lineMat);
        l1.rotation.x = -Math.PI / 2;
        l1.position.set(sx, 0.054, sz - 1.85);
        group.add(l1);

        var l2 = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.14), lineMat);
        l2.rotation.x = -Math.PI / 2;
        l2.position.set(sx, 0.054, sz + 1.85);
        group.add(l2);
      }
    }

    var bags = [];
    var half = 11.9;

    function pushWallLine(x1, z1, x2, z2, layers) {
      var dx = x2 - x1;
      var dz = z2 - z1;
      var len = Math.sqrt(dx * dx + dz * dz) || 1;
      var count = Math.max(1, Math.floor(len / 0.85));
      var rotY = Math.atan2(dx, dz) + Math.PI / 2;
      for (var ly = 0; ly < layers; ly++) {
        for (var i = 0; i <= count; i++) {
          var t = i / count;
          var stagger = (ly % 2 === 1) ? 0.35 / len : 0;
          var tt = Math.min(1, t + stagger);
          bags.push({
            x: x1 + dx * tt,
            y: 0.18 + ly * 0.3,
            z: z1 + dz * tt,
            rotY: rotY
          });
        }
      }
    }

    function pushSandbagRing(cx, cz, radius, layers) {
      var segs = 14;
      for (var ly = 0; ly < layers; ly++) {
        for (var s = 0; s < segs; s++) {
          var ang = (s / segs) * Math.PI * 2 + (ly % 2) * 0.22;
          if (Math.cos(ang) < -0.78) continue;
          bags.push({
            x: cx + Math.cos(ang) * radius,
            y: 0.18 + ly * 0.28,
            z: cz + Math.sin(ang) * radius,
            rotY: -ang + Math.PI / 2
          });
        }
      }
    }

    var perimLayers = lv >= 3 ? 3 : 2;
    pushWallLine(-half, -half, half, -half, perimLayers);
    pushWallLine(-half, half, half, half, perimLayers);
    pushWallLine(half, -half, half, half, perimLayers);
    pushWallLine(-half, -half, -half, -7.2, perimLayers);
    pushWallLine(-half, -0.8, -half, half, perimLayers);

    var pitSpots = getEmplacementSpots(lv);
    for (var p = 0; p < pitSpots.length; p++) {
      pushSandbagRing(pitSpots[p].x, pitSpots[p].z, 2.25, lv >= 4 ? 3 : 2);
    }

    var dummy = new THREE.Object3D();
    var bagGeo = new THREE.BoxGeometry(0.78, 0.28, 0.42);
    var bagMat = new THREE.MeshLambertMaterial({ color: 0xa79670 });
    var bagInst = new THREE.InstancedMesh(bagGeo, bagMat, bags.length);
    bagInst.castShadow = true;
    bagInst.receiveShadow = true;

    for (var b = 0; b < bags.length; b++) {
      dummy.position.set(bags[b].x, bags[b].y, bags[b].z);
      dummy.rotation.set(0, bags[b].rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bagInst.setMatrixAt(b, dummy.matrix);
    }
    bagInst.instanceMatrix.needsUpdate = true;
    group.add(bagInst);
  }

  function getEmplacementSpots(lv) {
    var list = [{ x: 7.6, z: -6.5, type: "howitzer", net: true }];
    if (lv >= 2) list.push({ x: 7.6, z: 0.2, type: "aa", net: true });
    if (lv >= 3) list.push({ x: 7.6, z: 6.9, type: "howitzer", net: true });
    if (lv >= 4) list.push({ x: 0.8, z: 8.6, type: "aa", net: true });
    if (lv >= 5) list.push({ x: -5.4, z: 8.6, type: "howitzer", net: true });
    return list;
  }

  function buildEmplacements(group, lv) {
    var pits = getEmplacementSpots(lv);
    var padMat = new THREE.MeshLambertMaterial({ color: 0x67655b });

    for (var i = 0; i < pits.length; i++) {
      var pt = pits[i];
      var floor = makeCyl(2.05, 2.05, 0.08, 12, padMat, pt.x, 0.05, pt.z, false);
      group.add(floor);

      var weapon = pt.type === "aa" ? createStaticAAGun() : createStaticHowitzer();
      weapon.position.set(pt.x, 0.08, pt.z);
      group.add(weapon);

      if (pt.net) {
        var canopy = createCamoCanopy(4.3, 4.3, pt.type === "aa" ? 3.2 : 2.75);
        canopy.position.set(pt.x, 0, pt.z);
        group.add(canopy);
      }
    }

    if (lv >= 3) {
      var parkCanopy1 = createCamoCanopy(5.6, 12.6, 3.85);
      parkCanopy1.position.set(0.5, 0, -2.0);
      group.add(parkCanopy1);
    }
    if (lv >= 5) {
      var parkCanopy2 = createCamoCanopy(5.6, 12.6, 3.85);
      parkCanopy2.position.set(-6.5, 0, -2.0);
      group.add(parkCanopy2);
    }
  }

  function buildBunkersAndRadar(group, lv) {
    var concMat = new THREE.MeshLambertMaterial({ color: 0x8a877c });
    var roofMat = new THREE.MeshLambertMaterial({ color: 0x525a48 });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x343836 });
    var crateMat = new THREE.MeshLambertMaterial({ color: 0x5d6945 });
    var hazardMat = new THREE.MeshLambertMaterial({ color: 0xd9a82e });

    var ammoW = lv >= 3 ? 4.2 : 3.2;
    group.add(makeBox(ammoW, 1.55, 3.2, concMat, -9.4, 0.78, 8.6));
    group.add(makeBox(ammoW + 0.4, 0.24, 3.5, roofMat, -9.4, 1.66, 8.6));
    group.add(makeBox(1.1, 1.1, 0.14, darkMat, -9.4, 0.58, 6.95, false));
    group.add(makeBox(ammoW - 0.6, 0.18, 0.14, hazardMat, -9.4, 1.38, 6.96, false));

    for (var c = 0; c < 3; c++) {
      group.add(makeBox(0.85, 0.48, 0.55, crateMat, -10.2 + c * 0.92, 0.24, 6.0));
      if (lv >= 2 && c < 2) {
        group.add(makeBox(0.8, 0.46, 0.52, crateMat, -9.8 + c * 0.92, 0.72, 6.0));
      }
    }

    if (lv >= 2) {
      var ammoNet = createCamoCanopy(ammoW + 1.1, 4.0, 2.35);
      ammoNet.position.set(-9.4, 0, 8.6);
      group.add(ammoNet);
    }

    if (lv >= 2) {
      var cmdH = lv >= 4 ? 2.5 : 1.85;
      group.add(makeBox(3.8, cmdH, 2.6, concMat, -9.4, cmdH / 2, -9.8));
      group.add(makeBox(4.1, 0.24, 2.9, roofMat, -9.4, cmdH + 0.12, -9.8));
      group.add(makeBox(1.8, 0.42, 0.12, darkMat, -9.4, cmdH - 0.5, -8.48, false));

      if (lv >= 3) {
        addFireControlRadar(group, -9.4, cmdH + 0.22, -9.8, lv >= 5 ? 1.1 : 0.88);
      }
    }

    if (lv >= 4) {
      group.add(makeBox(1.5, 2.8, 1.5, darkMat, 10.2, 1.4, -10.2));
      addFireControlRadar(group, 10.2, 2.8, -10.2, 0.95);

      var beaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
      var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), beaconMat);
      bulb.position.set(10.2, 4.75, -10.2);
      group.add(bulb);
      warningBeacons.push({ mesh: bulb, mat: beaconMat, phase: 0.8 });
    }

    if (lv >= 5) {
      var lampMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
      var lamps = [[-10.6, -1.2], [-10.6, 5.2], [4.2, -10.4], [4.2, 5.8]];
      for (var k = 0; k < lamps.length; k++) {
        var lx = lamps[k][0], lz = lamps[k][1];
        group.add(makeCyl(0.06, 0.1, 3.6, 6, darkMat, lx, 1.8, lz));
        group.add(makeBox(0.5, 0.14, 0.22, darkMat, lx, 3.62, lz, false));
        group.add(makeBox(0.42, 0.14, 0.22, lampMat, lx, 3.5, lz, false));
      }
    }
  }

  function build(level) {
    rotatingRadars = [];
    trackingTurrets = [];
    warningBeacons = [];

    var lv = Math.max(1, Math.min(5, level || 1));
    var group = new THREE.Group();
    group.name = "zone_artillery";
    group.position.set(CENTER_X, 0, CENTER_Z);

    buildGroundAndSandbags(group, lv);
    buildEmplacements(group, lv);
    buildBunkersAndRadar(group, lv);

    tagBuilding(group, "artillery");
    return group;
  }

  function update(elapsedSec) {
    for (var i = 0; i < rotatingRadars.length; i++) {
      var r = rotatingRadars[i];
      r.rotor.rotation.y = elapsedSec * r.speed;
    }
    for (var t = 0; t < trackingTurrets.length; t++) {
      var tr = trackingTurrets[t];
      tr.mesh.rotation.y = Math.sin(elapsedSec * 0.55 + tr.phase) * 0.85;
    }
    for (var b = 0; b < warningBeacons.length; b++) {
      var bk = warningBeacons[b];
      var on = Math.sin(elapsedSec * 4.0 + bk.phase) > 0;
      bk.mat.color.setHex(on ? 0xff3b30 : 0x5c1916);
    }
  }

  return {
    CENTER_X: CENTER_X,
    CENTER_Z: CENTER_Z,
    build: build,
    update: update
  };
})();