// Dựng toàn bộ cảnh quan & 24 ô (Chunks 6x4) cho Bản đồ Mặt Trận 660x480 (v1.0.26)
// - Mỗi ô 110m x 120m chứa riêng lưới địa hình + công trình + cây cối -> bật/tắt theo góc nhìn không giảm chất lượng
// - Gồm: Cảnh nền viền ngoài (không lộ khoảng trống), 2 Sở chỉ huy, 5 thị trấn mở rộng,
//   4 cầu qua sông, 3 hướng đường tiến quân, làng nhỏ, trang trại, ruộng, rừng, chiến hào, công sự, xác xe, hố đạn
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
    return m;
  }

  // Tạo lưới 6x4 = 24 ô (chunks), mỗi ô có lưới địa hình độ phân giải cao riêng
  function createChunks(parentGroup, M) {
    var d = D();
    var chunks = {};
    var chunkList = [];

    for (var row = 0; row < d.CHUNK_ROWS; row++) {
      for (var col = 0; col < d.CHUNK_COLS; col++) {
        var cx = -d.HALF_W + (col + 0.5) * d.CHUNK_W;
        var cz = -d.HALF_H + (row + 0.5) * d.CHUNK_H;
        var cg = new THREE.Group();
        cg.name = "fl_chunk_" + col + "_" + row;

        // Lưới địa hình riêng cho từng ô (36x40 phân đoạn -> mịn đồng đều trên toàn 660x480)
        var geo = new THREE.PlaneGeometry(d.CHUNK_W + 1.0, d.CHUNK_H + 1.0, 36, 40);
        geo.rotateX(-Math.PI / 2);
        var pos = geo.attributes.position;
        var colors = new Float32Array(pos.count * 3);
        var tmp = new THREE.Color();

        for (var i = 0; i < pos.count; i++) {
          var wx = cx + pos.getX(i);
          var wz = cz + pos.getZ(i);
          var vh = d.getHeightAt(wx, wz);
          pos.setX(i, wx);
          pos.setY(i, vh);
          pos.setZ(i, wz);

          var n = d.fbm(wx * 0.06, wz * 0.06) * 0.5 + 0.5;
          if (vh < -0.2) tmp.setRGB(0.16, 0.27, 0.30);
          else if (vh < 1.1) tmp.setRGB(0.64, 0.58, 0.44);
          else if (vh > 7.2) tmp.setRGB(0.42, 0.41, 0.37);
          else {
            var dm = d.smoothstep(0.42, 0.84, n);
            tmp.setRGB(0.30 * (1 - dm) + 0.44 * dm, 0.39 * (1 - dm) + 0.37 * dm, 0.22 * (1 - dm) + 0.26 * dm);
          }
          colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
        }
        geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
        geo.computeVertexNormals();
        var tMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.02 }));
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

  // Không làm cảnh trang trí riêng bên ngoài: chỉ dựng mặt nước đúng bằng khu chơi 720x510
  function buildOuterScenery(parentGroup, M) {
    var d = D();
    var waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(d.MAP_W, d.MAP_H), M.water);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.y = 0.12;
    waterMesh.receiveShadow = true;
    parentGroup.add(waterMesh);
    return waterMesh;
  }

  // Dựng dải đường spline liền mạch chia nhỏ dọc & ngang (4 lát cắt ngang), từng đỉnh bám sát địa hình
  function buildSplineRoadRibbon(route, roadMat) {
    var d = D();
    var pts = route.pts;
    var crossSegs = 4;
    var cols = crossSegs + 1;
    var rows = pts.length;
    var halfW = route.width * 0.5;

    var positions = new Float32Array(rows * cols * 3);
    var uvs = new Float32Array(rows * cols * 2);
    var indices = [];

    for (var r = 0; r < rows; r++) {
      var pt = pts[r];
      // Vector pháp tuyến ngang đường (vuông góc với tiếp tuyến tx, tz)
      var nx = -pt.tz;
      var nz = pt.tx;
      for (var c = 0; c < cols; c++) {
        var u = c / crossSegs; // 0..1
        var lat = (u - 0.5) * 2 * halfW;
        var vx = pt.x + nx * lat;
        var vz = pt.z + nz * lat;
        var vy = d.getSurfaceHeightAt(vx, vz) + 0.14;
        var vi = (r * cols + c) * 3;
        positions[vi] = vx;
        positions[vi + 1] = vy;
        positions[vi + 2] = vz;
        var ui = (r * cols + c) * 2;
        uvs[ui] = u;
        uvs[ui + 1] = pt.s * 0.08;
      }
      if (r < rows - 1) {
        for (var c2 = 0; c2 < crossSegs; c2++) {
          var a = r * cols + c2;
          var b = a + 1;
          var cIdx = (r + 1) * cols + c2;
          var dIdx = cIdx + 1;
          indices.push(a, b, cIdx);
          indices.push(b, dIdx, cIdx);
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

  // Đắp kín nhựa đường tại các ngã ba / ngã tư để không bao giờ bị hở mép
  function buildJunctionPad(jx, jz, radius, padMat) {
    var d = D();
    var geo = new THREE.CircleGeometry(radius, 20);
    geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position;
    for (var i = 0; i < pos.count; i++) {
      var wx = jx + pos.getX(i);
      var wz = jz + pos.getZ(i);
      pos.setX(i, wx);
      pos.setY(i, d.getSurfaceHeightAt(wx, wz) + 0.13);
      pos.setZ(i, wz);
    }
    geo.computeVertexNormals();
    var mesh = new THREE.Mesh(geo, padMat);
    mesh.receiveShadow = true;
    return mesh;
  }

  // 3 hướng đường tiến quân (Ven biển Bắc, Trung tâm, Sườn đồi Nam) + 4 cầu qua sông
  function buildRoadsAndCrossings(addToChunk, M, parentGroup) {
    var d = D();
    var roadMat = M.road.clone();
    roadMat.side = THREE.DoubleSide;
    roadMat.polygonOffset = true;
    roadMat.polygonOffsetFactor = -2;
    roadMat.polygonOffsetUnits = -2;

    var padMat = new THREE.MeshStandardMaterial({
      color: 0x434648,
      roughness: 0.92,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });

    // Dựng 5 dải đường spline liền mạch (gắn trực tiếp vào parentGroup để luôn liền khi culling)
    var routes = d.ROAD_ROUTES || [];
    for (var r = 0; r < routes.length; r++) {
      var ribbon = buildSplineRoadRibbon(routes[r], roadMat);
      if (parentGroup) parentGroup.add(ribbon);
      else addToChunk(ribbon, 0, 0);
    }

    // Dựng các nút giao nối kín ngã ba / ngã tư
    var juncs = d.ROAD_JUNCTIONS || [];
    for (var j = 0; j < juncs.length; j++) {
      var pad = buildJunctionPad(juncs[j].x, juncs[j].z, juncs[j].r, padMat);
      addToChunk(pad, juncs[j].x, juncs[j].z);
    }

    // Dựng 4 cây cầu qua sông
    for (var i = 0; i < d.CROSSINGS.length; i++) {
      var cr = d.CROSSINGS[i];
      var bg = new THREE.Group();
      bg.position.set(cr.x, cr.deckY - 0.25, cr.z);
      if (cr.kind === "truss") {
        bg.add(box(cr.len, 0.55, cr.w, M.road, 0, 0, 0));
        bg.add(box(2.4, 5.6, cr.w * 0.9, M.concrete, -11.5, -2.8, 0));
        bg.add(box(2.4, 5.6, cr.w * 0.9, M.concrete,  11.5, -2.8, 0));
        var sides = [-cr.w * 0.47, cr.w * 0.47];
        for (var s = 0; s < 2; s++) {
          bg.add(box(cr.len, 0.35, 0.35, M.rustSteel, 0, 0.4, sides[s]));
          bg.add(box(cr.len * 0.72, 0.35, 0.35, M.rustSteel, 0, 4.2, sides[s]));
          for (var gx = -10; gx <= 10; gx += 5) {
            bg.add(box(0.28, 4.2, 0.28, M.rustSteel, gx, 2.1, sides[s]));
            if (gx < 10) {
              var diag = box(6.0, 0.22, 0.22, M.rustSteel, gx + 2.5, 2.1, sides[s]);
              diag.rotation.z = (gx % 2 === 0) ? 0.72 : -0.72;
              bg.add(diag);
            }
          }
        }
        for (var tx = -10; tx <= 10; tx += 5) bg.add(box(0.26, 0.26, cr.w * 0.96, M.rustSteel, tx, 4.2, 0));
      } else if (cr.kind === "wood") {
        bg.add(box(cr.len, 0.36, cr.w, M.wood, 0, 0, 0));
        for (var wx = -9; wx <= 9; wx += 4.5) {
          bg.add(box(0.45, 4.6, 0.45, M.wood, wx, -2.3, -1.6));
          bg.add(box(0.45, 4.6, 0.45, M.wood, wx, -2.3,  1.6));
        }
      } else {
        // Cầu bê tông kiên cố (Cầu Bắc & Cầu Nam)
        bg.add(box(cr.len, 0.6, cr.w, M.road, 0, 0, 0));
        bg.add(box(cr.len, 0.85, 0.45, M.concrete, 0, 0.6, -cr.w * 0.48));
        bg.add(box(cr.len, 0.85, 0.45, M.concrete, 0, 0.6,  cr.w * 0.48));
        bg.add(box(2.2, 5.4, cr.w * 0.85, M.concrete, -9.5, -2.7, 0));
        bg.add(box(2.2, 5.4, cr.w * 0.85, M.concrete,  9.5, -2.7, 0));
      }
      addToChunk(bg, cr.x, cr.z);
    }
  }

  // Nhà 3 trạng thái (nguyên / hư / đổ) dùng cho Thị Trấn Đông và các làng nhỏ
  function addHouse(addToChunk, M, x, z, rotY, destructibleList) {
    var d = D();
    var y = d.getHeightAt(x, z);
    var root = new THREE.Group();
    root.position.set(x, y, z);
    root.rotation.y = rotY || 0;

    var intact = new THREE.Group();
    intact.add(box(8.2, 6.0, 6.6, M.brick, 0, 3.0, 0));
    var roof = new THREE.Mesh(new THREE.ConeGeometry(6.0, 2.5, 4), new THREE.MeshStandardMaterial({ color: 0x8a3b2c, roughness: 0.85 }));
    roof.position.y = 7.2; roof.rotation.y = Math.PI * 0.25; roof.castShadow = true;
    intact.add(roof);
    root.add(intact);

    var damaged = new THREE.Group();
    damaged.add(box(8.2, 4.2, 6.6, M.brick, 0, 2.1, 0));
    damaged.add(box(4.0, 1.9, 6.2, M.brick, -1.9, 5.0, 0));
    damaged.add(box(4.8, 0.5, 4.4, M.charred, 1.4, 4.2, 0));
    damaged.visible = false;
    root.add(damaged);

    var ruined = new THREE.Group();
    ruined.add(box(8.4, 0.6, 6.8, M.concrete, 0, 0.3, 0));
    ruined.add(box(4.4, 2.0, 0.5, M.brick, -1.9, 1.2, -2.9));
    ruined.visible = false;
    root.add(ruined);

    addToChunk(root, x, z);
    d.addObstacle(x, z, 5.4, "Nhà gạch");
    if (destructibleList) {
      destructibleList.push({ group: root, intact: intact, damaged: damaged, ruined: ruined, state: 0, x: x, z: z });
    }
  }

  function addRuinedBurningHouse(addToChunk, M, x, z, fireLights) {
    var d = D();
    var y = d.getHeightAt(x, z);
    var hg = new THREE.Group();
    hg.position.set(x, y, z);
    hg.add(box(8.8, 0.4, 7.0, M.concrete, 0, 0.2, 0));
    hg.add(box(8.4, 3.4, 0.45, M.brick, 0, 1.9, -3.2));
    hg.add(box(0.45, 5.0, 6.4, M.brick, -4.0, 2.7, 0));
    hg.add(box(4.6, 2.1, 0.45, M.brick, -1.7, 1.25, 3.2));
    var fireCore = new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.0, 7), new THREE.MeshBasicMaterial({ color: 0xff7a1a }));
    fireCore.position.set(1.0, 1.3, 0.4);
    hg.add(fireCore);
    if (fireLights) {
      var pLight = new THREE.PointLight(0xff8c2b, 1.8, 16);
      pLight.position.set(1.0, 2.8, 0.4);
      hg.add(pLight);
      fireLights.push({ light: pLight, core: fireCore, phase: (x + z) * 0.1 });
    }
    addToChunk(hg, x, z);
    d.addObstacle(x, z, 5.8, "Nhà đổ");
  }

  // 2 Sở chỉ huy ở 2 đầu bản đồ (Ta phía Tây, Địch phía Đông)
  function buildHQs(addToChunk, M) {
    var d = D();
    var hqs = [
      { z: d.ZONES.hqPlayer, flagColor: 0xda251d, name: "Sở chỉ huy Ta" },
      { z: d.ZONES.hqEnemy,  flagColor: 0x7f1d1d, name: "Sở chỉ huy Địch" }
    ];
    for (var i = 0; i < hqs.length; i++) {
      var h = hqs[i].z, y = d.getHeightAt(h.x, h.z);
      var g = new THREE.Group();
      g.position.set(h.x, y, h.z);
      g.add(box(16, 0.5, 14, M.concrete, 0, 0.25, 0, false));
      g.add(box(11, 5.2, 8.5, M.concrete, 0, 2.8, -1.5));
      g.add(box(11.6, 0.5, 9.0, M.rustSteel, 0, 5.6, -1.5));
      // Cột cờ lớn
      g.add(cyl(0.14, 0.18, 11, 6, M.rustSteel, 0, 5.5, 4.5));
      g.add(box(3.8, 2.2, 0.12, new THREE.MeshBasicMaterial({ color: hqs[i].flagColor }), 2.0, 9.8, 4.5, false));
      // Bao cát bảo vệ xung quanh
      g.add(box(16, 1.1, 1.1, M.sandbag, 0, 0.6, 7.2));
      g.add(box(1.1, 1.1, 14, M.sandbag, i === 0 ? 8.2 : -8.2, 0.6, 0));
      addToChunk(g, h.x, h.z);
      d.addObstacle(h.x, h.z, 9.5, hqs[i].name);
    }
  }

  // 5 thị trấn mở rộng: nhiều nhà hơn, đường phố & chỗ nấp bao cát
  function buildFiveTowns(addToChunk, M, destructibleList, fireLights, howitzers) {
    var d = D();

    // 1. CẢNG mở rộng (-145, -115): 3 cầu tàu, 2 cần cẩu, 4 nhà kho tôn, bãi container
    var py = d.getHeightAt(-145, -115);
    addToChunk(box(48, 0.4, 44, M.concrete, -145, py + 0.15, -115, false), -145, -115);
    var pierZs = [-98, -115, -132];
    for (var pi = 0; pi < pierZs.length; pi++) {
      addToChunk(box(26, 1.4, 5.4, M.concrete, -182, 0.8, pierZs[pi]), -182, pierZs[pi]);
      d.addObstacle(-182, pierZs[pi], 6.5, "Cầu tàu");
      if (pi < 2) {
        addToChunk(box(1.8, 8.0, 1.8, M.rustSteel, -172, 4.8, pierZs[pi]), -172, pierZs[pi]);
        var bm = box(11, 0.8, 0.8, M.rustSteel, -176, 9.2, pierZs[pi]); bm.rotation.z = -0.25;
        addToChunk(bm, -176, pierZs[pi]);
        d.addObstacle(-172, pierZs[pi], 2.5, "Cần cẩu");
      }
    }
    var whSpots = [[-136, -100], [-136, -118], [-152, -130], [-126, -130]];
    for (var wi = 0; wi < whSpots.length; wi++) {
      var wx = whSpots[wi][0], wz = whSpots[wi][1];
      addToChunk(box(12, 4.8, 7.5, M.rustSteel, wx, py + 2.5, wz), wx, wz);
      d.addObstacle(wx, wz, 6.8, "Nhà kho Cảng");
    }

    // 2. BÃI NAM mở rộng (-135, 120): 3 lô cốt, 2 pháo có pháo thủ, 3 lều, bao cát
    var bSpots = [[-152, 108], [-150, 128], [-122, 134]];
    for (var bi = 0; bi < bSpots.length; bi++) {
      var bx = bSpots[bi][0], bz = bSpots[bi][1], by = d.getHeightAt(bx, bz);
      addToChunk(cyl(3.2, 3.6, 2.5, 8, M.concrete, bx, by + 1.25, bz), bx, bz);
      addToChunk(box(4.8, 0.45, 4.8, M.concrete, bx, by + 2.6, bz), bx, bz);
      d.addObstacle(bx, bz, 4.2, "Lô cốt Bãi Nam");
    }
    var tentSpots = [[-128, 108], [-118, 118], [-132, 132]];
    for (var ti = 0; ti < tentSpots.length; ti++) {
      var tx = tentSpots[ti][0], tz = tentSpots[ti][1], ty = d.getHeightAt(tx, tz);
      addToChunk(box(6.5, 3.0, 4.6, M.sandbag, tx, ty + 1.5, tz), tx, tz);
      d.addObstacle(tx, tz, 4.2, "Lều Bãi Nam");
    }
    if (window.FrontlineVehicles && window.FrontlineVehicles.createHowitzer) {
      var hPos = [[-138, 116], [-136, 126]];
      for (var hi = 0; hi < hPos.length; hi++) {
        var hx = hPos[hi][0], hz = hPos[hi][1];
        var hw = window.FrontlineVehicles.createHowitzer({ team: "player", x: hx, y: d.getHeightAt(hx, hz), z: hz, rotY: Math.PI * 0.48 });
        addToChunk(hw.root, hx, hz);
        howitzers.push(hw);
        d.addObstacle(hx, hz, 3.4, "Pháo Bãi Nam");
      }
    }

    // 3. CẦU GIỮA (0, 0): 4 nhà đổ cháy khói 2 đầu cầu + chiến hào bao cát
    var ruinSpots = [[-22, -13], [-22, 13], [22, -13], [22, 13]];
    for (var ri = 0; ri < ruinSpots.length; ri++) {
      addRuinedBurningHouse(addToChunk, M, ruinSpots[ri][0], ruinSpots[ri][1], fireLights);
    }

    // 4. ĐỒI THÔNG mở rộng (155, -125): đồn đất, 3 chòi gỗ, 2 cột ăng-ten, lô cốt đỉnh đồi
    var phY = d.getHeightAt(155, -125);
    addToChunk(cyl(0.2, 0.45, 13.0, 6, M.rustSteel, 155, phY + 6.5, -125), 155, -125);
    d.addObstacle(155, -125, 2.5, "Cột ăng-ten Đồi Thông");
    var towerSpots = [[140, -135], [170, -132], [156, -110]];
    for (var tw = 0; tw < towerSpots.length; tw++) {
      var twx = towerSpots[tw][0], twz = towerSpots[tw][1], twy = d.getHeightAt(twx, twz);
      var tg = new THREE.Group(); tg.position.set(twx, twy, twz);
      tg.add(box(0.4, 6.0, 0.4, M.wood, -1.2, 3.0, -1.2));
      tg.add(box(0.4, 6.0, 0.4, M.wood,  1.2, 3.0, -1.2));
      tg.add(box(0.4, 6.0, 0.4, M.wood, -1.2, 3.0,  1.2));
      tg.add(box(0.4, 6.0, 0.4, M.wood,  1.2, 3.0,  1.2));
      tg.add(box(3.6, 0.4, 3.6, M.wood, 0, 5.8, 0));
      tg.add(box(4.0, 0.3, 4.0, M.rustSteel, 0, 7.8, 0));
      addToChunk(tg, twx, twz);
      d.addObstacle(twx, twz, 3.0, "Chòi gỗ Đồi Thông");
    }

    // 5. THỊ TRẤN ĐÔNG mở rộng (175, 110): 10 nhà gạch 3 trạng thái, đường phố & bao cát nấp
    var townHouses = [
      [152, 92, 0], [168, 92, 0], [184, 92, 0], [200, 94, 0.2],
      [152, 126, 0], [168, 126, 0], [184, 126, 0], [200, 124, -0.2],
      [162, 108, Math.PI * 0.5], [192, 108, Math.PI * 0.5]
    ];
    for (var th = 0; th < townHouses.length; th++) {
      addHouse(addToChunk, M, townHouses[th][0], townHouses[th][1], townHouses[th][2], destructibleList);
    }
  }

  // Nội dung phong phú giữa các thị trấn: làng nhỏ, trang trại, ruộng luống, chiến hào, xác xe, hố đạn, rừng cây
  function buildBetweenTowns(addToChunk, M, destructibleList) {
    var d = D();
    // 7 làng nhỏ / trang trại nằm giữa các thị trấn và lấp kín 4 góc bản đồ 720x510
    var villages = [
      { x: -85, z: -55 }, { x: 82, z: -52 }, { x: 78, z: 62 },
      { x: 285, z: -185 }, { x: 295, z: 185 }, { x: -165, z: 205 }, { x: 95, z: -200 }
    ];
    for (var v = 0; v < villages.length; v++) {
      var vx = villages[v].x, vz = villages[v].z;
      addHouse(addToChunk, M, vx - 7, vz - 5, 0.1, destructibleList);
      addHouse(addToChunk, M, vx + 7, vz + 4, -0.2, destructibleList);
      // Ruộng có luống cạnh trang trại
      var fMat = new THREE.MeshStandardMaterial({ color: v % 2 === 0 ? 0x6b7c3e : 0x7d8442, roughness: 0.95 });
      var fy = d.getHeightAt(vx, vz + 16);
      for (var row = 0; row < 5; row++) {
        addToChunk(box(18, 0.22, 1.3, fMat, vx, fy + 0.12, vz + 12 + row * 2.6, false), vx, vz + 12 + row * 2.6);
      }
    }

    // Chiến hào, công sự bao cát & xác xe cháy rải dọc tiền tuyến
    var trenches = [
      [-65, -18, 0.2], [-65, 18, -0.2], [65, -18, -0.2], [65, 18, 0.2],
      [-52, -108, 0.1], [52, -108, -0.1], [-52, 98, -0.1], [52, 98, 0.1]
    ];
    for (var tr = 0; tr < trenches.length; tr++) {
      var tx = trenches[tr][0], tz = trenches[tr][1], ty = d.getHeightAt(tx, tz);
      var wall = box(1.3, 1.1, 11.0, M.sandbag, tx, ty + 0.55, tz);
      wall.rotation.y = trenches[tr][2];
      addToChunk(wall, tx, tz);
      d.addObstacle(tx, tz, 3.2, "Chiến hào");
    }

    // Xác xe tăng/xe tải cháy & hố đạn pháo trên đường tiến quân
    var wrecks = [[-45, -10], [42, 12], [-38, 102], [48, -106], [112, 12]];
    for (var wr = 0; wr < wrecks.length; wr++) {
      var wx = wrecks[wr][0], wz = wrecks[wr][1], wy = d.getHeightAt(wx, wz);
      var wk = box(4.6, 1.4, 2.6, M.charred, wx, wy + 0.7, wz);
      wk.rotation.y = wr * 0.9;
      addToChunk(wk, wx, wz);
      d.addObstacle(wx, wz, 3.2, "Xác xe cháy");
      // Hố đạn đen cạnh xác xe
      var cr = new THREE.Mesh(new THREE.CircleGeometry(2.6, 12), M.charred);
      cr.rotation.x = -Math.PI / 2;
      cr.position.set(wx + 3.5, wy + 0.06, wz - 2.2);
      addToChunk(cr, wx + 3.5, wz - 2.2);
    }

    // Rừng cây phân tán tự nhiên trên toàn bản đồ 660x480 (tránh đường, sông, công trình)
    var seed = 2026;
    function rand() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
    var obs = d.getObstacles();
    for (var i = 0; i < 520; i++) {
      var x = -255 + rand() * 600;
      var z = -242 + rand() * 484;
      if (d.isWater(x, z)) continue;
      if (Math.abs(z) < 11 || Math.abs(z + 125) < 10 || Math.abs(z - 115) < 10) continue;
      var blocked = false;
      for (var o = 0; o < obs.length; o++) {
        if (Math.hypot(x - obs[o].x, z - obs[o].z) < obs[o].radius + 4.0) { blocked = true; break; }
      }
      if (blocked) continue;
      var y = d.getHeightAt(x, z);
      if (y < 1.2) continue;
      var s = 0.85 + rand() * 0.65;
      var tg = new THREE.Group(); tg.position.set(x, y, z);
      tg.add(box(0.45 * s, 2.5 * s, 0.45 * s, M.wood, 0, 1.25 * s, 0));
      var c1 = new THREE.Mesh(
        i % 3 === 0 ? new THREE.ConeGeometry(2.1 * s, 3.8 * s, 7) : new THREE.IcosahedronGeometry(2.0 * s, 1),
        i % 3 === 0 ? M.pineLeaf : (i % 3 === 1 ? M.broadLeaf : M.bushLeaf)
      );
      c1.position.y = 3.5 * s; c1.castShadow = true; tg.add(c1);
      addToChunk(tg, x, z);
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
