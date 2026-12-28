// Điều phối toàn bộ luồng trận đánh thời gian thực (GĐ1 - GĐ5 + Âm thanh Web Audio):
// - Chế độ Tấn công (start): 4 loại chiến trường Bộ-Biển-Không, Siêu cường phòng thủ 3 lớp, chiến thuật AI riêng theo từng nước
// - Chế độ Phòng thủ (startDefense - GĐ5C): Địch phản công giành lại lãnh thổ hoặc đánh Quân khu; quân tại chỗ tự phòng thủ & điều khiển trực tiếp
// - Tích hợp Tên lửa ICBM trong trận (GĐ5B): đặt xe bệ phóng -> chọn tâm nổ (đếm ngược 8s, hồi 60s, trừ kho, Siêu cường có thể đánh chặn)
// - Khay tiếp viện cố định không nháy DOM, áp dụng cho đủ Lục quân, Không quân & Hải quân ở cả trận tấn công lẫn phòng thủ
// - Âm thanh phương tiện (xe / máy bay / tàu) khi điều quân, thả tiếp viện và âm báo Thắng / Thua
window.GameBattle = (function () {
  var phase = "idle"; // "idle" | "prep" | "fighting" | "ended"
  var battleMode = "attack"; // "attack" | "defense"
  var activeCountry = null;
  var activeTerrain = "land";
  var activeBattleParams = null;
  var activeDefenseAlert = null;
  var activeDefensePack = null;

  var deployedCounts = {};
  var reinforcedCounts = {};
  var elapsedSec = 0;
  var hudTimer = 0;
  var retreatConfirmAt = 0;

  var placingUnitType = null;
  var reinforceTrayOpen = false;
  var playerReinforceCooldown = 0;
  var noUnitWarningShown = false;

  var enemyReserve = {};
  var enemyReinforceTimer = 14;
  var enemyUrgentTriggered = false;

  var els = {};
  var domBound = false;
  var trayBuiltForKeys = "";

  var NAVAL_UNITS = ["landing_craft", "patrol_boat", "warship", "submarine", "destroyer"];

  function isNavalUnit(uid) {
    return NAVAL_UNITS.indexOf(uid) !== -1;
  }

  function getAllowedUnits() {
    var all = (window.GameConfig && window.GameConfig.BATTLE && window.GameConfig.BATTLE.ALLOWED_UNITS) || [
      "infantry", "commando", "engineer", "apc", "tank", "heavy_tank", "howitzer", "spg", "mlrs", "aa_gun",
      "uav", "helicopter", "fighter",
      "landing_craft", "patrol_boat", "warship", "submarine", "destroyer"
    ];
    if (activeTerrain === "land") {
      return all.filter(function (uid) { return !isNavalUnit(uid); });
    }
    return all.slice();
  }

  function getUnitShortName(uid) {
    var uCfg = window.GameConfig && window.GameConfig.UNITS && window.GameConfig.UNITS[uid];
    return (uCfg && (uCfg.shortName || uCfg.name)) || uid;
  }

  function getUnitFullName(uid) {
    var uCfg = window.GameConfig && window.GameConfig.UNITS && window.GameConfig.UNITS[uid];
    return (uCfg && uCfg.name) || uid;
  }

  function getZoneLabelForUnit(uid) {
    var dom = (window.BattleMap && window.BattleMap.getUnitDomain) ? window.BattleMap.getUnitDomain(uid) : "ground";
    if (dom === "sea") return "Vùng Biển (màu xanh dương)";
    if (dom === "air") return "Vùng Không (màu tím)";
    return battleMode === "defense" ? "Vùng Phòng Thủ Bộ (màu xanh lá)" : "Vùng Bộ (màu xanh lá)";
  }

  function playOrderAudioForUnits(unitList) {
    if (!window.GameAudio || !window.GameAudio.playUnitOrder || !unitList || unitList.length === 0) return;
    var dom = "ground";
    for (var i = 0; i < unitList.length; i++) {
      var u = unitList[i];
      if (u && u.isAir) {
        dom = "air";
        break;
      }
      if (u && u.isNaval) {
        dom = "sea";
        break;
      }
    }
    window.GameAudio.playUnitOrder(dom);
  }

  function getReinforceCfg() {
    var cfg = (window.GameConfig && window.GameConfig.BATTLE && window.GameConfig.BATTLE.REINFORCE) || {};
    return {
      playerCooldown: typeof cfg.PLAYER_COOLDOWN === "number" ? cfg.PLAYER_COOLDOWN : 5.0,
      enemyMinInterval: typeof cfg.ENEMY_MIN_INTERVAL === "number" ? cfg.ENEMY_MIN_INTERVAL : 10.0,
      enemyMaxInterval: typeof cfg.ENEMY_MAX_INTERVAL === "number" ? cfg.ENEMY_MAX_INTERVAL : 20.0,
      normalMinWave: cfg.ENEMY_NORMAL_MIN_WAVE || 1,
      normalMaxWave: cfg.ENEMY_NORMAL_MAX_WAVE || 2,
      lowHpThreshold: typeof cfg.ENEMY_LOW_HP_THRESHOLD === "number" ? cfg.ENEMY_LOW_HP_THRESHOLD : 0.5,
      lowHpMinWave: cfg.ENEMY_LOW_HP_MIN_WAVE || 2,
      lowHpMaxWave: cfg.ENEMY_LOW_HP_MAX_WAVE || 4
    };
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function randInt(min, max) {
    return Math.floor(min + Math.random() * (max - min + 1));
  }

  function getTotalEnemyReserveCount() {
    var total = 0;
    var keys = Object.keys(enemyReserve);
    for (var i = 0; i < keys.length; i++) {
      total += Math.max(0, Math.floor(enemyReserve[keys[i]] || 0));
    }
    return total;
  }

  function getEffectivePlayerCpLimit() {
    if (battleMode === "attack" && activeBattleParams && typeof activeBattleParams.playerCpLimit === "number") {
      return activeBattleParams.playerCpLimit;
    }
    return window.GameState ? window.GameState.getCommandPointLimit() : 30;
  }

  function getTotalWarehouseCount() {
    var total = 0;
    var allowed = getAllowedUnits();
    for (var i = 0; i < allowed.length; i++) {
      total += window.GameState.getAvailableArmyCount(allowed[i]);
    }
    return total;
  }

  function cacheDom() {
    els.hud = document.getElementById("battle-hud");
    els.phaseBadge = document.getElementById("battle-phase-badge");
    els.airBadge = document.getElementById("battle-air-badge");
    els.statusText = document.getElementById("battle-status-text");
    els.cpBadge = document.getElementById("battle-cp-badge");
    els.enemyReserveText = document.getElementById("battle-enemy-reserve");
    els.capHpFill = document.getElementById("battle-capital-hp-fill");
    els.capHpText = document.getElementById("battle-capital-hp-text");

    els.btnStart = document.getElementById("btn-battle-start");
    els.btnSelectAll = document.getElementById("btn-battle-sel-all");
    els.btnSelectInf = document.getElementById("btn-battle-sel-inf");
    els.btnSelectArmor = document.getElementById("btn-battle-sel-armor");
    els.btnSelectSupport = document.getElementById("btn-battle-sel-support");
    els.btnSelectAir = document.getElementById("btn-battle-sel-air");
    els.btnSelectNavy = document.getElementById("btn-battle-sel-navy");
    els.btnReinforceToggle = document.getElementById("btn-reinforce-toggle");
    els.reinforceTray = document.getElementById("battle-reinforce-tray");
    els.btnIcbm = document.getElementById("btn-battle-icbm");
    els.btnRetreat = document.getElementById("btn-battle-retreat");

    els.resultOverlay = document.getElementById("battle-result-overlay");
    els.resultTitle = document.getElementById("battle-result-title");
    els.resultBody = document.getElementById("battle-result-body");
    els.btnResultWorld = document.getElementById("btn-result-world");
    els.btnResultBase = document.getElementById("btn-result-base");
  }

  function findTrayUnitButton(target) {
    var node = target;
    while (node && node !== els.reinforceTray) {
      if (node.classList && node.classList.contains("tray-unit-btn")) {
        return node;
      }
      node = node.parentNode;
    }
    return null;
  }

  function bindDomOnce() {
    if (domBound) return;
    cacheDom();
    domBound = true;

    if (els.btnStart) {
      els.btnStart.addEventListener("click", function () {
        if (phase === "prep") beginFighting();
      });
    }

    if (els.btnSelectAll) {
      els.btnSelectAll.addEventListener("click", function () {
        cancelSpecialModes();
        var n = window.BattleUnits.selectByFilter("all");
        updateSelectionButtons("all");
        if (window.GameUI) window.GameUI.showToast("Đã chọn tất cả (" + n + " đơn vị)");
      });
    }

    if (els.btnSelectInf) {
      els.btnSelectInf.addEventListener("click", function () {
        cancelSpecialModes();
        var n = window.BattleUnits.selectByFilter("infantry_group");
        updateSelectionButtons("infantry_group");
        if (window.GameUI) {
          window.GameUI.showToast(n > 0 ? "Đã chọn Bộ binh / Đặc công / Công binh (" + n + ")" : "Không có bộ binh trên sân.");
        }
      });
    }

    if (els.btnSelectArmor) {
      els.btnSelectArmor.addEventListener("click", function () {
        cancelSpecialModes();
        var n = window.BattleUnits.selectByFilter("armor_group");
        updateSelectionButtons("armor_group");
        if (n > 0 && window.GameAudio && window.GameAudio.playVehicle) {
          window.GameAudio.playVehicle();
        }
        if (window.GameUI) {
          window.GameUI.showToast(n > 0 ? "Đã chọn Thiết giáp / Xe tăng (" + n + ")" : "Không có xe cơ giới trên sân.");
        }
      });
    }

    if (els.btnSelectSupport) {
      els.btnSelectSupport.addEventListener("click", function () {
        cancelSpecialModes();
        var n = window.BattleUnits.selectByFilter("support_group");
        updateSelectionButtons("support_group");
        if (window.GameUI) {
          window.GameUI.showToast(n > 0 ? "Đã chọn Pháo / MLRS / Phòng không (" + n + ")" : "Không có pháo / phòng không trên sân.");
        }
      });
    }

    if (els.btnSelectAir) {
      els.btnSelectAir.addEventListener("click", function () {
        cancelSpecialModes();
        var n = window.BattleUnits.selectByFilter("air_group");
        updateSelectionButtons("air_group");
        if (n > 0 && window.GameAudio && window.GameAudio.playAircraft) {
          window.GameAudio.playAircraft();
        }
        if (window.GameUI) {
          window.GameUI.showToast(n > 0 ? "Đã chọn Không quân (" + n + ")" : "Không có UAV / trực thăng / tiêm kích trên sân.");
        }
      });
    }

    if (els.btnSelectNavy) {
      els.btnSelectNavy.addEventListener("click", function () {
        cancelSpecialModes();
        var n = window.BattleUnits.selectByFilter("navy_group");
        updateSelectionButtons("navy_group");
        if (n > 0 && window.GameAudio && window.GameAudio.playShip) {
          window.GameAudio.playShip();
        }
        if (window.GameUI) {
          window.GameUI.showToast(n > 0 ? "Đã chọn Hải quân (" + n + " tàu)" : "Không có tàu Hải quân trên mặt biển.");
        }
      });
    }

    if (els.btnReinforceToggle) {
      els.btnReinforceToggle.addEventListener("click", function (e) {
        e.stopPropagation();
        if (phase !== "fighting") return;
        if (window.BattleICBM) {
          if (window.BattleICBM.isTargeting()) window.BattleICBM.setTargeting(false);
          if (window.BattleICBM.isPlacingVehicle()) window.BattleICBM.setPlacingVehicle(false);
        }
        if (placingUnitType) {
          reinforceTrayOpen = false;
          setPlacingMode(null);
          if (window.GameUI) window.GameUI.showToast("Đã hủy chọn đặt tiếp viện.");
          updateIcbmButtonUI();
          return;
        }
        reinforceTrayOpen = !reinforceTrayOpen;
        renderReinforceTray();
        updateIcbmButtonUI();
      });
    }

    if (els.reinforceTray) {
      els.reinforceTray.addEventListener("click", function (e) {
        e.stopPropagation();
        if (phase !== "fighting") return;
        var btn = findTrayUnitButton(e.target);
        if (!btn) return;
        var uid = btn.getAttribute("data-uid");
        if (uid) {
          toggleReinforcePlacement(uid);
        }
      });
    }

    if (els.btnIcbm) {
      els.btnIcbm.addEventListener("click", function (e) {
        e.stopPropagation();
        if ((phase !== "prep" && phase !== "fighting") || !window.BattleICBM) return;

        if (phase === "prep") {
          if (window.BattleICBM.isPlacingVehicle()) {
            window.BattleICBM.setPlacingVehicle(false);
            if (window.GameUI) window.GameUI.showToast("Đã hủy đặt xe bệ phóng ICBM.");
          } else {
            window.BattleICBM.setPlacingVehicle(true);
          }
          updateIcbmButtonUI();
          return;
        }

        if (window.BattleICBM.isPlacingVehicle()) {
          window.BattleICBM.setPlacingVehicle(false);
          if (window.BattleMap && window.BattleMap.setDeployZoneMode) {
            window.BattleMap.setDeployZoneMode("reinforce");
          }
          if (window.GameUI) window.GameUI.showToast("Đã hủy đặt xe bệ phóng ICBM.");
        } else if (window.BattleICBM.isTargeting()) {
          window.BattleICBM.setTargeting(false);
          if (window.GameUI) window.GameUI.showToast("Đã hủy ngắm bắn ICBM.");
        } else {
          reinforceTrayOpen = false;
          setPlacingMode(null);
          if (!window.BattleICBM.hasDeployedVehicle()) {
            if (window.BattleICBM.setPlacingVehicle(true) && window.BattleMap && window.BattleMap.setDeployZoneMode) {
              window.BattleMap.setDeployZoneMode("active_reinforce", "ground");
            }
          } else {
            window.BattleICBM.setTargeting(true);
          }
        }
        updateIcbmButtonUI();
      });
    }

    if (els.btnRetreat) {
      els.btnRetreat.addEventListener("click", function () {
        if (phase !== "prep" && phase !== "fighting") return;
        var now = Date.now();
        if (now - retreatConfirmAt < 3500) {
          retreatConfirmAt = 0;
          finishBattle("retreat");
        } else {
          retreatConfirmAt = now;
          if (window.GameUI) {
            var rMsg = battleMode === "defense"
              ? "Chạm Rút lui lần nữa để bỏ phòng thủ và rút quân còn sống về Quân khu."
              : "Chạm Rút lui lần nữa để rút toàn bộ quân còn sống về Quân khu.";
            window.GameUI.showToast(rMsg);
          }
        }
      });
    }

    if (els.btnResultWorld) {
      els.btnResultWorld.addEventListener("click", function () {
        leave();
        if (window.WorldMap && window.WorldMap.enter) window.WorldMap.enter();
      });
    }

    if (els.btnResultBase) {
      els.btnResultBase.addEventListener("click", function () {
        leave();
        if (window.GameBase && window.GameBase.enter) window.GameBase.enter();
      });
    }
  }

  function cancelSpecialModes() {
    reinforceTrayOpen = false;
    setPlacingMode(null);
    if (window.BattleICBM) {
      if (window.BattleICBM.isTargeting()) window.BattleICBM.setTargeting(false);
      if (window.BattleICBM.isPlacingVehicle()) window.BattleICBM.setPlacingVehicle(false);
      updateIcbmButtonUI();
    }
  }

  function updateSelectionButtons(activeKey) {
    if (els.btnSelectAll) els.btnSelectAll.classList.toggle("active", activeKey === "all");
    if (els.btnSelectInf) els.btnSelectInf.classList.toggle("active", activeKey === "infantry_group");
    if (els.btnSelectArmor) els.btnSelectArmor.classList.toggle("active", activeKey === "armor_group");
    if (els.btnSelectSupport) els.btnSelectSupport.classList.toggle("active", activeKey === "support_group");
    if (els.btnSelectAir) els.btnSelectAir.classList.toggle("active", activeKey === "air_group");
    if (els.btnSelectNavy) els.btnSelectNavy.classList.toggle("active", activeKey === "navy_group");
  }

  function setPlacingMode(unitType) {
    placingUnitType = unitType || null;
    if (phase === "fighting" && window.BattleMap && window.BattleMap.setDeployZoneMode) {
      var dom = placingUnitType && window.BattleMap.getUnitDomain
        ? window.BattleMap.getUnitDomain(placingUnitType)
        : null;
      window.BattleMap.setDeployZoneMode(placingUnitType ? "active_reinforce" : "reinforce", dom);
    }
    if (placingUnitType) {
      updateSelectionButtons("");
    }
    renderReinforceTray();
  }

  function updateIcbmButtonUI() {
    if (!els.btnIcbm) return;
    var show = (phase === "prep" || phase === "fighting") && Boolean(window.BattleICBM);
    els.btnIcbm.classList.toggle("hidden", !show);
    if (!show) return;

    var st = window.BattleICBM.getHudStatus();
    var text = "";
    var isActiveState = false;
    var isDisabled = false;

    if (st.placing) {
      text = "🚚 Đặt xe ICBM (Hủy)";
      isActiveState = true;
    } else if (phase === "prep") {
      text = st.hasVehicle
        ? ("🚚 Dời xe ICBM [Kho:" + st.stock + "]")
        : ("🚚 Đặt xe ICBM [Kho:" + st.stock + "]");
      isDisabled = st.stock <= 0;
    } else if (!st.hasVehicle) {
      text = "🚚 Đặt xe ICBM [Kho:" + st.stock + "]";
      isDisabled = st.stock <= 0 || st.remainingLimit <= 0;
    } else if (st.targeting) {
      text = "☢️ Chọn tâm nổ (Hủy)";
      isActiveState = true;
    } else if (st.cooldown > 0) {
      text = "☢️ ICBM (" + st.cooldown + "s)";
      isDisabled = true;
    } else {
      text = "☢️ Phóng ICBM [" + st.remainingLimit + "/" + st.maxPerBattle + " • Kho:" + st.stock + "]";
      isDisabled = !st.canLaunch;
    }

    var cls = "ctrl-btn icbm-btn";
    if (isActiveState) cls += " icbm-targeting";
    else if (isDisabled) cls += " disabled-btn";

    if (els.btnIcbm.textContent !== text) els.btnIcbm.textContent = text;
    if (els.btnIcbm.className !== cls) els.btnIcbm.className = cls;
  }

  function toggleReinforcePlacement(unitType) {
    if (phase !== "fighting") return;

    if (window.BattleICBM) {
      if (window.BattleICBM.isTargeting()) window.BattleICBM.setTargeting(false);
      if (window.BattleICBM.isPlacingVehicle()) window.BattleICBM.setPlacingVehicle(false);
      updateIcbmButtonUI();
    }

    if (placingUnitType === unitType) {
      reinforceTrayOpen = false;
      setPlacingMode(null);
      if (window.GameUI) window.GameUI.showToast("Đã hủy chọn đặt tiếp viện.");
      return;
    }

    var unitName = getUnitFullName(unitType);
    if ((activeTerrain === "land" && isNavalUnit(unitType)) ||
        (window.BattleMap && window.BattleMap.getDeployZoneForUnit && !window.BattleMap.getDeployZoneForUnit(unitType))) {
      if (window.GameUI) window.GameUI.showToast("Chiến trường nội lục không có vùng biển để thả " + unitName + "!");
      return;
    }

    var avail = window.GameState.getAvailableArmyCount(unitType);
    if (avail <= 0) {
      if (window.GameUI) window.GameUI.showToast("Kho Quân khu đã hết " + unitName + "!");
      return;
    }

    if (playerReinforceCooldown > 0.05) {
      if (window.GameUI) {
        window.GameUI.showToast("Đang chuẩn bị tiếp viện, chờ thêm " + Math.ceil(playerReinforceCooldown) + " giây.");
      }
      return;
    }

    var curCp = window.BattleUnits.getAliveCommandPoints("player");
    var maxCp = getEffectivePlayerCpLimit();
    var unitCp = window.GameState.getUnitCommandPoints(unitType);
    if (curCp + unitCp > maxCp) {
      if (window.GameUI) {
        window.GameUI.showToast("Không đủ Điểm chỉ huy (" + curCp + "/" + maxCp + " ĐCH — " + unitName + " cần " + unitCp + " ĐCH).");
      }
      return;
    }

    reinforceTrayOpen = false;
    setPlacingMode(unitType);
    if (window.GameUI) {
      window.GameUI.showToast("Chạm vào " + getZoneLabelForUnit(unitType) + " (đang sáng lên) để thả " + unitName + "!");
    }
  }

  function buildReinforceTrayDomIfNeeded(availableUnits) {
    if (!els.reinforceTray) return;
    var keyStr = availableUnits.join(",");
    if (trayBuiltForKeys === keyStr) return;
    trayBuiltForKeys = keyStr;

    els.reinforceTray.innerHTML = "";
    if (availableUnits.length === 0) {
      var emptyMsg = document.createElement("span");
      emptyMsg.style.fontSize = "12px";
      emptyMsg.style.color = "#94a3b8";
      emptyMsg.textContent = "Kho Quân khu hiện không còn đơn vị dự bị phù hợp địa hình.";
      els.reinforceTray.appendChild(emptyMsg);
      return;
    }

    for (var i = 0; i < availableUnits.length; i++) {
      var uid = availableUnits[i];
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ctrl-btn reinforce-btn tray-unit-btn";
      btn.setAttribute("data-uid", uid);
      els.reinforceTray.appendChild(btn);
    }
  }

  function renderReinforceTray() {
    if (!els.reinforceTray) return;
    var show = phase === "fighting" && reinforceTrayOpen;
    els.reinforceTray.classList.toggle("hidden", !show);

    var curCp = window.BattleUnits ? window.BattleUnits.getAliveCommandPoints("player") : 0;
    var maxCp = getEffectivePlayerCpLimit();
    var cd = Math.ceil(playerReinforceCooldown);
    var totalKho = getTotalWarehouseCount();

    if (els.btnReinforceToggle) {
      els.btnReinforceToggle.classList.toggle("hidden", phase !== "fighting");
      els.btnReinforceToggle.classList.toggle("placing", Boolean(placingUnitType) || reinforceTrayOpen);
      var toggleText = placingUnitType
        ? ("Đặt " + getUnitShortName(placingUnitType) + " (Hủy)")
        : (cd > 0 ? ("+Tiếp viện (" + cd + "s)") : ("+Tiếp viện [" + totalKho + "]"));
      if (els.btnReinforceToggle.textContent !== toggleText) {
        els.btnReinforceToggle.textContent = toggleText;
      }
    }

    if (!show) return;

    var allowed = getAllowedUnits();
    var availableList = [];
    for (var i = 0; i < allowed.length; i++) {
      var uid = allowed[i];
      if (window.GameState.getAvailableArmyCount(uid) > 0) {
        availableList.push(uid);
      }
    }

    buildReinforceTrayDomIfNeeded(availableList);

    var btns = els.reinforceTray.querySelectorAll(".tray-unit-btn");
    for (var b = 0; b < btns.length; b++) {
      var btn = btns[b];
      var bUid = btn.getAttribute("data-uid");
      var avail = window.GameState.getAvailableArmyCount(bUid);
      var cpCost = window.GameState.getUnitCommandPoints(bUid);
      var canUse = cd <= 0 && (curCp + cpCost <= maxCp);
      var isPlacing = placingUnitType === bUid;
      var nextCls = "ctrl-btn reinforce-btn tray-unit-btn" + (isPlacing ? " placing" : "") + (!canUse ? " disabled-btn" : "");
      var prefix = isNavalUnit(bUid) ? "⚓" : ((bUid === "uav" || bUid === "helicopter" || bUid === "fighter") ? "✈" : "+");
      var nextText = prefix + getUnitShortName(bUid) + " [" + avail + "]";

      if (btn.className !== nextCls) btn.className = nextCls;
      if (btn.textContent !== nextText) btn.textContent = nextText;
    }
  }

  function tryPlacePlayerReinforcement(groundPoint) {
    if (!placingUnitType || phase !== "fighting") return false;
    var unitType = placingUnitType;
    var unitName = getUnitFullName(unitType);

    if (!groundPoint) {
      if (window.GameUI) {
        window.GameUI.showToast("Không xác định được điểm chạm — hãy chạm vào " + getZoneLabelForUnit(unitType) + "!");
      }
      return true;
    }

    if (!window.BattleMap.isInsideDeployZone(groundPoint.x, groundPoint.z, unitType)) {
      if (window.GameUI) {
        window.GameUI.showToast("Ngoài vùng hợp lệ! Hãy chạm vào " + getZoneLabelForUnit(unitType) + " (đang sáng lên) để đặt " + unitName + ".");
      }
      return true;
    }

    if (playerReinforceCooldown > 0.05) {
      if (window.GameUI) {
        window.GameUI.showToast("Đang hồi tiếp viện, chờ thêm " + Math.ceil(playerReinforceCooldown) + " giây.");
      }
      return true;
    }

    var curCp = window.BattleUnits.getAliveCommandPoints("player");
    var maxCp = getEffectivePlayerCpLimit();
    var unitCp = window.GameState.getUnitCommandPoints(unitType);
    if (curCp + unitCp > maxCp) {
      if (window.GameUI) {
        window.GameUI.showToast("Không đủ Điểm chỉ huy (" + curCp + "/" + maxCp + " ĐCH — " + unitName + " cần " + unitCp + " ĐCH)!");
      }
      setPlacingMode(null);
      return true;
    }

    if (!window.GameState.consumeSingleUnitForBattle(unitType)) {
      if (window.GameUI) window.GameUI.showToast("Kho Quân khu đã hết " + unitName + "!");
      setPlacingMode(null);
      return true;
    }

    var clamped = window.BattleMap.clampToDeployZone(groundPoint.x, groundPoint.z, 2.2, unitType);
    var spawned = window.BattleUnits.spawn({
      type: unitType,
      team: "player",
      x: clamped.x,
      z: clamped.z,
      rotY: Math.PI / 2,
      isReinforcement: true
    });

    if (spawned) {
      reinforcedCounts[unitType] = (reinforcedCounts[unitType] || 0) + 1;
      playerReinforceCooldown = getReinforceCfg().playerCooldown;
      noUnitWarningShown = false;

      if (window.GameAudio && window.GameAudio.playUnitOrder) {
        var dom = (window.BattleMap && window.BattleMap.getUnitDomain)
          ? window.BattleMap.getUnitDomain(unitType)
          : "ground";
        window.GameAudio.playUnitOrder(dom);
      }
      if (window.BattleFX) {
        window.BattleFX.spawnOrderMarker({ x: clamped.x, z: clamped.z }, false);
      }
      if (window.GameUI) {
        window.GameUI.showToast("Đã thả tiếp viện " + unitName + "!");
      }
    }

    setPlacingMode(null);
    updateBattleHud();
    return true;
  }

  function spawnPlayerFormation(armySelection) {
    var zones = window.BattleMap.getDeployZones();
    var gz = zones.ground;
    var sz = zones.sea;
    var az = zones.air || zones.ground;

    var frontTypes = ["heavy_tank", "tank", "apc"];
    var midTypes = ["commando", "infantry", "engineer"];
    var backTypes = ["aa_gun", "howitzer", "spg", "mlrs"];
    var airTypes = ["fighter", "helicopter", "uav"];
    var navalTypes = ["destroyer", "warship", "submarine", "patrol_boat", "landing_craft"];

    function collectList(types) {
      var list = [];
      for (var i = 0; i < types.length; i++) {
        var uid = types[i];
        var cnt = Math.max(0, Math.floor((armySelection && armySelection[uid]) || 0));
        for (var k = 0; k < cnt; k++) list.push(uid);
      }
      return list;
    }

    function placeInZone(unitList, zoneRect, startX, colStepX, perCol, spacingZ, pad) {
      if (!zoneRect || unitList.length === 0) return;
      var midZ = (zoneRect.minZ + zoneRect.maxZ) * 0.5;
      for (var i = 0; i < unitList.length; i++) {
        var col = Math.floor(i / perCol);
        var row = i % perCol;
        var inCol = Math.min(perCol, unitList.length - col * perCol);
        var x = startX - col * colStepX;
        var z = midZ + (row - (inCol - 1) * 0.5) * spacingZ;
        var pos = window.BattleMap.clampToDeployZone(x, z, pad, unitList[i]);
        window.BattleUnits.spawn({
          type: unitList[i],
          team: "player",
          x: pos.x,
          z: pos.z,
          rotY: Math.PI / 2
        });
      }
    }

    placeInZone(collectList(frontTypes), gz, gz.maxX - 3.2, 5.0, 5, 5.6, 2.2);
    placeInZone(collectList(midTypes), gz, gz.maxX - 9.8, 3.8, 7, 4.2, 1.8);
    placeInZone(collectList(backTypes), gz, gz.minX + 3.6, -4.6, 5, 5.8, 2.2);
    placeInZone(collectList(airTypes), az, az.maxX - 4.0, 5.5, 3, 5.0, 2.0);

    if (sz && activeTerrain !== "land") {
      placeInZone(collectList(navalTypes), sz, sz.maxX - 4.0, 6.2, 3, 6.4, 2.6);
    }
  }

  function spawnEnemyLinesFromForce(force, layout) {
    var frontEnemy = ["infantry", "commando", "engineer"];
    var midEnemy = ["apc", "tank", "heavy_tank"];
    var backEnemy = ["aa_gun", "howitzer", "spg", "mlrs"];
    var airEnemy = ["uav", "helicopter", "fighter"];
    var navalEnemy = ["patrol_boat", "warship", "submarine", "destroyer", "landing_craft"];

    function spawnEnemyLine(typeList, baseX, colStepX, spacingZ, pad, ignoreObstacles) {
      var unitsToSpawn = [];
      for (var i = 0; i < typeList.length; i++) {
        var uid = typeList[i];
        var cnt = Math.max(0, Math.floor(force[uid] || 0));
        for (var k = 0; k < cnt; k++) unitsToSpawn.push(uid);
      }
      var perCol = 5;
      for (var u = 0; u < unitsToSpawn.length; u++) {
        var col = Math.floor(u / perCol);
        var row = u % perCol;
        var inCol = Math.min(perCol, unitsToSpawn.length - col * perCol);
        var ex = baseX + col * colStepX;
        var ez = layout.enemyLineCenterZ + (row - (inCol - 1) * 0.5) * spacingZ;
        var safe = ignoreObstacles
          ? window.BattleMap.clampToMap(ex, ez, pad)
          : window.BattleMap.resolveObstaclePush(ex, ez, pad);
        window.BattleUnits.spawn({
          type: unitsToSpawn[u],
          team: "enemy",
          x: safe.x,
          z: safe.z,
          rotY: -Math.PI / 2
        });
      }
    }

    spawnEnemyLine(frontEnemy, layout.enemyFrontX, 4.8, 5.8, 1.8, false);
    spawnEnemyLine(midEnemy, layout.enemyMidX, 4.6, 5.8, 2.4, false);
    spawnEnemyLine(backEnemy, layout.enemyBackX, 4.4, 6.0, 2.4, false);
    spawnEnemyLine(airEnemy, 32, 6.2, 9.6, 2.4, true);

    if (activeTerrain !== "land" && layout.navalEnemySpots && layout.navalEnemySpots.length > 0) {
      var shipsToSpawn = [];
      for (var n = 0; n < navalEnemy.length; n++) {
        var nid = navalEnemy[n];
        var nCnt = Math.max(0, Math.floor(force[nid] || 0));
        for (var k = 0; k < nCnt; k++) shipsToSpawn.push(nid);
      }
      for (var s = 0; s < shipsToSpawn.length; s++) {
        var spot = layout.navalEnemySpots[s % layout.navalEnemySpots.length];
        var jx = Math.floor(s / layout.navalEnemySpots.length) * 5.2;
        var pos = window.BattleMap.resolveNavalMove(spot.x + jx, spot.z, 2.8, spot.x, spot.z);
        window.BattleUnits.spawn({
          type: shipsToSpawn[s],
          team: "enemy",
          x: pos.x,
          z: pos.z,
          rotY: -Math.PI / 2
        });
      }
    }
  }

  function spawnEnemyForces(country, battleParams) {
    var layout = window.BattleMap.getLayoutPositions();
    var force = (battleParams && battleParams.enemyForce) || country.enemyForce || { infantry: 4, tank: 1, bunker: 2, at_gun: 1, mine: 4, base: 1 };

    window.BattleUnits.spawn({
      type: "capital",
      team: "enemy",
      x: layout.capitalPos.x,
      z: layout.capitalPos.z,
      rotY: -Math.PI / 2,
      maxHp: (battleParams && battleParams.capitalHp) || country.capitalHp || 1100
    });

    var baseCount = Math.min(layout.enemyBases.length, Math.max(0, typeof force.base === "number" ? force.base : 1));
    for (var eb = 0; eb < baseCount; eb++) {
      var ebp = layout.enemyBases[eb];
      window.BattleUnits.spawn({
        type: "enemy_base",
        team: "enemy",
        x: ebp.x,
        z: ebp.z,
        rotY: -Math.PI / 2,
        maxHp: (battleParams && battleParams.enemyBaseHp) || undefined,
        label: baseCount > 1 ? ("Căn cứ địch " + (eb + 1)) : "Căn cứ địch"
      });
    }

    var bunkerCount = Math.min(layout.bunkers.length, Math.max(0, force.bunker || 2));
    for (var b = 0; b < bunkerCount; b++) {
      var bp = layout.bunkers[b];
      window.BattleUnits.spawn({
        type: "bunker",
        team: "enemy",
        x: bp.x,
        z: bp.z,
        rotY: -Math.PI / 2,
        maxHp: (battleParams && battleParams.bunkerHp) || undefined
      });
    }

    var atCount = Math.min(layout.atGuns.length, Math.max(0, force.at_gun || 0));
    for (var a = 0; a < atCount; a++) {
      var ap = layout.atGuns[a];
      window.BattleUnits.spawn({
        type: "at_gun",
        team: "enemy",
        x: ap.x,
        z: ap.z,
        rotY: -Math.PI / 2,
        maxHp: (battleParams && battleParams.atGunHp) || undefined
      });
    }

    var mineCount = Math.min(layout.mines.length, Math.max(0, force.mine || 0));
    for (var m = 0; m < mineCount; m++) {
      var mp = layout.mines[m];
      window.BattleUnits.spawn({
        type: "mine",
        team: "enemy",
        x: mp.x,
        z: mp.z
      });
    }

    spawnEnemyLinesFromForce(force, layout);
  }

  function spawnEnemyReinforcementWave(isUrgentWave) {
    var totalLeft = getTotalEnemyReserveCount();
    if (totalLeft <= 0) return;

    var layout = window.BattleMap.getLayoutPositions();
    var spawnPoints = battleMode === "defense"
      ? (layout.defenseEnemySpawns || [{ x: 48, z: 0 }])
      : window.BattleUnits.getAliveEnemySpawnPoints();
    if (spawnPoints.length === 0) return;

    var rCfg = getReinforceCfg();
    var lowHp = Boolean(isUrgentWave);
    if (battleMode === "attack") {
      var cap = window.BattleUnits.getCapital();
      var capRatio = cap && cap.maxHp > 0 ? (cap.hp / cap.maxHp) : 1;
      lowHp = lowHp || capRatio < rCfg.lowHpThreshold;
    }

    var minW = lowHp ? rCfg.lowHpMinWave : rCfg.normalMinWave;
    var maxW = lowHp ? rCfg.lowHpMaxWave : rCfg.normalMaxWave;
    if (battleMode === "attack") {
      var baseStatus = window.BattleUnits.getEnemyBaseStatus();
      if (baseStatus.total > 0 && baseStatus.alive === 0) {
        maxW = Math.max(1, maxW - 1);
        minW = Math.min(minW, maxW);
      }
    }

    var waveCount = Math.min(totalLeft, randInt(minW, maxW));
    var spawnedNames = [];

    for (var i = 0; i < waveCount; i++) {
      var availableTypes = [];
      var keys = Object.keys(enemyReserve);
      for (var k = 0; k < keys.length; k++) {
        var kt = keys[k];
        if ((enemyReserve[kt] || 0) <= 0) continue;
        if (activeTerrain === "land" && isNavalUnit(kt)) continue;
        availableTypes.push(kt);
      }
      if (availableTypes.length === 0) break;

      var unitType = availableTypes[Math.floor(Math.random() * availableTypes.length)];
      enemyReserve[unitType] = Math.max(0, (enemyReserve[unitType] || 0) - 1);

      var safePos;
      if (isNavalUnit(unitType) && layout.navalEnemySpots && layout.navalEnemySpots.length > 0) {
        var nSpot = layout.navalEnemySpots[i % layout.navalEnemySpots.length];
        safePos = window.BattleMap.resolveNavalMove(nSpot.x + (Math.random() - 0.5) * 4.0, nSpot.z, 2.8, nSpot.x, nSpot.z);
      } else {
        var sp = spawnPoints[i % spawnPoints.length];
        var jitterX = (Math.random() - 0.5) * 3.0;
        var jitterZ = (Math.random() - 0.5) * 4.2;
        var isAirRein = window.BattleUnits.isAirType && window.BattleUnits.isAirType(unitType);
        safePos = isAirRein
          ? window.BattleMap.clampToMap(sp.x + jitterX, sp.z + jitterZ, 2.2)
          : window.BattleMap.resolveObstaclePush(sp.x + jitterX, sp.z + jitterZ, 2.2);
      }

      var unit = window.BattleUnits.spawn({
        type: unitType,
        team: "enemy",
        x: safePos.x,
        z: safePos.z,
        rotY: -Math.PI / 2,
        isReinforcement: true
      });
      if (unit) {
        spawnedNames.push(getUnitShortName(unitType));
        if (window.BattleFX) {
          window.BattleFX.spawnOrderMarker({ x: safePos.x, z: safePos.z }, true);
        }
      }
    }

    if (spawnedNames.length > 0 && window.GameUI) {
      var prefix = battleMode === "defense"
        ? "🚨 Viện binh phản công địch tràn tới: "
        : (lowHp ? "⚠️ Thủ đô địch báo động! Địch tung tiếp viện: " : "⚠️ Địch tung quân tiếp viện: ");
      window.GameUI.showToast(prefix + spawnedNames.join(", ") + "!");
    }
  }

  // ===================== 1. BẮT ĐẦU TRẬN TẤN CÔNG (QUỐC GIA) =====================
  function start(countryCfg, armySelection) {
    bindDomOnce();
    if (window.UpgradeFX && window.UpgradeFX.clearAll) {
      window.UpgradeFX.clearAll();
    }

    battleMode = "attack";
    activeDefenseAlert = null;
    activeDefensePack = null;
    activeCountry = countryCfg;
    activeTerrain = (countryCfg && countryCfg.terrain) || "land";
    activeBattleParams = (window.OccupationSystem && window.OccupationSystem.getEffectiveBattleParams)
      ? window.OccupationSystem.getEffectiveBattleParams(countryCfg)
      : null;

    var allAllowed = (window.GameConfig && window.GameConfig.BATTLE && window.GameConfig.BATTLE.ALLOWED_UNITS) || [];
    deployedCounts = {};
    reinforcedCounts = {};
    for (var i = 0; i < allAllowed.length; i++) {
      var uid = allAllowed[i];
      var qty = Math.max(0, Math.floor((armySelection && armySelection[uid]) || 0));
      if (activeTerrain === "land" && isNavalUnit(uid)) qty = 0;
      deployedCounts[uid] = qty;
      reinforcedCounts[uid] = 0;
    }

    elapsedSec = 0;
    hudTimer = 0;
    retreatConfirmAt = 0;
    phase = "prep";

    placingUnitType = null;
    reinforceTrayOpen = false;
    trayBuiltForKeys = "";
    playerReinforceCooldown = 0;
    noUnitWarningShown = false;

    var resCfg = (activeBattleParams && activeBattleParams.enemyReserve) || (countryCfg && countryCfg.enemyReserve) || { infantry: 4, tank: 1 };
    enemyReserve = {};
    var rKeys = Object.keys(resCfg);
    for (var rk = 0; rk < rKeys.length; rk++) {
      var rKey = rKeys[rk];
      if (activeTerrain === "land" && isNavalUnit(rKey)) continue;
      var rCnt = Math.max(0, Math.floor(resCfg[rKey] || 0));
      if (rCnt > 0) enemyReserve[rKey] = rCnt;
    }

    var rCfg = getReinforceCfg();
    enemyReinforceTimer = randRange(rCfg.enemyMinInterval, rCfg.enemyMaxInterval);
    enemyUrgentTriggered = false;

    window.GameState.data.mode = "battle";
    window.GameState.data.paused = false;
    if (window.CounterAttackSystem && window.CounterAttackSystem.updateBannerUI) {
      window.CounterAttackSystem.updateBannerUI();
    }

    window.Engine3D.clearWorldGroup();
    window.Engine3D.configureView({
      topDown: false,
      background: activeTerrain === "land" ? 0x4e5c39 : 0x164a6c,
      groundHalf: 130,
      maxPanRadius: 62,
      baseSpanX: 138,
      baseSpanY: 84,
      zoom: 0.72,
      maxZoom: 2.2,
      target: { x: -4, z: 0 }
    });

    var world = window.Engine3D.getWorldGroup();
    window.BattleMap.build(world, activeTerrain, {
      mode: "attack",
      layeredDefense: Boolean(countryCfg && countryCfg.layeredDefense)
    });
    window.BattleMap.setDeployZoneMode("prep");
    window.BattleFX.init(world);
    window.BattleUnits.init(world);
    window.BattleUnits.setBattleContext({
      mode: "attack",
      aiStyle: (countryCfg && countryCfg.aiStyle) || "balanced"
    });
    if (window.BattleICBM && window.BattleICBM.init) {
      window.BattleICBM.init(world, countryCfg, { isDefense: false });
    }

    window.BattleUnits.setOnUnitDestroyed(function (u) {
      if (u && u.type === "enemy_base" && window.GameUI) {
        var left = window.BattleUnits.getAliveEnemyBases().length;
        var msg = left > 0
          ? "💥 Đã phá hủy " + u.label + "! Cắt đứt 1 hướng tiếp viện của địch."
          : "💥 Đã phá hủy toàn bộ Căn cứ địch! Địch chỉ còn gọi quân từ Thủ đô.";
        window.GameUI.showToast(msg);
      }
    });

    spawnPlayerFormation(deployedCounts);
    spawnEnemyForces(countryCfg, activeBattleParams);

    window.BattleUnits.selectByFilter("all");
    updateSelectionButtons("all");

    if (els.hud) els.hud.classList.remove("hidden");
    if (els.btnStart) els.btnStart.classList.remove("hidden");
    if (els.btnSelectNavy) els.btnSelectNavy.classList.toggle("hidden", activeTerrain === "land");
    if (els.resultOverlay) els.resultOverlay.classList.add("hidden");

    renderReinforceTray();
    updateIcbmButtonUI();
    updateBattleHud();

    window.Engine3D.setClickHandler(onBattleTap);
    if (window.GameUI) {
      window.GameUI.hidePanel();
      window.GameUI.updateModeUI();
      var startHint = (countryCfg && countryCfg.layeredDefense)
        ? "⚠️ Siêu cường " + countryCfg.name + " phòng thủ 3 lớp & có radar đánh chặn ICBM! Xếp quân rồi bấm Bắt đầu."
        : (activeTerrain === "land"
          ? "Chiến trường nội lục: xếp quân ở Vùng Bộ & Vùng Không rồi bấm Bắt đầu!"
          : "Chiến trường Bộ-Biển-Không: xếp quân đúng Vùng Bộ / Biển / Không rồi bấm Bắt đầu!");
      window.GameUI.showToast(startHint);
    }
  }

  // ===================== 2. BẮT ĐẦU TRẬN PHÒNG THỦ (ĐỊCH PHẢN CÔNG - GĐ5C) =====================
  function startDefense(alertInfo, defPack) {
    bindDomOnce();
    if (window.UpgradeFX && window.UpgradeFX.clearAll) {
      window.UpgradeFX.clearAll();
    }

    battleMode = "defense";
    activeDefenseAlert = alertInfo;
    activeDefensePack = defPack || { army: {}, fromGarrison: false, hasLocalMilitia: true };
    activeCountry = (alertInfo && alertInfo.countryCfg) || null;
    activeTerrain = (alertInfo && alertInfo.terrain) || "land";
    activeBattleParams = null;

    var allAllowed = (window.GameConfig && window.GameConfig.BATTLE && window.GameConfig.BATTLE.ALLOWED_UNITS) || [];
    deployedCounts = {};
    reinforcedCounts = {};
    for (var i = 0; i < allAllowed.length; i++) {
      var uid = allAllowed[i];
      var qty = Math.max(0, Math.floor((activeDefensePack.army && activeDefensePack.army[uid]) || 0));
      if (activeTerrain === "land" && isNavalUnit(uid)) qty = 0;
      deployedCounts[uid] = qty;
      reinforcedCounts[uid] = 0;
    }

    elapsedSec = 0;
    hudTimer = 0;
    retreatConfirmAt = 0;
    phase = "prep";

    placingUnitType = null;
    reinforceTrayOpen = false;
    trayBuiltForKeys = "";
    playerReinforceCooldown = 0;
    noUnitWarningShown = false;

    var resCfg = (alertInfo && alertInfo.enemyReserve) || { infantry: 3, tank: 1 };
    enemyReserve = {};
    var rKeys = Object.keys(resCfg);
    for (var rk = 0; rk < rKeys.length; rk++) {
      var rKey = rKeys[rk];
      if (activeTerrain === "land" && isNavalUnit(rKey)) continue;
      var rCnt = Math.max(0, Math.floor(resCfg[rKey] || 0));
      if (rCnt > 0) enemyReserve[rKey] = rCnt;
    }

    var rCfg = getReinforceCfg();
    enemyReinforceTimer = randRange(rCfg.enemyMinInterval, rCfg.enemyMaxInterval);
    enemyUrgentTriggered = false;

    window.GameState.data.mode = "battle";
    window.GameState.data.paused = false;
    if (window.CounterAttackSystem && window.CounterAttackSystem.updateBannerUI) {
      window.CounterAttackSystem.updateBannerUI();
    }

    window.Engine3D.clearWorldGroup();
    window.Engine3D.configureView({
      topDown: false,
      background: activeTerrain === "land" ? 0x4e5c39 : 0x164a6c,
      groundHalf: 130,
      maxPanRadius: 62,
      baseSpanX: 138,
      baseSpanY: 84,
      zoom: 0.72,
      maxZoom: 2.2,
      target: { x: -8, z: 0 }
    });

    var world = window.Engine3D.getWorldGroup();
    window.BattleMap.build(world, activeTerrain, {
      mode: "defense",
      defenseKind: alertInfo.kind
    });
    window.BattleMap.setDeployZoneMode("prep");
    window.BattleFX.init(world);
    window.BattleUnits.init(world);
    window.BattleUnits.setBattleContext({
      mode: "defense",
      aiStyle: (alertInfo && alertInfo.aiStyle) || "blitz",
      defenseKind: alertInfo.kind
    });
    if (window.BattleICBM && window.BattleICBM.init) {
      window.BattleICBM.init(world, activeCountry, { isDefense: true });
    }
    window.BattleUnits.setOnUnitDestroyed(null);

    var layout = window.BattleMap.getLayoutPositions();
    var hqHp = alertInfo.kind === "base" ? 2200 : 1650;
    window.BattleUnits.spawn({
      type: "player_hq",
      team: "player",
      x: layout.playerHqPos.x,
      z: layout.playerHqPos.z,
      rotY: Math.PI / 2,
      maxHp: hqHp,
      defenseKind: alertInfo.kind,
      label: alertInfo.kind === "base" ? "Sở chỉ huy Quân khu" : ("Sở chỉ huy tại " + alertInfo.targetName)
    });

    if (layout.playerBunkers) {
      for (var b = 0; b < layout.playerBunkers.length; b++) {
        var bp = layout.playerBunkers[b];
        window.BattleUnits.spawn({
          type: "bunker",
          team: "player",
          x: bp.x,
          z: bp.z,
          rotY: Math.PI / 2,
          maxHp: 420,
          label: "Lô cốt phòng thủ"
        });
      }
    }

    spawnPlayerFormation(deployedCounts);
    if (activeDefensePack.hasLocalMilitia) {
      for (var m = 0; m < 2; m++) {
        window.BattleUnits.spawn({
          type: "infantry",
          team: "player",
          x: layout.playerHqPos.x + 8.5,
          z: layout.playerHqPos.z + (m === 0 ? -4.5 : 4.5),
          rotY: Math.PI / 2,
          isDisembarked: true,
          label: "Dân quân tại chỗ"
        });
      }
    }

    spawnEnemyLinesFromForce(alertInfo.enemyForce || { infantry: 4, tank: 2 }, layout);

    window.BattleUnits.selectByFilter("all");
    updateSelectionButtons("all");

    if (els.hud) els.hud.classList.remove("hidden");
    if (els.btnStart) els.btnStart.classList.remove("hidden");
    if (els.btnSelectNavy) els.btnSelectNavy.classList.toggle("hidden", activeTerrain === "land");
    if (els.resultOverlay) els.resultOverlay.classList.add("hidden");

    renderReinforceTray();
    updateIcbmButtonUI();
    updateBattleHud();

    window.Engine3D.setClickHandler(onBattleTap);
    if (window.GameUI) {
      window.GameUI.hidePanel();
      window.GameUI.updateModeUI();
      window.GameUI.showToast("🚨 Phòng thủ " + alertInfo.targetName + "! Chỉnh vị trí quân đồn trú rồi bấm Bắt đầu (điều khiển trực tiếp & gọi +Tiếp viện).");
    }
  }

  function beginFighting() {
    phase = "fighting";
    if (window.GameAudio && window.GameAudio.playVehicle) {
      window.GameAudio.unlock();
      window.GameAudio.playVehicle();
    }
    if (window.BattleICBM && window.BattleICBM.isPlacingVehicle && window.BattleICBM.isPlacingVehicle()) {
      window.BattleICBM.setPlacingVehicle(false);
    }
    if (window.BattleMap && window.BattleMap.setDeployZoneMode) {
      window.BattleMap.setDeployZoneMode("reinforce");
    }
    if (els.btnStart) els.btnStart.classList.add("hidden");
    renderReinforceTray();
    updateIcbmButtonUI();
    updateBattleHud();
    if (window.GameUI) {
      var msg = battleMode === "defense"
        ? "🛡️ Giữ vững Sở chỉ huy và tiêu diệt toàn bộ quân địch phản công!"
        : "⚔️ Xuất kích! Phá hủy Thủ đô địch để giành chiến thắng.";
      window.GameUI.showToast(msg);
    }
  }

  function findTappedUnit(hits) {
    for (var i = 0; i < hits.length; i++) {
      var obj = hits[i].object;
      if (obj && obj.userData && obj.userData.battleUnitId) {
        var u = window.BattleUnits.getById(obj.userData.battleUnitId);
        if (u && u.alive && !u.isMine) return u;
      }
    }
    return null;
  }

  function onBattleTap(hits, groundPoint) {
    if (phase !== "prep" && phase !== "fighting") return;

    if (window.BattleICBM && window.BattleICBM.isPlacingVehicle && window.BattleICBM.isPlacingVehicle()) {
      if (groundPoint && window.BattleICBM.placeVehicleAt(groundPoint.x, groundPoint.z)) {
        if (phase === "fighting") {
          if (window.BattleMap && window.BattleMap.setDeployZoneMode) {
            window.BattleMap.setDeployZoneMode("reinforce");
          }
          var chk = window.BattleICBM.checkCanLaunch();
          if (chk && chk.ok) {
            window.BattleICBM.setTargeting(true);
          }
        }
        updateIcbmButtonUI();
        updateBattleHud();
      }
      return;
    }

    if (phase === "fighting" && window.BattleICBM && window.BattleICBM.isTargeting()) {
      if (groundPoint) {
        window.BattleICBM.launchAt(groundPoint.x, groundPoint.z);
        updateIcbmButtonUI();
        updateBattleHud();
      }
      return;
    }

    if (phase === "fighting" && placingUnitType) {
      tryPlacePlayerReinforcement(groundPoint);
      return;
    }

    var tappedUnit = findTappedUnit(hits);

    if (tappedUnit && tappedUnit.team === "player" && !tappedUnit.isBuilding) {
      window.BattleUnits.clearSelection();
      window.BattleUnits.setSelected(tappedUnit, true);
      updateSelectionButtons("");
      playOrderAudioForUnits([tappedUnit]);
      if (window.GameUI) {
        window.GameUI.showToast("Đã chọn " + tappedUnit.label + " (Máu: " + Math.ceil(tappedUnit.hp) + "/" + tappedUnit.maxHp + ")");
      }
      return;
    }

    if (phase === "prep") {
      if (!groundPoint) return;
      var selPrep = window.BattleUnits.getSelectedPlayerUnits();
      if (selPrep.length === 0) return;

      var firstType = selPrep[0].type;
      if (!window.BattleMap.isInsideDeployZone(groundPoint.x, groundPoint.z, firstType)) {
        if (window.GameUI) {
          window.GameUI.showToast("Hãy đặt " + selPrep[0].label + " trong đúng " + getZoneLabelForUnit(firstType) + "!");
        }
        return;
      }

      if (selPrep.length === 1) {
        window.BattleUnits.repositionUnit(selPrep[0], groundPoint.x, groundPoint.z);
      } else {
        var cols = Math.ceil(Math.sqrt(selPrep.length));
        for (var i = 0; i < selPrep.length; i++) {
          var r = Math.floor(i / cols);
          var c = i % cols;
          var ox = (c - (cols - 1) * 0.5) * 3.8;
          var oz = (r - (Math.ceil(selPrep.length / cols) - 1) * 0.5) * 3.8;
          window.BattleUnits.repositionUnit(selPrep[i], groundPoint.x + ox, groundPoint.z + oz);
        }
      }
      playOrderAudioForUnits(selPrep);
      window.BattleFX.spawnOrderMarker(groundPoint, false);
      return;
    }

    if (tappedUnit && tappedUnit.team === "enemy") {
      var selected = window.BattleUnits.getSelectedPlayerUnits();
      if (selected.length === 0) {
        window.BattleUnits.selectByFilter("all");
        updateSelectionButtons("all");
        selected = window.BattleUnits.getSelectedPlayerUnits();
      }
      if (selected.length > 0) {
        var accepted = window.BattleUnits.commandAttack(selected, tappedUnit);
        if (accepted > 0) {
          playOrderAudioForUnits(selected);
          window.BattleFX.spawnOrderMarker({ x: tappedUnit.x, z: tappedUnit.z }, true);
        } else if (tappedUnit.isAir && window.GameUI) {
          window.GameUI.showToast("Đơn vị đang chọn không bắn được máy bay — hãy chọn Phòng không / Không quân / Chiến hạm!");
        }
      }
      return;
    }

    if (groundPoint) {
      var selMove = window.BattleUnits.getSelectedPlayerUnits();
      if (selMove.length === 0) {
        window.BattleUnits.selectByFilter("all");
        updateSelectionButtons("all");
        selMove = window.BattleUnits.getSelectedPlayerUnits();
      }
      if (selMove.length > 0) {
        window.BattleUnits.commandMove(selMove, groundPoint.x, groundPoint.z);
        playOrderAudioForUnits(selMove);
        window.BattleFX.spawnOrderMarker(groundPoint, false);
      }
    }
  }

  function updateBattleHud() {
    if (phase === "idle") return;
    var pAlive = window.BattleUnits.getAliveMobileByTeam("player").length;
    var eAlive = window.BattleUnits.getAliveByTeam("enemy").length;

    if (els.phaseBadge) {
      if (phase === "prep") {
        els.phaseBadge.textContent = battleMode === "defense" ? "XẾP PHÒNG THỦ" : "CHUẨN BỊ";
        els.phaseBadge.classList.add("prep");
      } else {
        els.phaseBadge.textContent = battleMode === "defense" ? "PHÒNG THỦ" : "GIAO CHIẾN";
        els.phaseBadge.classList.remove("prep");
      }
    }

    if (els.airBadge && window.BattleUnits && window.BattleUnits.getAirSuperiorityStatus) {
      var airInfo = window.BattleUnits.getAirSuperiorityStatus();
      var airText = "Bầu trời: Trống";
      var airCls = "air-badge none";
      if (airInfo.owner === "player") {
        airText = "Bầu trời: TA (+20% đất/biển)";
        airCls = "air-badge player";
      } else if (airInfo.owner === "enemy") {
        airText = "Bầu trời: ĐỊCH (+20% đất/biển)";
        airCls = "air-badge enemy";
      } else if (airInfo.owner === "contested") {
        airText = "Bầu trời: Tranh chấp";
        airCls = "air-badge contested";
      }
      if (els.airBadge.textContent !== airText) els.airBadge.textContent = airText;
      if (els.airBadge.className !== airCls) els.airBadge.className = airCls;
    }

    if (els.statusText) {
      var statusStr = "Ta: " + pAlive + " đơn vị • Địch: " + eAlive;
      if (els.statusText.textContent !== statusStr) els.statusText.textContent = statusStr;
    }

    if (els.cpBadge) {
      var curCp = window.BattleUnits.getAliveCommandPoints("player");
      var maxCp = getEffectivePlayerCpLimit();
      var cpStr = "ĐCH: " + curCp + "/" + maxCp;
      if (els.cpBadge.textContent !== cpStr) els.cpBadge.textContent = cpStr;
    }

    var resLeft = getTotalEnemyReserveCount();
    if (els.enemyReserveText) {
      var resStr;
      if (battleMode === "defense") {
        resStr = "Viện binh địch còn: " + resLeft + " đơn vị";
      } else {
        var baseStatus = window.BattleUnits.getEnemyBaseStatus();
        resStr = "Dự bị địch: " + resLeft + " đơn vị (CC: " + baseStatus.alive + "/" + baseStatus.total + ")";
      }
      if (els.enemyReserveText.textContent !== resStr) els.enemyReserveText.textContent = resStr;
    }

    if (battleMode === "defense") {
      var hq = window.BattleUnits.getPlayerHQ();
      var hqHp = hq ? Math.max(0, Math.ceil(hq.hp)) : 0;
      var hqMax = hq ? Math.max(1, hq.maxHp) : 1800;
      var hqRatio = Math.max(0, Math.min(100, (hqHp / hqMax) * 100));
      if (els.capHpFill) {
        els.capHpFill.style.width = hqRatio.toFixed(1) + "%";
        els.capHpFill.style.background = "linear-gradient(90deg, #16a34a, #4ade80)";
      }
      if (els.capHpText) {
        var hqStr = "Sở chỉ huy ta: " + hqHp + " / " + hqMax;
        if (els.capHpText.textContent !== hqStr) els.capHpText.textContent = hqStr;
        els.capHpText.style.color = "#86efac";
      }
    } else {
      var cap = window.BattleUnits.getCapital();
      var capHp = cap ? Math.max(0, Math.ceil(cap.hp)) : 0;
      var capMax = cap ? Math.max(1, cap.maxHp) : 1100;
      var ratio = Math.max(0, Math.min(100, (capHp / capMax) * 100));
      if (els.capHpFill) {
        els.capHpFill.style.width = ratio.toFixed(1) + "%";
        els.capHpFill.style.background = "linear-gradient(90deg, #ef4444, #f97316)";
      }
      if (els.capHpText) {
        var capStr = "Thủ đô địch: " + capHp + " / " + capMax;
        if (els.capHpText.textContent !== capStr) els.capHpText.textContent = capStr;
        els.capHpText.style.color = "#fecaca";
      }
    }

    renderReinforceTray();
    updateIcbmButtonUI();
  }

  function finishBattle(outcome) {
    if (phase === "ended" || phase === "idle") return;
    phase = "ended";
    placingUnitType = null;
    reinforceTrayOpen = false;
    if (els.reinforceTray) els.reinforceTray.classList.add("hidden");
    if (window.BattleICBM) {
      if (window.BattleICBM.setTargeting) window.BattleICBM.setTargeting(false);
      if (window.BattleICBM.setPlacingVehicle) window.BattleICBM.setPlacingVehicle(false);
    }

    if (window.GameAudio && window.GameAudio.playResult) {
      window.GameAudio.playResult(outcome === "victory");
    }

    var survivors = window.BattleUnits.getPlayerSurvivorCounts();
    var allowed = getAllowedUnits();
    var totalDeployed = 0;
    var totalReinforced = 0;
    var totalSurvived = 0;
    var lossDetails = [];

    for (var i = 0; i < allowed.length; i++) {
      var uid = allowed[i];
      var dep = deployedCounts[uid] || 0;
      var rein = reinforcedCounts[uid] || 0;
      var sent = dep + rein;
      var surv = survivors[uid] || 0;
      var lost = Math.max(0, sent - surv);
      totalDeployed += dep;
      totalReinforced += rein;
      totalSurvived += surv;
      if (lost > 0) {
        lossDetails.push(getUnitFullName(uid) + " ×" + lost);
      }
    }

    var title = "KẾT THÚC";
    var titleColor = "#fde68a";
    var rewardHtml = "";
    var targetLabel = "";

    if (battleMode === "defense" && activeDefenseAlert) {
      targetLabel = activeDefenseAlert.targetName;
      var defRes = (window.CounterAttackSystem && window.CounterAttackSystem.resolveDefenseOutcome)
        ? window.CounterAttackSystem.resolveDefenseOutcome(activeDefenseAlert, outcome, survivors, activeDefensePack)
        : null;

      if (outcome === "victory") {
        title = "PHÒNG THỦ THÀNH CÔNG!";
        titleColor = "#4ade80";
        var rw = defRes && defRes.reward ? defRes.reward : null;
        if (rw) {
          rewardHtml = "<p style='color:#4ade80;margin:8px 0;'><b>Đẩy lui phản công! Thưởng:</b> +" + rw.money + " Tiền, +" + rw.steel + " Thép, +" + rw.oil + " Dầu, +" + rw.manpower + " Lính</p>";
        } else {
          rewardHtml = "<p style='color:#4ade80;margin:8px 0;'>Đã bảo vệ vững chắc " + targetLabel + "!</p>";
        }
      } else if (activeDefenseAlert.kind === "base") {
        title = outcome === "retreat" ? "ĐÃ RÚT LUI KHỎI PHÒNG TUYẾN" : "QUÂN KHU BỊ ĐỘT KÍCH";
        titleColor = "#f87171";
        var lr = defRes && defRes.lostResources ? defRes.lostResources : { money: 0, steel: 0, oil: 0 };
        rewardHtml = "<p style='color:#fca5a5;margin:8px 0;'>Địch cướp mất một phần tài nguyên (-" + lr.money + " Tiền, -" + lr.steel + " Thép, -" + lr.oil + " Dầu). <b>Toàn bộ công trình Quân khu được giữ nguyên an toàn!</b></p>";
      } else {
        title = outcome === "retreat" ? "ĐÃ RÚT KHỎI LÃNH THỔ" : "MẤT LÃNH THỔ";
        titleColor = "#f87171";
        rewardHtml = "<p style='color:#fca5a5;margin:8px 0;'>Địch đã giành lại <b>" + targetLabel + "</b>. Khi tái chiếm sẽ gặp phòng thủ mạnh hơn theo luật GĐ2.</p>";
      }
    } else {
      targetLabel = activeCountry ? activeCountry.name : "";
      window.GameState.returnArmyFromBattle(survivors);

      if (outcome === "victory") {
        title = "CHIẾN THẮNG!";
        titleColor = "#4ade80";
        if (activeCountry && activeCountry.reward) {
          window.GameState.addResources(activeCountry.reward);
          var r = activeCountry.reward;
          var parts = [];
          if (r.money) parts.push("+" + r.money + " Tiền");
          if (r.steel) parts.push("+" + r.steel + " Thép");
          if (r.oil) parts.push("+" + r.oil + " Dầu");
          if (r.manpower) parts.push("+" + r.manpower + " Lính");
          rewardHtml = "<p style='color:#4ade80;margin:8px 0;'><b>Chiến lợi phẩm:</b> " + parts.join(", ") + "</p>";
        }
        if (activeCountry) {
          if (window.OccupationSystem && window.OccupationSystem.onCountryConquered) {
            window.OccupationSystem.onCountryConquered(activeCountry.id);
          } else {
            window.GameState.recordBattleResult(activeCountry.id, true);
          }
        }
      } else if (outcome === "defeat") {
        title = "THẤT BẠI";
        titleColor = "#f87171";
        rewardHtml = "<p style='color:#fca5a5;margin:8px 0;'>Toàn bộ lực lượng trên sân đã hy sinh và không còn quân tiếp viện.</p>";
      } else {
        title = "ĐÃ RÚT LUI";
        titleColor = "#fde047";
        rewardHtml = "<p style='color:#fde68a;margin:8px 0;'>Toàn bộ quân còn sống đã rút về Quân khu an toàn (không nhận thưởng).</p>";
      }
    }

    var summaryHtml = "";
    summaryHtml += "<p style='margin-bottom:6px;'>" + (battleMode === "defense" ? "Mặt trận phòng thủ: " : "Mục tiêu: ") + "<b>" + targetLabel + "</b></p>";
    summaryHtml += rewardHtml;
    summaryHtml += "<div style='background:rgba(15,23,42,0.65);border:1px solid rgba(255,255,255,0.12);border-radius:8px;padding:9px;margin-top:8px;font-size:13px;text-align:left;'>";
    summaryHtml += "<p>Quân tham chiến ban đầu: <b>" + totalDeployed + " đơn vị</b></p>";
    if (totalReinforced > 0) {
      summaryHtml += "<p style='color:#7dd3fc;'>Tiếp viện trong trận: <b>+" + totalReinforced + " đơn vị</b></p>";
    }
    summaryHtml += "<p style='color:#80ed99;'>Còn sống trở về: <b>" + totalSurvived + " đơn vị</b></p>";
    summaryHtml += "<p style='color:#fca5a5;'>Tổn thất: <b>" + (lossDetails.length > 0 ? lossDetails.join(", ") : "Không có") + "</b></p>";
    summaryHtml += "</div>";

    if (els.resultTitle) {
      els.resultTitle.textContent = title;
      els.resultTitle.style.color = titleColor;
    }
    if (els.resultBody) {
      els.resultBody.innerHTML = summaryHtml;
    }
    if (els.hud) els.hud.classList.add("hidden");
    if (els.resultOverlay) els.resultOverlay.classList.remove("hidden");

    if (window.GameUI) window.GameUI.update();
  }

  function update(dtRealSec) {
    if (phase === "idle" || phase === "ended") return;
    var data = window.GameState.data;
    if (data.mode !== "battle") return;

    var dt = data.paused ? 0 : dtRealSec * (data.speed || 1);
    elapsedSec += dt;

    window.BattleMap.update(elapsedSec);
    window.BattleFX.update(dt);
    if (window.BattleICBM && window.BattleICBM.update) {
      window.BattleICBM.update(dt);
    }

    if (phase === "prep") {
      window.BattleUnits.updateVisualsOnly(dt, elapsedSec);
    } else if (phase === "fighting") {
      if (playerReinforceCooldown > 0 && dt > 0) {
        playerReinforceCooldown = Math.max(0, playerReinforceCooldown - dt);
      }

      window.BattleUnits.updateCombat(dt, elapsedSec);

      if (battleMode === "defense") {
        var hq = window.BattleUnits.getPlayerHQ();
        if (!hq || !hq.alive) {
          updateBattleHud();
          finishBattle("defeat");
          return;
        }

        if (dt > 0 && getTotalEnemyReserveCount() > 0) {
          var rCfgDef = getReinforceCfg();
          enemyReinforceTimer -= dt;
          if (enemyReinforceTimer <= 0) {
            spawnEnemyReinforcementWave(false);
            enemyReinforceTimer = randRange(rCfgDef.enemyMinInterval, rCfgDef.enemyMaxInterval);
          }
        }

        var enemyLeft = window.BattleUnits.getAliveByTeam("enemy").length;
        if (enemyLeft === 0 && getTotalEnemyReserveCount() === 0) {
          updateBattleHud();
          finishBattle("victory");
          return;
        }
      } else {
        var cap = window.BattleUnits.getCapital();
        if (!cap || !cap.alive) {
          updateBattleHud();
          finishBattle("victory");
          return;
        }

        if (dt > 0 && getTotalEnemyReserveCount() > 0) {
          var rCfg = getReinforceCfg();
          var capRatio = cap.maxHp > 0 ? (cap.hp / cap.maxHp) : 1;

          if (!enemyUrgentTriggered && capRatio < rCfg.lowHpThreshold) {
            enemyUrgentTriggered = true;
            spawnEnemyReinforcementWave(true);
            enemyReinforceTimer = randRange(rCfg.enemyMinInterval, rCfg.enemyMaxInterval);
          } else {
            enemyReinforceTimer -= dt;
            if (enemyReinforceTimer <= 0) {
              spawnEnemyReinforcementWave(false);
              enemyReinforceTimer = randRange(rCfg.enemyMinInterval, rCfg.enemyMaxInterval);
            }
          }
        }

        var pAliveList = window.BattleUnits.getAliveMobileByTeam("player");
        if (pAliveList.length === 0) {
          var canReinforceMore = window.GameState.hasDeployableReinforcements(
            getAllowedUnits(),
            getEffectivePlayerCpLimit()
          );
          if (!canReinforceMore) {
            updateBattleHud();
            finishBattle("defeat");
            return;
          }
          if (!noUnitWarningShown && window.GameUI) {
            noUnitWarningShown = true;
            window.GameUI.showToast("Sân đã hết quân! Hãy bấm +Tiếp viện để thả thêm quân từ kho.");
          }
        } else {
          noUnitWarningShown = false;
        }
      }
    }

    hudTimer += dtRealSec;
    if (hudTimer >= 0.12) {
      hudTimer = 0;
      updateBattleHud();
    }
  }

  function leave() {
    phase = "idle";
    battleMode = "attack";
    activeCountry = null;
    activeTerrain = "land";
    activeBattleParams = null;
    activeDefenseAlert = null;
    activeDefensePack = null;
    placingUnitType = null;
    reinforceTrayOpen = false;
    trayBuiltForKeys = "";
    enemyReserve = {};
    if (window.BattleFX) window.BattleFX.clear();
    if (window.BattleICBM) window.BattleICBM.clear();
    if (window.BattleUnits) window.BattleUnits.clear();
    if (els.hud) els.hud.classList.add("hidden");
    if (els.reinforceTray) els.reinforceTray.classList.add("hidden");
    if (els.resultOverlay) els.resultOverlay.classList.add("hidden");
    if (window.CounterAttackSystem && window.CounterAttackSystem.updateBannerUI) {
      window.CounterAttackSystem.updateBannerUI();
    }
  }

  return {
    start: start,
    startDefense: startDefense,
    update: update,
    leave: leave,
    isActive: function () { return phase === "prep" || phase === "fighting"; }
  };
})();