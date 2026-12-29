// Hệ thống Chỉ Huy Quân Chủng (3 tướng Lục / Hải / Không quân cho 2 phe) - v1.0.5
// - 3 chân dung SVG ở cạnh trái màn hình trận đánh, chạm vào mới mở bảng 5 lệnh:
//   Tấn công | Giữ vị trí | Cánh trái | Cánh phải | Rút về
// - Mỗi tướng tự chỉ huy quân chủng của mình và báo tin ngắn khi đổi lệnh / giao chiến
// - Có xe chỉ huy (Lục quân) và tàu chỉ huy (Hải quân) hiển thị trực tiếp trên bản đồ
window.BattleCommanders = (function () {
  var active = false;
  var openDomain = null; // "ground" | "sea" | "air" | null
  var bound = false;
  var reportTimer = 0;

  // Lệnh hiện tại của từng quân chủng (ta & địch)
  var orders = {
    player: { ground: "attack", sea: "attack", air: "attack" },
    enemy:  { ground: "attack", sea: "attack", air: "attack" }
  };
  var targetObjectives = {
    player: { ground: null, sea: null, air: null },
    enemy:  { ground: null, sea: null, air: null }
  };

  var COMMANDER_DEFS = {
    ground: {
      id: "ground",
      name: "Đại tướng Lục quân",
      shortName: "Lục quân",
      color: "#4ade80",
      svg: '<svg viewBox="0 0 40 40"><rect width="40" height="40" rx="8" fill="#14532d"/><circle cx="20" cy="17" r="7" fill="#fcd34d"/><path d="M10 13c2-6 18-6 20 0l-2 3H12z" fill="#166534" stroke="#4ade80" stroke-width="1.2"/><polygon points="20,8 21.2,11 24.4,11 21.8,12.8 22.8,15.6 20,13.8 17.2,15.6 18.2,12.8 15.6,11 18.8,11" fill="#fde047"/><path d="M8 38c1-8 6-12 12-12s11 4 12 12z" fill="#15803d"/><path d="M15 27l5 4 5-4" fill="none" stroke="#fde047" stroke-width="1.8"/></svg>'
    },
    sea: {
      id: "sea",
      name: "Đô đốc Hải quân",
      shortName: "Hải quân",
      color: "#38bdf8",
      svg: '<svg viewBox="0 0 40 40"><rect width="40" height="40" rx="8" fill="#0c4a6e"/><circle cx="20" cy="17" r="7" fill="#fcd34d"/><path d="M10 12h20l-2 4H12z" fill="#f8fafc" stroke="#38bdf8" stroke-width="1.2"/><rect x="12" y="14" width="16" height="2" fill="#0284c7"/><path d="M8 38c1-8 6-12 12-12s11 4 12 12z" fill="#0369a1"/><path d="M17 30h6M20 27v7" stroke="#fde047" stroke-width="2" stroke-linecap="round"/></svg>'
    },
    air: {
      id: "air",
      name: "Tư lệnh Không quân",
      shortName: "Không quân",
      color: "#c084fc",
      svg: '<svg viewBox="0 0 40 40"><rect width="40" height="40" rx="8" fill="#3b0764"/><circle cx="20" cy="17" r="7" fill="#fcd34d"/><path d="M11 14c1-5 17-5 18 0v3H11z" fill="#1e293b"/><rect x="13" y="13" width="14" height="4" rx="2" fill="#38bdf8" opacity="0.85"/><path d="M8 38c1-8 6-12 12-12s11 4 12 12z" fill="#581c87"/><path d="M14 31l6-3 6 3" fill="none" stroke="#fde047" stroke-width="2" stroke-linecap="round"/></svg>'
    }
  };

  var ORDER_LABELS = {
    attack: "⚔️ Tấn công",
    hold:   "🛡️ Giữ vị trí",
    left:   "↖️ Cánh trái",
    right:  "↘️ Cánh phải",
    retreat:"↩️ Rút về"
  };

  var els = {};

  function ensureDom() {
    if (bound) return;
    els.bar = document.getElementById("battle-commanders-bar");
    els.menu = document.getElementById("battle-commander-menu");
    if (!els.bar || !els.menu) return;
    bound = true;

    els.bar.addEventListener("click", function (e) {
      e.stopPropagation();
      var btn = e.target;
      while (btn && btn !== els.bar) {
        if (btn.classList && btn.classList.contains("cmd-portrait-btn")) break;
        btn = btn.parentNode;
      }
      if (!btn || btn === els.bar) return;
      var dom = btn.getAttribute("data-domain");
      if (!dom) return;
      if (openDomain === dom) {
        closeMenu();
      } else {
        openDomain = dom;
        renderMenu();
      }
    });

    els.menu.addEventListener("click", function (e) {
      e.stopPropagation();
      var btn = e.target;
      while (btn && btn !== els.menu) {
        if (btn.classList && btn.classList.contains("cmd-order-btn")) break;
        btn = btn.parentNode;
      }
      if (!btn || btn === els.menu || !openDomain) return;
      var skillId = btn.getAttribute("data-skill-id");
      if (skillId && window.BattleSkills) {
        if (window.BattleSkills.setTargeting(openDomain, skillId)) {
          closeMenu();
        }
        return;
      }
      var objId = btn.getAttribute("data-obj-id");
      if (objId) {
        setTargetObjective("player", openDomain, objId);
        closeMenu();
        return;
      }
      var ord = btn.getAttribute("data-order");
      if (ord) {
        targetObjectives.player[openDomain] = null;
        setOrder("player", openDomain, ord);
        closeMenu();
      }
    });
  }

  function renderPortraits(hasSea) {
    if (!els.bar) return;
    var list = hasSea ? ["ground", "sea", "air"] : ["ground", "air"];
    var html = [];
    for (var i = 0; i < list.length; i++) {
      var dom = list[i];
      var def = COMMANDER_DEFS[dom];
      var curOrd = orders.player[dom] || "attack";
      var isOpen = openDomain === dom;
      var lv = (window.BattleSkills && window.BattleSkills.getCommanderLevel) ? window.BattleSkills.getCommanderLevel(dom) : 1;
      html.push(
        '<button type="button" class="cmd-portrait-btn' + (isOpen ? ' active' : '') + '" data-domain="' + dom + '" title="' + def.name + ' (Cấp ' + lv + ')">' +
          '<span class="cmd-svg">' + def.svg + '</span>' +
          '<span style="position:absolute;top:-3px;left:-3px;background:#0f172a;color:#fde047;border:1px solid #fde047;border-radius:6px;font-size:9px;font-weight:800;padding:0 3px;line-height:13px;">C' + lv + '</span>' +
          '<span class="cmd-order-dot" style="background:' + def.color + ';">' + ORDER_LABELS[curOrd].split(" ")[0] + '</span>' +
        '</button>'
      );
    }
    els.bar.innerHTML = html.join("");
  }

  function renderMenu() {
    if (!els.menu) return;
    if (!openDomain) {
      els.menu.classList.add("hidden");
      return;
    }
    var def = COMMANDER_DEFS[openDomain];
    var cur = orders.player[openDomain] || "attack";
    var ordKeys = ["attack", "hold", "left", "right", "retreat"];
    var curLv = (window.BattleSkills && window.BattleSkills.getCommanderLevel) ? window.BattleSkills.getCommanderLevel(openDomain) : 1;
    var html = ['<div class="cmd-menu-title">' + def.name + ' (Cấp ' + curLv + ')</div>'];
    if (window.BattleSkills && window.GameConfig && window.GameConfig.BATTLE && window.GameConfig.BATTLE.COMMANDER_SKILLS) {
      var skMap = window.GameConfig.BATTLE.COMMANDER_SKILLS.SKILLS || {};
      var skKeys = Object.keys(skMap);
      for (var si = 0; si < skKeys.length; si++) {
        var sk = skMap[skKeys[si]];
        if (!sk || sk.domain !== openDomain) continue;
        var unlocked = window.BattleSkills.isSkillUnlocked(openDomain, sk.id);
        var cd = window.BattleSkills.getCooldownRemaining("player", sk.id);
        var skLabel = !unlocked ? ('🔒 ' + sk.name + ' (Cấp ' + sk.reqLevel + ')') : (cd > 0 ? (sk.name + ' (' + cd + 's)') : sk.name);
        html.push(
          '<button type="button" class="ctrl-btn cmd-order-btn' + ((!unlocked || cd > 0) ? ' disabled-btn' : '') + '" style="border-color:#fde047;color:#fef08a;" data-skill-id="' + sk.id + '">' +
            skLabel +
          '</button>'
        );
      }
    }
    for (var i = 0; i < ordKeys.length; i++) {
      var k = ordKeys[i];
      html.push(
        '<button type="button" class="ctrl-btn cmd-order-btn' + (cur === k ? ' active' : '') + '" data-order="' + k + '">' +
          ORDER_LABELS[k] +
        '</button>'
      );
    }
    if (window.BattleObjectives && window.BattleObjectives.getAll) {
      var pts = window.BattleObjectives.getAll();
      var curObjId = targetObjectives.player[openDomain];
      for (var p = 0; p < pts.length; p++) {
        var pt = pts[p];
        var icon = pt.owner === "player" ? "🟢" : (pt.owner === "enemy" ? "🔴" : "⚪");
        html.push(
          '<button type="button" class="ctrl-btn cmd-order-btn' + (curObjId === pt.id ? ' active' : '') + '" data-obj-id="' + pt.id + '">' +
            icon + ' ' + pt.name +
          '</button>'
        );
      }
    }
    els.menu.innerHTML = html.join("");
    els.menu.classList.remove("hidden");
    renderPortraits(window.BattleMap && window.BattleMap.hasWater && window.BattleMap.hasWater());
  }

  function closeMenu() {
    openDomain = null;
    if (els.menu) els.menu.classList.add("hidden");
    if (active) {
      renderPortraits(window.BattleMap && window.BattleMap.hasWater && window.BattleMap.hasWater());
    }
  }

  function setOrder(team, domain, order) {
    if (!orders[team]) return;
    orders[team][domain] = order;
    if (team === "player") {
      renderPortraits(window.BattleMap && window.BattleMap.hasWater && window.BattleMap.hasWater());
      var def = COMMANDER_DEFS[domain];
      if (window.GameUI && def) {
        window.GameUI.showToast(def.shortName + ": " + ORDER_LABELS[order]);
      }
    }
  }

  function getOrder(team, domain) {
    return (orders[team] && orders[team][domain]) || "attack";
  }

  function setTargetObjective(team, domain, objId) {
    if (!targetObjectives[team]) return;
    targetObjectives[team][domain] = objId;
    if (team === "player" && window.GameUI && window.BattleObjectives) {
      var pt = window.BattleObjectives.getById(objId);
      var def = COMMANDER_DEFS[domain];
      if (pt && def) window.GameUI.showToast(def.shortName + ": 🏳️ Đánh chiếm " + pt.name);
    }
  }

  function getTargetObjective(team, domain) {
    var oid = targetObjectives[team] && targetObjectives[team][domain];
    if (!oid || !window.BattleObjectives || !window.BattleObjectives.getById) return null;
    return window.BattleObjectives.getById(oid);
  }

  // Sinh xe chỉ huy (Lục quân) và tàu chỉ huy (Hải quân) cho 2 phe trên bản đồ
  function spawnCommandVehicles(hasSea) {
    if (!window.BattleUnits || !window.BattleMap) return;
    var zones = window.BattleMap.getDeployZones();
    var layout = window.BattleMap.getLayoutPositions();

    // Xe chỉ huy Lục quân phe Ta
    if (zones.ground) {
      var gx = (zones.ground.minX + zones.ground.maxX) * 0.5;
      var gz = zones.ground.maxZ - 8;
      var pLand = window.BattleUnits.spawn({
        type: "tank",
        team: "player",
        x: gx,
        z: gz,
        rotY: Math.PI / 2,
        maxHp: 620,
        isDisembarked: true,
        label: "Xe Chỉ Huy Lục Quân"
      });
      if (pLand) pLand.isCommanderUnit = true;
    }

    // Tàu chỉ huy Hải quân phe Ta (nếu có biển)
    if (hasSea && zones.sea) {
      var sx = (zones.sea.minX + zones.sea.maxX) * 0.5;
      var sz = (zones.sea.minZ + zones.sea.maxZ) * 0.5;
      var pSea = window.BattleUnits.spawn({
        type: "destroyer",
        team: "player",
        x: sx,
        z: sz,
        rotY: Math.PI / 2,
        maxHp: 980,
        isDisembarked: true,
        label: "Tàu Chỉ Huy Hải Quân"
      });
      if (pSea) pSea.isCommanderUnit = true;
    }

    // Xe chỉ huy địch gần Thủ đô/căn cứ
    if (layout && layout.capitalPos) {
      var eLand = window.BattleUnits.spawn({
        type: "tank",
        team: "enemy",
        x: layout.capitalPos.x - 14,
        z: layout.capitalPos.z + 10,
        rotY: -Math.PI / 2,
        maxHp: 580,
        label: "Xe Chỉ Huy Địch"
      });
      if (eLand) eLand.isCommanderUnit = true;
    }
  }

  function show(hasSea) {
    ensureDom();
    active = true;
    openDomain = null;
    reportTimer = 6.0;
    orders.player = { ground: "attack", sea: "attack", air: "attack" };
    orders.enemy = { ground: "attack", sea: "attack", air: "attack" };
    targetObjectives.player = { ground: null, sea: null, air: null };
    targetObjectives.enemy = { ground: null, sea: null, air: null };

    if (els.bar) {
      renderPortraits(Boolean(hasSea));
      els.bar.classList.remove("hidden");
    }
    if (els.menu) els.menu.classList.add("hidden");
    spawnCommandVehicles(Boolean(hasSea));
  }

  function hide() {
    active = false;
    openDomain = null;
    if (els.bar) els.bar.classList.add("hidden");
    if (els.menu) els.menu.classList.add("hidden");
  }

  function update(dt) {
    if (!active || dt <= 0) return;
    reportTimer -= dt;
    if (reportTimer <= 0) {
      reportTimer = 18 + Math.random() * 12;
      // Địch tự đổi chiến thuật nhẹ theo tình huống
      var cap = window.BattleUnits && window.BattleUnits.getCapital ? window.BattleUnits.getCapital() : null;
      if (cap && cap.alive && cap.hp < cap.maxHp * 0.55) {
        orders.enemy.ground = "hold";
        orders.enemy.air = "attack";
      }
    }
  }

  return {
    show: show,
    hide: hide,
    closeMenu: closeMenu,
    isMenuOpen: function () { return Boolean(openDomain); },
    setOrder: setOrder,
    getOrder: getOrder,
    getTargetObjective: getTargetObjective,
    update: update
  };
})();
