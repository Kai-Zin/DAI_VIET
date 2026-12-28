// Tạo các texture bằng Canvas 2D (không cần tải ảnh ngoài, màu trầm thực tế như ảnh mẫu)
window.GameTextures = (function () {
  var cache = {};

  function makeCanvas(w, h) {
    var c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }

  function toTexture(canvas, repeatX, repeatY) {
    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (repeatX && repeatY) {
      tex.repeat.set(repeatX, repeatY);
    }
    tex.anisotropy = 4;
    return tex;
  }

  // Tạo nhiễu hạt nhẹ để bề mặt trông tự nhiên, không bị nhựa
  function addNoise(ctx, w, h, alpha, step) {
    var s = step || 4;
    for (var y = 0; y < h; y += s) {
      for (var x = 0; x < w; x += s) {
        var v = Math.random() > 0.5 ? 255 : 0;
        ctx.fillStyle = "rgba(" + v + "," + v + "," + v + "," + (Math.random() * alpha) + ")";
        ctx.fillRect(x, y, s, s);
      }
    }
  }

  // 1. Cỏ & đất nền màu xanh ô-liu trầm
  function getGrass(repeatX, repeatY) {
    var key = "grass_" + (repeatX || 1) + "_" + (repeatY || 1);
    if (cache[key]) return cache[key];

    var c = makeCanvas(256, 256);
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#5f6e44";
    ctx.fillRect(0, 0, 256, 256);

    // Mảng cỏ đậm / đất nhạt loang nhẹ
    for (var i = 0; i < 90; i++) {
      var x = Math.random() * 256;
      var y = Math.random() * 256;
      var r = 10 + Math.random() * 28;
      ctx.fillStyle = i % 3 === 0 ? "rgba(116,108,76,0.16)" : "rgba(70,86,46,0.18)";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    addNoise(ctx, 256, 256, 0.06, 4);
    cache[key] = toTexture(c, repeatX || 12, repeatY || 12);
    return cache[key];
  }

  // 2. Đường nhựa rộng 2 làn tách rõ bằng vạch đôi ở giữa và lề trắng mờ
  function getRoad(repeatLength) {
    var key = "road_" + (repeatLength || 1);
    if (cache[key]) return cache[key];

    var c = makeCanvas(128, 256);
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#565a5c";
    ctx.fillRect(0, 0, 128, 256);
    addNoise(ctx, 128, 256, 0.08, 3);

    // Vỉa hè bê tông sáng hai bên
    ctx.fillStyle = "#8f8d84";
    ctx.fillRect(0, 0, 8, 256);
    ctx.fillRect(120, 0, 8, 256);

    // Vạch kẻ biên trắng hai mép làn
    ctx.fillStyle = "rgba(235, 232, 220, 0.65)";
    ctx.fillRect(11, 0, 3, 256);
    ctx.fillRect(114, 0, 3, 256);

    // Vạch đôi màu vàng tách rõ 2 làn ngược chiều ở tim đường
    ctx.fillStyle = "rgba(238, 198, 72, 0.9)";
    ctx.fillRect(59, 0, 3, 256);
    ctx.fillRect(66, 0, 3, 256);

    // Vạch dẫn hướng đứt mờ giữa mỗi làn
    ctx.fillStyle = "rgba(240, 238, 228, 0.22)";
    for (var y = 16; y < 256; y += 64) {
      ctx.fillRect(35, y, 2, 22);
      ctx.fillRect(91, y, 2, 22);
    }

    cache[key] = toTexture(c, 1, repeatLength || 10);
    return cache[key];
  }

  // 3. Mặt sân bê tông lát ô (dùng cho sân duyệt binh, bãi đỗ)
  function getConcrete(repeatX, repeatY) {
    var key = "concrete_" + (repeatX || 1) + "_" + (repeatY || 1);
    if (cache[key]) return cache[key];

    var c = makeCanvas(256, 256);
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#a3a196";
    ctx.fillRect(0, 0, 256, 256);
    addNoise(ctx, 256, 256, 0.06, 4);

    ctx.strokeStyle = "rgba(75, 75, 70, 0.28)";
    ctx.lineWidth = 2;
    for (var i = 0; i <= 256; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }

    cache[key] = toTexture(c, repeatX || 4, repeatY || 4);
    return cache[key];
  }

  // 4. Mặt tiền Sở chỉ huy / nhà nhiều tầng (tường kem xám + hàng cửa sổ)
  function getBuildingFacade(cols, rows, wallColor) {
    var key = "facade_" + cols + "_" + rows + "_" + (wallColor || "hq");
    if (cache[key]) return cache[key];

    var c = makeCanvas(256, 256);
    var ctx = c.getContext("2d");
    ctx.fillStyle = wallColor || "#cfc9b8";
    ctx.fillRect(0, 0, 256, 256);
    addNoise(ctx, 256, 256, 0.04, 4);

    var cellW = 256 / cols;
    var cellH = 256 / rows;

    for (var r = 0; r < rows; r++) {
      // Đường phào chỉ phân tầng
      ctx.fillStyle = "#a8a290";
      ctx.fillRect(0, r * cellH, 256, 4);

      for (var col = 0; col < cols; col++) {
        var wx = col * cellW + cellW * 0.22;
        var wy = r * cellH + cellH * 0.24;
        var ww = cellW * 0.56;
        var wh = cellH * 0.54;

        // Khung cửa sổ
        ctx.fillStyle = "#6e6b60";
        ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);

        // Kính tối trầm
        ctx.fillStyle = "#2b383d";
        ctx.fillRect(wx, wy, ww, wh);

        // Phản chiếu nhẹ & đố cửa
        ctx.fillStyle = "rgba(180, 200, 205, 0.16)";
        ctx.fillRect(wx + 2, wy + 2, ww * 0.45, wh * 0.45);
        ctx.fillStyle = "#8e8a7d";
        ctx.fillRect(wx + ww / 2 - 1, wy, 2, wh);
        ctx.fillRect(wx, wy + wh / 2 - 1, ww, 2);
      }
    }

    cache[key] = toTexture(c, 1, 1);
    return cache[key];
  }

  // 5. Mái ngói đỏ trầm (dùng cho 5 nhà doanh trại)
  function getRedRoof() {
    if (cache.redRoof) return cache.redRoof;

    var c = makeCanvas(128, 128);
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#9e4937";
    ctx.fillRect(0, 0, 128, 128);

    ctx.strokeStyle = "rgba(65, 22, 16, 0.35)";
    ctx.lineWidth = 2;
    for (var y = 0; y < 128; y += 12) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(128, y);
      ctx.stroke();
    }
    addNoise(ctx, 128, 128, 0.07, 3);

    cache.redRoof = toTexture(c, 3, 2);
    return cache.redRoof;
  }

  // 6. Mái tôn sóng xám / xanh rêu (dùng cho nhà xe, kho, nhà vòm)
  function getMetalRoof(tint) {
    var key = "metal_" + (tint || "grey");
    if (cache[key]) return cache[key];

    var c = makeCanvas(128, 128);
    var ctx = c.getContext("2d");
    ctx.fillStyle = tint || "#7f8786";
    ctx.fillRect(0, 0, 128, 128);

    for (var x = 0; x < 128; x += 8) {
      ctx.fillStyle = "rgba(0,0,0,0.14)";
      ctx.fillRect(x, 0, 3, 128);
      ctx.fillStyle = "rgba(255,255,255,0.1)";
      ctx.fillRect(x + 3, 0, 2, 128);
    }
    addNoise(ctx, 128, 128, 0.05, 3);

    cache[key] = toTexture(c, 3, 2);
    return cache[key];
  }

  // 7. Cờ Việt Nam đỏ sao vàng sắc nét
  function getVietnamFlag() {
    if (cache.vnFlag) return cache.vnFlag;

    var c = makeCanvas(192, 128);
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#c81d25";
    ctx.fillRect(0, 0, 192, 128);

    // Vẽ ngôi sao 5 cánh màu vàng ở giữa
    var cx = 96, cy = 64, spikes = 5, outerR = 34, innerR = 13;
    ctx.fillStyle = "#f4d03f";
    ctx.beginPath();
    for (var i = 0; i < spikes * 2; i++) {
      var r = i % 2 === 0 ? outerR : innerR;
      var angle = (i * Math.PI) / spikes - Math.PI / 2;
      var x = cx + Math.cos(angle) * r;
      var y = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();

    cache.vnFlag = toTexture(c, 1, 1);
    return cache.vnFlag;
  }

  return {
    getGrass: getGrass,
    getRoad: getRoad,
    getConcrete: getConcrete,
    getBuildingFacade: getBuildingFacade,
    getRedRoof: getRedRoof,
    getMetalRoof: getMetalRoof,
    getVietnamFlag: getVietnamFlag
  };
})();