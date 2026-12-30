// Mẫu Bước 1 (Mục H): Góc bản đồ quanh Cầu Giữa - Chế độ "Mặt Trận" (v1.0.20)
// - Tỉ lệ 1 đơn vị = 1m (nhà 2 tầng cao 7m, cầu sắt giàn rộng 8m dài 26m)
// - Địa hình liền khối hòa trộn cỏ, đất, cát, đá + sông trong dần ven bờ
// - Cầu sắt giàn + cầu gỗ phụ, 2 nhà gạch 2 tầng đổ nát có lửa hắt sáng + khói bay theo gió
// - 4 loại cây/bụi (thông, tán rộng, bụi rậm, cỏ lau), đá nhiều cỡ, chiến hào, bao cát, hố đạn
window.FrontlineBridgeDemo = (function () {
  var active = false;
  var demoGroup = null;
  var exitBtn = null;
  var animBar = null;
  var demoSoldiers = [];
  var demoTank = null;
  var demoTruck = null;
  var vehDriving = true;
  var smokeParticles = [];
  var fireLights = [];
  var waterMesh = null;
  var rafId = null;
  var lastTime = 0;

  function hash2(ix, iz) {
    var n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }
  function noise2(x, z) {
    var ix = Math.floor(x), iz = Math.floor(z);
    var fx = x - ix, fz = z - iz;
    var ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
    var a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  }
  function fbm(x, z) {
    return (noise2(x, z) * 2 - 1) * 0.55 + (noise2(x * 2.1, z * 2.1) * 2 - 1) * 0.3 + (noise2(x * 4.3, z * 4.3) * 2 - 1) * 0.15;
  }
  function smoothstep(e0, e1, x) {
    var t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  }

  // Lòng sông uốn nhẹ chạy theo trục Z quanh x = 0 (rộng ~22m)
  function getRiverCenterX(z) {
    return Math.sin(z * 0.045) * 6.5;
  }

  function getHeightAt(x, z) {
    var rcx = getRiverCenterX(z);
    var distRiv = Math.abs(x - rcx);
    // Lòng sông sâu -2.6m, dốc lên bờ +2.2m
    var bankT = smoothstep(7.5, 16.5, distRiv);
    var h = -2.6 * (1 - bankT) + (2.2 + fbm(x * 0.045, z * 0.045) * 1.1) * bankT;

    // San phẳng nhẹ hành lang đường nhựa đi qua Cầu Giữa (z ~ 0)
    var roadMask = 1 - smoothstep(4.0, 10.5, Math.abs(z - Math.sin(x * 0.04) * 3.0));
    if (distRiv > 11.5) {
      h = h * (1 - roadMask * 0.7) + 2.35 * (roadMask * 0.7);
    }

    // 4 hố đạn pháo lõm xuống mặt đất quanh đầu cầu
    var craters = [[-22, 11, 3.2], [-18, -14, 2.6], [23, -10, 3.4], [19, 15, 2.8]];
    for (var i = 0; i < craters.length; i++) {
      var cd = Math.hypot(x - craters[i][0], z - craters[i][1]);
      if (cd < craters[i][2]) {
        h -= (1 - cd / craters[i][2]) * 1.15;
      }
    }
    return h;
  }

  // Độ cao mặt đứng thực tế (tính cả mặt cầu sắt, cầu gỗ và mặt đường nhựa)
  function getSurfaceHeightAt(x, z) {
    var h = getHeightAt(x, z);
    // Mặt trên Cầu Giữa (y = 2.55 + 0.275 = 2.825)
    if (Math.abs(x) <= 14.0 && Math.abs(z) <= 4.0) {
      return Math.max(h, 2.83);
    }
    // Mặt trên Cầu gỗ phụ (y = 2.2 + 0.18 = 2.38)
    if (Math.abs(x - 0.5) <= 12.0 && Math.abs(z + 13.5) <= 1.8) {
      return Math.max(h, 2.38);
    }
    // Mặt trên Đường nhựa 2 bên (y = 2.38 + 0.08 = 2.46)
    if (Math.abs(z) <= 3.8 && Math.abs(x) > 13.0 && Math.abs(x) <= 59.0) {
      return Math.max(h, 2.46);
    }
    return h;
  }

  function box(w, h, d, mat, x, y, z, shadow) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = shadow !== false;
    m.receiveShadow = true;
    return m;
  }

  function addContactShadow(parent, x, y, z, rx, rz, M) {
    var s = new THREE.Mesh(new THREE.CircleGeometry(1, 16), M.shadowBlob);
    s.rotation.x = -Math.PI / 2;
    s.scale.set(rx, rz || rx, 1);
    s.position.set(x, y + 0.06, z);
    parent.add(s);
  }

  function buildTerrain(group, M) {
    var size = 130;
    var geo = new THREE.PlaneGeometry(size, size, 128, 128);
    geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position;
    var colors = new Float32Array(pos.count * 3);
    var tmp = new THREE.Color();

    for (var i = 0; i < pos.count; i++) {
      var vx = pos.getX(i), vz = pos.getZ(i);
      var vh = getHeightAt(vx, vz);
      pos.setY(i, vh);

      var n = fbm(vx * 0.09, vz * 0.09) * 0.5 + 0.5;
      if (vh < -0.2) {
        tmp.setRGB(0.24, 0.28, 0.24); // đáy sông bùn
      } else if (vh < 0.95) {
        tmp.setRGB(0.62, 0.56, 0.43); // bờ cát ẩm be trầm
      } else {
        // Hòa trộn cỏ ô liu + đất nâu + đá xám
        var dirtMix = smoothstep(0.45, 0.85, n);
        tmp.setRGB(
          0.32 * (1 - dirtMix) + 0.45 * dirtMix,
          0.40 * (1 - dirtMix) + 0.38 * dirtMix,
          0.23 * (1 - dirtMix) + 0.27 * dirtMix
        );
      }
      // Vết cháy đen quanh 4 hố đạn
      var craters = [[-22, 11, 3.6], [-18, -14, 3.0], [23, -10, 3.8], [19, 15, 3.2]];
      for (var c = 0; c < craters.length; c++) {
        var cd = Math.hypot(vx - craters[c][0], vz - craters[c][1]);
        if (cd < craters[c][2]) {
          var cf = 1 - cd / craters[c][2];
          tmp.multiplyScalar(1 - cf * 0.65);
        }
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    var mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.02 }));
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    group.add(mesh);

    // Mặt nước sông có sóng nhẹ
    waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(46, size), M.water);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.set(0, 0.12, 0);
    waterMesh.receiveShadow = true;
    group.add(waterMesh);

    // Bọt nước ven bờ 2 bên sông
    for (var z = -55; z <= 55; z += 4.5) {
      var rcx = getRiverCenterX(z);
      var fL = new THREE.Mesh(new THREE.CircleGeometry(1.4 + (Math.abs(z) % 2) * 0.5, 10), M.foam);
      fL.rotation.x = -Math.PI / 2;
      fL.position.set(rcx - 10.2, 0.16, z);
      group.add(fL);
      var fR = fL.clone();
      fR.position.set(rcx + 10.2, 0.16, z);
      group.add(fR);
    }

    // Đường nhựa 2 bên dẫn vào Cầu Giữa
    var roadL = box(46, 0.16, 7.6, M.road, -36, 2.38, 0, false);
    var roadR = box(46, 0.16, 7.6, M.road, 36, 2.38, 0, false);
    group.add(roadL);
    group.add(roadR);
  }

  // Cầu sắt giàn (dài 28m, rộng 8m) + cầu gỗ phụ bên cạnh
  function buildBridges(group, M) {
    var bg = new THREE.Group();
    bg.position.set(0, 2.55, 0);

    var len = 28, w = 8.0, trussH = 4.2;
    // Mặt cầu bê tông/nhựa + trụ cầu cắm xuống lòng sông
    bg.add(box(len, 0.55, w, M.road, 0, 0, 0));
    bg.add(box(2.2, 5.4, w * 0.9, M.concrete, -10.5, -2.7, 0));
    bg.add(box(2.2, 5.4, w * 0.9, M.concrete, 10.5, -2.7, 0));

    // 2 khung giàn thép chéo 2 bên (trái & phải)
    var sides = [-w * 0.47, w * 0.47];
    for (var s = 0; s < sides.length; s++) {
      var sz = sides[s];
      // Dầm dưới & dầm trên
      bg.add(box(len, 0.35, 0.35, M.rustSteel, 0, 0.4, sz));
      bg.add(box(len * 0.72, 0.35, 0.35, M.rustSteel, 0, trussH, sz));
      // 2 thanh vát đầu cầu
      var endL = box(5.4, 0.32, 0.32, M.rustSteel, -11.6, trussH * 0.52, sz);
      endL.rotation.z = 0.76;
      bg.add(endL);
      var endR = box(5.4, 0.32, 0.32, M.rustSteel, 11.6, trussH * 0.52, sz);
      endR.rotation.z = -0.76;
      bg.add(endR);
      // Thanh đứng & thanh chéo X dọc thân cầu
      for (var x = -9; x <= 9; x += 4.5) {
        bg.add(box(0.28, trussH, 0.28, M.rustSteel, x, trussH * 0.5, sz));
        if (x < 9) {
          var diag = box(5.8, 0.22, 0.22, M.rustSteel, x + 2.25, trussH * 0.5, sz);
          diag.rotation.z = (Math.round(x) % 2 === 0) ? 0.74 : -0.74;
          bg.add(diag);
        }
      }
    }
    // Thanh giằng ngang trên mái cầu
    for (var gx = -9; gx <= 9; gx += 4.5) {
      bg.add(box(0.26, 0.26, w * 0.96, M.rustSteel, gx, trussH, 0));
    }
    group.add(bg);

    // Cầu gỗ phụ nhỏ bên cạnh (giống ảnh mẫu)
    var wg = new THREE.Group();
    wg.position.set(0.5, 2.2, -13.5);
    wg.add(box(24, 0.36, 3.6, M.wood, 0, 0, 0));
    for (var px = -9; px <= 9; px += 4.5) {
      wg.add(box(0.45, 4.6, 0.45, M.wood, px, -2.3, -1.4));
      wg.add(box(0.45, 4.6, 0.45, M.wood, px, -2.3, 1.4));
    }
    group.add(wg);
  }

  // Nhà gạch 2 tầng đổ nát (cao 7m theo đúng chuẩn tỉ lệ) + gạch vụn + lửa cháy
  function buildRuinedHouse(group, M, x, z, rotY) {
    var y = getHeightAt(x, z);
    var hg = new THREE.Group();
    hg.position.set(x, y, z);
    hg.rotation.y = rotY || 0;

    // Nền bê tông + bóng tiếp đất
    hg.add(box(9.4, 0.4, 7.8, M.concrete, 0, 0.2, 0));
    addContactShadow(group, x, y, z, 6.2, 5.4, M);

    // Tường tầng 1 (cao 3.5m) với các ô cửa sổ trống
    hg.add(box(9.0, 3.5, 0.45, M.brick, 0, 1.95, -3.5)); // tường sau nguyên
    hg.add(box(0.45, 3.5, 7.0, M.brick, -4.3, 1.95, 0)); // tường trái
    hg.add(box(0.45, 2.2, 4.6, M.brick, 4.3, 1.3, -1.2)); // tường phải vỡ một nửa
    // Tường mặt trước chia mảng chừa cửa ra vào
    hg.add(box(3.0, 3.5, 0.45, M.brick, -2.9, 1.95, 3.5));
    hg.add(box(2.8, 2.4, 0.45, M.brick, 2.9, 1.4, 3.5));

    // Sàn tầng 2 bị thủng một góc + dầm gỗ gãy
    hg.add(box(6.2, 0.35, 6.6, M.concrete, -1.2, 3.7, -0.2));
    var beam = box(4.8, 0.24, 0.24, M.charred, 1.8, 3.4, 0.8);
    beam.rotation.z = -0.35;
    hg.add(beam);

    // Tường tầng 2 (lên tới 7.0m) vỡ nham nhở
    hg.add(box(5.6, 3.1, 0.42, M.brick, -1.7, 5.4, -3.5));
    hg.add(box(0.42, 2.6, 4.5, M.brick, -4.3, 5.15, -1.2));
    hg.add(box(2.6, 1.9, 0.42, M.brick, -3.0, 4.8, 3.5));

    // Đống gạch vụn rơi vỡ quanh nhà
    for (var r = 0; r < 14; r++) {
      var rx = (r % 5 - 2) * 1.6 + 1.4;
      var rz = (Math.floor(r / 5) - 1) * 1.7 + 1.2;
      var rub = box(0.7 + (r % 3) * 0.45, 0.4 + (r % 2) * 0.35, 0.65 + (r % 3) * 0.35, r % 3 === 0 ? M.concrete : M.brick, rx, 0.45, rz);
      rub.rotation.set(r * 0.4, r * 0.8, r * 0.3);
      hg.add(rub);
    }

    // Đốm lửa cháy + ánh sáng hắt ra (PointLight) + nguồn khói
    var fireMat = new THREE.MeshBasicMaterial({ color: 0xff7a1a });
    var fireCore = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.2, 7), fireMat);
    fireCore.position.set(1.2, 1.4, 0.5);
    hg.add(fireCore);

    var pLight = new THREE.PointLight(0xff8c2b, 2.2, 16);
    pLight.position.set(1.2, 3.0, 0.5);
    hg.add(pLight);
    fireLights.push({ light: pLight, core: fireCore, x: x + 1.2, y: y + 2.4, z: z + 0.5, phase: x * 0.3 });

    group.add(hg);
  }

  // Chiến hào bao cát 2 đầu cầu
  function buildSandbagTrenches(group, M) {
    var lines = [
      { x: -16, z: 9.5, rot: 0.25 },
      { x: -16, z: -9.5, rot: -0.25 },
      { x: 16, z: 9.5, rot: -0.25 },
      { x: 16, z: -9.5, rot: 0.25 }
    ];
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i];
      var y = getHeightAt(ln.x, ln.z);
      var wall = box(1.2, 1.1, 8.5, M.sandbag, ln.x, y + 0.55, ln.z);
      wall.rotation.y = ln.rot;
      group.add(wall);
    }
  }

  // 4 loại cây/bụi (thông, tán rộng, bụi rậm, cỏ lau) + đá nhiều cỡ
  function buildNature(group, M) {
    var seed = 4201;
    function rand() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }

    for (var i = 0; i < 65; i++) {
      var x = -54 + rand() * 108;
      var z = -54 + rand() * 108;
      var rcx = getRiverCenterX(z);
      var distRiv = Math.abs(x - rcx);
      // Tránh lòng sông, đường nhựa và 2 nhà đổ
      if (Math.abs(z) < 9.5) continue;
      if (Math.hypot(x + 19, z + 10) < 9.5 || Math.hypot(x - 19, z - 10) < 9.5) continue;

      var y = getHeightAt(x, z);
      if (distRiv >= 9.5 && distRiv <= 13.5 && y > 0.05) {
        // Loại 4: Cỏ lau ven bờ sông
        for (var rd = 0; rd < 5; rd++) {
          var stalk = box(0.08, 1.6 + rand() * 0.7, 0.08, M.reed, x + (rand() - 0.5) * 1.2, y + 0.8, z + (rand() - 0.5) * 1.2, false);
          stalk.rotation.z = (rand() - 0.5) * 0.25;
          group.add(stalk);
        }
        continue;
      }
      if (y < 1.2) continue;

      var kind = i % 3;
      var s = 0.85 + rand() * 0.55;
      addContactShadow(group, x, y, z, 1.8 * s, 1.8 * s, M);
      if (kind === 0) {
        // Loại 1: Cây thông nhiều tầng
        var tg = new THREE.Group(); tg.position.set(x, y, z);
        tg.add(box(0.45 * s, 2.6 * s, 0.45 * s, M.wood, 0, 1.3 * s, 0));
        var c1 = new THREE.Mesh(new THREE.ConeGeometry(2.2 * s, 3.6 * s, 7), M.pineLeaf); c1.position.y = 3.4 * s; c1.castShadow = true; tg.add(c1);
        var c2 = new THREE.Mesh(new THREE.ConeGeometry(1.6 * s, 3.0 * s, 7), M.pineLeaf); c2.position.y = 5.2 * s; c2.castShadow = true; tg.add(c2);
        group.add(tg);
      } else if (kind === 1) {
        // Loại 2: Cây tán rộng
        var bg = new THREE.Group(); bg.position.set(x, y, z);
        bg.add(box(0.5 * s, 2.8 * s, 0.5 * s, M.wood, 0, 1.4 * s, 0));
        var crown = new THREE.Mesh(new THREE.IcosahedronGeometry(2.3 * s, 1), M.broadLeaf);
        crown.position.y = 3.8 * s; crown.scale.set(1.15, 0.82, 1.15); crown.castShadow = true; bg.add(crown);
        group.add(bg);
      } else {
        // Loại 3: Bụi rậm thấp
        var bush = new THREE.Mesh(new THREE.DodecahedronGeometry(1.25 * s, 1), M.bushLeaf);
        bush.position.set(x, y + 0.75 * s, z); bush.scale.set(1.2, 0.75, 1.2); bush.castShadow = true;
        group.add(bush);
      }
    }

    // Đá tảng nhiều cỡ ven bờ sông & sườn đất
    for (var rk = 0; rk < 24; rk++) {
      var rx = -46 + rand() * 92;
      var rz = -48 + rand() * 96;
      if (Math.abs(rz) < 7.0) continue;
      var ry = getHeightAt(rx, rz);
      if (ry < -0.4) continue;
      var rs = 0.6 + rand() * 1.4;
      var rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), M.rock);
      rock.position.set(rx, ry + rs * 0.4, rz);
      rock.scale.set(1.2, 0.7, 1.0);
      rock.rotation.set(rand() * 3, rand() * 3, rand() * 3);
      rock.castShadow = true; rock.receiveShadow = true;
      group.add(rock);
    }
  }

  function spawnSmokeParticle(src) {
    if (!demoGroup || smokeParticles.length > 42) return;
    var mat = new THREE.MeshLambertMaterial({ color: 0x2f3133, transparent: true, opacity: 0.62 });
    var mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), mat);
    mesh.position.set(src.x + (Math.random() - 0.5) * 1.2, src.y, src.z + (Math.random() - 0.5) * 1.2);
    demoGroup.add(mesh);
    smokeParticles.push({ mesh: mesh, mat: mat, age: 0, life: 3.4 + Math.random() * 1.2 });
  }

  function animateLoop(now) {
    if (!active) return;
    rafId = requestAnimationFrame(animateLoop);
    var dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    var t = now * 0.001;

    var M = window.FrontlineMaterials.get();
    if (M && M.waterTex) {
      M.waterTex.offset.y = (t * 0.04) % 1;
    }
    if (waterMesh) {
      waterMesh.position.y = 0.12 + Math.sin(t * 1.8) * 0.04;
    }

    // Cập nhật Xe tăng & Xe tải (chạy qua cầu, nghiêng theo dốc, quay bánh/xích)
    if (window.FrontlineVehicles) {
      if (demoTank) {
        if (vehDriving && !demoTank.destroyed) {
          demoTank.speed = 3.2;
          demoTank.root.position.x += demoTank.speed * dt;
          if (demoTank.root.position.x > 26) demoTank.root.position.x = -34;
          var tx = demoTank.root.position.x, tz = demoTank.root.position.z;
          var h0 = getSurfaceHeightAt(tx, tz), h1 = getSurfaceHeightAt(tx + 2.0, tz);
          demoTank.root.position.y = h0;
          window.FrontlineVehicles.updateVehicle(demoTank, dt, t, -Math.atan2(h1 - h0, 2.0));
        } else {
          demoTank.speed = 0;
          window.FrontlineVehicles.updateVehicle(demoTank, dt, t, 0);
        }
      }
      if (demoTruck) {
        if (vehDriving && !demoTruck.destroyed) {
          demoTruck.speed = 4.2;
          demoTruck.root.position.x += demoTruck.speed * dt;
          if (demoTruck.root.position.x > 22) demoTruck.root.position.x = -42;
          var kx = demoTruck.root.position.x, kz = demoTruck.root.position.z;
          var kh0 = getSurfaceHeightAt(kx, kz), kh1 = getSurfaceHeightAt(kx + 2.0, kz);
          demoTruck.root.position.y = kh0;
          demoTruck.steerAngle = Math.sin(t * 1.4) * 0.25;
          window.FrontlineVehicles.updateVehicle(demoTruck, dt, t, -Math.atan2(kh1 - kh0, 2.0));
        } else {
          demoTruck.speed = 0;
          window.FrontlineVehicles.updateVehicle(demoTruck, dt, t, 0);
        }
      }
    }

    // Cập nhật hoạt ảnh lệch nhịp cho tiểu đội lính
    if (window.FrontlineSoldiers) {
      for (var si = 0; si < demoSoldiers.length; si++) {
        window.FrontlineSoldiers.updateSoldier(demoSoldiers[si], dt, t);
      }
    }

    // Lửa nhấp nháy & sinh khói bay theo gió
    for (var f = 0; f < fireLights.length; f++) {
      var fl = fireLights[f];
      fl.light.intensity = 1.9 + Math.sin(t * 14 + fl.phase) * 0.5;
      fl.core.scale.set(1, 0.85 + Math.sin(t * 18 + fl.phase) * 0.25, 1);
      if (Math.random() < dt * 4.5) spawnSmokeParticle(fl);
    }

    for (var s = smokeParticles.length - 1; s >= 0; s--) {
      var p = smokeParticles[s];
      p.age += dt;
      var k = p.age / p.life;
      if (k >= 1) {
        if (demoGroup) demoGroup.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mat.dispose();
        smokeParticles.splice(s, 1);
      } else {
        p.mesh.position.y += dt * 2.6;
        p.mesh.position.x += dt * 1.4; // bay nghiêng theo gió
        var sc = 1 + k * 2.4;
        p.mesh.scale.set(sc, sc, sc);
        p.mat.opacity = (1 - k) * 0.58;
      }
    }
  }

  function enter() {
    if (!window.Engine3D || !window.FrontlineMaterials) return;
    exit();
    active = true;
    smokeParticles = [];
    fireLights = [];

    if (window.GameState && window.GameState.data) {
      window.GameState.data.mode = "battle";
      window.GameState.data.paused = true;
    }
    if (window.GameUI) {
      window.GameUI.hidePanel();
      window.GameUI.updateModeUI();
    }

    window.Engine3D.clearWorldGroup();
    window.Engine3D.configureView({
      topDown: false,
      background: 0x8ea3ad,
      groundHalf: 65,
      maxPanRadius: 48,
      baseSpanX: 78,
      baseSpanY: 50,
      minZoom: 0.55,
      zoom: 1.05,
      maxZoom: 2.8,
      shadowRange: 62,
      fogColor: 0xb7c2be,
      fogDensity: 0.0042,
      target: { x: 0, z: 0 }
    });

    var world = window.Engine3D.getWorldGroup();
    demoGroup = new THREE.Group();
    demoGroup.name = "frontline_bridge_demo_group";

    var M = window.FrontlineMaterials.get();
    buildTerrain(demoGroup, M);
    buildBridges(demoGroup, M);
    buildRuinedHouse(demoGroup, M, -19, -10, 0.15);
    buildRuinedHouse(demoGroup, M, 19, 10, -2.95);
    buildSandbagTrenches(demoGroup, M);
    buildNature(demoGroup, M);

    // Bước 2: Tiểu đội 5 lính phe Ta (xanh lá, mũ cối) & 2 lính phe Địch (rằn ri, mũ sắt)
    demoSoldiers = [];
    demoTank = null;
    demoTruck = null;
    if (window.FrontlineSoldiers) {
      var squadDefs = [
        { team: "player", role: "leader",   x: -18.5, z: -1.6, rotY: Math.PI * 0.5 },
        { team: "player", role: "rifleman", x: -16.5, z:  1.6, rotY: Math.PI * 0.48 },
        { team: "player", role: "mg",       x: -20.5, z:  2.2, rotY: Math.PI * 0.5 },
        { team: "player", role: "at",       x: -21.0, z: -2.4, rotY: Math.PI * 0.52 },
        { team: "player", role: "commando", x: -10.5, z:  0.0, rotY: Math.PI * 0.5 },
        { team: "enemy",  role: "rifleman", x:  16.5, z: -1.6, rotY: -Math.PI * 0.5 },
        { team: "enemy",  role: "mg",       x:  18.5, z:  1.8, rotY: -Math.PI * 0.5 }
      ];
      for (var sd = 0; sd < squadDefs.length; sd++) {
        var def = squadDefs[sd];
        def.y = getSurfaceHeightAt(def.x, def.z);
        var sol = window.FrontlineSoldiers.createSoldier(def);
        sol.state = "aim";
        demoGroup.add(sol.root);
        demoSoldiers.push(sol);
      }
    }

    // Bước 3: 1 Xe tăng & 1 Xe tải tiếp tế trên đường dẫn vào Cầu Giữa
    demoTank = null; demoTruck = null; vehDriving = true;
    if (window.FrontlineVehicles) {
      demoTank = window.FrontlineVehicles.createTank({ x: -24, y: getSurfaceHeightAt(-24, -1.6), z: -1.6, rotY: Math.PI * 0.5 });
      demoGroup.add(demoTank.root);
      demoTruck = window.FrontlineVehicles.createTruck({ x: -34, y: getSurfaceHeightAt(-34, 1.8), z: 1.8, rotY: Math.PI * 0.5 });
      demoGroup.add(demoTruck.root);
    }

    world.add(demoGroup);

    // Nút Thoát gọn ở góc trên-trái
    exitBtn = document.createElement("button");
    exitBtn.type = "button";
    exitBtn.className = "ctrl-btn active";
    exitBtn.textContent = "⬅ Thoát mẫu Cầu Giữa";
    exitBtn.style.cssText = "position:fixed;top:max(10px,env(safe-area-inset-top));left:max(10px,env(safe-area-inset-left));z-index:60;min-height:36px;padding:0 12px;font-size:12px;";
    exitBtn.onclick = function () {
      exit();
      if (window.GameBase && window.GameBase.enter) window.GameBase.enter();
    };
    document.body.appendChild(exitBtn);

    // Thanh thử 11 động tác lính ở đáy màn hình
    animBar = document.createElement("div");
    animBar.style.cssText = "position:fixed;bottom:max(8px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);z-index:60;display:flex;gap:4px;padding:5px 7px;background:rgba(11,18,32,0.86);border:1px solid rgba(250,204,21,0.5);border-radius:10px;max-width:calc(100vw - 16px);overflow-x:auto;";
    var actions = [
      ["focus", "🔍 Soi lính"], ["focus_veh", "🚜 Soi xe"], ["veh_drive", "▶ Chạy/Phanh"], ["tank_fire", "💥 Tăng bắn"], ["veh_burn", "🔥 Hỏng/Sửa"], ["idle", "Đứng"], ["walk", "Đi"], ["run", "Chạy"],
      ["crouch", "Khom"], ["prone", "Nằm"], ["aim", "Ngắm bắn"], ["reload", "Thay đạn"],
      ["grenade", "Lựu đạn"], ["carry", "Cõng thương binh"], ["surrender", "Đầu hàng"], ["fall", "Ngã"]
    ];
    for (var ai = 0; ai < actions.length; ai++) {
      (function (actId, actLabel) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "ctrl-btn" + (actId === "aim" ? " active" : "");
        b.style.cssText = "min-height:30px;padding:0 8px;font-size:11px;";
        b.textContent = actLabel;
        b.onclick = function (e) {
          e.stopPropagation();
          if (actId === "focus") {
            if (window.Engine3D && window.Engine3D.setCameraTarget) window.Engine3D.setCameraTarget(-17, 0);
            return;
          }
          if (actId === "focus_veh") {
            if (window.Engine3D && window.Engine3D.setCameraTarget && demoTank) window.Engine3D.setCameraTarget(demoTank.root.position.x, demoTank.root.position.z);
            return;
          }
          if (actId === "veh_drive") {
            vehDriving = !vehDriving;
            if (!vehDriving && window.FrontlineVehicles) {
              window.FrontlineVehicles.triggerBrake(demoTank);
              window.FrontlineVehicles.triggerBrake(demoTruck);
            }
            return;
          }
          if (actId === "tank_fire") {
            if (window.FrontlineVehicles && demoTank) window.FrontlineVehicles.triggerFire(demoTank);
            return;
          }
          if (actId === "veh_burn") {
            if (window.FrontlineVehicles && demoTank && demoTruck) {
              var nextDead = !demoTank.destroyed;
              window.FrontlineVehicles.setDestroyed(demoTank, nextDead);
              window.FrontlineVehicles.setDestroyed(demoTruck, nextDead);
            }
            return;
          }
          for (var i = 0; i < demoSoldiers.length; i++) demoSoldiers[i].state = actId;
          var kids = animBar.querySelectorAll("button");
          for (var k = 0; k < kids.length; k++) kids[k].classList.remove("active");
          b.classList.add("active");
        };
        animBar.appendChild(b);
      })(actions[ai][0], actions[ai][1]);
    }
    document.body.appendChild(animBar);

    if (window.GameUI) {
      window.GameUI.showToast("🌉 Mẫu Bước 1: Cầu Giữa — kéo & zoom tự do để kiểm tra");
    }
    lastTime = performance.now();
    rafId = requestAnimationFrame(animateLoop);
  }

  function exit() {
    active = false;
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    if (exitBtn && exitBtn.parentNode) exitBtn.parentNode.removeChild(exitBtn);
    exitBtn = null;
    if (animBar && animBar.parentNode) animBar.parentNode.removeChild(animBar);
    animBar = null;
    demoSoldiers = [];
    demoTank = null;
    demoTruck = null;
    if (demoGroup && demoGroup.parent) {
      demoGroup.parent.remove(demoGroup);
      if (window.Engine3D && window.Engine3D.disposeObject3D) {
        window.Engine3D.disposeObject3D(demoGroup);
      }
    }
    demoGroup = null;
    smokeParticles = [];
    fireLights = [];
    waterMesh = null;
  }

  return { enter: enter, exit: exit, isActive: function () { return active; } };
})();
