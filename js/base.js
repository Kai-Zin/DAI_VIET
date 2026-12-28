// Quản lý màn hình Quân khu 3x3: dựng các khu công trình, khuôn mẫu bảng tuyển/chế tạo + hàng đợi + nâng cấp giàn giáo
// Đã dọn sạch toàn bộ nút thử nghiệm (C1-C5, thử giàn giáo, mở khóa thử ICBM)
window.GameBase = (function () {
  var zoneGroups = {};
  var selectedId = null;
  var elapsedSec = 0;
  var panelTickTimer = 0;
  var unitListenerBound = false;

  var BUILDING_ZONES = {
    hq: function () { return window.ZoneHQ; },
    barracks: function () { return window.ZoneBarracks; },
    icbm: function () { return window.ZoneICBM; },
    armor: function () { return window.ZoneArmor; },
    artillery: function () { return window.ZoneArtillery; },
    airfield: function () { return window.ZoneAirfield; },
    logistics: function () { return window.ZoneLogistics; },
    research: function () { return window.ZoneResearch; },
    port: function () { return window.ZonePort; }
  };

  function enter() {
    if (window.GameBattle && window.GameBattle.leave) {
      window.GameBattle.leave();
    }

    window.GameState.data.mode = "base";
    selectedId = null;
    if (window.GameUI && window.GameUI.hidePanel) {
      window.GameUI.hidePanel();
    }

    bindUnitCompletedListener();

    var groundHalf = (window.ZoneGround && window.ZoneGround.LAYOUT)
      ? window.ZoneGround.LAYOUT.GROUND_SIZE / 2
      : 180;

    if (window.Engine3D && window.Engine3D.configureView) {
      window.Engine3D.configureView({
        topDown: false,
        coverBounds: false,
        background: 0x55633e,
        groundHalf: groundHalf,
        maxPanRadius: 85,
        baseSpanX: 160,
        baseSpanY: 92,
        zoom: 1.05,
        maxZoom: 2.6,
        target: { x: 0, z: 0 }
      });
    } else {
      window.Engine3D.setCameraTarget(0, 0);
    }

    rebuildScene();
    window.Engine3D.setClickHandler(onTap);

    if (window.GameUI && window.GameUI.updateModeUI) {
      window.GameUI.updateModeUI();
    }
  }

  function bindUnitCompletedListener() {
    if (unitListenerBound || !window.GameState || !window.GameState.onUnitCompleted) return;
    unitListenerBound = true;

    window.GameState.onUnitCompleted(function (buildingId, unitId, count) {
      var uCfg = window.GameConfig.UNITS[unitId];
      if (!uCfg) return;

      var inBase = window.GameState.data.mode === "base";
      var kind = uCfg.dispatchKind || "truck";

      if (inBase) {
        if (kind === "naval") {
          if (window.ZonePort && window.ZonePort.dispatchShip) {
            window.ZonePort.dispatchShip(unitId);
          }
        } else if (window.TrafficSystem) {
          var targetZone = uCfg.dispatchZone || buildingId;
          if (kind === "squad") {
            window.TrafficSystem.spawnSquad(targetZone);
          } else if (kind === "helicopter" || kind === "plane") {
            window.TrafficSystem.spawnAircraft(kind);
          } else if (kind === "icbm" && window.TrafficSystem.spawnICBMConvoy) {
            window.TrafficSystem.spawnICBMConvoy({ nearGate: true });
          } else {
            window.TrafficSystem.spawnVehicle(kind, targetZone, { forceTransit: false });
          }
        }
      }

      if (window.GameUI) {
        window.GameUI.update();
        var doneMsg = kind === "icbm"
          ? "Chế tạo xong " + count + " " + uCfg.name + "! Đoàn xe ICBM đang chở vào bãi tên lửa."
          : (kind === "naval"
            ? "Hạ thủy xong " + count + " " + uCfg.name + "! Đang từ ngoài khơi tiến vào Quân cảng."
            : "Hoàn thành " + count + " " + uCfg.name + "!");
        window.GameUI.showToast(doneMsg);
      }

      if (inBase && (selectedId === buildingId || selectedId === "hq")) {
        openPanel(selectedId);
      }
    });

    if (window.GameState.onResearchCompleted) {
      window.GameState.onResearchCompleted(function (techId) {
        var techs = window.GameConfig.TECHNOLOGIES || {};
        var tCfg = techs[techId];
        var tName = tCfg ? tCfg.name : techId;
        if (window.GameUI) {
          window.GameUI.update();
          var msg = techId === "icbm"
            ? "Nghiên cứu xong " + tName + "! Đã đáp ứng điều kiện công nghệ cho Khu ICBM."
            : "Nghiên cứu hoàn tất: " + tName + "!";
          window.GameUI.showToast(msg);
        }
        if (window.GameState.data.mode === "base" && (selectedId === "research" || selectedId === "icbm")) {
          openPanel(selectedId);
        }
      });
    }
  }

  function rebuildScene() {
    if (window.UpgradeFX) {
      window.UpgradeFX.clearAll();
    }
    window.Engine3D.clearWorldGroup();
    zoneGroups = {};

    var worldGroup = window.Engine3D.getWorldGroup();

    if (window.ZoneGround) {
      if (window.TrafficSystem) {
        window.TrafficSystem.reset();
      }
      worldGroup.add(window.ZoneGround.build());
    }

    var bIds = Object.keys(BUILDING_ZONES);
    for (var i = 0; i < bIds.length; i++) {
      spawnBuilding(bIds[i]);
    }

    seedInitialTraffic();

    if (selectedId) {
      openPanel(selectedId);
    }
  }

  function seedInitialTraffic() {
    if (!window.TrafficSystem) return;
    if (window.TrafficSystem.seedInitialUnits) {
      window.TrafficSystem.seedInitialUnits();
    }
  }

  function spawnBuilding(id) {
    var worldGroup = window.Engine3D.getWorldGroup();
    if (zoneGroups[id]) {
      worldGroup.remove(zoneGroups[id]);
      if (window.Engine3D && window.Engine3D.disposeObject3D) {
        window.Engine3D.disposeObject3D(zoneGroups[id]);
      }
      delete zoneGroups[id];
    }

    var getter = BUILDING_ZONES[id];
    var zoneMod = getter ? getter() : null;
    if (!zoneMod || !zoneMod.build) return;

    var bldState = window.GameState.data.buildings[id];
    var lv = bldState ? bldState.level : 1;
    var group = zoneMod.build(lv);
    zoneGroups[id] = group;
    worldGroup.add(group);
  }

  function update(dtRealSec) {
    var data = window.GameState.data;
    if (data.mode !== "base") return;

    if (window.UpgradeFX) {
      window.UpgradeFX.update(dtRealSec);
    }

    if (data.paused) return;

    elapsedSec += dtRealSec * data.speed;

    var bIds = Object.keys(BUILDING_ZONES);
    for (var i = 0; i < bIds.length; i++) {
      var mod = BUILDING_ZONES[bIds[i]]();
      if (mod && mod.update) {
        mod.update(elapsedSec);
      }
    }

    if (window.TrafficSystem && window.TrafficSystem.update) {
      window.TrafficSystem.update(dtRealSec);
    }

    if (selectedId) {
      panelTickTimer += dtRealSec;
      if (panelTickTimer >= 0.12) {
        panelTickTimer = 0;
        refreshQueueProgressUI(selectedId);
      }
    }
  }

  function refreshQueueProgressUI(buildingId) {
    if (!window.GameState) return;
    var queue = buildingId === "research"
      ? (window.GameState.getResearchQueue ? window.GameState.getResearchQueue() : [])
      : (window.GameState.getQueue ? window.GameState.getQueue(buildingId) : []);
    if (!queue || queue.length === 0) return;

    var first = queue[0];
    var barEl = document.getElementById("queue-bar-0");
    var timeEl = document.getElementById("queue-time-0");
    if (barEl && first.totalTime > 0) {
      var pct = Math.max(0, Math.min(100, ((first.totalTime - first.remaining) / first.totalTime) * 100));
      barEl.style.width = pct.toFixed(1) + "%";
    }
    if (timeEl) {
      timeEl.textContent = formatDuration(first.remaining);
    }
  }

  function onTap(hits) {
    var foundId = null;
    for (var i = 0; i < hits.length; i++) {
      if (hits[i].object && hits[i].object.userData && hits[i].object.userData.buildingId) {
        foundId = hits[i].object.userData.buildingId;
        break;
      }
    }

    if (foundId) {
      selectedId = foundId;
      openPanel(foundId);
    } else {
      selectedId = null;
      window.GameUI.hidePanel();
    }
  }

  function getUpgradeCost(id) {
    var cfg = window.GameConfig.BUILDINGS[id];
    var bld = window.GameState.data.buildings[id];
    var lv = bld ? bld.level : 1;
    var mult = Math.pow(cfg.costMultiplier || 1.6, lv - 1);
    return {
      money: Math.floor((cfg.baseUpgradeCost.money || 0) * mult),
      steel: Math.floor((cfg.baseUpgradeCost.steel || 0) * mult),
      oil: Math.floor((cfg.baseUpgradeCost.oil || 0) * mult)
    };
  }

  function formatCost(cost) {
    if (!cost) return "Miễn phí";
    var parts = [];
    if (cost.money) parts.push(cost.money + " Tiền");
    if (cost.steel) parts.push(cost.steel + " Thép");
    if (cost.oil) parts.push(cost.oil + " Dầu");
    if (cost.manpower) parts.push(cost.manpower + " Lính");
    return parts.join(", ") || "Miễn phí";
  }

  function multiplyCost(cost, qty) {
    var n = Math.max(1, Math.floor(qty || 1));
    return {
      money: (cost && cost.money ? cost.money : 0) * n,
      steel: (cost && cost.steel ? cost.steel : 0) * n,
      oil: (cost && cost.oil ? cost.oil : 0) * n,
      manpower: (cost && cost.manpower ? cost.manpower : 0) * n
    };
  }

  function formatDuration(sec) {
    var s = Math.max(0, Number(sec) || 0);
    if (s >= 60) {
      var mins = Math.floor(s / 60);
      var rem = Math.ceil(s % 60);
      if (rem === 60) {
        mins++;
        rem = 0;
      }
      return mins + "p " + (rem < 10 ? "0" + rem : rem) + "s";
    }
    return s.toFixed(1) + "s";
  }

  function buildProductionHTML(id, cfg, lv) {
    if (!cfg.units || cfg.units.length === 0) return "";

    var data = window.GameState.data;
    var queue = window.GameState.getQueue(id);
    var maxQueue = cfg.maxQueue || 5;
    var actionLabel = id === "barracks" ? "Tuyển" : "Chế tạo";
    var html = "";

    html += "<div style='margin-top:10px;padding-top:10px;border-top:1px solid rgba(255,255,255,0.15);'>";
    html += "<p style='font-size:13px;color:#93c5fd;margin-bottom:6px;'><b>Hàng đợi (" + queue.length + "/" + maxQueue + "):</b></p>";

    if (queue.length === 0) {
      html += "<p style='font-size:12px;color:#94a3b8;'>Chưa có đơn vị nào trong hàng đợi.</p>";
    } else {
      for (var q = 0; q < queue.length; q++) {
        var item = queue[q];
        var itemQty = Math.max(1, Math.floor(item.count || 1));
        var uInfo = window.GameConfig.UNITS[item.unitId];
        var uName = uInfo ? uInfo.name : item.unitId;
        var pct = q === 0 && item.totalTime > 0
          ? Math.max(0, Math.min(100, ((item.totalTime - item.remaining) / item.totalTime) * 100))
          : 0;

        html += "<div style='background:rgba(15,23,42,0.55);border:1px solid rgba(255,255,255,0.12);border-radius:6px;padding:6px 8px;margin-bottom:5px;'>";
        html += "<div style='display:flex;align-items:center;justify-content:space-between;gap:6px;'>";
        html += "<span style='font-size:13px;font-weight:600;'>" + (q + 1) + ". " + uName + " <span style='color:#fde047;'>×" + itemQty + "</span></span>";
        html += "<div style='display:flex;align-items:center;gap:6px;'>";
        if (q === 0) {
          html += "<span id='queue-time-0' style='font-size:12px;color:#fde047;'>" + formatDuration(item.remaining) + "</span>";
        } else {
          html += "<span style='font-size:12px;color:#94a3b8;'>" + formatDuration(item.totalTime) + "</span>";
        }
        html += "<button class='ctrl-btn btn-cancel-queue' data-qidx='" + q + "' style='min-width:26px;height:24px;padding:0 6px;font-size:12px;' type='button'>✕</button>";
        html += "</div></div>";

        if (q === 0) {
          html += "<div style='height:5px;background:rgba(255,255,255,0.12);border-radius:3px;margin-top:5px;overflow:hidden;'>";
          html += "<div id='queue-bar-0' style='height:100%;width:" + pct.toFixed(1) + "%;background:#38bdf8;'></div>";
          html += "</div>";
        }
        html += "</div>";
      }
    }
    html += "</div>";

    html += "<div style='margin-top:10px;padding-top:10px;border-top:1px solid rgba(255,255,255,0.15);'>";
    html += "<p style='font-size:13px;color:#80ed99;margin-bottom:6px;'><b>" + actionLabel + " đơn vị:</b></p>";

    for (var i = 0; i < cfg.units.length; i++) {
      var uid = cfg.units[i];
      var uCfg = window.GameConfig.UNITS[uid];
      if (!uCfg) continue;

      var count = (data.army && data.army[uid]) ? data.army[uid] : 0;
      var reqLv = uCfg.reqLevel || 1;
      var locked = lv < reqLv;
      var effTime = window.GameState.getEffectiveTrainTime(id, uid);

      html += "<div style='background:rgba(30,41,59,0.55);border:1px solid rgba(255,255,255,0.12);border-radius:8px;padding:8px;margin-bottom:7px;'>";
      html += "<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:3px;'>";
      html += "<b style='font-size:14px;'>" + uCfg.name + "</b>";
      html += "<span style='font-size:12px;color:#80ed99;'>Đang có: <b>" + count + "</b></span>";
      html += "</div>";
      html += "<p style='font-size:12px;color:#cbd5e1;margin-bottom:4px;'>" + (uCfg.description || "") + "</p>";
      html += "<p style='font-size:11px;color:#94a3b8;margin-bottom:5px;'>Đơn giá: " + formatCost(uCfg.cost) + " • " + formatDuration(effTime) + "/đơn vị</p>";

      if (locked) {
        html += "<p style='font-size:12px;color:#f87171;'>Mở khóa khi " + cfg.name + " đạt Cấp " + reqLv + ".</p>";
      } else {
        html += "<div style='display:flex;align-items:center;gap:4px;margin-bottom:6px;'>";
        html += "<button class='ctrl-btn btn-qty-step' data-uid='" + uid + "' data-delta='-1' style='min-width:30px;height:28px;padding:0;font-size:15px;' type='button'>-</button>";
        html += "<input id='qty-input-" + uid + "' class='unit-qty-input' data-uid='" + uid + "' type='number' inputmode='numeric' min='1' max='99' value='1' style='width:54px;height:28px;text-align:center;background:#0f172a;color:#f8fafc;border:1px solid rgba(255,255,255,0.28);border-radius:6px;font-size:13px;font-weight:700;'>";
        html += "<button class='ctrl-btn btn-qty-step' data-uid='" + uid + "' data-delta='1' style='min-width:30px;height:28px;padding:0;font-size:15px;' type='button'>+</button>";
        html += "<button class='ctrl-btn btn-qty-step' data-uid='" + uid + "' data-delta='5' style='min-width:34px;height:28px;padding:0 6px;font-size:12px;' type='button'>+5</button>";
        html += "<button class='ctrl-btn btn-qty-max' data-uid='" + uid + "' style='flex:1;min-width:44px;height:28px;padding:0 6px;font-size:12px;' type='button'>Tối đa</button>";
        html += "</div>";

        html += "<p id='unit-preview-" + uid + "' style='font-size:12px;color:#fde68a;margin-bottom:6px;'>Tổng: " + formatCost(uCfg.cost) + " • Chờ: <b>" + formatDuration(effTime) + "</b></p>";
        html += "<button id='btn-train-" + uid + "' class='ctrl-btn active btn-train-unit' data-uid='" + uid + "' style='width:100%;font-size:13px;' type='button'>" + actionLabel + " 1 " + uCfg.name + "</button>";
      }
      html += "</div>";
    }

    html += "</div>";
    return html;
  }

  function buildResearchHTML(cfg, lv) {
    var techs = window.GameConfig.TECHNOLOGIES || {};
    var techKeys = Object.keys(techs);
    var rq = window.GameState.getResearchQueue ? window.GameState.getResearchQueue() : [];
    var maxQ = cfg.maxQueue || 3;
    var html = "";

    html += "<div style='margin-top:10px;padding-top:10px;border-top:1px solid rgba(255,255,255,0.15);'>";
    html += "<p style='font-size:13px;color:#93c5fd;margin-bottom:6px;'><b>Đang nghiên cứu (" + rq.length + "/" + maxQ + "):</b></p>";

    if (rq.length === 0) {
      html += "<p style='font-size:12px;color:#94a3b8;'>Chưa có đề tài nghiên cứu nào đang chạy.</p>";
    } else {
      for (var q = 0; q < rq.length; q++) {
        var item = rq[q];
        var tInfo = techs[item.techId];
        var tName = tInfo ? tInfo.name : item.techId;
        var pct = q === 0 && item.totalTime > 0
          ? Math.max(0, Math.min(100, ((item.totalTime - item.remaining) / item.totalTime) * 100))
          : 0;

        html += "<div style='background:rgba(15,23,42,0.55);border:1px solid rgba(255,255,255,0.12);border-radius:6px;padding:6px 8px;margin-bottom:5px;'>";
        html += "<div style='display:flex;align-items:center;justify-content:space-between;gap:6px;'>";
        html += "<span style='font-size:13px;font-weight:600;'>" + (q + 1) + ". " + tName + "</span>";
        html += "<div style='display:flex;align-items:center;gap:6px;'>";
        if (q === 0) {
          html += "<span id='queue-time-0' style='font-size:12px;color:#fde047;'>" + formatDuration(item.remaining) + "</span>";
        } else {
          html += "<span style='font-size:12px;color:#94a3b8;'>" + formatDuration(item.totalTime) + "</span>";
        }
        html += "<button class='ctrl-btn btn-cancel-research' data-ridx='" + q + "' style='min-width:26px;height:24px;padding:0 6px;font-size:12px;' type='button'>✕</button>";
        html += "</div></div>";

        if (q === 0) {
          html += "<div style='height:5px;background:rgba(255,255,255,0.12);border-radius:3px;margin-top:5px;overflow:hidden;'>";
          html += "<div id='queue-bar-0' style='height:100%;width:" + pct.toFixed(1) + "%;background:#38bdf8;'></div>";
          html += "</div>";
        }
        html += "</div>";
      }
    }
    html += "</div>";

    html += "<div style='margin-top:10px;padding-top:10px;border-top:1px solid rgba(255,255,255,0.15);'>";
    html += "<p style='font-size:13px;color:#80ed99;margin-bottom:6px;'><b>Danh mục công nghệ vũ khí:</b></p>";

    for (var i = 0; i < techKeys.length; i++) {
      var tid = techKeys[i];
      var tCfg = techs[tid];
      var done = window.GameState.isTechResearched(tid);
      var queued = window.GameState.isTechQueued(tid);
      var reqLv = tCfg.reqLevel || 1;
      var locked = lv < reqLv;
      var effTime = window.GameState.getEffectiveResearchTime(tid);

      html += "<div style='background:rgba(30,41,59,0.55);border:1px solid rgba(255,255,255,0.12);border-radius:8px;padding:8px;margin-bottom:7px;'>";
      html += "<div style='display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:3px;'>";
      html += "<b style='font-size:13px;'>" + tCfg.name + "</b>";
      if (done) {
        html += "<span style='font-size:11px;color:#80ed99;font-weight:700;'>Đã xong</span>";
      } else if (queued) {
        html += "<span style='font-size:11px;color:#fde047;font-weight:700;'>Đang chờ</span>";
      } else {
        html += "<span style='font-size:11px;color:#93c5fd;'>Cấp " + reqLv + "</span>";
      }
      html += "</div>";
      html += "<p style='font-size:12px;color:#cbd5e1;margin-bottom:5px;'>" + (tCfg.description || "") + "</p>";

      if (!done && !queued) {
        html += "<p style='font-size:11px;color:#fde68a;margin-bottom:6px;'>Chi phí: " + formatCost(tCfg.cost) + " • Thời gian: <b>" + formatDuration(effTime) + "</b></p>";
        if (locked) {
          html += "<p style='font-size:12px;color:#f87171;'>Mở khóa khi Viện nghiên cứu đạt Cấp " + reqLv + ".</p>";
        } else {
          html += "<button class='ctrl-btn active btn-start-research' data-tid='" + tid + "' style='width:100%;font-size:13px;' type='button'>Nghiên cứu</button>";
        }
      }
      html += "</div>";
    }

    html += "</div>";
    return html;
  }

  function openPanel(id) {
    var cfg = window.GameConfig.BUILDINGS[id];
    if (!cfg) return;

    var data = window.GameState.data;
    var bld = data.buildings[id] || { level: 1 };
    var lv = bld.level;
    var isMax = lv >= cfg.maxLevel;
    var cost = getUpgradeCost(id);
    var unlocked = window.GameState.isBuildingUnlocked ? window.GameState.isBuildingUnlocked(id) : true;

    var html = "<p style='color:#cbd5e1;margin-bottom:8px;font-size:13px;'>" + cfg.description + "</p>";
    html += "<p style='margin-bottom:6px;'><b>Cấp hiện tại:</b> " + lv + " / " + cfg.maxLevel + "</p>";

    if (id === "hq") {
      var rates = window.GameState.getProductionRates();
      var limits = window.GameState.getStorageLimits();
      var cpLim = window.GameState.getCommandPointLimit ? window.GameState.getCommandPointLimit() : 30;
      var totalInf = (data.army.infantry || 0) + (data.army.commando || 0) + (data.army.engineer || 0);
      html += "<p style='font-size:13px;'>Thu nhập Tiền: <b>+" + rates.money.toFixed(1) + "/giây</b></p>";
      html += "<p style='font-size:13px;'>Kho Tiền tối đa: <b>" + limits.money + "</b></p>";
      html += "<p style='font-size:13px;'>Giới hạn Điểm chỉ huy: <b style='color:#fde68a;'>" + cpLim + " ĐCH</b></p>";
      html += "<p style='margin-top:6px;color:#80ed99;font-size:13px;'>Tổng quân bộ binh: <b>" + totalInf + "</b></p>";
    } else if (id === "barracks") {
      var brkRate = lv * (cfg.manpowerPerSecPerLevel || 0.8);
      var speedPct = Math.round((window.GameState.getBuildingSpeedMultiplier("barracks") - 1) * 100);
      html += "<p style='font-size:13px;'>Hồi nhân lực: <b>+" + brkRate.toFixed(1) + " Lính/giây</b></p>";
      html += "<p style='font-size:13px;'>Tốc độ huấn luyện: <b>+" + speedPct + "%</b></p>";
    } else if (id === "icbm") {
      var cap = window.GameState.getBuildingUnitCapacity("icbm");
      var stored = (data.army && data.army.icbm_missile) ? data.army.icbm_missile : 0;
      var icbmSpeedPct = Math.round((window.GameState.getBuildingSpeedMultiplier("icbm") - 1) * 100);
      html += "<p style='font-size:13px;'>Tên lửa ICBM trong kho: <b style='color:#80ed99;'>" + stored + " / " + cap + "</b></p>";
      html += "<p style='font-size:13px;'>Tốc độ chế tạo: <b>+" + icbmSpeedPct + "%</b></p>";
    } else if (id === "armor") {
      var armorSpeedPct = Math.round((window.GameState.getBuildingSpeedMultiplier("armor") - 1) * 100);
      var totalArmor = (data.army.apc || 0) + (data.army.tank || 0) + (data.army.heavy_tank || 0);
      html += "<p style='font-size:13px;'>Tổng lực lượng cơ giới: <b style='color:#80ed99;'>" + totalArmor + "</b></p>";
      html += "<p style='font-size:13px;'>Tốc độ chế tạo: <b>+" + armorSpeedPct + "%</b></p>";
    } else if (id === "artillery") {
      var artSpeedPct = Math.round((window.GameState.getBuildingSpeedMultiplier("artillery") - 1) * 100);
      var totalArt = (data.army.howitzer || 0) + (data.army.aa_gun || 0) + (data.army.spg || 0) + (data.army.mlrs || 0);
      html += "<p style='font-size:13px;'>Tổng hỏa lực pháo binh: <b style='color:#80ed99;'>" + totalArt + "</b></p>";
      html += "<p style='font-size:13px;'>Tốc độ chế tạo: <b>+" + artSpeedPct + "%</b></p>";
    } else if (id === "airfield") {
      var airSpeedPct = Math.round((window.GameState.getBuildingSpeedMultiplier("airfield") - 1) * 100);
      var totalAir = (data.army.uav || 0) + (data.army.helicopter || 0) + (data.army.fighter || 0);
      html += "<p style='font-size:13px;'>Tổng lực lượng không quân: <b style='color:#80ed99;'>" + totalAir + "</b></p>";
      html += "<p style='font-size:13px;'>Tốc độ chế tạo: <b>+" + airSpeedPct + "%</b></p>";
    } else if (id === "logistics") {
      var sb = cfg.storageBonusPerLevel || {};
      var totalLogVeh = (data.army.supply_truck || 0) + (data.army.fuel_tanker || 0);
      var logSteelRate = lv * (cfg.steelPerSecPerLevel || 0);
      var logOilRate = lv * (cfg.oilPerSecPerLevel || 0);
      html += "<p style='font-size:13px;'>Tăng sức chứa: <b style='color:#80ed99;'>+" + (lv * (sb.money || 0)) + " Tiền, +" + (lv * (sb.steel || 0)) + " Thép, +" + (lv * (sb.oil || 0)) + " Dầu, +" + (lv * (sb.manpower || 0)) + " Lính</b></p>";
      html += "<p style='font-size:13px;'>Cung ứng thêm: <b>+" + logSteelRate.toFixed(1) + " Thép/s, +" + logOilRate.toFixed(1) + " Dầu/s</b></p>";
      html += "<p style='font-size:13px;'>Đội xe hậu cần: <b style='color:#80ed99;'>" + totalLogVeh + "</b></p>";
    } else if (id === "research") {
      var resSpeedPct = Math.round((window.GameState.getBuildingSpeedMultiplier("research") - 1) * 100);
      var allTechs = Object.keys(window.GameConfig.TECHNOLOGIES || {});
      var doneCount = 0;
      for (var tk = 0; tk < allTechs.length; tk++) {
        if (window.GameState.isTechResearched(allTechs[tk])) doneCount++;
      }
      html += "<p style='font-size:13px;'>Công nghệ đã hoàn thành: <b style='color:#80ed99;'>" + doneCount + " / " + allTechs.length + "</b></p>";
      html += "<p style='font-size:13px;'>Tốc độ nghiên cứu: <b>+" + resSpeedPct + "%</b></p>";
    } else if (id === "port") {
      var portSpeedPct = Math.round((window.GameState.getBuildingSpeedMultiplier("port") - 1) * 100);
      var totalNavy = (data.army.landing_craft || 0) + (data.army.patrol_boat || 0) + (data.army.warship || 0) + (data.army.submarine || 0) + (data.army.destroyer || 0);
      html += "<p style='font-size:13px;'>Tổng hạm đội hải quân: <b style='color:#80ed99;'>" + totalNavy + "</b></p>";
      html += "<p style='font-size:13px;'>Tốc độ đóng tàu: <b>+" + portSpeedPct + "%</b></p>";
    }

    if (!unlocked) {
      var hqLv = data.buildings.hq ? data.buildings.hq.level : 1;
      var hasRes = Boolean(data.research && data.research[cfg.reqResearch]);
      html += "<div style='margin-top:10px;padding:10px;background:rgba(127,29,29,0.35);border:1px solid rgba(248,113,113,0.45);border-radius:8px;'>";
      html += "<p style='color:#fca5a5;font-weight:700;font-size:13px;margin-bottom:6px;'>Công trình đang khóa</p>";
      if (cfg.reqHQLevel) {
        html += "<p style='font-size:12px;color:" + (hqLv >= cfg.reqHQLevel ? "#80ed99" : "#fde68a") + ";'>• Sở chỉ huy Cấp " + cfg.reqHQLevel + " (hiện: Cấp " + hqLv + ")</p>";
      }
      if (cfg.reqResearch) {
        html += "<p style='font-size:12px;color:" + (hasRes ? "#80ed99" : "#fde68a") + ";'>• Hoàn thành nghiên cứu tên lửa đạn đạo tại Viện nghiên cứu</p>";
      }
      html += "</div>";
    } else {
      if (id === "research") {
        html += buildResearchHTML(cfg, lv);
      } else {
        html += buildProductionHTML(id, cfg, lv);
      }

      html += "<div style='margin-top:10px;padding-top:10px;border-top:1px solid rgba(255,255,255,0.15);'>";
      var isUpgradingNow = window.UpgradeFX && window.UpgradeFX.isUpgrading(id);
      if (isUpgradingNow) {
        html += "<p style='color:#fde047;font-size:13px;'>Đang thi công nâng cấp công trình...</p>";
      } else if (isMax) {
        html += "<p style='color:#80ed99;font-size:13px;'><b>Đã đạt cấp tối đa (Cấp " + cfg.maxLevel + ").</b></p>";
      } else {
        html += "<p style='font-size:12px;color:#cbd5e1;margin-bottom:6px;'>Nâng lên Cấp " + (lv + 1) + ": " + formatCost(cost) + "</p>";
        html += "<button id='btn-upgrade-bld' class='ctrl-btn active' style='width:100%;font-size:13px;' type='button'>Nâng cấp lên Cấp " + (lv + 1) + "</button>";
      }
      html += "</div>";
    }

    window.GameUI.showPanel(cfg.name + " (Cấp " + lv + ")", html);
    bindPanelEvents(id);
  }

  function bindPanelEvents(id) {
    var btnUpgrade = document.getElementById("btn-upgrade-bld");
    if (btnUpgrade) {
      btnUpgrade.addEventListener("click", function () {
        upgradeBuilding(id);
      });
    }

    var actionLabel = id === "barracks" ? "Tuyển" : "Chế tạo";
    function syncUnitQtyPreview(uid, newQty) {
      var uCfg = window.GameConfig.UNITS[uid];
      if (!uCfg) return 1;
      var q = Math.floor(Number(newQty) || 1);
      if (q < 1) q = 1;
      if (q > 99) q = 99;

      var inputEl = document.getElementById("qty-input-" + uid);
      if (inputEl && parseInt(inputEl.value, 10) !== q) {
        inputEl.value = q;
      }

      var effTime = window.GameState.getEffectiveTrainTime(id, uid);
      var totalCost = multiplyCost(uCfg.cost, q);
      var previewEl = document.getElementById("unit-preview-" + uid);
      if (previewEl) {
        previewEl.innerHTML = "Tổng: " + formatCost(totalCost) + " • Chờ: <b>" + formatDuration(effTime * q) + "</b>";
      }

      var btnEl = document.getElementById("btn-train-" + uid);
      if (btnEl) {
        btnEl.textContent = actionLabel + " " + q + " " + uCfg.name;
      }
      return q;
    }

    var qtyInputs = document.querySelectorAll(".unit-qty-input");
    for (var qi = 0; qi < qtyInputs.length; qi++) {
      qtyInputs[qi].addEventListener("input", function () {
        var uid = this.getAttribute("data-uid");
        var parsed = parseInt(this.value, 10);
        if (!isNaN(parsed) && parsed >= 1) {
          syncUnitQtyPreview(uid, parsed);
        }
      });
      qtyInputs[qi].addEventListener("change", function () {
        var uid = this.getAttribute("data-uid");
        syncUnitQtyPreview(uid, this.value);
      });
    }

    var stepBtns = document.querySelectorAll(".btn-qty-step");
    for (var sb = 0; sb < stepBtns.length; sb++) {
      stepBtns[sb].addEventListener("click", function () {
        var uid = this.getAttribute("data-uid");
        var delta = parseInt(this.getAttribute("data-delta"), 10) || 0;
        var inputEl = document.getElementById("qty-input-" + uid);
        var cur = inputEl ? (parseInt(inputEl.value, 10) || 1) : 1;
        syncUnitQtyPreview(uid, cur + delta);
      });
    }

    var maxBtns = document.querySelectorAll(".btn-qty-max");
    for (var mb = 0; mb < maxBtns.length; mb++) {
      maxBtns[mb].addEventListener("click", function () {
        var uid = this.getAttribute("data-uid");
        var maxQty = window.GameState.getMaxTrainableCount
          ? window.GameState.getMaxTrainableCount(id, uid)
          : 1;
        syncUnitQtyPreview(uid, maxQty);
      });
    }

    var trainBtns = document.querySelectorAll(".btn-train-unit");
    for (var i = 0; i < trainBtns.length; i++) {
      trainBtns[i].addEventListener("click", function () {
        var uid = this.getAttribute("data-uid");
        var inputEl = document.getElementById("qty-input-" + uid);
        var qty = syncUnitQtyPreview(uid, inputEl ? inputEl.value : 1);
        var res = window.GameState.enqueueUnit(id, uid, qty);
        if (!res.ok) {
          window.GameUI.showToast(res.reason || "Không thể thực hiện!");
          return;
        }
        window.GameUI.update();
        openPanel(id);
      });
    }

    var cancelBtns = document.querySelectorAll(".btn-cancel-queue");
    for (var c = 0; c < cancelBtns.length; c++) {
      cancelBtns[c].addEventListener("click", function () {
        var qIdx = parseInt(this.getAttribute("data-qidx"), 10);
        if (window.GameState.cancelQueueItem(id, qIdx)) {
          window.GameUI.update();
          window.GameUI.showToast("Đã hủy và hoàn trả tài nguyên.");
          openPanel(id);
        }
      });
    }

    var resStartBtns = document.querySelectorAll(".btn-start-research");
    for (var rs = 0; rs < resStartBtns.length; rs++) {
      resStartBtns[rs].addEventListener("click", function () {
        var tid = this.getAttribute("data-tid");
        var res = window.GameState.enqueueResearch(tid);
        if (!res.ok) {
          window.GameUI.showToast(res.reason || "Không thể nghiên cứu!");
          return;
        }
        window.GameUI.update();
        openPanel(id);
      });
    }

    var resCancelBtns = document.querySelectorAll(".btn-cancel-research");
    for (var rc = 0; rc < resCancelBtns.length; rc++) {
      resCancelBtns[rc].addEventListener("click", function () {
        var rIdx = parseInt(this.getAttribute("data-ridx"), 10);
        if (window.GameState.cancelResearchItem(rIdx)) {
          window.GameUI.update();
          window.GameUI.showToast("Đã hủy nghiên cứu và hoàn trả tài nguyên.");
          openPanel(id);
        }
      });
    }
  }

  function runBuildingUpgradeAnimation(id, nextLv) {
    var cfg = window.GameConfig.BUILDINGS[id];
    if (!cfg) return;

    if (!window.UpgradeFX) {
      window.GameState.data.buildings[id].level = nextLv;
      spawnBuilding(id);
      window.GameUI.update();
      if (selectedId === id) openPanel(id);
      return;
    }

    var sc = cfg.scaffold || {
      x: cfg.position ? cfg.position.x : 0,
      z: cfg.position ? cfg.position.z : 0,
      width: 14,
      height: 6.5,
      depth: 10
    };

    window.GameUI.showToast("Đang dựng giàn giáo " + cfg.name + " lên Cấp " + nextLv + "...");
    window.UpgradeFX.start({
      id: id,
      x: sc.x,
      z: sc.z,
      width: sc.width,
      height: sc.height,
      depth: sc.depth,
      duration: 2.4,
      onComplete: function () {
        window.GameState.data.buildings[id].level = nextLv;
        spawnBuilding(id);
        window.GameUI.update();
        if (selectedId === id) openPanel(id);
        window.GameUI.showToast("Hoàn thành " + cfg.name + " Cấp " + nextLv + "!");
      }
    });

    if (selectedId === id) openPanel(id);
  }

  function upgradeBuilding(id) {
    var cfg = window.GameConfig.BUILDINGS[id];
    var bld = window.GameState.data.buildings[id];
    if (!cfg || !bld || bld.level >= cfg.maxLevel) return;
    if (window.UpgradeFX && window.UpgradeFX.isUpgrading(id)) return;
    if (window.GameState.isBuildingUnlocked && !window.GameState.isBuildingUnlocked(id)) {
      window.GameUI.showToast("Công trình chưa được mở khóa!");
      return;
    }

    if (id !== "hq" && id !== "icbm" && bld.level >= window.GameState.data.buildings.hq.level) {
      window.GameUI.showToast("Cần nâng cấp Sở chỉ huy trước!");
      return;
    }

    var cost = getUpgradeCost(id);
    if (!window.GameState.spendResources(cost)) {
      window.GameUI.showToast("Không đủ tài nguyên để nâng cấp!");
      return;
    }

    window.GameUI.update();
    runBuildingUpgradeAnimation(id, bld.level + 1);
  }

  return {
    enter: enter,
    rebuildScene: rebuildScene,
    update: update
  };
})();