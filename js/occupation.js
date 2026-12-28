// Hệ thống Chiếm đóng và Nổi dậy (Giai đoạn 2):
// - Quản lý thu thuế mỗi 30 giây (Thấp / Vừa / Cao), hao hụt tài nguyên và tích lũy bất mãn
// - Đóng quân đồn trú, xây Trường học & Bệnh viện để làm chậm tốc độ tăng bất mãn
// - Hết tài nguyên (0%) hoặc đầy bất mãn (100%) -> nghĩa quân nổi dậy giành lại nước
// - Nước tự do hồi dần tài nguyên; không tính thuế và không nổi dậy khi thoát game
// - Tính hệ số Chiếm lại (+30% quân địch, +20% máu công sự & Thủ đô tối đa 2.5x, +15% ĐCH của ta/lần)
window.OccupationSystem = (function () {
  var changeListeners = [];

  function getOccCfg() {
    return (window.GameConfig && window.GameConfig.OCCUPATION) || {};
  }

  function getCountriesList() {
    return window.CountriesData || (window.GameConfig && window.GameConfig.COUNTRIES) || [];
  }

  function findCountryCfg(countryId) {
    var list = getCountriesList();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === countryId) return list[i];
    }
    return null;
  }

  function ensureCountryState(countryId) {
    if (!window.GameState || !window.GameState.getCountryState) return null;
    var cState = window.GameState.getCountryState(countryId);
    var occCfg = getOccCfg();
    var interval = occCfg.TAX_INTERVAL_SEC || 30;

    if (typeof cState.conquered !== "boolean") cState.conquered = false;
    if (typeof cState.victories !== "number") cState.victories = cState.conquered ? 1 : 0;
    if (typeof cState.lostCount !== "number") cState.lostCount = 0;
    if (cState.taxLevel !== "low" && cState.taxLevel !== "medium" && cState.taxLevel !== "high") {
      cState.taxLevel = "medium";
    }
    if (typeof cState.taxTimer !== "number" || isNaN(cState.taxTimer) || cState.taxTimer <= 0) {
      cState.taxTimer = interval;
    }
    if (typeof cState.resourcePct !== "number" || isNaN(cState.resourcePct)) {
      cState.resourcePct = 100;
    }
    cState.resourcePct = Math.max(0, Math.min(100, cState.resourcePct));

    if (typeof cState.unrestPct !== "number" || isNaN(cState.unrestPct)) {
      cState.unrestPct = 0;
    }
    cState.unrestPct = Math.max(0, Math.min(100, cState.unrestPct));

    if (typeof cState.schoolBuilt !== "boolean") cState.schoolBuilt = false;
    if (typeof cState.hospitalBuilt !== "boolean") cState.hospitalBuilt = false;

    if (!cState.garrison || typeof cState.garrison !== "object") {
      cState.garrison = { infantry: 0, tank: 0 };
    } else {
      cState.garrison.infantry = Math.max(0, Math.floor(cState.garrison.infantry || 0));
      cState.garrison.tank = Math.max(0, Math.floor(cState.garrison.tank || 0));
    }

    return cState;
  }

  function onOccupationChanged(fn) {
    if (typeof fn === "function") {
      changeListeners.push(fn);
    }
  }

  function emitOccupationChanged(evt) {
    for (var i = 0; i < changeListeners.length; i++) {
      try {
        changeListeners[i](evt || {});
      } catch (e) {
        console.error("Lỗi callback OccupationSystem:", e);
      }
    }
  }

  function getGarrisonCommandPoints(cState) {
    if (!cState || !cState.garrison) return 0;
    var infCp = window.GameState.getUnitCommandPoints("infantry");
    var tankCp = window.GameState.getUnitCommandPoints("tank");
    return (cState.garrison.infantry || 0) * infCp + (cState.garrison.tank || 0) * tankCp;
  }

  function getPacificationInfo(countryId) {
    var cState = ensureCountryState(countryId);
    var occCfg = getOccCfg();
    var pac = occCfg.PACIFICATION || {};

    var garCp = getGarrisonCommandPoints(cState);
    var garSlow = Math.min(
      pac.GARRISON_MAX_SLOW || 0.35,
      garCp * (pac.GARRISON_SLOW_PER_CP || 0.025)
    );
    var schoolSlow = (cState && cState.schoolBuilt) ? (pac.SCHOOL_SLOW || 0.25) : 0;
    var hospitalSlow = (cState && cState.hospitalBuilt) ? (pac.HOSPITAL_SLOW || 0.25) : 0;
    var totalSlow = Math.min(
      pac.MAX_TOTAL_SLOW || 0.85,
      garSlow + schoolSlow + hospitalSlow
    );

    var taxLevels = occCfg.TAX_LEVELS || {};
    var tCfg = (cState && taxLevels[cState.taxLevel]) || taxLevels.medium || { unrestPerSec: 0.24 };
    var baseRate = tCfg.unrestPerSec || 0.24;
    var effectiveRate = baseRate * (1 - totalSlow);

    return {
      garrisonCp: garCp,
      garrisonSlow: garSlow,
      schoolSlow: schoolSlow,
      hospitalSlow: hospitalSlow,
      totalSlow: totalSlow,
      baseUnrestPerSec: baseRate,
      effectiveUnrestPerSec: effectiveRate
    };
  }

  function getTaxYield(countryCfg, cState) {
    if (!countryCfg || !countryCfg.reward) {
      return { money: 40, steel: 15, oil: 10 };
    }
    var occCfg = getOccCfg();
    var baseRatio = occCfg.TAX_BASE_YIELD_RATIO || 0.22;
    var taxLevels = occCfg.TAX_LEVELS || {};
    var tCfg = (cState && taxLevels[cState.taxLevel]) || taxLevels.medium || { incomeMult: 1.0 };
    var mult = tCfg.incomeMult || 1.0;

    var resPct = cState ? cState.resourcePct : 100;
    var richnessFactor = 0.4 + 0.6 * (resPct / 100);
    var factor = baseRatio * mult * richnessFactor;

    return {
      money: Math.max(5, Math.round((countryCfg.reward.money || 0) * factor)),
      steel: Math.max(2, Math.round((countryCfg.reward.steel || 0) * factor)),
      oil: Math.max(1, Math.round((countryCfg.reward.oil || 0) * factor))
    };
  }

  function getCivicBuildingCost(countryCfg, buildingType) {
    var occCfg = getOccCfg();
    var pac = occCfg.PACIFICATION || {};
    var tierMap = pac.TIER_COST_MULT || { small: 1.0, regional: 1.8, superpower: 3.0 };
    var tierMult = (countryCfg && tierMap[countryCfg.tier]) ? tierMap[countryCfg.tier] : 1.0;
    var base = buildingType === "hospital"
      ? (pac.HOSPITAL_BASE_COST || { money: 380, steel: 130, oil: 40 })
      : (pac.SCHOOL_BASE_COST || { money: 320, steel: 110, oil: 0 });

    return {
      money: Math.round((base.money || 0) * tierMult),
      steel: Math.round((base.steel || 0) * tierMult),
      oil: Math.round((base.oil || 0) * tierMult)
    };
  }

  function setTaxLevel(countryId, level) {
    if (level !== "low" && level !== "medium" && level !== "high") return false;
    var cState = ensureCountryState(countryId);
    if (!cState || !cState.conquered) return false;
    cState.taxLevel = level;
    return true;
  }

  function adjustGarrison(countryId, unitId, delta) {
    if (unitId !== "infantry" && unitId !== "tank") {
      return { ok: false, reason: "Chỉ có thể đóng Bộ binh hoặc Xe tăng." };
    }
    var cState = ensureCountryState(countryId);
    if (!cState || !cState.conquered) {
      return { ok: false, reason: "Quốc gia này chưa thuộc quyền kiểm soát." };
    }

    var step = Math.floor(Number(delta) || 0);
    if (step === 0) return { ok: true };

    if (step > 0) {
      var avail = window.GameState.getAvailableArmyCount(unitId);
      if (avail <= 0) {
        return { ok: false, reason: "Trong kho Quân khu không còn đơn vị này!" };
      }
      var take = Math.min(step, avail);
      var deductObj = {};
      deductObj[unitId] = take;
      if (!window.GameState.deductArmyForBattle(deductObj)) {
        return { ok: false, reason: "Không đủ quân trong kho!" };
      }
      cState.garrison[unitId] = (cState.garrison[unitId] || 0) + take;
      return { ok: true, changed: take };
    } else {
      var cur = cState.garrison[unitId] || 0;
      if (cur <= 0) {
        return { ok: false, reason: "Không có đơn vị đồn trú nào để rút về." };
      }
      var ret = Math.min(Math.abs(step), cur);
      cState.garrison[unitId] = cur - ret;
      var retObj = {};
      retObj[unitId] = ret;
      window.GameState.returnArmyFromBattle(retObj);
      return { ok: true, changed: -ret };
    }
  }

  function buildCivicFacility(countryId, facilityType) {
    var countryCfg = findCountryCfg(countryId);
    var cState = ensureCountryState(countryId);
    if (!countryCfg || !cState || !cState.conquered) {
      return { ok: false, reason: "Chưa chiếm đóng quốc gia này." };
    }

    if (facilityType === "school" && cState.schoolBuilt) {
      return { ok: false, reason: "Đã xây Trường học tại đây." };
    }
    if (facilityType === "hospital" && cState.hospitalBuilt) {
      return { ok: false, reason: "Đã xây Bệnh viện tại đây." };
    }

    var cost = getCivicBuildingCost(countryCfg, facilityType);
    if (!window.GameState.spendResources(cost)) {
      return { ok: false, reason: "Không đủ tài nguyên để xây dựng!" };
    }

    if (facilityType === "school") {
      cState.schoolBuilt = true;
    } else {
      cState.hospitalBuilt = true;
    }
    return { ok: true, cost: cost };
  }

  function getEffectiveBattleParams(countryCfg) {
    var cfg = countryCfg || {};
    var cState = cfg.id ? ensureCountryState(cfg.id) : { lostCount: 0 };
    var lost = (cState && cState.lostCount) ? Math.max(0, Math.floor(cState.lostCount)) : 0;

    var occCfg = getOccCfg();
    var maxMult = occCfg.MAX_ENEMY_MULTIPLIER || 2.5;
    var enemyStep = occCfg.RECAPTURE_ENEMY_BONUS || 0.30;
    var fortStep = occCfg.RECAPTURE_FORT_BONUS || 0.20;
    var cpStep = occCfg.RECAPTURE_CP_BONUS || 0.15;
    var minRatio = occCfg.MIN_ATTACK_RATIO || 0.60;

    var enemyMult = Math.min(maxMult, Number((1 + lost * enemyStep).toFixed(2)));
    var fortMult = Math.min(maxMult, Number((1 + lost * fortStep).toFixed(2)));
    var playerCpMult = Number((1 + lost * cpStep).toFixed(2));

    var basePlayerCp = window.GameState ? window.GameState.getCommandPointLimit() : 30;
    var playerCpLimit = Math.round(basePlayerCp * playerCpMult);

    var baseEnemyPts = cfg.enemyPoints || 16;
    var enemyPoints = Math.round(baseEnemyPts * enemyMult);

    var rawMinPts = Math.max(1, Math.ceil(enemyPoints * minRatio));
    var minAttackPoints = Math.min(playerCpLimit, rawMinPts);

    var f = cfg.enemyForce || { infantry: 4, tank: 1, bunker: 2, base: 1 };
    var r = cfg.enemyReserve || { infantry: 4, tank: 1 };

    var combatCfg = (window.GameConfig && window.GameConfig.BATTLE && window.GameConfig.BATTLE.UNIT_COMBAT) || {};
    var baseBunkerHp = (combatCfg.bunker && combatCfg.bunker.hp) || 360;
    var baseAtGunHp = (combatCfg.at_gun && combatCfg.at_gun.hp) || 320;
    var baseEnemyBaseHp = (combatCfg.enemy_base && combatCfg.enemy_base.hp) || 520;
    var baseCapitalHp = cfg.capitalHp || ((combatCfg.capital && combatCfg.capital.hp) || 1100);

    var allowedUnits = (window.GameConfig && window.GameConfig.BATTLE && window.GameConfig.BATTLE.ALLOWED_UNITS) || [
      "infantry", "commando", "engineer", "apc", "tank", "heavy_tank", "howitzer", "spg", "mlrs", "aa_gun"
    ];
    var scaledForce = {
      bunker: typeof f.bunker === "number" ? f.bunker : 2,
      at_gun: typeof f.at_gun === "number" ? f.at_gun : 1,
      mine: typeof f.mine === "number" ? f.mine : 4,
      base: typeof f.base === "number" ? f.base : 1
    };
    var scaledReserve = {};
    for (var u = 0; u < allowedUnits.length; u++) {
      var uid = allowedUnits[u];
      if (f[uid] && f[uid] > 0) {
        scaledForce[uid] = Math.max(1, Math.round(f[uid] * enemyMult));
      }
      if (r[uid] && r[uid] > 0) {
        scaledReserve[uid] = Math.max(1, Math.round(r[uid] * enemyMult));
      }
    }

    return {
      lostCount: lost,
      isRecapture: lost > 0,
      enemyMult: enemyMult,
      fortMult: fortMult,
      playerCpMult: playerCpMult,
      basePlayerCp: basePlayerCp,
      playerCpLimit: playerCpLimit,
      enemyPoints: enemyPoints,
      minAttackPoints: minAttackPoints,
      capitalHp: Math.round(baseCapitalHp * fortMult),
      bunkerHp: Math.round(baseBunkerHp * fortMult),
      atGunHp: Math.round(baseAtGunHp * fortMult),
      enemyBaseHp: Math.round(baseEnemyBaseHp * fortMult),
      enemyForce: scaledForce,
      enemyReserve: scaledReserve
    };
  }

  function onCountryConquered(countryId) {
    var cState = ensureCountryState(countryId);
    if (!cState) return;
    var occCfg = getOccCfg();

    cState.conquered = true;
    cState.victories = (cState.victories || 0) + 1;
    cState.unrestPct = 0;
    cState.taxTimer = occCfg.TAX_INTERVAL_SEC || 30;
    if (cState.resourcePct < 35) {
      cState.resourcePct = 35;
    }

    emitOccupationChanged({ type: "conquered", countryId: countryId });
  }

  function triggerRebellion(countryCfg, cState, reasonText) {
    cState.conquered = false;
    cState.lostCount = (cState.lostCount || 0) + 1;
    cState.unrestPct = 0;
    cState.taxTimer = getOccCfg().TAX_INTERVAL_SEC || 30;
    cState.schoolBuilt = false;
    cState.hospitalBuilt = false;

    if (cState.garrison && ((cState.garrison.infantry || 0) > 0 || (cState.garrison.tank || 0) > 0)) {
      window.GameState.returnArmyFromBattle({
        infantry: cState.garrison.infantry || 0,
        tank: cState.garrison.tank || 0
      });
      cState.garrison.infantry = 0;
      cState.garrison.tank = 0;
    }

    var msg = "Nghĩa quân tại " + countryCfg.name + " đã nổi dậy giành lại nước do " + reasonText + "!";
    if (window.GameUI && window.GameUI.showToast) {
      window.GameUI.showToast(msg);
    }

    emitOccupationChanged({
      type: "rebellion",
      countryId: countryCfg.id,
      countryName: countryCfg.name,
      reason: reasonText
    });
  }

  function stepSimulation(dtSec) {
    if (dtSec <= 0) return;
    var list = getCountriesList();
    var occCfg = getOccCfg();
    var interval = occCfg.TAX_INTERVAL_SEC || 30;
    var taxLevels = occCfg.TAX_LEVELS || {};
    var regenRate = occCfg.FREE_REGEN_PCT_PER_SEC || 0.35;

    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      var cState = ensureCountryState(c.id);
      if (!cState) continue;

      if (cState.conquered) {
        var pacInfo = getPacificationInfo(c.id);
        cState.unrestPct = Math.min(100, cState.unrestPct + pacInfo.effectiveUnrestPerSec * dtSec);

        cState.taxTimer -= dtSec;
        if (cState.taxTimer <= 0) {
          cState.taxTimer += interval;
          var yieldRes = getTaxYield(c, cState);
          window.GameState.addResources(yieldRes);

          var tCfg = taxLevels[cState.taxLevel] || taxLevels.medium || { depletionPerTax: 6.0 };
          cState.resourcePct = Math.max(0, cState.resourcePct - (tCfg.depletionPerTax || 6.0));
        }

        if (cState.unrestPct >= 100) {
          triggerRebellion(c, cState, "bất mãn đầy 100%");
        } else if (cState.resourcePct <= 0) {
          triggerRebellion(c, cState, "cạn kiệt tài nguyên");
        }
      } else {
        if (cState.resourcePct < 100) {
          cState.resourcePct = Math.min(100, cState.resourcePct + regenRate * dtSec);
        }
      }
    }
  }

  function tick(dtGameSec) {
    if (!dtGameSec || dtGameSec <= 0) return;
    var remain = dtGameSec;
    while (remain > 0.0001) {
      var step = Math.min(1.0, remain);
      stepSimulation(step);
      remain -= step;
    }
  }

  return {
    ensureCountryState: ensureCountryState,
    onOccupationChanged: onOccupationChanged,
    getGarrisonCommandPoints: getGarrisonCommandPoints,
    getPacificationInfo: getPacificationInfo,
    getTaxYield: getTaxYield,
    getCivicBuildingCost: getCivicBuildingCost,
    setTaxLevel: setTaxLevel,
    adjustGarrison: adjustGarrison,
    buildCivicFacility: buildCivicFacility,
    getEffectiveBattleParams: getEffectiveBattleParams,
    onCountryConquered: onCountryConquered,
    tick: tick
  };
})();