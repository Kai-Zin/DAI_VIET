// Bộ vật liệu PBR độ phân giải cao (Canvas 512x512) đồng bộ 100% từ bản mẫu preview (v1.0.32)
window.FrontlineMaterials = (function () {
  var cache = null;

  function makeTex(w, h, fn, rx, ry) {
    var c = document.createElement("canvas");
    c.width = w; c.height = h;
    fn(c.getContext("2d"), w, h);
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (rx || ry) tex.repeat.set(rx || 1, ry || 1);
    tex.anisotropy = 8;
    return tex;
  }

  function get() {
    if (cache) return cache;

    var roadTex = makeTex(512, 512, function (ctx, w, h) {
      var grd = ctx.createLinearGradient(0, 0, w, 0);
      grd.addColorStop(0.0, "#6b6149");
      grd.addColorStop(0.12, "#595449");
      grd.addColorStop(0.18, "#45484a");
      grd.addColorStop(0.5, "#3f4345");
      grd.addColorStop(0.82, "#45484a");
      grd.addColorStop(0.88, "#595449");
      grd.addColorStop(1.0, "#6b6149");
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, w, h);

      // Vệt bánh xe chạy dọc đường
      ctx.fillStyle = "rgba(26, 28, 30, 0.30)";
      ctx.fillRect(w * 0.28, 0, w * 0.11, h);
      ctx.fillRect(w * 0.61, 0, w * 0.11, h);

      for (var i = 0; i < 1200; i++) {
        ctx.fillStyle = i % 2 === 0 ? "rgba(115,112,102,0.16)" : "rgba(22,24,26,0.16)";
        ctx.fillRect((i * 73) % w, (i * 131) % h, 3, 3);
      }
      ctx.fillStyle = "rgba(218, 198, 134, 0.58)";
      for (var y = 18; y < h; y += 78) ctx.fillRect(w * 0.5 - 4, y, 8, 38);
    }, 1, 1);

    var dirtTex = makeTex(512, 512, function (ctx, w, h) {
      ctx.fillStyle = "#7a6b50";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "rgba(92, 78, 56, 0.45)";
      ctx.fillRect(w * 0.24, 0, w * 0.14, h);
      ctx.fillRect(w * 0.62, 0, w * 0.14, h);
      for (var i = 0; i < 1000; i++) {
        ctx.fillStyle = i % 2 === 0 ? "rgba(148,132,100,0.22)" : "rgba(62,52,38,0.22)";
        ctx.fillRect((i * 59) % w, (i * 97) % h, 5, 5);
      }
    }, 1, 1);

    var trailTex = makeTex(256, 256, function (ctx, w, h) {
      ctx.fillStyle = "#6c6148";
      ctx.fillRect(0, 0, w, h);
      for (var i = 0; i < 360; i++) {
        ctx.fillStyle = i % 2 === 0 ? "rgba(104,95,64,0.28)" : "rgba(60,50,36,0.28)";
        ctx.fillRect((i * 37) % w, (i * 61) % h, 5, 5);
      }
    }, 1, 1);

    var roofTileTex = makeTex(512, 512, function (ctx, w, h) {
      ctx.fillStyle = "#7d3d2c";
      ctx.fillRect(0, 0, w, h);
      for (var r = 0; r < 16; r++) {
        var y = r * (h / 16);
        for (var c = 0; c < 12; c++) {
          var x = c * (w / 12) + (r % 2) * 10;
          var shade = 122 + ((r * 19 + c * 31) % 24);
          ctx.fillStyle = "rgb(" + shade + "," + Math.round(shade * 0.48) + "," + Math.round(shade * 0.35) + ")";
          ctx.fillRect(x + 2, y + 2, w / 12 - 4, h / 16 - 4);
          ctx.fillStyle = "rgba(35, 18, 12, 0.38)";
          ctx.fillRect(x, y + h / 16 - 4, w / 12, 4);
        }
      }
    }, 2, 2);

    var plasterTex = makeTex(512, 512, function (ctx, w, h) {
      ctx.fillStyle = "#b5a68a";
      ctx.fillRect(0, 0, w, h);
      for (var i = 0; i < 180; i++) {
        ctx.fillStyle = i % 2 === 0 ? "rgba(95,82,62,0.14)" : "rgba(215,204,180,0.14)";
        ctx.fillRect((i * 83) % w, (i * 61) % h, 18 + (i % 34), 14 + (i % 26));
      }
      for (var p = 0; p < 8; p++) {
        ctx.fillStyle = "#825745";
        ctx.fillRect((p * 113 + 30) % (w - 40), (p * 79 + 40) % (h - 40), 26, 16);
      }
    }, 1, 1);

    var stoneTex = makeTex(512, 512, function (ctx, w, h) {
      ctx.fillStyle = "#6c6960";
      ctx.fillRect(0, 0, w, h);
      for (var r = 0; r < 12; r++) {
        for (var c = 0; c < 8; c++) {
          var v = 104 + ((r * 37 + c * 53) % 34);
          ctx.fillStyle = "rgb(" + v + "," + (v - 3) + "," + (v - 9) + ")";
          ctx.fillRect(c * 64 + (r % 2) * 28 + 3, r * 42 + 3, 58, 36);
        }
      }
    }, 2, 2);

    var steelTex = makeTex(512, 512, function (ctx, w, h) {
      ctx.fillStyle = "#485054";
      ctx.fillRect(0, 0, w, h);
      for (var i = 0; i < 140; i++) {
        ctx.fillStyle = "rgba(122, 72, 42, 0.24)";
        ctx.fillRect((i * 71) % w, (i * 47) % h, 18 + (i % 28), 10 + (i % 16));
      }
      ctx.fillStyle = "#2b3033";
      for (var y = 16; y < h; y += 32) {
        ctx.beginPath(); ctx.arc(16, y, 4, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(w - 16, y, 4, 0, Math.PI * 2); ctx.fill();
      }
    }, 2, 2);

    var woodTex = makeTex(512, 512, function (ctx, w, h) {
      ctx.fillStyle = "#765a3e";
      ctx.fillRect(0, 0, w, h);
      for (var y = 0; y < h; y += 24) {
        ctx.fillStyle = y % 48 === 0 ? "rgba(52,36,22,0.28)" : "rgba(148,118,86,0.2)";
        ctx.fillRect(0, y, w, 20);
        ctx.fillStyle = "rgba(35,24,14,0.52)";
        ctx.fillRect(0, y + 20, w, 4);
      }
    }, 2, 2);

    var sandbagTex = makeTex(256, 256, function (ctx, w, h) {
      ctx.fillStyle = "#9c8e6e";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "rgba(62, 54, 40, 0.45)";
      ctx.lineWidth = 3;
      for (var y = 0; y < h; y += 24) {
        for (var x = 0; x < w; x += 48) {
          ctx.strokeRect(x + (y % 48 === 0 ? 0 : 24), y, 44, 21);
        }
      }
    }, 2, 1);

    var waterBumpTex = makeTex(512, 512, function (ctx, w, h) {
      ctx.fillStyle = "#808080";
      ctx.fillRect(0, 0, w, h);
      for (var i = 0; i < 320; i++) {
        ctx.fillStyle = i % 2 === 0 ? "rgba(215,215,215,0.18)" : "rgba(45,45,45,0.18)";
        ctx.beginPath();
        ctx.ellipse((i * 89) % w, (i * 53) % h, 22 + (i % 24), 4, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }, 14, 10);

    cache = {
      road: new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.92, metalness: 0.02 }),
      dirtRoad: new THREE.MeshStandardMaterial({ map: dirtTex, roughness: 0.96, metalness: 0.0 }),
      trail: new THREE.MeshStandardMaterial({ map: trailTex, roughness: 0.97, metalness: 0.0 }),
      roofTile: new THREE.MeshStandardMaterial({ map: roofTileTex, roughness: 0.85 }),
      roofSlate: new THREE.MeshStandardMaterial({ color: 0x454c52, roughness: 0.86 }),
      roofTin: new THREE.MeshStandardMaterial({ map: steelTex, roughness: 0.68, metalness: 0.38 }),
      plaster: new THREE.MeshStandardMaterial({ map: plasterTex, roughness: 0.92 }),
      plasterWarm: new THREE.MeshStandardMaterial({ map: plasterTex, color: 0xe6d7bc, roughness: 0.92 }),
      plasterGrey: new THREE.MeshStandardMaterial({ map: plasterTex, color: 0xc2c4bc, roughness: 0.92 }),
      plasterOlive: new THREE.MeshStandardMaterial({ map: plasterTex, color: 0xb2b69e, roughness: 0.92 }),
      brick: new THREE.MeshStandardMaterial({ color: 0x8a5242, roughness: 0.90 }),
      stone: new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.92 }),
      stoneWall: new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.92 }),
      concrete: new THREE.MeshStandardMaterial({ map: stoneTex, color: 0xa4a29a, roughness: 0.90, metalness: 0.04 }),
      rustSteel: new THREE.MeshStandardMaterial({ map: steelTex, roughness: 0.60, metalness: 0.45 }),
      wood: new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.90 }),
      bark: new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.95 }),
      sandbag: new THREE.MeshStandardMaterial({ map: sandbagTex, roughness: 0.95 }),
      earthBerm: new THREE.MeshStandardMaterial({ color: 0x625440, roughness: 0.96 }),
      windowDark: new THREE.MeshStandardMaterial({ color: 0x1d262c, roughness: 0.35, metalness: 0.25 }),
      hay: new THREE.MeshStandardMaterial({ color: 0xc8a956, roughness: 0.96 }),
      charred: new THREE.MeshStandardMaterial({ color: 0x242220, roughness: 0.97, metalness: 0.05 }),
      rock: new THREE.MeshStandardMaterial({ map: stoneTex, color: 0x8e8c82, roughness: 0.94 }),
      // 4 tông màu lá tán rộng + thông + bụi + dừa + lau sậy giống hệt bản preview
      broadLeaves: [
        new THREE.MeshStandardMaterial({ color: 0x475e32, roughness: 0.90, flatShading: false }),
        new THREE.MeshStandardMaterial({ color: 0x556b38, roughness: 0.90, flatShading: false }),
        new THREE.MeshStandardMaterial({ color: 0x3f542d, roughness: 0.90, flatShading: false }),
        new THREE.MeshStandardMaterial({ color: 0x626b36, roughness: 0.90, flatShading: false })
      ],
      pineLeaf: new THREE.MeshStandardMaterial({ color: 0x364d2d, roughness: 0.92, flatShading: false }),
      broadLeaf: new THREE.MeshStandardMaterial({ color: 0x475e32, roughness: 0.90, flatShading: false }),
      bushLeaf: new THREE.MeshStandardMaterial({ color: 0x526436, roughness: 0.92, flatShading: false }),
      palmLeaf: new THREE.MeshStandardMaterial({ color: 0x4b6932, roughness: 0.88, side: THREE.DoubleSide }),
      reed: new THREE.MeshStandardMaterial({ color: 0x6f7344, roughness: 0.94 }),
      reedPlume: new THREE.MeshStandardMaterial({ color: 0xc9be98, roughness: 0.96 }),
      waterBumpTex: waterBumpTex,
      waterTex: waterBumpTex,
      foam: new THREE.MeshBasicMaterial({ color: 0xe6f4f5, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide }),
      shadowBlob: new THREE.MeshBasicMaterial({ color: 0x090b0c, transparent: true, opacity: 0.34, depthWrite: false })
    };
    return cache;
  }

  return { get: get };
})();