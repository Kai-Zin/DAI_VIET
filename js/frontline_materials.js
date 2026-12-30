// Bộ vật liệu PBR đơn giản + texture vẽ bằng Canvas tông màu trầm quân sự (v1.0.20)
// Dùng cho chế độ "Mặt Trận" (góc mẫu Cầu Giữa & nhân rộng toàn bản đồ)
window.FrontlineMaterials = (function () {
  var cache = null;

  function makeCanvasTex(w, h, drawFn, repeatX, repeatY) {
    var c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    var ctx = c.getContext("2d");
    drawFn(ctx, w, h);
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (repeatX || repeatY) tex.repeat.set(repeatX || 1, repeatY || 1);
    tex.anisotropy = 4;
    return tex;
  }

  function createBrickTex() {
    return makeCanvasTex(256, 256, function (ctx, w, h) {
      ctx.fillStyle = "#6e5a4d";
      ctx.fillRect(0, 0, w, h);
      var rows = 16, cols = 8;
      var rh = h / rows, cw = w / cols;
      for (var r = 0; r < rows; r++) {
        var off = (r % 2) * (cw * 0.5);
        for (var c = -1; c <= cols; c++) {
          var shade = 140 + ((r * 37 + c * 53) % 32) - 16;
          var rCol = Math.min(185, shade);
          var gCol = Math.max(70, Math.round(shade * 0.56));
          var bCol = Math.max(55, Math.round(shade * 0.44));
          ctx.fillStyle = "rgb(" + rCol + "," + gCol + "," + bCol + ")";
          ctx.fillRect(c * cw + off + 2, r * rh + 2, cw - 3, rh - 3);
        }
      }
      // Vết ám khói & rêu cũ
      for (var i = 0; i < 40; i++) {
        ctx.fillStyle = "rgba(32, 28, 25, 0.16)";
        ctx.fillRect((i * 71) % w, (i * 43) % h, 18 + (i % 24), 12 + (i % 18));
      }
    }, 2, 2);
  }

  function createConcreteTex() {
    return makeCanvasTex(256, 256, function (ctx, w, h) {
      ctx.fillStyle = "#7a7972";
      ctx.fillRect(0, 0, w, h);
      for (var i = 0; i < 320; i++) {
        var v = 98 + (i * 29) % 44;
        ctx.fillStyle = "rgba(" + v + "," + v + "," + (v - 4) + ",0.28)";
        ctx.fillRect((i * 53) % w, (i * 89) % h, 6 + (i % 14), 6 + (i % 14));
      }
      // Vết nứt nhẹ
      ctx.strokeStyle = "rgba(45,44,40,0.38)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(20, 40); ctx.lineTo(68, 72); ctx.lineTo(95, 130);
      ctx.moveTo(170, 15); ctx.lineTo(155, 85); ctx.lineTo(205, 145);
      ctx.stroke();
    }, 2, 2);
  }

  function createRustSteelTex() {
    return makeCanvasTex(256, 256, function (ctx, w, h) {
      ctx.fillStyle = "#484d50";
      ctx.fillRect(0, 0, w, h);
      for (var y = 0; y < h; y += 16) {
        ctx.fillStyle = y % 32 === 0 ? "rgba(25,28,30,0.22)" : "rgba(130,138,142,0.14)";
        ctx.fillRect(0, y, w, 6);
      }
      // Vết gỉ sét nâu trầm
      for (var i = 0; i < 70; i++) {
        ctx.fillStyle = "rgba(116, 68, 42, 0.28)";
        ctx.fillRect((i * 67) % w, (i * 41) % h, 14 + (i % 22), 8 + (i % 14));
      }
    }, 2, 2);
  }

  function createRoadTex() {
    return makeCanvasTex(256, 256, function (ctx, w, h) {
      // Lề đất 2 bên
      ctx.fillStyle = "#6c604c";
      ctx.fillRect(0, 0, w, h);
      // Mặt nhựa đường xám trầm
      ctx.fillStyle = "#434648";
      ctx.fillRect(22, 0, w - 44, h);
      // Hạt nhựa & vệt bánh xe
      ctx.fillStyle = "rgba(30,32,34,0.35)";
      ctx.fillRect(62, 0, 26, h);
      ctx.fillRect(w - 88, 0, 26, h);
      for (var i = 0; i < 180; i++) {
        ctx.fillStyle = i % 2 === 0 ? "rgba(95,98,100,0.22)" : "rgba(28,30,32,0.22)";
        ctx.fillRect(24 + (i * 37) % (w - 48), (i * 59) % h, 4, 4);
      }
      // Vạch kẻ tim đường mờ cũ
      ctx.fillStyle = "rgba(218, 198, 128, 0.72)";
      for (var y = 10; y < h; y += 44) {
        ctx.fillRect(w * 0.5 - 3, y, 6, 22);
      }
      // Ổ gà
      ctx.fillStyle = "#2d2a26";
      ctx.beginPath(); ctx.ellipse(90, 95, 11, 7, 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(172, 198, 9, 6, -0.2, 0, Math.PI * 2); ctx.fill();
    }, 1, 6);
  }

  function createWoodTex() {
    return makeCanvasTex(256, 256, function (ctx, w, h) {
      ctx.fillStyle = "#6a533c";
      ctx.fillRect(0, 0, w, h);
      for (var y = 0; y < h; y += 18) {
        ctx.fillStyle = (y % 36 === 0) ? "rgba(48,34,22,0.3)" : "rgba(130,104,76,0.2)";
        ctx.fillRect(0, y, w, 15);
        ctx.fillStyle = "rgba(35,24,16,0.5)";
        ctx.fillRect(0, y + 15, w, 3);
      }
    }, 2, 2);
  }

  function createSandbagTex() {
    return makeCanvasTex(128, 128, function (ctx, w, h) {
      ctx.fillStyle = "#9b8c6e";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "rgba(74, 64, 48, 0.45)";
      ctx.lineWidth = 2;
      for (var y = 0; y < h; y += 16) {
        for (var x = 0; x < w; x += 32) {
          ctx.strokeRect(x + (y % 32 === 0 ? 0 : 16), y, 30, 14);
        }
      }
    }, 2, 1);
  }

  function createWaterTex() {
    return makeCanvasTex(256, 256, function (ctx, w, h) {
      ctx.fillStyle = "#205468";
      ctx.fillRect(0, 0, w, h);
      for (var i = 0; i < 160; i++) {
        var wx = (i * 47) % w;
        var wy = (i * 31) % h;
        ctx.fillStyle = i % 2 === 0 ? "rgba(165, 212, 224, 0.16)" : "rgba(12, 36, 48, 0.22)";
        ctx.fillRect(wx, wy, 18 + (i % 26), 2.5);
      }
    }, 8, 8);
  }

  function get() {
    if (cache) return cache;
    var waterTex = createWaterTex();
    cache = {
      brick: new THREE.MeshStandardMaterial({ map: createBrickTex(), roughness: 0.9, metalness: 0.04 }),
      concrete: new THREE.MeshStandardMaterial({ map: createConcreteTex(), roughness: 0.88, metalness: 0.05 }),
      rustSteel: new THREE.MeshStandardMaterial({ map: createRustSteelTex(), roughness: 0.62, metalness: 0.45 }),
      road: new THREE.MeshStandardMaterial({ map: createRoadTex(), roughness: 0.92, metalness: 0.02 }),
      wood: new THREE.MeshStandardMaterial({ map: createWoodTex(), roughness: 0.92, metalness: 0.02 }),
      sandbag: new THREE.MeshStandardMaterial({ map: createSandbagTex(), roughness: 0.95, metalness: 0.0 }),
      charred: new THREE.MeshStandardMaterial({ color: 0x262422, roughness: 0.96, metalness: 0.05 }),
      rock: new THREE.MeshStandardMaterial({ color: 0x6c6a64, roughness: 0.92, metalness: 0.04 }),
      pineLeaf: new THREE.MeshStandardMaterial({ color: 0x354d2b, roughness: 0.9 }),
      broadLeaf: new THREE.MeshStandardMaterial({ color: 0x4b6333, roughness: 0.88 }),
      bushLeaf: new THREE.MeshStandardMaterial({ color: 0x576a38, roughness: 0.92 }),
      reed: new THREE.MeshStandardMaterial({ color: 0x7c7a48, roughness: 0.94 }),
      waterTex: waterTex,
      water: new THREE.MeshStandardMaterial({
        map: waterTex,
        color: 0x2f748c,
        transparent: true,
        opacity: 0.82,
        roughness: 0.24,
        metalness: 0.18
      }),
      foam: new THREE.MeshBasicMaterial({ color: 0xdceef2, transparent: true, opacity: 0.42, depthWrite: false }),
      shadowBlob: new THREE.MeshBasicMaterial({ color: 0x090b0c, transparent: true, opacity: 0.34, depthWrite: false })
    };
    return cache;
  }

  return { get: get };
})();
