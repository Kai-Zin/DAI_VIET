// Hệ thống Luật chơi Mặt Trận (v1.0.34):
// - 5 thị trấn chiếm được (10s không địch); 100 sĩ khí mỗi phe, tụt 1/5s mỗi thị trấn kém
// - Xe tiếp tế chạy từ HQ đến thị trấn đang giữ -> tới nơi mới cộng điểm tiếp tế
// - Tiền đồn gọi quân tại chỗ, nạp đạn, bị phá thì nổ
// - Mỗi trận 1 khác (không lặp nhiệm vụ 2 trận liền): 5 nhiệm vụ, 4 thời tiết, 4 tính cách địch,
//   cầu sập ngẫu nhiên (luôn có đường đi), 1-2 sự kiện giữa trận (thả hàng / viện binh / pháo kích)
// - 3 sao, thưởng Tiền/Thép/Dầu/XP tướng/huân chương, thua nhận 25%, thắng 3 trận liền có hòm, chừa onVictoryParade()
window.FrontlineRules = (function () {
  var META_KEY = "dai_chien_luoc_frontline_meta_v1";

  var active = false;
  var ended = false;
  var matchTime = 0;
  var maxDuration = 780;
  var moraleDrainTimer = 5;
  var supplyTimer = { player: 12, enemy: 12 };

  var morale = { player: 100, enemy: 100 };
  var supplyPoints = { player: 80, enemy: 80 };
  var stats = {
    playerSpawned: 0, playerLost: 0,
    enemySpawned: 0, enemyLost: 0,
    escortDelivered: 0, escortLost: 0
  };

  var towns = []; // { id, name, x, z, owner, progress, capTeam, ringMesh, flagMesh }
  var townGroup = null;
  var currentSetup = null; // { mission, weather, difficulty, personality, collapsedBridgeId, events }
  var triggeredEvents = [];
  var onEndCb = null;

  function D() { return window.FrontlineMapData; }
  function C() { return window.FrontlineCombat; }
  function CFG() { return (window.GameConfig && window.GameConfig.FRONTLINE) || {}; }

  function loadMeta() {
    try {
      var raw = localStorage.getItem(META_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return { lastMission: "", winStreak: 0, medals: 0 };
  }

  function saveMeta(m) {
    try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch (e) {}
  }

  function pickRandom(arr, exclude) {
    var pool = arr.filter(function (x) { return x !== exclude; });
    if (pool.length === 0) pool = arr;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  // Bốc ngẫu nhiên thiết lập trận đấu mới (báo trước khi vào, không lặp nhiệm vụ 2 trận liền)
  function rollMatchSetup(difficulty) {
    var cfg = CFG();
    var meta = loadMeta();
    var mKeys = Object.keys(cfg.MISSIONS || { conquest: {} });
    var wKeys = Object.keys(cfg.WEATHERS || { sunny: {} });
    var pKeys = (cfg.AI && cfg.AI.PERSONALITIES) || ["rush", "defend", "ambush_supply", "armor_focus"];
    var eKeys = Object.keys(cfg.EVENTS || { airdrop: {}, reinforcement: {}, barrage: {} });

    var missionId = pickRandom(mKeys, meta.lastMission);
    var weatherId = pickRandom(wKeys, null);
    var personality = pickRandom(pKeys, null);
    // 35% có 1 cầu phụ bị sập sẵn (chỉ chọn Cầu Phao hoặc Cầu Đá Bắc để luôn đảm bảo có đường đi)
    var collapsedBridgeId = Math.random() < 0.35 ? (Math.random() < 0.5 ? "mid_pontoon" : "north_stone") : null;

    var evCount = Math.random() < 0.5 ? 1 : 2;
    var evList = [];
    for (var i = 0; i < evCount; i++) {
      evList.push({
        id: eKeys[Math.floor(Math.random() * eKeys.length)],
        triggerAt: 120 + i * 180 + Math.floor(Math.random() * 60),
        done: false
      });
    }

    currentSetup = {
      missionId: missionId,
      mission: (cfg.MISSIONS && cfg.MISSIONS[missionId]) || { id: missionId, name: "Giành đất", durationSec: 780, desc: "" },
      weatherId: weatherId,
      weather: (cfg.WEATHERS && cfg.WEATHERS[weatherId]) || { id: "sunny", name: "Nắng ráo", sightMult: 1.0 },
      difficulty: difficulty || "normal",
      personality: personality,
      collapsedBridgeId: collapsedBridgeId,
      events: evList
    };
    return currentSetup;
  }

  function ownerColor(owner) {
    if (owner === "player") return 0x22c55e;
    if (owner === "enemy") return 0xef4444;
    return 0xeab308;
  }

  function buildTownVisuals(parentGroup) {
    if (townGroup && townGroup.parent) townGroup.parent.remove(townGroup);
    townGroup = new THREE.Group();
    var d = D();
    var objCfg = CFG().OBJECTIVES || {};
    var rad = objCfg.captureRadius || 20;

    var defs = [
      { id: "port",      z: d.ZONES.port },
      { id: "south",     z: d.ZONES.south },
      { id: "bridge",    z: d.ZONES.bridge },
      { id: "pine_hill", z: d.ZONES.pineHill },
      { id: "east_town", z: d.ZONES.eastTown }
    ];

    var mId = currentSetup ? currentSetup.missionId : "conquest";
    towns = [];
    for (var i = 0; i < defs.length; i++) {
      var def = defs[i];
      var initOwner = "neutral";
      if (mId === "defense") {
        initOwner = (def.id === "port" || def.id === "south" || def.id === "bridge") ? "player" : "enemy";
      } else if (mId === "landing") {
        initOwner = (def.id === "port") ? "neutral" : "enemy";
      } else if (mId === "raid") {
        initOwner = (def.id === "pine_hill" || def.id === "east_town") ? "enemy" : (def.id === "port" ? "player" : "neutral");
      } else {
        if (def.id === "port" || def.id === "south") initOwner = "player";
        else if (def.id === "pine_hill" || def.id === "east_town") initOwner = "enemy";
      }

      var y = d.getSurfaceHeightAt(def.z.x, def.z.z);
      var ringMat = new THREE.MeshBasicMaterial({ color: ownerColor(initOwner), side: THREE.DoubleSide, transparent: true, opacity: 0.55, depthWrite: false });
      var ring = new THREE.Mesh(new THREE.RingGeometry(rad - 0.9, rad, 32), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(def.z.x, y + 0.35, def.z.z);
      townGroup.add(ring);

      var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 8.5, 6), new THREE.MeshStandardMaterial({ color: 0xe2e8f0 }));
      pole.position.set(def.z.x, y + 4.25, def.z.z);
      townGroup.add(pole);

      var flagMat = new THREE.MeshBasicMaterial({ color: ownerColor(initOwner), side: THREE.DoubleSide });
      var flag = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 2.2), flagMat);
      flag.position.set(def.z.x + 1.9, y + 7.2, def.z.z);
      townGroup.add(flag);

      towns.push({
        id: def.id, name: def.z.name, x: def.z.x, z: def.z.z,
        radius: rad, owner: initOwner, progress: 0, capTeam: null,
        ringMat: ringMat, flagMat: flagMat
      });
    }
    parentGroup.add(townGroup);
  }

  function startMatch(parentGroup, setup, onEndCallback) {
    currentSetup = setup || rollMatchSetup("normal");
    onEndCb = onEndCallback || null;
    active = true;
    ended = false;
    matchTime = 0;

    var objCfg = CFG().OBJECTIVES || {};
    var supCfg = CFG().SUPPLY || {};
    maxDuration = (currentSetup.mission && currentSetup.mission.durationSec) || objCfg.matchDurationSec || 780;
    morale.player = objCfg.initialMorale || 100;
    morale.enemy = objCfg.initialMorale || 100;
    moraleDrainTimer = objCfg.moraleDrainIntervalSec || 5;
    supplyPoints.player = supCfg.initialPoints || 80;
    supplyPoints.enemy = supCfg.initialPoints || 80;
    supplyTimer.player = 8;
    supplyTimer.enemy = 8;
    stats = { playerSpawned: 0, playerLost: 0, enemySpawned: 0, enemyLost: 0, escortDelivered: 0, escortLost: 0 };
    triggeredEvents = currentSetup.events ? currentSetup.events.map(function (e) { return Object.assign({}, e, { done: false }); }) : [];

    // Áp dụng cầu sập ngẫu nhiên (nếu có) và cập nhật A*
    D().resetBridges();
    if (currentSetup.collapsedBridgeId) {
      D().setBridgeDestroyed(currentSetup.collapsedBridgeId, true);
      if (window.FrontlinePathfinding && window.FrontlinePathfinding.rebuild) {
        window.FrontlinePathfinding.rebuild();
      }
    }

    // Áp dụng điều kiện thời tiết (nắng, mưa, sương mù, đêm sáng trăng)
    var w = currentSetup.weather;
    if (w && window.Engine3D && window.Engine3D.getScene) {
      var sc = window.Engine3D.getScene();
      if (sc) {
        if (typeof w.bg === "number") sc.background = new THREE.Color(w.bg);
        if (w.fogDensity) sc.fog = new THREE.FogExp2(w.bg || 0xb6bdb3, w.fogDensity);
      }
      var lights = window.Engine3D.getLights ? window.Engine3D.getLights() : null;
      if (lights && lights.dir && typeof w.sunIntensity === "number") lights.dir.intensity = w.sunIntensity;
    }

    buildTownVisuals(parentGroup);

    // Mở đầu mỗi phe: 3 tiểu đội bộ binh + 1 xe tăng (đúng luật Mục 3)
    var hqP = currentSetup.missionId === "landing" ? D().ZONES.port : D().ZONES.hqPlayer;
    var hqE = D().ZONES.hqEnemy;
    for (var p = 0; p < 3; p++) {
      var sqP = C().spawnSquad("player", "infantry", hqP.x + 14, hqP.z + (p - 1) * 14, Math.PI * 0.5);
      stats.playerSpawned += sqP.members.length;
      var sqE = C().spawnSquad("enemy", "infantry", hqE.x - 14, hqE.z + (p - 1) * 14, -Math.PI * 0.5);
      stats.enemySpawned += sqE.members.length;
    }
    C().spawnUnit({ team: "player", kind: "tank", x: hqP.x + 22, z: hqP.z, rotY: Math.PI * 0.5 });
    stats.playerSpawned++;
    C().spawnUnit({ team: "enemy", kind: "tank", x: hqE.x - 22, z: hqE.z, rotY: -Math.PI * 0.5 });
    stats.enemySpawned++;

    // Lưu nhiệm vụ để trận sau không bị lặp
    var meta = loadMeta();
    meta.lastMission = currentSetup.missionId;
    saveMeta(meta);
  }

  function addMorale(team, delta) {
    morale[team] = Math.max(0, Math.min(100, (morale[team] || 0) + delta));
  }

  function onUnitLost(unit) {
    if (!active || ended || !unit) return;
    var objCfg = CFG().OBJECTIVES || {};
    if (unit.team === "player") stats.playerLost++;
    else stats.enemyLost++;

    if (unit.kind === "tank") {
      addMorale(unit.team, objCfg.moraleOnLoseTank || -2);
    } else if (unit.isSupplyTruck) {
      addMorale(unit.team, objCfg.moraleOnLoseSupplyTruck || -3);
      if (unit.team === "player") stats.escortLost++;
    }
  }

  function countTowns(team) {
    var n = 0;
    for (var i = 0; i < towns.length; i++) if (towns[i].owner === team) n++;
    return n;
  }

  function getSpawnPointForTeam(team, nearX, nearZ) {
    var hq = team === "player" ? D().ZONES.hqPlayer : D().ZONES.hqEnemy;
    var best = { x: hq.x + (team === "player" ? 16 : -16), z: hq.z };
    // Nếu có Tiền đồn gần vị trí chọn, cho phép gọi quân tại chỗ
    if (typeof nearX === "number" && typeof nearZ === "number") {
      var ops = C().getOutposts();
      for (var i = 0; i < ops.length; i++) {
        if (ops[i].alive && ops[i].team === team) {
          best = { x: ops[i].x + (team === "player" ? 6 : -6), z: ops[i].z };
          break;
        }
      }
    }
    return best;
  }

  function callUnit(team, kind, targetX, targetZ) {
    if (!active || ended) return false;
    var uCfg = (CFG().UNITS && CFG().UNITS[kind]) || null;
    if (!uCfg) return false;
    var cost = uCfg.cost || 40;
    if ((supplyPoints[team] || 0) < cost) return false;
    supplyPoints[team] -= cost;

    var sp = getSpawnPointForTeam(team, targetX, targetZ);
    var rotY = team === "player" ? Math.PI * 0.5 : -Math.PI * 0.5;
    if (kind === "infantry" || kind === "commando") {
      var sq = C().spawnSquad(team, kind, sp.x, sp.z, rotY);
      if (team === "player") stats.playerSpawned += sq.members.length;
      else stats.enemySpawned += sq.members.length;
      if (typeof targetX === "number") C().commandUnitsMove(sq.members, targetX, targetZ, "advance");
    } else {
      var u = C().spawnUnit({ team: team, kind: kind, x: sp.x, z: sp.z, rotY: rotY });
      if (u) {
        if (team === "player") stats.playerSpawned++; else stats.enemySpawned++;
        if (typeof targetX === "number") C().commandUnitsMove([u], targetX, targetZ, "advance");
      }
    }
    return true;
  }

  function buildOutpost(team, x, z) {
    if (!active || ended) return false;
    var cost = (CFG().STRUCTURES && CFG().STRUCTURES.outpostCost) || 75;
    if ((supplyPoints[team] || 0) < cost) return false;
    supplyPoints[team] -= cost;
    C().spawnOutpost(team, x, z);
    if (team === "player" && window.GameUI) window.GameUI.showToast("⛺ Đã dựng Tiền đồn (gọi quân tại chỗ & nạp đạn)!");
    return true;
  }

  function useSupportSkill(team, skillKind, x, z) {
    if (!active || ended) return false;
    var sup = CFG().SUPPLY || {};
    var cost = skillKind === "uav" ? (sup.uavSkillCost || 35) : (sup.artillerySkillCost || 60);
    if ((supplyPoints[team] || 0) < cost) return false;
    supplyPoints[team] -= cost;
    if (skillKind === "uav") C().deployUavRecon(team, x, z);
    else C().triggerArtilleryStrike(team, x, z);
    return true;
  }

  function spawnSupplyTruckForTeam(team) {
    var owned = towns.filter(function (t) { return t.owner === team; });
    if (owned.length === 0) return;
    var supCfg = CFG().SUPPLY || {};
    var activeTrucks = 0;
    var allU = C().getUnits();
    for (var i = 0; i < allU.length; i++) {
      if (allU[i].alive && allU[i].team === team && allU[i].isSupplyTruck) activeTrucks++;
    }
    if (activeTrucks >= (supCfg.maxActiveTrucksPerTeam || 2)) return;

    var destTown = owned[Math.floor(Math.random() * owned.length)];
    var hq = team === "player" ? D().ZONES.hqPlayer : D().ZONES.hqEnemy;
    var truck = C().spawnUnit({
      team: team, kind: "truck", isSupplyTruck: true, supplyTargetTown: destTown.id,
      x: hq.x + (team === "player" ? 14 : -14), z: hq.z
    });
    if (truck) C().commandUnitsMove([truck], destTown.x, destTown.z, "advance");
  }

  function triggerRandomEvent(ev) {
    var d = D();
    if (ev.id === "airdrop") {
      var pts = (CFG().EVENTS && CFG().EVENTS.airdrop && CFG().EVENTS.airdrop.bonusPoints) || 50;
      supplyPoints.player += pts;
      supplyPoints.enemy += pts;
      if (window.GameUI) window.GameUI.showToast("📦 Sự kiện: Thả hàng tiếp tế (+" + pts + " điểm cho 2 phe)!");
    } else if (ev.id === "reinforcement") {
      C().spawnSquad("player", "commando", d.ZONES.hqPlayer.x + 14, d.ZONES.hqPlayer.z + 10, Math.PI * 0.5);
      C().spawnSquad("enemy", "commando", d.ZONES.hqEnemy.x - 14, d.ZONES.hqEnemy.z - 10, -Math.PI * 0.5);
      if (window.GameUI) window.GameUI.showToast("🪖 Sự kiện: Viện binh Đặc công tăng cường cho cả 2 phe!");
    } else {
      C().triggerArtilleryStrike("neutral", d.ZONES.bridge.x, d.ZONES.bridge.z);
      if (window.GameUI) window.GameUI.showToast("💥 Sự kiện: Pháo kích bất ngờ vào khu vực Cầu Giữa!");
    }
  }

  function checkMissionEnd() {
    var mId = currentSetup ? currentSetup.missionId : "conquest";
    var pTowns = countTowns("player");
    var eTowns = countTowns("enemy");

    if (morale.enemy <= 0) return finishMatch(true, "Sĩ khí quân địch đã sụp đổ về 0!");
    if (morale.player <= 0) return finishMatch(false, "Sĩ khí quân ta đã tụt về 0!");

    if (mId === "escort") {
      if (stats.escortDelivered >= 3) return finishMatch(true, "Hộ tống thành công 3 chuyến xe tiếp tế!");
      if (stats.escortLost > 3) return finishMatch(false, "Mất quá 3 xe tiếp tế trên đường hộ tống!");
    } else if (mId === "raid") {
      var hasPine = towns.some(function (t) { return t.id === "pine_hill" && t.owner === "player"; });
      var hasEast = towns.some(function (t) { return t.id === "east_town" && t.owner === "player"; });
      if (hasPine && hasEast) return finishMatch(true, "Đột kích chiếm trọn Đồi Thông & Thị Trấn Đông!");
    } else if (mId === "landing") {
      var hasPort = towns.some(function (t) { return t.id === "port" && t.owner === "player"; });
      var hasBr = towns.some(function (t) { return t.id === "bridge" && t.owner === "player"; });
      var hasEastBank = towns.some(function (t) { return (t.id === "pine_hill" || t.id === "east_town") && t.owner === "player"; });
      if (hasPort && hasBr && hasEastBank) return finishMatch(true, "Đổ bộ thành công lập đầu cầu bờ Đông!");
    }

    if (matchTime >= maxDuration) {
      if (mId === "defense") {
        return finishMatch(pTowns >= 2, pTowns >= 2 ? "Phòng thủ giữ vững trận địa đến hết giờ!" : "Hết giờ và mất quyền kiểm soát thị trấn!");
      }
      if (mId === "conquest") {
        return finishMatch(pTowns >= eTowns, pTowns >= eTowns ? "Hết giờ — Ta kiểm soát nhiều thị trấn hơn!" : "Hết giờ — Địch kiểm soát nhiều thị trấn hơn!");
      }
      return finishMatch(false, "Hết thời gian nhiệm vụ!");
    }
  }

  // Hàm chừa sẵn cho Duyệt binh mừng chiến thắng (Mục 8 - chưa làm đồ họa duyệt binh)
  function onVictoryParade(resultInfo) {
    return resultInfo;
  }

  function finishMatch(isWin, reason) {
    if (ended) return;
    ended = true;
    active = false;

    var rCfg = CFG().REWARDS || {};
    var base = rCfg.winBase || { money: 650, steel: 280, oil: 180, commanderXp: 90 };
    var lossRatio = stats.playerSpawned > 0 ? (stats.playerLost / stats.playerSpawned) : 0;

    var stars = 0;
    if (isWin) {
      stars = 1;
      if (lossRatio < (rCfg.lowLossRatio || 0.40)) stars++;
      if (matchTime <= (rCfg.fastWinSec || 480)) stars++;
    }

    var mult = isWin ? (1 + (stars - 1) * 0.2) : (rCfg.lossRatio || 0.25);
    var reward = {
      money: Math.round(base.money * mult),
      steel: Math.round(base.steel * mult),
      oil: Math.round(base.oil * mult),
      commanderXp: Math.round((base.commanderXp || 90) * mult)
    };

    var meta = loadMeta();
    var chestUnlocked = false;
    if (isWin) {
      meta.winStreak = (meta.winStreak || 0) + 1;
      meta.medals = (meta.medals || 0) + stars;
      if (meta.winStreak >= (rCfg.streakChestCount || 3)) {
        meta.winStreak = 0;
        chestUnlocked = true;
        var cb = rCfg.streakChestBonus || { money: 900, steel: 400, oil: 260 };
        reward.money += cb.money;
        reward.steel += cb.steel;
        reward.oil += cb.oil;
      }
    } else {
      meta.winStreak = 0;
    }
    saveMeta(meta);

    // Cộng thưởng vào GameState chính (không ảnh hưởng file lưu cũ)
    if (window.GameState && window.GameState.addResources) {
      window.GameState.addResources({ money: reward.money, steel: reward.steel, oil: reward.oil });
    }
    if (window.GameState && window.GameState.addCommanderXp) {
      window.GameState.addCommanderXp(["ground", "sea", "air"], reward.commanderXp);
    }

    var result = {
      isWin: isWin, reason: reason, stars: stars,
      reward: reward, chestUnlocked: chestUnlocked,
      medalsTotal: meta.medals, winStreak: meta.winStreak,
      matchTime: Math.round(matchTime), lossRatio: Math.round(lossRatio * 100)
    };
    if (isWin) onVictoryParade(result);
    if (onEndCb) onEndCb(result);
    return result;
  }

  function update(dt) {
    if (!active || ended || dt <= 0) return;
    matchTime += dt;

    var objCfg = CFG().OBJECTIVES || {};
    var supCfg = CFG().SUPPLY || {};
    var capTime = objCfg.captureTimeSec || 10;
    var allUnits = C().getUnits();

    // 1. Chiếm 5 thị trấn (Bộ binh / Đặc công đứng 10s không có địch)
    for (var t = 0; t < towns.length; t++) {
      var tn = towns[t];
      var pCap = 0, pAny = 0, eCap = 0, eAny = 0;
      var r2 = tn.radius * tn.radius;
      for (var i = 0; i < allUnits.length; i++) {
        var u = allUnits[i];
        if (!u.alive || u.surrendered) continue;
        var dx = u.x - tn.x, dz = u.z - tn.z;
        if (dx * dx + dz * dz <= r2) {
          var isInf = u.kind === "infantry" || u.kind === "commando";
          if (u.team === "player") { pAny++; if (isInf) pCap++; }
          else { eAny++; if (isInf) eCap++; }
        }
      }
      var who = null;
      if (pCap > 0 && eAny === 0 && tn.owner !== "player") who = "player";
      else if (eCap > 0 && pAny === 0 && tn.owner !== "enemy") who = "enemy";

      if (who) {
        if (tn.capTeam !== who) { tn.capTeam = who; tn.progress = 0; }
        tn.progress += dt / capTime;
        if (tn.progress >= 1) {
          var prevOwner = tn.owner;
          tn.owner = who;
          tn.progress = 0;
          tn.capTeam = null;
          tn.ringMat.color.setHex(ownerColor(who));
          tn.flagMat.color.setHex(ownerColor(who));
          addMorale(who, objCfg.moraleOnCapture || 2);
          if (prevOwner === "player" || prevOwner === "enemy") {
            addMorale(prevOwner, objCfg.moraleOnLoseTown || -4);
          }
          if (window.GameUI) {
            window.GameUI.showToast((who === "player" ? "🏳️ Đã chiếm " : "⚠️ Địch chiếm ") + tn.name + "!");
          }
        }
      } else if (pAny === 0 && eAny === 0 && tn.progress > 0) {
        tn.progress = Math.max(0, tn.progress - dt * 0.2);
      }
    }

    // 2. Tụt sĩ khí theo chênh lệch số thị trấn (1 sĩ khí / 5 giây mỗi thị trấn kém)
    moraleDrainTimer -= dt;
    if (moraleDrainTimer <= 0) {
      moraleDrainTimer = objCfg.moraleDrainIntervalSec || 5;
      var pT = countTowns("player"), eT = countTowns("enemy");
      var perDiff = objCfg.moraleDrainPerTownDiff || 1;
      if (pT < eT) addMorale("player", -(eT - pT) * perDiff);
      else if (eT < pT) addMorale("enemy", -(pT - eT) * perDiff);
    }

    // 3. Xe tiếp tế chạy từ HQ đến thị trấn đang giữ -> tới nơi mới cộng điểm
    var teams = ["player", "enemy"];
    for (var ti = 0; ti < 2; ti++) {
      var tm = teams[ti];
      supplyTimer[tm] -= dt;
      if (supplyTimer[tm] <= 0) {
        supplyTimer[tm] = supCfg.truckSpawnIntervalSec || 28;
        spawnSupplyTruckForTeam(tm);
      }
    }
    for (var ui = 0; ui < allUnits.length; ui++) {
      var trk = allUnits[ui];
      if (!trk.alive || !trk.isSupplyTruck || !trk.supplyTargetTown) continue;
      for (var t2 = 0; t2 < towns.length; t2++) {
        if (towns[t2].id === trk.supplyTargetTown) {
          if (Math.hypot(trk.x - towns[t2].x, trk.z - towns[t2].z) <= 14) {
            var bonus = supCfg.truckDeliverPoints || 45;
            supplyPoints[trk.team] += bonus;
            if (trk.team === "player") {
              stats.escortDelivered++;
              if (window.GameUI) window.GameUI.showToast("🚚 Xe tiếp tế tới " + towns[t2].name + " (+" + bonus + " điểm)!");
            }
            // Giao xong quay về HQ rồi giải phóng
            trk.alive = false;
            if (trk.obj && trk.obj.root && trk.obj.root.parent) trk.obj.root.parent.remove(trk.obj.root);
          }
          break;
        }
      }
    }

    // 4. Kích hoạt 1-2 sự kiện ngẫu nhiên giữa trận
    for (var e = 0; e < triggeredEvents.length; e++) {
      if (!triggeredEvents[e].done && matchTime >= triggeredEvents[e].triggerAt) {
        triggeredEvents[e].done = true;
        triggerRandomEvent(triggeredEvents[e]);
      }
    }

    // 5. Kiểm tra điều kiện thắng / thua
    checkMissionEnd();
  }

  function clear() {
    active = false;
    ended = false;
    if (townGroup && townGroup.parent) townGroup.parent.remove(townGroup);
    townGroup = null;
    towns = [];
  }

  return {
    rollMatchSetup: rollMatchSetup,
    startMatch: startMatch,
    update: update,
    clear: clear,
    onUnitLost: onUnitLost,
    callUnit: callUnit,
    buildOutpost: buildOutpost,
    useSupportSkill: useSupportSkill,
    onVictoryParade: onVictoryParade,
    getSetup: function () { return currentSetup; },
    getTowns: function () { return towns; },
    getMorale: function () { return morale; },
    getSupplyPoints: function () { return supplyPoints; },
    getMatchTime: function () { return matchTime; },
    getMaxDuration: function () { return maxDuration; },
    getWeatherSightMult: function () { return (currentSetup && currentSetup.weather && currentSetup.weather.sightMult) || 1.0; },
    isEnded: function () { return ended; }
  };
})();