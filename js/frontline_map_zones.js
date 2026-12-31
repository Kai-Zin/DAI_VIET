// Dựng toàn bộ 24 ô (Chunk 6x4) Mặt Trận 720x510 giống 100% chất lượng bản preview đã duyệt (v1.0.34):
// - Giữ nguyên 100% đồ họa, vật liệu, cây, nhà, cầu, ruộng của v1.0.32
// - Bổ sung: gắn cr.groupRef cho 4 cầu (phá/sửa cầu), gắn máu hp/maxHp cho nhà 3 trạng thái và đăng ký tọa độ rừng
window.FrontlineMapZones = (function () {
  function D() { return window.FrontlineMapData; }

  function box(w, h, d, mat, x, y, z, shadow) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = shadow !== false;
    m.receiveShadow = true;
    return m;
  }

  function cyl(rt, rb, h, seg, mat, x, y, z) {
    var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 8), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  var blobPool = null;
  function getSharedBlobGeo(rng) {
    if (!blobPool) {
      blobPool = [];
      for (var v = 0; v < 4; v++) {
        var geo = new THREE.IcosahedronGeometry(1.0, 1);
        var pos = geo.attributes.position;
        for (var i = 0; i < pos.count; i++) {
          var vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
          var n = D().fbm(vx * 0.9 + v * 3.1, vz * 0.9 + vy * 0.7 + v * 1.7, 2);
          var sc = 1.0 + n * 0.26;
          pos.setXYZ(i, vx * sc, vy * sc, vz * sc);
        }
        geo.computeVertexNormals();
        geo.userData = { shared: true };
        blobPool.push(geo);
      }
    }
    return blobPool[Math.floor(rng() * blobPool.length)];
  }

  // ===================== 1. 24 Ô ĐỊA HÌNH MỊN (48x50/Ô, BẢNG MÀU Y HỆT PREVIEW) =====================
  function createChunks(parentGroup, M) {
    var d = D();
    var chunks = {};
    var chunkList = [];
    var craters = d.CRATERS || [];

    for (var row = 0; row < d.CHUNK_ROWS; row++) {
      for (var col = 0; col < d.CHUNK_COLS; col++) {
        var cx = -d.HALF_W + (col + 0.5) * d.CHUNK_W;
        var cz = -d.HALF_H + (row + 0.5) * d.CHUNK_H;
        var cg = new THREE.Group();
        cg.name = "fl_chunk_" + col + "_" + row;

        var geo = new THREE.PlaneGeometry(d.CHUNK_W + 1.2, d.CHUNK_H + 1.2, 48, 50);
        geo.rotateX(-Math.PI / 2);
        var pos = geo.attributes.position;

        for (var i = 0; i < pos.count; i++) {
          var wx = cx + pos.getX(i), wz = cz + pos.getZ(i);
          pos.setX(i, wx);
          pos.setY(i, d.getHeightAt(wx, wz));
          pos.setZ(i, wz);
        }
        geo.computeVertexNormals();
        var norm = geo.attributes.normal;
        var colors = new Float32Array(pos.count * 3);
        var tmp = new THREE.Color();

        for (var j = 0; j < pos.count; j++) {
          var x = pos.getX(j), y = pos.getY(j), z = pos.getZ(j);
          var ny = norm.getY(j);
          var micro = d.fbm(x * 0.20, z * 0.20, 2) * 0.045;
          var patch = d.fbm(x * 0.042, z * 0.042, 3) * 0.5 + 0.5;

          if (y < -0.15) {
            var deepT = d.smoothstep(-0.15, -3.5, y);
            tmp.setRGB(0.46 * (1 - deepT) + 0.14 * deepT, 0.43 * (1 - deepT) + 0.22 * deepT, 0.32 * (1 - deepT) + 0.24 * deepT);
          } else if (y < 0.28) {
            var wT = d.smoothstep(-0.15, 0.28, y);
            tmp.setRGB(0.50 + wT * 0.24, 0.45 + wT * 0.23, 0.34 + wT * 0.18);
          } else if (y < 1.15) {
            var sT = d.smoothstep(0.28, 1.15, y);
            tmp.setRGB(0.76 * (1 - sT) + 0.42 * sT, 0.70 * (1 - sT) + 0.47 * sT, 0.52 * (1 - sT) + 0.27 * sT);
          } else {
            var grassR = 0.38 * (1 - patch) + 0.48 * patch;
            var grassG = 0.46 * (1 - patch) + 0.44 * patch;
            var grassB = 0.25 * (1 - patch) + 0.27 * patch;
            var highT = d.smoothstep(4.2, 12.0, y);
            tmp.setRGB(grassR * (1 - highT * 0.28), grassG * (1 - highT * 0.18), grassB * (1 - highT * 0.15));
          }

          var rockT = d.smoothstep(0.84, 0.66, ny);
          if (y > 0.3 && rockT > 0.01) {
            tmp.r = tmp.r * (1 - rockT) + 0.48 * rockT;
            tmp.g = tmp.g * (1 - rockT) + 0.47 * rockT;
            tmp.b = tmp.b * (1 - rockT) + 0.43 * rockT;
          }

          for (var c = 0; c < craters.length; c++) {
            var cd = Math.hypot(x - craters[c].x, z - craters[c].z);
            if (cd < craters[c].r * 1.45) {
              var cf = 1 - d.smoothstep(0, craters[c].r * 1.45, cd);
              tmp.multiplyScalar(1 - cf * 0.55);
            }
          }

          colors[j * 3]     = Math.max(0, Math.min(1, tmp.r + micro));
          colors[j * 3 + 1] = Math.max(0, Math.min(1, tmp.g + micro));
          colors[j * 3 + 2] = Math.max(0, Math.min(1, tmp.b + micro * 0.8));
        }

        geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
        var tMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
          vertexColors: true, roughness: 0.94, metalness: 0.02, flatShading: false
        }));
        tMesh.receiveShadow = true;
        cg.add(tMesh);

        parentGroup.add(cg);
        var entry = { key: d.getChunkKey(col, row), col: col, row: row, cx: cx, cz: cz, group: cg };
        chunks[entry.key] = entry;
        chunkList.push(entry);
      }
    }

    function addToChunk(obj, x, z) {
      var cc = d.getChunkCoord(x, z);
      var ch = chunks[d.getChunkKey(cc.col, cc.row)];
      if (ch) ch.group.add(obj);
      else parentGroup.add(obj);
    }
    return { chunks: chunks, chunkList: chunkList, addToChunk: addToChunk };
  }

  // ===================== 2. MẶT NƯỚC ĐỒNG CAO ĐỘ (Y HỆT PREVIEW) & BỌT SÓNG DỌC BỜ =====================
  function buildOuterScenery(parentGroup, M, shoreFoamsOut) {
    var d = D();
    var geo = new THREE.PlaneGeometry(d.MAP_W, d.MAP_H, 180, 130);
    geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position;
    var colors = new Float32Array(pos.count * 3);
    var tmp = new THREE.Color();

    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), z = pos.getZ(i);
      var th = d.getHeightAt(x, z);
      var depth = Math.max(0, d.WATER_Y - th);
      var dT = d.smoothstep(0.1, 3.6, depth);
      var riverTint = d.smoothstep(-135, 80, x) * 0.12;
      tmp.setRGB(
        (0.24 - riverTint * 0.2) * (1 - dT) + 0.08 * dT,
        (0.62 - riverTint * 0.5) * (1 - dT) + 0.25 * dT,
        (0.58 - riverTint * 0.7) * (1 - dT) + 0.34 * dT
      );
      colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    var waterMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      vertexColors: true,
      bumpMap: M.waterBumpTex,
      bumpScale: 0.18,
      roughness: 0.22,
      metalness: 0.16,
      transparent: true,
      opacity: 0.80,
      flatShading: false
    }));
    waterMesh.position.y = d.WATER_Y;
    waterMesh.receiveShadow = true;
    parentGroup.add(waterMesh);

    for (var z = -238; z <= 238; z += 6.2) {
      var cx = d.getCoastX(z);
      var shoreX = cx;
      for (var sx = cx - 26; sx <= cx + 24; sx += 1.6) {
        if (d.getHeightAt(sx, z) >= -0.05) { shoreX = sx; break; }
      }
      var fGeo = new THREE.CircleGeometry(2.4 + (Math.abs(z) % 3) * 0.65, 14);
      fGeo.rotateX(-Math.PI / 2);
      var fm = new THREE.Mesh(fGeo, M.foam);
      fm.position.set(shoreX - 1.2, d.WATER_Y + 0.04, z);
      fm.scale.set(0.75, 1, 1.5);
      parentGroup.add(fm);
      if (shoreFoamsOut) shoreFoamsOut.push({ mesh: fm, baseX: shoreX - 1.2, phase: z * 0.12 });
    }
    return waterMesh;
  }

  // ===================== 3. ĐƯỜNG CONG SPLINE & 4 CẦU CHI TIẾT Y HỆT PREVIEW =====================
  function buildSplineRoadRibbon(route, roadMat) {
    var d = D();
    var pts = route.pts;
    var crossSegs = 6;
    var cols = crossSegs + 1;
    var rows = pts.length;
    var halfW = route.width * 0.5;
    var positions = new Float32Array(rows * cols * 3);
    var uvs = new Float32Array(rows * cols * 2);
    var indices = [];

    for (var r = 0; r < rows; r++) {
      var pt = pts[r];
      var nx = -pt.tz, nz = pt.tx;
      for (var c = 0; c < cols; c++) {
        var u = c / crossSegs;
        var lat = (u - 0.5) * 2 * halfW;
        var vx = pt.x + nx * lat;
        var vz = pt.z + nz * lat;
        var vy = d.getSurfaceHeightAt(vx, vz) + (route.tier === "main" ? 0.10 : 0.07);
        var vi = (r * cols + c) * 3;
        positions[vi] = vx; positions[vi + 1] = vy; positions[vi + 2] = vz;
        var ui = (r * cols + c) * 2;
        uvs[ui] = u; uvs[ui + 1] = pt.s * 0.11;
      }
      if (r < rows - 1) {
        for (var c2 = 0; c2 < crossSegs; c2++) {
          var a = r * cols + c2, b = a + 1;
          var cIdx = (r + 1) * cols + c2, dIdx = cIdx + 1;
          indices.push(a, b, cIdx, b, dIdx, cIdx);
        }
      }
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    var mesh = new THREE.Mesh(geo, roadMat);
    mesh.receiveShadow = true;
    return mesh;
  }

  function buildJunctionPad(jx, jz, radius, padMat) {
    var d = D();
    var geo = new THREE.CircleGeometry(radius, 20);
    geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position;
    for (var i = 0; i < pos.count; i++) {
      var wx = jx + pos.getX(i), wz = jz + pos.getZ(i);
      pos.setX(i, wx); pos.setY(i, d.getSurfaceHeightAt(wx, wz) + 0.09); pos.setZ(i, wz);
    }
    geo.computeVertexNormals();
    var mesh = new THREE.Mesh(geo, padMat);
    mesh.receiveShadow = true;
    return mesh;
  }

  function createDetailedBridge(cr, M) {
    var g = new THREE.Group();
    g.position.set(cr.x, cr.deckY, cr.z);
    g.rotation.y = cr.yaw;
    var len = cr.len, w = cr.w;

    g.add(box(w + 1.4, 5.2, 3.4, M.stone, 0, -2.7, -len * 0.5 - 0.5));
    g.add(box(w + 1.4, 5.2, 3.4, M.stone, 0, -2.7,  len * 0.5 + 0.5));

    if (cr.kind === "stone") {
      g.add(box(w, 0.42, len + 0.6, M.stone, 0, -0.22, 0));
      var pierZ = [-len * 0.28, len * 0.28];
      for (var p = 0; p < pierZ.length; p++) {
        g.add(box(w + 0.8, 5.4, 2.0, M.stone, 0, -2.9, pierZ[p]));
        g.add(cyl(0.95, 1.05, 5.4, 10, M.stone, -w * 0.5 - 0.3, -2.9, pierZ[p]));
        g.add(cyl(0.95, 1.05, 5.4, 10, M.stone,  w * 0.5 + 0.3, -2.9, pierZ[p]));
      }
      var archZs = [-len * 0.35, 0, len * 0.35];
      for (var a = 0; a < archZs.length; a++) {
        var arch = new THREE.Mesh(new THREE.TorusGeometry(len * 0.145, 0.55, 10, 18, Math.PI), M.stone);
        arch.rotation.y = Math.PI / 2;
        arch.position.set(-w * 0.42, -2.2, archZs[a]);
        arch.castShadow = true;
        g.add(arch);
        var arch2 = arch.clone(); arch2.position.x = w * 0.42; g.add(arch2);
      }
      var sides = [-w * 0.47, w * 0.47];
      for (var s = 0; s < 2; s++) {
        g.add(box(0.45, 0.95, len + 1.2, M.stone, sides[s], 0.48, 0));
        for (var pz = -len * 0.5; pz <= len * 0.5; pz += 3.6) {
          g.add(box(0.72, 1.25, 0.72, M.stone, sides[s], 0.62, pz));
        }
      }
    } else if (cr.kind === "truss") {
      g.add(box(w, 0.38, len + 0.6, M.rustSteel, 0, -0.22, 0));
      for (var vz = -len * 0.48; vz <= len * 0.48; vz += 1.2) {
        g.add(box(w - 0.8, 0.08, 1.05, M.wood, 0, 0.01, vz, false));
      }
      g.add(box(w + 0.4, 5.2, 1.8, M.stone, 0, -2.8, -len * 0.32));
      g.add(box(w + 0.4, 5.2, 1.8, M.stone, 0, -2.8,  len * 0.32));
      var tH = 3.8;
      var sX = [-w * 0.47, w * 0.47];
      for (var si = 0; si < 2; si++) {
        g.add(box(0.32, 0.32, len, M.rustSteel, sX[si], 0.25, 0));
        g.add(box(0.32, 0.32, len * 0.72, M.rustSteel, sX[si], tH, 0));
        var e1 = box(0.30, 0.30, 5.4, M.rustSteel, sX[si], tH * 0.5, -len * 0.42); e1.rotation.x = -0.78; g.add(e1);
        var e2 = box(0.30, 0.30, 5.4, M.rustSteel, sX[si], tH * 0.5,  len * 0.42); e2.rotation.x =  0.78; g.add(e2);
        for (var z = -len * 0.36; z <= len * 0.36; z += 4.2) {
          g.add(box(0.28, tH, 0.28, M.rustSteel, sX[si], tH * 0.5, z));
          if (z < len * 0.36 - 0.5) {
            var dg = box(0.20, 0.20, 5.6, M.rustSteel, sX[si], tH * 0.5, z + 2.1);
            dg.rotation.x = (Math.round(z) % 2 === 0) ? 0.74 : -0.74;
            g.add(dg);
          }
        }
      }
      for (var tz = -len * 0.34; tz <= len * 0.34; tz += 4.2) {
        g.add(box(w * 0.96, 0.24, 0.24, M.rustSteel, 0, tH, tz));
      }
    } else {
      for (var bz = -len * 0.36; bz <= len * 0.36; bz += 3.8) {
        var boat = new THREE.Group();
        boat.position.set(0, -0.72, bz);
        boat.add(box(w + 2.6, 0.85, 2.0, M.rustSteel, 0, 0, 0));
        var bowL = cyl(0.2, 1.0, 1.8, 6, M.rustSteel, -w * 0.5 - 1.7, 0, 0); bowL.rotation.z = Math.PI / 2; boat.add(bowL);
        var bowR = cyl(0.2, 1.0, 1.8, 6, M.rustSteel,  w * 0.5 + 1.7, 0, 0); bowR.rotation.z = -Math.PI / 2; boat.add(bowR);
        g.add(boat);
      }
      g.add(box(0.35, 0.35, len, M.wood, -w * 0.38, -0.22, 0));
      g.add(box(0.35, 0.35, len, M.wood,  w * 0.38, -0.22, 0));
      for (var pz2 = -len * 0.46; pz2 <= len * 0.46; pz2 += 0.95) {
        g.add(box(w - 0.35, 0.14, 0.82, M.wood, 0, -0.02, pz2, false));
      }
      for (var side = -1; side <= 1; side += 2) {
        g.add(box(0.12, 0.12, len - 1.0, M.wood, side * (w * 0.45), 0.78, 0));
        for (var rz = -len * 0.44; rz <= len * 0.44; rz += 2.6) {
          g.add(box(0.14, 0.90, 0.14, M.wood, side * (w * 0.45), 0.40, rz));
        }
      }
    }
    return g;
  }

  function buildRoadsAndCrossings(addToChunk, M, parentGroup, pontoonBridgesOut) {
    var d = D();
    var mainMat = M.road.clone();
    mainMat.side = THREE.DoubleSide; mainMat.polygonOffset = true; mainMat.polygonOffsetFactor = -2; mainMat.polygonOffsetUnits = -2;
    var vilMat = M.dirtRoad.clone();
    vilMat.side = THREE.DoubleSide; vilMat.polygonOffset = true; vilMat.polygonOffsetFactor = -1; vilMat.polygonOffsetUnits = -1;
    var trailMat = M.trail.clone();
    trailMat.side = THREE.DoubleSide; trailMat.polygonOffset = true; trailMat.polygonOffsetFactor = -1; trailMat.polygonOffsetUnits = -1;

    var padMainMat = new THREE.MeshStandardMaterial({ color: 0x3f4345, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    var padVilMat = new THREE.MeshStandardMaterial({ color: 0x7a6b50, roughness: 0.96, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });

    var routes = d.ROAD_ROUTES || [];
    for (var r = 0; r < routes.length; r++) {
      var mat = routes[r].tier === "main" ? mainMat : (routes[r].tier === "village" ? vilMat : trailMat);
      var ribbon = buildSplineRoadRibbon(routes[r], mat);
      if (parentGroup) parentGroup.add(ribbon);
      else addToChunk(ribbon, 0, 0);
    }

    var juncs = d.ROAD_JUNCTIONS || [];
    for (var j = 0; j < juncs.length; j++) {
      var pad = buildJunctionPad(juncs[j].x, juncs[j].z, juncs[j].r, juncs[j].tier === "main" ? padMainMat : padVilMat);
      addToChunk(pad, juncs[j].x, juncs[j].z);
    }

    for (var i = 0; i < d.CROSSINGS.length; i++) {
      var cr = d.CROSSINGS[i];
      var bGroup = createDetailedBridge(cr, M);
      cr.groupRef = bGroup;
      bGroup.visible = !cr.destroyed;
      addToChunk(bGroup, cr.x, cr.z);
      if (cr.kind === "pontoon" && pontoonBridgesOut) {
        pontoonBridgesOut.push({ group: bGroup, baseY: cr.deckY, crossing: cr });
      }
    }

    var cPts = d.ROAD_ROUTES[0].pts;
    var polePts = [];
    for (var pi = 4; pi < cPts.length - 4; pi += 13) {
      var p = cPts[pi];
      if (d.getCrossingAt(p.x, p.z)) continue;
      var px = p.x + (-p.tz) * 4.8, pz = p.z + (p.tx) * 4.8;
      if (d.isWater(px, pz)) continue;
      var py = d.getHeightAt(px, pz);
      var pole = new THREE.Group(); pole.position.set(px, py, pz);
      pole.add(cyl(0.10, 0.14, 6.2, 7, M.bark, 0, 3.1, 0));
      pole.add(box(1.6, 0.12, 0.12, M.wood, 0, 5.7, 0));
      pole.rotation.y = Math.atan2(p.tx, p.tz);
      addToChunk(pole, px, pz);
      polePts.push(new THREE.Vector3(px, py + 5.7, pz));
    }
    var wireMat = new THREE.LineBasicMaterial({ color: 0x1e2226, transparent: true, opacity: 0.72 });
    for (var w = 0; w < polePts.length - 1; w++) {
      if (polePts[w].distanceTo(polePts[w + 1]) > 40) continue;
      var mid = polePts[w].clone().lerp(polePts[w + 1], 0.5); mid.y -= 0.75;
      var curve = new THREE.QuadraticBezierCurve3(polePts[w], mid, polePts[w + 1]);
      var line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(10)), wireMat);
      if (parentGroup) parentGroup.add(line);
    }
  }

  // ===================== 4. NHÀ CHI TIẾT 100% GIỐNG PREVIEW (CÓ HP PHÁ HỦY) =====================
  function addDetailedBuilding(addToChunk, M, x, z, style, rotY, destructibleList, rng) {
    var d = D();
    if (d.isWater(x, z) || d.isNearRoad(x, z, 5.5)) return;
    var y = d.getHeightAt(x, z);
    var root = new THREE.Group();
    root.position.set(x, y, z);

    var nearPt = d.getNearestRoadPoint(x, z);
    root.rotation.y = typeof rotY === "number"
      ? rotY
      : (nearPt ? Math.atan2(nearPt.x - x, nearPt.z - z) + (rng() - 0.5) * 0.14 : rng() * 6.28);

    var wallMats = [M.plasterWarm, M.plaster, M.plasterGrey];
    var wMat = wallMats[Math.floor(rng() * wallMats.length)];
    var rMat = rng() > 0.25 ? M.roofTile : M.roofSlate;

    var intact = new THREE.Group();
    var bw = 8.2, bd = 6.4, bh = 3.2, obR = 5.4;

    if (style === "factory") {
      bw = 12.6; bd = 8.0; bh = 5.4; obR = 7.4;
      intact.add(box(bw + 1.4, 0.24, bd + 1.4, M.stone, 0, 0.12, 0, false));
      intact.add(box(bw, bh, bd, M.concrete, 0, 0.24 + bh * 0.5, 0));
      intact.add(box(bw + 0.5, 0.38, bd + 0.5, M.roofTin, 0, 0.24 + bh + 0.19, 0));
      intact.add(cyl(0.65, 1.05, 11.2, 8, M.brick, bw * 0.36, 5.6, -bd * 0.26));
    } else if (style === "church") {
      bw = 8.6; bd = 12.2; bh = 6.2; obR = 7.4;
      intact.add(box(bw, bh, bd, M.plasterGrey, 0, bh * 0.5, 0));
      intact.add(box(bw + 0.8, 0.24, bd * 0.55, M.roofSlate, 0, bh + 1.2, 0));
      intact.add(box(3.4, 12.0, 3.4, M.plasterGrey, 0, 6.0, bd * 0.42));
      var sp = new THREE.Mesh(new THREE.ConeGeometry(2.3, 4.8, 4), M.roofSlate);
      sp.position.set(0, 14.4, bd * 0.42); sp.rotation.y = Math.PI * 0.25; intact.add(sp);
    } else {
      var is2 = style === "house2" || style === "house3";
      bw = is2 ? 8.2 : 6.8;
      bd = is2 ? 6.4 : 5.4;
      bh = style === "house3" ? 8.8 : (is2 ? 6.0 : 3.2);
      obR = is2 ? 5.6 : 4.8;

      intact.add(box(bw + 2.8, 0.22, bd + 3.6, M.stone, 0, 0.11, 0.8, false));
      intact.add(box(bw + 0.3, 0.45, bd + 0.3, M.stone, 0, 0.28, 0));
      intact.add(box(bw, bh, bd, wMat, 0, 0.45 + bh * 0.5, 0));

      var roofY = 0.45 + bh;
      var slW = bd * 0.58 + 0.5;
      var rf1 = box(bw + 0.9, 0.22, slW, rMat, 0, roofY + 0.95,  bd * 0.26); rf1.rotation.x =  0.48; intact.add(rf1);
      var rf2 = box(bw + 0.9, 0.22, slW, rMat, 0, roofY + 0.95, -bd * 0.26); rf2.rotation.x = -0.48; intact.add(rf2);
      intact.add(box(bw + 1.0, 0.32, 0.38, M.brick, 0, roofY + 1.85, 0));
      intact.add(box(0.24, 1.4, bd * 0.65, wMat, -bw * 0.48, roofY + 0.72, 0));
      intact.add(box(0.24, 1.4, bd * 0.65, wMat,  bw * 0.48, roofY + 0.72, 0));
      intact.add(box(0.85, 2.2, 0.85, M.brick, bw * 0.28, roofY + 1.7, -bd * 0.16));
      intact.add(box(1.05, 0.22, 1.05, M.stone, bw * 0.28, roofY + 2.8, -bd * 0.16));

      intact.add(box(1.25, 2.1, 0.18, M.wood, 0, 1.5, bd * 0.5 + 0.05));
      intact.add(box(1.8, 0.24, 0.7, M.stone, 0, 0.35, bd * 0.5 + 0.35));
      var prRoof = box(bw * 0.72, 0.14, 1.9, rMat, 0, 3.05, bd * 0.5 + 0.85); prRoof.rotation.x = 0.22; intact.add(prRoof);
      intact.add(cyl(0.09, 0.11, 2.8, 7, M.wood, -bw * 0.30, 1.55, bd * 0.5 + 1.65));
      intact.add(cyl(0.09, 0.11, 2.8, 7, M.wood,  bw * 0.30, 1.55, bd * 0.5 + 1.65));

      var fls = style === "house3" ? 3 : (is2 ? 2 : 1);
      for (var f = 0; f < fls; f++) {
        var wy = 1.9 + f * 2.9;
        var wXs = f === 0 ? [-bw * 0.32, bw * 0.32] : [-bw * 0.32, 0, bw * 0.32];
        for (var wi = 0; wi < wXs.length; wi++) {
          intact.add(box(1.05, 1.25, 0.16, M.wood, wXs[wi], wy, bd * 0.5 + 0.04, false));
          intact.add(box(0.82, 1.02, 0.18, M.windowDark, wXs[wi], wy, bd * 0.5 + 0.06, false));
          intact.add(box(1.18, 0.12, 0.28, M.stone, wXs[wi], wy - 0.65, bd * 0.5 + 0.12, false));
        }
      }

      var fz = bd * 0.5 + 2.55;
      intact.add(box(bw * 0.38, 0.12, 0.12, M.wood, -bw * 0.38, 0.85, fz, false));
      intact.add(box(bw * 0.38, 0.12, 0.12, M.wood,  bw * 0.38, 0.85, fz, false));
      for (var fx = -bw * 0.55; fx <= bw * 0.55; fx += 0.9) {
        if (Math.abs(fx) < 1.1) continue;
        intact.add(box(0.12, 1.0, 0.12, M.wood, fx, 0.52, fz, false));
      }
    }
    root.add(intact);

    var damaged = new THREE.Group();
    damaged.add(box(bw, bh * 0.65, bd, wMat, 0, bh * 0.325, 0));
    damaged.add(box(bw * 0.52, bh * 0.32, bd * 0.9, wMat, -bw * 0.22, bh * 0.78, 0));
    damaged.add(box(bw * 0.6, 0.45, bd * 0.65, M.charred, bw * 0.16, bh * 0.66, 0));
    damaged.visible = false;
    root.add(damaged);

    var ruined = new THREE.Group();
    ruined.add(box(bw + 0.4, 0.6, bd + 0.4, M.stone, 0, 0.3, 0));
    ruined.add(box(bw * 0.55, 2.1, 0.5, wMat, -bw * 0.2, 1.2, -bd * 0.42));
    ruined.visible = false;
    root.add(ruined);

    addToChunk(root, x, z);
    var hMax = (window.GameConfig && window.GameConfig.FRONTLINE && window.GameConfig.FRONTLINE.STRUCTURES && window.GameConfig.FRONTLINE.STRUCTURES.houseMaxHp) || 300;
    var hEntry = { group: root, intact: intact, damaged: damaged, ruined: ruined, state: 0, hp: hMax, maxHp: hMax, radius: obR, x: x, z: z };
    d.addObstacle(x, z, obR, "Nhà " + style, hEntry);
    if (destructibleList) {
      destructibleList.push(hEntry);
    }
  }

  function addRuinedBurningHouse(addToChunk, M, x, z, fireLights, distantSmokes) {
    var d = D();
    if (d.isWater(x, z)) return;
    var y = d.getHeightAt(x, z);
    var hg = new THREE.Group(); hg.position.set(x, y, z);
    hg.add(box(8.8, 0.4, 7.0, M.stone, 0, 0.2, 0));
    hg.add(box(8.4, 3.4, 0.45, M.brick, 0, 1.9, -3.2));
    hg.add(box(0.45, 5.0, 6.4, M.plasterWarm, -4.0, 2.7, 0));
    hg.add(box(4.6, 2.1, 0.45, M.brick, -1.7, 1.25, 3.2));
    var fireCore = new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.0, 7), new THREE.MeshBasicMaterial({ color: 0xff7a1a }));
    fireCore.position.set(1.0, 1.3, 0.4); hg.add(fireCore);
    if (fireLights) {
      var pLight = new THREE.PointLight(0xff8c2b, 1.8, 16);
      pLight.position.set(1.0, 2.8, 0.4); hg.add(pLight);
      fireLights.push({ light: pLight, core: fireCore, phase: (x + z) * 0.1 });
    }
    if (distantSmokes) distantSmokes.push({ x: x + 1.0, y: y + 2.4, z: z + 0.4 });
    addToChunk(hg, x, z);
    d.addObstacle(x, z, 5.8, "Nhà đổ");
  }

  // ===================== 5. 5 LOẠI CÂY HỮU CƠ 100% GIỐNG PREVIEW =====================
  function createOrganicTree(type, scale, M, rng) {
    var g = new THREE.Group();
    var s = scale || 1.0;

    if (type === "palm") {
      var curY = 0, curX = 0;
      for (var seg = 0; seg < 6; seg++) {
        var st = cyl(0.18 * s * (1 - seg * 0.07), 0.22 * s * (1 - seg * 0.07), 1.15 * s, 7, M.bark, curX, curY + 0.55 * s, 0);
        st.rotation.z = -0.08 * seg; g.add(st);
        curX += 0.14 * seg * s; curY += 1.05 * s;
      }
      for (var f = 0; f < 7; f++) {
        var frond = new THREE.Group(); frond.position.set(curX, curY, 0); frond.rotation.y = (f / 7) * Math.PI * 2;
        var blade = new THREE.Mesh(new THREE.SphereGeometry(1.1 * s, 8, 6), M.palmLeaf);
        blade.scale.set(0.32, 0.08, 2.2); blade.position.set(0, 0.15 * s, 1.7 * s); blade.rotation.x = 0.35;
        blade.castShadow = true; frond.add(blade); g.add(frond);
      }
      return g;
    }

    if (type === "reed") {
      for (var r = 0; r < 8; r++) {
        var rx = (rng() - 0.5) * 1.4, rz = (rng() - 0.5) * 1.4;
        var h = (1.3 + rng() * 0.9) * s;
        var stalk = cyl(0.03, 0.05, h, 5, M.reed, rx, h * 0.5, rz);
        stalk.rotation.set((rng() - 0.5) * 0.25, 0, (rng() - 0.5) * 0.25); g.add(stalk);
        var pl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 5), M.reedPlume);
        pl.scale.set(0.7, 2.2, 0.7); pl.position.set(rx, h + 0.12, rz); g.add(pl);
      }
      return g;
    }

    if (type === "bush") {
      for (var b = 0; b < 4; b++) {
        var bm = new THREE.Mesh(getSharedBlobGeo(rng), M.bushLeaf);
        var br = (0.75 + rng() * 0.45) * s;
        bm.position.set((rng() - 0.5) * 1.2 * s, 0.55 * s, (rng() - 0.5) * 1.2 * s);
        bm.scale.set(br, br * 0.72, br);
        bm.castShadow = true; bm.receiveShadow = true; g.add(bm);
      }
      return g;
    }

    if (type === "pine") {
      g.add(cyl(0.16 * s, 0.30 * s, 5.2 * s, 8, M.bark, 0, 2.6 * s, 0));
      var tiers = [
        { y: 2.6, r: 2.1, sy: 0.48 },
        { y: 3.9, r: 1.75, sy: 0.50 },
        { y: 5.1, r: 1.35, sy: 0.55 },
        { y: 6.0, r: 0.85, sy: 0.65 }
      ];
      for (var t = 0; t < tiers.length; t++) {
        var tr = tiers[t];
        for (var cl = 0; cl < 3; cl++) {
          var a = cl * 2.1 + t;
          var cm = new THREE.Mesh(getSharedBlobGeo(rng), M.pineLeaf);
          var cr = tr.r * 0.72 * s;
          cm.position.set(Math.cos(a) * tr.r * 0.35 * s, tr.y * s, Math.sin(a) * tr.r * 0.35 * s);
          cm.scale.set(cr, cr * tr.sy, cr);
          cm.castShadow = true; cm.receiveShadow = true; g.add(cm);
        }
      }
      return g;
    }

    var cMat = M.broadLeaves[Math.floor(rng() * M.broadLeaves.length)];
    g.add(cyl(0.22 * s, 0.36 * s, 2.8 * s, 8, M.bark, 0, 1.4 * s, 0));
    for (var br2 = 0; br2 < 3; br2++) {
      var bAng = br2 * 2.1 + rng() * 0.5;
      var limb = cyl(0.08 * s, 0.14 * s, 1.8 * s, 6, M.bark, Math.cos(bAng) * 0.55 * s, 2.8 * s, Math.sin(bAng) * 0.55 * s);
      limb.rotation.z = -Math.cos(bAng) * 0.52;
      limb.rotation.x = Math.sin(bAng) * 0.52;
      g.add(limb);
    }
    var crownSpots = [[0, 4.3, 0, 1.75], [-1.2, 3.7, 0.7, 1.35], [1.2, 3.8, -0.6, 1.3], [0.3, 3.6, 1.2, 1.25], [-0.4, 3.9, -1.1, 1.25]];
    for (var k = 0; k < crownSpots.length; k++) {
      var cs = crownSpots[k];
      var blob = new THREE.Mesh(getSharedBlobGeo(rng), cMat);
      var bSc = cs[3] * s;
      blob.position.set(cs[0] * s, cs[1] * s, cs[2] * s);
      blob.scale.set(bSc, bSc * 0.78, bSc);
      blob.castShadow = true; blob.receiveShadow = true; g.add(blob);
    }
    return g;
  }

  // ===================== 6. 2 SỞ CHỈ HUY, 5 THỊ TRẤN, ĐỒN ĐỒI, RUỘNG, CHỖ ẨN NẤP =====================
  function buildHQs(addToChunk, M) {
    var d = D();
    var hqs = [
      { z: d.ZONES.hqPlayer, flagColor: 0xda251d, name: "Sở chỉ huy Ta" },
      { z: d.ZONES.hqEnemy,  flagColor: 0x7f1d1d, name: "Sở chỉ huy Địch" }
    ];
    for (var i = 0; i < hqs.length; i++) {
      var h = hqs[i].z, y = d.getHeightAt(h.x, h.z);
      var g = new THREE.Group(); g.position.set(h.x, y, h.z);
      g.add(box(16, 0.5, 14, M.stone, 0, 0.25, 0, false));
      g.add(box(11, 5.2, 8.5, M.plasterGrey, 0, 2.8, -1.5));
      g.add(box(11.6, 0.5, 9.0, M.rustSteel, 0, 5.6, -1.5));
      g.add(cyl(0.14, 0.18, 11, 6, M.rustSteel, 0, 5.5, 4.5));
      g.add(box(3.8, 2.2, 0.12, new THREE.MeshBasicMaterial({ color: hqs[i].flagColor }), 2.0, 9.8, 4.5, false));
      g.add(box(16, 1.1, 1.1, M.sandbag, 0, 0.6, 7.2));
      g.add(box(1.1, 1.1, 14, M.sandbag, i === 0 ? 8.2 : -8.2, 0.6, 0));
      addToChunk(g, h.x, h.z);
      d.addObstacle(h.x, h.z, 9.5, hqs[i].name);
    }
  }

  function buildFiveTowns(addToChunk, M, destructibleList, fireLights, howitzers, distantSmokes) {
    var d = D();
    var rng = d.createRng(d.MAP_SEED + 101);

    // 1. CẢNG (-145, -130)
    var py = d.getHeightAt(-145, -130);
    addToChunk(box(46, 0.4, 42, M.concrete, -145, py + 0.15, -130, false), -145, -130);
    var pierZs = [-116, -132, -148];
    for (var pi = 0; pi < pierZs.length; pi++) {
      addToChunk(box(26, 1.4, 5.4, M.stone, -182, 0.8, pierZs[pi]), -182, pierZs[pi]);
      d.addObstacle(-182, pierZs[pi], 6.5, "Cầu tàu");
      if (pi < 2) {
        addToChunk(box(1.8, 8.0, 1.8, M.rustSteel, -172, 4.8, pierZs[pi]), -172, pierZs[pi]);
        var bm = box(11, 0.8, 0.8, M.rustSteel, -176, 9.2, pierZs[pi]); bm.rotation.z = -0.25;
        addToChunk(bm, -176, pierZs[pi]);
        d.addObstacle(-172, pierZs[pi], 2.5, "Cần cẩu");
      }
    }
    addDetailedBuilding(addToChunk, M, -132, -112, "factory", 0.1, destructibleList, rng);
    addDetailedBuilding(addToChunk, M, -126, -144, "cottage", -0.2, destructibleList, rng);

    // 2. BÃI NAM (-125, 148)
    var bSpots = [[-144, 136], [-142, 162], [-114, 166]];
    for (var bi = 0; bi < bSpots.length; bi++) {
      var bx = bSpots[bi][0], bz = bSpots[bi][1], by = d.getHeightAt(bx, bz);
      addToChunk(cyl(3.2, 3.6, 2.5, 8, M.stone, bx, by + 1.25, bz), bx, bz);
      addToChunk(box(4.8, 0.45, 4.8, M.concrete, bx, by + 2.6, bz), bx, bz);
      d.addObstacle(bx, bz, 4.2, "Lô cốt Bãi Nam");
    }
    if (window.FrontlineVehicles && window.FrontlineVehicles.createHowitzer) {
      var hPos = [[-132, 144], [-130, 156]];
      for (var hi = 0; hi < hPos.length; hi++) {
        var hx = hPos[hi][0], hz = hPos[hi][1];
        var hw = window.FrontlineVehicles.createHowitzer({ team: "player", x: hx, y: d.getHeightAt(hx, hz), z: hz, rotY: Math.PI * 0.45 });
        addToChunk(hw.root, hx, hz);
        howitzers.push(hw);
        d.addObstacle(hx, hz, 3.4, "Pháo Bãi Nam");
      }
    }

    // 3. CẦU GIỮA
    var cM = d.CROSSINGS[2];
    addRuinedBurningHouse(addToChunk, M, cM.startX - 10, cM.startZ - 14, fireLights, distantSmokes);
    addRuinedBurningHouse(addToChunk, M, cM.endX + 10,   cM.endZ + 14,   fireLights, distantSmokes);
    addRuinedBurningHouse(addToChunk, M, cM.endX + 12,   cM.endZ - 12,   fireLights, distantSmokes);
    var crateSpots = [[cM.endX + 6, cM.endZ + 4], [cM.endX + 7.5, cM.endZ + 5], [cM.startX - 6, cM.startZ - 4]];
    for (var cr = 0; cr < crateSpots.length; cr++) {
      var cx2 = crateSpots[cr][0], cz2 = crateSpots[cr][1];
      if (!d.isWater(cx2, cz2)) {
        var crBox = box(1.2, 0.95, 1.0, M.wood, cx2, d.getHeightAt(cx2, cz2) + 0.48, cz2);
        crBox.rotation.y = cr * 0.6;
        addToChunk(crBox, cx2, cz2);
      }
    }

    // 4. ĐỒI THÔNG (158, -86)
    var phY = d.getHeightAt(158, -86);
    var fortG = new THREE.Group(); fortG.position.set(158, phY, -86);
    for (var fi = 0; fi < 12; fi++) {
      var fa = (fi / 12) * Math.PI * 2;
      if (Math.abs(fa - Math.PI) < 0.45) continue;
      var bag = box(2.6, 1.0, 0.95, M.sandbag, Math.cos(fa) * 6.8, 0.5, Math.sin(fa) * 6.8);
      bag.rotation.y = -fa + Math.PI / 2; fortG.add(bag);
    }
    fortG.add(box(0.24, 4.6, 0.24, M.wood, -1.1, 2.3, -1.1));
    fortG.add(box(0.24, 4.6, 0.24, M.wood,  1.1, 2.3, -1.1));
    fortG.add(box(0.24, 4.6, 0.24, M.wood, -1.1, 2.3,  1.1));
    fortG.add(box(0.24, 4.6, 0.24, M.wood,  1.1, 2.3,  1.1));
    fortG.add(box(3.0, 0.28, 3.0, M.wood, 0, 4.2, 0));
    fortG.add(box(3.4, 0.22, 3.4, M.roofSlate, 0, 6.0, 0));
    fortG.add(cyl(0.10, 0.16, 9.2, 6, M.rustSteel, 2.8, 4.6, -1.8));
    addToChunk(fortG, 158, -86);
    d.addObstacle(158, -86, 4.8, "Đồn Đồi Thông");

    // 5. THỊ TRẤN ĐÔNG (148, 106)
    var townDefs = [
      [130, 88, "church"], [152, 86, "house3"], [174, 92, "house2"],
      [132, 126, "factory"], [158, 128, "house2"], [182, 120, "cottage"],
      [142, 96, "cottage"], [170, 108, "house2"]
    ];
    for (var th = 0; th < townDefs.length; th++) {
      addDetailedBuilding(addToChunk, M, townDefs[th][0], townDefs[th][1], townDefs[th][2], null, destructibleList, rng);
    }

    var wy = d.getHeightAt(156, 114);
    var well = new THREE.Group(); well.position.set(156, wy, 114);
    well.add(cyl(1.1, 1.2, 0.95, 14, M.stone, 0, 0.48, 0));
    well.add(cyl(0.85, 0.85, 0.1, 12, M.windowDark, 0, 0.72, 0));
    well.add(cyl(0.08, 0.08, 2.2, 6, M.wood, -0.95, 1.1, 0));
    well.add(cyl(0.08, 0.08, 2.2, 6, M.wood,  0.95, 1.1, 0));
    var wRoof = new THREE.Mesh(new THREE.ConeGeometry(1.45, 0.95, 4), M.roofTile);
    wRoof.position.y = 2.55; wRoof.rotation.y = Math.PI * 0.25; well.add(wRoof);
    addToChunk(well, 156, 114);
  }

  function buildCoverSystem(addToChunk, M, distantSmokes) {
    var d = D();
    d.clearCoverSpots();
    var cM = d.CROSSINGS[2];

    var zigzags = [
      { x: cM.startX - 18, z: cM.startZ - 16, team: "player" },
      { x: cM.startX - 18, z: cM.startZ + 18, team: "player" },
      { x: cM.endX + 18,   z: cM.endZ - 16,   team: "enemy"  },
      { x: cM.endX + 18,   z: cM.endZ + 18,   team: "enemy"  },
      { x: -64, z: -145, team: "player" }, { x: 146, z: -145, team: "enemy" },
      { x: -62, z:  98,  team: "player" }, { x:  82, z:  104, team: "enemy" }
    ];
    for (var z = 0; z < zigzags.length; z++) {
      var zd = zigzags[z];
      if (d.isWater(zd.x, zd.z) || d.isNearRoad(zd.x, zd.z, 3.2)) continue;
      var zy = d.getHeightAt(zd.x, zd.z);
      var zg = new THREE.Group(); zg.position.set(zd.x, zy, zd.z);
      for (var seg = -1; seg <= 1; seg++) {
        var bSeg = box(1.2, 1.15, 5.0, M.sandbag, seg * 1.4, 0.58, seg * 4.2);
        bSeg.rotation.y = (seg % 2 === 0) ? 0.35 : -0.35; zg.add(bSeg);
        var berm = box(2.0, 0.72, 5.0, M.earthBerm, seg * 1.4 + (zd.team === "player" ? 0.9 : -0.9), 0.35, seg * 4.2);
        berm.rotation.y = bSeg.rotation.y; zg.add(berm);
      }
      addToChunk(zg, zd.x, zd.z);
      d.addObstacle(zd.x, zd.z, 3.2, "Chiến hào zigzag");
      d.addCoverSpot(zd.x + (zd.team === "player" ? -2.2 : 2.2), zd.z, zd.team === "player" ? Math.PI * 0.5 : -Math.PI * 0.5, "trench", zd.team);
    }

    var stoneWalls = [
      { x: -84, z: -14, rot: 0.35, team: "player" }, { x: 84, z: 32, rot: -0.35, team: "enemy" },
      { x: -96, z: -102, rot: -0.25, team: "player" }, { x: 122, z: 86, rot: 0.25, team: "enemy" }
    ];
    for (var sw = 0; sw < stoneWalls.length; sw++) {
      var s = stoneWalls[sw];
      if (d.isWater(s.x, s.z) || d.isNearRoad(s.x, s.z, 3.0)) continue;
      var sy = d.getHeightAt(s.x, s.z);
      var wall = box(1.1, 1.6, 9.2, M.stoneWall, s.x, sy + 0.8, s.z);
      wall.rotation.y = s.rot; addToChunk(wall, s.x, s.z);
      d.addObstacle(s.x, s.z, 3.0, "Tường đá ẩn nấp");
      d.addCoverSpot(s.x + (s.team === "player" ? -1.8 : 1.8), s.z, s.rot, "stone_wall", s.team);
    }

    var wrecks = [
      { x: -48, z: -18, team: "player" }, { x: 48, z: 24, team: "enemy" },
      { x: -42, z: 72,  team: "player" }, { x: 64, z: -72, team: "enemy" }
    ];
    for (var wr = 0; wr < wrecks.length; wr++) {
      var w = wrecks[wr];
      if (d.isWater(w.x, w.z) || d.isNearRoad(w.x, w.z, 2.8)) continue;
      var wy = d.getHeightAt(w.x, w.z);
      var wk = box(4.6, 1.4, 2.6, M.charred, w.x, wy + 0.7, w.z);
      wk.rotation.y = wr * 0.85; addToChunk(wk, w.x, w.z);
      d.addObstacle(w.x, w.z, 3.2, "Xác xe cháy");
      d.addCoverSpot(w.x + (w.team === "player" ? -2.4 : 2.4), w.z, 0, "wreck", w.team);
      if (distantSmokes) distantSmokes.push({ x: w.x, y: wy + 1.6, z: w.z });
    }
  }

  function buildBetweenTowns(addToChunk, M, destructibleList, distantSmokes) {
    var d = D();
    var rng = d.createRng(d.MAP_SEED + 303);

    var fieldColors = [0x62733b, 0x867c46, 0x566435, 0x716044];
    var borderMat = new THREE.MeshStandardMaterial({ color: 0x6b5d46, roughness: 0.96 });

    var villages = [
      { x: -72, z: -116 }, { x: 76, z: -18 }, { x: 64, z: 132 },
      { x: 248, z: -148 }, { x: 238, z: 176 }, { x: -56, z: 196 }
    ];
    for (var v = 0; v < villages.length; v++) {
      var vx = villages[v].x, vz = villages[v].z;
      addDetailedBuilding(addToChunk, M, vx - 9, vz - 6, v % 2 === 0 ? "house2" : "cottage", null, destructibleList, rng);
      addDetailedBuilding(addToChunk, M, vx + 9, vz + 6, "cottage", null, destructibleList, rng);

      var fx = vx, fz = vz + 22;
      if (!d.isWater(fx, fz) && !d.isNearRoad(fx, fz, 6.0)) {
        var fy = d.getHeightAt(fx, fz);
        var fMat = new THREE.MeshStandardMaterial({ color: fieldColors[v % fieldColors.length], roughness: 0.95 });
        var pg = new THREE.Group(); pg.position.set(fx, fy + 0.08, fz); pg.rotation.y = (v - 2.5) * 0.24;
        var pw = 20, pd = 13;
        pg.add(box(pw + 0.8, 0.22, 0.5, borderMat, 0, 0.06, -pd * 0.5, false));
        pg.add(box(pw + 0.8, 0.22, 0.5, borderMat, 0, 0.06,  pd * 0.5, false));
        for (var rz = -pd * 0.42; rz <= pd * 0.42; rz += 1.45) {
          pg.add(box(pw - 0.6, 0.18, 0.88, fMat, 0, 0.05, rz, false));
        }
        addToChunk(pg, fx, fz);

        var hay = new THREE.Mesh(getSharedBlobGeo(rng), M.hay);
        hay.position.set(fx + 12, fy + 0.85, fz - 2);
        hay.scale.set(1.35, 1.05, 1.35);
        hay.castShadow = true; hay.receiveShadow = true;
        addToChunk(hay, fx + 12, fz - 2);
      }
    }

    buildCoverSystem(addToChunk, M, distantSmokes);

    for (var rk = 0; rk < 95; rk++) {
      var rx = -225 + rng() * 520;
      var rz = -235 + rng() * 470;
      var ry = d.getHeightAt(rx, rz);
      var rv = d.queryRiver(rx, rz);
      var nearShore = (ry > -0.6 && ry < 1.5) || (rv.dist > rv.halfW - 1.5 && rv.dist < rv.halfW + 5.5);
      if (!nearShore || d.isNearRoad(rx, rz, 5.0)) continue;
      var rs = 0.65 + rng() * 1.65;
      var rock = new THREE.Mesh(getSharedBlobGeo(rng), M.rock);
      rock.position.set(rx, ry + rs * 0.32, rz);
      rock.scale.set(rs * 1.25, rs * 0.68, rs);
      rock.rotation.set(rng() * 3, rng() * 3, rng() * 3);
      rock.castShadow = true; rock.receiveShadow = true;
      addToChunk(rock, rx, rz);
    }

    if (d.clearForestSpots) d.clearForestSpots();
    var obs = d.getObstacles();
    for (var i = 0; i < 460; i++) {
      var x = -220 + rng() * 565;
      var z = -242 + rng() * 484;
      if (d.isNearRoad(x, z, 4.4)) continue;
      var blocked = false;
      for (var o = 0; o < obs.length; o++) {
        if (Math.hypot(x - obs[o].x, z - obs[o].z) < obs[o].radius + 4.2) { blocked = true; break; }
      }
      if (blocked) continue;

      var y = d.getHeightAt(x, z);
      var rvT = d.queryRiver(x, z);
      if (rvT.dist >= rvT.halfW - 0.5 && rvT.dist <= rvT.halfW + 4.8 && y > -0.15 && y < 1.35) {
        var reed = createOrganicTree("reed", 0.9 + rng() * 0.45, M, rng);
        reed.position.set(x, y, z); addToChunk(reed, x, z);
        continue;
      }
      if (y < 0.45) continue;

      var cx = d.getCoastX(z);
      if (x < cx + 32 && y < 2.3) {
        var palm = createOrganicTree("palm", 0.9 + rng() * 0.4, M, rng);
        palm.position.set(x, y, z); palm.rotation.y = rng() * 6.28;
        addToChunk(palm, x, z);
        continue;
      }

      var tKind = y > 4.6 ? "pine" : (rng() < 0.45 ? "broad" : (rng() < 0.70 ? "pine" : "bush"));
      var sc = 0.85 + rng() * 0.65;
      var tree = createOrganicTree(tKind, sc, M, rng);
      tree.position.set(x, y, z); tree.rotation.y = rng() * 6.28;
      addToChunk(tree, x, z);
      if (d.addForestSpot) d.addForestSpot(x, z, 3.2 * sc);
    }
  }

  return {
    createChunks: createChunks,
    buildOuterScenery: buildOuterScenery,
    buildRoadsAndCrossings: buildRoadsAndCrossings,
    buildHQs: buildHQs,
    buildFiveTowns: buildFiveTowns,
    buildBetweenTowns: buildBetweenTowns
  };
})();