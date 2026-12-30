// Bản đồ Mặt Trận mở rộng 660m x 480m (v1.0.26)
// - Giữ nguyên kích thước lính, xe, nhà; mở rộng không gian gấp 3x mỗi chiều (9x diện tích)
// - Phân chia 24 ô (6x4), tự động chỉ vẽ các ô nằm trong tầm nhìn camera (Chunk Culling)
// - Kéo & thu phóng từ toàn cảnh (0.24x) đến sát lính (3.0x), kèm Bản đồ nhỏ chạm/kéo để bay
// - Bộ binh đi xa bằng xe tải tiếp tế (lên xe tại Sở chỉ huy -> chạy qua đường tiếp tế -> xuống xe gần Cầu Giữa)
// - Bộ giải va chạm cứng tuyệt đối & hiển thị số FPS trực tiếp trong chế độ thử
window.FrontlineFullMap = (function () {
  var active = false;
  var mapGroup = null;
  var chunkSys = null;
  var hudTop = null;
  var hudBottom = null;
  var minimapWrap = null;
  var minimapCanvas = null;
  var minimapCtx = null;
  var minimapBg = null;
  var minimapDragging = false;
  var debugGroup = null;
  var showCollisionDebug = false;

  var groundVehicles = [];
  var soldiers = [];
  var howitzers = [];
  var aircrafts = [];
  var warships = [];
  var destructibleHouses = [];
  var fireLights = [];
  var waterMesh = null;
  var rafId = null;
  var lastTime = 0;
  var matchSec = 0;

  // Bộ đếm FPS
  var fpsFrames = 0;
  var fpsAccum = 0;
  var currentFps = 60;
  var visibleChunkCount = 0;

  function D() { return window.FrontlineMapData; }
  function Z() { return window.FrontlineMapZones; }

  // ===================== CHUNK CULLING: CHỈ VẼ CÁC Ô ĐANG NHÌN =====================
  function updateChunkVisibility() {
    if (!chunkSys || !chunkSys.chunkList || !window.Engine3D) return;
    var target = window.Engine3D.getCameraTarget ? window.Engine3D.getCameraTarget() : { x: 0, z: 0 };
    var cam = window.Engine3D.getCamera ? window.Engine3D.getCamera() : null;
    var zoom = (cam && cam.zoom) ? cam.zoom : 0.6;
    var aspect = window.innerWidth / Math.max(1, window.innerHeight);

    // Bán kính tầm nhìn theo zoom hiện tại (tính cả góc nhìn nghiêng aligned3D) + lề an toàn 1 ô
    var sinTilt = 0.637;
    var viewH = (46 / Math.max(0.05, zoom * sinTilt)) * 0.55 + D().CHUNK_H * 0.8;
    var viewW = (46 * aspect / Math.max(0.05, zoom)) * 0.55 + D().CHUNK_W * 0.8;

    var visCount = 0;
    var list = chunkSys.chunkList;
    for (var i = 0; i < list.length; i++) {
      var ch = list[i];
      var inView = Math.abs(ch.cx - target.x) <= viewW && Math.abs(ch.cz - target.z) <= viewH;
      ch.group.visible = inView;
      if (inView) visCount++;
    }
    visibleChunkCount = visCount;
  }

  // ===================== BẢN ĐỒ NHỎ (MINIMAP) CHẠM/KÉO ĐỂ BAY CAMERA =====================
  function buildMinimap() {
    var d = D();
    minimapWrap = document.createElement("div");
    minimapWrap.style.cssText = "position:fixed;bottom:max(54px,calc(52px + env(safe-area-inset-bottom)));left:max(10px,env(safe-area-inset-left));z-index:60;background:rgba(12,16,22,0.86);border:1.5px solid #b89254;border-radius:8px;padding:3px;";
    minimapCanvas = document.createElement("canvas");
    minimapCanvas.width = 165;
    minimapCanvas.height = 120;
    minimapCanvas.style.cssText = "display:block;width:165px;height:120px;border-radius:5px;touch-action:none;";
    minimapWrap.appendChild(minimapCanvas);
    document.body.appendChild(minimapWrap);
    minimapCtx = minimapCanvas.getContext("2d");

    // Vẽ nền địa hình 660x480 1 lần vào bgCanvas
    minimapBg = document.createElement("canvas");
    minimapBg.width = 165;
    minimapBg.height = 120;
    var bctx = minimapBg.getContext("2d");
    var img = bctx.createImageData(165, 120);
    var data = img.data;
    for (var py = 0; py < 120; py++) {
      var wz = -d.HALF_H + (py / 119) * d.MAP_H;
      for (var px = 0; px < 165; px++) {
        var wx = -d.HALF_W + (px / 164) * d.MAP_W;
        var idx = (py * 165 + px) * 4;
        if (d.getCrossingAt(wx, wz)) {
          data[idx] = 241; data[idx + 1] = 245; data[idx + 2] = 249; data[idx + 3] = 255;
        } else {
          var h = d.getHeightAt(wx, wz);
          if (h < 0.25) {
            data[idx] = 24; data[idx + 1] = 86; data[idx + 2] = 112; data[idx + 3] = 255;
          } else if (h < 1.2) {
            data[idx] = 178; data[idx + 1] = 160; data[idx + 2] = 115; data[idx + 3] = 255;
          } else if (h > 7.0) {
            data[idx] = 115; data[idx + 1] = 112; data[idx + 2] = 102; data[idx + 3] = 255;
          } else {
            data[idx] = 66; data[idx + 1] = 94; data[idx + 2] = 50; data[idx + 3] = 255;
          }
        }
      }
    }
    bctx.putImageData(img, 0, 0);

    // Đánh dấu 5 thị trấn + 2 HQ trên nền minimap
    var zKeys = Object.keys(d.ZONES);
    for (var zi = 0; zi < zKeys.length; zi++) {
      var zn = d.ZONES[zKeys[zi]];
      var mx = ((zn.x + d.HALF_W) / d.MAP_W) * 165;
      var my = ((zn.z + d.HALF_H) / d.MAP_H) * 120;
      bctx.fillStyle = zn.id === "hq_player" ? "#22c55e" : (zn.id === "hq_enemy" ? "#ef4444" : "#facc15");
      bctx.fillRect(mx - 2.5, my - 2.5, 5, 5);
    }

    function jumpTo(clientX, clientY) {
      if (!active || !minimapCanvas || !window.Engine3D || !window.Engine3D.setCameraTarget) return;
      var rect = minimapCanvas.getBoundingClientRect();
      var u = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
      var v = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
      window.Engine3D.setCameraTarget(-d.HALF_W + u * d.MAP_W, -d.HALF_H + v * d.MAP_H);
    }

    minimapCanvas.addEventListener("pointerdown", function (e) {
      e.stopPropagation();
      minimapDragging = true;
      jumpTo(e.clientX, e.clientY);
    });
    window.addEventListener("pointermove", function (e) {
      if (!minimapDragging || !active) return;
      jumpTo(e.clientX, e.clientY);
    });
    window.addEventListener("pointerup", function () {
      minimapDragging = false;
    });
  }

  function updateMinimap() {
    if (!minimapCtx || !minimapBg) return;
    var d = D();
    var w = minimapCanvas.width, h = minimapCanvas.height;
    minimapCtx.drawImage(minimapBg, 0, 0, w, h);

    // Chấm xe & lính trên minimap
    minimapCtx.fillStyle = "#4ade80";
    for (var i = 0; i < groundVehicles.length; i++) {
      var v = groundVehicles[i];
      var vx = ((v.x + d.HALF_W) / d.MAP_W) * w;
      var vz = ((v.z + d.HALF_H) / d.MAP_H) * h;
      minimapCtx.fillStyle = v.dir > 0 ? "#4ade80" : "#f87171";
      minimapCtx.fillRect(vx - 1.5, vz - 1.5, 3, 3);
    }

    // Khung camera hiện tại
    if (window.Engine3D && window.Engine3D.getCameraTarget) {
      var t = window.Engine3D.getCameraTarget();
      var cam = window.Engine3D.getCamera ? window.Engine3D.getCamera() : null;
      var zoom = (cam && cam.zoom) ? cam.zoom : 0.6;
      var sinTilt = 0.637;
      var viewWorldH = 46 / Math.max(0.05, zoom * sinTilt);
      var aspect = window.innerWidth / Math.max(1, window.innerHeight);
      var viewWorldW = (46 * aspect) / Math.max(0.05, zoom);
      var boxW = Math.max(8, Math.min(w, (viewWorldW / d.MAP_W) * w));
      var boxH = Math.max(6, Math.min(h, (viewWorldH / d.MAP_H) * h));
      var cx = ((t.x + d.HALF_W) / d.MAP_W) * w;
      var cz = ((t.z + d.HALF_H) / d.MAP_H) * h;
      minimapCtx.strokeStyle = "#fef08a";
      minimapCtx.lineWidth = 1.5;
      minimapCtx.strokeRect(cx - boxW * 0.5, cz - boxH * 0.5, boxW, boxH);
    }
  }

  // ===================== VA CHẠM CỨNG TUYỆT ĐỐI =====================
  function resolveAllCollisions() {
    var d = D();
    var obs = d.getObstacles();
    for (var iter = 0; iter < 3; iter++) {
      // 1. Xe <-> Xe
      for (var i = 0; i < groundVehicles.length; i++) {
        for (var j = i + 1; j < groundVehicles.length; j++) {
          var a = groundVehicles[i], b = groundVehicles[j];
          var dx = a.x - b.x, dz = a.z - b.z;
          var minD = a.radius + b.radius + 0.6;
          var d2 = dx * dx + dz * dz;
          if (d2 < minD * minD) {
            var dist = Math.sqrt(d2) || 0.01;
            var ov = (minD - dist) * 0.5;
            a.x += (dx / dist) * ov; a.z += (dz / dist) * ov;
            b.x -= (dx / dist) * ov; b.z -= (dz / dist) * ov;
          }
        }
      }
      // 2. Xe <-> Lính (chỉ xét lính đang đi bộ ngoài xe)
      for (var vi = 0; vi < groundVehicles.length; vi++) {
        var v = groundVehicles[vi];
        for (var si = 0; si < soldiers.length; si++) {
          var s = soldiers[si];
          if (s.ridingTruck) continue;
          var dx2 = s.x - v.x, dz2 = s.z - v.z;
          var minD2 = v.radius + s.radius + 0.5;
          var d22 = dx2 * dx2 + dz2 * dz2;
          if (d22 < minD2 * minD2) {
            var d2v = Math.sqrt(d22) || 0.01;
            var push = minD2 - d2v;
            s.x += (dx2 / d2v) * push;
            s.z += (dz2 / d2v) * push;
          }
        }
      }
      // 3. Lính <-> Lính
      for (var s1 = 0; s1 < soldiers.length; s1++) {
        if (soldiers[s1].ridingTruck) continue;
        for (var s2 = s1 + 1; s2 < soldiers.length; s2++) {
          if (soldiers[s2].ridingTruck) continue;
          var a1 = soldiers[s1], b1 = soldiers[s2];
          var dx3 = a1.x - b1.x, dz3 = a1.z - b1.z;
          var minD3 = a1.radius + b1.radius + 0.35;
          var d23 = dx3 * dx3 + dz3 * dz3;
          if (d23 < minD3 * minD3) {
            var d3 = Math.sqrt(d23) || 0.01;
            var ov3 = (minD3 - d3) * 0.5;
            a1.x += (dx3 / d3) * ov3; a1.z += (dz3 / d3) * ov3;
            b1.x -= (dx3 / d3) * ov3; b1.z -= (dz3 / d3) * ov3;
          }
        }
      }
      // 4. Đơn vị <-> Công trình cứng
      var allMovers = groundVehicles.concat(soldiers);
      for (var m = 0; m < allMovers.length; m++) {
        var u = allMovers[m];
        if (u.ridingTruck) continue;
        for (var o = 0; o < obs.length; o++) {
          var ob = obs[o];
          var odx = u.x - ob.x, odz = u.z - ob.z;
          var oMin = ob.radius + u.radius + 0.3;
          var od2 = odx * odx + odz * odz;
          if (od2 < oMin * oMin) {
            var od = Math.sqrt(od2) || 0.01;
            u.x = ob.x + (odx / od) * oMin;
            u.z = ob.z + (odz / od) * oMin;
          }
        }
        u.x = Math.max(-d.HALF_W + 10, Math.min(d.HALF_W - 10, u.x));
        u.z = Math.max(-d.HALF_H + 10, Math.min(d.HALF_H - 10, u.z));
      }
    }
  }

  function rebuildCollisionDebug() {
    if (debugGroup && debugGroup.parent) {
      debugGroup.parent.remove(debugGroup);
      if (window.Engine3D && window.Engine3D.disposeObject3D) window.Engine3D.disposeObject3D(debugGroup);
    }
    debugGroup = null;
    if (!showCollisionDebug || !mapGroup) return;

    var d = D();
    var obs = d.getObstacles();
    debugGroup = new THREE.Group();
    var obMat = new THREE.MeshBasicMaterial({ color: 0xf97316, side: THREE.DoubleSide, transparent: true, opacity: 0.72 });
    for (var i = 0; i < obs.length; i++) {
      var ob = obs[i];
      var ring = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.4, ob.radius - 0.3), ob.radius, 18), obMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(ob.x, d.getSurfaceHeightAt(ob.x, ob.z) + 0.35, ob.z);
      debugGroup.add(ring);
    }
    mapGroup.add(debugGroup);
  }

  function cycleHouseDestruction() {
    for (var i = 0; i < destructibleHouses.length; i++) {
      var dh = destructibleHouses[i];
      dh.state = (dh.state + 1) % 3;
      dh.intact.visible = dh.state === 0;
      dh.damaged.visible = dh.state === 1;
      dh.ruined.visible = dh.state === 2;
    }
    if (window.GameUI && destructibleHouses.length > 0) {
      window.GameUI.showToast("🏚️ Trạng thái nhà: " + ["Nguyên vẹn", "Hư hại", "Đổ nát"][destructibleHouses[0].state]);
    }
  }

  // ===================== VÒNG LẶP CẬP NHẬT =====================
  function animateLoop(now) {
    if (!active) return;
    rafId = requestAnimationFrame(animateLoop);
    var dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    matchSec += dt;
    var t = now * 0.001;
    var d = D();

    // Tính FPS
    fpsFrames++;
    fpsAccum += dt;
    if (fpsAccum >= 0.4) {
      currentFps = Math.round(fpsFrames / fpsAccum);
      fpsFrames = 0;
      fpsAccum = 0;
      var fpsEl = document.getElementById("fl-hud-fps");
      if (fpsEl) fpsEl.textContent = "FPS: " + currentFps + " • Ô: " + visibleChunkCount + "/24";
    }

    var M = window.FrontlineMaterials.get();
    if (M && M.waterTex) M.waterTex.offset.y = (t * 0.035) % 1;
    if (waterMesh) waterMesh.position.y = 0.12 + Math.sin(t * 1.6) * 0.04;

    // 1. Di chuyển phương tiện BÁM ĐÚNG TUYẾN ĐƯỜNG SPLINE ĐÃ VẼ + cơ chế Bộ binh đi xa bằng xe tải
    for (var vi = 0; vi < groundVehicles.length; vi++) {
      var gv = groundVehicles[vi];
      var blockedAhead = false;
      for (var vj = 0; vj < groundVehicles.length; vj++) {
        if (vi === vj) continue;
        var other = groundVehicles[vj];
        if (other.routeId !== gv.routeId) continue;
        var aheadS = (other.routeS - gv.routeS) * gv.dir;
        if (aheadS > 0 && aheadS < gv.radius + other.radius + 5.5) {
          blockedAhead = true; break;
        }
      }
      gv.speed = blockedAhead ? 0 : gv.maxSpeed;
      gv.routeS += gv.dir * gv.speed * dt;
      if (gv.routeS > gv.maxS) gv.routeS = gv.minS;
      if (gv.routeS < gv.minS) gv.routeS = gv.maxS;

      var samp = d.sampleRouteAt(gv.routeId, gv.routeS);
      var laneX = -samp.tz * (gv.laneOffset || 0);
      var laneZ =  samp.tx * (gv.laneOffset || 0);
      gv.x = samp.x + laneX;
      gv.z = samp.z + laneZ;
      gv.tx = samp.tx * gv.dir;
      gv.tz = samp.tz * gv.dir;

      // Xe tải chở bộ binh từ HQ Ta dọc tuyến trung tâm ra gần Cầu Giữa rồi thả xuống
      if (gv.isTroopTruck && gv.passengers) {
        if (gv.carrying && gv.x >= -36) {
          gv.carrying = false;
          for (var pi = 0; pi < gv.passengers.length; pi++) {
            var ps = gv.passengers[pi];
            ps.ridingTruck = null;
            ps.x = gv.x - 2.0 + pi * 1.6;
            ps.z = gv.z + 4.8 + (pi % 2) * 1.5;
            ps.obj.state = "aim";
          }
        } else if (!gv.carrying && gv.routeS < 40) {
          gv.carrying = true;
          for (var p2 = 0; p2 < gv.passengers.length; p2++) {
            gv.passengers[p2].ridingTruck = gv;
            gv.passengers[p2].obj.state = "crouch";
          }
        }
      }
    }

    // 2. Giải va chạm cứng
    resolveAllCollisions();

    // 3. Đồng bộ vị trí 3D xe & lính (lính ngồi trên thùng xe tải nếu đang đi xe)
    for (var k = 0; k < groundVehicles.length; k++) {
      var v = groundVehicles[k];
      var vh0 = d.getSurfaceHeightAt(v.x, v.z);
      var vh1 = d.getSurfaceHeightAt(v.x + (v.tx || v.dir) * 2.2, v.z + (v.tz || 0) * 2.2);
      v.obj.root.position.set(v.x, vh0, v.z);
      v.obj.root.rotation.y = Math.atan2(v.tx || v.dir, v.tz || 0);
      v.obj.speed = v.speed;
      if (window.FrontlineVehicles) {
        window.FrontlineVehicles.updateVehicle(v.obj, dt, t, -Math.atan2(vh1 - vh0, 2.2));
      }
    }

    for (var si = 0; si < soldiers.length; si++) {
      var s = soldiers[si];
      if (s.ridingTruck) {
        var trk = s.ridingTruck;
        var ty = d.getSurfaceHeightAt(trk.x, trk.z) + 1.25;
        s.x = trk.x - trk.dir * (1.2 + (s.seatIdx || 0) * 0.9);
        s.z = trk.z + ((s.seatIdx % 2 === 0) ? -0.45 : 0.45);
        s.obj.root.position.set(s.x, ty, s.z);
      } else {
        s.obj.root.position.set(s.x, d.getSurfaceHeightAt(s.x, s.z), s.z);
      }
      if (window.FrontlineSoldiers) window.FrontlineSoldiers.updateSoldier(s.obj, dt, t);
    }

    for (var hi = 0; hi < howitzers.length; hi++) {
      var hw = howitzers[hi];
      hw.fireTimer -= dt;
      if (hw.fireTimer <= 0) {
        hw.fireTimer = 3.8 + Math.random() * 2.0;
        hw.recoil = 0.5;
        if (hw.flash) hw.flash.visible = true;
      }
      if (hw.recoil > 0) {
        hw.recoil = Math.max(0, hw.recoil - dt * 1.6);
        hw.barrelGroup.position.z = 0.48 - hw.recoil;
        if (hw.flash && hw.recoil < 0.38) hw.flash.visible = false;
      }
      if (hw.crew && window.FrontlineSoldiers) {
        for (var ci = 0; ci < hw.crew.length; ci++) window.FrontlineSoldiers.updateSoldier(hw.crew[ci], dt, t);
      }
    }

    for (var ai = 0; ai < aircrafts.length; ai++) {
      var ac = aircrafts[ai];
      var ang = t * ac.orbitSpeed + ac.phase;
      var ax = ac.orbitCx + Math.cos(ang) * ac.orbitRx;
      var az = ac.orbitCz + Math.sin(ang) * ac.orbitRz;
      var nx = ac.orbitCx + Math.cos(ang + 0.05) * ac.orbitRx;
      var nz = ac.orbitCz + Math.sin(ang + 0.05) * ac.orbitRz;
      ac.root.position.set(ax, 0, az);
      ac.airGroup.rotation.y = Math.atan2(nx - ax, nz - az);
      ac.shadow.position.y = d.getSurfaceHeightAt(ax, az) + 0.12;
      if (ac.mainRotor) ac.mainRotor.rotation.y += dt * 22;
      if (ac.tailRotor) ac.tailRotor.rotation.x += dt * 26;
    }

    for (var wi = 0; wi < warships.length; wi++) {
      var ws = warships[wi];
      ws.root.position.y = 0.15 + Math.sin(t * 1.8 + ws.phase) * 0.10;
      ws.hull.rotation.z = Math.sin(t * 1.3 + ws.phase) * 0.03;
      if (ws.radar) ws.radar.rotation.y += dt * 2.8;
      if (ws.turret) ws.turret.rotation.y = Math.sin(t * 0.5 + ws.phase) * 0.5;
    }

    for (var fi = 0; fi < fireLights.length; fi++) {
      var fl = fireLights[fi];
      fl.light.intensity = 1.8 + Math.sin(t * 14 + fl.phase) * 0.5;
      fl.core.scale.set(1, 0.85 + Math.sin(t * 18 + fl.phase) * 0.25, 1);
    }

    // 4. Cập nhật Chunk Culling & Minimap
    updateChunkVisibility();
    updateMinimap();

    var clkEl = document.getElementById("fl-hud-clock");
    if (clkEl) {
      var mm = Math.floor(matchSec / 60), ss = Math.floor(matchSec % 60);
      clkEl.textContent = (mm < 10 ? "0" : "") + mm + ":" + (ss < 10 ? "0" : "") + ss;
    }
  }

  function buildHud() {
    var d = D();
    hudTop = document.createElement("div");
    hudTop.style.cssText = "position:fixed;top:max(6px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:60;display:flex;align-items:center;gap:10px;padding:4px 12px;background:rgba(12,16,22,0.84);border:1.5px solid #b89254;border-radius:9px;font-size:11px;color:#f1f5f9;";
    hudTop.innerHTML =
      '<button id="btn-fl-exit" type="button" class="ctrl-btn" style="min-height:26px;padding:0 8px;font-size:11px;border-color:#b89254;">⬅ Thoát</button>' +
      '<span style="color:#4ade80;font-weight:700;">Ta 88%</span>' +
      '<span style="letter-spacing:3px;font-size:12px;">🟢🟢🟡🔴🔴</span>' +
      '<span style="color:#f87171;font-weight:700;">Địch 82%</span>' +
      '<span id="fl-hud-clock" style="color:#fde68a;font-weight:800;">00:00</span>' +
      '<span id="fl-hud-fps" style="color:#38bdf8;font-weight:700;">FPS: 60 • Ô: 9/24</span>';
    document.body.appendChild(hudTop);
    document.getElementById("btn-fl-exit").onclick = function () {
      exit();
      if (window.GameBase && window.GameBase.enter) window.GameBase.enter();
    };

    hudBottom = document.createElement("div");
    hudBottom.style.cssText = "position:fixed;bottom:max(8px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);z-index:60;display:flex;gap:5px;padding:5px 8px;background:rgba(12,16,22,0.86);border:1.5px solid #b89254;border-radius:10px;max-width:calc(100vw - 16px);overflow-x:auto;";
    var btns = [
      ["🌐 Toàn cảnh", "overview"],
      ["🏛️ HQ Ta", d.ZONES.hqPlayer.x, d.ZONES.hqPlayer.z],
      ["⚓ Cảng", d.ZONES.port.x, d.ZONES.port.z],
      ["🪖 Bãi Nam", d.ZONES.south.x, d.ZONES.south.z],
      ["🌉 Cầu Giữa", 0, 0],
      ["🌲 Đồi Thông", d.ZONES.pineHill.x, d.ZONES.pineHill.z],
      ["🏘️ Thị Trấn", d.ZONES.eastTown.x, d.ZONES.eastTown.z],
      ["🏛️ HQ Địch", d.ZONES.hqEnemy.x, d.ZONES.hqEnemy.z],
      ["🏚️ Phá hủy nhà", "destroy"],
      ["👁️ Va chạm", "debug"]
    ];
    for (var i = 0; i < btns.length; i++) {
      (function (item) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "ctrl-btn";
        b.style.cssText = "min-height:34px;padding:0 10px;font-size:11px;border-color:#b89254;";
        b.textContent = item[0];
        b.onclick = function (e) {
          e.stopPropagation();
          if (item[1] === "overview") {
            if (window.Engine3D) {
              window.Engine3D.setCameraTarget(0, 0);
              if (window.Engine3D.getMinZoom) window.Engine3D.setZoom(window.Engine3D.getMinZoom());
            }
            return;
          }
          if (item[1] === "destroy") { cycleHouseDestruction(); return; }
          if (item[1] === "debug") {
            showCollisionDebug = !showCollisionDebug;
            b.classList.toggle("active", showCollisionDebug);
            rebuildCollisionDebug();
            return;
          }
          if (window.Engine3D && window.Engine3D.setCameraTarget) window.Engine3D.setCameraTarget(item[1], item[2]);
        };
        hudBottom.appendChild(b);
      })(btns[i]);
    }
    document.body.appendChild(hudBottom);
  }

  function enter() {
    if (!window.Engine3D || !window.FrontlineMaterials || !D() || !Z()) return;
    exit();
    active = true;
    matchSec = 0;
    fpsFrames = 0;
    fpsAccum = 0;
    D().clearObstacles();
    groundVehicles = [];
    soldiers = [];
    howitzers = [];
    aircrafts = [];
    warships = [];
    destructibleHouses = [];
    fireLights = [];
    showCollisionDebug = false;

    if (window.GameState && window.GameState.data) {
      window.GameState.data.mode = "battle";
      window.GameState.data.paused = true;
    }
    if (window.GameUI) {
      window.GameUI.hidePanel();
      window.GameUI.updateModeUI();
    }

    var d = D();
    window.Engine3D.clearWorldGroup();
    window.Engine3D.configureView({
      topDown: false, aligned3D: true, coverBounds: true, background: 0x1b4c63,
      groundHalfX: d.HALF_W, groundHalfZ: d.HALF_H, maxPanX: d.HALF_W, maxPanZ: d.HALF_H,
      baseSpanX: d.MAP_W, baseSpanY: d.MAP_H, zoom: 0.45, maxZoom: 3.0,
      camNear: -2500, camFar: 4500,
      shadowRange: 155, fogColor: 0xb7c2be, fogDensity: 0.00035, target: { x: 0, z: 0 }
    });

    var world = window.Engine3D.getWorldGroup();
    mapGroup = new THREE.Group();
    mapGroup.name = "frontline_full_map_660x480";
    var M = window.FrontlineMaterials.get();

    waterMesh = Z().buildOuterScenery(mapGroup, M);
    chunkSys = Z().createChunks(mapGroup, M);
    Z().buildRoadsAndCrossings(chunkSys.addToChunk, M, mapGroup);
    Z().buildHQs(chunkSys.addToChunk, M);
    Z().buildFiveTowns(chunkSys.addToChunk, M, destructibleHouses, fireLights, howitzers);
    Z().buildBetweenTowns(chunkSys.addToChunk, M, destructibleHouses);

    // Sinh xe tăng & xe tải trên 3 hướng tiến quân (có xe tải chở bộ binh đi xa)
    if (window.FrontlineVehicles) {
      var vDefs = [
        { kind: "tank",  routeId: "center", routeS: 145, laneOffset: -1.8, dir:  1, maxSpeed: 4.8, radius: 3.6, minS: 20, maxS: 440 },
        { kind: "truck", routeId: "center", routeS: 35,  laneOffset:  1.8, dir:  1, maxSpeed: 7.5, radius: 3.0, minS: 20, maxS: 410, isTroopTruck: true },
        { kind: "tank",  routeId: "center", routeS: 330, laneOffset:  1.8, dir: -1, maxSpeed: 4.4, radius: 3.6, minS: 50, maxS: 455 },
        { kind: "tank",  routeId: "north",  routeS: 190, laneOffset: -1.4, dir:  1, maxSpeed: 4.5, radius: 3.6, minS: 30, maxS: 620 },
        { kind: "truck", routeId: "south",  routeS: 180, laneOffset:  1.4, dir:  1, maxSpeed: 6.4, radius: 3.0, minS: 30, maxS: 620 }
      ];
      for (var vi = 0; vi < vDefs.length; vi++) {
        var vd = vDefs[vi];
        var initS = d.sampleRouteAt(vd.routeId, vd.routeS);
        var ix = initS.x - initS.tz * vd.laneOffset;
        var iz = initS.z + initS.tx * vd.laneOffset;
        var iRot = Math.atan2(initS.tx * vd.dir, initS.tz * vd.dir);
        var vObj = vd.kind === "tank"
          ? window.FrontlineVehicles.createTank({ x: ix, y: d.getSurfaceHeightAt(ix, iz), z: iz, rotY: iRot })
          : window.FrontlineVehicles.createTruck({ x: ix, y: d.getSurfaceHeightAt(ix, iz), z: iz, rotY: iRot });
        mapGroup.add(vObj.root);
        var gvEntry = {
          obj: vObj, x: ix, z: iz, tx: initS.tx * vd.dir, tz: initS.tz * vd.dir,
          routeId: vd.routeId, routeS: vd.routeS, laneOffset: vd.laneOffset,
          minS: vd.minS, maxS: Math.min(vd.maxS, initS.totalLen - 15),
          radius: vd.radius, speed: vd.maxSpeed, maxSpeed: vd.maxSpeed,
          dir: vd.dir, isTroopTruck: Boolean(vd.isTroopTruck),
          carrying: Boolean(vd.isTroopTruck), passengers: []
        };
        groundVehicles.push(gvEntry);

        // Gắn 3 lính bộ binh đi xa bằng xe tải tiếp tế
        if (gvEntry.isTroopTruck && window.FrontlineSoldiers) {
          for (var p = 0; p < 3; p++) {
            var pSol = window.FrontlineSoldiers.createSoldier({ team: "player", role: p === 0 ? "leader" : "rifleman", x: vd.x, y: d.getSurfaceHeightAt(vd.x, vd.z), z: vd.z, rotY: Math.PI * 0.5 });
            pSol.state = "crouch";
            mapGroup.add(pSol.root);
            var sWrap = { obj: pSol, x: vd.x, z: vd.z, radius: 0.75, ridingTruck: gvEntry, seatIdx: p };
            soldiers.push(sWrap);
            gvEntry.passengers.push(sWrap);
          }
        }
      }

      // Không quân tuần tra rộng trên bản đồ 660x480
      var a1 = window.FrontlineVehicles.createAircraft("helicopter", { orbitCx: 0, orbitCz: 0, orbitRx: 120, orbitRz: 75, flyY: 14, phase: 0 });
      var a2 = window.FrontlineVehicles.createAircraft("fighter", { orbitCx: 20, orbitCz: -20, orbitRx: 210, orbitRz: 130, flyY: 22, phase: 2.1 });
      var a3 = window.FrontlineVehicles.createAircraft("uav", { orbitCx: 120, orbitCz: -80, orbitRx: 80, orbitRz: 55, flyY: 16, phase: 4.2 });
      mapGroup.add(a1.root); mapGroup.add(a2.root); mapGroup.add(a3.root);
      aircrafts.push(a1, a2, a3);

      // Hải quân ngoài biển Tây
      var w1 = window.FrontlineVehicles.createWarship({ x: -275, z: -110, rotY: 0.25, phase: 0 });
      var w2 = window.FrontlineVehicles.createWarship({ x: -285, z:  40,  rotY: -0.15, phase: 2.4 });
      var w3 = window.FrontlineVehicles.createWarship({ x: -270, z:  130, rotY: 0.1, phase: 4.1 });
      mapGroup.add(w1.root); mapGroup.add(w2.root); mapGroup.add(w3.root);
      warships.push(w1, w2, w3);
    }

    // Tiểu đội lính giữ 2 đầu Cầu Giữa
    if (window.FrontlineSoldiers) {
      var sDefs = [
        { team: "player", role: "leader",   x: -18, z: -5.2, rotY: Math.PI * 0.5, state: "aim" },
        { team: "player", role: "rifleman", x: -16, z:  5.2, rotY: Math.PI * 0.5, state: "crouch" },
        { team: "player", role: "mg",       x: -22, z:  5.8, rotY: Math.PI * 0.5, state: "prone" },
        { team: "player", role: "at",       x: -22, z: -5.8, rotY: Math.PI * 0.5, state: "aim" },
        { team: "player", role: "commando", x: -15, z: -6.8, rotY: Math.PI * 0.5, state: "grenade" },
        { team: "enemy",  role: "leader",   x:  18, z: -5.2, rotY: -Math.PI * 0.5, state: "aim" },
        { team: "enemy",  role: "rifleman", x:  16, z:  5.2, rotY: -Math.PI * 0.5, state: "crouch" },
        { team: "enemy",  role: "mg",       x:  22, z: -5.6, rotY: -Math.PI * 0.5, state: "aim" }
      ];
      for (var si = 0; si < sDefs.length; si++) {
        var sd = sDefs[si];
        var sol = window.FrontlineSoldiers.createSoldier({ team: sd.team, role: sd.role, x: sd.x, y: d.getSurfaceHeightAt(sd.x, sd.z), z: sd.z, rotY: sd.rotY });
        sol.state = sd.state;
        mapGroup.add(sol.root);
        soldiers.push({ obj: sol, x: sd.x, z: sd.z, radius: 0.75, ridingTruck: null });
      }
    }

    world.add(mapGroup);
    buildHud();
    buildMinimap();
    updateChunkVisibility();
    if (window.GameUI) window.GameUI.showToast("🗺️ Mặt Trận 720×510 — Toàn màn hình là khu chơi (Ta bên trái, Địch bên phải)");
    lastTime = performance.now();
    rafId = requestAnimationFrame(animateLoop);
  }

  function exit() {
    active = false;
    minimapDragging = false;
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    if (hudTop && hudTop.parentNode) hudTop.parentNode.removeChild(hudTop);
    hudTop = null;
    if (hudBottom && hudBottom.parentNode) hudBottom.parentNode.removeChild(hudBottom);
    hudBottom = null;
    if (minimapWrap && minimapWrap.parentNode) minimapWrap.parentNode.removeChild(minimapWrap);
    minimapWrap = null; minimapCanvas = null; minimapCtx = null; minimapBg = null;
    if (mapGroup && mapGroup.parent) {
      mapGroup.parent.remove(mapGroup);
      if (window.Engine3D && window.Engine3D.disposeObject3D) window.Engine3D.disposeObject3D(mapGroup);
    }
    mapGroup = null;
    chunkSys = null;
    debugGroup = null;
    groundVehicles = [];
    soldiers = [];
    howitzers = [];
    aircrafts = [];
    warships = [];
    destructibleHouses = [];
    fireLights = [];
  }

  return { enter: enter, exit: exit, isActive: function () { return active; } };
})();
