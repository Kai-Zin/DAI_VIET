// Hệ thống AI Mặt Trận (v1.0.34):
// - Điều khiển phe Địch theo cùng luật với người chơi (dùng điểm tiếp tế thật, tầm nhìn thật, KHÔNG gian lận)
// - 3 mức khó (easy / normal / hard) theo tốc độ ra quyết định trong config.js
// - 4 tính cách: rush (ồ ạt), defend (thủ & phản công), ambush_supply (đánh vòng phục kích tiếp tế), armor_focus (chuộng xe tăng)
// - Hỗ trợ chế độ AI vs AI (aiControlsPlayer = true) để tự kiểm tra cả trận chạy đến khi có bên thắng
window.FrontlineAI = (function () {
  var active = false;
  var aiControlsPlayer = false;
  var timers = { enemy: 1.5, player: 1.5 };
  var difficulty = "normal";
  var personality = { enemy: "rush", player: "rush" };
  var builtOutpost = { enemy: false, player: false };

  function D() { return window.FrontlineMapData; }
  function C() { return window.FrontlineCombat; }
  function R() { return window.FrontlineRules; }
  function CFG() { return (window.GameConfig && window.GameConfig.FRONTLINE) || {}; }

  function init(opts) {
    var o = opts || {};
    active = true;
    aiControlsPlayer = Boolean(o.aiVsAi);
    difficulty = o.difficulty || "normal";
    personality.enemy = o.personality || "rush";
    personality.player = o.playerPersonality || "rush";
    timers.enemy = 1.2;
    timers.player = 1.2;
    builtOutpost.enemy = false;
    builtOutpost.player = false;
  }

  function clear() {
    active = false;
    aiControlsPlayer = false;
  }

  function getThinkInterval() {
    var diffs = (CFG().AI && CFG().AI.DIFFICULTIES) || {};
    var dCfg = diffs[difficulty] || diffs.normal || { thinkInterval: 2.2 };
    return dCfg.thinkInterval || 2.2;
  }

  // Nhóm các đơn vị rảnh rỗi của 1 phe theo squadId
  function getIdleSquads(team) {
    var all = C().getUnits();
    var map = {};
    for (var i = 0; i < all.length; i++) {
      var u = all[i];
      if (!u.alive || u.surrendered || u.team !== team || u.isSupplyTruck || u.speed <= 0) continue;
      if (u.carryingWounded || u.order === "retreat") continue;
      if (u.waypoints && u.wpIndex < u.waypoints.length) continue; // đang hành quân
      if (!map[u.squadId]) map[u.squadId] = [];
      map[u.squadId].push(u);
    }
    var list = [];
    var keys = Object.keys(map);
    for (var k = 0; k < keys.length; k++) list.push(map[keys[k]]);
    return list;
  }

  function findVisibleEnemyTruck(observerTeam) {
    var all = C().getUnits();
    for (var i = 0; i < all.length; i++) {
      var u = all[i];
      if (!u.alive || u.team === observerTeam || !u.isSupplyTruck) continue;
      if (C().isEnemyVisibleToTeam(u, observerTeam)) return u;
    }
    return null;
  }

  function findDestroyedBridge() {
    var crs = (D() && D().CROSSINGS) || [];
    for (var i = 0; i < crs.length; i++) {
      if (crs[i].destroyed) return crs[i];
    }
    return null;
  }

  function pickTownTargetForSquad(team, squad, pers) {
    var towns = R().getTowns();
    if (!towns || towns.length === 0) return null;
    var lead = squad[0];
    var opp = team === "player" ? "enemy" : "player";

    // Nếu là tính cách phòng thủ và có thị trấn phe mình đang bị địch tiến vào chiếm -> phản công ngay
    for (var t0 = 0; t0 < towns.length; t0++) {
      if (towns[t0].owner === team && towns[t0].capTeam === opp) {
        return towns[t0];
      }
    }

    // Lọc thị trấn chưa thuộc phe mình
    var targets = [];
    for (var t = 0; t < towns.length; t++) {
      if (towns[t].owner !== team) targets.push(towns[t]);
    }
    if (targets.length === 0) {
      // Đã chiếm hết 5 thị trấn -> giữ thị trấn gần HQ địch nhất
      var oppHq = opp === "player" ? D().ZONES.hqPlayer : D().ZONES.hqEnemy;
      var bestHold = towns[0], bestD = 1e9;
      for (var h = 0; h < towns.length; h++) {
        var dh = Math.hypot(towns[h].x - oppHq.x, towns[h].z - oppHq.z);
        if (dh < bestD) { bestD = dh; bestHold = towns[h]; }
      }
      return bestHold;
    }

    // Tính cách đánh vòng / phục kích: ưu tiên thị trấn ở 2 cánh (Cảng, Bãi Nam, Đồi Thông, Thị Trấn Đông)
    if (pers === "ambush_supply") {
      var flank = targets.filter(function (tn) { return tn.id !== "bridge"; });
      if (flank.length > 0) targets = flank;
    }

    // Chọn thị trấn gần nhất (ưu tiên Cầu Giữa nếu rush hoặc armor_focus)
    var best = targets[0], bestScore = 1e9;
    for (var i = 0; i < targets.length; i++) {
      var tn = targets[i];
      var dist = Math.hypot(tn.x - lead.x, tn.z - lead.z);
      var bonus = (pers === "rush" && tn.id === "bridge") ? -60 : 0;
      var score = dist + bonus;
      if (score < bestScore) { bestScore = score; best = tn; }
    }
    return best;
  }

  function thinkForTeam(team) {
    if (!R() || R().isEnded()) return;
    var pers = personality[team] || "rush";
    var pts = (R().getSupplyPoints()[team]) || 0;
    var uCfg = CFG().UNITS || {};
    var stCfg = CFG().STRUCTURES || {};
    var supCfg = CFG().SUPPLY || {};
    var towns = R().getTowns();

    // 1. Dùng điểm tiếp tế gọi quân / dựng tiền đồn / kỹ năng (cùng giá với người chơi)
    var brokenBr = findDestroyedBridge();
    if (brokenBr && pts >= ((uCfg.commando && uCfg.commando.cost) || 55)) {
      R().callUnit(team, "commando", brokenBr.x, brokenBr.z);
      pts = R().getSupplyPoints()[team] || 0;
    }

    // Dựng 1 tiền đồn gần thị trấn đang giữ ở tiền tuyến
    if (!builtOutpost[team] && pts >= (stCfg.outpostCost || 75)) {
      var owned = towns.filter(function (t) { return t.owner === team; });
      if (owned.length > 0 && (pers === "defend" || owned.length >= 2)) {
        var baseTown = owned[owned.length - 1];
        var ox = baseTown.x + (team === "player" ? -14 : 14);
        var oz = baseTown.z + 10;
        if (R().buildOutpost(team, ox, oz)) {
          builtOutpost[team] = true;
          pts = R().getSupplyPoints()[team] || 0;
        }
      }
    }

    // Gọi quân theo tính cách
    var wantKind = "infantry";
    if (pers === "armor_focus") {
      wantKind = pts >= ((uCfg.tank && uCfg.tank.cost) || 90) ? "tank" : (pts >= 110 ? "tank" : null);
      if (!wantKind && Math.random() < 0.25) wantKind = "infantry";
    } else if (pers === "ambush_supply") {
      wantKind = Math.random() < 0.65 ? "commando" : "infantry";
    } else if (pers === "defend") {
      wantKind = Math.random() < 0.35 ? "tank" : "infantry";
    } else {
      // rush
      wantKind = Math.random() < 0.28 ? "tank" : (Math.random() < 0.35 ? "commando" : "infantry");
    }

    if (wantKind && uCfg[wantKind] && pts >= (uCfg[wantKind].cost || 40)) {
      var targetTown = pickTownTargetForSquad(team, [{ x: team === "player" ? -115 : 242, z: 0 }], pers);
      R().callUnit(team, wantKind, targetTown ? targetTown.x : 0, targetTown ? targetTown.z : 0);
      pts = R().getSupplyPoints()[team] || 0;
    }

    // Dùng UAV trinh sát nếu dư điểm (chỉ trên mức Trung bình / Khó)
    if (difficulty !== "easy" && pts >= (supCfg.uavSkillCost || 35) + 60 && Math.random() < 0.22) {
      var mid = D().ZONES.bridge;
      R().useSupportSkill(team, "uav", mid.x, mid.z);
    }

    // 2. Điều động các tiểu đội / xe rảnh
    var idleSquads = getIdleSquads(team);
    var visibleTruck = findVisibleEnemyTruck(team);

    for (var s = 0; s < idleSquads.length; s++) {
      var sq = idleSquads[s];
      var lead = sq[0];

      // Phục kích xe tiếp tế nếu nhìn thấy
      if (visibleTruck && (pers === "ambush_supply" || Math.hypot(visibleTruck.x - lead.x, visibleTruck.z - lead.z) < 95)) {
        C().commandUnitsAttack(sq, visibleTruck);
        continue;
      }

      // Đặc công ưu tiên đi sửa cầu sập nếu có
      if (lead.kind === "commando" && brokenBr) {
        C().commandUnitsMove(sq, brokenBr.x, brokenBr.z, "advance");
        continue;
      }

      // Chiếm hoặc phản công thị trấn
      var goalTown = pickTownTargetForSquad(team, sq, pers);
      if (goalTown) {
        var distToGoal = Math.hypot(goalTown.x - lead.x, goalTown.z - lead.z);
        if (distToGoal > 14) {
          var mode = (pers === "rush" && distToGoal < 55) ? "charge" : "advance";
          C().commandUnitsMove(sq, goalTown.x, goalTown.z, mode);
        } else {
          C().commandUnitsOrder(sq, "hold");
        }
      }
    }
  }

  function update(dt) {
    if (!active || dt <= 0 || !R() || R().isEnded()) return;
    var interval = getThinkInterval();

    timers.enemy -= dt;
    if (timers.enemy <= 0) {
      timers.enemy = interval * (0.85 + Math.random() * 0.3);
      thinkForTeam("enemy");
    }

    if (aiControlsPlayer) {
      timers.player -= dt;
      if (timers.player <= 0) {
        timers.player = interval * (0.85 + Math.random() * 0.3);
        thinkForTeam("player");
      }
    }
  }

  return {
    init: init,
    clear: clear,
    update: update,
    setAiVsAi: function (enabled) { aiControlsPlayer = Boolean(enabled); },
    isAiVsAi: function () { return aiControlsPlayer; }
  };
})();