// Chế độ Thử Chiến Đấu (Test Mode) cho Map Ven Biển 4x - File 5/14
// - Bật/tắt bằng công tắc window.GameConfig.TEST_MODE.ENABLED
// - Đủ 18 binh chủng & ICBM cho cả 2 phe; chọn Tấn công hoặc Phòng thủ
// - Hoàn toàn tách biệt file lưu: không trừ quân, không thưởng, không đổi chiếm đóng
// - Hiển thị bộ đếm FPS & tổng số đơn vị trên chiến trường
window.BattleTestMode = (function () {
  var active = false;
  var testWarehouse = {};
  var fpsFrames = 0;
  var fpsAccum = 0;
  var currentFps = 60;
  var hudEl = null;

  var gridOverlayEnabled = false;
  var gridOverlayGroup = null;
  var gridBtnEl = null;

  function clearGridOverlay() {
    if (gridOverlayGroup && gridOverlayGroup.parent) {
      gridOverlayGroup.parent.remove(gridOverlayGroup);
      if (window.Engine3D && window.Engine3D.disposeObject3D) {
        window.Engine3D.disposeObject3D(gridOverlayGroup);
      }
    }
    gridOverlayGroup = null;
  }

  function buildGridOverlay() {
    clearGridOverlay();
    if (!gridOverlayEnabled || !active || !window.BattlePathfinding || !window.BattlePathfinding.getGridDebugInfo || !window.Engine3D) return;
    var info = window.BattlePathfinding.getGridDebugInfo();
    if (!info || !info.gridLand) return;

    var world = window.Engine3D.getWorldGroup();
    gridOverlayGroup = new THREE.Group();
    gridOverlayGroup.name = "test_grid_walkable_overlay";

    var total = info.cols * info.rows;
    var cellGeo = new THREE.PlaneGeometry(info.cellSize * 0.88, info.cellSize * 0.88);
    cellGeo.rotateX(-Math.PI / 2);
    var inst = new THREE.InstancedMesh(
      cellGeo,
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.36, depthWrite: false }),
      total
    );
    var dummy = new THREE.Object3D();
    var cWalk = new THREE.Color(0x22c55e);
    var cBridge = new THREE.Color(0x38bdf8);
    var cBlock = new THREE.Color(0xef4444);

    for (var r = 0; r < info.rows; r++) {
      for (var c = 0; c < info.cols; c++) {
        var idx = r * info.cols + c;
        var wx = -info.halfW + (c + 0.5) * info.cellSize;
        var wz = -info.halfH + (r + 0.5) * info.cellSize;
        var wy = (window.BattleMap && window.BattleMap.getHeightAt) ? window.BattleMap.getHeightAt(wx, wz) + 0.35 : 0.5;
        dummy.position.set(wx, wy, wz);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
        var val = info.gridLand[idx];
        inst.setColorAt(idx, val === 2 ? cBridge : (val === 1 ? cWalk : cBlock));
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    gridOverlayGroup.add(inst);
    world.add(gridOverlayGroup);
  }

  function toggleGridOverlay() {
    gridOverlayEnabled = !gridOverlayEnabled;
    if (gridBtnEl) gridBtnEl.classList.toggle("active", gridOverlayEnabled);
    if (gridOverlayEnabled) buildGridOverlay();
    else clearGridOverlay();
  }

  var debugEnabled = false;
  var debugGroup = null;
  var debugBtnEl = null;
  var debugTimer = 0;

  function clearDebugGroup() {
    if (debugGroup && debugGroup.parent) {
      debugGroup.parent.remove(debugGroup);
      if (window.Engine3D && window.Engine3D.disposeObject3D) {
        window.Engine3D.disposeObject3D(debugGroup);
      }
    }
    debugGroup = null;
  }

  function rebuildDebugVisuals() {
    clearDebugGroup();
    if (!debugEnabled || !active || !window.Engine3D || !window.Engine3D.getWorldGroup) return;
    var world = window.Engine3D.getWorldGroup();
    debugGroup = new THREE.Group();
    debugGroup.name = "test_debug_overlay";

    // 1. Vẽ vòng va chạm vật cản cứng (màu cam)
    if (window.BattleMap && window.BattleMap.getStaticObstacles) {
      var obs = window.BattleMap.getStaticObstacles();
      var obMat = new THREE.MeshBasicMaterial({ color: 0xf97316, side: THREE.DoubleSide, transparent: true, opacity: 0.75, depthTest: false });
      for (var o = 0; o < obs.length; o++) {
        var ob = obs[o];
        var oy = window.BattleMap.getHeightAt ? window.BattleMap.getHeightAt(ob.x, ob.z) + 0.5 : 1.0;
        var ring = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.5, ob.radius - 0.35), ob.radius, 20), obMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(ob.x, oy, ob.z);
        ring.renderOrder = 30;
        debugGroup.add(ring);
      }
    }

    // 2. Vẽ vòng va chạm đơn vị (xanh lá = ta, đỏ = địch) & đường đi tới mục tiêu (vàng)
    if (window.BattleUnits && window.BattleUnits.getAll) {
      var all = window.BattleUnits.getAll();
      var pMat = new THREE.MeshBasicMaterial({ color: 0x4ade80, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthTest: false });
      var eMat = new THREE.MeshBasicMaterial({ color: 0xf87171, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthTest: false });
      var lineMat = new THREE.LineBasicMaterial({ color: 0xfef08a, depthTest: false });

      for (var i = 0; i < all.length; i++) {
        var u = all[i];
        if (!u.alive || u.isMine) continue;
        var r = u.radius || 1.6;
        var uy = u.isAir ? (u.flyHeight || 8) : ((u.baseY || 0) + 0.45);
        var uRing = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.3, r - 0.25), r, 16), u.team === "player" ? pMat : eMat);
        uRing.rotation.x = -Math.PI / 2;
        uRing.position.set(u.x, uy, u.z);
        uRing.renderOrder = 31;
        debugGroup.add(uRing);

        var goal = u.moveTarget || u.aiMoveGoal;
        if (goal && !u.isBuilding) {
          var gy = u.isAir ? uy : ((window.BattleMap && window.BattleMap.getHeightAt) ? window.BattleMap.getHeightAt(goal.x, goal.z) + 0.45 : 0.6);
          var pts = [new THREE.Vector3(u.x, uy, u.z), new THREE.Vector3(goal.x, gy, goal.z)];
          var line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat);
          line.renderOrder = 32;
          debugGroup.add(line);
        }
      }
    }
    world.add(debugGroup);
  }

  function toggleDebugOverlay() {
    debugEnabled = !debugEnabled;
    if (debugBtnEl) debugBtnEl.classList.toggle("active", debugEnabled);
    if (debugEnabled) rebuildDebugVisuals();
    else clearDebugGroup();
  }


  function isEnabled() {
    var cfg = window.GameConfig && window.GameConfig.TEST_MODE;
    return Boolean(cfg && cfg.ENABLED);
  }

  function isActive() {
    return active;
  }

  function resetTestWarehouse() {
    testWarehouse = {};
    var allowed = (window.GameConfig && window.GameConfig.BATTLE && window.GameConfig.BATTLE.ALLOWED_UNITS) || [];
    for (var i = 0; i < allowed.length; i++) {
      testWarehouse[allowed[i]] = 30;
    }
    testWarehouse.icbm_missile = 10;
  }

  function getTestUnitCount(uid) {
    return Math.max(0, Math.floor(testWarehouse[uid] || 0));
  }

  function consumeTestUnit(uid) {
    if (getTestUnitCount(uid) <= 0) return false;
    testWarehouse[uid]--;
    return true;
  }

  function buildFullArmySelection() {
    return {
      infantry: 4, commando: 2, engineer: 2,
      apc: 2, tank: 3, heavy_tank: 2,
      howitzer: 2, spg: 2, mlrs: 2, aa_gun: 2,
      uav: 2, helicopter: 2, fighter: 2,
      landing_craft: 2, patrol_boat: 2, warship: 2, submarine: 2, destroyer: 1, aircraft_carrier: 1, aircraft_carrier: 1
    };
  }

  var MAP_NAMES = {
    coastal: "Ven Biển 4x",
    archipelago: "Quần Đảo 4x",
    combined: "Tổng Hợp 4x",
    land: "Nội Lục 4x"
  };

  function buildTestCountry(terrainType) {
    var t = terrainType || "coastal";
    return {
      id: "test_" + t,
      name: "Chiến trường " + (MAP_NAMES[t] || t) + " (Thử nghiệm)",
      tier: "superpower",
      tierLabel: "Thử nghiệm",
      terrain: t,
      terrainLabel: MAP_NAMES[t] || t,
      aiStyle: "naval_air",
      layeredDefense: true,
      icbmInterceptChance: 0.35,
      enemyPoints: 80,
      enemyForce: {
        infantry: 6, commando: 3, engineer: 2,
        apc: 3, tank: 4, heavy_tank: 2,
        howitzer: 2, spg: 2, mlrs: 2, aa_gun: 3,
        uav: 2, helicopter: 2, fighter: 2,
        patrol_boat: 2, warship: 2, submarine: 2, destroyer: 1, aircraft_carrier: 1,
        bunker: 5, at_gun: 4, mine: 10, base: 2
      },
      enemyReserve: {
        infantry: 6, commando: 2, apc: 2, tank: 3, heavy_tank: 2,
        mlrs: 1, helicopter: 2, fighter: 2, warship: 1
      },
      capitalHp: 3500,
      reward: { money: 0, steel: 0, oil: 0, manpower: 0 }
    };
  }

  function start(mode, terrainType) {
    if (!isEnabled() || !window.GameBattle) return;
    var t = terrainType || "coastal";
    active = true;
    resetTestWarehouse();
    fpsFrames = 0;
    fpsAccum = 0;

    hudEl = document.getElementById("test-perf-hud");
    if (hudEl) hudEl.classList.remove("hidden");
    debugBtnEl = document.getElementById("btn-test-debug");
    if (debugBtnEl) {
      debugBtnEl.classList.remove("hidden");
      debugBtnEl.classList.toggle("active", debugEnabled);
      debugBtnEl.onclick = function (e) { e.stopPropagation(); toggleDebugOverlay(); };
    }
    gridBtnEl = document.getElementById("btn-test-grid");
    if (gridBtnEl) {
      gridBtnEl.classList.remove("hidden");
      gridBtnEl.classList.toggle("active", gridOverlayEnabled);
      gridBtnEl.onclick = function (e) { e.stopPropagation(); toggleGridOverlay(); };
    }

    var testCountry = buildTestCountry(t);
    var army = buildFullArmySelection();

    if (mode === "defense") {
      var alertInfo = {
        kind: "territory",
        targetName: "Phòng tuyến " + (MAP_NAMES[t] || t) + " (Thử nghiệm)",
        terrain: t,
        aiStyle: "blitz",
        countryCfg: testCountry,
        enemyForce: testCountry.enemyForce,
        enemyReserve: testCountry.enemyReserve
      };
      window.GameBattle.startDefense(alertInfo, {
        army: army,
        fromGarrison: false,
        hasLocalMilitia: false,
        isTestMode: true
      });
    } else {
      window.GameBattle.start(testCountry, army, { isTestMode: true });
    }
  }

  function stop() {
    active = false;
    if (hudEl) hudEl.classList.add("hidden");
    if (debugBtnEl) debugBtnEl.classList.add("hidden");
    if (gridBtnEl) gridBtnEl.classList.add("hidden");
    debugEnabled = false;
    gridOverlayEnabled = false;
    clearDebugGroup();
    clearGridOverlay();
  }

  function updatePerf(dtRealSec) {
    if (!active) return;
    if (!hudEl) hudEl = document.getElementById("test-perf-hud");
    if (!hudEl) return;

    if (debugEnabled) {
      debugTimer += dtRealSec;
      if (debugTimer >= 0.25) { debugTimer = 0; rebuildDebugVisuals(); }
    }
    fpsFrames++;
    fpsAccum += dtRealSec;
    if (fpsAccum >= 0.4) {
      currentFps = Math.round(fpsFrames / fpsAccum);
      fpsFrames = 0;
      fpsAccum = 0;

      var unitCount = 0;
      if (window.BattleUnits && window.BattleUnits.getAll) {
        var all = window.BattleUnits.getAll();
        for (var i = 0; i < all.length; i++) {
          if (all[i].alive && !all[i].isMine) unitCount++;
        }
      }
      hudEl.textContent = "FPS: " + currentFps + " • Đơn vị: " + unitCount + " (TEST)";
    }
  }

  return {
    isEnabled: isEnabled,
    isActive: isActive,
    getTestUnitCount: getTestUnitCount,
    consumeTestUnit: consumeTestUnit,
    start: start,
    stop: stop,
    updatePerf: updatePerf
  };
})();
