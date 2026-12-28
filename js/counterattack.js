// Hệ thống Địch Phản Công (Giai đoạn 5C + Âm thanh còi báo động Web Audio):
// - Sau khi chiếm >= 3 nước, địch thỉnh thoảng phản công giành lại lãnh thổ hoặc đánh vào Quân khu
// - Báo trước 60 giây bằng thanh báo động trực tiếp kèm còi báo động (cho phép chuẩn bị hoặc bấm Phòng thủ ngay)
// - Không bao giờ tấn công khi người chơi đã thoát game (chỉ chạy trong vòng lặp khi đang mở game)
// - Quân đóng tại lãnh thổ / Quân khu tự động ra trận phòng thủ và người chơi điều khiển trực tiếp được
// - Mất lãnh thổ -> tăng lostCount để chiếm lại khó hơn theo đúng luật GĐ2
// - Thua ở Quân khu -> chỉ mất một phần tài nguyên (Tiền/Thép/Dầu), TUYỆT ĐỐI không mất công trình
window.CounterAttackSystem = (function () {
  var nextAttackTimer = 320;
  var pendingAlert = null; // { kind: "territory"|"base", countryId, targetName, countdown, totalCountdown, terrain, aiStyle, enemyForce, enemyReserve }
  var domBound = false;
  var els = {};
  var listeners = [];

  function getCfg() {
    var c = (window.GameConfig && window.GameConfig.COUNTERATTACK) || {};
    return {
      minConquered: typeof c.MIN_CONQUERED_COUNTRIES === "number" ? c.MIN_CONQUERED_COUNTRIES : 3,
      warningSec: typeof c.WARNING_SEC === "number" ? c.WARNING_SEC : 60.0,
      minInterval: typeof c.MIN_INTERVAL_SEC === "number" ? c.MIN_INTERVAL_SEC : 300.0,
      maxInterval: typeof c.MAX_INTERVAL_SEC === "number" ? c.MAX_INTERVAL_SEC : 480.0,
      baseAttackChance: typeof c.BASE_ATTACK_CHANCE === "number" ? c.BASE_ATTACK_CHANCE : 0.35,
      baseLossRatio: typeof c.BASE_LOSS_RESOURCE_RATIO === "number" ? c.BASE_LOSS_RESOURCE_RATIO : 0.20,
      winReward: c.DEFENSE_WIN_REWARD || { money: 550, steel: 220, oil: 150, manpower: 40 }
    };
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function getCountriesList() {
    return window.CountriesData || (window.GameConfig && window.GameConfig.COUNTRIES) || [];
  }

  function getConqueredCountries() {
    var list = getCountriesList();
    var out = [];
    if (!window.GameState || !window.GameState.getCountryState) return out;
    for (var i = 0; i < list.length; i++) {
      var st = window.GameState.getCountryState(list[i].id);
      if (st && st.conquered) {
        out.push(list[i]);
      }
    }
    return out;
  }

  function onAlertChanged(fn) {
    if (typeof fn === "function") listeners.push(fn);
  }

  function emitAlertChanged(evt) {
    for (var i = 0; i < listeners.length; i++) {
      try {
        listeners[i](evt || {});
      } catch (e) {
        console.error("Lỗi callback CounterAttackSystem:", e);
      }
    }
  }

  function bindDomOnce() {
    if (domBound) return;
    els.banner = document.getElementById("counterattack-banner");
    els.bannerText = document.getElementById("ca-banner-text");
    els.bannerTime = document.getElementById("ca-banner-time");
    els.btnDefendNow = document.getElementById("btn-ca-defend-now");

    if (els.banner) {
      domBound = true;
      if (els.btnDefendNow) {
        els.btnDefendNow.addEventListener("click", function () {
          if (pendingAlert) {
            launchPendingDefense();
          }
        });
      }
    }
  }

  function updateBannerUI() {
    bindDomOnce();
    if (!els.banner) return;
    var mode = window.GameState && window.GameState.data ? window.GameState.data.mode : "base";
    if (!pendingAlert || mode === "battle") {
      els.banner.classList.add("hidden");
      return;
    }

    els.banner.classList.remove("hidden");
    var sec = Math.max(0, Math.ceil(pendingAlert.countdown));
    var title = pendingAlert.kind === "base"
      ? "🚨 BÁO ĐỘNG: Địch đang tiến đánh QUÂN KHU!"
      : ("🚨 BÁO ĐỘNG: Địch đang phản công tái chiếm " + pendingAlert.targetName.toUpperCase() + "!");
    if (els.bannerText && els.bannerText.textContent !== title) {
      els.bannerText.textContent = title;
    }
    if (els.bannerTime) {
      var timeText = sec + "s";
      if (els.bannerTime.textContent !== timeText) {
        els.bannerTime.textContent = timeText;
      }
    }
  }

  // Tạo đội hình quân địch phản công tỷ lệ thuận với số nước ta đã chiếm và bậc của mục tiêu
  function buildCounterAttackForces(kind, targetCountry, conqueredCount) {
    var scale = Math.min(2.0, 0.85 + Math.max(1, conqueredCount) * 0.14);
    var tierMult = 1.0;
    if (targetCountry && targetCountry.tier === "regional") tierMult = 1.35;
    else if (targetCountry && targetCountry.tier === "superpower") tierMult = 1.75;
    else if (kind === "base") tierMult = 1.2;

    var m = scale * tierMult;
    var terrain = kind === "base" ? "land" : ((targetCountry && targetCountry.terrain) || "land");

    var force = {
      infantry: Math.max(3, Math.round(4 * m)),
      commando: Math.max(1, Math.round(1.5 * m)),
      apc: Math.max(1, Math.round(1.6 * m)),
      tank: Math.max(1, Math.round(1.8 * m)),
      howitzer: Math.max(1, Math.round(1.0 * m)),
      aa_gun: Math.max(1, Math.round(1.0 * m)),
      uav: 1,
      helicopter: m >= 1.3 ? Math.round(1.0 * m) : 0,
      fighter: m >= 1.7 ? 1 : 0
    };

    var reserve = {
      infantry: Math.max(2, Math.round(3 * m)),
      commando: Math.max(1, Math.round(1 * m)),
      apc: Math.max(1, Math.round(1 * m)),
      tank: Math.max(1, Math.round(1.2 * m))
    };

    if (terrain !== "land") {
      force.patrol_boat = Math.max(1, Math.round(1.2 * m));
      if (m >= 1.3) force.warship = 1;
      reserve.patrol_boat = 1;
    }

    return {
      terrain: terrain,
      enemyForce: force,
      enemyReserve: reserve
    };
  }

  // Tạo cảnh báo phản công mới (báo trước 60 giây + phát còi báo động)
  function scheduleAlert(kind, targetCountry) {
    var cfg = getCfg();
    var conquered = getConqueredCountries();
    var finalKind = kind;
    var country = targetCountry || null;

    if (finalKind === "territory" && !country) {
      if (conquered.length > 0) {
        country = conquered[Math.floor(Math.random() * conquered.length)];
      } else {
        finalKind = "base";
      }
    }

    var built = buildCounterAttackForces(finalKind, country, Math.max(1, conquered.length));

    pendingAlert = {
      kind: finalKind,
      countryId: country ? country.id : null,
      targetName: finalKind === "base" ? "Quân khu Việt Nam" : (country ? country.name : "Lãnh thổ"),
      countryCfg: country,
      terrain: built.terrain,
      aiStyle: (country && country.aiStyle) || "blitz",
      enemyForce: built.enemyForce,
      enemyReserve: built.enemyReserve,
      countdown: cfg.warningSec,
      totalCountdown: cfg.warningSec
    };

    if (window.GameAudio && window.GameAudio.playAlarm) {
      window.GameAudio.playAlarm();
    }

    updateBannerUI();
    emitAlertChanged({ type: "warning", alert: pendingAlert });

    if (window.GameUI) {
      var msg = finalKind === "base"
        ? "🚨 Báo động đỏ! Địch sẽ tấn công Quân khu sau " + Math.ceil(cfg.warningSec) + " giây!"
        : "🚨 Báo động đỏ! Địch sẽ phản công giành lại " + pendingAlert.targetName + " sau " + Math.ceil(cfg.warningSec) + " giây!";
      window.GameUI.showToast(msg);
    }
    return pendingAlert;
  }

  // Rút quân phòng thủ tại chỗ để đưa vào trận (garrison nếu là lãnh thổ; kho Quân khu nếu là Quân khu)
  function prepareDefendingArmy(alertInfo) {
    var defenders = {};
    var usedGarrison = false;
    var allowed = (window.GameConfig && window.GameConfig.BATTLE && window.GameConfig.BATTLE.ALLOWED_UNITS) || ["infantry", "tank"];
    for (var i = 0; i < allowed.length; i++) defenders[allowed[i]] = 0;

    if (alertInfo.kind === "territory" && alertInfo.countryId) {
      var cState = (window.OccupationSystem && window.OccupationSystem.ensureCountryState)
        ? window.OccupationSystem.ensureCountryState(alertInfo.countryId)
        : window.GameState.getCountryState(alertInfo.countryId);

      if (cState && cState.garrison) {
        var gInf = Math.max(0, Math.floor(cState.garrison.infantry || 0));
        var gTank = Math.max(0, Math.floor(cState.garrison.tank || 0));
        if (gInf > 0 || gTank > 0) {
          defenders.infantry = gInf;
          defenders.tank = gTank;
          cState.garrison.infantry = 0;
          cState.garrison.tank = 0;
          usedGarrison = true;
        }
      }
      return {
        army: defenders,
        fromGarrison: usedGarrison,
        hasLocalMilitia: !usedGarrison
      };
    }

    // Phòng thủ Quân khu: tự điều lực lượng mạnh nhất đang có trong kho Quân khu (tối đa giới hạn ĐCH)
    var cpLimit = window.GameState ? window.GameState.getCommandPointLimit() : 30;
    var usedCp = 0;
    var landAirOnly = allowed.filter(function (uid) {
      return uid !== "landing_craft" && uid !== "patrol_boat" && uid !== "warship" && uid !== "submarine" && uid !== "destroyer";
    });
    landAirOnly.sort(function (a, b) {
      return window.GameState.getUnitCommandPoints(b) - window.GameState.getUnitCommandPoints(a);
    });

    var totalPicked = 0;
    for (var k = 0; k < landAirOnly.length; k++) {
      var uid = landAirOnly[k];
      var avail = window.GameState.getAvailableArmyCount(uid);
      var cost = window.GameState.getUnitCommandPoints(uid);
      var maxFit = Math.floor((cpLimit - usedCp) / cost);
      var take = Math.min(avail, maxFit);
      if (take > 0) {
        defenders[uid] = take;
        usedCp += take * cost;
        totalPicked += take;
      }
    }

    if (totalPicked > 0) {
      window.GameState.deductArmyForBattle(defenders);
    }

    return {
      army: defenders,
      fromGarrison: false,
      hasLocalMilitia: totalPicked === 0
    };
  }

  // Khởi chạy trận đánh phòng thủ khi hết 60 giây hoặc khi người chơi bấm "Phòng thủ ngay"
  function launchPendingDefense() {
    if (!pendingAlert) return false;
    var alertInfo = pendingAlert;
    pendingAlert = null;
    updateBannerUI();

    var cfg = getCfg();
    nextAttackTimer = randRange(cfg.minInterval, cfg.maxInterval);

    var defPack = prepareDefendingArmy(alertInfo);

    if (window.GameBattle && window.GameBattle.startDefense) {
      window.GameBattle.startDefense(alertInfo, defPack);
      return true;
    }

    if (defPack.fromGarrison && alertInfo.countryId) {
      var st = window.GameState.getCountryState(alertInfo.countryId);
      if (st && st.garrison) {
        st.garrison.infantry += defPack.army.infantry || 0;
        st.garrison.tank += defPack.army.tank || 0;
      }
    } else {
      window.GameState.returnArmyFromBattle(defPack.army);
    }
    return false;
  }

  // Xử lý kết quả sau khi trận phòng thủ kết thúc (Thắng / Thua / Rút lui)
  function resolveDefenseOutcome(alertInfo, outcome, survivors, defPack) {
    var cfg = getCfg();
    var isVictory = outcome === "victory";
    var resultSummary = {
      isVictory: isVictory,
      kind: alertInfo.kind,
      targetName: alertInfo.targetName,
      reward: null,
      lostResources: null,
      territoryLost: false
    };

    if (isVictory) {
      window.GameState.addResources(cfg.winReward);
      resultSummary.reward = cfg.winReward;

      if (alertInfo.kind === "territory" && alertInfo.countryId) {
        var stWin = window.GameState.getCountryState(alertInfo.countryId);
        if (stWin) {
          stWin.unrestPct = Math.max(0, (stWin.unrestPct || 0) - 20);
          if (defPack && defPack.fromGarrison) {
            if (!stWin.garrison) stWin.garrison = { infantry: 0, tank: 0 };
            var retInf = survivors.infantry || 0;
            var retTank = survivors.tank || 0;
            stWin.garrison.infantry += retInf;
            stWin.garrison.tank += retTank;
            var extraReturn = Object.assign({}, survivors);
            extraReturn.infantry = 0;
            extraReturn.tank = 0;
            window.GameState.returnArmyFromBattle(extraReturn);
          } else {
            window.GameState.returnArmyFromBattle(survivors);
          }
        }
      } else {
        window.GameState.returnArmyFromBattle(survivors);
      }

      emitAlertChanged({ type: "defense_win", summary: resultSummary });
      return resultSummary;
    }

    window.GameState.returnArmyFromBattle(survivors);

    if (alertInfo.kind === "territory" && alertInfo.countryId) {
      var stLoss = (window.OccupationSystem && window.OccupationSystem.ensureCountryState)
        ? window.OccupationSystem.ensureCountryState(alertInfo.countryId)
        : window.GameState.getCountryState(alertInfo.countryId);
      if (stLoss) {
        stLoss.conquered = false;
        stLoss.lostCount = (stLoss.lostCount || 0) + 1;
        stLoss.unrestPct = 0;
        stLoss.schoolBuilt = false;
        stLoss.hospitalBuilt = false;
        stLoss.garrison = { infantry: 0, tank: 0 };
      }
      resultSummary.territoryLost = true;
    } else {
      var res = window.GameState.data.resources;
      var ratio = cfg.baseLossRatio;
      var lostRes = {
        money: Math.floor((res.money || 0) * ratio),
        steel: Math.floor((res.steel || 0) * ratio),
        oil: Math.floor((res.oil || 0) * ratio)
      };
      window.GameState.spendResources(lostRes);
      resultSummary.lostResources = lostRes;
    }

    emitAlertChanged({ type: "defense_loss", summary: resultSummary });
    return resultSummary;
  }

  // Vòng lặp thời gian (CHỈ chạy khi đang mở game; thoát game dừng hoàn toàn)
  function tick(dtGameSec) {
    if (!dtGameSec || dtGameSec <= 0) return;
    if (!window.GameState || !window.GameState.data) return;

    var mode = window.GameState.data.mode;
    if (mode === "battle") {
      updateBannerUI();
      return;
    }

    if (pendingAlert) {
      var speed = Math.max(1, window.GameState.data.speed || 1);
      var realStep = dtGameSec / speed;
      pendingAlert.countdown -= realStep;
      updateBannerUI();

      if (pendingAlert.countdown <= 0) {
        launchPendingDefense();
      }
      return;
    }

    var cfg = getCfg();
    var conquered = getConqueredCountries();
    if (conquered.length < cfg.minConquered) return;

    nextAttackTimer -= dtGameSec;
    if (nextAttackTimer <= 0) {
      var isBaseAttack = Math.random() < cfg.baseAttackChance;
      var chosenCountry = isBaseAttack
        ? null
        : conquered[Math.floor(Math.random() * conquered.length)];
      scheduleAlert(isBaseAttack ? "base" : "territory", chosenCountry);
    }
  }

  function reset() {
    var cfg = getCfg();
    pendingAlert = null;
    nextAttackTimer = randRange(cfg.minInterval, cfg.maxInterval);
    updateBannerUI();
  }

  return {
    tick: tick,
    reset: reset,
    getPendingAlert: function () { return pendingAlert; },
    getConqueredCount: function () { return getConqueredCountries().length; },
    launchPendingDefense: launchPendingDefense,
    resolveDefenseOutcome: resolveDefenseOutcome,
    onAlertChanged: onAlertChanged,
    updateBannerUI: updateBannerUI
  };
})();