// Giao diện & Điều khiển Chính thức cho chế độ "Mặt Trận" (v1.0.35):
// - Trên: 1 dải mỏng căn phải (né hoàn toàn Bản đồ nhỏ 16% ở góc trên-trái) gồm Sĩ khí 2 phe, 5 chấm thị trấn, Đồng hồ, Điểm tiếp tế, Tạm dừng, Thoát
// - Cạnh trái (giữa): Chân dung tướng nhỏ (52x52dp) chạm mở kỹ năng UAV / Pháo kích / Kéo chọn nhiều
// - Đáy trái: 4 lệnh Tiến / Giữ / Xung phong / Rút — CHỈ HIỆN KHI ĐÃ CHỌN TIỂU ĐỘI
// - Đáy phải: 1 nút "🪖 Gọi quân" duy nhất, chạm mới xổ ra khay thẻ gọi quân & dựng tiền đồn
// - Mọi nút chạm tối thiểu 48dp, chừa tai thỏ (safe-area-inset), chặn sự kiện chạm lan xuống bản đồ 3D
// - Màn chuẩn bị & Màn thắng/thua chấm 3 sao, thưởng, Chơi lại, Thoát (đã gỡ toàn bộ nút thử & FPS)
window.FrontlineControlsHud = (function () {
  var hudTop = null;
  var ordersBar = null;
  var recruitWrap = null;
  var recruitTray = null;
  var recruitToggleBtn = null;
  var generalWrap = null;
  var generalDrawer = null;
  var briefingOverlay = null;
  var resultOverlay = null;
  var marqueeOverlay = null;
  var marqueeBox = null;

  var paused = false;
  var boxSelectMode = false;
  var recruitOpen = false;
  var generalOpen = false;
  var activeOrderMode = "advance"; // "advance" | "hold" | "charge" | "retreat"
  var pendingPlacement = null; // null | "outpost" | "uav" | "artillery"
  var dragStart = null;
  var exitConfirmAt = 0;

  var callbacks = {
    onStartMatch: null,
    onExit: null
  };

  function D() { return window.FrontlineMapData; }
  function C() { return window.FrontlineCombat; }
  function R() { return window.FrontlineRules; }
  function CFG() { return (window.GameConfig && window.GameConfig.FRONTLINE) || {}; }

  // Chặn toàn bộ thao tác chạm/kéo/cuộn trên HUD để không bị nhầm với kéo/zoom bản đồ 3D hay chọn quân
  function blockCanvasPropagation(el) {
    if (!el) return;
    var evts = ["touchstart", "touchmove", "touchend", "touchcancel", "mousedown", "mousemove", "mouseup", "wheel", "pointerdown"];
    for (var i = 0; i < evts.length; i++) {
      el.addEventListener(evts[i], function (e) { e.stopPropagation(); }, { passive: false });
    }
  }

  function init(cbs) {
    clear();
    callbacks = cbs || {};
    paused = false;
    boxSelectMode = false;
    recruitOpen = false;
    generalOpen = false;
    activeOrderMode = "advance";
    pendingPlacement = null;
    exitConfirmAt = 0;

    buildTopHud();
    buildGeneralBar();
    buildOrdersBar();
    buildRecruitCorner();
    buildMarqueeLayer();
    syncOrdersVisibility();
  }

  function clear() {
    paused = false;
    boxSelectMode = false;
    recruitOpen = false;
    generalOpen = false;
    pendingPlacement = null;
    dragStart = null;
    var els = [hudTop, ordersBar, recruitWrap, generalWrap, briefingOverlay, resultOverlay, marqueeOverlay];
    for (var i = 0; i < els.length; i++) {
      if (els[i] && els[i].parentNode) els[i].parentNode.removeChild(els[i]);
    }
    hudTop = null; ordersBar = null; recruitWrap = null; recruitTray = null; recruitToggleBtn = null;
    generalWrap = null; generalDrawer = null;
    briefingOverlay = null; resultOverlay = null; marqueeOverlay = null; marqueeBox = null;
  }

  // ===================== 1. CHỌN TIỂU ĐỘI & KÉO VÒNG CHỌN NHIỀU =====================
  function clearSelection() {
    var all = C() ? C().getUnits() : [];
    for (var i = 0; i < all.length; i++) {
      all[i].selected = false;
      if (all[i].selRing) all[i].selRing.visible = false;
    }
    syncOrdersVisibility();
  }

  function getSelectedUnits() {
    var all = C() ? C().getUnits() : [];
    var out = [];
    for (var i = 0; i < all.length; i++) {
      if (all[i].alive && !all[i].surrendered && all[i].team === "player" && all[i].selected) out.push(all[i]);
    }
    return out;
  }

  function syncOrdersVisibility() {
    if (!ordersBar) return;
    var hasSel = getSelectedUnits().length > 0;
    ordersBar.style.display = hasSel ? "flex" : "none";
  }

  function selectSquadOf(unit, additive) {
    if (!additive) clearSelection();
    var all = C().getUnits();
    var cnt = 0;
    for (var i = 0; i < all.length; i++) {
      var u = all[i];
      if (!u.alive || u.surrendered || u.team !== "player") continue;
      if (u.squadId === unit.squadId) {
        u.selected = true;
        if (u.selRing) u.selRing.visible = true;
        cnt++;
      }
    }
    syncOrdersVisibility();
    if (window.GameUI) {
      var nm = unit.kind === "tank" ? "Xe tăng" : (unit.kind === "commando" ? "Tiểu đội Đặc công" : "Tiểu đội Bộ binh");
      window.GameUI.showToast("🎯 Đã chọn " + nm + " (" + cnt + ")");
    }
  }

  function buildMarqueeLayer() {
    marqueeOverlay = document.createElement("div");
    marqueeOverlay.style.cssText = "position:fixed;inset:0;z-index:55;display:none;touch-action:none;cursor:crosshair;";
    marqueeBox = document.createElement("div");
    marqueeBox.style.cssText = "position:absolute;border:2px solid #fde047;background:rgba(250,204,21,0.18);display:none;pointer-events:none;";
    marqueeOverlay.appendChild(marqueeBox);
    document.body.appendChild(marqueeOverlay);

    marqueeOverlay.addEventListener("pointerdown", function (e) {
      e.stopPropagation();
      dragStart = { x: e.clientX, y: e.clientY };
      marqueeBox.style.left = e.clientX + "px";
      marqueeBox.style.top = e.clientY + "px";
      marqueeBox.style.width = "0px";
      marqueeBox.style.height = "0px";
      marqueeBox.style.display = "block";
    });
    marqueeOverlay.addEventListener("pointermove", function (e) {
      if (!dragStart) return;
      e.stopPropagation();
      var x0 = Math.min(dragStart.x, e.clientX), y0 = Math.min(dragStart.y, e.clientY);
      var w = Math.abs(e.clientX - dragStart.x), h = Math.abs(e.clientY - dragStart.y);
      marqueeBox.style.left = x0 + "px"; marqueeBox.style.top = y0 + "px";
      marqueeBox.style.width = w + "px"; marqueeBox.style.height = h + "px";
    });
    marqueeOverlay.addEventListener("pointerup", function (e) {
      if (!dragStart) return;
      e.stopPropagation();
      var x0 = Math.min(dragStart.x, e.clientX), y0 = Math.min(dragStart.y, e.clientY);
      var x1 = Math.max(dragStart.x, e.clientX), y1 = Math.max(dragStart.y, e.clientY);
      dragStart = null;
      marqueeBox.style.display = "none";
      setBoxSelectMode(false);
      selectUnitsInScreenRect(x0, y0, x1, y1);
    });
  }

  function setBoxSelectMode(enabled) {
    boxSelectMode = Boolean(enabled);
    if (marqueeOverlay) marqueeOverlay.style.display = boxSelectMode ? "block" : "none";
    var btn = document.getElementById("btn-fl-boxsel");
    if (btn) btn.classList.toggle("active", boxSelectMode);
    if (boxSelectMode && window.GameUI) {
      window.GameUI.showToast("⬚ Kéo vẽ khung trên màn hình để chọn nhiều tiểu đội");
    }
  }

  function selectUnitsInScreenRect(x0, y0, x1, y1) {
    var cam = window.Engine3D && window.Engine3D.getCamera ? window.Engine3D.getCamera() : null;
    if (!cam || !C()) return;
    clearSelection();
    var all = C().getUnits();
    var w = window.innerWidth, h = window.innerHeight;
    var proj = new THREE.Vector3();
    var pickedSquads = {};
    var count = 0;

    for (var i = 0; i < all.length; i++) {
      var u = all[i];
      if (!u.alive || u.surrendered || u.team !== "player" || u.isSupplyTruck) continue;
      proj.set(u.x, D().getSurfaceHeightAt(u.x, u.z) + 1.0, u.z).project(cam);
      var sx = (proj.x * 0.5 + 0.5) * w;
      var sy = (-proj.y * 0.5 + 0.5) * h;
      if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1) {
        pickedSquads[u.squadId] = true;
      }
    }
    for (var j = 0; j < all.length; j++) {
      var u2 = all[j];
      if (u2.alive && !u2.surrendered && u2.team === "player" && pickedSquads[u2.squadId]) {
        u2.selected = true;
        if (u2.selRing) u2.selRing.visible = true;
        count++;
      }
    }
    syncOrdersVisibility();
    if (window.GameUI) {
      window.GameUI.showToast(count > 0 ? ("⬚ Đã chọn " + count + " đơn vị") : "Không có quân ta trong khung vừa kéo.");
    }
  }

  // Xử lý chạm trên bản đồ 3D (hoạt động cả khi đang Tạm dừng)
  function onMapTap(hits, groundPoint) {
    if (!C() || !R() || R().isEnded()) return;

    // Đóng các khay đang mở khi chạm ra bản đồ
    if (recruitOpen) toggleRecruitTray(false);
    if (generalOpen) toggleGeneralDrawer(false);

    if (pendingPlacement && groundPoint) {
      var kind = pendingPlacement;
      pendingPlacement = null;
      syncActionButtons();
      var ok = kind === "outpost"
        ? R().buildOutpost("player", groundPoint.x, groundPoint.z)
        : R().useSupportSkill("player", kind, groundPoint.x, groundPoint.z);
      if (!ok && window.GameUI) window.GameUI.showToast("Không đủ điểm tiếp tế!");
      return;
    }

    var tapped = null;
    var all = C().getUnits();
    for (var i = 0; i < hits.length; i++) {
      var uid = hits[i].object && hits[i].object.userData && hits[i].object.userData.flUnitId;
      if (uid) {
        for (var j = 0; j < all.length; j++) {
          if (all[j].id === uid && all[j].alive && !all[j].surrendered && all[j].obj.root.visible) {
            tapped = all[j]; break;
          }
        }
        if (tapped) break;
      }
    }

    if (tapped && tapped.team === "player" && !tapped.isSupplyTruck) {
      selectSquadOf(tapped, false);
      return;
    }
    if (tapped && tapped.team === "enemy") {
      var selAtk = getSelectedUnits();
      if (selAtk.length > 0) {
        C().commandUnitsAttack(selAtk, tapped);
        if (window.BattleFX) window.BattleFX.spawnOrderMarker({ x: tapped.x, z: tapped.z }, true);
      }
      return;
    }
    if (groundPoint) {
      var selMv = getSelectedUnits();
      if (selMv.length > 0) {
        var ord = activeOrderMode === "hold" ? "advance" : activeOrderMode;
        C().commandUnitsMove(selMv, groundPoint.x, groundPoint.z, ord);
        if (window.BattleFX) window.BattleFX.spawnOrderMarker({ x: groundPoint.x, z: groundPoint.z }, false);
      }
    }
  }

  // ===================== 2. THANH TRÊN MỎNG (NÉ BẢN ĐỒ NHỎ 16% BÊN TRÁI) =====================
  function buildTopHud() {
    hudTop = document.createElement("div");
    hudTop.style.cssText =
      "position:fixed;top:max(8px,env(safe-area-inset-top));right:max(8px,env(safe-area-inset-right));z-index:62;" +
      "display:flex;align-items:center;gap:8px;padding:0 6px 0 12px;height:48px;" +
      "background:rgba(12,16,22,0.82);border:1.5px solid #b89254;border-radius:10px;" +
      "font-size:12px;color:#f1f5f9;max-width:calc(100vw - clamp(114px, 18vw, 174px) - env(safe-area-inset-left) - env(safe-area-inset-right));" +
      "overflow-x:auto;box-shadow:0 4px 14px rgba(0,0,0,0.42);";

    hudTop.innerHTML =
      '<span id="fl-morale-p" style="color:#4ade80;font-weight:800;white-space:nowrap;">Ta 100</span>' +
      '<span id="fl-town-dots" style="letter-spacing:2px;font-size:12px;white-space:nowrap;">🟢🟢🟡🔴🔴</span>' +
      '<span id="fl-morale-e" style="color:#f87171;font-weight:800;white-space:nowrap;">Địch 100</span>' +
      '<span style="width:1px;height:20px;background:rgba(184,146,84,0.4);flex-shrink:0;"></span>' +
      '<span id="fl-clock" style="color:#fde68a;font-weight:800;white-space:nowrap;">13:00</span>' +
      '<span id="fl-supply" style="color:#38bdf8;font-weight:800;white-space:nowrap;">📦80</span>' +
      '<button id="btn-fl-pause" type="button" class="ctrl-btn" style="min-width:48px;min-height:48px;padding:0;font-size:15px;border:none;border-left:1px solid rgba(184,146,84,0.35);border-radius:0;background:transparent;" title="Tạm dừng">⏸</button>' +
      '<button id="btn-fl-exit" type="button" class="ctrl-btn" style="min-width:48px;min-height:48px;padding:0;font-size:15px;border:none;border-left:1px solid rgba(184,146,84,0.35);border-radius:0 8px 8px 0;background:transparent;color:#fca5a5;" title="Thoát trận">✕</button>';

    blockCanvasPropagation(hudTop);
    document.body.appendChild(hudTop);

    var btnPause = hudTop.querySelector("#btn-fl-pause");
    if (btnPause) {
      btnPause.onclick = function () {
        paused = !paused;
        this.textContent = paused ? "▶" : "⏸";
        this.style.color = paused ? "#fde047" : "#f1f5f9";
        if (window.GameUI) window.GameUI.showToast(paused ? "⏸ Đã tạm dừng — vẫn ra lệnh được" : "▶ Tiếp tục");
      };
    }

    var btnExit = hudTop.querySelector("#btn-fl-exit");
    if (btnExit) {
      btnExit.onclick = function () {
        var now = Date.now();
        if (now - exitConfirmAt < 3000) {
          exitConfirmAt = 0;
          if (callbacks.onExit) callbacks.onExit();
        } else {
          exitConfirmAt = now;
          if (window.GameUI) window.GameUI.showToast("Chạm ✕ lần nữa để thoát về Bản đồ Thế giới");
        }
      };
    }
  }

  // ===================== 3. CHÂN DUNG TƯỚNG NHỎ Ở CẠNH TRÁI =====================
  function buildGeneralBar() {
    var supCfg = CFG().SUPPLY || {};
    var lv = (window.GameState && window.GameState.getCommanderLevel) ? window.GameState.getCommanderLevel("ground") : 1;

    generalWrap = document.createElement("div");
    generalWrap.style.cssText =
      "position:fixed;left:max(8px,env(safe-area-inset-left));top:50%;transform:translateY(-50%);z-index:62;" +
      "display:flex;align-items:center;gap:6px;";

    var portraitBtn = document.createElement("button");
    portraitBtn.type = "button";
    portraitBtn.id = "btn-fl-general";
    portraitBtn.title = "Kỹ năng Tướng & Chọn nhiều";
    portraitBtn.style.cssText =
      "position:relative;width:52px;height:52px;padding:0;border-radius:12px;" +
      "background:linear-gradient(160deg,#1f2d22,#0f172a);border:2px solid #b89254;" +
      "box-shadow:0 4px 12px rgba(0,0,0,0.48);cursor:pointer;display:flex;align-items:center;justify-content:center;";
    portraitBtn.innerHTML =
      '<svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true">' +
      '<ellipse cx="18" cy="11" rx="10" ry="4.5" fill="#4d613c" stroke="#d4a756" stroke-width="1.2"/>' +
      '<path d="M9 11 C9 5 27 5 27 11 Z" fill="#5c7247"/>' +
      '<circle cx="18" cy="16.5" r="5" fill="#e2b993"/>' +
      '<path d="M8 32 C8 24 28 24 28 32 Z" fill="#3f5232" stroke="#b89254" stroke-width="1.2"/>' +
      '<polygon points="18,7 19,9.3 21.5,9.3 19.5,10.7 20.2,13 18,11.6 15.8,13 16.5,10.7 14.5,9.3 17,9.3" fill="#fde047"/>' +
      '</svg>' +
      '<span style="position:absolute;bottom:-4px;right:-4px;background:#b89254;color:#0f172a;font-size:10px;font-weight:800;padding:1px 5px;border-radius:6px;">C' + lv + '</span>';

    portraitBtn.onclick = function () { toggleGeneralDrawer(!generalOpen); };
    generalWrap.appendChild(portraitBtn);

    generalDrawer = document.createElement("div");
    generalDrawer.style.cssText =
      "display:none;flex-direction:column;gap:6px;padding:6px;" +
      "background:rgba(12,16,22,0.92);border:1.5px solid #b89254;border-radius:10px;box-shadow:0 6px 18px rgba(0,0,0,0.5);";

    function addSkillBtn(id, label, border, fn) {
      var b = document.createElement("button");
      b.type = "button";
      b.id = id;
      b.className = "ctrl-btn";
      b.style.cssText = "min-width:118px;min-height:48px;padding:0 12px;font-size:12px;justify-content:flex-start;border-color:" + border + ";";
      b.textContent = label;
      b.onclick = function () { fn(); };
      generalDrawer.appendChild(b);
    }

    addSkillBtn("btn-pl-uav", "🛰️ UAV (" + (supCfg.uavSkillCost || 35) + ")", "#38bdf8", function () {
      pendingPlacement = pendingPlacement === "uav" ? null : "uav";
      toggleGeneralDrawer(false);
      syncActionButtons();
      if (pendingPlacement && window.GameUI) window.GameUI.showToast("🛰️ Chạm vị trí cần soi UAV");
    });
    addSkillBtn("btn-pl-artillery", "💥 Pháo kích (" + (supCfg.artillerySkillCost || 60) + ")", "#ef4444", function () {
      pendingPlacement = pendingPlacement === "artillery" ? null : "artillery";
      toggleGeneralDrawer(false);
      syncActionButtons();
      if (pendingPlacement && window.GameUI) window.GameUI.showToast("💥 Chạm vị trí gọi pháo kích");
    });
    addSkillBtn("btn-fl-boxsel", "⬚ Chọn nhiều", "#fde047", function () {
      toggleGeneralDrawer(false);
      setBoxSelectMode(!boxSelectMode);
    });

    generalWrap.appendChild(generalDrawer);
    blockCanvasPropagation(generalWrap);
    document.body.appendChild(generalWrap);
  }

  function toggleGeneralDrawer(open) {
    generalOpen = Boolean(open);
    if (generalDrawer) generalDrawer.style.display = generalOpen ? "flex" : "none";
    if (generalOpen && recruitOpen) toggleRecruitTray(false);
  }

  // ===================== 4. ĐÁY TRÁI: 4 LỆNH (CHỈ HIỆN KHI ĐÃ CHỌN TIỂU ĐỘI) =====================
  function buildOrdersBar() {
    ordersBar = document.createElement("div");
    ordersBar.style.cssText =
      "position:fixed;bottom:max(8px,env(safe-area-inset-bottom));left:max(8px,env(safe-area-inset-left));z-index:62;" +
      "display:none;align-items:center;gap:6px;padding:4px;" +
      "background:rgba(12,16,22,0.86);border:1.5px solid #b89254;border-radius:11px;" +
      "max-width:calc(100vw - 165px);overflow-x:auto;box-shadow:0 4px 14px rgba(0,0,0,0.45);";

    var defs = [
      ["advance", "Tiến", "#4ade80"],
      ["hold", "Giữ", "#60a5fa"],
      ["charge", "Xung phong", "#f97316"],
      ["retreat", "Rút", "#f87171"]
    ];
    for (var i = 0; i < defs.length; i++) {
      (function (id, label, border) {
        var b = document.createElement("button");
        b.type = "button";
        b.id = "btn-ord-" + id;
        b.className = "ctrl-btn";
        b.style.cssText = "min-width:56px;min-height:48px;padding:0 11px;font-size:12px;border-color:" + border + ";";
        b.textContent = label;
        b.onclick = function () {
          activeOrderMode = id;
          pendingPlacement = null;
          syncActionButtons();
          var sel = getSelectedUnits();
          if (sel.length > 0 && id !== "advance") {
            C().commandUnitsOrder(sel, id);
          }
        };
        ordersBar.appendChild(b);
      })(defs[i][0], defs[i][1], defs[i][2]);
    }

    blockCanvasPropagation(ordersBar);
    document.body.appendChild(ordersBar);
  }

  // ===================== 5. ĐÁY PHẢI: 1 NÚT GỌI QUÂN XỔ KHAY =====================
  function buildRecruitCorner() {
    var uCfg = CFG().UNITS || {};
    var stCfg = CFG().STRUCTURES || {};

    recruitWrap = document.createElement("div");
    recruitWrap.style.cssText =
      "position:fixed;bottom:max(8px,env(safe-area-inset-bottom));right:max(8px,env(safe-area-inset-right));z-index:62;" +
      "display:flex;flex-direction:column;align-items:flex-end;gap:6px;";

    recruitTray = document.createElement("div");
    recruitTray.style.cssText =
      "display:none;flex-direction:column;gap:6px;padding:7px;" +
      "background:rgba(12,16,22,0.94);border:1.5px solid #b89254;border-radius:11px;box-shadow:0 8px 22px rgba(0,0,0,0.55);";

    function addCard(id, label, border, fn) {
      var b = document.createElement("button");
      b.type = "button";
      if (id) b.id = id;
      b.className = "ctrl-btn";
      b.style.cssText = "min-width:146px;min-height:48px;padding:0 12px;font-size:12px;justify-content:space-between;border-color:" + border + ";";
      b.innerHTML = label;
      b.onclick = function () { fn(); };
      recruitTray.appendChild(b);
    }

    addCard(null, "<span>🪖 Bộ binh</span><b style='color:#38bdf8;'>" + ((uCfg.infantry && uCfg.infantry.cost) || 35) + "</b>", "#38bdf8", function () {
      if (R().callUnit("player", "infantry")) toggleRecruitTray(false);
      else if (window.GameUI) window.GameUI.showToast("Chưa đủ điểm tiếp tế!");
    });
    addCard(null, "<span>🗡️ Đặc công</span><b style='color:#38bdf8;'>" + ((uCfg.commando && uCfg.commando.cost) || 55) + "</b>", "#38bdf8", function () {
      if (R().callUnit("player", "commando")) toggleRecruitTray(false);
      else if (window.GameUI) window.GameUI.showToast("Chưa đủ điểm tiếp tế!");
    });
    addCard(null, "<span>🛡️ Xe tăng</span><b style='color:#38bdf8;'>" + ((uCfg.tank && uCfg.tank.cost) || 90) + "</b>", "#38bdf8", function () {
      if (R().callUnit("player", "tank")) toggleRecruitTray(false);
      else if (window.GameUI) window.GameUI.showToast("Chưa đủ điểm tiếp tế!");
    });
    addCard("btn-pl-outpost", "<span>⛺ Tiền đồn</span><b style='color:#c084fc;'>" + (stCfg.outpostCost || 75) + "</b>", "#a855f7", function () {
      pendingPlacement = pendingPlacement === "outpost" ? null : "outpost";
      toggleRecruitTray(false);
      syncActionButtons();
      if (pendingPlacement && window.GameUI) window.GameUI.showToast("⛺ Chạm vào đất để dựng Tiền đồn");
    });

    recruitToggleBtn = document.createElement("button");
    recruitToggleBtn.type = "button";
    recruitToggleBtn.className = "ctrl-btn";
    recruitToggleBtn.style.cssText =
      "min-width:118px;min-height:48px;padding:0 14px;font-size:13px;font-weight:700;" +
      "background:rgba(120,76,22,0.92);border:1.5px solid #e2c285;color:#fffbeb;border-radius:11px;box-shadow:0 4px 14px rgba(0,0,0,0.45);";
    recruitToggleBtn.textContent = "🪖 Gọi quân";
    recruitToggleBtn.onclick = function () { toggleRecruitTray(!recruitOpen); };

    recruitWrap.appendChild(recruitTray);
    recruitWrap.appendChild(recruitToggleBtn);
    blockCanvasPropagation(recruitWrap);
    document.body.appendChild(recruitWrap);
  }

  function toggleRecruitTray(open) {
    recruitOpen = Boolean(open);
    if (recruitTray) recruitTray.style.display = recruitOpen ? "flex" : "none";
    if (recruitToggleBtn) recruitToggleBtn.textContent = recruitOpen ? "✕ Đóng" : "🪖 Gọi quân";
    if (recruitOpen && generalOpen) toggleGeneralDrawer(false);
  }

  function syncActionButtons() {
    var modes = ["advance", "hold", "charge", "retreat"];
    for (var i = 0; i < modes.length; i++) {
      var el = document.getElementById("btn-ord-" + modes[i]);
      if (el) el.classList.toggle("active", activeOrderMode === modes[i] && !pendingPlacement);
    }
    var pls = ["outpost", "uav", "artillery"];
    for (var p = 0; p < pls.length; p++) {
      var pel = document.getElementById("btn-pl-" + pls[p]);
      if (pel) pel.classList.toggle("active", pendingPlacement === pls[p]);
    }
  }

  // ===================== 6. MÀN CHUẨN BỊ CHÍNH THỨC =====================
  function showBriefing(initialDifficulty) {
    if (briefingOverlay && briefingOverlay.parentNode) briefingOverlay.parentNode.removeChild(briefingOverlay);
    var curDiff = initialDifficulty || "normal";
    var setup = R().rollMatchSetup(curDiff);
    var persLabels = {
      rush: "Ồ ạt đánh nhanh",
      defend: "Cố thủ & phản công",
      ambush_supply: "Phục kích tiếp tế",
      armor_focus: "Tập trung xe tăng"
    };

    briefingOverlay = document.createElement("div");
    briefingOverlay.style.cssText = "position:fixed;inset:0;z-index:80;background:rgba(8,14,20,0.84);display:flex;align-items:center;justify-content:center;padding:12px;";
    blockCanvasPropagation(briefingOverlay);

    function renderBox() {
      var brText = setup.collapsedBridgeId ? "1 cầu phụ bị sập (Đặc công sửa được)" : "4 cây cầu nguyên vẹn";
      briefingOverlay.innerHTML =
        '<div style="width:min(450px,94vw);background:#0f172a;border:1.5px solid #b89254;border-radius:14px;padding:16px;color:#f1f5f9;font-size:13px;line-height:1.5;box-shadow:0 16px 36px rgba(0,0,0,0.65);">' +
        '<h2 style="color:#fde68a;font-size:17px;margin-bottom:8px;">⚔️ MẶT TRẬN — CHUẨN BỊ XUẤT KÍCH</h2>' +
        '<div style="background:rgba(30,41,59,0.78);border-radius:10px;padding:10px 12px;margin-bottom:12px;font-size:12px;">' +
        '<p><b>Nhiệm vụ:</b> <span style="color:#4ade80;font-weight:700;">' + setup.mission.name + '</span> (' + Math.round(setup.mission.durationSec / 60) + ' phút)</p>' +
        '<p style="color:#cbd5e1;margin-bottom:5px;">' + setup.mission.desc + '</p>' +
        '<p><b>Thời tiết:</b> ' + setup.weather.name + ' • <b>Địch:</b> <span style="color:#fca5a5;">' + (persLabels[setup.personality] || setup.personality) + '</span></p>' +
        '<p><b>Chiến trường:</b> ' + brText + ' • ' + setup.events.length + ' sự kiện ngẫu nhiên</p>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:6px;margin-bottom:12px;">' +
        '<button data-diff="easy" class="fl-diff-btn ctrl-btn' + (curDiff === "easy" ? " active" : "") + '" style="flex:1;min-height:48px;font-size:13px;" type="button">Dễ</button>' +
        '<button data-diff="normal" class="fl-diff-btn ctrl-btn' + (curDiff === "normal" ? " active" : "") + '" style="flex:1;min-height:48px;font-size:13px;" type="button">Trung bình</button>' +
        '<button data-diff="hard" class="fl-diff-btn ctrl-btn' + (curDiff === "hard" ? " active" : "") + '" style="flex:1;min-height:48px;font-size:13px;" type="button">Khó</button>' +
        '</div>' +
        '<div style="display:flex;gap:8px;">' +
        '<button id="btn-br-exit" class="ctrl-btn" style="min-width:96px;min-height:48px;font-size:13px;" type="button">⬅ Thoát</button>' +
        '<button id="btn-br-start" class="ctrl-btn active" style="flex:1;min-height:48px;font-size:15px;font-weight:700;" type="button">⚔️ Bắt đầu</button>' +
        '</div></div>';

      var dBtns = briefingOverlay.querySelectorAll(".fl-diff-btn");
      for (var i = 0; i < dBtns.length; i++) {
        dBtns[i].onclick = function () {
          curDiff = this.getAttribute("data-diff");
          setup.difficulty = curDiff;
          renderBox();
        };
      }
      var btnExit = briefingOverlay.querySelector("#btn-br-exit");
      if (btnExit) {
        btnExit.onclick = function () {
          if (briefingOverlay && briefingOverlay.parentNode) briefingOverlay.parentNode.removeChild(briefingOverlay);
          briefingOverlay = null;
          if (callbacks.onExit) callbacks.onExit();
        };
      }
      var btnStart = briefingOverlay.querySelector("#btn-br-start");
      if (btnStart) {
        btnStart.onclick = function () {
          if (briefingOverlay && briefingOverlay.parentNode) briefingOverlay.parentNode.removeChild(briefingOverlay);
          briefingOverlay = null;
          if (callbacks.onStartMatch) callbacks.onStartMatch(setup);
        };
      }
    }

    document.body.appendChild(briefingOverlay);
    renderBox();
  }

  // ===================== 7. MÀN THẮNG / THUA, CHẤM SAO & THƯỞNG =====================
  function showResult(res) {
    if (resultOverlay && resultOverlay.parentNode) resultOverlay.parentNode.removeChild(resultOverlay);
    var starsStr = "";
    for (var s = 0; s < 3; s++) starsStr += s < res.stars ? "⭐" : "☆";

    resultOverlay = document.createElement("div");
    resultOverlay.style.cssText = "position:fixed;inset:0;z-index:85;background:rgba(8,14,20,0.86);display:flex;align-items:center;justify-content:center;padding:12px;";
    blockCanvasPropagation(resultOverlay);

    resultOverlay.innerHTML =
      '<div style="width:min(430px,94vw);background:#0f172a;border:2px solid ' + (res.isWin ? "#4ade80" : "#f87171") + ';border-radius:14px;padding:16px;text-align:center;color:#f1f5f9;font-size:13px;">' +
      '<h2 style="font-size:21px;color:' + (res.isWin ? "#4ade80" : "#f87171") + ';margin-bottom:4px;">' + (res.isWin ? "CHIẾN THẮNG!" : "THẤT BẠI") + '</h2>' +
      '<div style="font-size:24px;margin-bottom:6px;">' + starsStr + '</div>' +
      '<p style="color:#cbd5e1;margin-bottom:10px;">' + res.reason + '</p>' +
      '<div style="background:rgba(30,41,59,0.78);border-radius:10px;padding:10px 12px;text-align:left;font-size:12px;margin-bottom:12px;line-height:1.6;">' +
      '<p>⏱️ Thời gian: <b>' + Math.floor(res.matchTime / 60) + 'p ' + (res.matchTime % 60) + 's</b> • Tổn thất: <b>' + res.lossRatio + '%</b></p>' +
      '<p style="color:#86efac;">🎁 Thưởng: <b>+' + res.reward.money + ' Tiền, +' + res.reward.steel + ' Thép, +' + res.reward.oil + ' Dầu, +' + res.reward.commanderXp + ' XP Tướng</b></p>' +
      '<p style="color:#fde68a;">🏅 Huân chương: <b>' + res.medalsTotal + '</b> • Chuỗi thắng: <b>' + res.winStreak + '/3</b></p>' +
      (res.chestUnlocked ? '<p style="color:#facc15;font-weight:800;">🎉 MỞ HÒM CHUỖI 3 TRẬN THẮNG (+900 Tiền, +400 Thép, +260 Dầu)!</p>' : '') +
      '</div>' +
      '<div style="display:flex;gap:8px;">' +
      '<button id="btn-fl-res-new" class="ctrl-btn active" style="flex:1;min-height:48px;font-size:14px;" type="button">🔄 Chơi lại</button>' +
      '<button id="btn-fl-res-exit" class="ctrl-btn" style="flex:1;min-height:48px;font-size:14px;" type="button">⬅ Thoát</button>' +
      '</div></div>';

    document.body.appendChild(resultOverlay);

    var btnNew = resultOverlay.querySelector("#btn-fl-res-new");
    if (btnNew) {
      btnNew.onclick = function () {
        if (resultOverlay && resultOverlay.parentNode) resultOverlay.parentNode.removeChild(resultOverlay);
        resultOverlay = null;
        showBriefing((R().getSetup() && R().getSetup().difficulty) || "normal");
      };
    }
    var btnExit = resultOverlay.querySelector("#btn-fl-res-exit");
    if (btnExit) {
      btnExit.onclick = function () {
        if (callbacks.onExit) callbacks.onExit();
      };
    }
  }

  function update() {
    if (!R()) return;
    var mor = R().getMorale();
    var pts = R().getSupplyPoints();
    var towns = R().getTowns();
    var remain = Math.max(0, Math.ceil(R().getMaxDuration() - R().getMatchTime()));
    var mm = Math.floor(remain / 60), ss = remain % 60;

    var mp = document.getElementById("fl-morale-p");
    if (mp) mp.textContent = "Ta " + Math.round(mor.player);
    var me = document.getElementById("fl-morale-e");
    if (me) me.textContent = "Địch " + Math.round(mor.enemy);
    var clk = document.getElementById("fl-clock");
    if (clk) clk.textContent = (mm < 10 ? "0" : "") + mm + ":" + (ss < 10 ? "0" : "") + ss;
    var sup = document.getElementById("fl-supply");
    if (sup) sup.textContent = "📦" + Math.floor(pts.player);

    var dots = document.getElementById("fl-town-dots");
    if (dots && towns.length > 0) {
      var s = "";
      for (var i = 0; i < towns.length; i++) {
        s += towns[i].owner === "player" ? "🟢" : (towns[i].owner === "enemy" ? "🔴" : "🟡");
      }
      dots.textContent = s;
    }

    // Tự ẩn thanh 4 lệnh nếu các đơn vị đang chọn vừa bị tiêu diệt hết
    syncOrdersVisibility();
  }

  return {
    init: init,
    clear: clear,
    onMapTap: onMapTap,
    showBriefing: showBriefing,
    showResult: showResult,
    update: update,
    isPaused: function () { return paused; }
  };
})();