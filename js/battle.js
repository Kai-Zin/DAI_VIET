// Điều phối trận đánh thời gian thực (v1.0.1 - Cả Tấn công & Phòng thủ):
// - Thanh trạng thái sát mép trên 1 dòng: % máu Thủ đô/Sở chỉ huy, ĐCH, Dự bị địch, Tạm dừng, Rút lui
// - Đáy màn hình gọn 3 nút: Bộ / Biển / Không (ẩn Biển nếu nội lục) + nút ICBM ở góc
// - Mỗi binh chủng có biểu tượng SVG riêng biệt, tên đầy đủ chữ nhỏ bên dưới, không viết tắt
// - Đặt quân xong tự đánh, vẫn cho chạm ra lệnh xen ngang khi muốn
window.GameBattle = (function () {
  var phase = "idle"; // "idle" | "prep" | "fighting" | "ended"
  var battleMode = "attack"; // "attack" | "defense"
  var activeCountry = null;
  var activeTerrain = "land";
  var activeBattleParams = null;
  var activeDefenseAlert = null;
  var activeDefensePack = null;
  var isTestModeBattle = false;

  var deployedCounts = {};
  var reinforcedCounts = {};
  var elapsedSec = 0;
  var hudTimer = 0;
  var retreatConfirmAt = 0;

  var activeCategory = null; // "ground" | "sea" | "air" | null
  var placingUnitType = null;
  var playerReinforceCooldown = 0;
  var noUnitWarningShown = false;

  var enemyReserve = {};
  var enemyReinforceTimer = 14;
  var enemyUrgentTriggered = false;

  var els = {};
  var domBound = false;
  var trayBuiltKey = "";

  var DOMAIN_UNITS = {
    ground: ["infantry", "commando", "tank", "spg", "aa_gun"],
    sea: ["landing_craft", "destroyer", "submarine", "aircraft_carrier"],
    air: ["uav", "helicopter", "fighter"]
  };

  var NAVAL_UNITS = DOMAIN_UNITS.sea;

  // Biểu tượng SVG vẽ tay riêng biệt cho từng binh chủng (nhìn là nhận ra ngay)
  var UNIT_SVG = {
    infantry: '<svg viewBox="0 0 32 32"><circle cx="16" cy="8" r="3.5" fill="currentColor"/><path d="M11 26v-7l-2-4 3-3h8l3 3-2 4v7h-3v-6h-4v6z" fill="currentColor"/><path d="M21 12l7-4 1 1.8-7 4z" fill="#fde047"/></svg>',
    commando: '<svg viewBox="0 0 32 32"><path d="M10 9c1-3 11-3 12 0l-1 2H11z" fill="#4ade80"/><circle cx="16" cy="11" r="2.8" fill="currentColor"/><path d="M10 26l2-11h8l2 11h-3l-1-6h-4l-1 6z" fill="currentColor"/><path d="M6 17l7-2M26 14l-6 2" stroke="#facc15" stroke-width="2" stroke-linecap="round"/></svg>',
    engineer: '<svg viewBox="0 0 32 32"><path d="M11 10a5 5 0 0110 0z" fill="#facc15"/><circle cx="16" cy="12" r="2.6" fill="currentColor"/><path d="M11 26v-9h10v9h-3v-5h-4v5z" fill="currentColor"/><path d="M22 14l5-5M25 7l2 2-5 5" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round"/></svg>',
    apc: '<svg viewBox="0 0 32 32"><path d="M5 19l3-6h15l4 4v4H5z" fill="currentColor"/><rect x="13" y="10" width="6" height="3" fill="#94a3b8"/><path d="M19 11.5h7" stroke="#fde047" stroke-width="2"/><circle cx="9" cy="22" r="2.6" fill="#0f172a" stroke="currentColor" stroke-width="1.5"/><circle cx="16" cy="22" r="2.6" fill="#0f172a" stroke="currentColor" stroke-width="1.5"/><circle cx="23" cy="22" r="2.6" fill="#0f172a" stroke="currentColor" stroke-width="1.5"/></svg>',
    tank: '<svg viewBox="0 0 32 32"><rect x="6" y="18" width="20" height="6" rx="3" fill="#475569" stroke="currentColor" stroke-width="1.5"/><path d="M8 18l2-4h11l3 4z" fill="currentColor"/><rect x="11" y="10" width="9" height="4" rx="1" fill="currentColor"/><path d="M20 12h9" stroke="#fde047" stroke-width="2.4" stroke-linecap="round"/></svg>',
    heavy_tank: '<svg viewBox="0 0 32 32"><rect x="4" y="18" width="24" height="7" rx="3.2" fill="#334155" stroke="currentColor" stroke-width="1.8"/><path d="M6 18l3-5h14l3 5z" fill="currentColor"/><rect x="10" y="9" width="11" height="5" rx="1.2" fill="currentColor"/><path d="M21 11.5h9" stroke="#fb923c" stroke-width="3" stroke-linecap="round"/></svg>',
    howitzer: '<svg viewBox="0 0 32 32"><circle cx="14" cy="22" r="4" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M6 24h8M12 18l14-9" stroke="#fde047" stroke-width="3" stroke-linecap="round"/><rect x="10" y="16" width="6" height="4" fill="currentColor"/></svg>',
    spg: '<svg viewBox="0 0 32 32"><rect x="5" y="19" width="20" height="6" rx="2.5" fill="#475569" stroke="currentColor" stroke-width="1.5"/><rect x="8" y="13" width="11" height="6" fill="currentColor"/><path d="M16 14l12-7" stroke="#fb923c" stroke-width="2.8" stroke-linecap="round"/></svg>',
    mlrs: '<svg viewBox="0 0 32 32"><rect x="5" y="19" width="22" height="5" rx="1.5" fill="currentColor"/><rect x="21" y="14" width="6" height="5" fill="#94a3b8"/><path d="M7 18l10-9 3 3-10 9z" fill="#f97316"/><circle cx="10" cy="25" r="2.2" fill="#0f172a" stroke="currentColor" stroke-width="1.4"/><circle cx="16" cy="25" r="2.2" fill="#0f172a" stroke="currentColor" stroke-width="1.4"/><circle cx="23" cy="25" r="2.2" fill="#0f172a" stroke="currentColor" stroke-width="1.4"/></svg>',
    aa_gun: '<svg viewBox="0 0 32 32"><rect x="6" y="19" width="20" height="5" rx="2" fill="currentColor"/><rect x="11" y="14" width="10" height="5" fill="#94a3b8"/><path d="M15 14l8-8M18 15l8-8" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round"/><circle cx="10" cy="25" r="2" fill="currentColor"/><circle cx="22" cy="25" r="2" fill="currentColor"/></svg>',
    uav: '<svg viewBox="0 0 32 32"><path d="M16 6l2 8 10 3v2l-10-1-1 6 3 2v1.5l-4-1-4 1V26l3-2-1-6-10 1v-2l10-3z" fill="currentColor"/><circle cx="16" cy="11" r="1.6" fill="#38bdf8"/></svg>',
    helicopter: '<svg viewBox="0 0 32 32"><path d="M6 10h20" stroke="#fde047" stroke-width="2.2" stroke-linecap="round"/><path d="M16 10v4" stroke="currentColor" stroke-width="2"/><path d="M11 14h10c3 0 5 2 5 4s-2 3-5 3H12l-6-2v-3l5 1z" fill="currentColor"/><path d="M4 15v5" stroke="currentColor" stroke-width="2"/><path d="M11 24h12" stroke="#94a3b8" stroke-width="1.8"/></svg>',
    fighter: '<svg viewBox="0 0 32 32"><path d="M16 4l2.5 8 9.5 7v2.5l-9.5-2.5-1 6 3.5 2.5V29l-5-1.5-5 1.5v-1.5l3.5-2.5-1-6L4 21.5V19l9.5-7z" fill="currentColor"/><path d="M16 4l1.5 5h-3z" fill="#38bdf8"/></svg>',
    landing_craft: '<svg viewBox="0 0 32 32"><path d="M4 18h20l4 5H6z" fill="currentColor"/><rect x="8" y="13" width="11" height="5" fill="#94a3b8"/><path d="M24 18l4-5" stroke="#fde047" stroke-width="2.2" stroke-linecap="round"/><path d="M3 25c4-1.5 8 1.5 13 0s9 1.5 13 0" stroke="#38bdf8" stroke-width="1.6" fill="none"/></svg>',
    patrol_boat: '<svg viewBox="0 0 32 32"><path d="M4 19h22l3-3H18l-2-4H9v4H4z" fill="currentColor"/><path d="M21 15l5-2" stroke="#fde047" stroke-width="1.8"/><path d="M3 23c4-1.5 8 1.5 13 0s9 1.5 13 0" stroke="#38bdf8" stroke-width="1.6" fill="none"/></svg>',
    warship: '<svg viewBox="0 0 32 32"><path d="M3 20l3 4h20l3-4H3z" fill="currentColor"/><path d="M8 20v-6h5v-3h4v3h5v6z" fill="#94a3b8"/><path d="M15 8v3M22 16h6" stroke="#fde047" stroke-width="1.8"/><path d="M3 26c4-1.2 8 1.2 13 0s9 1.2 13 0" stroke="#38bdf8" stroke-width="1.6" fill="none"/></svg>',
    submarine: '<svg viewBox="0 0 32 32"><ellipse cx="16" cy="20" rx="12" ry="4" fill="currentColor"/><rect x="13" y="12" width="5" height="5" rx="1" fill="#94a3b8"/><path d="M15.5 9v3" stroke="#fde047" stroke-width="1.8"/><path d="M3 26c4-1.2 8 1.2 13 0s9 1.2 13 0" stroke="#38bdf8" stroke-width="1.6" fill="none"/></svg>',
    destroyer: '<svg viewBox="0 0 32 32"><path d="M2 20l3 4h22l3-4H2z" fill="currentColor"/><path d="M7 20v-7h4v-4h3v4h4v-3h3v3h4v7z" fill="#94a3b8"/><path d="M12.5 6v3M24 15l5-2M6 16l-4-2" stroke="#fb923c" stroke-width="1.8"/><path d="M2 26c4-1.2 9 1.2 14 0s10 1.2 14 0" stroke="#38bdf8" stroke-width="1.6" fill="none"/></svg>',
    aircraft_carrier: '<svg viewBox="0 0 32 32"><path d="M2 19h28l-3 5H5z" fill="currentColor"/><rect x="4" y="16" width="24" height="3" fill="#94a3b8"/><rect x="20" y="10" width="4" height="6" fill="currentColor"/><path d="M22 7v3M6 17.5h12" stroke="#fde047" stroke-width="1.6"/><path d="M2 26c4-1.2 9 1.2 14 0s10 1.2 14 0" stroke="#38bdf8" stroke-width="1.6" fill="none"/></svg>'
  };

  function isNavalUnit(uid) {
    return NAVAL_UNITS.indexOf(uid) !== -1;
  }

  function getAllowedUnits() {
    var all = (window.GameConfig && window.GameConfig.BATTLE && window.GameConfig.BATTLE.ALLOWED_UNITS) || [];
    if (activeTerrain === "land") {
      return all.filter(function (uid) { return !isNavalUnit(uid); });
    }
    return all.slice();
  }

  function getUnitFullName(uid) {
    var uCfg = window.GameConfig && window.GameConfig.UNITS && window.GameConfig.UNITS[uid];
    return (uCfg && uCfg.name) || uid;
  }

  function getZoneLabelForUnit(uid) {
    var dom = (window.BattleMap && window.BattleMap.getUnitDomain) ? window.BattleMap.getUnitDomain(uid) : "ground";
    if (dom === "sea") return "Vùng Biển";
    if (dom === "air") return "Vùng Không";
    return battleMode === "defense" ? "Vùng Phòng Thủ Bộ" : "Vùng Bộ";
  }

  function playOrderAudioForUnits(unitList) {
    if (!window.GameAudio || !window.GameAudio.playUnitOrder || !unitList || unitList.length === 0) return;
    var dom = "ground";
    for (var i = 0; i < unitList.length; i++) {
      var u = unitList[i];
      if (u && u.isAir) { dom = "air"; break; }
      if (u && u.isNaval) { dom = "sea"; break; }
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

  function randRange(min, max) { return min + Math.random() * (max - min); }
  function randInt(min, max) { return Math.floor(min + Math.random() * (max - min + 1)); }

  function getTotalEnemyReserveCount() {
    var total = 0;
    var keys = Object.keys(enemyReserve);
    for (var i = 0; i < keys.length; i++) {
      total += Math.max(0, Math.floor(enemyReserve[keys[i]] || 0));
    }
    return total;
  }

  function getEffectivePlayerCpLimit() {
    if (isTestModeBattle) return 9999;
    if (battleMode === "attack" && activeBattleParams && typeof activeBattleParams.playerCpLimit === "number") {
      return activeBattleParams.playerCpLimit;
    }
    return window.GameState ? window.GameState.getCommandPointLimit() : 30;
  }

  function cacheDom() {
    els.hud = document.getElementById("battle-hud");
    els.capHpText = document.getElementById("battle-capital-hp-text");
    els.cpBadge = document.getElementById("battle-cp-badge");
    els.enemyReserveText = document.getElementById("battle-enemy-reserve");
    els.btnBattlePause = document.getElementById("btn-battle-pause");
    els.btnRetreat = document.getElementById("btn-battle-retreat");

    els.btnStart = document.getElementById("btn-battle-start");
    els.bottomBar = document.querySelector("#battle-hud .battle-bottom-bar");
    els.btnCatGround = document.getElementById("btn-cat-ground");
    els.btnCatSea = document.getElementById("btn-cat-sea");
    els.btnCatAir = document.getElementById("btn-cat-air");
    els.reinforceTray = document.getElementById("battle-reinforce-tray");
    els.btnIcbm = document.getElementById("btn-battle-icbm");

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

  function toggleCategory(cat) {
    if (phase !== "fighting") return;
    if (cat === "sea" && activeTerrain === "land") return;

    if (window.BattleICBM) {
      if (window.BattleICBM.isTargeting()) window.BattleICBM.setTargeting(false);
      if (window.BattleICBM.isPlacingVehicle()) window.BattleICBM.setPlacingVehicle(false);
    }

    if (activeCategory === cat) {
      activeCategory = null;
      setPlacingMode(null);
    } else {
      activeCategory = cat;
      if (placingUnitType) setPlacingMode(null);
    }
    renderCategoryControls();
    updateIcbmButtonUI();
  }

  function bindDomOnce() {
    if (domBound) return;
    cacheDom();
    domBound = true;

    if (els.btnStart) {
      var handleStartTap = function (e) {
        if (e) {
          e.stopPropagation();
          if (e.cancelable) e.preventDefault();
        }
        if (phase === "prep") beginFighting();
      };
      els.btnStart.addEventListener("pointerup", handleStartTap);
      els.btnStart.addEventListener("click", handleStartTap);
    }

    if (els.btnBattlePause) {
      els.btnBattlePause.addEventListener("click", function (e) {
        e.stopPropagation();
        if (phase !== "prep" && phase !== "fighting") return;
        var data = window.GameState.data;
        data.paused = !data.paused;
        updatePauseBtnUI();
        if (window.GameUI) {
          window.GameUI.showToast(data.paused ? "Đã tạm dừng" : "Tiếp tục");
        }
      });
    }

    if (els.btnCatGround) {
      els.btnCatGround.addEventListener("click", function (e) {
        e.stopPropagation();
        toggleCategory("ground");
      });
    }
    if (els.btnCatSea) {
      els.btnCatSea.addEventListener("click", function (e) {
        e.stopPropagation();
        toggleCategory("sea");
      });
    }
    if (els.btnCatAir) {
      els.btnCatAir.addEventListener("click", function (e) {
        e.stopPropagation();
        toggleCategory("air");
      });
    }

    if (els.reinforceTray) {
      els.reinforceTray.addEventListener("click", function (e) {
        e.stopPropagation();
        if (phase !== "fighting") return;
        var btn = findTrayUnitButton(e.target);
        if (!btn) return;
        var cmdDom = btn.getAttribute("data-cmd-domain");
        if (cmdDom && window.BattleUnits && window.BattleUnits.selectByDomain) {
          var nSel = window.BattleUnits.selectByDomain(cmdDom);
          activeCategory = null;
          setPlacingMode(null);
          renderCategoryControls();
          if (window.GameUI) {
            var cLbl = cmdDom === "sea" ? "Hải quân" : (cmdDom === "air" ? "Không quân" : "Lục quân");
            window.GameUI.showToast(nSel > 0 ? ("🎯 Đã chọn " + nSel + " " + cLbl + " — chạm bản đồ để ra lệnh") : ("Chưa có " + cLbl + " trên sân"));
          }
          return;
        }
        var uid = btn.getAttribute("data-uid");
        if (uid) toggleReinforcePlacement(uid);
      });
    }

    if (els.btnIcbm) {
      els.btnIcbm.addEventListener("click", function (e) {
        e.stopPropagation();
        if ((phase !== "prep" && phase !== "fighting") || !window.BattleICBM) return;

        activeCategory = null;
        setPlacingMode(null);
        renderCategoryControls();

        if (phase === "prep") {
          if (window.BattleICBM.isPlacingVehicle()) {
            window.BattleICBM.setPlacingVehicle(false);
          } else {
            if (window.BattleICBM.setPlacingVehicle(true) && window.BattleMap && window.BattleMap.setDeployZoneMode) {
              window.BattleMap.setDeployZoneMode("active_reinforce", "ground");
              focusCameraOnDeployDomain("ground");
            }
          }
          updateIcbmButtonUI();
          return;
        }

        if (window.BattleICBM.isPlacingVehicle()) {
          window.BattleICBM.setPlacingVehicle(false);
          if (window.BattleMap && window.BattleMap.setDeployZoneMode) {
            window.BattleMap.setDeployZoneMode("hidden");
          }
        } else if (window.BattleICBM.isTargeting()) {
          window.BattleICBM.setTargeting(false);
        } else {
          if (!window.BattleICBM.hasDeployedVehicle()) {
            if (window.BattleICBM.setPlacingVehicle(true) && window.BattleMap && window.BattleMap.setDeployZoneMode) {
              window.BattleMap.setDeployZoneMode("active_reinforce", "ground");
              focusCameraOnDeployDomain("ground");
            }
          } else {
            window.BattleICBM.setTargeting(true);
          }
        }
        updateIcbmButtonUI();
      });
    }

    if (els.btnRetreat) {
      els.btnRetreat.addEventListener("click", function (e) {
        e.stopPropagation();
        if (phase !== "prep" && phase !== "fighting") return;
        var now = Date.now();
        if (now - retreatConfirmAt < 3500) {
          retreatConfirmAt = 0;
          finishBattle("retreat");
        } else {
          retreatConfirmAt = now;
          if (window.GameUI) {
            window.GameUI.showToast("Chạm Rút lui lần nữa để rút quân về Quân khu");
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

  function updatePauseBtnUI() {
    if (!els.btnBattlePause) return;
    var paused = Boolean(window.GameState && window.GameState.data && window.GameState.data.paused);
    els.btnBattlePause.textContent = paused ? "▶" : "⏸";
    els.btnBattlePause.title = paused ? "Tiếp tục" : "Tạm dừng";
    els.btnBattlePause.classList.toggle("paused", paused);
  }

  function focusCameraOnDeployDomain(dom) {
    if (!dom || !window.BattleMap || !window.BattleMap.getDeployZoneCenter || !window.Engine3D || !window.Engine3D.setCameraTarget) return;
    var center = window.BattleMap.getDeployZoneCenter(dom);
    if (center) window.Engine3D.setCameraTarget(center.x, center.z);
  }

  function setPlacingMode(unitType) {
    placingUnitType = unitType || null;
    if (phase === "fighting" && window.BattleMap && window.BattleMap.setDeployZoneMode) {
      var dom = placingUnitType && window.BattleMap.getUnitDomain
        ? window.BattleMap.getUnitDomain(placingUnitType)
        : null;
      window.BattleMap.setDeployZoneMode(placingUnitType ? "active_reinforce" : "hidden", dom);
      if (placingUnitType && dom) focusCameraOnDeployDomain(dom);
    }
    renderCategoryControls();
  }

  function updateIcbmButtonUI() {
    if (!els.btnIcbm) return;
    var show = (phase === "prep" || phase === "fighting") && Boolean(window.BattleICBM);
    els.btnIcbm.classList.toggle("hidden", !show);
    if (!show) return;

    var st = window.BattleICBM.getHudStatus();
    var text = "☢️ ICBM";
    var isActiveState = false;
    var isDisabled = false;

    if (st.placing) {
      text = "🚚 Hủy";
      isActiveState = true;
    } else if (phase === "prep") {
      text = "☢️ " + st.stock;
      isDisabled = st.stock <= 0;
    } else if (!st.hasVehicle) {
      text = "☢️ " + st.stock;
      isDisabled = st.stock <= 0 || st.remainingLimit <= 0;
    } else if (st.targeting) {
      text = "🎯 Hủy";
      isActiveState = true;
    } else if (st.cooldown > 0) {
      text = "☢️ " + st.cooldown + "s";
      isDisabled = true;
    } else {
      text = "☢️ " + st.remainingLimit + "/" + st.maxPerBattle;
      isDisabled = !st.canLaunch;
    }

    var cls = "ctrl-btn icbm-btn icbm-corner-btn";
    if (isActiveState) cls += " icbm-targeting";
    else if (isDisabled) cls += " disabled-btn";

    if (els.btnIcbm.textContent !== text) els.btnIcbm.textContent = text;
    if (els.btnIcbm.className !== cls) els.btnIcbm.className = cls;
  }

  function toggleReinforcePlacement(unitType) {
    if (phase !== "fighting") return;

    if (placingUnitType === unitType) {
      setPlacingMode(null);
      return;
    }

    var unitName = getUnitFullName(unitType);
    var avail = (isTestModeBattle && window.BattleTestMode) ? window.BattleTestMode.getTestUnitCount(unitType) : window.GameState.getAvailableArmyCount(unitType);
    if (avail <= 0) {
      if (window.GameUI) window.GameUI.showToast("Kho đã hết " + unitName);
      return;
    }

    if (playerReinforceCooldown > 0.05) {
      if (window.GameUI) window.GameUI.showToast("Chờ " + Math.ceil(playerReinforceCooldown) + "s");
      return;
    }

    var curCp = window.BattleUnits.getAliveCommandPoints("player");
    var maxCp = getEffectivePlayerCpLimit();
    var unitCp = window.GameState.getUnitCommandPoints(unitType);
    if (curCp + unitCp > maxCp) {
      if (window.GameUI) window.GameUI.showToast("Không đủ ĐCH (" + curCp + "/" + maxCp + ")");
      return;
    }

    activeCategory = null;
    setPlacingMode(unitType);
    if (window.GameUI) {
      window.GameUI.showToast("Chạm " + getZoneLabelForUnit(unitType) + " để thả " + unitName);
    }
  }

  function renderCategoryControls() {
    var inFight = phase === "fighting";
    if (els.bottomBar) els.bottomBar.classList.toggle("hidden", !inFight);
    if (els.btnCatGround) {
      els.btnCatGround.classList.toggle("hidden", !inFight);
      els.btnCatGround.classList.toggle("active", activeCategory === "ground" || (placingUnitType && DOMAIN_UNITS.ground.indexOf(placingUnitType) !== -1));
    }
    if (els.btnCatSea) {
      els.btnCatSea.classList.toggle("hidden", !inFight || activeTerrain === "land");
      els.btnCatSea.classList.toggle("active", activeCategory === "sea" || (placingUnitType && DOMAIN_UNITS.sea.indexOf(placingUnitType) !== -1));
    }
    if (els.btnCatAir) {
      els.btnCatAir.classList.toggle("hidden", !inFight);
      els.btnCatAir.classList.toggle("active", activeCategory === "air" || (placingUnitType && DOMAIN_UNITS.air.indexOf(placingUnitType) !== -1));
    }

    if (!els.reinforceTray) return;
    var showTray = inFight && Boolean(activeCategory);
    els.reinforceTray.classList.toggle("hidden", !showTray);
    if (!showTray) return;

    var list = DOMAIN_UNITS[activeCategory] || [];
    var keyStr = activeCategory + ":" + list.join(",");
    if (trayBuiltKey !== keyStr) {
      trayBuiltKey = keyStr;
      var catName = activeCategory === "sea" ? "Biển" : (activeCategory === "air" ? "Không" : "Bộ");
      var html = [
        '<button type="button" class="tray-unit-btn tray-cmd-btn" data-cmd-domain="' + activeCategory + '">' +
          '<span class="unit-svg-icon" style="font-size:20px;">🎯</span>' +
          '<span class="unit-full-name" style="color:#fde047;">Chỉ huy ' + catName + '</span>' +
        '</button>'
      ];
      for (var i = 0; i < list.length; i++) {
        var uid = list[i];
        var svg = UNIT_SVG[uid] || "";
        var fullName = getUnitFullName(uid);
        html.push(
          '<button type="button" class="tray-unit-btn" data-uid="' + uid + '">' +
            '<span class="unit-qty-badge" data-qty-for="' + uid + '">0</span>' +
            '<span class="unit-svg-icon">' + svg + '</span>' +
            '<span class="unit-full-name">' + fullName + '</span>' +
          '</button>'
        );
      }
      els.reinforceTray.innerHTML = html.join("");
    }

    var curCp = window.BattleUnits ? window.BattleUnits.getAliveCommandPoints("player") : 0;
    var maxCp = getEffectivePlayerCpLimit();
    var cd = Math.ceil(playerReinforceCooldown);

    var btns = els.reinforceTray.querySelectorAll(".tray-unit-btn[data-uid]");
    for (var b = 0; b < btns.length; b++) {
      var btn = btns[b];
      var bUid = btn.getAttribute("data-uid");
      var avail = (isTestModeBattle && window.BattleTestMode) ? window.BattleTestMode.getTestUnitCount(bUid) : window.GameState.getAvailableArmyCount(bUid);
      var cpCost = window.GameState.getUnitCommandPoints(bUid);
      var canUse = avail > 0 && cd <= 0 && (curCp + cpCost <= maxCp);
      var isPlacing = placingUnitType === bUid;

      btn.classList.toggle("placing", isPlacing);
      btn.classList.toggle("disabled-btn", !canUse);
      var qtyEl = btn.querySelector(".unit-qty-badge");
      if (qtyEl && qtyEl.textContent !== String(avail)) {
        qtyEl.textContent = String(avail);
      }
    }
  }

  function tryPlacePlayerReinforcement(groundPoint) {
    if (!placingUnitType || phase !== "fighting") return false;
    var unitType = placingUnitType;
    var unitName = getUnitFullName(unitType);

    if (!groundPoint || !window.BattleMap.isInsideDeployZone(groundPoint.x, groundPoint.z, unitType)) {
      if (groundPoint && window.BattleFX) {
        window.BattleFX.spawnOrderMarker({ x: groundPoint.x, z: groundPoint.z }, true);
      }
      if (window.GameUI) {
        window.GameUI.showToast("❌ Ngoài " + getZoneLabelForUnit(unitType) + " — hãy chạm vào vùng sáng màu");
      }
      return true;
    }

    if (playerReinforceCooldown > 0.05) {
      if (window.GameUI) window.GameUI.showToast("Chờ " + Math.ceil(playerReinforceCooldown) + "s");
      return true;
    }

    var curCp = window.BattleUnits.getAliveCommandPoints("player");
    var maxCp = getEffectivePlayerCpLimit();
    var unitCp = window.GameState.getUnitCommandPoints(unitType);
    if (curCp + unitCp > maxCp) {
      if (window.GameUI) window.GameUI.showToast("Không đủ ĐCH (" + curCp + "/" + maxCp + ")");
      setPlacingMode(null);
      return true;
    }

    var consumed = (isTestModeBattle && window.BattleTestMode) ? window.BattleTestMode.consumeTestUnit(unitType) : window.GameState.consumeSingleUnitForBattle(unitType);
    if (!consumed) {
      if (window.GameUI) window.GameUI.showToast("Kho đã hết " + unitName);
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
      var cdBase = getReinforceCfg().playerCooldown;
      var uDomCd = (window.BattleMap && window.BattleMap.getUnitDomain) ? window.BattleMap.getUnitDomain(unitType) : "ground";
      if (uDomCd === "air" && window.BattleObjectives && window.BattleObjectives.getAirCooldownMult) {
        cdBase *= window.BattleObjectives.getAirCooldownMult("player");
      }
      playerReinforceCooldown = cdBase;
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

    var frontTypes = ["tank"];
    var midTypes = ["commando", "infantry"];
    var backTypes = ["aa_gun", "spg"];
    var airTypes = ["fighter", "helicopter", "uav"];
    var navalTypes = ["aircraft_carrier", "destroyer", "submarine", "landing_craft"];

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
    var frontEnemy = ["infantry", "commando"];
    var midEnemy = ["tank"];
    var backEnemy = ["aa_gun", "spg"];
    var airEnemy = ["uav", "helicopter", "fighter"];
    var navalEnemy = ["aircraft_carrier", "destroyer", "submarine", "landing_craft"];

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
    var baseForce = (battleParams && battleParams.enemyForce) || country.enemyForce || { infantry: 4, tank: 1, bunker: 2, at_gun: 1, mine: 4, base: 1 };
    var force = Object.assign({}, baseForce);
    if (country && country.tier === "superpower" && activeTerrain !== "land" && !force.aircraft_carrier) {
      force.aircraft_carrier = 1;
    }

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
    var spawnedCount = 0;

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
        spawnedCount++;
        if (window.BattleFX) {
          window.BattleFX.spawnOrderMarker({ x: safePos.x, z: safePos.z }, true);
        }
      }
    }

    if (spawnedCount > 0 && window.GameUI) {
      window.GameUI.showToast("⚠️ Địch tung +" + spawnedCount + " tiếp viện");
    }
  }

  function start(countryCfg, armySelection, opts) {
    isTestModeBattle = Boolean(opts && opts.isTestMode);
    bindDomOnce();
    if (window.UpgradeFX && window.UpgradeFX.clearAll) window.UpgradeFX.clearAll();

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

    activeCategory = null;
    placingUnitType = null;
    trayBuiltKey = "";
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
    var isC4x = (activeTerrain === "coastal" && Boolean(window.BattleCoastalTerrain)) || (activeTerrain === "archipelago" && Boolean(window.BattleArchipelagoMap)) || (activeTerrain === "combined" && Boolean(window.BattleCombinedMap)) || (activeTerrain === "land" && Boolean(window.BattleInlandMap));
    window.Engine3D.configureView(isC4x ? {
      topDown: false, background: 0x1a5c85, groundHalf: 460, maxPanRadius: 195,
      baseSpanX: 480, baseSpanY: 296, minZoom: 0.30, zoom: 0.46, maxZoom: 2.4,
      shadowRange: 210, fogColor: 0xb8d4e6, fogDensity: 0.00055, target: { x: 10, z: 10 }
    } : {
      topDown: false, background: activeTerrain === "land" ? 0x4e5c39 : 0x164a6c,
      groundHalf: 130, maxPanRadius: 62, baseSpanX: 138, baseSpanY: 84,
      zoom: 0.72, maxZoom: 2.2, shadowRange: 76, clearFog: true, target: { x: -4, z: 0 }
    });

    var world = window.Engine3D.getWorldGroup();
    window.BattleMap.build(world, activeTerrain, {
      mode: "attack",
      layeredDefense: Boolean(countryCfg && countryCfg.layeredDefense)
    });
    window.BattleMap.setDeployZoneMode("hidden");
    if (window.BattleMinimap && window.BattleMap.isLarge4x && window.BattleMap.isLarge4x()) {
      var tMod = window.BattleMap.getActiveTerrainMod ? window.BattleMap.getActiveTerrainMod() : window.BattleCoastalTerrain;
      window.BattleMinimap.show(tMod, 240, 148);
    }
    window.BattleFX.init(world);
    window.BattleUnits.init(world);
    window.BattleUnits.setBattleContext({
      mode: "attack",
      aiStyle: (countryCfg && countryCfg.aiStyle) || "balanced"
    });
    if (window.BattleICBM && window.BattleICBM.init) {
      window.BattleICBM.init(world, countryCfg, { isDefense: false });
    }
    if (window.BattleObjectives && window.BattleObjectives.init) {
      window.BattleObjectives.init(world, activeTerrain);
    }
    if (window.BattleSkills && window.BattleSkills.init) {
      window.BattleSkills.init(world, { isTestMode: isTestModeBattle, hasSea: activeTerrain !== "land", enemyTier: (activeCountry && activeCountry.tier) || "small" });
    }

    window.BattleUnits.setOnUnitDestroyed(function (u) {
      if (u && u.type === "enemy_base" && window.GameUI) {
        window.GameUI.showToast("💥 Đã phá " + u.label);
      }
    });

    spawnPlayerFormation(deployedCounts);
    spawnEnemyForces(countryCfg, activeBattleParams);
    if (window.BattleCommanders) window.BattleCommanders.show(activeTerrain !== "land");

    if (els.hud) els.hud.classList.remove("hidden");
    if (els.btnStart) els.btnStart.classList.remove("hidden");
    if (els.resultOverlay) els.resultOverlay.classList.add("hidden");

    updatePauseBtnUI();
    renderCategoryControls();
    updateIcbmButtonUI();
    updateBattleHud();

    window.Engine3D.setClickHandler(onBattleTap);
    if (window.GameUI) {
      window.GameUI.hidePanel();
      window.GameUI.updateModeUI();
      window.GameUI.showToast("Xếp quân rồi bấm Bắt đầu — quân sẽ tự chiến đấu");
    }
  }

  function startDefense(alertInfo, defPack) {
    bindDomOnce();
    if (window.UpgradeFX && window.UpgradeFX.clearAll) window.UpgradeFX.clearAll();

    battleMode = "defense";
    activeDefenseAlert = alertInfo;
    activeDefensePack = defPack || { army: {}, fromGarrison: false, hasLocalMilitia: true };
    isTestModeBattle = Boolean(activeDefensePack.isTestMode);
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

    activeCategory = null;
    placingUnitType = null;
    trayBuiltKey = "";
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
    var isC4xDef = (activeTerrain === "coastal" && Boolean(window.BattleCoastalTerrain)) || (activeTerrain === "archipelago" && Boolean(window.BattleArchipelagoMap)) || (activeTerrain === "combined" && Boolean(window.BattleCombinedMap)) || (activeTerrain === "land" && Boolean(window.BattleInlandMap));
    window.Engine3D.configureView(isC4xDef ? {
      topDown: false, background: 0x1a5c85, groundHalf: 460, maxPanRadius: 195,
      baseSpanX: 480, baseSpanY: 296, minZoom: 0.30, zoom: 0.46, maxZoom: 2.4,
      shadowRange: 210, fogColor: 0xb8d4e6, fogDensity: 0.00055, target: { x: 80, z: -40 }
    } : {
      topDown: false, background: activeTerrain === "land" ? 0x4e5c39 : 0x164a6c,
      groundHalf: 130, maxPanRadius: 62, baseSpanX: 138, baseSpanY: 84,
      zoom: 0.72, maxZoom: 2.2, shadowRange: 76, clearFog: true, target: { x: -8, z: 0 }
    });

    var world = window.Engine3D.getWorldGroup();
    window.BattleMap.build(world, activeTerrain, {
      mode: "defense",
      defenseKind: alertInfo.kind
    });
    window.BattleMap.setDeployZoneMode("hidden");
    if (window.BattleMinimap && window.BattleMap.isLarge4x && window.BattleMap.isLarge4x()) {
      var tMod = window.BattleMap.getActiveTerrainMod ? window.BattleMap.getActiveTerrainMod() : window.BattleCoastalTerrain;
      window.BattleMinimap.show(tMod, 240, 148);
    }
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
    if (window.BattleObjectives && window.BattleObjectives.init) {
      window.BattleObjectives.init(world, activeTerrain);
    }
    if (window.BattleSkills && window.BattleSkills.init) {
      window.BattleSkills.init(world, { isTestMode: isTestModeBattle, hasSea: activeTerrain !== "land", enemyTier: (activeCountry && activeCountry.tier) || "small" });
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
    if (window.BattleCommanders) window.BattleCommanders.show(activeTerrain !== "land");

    if (els.hud) els.hud.classList.remove("hidden");
    if (els.btnStart) els.btnStart.classList.remove("hidden");
    if (els.resultOverlay) els.resultOverlay.classList.add("hidden");

    updatePauseBtnUI();
    renderCategoryControls();
    updateIcbmButtonUI();
    updateBattleHud();

    window.Engine3D.setClickHandler(onBattleTap);
    if (window.GameUI) {
      window.GameUI.hidePanel();
      window.GameUI.updateModeUI();
      window.GameUI.showToast("🚨 Phòng thủ " + alertInfo.targetName + " — bấm Bắt đầu");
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
      window.BattleMap.setDeployZoneMode("hidden");
    }
    if (els.btnStart) els.btnStart.classList.add("hidden");
    renderCategoryControls();
    updateIcbmButtonUI();
    updateBattleHud();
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

    // Chạm vào map chiến -> ẩn ngay các HUD đang mở để chọn (khay quân, menu tướng), chỉ giữ HUD ngoài cùng
    var hadOpenHud = false;
    if (window.BattleCommanders && window.BattleCommanders.isMenuOpen && window.BattleCommanders.isMenuOpen()) {
      window.BattleCommanders.closeMenu();
      hadOpenHud = true;
    }
    if (activeCategory) {
      activeCategory = null;
      renderCategoryControls();
      hadOpenHud = true;
    }
    if (hadOpenHud) return;

    if (window.BattleICBM && window.BattleICBM.isPlacingVehicle && window.BattleICBM.isPlacingVehicle()) {
      if (groundPoint && window.BattleICBM.placeVehicleAt(groundPoint.x, groundPoint.z)) {
        if (phase === "fighting") {
          if (window.BattleMap && window.BattleMap.setDeployZoneMode) {
            window.BattleMap.setDeployZoneMode("hidden");
          }
          var chk = window.BattleICBM.checkCanLaunch();
          if (chk && chk.ok) window.BattleICBM.setTargeting(true);
        }
        updateIcbmButtonUI();
        updateBattleHud();
      }
      return;
    }

    if (phase === "fighting" && window.BattleSkills && window.BattleSkills.isTargeting && window.BattleSkills.isTargeting()) {
      if (groundPoint) window.BattleSkills.handleTap(groundPoint);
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
      playOrderAudioForUnits([tappedUnit]);
      if (window.GameUI) {
        window.GameUI.showToast("Đã chọn " + tappedUnit.label);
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
          window.GameUI.showToast("Đặt trong " + getZoneLabelForUnit(firstType));
        }
        return;
      }

      window.BattleUnits.repositionUnit(selPrep[0], groundPoint.x, groundPoint.z);
      playOrderAudioForUnits(selPrep);
      window.BattleFX.spawnOrderMarker(groundPoint, false);
      return;
    }

    // Trong trận: nếu người chơi đang chọn 1 đơn vị và chạm địch hoặc đất -> ra lệnh tạm thời, xong tự đánh tiếp
    var selected = window.BattleUnits.getSelectedPlayerUnits();
    if (selected.length === 0) return;

    if (tappedUnit && tappedUnit.team === "enemy") {
      var accepted = window.BattleUnits.commandAttack(selected, tappedUnit);
      if (accepted > 0) {
        playOrderAudioForUnits(selected);
        window.BattleFX.spawnOrderMarker({ x: tappedUnit.x, z: tappedUnit.z }, true);
      }
      return;
    }

    if (groundPoint) {
      window.BattleUnits.commandMove(selected, groundPoint.x, groundPoint.z);
      playOrderAudioForUnits(selected);
      window.BattleFX.spawnOrderMarker(groundPoint, false);
    }
  }

  function updateBattleHud() {
    if (phase === "idle") return;

    if (els.cpBadge) {
      var curCp = window.BattleUnits.getAliveCommandPoints("player");
      var maxCp = getEffectivePlayerCpLimit();
      var cpStr = isTestModeBattle ? ("⚡ " + curCp + " / ∞") : ("⚡ " + curCp + "/" + maxCp);
      if (els.cpBadge.textContent !== cpStr) els.cpBadge.textContent = cpStr;
    }

    if (els.enemyReserveText) {
      var resLeft = getTotalEnemyReserveCount();
      var resStr = "🔴 Dự bị: " + resLeft;
      if (els.enemyReserveText.textContent !== resStr) els.enemyReserveText.textContent = resStr;
    }

    if (els.capHpText) {
      if (battleMode === "defense") {
        var hq = window.BattleUnits.getPlayerHQ();
        var hqPct = hq && hq.maxHp > 0 ? Math.max(0, Math.round((hq.hp / hq.maxHp) * 100)) : 0;
        var hqStr = "🛡️ Sở chỉ huy: " + hqPct + "%";
        if (els.capHpText.textContent !== hqStr) els.capHpText.textContent = hqStr;
        els.capHpText.style.color = "#86efac";
      } else {
        var cap = window.BattleUnits.getCapital();
        var capPct = cap && cap.maxHp > 0 ? Math.max(0, Math.round((cap.hp / cap.maxHp) * 100)) : 0;
        var capStr = "🏛️ Thủ đô: " + capPct + "%";
        if (els.capHpText.textContent !== capStr) els.capHpText.textContent = capStr;
        els.capHpText.style.color = "#fca5a5";
      }
    }

    updatePauseBtnUI();
    renderCategoryControls();
    updateIcbmButtonUI();
  }

  function finishBattle(outcome) {
    if (phase === "ended" || phase === "idle") return;
    phase = "ended";
    activeCategory = null;
    placingUnitType = null;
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

    if (isTestModeBattle) {
      title = outcome === "victory" ? "CHIẾN THẮNG (THỬ NGHIỆM)" : (outcome === "retreat" ? "ĐÃ THOÁT CHẾ ĐỘ THỬ" : "THẤT BẠI (THỬ NGHIỆM)");
      titleColor = outcome === "victory" ? "#4ade80" : "#fde047";
      rewardHtml = "<p style='color:#93c5fd;margin:8px 0;'>Chế độ Thử chiến đấu không trừ quân, không thưởng và không thay đổi file lưu.</p>";
      targetLabel = activeCountry ? activeCountry.name : "Ven Biển 4x";
    } else if (battleMode === "defense" && activeDefenseAlert) {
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
        rewardHtml = "<p style='color:#fca5a5;margin:8px 0;'>Địch đã giành lại <b>" + targetLabel + "</b>.</p>";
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
        rewardHtml = "<p style='color:#fde68a;margin:8px 0;'>Toàn bộ quân còn sống đã rút về Quân khu an toàn.</p>";
      }
    }

    var xpHtml = "";
    if (!isTestModeBattle && window.GameState && window.GameState.addCommanderXp) {
      var skCfg = (window.GameConfig && window.GameConfig.BATTLE && window.GameConfig.BATTLE.COMMANDER_SKILLS && window.GameConfig.BATTLE.COMMANDER_SKILLS.BATTLE_XP) || {};
      var xpGain = skCfg.loss_or_retreat || 25;
      if (outcome === "victory") {
        if (battleMode === "defense") xpGain = skCfg.win_defense || 90;
        else if (activeCountry && activeCountry.tier === "superpower") xpGain = skCfg.win_superpower || 180;
        else if (activeCountry && activeCountry.tier === "regional") xpGain = skCfg.win_regional || 110;
        else xpGain = skCfg.win_small || 60;
      }
      var domsXp = activeTerrain === "land" ? ["ground", "air"] : ["ground", "sea", "air"];
      var lvUps = window.GameState.addCommanderXp(domsXp, xpGain);
      xpHtml = "<p style='color:#fde047;margin:6px 0;'>⭐ Kinh nghiệm Tướng: <b>+" + xpGain + " XP</b>";
      if (lvUps && lvUps.length > 0) {
        var nm = { ground: "Lục quân", sea: "Hải quân", air: "Không quân" };
        xpHtml += " — 🎉 Lên cấp: " + lvUps.map(function (x) { return (nm[x.domain] || x.domain) + " Cấp " + x.level; }).join(", ");
      }
      xpHtml += "</p>";
    }
    var summaryHtml = "";
    summaryHtml += "<p style='margin-bottom:6px;'>" + (battleMode === "defense" ? "Mặt trận phòng thủ: " : "Mục tiêu: ") + "<b>" + targetLabel + "</b></p>";
    summaryHtml += rewardHtml + xpHtml;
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
    if (els.resultBody) els.resultBody.innerHTML = summaryHtml;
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

    window.BattleMap.update(elapsedSec, dt);
    if (window.BattleObjectives && phase === "fighting") window.BattleObjectives.update(dt, elapsedSec);
    if (window.BattleSkills && phase === "fighting") window.BattleSkills.update(dt);
    if (window.BattleMinimap) window.BattleMinimap.update();
    if (window.BattleCommanders) window.BattleCommanders.update(dt);
    if (isTestModeBattle && window.BattleTestMode) window.BattleTestMode.updatePerf(dtRealSec);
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
            window.GameUI.showToast("Hết quân trên sân! Chọn Bộ / Biển / Không để thả tiếp viện");
          }
        } else {
          noUnitWarningShown = false;
        }
      }
    }

    hudTimer += dtRealSec;
    if (hudTimer >= 0.15) {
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
    activeCategory = null;
    placingUnitType = null;
    trayBuiltKey = "";
    enemyReserve = {};
    if (window.BattleFX) window.BattleFX.clear();
    if (window.BattleICBM) window.BattleICBM.clear();
    if (window.BattleObjectives) window.BattleObjectives.clear();
    if (window.BattleSkills) window.BattleSkills.clear();
    if (window.BattleUnits) window.BattleUnits.clear();
    if (window.BattleMinimap) window.BattleMinimap.hide();
    if (window.BattleCommanders) window.BattleCommanders.hide();
    if (window.BattleTestMode) window.BattleTestMode.stop();
    isTestModeBattle = false;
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
