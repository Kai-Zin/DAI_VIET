// Khu Giữa Trên (0, -36): Tổ hợp tên lửa đạn đạo ICBM đổi hình qua 5 cấp độ
// Xây dựng hài hòa ngay trên sân bê tông và 2 nhánh đường vào/ra hiện có trong zone_ground.js
// Không cản lối di chuyển và bệ đỗ của đoàn xe ICBM tại (0, -36)
window.ZoneICBM = (function () {
  var CENTER_X = 0;
  var CENTER_Z = -36;

  var rotatingRadars = [];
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

  function addWarningBeacon(parent, x, y, z, phase, isRed) {
    var mat = new THREE.MeshBasicMaterial({ color: isRed ? 0xff3b30 : 0xffb703 });
    var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), mat);
    bulb.position.set(x, y, z);
    parent.add(bulb);
    warningBeacons.push({
      mesh: bulb,
      mat: mat,
      phase: phase || 0,
      isRed: Boolean(isRed)
    });
  }

  function addRadarUnit(parent, x, y, z, scale) {
    var s = scale || 1;
    var baseMat = new THREE.MeshLambertMaterial({ color: 0x5c635e });
    var dishMat = new THREE.MeshLambertMaterial({ color: 0xd6d3c7 });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x323634 });

    var unit = new THREE.Group();
    unit.position.set(x, y, z);
    unit.add(makeCyl(0.24 * s, 0.34 * s, 1.1 * s, 8, baseMat, 0, 0.55 * s, 0));

    var rotor = new THREE.Group();
    rotor.position.set(0, 1.2 * s, 0);
    rotor.add(makeBox(0.32 * s, 0.36 * s, 0.32 * s, darkMat, 0, 0, 0));

    var dish = new THREE.Mesh(new THREE.CylinderGeometry(0.95 * s, 0.25 * s, 0.26 * s, 10), dishMat);
    dish.position.set(0, 0.28 * s, 0.22 * s);
    dish.rotation.x = Math.PI * 0.4;
    dish.castShadow = true;
    rotor.add(dish);
    rotor.add(makeCyl(0.04 * s, 0.04 * s, 0.65 * s, 5, darkMat, 0, 0.36 * s, 0.58 * s, false));

    unit.add(rotor);
    parent.add(unit);
    rotatingRadars.push({ rotor: rotor, speed: 1.4 / s });
  }

  function buildSecurityPerimeter(group, lv) {
    var hitPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(25.2, 23.2),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hitPlane.rotation.x = -Math.PI / 2;
    hitPlane.position.set(0, 0.09, -1.0);
    group.add(hitPlane);

    var wallMat = new THREE.MeshLambertMaterial({ color: lv >= 3 ? 0x8b897e : 0x7a786e });
    var postMat = new THREE.MeshLambertMaterial({ color: 0x525550 });
    var hazardMat = new THREE.MeshLambertMaterial({ color: 0xd9a82e });
    var wireMat = new THREE.MeshLambertMaterial({ color: 0x3b3f3e });

    var posts = [];
    var panels = [];

    for (var x = -13.2; x <= 13.2; x += 2.64) {
      posts.push({ x: x, z: -13.2 });
      if (x < 13.0) panels.push({ x: x + 1.32, z: -13.2, rotY: 0, len: 2.5 });
    }
    for (var z = -10.8; z <= 11.0; z += 2.72) {
      posts.push({ x: -13.2, z: z });
      posts.push({ x: 13.2, z: z });
      panels.push({ x: -13.2, z: z - 1.36, rotY: Math.PI / 2, len: 2.58 });
      panels.push({ x: 13.2, z: z - 1.36, rotY: Math.PI / 2, len: 2.58 });
    }
    for (var sx = -5.4; sx <= 5.4; sx += 2.7) {
      posts.push({ x: sx, z: 11.0 });
      if (sx < 5.0) panels.push({ x: sx + 1.35, z: 11.0, rotY: 0, len: 2.56 });
    }

    var dummy = new THREE.Object3D();
    var wallH = lv >= 4 ? 1.85 : 1.45;
    var panelInst = new THREE.InstancedMesh(new THREE.BoxGeometry(2.54, wallH, 0.24), wallMat, panels.length);
    panelInst.castShadow = true;
    panelInst.receiveShadow = true;
    for (var i = 0; i < panels.length; i++) {
      dummy.position.set(panels[i].x, wallH / 2, panels[i].z);
      dummy.rotation.set(0, panels[i].rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      panelInst.setMatrixAt(i, dummy.matrix);
    }
    panelInst.instanceMatrix.needsUpdate = true;
    group.add(panelInst);

    var postInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.38, wallH + 0.45, 0.38), postMat, posts.length);
    postInst.castShadow = true;
    for (var j = 0; j < posts.length; j++) {
      dummy.position.set(posts[j].x, (wallH + 0.45) / 2, posts[j].z);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      postInst.setMatrixAt(j, dummy.matrix);
    }
    postInst.instanceMatrix.needsUpdate = true;
    group.add(postInst);

    if (lv >= 3) {
      group.add(makeBox(26.4, 0.14, 0.14, wireMat, 0, wallH + 0.38, -13.2, false));
      group.add(makeBox(0.14, 0.14, 24.2, wireMat, -13.2, wallH + 0.38, -1.1, false));
      group.add(makeBox(0.14, 0.14, 24.2, wireMat, 13.2, wallH + 0.38, -1.1, false));
    }

    var gatePillars = [-12.6, -6.2, 6.2, 12.6];
    for (var g = 0; g < gatePillars.length; g++) {
      var gx = gatePillars[g];
      group.add(makeBox(0.68, 2.5, 0.68, postMat, gx, 1.25, 11.0));
      group.add(makeBox(0.74, 0.22, 0.74, hazardMat, gx, 2.1, 11.0, false));
      addWarningBeacon(group, gx, 2.68, 11.0, g * 1.4, g % 2 === 0);
    }

    var boothMat = new THREE.MeshLambertMaterial({ color: 0xc5bfb0 });
    var roofMat = new THREE.MeshLambertMaterial({ color: 0x4b5346 });
    var glassMat = new THREE.MeshLambertMaterial({ color: 0x26353a });

    var boothW = lv >= 3 ? 4.4 : 2.6;
    group.add(makeBox(boothW, 2.15, 2.2, boothMat, 0, 1.08, 9.5));
    group.add(makeBox(boothW + 0.5, 0.26, 2.6, roofMat, 0, 2.28, 9.5));
    group.add(makeBox(boothW - 0.6, 0.65, 0.1, glassMat, 0, 1.48, 10.62, false));
    group.add(makeBox(boothW - 0.6, 0.26, 0.12, hazardMat, 0, 0.45, 10.62, false));
    addWarningBeacon(group, 0, 2.58, 9.5, 0.7, true);
  }

  function buildAssemblyHangar(group, lv) {
    var hangar = new THREE.Group();
    hangar.position.set(-7.1, 0, -7.6);

    var w = lv >= 4 ? 8.8 : 7.6;
    var d = lv >= 2 ? 5.2 : 4.4;
    var h = 4.2 + lv * 0.55;

    var wallMat = new THREE.MeshLambertMaterial({ color: 0x9b998e });
    var darkMetalMat = new THREE.MeshLambertMaterial({ color: 0x434947 });
    var roofMat = new THREE.MeshLambertMaterial({
      map: window.GameTextures.getMetalRoof(lv >= 4 ? "#5a6362" : "#6f7776")
    });
    var doorMat = new THREE.MeshLambertMaterial({ color: 0x565d5a });
    var hazardMat = new THREE.MeshLambertMaterial({ color: 0xd9a82e });

    hangar.add(makeBox(w, h, d, wallMat, 0, h / 2, 0));
    for (var bx = -w / 2 + 0.4; bx <= w / 2 - 0.3; bx += 2.2) {
      hangar.add(makeBox(0.28, h + 0.1, d + 0.22, darkMetalMat, bx, h / 2, 0));
    }

    hangar.add(makeBox(w + 0.6, 0.34, d + 0.6, roofMat, 0, h + 0.17, 0));
    if (lv >= 3) {
      hangar.add(makeBox(w * 0.78, 0.75, d * 0.58, roofMat, 0, h + 0.68, 0));
    }

    var doorW = Math.min(w - 1.6, 4.4 + (lv >= 4 ? 1.2 : 0));
    var doorH = h - 0.85;
    hangar.add(makeBox(doorW + 0.45, doorH + 0.35, 0.24, darkMetalMat, 0, (doorH + 0.35) / 2, d / 2 + 0.04));
    hangar.add(makeBox(doorW, doorH, 0.16, doorMat, 0, doorH / 2, d / 2 + 0.12));
    hangar.add(makeBox(doorW + 0.4, 0.24, 0.28, hazardMat, 0, doorH + 0.28, d / 2 + 0.12, false));

    for (var dy = 0.8; dy < doorH - 0.3; dy += 0.75) {
      hangar.add(makeBox(doorW - 0.2, 0.08, 0.18, darkMetalMat, 0, dy, d / 2 + 0.14, false));
    }

    var topY = lv >= 3 ? h + 1.2 : h + 0.5;
    addWarningBeacon(hangar, -w / 2 + 0.5, topY, -d / 2 + 0.5, 0.0, true);
    addWarningBeacon(hangar, w / 2 - 0.5, topY, d / 2 - 0.5, 3.14, true);

    group.add(hangar);
  }

  function buildLaunchGantry(group, lv) {
    var gantry = new THREE.Group();
    gantry.position.set(-4.5, 0, -3.55);

    var steelMat = new THREE.MeshLambertMaterial({ color: 0x5c6360 });
    var redSteelMat = new THREE.MeshLambertMaterial({ color: 0xa63c2d });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x353938 });
    var hazardMat = new THREE.MeshLambertMaterial({ color: 0xd9a82e });

    var towerH = 4.6 + lv * 1.15;
    var tw = 2.0;
    var td = 1.4;

    gantry.add(makeBox(tw + 0.7, 0.42, td + 0.6, darkMat, 0, 0.21, 0));

    var corners = [[-tw / 2, -td / 2], [tw / 2, -td / 2], [-tw / 2, td / 2], [tw / 2, td / 2]];
    for (var c = 0; c < corners.length; c++) {
      gantry.add(makeBox(0.18, towerH, 0.18, steelMat, corners[c][0], 0.42 + towerH / 2, corners[c][1]));
    }

    var decks = Math.max(2, lv + 1);
    for (var d = 1; d <= decks; d++) {
      var y = 0.42 + (d / decks) * towerH;
      var barMat = (d % 2 === 0) ? redSteelMat : steelMat;
      gantry.add(makeBox(tw + 0.2, 0.16, td + 0.2, barMat, 0, y, 0));

      if (lv >= 2 && (d === decks || d === Math.ceil(decks / 2))) {
        gantry.add(makeBox(0.18, 0.18, 1.05, hazardMat, -0.65, y, td / 2 + 0.48));
        gantry.add(makeBox(0.18, 0.18, 1.05, hazardMat, 0.65, y, td / 2 + 0.48));
      }
    }

    if (lv >= 3) {
      gantry.add(makeBox(0.24, 0.24, 2.2, redSteelMat, 0, 0.62 + towerH, 0.55));
    }
    addWarningBeacon(gantry, 0, 0.75 + towerH, 0, 1.5, true);

    group.add(gantry);
  }

  function buildCommandBunkerAndRadar(group, lv) {
    var bunker = new THREE.Group();
    bunker.position.set(6.8, 0, -8.3);

    var concMat = new THREE.MeshLambertMaterial({ color: 0x8e8c80 });
    var roofMat = new THREE.MeshLambertMaterial({ color: 0x565e50 });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x353938 });
    var glassMat = new THREE.MeshLambertMaterial({ color: 0x26353a });

    var bw = lv >= 3 ? 6.8 : 5.4;
    var bd = lv >= 3 ? 4.4 : 3.6;
    var bh = lv >= 4 ? 2.6 : 1.9;
    bunker.add(makeBox(bw, bh, bd, concMat, 0, bh / 2, 0));
    bunker.add(makeBox(bw + 0.4, 0.3, bd + 0.4, roofMat, 0, bh + 0.15, 0));

    bunker.add(makeBox(1.5, 1.35, 0.18, darkMat, -bw * 0.22, 0.72, bd / 2 + 0.05));
    bunker.add(makeBox(2.2, 0.45, 0.12, glassMat, bw * 0.18, bh - 0.55, bd / 2 + 0.05, false));

    if (lv >= 5) {
      bunker.add(makeBox(3.4, 1.6, 2.6, concMat, -0.8, bh + 1.05, 0));
      bunker.add(makeBox(3.1, 0.55, 2.7, glassMat, -0.8, bh + 1.25, 0, false));
      bunker.add(makeBox(3.8, 0.24, 3.0, roofMat, -0.8, bh + 1.95, 0));
      addWarningBeacon(bunker, -0.8, bh + 2.25, 0, 2.2, false);
    }

    if (lv >= 2) {
      addRadarUnit(bunker, bw * 0.26, bh + 0.28, -0.3, lv >= 4 ? 1.05 : 0.85);
    }

    group.add(bunker);

    if (lv >= 4) {
      var towerMat = new THREE.MeshLambertMaterial({ color: 0x626761 });
      group.add(makeBox(1.6, 3.4, 1.6, towerMat, 11.1, 1.7, -11.3));
      addRadarUnit(group, 11.1, 3.4, -11.3, 1.15);
    }
  }

  function buildSiloPads(group, lv) {
    if (lv < 4) return;
    var siloPositions = lv >= 5 ? [{ x: -2.1, z: 5.2 }, { x: 2.1, z: 5.2 }] : [{ x: 0, z: 5.2 }];

    var ringMat = new THREE.MeshLambertMaterial({ color: 0x6e7068 });
    var hatchMat = new THREE.MeshLambertMaterial({ color: 0x4b5349 });
    var hazardMat = new THREE.MeshLambertMaterial({ color: 0xd9a82e });

    for (var i = 0; i < siloPositions.length; i++) {
      var sp = siloPositions[i];
      var s = new THREE.Group();
      s.position.set(sp.x, 0, sp.z);

      s.add(makeBox(3.4, 0.24, 3.4, ringMat, 0, 0.12, 0));
      s.add(makeCyl(1.25, 1.35, 0.34, 12, hazardMat, 0, 0.26, 0));
      s.add(makeCyl(1.08, 1.08, 0.42, 12, hatchMat, 0, 0.32, 0));
      s.add(makeBox(1.9, 0.12, 0.22, ringMat, 0, 0.56, 0, false));

      group.add(s);
    }
  }

  function build(level) {
    rotatingRadars = [];
    warningBeacons = [];

    var lv = Math.max(1, Math.min(5, level || 1));
    var group = new THREE.Group();
    group.name = "zone_icbm";
    group.position.set(CENTER_X, 0, CENTER_Z);

    buildSecurityPerimeter(group, lv);
    buildAssemblyHangar(group, lv);
    buildLaunchGantry(group, lv);
    buildCommandBunkerAndRadar(group, lv);
    buildSiloPads(group, lv);

    tagBuilding(group, "icbm");
    return group;
  }

  function update(elapsedSec) {
    for (var i = 0; i < rotatingRadars.length; i++) {
      var r = rotatingRadars[i];
      r.rotor.rotation.y = elapsedSec * r.speed;
    }

    for (var k = 0; k < warningBeacons.length; k++) {
      var b = warningBeacons[k];
      var pulse = Math.sin(elapsedSec * 4.2 + b.phase);
      var on = pulse > 0;
      if (b.isRed) {
        b.mat.color.setHex(on ? 0xff3b30 : 0x5c1916);
      } else {
        b.mat.color.setHex(on ? 0xffc83d : 0x6b4e16);
      }
      var sc = on ? 1.12 : 0.82;
      b.mesh.scale.set(sc, sc, sc);
    }
  }

  return {
    CENTER_X: CENTER_X,
    CENTER_Z: CENTER_Z,
    build: build,
    update: update
  };
})();