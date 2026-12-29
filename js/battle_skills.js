// Hệ thống Kỹ Năng Tướng (Đợt 3 - v1.0.19):
// - 3 Tướng (Lục quân / Hải quân / Không quân), mỗi tướng 2 kỹ năng (Cấp 1 & Cấp 3)
// - Chạm chân dung -> chọn kỹ năng -> chạm vị trí trên bản đồ
// - Hiệu ứng: Màn khói (địch bắn trượt 65% trong 8s), Sửa chữa & Cấp cứu,
//   Pháo kích từ biển (cảnh báo 3s), Thủy lôi, Không kích một dải (cảnh báo 3s), Thả lính dù
// - Tướng địch ở nước Khu vực & Siêu cường cũng tung kỹ năng với vùng đỏ cảnh báo 3 giây
window.BattleSkills = (function () {
  var group = null;
  var active = false;
  var targetingSkill = null; // { domain, skillId }
  var isTestMode = false;
  var hasSea = true;
  var enemyTier = "small";

  var cooldowns = {
    player: {},
    enemy: {}
  };
  var enemySkillTimer = 28.0;

  var smokeZones = [];     // { x, z, radius, team, missChance, remaining, mesh }
  var pendingStrikes = []; // { kind, team, x, z, radius, countdown, powerMult, visual }
  var seaMines = [];       // { x, z, team, damage, radius, mesh, alive }

  function getCfg() {
    var b = (window.GameConfig && window.GameConfig.BATTLE) || {};
    return b.COMMANDER_SKILLS || {
      WARNING_SEC: 3.0,
      LEVEL_XP: [0, 100, 250, 450, 700],
      LEVEL_POWER_MULT: [1.0, 1.1, 1.2, 1.3, 1.45],
      LEVEL_CD_MULT: [1.0, 0.95, 0.9, 0.85, 0.8],
      SKILLS: {}
    };
  }

  function getSkillDef(skillId) {
    var cfg = getCfg();
    return (cfg.SKILLS && cfg.SKILLS[skillId]) || null;
  }

  function getCommanderLevel(domain) {
    if (isTestMode) return 5;
    if (window.GameState && window.GameState.getCommanderLevel) {
      return window.GameState.getCommanderLevel(domain);
    }
    return 1;
  }

  function getPowerMult(team, domain) {
    if (team === "enemy") return enemyTier === "superpower" ? 1.2 : 1.0;
    var cfg = getCfg();
    var lv = getCommanderLevel(domain);
    var arr = cfg.LEVEL_POWER_MULT || [1.0, 1.1, 1.2, 1.3, 1.45];
    return arr[Math.max(0, Math.min(arr.length - 1, lv - 1))] || 1.0;
  }

  function getCooldownDuration(team, domain, skillId) {
    var def = getSkillDef(skillId);
    var base = (def && def.cooldown) || 70;
    var mult = 1.0;
    if (team === "player") {
      var cfg = getCfg();
      var lv = getCommanderLevel(domain);
      var arr = cfg.LEVEL_CD_MULT || [1.0, 0.95, 0.9, 0.85, 0.8];
      mult *= (arr[Math.max(0, Math.min(arr.length - 1, lv - 1))] || 1.0);
    }
    if (window.BattleObjectives && window.BattleObjectives.getSkillCooldownMult) {
      mult *= window.BattleObjectives.getSkillCooldownMult(team);
    }
    return Math.max(20, Math.round(base * mult));
  }

  function getCooldownRemaining(team, skillId) {
    return Math.max(0, Math.ceil((cooldowns[team] && cooldowns[team][skillId]) || 0));
  }

  function isSkillUnlocked(domain, skillId) {
    var def = getSkillDef(skillId);
    if (!def) return false;
    return getCommanderLevel(domain) >= (def.reqLevel || 1);
  }

  function init(parentGroup, opts) {
    clear();
    if (!parentGroup) return;
    var o = opts || {};
    isTestMode = Boolean(o.isTestMode);
    hasSea = o.hasSea !== false;
    enemyTier = o.enemyTier || "small";

    group = new THREE.Group();
    group.name = "battle_skills_group";
    parentGroup.add(group);

    cooldowns.player = {};
    cooldowns.enemy = {};
    enemySkillTimer = enemyTier === "superpower" ? 22.0 : 32.0;
    smokeZones = [];
    pendingStrikes = [];
    seaMines = [];
    targetingSkill = null;
    active = true;
  }

  function clear() {
    if (group && group.parent) {
      group.parent.remove(group);
      if (window.Engine3D && window.Engine3D.disposeObject3D) {
        window.Engine3D.disposeObject3D(group);
      }
    }
    group = null;
    smokeZones = [];
    pendingStrikes = [];
    seaMines = [];
    targetingSkill = null;
    active = false;
  }

  function setTargeting(domain, skillId) {
    if (!domain || !skillId) {
      targetingSkill = null;
      return false;
    }
    if (!hasSea && domain === "sea") return false;
    if (!isSkillUnlocked(domain, skillId)) {
      if (window.GameUI) window.GameUI.showToast("Kỹ năng này mở khóa ở Tướng Cấp 3!");
      return false;
    }
    var cd = getCooldownRemaining("player", skillId);
    if (cd > 0) {
      if (window.GameUI) window.GameUI.showToast("Đang hồi kỹ năng (" + cd + "s)");
      return false;
    }
    targetingSkill = { domain: domain, skillId: skillId };
    var def = getSkillDef(skillId);
    if (window.GameUI && def) {
      window.GameUI.showToast("🎯 Chạm vị trí trên bản đồ để dùng: " + def.name);
    }
    return true;
  }

  function createWarningRing(x, z, radius, isEnemy) {
    var y = (window.BattleMap && window.BattleMap.getHeightAt) ? window.BattleMap.getHeightAt(x, z) + 0.35 : 0.4;
    var g = new THREE.Group();
    g.position.set(x, y, z);

    var fillMat = new THREE.MeshBasicMaterial({
      color: isEnemy ? 0xef4444 : 0xf97316,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    var disk = new THREE.Mesh(new THREE.CircleGeometry(radius, 32), fillMat);
    disk.rotation.x = -Math.PI / 2;
    g.add(disk);

    var ringMat = new THREE.MeshBasicMaterial({
      color: isEnemy ? 0xfca5a5 : 0xfef08a,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    var ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.6, radius, 32), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    g.add(ring);

    if (group) group.add(g);
    return { group: g, fillMat: fillMat };
  }

  function castSkillAt(team, domain, skillId, rawX, rawZ) {
    var def = getSkillDef(skillId);
    if (!def || !group) return false;
    var clamped = (window.BattleMap && window.BattleMap.clampToMap)
      ? window.BattleMap.clampToMap(rawX, rawZ, 4.0)
      : { x: rawX, z: rawZ };
    var x = clamped.x;
    var z = clamped.z;

    // Kiểm tra điều kiện địa hình riêng cho Thủy lôi (trên nước) và Lính dù (trên đất)
    if (skillId === "sea_mines" && window.BattleMap && window.BattleMap.isWater && !window.BattleMap.isWater(x, z)) {
      if (team === "player" && window.GameUI) window.GameUI.showToast("Hãy chọn vị trí mặt nước để thả Thủy lôi!");
      return false;
    }
    if (skillId === "paratroopers" && window.BattleMap && window.BattleMap.isLand && !window.BattleMap.isLand(x, z)) {
      var nearLand = window.BattleMap.findNearestLandPoint ? window.BattleMap.findNearestLandPoint(x, z, 30) : null;
      if (!nearLand) {
        if (team === "player" && window.GameUI) window.GameUI.showToast("Hãy chọn vị trí đất liền để thả Lính dù!");
        return false;
      }
      x = nearLand.x;
      z = nearLand.z;
    }

    cooldowns[team][skillId] = getCooldownDuration(team, domain, skillId);
    var pMult = getPowerMult(team, domain);
    var warnSec = getCfg().WARNING_SEC || 3.0;

    if (skillId === "smoke_screen") {
      var sRad = def.radius || 18.0;
      var sy = (window.BattleMap && window.BattleMap.getHeightAt) ? window.BattleMap.getHeightAt(x, z) + 0.5 : 0.6;
      var sMat = new THREE.MeshBasicMaterial({
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      var sMesh = new THREE.Mesh(new THREE.CylinderGeometry(sRad, sRad * 1.05, 4.5, 24), sMat);
      sMesh.position.set(x, sy + 2.0, z);
      group.add(sMesh);
      smokeZones.push({
        x: x, z: z, radius: sRad, team: team,
        missChance: def.missChance || 0.65,
        remaining: (def.duration || 8.0) * pMult,
        mesh: sMesh
      });
      if (team === "player" && window.GameUI) window.GameUI.showToast("💨 Đã thả Màn khói che chắn!");
      return true;
    }

    if (skillId === "field_repair") {
      var rRad = def.radius || 18.0;
      var healRatio = Math.min(0.85, (def.healRatio || 0.45) * pMult);
      var all = (window.BattleUnits && window.BattleUnits.getAll) ? window.BattleUnits.getAll() : [];
      var healed = 0;
      for (var i = 0; i < all.length; i++) {
        var u = all[i];
        if (!u.alive || u.team !== team || u.isBuilding || u.isMine || u.isAir || u.isNaval) continue;
        if (Math.hypot(u.x - x, u.z - z) <= rRad) {
          u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * healRatio));
          healed++;
          if (window.BattleFX && window.BattleFX.spawnRepairEffect) {
            window.BattleFX.spawnRepairEffect({ x: u.x, y: (u.baseY || 0) + 1.2, z: u.z });
          }
        }
      }
      if (team === "player" && window.GameUI) window.GameUI.showToast("🩹 Sửa chữa & Cấp cứu " + healed + " đơn vị!");
      return true;
    }

    if (skillId === "sea_mines") {
      var cnt = def.count || 5;
      var rad = def.radius || 15.0;
      var mDmg = Math.round((def.damage || 260) * pMult);
      var mineMat = new THREE.MeshLambertMaterial({ color: team === "player" ? 0x0284c7 : 0xb91c1c });
      for (var m = 0; m < cnt; m++) {
        var ang = (m / cnt) * Math.PI * 2;
        var mx = x + Math.cos(ang) * (rad * 0.55);
        var mz = z + Math.sin(ang) * (rad * 0.55);
        if (window.BattleMap && window.BattleMap.isWater && !window.BattleMap.isWater(mx, mz)) continue;
        var mesh = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8), mineMat);
        mesh.position.set(mx, 0.25, mz);
        group.add(mesh);
        seaMines.push({ x: mx, z: mz, team: team, damage: mDmg, radius: 4.5, mesh: mesh, alive: true });
      }
      if (team === "player" && window.GameUI) window.GameUI.showToast("⚓ Đã rải Thủy lôi chặn luồng nước!");
      return true;
    }

    if (skillId === "paratroopers") {
      var dropList = ["infantry", "infantry", "infantry", "commando"];
      for (var p = 0; p < dropList.length; p++) {
        var px = x + (p - 1.5) * 3.2;
        var pz = z + (p % 2 === 0 ? -2.2 : 2.2);
        if (window.BattleUnits && window.BattleUnits.spawn) {
          window.BattleUnits.spawn({
            type: dropList[p],
            team: team,
            x: px,
            z: pz,
            rotY: team === "player" ? Math.PI / 2 : -Math.PI / 2,
            isDisembarked: true,
            isReinforcement: true
          });
        }
        if (window.BattleFX) window.BattleFX.spawnOrderMarker({ x: px, z: pz }, team === "enemy");
      }
      if (team === "player" && window.GameUI) window.GameUI.showToast("🪂 Đã thả Lính dù xuống sau lưng địch!");
      return true;
    }

    if (skillId === "naval_barrage" || skillId === "airstrike_run") {
      var radWarn = def.radius || 16.0;
      var vis = createWarningRing(x, z, radWarn, team === "enemy");
      pendingStrikes.push({
        kind: skillId,
        team: team,
        x: x,
        z: z,
        radius: radWarn,
        countdown: warnSec,
        powerMult: pMult,
        visual: vis
      });
      if (window.GameUI) {
        if (team === "enemy") {
          window.GameUI.showToast("⚠️ CẢNH BÁO: Tướng địch gọi " + def.name + " (3s)!");
        } else {
          window.GameUI.showToast("🎯 " + def.name + " đang tới (3s)!");
        }
      }
      return true;
    }
    return false;
  }

  function handleTap(groundPoint) {
    if (!targetingSkill || !groundPoint) return false;
    var ok = castSkillAt("player", targetingSkill.domain, targetingSkill.skillId, groundPoint.x, groundPoint.z);
    if (ok) {
      targetingSkill = null;
    }
    return true;
  }

  function executePendingStrike(st) {
    var def = getSkillDef(st.kind) || {};
    var shots = def.shots || 5;
    var dmg = Math.round((def.damage || 135) * st.powerMult);
    var splash = def.splash || 5.8;
    var all = (window.BattleUnits && window.BattleUnits.getAll) ? window.BattleUnits.getAll() : [];

    for (var s = 0; s < shots; s++) {
      var hx, hz;
      if (st.kind === "airstrike_run") {
        var stripLen = def.stripLength || 34.0;
        var offset = -stripLen * 0.5 + (s / Math.max(1, shots - 1)) * stripLen;
        hx = st.x + offset;
        hz = st.z + (Math.random() - 0.5) * 4.0;
      } else {
        var ang = Math.random() * Math.PI * 2;
        var r = Math.random() * (st.radius * 0.8);
        hx = st.x + Math.cos(ang) * r;
        hz = st.z + Math.sin(ang) * r;
      }
      var hy = (window.BattleMap && window.BattleMap.getHeightAt) ? window.BattleMap.getHeightAt(hx, hz) + 0.5 : 0.6;
      if (window.BattleFX) {
        window.BattleFX.spawnExplosion({ x: hx, y: hy, z: hz }, st.kind === "naval_barrage" ? "naval" : "air_bomb");
      }
      for (var i = 0; i < all.length; i++) {
        var u = all[i];
        if (!u.alive || u.isMine || u.team === st.team) continue;
        var d = Math.hypot(u.x - hx, u.z - hz);
        if (d <= splash + (u.radius || 1.5)) {
          if (window.BattleUnits && window.BattleUnits.applyDirectDamage) {
            window.BattleUnits.applyDirectDamage(u, dmg);
          }
        }
      }
    }
    if (window.Engine3D && window.Engine3D.shake) window.Engine3D.shake(1.6, 0.5);
  }

  function tryEnemySkillAI() {
    if (enemyTier !== "regional" && enemyTier !== "superpower") return;
    if (!window.BattleUnits || !window.BattleUnits.getAliveMobileByTeam) return;
    var pUnits = window.BattleUnits.getAliveMobileByTeam("player");
    if (pUnits.length < 3) return;
    var target = pUnits[Math.floor(Math.random() * pUnits.length)];
    var pool = ["airstrike_run"];
    if (hasSea) pool.push("naval_barrage");
    var chosen = pool[Math.floor(Math.random() * pool.length)];
    var dom = chosen === "naval_barrage" ? "sea" : "air";
    castSkillAt("enemy", dom, chosen, target.x, target.z);
  }

  function update(dt) {
    if (!active || dt <= 0) return;

    // Giảm hồi chiêu
    var teams = ["player", "enemy"];
    for (var t = 0; t < teams.length; t++) {
      var map = cooldowns[teams[t]];
      var keys = Object.keys(map);
      for (var k = 0; k < keys.length; k++) {
        if (map[keys[k]] > 0) map[keys[k]] = Math.max(0, map[keys[k]] - dt);
      }
    }

    // AI Tướng địch tung kỹ năng ở nước Khu vực & Siêu cường
    if (enemyTier === "regional" || enemyTier === "superpower") {
      enemySkillTimer -= dt;
      if (enemySkillTimer <= 0) {
        enemySkillTimer = enemyTier === "superpower" ? 45.0 : 62.0;
        tryEnemySkillAI();
      }
    }

    // Cập nhật Màn khói
    for (var s = smokeZones.length - 1; s >= 0; s--) {
      var sz = smokeZones[s];
      sz.remaining -= dt;
      if (sz.remaining <= 0) {
        if (sz.mesh && group) group.remove(sz.mesh);
        smokeZones.splice(s, 1);
      }
    }

    // Cập nhật các đòn Pháo kích / Không kích đang đếm ngược cảnh báo 3 giây
    for (var p = pendingStrikes.length - 1; p >= 0; p--) {
      var st = pendingStrikes[p];
      st.countdown -= dt;
      if (st.visual && st.visual.fillMat) {
        st.visual.fillMat.opacity = 0.16 + 0.18 * Math.abs(Math.sin(st.countdown * 8.0));
      }
      if (st.countdown <= 0) {
        if (st.visual && st.visual.group && group) group.remove(st.visual.group);
        executePendingStrike(st);
        pendingStrikes.splice(p, 1);
      }
    }

    // Cập nhật Thủy lôi
    if (seaMines.length > 0 && window.BattleUnits && window.BattleUnits.getAll) {
      var all = window.BattleUnits.getAll();
      for (var m = seaMines.length - 1; m >= 0; m--) {
        var sm = seaMines[m];
        if (!sm.alive) { seaMines.splice(m, 1); continue; }
        for (var uIdx = 0; uIdx < all.length; uIdx++) {
          var ship = all[uIdx];
          if (!ship.alive || !ship.isNaval || ship.team === sm.team) continue;
          if (Math.hypot(ship.x - sm.x, ship.z - sm.z) <= sm.radius + (ship.radius || 2.5)) {
            sm.alive = false;
            if (sm.mesh && group) group.remove(sm.mesh);
            if (window.BattleFX) window.BattleFX.spawnExplosion({ x: sm.x, y: 0.4, z: sm.z }, "torpedo");
            if (window.BattleUnits.applyDirectDamage) window.BattleUnits.applyDirectDamage(ship, sm.damage);
            seaMines.splice(m, 1);
            break;
          }
        }
      }
    }
  }

  // Kiểm tra đơn vị có đang được che bởi Màn khói phe mình không (trả về tỷ lệ bắn trượt 0..0.65)
  function getSmokeMissChance(unit) {
    if (!unit || !active || smokeZones.length === 0) return 0;
    for (var i = 0; i < smokeZones.length; i++) {
      var sz = smokeZones[i];
      if (sz.team === unit.team && Math.hypot(unit.x - sz.x, unit.z - sz.z) <= sz.radius) {
        return sz.missChance || 0.65;
      }
    }
    return 0;
  }

  return {
    init: init,
    clear: clear,
    update: update,
    setTargeting: setTargeting,
    isTargeting: function () { return Boolean(targetingSkill); },
    cancelTargeting: function () { targetingSkill = null; },
    handleTap: handleTap,
    getCommanderLevel: getCommanderLevel,
    isSkillUnlocked: isSkillUnlocked,
    getCooldownRemaining: getCooldownRemaining,
    getSmokeMissChance: getSmokeMissChance
  };
})();
