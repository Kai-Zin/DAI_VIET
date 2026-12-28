// Quản lý toàn bộ đơn vị & công trình trong trận đánh thời gian thực (GĐ1 - GĐ5):
// - Đủ 10 Lục quân + 3 Không quân + 5 Hải quân + Mìn, Lô cốt, Chống tăng, Căn cứ, Thủ đô & Sở chỉ huy phòng thủ (player_hq)
// - GĐ5A: AI chiến thuật khác nhau theo từng nước (blitz, artillery, commando_raid, fortress, air_assault, naval_air, superpower_layered)
// - GĐ5B: Hàm applyDirectDamage() để nhận sát thương diện rộng từ tên lửa ICBM (trúng cả quân địch lẫn quân ta)
// - GĐ5C: Chế độ Phòng thủ (battleMode === "defense") - địch chủ động tràn sang đánh Sở chỉ huy phe ta, quân ta tự thủ & điều khiển được
window.BattleUnits = (function () {
  var unitsGroup = null;
  var units = [];
  var nextId = 1;
  var totalEnemyBases = 0;
  var onUnitDestroyed = null;
  var currentAirSuperiority = { owner: "none", bonus: 0, playerPower: 0, enemyPower: 0 };

  // Ngữ cảnh chiến thuật của trận đánh hiện tại (GĐ5)
  var battleMode = "attack"; // "attack" | "defense"
  var enemyAiStyle = "balanced";
  var defenseKind = "territory";

  var shared = null;

  function ensureShared() {
    if (shared) return shared;
    var vnFlagMat = (window.GameTextures && window.GameTextures.getVietnamFlag)
      ? new THREE.MeshBasicMaterial({ map: window.GameTextures.getVietnamFlag(), side: THREE.DoubleSide })
      : new THREE.MeshBasicMaterial({ color: 0xc81d25, side: THREE.DoubleSide });

    var altLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.08, 0),
      new THREE.Vector3(0, 1.0, 0)
    ]);

    shared = {
      hpBgGeo: new THREE.PlaneGeometry(1, 1),
      hpFillGeo: new THREE.PlaneGeometry(1, 1),
      hpBgMat: new THREE.MeshBasicMaterial({ color: 0x111827, transparent: true, opacity: 0.85, depthTest: false }),
      flagPoleGeo: new THREE.CylinderGeometry(0.03, 0.04, 1.35, 5),
      flagClothGeo: new THREE.PlaneGeometry(0.75, 0.48),
      poleMat: new THREE.MeshLambertMaterial({ color: 0xd8dce0 }),
      vnFlagMat: vnFlagMat,
      enemyFlagMat: new THREE.MeshBasicMaterial({ color: 0x9e2a2b, side: THREE.DoubleSide }),
      shadowGeo: new THREE.CircleGeometry(1, 18),
      shadowMat: new THREE.MeshBasicMaterial({ color: 0x05080b, transparent: true, opacity: 0.36, depthWrite: false }),
      altLineGeo: altLineGeo,
      playerAltLineMat: new THREE.LineBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.32 }),
      enemyAltLineMat: new THREE.LineBasicMaterial({ color: 0xf87171, transparent: true, opacity: 0.32 })
    };
    return shared;
  }

  function getCombatCfg(type) {
    var map = window.GameConfig && window.GameConfig.BATTLE && window.GameConfig.BATTLE.UNIT_COMBAT;
    if (map && map[type]) return map[type];
    if (type === "enemy_base") {
      return {
        category: "fort",
        hp: 520,
        damage: 18,
        fireRate: 1.4,
        range: 18.0,
        aggroRange: 20.0,
        speed: 0,
        radius: 3.6,
        projectileType: "bullet",
        projectileSpeed: 42.0,
        splashRadius: 0
      };
    }
    if (type === "player_hq") {
      return {
        category: "fort",
        hp: 1800,
        damage: 28,
        fireRate: 1.1,
        range: 22.0,
        aggroRange: 24.0,
        canTargetAir: true,
        speed: 0,
        radius: 4.8,
        projectileType: "autocannon",
        projectileSpeed: 48.0,
        splashRadius: 1.0
      };
    }
    return {
      category: "infantry",
      hp: 100,
      damage: 12,
      fireRate: 1.0,
      range: 14,
      aggroRange: 24,
      speed: 3.5,
      radius: 1.6,
      projectileType: "bullet",
      projectileSpeed: 40,
      splashRadius: 0
    };
  }

  function lerpAngle(current, target, alpha) {
    var diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * Math.min(1, alpha);
  }

  function tagUnit(obj, unitId) {
    obj.userData.battleUnitId = unitId;
    obj.traverse(function (child) {
      child.userData.battleUnitId = unitId;
    });
  }

  function getDefaultBarColor(type, team) {
    if (team === "player") return type === "player_hq" ? 0x22c55e : 0x4ade80;
    if (type === "capital") return 0xf43f5e;
    if (type === "enemy_base") return 0xf97316;
    if (type === "at_gun") return 0xfb923c;
    return 0xef4444;
  }

  function isSquadType(type) {
    return type === "infantry" || type === "commando" || type === "engineer";
  }

  function isAirType(type) {
    return type === "uav" || type === "helicopter" || type === "fighter";
  }

  function isNavalType(type) {
    return type === "landing_craft" || type === "patrol_boat" || type === "warship" ||
           type === "submarine" || type === "destroyer";
  }

  function createHealthBar(width, height, yOffset, type, team) {
    var S = ensureShared();
    var group = new THREE.Group();
    group.position.set(0, yOffset, 0);

    var bg = new THREE.Mesh(S.hpBgGeo, S.hpBgMat);
    bg.scale.set(width + 0.16, height + 0.12, 1);
    bg.renderOrder = 10;
    group.add(bg);

    var fillMat = new THREE.MeshBasicMaterial({
      color: getDefaultBarColor(type, team),
      depthTest: false
    });
    var fill = new THREE.Mesh(S.hpFillGeo, fillMat);
    fill.scale.set(width, height, 1);
    fill.position.z = 0.02;
    fill.renderOrder = 11;
    group.add(fill);

    return {
      group: group,
      fill: fill,
      fillMat: fillMat,
      width: width,
      height: height
    };
  }

  function createUnitFlag(team, yBase, xOff, zOff) {
    var S = ensureShared();
    var g = new THREE.Group();
    g.position.set(xOff || 0, yBase || 1.2, zOff || 0);

    var pole = new THREE.Mesh(S.flagPoleGeo, S.poleMat);
    pole.position.y = 0.65;
    g.add(pole);

    var cloth = new THREE.Mesh(S.flagClothGeo, team === "player" ? S.vnFlagMat : S.enemyFlagMat);
    cloth.position.set(0.4, 1.05, 0);
    g.add(cloth);

    return { group: g, cloth: cloth };
  }

  function init(parentGroup) {
    clear();
    unitsGroup = new THREE.Group();
    unitsGroup.name = "battle_units_group";
    parentGroup.add(unitsGroup);
  }

  function clear() {
    if (unitsGroup && unitsGroup.parent) {
      unitsGroup.parent.remove(unitsGroup);
    }
    unitsGroup = null;
    units = [];
    nextId = 1;
    totalEnemyBases = 0;
    battleMode = "attack";
    enemyAiStyle = "balanced";
    defenseKind = "territory";
    currentAirSuperiority = { owner: "none", bonus: 0, playerPower: 0, enemyPower: 0 };
  }

  function setBattleContext(ctx) {
    var c = ctx || {};
    battleMode = c.mode === "defense" ? "defense" : "attack";
    enemyAiStyle = c.aiStyle || "balanced";
    defenseKind = c.defenseKind === "base" ? "base" : "territory";
  }

  function setOnUnitDestroyed(fn) {
    onUnitDestroyed = typeof fn === "function" ? fn : null;
  }

  function spawn(opts) {
    if (!unitsGroup || !opts || !opts.type) return null;
    var type = opts.type;
    var team = opts.team || "player";
    var isEnemy = team === "enemy";
    var cfg = getCombatCfg(type);
    var id = "bu_" + (nextId++);

    var isAir = Boolean(cfg.isAir || isAirType(type));
    var isNaval = Boolean(cfg.isNaval || isNavalType(type));
    var baseY = isNaval ? 0.02 : (window.BattleMap && window.BattleMap.hasWater && window.BattleMap.hasWater() ? 0.28 : 0);

    var root = new THREE.Group();
    root.position.set(opts.x || 0, isAir ? 0 : baseY, opts.z || 0);

    var model = null;
    var hpBarW = 2.4;
    var hpBarH = 0.32;
    var hpBarY = 2.6;
    var ringR = 1.8;
    var flyHeight = isAir ? (cfg.flyHeight || 8.5) : 0;
    var shadowMesh = null;
    var altLine = null;

    if (type === "bunker") {
      model = window.BattleMap.createBunkerMesh();
      hpBarW = 3.6;
      hpBarH = 0.44;
      hpBarY = 4.2;
      ringR = 3.0;
    } else if (type === "at_gun") {
      model = window.BattleMap.createATGunMesh();
      hpBarW = 3.4;
      hpBarH = 0.42;
      hpBarY = 3.6;
      ringR = 2.8;
    } else if (type === "mine") {
      model = window.BattleMap.createMineMesh();
      hpBarW = 0.01;
      hpBarH = 0.01;
      hpBarY = 0.5;
      ringR = 1.1;
    } else if (type === "enemy_base") {
      model = window.BattleMap.createEnemyBaseMesh();
      hpBarW = 5.4;
      hpBarH = 0.52;
      hpBarY = 7.4;
      ringR = 4.6;
      totalEnemyBases++;
    } else if (type === "capital") {
      model = window.BattleMap.createCapitalMesh();
      hpBarW = 7.4;
      hpBarH = 0.68;
      hpBarY = 11.4;
      ringR = 5.6;
    } else if (type === "player_hq") {
      model = window.BattleMap.createPlayerHQMesh
        ? window.BattleMap.createPlayerHQMesh(opts.defenseKind || defenseKind)
        : window.BattleMap.createCapitalMesh();
      hpBarW = 7.2;
      hpBarH = 0.66;
      hpBarY = (opts.defenseKind || defenseKind) === "base" ? 11.2 : 9.6;
      ringR = 5.4;
    } else {
      model = window.VehicleModels.createBattleUnit
        ? window.VehicleModels.createBattleUnit(type, isEnemy)
        : window.VehicleModels.createBattleSquad(4, isEnemy);

      if (isSquadType(type)) {
        hpBarW = 2.2;
        hpBarH = 0.3;
        hpBarY = 2.45;
        ringR = 1.65;
      } else if (type === "heavy_tank") {
        hpBarW = 3.5;
        hpBarH = 0.42;
        hpBarY = 3.55;
        ringR = 2.8;
      } else if (isAir) {
        hpBarW = type === "fighter" ? 3.5 : (type === "helicopter" ? 3.2 : 2.6);
        hpBarH = 0.38;
        hpBarY = flyHeight + 2.35;
        ringR = type === "fighter" ? 2.6 : (type === "helicopter" ? 2.35 : 1.85);
      } else if (isNaval) {
        hpBarW = type === "destroyer" ? 4.4 : (type === "warship" ? 3.6 : 3.0);
        hpBarH = 0.4;
        hpBarY = type === "destroyer" ? 4.4 : 3.5;
        ringR = cfg.radius || 2.8;
      } else {
        hpBarW = 3.0;
        hpBarH = 0.36;
        hpBarY = 3.2;
        ringR = cfg.radius || 2.35;
      }
    }

    if (!model) return null;

    var initRot = typeof opts.rotY === "number" ? opts.rotY : (isEnemy ? -Math.PI / 2 : Math.PI / 2);
    model.rotation.order = "YXZ";
    model.rotation.y = initRot;

    if (isAir) {
      model.position.y = flyHeight;
      var S = ensureShared();
      var shadowRad = type === "fighter" ? 2.9 : (type === "helicopter" ? 2.45 : 1.9);
      shadowMesh = new THREE.Mesh(S.shadowGeo, S.shadowMat);
      shadowMesh.rotation.x = -Math.PI / 2;
      shadowMesh.scale.set(shadowRad * 1.15, shadowRad * 0.9, 1);
      shadowMesh.position.set(-flyHeight * 0.14, 0.36, -flyHeight * 0.1);
      root.add(shadowMesh);

      altLine = new THREE.Line(S.altLineGeo, isEnemy ? S.enemyAltLineMat : S.playerAltLineMat);
      altLine.scale.y = flyHeight;
      root.add(altLine);
    }
    root.add(model);

    var teamRingColor = isEnemy
      ? (type === "enemy_base" || type === "at_gun" ? 0xf97316 : 0xef4444)
      : (isNaval ? 0x38bdf8 : 0x22c55e);
    var teamRingMat = new THREE.MeshBasicMaterial({
      color: teamRingColor,
      transparent: true,
      opacity: (type === "capital" || type === "player_hq") ? 0.58 : (type === "enemy_base" ? 0.72 : 0.68),
      side: THREE.DoubleSide,
      depthWrite: false
    });
    var teamRing = new THREE.Mesh(new THREE.RingGeometry(ringR * 0.84, ringR, 24), teamRingMat);
    teamRing.rotation.x = -Math.PI / 2;
    teamRing.position.y = isAir ? 0.35 : 0.08;
    teamRing.visible = type !== "mine";
    root.add(teamRing);

    var selRingMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    var selRing = new THREE.Mesh(new THREE.RingGeometry(ringR * 1.05, ringR * 1.24, 24), selRingMat);
    selRing.rotation.x = -Math.PI / 2;
    selRing.position.y = isAir ? 0.37 : 0.1;
    selRing.visible = false;
    root.add(selRing);

    var flagRef = null;
    var isStruct = type === "bunker" || type === "at_gun" || type === "mine" ||
                   type === "enemy_base" || type === "capital" || type === "player_hq";
    if (!isAir && !isStruct) {
      if (isSquadType(type)) {
        flagRef = createUnitFlag(team, 0.95, -0.78, -0.62);
      } else if (isNaval) {
        flagRef = createUnitFlag(team, 1.55, 0, -1.6);
      } else {
        flagRef = createUnitFlag(team, 1.48, -0.58, -0.68);
      }
      model.add(flagRef.group);
    }

    var hpBar = createHealthBar(hpBarW, hpBarH, hpBarY, type, team);
    hpBar.group.visible = type !== "mine";
    root.add(hpBar.group);

    var uInfo = window.GameConfig && window.GameConfig.UNITS && window.GameConfig.UNITS[type];
    var defaultLabel = type === "capital"
      ? "Thủ đô địch"
      : (type === "player_hq"
        ? ((opts.defenseKind || defenseKind) === "base" ? "Sở chỉ huy Quân khu" : "Sở chỉ huy phòng thủ")
        : (type === "enemy_base"
          ? "Căn cứ địch"
          : (type === "bunker"
            ? (isEnemy ? "Lô cốt địch" : "Lô cốt phòng thủ")
            : (type === "at_gun"
              ? "Công sự chống tăng"
              : (type === "mine" ? "Mìn" : (uInfo ? uInfo.name : type))))));

    var maxHp = typeof opts.maxHp === "number" ? opts.maxHp : (cfg.hp || 100);
    var unit = {
      id: id,
      type: type,
      category: cfg.category || (isAir ? "air" : (isNaval ? "naval" : (isSquadType(type) ? "infantry" : "vehicle"))),
      isVehicle: Boolean(cfg.isVehicle),
      isAir: isAir,
      isNaval: isNaval,
      isTransport: Boolean(cfg.isTransport),
      isSubmarine: Boolean(cfg.isSubmarine),
      cargoUnits: Array.isArray(cfg.cargoUnits) ? cfg.cargoUnits.slice() : [],
      hasUnloaded: false,
      isDisembarked: Boolean(opts.isDisembarked),
      baseY: isAir ? 0 : baseY,
      flyHeight: flyHeight,
      canTargetAir: Boolean(cfg.canTargetAir),
      prioritizeAir: Boolean(cfg.prioritizeAir),
      canDetectMine: Boolean(cfg.canDetectMine),
      shadowMesh: shadowMesh,
      altLine: altLine,
      orbitDir: Math.random() < 0.5 ? 1 : -1,
      bobPhase: Math.random() * 6.28,
      team: team,
      label: opts.label || defaultLabel,
      isBuilding: type === "bunker" || type === "at_gun" || type === "enemy_base" || type === "capital" || type === "player_hq",
      isMine: type === "mine",
      detected: false,
      isReinforcement: Boolean(opts.isReinforcement),
      root: root,
      model: model,
      teamRing: teamRing,
      selRing: selRing,
      flagRef: flagRef,
      hpBar: hpBar,
      x: opts.x || 0,
      z: opts.z || 0,
      homeX: opts.x || 0,
      homeZ: opts.z || 0,
      rotY: initRot,
      hp: maxHp,
      maxHp: maxHp,
      damage: cfg.damage || 0,
      fireRate: cfg.fireRate || 1.2,
      fireCooldown: Math.random() * 0.45,
      range: cfg.range || 15,
      aggroRange: cfg.aggroRange || 25,
      speed: cfg.speed || 0,
      radius: cfg.radius || 1.6,
      projectileType: cfg.projectileType || "bullet",
      projectileSpeed: cfg.projectileSpeed || 40,
      arcHeight: cfg.arcHeight || 0,
      splashRadius: cfg.splashRadius || 0,
      salvoCount: cfg.salvoCount || 1,
      salvoDelay: cfg.salvoDelay || 0.14,
      salvoLeft: 0,
      salvoTimer: 0,
      salvoTargetPos: null,
      closeRangeThreshold: cfg.closeRangeThreshold || 0,
      closeRangeDamageMult: cfg.closeRangeDamageMult || 1.0,
      closeRangeTakenMult: cfg.closeRangeTakenMult || 1.0,
      vsMult: cfg.vsMult || {},
      canDefuseMine: Boolean(cfg.canDefuseMine),
      mineDetectRange: cfg.mineDetectRange || 0,
      mineDefuseRange: cfg.mineDefuseRange || 0,
      mineDefuseRate: cfg.mineDefuseRate || 1.2,
      defuseCooldown: 0,
      canRepair: Boolean(cfg.canRepair),
      repairRange: cfg.repairRange || 0,
      repairAmount: cfg.repairAmount || 0,
      repairCooldownMax: cfg.repairCooldown || 1.2,
      repairCooldown: 0,
      triggerRadius: cfg.triggerRadius || 2.6,
      selected: false,
      alive: true,
      moveTarget: null,
      orderTargetId: null,
      recoilOffset: 0,
      walkPhase: Math.random() * 6.28,
      smokeTimer: 0.3 + Math.random() * 0.5
    };

    tagUnit(root, id);
    unitsGroup.add(root);
    units.push(unit);
    updateHealthBarVisual(unit);
    return unit;
  }

  function getById(id) {
    for (var i = 0; i < units.length; i++) {
      if (units[i].id === id) return units[i];
    }
    return null;
  }

  function getAll() {
    return units;
  }

  function getAliveByTeam(team) {
    var out = [];
    for (var i = 0; i < units.length; i++) {
      if (units[i].alive && units[i].team === team && !units[i].isMine) out.push(units[i]);
    }
    return out;
  }

  function getAliveMobileByTeam(team) {
    var out = [];
    for (var i = 0; i < units.length; i++) {
      if (units[i].alive && units[i].team === team && !units[i].isMine && !units[i].isBuilding) {
        out.push(units[i]);
      }
    }
    return out;
  }

  function getCapital() {
    for (var i = 0; i < units.length; i++) {
      if (units[i].type === "capital") return units[i];
    }
    return null;
  }

  function getPlayerHQ() {
    for (var i = 0; i < units.length; i++) {
      if (units[i].type === "player_hq") return units[i];
    }
    return null;
  }

  function getAliveEnemyBases() {
    var out = [];
    for (var i = 0; i < units.length; i++) {
      if (units[i].alive && units[i].team === "enemy" && units[i].type === "enemy_base") {
        out.push(units[i]);
      }
    }
    return out;
  }

  function getEnemyBaseStatus() {
    return {
      alive: getAliveEnemyBases().length,
      total: totalEnemyBases
    };
  }

  function getAliveEnemySpawnPoints() {
    var points = [];
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      if (!u.alive || u.team !== "enemy") continue;
      if (u.type !== "enemy_base" && u.type !== "capital") continue;

      var outDist = u.radius + (u.type === "capital" ? 2.4 : 1.9);
      var rawX = u.x + Math.sin(u.rotY) * outDist;
      var rawZ = u.z + Math.cos(u.rotY) * outDist;
      var safe = (window.BattleMap && window.BattleMap.resolveObstaclePush)
        ? window.BattleMap.resolveObstaclePush(rawX, rawZ, 2.2)
        : { x: rawX, z: rawZ };

      points.push({
        id: u.id,
        type: u.type,
        label: u.label || (u.type === "capital" ? "Thủ đô địch" : "Căn cứ địch"),
        x: safe.x,
        z: safe.z,
        unitX: u.x,
        unitZ: u.z,
        rotY: u.rotY
      });
    }
    return points;
  }

  function getAliveCommandPoints(team) {
    var targetTeam = team || "player";
    var total = 0;
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      if (!u.alive || u.team !== targetTeam || u.isBuilding || u.isMine || u.isDisembarked) continue;
      var cp = (window.GameState && window.GameState.getUnitCommandPoints)
        ? window.GameState.getUnitCommandPoints(u.type)
        : 1;
      total += cp;
    }
    return total;
  }

  function getAirPower(team) {
    var power = 0;
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      if (!u.alive || u.team !== team || !u.isAir) continue;
      var cp = (window.GameState && window.GameState.getUnitCommandPoints)
        ? window.GameState.getUnitCommandPoints(u.type)
        : 2;
      power += cp;
    }
    return power;
  }

  function computeAirSuperiority() {
    var supCfg = (window.GameConfig && window.GameConfig.BATTLE && window.GameConfig.BATTLE.AIR_SUPERIORITY) || {};
    var bonus = typeof supCfg.GROUND_DAMAGE_BONUS === "number" ? supCfg.GROUND_DAMAGE_BONUS : 0.20;
    var ratio = typeof supCfg.DOMINANCE_RATIO === "number" ? supCfg.DOMINANCE_RATIO : 1.5;

    var pPow = getAirPower("player");
    var ePow = getAirPower("enemy");
    var owner = "none";
    if (pPow > 0 && (ePow === 0 || pPow >= ePow * ratio)) {
      owner = "player";
    } else if (ePow > 0 && (pPow === 0 || ePow >= pPow * ratio)) {
      owner = "enemy";
    } else if (pPow > 0 && ePow > 0) {
      owner = "contested";
    }

    currentAirSuperiority = {
      owner: owner,
      bonus: (owner === "player" || owner === "enemy") ? bonus : 0,
      playerPower: pPow,
      enemyPower: ePow
    };
    return currentAirSuperiority;
  }

  function getAirSuperiorityStatus() {
    return computeAirSuperiority();
  }

  function clearSelection() {
    for (var i = 0; i < units.length; i++) {
      units[i].selected = false;
      units[i].selRing.visible = false;
    }
  }

  function setSelected(unit, isSelected) {
    if (!unit || !unit.alive || unit.team !== "player" || unit.isBuilding) return;
    unit.selected = Boolean(isSelected);
    unit.selRing.visible = unit.selected;
  }

  function selectByFilter(filterType) {
    clearSelection();
    var groups = (window.GameConfig && window.GameConfig.BATTLE && window.GameConfig.BATTLE.UNIT_GROUPS) || {};
    var groupList = groups[filterType] ? groups[filterType].units : null;
    var count = 0;
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      if (!u.alive || u.team !== "player" || u.isBuilding || u.isMine) continue;
      var matched = filterType === "all" || u.type === filterType || (groupList && groupList.indexOf(u.type) !== -1);
      if (matched) {
        u.selected = true;
        u.selRing.visible = true;
        count++;
      }
    }
    return count;
  }

  function getSelectedPlayerUnits() {
    var out = [];
    for (var i = 0; i < units.length; i++) {
      if (units[i].alive && units[i].team === "player" && units[i].selected && !units[i].isBuilding) {
        out.push(units[i]);
      }
    }
    return out;
  }

  function repositionUnit(unit, x, z) {
    if (!unit || !unit.alive || unit.isBuilding) return;
    var clamped = window.BattleMap.clampToDeployZone(x, z, unit.radius, unit.type);
    unit.x = clamped.x;
    unit.z = clamped.z;
    unit.homeX = clamped.x;
    unit.homeZ = clamped.z;
    unit.root.position.set(unit.x, unit.baseY, unit.z);
  }

  function commandMove(selectedList, tx, tz) {
    var n = selectedList.length;
    if (n === 0) return;

    var cols = Math.ceil(Math.sqrt(n));
    var spacing = 3.8;
    for (var i = 0; i < n; i++) {
      var u = selectedList[i];
      if (u.isBuilding) continue;
      var r = Math.floor(i / cols);
      var c = i % cols;
      var ox = (c - (cols - 1) * 0.5) * spacing;
      var oz = (r - (Math.ceil(n / cols) - 1) * 0.5) * spacing;
      var dest;
      if (u.isAir || u.isNaval) {
        dest = window.BattleMap.clampToMap(tx + ox, tz + oz, u.radius);
      } else {
        dest = window.BattleMap.resolveObstaclePush(tx + ox, tz + oz, u.radius, u.x, u.z);
      }
      u.moveTarget = { x: dest.x, z: dest.z };
      u.orderTargetId = null;
    }
  }

  function commandAttack(selectedList, targetUnit) {
    if (!targetUnit || !targetUnit.alive) return 0;
    var accepted = 0;
    for (var i = 0; i < selectedList.length; i++) {
      var u = selectedList[i];
      if (u.isBuilding) continue;
      if (targetUnit.isAir && !u.canTargetAir) continue;
      u.orderTargetId = targetUnit.id;
      u.moveTarget = null;
      accepted++;
    }
    return accepted;
  }

  function updateHealthBarVisual(u) {
    if (!u || !u.hpBar) return;
    var ratio = Math.max(0, Math.min(1, u.hp / Math.max(1, u.maxHp)));
    var w = Math.max(0.001, u.hpBar.width * ratio);
    u.hpBar.fill.scale.set(w, u.hpBar.height, 1);
    u.hpBar.fill.position.x = -(u.hpBar.width - w) * 0.5;

    if (u.team === "player") {
      if (ratio < 0.35) u.hpBar.fillMat.color.setHex(0xf97316);
      else if (ratio < 0.65) u.hpBar.fillMat.color.setHex(0xfacc15);
      else u.hpBar.fillMat.color.setHex(u.isNaval ? 0x38bdf8 : (u.type === "player_hq" ? 0x22c55e : 0x4ade80));
    }

    if (isSquadType(u.type) && u.model && u.model.userData && u.model.userData.soldiers) {
      var soldiers = u.model.userData.soldiers;
      var visibleCount = Math.max(1, Math.ceil(ratio * soldiers.length));
      for (var s = 0; s < soldiers.length; s++) {
        soldiers[s].visible = u.alive && s < visibleCount;
      }
    }
  }

  function computeDamage(attacker, defender) {
    var dmg = attacker.damage;
    var cat = defender.category || "infantry";
    if (attacker.vsMult && typeof attacker.vsMult[cat] === "number") {
      dmg *= attacker.vsMult[cat];
    }

    // Thưởng Làm chủ bầu trời (+20% cho cả Lục quân & Hải quân phe làm chủ bầu trời)
    if (!attacker.isAir && !attacker.isMine && !attacker.isBuilding &&
        currentAirSuperiority && currentAirSuperiority.owner === attacker.team &&
        currentAirSuperiority.bonus > 0) {
      dmg *= (1 + currentAirSuperiority.bonus);
    }

    var dx = defender.x - attacker.x;
    var dz = defender.z - attacker.z;
    var dist = Math.sqrt(dx * dx + dz * dz);

    if (attacker.closeRangeThreshold > 0 && dist < attacker.closeRangeThreshold) {
      dmg *= attacker.closeRangeDamageMult || 0.45;
    }
    if (defender.closeRangeThreshold > 0 && dist < defender.closeRangeThreshold) {
      dmg *= defender.closeRangeTakenMult || 1.5;
    }

    return Math.max(2, Math.round(dmg));
  }

  function applyDamage(target, amount) {
    if (!target || !target.alive) return;
    target.hp = Math.max(0, target.hp - amount);
    updateHealthBarVisual(target);

    if (target.hp <= 0) {
      destroyUnit(target);
    }
  }

  // Công khai cho BattleICBM gây sát thương trực tiếp lên đơn vị trong vùng nổ
  function applyDirectDamage(target, amount) {
    applyDamage(target, amount);
  }

  function destroyUnit(u) {
    if (!u || !u.alive) return;
    u.alive = false;
    u.selected = false;
    u.root.visible = false;

    if (u.isMine) return;

    var pos = { x: u.x, y: (u.type === "capital" || u.type === "player_hq") ? 1.8 : (u.type === "enemy_base" ? 1.2 : 0.7), z: u.z };
    if (window.BattleFX) {
      if (u.isAir) {
        window.BattleFX.spawnExplosion({ x: u.x, y: u.model.position.y || u.flyHeight, z: u.z }, u.type === "uav" ? "medium" : "large");
        window.BattleFX.spawnExplosion({ x: u.x, y: 0.45, z: u.z }, "air_crash");
        window.BattleFX.spawnWreck({ x: u.x, y: 0, z: u.z }, u.rotY, "tank");
      } else if (u.isNaval) {
        window.BattleFX.spawnExplosion(pos, u.type === "destroyer" ? "naval" : "large");
        window.BattleFX.spawnWreck(pos, u.rotY, "naval");
      } else if (u.type === "capital" || u.type === "player_hq") {
        window.BattleFX.spawnExplosion(pos, "capital");
        window.BattleFX.spawnWreck(pos, u.rotY, "capital");
      } else if (u.type === "enemy_base") {
        window.BattleFX.spawnExplosion(pos, "large");
        window.BattleFX.spawnExplosion({ x: u.x + 1.4, y: 1.0, z: u.z - 1.1 }, "medium");
        window.BattleFX.spawnWreck(pos, u.rotY, "bunker");
      } else if (u.type === "bunker" || u.type === "at_gun") {
        window.BattleFX.spawnExplosion(pos, "large");
        window.BattleFX.spawnWreck(pos, u.rotY, "bunker");
      } else if (u.isVehicle) {
        window.BattleFX.spawnExplosion(pos, u.type === "heavy_tank" ? "large" : "medium");
        window.BattleFX.spawnWreck(pos, u.rotY, "tank");
      } else {
        window.BattleFX.spawnExplosion(pos, "small");
      }
    }

    if (onUnitDestroyed) {
      try {
        onUnitDestroyed(u);
      } catch (e) {
        console.error("Lỗi callback tiêu diệt đơn vị:", e);
      }
    }
  }

  function detonateMine(mine) {
    if (!mine || !mine.alive) return;
    mine.alive = false;
    mine.root.visible = false;

    var pos = { x: mine.x, y: 0.35, z: mine.z };
    if (window.BattleFX) {
      window.BattleFX.spawnExplosion(pos, "mine");
    }

    var splash = mine.splashRadius || 4.5;
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      if (!u.alive || u.isMine || u.isAir || u.isNaval || u.team === mine.team) continue;
      var dx = u.x - mine.x;
      var dz = u.z - mine.z;
      var d = Math.sqrt(dx * dx + dz * dz);
      if (d <= splash + u.radius * 0.5) {
        var mult = (mine.vsMult && mine.vsMult[u.category]) ? mine.vsMult[u.category] : 1.0;
        var falloff = Math.max(0.35, 1 - d / (splash + u.radius + 1));
        applyDamage(u, Math.round(mine.damage * mult * falloff));
      }
    }
  }

  // Tàu đổ bộ cập sát bờ biển địch -> hạ cửa đổ bộ & thả quân lên bờ đất gần nhất (GĐ4B)
  function tryUnloadLandingCraft(ship) {
    if (!ship || !ship.alive || !ship.isTransport || ship.hasUnloaded || ship.cargoUnits.length === 0) return false;
    if (!window.BattleMap || !window.BattleMap.findNearestLandPoint) return false;
    if (ship.team === "player" && ship.x < -24) return false;

    var landSpot = window.BattleMap.findNearestLandPoint(ship.x, ship.z, 7.5);
    if (!landSpot) return false;

    ship.hasUnloaded = true;
    if (ship.model && ship.model.userData) {
      if (ship.model.userData.cargoGroup) ship.model.userData.cargoGroup.visible = false;
      if (ship.model.userData.ramp) ship.model.userData.ramp.rotation.x = 1.25;
    }

    var spawnedCount = 0;
    for (var i = 0; i < ship.cargoUnits.length; i++) {
      var cType = ship.cargoUnits[i];
      var ox = (i - 1) * 2.4;
      var oz = -1.6 - (i % 2) * 1.4;
      var pos = window.BattleMap.resolveObstaclePush(landSpot.x + ox, landSpot.z + oz, 1.8);
      var troop = spawn({
        type: cType,
        team: ship.team,
        x: pos.x,
        z: pos.z,
        rotY: ship.team === "player" ? Math.PI / 2 : -Math.PI / 2,
        isDisembarked: true,
        isReinforcement: true
      });
      if (troop) {
        spawnedCount++;
        if (window.BattleFX) {
          window.BattleFX.spawnOrderMarker({ x: pos.x, z: pos.z }, ship.team === "enemy");
        }
      }
    }

    if (spawnedCount > 0 && ship.team === "player" && window.GameUI) {
      window.GameUI.showToast("⚓ Tàu đổ bộ đã cập bờ, thả " + spawnedCount + " đơn vị lên đất liền!");
    }
    return true;
  }

  function getMuzzleWorldPos(u, target) {
    var dx = target.x - u.x;
    var dz = target.z - u.z;
    var dist = Math.sqrt(dx * dx + dz * dz) || 1;
    var nx = dx / dist;
    var nz = dz / dist;

    if (u.isAir) {
      return {
        x: u.x + nx * 1.4,
        y: Math.max(2.0, (u.model.position.y || u.flyHeight) - 0.35),
        z: u.z + nz * 1.4
      };
    }
    if (u.isNaval) {
      return {
        x: u.x + nx * 2.6,
        y: u.isSubmarine ? 0.2 : 1.55,
        z: u.z + nz * 2.6
      };
    }
    if (u.type === "player_hq") {
      return { x: u.x + nx * 2.6, y: u.baseY + 4.8, z: u.z + nz * 2.6 };
    }
    if (u.type === "tank" || u.type === "heavy_tank" || u.type === "spg") {
      return { x: u.x + nx * 2.9, y: u.baseY + 1.45, z: u.z + nz * 2.9 };
    }
    if (u.type === "mlrs") {
      return { x: u.x + nx * 1.8, y: u.baseY + 1.9, z: u.z + nz * 1.8 };
    }
    if (u.type === "howitzer" || u.type === "at_gun") {
      return { x: u.x + nx * 2.4, y: u.baseY + 1.15, z: u.z + nz * 2.4 };
    }
    if (u.type === "apc" || u.type === "aa_gun") {
      return { x: u.x + nx * 2.0, y: u.baseY + 1.65, z: u.z + nz * 2.0 };
    }
    if (u.type === "bunker") {
      return { x: u.x + nx * 2.0, y: u.baseY + 2.35, z: u.z + nz * 2.0 };
    }
    if (u.type === "enemy_base") {
      var cosR = Math.cos(u.rotY);
      var sinR = Math.sin(u.rotY);
      var tx = u.x + 1.85 * cosR + (-0.25) * sinR;
      var tz = u.z - 1.85 * sinR + (-0.25) * cosR;
      return { x: tx + nx * 1.45, y: u.baseY + 3.65, z: tz + nz * 1.45 };
    }
    return { x: u.x + nx * 0.9, y: u.baseY + 0.95, z: u.z + nz * 0.9 };
  }

  function getExplosionSizeForProjectile(pKind) {
    if (pKind === "torpedo") return "torpedo";
    if (pKind === "naval_shell") return "naval";
    if (pKind === "air_bomb") return "air_bomb";
    if (pKind === "air_rocket") return "air_rocket";
    if (pKind === "artillery_shell") return "artillery";
    if (pKind === "rocket") return "rocket";
    if (pKind === "heavy_shell") return "heavy";
    if (pKind === "shell") return "medium";
    if (pKind === "commando_burst") return "commando";
    if (pKind === "autocannon") return "autocannon";
    if (pKind === "aa_burst") return "aa";
    return "small";
  }

  function launchSingleProjectile(attacker, target, overrideHitPos) {
    var pKind = attacker.projectileType || "bullet";
    if (attacker.type === "fighter" && target && target.isAir) {
      pKind = "air_rocket";
    } else if ((attacker.isNaval || attacker.type === "player_hq") && target && target.isAir) {
      pKind = "aa_burst";
    } else if (attacker.isSubmarine && target && !target.isNaval) {
      pKind = "shell";
    }

    var muzzle = getMuzzleWorldPos(attacker, target || { x: overrideHitPos.x, z: overrideHitPos.z });
    var isHeavyArc = (pKind === "shell" || pKind === "heavy_shell" || pKind === "artillery_shell" || pKind === "naval_shell" || pKind === "rocket");

    var spread = pKind === "rocket" ? 3.2 : (pKind === "artillery_shell" || pKind === "air_bomb" || pKind === "naval_shell" ? 1.5 : (isHeavyArc ? 0.9 : 0.45));
    var targetY = target
      ? (target.isAir ? (target.model.position.y || target.flyHeight) : ((target.type === "capital" || target.type === "player_hq") ? 2.2 : (target.type === "enemy_base" ? 1.5 : 0.7)))
      : 0.6;
    var hitPos = overrideHitPos || {
      x: target.x + (Math.random() - 0.5) * spread,
      y: targetY,
      z: target.z + (Math.random() - 0.5) * spread
    };

    var flashScale = (pKind === "artillery_shell" || pKind === "heavy_shell" || pKind === "rocket" || pKind === "naval_shell")
      ? 1.55
      : (pKind === "air_bomb" || pKind === "torpedo" ? 0.5 : (pKind === "shell" ? 1.3 : 0.7));
    var expSize = getExplosionSizeForProjectile(pKind);
    var splashRad = attacker.splashRadius || 0;
    var attackerTeam = attacker.team;
    var canHitAirSplash = (pKind === "aa_burst");
    var mainDmg = target ? computeDamage(attacker, target) : attacker.damage;

    if (window.BattleFX) {
      if (pKind !== "air_bomb" && pKind !== "torpedo") {
        window.BattleFX.spawnMuzzleFlash(muzzle, flashScale);
      }
      window.BattleFX.spawnProjectile({
        kind: pKind,
        start: muzzle,
        target: hitPos,
        speed: pKind === "aa_burst" ? 64.0 : (attacker.type === "fighter" && target && target.isAir ? 54.0 : attacker.projectileSpeed),
        arcHeight: attacker.arcHeight,
        color: attackerTeam === "player"
          ? (pKind === "aa_burst" ? 0x7dd3fc : (pKind === "rocket" || pKind === "air_rocket" ? 0xf97316 : (isHeavyArc ? 0xffb703 : 0xffe066)))
          : (pKind === "rocket" || pKind === "air_rocket" ? 0xef4444 : (isHeavyArc ? 0xff6b35 : 0xfca5a5)),
        onHit: function (impactPos) {
          if (window.BattleFX) {
            window.BattleFX.spawnExplosion(impactPos, expSize);
          }
          if (target && target.alive && !overrideHitPos) {
            applyDamage(target, mainDmg);
          }
          if (splashRad > 0) {
            for (var i = 0; i < units.length; i++) {
              var other = units[i];
              if (!other.alive || other.isMine || other.team === attackerTeam) continue;
              if (other === target && !overrideHitPos) continue;
              if (other.isAir && !canHitAirSplash) continue;
              if (!other.isAir && canHitAirSplash && target && target.isAir) continue;
              var sdx = other.x - impactPos.x;
              var sdz = other.z - impactPos.z;
              var sDist = Math.sqrt(sdx * sdx + sdz * sdz);
              if (sDist <= splashRad + other.radius * 0.5) {
                var falloff = Math.max(0.3, 1 - sDist / (splashRad + other.radius + 0.5));
                var splashDmg = computeDamage(attacker, other);
                applyDamage(other, Math.round(splashDmg * (overrideHitPos ? 0.9 : 0.52) * falloff));
              }
            }
          }
        }
      });
    } else if (target && target.alive) {
      applyDamage(target, mainDmg);
    }
  }

  function fireAtTarget(attacker, target) {
    if (!attacker || !target || !attacker.alive || !target.alive) return;
    attacker.fireCooldown = attacker.fireRate * (0.92 + Math.random() * 0.16);

    if (attacker.model && attacker.model.userData && attacker.model.userData.barrelGroup) {
      attacker.recoilOffset = 0.52;
    }

    if (attacker.salvoCount > 1) {
      attacker.salvoLeft = attacker.salvoCount - 1;
      attacker.salvoTimer = attacker.salvoDelay;
      attacker.salvoTargetPos = {
        x: target.x,
        y: target.isAir ? (target.model.position.y || target.flyHeight) : 0.6,
        z: target.z
      };
      launchSingleProjectile(attacker, target, {
        x: target.x + (Math.random() - 0.5) * 3.0,
        y: attacker.salvoTargetPos.y,
        z: target.z + (Math.random() - 0.5) * 3.0
      });
      return;
    }

    launchSingleProjectile(attacker, target, null);
  }

  // Tìm mục tiêu phù hợp nhất theo binh chủng & chiến thuật AI của quốc gia (GĐ5A)
  function findNearestEnemy(u, maxRange, preferCategory) {
    var limit = maxRange || 9999;

    if (u.prioritizeAir && u.canTargetAir) {
      var bestAir = null;
      var bestAirDist = limit;
      for (var a = 0; a < units.length; a++) {
        var ac = units[a];
        if (!ac.alive || ac.isMine || !ac.isAir || ac.team === u.team) continue;
        var adx = ac.x - u.x;
        var adz = ac.z - u.z;
        var ad = Math.sqrt(adx * adx + adz * adz) - ac.radius;
        if (ad < bestAirDist) {
          bestAirDist = ad;
          bestAir = ac;
        }
      }
      if (bestAir) return bestAir;
    }

    if (u.isSubmarine) {
      var bestShip = null;
      var bestShipDist = limit;
      for (var s = 0; s < units.length; s++) {
        var sc = units[s];
        if (!sc.alive || sc.isMine || !sc.isNaval || sc.team === u.team) continue;
        var sdx = sc.x - u.x;
        var sdz = sc.z - u.z;
        var sd = Math.sqrt(sdx * sdx + sdz * sdz) - sc.radius;
        if (sd < bestShipDist) {
          bestShipDist = sd;
          bestShip = sc;
        }
      }
      if (bestShip) return bestShip;
    }

    if (preferCategory) {
      var bestPref = null;
      var bestPrefDist = limit;
      for (var p = 0; p < units.length; p++) {
        var pc = units[p];
        if (!pc.alive || pc.isMine || pc.team === u.team || pc.category !== preferCategory) continue;
        if (pc.isAir && !u.canTargetAir) continue;
        var pdx = pc.x - u.x;
        var pdz = pc.z - u.z;
        var pd = Math.sqrt(pdx * pdx + pdz * pdz) - pc.radius;
        if (pd < bestPrefDist) {
          bestPrefDist = pd;
          bestPref = pc;
        }
      }
      if (bestPref) return bestPref;
    }

    var best = null;
    var bestDist = limit;
    for (var i = 0; i < units.length; i++) {
      var cand = units[i];
      if (!cand.alive || cand.isMine || cand.team === u.team) continue;
      if (cand.isAir && !u.canTargetAir) continue;
      var dx = cand.x - u.x;
      var dz = cand.z - u.z;
      var d = Math.sqrt(dx * dx + dz * dz) - cand.radius;
      if (d < bestDist) {
        bestDist = d;
        best = cand;
      }
    }
    return best;
  }

  // Tính tầm phát hiện mục tiêu & ưu tiên mục tiêu theo phong cách tác chiến từng quốc gia (GĐ5A)
  function getEffectiveEnemyAIProfile(u, cap) {
    if (u.team !== "enemy" || u.isBuilding) {
      return { aggro: u.aggroRange, preferCat: null, holdLine: false };
    }

    if (battleMode === "defense") {
      // Trong chế độ Địch phản công -> toàn quân địch chủ động tràn sang đánh Sở chỉ huy ta
      return { aggro: 9999, preferCat: null, holdLine: false };
    }

    if (enemyAiStyle === "blitz") {
      // Đánh nhanh: bộ binh, đặc công, thiết giáp, tăng chủ động lao lên từ rất xa
      var isFast = u.type === "apc" || u.type === "tank" || u.type === "commando" || u.type === "infantry";
      return { aggro: isFast ? u.aggroRange * 1.55 : u.aggroRange * 1.15, preferCat: null, holdLine: false };
    }

    if (enemyAiStyle === "commando_raid") {
      // Đột kích thọc sườn: ưu tiên săn Pháo & Bộ binh phe ta
      var isRaider = u.type === "commando" || u.type === "apc";
      return { aggro: isRaider ? u.aggroRange * 1.6 : u.aggroRange, preferCat: isRaider ? "artillery" : null, holdLine: false };
    }

    if (enemyAiStyle === "fortress") {
      // Pháo đài cố thủ: giữ đội hình sát tuyến công sự & mìn, không đuổi quá xa
      return { aggro: u.aggroRange * 0.85, preferCat: null, holdLine: true };
    }

    if (enemyAiStyle === "artillery") {
      // Pháo kích tầm xa: pháo bắn rất sớm, quân hộ tống giữ trận địa quanh pháo
      return {
        aggro: u.category === "artillery" ? u.aggroRange * 1.2 : u.aggroRange * 0.9,
        preferCat: u.category === "artillery" ? "infantry" : null,
        holdLine: u.category !== "artillery"
      };
    }

    if (enemyAiStyle === "air_assault" || enemyAiStyle === "naval_air") {
      // Không kích & Hải-Không: máy bay & tàu chiến chủ động săn tăng/tàu phe ta từ rất sớm
      var isAirOrSea = u.isAir || u.isNaval;
      return {
        aggro: isAirOrSea ? 75.0 : u.aggroRange,
        preferCat: u.isAir ? "tank" : (u.isNaval ? "naval" : null),
        holdLine: false
      };
    }

    if (enemyAiStyle === "superpower_layered") {
      // Phòng thủ 3 lớp của Siêu cường:
      // - Lớp 1 (homeX < 18): giao chiến chủ động ngay
      // - Lớp 2 (18 <= homeX < 31): giữ vững tuyến 2 cho đến khi địch áp sát hoặc Thủ đô bị thương
      // - Lớp 3 / Không quân / Hải quân: phản kích mạnh khi chiến tuyến bị chọc thủng
      var capDamaged = cap && cap.maxHp > 0 && cap.hp < cap.maxHp * 0.85;
      if (u.isAir || u.isNaval) {
        return { aggro: 72.0, preferCat: u.isAir ? "artillery" : "naval", holdLine: false };
      }
      if (u.homeX < 18) {
        return { aggro: u.aggroRange * 1.25, preferCat: null, holdLine: false };
      }
      if (u.homeX < 31) {
        return { aggro: capDamaged ? 65.0 : u.aggroRange * 0.92, preferCat: null, holdLine: !capDamaged };
      }
      return { aggro: capDamaged ? 70.0 : u.aggroRange * 0.85, preferCat: null, holdLine: !capDamaged };
    }

    return { aggro: u.aggroRange, preferCat: null, holdLine: false };
  }

  function aimAt(u, target, dt) {
    var dx = target.x - u.x;
    var dz = target.z - u.z;
    var worldAngle = Math.atan2(dx, dz);

    if (u.model && u.model.userData && u.model.userData.turret) {
      var turret = u.model.userData.turret;
      var localDesired = worldAngle - u.rotY;
      turret.rotation.y = lerpAngle(turret.rotation.y, localDesired, dt * 6.5);
    } else if (!u.isBuilding) {
      u.rotY = lerpAngle(u.rotY, worldAngle, dt * 7.0);
      u.model.rotation.y = u.rotY;
    }
  }

  function moveUnitToward(u, tx, tz, dt) {
    if (u.isBuilding || u.speed <= 0) return false;
    var dx = tx - u.x;
    var dz = tz - u.z;
    var dist = Math.sqrt(dx * dx + dz * dz);
    if (dist < 0.35) return false;

    var dirX = dx / dist;
    var dirZ = dz / dist;

    var sepX = 0;
    var sepZ = 0;
    for (var i = 0; i < units.length; i++) {
      var other = units[i];
      if (!other.alive || other === u || other.isMine) continue;
      if (Boolean(other.isAir) !== Boolean(u.isAir)) continue;
      if (Boolean(other.isNaval) !== Boolean(u.isNaval)) continue;
      var ox = u.x - other.x;
      var oz = u.z - other.z;
      var minSep = u.radius + other.radius + (u.isAir ? 1.8 : (u.isNaval ? 1.2 : 0.45));
      var dSq = ox * ox + oz * oz;
      if (dSq > 0.0001 && dSq < minSep * minSep) {
        var d = Math.sqrt(dSq);
        var push = (minSep - d) / minSep;
        sepX += (ox / d) * push * 2.1;
        sepZ += (oz / d) * push * 2.1;
      }
    }

    var vx = dirX * u.speed + sepX;
    var vz = dirZ * u.speed + sepZ;
    var vLen = Math.sqrt(vx * vx + vz * vz) || 1;
    var step = Math.min(dist, u.speed * dt);

    var nextX = u.x + (vx / vLen) * step;
    var nextZ = u.z + (vz / vLen) * step;
    var resolved;
    if (u.isAir) {
      resolved = window.BattleMap.clampToMap(nextX, nextZ, u.radius);
    } else if (u.isNaval) {
      resolved = window.BattleMap.resolveNavalMove(nextX, nextZ, u.radius, u.x, u.z);
    } else {
      resolved = window.BattleMap.resolveObstaclePush(nextX, nextZ, u.radius, u.x, u.z);
    }

    u.x = resolved.x;
    u.z = resolved.z;
    u.root.position.set(u.x, u.baseY, u.z);

    var moveAngle = Math.atan2(vx, vz);
    var prevRot = u.rotY;
    u.rotY = lerpAngle(u.rotY, moveAngle, dt * (u.isAir ? 4.8 : (u.isNaval ? 3.2 : 6.0)));
    u.model.rotation.y = u.rotY;

    if (u.isAir) {
      var turnDiff = u.rotY - prevRot;
      while (turnDiff > Math.PI) turnDiff -= Math.PI * 2;
      while (turnDiff < -Math.PI) turnDiff += Math.PI * 2;
      var targetRoll = Math.max(-0.42, Math.min(0.42, -turnDiff * 4.5));
      u.model.rotation.z += (targetRoll - u.model.rotation.z) * Math.min(1, dt * 6.0);
      var targetPitch = u.type === "helicopter" ? 0.14 : 0.04;
      u.model.rotation.x += (targetPitch - u.model.rotation.x) * Math.min(1, dt * 5.0);
    }

    if (isSquadType(u.type) && u.model.userData && u.model.userData.soldiers) {
      u.walkPhase += dt * (u.type === "commando" ? 12.0 : 9.5);
      var swing = Math.sin(u.walkPhase) * 0.58;
      var soldiers = u.model.userData.soldiers;
      for (var s = 0; s < soldiers.length; s++) {
        var sud = soldiers[s].userData;
        if (sud.leftLeg) sud.leftLeg.rotation.x = swing;
        if (sud.rightLeg) sud.rightLeg.rotation.x = -swing;
        if (sud.leftArm) sud.leftArm.rotation.x = -swing * 0.7;
        if (sud.rightArm) sud.rightArm.rotation.x = swing * 0.35;
      }
    }

    if (u.isVehicle && u.model.userData && u.model.userData.wheels) {
      var wheels = u.model.userData.wheels;
      for (var w = 0; w < wheels.length; w++) {
        wheels[w].rotation.x += step * 1.4;
      }
    }
    return true;
  }

  function resetSoldierPose(u) {
    if (!u || !isSquadType(u.type) || !u.model || !u.model.userData || !u.model.userData.soldiers) return;
    var soldiers = u.model.userData.soldiers;
    for (var s = 0; s < soldiers.length; s++) {
      var sud = soldiers[s].userData;
      if (sud.leftLeg) sud.leftLeg.rotation.x = 0;
      if (sud.rightLeg) sud.rightLeg.rotation.x = 0;
      if (sud.leftArm) sud.leftArm.rotation.x = 0;
      if (sud.rightArm) sud.rightArm.rotation.x = 0;
    }
  }

  function updateVisualsOnly(dt, elapsedSec) {
    var cam = window.Engine3D ? window.Engine3D.getCamera() : null;
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      if (!u.alive) continue;

      if (u.isAir && u.model) {
        var ud = u.model.userData || {};
        if (ud.mainRotor) ud.mainRotor.rotation.y += Math.max(dt, 0.016) * 20.0;
        if (ud.tailRotor) ud.tailRotor.rotation.x += Math.max(dt, 0.016) * 28.0;
        if (ud.props) {
          for (var pr = 0; pr < ud.props.length; pr++) {
            ud.props[pr].rotation.z += Math.max(dt, 0.016) * 26.0;
          }
        }
        if (ud.afterburners) {
          var flick = 0.85 + Math.sin(elapsedSec * 36 + i) * 0.28;
          for (var af = 0; af < ud.afterburners.length; af++) {
            ud.afterburners[af].scale.set(1, flick, 1);
          }
        }
        var bobY = u.flyHeight + Math.sin(elapsedSec * (u.type === "helicopter" ? 3.2 : 2.1) + u.bobPhase) * 0.26;
        u.model.position.y = bobY;
        if (u.altLine) u.altLine.scale.y = bobY;
        if (u.hpBar) u.hpBar.group.position.y = bobY + 2.25;
      } else if (u.isNaval && u.model) {
        u.model.position.y = Math.sin(elapsedSec * 2.2 + u.bobPhase) * 0.08;
        u.model.rotation.z = Math.sin(elapsedSec * 1.6 + u.bobPhase) * 0.03;
      }

      if (cam && u.hpBar && u.hpBar.group.visible) {
        u.hpBar.group.quaternion.copy(cam.quaternion);
      }

      if (u.flagRef && u.flagRef.cloth) {
        u.flagRef.cloth.rotation.y = Math.sin(elapsedSec * 4.5 + i) * 0.18;
      }

      if (u.recoilOffset > 0 && u.model && u.model.userData && u.model.userData.barrelGroup) {
        u.recoilOffset = Math.max(0, u.recoilOffset - dt * 1.9);
        var baseZ = u.type === "heavy_tank" ? 1.1 : (u.type === "at_gun" ? 0.45 : (u.isNaval ? 0.32 : 0.95));
        u.model.userData.barrelGroup.position.z = baseZ - u.recoilOffset;
      }

      if (u.isMine && u.detected && u.model && u.model.userData && u.model.userData.warnRing) {
        u.model.userData.warnRing.visible = true;
        var mPulse = 0.95 + Math.sin(elapsedSec * 7.5 + i) * 0.12;
        u.model.userData.warnRing.scale.set(mPulse, mPulse, 1);
      }
    }
  }

  function handleEngineerAbilities(eng, dt) {
    if (eng.defuseCooldown > 0) eng.defuseCooldown = Math.max(0, eng.defuseCooldown - dt);
    if (eng.repairCooldown > 0) eng.repairCooldown = Math.max(0, eng.repairCooldown - dt);

    if (eng.canDefuseMine || eng.canDetectMine) {
      for (var m = 0; m < units.length; m++) {
        var mine = units[m];
        if (!mine.alive || !mine.isMine || mine.team === eng.team) continue;
        var mdx = mine.x - eng.x;
        var mdz = mine.z - eng.z;
        var md = Math.sqrt(mdx * mdx + mdz * mdz);
        if (md <= eng.mineDetectRange) {
          mine.detected = true;
          if (mine.model && mine.model.userData && mine.model.userData.warnRing) {
            mine.model.userData.warnRing.visible = true;
          }
        }
        if (eng.canDefuseMine && md <= eng.mineDefuseRange && eng.defuseCooldown <= 0) {
          mine.alive = false;
          mine.root.visible = false;
          eng.defuseCooldown = eng.mineDefuseRate;
          if (window.BattleFX && window.BattleFX.spawnDefuseEffect) {
            window.BattleFX.spawnDefuseEffect({ x: mine.x, y: 0.3, z: mine.z });
          }
          break;
        }
      }
    }

    if (eng.canRepair && eng.repairCooldown <= 0) {
      var bestAlly = null;
      var lowestRatio = 0.99;
      for (var a = 0; a < units.length; a++) {
        var ally = units[a];
        if (!ally.alive || ally === eng || ally.team !== eng.team || !ally.isVehicle) continue;
        if (ally.hp >= ally.maxHp) continue;
        var adx = ally.x - eng.x;
        var adz = ally.z - eng.z;
        if (adx * adx + adz * adz <= eng.repairRange * eng.repairRange) {
          var ratio = ally.hp / Math.max(1, ally.maxHp);
          if (ratio < lowestRatio) {
            lowestRatio = ratio;
            bestAlly = ally;
          }
        }
      }
      if (bestAlly) {
        bestAlly.hp = Math.min(bestAlly.maxHp, bestAlly.hp + eng.repairAmount);
        updateHealthBarVisual(bestAlly);
        eng.repairCooldown = eng.repairCooldownMax;
        if (window.BattleFX && window.BattleFX.spawnRepairEffect) {
          window.BattleFX.spawnRepairEffect({ x: bestAlly.x, y: 1.0, z: bestAlly.z });
        }
      }
    }
  }

  function updateCombat(dt, elapsedSec) {
    computeAirSuperiority();
    updateVisualsOnly(dt, elapsedSec);

    var capital = getCapital();
    var playerHq = getPlayerHQ();

    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      if (!u.alive) continue;

      if (u.isMine) {
        for (var j = 0; j < units.length; j++) {
          var stepper = units[j];
          if (!stepper.alive || stepper.isMine || stepper.isBuilding || stepper.isAir || stepper.isNaval || stepper.team === u.team) continue;
          if (stepper.canDefuseMine) continue;
          var sdx = stepper.x - u.x;
          var sdz = stepper.z - u.z;
          var trig = (u.triggerRadius || 2.6) + stepper.radius * 0.4;
          if (sdx * sdx + sdz * sdz <= trig * trig) {
            detonateMine(u);
            break;
          }
        }
        continue;
      }

      if (u.fireCooldown > 0) {
        u.fireCooldown = Math.max(0, u.fireCooldown - dt);
      }

      if (u.salvoLeft > 0 && u.salvoTargetPos) {
        u.salvoTimer -= dt;
        if (u.salvoTimer <= 0) {
          u.salvoTimer = u.salvoDelay;
          u.salvoLeft--;
          launchSingleProjectile(u, null, {
            x: u.salvoTargetPos.x + (Math.random() - 0.5) * 4.0,
            y: typeof u.salvoTargetPos.y === "number" ? u.salvoTargetPos.y : 0.6,
            z: u.salvoTargetPos.z + (Math.random() - 0.5) * 4.0
          });
        }
      }

      if (u.canDefuseMine || u.canRepair || u.canDetectMine) {
        handleEngineerAbilities(u, dt);
      }

      if (u.isTransport && !u.hasUnloaded) {
        tryUnloadLandingCraft(u);
      }

      if ((u.isVehicle || u.isBuilding || u.isNaval) && u.hp < u.maxHp * 0.55) {
        u.smokeTimer -= dt;
        if (u.smokeTimer <= 0) {
          u.smokeTimer = (u.type === "capital" || u.type === "player_hq") ? 0.35 : (u.type === "enemy_base" ? 0.42 : 0.55);
          if (window.BattleFX) {
            window.BattleFX.spawnDamageSmoke({
              x: u.x,
              y: (u.type === "capital" || u.type === "player_hq") ? 3.8 : (u.type === "enemy_base" ? 2.6 : 1.35),
              z: u.z
            });
          }
        }
      }

      if (u.type === "capital") continue;

      var aiProf = getEffectiveEnemyAIProfile(u, capital);
      var target = null;
      if (u.orderTargetId) {
        var ordered = getById(u.orderTargetId);
        if (ordered && ordered.alive && (!ordered.isAir || u.canTargetAir)) {
          target = ordered;
        } else {
          u.orderTargetId = null;
        }
      }

      if (!target) {
        target = findNearestEnemy(u, aiProf.aggro, aiProf.preferCat);
      }

      // Trong chế độ Tấn công: quân ta tự tiến về Thủ đô địch nếu chưa có lệnh khác
      if (!target && battleMode === "attack" && u.team === "player" && !u.moveTarget && !u.isBuilding && capital && capital.alive) {
        target = capital;
      }

      // Trong chế độ Phòng thủ: quân địch tự tiến về Sở chỉ huy phe ta; quân ta tự phòng thủ quanh tuyến & đánh địch gần nhất
      if (!target && battleMode === "defense" && u.team === "enemy" && !u.isBuilding && playerHq && playerHq.alive) {
        target = playerHq;
      }
      if (!target && battleMode === "defense" && u.team === "player" && !u.isBuilding && !u.moveTarget) {
        target = findNearestEnemy(u, u.aggroRange * 1.45, null);
      }

      if (!target && u.team === "enemy" && u.isReinforcement && !u.isBuilding) {
        target = findNearestEnemy(u, 9999, null);
      }

      var moved = false;

      if (u.moveTarget) {
        var mdx = u.moveTarget.x - u.x;
        var mdz = u.moveTarget.z - u.z;
        if (mdx * mdx + mdz * mdz < 1.8) {
          u.moveTarget = null;
        } else {
          moved = moveUnitToward(u, u.moveTarget.x, u.moveTarget.z, dt);
        }

        if (target) {
          var tdx = target.x - u.x;
          var tdz = target.z - u.z;
          var tDist = Math.sqrt(tdx * tdx + tdz * tdz) - target.radius;
          if (tDist <= u.range) {
            aimAt(u, target, dt);
            if (u.fireCooldown <= 0) {
              fireAtTarget(u, target);
            }
          }
        }
      } else if (u.isTransport && !u.hasUnloaded && u.team === "player" && battleMode === "attack" && capital) {
        moved = moveUnitToward(u, Math.min(20, capital.x - 16), 9.0, dt);
        tryUnloadLandingCraft(u);
        if (target) {
          var ldx = target.x - u.x;
          var ldz = target.z - u.z;
          if (Math.sqrt(ldx * ldx + ldz * ldz) - target.radius <= u.range && u.fireCooldown <= 0) {
            fireAtTarget(u, target);
          }
        }
      } else if (target) {
        var dx = target.x - u.x;
        var dz = target.z - u.z;
        var distToEdge = Math.sqrt(dx * dx + dz * dz) - target.radius;

        if (distToEdge <= u.range) {
          if (u.type === "fighter") {
            var curAng = Math.atan2(u.z - target.z, u.x - target.x);
            var orbitAng = curAng + u.orbitDir * 0.55;
            var orbitR = Math.max(12.0, Math.min(20.0, u.range * 0.68));
            moved = moveUnitToward(u, target.x + Math.cos(orbitAng) * orbitR, target.z + Math.sin(orbitAng) * orbitR, dt);
          } else {
            aimAt(u, target, dt);
          }
          if (u.fireCooldown <= 0) {
            fireAtTarget(u, target);
          }
        } else if (!u.isBuilding) {
          // Nếu địch có chiến thuật giữ tuyến (fortress / layered), chỉ đuổi tối đa 14 đơn vị quanh home
          var distFromHome = Math.hypot(u.x - u.homeX, u.z - u.homeZ);
          if (u.team === "enemy" && aiProf.holdLine && !u.isReinforcement && distFromHome > 14.0) {
            moved = moveUnitToward(u, u.homeX, u.homeZ, dt);
          } else {
            moved = moveUnitToward(u, target.x, target.z, dt);
            if (!u.isAir && !u.isNaval) aimAt(u, target, dt);
          }
        }
      } else if (u.team === "enemy" && !u.isBuilding && !u.isReinforcement && battleMode === "attack") {
        var hdx = u.homeX - u.x;
        var hdz = u.homeZ - u.z;
        if (hdx * hdx + hdz * hdz > 4.0) {
          moved = moveUnitToward(u, u.homeX, u.homeZ, dt);
        }
      }

      if (u.isAir && !moved && u.model) {
        u.model.rotation.z *= Math.max(0, 1 - dt * 5.0);
        u.model.rotation.x *= Math.max(0, 1 - dt * 5.0);
      }
      if (!moved) {
        resetSoldierPose(u);
      }
    }
  }

  function getPlayerSurvivorCounts() {
    var counts = {};
    var allowed = (window.GameConfig && window.GameConfig.BATTLE && window.GameConfig.BATTLE.ALLOWED_UNITS) || ["infantry", "tank"];
    for (var a = 0; a < allowed.length; a++) {
      counts[allowed[a]] = 0;
    }
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      if (u.alive && u.team === "player" && !u.isBuilding && !u.isMine && !u.isDisembarked) {
        counts[u.type] = (counts[u.type] || 0) + 1;
      }
    }
    return counts;
  }

  return {
    init: init,
    clear: clear,
    setBattleContext: setBattleContext,
    setOnUnitDestroyed: setOnUnitDestroyed,
    spawn: spawn,
    getById: getById,
    getAll: getAll,
    getAliveByTeam: getAliveByTeam,
    getAliveMobileByTeam: getAliveMobileByTeam,
    getCapital: getCapital,
    getPlayerHQ: getPlayerHQ,
    getAliveEnemyBases: getAliveEnemyBases,
    getEnemyBaseStatus: getEnemyBaseStatus,
    getAliveEnemySpawnPoints: getAliveEnemySpawnPoints,
    getAliveCommandPoints: getAliveCommandPoints,
    getAirSuperiorityStatus: getAirSuperiorityStatus,
    isAirType: isAirType,
    isNavalType: isNavalType,
    clearSelection: clearSelection,
    setSelected: setSelected,
    selectByFilter: selectByFilter,
    getSelectedPlayerUnits: getSelectedPlayerUnits,
    repositionUnit: repositionUnit,
    commandMove: commandMove,
    commandAttack: commandAttack,
    applyDirectDamage: applyDirectDamage,
    updateVisualsOnly: updateVisualsOnly,
    updateCombat: updateCombat,
    getPlayerSurvivorCounts: getPlayerSurvivorCounts
  };
})();