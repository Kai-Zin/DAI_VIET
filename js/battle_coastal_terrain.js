// Địa hình chiến trường Ven Biển quy mô 4x (480 x 296) - File 1/14
// - Lưới độ cao liên tục từ noise nhiều lớp (fBm), tắt flatShading, pháp tuyến mượt
// - Chuyển màu mượt: cát ướt -> cát vàng -> cỏ -> rừng -> đá núi -> đỉnh sáng
// - Biển ~40% bên trái, bờ biển cong spline có vịnh, 3 bãi đổ bộ & 2 mũi đá cao đặt pháo đài
// - Sông cong từ góc trên phải đổ ra biển với 5 cầu bắc qua; núi viền bên phải
window.BattleCoastalTerrain = (function () {
  var MAP_WIDTH = 480;
  var MAP_HEIGHT = 296;
  var HALF_W = MAP_WIDTH * 0.5;   // 240
  var HALF_H = MAP_HEIGHT * 0.5;  // 148
  var WATER_LEVEL = 0.0;

  var terrainGroup = null;
  var waterMesh = null;
  var foamMeshes = [];
  var waterTex = null;

  // 3 bãi đổ bộ trên bờ biển phía Tây (Bắc, Giữa-Nam, Nam)
  var BEACHES = [
    { id: "beach_north", name: "Bãi Đổ Bộ Bắc",  x: -48, z: -76, seaX: -72, seaZ: -76, radius: 22 },
    { id: "beach_mid",   name: "Bãi Đổ Bộ Giữa", x: -42, z: 28,  seaX: -68, seaZ: 28,  radius: 22 },
    { id: "beach_south", name: "Bãi Đổ Bộ Nam",  x: -54, z: 96,  seaX: -78, seaZ: 96,  radius: 24 }
  ];

  // 2 mũi đá cao đặt pháo đài ven biển (trên & dưới)
  var HEADLANDS = [
    { id: "fort_north", x: -58, z: -116, radius: 24, height: 15.5 },
    { id: "fort_south", x: -72, z: 124,  radius: 26, height: 16.5 }
  ];

  // Đường cong sông từ góc trên phải đổ ra biển (giữa bờ)
  var RIVER_CTRL = [
    { x: 225, z: -148, w: 12 },
    { x: 175, z: -102, w: 14 },
    { x: 120, z: -62,  w: 16 },
    { x: 64,  z: -30,  w: 18 },
    { x: 12,  z: -8,   w: 20 },
    { x: -32, z: 2,    w: 23 },
    { x: -72, z: 8,    w: 28 }
  ];

  // Đường cao tốc cong từ trên xuống dưới (phía Đông bờ biển)
  var HIGHWAY_CTRL = [
    { x: 96,  z: -146 },
    { x: 84,  z: -94  },
    { x: 62,  z: -42  },
    { x: 76,  z: 10   },
    { x: 92,  z: 66   },
    { x: 66,  z: 118  },
    { x: 42,  z: 146  }
  ];

  // 5 cây cầu bắc qua sông (tọa độ nằm chính xác trên trục sông)
  var BRIDGES = [
    { id: "bridge_1", x: -16, z: -2,   angle: 0.22,  width: 11.5, length: 28 },
    { id: "bridge_2", x: 34,  z: -18,  angle: 0.42,  width: 11.5, length: 26 },
    { id: "bridge_3", x: 74,  z: -36,  angle: 0.48,  width: 13.0, length: 25 }, // Cầu cao tốc
    { id: "bridge_4", x: 128, z: -68,  angle: 0.56,  width: 11.0, length: 23 },
    { id: "bridge_5", x: 178, z: -106, angle: 0.68,  width: 10.5, length: 21 }
  ];

  // Lấy mẫu đường cong Catmull-Rom thành mảng điểm mịn
  function sampleSpline(ctrlPts, segmentsPerSpan) {
    var out = [];
    var n = ctrlPts.length;
    var steps = segmentsPerSpan || 12;
    for (var i = 0; i < n - 1; i++) {
      var p0 = ctrlPts[Math.max(0, i - 1)];
      var p1 = ctrlPts[i];
      var p2 = ctrlPts[i + 1];
      var p3 = ctrlPts[Math.min(n - 1, i + 2)];
      for (var s = 0; s < steps; s++) {
        var t = s / steps;
        var t2 = t * t;
        var t3 = t2 * t;
        var x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
        var z = 0.5 * ((2 * p1.z) + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3);
        var w = (p1.w || 14) + ((p2.w || 14) - (p1.w || 14)) * t;
        out.push({ x: x, z: z, w: w });
      }
    }
    var last = ctrlPts[n - 1];
    out.push({ x: last.x, z: last.z, w: last.w || 14 });
    return out;
  }

  var riverSamples = sampleSpline(RIVER_CTRL, 14);
  var highwaySamples = sampleSpline(HIGHWAY_CTRL, 14);

  // Hàm hash & Value Noise 2D mượt (không cần thư viện ngoài)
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

  // Đường bờ biển uốn lượn tự nhiên theo z (biển bên trái x < coastX, đất bên phải x > coastX)
  function getCoastX(z) {
    var base = -52;
    // Tạo vịnh lớn ở giữa-bắc và vịnh nam + 2 mũi đá nhô ra ở trên và dưới
    var bayWave = Math.sin(z * 0.028) * 16 + Math.cos(z * 0.052 + 0.6) * 9;
    var northHeadland = -22 * Math.exp(-Math.pow((z + 116) / 24, 2));
    var southHeadland = -26 * Math.exp(-Math.pow((z - 124) / 26, 2));
    var portBay = 14 * Math.exp(-Math.pow((z - 2) / 30, 2));
    var micro = fbm(z * 0.035, 4.2, 2) * 5.5;
    return base + bayWave + northHeadland + southHeadland + portBay + micro;
  }

  // Khoảng cách từ (x, z) đến trục sông gần nhất
  function getRiverInfo(x, z) {
    var bestD2 = 1e9;
    var bestW = 14;
    for (var i = 0; i < riverSamples.length; i++) {
      var p = riverSamples[i];
      var dx = x - p.x;
      var dz = z - p.z;
      var d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestW = p.w;
      }
    }
    return { dist: Math.sqrt(bestD2), halfWidth: bestW * 0.5 };
  }

  // Kiểm tra điểm (x, z) có nằm trên 1 trong 5 cây cầu không
  function isBridge(x, z) {
    for (var i = 0; i < BRIDGES.length; i++) {
      var b = BRIDGES[i];
      var dx = x - b.x;
      var dz = z - b.z;
      var ca = Math.cos(-b.angle);
      var sa = Math.sin(-b.angle);
      var lx = dx * ca - dz * sa;
      var lz = dx * sa + dz * ca;
      if (Math.abs(lx) <= b.width * 0.58 && Math.abs(lz) <= b.length * 0.58) {
        return true;
      }
    }
    return false;
  }

  // Tính độ cao địa hình liên tục tại mọi điểm (x, z)
  function getHeightAt(x, z) {
    var coastX = getCoastX(z);
    var inland = x - coastX; // < 0 là biển, > 0 là đất liền

    // 1. Nền dốc từ đáy biển lên đất liền
    var h;
    if (inland < 0) {
      h = Math.max(-9.5, inland * 0.16);
    } else {
      h = Math.min(4.2, inland * 0.14) + smoothstep(20, 180, inland) * 3.8;
    }

    // 2. Độ gợn tự nhiên nhiều lớp (đồng bằng & đồi thấp)
    var n1 = fbm(x * 0.012, z * 0.012, 4);
    var n2 = fbm(x * 0.032 + 17.3, z * 0.032 - 9.1, 3);
    if (inland > 4) {
      var landMask = smoothstep(4, 24, inland);
      h += (n1 * 4.5 + n2 * 1.4) * landMask;
    }

    // 3. Làm phẳng nhẹ 3 bãi đổ bộ để tàu cập bờ & quân đi mượt
    for (var b = 0; b < BEACHES.length; b++) {
      var bc = BEACHES[b];
      var bd = Math.hypot(x - bc.x, z - bc.z);
      if (bd < bc.radius * 1.5) {
        var bf = 1 - smoothstep(bc.radius * 0.4, bc.radius * 1.5, bd);
        var targetBeachH = inland > 0 ? Math.min(1.6, inland * 0.09) : h;
        h = h * (1 - bf * 0.72) + targetBeachH * (bf * 0.72);
      }
    }

    // 4. 2 mũi đá cao đặt pháo đài ở trên & dưới bờ biển
    for (var hl = 0; hl < HEADLANDS.length; hl++) {
      var hd = HEADLANDS[hl];
      var distH = Math.hypot(x - hd.x, z - hd.z);
      if (distH < hd.radius * 1.65) {
        var hf = 1 - smoothstep(hd.radius * 0.32, hd.radius * 1.65, distH);
        var ridgeNoise = (fbm(x * 0.05, z * 0.05, 2) * 0.18 + 1.0);
        h += hd.height * hf * hf * ridgeNoise;
      }
    }

    // 5. Dãy đồi núi viền bên phải (x > 165) & góc trên/dưới phải
    if (x > 152) {
      var mMask = smoothstep(152, 232, x);
      var ridge = Math.abs(fbm(x * 0.022 + 3.1, z * 0.022 + 8.4, 4));
      h += mMask * (11.0 + ridge * 24.0);
    }
    // Thêm 2 cụm đồi chiến thuật ở cánh Đông-Nam và Đông-Bắc
    var hillSE = 1 - smoothstep(12, 48, Math.hypot(x - 148, z - 102));
    var hillNE = 1 - smoothstep(14, 52, Math.hypot(x - 196, z + 30));
    h += hillSE * 11.5 + hillNE * 12.0;

    // 6. San phẳng khu Thủ đô (góc trên phải), 2 sân bay và thị trấn cảng
    var flatZones = [
      { x: 158, z: -102, r: 26, targetH: 4.5 }, // Thủ đô địch
      { x: 46,  z: -88,  r: 22, targetH: 3.2 }, // Sân bay Bắc
      { x: 112, z: 32,   r: 22, targetH: 3.6 }, // Sân bay Nam
      { x: -16, z: -16,  r: 20, targetH: 2.2 }, // Thị trấn cảng
      { x: 18,  z: 105,  r: 46, targetH: 2.8 }, // Vùng đặt Bộ (Tấn công) bằng phẳng
      { x: 125, z: -85,  r: 52, targetH: 3.8 }  // Vùng đặt Bộ (Phòng thủ) bằng phẳng
    ];
    for (var fz = 0; fz < flatZones.length; fz++) {
      var zf = flatZones[fz];
      var fd = Math.hypot(x - zf.x, z - zf.z);
      if (fd < zf.r * 1.55) {
        var ff = 1 - smoothstep(zf.r * 0.55, zf.r * 1.55, fd);
        h = h * (1 - ff) + zf.targetH * ff;
      }
    }

    // 7. Đào lòng sông uốn lượn mượt mà
    var riv = getRiverInfo(x, z);
    if (riv.dist < riv.halfWidth * 2.1) {
      var rf = 1 - smoothstep(riv.halfWidth * 0.55, riv.halfWidth * 2.1, riv.dist);
      var riverBed = -3.4;
      h = h * (1 - rf) + riverBed * rf;
    }

    return h;
  }

  function isOcean(x, z) {
    return x < getCoastX(z) - 1.5;
  }

  function isWater(x, z) {
    if (isBridge(x, z)) return false;
    return getHeightAt(x, z) < WATER_LEVEL + 0.08;
  }

  function isHighMountain(x, z) {
    if (isBridge(x, z)) return false;
    var h = getHeightAt(x, z);
    if (h > 13.8) return true;
    // Kiểm tra độ dốc quá gắt
    var hx = getHeightAt(x + 2.0, z);
    var hz = getHeightAt(x, z + 2.0);
    var slope = Math.hypot(hx - h, hz - h) / 2.0;
    return slope > 0.72 && h > 7.5;
  }

  // Tính màu đỉnh chuyển mượt theo độ cao, khoảng cách bờ biển & noise
  function computeVertexColor(x, z, h, targetColor) {
    var n = fbm(x * 0.045, z * 0.045, 2) * 0.5 + 0.5;
    if (h < -0.6) {
      // Đáy biển / đáy sông tối dần theo độ sâu
      var depthT = smoothstep(-0.6, -8.5, h);
      targetColor.setRGB(
        0.10 * (1 - depthT) + 0.03 * depthT,
        0.26 * (1 - depthT) + 0.11 * depthT,
        0.30 * (1 - depthT) + 0.18 * depthT
      );
      return;
    }
    if (h < 1.25) {
      // Cát ướt -> cát vàng nhạt tự nhiên, không chói
      var sandT = smoothstep(-0.6, 1.25, h);
      targetColor.setRGB(
        0.54 + sandT * 0.16,
        0.49 + sandT * 0.14,
        0.35 + sandT * 0.10
      );
      return;
    }
    if (h < 7.2) {
      // Cát chuyển dần sang cỏ xanh đậm tự nhiên & mảng rừng sẫm
      var gT = smoothstep(1.25, 3.2, h);
      var forestMix = smoothstep(0.45, 0.78, n);
      var r = (0.70 * (1 - gT) + 0.25 * gT) * (1 - forestMix * 0.24);
      var g = (0.63 * (1 - gT) + 0.37 * gT) * (1 - forestMix * 0.20);
      var b = (0.45 * (1 - gT) + 0.19 * gT) * (1 - forestMix * 0.16);
      targetColor.setRGB(r, g, b);
      return;
    }
    if (h < 15.5) {
      // Cỏ đồi chuyển sang đá xám nâu sườn núi
      var rockT = smoothstep(7.2, 15.5, h);
      targetColor.setRGB(
        0.24 * (1 - rockT) + 0.39 * rockT,
        0.35 * (1 - rockT) + 0.36 * rockT,
        0.19 * (1 - rockT) + 0.32 * rockT
      );
      return;
    }
    // Đỉnh núi đá xám nâu chỉ hơi sáng nhẹ, không trắng xóa
    var peakT = smoothstep(15.5, 28.0, h);
    targetColor.setRGB(
      0.39 + peakT * 0.14,
      0.36 + peakT * 0.14,
      0.32 + peakT * 0.13
    );
  }

  function createWaterTexture() {
    if (waterTex) return waterTex;
    var c = document.createElement("canvas");
    c.width = 512;
    c.height = 512;
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#16506e";
    ctx.fillRect(0, 0, 512, 512);
    for (var i = 0; i < 240; i++) {
      var x = (i * 73) % 512;
      var y = (i * 41) % 512;
      var w = 22 + (i % 42);
      ctx.fillStyle = i % 2 === 0 ? "rgba(130, 210, 232, 0.16)" : "rgba(8, 34, 52, 0.22)";
      ctx.fillRect(x, y, w, 2.5);
    }
    waterTex = new THREE.CanvasTexture(c);
    waterTex.wrapS = THREE.RepeatWrapping;
    waterTex.wrapT = THREE.RepeatWrapping;
    waterTex.repeat.set(24, 16);
    return waterTex;
  }

  function build(parentGroup) {
    terrainGroup = new THREE.Group();
    terrainGroup.name = "coastal_terrain_4x";
    foamMeshes = [];

    // 1. Lưới địa hình liên tục mở rộng tràn viền cực rộng (1400 x 1060) không bao giờ hở mép
    var segX = 220;
    var segZ = 150;
    var geo = new THREE.PlaneGeometry(MAP_WIDTH + 1400, MAP_HEIGHT + 1100, segX, segZ);
    geo.rotateX(-Math.PI / 2);

    var posAttr = geo.attributes.position;
    var colors = new Float32Array(posAttr.count * 3);
    var tmpCol = new THREE.Color();

    for (var i = 0; i < posAttr.count; i++) {
      var vx = posAttr.getX(i);
      var vz = posAttr.getZ(i);
      var vh = getHeightAt(vx, vz);
      posAttr.setY(i, vh);
      computeVertexColor(vx, vz, vh, tmpCol);
      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals(); // Pháp tuyến mượt

    var terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.04,
      flatShading: false
    });
    var terrainMesh = new THREE.Mesh(geo, terrainMat);
    terrainMesh.receiveShadow = true;
    terrainMesh.castShadow = true;
    terrainGroup.add(terrainMesh);

    // 2. Mặt biển nền vô tận phủ kín 4 góc màn hình
    var outerOcean = new THREE.Mesh(
      new THREE.PlaneGeometry(4800, 3600),
      new THREE.MeshStandardMaterial({ color: 0x134a72, roughness: 0.35, metalness: 0.1 })
    );
    outerOcean.rotation.x = -Math.PI / 2;
    outerOcean.position.y = WATER_LEVEL - 0.15;
    terrainGroup.add(outerOcean);

    // Mặt nước biển & sông chi tiết phủ rộng 1500 x 1150 chuyển màu xanh đậm ngoài khơi -> xanh ngọc ven bờ
    var wSegX = 120;
    var wSegZ = 84;
    var wGeo = new THREE.PlaneGeometry(MAP_WIDTH + 1500, MAP_HEIGHT + 1200, wSegX, wSegZ);
    wGeo.rotateX(-Math.PI / 2);
    var wPos = wGeo.attributes.position;
    var wColors = new Float32Array(wPos.count * 3);

    for (var w = 0; w < wPos.count; w++) {
      var wx = wPos.getX(w);
      var wz = wPos.getZ(w);
      var groundH = getHeightAt(wx, wz);
      // Càng gần bờ (groundH gần 0) càng chuyển xanh ngọc sáng; càng xa bờ càng xanh đậm
      var shallowT = smoothstep(-7.5, -0.2, groundH);
      wColors[w * 3]     = 0.08 * (1 - shallowT) + 0.18 * shallowT;
      wColors[w * 3 + 1] = 0.30 * (1 - shallowT) + 0.66 * shallowT;
      wColors[w * 3 + 2] = 0.48 * (1 - shallowT) + 0.70 * shallowT;
    }
    wGeo.setAttribute("color", new THREE.BufferAttribute(wColors, 3));

    var wMat = new THREE.MeshStandardMaterial({
      map: createWaterTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.86,
      roughness: 0.28,
      metalness: 0.12
    });
    waterMesh = new THREE.Mesh(wGeo, wMat);
    waterMesh.position.y = WATER_LEVEL;
    waterMesh.receiveShadow = true;
    terrainGroup.add(waterMesh);

    // 3. Dải bọt sóng trắng uốn lượn dọc bờ biển
    var foamPts = [];
    for (var fz = -HALF_H - 10; fz <= HALF_H + 10; fz += 4) {
      foamPts.push(new THREE.Vector3(getCoastX(fz) - 1.2, WATER_LEVEL + 0.12, fz));
    }
    var foamCurve = new THREE.CatmullRomCurve3(foamPts);
    var foamGeo = new THREE.TubeGeometry(foamCurve, 140, 1.35, 5, false);
    foamGeo.scale(1, 0.12, 1);
    var foamMat = new THREE.MeshBasicMaterial({
      color: 0xe6f7ff,
      transparent: true,
      opacity: 0.58,
      depthWrite: false
    });
    var foamMesh = new THREE.Mesh(foamGeo, foamMat);
    terrainGroup.add(foamMesh);
    foamMeshes.push({ mesh: foamMesh, mat: foamMat, baseX: 0 });

    if (parentGroup) parentGroup.add(terrainGroup);
    return terrainGroup;
  }

  function update(elapsedSec) {
    if (waterTex) {
      waterTex.offset.x = (elapsedSec * 0.014) % 1;
      waterTex.offset.y = (elapsedSec * 0.009) % 1;
    }
    if (waterMesh) {
      waterMesh.position.y = WATER_LEVEL + Math.sin(elapsedSec * 1.6) * 0.06;
    }
    for (var i = 0; i < foamMeshes.length; i++) {
      var f = foamMeshes[i];
      f.mesh.position.x = f.baseX + Math.sin(elapsedSec * 2.1 + i) * 0.9;
      f.mat.opacity = 0.42 + Math.sin(elapsedSec * 2.4 + i) * 0.18;
    }
  }

  return {
    MAP_WIDTH: MAP_WIDTH,
    MAP_HEIGHT: MAP_HEIGHT,
    HALF_W: HALF_W,
    HALF_H: HALF_H,
    WATER_LEVEL: WATER_LEVEL,
    getHeightAt: getHeightAt,
    getCoastX: getCoastX,
    getRiverInfo: getRiverInfo,
    isOcean: isOcean,
    isWater: isWater,
    isBridge: isBridge,
    isHighMountain: isHighMountain,
    getBeaches: function () { return BEACHES; },
    getHeadlands: function () { return HEADLANDS; },
    getBridges: function () { return BRIDGES; },
    getRiverPoints: function () { return riverSamples; },
    getHighwayPoints: function () { return highwaySamples; },
    build: build,
    update: update
  };
})();
