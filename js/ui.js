// Quản lý giao diện tối ưu cho điện thoại (màn hình ngang cảm ứng) và PC:
// - Thanh tài nguyên có biểu tượng, đồng hồ, nút Tạm dừng (chỉ hiện trong trận đánh)
// - Nút HUD Quản lý Quân đội (tổng hợp số lượng lính toàn binh chủng)
// - Nút chuyển qua lại giữa Quân khu và Bản đồ thế giới
// - Hộp Cài đặt (Âm thanh + Phiên bản/Kiểm tra cập nhật + Xóa dữ liệu xác nhận 2 lần) & Thu nhập ngoại tuyến
window.GameUI = (function () {
  var els = {};
  var toastTimer = null;
  var onAfterLoad = null;
  var clickSoundBound = false;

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
    els.btnResetSave = document.getElementById("btn-reset-save");

    els.offlineOverlay = document.getElementById("offline-reward-overlay");
    els.offlineDuration = document.getElementById("offline-duration-text");
    els.offlineGains = document.getElementById("offline-gains-list");
    els.btnClaimOffline = document.getElementById("btn-claim-offline");

    els.panel = document.getElementById("action-panel");
    els.panelTitle = document.getElementById("panel-title");
    els.panelBody = document.getElementById("panel-body");
    els.btnClosePanel = document.getElementById("btn-close-panel");
    els.toast = document.getElementById("toast");

    bindEvents();
    syncAudioSettingsUI();
    updateModeUI();
    update();
  }

  function getTotalArmyCount() {
    var army = (window.GameState && window.GameState.data && window.GameState.data.army) || {};
    var keys = Object.keys(army);
    var total = 0;
    for (var i = 0; i < keys.length; i++) {
      total += Math.max(0, Math.floor(army[keys[i]] || 0));
    }
    return total;
  }

  function renderArmyHud() {
    if (!els.armyHudBody || !els.armyHudSummary) return;
    var unitsCfg = (window.GameConfig && window.GameConfig.UNITS) || {};
    var army = (window.GameState && window.GameState.data && window.GameState.data.army) || {};
    var unitIds = Object.keys(unitsCfg);

    var totalUnits = 0;
    var totalCp = 0;
    var branchMap = {};
    for (var b = 0; b < ARMY_BRANCHES.length; b++) {
      branchMap[ARMY_BRANCHES[b].id] = [];
    }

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
      branchMap[bKey].push({
        id: uid,
        name: uCfg.name || uid,
        qty: qty
      });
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
    if (els.armyHudOverlay) {
      els.armyHudOverlay.classList.remove("hidden");
    }
  }

  function closeArmyHud() {
    if (els.armyHudOverlay) {
      els.armyHudOverlay.classList.add("hidden");
    }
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
    if (els.valSfxVol) {
      els.valSfxVol.textContent = sfxPct + "%";
    }

    if (els.btnToggleMusic) {
      els.btnToggleMusic.textContent = s.musicEnabled ? "Bật" : "Tắt";
      els.btnToggleMusic.classList.toggle("active", Boolean(s.musicEnabled));
    }
    if (els.sliderMusicVol) {
      els.sliderMusicVol.value = String(musPct);
      els.sliderMusicVol.disabled = !s.musicEnabled;
    }
    if (els.valMusicVol) {
      els.valMusicVol.textContent = musPct + "%";
    }
  }

  function openSettings() {
    syncAudioSettingsUI();
    if (els.settingsOverlay) {
      els.settingsOverlay.classList.remove("hidden");
    }
  }

  function closeSettings() {
    if (els.settingsOverlay) {
      els.settingsOverlay.classList.add("hidden");
    }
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
    if (!report || !report.gained || !els.offlineOverlay) return;
    var g = report.gained;

    if (els.offlineDuration) {
      var text = "Bạn đã vắng mặt " + formatOfflineDuration(report.elapsedSec) + ".";
      if (report.wasCapped) {
        text += " Đã tính tối đa 4 giờ (hiệu suất 50%):";
      } else {
        text += " Thu nhập ngoại tuyến (hiệu suất 50%):";
      }
      els.offlineDuration.textContent = text;
    }

    if (els.offlineGains) {
      var items = [];
      if (g.money > 0) items.push("<div class='offline-gain-item'>🪙 +" + g.money + "</div>");
      if (g.steel > 0) items.push("<div class='offline-gain-item'>🔩 +" + g.steel + "</div>");
      if (g.oil > 0) items.push("<div class='offline-gain-item'>🛢️ +" + g.oil + "</div>");
      if (g.manpower > 0) items.push("<div class='offline-gain-item'>👥 +" + g.manpower + "</div>");
      els.offlineGains.innerHTML = items.join("");
    }

    els.offlineOverlay.classList.remove("hidden");
  }

  function hideOfflineReward() {
    if (els.offlineOverlay) {
      els.offlineOverlay.classList.add("hidden");
    }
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

    if (els.btnPause) {
      els.btnPause.addEventListener("click", togglePause);
    }

    if (els.btnArmyHud) {
      els.btnArmyHud.addEventListener("click", openArmyHud);
    }
    if (els.btnCloseArmyHud) {
      els.btnCloseArmyHud.addEventListener("click", closeArmyHud);
    }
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
          if (window.GameBase && window.GameBase.enter) {
            window.GameBase.enter();
          }
        } else {
          if (window.WorldMap && window.WorldMap.enter) {
            window.WorldMap.enter();
          }
        }
      });
    }

    if (els.btnSettings) {
      els.btnSettings.addEventListener("click", openSettings);
    }
    if (els.btnCloseSettings) {
      els.btnCloseSettings.addEventListener("click", closeSettings);
    }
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
        update();
        showToast("Đã đặt lại dữ liệu về ban đầu!");
      });
    }

    if (els.btnClaimOffline) {
      els.btnClaimOffline.addEventListener("click", hideOfflineReward);
    }

    if (els.btnClosePanel) {
      els.btnClosePanel.addEventListener("click", hidePanel);
    }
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
    }

    if (els.resourcesBar) {
      els.resourcesBar.classList.toggle("hidden", inBattle);
    }
    if (els.clock) {
      els.clock.classList.toggle("hidden", inBattle);
    }
    if (els.btnPause) {
      els.btnPause.classList.toggle("hidden", !inBattle);
    }
    if (els.btnArmyHud) {
      els.btnArmyHud.classList.toggle("hidden", inBattle);
    }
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
    showToast(data.paused ? "Đã tạm dừng trận đánh" : "Tiếp tục trận đánh");
  }

  function updateControls() {
    var data = window.GameState.data;
    if (lastHud.paused === data.paused) return;
    lastHud.paused = data.paused;

    if (els.btnPause) {
      if (data.paused) {
        els.btnPause.textContent = "▶ Tiếp tục";
        els.btnPause.classList.add("paused");
      } else {
        els.btnPause.textContent = "⏸ Tạm dừng";
        els.btnPause.classList.remove("paused");
      }
    }
  }

  function getCompactTime() {
    var full = window.GameState.getFormattedTime();
    return full.replace("Ngày ", "N").replace(" - ", " ");
  }

  function update() {
    var data = window.GameState.data;
    var res = data.resources;

    if (data.mode !== "battle") {
      var m = Math.floor(res.money);
      var s = Math.floor(res.steel);
      var o = Math.floor(res.oil);
      var mp = Math.floor(res.manpower);
      var clk = getCompactTime();
      var totalArmy = getTotalArmyCount();

      if (m !== lastHud.money && els.money) {
        lastHud.money = m;
        els.money.textContent = m;
      }
      if (s !== lastHud.steel && els.steel) {
        lastHud.steel = s;
        els.steel.textContent = s;
      }
      if (o !== lastHud.oil && els.oil) {
        lastHud.oil = o;
        els.oil.textContent = o;
      }
      if (mp !== lastHud.manpower && els.manpower) {
        lastHud.manpower = mp;
        els.manpower.textContent = mp;
      }
      if (clk !== lastHud.clock && els.clock) {
        lastHud.clock = clk;
        els.clock.textContent = clk;
      }
      if (totalArmy !== lastHud.totalArmy) {
        lastHud.totalArmy = totalArmy;
        if (els.btnArmyHud) {
          els.btnArmyHud.textContent = "🪖 " + totalArmy;
        }
        if (els.armyHudOverlay && !els.armyHudOverlay.classList.contains("hidden")) {
          renderArmyHud();
        }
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
    }, 2200);
  }

  return {
    init: init,
    update: update,
    updateModeUI: updateModeUI,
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
