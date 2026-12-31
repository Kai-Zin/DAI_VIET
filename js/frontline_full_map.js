// Điều phối Toàn bản đồ Mặt Trận 720x510 — Chế độ chơi chính thức (v1.0.35):
// - Giữ nguyên 100% địa hình, đường, nhà, màu sắc, ánh sáng ACES & camera đã duyệt
// - Bản đồ nhỏ góc trên-trái (~16% chiều ngang, hơi trong suốt, chừa tai thỏ):
//   hiện 5 thị trấn theo màu phe, quân ta, địch đang thấy, khung camera; chạm để bay, giữ phóng to, có nút thu gọn
// - Gỡ bộ đếm FPS, gỡ nút thử; thoát trận quay về Bản đồ Thế giới
window.FrontlineFullMap = (function () {
  var active = false;
  var mapGroup = null;
  var chunkSys = null;
  var minimapWrap = null;
  var minimapCanvas = null;
  var minimapToggleBtn = null;
  var minimapCtx = null;
  var minimapBg = null;
  var minimapDragging = false;
  var minimapHoldTimer = null;
  var minimapEnlarged = false;
  var minimapCollapsed = false;

  var howitzers = [];
  var aircrafts = [];
  var warships = [];
  var destructibleHouses = [];
  var fireLights = [];
  var distantSmokes = [];
  var smokeParticles = [];
  var shoreFoams = [];
  var pontoonBridges = [];
  var waterMesh = null;
  var rafId = null;
  var lastTime = 0;

  function D() { return window.FrontlineMapData; }
  function Z() { return window.FrontlineMapZones; }

  function blockCanvasPropagation(el) {
    if (!el) return;
    var evts = ["touchstart", "touchmove", "touchend", "touchcancel", "mousedown", "mousemove", "mouseup", "wheel", "pointerdown"];
    for (var i = 0; i < evts.length; i++) {
      el.addEventListener(evts[i], function (e) { e.stopPropagation(); }, { passive: false });
    }
  }

  function updateChunkVisibility() {
    if (!chunkSys || !chunkSys.chunkList || !window.Engine3D) return;
    var target = window.Engine3D.getCameraTarget ? window.Engine3D.getCameraTarget() : { x: 0, z: 0 };
    var cam = window.Engine3D.getCamera ? window.Engine3D.getCamera() : null;
    var zoom = (cam && cam.zoom) ? cam.zoom : 0.6;
    var aspect = window.innerWidth / Math.max(1, window.innerHeight);

    var sinTilt = 0.637;
    var viewH = (46 / Math.max(0.05, zoom * sinTilt)) * 0.55 + D().CHUNK_H * 0.8;
    var viewW = (46 * aspect / Math.max(0.05, zoom)) * 0.55 + D().CHUNK_W * 0.8;

    var list = chunkSys.chunkList;
    for (var i = 0; i < list.length; i++) {
      var ch = list[i];
      ch.group.visible = Math.abs(ch.cx - target.x) <= viewW && Math.abs(ch.cz - target.z) <= viewH;
    }
  }

  function applyMinimapVisualState() {
    if (!minimapWrap || !minimapCanvas || !minimapToggleBtn) return;
    if (minimapCollapsed) {
      minimapCanvas.style.display = "none";
      minimapWrap.style.padding = "0";
      minimapWrap.style.opacity = "0.86";
      minimapToggleBtn.textContent = "🗺️";
      minimapToggleBtn.title = "Mở bản đồ nhỏ";
      minimapToggleBtn.style.cssText = "min-width:48px;min-height:48px;padding:0;font-size:20px;border:none;background:transparent;color:#fde68a;border-radius:8px;cursor:pointer;display:flex;align-items:center;justify-content:center;";
    } else {
      minimapCanvas.style.display = "block";
      minimapWrap.style.padding = "3px";
      minimapWrap.style.opacity = minimapEnlarged ? "0.96" : "0.78";
      minimapCanvas.style.width = minimapEnlarged ? "clamp(210px, 34vw, 310px)" : "clamp(96px, 16vw, 152px)";
      minimapToggleBtn.textContent = "−";
      minimapToggleBtn.title = "Thu gọn bản đồ nhỏ";
      minimapToggleBtn.style.cssText = "position:absolute;top:2px;right:2px;width:28px;height:28px;padding:0;font-size:16px;font-weight:800;line-height:1;background:rgba(12,16,22,0.88);color:#fde68a;border:1px solid #b89254;border-radius:6px;cursor:pointer;display:flex;align-items:center;justify-content:center;z-index:2;";
    }
  }

  function setMinimapSize(enlarged) {
    minimapEnlarged = Boolean(enlarged);
    applyMinimapVisualState();
  }

  function buildMinimap() {
    var d = D();
    minimapCollapsed = false;
    minimapEnlarged = false;

    minimapWrap = document.createElement("div");
    minimapWrap.style.cssText = "position:fixed;top:max(8px,env(safe-area-inset-top));left:max(8px,env(safe-area-inset-left));z-index:65;background:rgba(12,16,22,0.78);border:1.5px solid #b89254;border-radius:9px;padding:3px;opacity:0.78;transition:opacity 0.15s ease;box-shadow:0 4px 14px rgba(0,0,0,0.45);";

    minimapCanvas = document.createElement("canvas");
    minimapCanvas.width = 180;
    minimapCanvas.height = 128;
    minimapCanvas.style.cssText = "display:block;width:clamp(96px, 16vw, 152px);height:auto;aspect-ratio:180/128;border-radius:6px;touch-action:none;transition:width 0.16s ease;";
    minimapWrap.appendChild(minimapCanvas);

    minimapToggleBtn = document.createElement("button");
    minimapToggleBtn.type = "button";
    minimapToggleBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      minimapCollapsed = !minimapCollapsed;
      minimapEnlarged = false;
      applyMinimapVisualState();
    });
    minimapWrap.appendChild(minimapToggleBtn);

    blockCanvasPropagation(minimapWrap);
    document.body.appendChild(minimapWrap);
    minimapCtx = minimapCanvas.getContext("2d");
    applyMinimapVisualState();

    minimapBg = document.createElement("canvas");
    minimapBg.width = 180;
    minimapBg.height = 128;
    var bctx = minimapBg.getContext("2d");
    var img = bctx.createImageData(180, 128);
    var data = img.data;
    for (var py = 0; py < 128; py++) {
      var wz = -d.HALF_H + (py / 127) * d.MAP_H;
      for (var px = 0; px < 180; px++) {
        var wx = -d.HALF_W + (px / 179) * d.MAP_W;
        var idx = (py * 180 + px) * 4;
        if (d.getCrossingAt(wx, wz)) {
          data[idx] = 236; data[idx + 1] = 238; data[idx + 2] = 232; data[idx + 3] = 255;
        } else {
          var h = d.getHeightAt(wx, wz);
          if (h < 0.0) {
            var dp = Math.min(1, Math.abs(h) / 4.0);
            data[idx] = Math.round(60 * (1 - dp) + 20 * dp);
            data[idx + 1] = Math.round(158 * (1 - dp) + 64 * dp);
            data[idx + 2] = Math.round(148 * (1 - dp) + 86 * dp);
            data[idx + 3] = 255;
          } else if (h < 1.15) {
            data[idx] = 190; data[idx + 1] = 175; data[idx + 2] = 130; data[idx + 3] = 255;
          } else if (h > 8.5) {
            data[idx] = 120; data[idx + 1] = 118; data[idx + 2] = 108; data[idx + 3] = 255;
          } else {
            data[idx] = 100; data[idx + 1] = 116; data[idx + 2] = 66; data[idx + 3] = 255;
          }
        }
      }
    }
    bctx.putImageData(img, 0, 0);

    var rts = d.ROAD_ROUTES || [];
    for (var ri = 0; ri < rts.length; ri++) {
      bctx.strokeStyle = rts[ri].tier === "main" ? "rgba(202,196,180,0.72)" : "rgba(162,146,116,0.48)";
      bctx.lineWidth = rts[ri].tier === "main" ? 1.5 : 1.0;
      bctx.beginPath();
      var rPts = rts[ri].pts;
      for (var rp = 0; rp < rPts.length; rp += 3) {
        var rx = ((rPts[rp].x + d.HALF_W) / d.MAP_W) * 180;
        var ry = ((rPts[rp].z + d.HALF_H) / d.MAP_H) * 128;
        if (rp === 0) bctx.moveTo(rx, ry); else bctx.lineTo(rx, ry);
      }
      bctx.stroke();
    }

    function jumpTo(clientX, clientY) {
      if (!active || minimapCollapsed || !minimapCanvas || !window.Engine3D || !window.Engine3D.setCameraTarget) return;
      var rect = minimapCanvas.getBoundingClientRect();
      var u = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
      var v = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
      window.Engine3D.setCameraTarget(-d.HALF_W + u * d.MAP_W, -d.HALF_H + v * d.MAP_H);
    }

    minimapCanvas.addEventListener("pointerdown", function (e) {
      e.stopPropagation();
      e.preventDefault();
      minimapDragging = true;
      jumpTo(e.clientX, e.clientY);
      if (minimapHoldTimer) clearTimeout(minimapHoldTimer);
      minimapHoldTimer = setTimeout(function () {
        if (minimapDragging && active && !minimapCollapsed) setMinimapSize(true);
      }, 240);
    });
    window.addEventListener("pointermove", function (e) {
      if (!minimapDragging || !active) return;
      jumpTo(e.clientX, e.clientY);
    });
    window.addEventListener("pointerup", function () {
      minimapDragging = false;
      if (minimapHoldTimer) { clearTimeout(minimapHoldTimer); minimapHoldTimer = null; }
      if (minimapEnlarged) setMinimapSize(false);
    });
  }

  function updateMinimap() {
    if (minimapCollapsed || !minimapCtx || !minimapBg) return;
    var d = D();
    var w = minimapCanvas.width, h = minimapCanvas.height;
    minimapCtx.drawImage(minimapBg, 0, 0, w, h);

    // 5 thị trấn theo màu phe
    if (window.FrontlineRules && window.FrontlineRules.getTowns) {
      var towns = window.FrontlineRules.getTowns();
      for (var ti = 0; ti < towns.length; ti++) {
        var tn = towns[ti];
        var tx = ((tn.x + d.HALF_W) / d.MAP_W) * w;
        var tz = ((tn.z + d.HALF_H) / d.MAP_H) * h;
        minimapCtx.fillStyle = tn.owner === "player" ? "#22c55e" : (tn.owner === "enemy" ? "#ef4444" : "#facc15");
        minimapCtx.fillRect(tx - 3, tz - 3, 6, 6);
      }
    }

    // Quân ta & địch đang nhìn thấy
    if (window.FrontlineCombat && window.FrontlineCombat.getUnits) {
      var cUnits = window.FrontlineCombat.getUnits();
      for (var i = 0; i < cUnits.length; i++) {
        var u = cUnits[i];
        if (!u.alive || u.surrendered || (u.obj && u.obj.root && !u.obj.root.visible)) continue;
        var ux = ((u.x + d.HALF_W) / d.MAP_W) * w;
        var uz = ((u.z + d.HALF_H) / d.MAP_H) * h;
        minimapCtx.fillStyle = u.team === "player" ? "#4ade80" : "#f87171";
        var sz = u.isVehicle ? 3.5 : 2.2;
        minimapCtx.fillRect(ux - sz * 0.5, uz - sz * 0.5, sz, sz);
      }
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
      minimapCtx.lineWidth = 1.6;
      minimapCtx.strokeRect(cx - boxW * 0.5, cz - boxH * 0.5, boxW, boxH);
    }
  }

  function animateLoop(now) {
    if (!active) return;
    rafId = requestAnimationFrame(animateLoop);
    var dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    var t = now * 0.001;
    var d = D();

    var isPaused = window.FrontlineControlsHud && window.FrontlineControlsHud.isPaused && window.FrontlineControlsHud.isPaused();
    var simDt = isPaused ? 0 : dt;

    var M = window.FrontlineMaterials.get();
    if (M && M.waterBumpTex) M.waterBumpTex.offset.set((t * 0.015) % 1, (t * 0.022) % 1);
    if (waterMesh) waterMesh.position.y = d.WATER_Y + Math.sin(t * 1.4) * 0.03;

    for (var fi2 = 0; fi2 < shoreFoams.length; fi2++) {
      var sf = shoreFoams[fi2];
      sf.mesh.position.x = sf.baseX + Math.sin(t * 1.8 + sf.phase) * 0.65;
    }
    for (var pb = 0; pb < pontoonBridges.length; pb++) {
      if (!pontoonBridges[pb].crossing || !pontoonBridges[pb].crossing.destroyed) {
        pontoonBridges[pb].group.position.y = pontoonBridges[pb].baseY + Math.sin(t * 2.0) * 0.04;
      }
    }

    if (window.FrontlineCombat) window.FrontlineCombat.update(simDt, t);
    if (window.FrontlineRules) window.FrontlineRules.update(simDt);
    if (window.FrontlineAI) window.FrontlineAI.update(simDt);
    if (window.FrontlineControlsHud) window.FrontlineControlsHud.update();
    if (window.BattleFX) window.BattleFX.update(simDt);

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
      ws.root.position.y = d.WATER_Y + 0.12 + Math.sin(t * 1.8 + ws.phase) * 0.10;
      ws.hull.rotation.z = Math.sin(t * 1.3 + ws.phase) * 0.03;
      if (ws.radar) ws.radar.rotation.y += dt * 2.8;
      if (ws.turret) ws.turret.rotation.y = Math.sin(t * 0.5 + ws.phase) * 0.5;
    }

    for (var fi = 0; fi < fireLights.length; fi++) {
      var fl = fireLights[fi];
      fl.light.intensity = 1.8 + Math.sin(t * 14 + fl.phase) * 0.5;
      fl.core.scale.set(1, 0.85 + Math.sin(t * 18 + fl.phase) * 0.25, 1);
    }

    if (distantSmokes.length > 0 && smokeParticles.length < 32 && Math.random() < dt * 7.0 && mapGroup) {
      var src = distantSmokes[Math.floor(Math.random() * distantSmokes.length)];
      var smMat = new THREE.MeshLambertMaterial({ color: 0x3b3c3a, transparent: true, opacity: 0.45 });
      var smMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1, 0), smMat);
      smMesh.position.set(src.x + (Math.random() - 0.5) * 1.4, src.y, src.z + (Math.random() - 0.5) * 1.4);
      mapGroup.add(smMesh);
      smokeParticles.push({ mesh: smMesh, mat: smMat, age: 0, life: 4.0 + Math.random() * 1.4 });
    }
    for (var sp = smokeParticles.length - 1; sp >= 0; sp--) {
      var p = smokeParticles[sp];
      p.age += dt;
      var k = p.age / p.life;
      if (k >= 1) {
        if (mapGroup) mapGroup.remove(p.mesh);
        p.mesh.geometry.dispose(); p.mat.dispose();
        smokeParticles.splice(sp, 1);
      } else {
        p.mesh.position.y += dt * 2.3;
        p.mesh.position.x += dt * 1.0;
        var sc = 1 + k * 2.5;
        p.mesh.scale.set(sc, sc, sc);
        p.mat.opacity = (1 - k) * 0.42;
      }
    }

    updateChunkVisibility();
    updateMinimap();
  }

  function startFrontlineSession(setup) {
    if (!mapGroup || !window.FrontlineCombat || !window.FrontlineRules || !window.FrontlineAI) return;
    window.FrontlineCombat.init(mapGroup, destructibleHouses, {
      disableFogOfWar: false,
      onUnitLost: function (u) { window.FrontlineRules.onUnitLost(u); },
      onStructureEvent: function (evt, obj) {
        if (!window.GameUI) return;
        if (evt === "bridge_destroyed") window.GameUI.showToast("💥 " + obj.name + " đã bị phá sập! Đặc công có thể sửa.");
        else if (evt === "bridge_repaired") window.GameUI.showToast("🔧 Đặc công đã sửa xong " + obj.name + "!");
        else if (evt === "outpost_destroyed") window.GameUI.showToast("💥 Tiền đồn phát nổ!");
      }
    });
    window.FrontlineRules.startMatch(mapGroup, setup, function (result) {
      if (window.FrontlineControlsHud) window.FrontlineControlsHud.showResult(result);
    });
    window.FrontlineAI.init({
      aiVsAi: false,
      difficulty: setup.difficulty,
      personality: setup.personality
    });
  }

  function enter() {
    if (!window.Engine3D || !window.FrontlineMaterials || !D() || !Z()) return;
    exit();
    active = true;
    D().clearObstacles();
    if (D().clearForestSpots) D().clearForestSpots();
    howitzers = [];
    aircrafts = [];
    warships = [];
    destructibleHouses = [];
    fireLights = [];
    distantSmokes = [];
    smokeParticles = [];
    shoreFoams = [];
    pontoonBridges = [];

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
      topDown: false, aligned3D: true, coverBounds: true,
      background: 0x8fa3a8,
      acesToneMapping: true, toneExposure: 1.06,
      sunIntensity: 1.22, sunPos: { x: 140, y: 175, z: 95 },
      hemiIntensity: 0.72, hemiSky: 0xf2efe4, hemiGround: 0x4b533e,
      groundHalfX: d.HALF_W, groundHalfZ: d.HALF_H, maxPanX: d.HALF_W, maxPanZ: d.HALF_H,
      baseSpanX: d.MAP_W, baseSpanY: d.MAP_H, zoom: 0.48, maxZoom: 3.0,
      camNear: -2500, camFar: 4500,
      shadowRange: 175, fogColor: 0xb6bdb3, fogDensity: 0.00045, target: { x: 0, z: 0 }
    });

    var world = window.Engine3D.getWorldGroup();
    mapGroup = new THREE.Group();
    mapGroup.name = "frontline_full_map_v35";
    var M = window.FrontlineMaterials.get();

    waterMesh = Z().buildOuterScenery(mapGroup, M, shoreFoams);
    chunkSys = Z().createChunks(mapGroup, M);
    Z().buildRoadsAndCrossings(chunkSys.addToChunk, M, mapGroup, pontoonBridges);
    Z().buildHQs(chunkSys.addToChunk, M);
    Z().buildFiveTowns(chunkSys.addToChunk, M, destructibleHouses, fireLights, howitzers, distantSmokes);
    Z().buildBetweenTowns(chunkSys.addToChunk, M, destructibleHouses, distantSmokes);

    if (window.FrontlinePathfinding && window.FrontlinePathfinding.build) {
      window.FrontlinePathfinding.build();
    }
    if (window.BattleFX && window.BattleFX.init) {
      window.BattleFX.init(mapGroup);
    }

    if (window.FrontlineVehicles) {
      var a1 = window.FrontlineVehicles.createAircraft("helicopter", { orbitCx: 0, orbitCz: 0, orbitRx: 120, orbitRz: 75, flyY: 15, phase: 0 });
      var a2 = window.FrontlineVehicles.createAircraft("fighter", { orbitCx: 20, orbitCz: -20, orbitRx: 210, orbitRz: 130, flyY: 22, phase: 2.1 });
      var a3 = window.FrontlineVehicles.createAircraft("uav", { orbitCx: 120, orbitCz: -80, orbitRx: 80, orbitRz: 55, flyY: 17, phase: 4.2 });
      mapGroup.add(a1.root); mapGroup.add(a2.root); mapGroup.add(a3.root);
      aircrafts.push(a1, a2, a3);

      var w1 = window.FrontlineVehicles.createWarship({ x: -265, z: -125, rotY: 0.25, phase: 0 });
      var w2 = window.FrontlineVehicles.createWarship({ x: -255, z:   28, rotY: -0.12, phase: 2.2 });
      var w3 = window.FrontlineVehicles.createWarship({ x: -270, z:  150, rotY: 0.14, phase: 4.0 });
      mapGroup.add(w1.root); mapGroup.add(w2.root); mapGroup.add(w3.root);
      warships.push(w1, w2, w3);
    }

    world.add(mapGroup);
    buildMinimap();
    updateChunkVisibility();

    if (window.FrontlineControlsHud) {
      window.FrontlineControlsHud.init({
        onStartMatch: startFrontlineSession,
        onExit: function () {
          exit();
          if (window.WorldMap && window.WorldMap.enter) window.WorldMap.enter();
          else if (window.GameBase && window.GameBase.enter) window.GameBase.enter();
        }
      });
      window.Engine3D.setClickHandler(window.FrontlineControlsHud.onMapTap);
      window.FrontlineControlsHud.showBriefing("normal");
    }

    lastTime = performance.now();
    rafId = requestAnimationFrame(animateLoop);
  }

  function exit() {
    active = false;
    minimapDragging = false;
    if (minimapHoldTimer) { clearTimeout(minimapHoldTimer); minimapHoldTimer = null; }
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    if (window.FrontlineControlsHud) window.FrontlineControlsHud.clear();
    if (window.FrontlineRules) window.FrontlineRules.clear();
    if (window.FrontlineCombat) window.FrontlineCombat.clear();
    if (window.FrontlineAI) window.FrontlineAI.clear();
    if (window.FrontlinePathfinding) window.FrontlinePathfinding.clear();
    if (window.BattleFX) window.BattleFX.clear();
    if (minimapWrap && minimapWrap.parentNode) minimapWrap.parentNode.removeChild(minimapWrap);
    minimapWrap = null; minimapCanvas = null; minimapToggleBtn = null; minimapCtx = null; minimapBg = null;
    if (mapGroup && mapGroup.parent) {
      mapGroup.parent.remove(mapGroup);
      if (window.Engine3D && window.Engine3D.disposeObject3D) window.Engine3D.disposeObject3D(mapGroup);
    }
    mapGroup = null;
    chunkSys = null;
    howitzers = [];
    aircrafts = [];
    warships = [];
    destructibleHouses = [];
    fireLights = [];
    distantSmokes = [];
    smokeParticles = [];
    shoreFoams = [];
    pontoonBridges = [];
  }

  return { enter: enter, exit: exit, isActive: function () { return active; } };
})();