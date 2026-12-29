// Bản đồ nhỏ (Minimap) sinh trực tiếp từ dữ liệu địa hình từng map (v1.0.11):
// - Vẽ địa hình, biển, sông, cầu, đường cao tốc, thành phố/công trình, quân ta (xanh), địch (đỏ)
// - Khung camera tính đúng theo zoom & tỷ lệ màn hình hiện tại; chạm/kéo để bay camera chuẩn xác
window.BattleMinimap = (function () {
  var wrapEl = null;
  var canvas = null;
  var ctx = null;
  var bgCanvas = null;
  var halfW = 240;
  var halfH = 148;
  var isDragging = false;
  var bound = false;
  var active = false;

  function ensureDom() {
    if (bound) return;
    wrapEl = document.getElementById("battle-minimap-wrap");
    canvas = document.getElementById("battle-minimap");
    if (!canvas) return;
    ctx = canvas.getContext("2d");
    bound = true;

    function jumpFromEvent(clientX, clientY) {
      if (!active || !canvas || !window.Engine3D || !window.Engine3D.setCameraTarget) return;
      var rect = canvas.getBoundingClientRect();
      var u = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
      var v = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
      var wx = -halfW + u * (halfW * 2);
      var wz = -halfH + v * (halfH * 2);
      window.Engine3D.setCameraTarget(wx, wz);
    }

    canvas.addEventListener("pointerdown", function (e) {
      e.stopPropagation();
      isDragging = true;
      jumpFromEvent(e.clientX, e.clientY);
    });
    window.addEventListener("pointermove", function (e) {
      if (!isDragging) return;
      jumpFromEvent(e.clientX, e.clientY);
    });
    window.addEventListener("pointerup", function () {
      isDragging = false;
    });
  }

  function toPx(wx, wz, w, h) {
    return {
      x: ((wx + halfW) / (halfW * 2)) * w,
      y: ((wz + halfH) / (halfH * 2)) * h
    };
  }

  function bakeBackground(terrainMod, mapHalfW, mapHalfH) {
    halfW = mapHalfW || 240;
    halfH = mapHalfH || 148;
    bgCanvas = document.createElement("canvas");
    bgCanvas.width = 160;
    bgCanvas.height = 100;
    var bctx = bgCanvas.getContext("2d");

    if (terrainMod && terrainMod.getHeightAt) {
      var img = bctx.createImageData(160, 100);
      var data = img.data;
      for (var py = 0; py < 100; py++) {
        var wz = -halfH + (py / 99) * (halfH * 2);
        for (var px = 0; px < 160; px++) {
          var wx = -halfW + (px / 159) * (halfW * 2);
          var idx = (py * 160 + px) * 4;
          var cType = (window.BattleMap && window.BattleMap.getTerrainCellType)
            ? window.BattleMap.getTerrainCellType(wx, wz)
            : "land";
          if (cType === "bridge") {
            data[idx] = 241; data[idx + 1] = 245; data[idx + 2] = 249; data[idx + 3] = 255;
          } else {
            var h = terrainMod.getHeightAt(wx, wz);
            if (cType === "water") {
              var sh = Math.max(0, Math.min(1, (h + 7) / 7));
              data[idx] = Math.round(14 + sh * 24);
              data[idx + 1] = Math.round(58 + sh * 84);
              data[idx + 2] = Math.round(94 + sh * 62);
              data[idx + 3] = 255;
            } else if (h < 1.3) {
              data[idx] = 192; data[idx + 1] = 175; data[idx + 2] = 120; data[idx + 3] = 255;
            } else if (h < 12.5) {
              data[idx] = 68; data[idx + 1] = 102; data[idx + 2] = 52; data[idx + 3] = 255;
            } else {
              data[idx] = 128; data[idx + 1] = 122; data[idx + 2] = 112; data[idx + 3] = 255;
            }
          }
        }
      }
      bctx.putImageData(img, 0, 0);

      // Vẽ thêm đường cao tốc nếu map có dữ liệu đường
      if (terrainMod.getHighwayPoints) {
        var hPts = terrainMod.getHighwayPoints();
        if (hPts && hPts.length > 1) {
          bctx.strokeStyle = "rgba(203, 213, 225, 0.72)";
          bctx.lineWidth = 1.6;
          bctx.beginPath();
          var p0 = toPx(hPts[0].x, hPts[0].z, 160, 100);
          bctx.moveTo(p0.x, p0.y);
          for (var hi = 1; hi < hPts.length; hi++) {
            var ph = toPx(hPts[hi].x, hPts[hi].z, 160, 100);
            bctx.lineTo(ph.x, ph.y);
          }
          bctx.stroke();
        }
      }

      // Vẽ dấu thành phố / pháo đài / công trình cố định
      if (window.BattleMap && window.BattleMap.getStaticObstacles) {
        var obs = window.BattleMap.getStaticObstacles();
        bctx.fillStyle = "rgba(148, 163, 184, 0.85)";
        for (var oi = 0; oi < obs.length; oi++) {
          var op = toPx(obs[oi].x, obs[oi].z, 160, 100);
          bctx.fillRect(op.x - 1.5, op.y - 1.5, 3, 3);
        }
      }
    } else {
      bctx.fillStyle = "#3f5233";
      bctx.fillRect(0, 0, 160, 100);
    }
  }

  function show(terrainMod, mapHalfW, mapHalfH) {
    ensureDom();
    if (!wrapEl || !canvas) return;
    bakeBackground(terrainMod, mapHalfW, mapHalfH);
    active = true;
    wrapEl.classList.remove("hidden");
    update();
  }

  function hide() {
    active = false;
    isDragging = false;
    if (wrapEl) wrapEl.classList.add("hidden");
  }

  function update() {
    if (!active || !ctx || !bgCanvas) return;
    var w = canvas.width;
    var h = canvas.height;
    ctx.drawImage(bgCanvas, 0, 0, w, h);

    // Vẽ các cứ điểm chiếm được (hình vuông viền vàng, màu theo phe giữ)
    if (window.BattleObjectives && window.BattleObjectives.getAll) {
      var objs = window.BattleObjectives.getAll();
      for (var oi = 0; oi < objs.length; oi++) {
        var op = toPx(objs[oi].x, objs[oi].z, w, h);
        ctx.fillStyle = objs[oi].owner === "player" ? "#22c55e" : (objs[oi].owner === "enemy" ? "#ef4444" : "#cbd5e1");
        ctx.fillRect(op.x - 3, op.y - 3, 6, 6);
        ctx.strokeStyle = "#fef08a";
        ctx.lineWidth = 1;
        ctx.strokeRect(op.x - 3, op.y - 3, 6, 6);
      }
    }

    // Vẽ quân ta (xanh) & địch (đỏ)
    if (window.BattleUnits && window.BattleUnits.getAll) {
      var list = window.BattleUnits.getAll();
      for (var i = 0; i < list.length; i++) {
        var u = list[i];
        if (!u.alive || u.isMine) continue;
        var p = toPx(u.x, u.z, w, h);
        var rad = (u.type === "capital" || u.type === "player_hq") ? 4 : (u.type === "aircraft_carrier" ? 3.5 : (u.isBuilding ? 2.5 : 1.9));
        ctx.fillStyle = u.team === "player" ? "#4ade80" : "#f87171";
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Vẽ khung camera khớp tỷ lệ zoom & khung hình thực tế
    if (window.Engine3D && window.Engine3D.getCameraTarget) {
      var t = window.Engine3D.getCameraTarget();
      var cam = window.Engine3D.getCamera ? window.Engine3D.getCamera() : null;
      var zoom = (cam && cam.zoom) ? cam.zoom : 0.46;
      var viewWorldH = 46 / Math.max(0.15, zoom);
      var aspect = window.innerWidth / Math.max(1, window.innerHeight);
      var viewWorldW = viewWorldH * aspect;

      var boxW = Math.max(10, Math.min(w, (viewWorldW / (halfW * 2)) * w));
      var boxH = Math.max(7, Math.min(h, (viewWorldH / (halfH * 2)) * h));
      var cp = toPx(t.x, t.z, w, h);

      ctx.strokeStyle = "#fef08a";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cp.x - boxW * 0.5, cp.y - boxH * 0.5, boxW, boxH);
    }
  }

  return {
    show: show,
    hide: hide,
    update: update
  };
})();
