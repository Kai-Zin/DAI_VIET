// Thư viện dùng chung cho các chiến trường 4x (Quần đảo, Tổng hợp, Nội lục) - v1.0.8
// - Toán học địa hình: hash2, valueNoise2D, fbm, smoothstep, sampleSpline
// - Texture Canvas: mặt nước, đường băng sân bay, đường nhựa
// - Dựng khối công trình tái sử dụng: cầu dài, sân bay, cầu cảng, pháo đài, rừng InstancedMesh, hạm đội chi tiết
window.BattleMapCommon = (function () {
  var waterTex = null;
  var runwayTex = null;
  var roadTex = null;

  function hash2(ix, iz) {
    var n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function valueNoise2D(x, z) {
    var ix = Math.floor(x);
    var iz = Math.floor(z);
    var fx = x - ix;
    var fz = z - iz;
    var ux = fx * fx * (3 - 2 * fx);
    var uz = fz * fz * (3 - 2 * fz);
    var a = hash2(ix, iz);
    var b = hash2(ix + 1, iz);
    var c = hash2(ix, iz + 1);
    var d = hash2(ix + 1, iz + 1);
    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  }

  function fbm(x, z, octaves) {
    var val = 0;
    var amp = 0.5;
    var freq = 1.0;
    var oct = octaves || 4;
    for (var i = 0; i < oct; i++) {
      val += amp * (valueNoise2D(x * freq, z * freq) * 2 - 1);
      freq *= 2.04;
      amp *= 0.48;
    }
    return val;
  }

  function smoothstep(e0, e1, x) {
    var t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  }

  function makeBox(w, h, d, mat, x, y, z, shadow) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = shadow !== false;
    m.receiveShadow = true;
    return m;
  }

  function createWaterTexture() {
    if (waterTex) return waterTex;
    var c = document.createElement("canvas");
    c.width = 512;
    c.height = 512;
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#165878";
    ctx.fillRect(0, 0, 512, 512);
    for (var i = 0; i < 240; i++) {
      var x = (i * 73) % 512;
      var y = (i * 41) % 512;
      var w = 22 + (i % 42);
      ctx.fillStyle = i % 2 === 0 ? "rgba(140, 224, 240, 0.18)" : "rgba(8, 36, 56, 0.2)";
      ctx.fillRect(x, y, w, 2.5);
    }
    waterTex = new THREE.CanvasTexture(c);
    waterTex.wrapS = THREE.RepeatWrapping;
    waterTex.wrapT = THREE.RepeatWrapping;
    waterTex.repeat.set(28, 20);
    return waterTex;
  }

  function createRunwayTexture() {
    if (runwayTex) return runwayTex;
    var c = document.createElement("canvas");
    c.width = 256;
    c.height = 512;
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#4b5054";
    ctx.fillRect(0, 0, 256, 512);
    ctx.fillStyle = "#cbd5e1";
    ctx.fillRect(14, 0, 6, 512);
    ctx.fillRect(236, 0, 6, 512);
    ctx.fillStyle = "#f8fafc";
    for (var y = 36; y < 480; y += 34) ctx.fillRect(123, y, 10, 18);
    for (var k = 0; k < 6; k++) {
      var sx = 32 + k * 34;
      ctx.fillRect(sx, 12, 18, 28);
      ctx.fillRect(sx, 472, 18, 28);
    }
    runwayTex = new THREE.CanvasTexture(c);
    runwayTex.anisotropy = 4;
    return runwayTex;
  }

  function createRoadTexture() {
    if (roadTex) return roadTex;
    var c = document.createElement("canvas");
    c.width = 128;
    c.height = 256;
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#3f4448";
    ctx.fillRect(0, 0, 128, 256);
    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(8, 0, 4, 256);
    ctx.fillRect(116, 0, 4, 256);
    ctx.fillStyle = "#facc15";
    for (var y = 8; y < 256; y += 32) ctx.fillRect(61, y, 6, 16);
    roadTex = new THREE.CanvasTexture(c);
    roadTex.wrapS = THREE.RepeatWrapping;
    roadTex.wrapT = THREE.RepeatWrapping;
    roadTex.repeat.set(1, 20);
    return roadTex;
  }

  // Dựng cầu dài nối êm 2 đầu với mặt đất, gầm cao & nhịp giữa rộng cho tàu lớn chui lọt
  function buildBridgeMesh(group, bridgeDef) {
    var deckMat = new THREE.MeshStandardMaterial({ color: 0x64686b, roughness: 0.85 });
    var railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.7 });
    var pillarMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 });
    var stripeMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });

    var deckY = bridgeDef.deckY || 4.8;
    var bg = new THREE.Group();
    bg.position.set(bridgeDef.x, deckY, bridgeDef.z);
    bg.rotation.y = bridgeDef.angle || 0;

    var w = bridgeDef.width || 12.0;
    var len = bridgeDef.length || 40;
    var mainLen = len * 0.68;
    var rampLen = len * 0.24;

    // Nhịp chính trên cao
    bg.add(makeBox(w, 0.75, mainLen, deckMat, 0, 0, 0));
    bg.add(makeBox(0.32, 0.06, mainLen - 1, stripeMat, 0, 0.4, 0, false));
    bg.add(makeBox(0.45, 0.95, mainLen, railMat, -w * 0.48, 0.68, 0));
    bg.add(makeBox(0.45, 0.95, mainLen, railMat, w * 0.48, 0.68, 0));

    // 2 nhịp dốc nối êm 2 đầu cầu xuống mặt đất (không hở, không lệch độ cao)
    var rampDrop = Math.max(1.2, deckY - 1.8);
    var rampPitch = Math.atan2(rampDrop, rampLen);
    var rampHyp = Math.hypot(rampLen, rampDrop) + 1.2;

    var rFront = makeBox(w, 0.72, rampHyp, deckMat, 0, -rampDrop * 0.5, (mainLen + rampLen) * 0.5);
    rFront.rotation.x = rampPitch;
    bg.add(rFront);

    var rBack = makeBox(w, 0.72, rampHyp, deckMat, 0, -rampDrop * 0.5, -(mainLen + rampLen) * 0.5);
    rBack.rotation.x = -rampPitch;
    bg.add(rBack);

    // Chỉ đặt 2 trụ cầu ở 2 phía rìa nhịp chính, giữ trống toàn bộ nhịp giữa cho tàu đi qua
    var pillarZ = mainLen * 0.42;
    bg.add(makeBox(w * 0.78, deckY + 6.5, 2.0, pillarMat, 0, -(deckY + 6.5) * 0.5, -pillarZ));
    bg.add(makeBox(w * 0.78, deckY + 6.5, 2.0, pillarMat, 0, -(deckY + 6.5) * 0.5, pillarZ));
    group.add(bg);
  }

  // Dựng sân bay hoàn chỉnh (đường băng texture + 2 hangar + đài không lưu)
  function buildAirfieldMesh(group, x, y, z, rotY, scale) {
    var s = scale || 1.0;
    var rMat = new THREE.MeshStandardMaterial({ map: createRunwayTexture(), roughness: 0.85 });
    var hangarMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.78 });
    var towerMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.8 });

    var ag = new THREE.Group();
    ag.position.set(x, y + 0.2, z);
    ag.rotation.y = rotY || 0;
    ag.scale.set(s, s, s);

    var runway = new THREE.Mesh(new THREE.PlaneGeometry(12.5, 42), rMat);
    runway.rotation.x = -Math.PI / 2;
    runway.receiveShadow = true;
    ag.add(runway);

    ag.add(makeBox(8.0, 4.0, 9.8, hangarMat, 11.8, 2.0, -8));
    ag.add(makeBox(8.0, 4.0, 9.8, hangarMat, 11.8, 2.0, 8));
    ag.add(makeBox(3.2, 7.8, 3.2, towerMat, -10.0, 3.9, 0));
    ag.add(makeBox(4.2, 1.6, 4.2, new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3 }), -10.0, 8.3, 0));
    group.add(ag);
    if (window.BattleMap && window.BattleMap.addStaticObstacle) {
      var ca = Math.cos(rotY || 0), sa = Math.sin(rotY || 0);
      var pts = [[11.8 * s, -8 * s, 6.2 * s], [11.8 * s, 8 * s, 6.2 * s], [-10.0 * s, 0, 3.5 * s]];
      for (var pi = 0; pi < pts.length; pi++) {
        var wx = x + pts[pi][0] * ca + pts[pi][1] * sa;
        var wz = z - pts[pi][0] * sa + pts[pi][1] * ca;
        window.BattleMap.addStaticObstacle(wx, wz, pts[pi][2], "ground");
      }
    }
  }

  // Dựng cụm cầu cảng + cần cẩu + container
  function buildPortPierMesh(group, x, z, rotY) {
    var pierMat = new THREE.MeshStandardMaterial({ color: 0x6b665e, roughness: 0.9 });
    var craneMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.7 });
    var cMat1 = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.8 });
    var cMat2 = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.8 });

    var pg = new THREE.Group();
    pg.position.set(x, 0.75, z);
    pg.rotation.y = rotY || 0;

    pg.add(makeBox(22, 1.3, 4.8, pierMat, 0, 0, 0));
    pg.add(makeBox(1.2, 5.8, 1.2, craneMat, -4, 3.5, -1.1));
    pg.add(makeBox(6.8, 0.75, 0.85, craneMat, -6.2, 6.2, -1.1));
    pg.add(makeBox(4.2, 1.5, 1.7, cMat1, 4.5, 1.4, 0.9));
    pg.add(makeBox(4.2, 1.5, 1.7, cMat2, 4.5, 1.4, -1.0));
    group.add(pg);
    if (window.BattleMap && window.BattleMap.addStaticObstacle) {
      var cp = Math.cos(rotY || 0), sp = Math.sin(rotY || 0);
      var offs = [-8, 0, 8];
      for (var oi = 0; oi < offs.length; oi++) {
        window.BattleMap.addStaticObstacle(x + offs[oi] * cp, z - offs[oi] * sp, 4.8, "both");
      }
    }
  }

  // Dựng pháo đài ven biển/trên đỉnh đảo
  function buildFortressMesh(group, x, y, z, rotY) {
    var stoneMat = new THREE.MeshStandardMaterial({ color: 0x78746c, roughness: 0.9 });
    var darkMat = new THREE.MeshStandardMaterial({ color: 0x33383b, roughness: 0.8 });
    var roofMat = new THREE.MeshStandardMaterial({ color: 0x5c3632, roughness: 0.85 });

    var fg = new THREE.Group();
    fg.position.set(x, y - 0.5, z);
    fg.rotation.y = rotY || 0;

    var base = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 10.5, 3.4, 8), stoneMat);
    base.position.y = 1.7;
    base.castShadow = true;
    base.receiveShadow = true;
    fg.add(base);
    fg.add(makeBox(6.6, 4.0, 6.6, stoneMat, 0, 3.8, 0));
    fg.add(makeBox(7.2, 0.65, 7.2, roofMat, 0, 6.1, 0));
    fg.add(makeBox(3.0, 1.6, 3.0, darkMat, -2.2, 7.0, 0));
    var barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 6.0, 8), darkMat);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(-5.8, 7.2, 0);
    fg.add(barrel);
    group.add(fg);
    if (window.BattleMap && window.BattleMap.addStaticObstacle) {
      window.BattleMap.addStaticObstacle(x, z, 11.2, "both");
    }
  }

  // Dựng hạm đội cảnh nền chi tiết (tàu sân bay + tàu hộ tống)
  function buildBackgroundFleet(group, shipDefs) {
    var hullMat = new THREE.MeshStandardMaterial({ color: 0x4f5b66, roughness: 0.72 });
    var deckMat = new THREE.MeshStandardMaterial({ color: 0x3b4248, roughness: 0.85 });
    var superMat = new THREE.MeshStandardMaterial({ color: 0x65737e, roughness: 0.75 });
    var darkMat = new THREE.MeshStandardMaterial({ color: 0x262c32, roughness: 0.8 });
    var lineMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
    var yellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    var out = [];

    for (var i = 0; i < shipDefs.length; i++) {
      var sd = shipDefs[i];
      var sg = new THREE.Group();
      sg.position.set(sd.x, 0.35, sd.z);
      sg.rotation.y = sd.rot || 0;
      if (sd.isCarrier) {
        var sc = sd.scale || 1.4;
        sg.add(makeBox(26 * sc, 2.4, 7.6 * sc, hullMat, 0, 1.1, 0));
        sg.add(makeBox(29 * sc, 0.38, 10.2 * sc, deckMat, 0, 2.45, 0));
        sg.add(makeBox(26 * sc, 0.06, 0.32, lineMat, 0, 2.66, 0.8 * sc, false));
        sg.add(makeBox(26 * sc, 0.06, 0.25, yellowMat, 0, 2.66, -3.6 * sc, false));
        sg.add(makeBox(6.4, 4.2, 2.6, superMat, 3.0, 4.6, -3.8 * sc));
        sg.add(makeBox(2.2, 2.8, 1.8, darkMat, 3.4, 7.8, -3.8 * sc));
        sg.add(makeBox(0.35, 3.2, 0.35, lineMat, 3.6, 10.2, -3.8 * sc, false));
        for (var j = 0; j < 3; j++) {
          var jx = -11 + j * 7.5;
          sg.add(makeBox(3.0, 0.45, 0.9, superMat, jx, 2.85, 2.8 * sc));
          sg.add(makeBox(1.1, 0.14, 2.8, superMat, jx - 0.3, 2.85, 2.8 * sc));
        }
      } else {
        var es = sd.scale || 1.0;
        sg.add(makeBox(17 * es, 1.8, 3.4 * es, hullMat, 0, 0.85, 0));
        sg.add(makeBox(5.6 * es, 2.6, 2.4 * es, superMat, -1.2 * es, 2.6, 0));
        sg.add(makeBox(1.8 * es, 2.4, 1.6 * es, darkMat, -2.0 * es, 4.6, 0));
        sg.add(makeBox(1.6 * es, 0.9, 1.4 * es, superMat, 5.2 * es, 2.1, 0));
        sg.add(makeBox(2.6 * es, 0.22, 0.22, darkMat, 6.8 * es, 2.2, 0));
        sg.add(makeBox(0.25, 2.6, 0.25, lineMat, -1.8 * es, 6.4, 0, false));
      }
      group.add(sg);
      out.push({ mesh: sg, phase: i * 1.4 });
    }
    return out;
  }

  // Dựng rừng cây InstancedMesh từ danh sách tọa độ {x, y, z, s, rot}
  function buildForestInstanced(group, spots, crownColor) {
    if (!spots || spots.length === 0) return;
    var trunkInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.24, 0.38, 1.8, 6),
      new THREE.MeshStandardMaterial({ color: 0x4f3b2a, roughness: 0.95 }),
      spots.length
    );
    var crownInst = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1.75, 1),
      new THREE.MeshStandardMaterial({ color: crownColor || 0x345228, roughness: 0.9, flatShading: false }),
      spots.length
    );
    crownInst.castShadow = true;
    crownInst.receiveShadow = true;

    var dummy = new THREE.Object3D();
    for (var k = 0; k < spots.length; k++) {
      var sp = spots[k];
      dummy.position.set(sp.x, sp.y + 0.85 * sp.s, sp.z);
      dummy.rotation.set(0, sp.rot, 0);
      dummy.scale.set(sp.s, sp.s, sp.s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(k, dummy.matrix);

      dummy.position.set(sp.x, sp.y + 2.55 * sp.s, sp.z);
      dummy.scale.set(sp.s * 1.18, sp.s * 0.88, sp.s * 1.18);
      dummy.updateMatrix();
      crownInst.setMatrixAt(k, dummy.matrix);
    }
    trunkInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;
    group.add(trunkInst);
    group.add(crownInst);
  }

  return {
    hash2: hash2,
    valueNoise2D: valueNoise2D,
    fbm: fbm,
    smoothstep: smoothstep,
    makeBox: makeBox,
    createWaterTexture: createWaterTexture,
    createRunwayTexture: createRunwayTexture,
    createRoadTexture: createRoadTexture,
    buildBridgeMesh: buildBridgeMesh,
    buildAirfieldMesh: buildAirfieldMesh,
    buildPortPierMesh: buildPortPierMesh,
    buildFortressMesh: buildFortressMesh,
    buildBackgroundFleet: buildBackgroundFleet,
    buildForestInstanced: buildForestInstanced
  };
})();
