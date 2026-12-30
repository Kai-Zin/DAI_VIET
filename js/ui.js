// Quản lý giao diện (v1.0.2):
// - Thanh tài nguyên chỉ cập nhật 5 giây một lần; cập nhật ngay tức thì khi tiêu hoặc nhận thưởng
// - Chạm thanh tài nguyên mở Bảng Thu Nhập chi tiết từng nguồn (công trình + thuế từng nước, hiện tại/phút, tối đa/phút, kho/sức chứa)
// - Hộp tóm tắt khi quay lại game liệt kê tài nguyên, công trình lên cấp, quân xong & nghiên cứu xong
window.GameUI = (function () {
  var els = {};
  var toastTimer = null;
  var onAfterLoad = null;
  var clickSoundBound = false;
  var resourceListenerBound = false;

  var RES_UPDATE_INTERVAL_MS = 5000;
  var lastResUpdateMs = 0;

  var lastHud = {
    money: null,
    steel: null,
    oil: null,
    manpower: null,
    clock: "",
    totalArmy: null,
    paused: null,
    mode: ""
  };

  var ARMY_BRANCHES = [
    { id: "barracks", label: "🪖 Bộ binh" },
    { id: "armor", label: "🛡️ Thiết giáp" },
    { id: "artillery", label: "💥 Pháo & Phòng không" },
    { id: "airfield", label: "✈️ Không quân" },
    { id: "port", label: "⚓ Hải quân" },
    { id: "icbm", label: "☢️ Tên lửa chiến lược" }
  ];

  function init(options) {
    if (options && typeof options.onAfterLoad === "function") {
      onAfterLoad = options.onAfterLoad;
    }

    if (window.GameAudio && window.GameAudio.init) {
      window.GameAudio.init();
    }

    els.topBar = document.getElementById("top-bar");
    els.resourcesBar = document.getElementById("resources-bar");
    els.money = document.getElementById("res-money");
    els.steel = document.getElementById("res-steel");
    els.oil = document.getElementById("res-oil");
    els.manpower = document.getElementById("res-manpower");
    els.clock = document.getElementById("game-clock");

    els.timeControls = document.getElementById("time-controls");
    els.btnPause = document.getElementById("btn-pause");
    els.btnArmyHud = document.getElementById("btn-army-hud");
    els.btnWorldMap = document.getElementById("btn-world-map");
    els.btnSettings = document.getElementById("btn-settings");

    els.incomeOverlay = document.getElementById("income-overlay");
    els.btnCloseIncome = document.getElementById("btn-close-income");
    els.incomeBody = document.getElementById("income-body");

    els.armyHudOverlay = document.getElementById("army-hud-overlay");
    els.btnCloseArmyHud = document.getElementById("btn-close-army-hud");
    els.armyHudSummary = document.getElementById("army-hud-summary");
    els.armyHudBody = document.getElementById("army-hud-body");

    els.settingsOverlay = document.getElementById("settings-overlay");
    els.btnCloseSettings = document.getElementById("btn-close-settings");
    els.btnToggleSfx = document.getElementById("btn-toggle-sfx");
    els.sliderSfxVol = document.getElementById("slider-sfx-vol");
    els.valSfxVol = document.getElementById("val-sfx-vol");
    els.btnToggleMusic = document.getElementById("btn-toggle-music");
    els.sliderMusicVol = document.getElementById("slider-music-vol");
    els.valMusicVol = document.getElementById("val-music-vol");
    els.btnCheckUpdate = document.getElementById("btn-check-update");
    els.btnOpenTestMode = document.getElementById("btn-open-test-mode");
    els.testModeOverlay = document.getElementById("test-mode-overlay");
    els.btnCloseTestMode = document.getElementById("btn-close-test-mode");
    els.selectTestMap = document.getElementById("select-test-map");
    els.btnTestAttack = document.getElementById("btn-test-attack");
    els.btnTestDefense = document.getElementById("btn-test-defense");
    els.btnFrontlineBridgeDemo = document.getElementById("btn-frontline-bridge-demo");
    els.btnFrontlineFullMap = document.getElementById("btn-frontline-full-map");
    els.btnResetSave = document.getElementById("btn-reset-save");

    els.offlineOverlay = document.getElementById("offline-reward-overlay");
    els.offlineDuration = document.getElementById("offline-duration-text");
    els.offlineGains = document.getElementById("offline-gains-list");
    els.offlineCompleted = document.getElementById("offline-completed-list");
    els.btnClaimOffline = document.getElementById("btn-claim-offline");

    els.panel = document.getElementById("action-panel");
    els.panelTitle = document.getElementById("panel-title");
    els.panelBody = document.getElementById("panel-body");
    els.btnClosePanel = document.getElementById("btn-close-panel");
    els.toast = document.getElementById("toast");

    bindEvents();
    if (!resourceListenerBound && window.GameState && window.GameState.onResourceChanged) {
      resourceListenerBound = true;
      window.GameState.onResourceChanged(function () {
        update(true);
      });
    }
    syncAudioSettingsUI();
    updateModeUI();
    update(true);
  }

  function getTotalArmyCount() {
    var army = (window.GameState && window.GameState.data && window.GameState.data.army) || {};
    var unitsCfg = (window.GameConfig && window.GameConfig.UNITS) || {};
    var keys = Object.keys(unitsCfg);
    var total = 0;
    for (var i = 0; i < keys.length; i++) {
      total += Math.max(0, Math.floor(army[keys[i]] || 0));
    }
    return total;
  }

  function renderIncomeModal() {
    if (!els.incomeBody || !window.GameState || !window.GameConfig) return;
    var data = window.GameState.data;
    var res = data.resources;
    var limits = window.GameState.getStorageLimits();
    var baseProd = window.GameConfig.BASE_PRODUCTION_PER_SEC;
    var bCfg = window.GameConfig.BUILDINGS;

    var hqLv = (data.buildings.hq && data.buildings.hq.level) || 1;
    var logLv = (data.buildings.logistics && data.buildings.logistics.level) || 1;
    var brkLv = (data.buildings.barracks && data.buildings.barracks.level) || 1;

    var hqMax = (bCfg.hq && bCfg.hq.maxLevel) || 5;
    var logMax = (bCfg.logistics && bCfg.logistics.maxLevel) || 5;
    var brkMax = (bCfg.barracks && bCfg.barracks.maxLevel) || 5;

    // Thuế các nước đang chiếm đóng (quy đổi sang /phút; mỗi kỳ 30s -> nhân 2)
    var taxInterval = (window.GameConfig.OCCUPATION && window.GameConfig.OCCUPATION.TAX_INTERVAL_SEC) || 30;
    var taxPerMinMult = 60 / taxInterval;
    var taxSources = { money: [], steel: [], oil: [], manpower: [] };
    var taxTotals = { money: 0, steel: 0, oil: 0, manpower: 0 };

    var countries = window.CountriesData || window.GameConfig.COUNTRIES || [];
    if (window.OccupationSystem && window.OccupationSystem.getTaxYield) {
      for (var i = 0; i < countries.length; i++) {
        var c = countries[i];
        var cState = data.countries && data.countries[c.id];
        if (!cState || !cState.conquered) continue;
        var y = window.OccupationSystem.getTaxYield(c, cState);
        if (y.money > 0) {
          var pm = Math.round(y.money * taxPerMinMult);
          taxTotals.money += pm;
          taxSources.money.push({ label: "Thuế " + c.name, val: pm });
        }
        if (y.steel > 0) {
          var ps = Math.round(y.steel * taxPerMinMult);
          taxTotals.steel += ps;
          taxSources.steel.push({ label: "Thuế " + c.name, val: ps });
        }
        if (y.oil > 0) {
          var po = Math.round(y.oil * taxPerMinMult);
          taxTotals.oil += po;
          taxSources.oil.push({ label: "Thuế " + c.name, val: po });
        }
      }
    }

    var defs = [
      {
        key: "money", icon: "🪙", name: "Tiền",
        curPerMin: Math.round((baseProd.money + hqLv * bCfg.hq.moneyPerSecPerLevel) * 60) + taxTotals.money,
        maxPerMin: Math.round((baseProd.money + hqMax * bCfg.hq.moneyPerSecPerLevel) * 60) + taxTotals.money,
        sources: [
          { label: "Sản lượng cơ bản", val: Math.round(baseProd.money * 60) },
          { label: "Sở chỉ huy (Cấp " + hqLv + "/" + hqMax + ")", val: Math.round(hqLv * bCfg.hq.moneyPerSecPerLevel * 60) }
        ].concat(taxSources.money)
      },
      {
        key: "steel", icon: "🔩", name: "Thép",
        curPerMin: Math.round((baseProd.steel + logLv * (bCfg.logistics.steelPerSecPerLevel || 0)) * 60) + taxTotals.steel,
        maxPerMin: Math.round((baseProd.steel + logMax * (bCfg.logistics.steelPerSecPerLevel || 0)) * 60) + taxTotals.steel,
        sources: [
          { label: "Sản lượng cơ bản", val: Math.round(baseProd.steel * 60) },
          { label: "Kho hậu cần (Cấp " + logLv + "/" + logMax + ")", val: Math.round(logLv * (bCfg.logistics.steelPerSecPerLevel || 0) * 60) }
        ].concat(taxSources.steel)
      },
      {
        key: "oil", icon: "🛢️", name: "Dầu",
        curPerMin: Math.round((baseProd.oil + logLv * (bCfg.logistics.oilPerSecPerLevel || 0)) * 60) + taxTotals.oil,
        maxPerMin: Math.round((baseProd.oil + logMax * (bCfg.logistics.oilPerSecPerLevel || 0)) * 60) + taxTotals.oil,
        sources: [
          { label: "Sản lượng cơ bản", val: Math.round(baseProd.oil * 60) },
          { label: "Kho hậu cần (Cấp " + logLv + "/" + logMax + ")", val: Math.round(logLv * (bCfg.logistics.oilPerSecPerLevel || 0) * 60) }
        ].concat(taxSources.oil)
      },
      {
        key: "manpower", icon: "👥", name: "Nhân lực",
        curPerMin: Math.round((baseProd.manpower + brkLv * (bCfg.barracks.manpowerPerSecPerLevel || 0)) * 60),
        maxPerMin: Math.round((baseProd.manpower + brkMax * (bCfg.barracks.manpowerPerSecPerLevel || 0)) * 60),
        sources: [
          { label: "Hồi phục cơ bản", val: Math.round(baseProd.manpower * 60) },
          { label: "Doanh trại (Cấp " + brkLv + "/" + brkMax + ")", val: Math.round(brkLv * (bCfg.barracks.manpowerPerSecPerLevel || 0) * 60) }
        ]
      }
    ];

    var html = [];
    for (var d = 0; d < defs.length; d++) {
      var item = defs[d];
      var curStore = Math.floor(res[item.key] || 0).toLocaleString("vi-VN");
      var maxStore = Math.floor(limits[item.key] || 0).toLocaleString("vi-VN");
      var srcRows = [];
      for (var s = 0; s < item.sources.length; s++) {
        srcRows.push(
          "<div class='income-src-row'><span>• " + item.sources[s].label + "</span><b>+" + item.sources[s].val.toLocaleString("vi-VN") + "/phút</b></div>"
        );
      }

      html.push(
        "<div class='income-card'>" +
          "<div class='income-card-head'>" +
            "<span>" + item.icon + " " + item.name + "</span>" +
            "<span class='income-store'>Kho: <b>" + curStore + "</b> / " + maxStore + "</span>" +
          "</div>" +
          "<div class='income-rate-row'>" +
            "<span>Hiện tại: <b style='color:#4ade80;'>+" + item.curPerMin.toLocaleString("vi-VN") + "/phút</b></span>" +
            "<span>Tối đa (Cấp 5): <b style='color:#fde68a;'>+" + item.maxPerMin.toLocaleString("vi-VN") + "/phút</b></span>" +
          "</div>" +
          "<div class='income-src-list'>" + srcRows.join("") + "</div>" +
        "</div>"
      );
    }

    els.incomeBody.innerHTML = html.join("");
  }

  function openIncomeModal() {
    if (window.GameState && window.GameState.data && window.GameState.data.mode === "battle") return;
    renderIncomeModal();
    if (els.incomeOverlay) els.incomeOverlay.classList.remove("hidden");
  }

  function closeIncomeModal() {
    if (els.incomeOverlay) els.incomeOverlay.classList.add("hidden");
  }

  function renderArmyHud() {
    if (!els.armyHudBody || !els.armyHudSummary) return;
    var unitsCfg = (window.GameConfig && window.GameConfig.UNITS) || {};
    var army = (window.GameState && window.GameState.data && window.GameState.data.army) || {};
    var unitIds = Object.keys(unitsCfg);

    var totalUnits = 0;
    var totalCp = 0;
    var branchMap = {};
    for (var b = 0; b < ARMY_BRANCHES.length; b++) branchMap[ARMY_BRANCHES[b].id] = [];

    for (var i = 0; i < unitIds.length; i++) {
      var uid = unitIds[i];
      var uCfg = unitsCfg[uid];
      if (!uCfg) continue;
      var qty = Math.max(0, Math.floor(army[uid] || 0));
      var cpCost = window.GameState.getUnitCommandPoints ? window.GameState.getUnitCommandPoints(uid) : 1;
      totalUnits += qty;
      totalCp += qty * cpCost;

      var bKey = uCfg.building || "barracks";
      if (!branchMap[bKey]) branchMap[bKey] = [];
      branchMap[bKey].push({ id: uid, name: uCfg.name || uid, qty: qty });
    }

    var cpLimit = window.GameState.getCommandPointLimit ? window.GameState.getCommandPointLimit() : 30;
    els.armyHudSummary.innerHTML =
      "<span>Tổng quân số: <b>" + totalUnits + "</b> đơn vị</span>" +
      "<span>Tổng ĐCH hiện có: <b>" + totalCp + "</b> (Giới hạn trận: " + cpLimit + ")</span>";

    var html = [];
    for (var k = 0; k < ARMY_BRANCHES.length; k++) {
      var br = ARMY_BRANCHES[k];
      var list = branchMap[br.id] || [];
      if (list.length === 0) continue;

      var brTotal = 0;
      var chips = [];
      for (var j = 0; j < list.length; j++) {
        var item = list[j];
        brTotal += item.qty;
        chips.push(
          "<div class='army-unit-chip" + (item.qty > 0 ? " has-qty" : "") + "'>" +
            "<span class='army-unit-name'>" + item.name + "</span>" +
            "<span class='army-unit-qty'>" + item.qty + "</span>" +
          "</div>"
        );
      }

      html.push(
        "<div class='army-branch-card'>" +
          "<div class='army-branch-head'>" +
            "<span>" + br.label + "</span>" +
            "<span class='army-branch-total'>Tổng: " + brTotal + "</span>" +
          "</div>" +
          "<div class='army-unit-grid'>" + chips.join("") + "</div>" +
        "</div>"
      );
    }

    els.armyHudBody.innerHTML = html.join("");
  }

  function openArmyHud() {
    renderArmyHud();
    if (els.armyHudOverlay) els.armyHudOverlay.classList.remove("hidden");
  }

  function closeArmyHud() {
    if (els.armyHudOverlay) els.armyHudOverlay.classList.add("hidden");
  }

  function syncAudioSettingsUI() {
    if (!window.GameAudio || !window.GameAudio.getSettings) return;
    var s = window.GameAudio.getSettings();
    var sfxPct = Math.round((s.sfxVolume || 0) * 100);
    var musPct = Math.round((s.musicVolume || 0) * 100);

    if (els.btnToggleSfx) {
      els.btnToggleSfx.textContent = s.sfxEnabled ? "Bật" : "Tắt";
      els.btnToggleSfx.classList.toggle("active", Boolean(s.sfxEnabled));
    }
    if (els.sliderSfxVol) {
      els.sliderSfxVol.value = String(sfxPct);
      els.sliderSfxVol.disabled = !s.sfxEnabled;
    }
    if (els.valSfxVol) els.valSfxVol.textContent = sfxPct + "%";

    if (els.btnToggleMusic) {
      els.btnToggleMusic.textContent = s.musicEnabled ? "Bật" : "Tắt";
      els.btnToggleMusic.classList.toggle("active", Boolean(s.musicEnabled));
    }
    if (els.sliderMusicVol) {
      els.sliderMusicVol.value = String(musPct);
      els.sliderMusicVol.disabled = !s.musicEnabled;
    }
    if (els.valMusicVol) els.valMusicVol.textContent = musPct + "%";
  }

  function openSettings() {
    syncAudioSettingsUI();
    if (els.btnOpenTestMode) {
      var testOn = Boolean(window.BattleTestMode && window.BattleTestMode.isEnabled && window.BattleTestMode.isEnabled());
      els.btnOpenTestMode.classList.toggle("hidden", !testOn);
    }
    if (els.settingsOverlay) els.settingsOverlay.classList.remove("hidden");
  }

  function closeSettings() {
    if (els.settingsOverlay) els.settingsOverlay.classList.add("hidden");
  }

  function formatOfflineDuration(sec) {
    var total = Math.max(0, Math.floor(sec || 0));
    var h = Math.floor(total / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    if (h > 0) return h + " giờ " + m + " phút";
    if (m > 0) return m + " phút " + s + " giây";
    return s + " giây";
  }

  function showOfflineReward(report) {
    if (!report || !els.offlineOverlay) return;
    var g = report.gained || {};

    if (els.offlineDuration) {
      var text = "Bạn đã vắng mặt " + formatOfflineDuration(report.elapsedSec) + ".";
      text += report.wasCapped ? " Thu nhập tối đa 4 giờ (50%):" : " Thu nhập ngoại tuyến (50%):";
      els.offlineDuration.textContent = text;
    }

    if (els.offlineGains) {
      var items = [];
      if (g.money > 0) items.push("<div class='offline-gain-item'>🪙 +" + g.money.toLocaleString("vi-VN") + "</div>");
      if (g.steel > 0) items.push("<div class='offline-gain-item'>🔩 +" + g.steel.toLocaleString("vi-VN") + "</div>");
      if (g.oil > 0) items.push("<div class='offline-gain-item'>🛢️ +" + g.oil.toLocaleString("vi-VN") + "</div>");
      if (g.manpower > 0) items.push("<div class='offline-gain-item'>👥 +" + g.manpower.toLocaleString("vi-VN") + "</div>");
      els.offlineGains.innerHTML = items.join("");
    }

    if (els.offlineCompleted) {
      var doneLines = [];
      var bCfg = (window.GameConfig && window.GameConfig.BUILDINGS) || {};
      var uCfg = (window.GameConfig && window.GameConfig.UNITS) || {};
      var tCfg = (window.GameConfig && window.GameConfig.TECHNOLOGIES) || {};

      if (report.completedBuildings && report.completedBuildings.length > 0) {
        for (var i = 0; i < report.completedBuildings.length; i++) {
          var cb = report.completedBuildings[i];
          var bName = (bCfg[cb.buildingId] && bCfg[cb.buildingId].name) || cb.buildingId;
          doneLines.push("🏗️ <b>" + bName + "</b> đã lên Cấp " + cb.level);
        }
      }
      if (report.completedUnits) {
        var uKeys = Object.keys(report.completedUnits);
        for (var j = 0; j < uKeys.length; j++) {
          var uid = uKeys[j];
          var uName = (uCfg[uid] && uCfg[uid].name) || uid;
          doneLines.push("🪖 Hoàn thành <b>" + uName + " ×" + report.completedUnits[uid] + "</b>");
        }
      }
      if (report.completedResearch && report.completedResearch.length > 0) {
        for (var r = 0; r < report.completedResearch.length; r++) {
          var tid = report.completedResearch[r];
          var tName = (tCfg[tid] && tCfg[tid].name) || tid;
          doneLines.push("🔬 Nghiên cứu xong: <b>" + tName + "</b>");
        }
      }

      if (doneLines.length > 0) {
        els.offlineCompleted.innerHTML = doneLines.map(function (l) { return "<p>" + l + "</p>"; }).join("");
        els.offlineCompleted.classList.remove("hidden");
      } else {
        els.offlineCompleted.innerHTML = "";
        els.offlineCompleted.classList.add("hidden");
      }
    }

    els.offlineOverlay.classList.remove("hidden");
  }

  function hideOfflineReward() {
    if (els.offlineOverlay) els.offlineOverlay.classList.add("hidden");
  }

  function bindEvents() {
    if (!clickSoundBound) {
      clickSoundBound = true;
      document.addEventListener("click", function (e) {
        if (!window.GameAudio) return;
        var t = e.target;
        while (t && t !== document.body) {
          if (t.tagName === "BUTTON") {
            window.GameAudio.unlock();
            window.GameAudio.playClick();
            return;
          }
          t = t.parentNode;
        }
      }, true);
    }

    if (els.resourcesBar) {
      els.resourcesBar.addEventListener("click", openIncomeModal);
    }
    if (els.btnCloseIncome) {
      els.btnCloseIncome.addEventListener("click", closeIncomeModal);
    }
    if (els.incomeOverlay) {
      els.incomeOverlay.addEventListener("click", function (e) {
        if (e.target === els.incomeOverlay) closeIncomeModal();
      });
    }

    if (els.btnPause) els.btnPause.addEventListener("click", togglePause);
    if (els.btnArmyHud) els.btnArmyHud.addEventListener("click", openArmyHud);
    if (els.btnCloseArmyHud) els.btnCloseArmyHud.addEventListener("click", closeArmyHud);
    if (els.armyHudOverlay) {
      els.armyHudOverlay.addEventListener("click", function (e) {
        if (e.target === els.armyHudOverlay) closeArmyHud();
      });
    }

    if (els.btnWorldMap) {
      els.btnWorldMap.addEventListener("click", function () {
        var mode = window.GameState.data.mode;
        if (mode === "battle") return;
        if (mode === "world") {
          if (window.GameBase && window.GameBase.enter) window.GameBase.enter();
        } else {
          if (window.WorldMap && window.WorldMap.enter) window.WorldMap.enter();
        }
      });
    }

    if (els.btnSettings) els.btnSettings.addEventListener("click", openSettings);
    if (els.btnCloseSettings) els.btnCloseSettings.addEventListener("click", closeSettings);
    if (els.settingsOverlay) {
      els.settingsOverlay.addEventListener("click", function (e) {
        if (e.target === els.settingsOverlay) closeSettings();
      });
    }

    if (els.btnToggleSfx) {
      els.btnToggleSfx.addEventListener("click", function () {
        if (!window.GameAudio) return;
        var cur = window.GameAudio.getSettings().sfxEnabled;
        window.GameAudio.setSfxEnabled(!cur);
        syncAudioSettingsUI();
        if (!cur) window.GameAudio.playClick();
      });
    }

    if (els.sliderSfxVol) {
      els.sliderSfxVol.addEventListener("input", function () {
        if (!window.GameAudio) return;
        var v = Math.max(0, Math.min(100, parseInt(this.value, 10) || 0));
        window.GameAudio.setSfxVolume(v / 100);
        if (els.valSfxVol) els.valSfxVol.textContent = v + "%";
      });
      els.sliderSfxVol.addEventListener("change", function () {
        if (window.GameAudio) window.GameAudio.playClick();
      });
    }

    if (els.btnToggleMusic) {
      els.btnToggleMusic.addEventListener("click", function () {
        if (!window.GameAudio) return;
        var cur = window.GameAudio.getSettings().musicEnabled;
        window.GameAudio.setMusicEnabled(!cur);
        syncAudioSettingsUI();
      });
    }

    if (els.sliderMusicVol) {
      els.sliderMusicVol.addEventListener("input", function () {
        if (!window.GameAudio) return;
        var v = Math.max(0, Math.min(100, parseInt(this.value, 10) || 0));
        window.GameAudio.setMusicVolume(v / 100);
        if (els.valMusicVol) els.valMusicVol.textContent = v + "%";
      });
    }

    if (els.btnCheckUpdate) {
      els.btnCheckUpdate.addEventListener("click", function () {
        if (window.GameUpdater && window.GameUpdater.checkUpdate) {
          window.GameUpdater.checkUpdate(true);
        }
      });
    }

    if (els.btnOpenTestMode) {
      els.btnOpenTestMode.addEventListener("click", function () {
        closeSettings();
        if (els.testModeOverlay) els.testModeOverlay.classList.remove("hidden");
      });
    }
    if (els.btnCloseTestMode) {
      els.btnCloseTestMode.addEventListener("click", function () {
        if (els.testModeOverlay) els.testModeOverlay.classList.add("hidden");
      });
    }
    if (els.testModeOverlay) {
      els.testModeOverlay.addEventListener("click", function (e) {
        if (e.target === els.testModeOverlay) els.testModeOverlay.classList.add("hidden");
      });
    }
    if (els.btnTestAttack) {
      els.btnTestAttack.addEventListener("click", function () {
        if (els.testModeOverlay) els.testModeOverlay.classList.add("hidden");
        var tMap = els.selectTestMap ? els.selectTestMap.value : "coastal";
        if (window.BattleTestMode) window.BattleTestMode.start("attack", tMap);
      });
    }
    if (els.btnTestDefense) {
      els.btnTestDefense.addEventListener("click", function () {
        if (els.testModeOverlay) els.testModeOverlay.classList.add("hidden");
        var tMap2 = els.selectTestMap ? els.selectTestMap.value : "coastal";
        if (window.BattleTestMode) window.BattleTestMode.start("defense", tMap2);
      });
    }
    if (els.btnFrontlineBridgeDemo) {
      els.btnFrontlineBridgeDemo.addEventListener("click", function () {
        if (els.testModeOverlay) els.testModeOverlay.classList.add("hidden");
        if (window.FrontlineBridgeDemo && window.FrontlineBridgeDemo.enter) window.FrontlineBridgeDemo.enter();
      });
    }
    if (els.btnFrontlineFullMap) {
      els.btnFrontlineFullMap.addEventListener("click", function () {
        if (els.testModeOverlay) els.testModeOverlay.classList.add("hidden");
        if (window.FrontlineFullMap && window.FrontlineFullMap.enter) window.FrontlineFullMap.enter();
      });
    }

    if (els.btnResetSave) {
      els.btnResetSave.addEventListener("click", function () {
        if (!window.confirm("Bạn muốn xóa toàn bộ dữ liệu và chơi lại từ đầu?")) return;
        if (!window.confirm("XÁC NHẬN LẦN 2: Hành động này không thể khôi phục. Bạn chắc chắn muốn xóa?")) return;
        closeSettings();
        window.GameState.reset();
        window.GameState.save();
        if (onAfterLoad) onAfterLoad();
        lastHud.money = null;
        lastHud.steel = null;
        lastHud.oil = null;
        lastHud.manpower = null;
        lastHud.clock = "";
        lastHud.totalArmy = null;
        updateModeUI();
        update(true);
        showToast("Đã đặt lại dữ liệu về ban đầu!");
      });
    }

    if (els.btnClaimOffline) els.btnClaimOffline.addEventListener("click", hideOfflineReward);
    if (els.btnClosePanel) els.btnClosePanel.addEventListener("click", hidePanel);
  }

  function updateModeUI() {
    var mode = window.GameState && window.GameState.data ? window.GameState.data.mode : "base";
    var inBattle = mode === "battle";
    var inWorld = mode === "world";

    if (!inBattle && window.GameState && window.GameState.data) {
      window.GameState.data.paused = false;
    }

    if (inBattle) {
      closeArmyHud();
      closeIncomeModal();
    }

    if (els.topBar) els.topBar.classList.toggle("hidden", inBattle);
    if (els.resourcesBar) els.resourcesBar.classList.toggle("hidden", inBattle);
    if (els.clock) els.clock.classList.toggle("hidden", inBattle);
    if (els.btnPause) els.btnPause.classList.toggle("hidden", !inBattle);
    if (els.btnArmyHud) els.btnArmyHud.classList.toggle("hidden", inBattle);
    if (els.btnWorldMap) {
      els.btnWorldMap.classList.toggle("hidden", inBattle);
      els.btnWorldMap.textContent = inWorld ? "Quân khu" : "Bản đồ";
      els.btnWorldMap.classList.toggle("active", inWorld);
    }

    lastHud.mode = mode;
    updateControls();
  }

  function togglePause() {
    var data = window.GameState.data;
    if (data.mode !== "battle") return;
    data.paused = !data.paused;
    updateControls();
    showToast(data.paused ? "Đã tạm dừng" : "Tiếp tục");
  }

  function updateControls() {
    var data = window.GameState.data;
    if (lastHud.paused === data.paused) return;
    lastHud.paused = data.paused;
    if (els.btnPause) {
      els.btnPause.textContent = data.paused ? "▶ Tiếp tục" : "⏸ Tạm dừng";
      els.btnPause.classList.toggle("paused", Boolean(data.paused));
    }
  }

  function getCompactTime() {
    var full = window.GameState.getFormattedTime();
    return full.replace("Ngày ", "N").replace(" - ", " ");
  }

  function update(forceResUpdate) {
    var data = window.GameState.data;
    var res = data.resources;

    if (data.mode !== "battle") {
      var nowMs = Date.now();
      if (forceResUpdate || (nowMs - lastResUpdateMs >= RES_UPDATE_INTERVAL_MS)) {
        lastResUpdateMs = nowMs;
        var m = Math.floor(res.money);
        var s = Math.floor(res.steel);
        var o = Math.floor(res.oil);
        var mp = Math.floor(res.manpower);

        if (m !== lastHud.money && els.money) { lastHud.money = m; els.money.textContent = m.toLocaleString("vi-VN"); }
        if (s !== lastHud.steel && els.steel) { lastHud.steel = s; els.steel.textContent = s.toLocaleString("vi-VN"); }
        if (o !== lastHud.oil && els.oil) { lastHud.oil = o; els.oil.textContent = o.toLocaleString("vi-VN"); }
        if (mp !== lastHud.manpower && els.manpower) { lastHud.manpower = mp; els.manpower.textContent = mp.toLocaleString("vi-VN"); }
      }

      var clk = getCompactTime();
      if (clk !== lastHud.clock && els.clock) {
        lastHud.clock = clk;
        els.clock.textContent = clk;
      }

      var totalArmy = getTotalArmyCount();
      if (totalArmy !== lastHud.totalArmy) {
        lastHud.totalArmy = totalArmy;
        if (els.btnArmyHud) els.btnArmyHud.textContent = "🪖 " + totalArmy;
        if (els.armyHudOverlay && !els.armyHudOverlay.classList.contains("hidden")) renderArmyHud();
      }
    }

    updateControls();
  }

  function showPanel(title, htmlContent) {
    if (!els.panel) return;
    els.panelTitle.textContent = title;
    els.panelBody.innerHTML = htmlContent;
    els.panel.classList.remove("hidden");
  }

  function hidePanel() {
    if (!els.panel) return;
    els.panel.classList.add("hidden");
  }

  function showToast(message) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.classList.remove("hidden");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      els.toast.classList.add("hidden");
    }, 1800);
  }

  return {
    init: init,
    update: update,
    updateModeUI: updateModeUI,
    openIncomeModal: openIncomeModal,
    closeIncomeModal: closeIncomeModal,
    openArmyHud: openArmyHud,
    closeArmyHud: closeArmyHud,
    openSettings: openSettings,
    closeSettings: closeSettings,
    showOfflineReward: showOfflineReward,
    hideOfflineReward: hideOfflineReward,
    showPanel: showPanel,
    hidePanel: hidePanel,
    showToast: showToast
  };
})();
