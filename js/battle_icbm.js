// Hệ thống tên lửa đạn đạo ICBM trong trận đánh (Giai đoạn 5B + Âm thanh Web Audio + Tối ưu bộ nhớ GPU):
// - Đặt trực tiếp xe bệ phóng ICBM 8 trục trong Vùng Bộ, dựng ống phóng -> khai hỏa bay vút lên -> rơi xuống nổ
// - Tối đa 2 quả mỗi trận (người chơi có thể chỉnh lên 3 quả), trừ trực tiếp từ kho Quân khu
// - Chỉ được bắn vào quốc gia đã trinh sát UAV (hoặc khi phòng thủ lãnh thổ/Quân khu của ta)
// - Chạm chọn điểm nổ -> đếm ngược 8 giây, hai lần phóng cách nhau 60 giây
// - Siêu cường có tỷ lệ đánh chặn trên không trước khi đầu đạn chạm đất
// - Tự động giải phóng geometry, material & CanvasTexture đếm ngược sau mỗi vụ nổ và khi rời trận
window.BattleICBM = (function () {
  var MAX_PREF_KEY = "dai_chien_luoc_icbm_max_v1";

  var icbmGroup = null;
  var activeCountry = null;
  var isDefenseBattle = false;
  var isCountryScoutedFlag = false;

  var placingVehicleMode = false;
  var deployedVehicle = null;
  var targetingMode = false;
  var firedCount = 0;
  var maxPerBattle = 2;
  var cooldownSec = 0;

  var activeStrikes = [];
  var launchPlumes = [];
  var mushroomClouds = [];
  var flashAlpha = 0;
  var flashEl = null;

  function disposeNode(node) {
    if (!node) return;
    if (window.Engine3D && window.Engine3D.disposeObject3D) {
      window.Engine3D.disposeObject3D(node);
    }
  }

  function getCfg() {
    var c = (window.GameConfig && window.GameConfig.ICBM) || {};
    return {
      defaultMax: c.MAX_PER_BATTLE || 2,
      maxCap: c.MAX_PER_BATTLE_CAP || 3,
      countdownSec: typeof c.COUNTDOWN_SEC === "number" ? c.COUNTDOWN_SEC : 8.0,
      cooldownSec: typeof c.COOLDOWN_SEC === "number" ? c.COOLDOWN_SEC : 60.0,
      blastRadius: typeof c.BLAST_RADIUS === "number" ? c.BLAST_RADIUS : 18.0,
      infantryRatio: typeof c.INFANTRY_DAMAGE_RATIO === "number" ? c.INFANTRY_DAMAGE_RATIO : 1.0,
      armorFortRatio: typeof c.ARMOR_FORT_DAMAGE_RATIO === "number" ? c.ARMOR_FORT_DAMAGE_RATIO : 0.60,
      capitalMaxRatio: typeof c.CAPITAL_MAX_DAMAGE_RATIO === "number" ? c.CAPITAL_MAX_DAMAGE_RATIO : 0.25,
      airRatio: typeof c.AIR_DAMAGE_RATIO === "number" ? c.AIR_DAMAGE_RATIO : 0.75,
      defaultInterceptChance: typeof c.SUPERPOWER_INTERCEPT_CHANCE === "number" ? c.SUPERPOWER_INTERCEPT_CHANCE : 0.40,
      requireScouted: c.REQUIRE_SCOUTED !== false
    };
  }

  function getConfiguredMaxPerBattle() {
    var cfg = getCfg();
    try {
      var saved = parseInt(localStorage.getItem(MAX_PREF_KEY), 10);
      if (saved >= 2 && saved <= cfg.maxCap) return saved;
    } catch (e) {
      // Bỏ qua nếu trình duyệt chặn localStorage
    }
    return cfg.defaultMax;
  }

  function setConfiguredMaxPerBattle(val) {
    var cfg = getCfg();
    var next = Math.max(2, Math.min(cfg.maxCap, Math.floor(Number(val) || cfg.defaultMax)));
    maxPerBattle = next;
    try {
      localStorage.setItem(MAX_PREF_KEY, String(next));
    } catch (e) {
      // Bỏ qua lỗi lưu
    }
    return next;
  }

  function toggleMaxPerBattle() {
    var cur = getConfiguredMaxPerBattle();
    var cfg = getCfg();
    var next = cur >= cfg.maxCap ? 2 : cur + 1;
    return setConfiguredMaxPerBattle(next);
  }

  function init(parentGroup, countryCfg, options) {
    clear();
    if (!parentGroup) return;

    var opts = options || {};
    activeCountry = countryCfg || null;
    isDefenseBattle = Boolean(opts.isDefense);
    isCountryScoutedFlag = (isDefenseBattle || (window.BattleTestMode && window.BattleTestMode.isActive && window.BattleTestMode.isActive()))
      ? true
      : Boolean(
          countryCfg &&
          window.GameState &&
          window.GameState.isCountryScouted &&
          window.GameState.isCountryScouted(countryCfg.id)
        );

    maxPerBattle = getConfiguredMaxPerBattle();
    firedCount = 0;
    cooldownSec = 0;
    placingVehicleMode = false;
    deployedVehicle = null;
    targetingMode = false;
    activeStrikes = [];
    launchPlumes = [];
    mushroomClouds = [];
    flashAlpha = 0;

    flashEl = document.getElementById("icbm-flash-overlay");
    if (flashEl) {
      flashEl.style.opacity = "0";
      flashEl.classList.add("hidden");
    }

    icbmGroup = new THREE.Group();
    icbmGroup.name = "battle_icbm_group";
    parentGroup.add(icbmGroup);
  }

  function clear() {
    if (icbmGroup) {
      if (icbmGroup.parent) {
        icbmGroup.parent.remove(icbmGroup);
      }
      disposeNode(icbmGroup);
    }
    icbmGroup = null;
    deployedVehicle = null;
    placingVehicleMode = false;
    activeStrikes = [];
    launchPlumes = [];
    mushroomClouds = [];
    targetingMode = false;
    flashAlpha = 0;
    if (flashEl) {
      flashEl.style.opacity = "0";
      flashEl.classList.add("hidden");
    }
  }

  function getStockCount() {
    if (window.BattleTestMode && window.BattleTestMode.isActive && window.BattleTestMode.isActive()) {
      return window.BattleTestMode.getTestUnitCount("icbm_missile");
    }
    if (!window.GameState || !window.GameState.getAvailableArmyCount) return 0;
    return window.GameState.getAvailableArmyCount("icbm_missile");
  }

  function getRemainingLimit() {
    return Math.max(0, maxPerBattle - firedCount);
  }

  function checkCanLaunch() {
    var cfg = getCfg();
    if (cfg.requireScouted && !isCountryScoutedFlag && !isDefenseBattle) {
      return { ok: false, reason: "Chỉ được bắn ICBM vào nước đã trinh sát bằng UAV trước trận!" };
    }
    if (getRemainingLimit() <= 0) {
      return { ok: false, reason: "Đã dùng hết giới hạn " + maxPerBattle + " quả ICBM trong trận này!" };
    }
    if (getStockCount() <= 0) {
      return { ok: false, reason: "Kho Quân khu đã hết Tên lửa ICBM!" };
    }
    if (cooldownSec > 0.05) {
      return { ok: false, reason: "Đang nạp bệ phóng ICBM, chờ thêm " + Math.ceil(cooldownSec) + " giây." };
    }
    return { ok: true, reason: "" };
  }

  function hasDeployedVehicle() {
    return Boolean(deployedVehicle);
  }

  function isPlacingVehicle() {
    return placingVehicleMode;
  }

  function setPlacingVehicle(enabled) {
    if (!enabled) {
      placingVehicleMode = false;
      return false;
    }
    if (getRemainingLimit() <= 0) {
      placingVehicleMode = false;
      if (window.GameUI) window.GameUI.showToast("Đã dùng hết giới hạn " + maxPerBattle + " quả ICBM trong trận này!");
      return false;
    }
    if (getStockCount() <= 0) {
      placingVehicleMode = false;
      if (window.GameUI) window.GameUI.showToast("Kho Quân khu đã hết Tên lửa ICBM!");
      return false;
    }
    targetingMode = false;
    placingVehicleMode = true;
    if (window.GameUI) {
      window.GameUI.showToast("🚚 Chạm vào Vùng Bộ (màu xanh lá) để đặt xe bệ phóng ICBM!");
    }
    return true;
  }

  function placeVehicleAt(x, z) {
    if (!icbmGroup) return false;
    if (window.BattleMap && window.BattleMap.isInsideDeployZone && !window.BattleMap.isInsideDeployZone(x, z, "infantry")) {
      if (window.GameUI) {
        window.GameUI.showToast("Hãy đặt xe bệ phóng ICBM bên trong Vùng Bộ (màu xanh lá)!");
      }
      return false;
    }

    var clamped = (window.BattleMap && window.BattleMap.clampToDeployZone)
      ? window.BattleMap.clampToDeployZone(x, z, 3.2, "infantry")
      : { x: x, z: z };
    var baseY = (window.BattleMap && window.BattleMap.getHeightAt)
      ? window.BattleMap.getHeightAt(clamped.x, clamped.z)
      : ((window.BattleMap && window.BattleMap.hasWater && window.BattleMap.hasWater()) ? 0.28 : 0.02);
    var rotY = Math.PI / 2;
    var scale = 0.86;
    var launchX = clamped.x - 4.5 * scale;
    var launchZ = clamped.z;

    if (!deployedVehicle) {
      var root = new THREE.Group();
      root.position.set(clamped.x, baseY, clamped.z);

      var truck = (window.VehicleModels && window.VehicleModels.createVehicle)
        ? window.VehicleModels.createVehicle("icbm")
        : new THREE.Mesh(
            new THREE.BoxGeometry(2.4, 1.8, 9.5),
            new THREE.MeshLambertMaterial({ color: 0x454f38 })
          );
      truck.scale.set(scale, scale, scale);
      truck.rotation.y = rotY;
      root.add(truck);

      var teamRing = new THREE.Mesh(
        new THREE.RingGeometry(4.6, 5.2, 28),
        new THREE.MeshBasicMaterial({
          color: 0xfb923c,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      teamRing.rotation.x = -Math.PI / 2;
      teamRing.position.y = 0.09;
      root.add(teamRing);

      icbmGroup.add(root);
      deployedVehicle = {
        root: root,
        truck: truck,
        launcherPivot: (truck.userData && truck.userData.launcherPivot) ? truck.userData.launcherPivot : null,
        teamRing: teamRing,
        x: clamped.x,
        y: baseY,
        z: clamped.z,
        launchX: launchX,
        launchZ: launchZ,
        rotY: rotY,
        tubeAngle: 0,
        targetTubeAngle: 0
      };
    } else {
      deployedVehicle.x = clamped.x;
      deployedVehicle.y = baseY;
      deployedVehicle.z = clamped.z;
      deployedVehicle.launchX = launchX;
      deployedVehicle.launchZ = launchZ;
      deployedVehicle.root.position.set(clamped.x, baseY, clamped.z);
    }

    placingVehicleMode = false;
    if (window.GameAudio && window.GameAudio.playVehicle) {
      window.GameAudio.playVehicle();
    }
    if (window.BattleFX) {
      window.BattleFX.spawnOrderMarker({ x: clamped.x, z: clamped.z }, false);
    }
    if (window.GameUI) {
      window.GameUI.showToast("🚚 Đã triển khai xe bệ phóng ICBM! Bấm ☢️ ICBM để chọn điểm nổ.");
    }
    return true;
  }

  function isTargeting() {
    return targetingMode;
  }

  function setTargeting(enabled) {
    if (!enabled) {
      targetingMode = false;
      return false;
    }
    if (!deployedVehicle) {
      return setPlacingVehicle(true);
    }
    var check = checkCanLaunch();
    if (!check.ok) {
      targetingMode = false;
      if (window.GameUI) window.GameUI.showToast(check.reason);
      return false;
    }
    placingVehicleMode = false;
    targetingMode = true;
    if (window.GameUI) {
      window.GameUI.showToast("☢️ Chạm điểm bất kỳ trên chiến trường để phóng ICBM từ xe (trúng cả quân ta)!");
    }
    return true;
  }

  function createCountdownSprite() {
    var c = document.createElement("canvas");
    c.width = 256;
    c.height = 96;
    var tex = new THREE.CanvasTexture(c);
    tex.userData = { disposable: true };
    var mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    var sp = new THREE.Sprite(mat);
    sp.scale.set(11.0, 4.1, 1);
    return { sprite: sp, canvas: c, ctx: c.getContext("2d"), tex: tex };
  }

  function updateCountdownSprite(labelObj, text, subText, borderColor) {
    if (!labelObj) return;
    var ctx = labelObj.ctx;
    ctx.clearRect(0, 0, 256, 96);
    ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
    ctx.fillRect(8, 8, 240, 80);
    ctx.strokeStyle = borderColor || "#ef4444";
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, 240, 80);

    ctx.fillStyle = "#fef08a";
    ctx.font = "bold 30px system-ui, -apple-system, Roboto, Noto Sans, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 128, 36);

    ctx.fillStyle = "#fca5a5";
    ctx.font = "bold 17px system-ui, -apple-system, Roboto, Noto Sans, Arial, sans-serif";
    ctx.fillText(subText || "VÙNG NỔ ICBM", 128, 68);
    labelObj.tex.needsUpdate = true;
  }

  function createMissileMesh() {
    var g = new THREE.Group();
    var bodyMat = new THREE.MeshLambertMaterial({ color: 0x3b4834 });
    var noseMat = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
    var finMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    var flameMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    var flameOuterMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.9 });

    var body = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.56, 6.6, 10), bodyMat);
    body.position.y = 0;
    g.add(body);

    var nose = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.1, 10), noseMat);
    nose.position.y = 4.35;
    g.add(nose);

    var fin1 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.25, 0.14), finMat);
    fin1.position.y = -2.6;
    g.add(fin1);
    var fin2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.25, 2.2), finMat);
    fin2.position.y = -2.6;
    g.add(fin2);

    var flameInner = new THREE.Mesh(new THREE.ConeGeometry(0.44, 3.8, 8), flameMat);
    flameInner.rotation.x = Math.PI;
    flameInner.position.y = -5.2;
    g.add(flameInner);

    var flameOuter = new THREE.Mesh(new THREE.ConeGeometry(0.76, 6.2, 8), flameOuterMat);
    flameOuter.rotation.x = Math.PI;
    flameOuter.position.y = -6.3;
    g.add(flameOuter);

    g.userData.flameInner = flameInner;
    g.userData.flameOuter = flameOuter;
    return g;
  }

  function createInterceptorMesh() {
    var g = new THREE.Group();
    var bodyMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    var flameMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });

    var body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 3.2, 8), bodyMat);
    body.rotation.x = Math.PI / 2;
    g.add(body);

    var flame = new THREE.Mesh(new THREE.ConeGeometry(0.3, 2.4, 6), flameMat);
    flame.rotation.x = -Math.PI / 2;
    flame.position.z = -2.6;
    g.add(flame);

    return g;
  }

  function spawnLaunchPlume(x, z) {
    if (!icbmGroup) return;
    if (window.GameAudio && window.GameAudio.playICBMLaunch) {
      window.GameAudio.playICBMLaunch();
    }

    var groundY = (window.BattleMap && window.BattleMap.getHeightAt) ? window.BattleMap.getHeightAt(x, z) : 0.2;
    var root = new THREE.Group();
    root.position.set(x, groundY + 0.15, z);

    var ringMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    var ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.8, 24), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.12;
    root.add(ring);

    var fireMat = new THREE.MeshBasicMaterial({
      color: 0xff7b00,
      transparent: true,
      opacity: 0.92,
      depthWrite: false
    });
    var fireBall = new THREE.Mesh(new THREE.SphereGeometry(2.1, 10, 8), fireMat);
    fireBall.position.y = 1.6;
    root.add(fireBall);

    var smokeMat = new THREE.MeshLambertMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.82
    });
    var smokeCloud = new THREE.Mesh(new THREE.SphereGeometry(2.8, 10, 8), smokeMat);
    smokeCloud.scale.set(1.4, 0.72, 1.4);
    smokeCloud.position.y = 1.4;
    root.add(smokeCloud);

    icbmGroup.add(root);
    launchPlumes.push({
      root: root,
      ring: ring,
      fireBall: fireBall,
      smokeCloud: smokeCloud,
      mats: [ringMat, fireMat, smokeMat],
      age: 0,
      life: 3.4
    });

    if (window.BattleFX) {
      window.BattleFX.spawnExplosion({ x: x, y: 1.2, z: z }, "artillery");
    }
    if (window.Engine3D && window.Engine3D.shake) {
      window.Engine3D.shake(1.15, 0.45);
    }
  }

  function triggerWhiteFlash() {
    flashAlpha = 0.96;
    if (!flashEl) flashEl = document.getElementById("icbm-flash-overlay");
    if (flashEl) {
      flashEl.classList.remove("hidden");
      flashEl.style.opacity = "0.96";
    }
  }

  function spawnMushroomCloud(x, z, blastRadius) {
    if (!icbmGroup) return;
    var cloudY = (window.BattleMap && window.BattleMap.getHeightAt) ? window.BattleMap.getHeightAt(x, z) : 0.15;
    var root = new THREE.Group();
    root.position.set(x, cloudY + 0.15, z);

    var fireballMat = new THREE.MeshBasicMaterial({
      color: 0xfff3b0,
      transparent: true,
      opacity: 0.94,
      depthWrite: false
    });
    var fireball = new THREE.Mesh(new THREE.SphereGeometry(3.2, 14, 12), fireballMat);
    fireball.position.y = 2.6;
    root.add(fireball);

    var stemMat = new THREE.MeshLambertMaterial({
      color: 0x6b7280,
      transparent: true,
      opacity: 0.84
    });
    var stem = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.6, 12.0, 12), stemMat);
    stem.position.y = 6.0;
    root.add(stem);

    var collar = new THREE.Mesh(new THREE.TorusGeometry(4.2, 1.1, 8, 18), stemMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 6.5;
    root.add(collar);

    var capMat = new THREE.MeshLambertMaterial({
      color: 0x4b5563,
      transparent: true,
      opacity: 0.9
    });
    var cap = new THREE.Mesh(new THREE.SphereGeometry(7.2, 16, 12), capMat);
    cap.position.y = 14.0;
    root.add(cap);

    var glowMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.85,
      depthWrite: false
    });
    var capGlow = new THREE.Mesh(new THREE.SphereGeometry(5.8, 14, 10), glowMat);
    capGlow.position.y = 12.6;
    root.add(capGlow);

    var swMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    var shockwave = new THREE.Mesh(new THREE.RingGeometry(0.7, 1.0, 32), swMat);
    shockwave.rotation.x = -Math.PI / 2;
    shockwave.position.y = 0.25;
    root.add(shockwave);

    icbmGroup.add(root);
    mushroomClouds.push({
      root: root,
      fireball: fireball,
      stem: stem,
      collar: collar,
      cap: cap,
      capGlow: capGlow,
      shockwave: shockwave,
      mats: [fireballMat, stemMat, capMat, glowMat, swMat],
      blastRadius: blastRadius || 18.0,
      age: 0,
      life: 11.5
    });
  }

  function applyBlastDamage(x, z, blastRadius) {
    if (!window.BattleUnits || !window.BattleUnits.getAll) return;
    var cfg = getCfg();
    var all = window.BattleUnits.getAll();
    var enemyKilled = 0;
    var playerHit = 0;

    for (var i = 0; i < all.length; i++) {
      var u = all[i];
      if (!u.alive) continue;

      var dx = u.x - x;
      var dz = u.z - z;
      var dist = Math.sqrt(dx * dx + dz * dz);
      if (dist > blastRadius + (u.radius || 1.5)) continue;

      if (u.isMine) {
        u.alive = false;
        if (u.root) u.root.visible = false;
        continue;
      }

      var dmg = 0;
      if (u.type === "capital" || u.type === "player_hq") {
        dmg = Math.round(u.maxHp * cfg.capitalMaxRatio);
      } else if (u.category === "infantry") {
        dmg = Math.ceil(u.maxHp * cfg.infantryRatio) + 10;
      } else if (u.isAir) {
        dmg = Math.round(u.maxHp * cfg.airRatio);
      } else {
        dmg = Math.round(u.maxHp * cfg.armorFortRatio);
      }

      if (u.team === "player") playerHit++;
      if (window.BattleUnits.applyDirectDamage) {
        var wasAlive = u.alive;
        window.BattleUnits.applyDirectDamage(u, dmg);
        if (wasAlive && !u.alive && u.team === "enemy") enemyKilled++;
      } else {
        u.hp = Math.max(0, u.hp - dmg);
      }
    }

    if (window.GameUI) {
      var msg = "☢️ ICBM phát nổ! Tiêu diệt " + enemyKilled + " mục tiêu địch";
      if (playerHit > 0) msg += " (cảnh báo: " + playerHit + " đơn vị quân ta cũng trúng đòn!)";
      else msg += "!";
      window.GameUI.showToast(msg);
    }
  }

  function launchAt(x, z) {
    if (!deployedVehicle) {
      setPlacingVehicle(true);
      return false;
    }

    var check = checkCanLaunch();
    if (!check.ok) {
      targetingMode = false;
      if (window.GameUI) window.GameUI.showToast(check.reason);
      return false;
    }

    var icbmConsumed = (window.BattleTestMode && window.BattleTestMode.isActive && window.BattleTestMode.isActive())
      ? window.BattleTestMode.consumeTestUnit("icbm_missile")
      : (window.GameState && window.GameState.consumeSingleUnitForBattle("icbm_missile"));
    if (!icbmConsumed) {
      targetingMode = false;
      if (window.GameUI) window.GameUI.showToast("Kho Quân khu đã hết Tên lửa ICBM!");
      return false;
    }

    var cfg = getCfg();
    var clamped = (window.BattleMap && window.BattleMap.clampToMap)
      ? window.BattleMap.clampToMap(x, z, 3.0)
      : { x: x, z: z };

    targetingMode = false;
    firedCount++;
    cooldownSec = cfg.cooldownSec;

    var interceptChance = 0;
    if (!isDefenseBattle && activeCountry && (activeCountry.tier === "superpower" || activeCountry.icbmInterceptChance > 0)) {
      interceptChance = typeof activeCountry.icbmInterceptChance === "number"
        ? activeCountry.icbmInterceptChance
        : cfg.defaultInterceptChance;
    }
    if (window.BattleObjectives && window.BattleObjectives.hasRadar && window.BattleObjectives.hasRadar("player")) {
      interceptChance = 0;
    }
    var willIntercept = interceptChance > 0 && Math.random() < interceptChance;

    var targetY = (window.BattleMap && window.BattleMap.getHeightAt) ? window.BattleMap.getHeightAt(clamped.x, clamped.z) : 0.22;
    var markerGroup = new THREE.Group();
    markerGroup.position.set(clamped.x, targetY + 0.25, clamped.z);

    var fillMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.22,
      depthWrite: false
    });
    var fillDisk = new THREE.Mesh(new THREE.CircleGeometry(cfg.blastRadius, 36), fillMat);
    fillDisk.rotation.x = -Math.PI / 2;
    markerGroup.add(fillDisk);

    var ringMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    var outerRing = new THREE.Mesh(new THREE.RingGeometry(cfg.blastRadius - 0.55, cfg.blastRadius, 36), ringMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.04;
    markerGroup.add(outerRing);

    var crossMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, depthWrite: false });
    var crossA = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.32), crossMat);
    crossA.rotation.x = -Math.PI / 2;
    crossA.position.y = 0.06;
    markerGroup.add(crossA);
    var crossB = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 4.2), crossMat);
    crossB.rotation.x = -Math.PI / 2;
    crossB.position.y = 0.06;
    markerGroup.add(crossB);

    var labelObj = createCountdownSprite();
    labelObj.sprite.position.set(0, 4.5, 0);
    updateCountdownSprite(labelObj, "ICBM: " + Math.ceil(cfg.countdownSec) + "s", "TRÁNH KHỎI VÙNG ĐỎ!", "#ef4444");
    markerGroup.add(labelObj.sprite);

    var missileMesh = createMissileMesh();
    missileMesh.visible = false;
    icbmGroup.add(missileMesh);
    icbmGroup.add(markerGroup);

    var cap = window.BattleUnits && window.BattleUnits.getCapital ? window.BattleUnits.getCapital() : null;
    var intOrigin = cap ? { x: cap.x, y: 4.5, z: cap.z } : { x: 42, y: 4.5, z: 0 };

    deployedVehicle.targetTubeAngle = -Math.PI * 0.5;

    activeStrikes.push({
      x: clamped.x,
      z: clamped.z,
      launchX: deployedVehicle.launchX,
      launchZ: deployedVehicle.launchZ,
      blastRadius: cfg.blastRadius,
      countdown: cfg.countdownSec,
      totalCountdown: cfg.countdownSec,
      launchedFromTruck: false,
      tubeLowered: false,
      willIntercept: willIntercept,
      interceptorLaunched: false,
      interceptorMesh: null,
      intOrigin: intOrigin,
      markerGroup: markerGroup,
      fillMat: fillMat,
      outerRing: outerRing,
      labelObj: labelObj,
      missileMesh: missileMesh,
      smokeTimer: 0
    });

    if (window.GameAudio && window.GameAudio.playAlarm) {
      window.GameAudio.playAlarm();
    }
    if (window.GameUI) {
      window.GameUI.showToast("🚀 Xe ICBM đang dựng ống phóng! Đếm ngược " + Math.ceil(cfg.countdownSec) + " giây — rút quân khỏi vùng đỏ!");
    }
    return true;
  }

  function removeStrikeAt(idx) {
    var st = activeStrikes[idx];
    if (!st) return;
    if (icbmGroup) {
      if (st.markerGroup) {
        icbmGroup.remove(st.markerGroup);
        disposeNode(st.markerGroup);
      }
      if (st.missileMesh) {
        icbmGroup.remove(st.missileMesh);
        disposeNode(st.missileMesh);
      }
      if (st.interceptorMesh) {
        icbmGroup.remove(st.interceptorMesh);
        disposeNode(st.interceptorMesh);
      }
    }
    activeStrikes.splice(idx, 1);
  }

  function update(dt) {
    if (!icbmGroup) return;

    if (cooldownSec > 0 && dt > 0) {
      cooldownSec = Math.max(0, cooldownSec - dt);
    }

    if (flashAlpha > 0) {
      flashAlpha = Math.max(0, flashAlpha - Math.max(dt, 0.016) * 0.85);
      if (flashEl) {
        flashEl.style.opacity = flashAlpha.toFixed(3);
        if (flashAlpha <= 0.01) {
          flashEl.classList.add("hidden");
        }
      }
    }

    if (dt <= 0) return;

    if (deployedVehicle && deployedVehicle.launcherPivot) {
      var diffA = deployedVehicle.targetTubeAngle - deployedVehicle.tubeAngle;
      if (Math.abs(diffA) > 0.004) {
        deployedVehicle.tubeAngle += Math.sign(diffA) * Math.min(Math.abs(diffA), dt * 0.85);
        deployedVehicle.launcherPivot.rotation.x = deployedVehicle.tubeAngle;
      }
    }

    for (var lp = launchPlumes.length - 1; lp >= 0; lp--) {
      var pl = launchPlumes[lp];
      pl.age += dt;
      var pt = pl.age / pl.life;
      if (pt >= 1) {
        icbmGroup.remove(pl.root);
        disposeNode(pl.root);
        launchPlumes.splice(lp, 1);
        continue;
      }
      var rSc = 1.0 + pt * 5.2;
      pl.ring.scale.set(rSc, rSc, 1);
      pl.mats[0].opacity = Math.max(0, (1 - pt * 1.4) * 0.88);

      pl.fireBall.scale.set(1 + pt * 1.5, 1 + pt * 2.2, 1 + pt * 1.5);
      pl.fireBall.position.y = 1.4 + pt * 3.5;
      pl.mats[1].opacity = Math.max(0, (1 - pt * 1.8) * 0.92);

      var sSc = 1.0 + pt * 2.6;
      pl.smokeCloud.scale.set(sSc * 1.35, sSc * 0.72, sSc * 1.35);
      pl.smokeCloud.position.y = 1.4 + pt * 5.5;
      pl.mats[2].opacity = Math.max(0, (1 - pt) * 0.75);
    }

    for (var i = activeStrikes.length - 1; i >= 0; i--) {
      var st = activeStrikes[i];
      st.countdown -= dt;
      var elapsed = st.totalCountdown - st.countdown;

      var pulse = 0.5 + 0.5 * Math.sin(st.countdown * 10.0);
      st.fillMat.opacity = 0.14 + pulse * 0.18;
      var secText = Math.max(0, st.countdown).toFixed(1) + "s";
      var subLabel = elapsed < 2.0
        ? "XE ĐANG DỰNG ỐNG PHÓNG"
        : (st.countdown > 2.8
          ? "TÊN LỬA ĐANG BAY LÊN!"
          : (st.willIntercept && st.interceptorLaunched ? "ĐỊCH ĐANG ĐÁNH CHẶN!" : "TÊN LỬA ĐANG RƠI XUỐNG!"));
      updateCountdownSprite(
        st.labelObj,
        "☢️ " + secText,
        subLabel,
        st.willIntercept && st.interceptorLaunched ? "#38bdf8" : "#ef4444"
      );

      var riseStart = 2.0;
      var descentWindow = 2.8;

      if (elapsed >= riseStart && st.countdown > descentWindow) {
        if (!st.launchedFromTruck) {
          st.launchedFromTruck = true;
          spawnLaunchPlume(st.launchX, st.launchZ);
          if (window.GameUI) {
            window.GameUI.showToast("🔥 ICBM đã rời xe bệ phóng bay vút lên bầu trời!");
          }
        }

        var riseDur = Math.max(0.5, st.totalCountdown - riseStart - descentWindow);
        var rProg = Math.max(0, Math.min(1, (elapsed - riseStart) / riseDur));
        var rEase = rProg * rProg;

        var ascX = st.launchX + (st.x - st.launchX) * (rEase * 0.28);
        var ascZ = st.launchZ + (st.z - st.launchZ) * (rEase * 0.28);
        var ascY = 5.2 + rEase * 128.0;

        st.missileMesh.visible = true;
        st.missileMesh.position.set(ascX, ascY, ascZ);
        var tiltX = Math.atan2(st.z - st.launchZ, 260) * rProg;
        var tiltZ = -Math.atan2(st.x - st.launchX, 260) * rProg;
        st.missileMesh.rotation.set(tiltX, 0, tiltZ);

        if (st.missileMesh.userData.flameOuter) {
          var flUp = 1.0 + Math.random() * 0.65;
          st.missileMesh.userData.flameOuter.scale.set(1.15, flUp, 1.15);
        }

        st.smokeTimer -= dt;
        if (st.smokeTimer <= 0 && window.BattleFX && window.BattleFX.spawnDamageSmoke) {
          st.smokeTimer = 0.025;
          window.BattleFX.spawnDamageSmoke({ x: ascX, y: Math.max(0.8, ascY - 4.2), z: ascZ });
        }
      }

      if (st.countdown <= descentWindow) {
        if (!st.tubeLowered && deployedVehicle) {
          st.tubeLowered = true;
          deployedVehicle.targetTubeAngle = 0;
        }

        st.missileMesh.visible = true;
        var prog = Math.max(0, Math.min(1, 1 - st.countdown / descentWindow));
        var ease = prog * prog;
        var startDescX = st.x - (st.x - st.launchX) * 0.32;
        var startDescZ = st.z - (st.z - st.launchZ) * 0.32;
        var curY = 130 * (1 - ease) + 1.5;
        var curX = startDescX + (st.x - startDescX) * ease;
        var curZ = startDescZ + (st.z - startDescZ) * ease;
        st.missileMesh.position.set(curX, curY, curZ);

        var dAngZ = Math.atan2(st.x - startDescX, 130);
        var dAngX = -Math.atan2(st.z - startDescZ, 130);
        st.missileMesh.rotation.set(Math.PI + dAngX, 0, dAngZ);

        if (st.missileMesh.userData.flameOuter) {
          var fl = 0.85 + Math.random() * 0.45;
          st.missileMesh.userData.flameOuter.scale.set(1, fl, 1);
        }

        st.smokeTimer -= dt;
        if (st.smokeTimer <= 0 && window.BattleFX && window.BattleFX.spawnDamageSmoke) {
          st.smokeTimer = 0.028;
          window.BattleFX.spawnDamageSmoke({ x: curX, y: curY + 4.5, z: curZ });
        }

        if (st.willIntercept && st.countdown <= 2.0) {
          if (!st.interceptorLaunched) {
            st.interceptorLaunched = true;
            st.interceptorMesh = createInterceptorMesh();
            st.interceptorMesh.position.set(st.intOrigin.x, st.intOrigin.y, st.intOrigin.z);
            icbmGroup.add(st.interceptorMesh);
            if (window.GameUI) {
              window.GameUI.showToast("🛡️ Hệ thống phòng thủ Siêu cường đang phóng tên lửa đánh chặn ICBM!");
            }
          }

          var intProg = Math.max(0, Math.min(1, (2.0 - st.countdown) / (2.0 - 0.55)));
          var ix = st.intOrigin.x + (curX - st.intOrigin.x) * intProg;
          var iy = st.intOrigin.y + (curY - st.intOrigin.y) * intProg;
          var iz = st.intOrigin.z + (curZ - st.intOrigin.z) * intProg;
          st.interceptorMesh.position.set(ix, iy, iz);
          st.interceptorMesh.lookAt(curX, curY, curZ);

          if (st.countdown <= 0.55) {
            if (window.GameAudio && window.GameAudio.playICBMIntercept) {
              window.GameAudio.playICBMIntercept();
            }
            if (window.BattleFX) {
              window.BattleFX.spawnExplosion({ x: curX, y: curY, z: curZ }, "capital");
            }
            if (window.Engine3D && window.Engine3D.shake) {
              window.Engine3D.shake(1.1, 0.4);
            }
            if (window.GameUI) {
              window.GameUI.showToast("🛡️ Siêu cường " + (activeCountry ? activeCountry.name : "") + " đã ĐÁNH CHẶN thành công quả ICBM trên không!");
            }
            removeStrikeAt(i);
            continue;
          }
        }
      }

      if (st.countdown <= 0) {
        if (window.GameAudio && window.GameAudio.playICBMImpact) {
          window.GameAudio.playICBMImpact();
        }
        triggerWhiteFlash();
        spawnMushroomCloud(st.x, st.z, st.blastRadius);
        if (window.BattleFX) {
          window.BattleFX.spawnExplosion({ x: st.x, y: 1.2, z: st.z }, "capital");
          window.BattleFX.spawnExplosion({ x: st.x + 5, y: 1.0, z: st.z - 4 }, "artillery");
          window.BattleFX.spawnExplosion({ x: st.x - 5, y: 1.0, z: st.z + 4 }, "artillery");
        }
        if (window.Engine3D && window.Engine3D.shake) {
          window.Engine3D.shake(3.4, 1.35);
        }
        applyBlastDamage(st.x, st.z, st.blastRadius);
        removeStrikeAt(i);
      }
    }

    for (var m = mushroomClouds.length - 1; m >= 0; m--) {
      var mc = mushroomClouds[m];
      mc.age += dt;
      var t = mc.age / mc.life;
      if (t >= 1) {
        icbmGroup.remove(mc.root);
        disposeNode(mc.root);
        mushroomClouds.splice(m, 1);
        continue;
      }

      var rise = Math.min(1, mc.age / 2.2);
      var easeRise = 1 - Math.pow(1 - rise, 3);
      var fade = t > 0.55 ? Math.max(0, 1 - (t - 0.55) / 0.45) : 1;

      mc.stem.scale.set(0.6 + easeRise * 0.65, 0.2 + easeRise * 1.65, 0.6 + easeRise * 0.65);
      mc.stem.position.y = 6.0 * mc.stem.scale.y;

      mc.collar.position.y = 10.5 * easeRise + 3.2;
      mc.collar.scale.set(0.6 + t * 1.4, 0.6 + t * 1.4, 0.8);

      mc.cap.position.y = 4.5 + easeRise * 17.5 + t * 4.0;
      var capSc = 0.45 + easeRise * 1.15 + t * 0.45;
      mc.cap.scale.set(capSc * 1.3, capSc * 0.65, capSc * 1.3);

      mc.capGlow.position.y = mc.cap.position.y - 1.4;
      mc.capGlow.scale.set(capSc * 1.05, capSc * 0.48, capSc * 1.05);

      var fbFade = Math.max(0, 1 - mc.age / 2.4);
      mc.fireball.scale.set(1 + mc.age * 2.1, 1 + mc.age * 1.7, 1 + mc.age * 2.1);
      mc.mats[0].opacity = fbFade * 0.92;
      mc.mats[1].opacity = fade * 0.82;
      mc.mats[2].opacity = fade * 0.9;
      mc.mats[3].opacity = Math.max(0, (1 - mc.age / 4.2)) * 0.85;

      var swProg = Math.min(1, mc.age / 1.35);
      var swR = 1.0 + swProg * (mc.blastRadius * 1.35);
      mc.shockwave.scale.set(swR, swR, 1);
      mc.mats[4].opacity = Math.max(0, (1 - swProg) * 0.9);
    }
  }

  function getHudStatus() {
    var check = checkCanLaunch();
    return {
      canLaunch: check.ok,
      reason: check.reason,
      hasVehicle: hasDeployedVehicle(),
      placing: placingVehicleMode,
      targeting: targetingMode,
      fired: firedCount,
      maxPerBattle: maxPerBattle,
      remainingLimit: getRemainingLimit(),
      stock: getStockCount(),
      cooldown: Math.ceil(cooldownSec),
      scouted: isCountryScoutedFlag,
      activeCount: activeStrikes.length
    };
  }

  return {
    init: init,
    clear: clear,
    getConfiguredMaxPerBattle: getConfiguredMaxPerBattle,
    setConfiguredMaxPerBattle: setConfiguredMaxPerBattle,
    toggleMaxPerBattle: toggleMaxPerBattle,
    checkCanLaunch: checkCanLaunch,
    hasDeployedVehicle: hasDeployedVehicle,
    isPlacingVehicle: isPlacingVehicle,
    setPlacingVehicle: setPlacingVehicle,
    placeVehicleAt: placeVehicleAt,
    isTargeting: isTargeting,
    setTargeting: setTargeting,
    launchAt: launchAt,
    update: update,
    getHudStatus: getHudStatus
  };
})();