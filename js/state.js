// Quản lý toàn bộ trạng thái đang chơi (v1.0.2):
// - Nâng cấp công trình, hàng đợi tuyển/chế tạo, nghiên cứu tiếp tục chạy theo thời gian thực khi thoát game
// - Thu nhập ngoại tuyến tối đa 4 giờ (50%), không thu thuế / nổi dậy / phản công khi thoát game
// - Sự kiện onResourceChanged giúp thanh tài nguyên cập nhật ngay khi tiêu hoặc nhận thưởng
window.GameState = (function () {
  var state = null;
  var unitCompletedListeners = [];
  var researchCompletedListeners = [];
  var buildingCompletedListeners = [];
  var resourceChangedListeners = [];
  var pendingOfflineReport = null;

  var OFFLINE_MAX_SEC = 4 * 3600;
  var OFFLINE_EFFICIENCY = 0.5;
  var OFFLINE_MIN_SEC = 15;

  function getGraphicsQuality() { return "high"; }
  function setGraphicsQuality() { return "high"; }

  function createInitialState() {
    var initRes = window.GameConfig.INITIAL_RESOURCES;
    var buildings = {};
    var bCfg = window.GameConfig.BUILDINGS || {};
    var bKeys = Object.keys(bCfg);
    for (var i = 0; i < bKeys.length; i++) {
      buildings[bKeys[i]] = { level: 1 };
    }

    var army = {};
    var uCfg = window.GameConfig.UNITS || {};
    var uKeys = Object.keys(uCfg);
    for (var j = 0; j < uKeys.length; j++) {
      army[uKeys[j]] = 0;
    }

    return {
      mode: "base",
      paused: false,
      speed: 1,
      totalGameMinutes: 0,
      lastActiveTime: Date.now(),
      resources: {
        money: initRes.money,
        steel: initRes.steel,
        oil: initRes.oil,
        manpower: initRes.manpower
      },
      buildings: buildings,
      buildingUpgrades: {},
      army: army,
      queues: {},
      research: {},
      researchQueue: [],
      countries: {},
      commanders: { ground: { level: 1, xp: 0 }, sea: { level: 1, xp: 0 }, air: { level: 1, xp: 0 } }
    };
  }

  state = createInitialState();

  function onResourceChanged(fn) {
    if (typeof fn === "function") resourceChangedListeners.push(fn);
  }

  function emitResourceChanged() {
    for (var i = 0; i < resourceChangedListeners.length; i++) {
      try { resourceChangedListeners[i](); } catch (e) {}
    }
  }

  // Quy đổi quân cũ (19 binh chủng) -> 12 binh chủng mới theo tổng ĐCH (làm tròn lên, không mất quân)
  function migrateUnitMapByCp(src) {
    if (!src || typeof src !== "object") return {};
    var out = Object.assign({}, src);
    // 1. engineer (2) -> commando (2)
    if (out.engineer > 0) {
      out.commando = (out.commando || 0) + Math.floor(out.engineer);
      delete out.engineer;
    }
    // 2. apc (3) + heavy_tank (5) -> tank (4)
    var tankExtraCp = (Math.floor(out.apc || 0) * 3) + (Math.floor(out.heavy_tank || 0) * 5);
    if (tankExtraCp > 0) {
      out.tank = (out.tank || 0) + Math.ceil(tankExtraCp / 4);
    }
    delete out.apc;
    delete out.heavy_tank;
    // 3. howitzer (3) + mlrs (5) -> spg (4)
    var artExtraCp = (Math.floor(out.howitzer || 0) * 3) + (Math.floor(out.mlrs || 0) * 5);
    if (artExtraCp > 0) {
      out.spg = (out.spg || 0) + Math.ceil(artExtraCp / 4);
    }
    delete out.howitzer;
    delete out.mlrs;
    // 4. patrol_boat (3) + warship (4) -> destroyer (6)
    var navExtraCp = (Math.floor(out.patrol_boat || 0) * 3) + (Math.floor(out.warship || 0) * 4);
    if (navExtraCp > 0) {
      out.destroyer = (out.destroyer || 0) + Math.ceil(navExtraCp / 6);
    }
    delete out.patrol_boat;
    delete out.warship;
    // 5. Bỏ xe hậu cần trang trí khỏi kho chiến đấu
    delete out.supply_truck;
    delete out.fuel_tanker;
    return out;
  }

  function migrateQueueUnitId(uid) {
    if (uid === "engineer") return "commando";
    if (uid === "apc" || uid === "heavy_tank") return "tank";
    if (uid === "howitzer" || uid === "mlrs") return "spg";
    if (uid === "patrol_boat" || uid === "warship") return "destroyer";
    return uid;
  }

  function ensureCommanders() {
    if (!state.commanders || typeof state.commanders !== "object") {
      state.commanders = {
        ground: { level: 1, xp: 0 },
        sea: { level: 1, xp: 0 },
        air: { level: 1, xp: 0 }
      };
    }
    var doms = ["ground", "sea", "air"];
    for (var i = 0; i < doms.length; i++) {
      if (!state.commanders[doms[i]]) state.commanders[doms[i]] = { level: 1, xp: 0 };
    }
    return state.commanders;
  }

  function getCommanderLevel(domain) {
    var c = ensureCommanders()[domain];
    return c ? Math.max(1, Math.min(5, Math.floor(c.level || 1))) : 1;
  }

  function getCommanderInfo(domain) {
    var c = ensureCommanders()[domain] || { level: 1, xp: 0 };
    return { level: Math.max(1, Math.min(5, Math.floor(c.level || 1))), xp: Math.max(0, Math.floor(c.xp || 0)) };
  }

  function addCommanderXp(domains, xpAmount) {
    var amt = Math.max(0, Math.floor(xpAmount || 0));
    if (amt <= 0 || !Array.isArray(domains)) return [];
    var cfg = (window.GameConfig && window.GameConfig.BATTLE && window.GameConfig.BATTLE.COMMANDER_SKILLS) || {};
    var thresholds = cfg.LEVEL_XP || [0, 100, 250, 450, 700];
    var map = ensureCommanders();
    var leveledUp = [];
    for (var i = 0; i < domains.length; i++) {
      var dom = domains[i];
      if (!map[dom]) continue;
      map[dom].xp = (map[dom].xp || 0) + amt;
      var oldLv = map[dom].level || 1;
      var newLv = 1;
      for (var lv = thresholds.length; lv >= 1; lv--) {
        if (map[dom].xp >= thresholds[lv - 1]) { newLv = lv; break; }
      }
      map[dom].level = newLv;
      if (newLv > oldLv) {
        leveledUp.push({ domain: dom, level: newLv });
      }
    }
    return leveledUp;
  }

  function ensureBuilding(buildingId) {
    if (!state.buildings) state.buildings = {};
    if (!state.buildings[buildingId]) {
      state.buildings[buildingId] = { level: 1 };
    }
    return state.buildings[buildingId];
  }

  function getStorageLimits() {
    var base = window.GameConfig.BASE_STORAGE;
    var hqCfg = window.GameConfig.BUILDINGS.hq;
    var logCfg = window.GameConfig.BUILDINGS.logistics;
    var hqLv = ensureBuilding("hq").level;
    var logLv = ensureBuilding("logistics").level;

    var hqBonus = (hqLv - 1) * hqCfg.storageBonusPerLevel;
    var logBonus = (logCfg && logCfg.storageBonusPerLevel) ? logCfg.storageBonusPerLevel : {};

    return {
      money: base.money + hqBonus + logLv * (logBonus.money || 0),
      steel: base.steel + Math.floor(hqBonus * 0.5) + logLv * (logBonus.steel || 0),
      oil: base.oil + Math.floor(hqBonus * 0.5) + logLv * (logBonus.oil || 0),
      manpower: base.manpower + Math.floor(hqBonus * 0.25) + logLv * (logBonus.manpower || 0)
    };
  }

  function getProductionRates() {
    var base = window.GameConfig.BASE_PRODUCTION_PER_SEC;
    var hqCfg = window.GameConfig.BUILDINGS.hq;
    var brkCfg = window.GameConfig.BUILDINGS.barracks;
    var logCfg = window.GameConfig.BUILDINGS.logistics;

    var hqLv = ensureBuilding("hq").level;
    var brkLv = ensureBuilding("barracks").level;
    var logLv = ensureBuilding("logistics").level;

    return {
      money: base.money + hqLv * hqCfg.moneyPerSecPerLevel,
      steel: base.steel + (logCfg && logCfg.steelPerSecPerLevel ? logLv * logCfg.steelPerSecPerLevel : 0),
      oil: base.oil + (logCfg && logCfg.oilPerSecPerLevel ? logLv * logCfg.oilPerSecPerLevel : 0),
      manpower: base.manpower + brkLv * brkCfg.manpowerPerSecPerLevel
    };
  }

  function addResources(delta, silent) {
    if (!delta) return;
    var limits = getStorageLimits();
    var keys = ["money", "steel", "oil", "manpower"];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (delta[k]) {
        state.resources[k] = Math.min(limits[k], state.resources[k] + delta[k]);
      }
    }
    if (!silent) emitResourceChanged();
  }

  function canAfford(cost) {
    if (!cost) return true;
    var keys = ["money", "steel", "oil", "manpower"];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (cost[k] && state.resources[k] < cost[k]) return false;
    }
    return true;
  }

  function spendResources(cost) {
    if (!canAfford(cost)) return false;
    var keys = ["money", "steel", "oil", "manpower"];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (cost[k]) {
        state.resources[k] = Math.max(0, state.resources[k] - cost[k]);
      }
    }
    emitResourceChanged();
    return true;
  }

  function deductResourceRatio(ratio) {
    var r = Math.max(0, Math.min(0.9, Number(ratio) || 0));
    var lost = {
      money: Math.floor((state.resources.money || 0) * r),
      steel: Math.floor((state.resources.steel || 0) * r),
      oil: Math.floor((state.resources.oil || 0) * r)
    };
    state.resources.money = Math.max(0, (state.resources.money || 0) - lost.money);
    state.resources.steel = Math.max(0, (state.resources.steel || 0) - lost.steel);
    state.resources.oil = Math.max(0, (state.resources.oil || 0) - lost.oil);
    emitResourceChanged();
    return lost;
  }

  // Giá nâng cấp công trình theo hệ số mới trong config.js
  function getBuildingUpgradeCost(buildingId) {
    var cfg = window.GameConfig.BUILDINGS && window.GameConfig.BUILDINGS[buildingId];
    if (!cfg) return { money: 0, steel: 0, oil: 0 };
    var bld = ensureBuilding(buildingId);
    var lv = bld.level || 1;
    var targetLv = lv + 1;
    var oldMult = Math.pow(cfg.costMultiplier || 1.6, lv - 1);
    var levelMults = window.GameConfig.UPGRADE_LEVEL_MULTIPLIERS || { 2: 3, 3: 6, 4: 10, 5: 20 };
    var extra = levelMults[targetLv] || 1;
    return {
      money: Math.round((cfg.baseUpgradeCost.money || 0) * oldMult) * extra,
      steel: Math.round((cfg.baseUpgradeCost.steel || 0) * oldMult) * extra,
      oil: Math.round((cfg.baseUpgradeCost.oil || 0) * oldMult) * extra
    };
  }

  function getBuildingUpgradeDuration(targetLv) {
    var durs = window.GameConfig.UPGRADE_DURATIONS_SEC || { 2: 12, 3: 30, 4: 75, 5: 180 };
    return durs[targetLv] || 20;
  }

  function getBuildingUpgrade(buildingId) {
    if (!state.buildingUpgrades) state.buildingUpgrades = {};
    return state.buildingUpgrades[buildingId] || null;
  }

  function startBuildingUpgrade(buildingId) {
    var cfg = window.GameConfig.BUILDINGS && window.GameConfig.BUILDINGS[buildingId];
    var bld = ensureBuilding(buildingId);
    if (!cfg || !bld) return { ok: false, reason: "Công trình không hợp lệ." };
    if (bld.level >= cfg.maxLevel) return { ok: false, reason: "Đã đạt cấp tối đa." };
    if (getBuildingUpgrade(buildingId)) return { ok: false, reason: "Đang thi công nâng cấp." };
    if (!isBuildingUnlocked(buildingId)) return { ok: false, reason: "Công trình chưa mở khóa!" };
    if (buildingId !== "hq" && buildingId !== "icbm" && bld.level >= ensureBuilding("hq").level) {
      return { ok: false, reason: "Cần nâng cấp Sở chỉ huy trước!" };
    }

    var cost = getBuildingUpgradeCost(buildingId);
    if (!spendResources(cost)) {
      return { ok: false, reason: "Không đủ tài nguyên để nâng cấp!" };
    }

    var targetLv = bld.level + 1;
    var dur = getBuildingUpgradeDuration(targetLv);
    state.buildingUpgrades[buildingId] = {
      targetLevel: targetLv,
      totalTime: dur,
      remaining: dur
    };
    return { ok: true, targetLevel: targetLv, duration: dur };
  }

  function onBuildingCompleted(fn) {
    if (typeof fn === "function") buildingCompletedListeners.push(fn);
  }

  function emitBuildingCompleted(buildingId, newLevel) {
    for (var i = 0; i < buildingCompletedListeners.length; i++) {
      try { buildingCompletedListeners[i](buildingId, newLevel); } catch (e) {}
    }
  }

  function tickBuildingUpgrades(dtSec, offlineCompletedList) {
    if (!state.buildingUpgrades) return;
    var bIds = Object.keys(state.buildingUpgrades);
    for (var i = 0; i < bIds.length; i++) {
      var bid = bIds[i];
      var upg = state.buildingUpgrades[bid];
      if (!upg) continue;
      upg.remaining -= dtSec;
      if (upg.remaining <= 0) {
        var targetLv = upg.targetLevel;
        delete state.buildingUpgrades[bid];
        ensureBuilding(bid).level = targetLv;
        if (offlineCompletedList) {
          offlineCompletedList.push({ buildingId: bid, level: targetLv });
        } else {
          emitBuildingCompleted(bid, targetLv);
        }
      }
    }
  }

  function getCommandPointLimit() {
    var cpCfg = window.GameConfig.COMMAND_POINTS;
    var list = (cpCfg && cpCfg.LIMIT_BY_HQ_LEVEL) ? cpCfg.LIMIT_BY_HQ_LEVEL : [30, 45, 60, 80, 100];
    var hqLv = ensureBuilding("hq").level;
    var idx = Math.max(0, Math.min(list.length - 1, hqLv - 1));
    return list[idx];
  }

  function getUnitCommandPoints(unitId) {
    var cpCfg = window.GameConfig.COMMAND_POINTS;
    if (cpCfg && cpCfg.UNIT_COST && typeof cpCfg.UNIT_COST[unitId] === "number") {
      return cpCfg.UNIT_COST[unitId];
    }
    return 1;
  }

  function getMinimumAttackPoints(countryCfg) {
    if (!countryCfg) return 1;
    if (window.OccupationSystem && window.OccupationSystem.getEffectiveBattleParams) {
      return window.OccupationSystem.getEffectiveBattleParams(countryCfg).minAttackPoints;
    }
    var ratio = (window.GameConfig.OCCUPATION && window.GameConfig.OCCUPATION.MIN_ATTACK_RATIO) || 0.6;
    var enemyPts = countryCfg.enemyPoints || 10;
    var required = Math.max(1, Math.ceil(enemyPts * ratio));
    return Math.min(required, getCommandPointLimit());
  }

  function getCountryState(countryId) {
    if (!state.countries) state.countries = {};
    if (!state.countries[countryId]) {
      state.countries[countryId] = {
        conquered: false,
        lostCount: 0,
        victories: 0,
        scouted: false,
        taxLevel: "medium",
        taxTimer: (window.GameConfig.OCCUPATION && window.GameConfig.OCCUPATION.TAX_INTERVAL_SEC) || 30,
        resourcePct: 100,
        unrestPct: 0,
        schoolBuilt: false,
        hospitalBuilt: false,
        garrison: { infantry: 0, tank: 0 }
      };
    } else if (typeof state.countries[countryId].scouted !== "boolean") {
      state.countries[countryId].scouted = false;
    }
    return state.countries[countryId];
  }

  function isCountryScouted(countryId) {
    var cState = getCountryState(countryId);
    return Boolean(cState && (cState.scouted || cState.conquered));
  }

  function scoutCountryWithUAV(countryId) {
    var cState = getCountryState(countryId);
    if (!cState) return { ok: false, reason: "Không tìm thấy quốc gia." };
    if (cState.scouted) return { ok: true, alreadyScouted: true };

    if (getAvailableArmyCount("uav") < 1) {
      return { ok: false, reason: "Cần có ít nhất 1 UAV trong kho Sân bay để bay trinh sát!" };
    }

    var reconCfg = (window.GameConfig && window.GameConfig.BATTLE && window.GameConfig.BATTLE.UAV_RECON) || {};
    var oilCost = typeof reconCfg.OIL_COST === "number" ? reconCfg.OIL_COST : 15;
    if (oilCost > 0 && !spendResources({ oil: oilCost })) {
      return { ok: false, reason: "Cần " + oilCost + " Dầu cho chuyến bay trinh sát UAV!" };
    }

    cState.scouted = true;
    return { ok: true, oilCost: oilCost };
  }

  function recordBattleResult(countryId, isVictory) {
    var cState = getCountryState(countryId);
    if (isVictory) {
      cState.conquered = true;
      cState.victories = (cState.victories || 0) + 1;
    }
    return cState;
  }

  function isCountryUnlocked(countryId) {
    var list = window.CountriesData || window.GameConfig.COUNTRIES || [];
    var target = null;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === countryId) { target = list[i]; break; }
    }
    if (!target) return false;

    if (target.unlockedByDefault) return true;
    var cState = getCountryState(countryId);
    if (cState && (cState.conquered || (cState.lostCount || 0) > 0 || (cState.victories || 0) > 0)) {
      return true;
    }

    var nbrs = target.neighbors || [];
    for (var j = 0; j < nbrs.length; j++) {
      var nid = nbrs[j];
      if (nid === "vietnam") return true;
      var nState = getCountryState(nid);
      if (nState && nState.conquered) return true;
    }
    return false;
  }

  function getAvailableArmyCount(unitId) {
    if (!state.army || !unitId) return 0;
    return Math.max(0, Math.floor(state.army[unitId] || 0));
  }

  function consumeSingleUnitForBattle(unitId) {
    if (getAvailableArmyCount(unitId) < 1) return false;
    state.army[unitId] = Math.max(0, state.army[unitId] - 1);
    return true;
  }

  function hasDeployableReinforcements(allowedUnits, remainingCommandPoints) {
    var list = Array.isArray(allowedUnits) && allowedUnits.length > 0
      ? allowedUnits
      : ((window.GameConfig.BATTLE && window.GameConfig.BATTLE.ALLOWED_UNITS) || ["infantry", "tank"]);
    var remainCp = typeof remainingCommandPoints === "number" ? remainingCommandPoints : getCommandPointLimit();

    for (var i = 0; i < list.length; i++) {
      var uid = list[i];
      if (getAvailableArmyCount(uid) > 0 && getUnitCommandPoints(uid) <= remainCp) return true;
    }
    return false;
  }

  function deductArmyForBattle(selection) {
    if (!selection) return false;
    var keys = Object.keys(selection);
    for (var i = 0; i < keys.length; i++) {
      var uid = keys[i];
      var qty = Math.max(0, Math.floor(selection[uid] || 0));
      var avail = (state.army && state.army[uid]) ? state.army[uid] : 0;
      if (qty > avail) return false;
    }
    for (var j = 0; j < keys.length; j++) {
      var u2 = keys[j];
      var q2 = Math.max(0, Math.floor(selection[u2] || 0));
      if (q2 > 0) state.army[u2] = Math.max(0, (state.army[u2] || 0) - q2);
    }
    return true;
  }

  function returnArmyFromBattle(survivors) {
    if (!survivors) return;
    if (!state.army) state.army = {};
    var keys = Object.keys(survivors);
    for (var i = 0; i < keys.length; i++) {
      var uid = keys[i];
      var qty = Math.max(0, Math.floor(survivors[uid] || 0));
      if (qty > 0) state.army[uid] = (state.army[uid] || 0) + qty;
    }
  }

  function getBuildingSpeedMultiplier(buildingId) {
    var cfg = window.GameConfig.BUILDINGS[buildingId];
    var bld = ensureBuilding(buildingId);
    var bonus = (cfg && cfg.speedBonusPerLevel) ? cfg.speedBonusPerLevel : 0;
    return 1 + Math.max(0, (bld.level || 1) - 1) * bonus;
  }

  function getEffectiveTrainTime(buildingId, unitId) {
    var uCfg = window.GameConfig.UNITS[unitId];
    if (!uCfg) return 5;
    var baseTime = uCfg.trainTime || 5;
    var mult = getBuildingSpeedMultiplier(buildingId);
    return Math.max(1.5, Number((baseTime / mult).toFixed(2)));
  }

  function getQueue(buildingId) {
    if (!state.queues) state.queues = {};
    if (!Array.isArray(state.queues[buildingId])) state.queues[buildingId] = [];
    return state.queues[buildingId];
  }

  function isBuildingUnlocked(buildingId) {
    var bCfg = window.GameConfig.BUILDINGS[buildingId];
    if (!bCfg) return false;
    if (bCfg.reqHQLevel) {
      if (ensureBuilding("hq").level < bCfg.reqHQLevel) return false;
    }
    if (bCfg.reqResearch) {
      if (!state.research || !state.research[bCfg.reqResearch]) return false;
    }
    return true;
  }

  function getBuildingUnitCapacity(buildingId) {
    var bCfg = window.GameConfig.BUILDINGS[buildingId];
    if (!bCfg || !bCfg.maxCapacityPerLevel) return null;
    var bld = ensureBuilding(buildingId);
    return Math.max(1, (bld.level || 1) * bCfg.maxCapacityPerLevel);
  }

  function getBuildingStoredAndQueuedCount(buildingId) {
    var bCfg = window.GameConfig.BUILDINGS[buildingId];
    if (!bCfg || !bCfg.units) return 0;
    var total = 0;
    for (var i = 0; i < bCfg.units.length; i++) {
      var uid = bCfg.units[i];
      total += (state.army && state.army[uid]) ? state.army[uid] : 0;
    }
    var q = getQueue(buildingId);
    for (var j = 0; j < q.length; j++) {
      total += (q[j] && q[j].count) ? q[j].count : 1;
    }
    return total;
  }

  function getMaxTrainableCount(buildingId, unitId) {
    var uCfg = window.GameConfig.UNITS[unitId];
    if (!uCfg || !uCfg.cost) return 1;

    var maxByRes = 99;
    var keys = ["money", "steel", "oil", "manpower"];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (uCfg.cost[k] && uCfg.cost[k] > 0) {
        var canBuy = Math.floor(state.resources[k] / uCfg.cost[k]);
        if (canBuy < maxByRes) maxByRes = canBuy;
      }
    }

    var cap = getBuildingUnitCapacity(buildingId);
    if (cap !== null) {
      var remainCap = Math.max(0, cap - getBuildingStoredAndQueuedCount(buildingId));
      if (remainCap < maxByRes) maxByRes = remainCap;
    }

    return Math.max(1, Math.min(99, maxByRes));
  }

  function enqueueUnit(buildingId, unitId, count) {
    var bCfg = window.GameConfig.BUILDINGS[buildingId];
    var uCfg = window.GameConfig.UNITS[unitId];
    if (!bCfg || !uCfg || uCfg.building !== buildingId) return { ok: false, reason: "Đơn vị không hợp lệ." };
    if (!isBuildingUnlocked(buildingId)) return { ok: false, reason: bCfg.name + " chưa được mở khóa!" };

    var qty = Math.max(1, Math.min(99, Math.floor(Number(count) || 1)));
    var bld = ensureBuilding(buildingId);
    var reqLv = uCfg.reqLevel || 1;
    if (bld.level < reqLv) return { ok: false, reason: "Cần " + bCfg.name + " Cấp " + reqLv + " để mở khóa." };

    var cap = getBuildingUnitCapacity(buildingId);
    if (cap !== null) {
      var used = getBuildingStoredAndQueuedCount(buildingId);
      if (used + qty > cap) {
        var left = Math.max(0, cap - used);
        return { ok: false, reason: left > 0 ? "Kho chỉ còn chứa được thêm " + left + " đơn vị!" : "Kho đã đầy (" + cap + ")!" };
      }
    }
    if (uCfg.maxCount) {
      var ownedUnit = (state.army && state.army[unitId]) ? state.army[unitId] : 0;
      var qUnit = 0;
      var qCheck = getQueue(buildingId);
      for (var qc = 0; qc < qCheck.length; qc++) {
        if (qCheck[qc] && qCheck[qc].unitId === unitId) qUnit += (qCheck[qc].count || 1);
      }
      if (ownedUnit + qUnit + qty > uCfg.maxCount) {
        return { ok: false, reason: uCfg.name + " chỉ được sở hữu tối đa " + uCfg.maxCount + " chiếc!" };
      }
    }

    var queue = getQueue(buildingId);
    var maxQueue = bCfg.maxQueue || 5;
    if (queue.length >= maxQueue) return { ok: false, reason: "Hàng đợi đã đầy (" + maxQueue + "/" + maxQueue + ")." };

    var totalCost = {
      money: (uCfg.cost.money || 0) * qty,
      steel: (uCfg.cost.steel || 0) * qty,
      oil: (uCfg.cost.oil || 0) * qty,
      manpower: (uCfg.cost.manpower || 0) * qty
    };

    if (!spendResources(totalCost)) {
      return { ok: false, reason: "Không đủ tài nguyên cho " + qty + " " + uCfg.name + "!" };
    }

    var unitDuration = getEffectiveTrainTime(buildingId, unitId);
    var totalDuration = Number((unitDuration * qty).toFixed(2));
    queue.push({
      unitId: unitId,
      count: qty,
      totalTime: totalDuration,
      remaining: totalDuration,
      cost: totalCost
    });

    return { ok: true, count: qty, duration: totalDuration };
  }

  function cancelQueueItem(buildingId, index) {
    var queue = getQueue(buildingId);
    if (index < 0 || index >= queue.length) return false;
    var removed = queue.splice(index, 1)[0];
    if (removed && removed.cost) addResources(removed.cost, false);
    return true;
  }

  function onUnitCompleted(fn) {
    if (typeof fn === "function") unitCompletedListeners.push(fn);
  }

  function emitUnitCompleted(buildingId, unitId, count) {
    for (var i = 0; i < unitCompletedListeners.length; i++) {
      try { unitCompletedListeners[i](buildingId, unitId, count || 1); } catch (e) {}
    }
  }

  function getResearchQueue() {
    if (!Array.isArray(state.researchQueue)) state.researchQueue = [];
    return state.researchQueue;
  }

  function isTechResearched(techId) {
    return Boolean(state.research && state.research[techId]);
  }

  function isTechQueued(techId) {
    var rq = getResearchQueue();
    for (var i = 0; i < rq.length; i++) {
      if (rq[i] && rq[i].techId === techId) return true;
    }
    return false;
  }

  function getEffectiveResearchTime(techId) {
    var techs = window.GameConfig.TECHNOLOGIES || {};
    var tCfg = techs[techId];
    if (!tCfg) return 15;
    var baseTime = tCfg.researchTime || 15;
    var mult = getBuildingSpeedMultiplier("research");
    return Math.max(3, Number((baseTime / mult).toFixed(2)));
  }

  function enqueueResearch(techId) {
    var techs = window.GameConfig.TECHNOLOGIES || {};
    var tCfg = techs[techId];
    var bCfg = window.GameConfig.BUILDINGS.research;
    if (!tCfg || !bCfg) return { ok: false, reason: "Công nghệ không hợp lệ." };
    if (isTechResearched(techId)) return { ok: false, reason: "Công nghệ này đã hoàn thành." };
    if (isTechQueued(techId)) return { ok: false, reason: "Công nghệ này đang nằm trong hàng đợi." };

    var bld = ensureBuilding("research");
    var reqLv = tCfg.reqLevel || 1;
    if (bld.level < reqLv) return { ok: false, reason: "Cần Viện nghiên cứu Cấp " + reqLv + "!" };

    var rq = getResearchQueue();
    var maxQ = bCfg.maxQueue || 3;
    if (rq.length >= maxQ) return { ok: false, reason: "Hàng đợi nghiên cứu đã đầy (" + maxQ + "/" + maxQ + ")." };

    var cost = tCfg.cost || {};
    if (!spendResources(cost)) return { ok: false, reason: "Không đủ tài nguyên để nghiên cứu!" };

    var dur = getEffectiveResearchTime(techId);
    rq.push({
      techId: techId,
      totalTime: dur,
      remaining: dur,
      cost: { money: cost.money || 0, steel: cost.steel || 0, oil: cost.oil || 0, manpower: cost.manpower || 0 }
    });
    return { ok: true, duration: dur };
  }

  function cancelResearchItem(index) {
    var rq = getResearchQueue();
    if (index < 0 || index >= rq.length) return false;
    var removed = rq.splice(index, 1)[0];
    if (removed && removed.cost) addResources(removed.cost, false);
    return true;
  }

  function onResearchCompleted(fn) {
    if (typeof fn === "function") researchCompletedListeners.push(fn);
  }

  function emitResearchCompleted(techId) {
    for (var i = 0; i < researchCompletedListeners.length; i++) {
      try { researchCompletedListeners[i](techId); } catch (e) {}
    }
  }

  // Chạy hàng đợi nghiên cứu theo thời gian dtSec (hỗ trợ chạy nối tiếp nhiều mục khi ngoại tuyến)
  function tickResearchQueue(dtSec, offlineCompletedList) {
    var rq = getResearchQueue();
    var remainDt = dtSec;
    while (rq.length > 0 && remainDt > 0) {
      var cur = rq[0];
      if (cur.remaining <= remainDt) {
        remainDt -= cur.remaining;
        var done = rq.shift();
        if (!state.research) state.research = {};
        state.research[done.techId] = true;
        if (offlineCompletedList) offlineCompletedList.push(done.techId);
        else emitResearchCompleted(done.techId);
      } else {
        cur.remaining -= remainDt;
        remainDt = 0;
      }
    }
  }

  // Chạy hàng đợi tuyển quân / chế tạo lần lượt theo dtSec (hỗ trợ chạy nối tiếp khi ngoại tuyến)
  function tickQueues(dtSec, offlineCompletedMap) {
    if (!state.queues) return;
    var bIds = Object.keys(state.queues);
    for (var i = 0; i < bIds.length; i++) {
      var bid = bIds[i];
      var q = state.queues[bid];
      if (!Array.isArray(q) || q.length === 0) continue;

      var remainDt = dtSec;
      while (q.length > 0 && remainDt > 0) {
        var current = q[0];
        if (current.remaining <= remainDt) {
          remainDt -= current.remaining;
          var done = q.shift();
          var qty = Math.max(1, Math.floor(done.count || 1));
          if (!state.army) state.army = {};
          state.army[done.unitId] = (state.army[done.unitId] || 0) + qty;
          if (offlineCompletedMap) {
            offlineCompletedMap[done.unitId] = (offlineCompletedMap[done.unitId] || 0) + qty;
          } else {
            emitUnitCompleted(bid, done.unitId, qty);
          }
        } else {
          current.remaining -= remainDt;
          remainDt = 0;
        }
      }
    }
  }

  function tick(dtRealSec) {
    if (state.paused && state.mode === "battle") return;

    var dtGameSec = dtRealSec;
    state.totalGameMinutes += dtGameSec * window.GameConfig.TIME.GAME_MINUTES_PER_REAL_SEC;

    var rates = getProductionRates();
    addResources({
      money: rates.money * dtGameSec,
      steel: rates.steel * dtGameSec,
      oil: rates.oil * dtGameSec,
      manpower: rates.manpower * dtGameSec
    }, true);

    tickBuildingUpgrades(dtGameSec, null);
    tickQueues(dtGameSec, null);
    tickResearchQueue(dtGameSec, null);

    if (window.OccupationSystem && window.OccupationSystem.tick) {
      window.OccupationSystem.tick(dtGameSec);
    }

    if (window.CounterAttackSystem && window.CounterAttackSystem.tick) {
      window.CounterAttackSystem.tick(dtGameSec);
    }
  }

  // Chạy toàn bộ tiến trình theo thời gian thực khi thoát game (KHÔNG thu thuế, KHÔNG nổi dậy, KHÔNG phản công)
  function applyOfflineProgress(savedTimestamp) {
    pendingOfflineReport = null;
    if (typeof savedTimestamp !== "number" || savedTimestamp <= 0) return null;

    var now = Date.now();
    var elapsedSec = Math.floor((now - savedTimestamp) / 1000);
    if (elapsedSec < OFFLINE_MIN_SEC) return null;

    // 1. Đồng hồ ngày/đêm & thời tiết trôi theo thời gian thực (giới hạn 24h cho đồng hồ để không nhảy quá xa)
    var clockSec = Math.min(elapsedSec, 24 * 3600);
    state.totalGameMinutes += clockSec * window.GameConfig.TIME.GAME_MINUTES_PER_REAL_SEC;

    // 2. Nâng cấp công trình, hàng đợi tuyển/chế tạo, nghiên cứu chạy đủ theo thời gian thực đã trôi
    var completedBuildings = [];
    var completedUnits = {};
    var completedResearch = [];

    tickBuildingUpgrades(elapsedSec, completedBuildings);
    tickQueues(elapsedSec, completedUnits);
    tickResearchQueue(elapsedSec, completedResearch);

    // 3. Thu nhập ngoại tuyến tối đa 4 giờ, hiệu suất 50% (chỉ từ Quân khu, không thu thuế)
    var cappedSec = Math.min(elapsedSec, OFFLINE_MAX_SEC);
    var effectiveSec = cappedSec * OFFLINE_EFFICIENCY;
    var rates = getProductionRates();

    var before = {
      money: state.resources.money,
      steel: state.resources.steel,
      oil: state.resources.oil,
      manpower: state.resources.manpower
    };

    addResources({
      money: rates.money * effectiveSec,
      steel: rates.steel * effectiveSec,
      oil: rates.oil * effectiveSec,
      manpower: rates.manpower * effectiveSec
    }, true);

    var gained = {
      money: Math.max(0, Math.floor(state.resources.money - before.money)),
      steel: Math.max(0, Math.floor(state.resources.steel - before.steel)),
      oil: Math.max(0, Math.floor(state.resources.oil - before.oil)),
      manpower: Math.max(0, Math.floor(state.resources.manpower - before.manpower))
    };

    var hasSomething =
      (gained.money + gained.steel + gained.oil + gained.manpower) > 0 ||
      completedBuildings.length > 0 ||
      Object.keys(completedUnits).length > 0 ||
      completedResearch.length > 0;

    if (!hasSomething) return null;

    pendingOfflineReport = {
      elapsedSec: elapsedSec,
      cappedSec: cappedSec,
      wasCapped: elapsedSec > OFFLINE_MAX_SEC,
      gained: gained,
      completedBuildings: completedBuildings,
      completedUnits: completedUnits,
      completedResearch: completedResearch
    };
    return pendingOfflineReport;
  }

  function consumeOfflineReport() {
    var rep = pendingOfflineReport;
    pendingOfflineReport = null;
    return rep;
  }

  function getFormattedTime() {
    var totalMins = Math.floor(state.totalGameMinutes);
    var day = Math.floor(totalMins / 1440) + 1;
    var minsInDay = totalMins % 1440;
    var hours = Math.floor(minsInDay / 60);
    var mins = minsInDay % 60;
    var hh = hours < 10 ? "0" + hours : "" + hours;
    var mm = mins < 10 ? "0" + mins : "" + mins;
    return "Ngày " + day + " - " + hh + ":" + mm;
  }

  function save() {
    try {
      state.lastActiveTime = Date.now();
      var snapshot = Object.assign({}, state, {
        mode: "base",
        paused: false,
        speed: 1,
        lastActiveTime: state.lastActiveTime
      });
      localStorage.setItem(window.GameConfig.SAVE_KEY, JSON.stringify(snapshot));
      return true;
    } catch (e) {
      console.error("Lỗi lưu game:", e);
      return false;
    }
  }

  function load() {
    try {
      var raw = localStorage.getItem(window.GameConfig.SAVE_KEY);
      if (!raw) return false;
      var parsed = JSON.parse(raw);
      if (!parsed || !parsed.resources || !parsed.buildings) return false;

      var fresh = createInitialState();
      state.mode = "base";
      state.paused = false;
      state.speed = 1;
      state.totalGameMinutes = parsed.totalGameMinutes || 0;
      state.resources = Object.assign(fresh.resources, parsed.resources);

      state.buildings = fresh.buildings;
      var savedBldKeys = Object.keys(parsed.buildings);
      for (var i = 0; i < savedBldKeys.length; i++) {
        var bk = savedBldKeys[i];
        if (parsed.buildings[bk] && typeof parsed.buildings[bk].level === "number") {
          state.buildings[bk] = Object.assign({}, state.buildings[bk] || {}, parsed.buildings[bk]);
        }
      }

      state.buildingUpgrades = (parsed.buildingUpgrades && typeof parsed.buildingUpgrades === "object")
        ? parsed.buildingUpgrades
        : {};

      var migratedArmy = migrateUnitMapByCp(parsed.army || {});
      state.army = Object.assign(fresh.army, migratedArmy);
      state.queues = {};
      if (parsed.queues && typeof parsed.queues === "object") {
        var qKeys = Object.keys(parsed.queues);
        for (var q = 0; q < qKeys.length; q++) {
          var qk = qKeys[q];
          if (Array.isArray(parsed.queues[qk])) {
            state.queues[qk] = parsed.queues[qk].map(function (item) {
              if (!item || !item.unitId) return null;
              var newUid = migrateQueueUnitId(item.unitId);
              if (!window.GameConfig.UNITS[newUid]) return null;
              item.unitId = newUid;
              item.count = Math.max(1, Math.floor(item.count || 1));
              return item;
            }).filter(Boolean);
          }
        }
      }

      state.research = Object.assign(fresh.research, parsed.research || {});
      state.researchQueue = [];
      if (Array.isArray(parsed.researchQueue)) {
        var techs = window.GameConfig.TECHNOLOGIES || {};
        state.researchQueue = parsed.researchQueue.filter(function (item) {
          return item && item.techId && techs[item.techId] && !state.research[item.techId];
        });
      }

      state.commanders = Object.assign({ ground: { level: 1, xp: 0 }, sea: { level: 1, xp: 0 }, air: { level: 1, xp: 0 } }, parsed.commanders || {});
      state.countries = parsed.countries && typeof parsed.countries === "object" ? parsed.countries : {};
      var cMigKeys = Object.keys(state.countries);
      for (var cm = 0; cm < cMigKeys.length; cm++) {
        var cs = state.countries[cMigKeys[cm]];
        if (cs && cs.garrison) cs.garrison = migrateUnitMapByCp(cs.garrison);
      }
      if (window.OccupationSystem && window.OccupationSystem.ensureCountryState) {
        var cList = window.CountriesData || window.GameConfig.COUNTRIES || [];
        for (var ci = 0; ci < cList.length; ci++) {
          if (state.countries[cList[ci].id]) {
            window.OccupationSystem.ensureCountryState(cList[ci].id);
          }
        }
      }

      if (window.CounterAttackSystem && window.CounterAttackSystem.reset) {
        window.CounterAttackSystem.reset();
      }

      applyOfflineProgress(parsed.lastActiveTime);
      state.lastActiveTime = Date.now();
      return true;
    } catch (e) {
      console.error("Lỗi tải game:", e);
      return false;
    }
  }

  function reset() {
    state = createInitialState();
    pendingOfflineReport = null;
    try { localStorage.removeItem(window.GameConfig.SAVE_KEY); } catch (e) {}
    if (window.CounterAttackSystem && window.CounterAttackSystem.reset) {
      window.CounterAttackSystem.reset();
    }
  }

  return {
    get data() { return state; },
    getGraphicsQuality: getGraphicsQuality,
    setGraphicsQuality: setGraphicsQuality,
    getStorageLimits: getStorageLimits,
    getProductionRates: getProductionRates,
    addResources: addResources,
    canAfford: canAfford,
    spendResources: spendResources,
    deductResourceRatio: deductResourceRatio,
    onResourceChanged: onResourceChanged,
    getBuildingUpgradeCost: getBuildingUpgradeCost,
    getBuildingUpgrade: getBuildingUpgrade,
    startBuildingUpgrade: startBuildingUpgrade,
    onBuildingCompleted: onBuildingCompleted,
    getCommandPointLimit: getCommandPointLimit,
    getUnitCommandPoints: getUnitCommandPoints,
    getMinimumAttackPoints: getMinimumAttackPoints,
    getCountryState: getCountryState,
    isCountryScouted: isCountryScouted,
    scoutCountryWithUAV: scoutCountryWithUAV,
    isCountryUnlocked: isCountryUnlocked,
    recordBattleResult: recordBattleResult,
    getAvailableArmyCount: getAvailableArmyCount,
    consumeSingleUnitForBattle: consumeSingleUnitForBattle,
    hasDeployableReinforcements: hasDeployableReinforcements,
    deductArmyForBattle: deductArmyForBattle,
    returnArmyFromBattle: returnArmyFromBattle,
    getBuildingSpeedMultiplier: getBuildingSpeedMultiplier,
    getEffectiveTrainTime: getEffectiveTrainTime,
    getQueue: getQueue,
    isBuildingUnlocked: isBuildingUnlocked,
    getBuildingUnitCapacity: getBuildingUnitCapacity,
    getBuildingStoredAndQueuedCount: getBuildingStoredAndQueuedCount,
    getMaxTrainableCount: getMaxTrainableCount,
    enqueueUnit: enqueueUnit,
    cancelQueueItem: cancelQueueItem,
    onUnitCompleted: onUnitCompleted,
    getResearchQueue: getResearchQueue,
    isTechResearched: isTechResearched,
    isTechQueued: isTechQueued,
    getEffectiveResearchTime: getEffectiveResearchTime,
    enqueueResearch: enqueueResearch,
    cancelResearchItem: cancelResearchItem,
    onResearchCompleted: onResearchCompleted,
    tick: tick,
    consumeOfflineReport: consumeOfflineReport,
    getCommanderLevel: getCommanderLevel,
    getCommanderInfo: getCommanderInfo,
    addCommanderXp: addCommanderXp,
    getFormattedTime: getFormattedTime,
    save: save,
    load: load,
    reset: reset
  };
})();
