// Hệ thống Chiến đấu & Lính sống động cho Bản đồ Mặt Trận (v1.0.34)
// - Bắn thật, máu, chết, không bắn xuyên nhà (LOS), giáp trước xe tăng dày (0.55x)
// - Nấp ở hào, tường đá, nhà, xác xe giảm 40-50% sát thương
// - Rừng che khuất (20m), xe tăng đi chậm (0.55x), xe tải không vào; dốc núi chặn; đồi cao tăng tầm bắn (+25%)
// - Lính sống động: tự nấp, bị bắn rát thì nằm (prone), mất >=50% hoặc bị đánh sườn thì rút,
//   bị vây áp đảo thì đầu hàng (surrender), cõng thương binh (carry) về tiền đồn/HQ, đạn có hạn, sống sót lên hạng
// - UAV & Tầm nhìn: chỉ hiển thị quân địch khi nằm trong tầm nhìn của quân Ta hoặc UAV
// - Phá nhà (3 trạng thái), phá tiền đồn (nổ lan), phá cầu & Đặc công sửa cầu
window.FrontlineCombat = (function () {
  var mapGroup = null;
  var destructibleHouses = [];
  var units = [];
  var projectiles = [];
  var outposts = []; // { id, team, x, z, hp, maxHp, radius, mesh, alive }
  var uavZones = []; // { team, x, z, radius, remaining, mesh }
  var nextId = 1;
  var onUnitLostCb = null;
  var onStructureEventCb = null;
  var fogOfWarEnabled = true;

  var selRingGeo = null;
  var selRingMat = null;

  function D() { return window.FrontlineMapData; }
  function PF() { return window.FrontlinePathfinding; }
  function CFG() { return (window.GameConfig && window.GameConfig.FRONTLINE) || {}; }

  function ensureSelRing() {
    if (!selRingGeo) {
      selRingGeo = new THREE.RingGeometry(0.95, 1.22, 20);
      selRingGeo.rotateX(-Math.PI / 2);
      selRingMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide, transparent: true, opacity: 0.92, depthWrite: false });
    }
  }

  function tagMesh(obj, unitId) {
    obj.userData.flUnitId = unitId;
    obj.traverse(function (ch) { ch.userData.flUnitId = unitId; });
  }

  function init(parentGroup, housesList, callbacks) {
    clear();
    mapGroup = parentGroup;
    destructibleHouses = housesList || [];
    onUnitLostCb = callbacks && callbacks.onUnitLost ? callbacks.onUnitLost : null;
    onStructureEventCb = callbacks && callbacks.onStructureEvent ? callbacks.onStructureEvent : null;
    fogOfWarEnabled = !(callbacks && callbacks.disableFogOfWar);
  }

  function clear() {
    if (mapGroup) {
      for (var i = 0; i < units.length; i++) {
        if (units[i].obj && units[i].obj.root) mapGroup.remove(units[i].obj.root);
      }
      for (var p = 0; p < projectiles.length; p++) {
        if (projectiles[p].mesh) mapGroup.remove(projectiles[p].mesh);
      }
      for (var o = 0; o < outposts.length; o++) {
        if (outposts[o].mesh) mapGroup.remove(outposts[o].mesh);
      }
      for (var u = 0; u < uavZones.length; u++) {
        if (uavZones[u].mesh) mapGroup.remove(uavZones[u].mesh);
      }
    }
    units = [];
    projectiles = [];
    outposts = [];
    uavZones = [];
    nextId = 1;
  }

  function spawnUnit(opts) {
    if (!mapGroup || !opts) return null;
    var d = D();
    var c = CFG();
    var kind = opts.kind || "infantry";
    var team = opts.team === "enemy" ? "enemy" : "player";
    var role = opts.role || (kind === "commando" ? "commando" : "rifleman");
    var stat = (c.UNITS && c.UNITS[kind]) || { hp: 140, damage: 16, range: 28, fireRate: 0.9, radius: 0.85, houseDamage: 5, ammo: 40, sight: 44 };
    var speed = (c.SPEEDS && typeof c.SPEEDS[kind] === "number") ? c.SPEEDS[kind] : 4.2;

    var pfKind = kind === "tank" ? "tank" : (kind === "truck" ? "truck" : "infantry");
    var sx = opts.x || 0, sz = opts.z || 0;
    if (PF() && PF().isReady() && !PF().isWalkable(sx, sz, pfKind)) {
      var safe = PF().findNearestWalkableWorld(sx, sz, pfKind);
      sx = safe.x; sz = safe.z;
    }
    var sy = d.getSurfaceHeightAt(sx, sz);
    var rotY = typeof opts.rotY === "number" ? opts.rotY : (team === "player" ? Math.PI * 0.5 : -Math.PI * 0.5);

    var obj = null;
    if (kind === "tank" && window.FrontlineVehicles) {
      obj = window.FrontlineVehicles.createTank({ x: sx, y: sy, z: sz, rotY: rotY });
    } else if (kind === "truck" && window.FrontlineVehicles) {
      obj = window.FrontlineVehicles.createTruck({ x: sx, y: sy, z: sz, rotY: rotY });
    } else if (kind === "howitzer" && window.FrontlineVehicles) {
      obj = window.FrontlineVehicles.createHowitzer({ team: team, x: sx, y: sy, z: sz, rotY: rotY });
    } else if (window.FrontlineSoldiers) {
      obj = window.FrontlineSoldiers.createSoldier({ team: team, role: role, x: sx, y: sy, z: sz, rotY: rotY });
      obj.state = "idle";
    }
    if (!obj) return null;

    var id = "fl_u_" + (nextId++);
    tagMesh(obj.root, id);

    ensureSelRing();
    var selRing = new THREE.Mesh(selRingGeo, selRingMat);
    var ringSc = (stat.radius || 1) * 1.18;
    selRing.scale.set(ringSc, ringSc, 1);
    selRing.position.y = 0.08;
    selRing.visible = false;
    obj.root.add(selRing);

    mapGroup.add(obj.root);

    var unit = {
      id: id,
      squadId: opts.squadId || id,
      squadMaxSize: opts.squadMaxSize || 1,
      team: team,
      kind: kind,
      role: role,
      pfKind: pfKind,
      isVehicle: kind === "tank" || kind === "truck" || kind === "howitzer",
      isSupplyTruck: Boolean(opts.isSupplyTruck),
      supplyTargetTown: opts.supplyTargetTown || null,
      obj: obj,
      selRing: selRing,
      x: sx, z: sz, rotY: rotY,
      hp: stat.hp, maxHp: stat.hp,
      damage: stat.damage, range: stat.range, sight: stat.sight || 44,
      fireRate: stat.fireRate, fireCooldown: Math.random() * 0.4,
      splash: stat.splash || 0, houseDamage: stat.houseDamage || 0,
      frontArmorMult: stat.frontArmorMult || 1.0,
      ammo: stat.ammo || 30, maxAmmo: stat.ammo || 30,
      speed: speed, curSpeed: 0, radius: stat.radius || 0.85,
      alive: true, surrendered: false, selected: false,
      order: "hold", // "advance" | "hold" | "charge" | "retreat"
      inCover: false, damageReduction: 0,
      recentHits: 0, hitDecayTimer: 0, suppressedTimer: 0,
      carryingWounded: false,
      kills: 0, rank: 0,
      moveGoal: null, waypoints: null, wpIndex: 0,
      targetId: null, repairBridgeId: null
    };
    units.push(unit);
    return unit;
  }

  function spawnSquad(team, kind, cx, cz, rotY) {
    var sqId = team + "_sq_" + (nextId++);
    var isCmd = kind === "commando";
    var roles = isCmd ? ["leader", "commando", "commando", "commando"] : ["leader", "rifleman", "mg", "at", "rifleman"];
    var offs = [[0, 0], [-2.2, -2.0], [-2.2, 2.0], [-4.4, -1.6], [-4.4, 1.6]];
    var spawned = [];
    for (var i = 0; i < roles.length; i++) {
      var u = spawnUnit({
        team: team, kind: isCmd ? "commando" : "infantry", role: roles[i],
        squadId: sqId, squadMaxSize: roles.length,
        x: cx + offs[i][0] * (team === "player" ? 1 : -1),
        z: cz + offs[i][1], rotY: rotY
      });
      if (u) spawned.push(u);
    }
    return { squadId: sqId, members: spawned };
  }

  // Tiền đồn (Outpost): gọi quân tại chỗ, nạp đạn, bị phá thì nổ lan
  function spawnOutpost(team, x, z) {
    if (!mapGroup) return null;
    var d = D();
    var c = CFG();
    var st = c.STRUCTURES || {};
    var safe = PF() && PF().isReady() ? PF().findNearestWalkableWorld(x, z, "infantry") : { x: x, z: z };
    var sy = d.getSurfaceHeightAt(safe.x, safe.z);

    var g = new THREE.Group();
    g.position.set(safe.x, sy, safe.z);
    var col = team === "player" ? 0x15803d : 0x991b1b;
    var base = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.4, 5.6), new THREE.MeshStandardMaterial({ color: 0x6b6a64, roughness: 0.9 }));
    base.position.y = 0.2; g.add(base);
    var tent = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.6, 4.2), new THREE.MeshStandardMaterial({ color: col, roughness: 0.92 }));
    tent.position.y = 1.6; tent.castShadow = true; g.add(tent);
    var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 6.2, 6), new THREE.MeshStandardMaterial({ color: 0xd6d3d1 }));
    pole.position.set(2.4, 3.1, 1.8); g.add(pole);
    mapGroup.add(g);

    var op = {
      id: "op_" + (nextId++),
      team: team, x: safe.x, z: safe.z,
      hp: st.outpostMaxHp || 360, maxHp: st.outpostMaxHp || 360,
      radius: 4.2, mesh: g, alive: true
    };
    outposts.push(op);
    return op;
  }

  function deployUavRecon(team, x, z) {
    if (!mapGroup) return;
    var dur = (CFG().SUPPLY && CFG().SUPPLY.uavDurationSec) || 18;
    var rad = 65;
    var ring = new THREE.Mesh(
      new THREE.RingGeometry(rad - 1.2, rad, 36),
      new THREE.MeshBasicMaterial({ color: team === "player" ? 0x38bdf8 : 0xf87171, side: THREE.DoubleSide, transparent: true, opacity: 0.45, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, D().getSurfaceHeightAt(x, z) + 0.5, z);
    mapGroup.add(ring);
    uavZones.push({ team: team, x: x, z: z, radius: rad, remaining: dur, mesh: ring });
  }

  function triggerArtilleryStrike(team, x, z) {
    var ev = (CFG().EVENTS && CFG().EVENTS.barrage) || { damage: 85, radius: 14 };
    for (var s = 0; s < 4; s++) {
      var hx = x + (Math.random() - 0.5) * 14;
      var hz = z + (Math.random() - 0.5) * 14;
      var hy = D().getSurfaceHeightAt(hx, hz) + 0.6;
      if (window.BattleFX) window.BattleFX.spawnExplosion({ x: hx, y: hy, z: hz }, "artillery");
      applyAreaExplosion(team, hx, hz, ev.radius || 14, ev.damage || 85, 110);
    }
  }

  function commandUnitsMove(unitList, tx, tz, orderMode) {
    for (var k = 0; k < unitList.length; k++) {
      var u = unitList[k];
      if (!u.alive || u.surrendered || u.speed <= 0) continue;
      var ox = (k % 3 - 1) * (u.isVehicle ? 5.8 : 2.2);
      var oz = (Math.floor(k / 3) - 0.5) * (u.isVehicle ? 5.8 : 2.2);
      var gx = tx + ox, gz = tz + oz;
      if (PF() && PF().isReady() && !PF().isWalkable(gx, gz, u.pfKind)) {
        var safe = PF().findNearestWalkableWorld(gx, gz, u.pfKind);
        gx = safe.x; gz = safe.z;
      }
      u.order = orderMode || "advance";
      u.targetId = null;
      u.moveGoal = { x: gx, z: gz };
      u.waypoints = PF() && PF().isReady() ? PF().findPath(u.x, u.z, gx, gz, u.pfKind) : [{ x: gx, z: gz }];
      u.wpIndex = 0;
    }
  }

  function commandUnitsOrder(unitList, orderMode) {
    var d = D();
    for (var i = 0; i < unitList.length; i++) {
      var u = unitList[i];
      if (!u.alive || u.surrendered) continue;
      u.order = orderMode;
      if (orderMode === "hold") {
        u.moveGoal = null;
        u.waypoints = null;
      } else if (orderMode === "retreat") {
        var hq = u.team === "player" ? d.ZONES.hqPlayer : d.ZONES.hqEnemy;
        commandUnitsMove([u], hq.x, hq.z, "retreat");
      }
    }
  }

  function commandUnitsAttack(unitList, targetUnit) {
    for (var i = 0; i < unitList.length; i++) {
      var u = unitList[i];
      if (!u.alive || u.surrendered || u.damage <= 0) continue;
      u.targetId = targetUnit.id;
      u.order = "advance";
    }
  }

  function getSquadAliveRatio(squadId) {
    var alive = 0, maxSz = 1;
    for (var i = 0; i < units.length; i++) {
      if (units[i].squadId === squadId) {
        maxSz = Math.max(maxSz, units[i].squadMaxSize || 1);
        if (units[i].alive && !units[i].surrendered) alive++;
      }
    }
    return alive / maxSz;
  }

  function getUnitCoverReduction(u) {
    var d = D(), c = CFG();
    var covMap = c.COVER_REDUCTION || { trench: 0.45, stone_wall: 0.45, wreck: 0.40, house: 0.50 };
    var best = 0;
    var cov = d.findNearestCover ? d.findNearestCover(u.x, u.z, 4.5) : null;
    if (cov) best = Math.max(best, covMap[cov.kind] || 0.45);
    for (var i = 0; i < destructibleHouses.length; i++) {
      var dh = destructibleHouses[i];
      if (dh.state >= 2) continue;
      if (Math.hypot(u.x - dh.x, u.z - dh.z) <= (dh.radius || 5.4) + 3.4) {
        best = Math.max(best, covMap.house || 0.50);
        break;
      }
    }
    return best;
  }

  function damageHouse(dh, dmg) {
    if (!dh || dh.state >= 2 || dmg <= 0) return;
    dh.hp = Math.max(0, (dh.hp || 300) - dmg);
    var ratio = dh.hp / Math.max(1, dh.maxHp || 300);
    var nextState = ratio <= 0 ? 2 : (ratio <= 0.6 ? 1 : 0);
    if (nextState !== dh.state) {
      dh.state = nextState;
      dh.intact.visible = dh.state === 0;
      dh.damaged.visible = dh.state === 1;
      dh.ruined.visible = dh.state === 2;
      if (dh.state === 2 && PF() && PF().rebuild) PF().rebuild();
    }
  }

  function applyDamageToUnit(target, rawDmg, attacker) {
    if (!target || !target.alive || target.surrendered) return;
    var dmg = rawDmg;

    // 1. Giáp trước xe tăng dày hơn giáp hông / sau
    if (target.kind === "tank" && attacker) {
      var toAtkX = attacker.x - target.x, toAtkZ = attacker.z - target.z;
      var len = Math.hypot(toAtkX, toAtkZ) || 1;
      var fwdX = Math.sin(target.rotY), fwdZ = Math.cos(target.rotY);
      var dot = (toAtkX * fwdX + toAtkZ * fwdZ) / len;
      if (dot > 0.55) {
        dmg *= (target.frontArmorMult || 0.55); // Bắn vào giáp trước giảm sát thương mạnh
      }
    }

    // 2. Ẩn nấp giảm sát thương cho bộ binh
    if (!target.isVehicle) {
      var red = getUnitCoverReduction(target);
      if (target.obj && target.obj.state === "prone") red = Math.min(0.65, red + 0.15);
      dmg *= (1 - red);
      // Bị bắn rát -> nằm xuống (suppression)
      target.recentHits++;
      target.hitDecayTimer = 4.0;
      var supThresh = (CFG().SOLDIER_BEHAVIOR && CFG().SOLDIER_BEHAVIOR.suppressionThreshold) || 3;
      if (target.recentHits >= supThresh) target.suppressedTimer = 4.5;

      // Bị đánh sườn (góc đạn từ bên hông/sau) -> dễ kích hoạt rút lui
      if (attacker) {
        var fX = Math.sin(target.rotY), fZ = Math.cos(target.rotY);
        var aX = attacker.x - target.x, aZ = attacker.z - target.z;
        var aL = Math.hypot(aX, aZ) || 1;
        if ((aX * fX + aZ * fZ) / aL < 0.1 && target.hp < target.maxHp * 0.65 && target.order !== "charge") {
          commandUnitsOrder([target], "retreat");
        }
      }
    }

    target.hp = Math.max(0, target.hp - Math.max(2, Math.round(dmg)));
    if (target.hp <= 0) {
      target.alive = false;
      target.selected = false;
      if (target.selRing) target.selRing.visible = false;
      if (target.isVehicle && window.FrontlineVehicles && window.FrontlineVehicles.setDestroyed) {
        window.FrontlineVehicles.setDestroyed(target.obj, true);
      } else if (!target.isVehicle) {
        target.obj.state = "fall";
        // Đồng đội gần nhất còn khỏe có cơ hội cõng thương binh về tiền đồn/HQ
        triggerCarryWounded(target);
      }

      // Lên hạng (Veterancy) cho người diệt
      if (attacker && attacker.alive) {
        attacker.kills++;
        var vKills = (CFG().SOLDIER_BEHAVIOR && CFG().SOLDIER_BEHAVIOR.veterancyKills) || [2, 5, 10];
        var vBonus = (CFG().SOLDIER_BEHAVIOR && CFG().SOLDIER_BEHAVIOR.veterancyBonusPerRank) || 0.12;
        var newRank = 0;
        for (var rk = 0; rk < vKills.length; rk++) {
          if (attacker.kills >= vKills[rk]) newRank = rk + 1;
        }
        if (newRank > attacker.rank) {
          attacker.rank = newRank;
          attacker.damage = Math.round(attacker.damage * (1 + vBonus));
          attacker.hp = Math.min(attacker.maxHp, attacker.hp + Math.round(attacker.maxHp * 0.25));
        }
      }

      if (onUnitLostCb) onUnitLostCb(target, attacker);
    }
  }

  function triggerCarryWounded(fallen) {
    if (!fallen || fallen.isVehicle) return;
    for (var i = 0; i < units.length; i++) {
      var ally = units[i];
      if (!ally.alive || ally.surrendered || ally.isVehicle || ally.team !== fallen.team || ally.carryingWounded) continue;
      if (ally.squadId === fallen.squadId && Math.hypot(ally.x - fallen.x, ally.z - fallen.z) < 12) {
        ally.carryingWounded = true;
        ally.obj.state = "carry";
        var home = getNearestResupplyPoint(ally.team, ally.x, ally.z);
        commandUnitsMove([ally], home.x, home.z, "retreat");
        break;
      }
    }
  }

  function applyAreaExplosion(team, hx, hz, radius, unitDmg, structDmg) {
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      if (!u.alive || u.surrendered || u.team === team) continue;
      if (Math.hypot(u.x - hx, u.z - hz) <= radius + u.radius) {
        applyDamageToUnit(u, unitDmg, null);
      }
    }
    if (structDmg > 0) {
      for (var h = 0; h < destructibleHouses.length; h++) {
        var dh = destructibleHouses[h];
        if (dh.state >= 2) continue;
        if (Math.hypot(dh.x - hx, dh.z - hz) <= (dh.radius || 5.4) + radius) {
          damageHouse(dh, structDmg);
        }
      }
      // Phá tiền đồn địch -> nổ lan
      for (var o = outposts.length - 1; o >= 0; o--) {
        var op = outposts[o];
        if (!op.alive || op.team === team) continue;
        if (Math.hypot(op.x - hx, op.z - hz) <= op.radius + radius) {
          op.hp -= structDmg;
          if (op.hp <= 0) {
            op.alive = false;
            if (op.mesh && mapGroup) mapGroup.remove(op.mesh);
            var stCfg = CFG().STRUCTURES || {};
            if (window.BattleFX) window.BattleFX.spawnExplosion({ x: op.x, y: D().getSurfaceHeightAt(op.x, op.z) + 1.0, z: op.z }, "large");
            applyAreaExplosion("neutral", op.x, op.z, stCfg.outpostBlastRadius || 12, stCfg.outpostBlastDamage || 110, 60);
            if (onStructureEventCb) onStructureEventCb("outpost_destroyed", op);
          }
        }
      }
      // Xe tăng & Pháo có thể làm sập cầu (nhưng luôn giữ ít nhất 1 cầu lớn còn nguyên để không khóa map)
      var crossings = D().CROSSINGS || [];
      var aliveMajor = 0;
      for (var c0 = 0; c0 < crossings.length; c0++) {
        if (!crossings[c0].destroyed && crossings[c0].kind !== "pontoon") aliveMajor++;
      }
      for (var c1 = 0; c1 < crossings.length; c1++) {
        var cr = crossings[c1];
        if (cr.destroyed) continue;
        if (Math.hypot(cr.x - hx, cr.z - hz) <= cr.len * 0.45 + radius * 0.5) {
          if (cr.kind !== "pontoon" && aliveMajor <= 1) continue;
          cr.hp -= structDmg * 0.65;
          if (cr.hp <= 0) {
            D().setBridgeDestroyed(cr.id, true);
            if (PF() && PF().rebuild) PF().rebuild();
            if (onStructureEventCb) onStructureEventCb("bridge_destroyed", cr);
          }
        }
      }
    }
  }

  function spawnProjectile(attacker, target) {
    if (attacker.ammo <= 0) return;
    attacker.ammo--;
    var isHeavy = attacker.kind === "tank" || attacker.kind === "howitzer";
    var col = isHeavy ? 0xffb703 : (attacker.team === "player" ? 0xffe066 : 0xfca5a5);
    var mesh = new THREE.Mesh(
      new THREE.SphereGeometry(isHeavy ? 0.38 : 0.16, 6, 6),
      new THREE.MeshBasicMaterial({ color: col })
    );
    var d = D();
    var sy = d.getSurfaceHeightAt(attacker.x, attacker.z) + (isHeavy ? 2.1 : 1.5);
    var ty = d.getSurfaceHeightAt(target.x, target.z) + 1.0;
    mesh.position.set(attacker.x, sy, attacker.z);
    mapGroup.add(mesh);

    var dist = Math.hypot(target.x - attacker.x, target.z - attacker.z);
    var speed = isHeavy ? 48 : 70;
    projectiles.push({
      mesh: mesh, attacker: attacker, team: attacker.team,
      damage: attacker.damage, houseDamage: attacker.houseDamage, splash: attacker.splash,
      target: target, sx: attacker.x, sy: sy, sz: attacker.z,
      tx: target.x, ty: ty, tz: target.z,
      arc: attacker.kind === "howitzer" ? 14 : (attacker.kind === "tank" ? 2.4 : 0.3),
      age: 0, dur: Math.max(0.08, dist / speed)
    });

    if (attacker.kind === "tank" && window.FrontlineVehicles) {
      window.FrontlineVehicles.triggerFire(attacker.obj);
    } else if (attacker.kind === "howitzer") {
      attacker.obj.recoil = 0.5;
      if (attacker.obj.flash) attacker.obj.flash.visible = true;
    }
    if (window.GameAudio && window.GameAudio.playShot) {
      window.GameAudio.playShot(isHeavy ? "shell" : "bullet");
    }
  }

  function getNearestResupplyPoint(team, x, z) {
    var hq = team === "player" ? D().ZONES.hqPlayer : D().ZONES.hqEnemy;
    var best = { x: hq.x, z: hq.z }, bestD = Math.hypot(hq.x - x, hq.z - z);
    for (var i = 0; i < outposts.length; i++) {
      var op = outposts[i];
      if (!op.alive || op.team !== team) continue;
      var dd = Math.hypot(op.x - x, op.z - z);
      if (dd < bestD) { bestD = dd; best = { x: op.x, z: op.z }; }
    }
    return best;
  }

  function getWeatherSightMult() {
    if (window.FrontlineRules && window.FrontlineRules.getWeatherSightMult) {
      return window.FrontlineRules.getWeatherSightMult();
    }
    return 1.0;
  }

  function isEnemyVisibleToTeam(enemyUnit, observerTeam) {
    var d = D();
    var sightMult = getWeatherSightMult();
    var concealR = (CFG().TERRAIN && CFG().TERRAIN.forestConcealRange) || 20;

    // 1. Nằm trong vùng UAV của observerTeam
    for (var u = 0; u < uavZones.length; u++) {
      var uz = uavZones[u];
      if (uz.team === observerTeam && Math.hypot(enemyUnit.x - uz.x, enemyUnit.z - uz.z) <= uz.radius) {
        return true;
      }
    }
    // 2. Trong tầm nhìn + LOS của ít nhất 1 đơn vị đồng minh
    var inFor = d.isInForest(enemyUnit.x, enemyUnit.z);
    for (var i = 0; i < units.length; i++) {
      var obs = units[i];
      if (!obs.alive || obs.surrendered || obs.team !== observerTeam) continue;
      var maxSight = (obs.sight || 44) * sightMult;
      if (d.isHighHill(obs.x, obs.z)) maxSight *= 1.25;
      var dist = Math.hypot(enemyUnit.x - obs.x, enemyUnit.z - obs.z);
      if (dist > maxSight) continue;
      if (inFor && dist > concealR) continue;
      if (d.hasLineOfSight(obs.x, obs.z, enemyUnit.x, enemyUnit.z)) return true;
    }
    return false;
  }

  function findBestTarget(u) {
    if (u.damage <= 0 || u.ammo <= 0 || u.carryingWounded || u.surrendered) return null;
    var d = D(), c = CFG();
    var hillMult = d.isHighHill(u.x, u.z) ? ((c.TERRAIN && c.TERRAIN.highHillRangeMult) || 1.25) : 1.0;
    var effRange = u.range * hillMult * getWeatherSightMult();
    var concealR = (c.TERRAIN && c.TERRAIN.forestConcealRange) || 20;
    var best = null, bestD = effRange;

    for (var i = 0; i < units.length; i++) {
      var cand = units[i];
      if (!cand.alive || cand.surrendered || cand.team === u.team) continue;
      var dist = Math.hypot(cand.x - u.x, cand.z - u.z);
      if (dist > bestD) continue;
      if (d.isInForest(cand.x, cand.z) && dist > concealR) continue;
      if (u.kind !== "howitzer" && !d.hasLineOfSight(u.x, u.z, cand.x, cand.z)) continue;
      bestD = dist; best = cand;
    }
    return best;
  }

  function resolveCollisions() {
    var d = D();
    var obs = d.getObstacles();
    for (var iter = 0; iter < 3; iter++) {
      for (var i = 0; i < units.length; i++) {
        var a = units[i];
        if (!a.alive) continue;
        for (var j = i + 1; j < units.length; j++) {
          var b = units[j];
          if (!b.alive) continue;
          var dx = a.x - b.x, dz = a.z - b.z;
          var minD = a.radius + b.radius + (a.isVehicle || b.isVehicle ? 0.55 : 0.35);
          var d2 = dx * dx + dz * dz;
          if (d2 < minD * minD) {
            var dist = Math.sqrt(d2) || 0.01;
            var ov = (minD - dist) * 0.5;
            var ax = a.x + (dx / dist) * ov, az = a.z + (dz / dist) * ov;
            var bx = b.x - (dx / dist) * ov, bz = b.z - (dz / dist) * ov;
            if (a.speed > 0 && !d.isWater(ax, az) && !d.isSteepSlope(ax, az)) { a.x = ax; a.z = az; }
            if (b.speed > 0 && !d.isWater(bx, bz) && !d.isSteepSlope(bx, bz)) { b.x = bx; b.z = bz; }
          }
        }
      }
      for (var m = 0; m < units.length; m++) {
        var u = units[m];
        if (!u.alive || u.speed <= 0) continue;
        for (var o = 0; o < obs.length; o++) {
          var ob = obs[o];
          if (!ob.alive || (ob.refObj && ob.refObj.state >= 2)) continue;
          var odx = u.x - ob.x, odz = u.z - ob.z;
          var oMin = ob.radius + u.radius + 0.25;
          var od2 = odx * odx + odz * odz;
          if (od2 < oMin * oMin) {
            var od = Math.sqrt(od2) || 0.01;
            var cx = ob.x + (odx / od) * oMin, cz = ob.z + (odz / od) * oMin;
            if (!d.isWater(cx, cz) && !d.isSteepSlope(cx, cz)) { u.x = cx; u.z = cz; }
          }
        }
        u.x = Math.max(-d.HALF_W + 10, Math.min(d.HALF_W - 10, u.x));
        u.z = Math.max(-d.HALF_H + 10, Math.min(d.HALF_H - 10, u.z));
        if (d.isWater(u.x, u.z) || d.isSteepSlope(u.x, u.z)) {
          var safeW = PF() && PF().isReady() ? PF().findNearestWalkableWorld(u.x, u.z, u.pfKind) : null;
          if (safeW) { u.x = safeW.x; u.z = safeW.z; }
        }
      }
    }
  }

  function update(dt, elapsedSec) {
    if (dt <= 0) return;
    var d = D(), c = CFG();
    var beh = c.SOLDIER_BEHAVIOR || {};

    // Cập nhật UAV hết hạn
    for (var uz = uavZones.length - 1; uz >= 0; uz--) {
      uavZones[uz].remaining -= dt;
      if (uavZones[uz].remaining <= 0) {
        if (uavZones[uz].mesh && mapGroup) mapGroup.remove(uavZones[uz].mesh);
        uavZones.splice(uz, 1);
      }
    }

    // 1. Cập nhật từng đơn vị
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      if (!u.alive) {
        if (!u.isVehicle && window.FrontlineSoldiers) window.FrontlineSoldiers.updateSoldier(u.obj, dt, elapsedSec);
        if (u.isVehicle && window.FrontlineVehicles) window.FrontlineVehicles.updateVehicle(u.obj, dt, elapsedSec, 0);
        continue;
      }

      if (u.surrendered) {
        if (!u.isVehicle && window.FrontlineSoldiers) {
          u.obj.state = "surrender";
          window.FrontlineSoldiers.updateSoldier(u.obj, dt, elapsedSec);
        }
        continue;
      }

      if (u.fireCooldown > 0) u.fireCooldown = Math.max(0, u.fireCooldown - dt);
      if (u.hitDecayTimer > 0) {
        u.hitDecayTimer -= dt;
        if (u.hitDecayTimer <= 0) u.recentHits = 0;
      }
      if (u.suppressedTimer > 0) u.suppressedTimer = Math.max(0, u.suppressedTimer - dt);
      u.curSpeed = 0;

      // Nạp lại đạn & trả thương binh khi đứng gần HQ hoặc Tiền đồn phe mình
      var resup = getNearestResupplyPoint(u.team, u.x, u.z);
      if (Math.hypot(u.x - resup.x, u.z - resup.z) <= 18) {
        if (u.ammo < u.maxAmmo) u.ammo = u.maxAmmo;
        if (u.carryingWounded) {
          u.carryingWounded = false;
          u.hp = Math.min(u.maxHp, u.hp + 40);
          u.order = "hold";
        }
      }

      // Kiểm tra bị vây áp đảo -> đầu hàng; hoặc mất >= 50% tiểu đội -> rút
      if (!u.isVehicle && u.order !== "charge" && u.order !== "retreat") {
        var nearEn = 0, nearAl = 0;
        for (var j = 0; j < units.length; j++) {
          var o = units[j];
          if (!o.alive || o.surrendered) continue;
          if (Math.hypot(o.x - u.x, o.z - u.z) <= 16) {
            if (o.team === u.team) nearAl++; else nearEn++;
          }
        }
        if (nearEn >= 3 && nearEn >= nearAl * (beh.surrenderEnemyRatio || 2.5) && u.hp < u.maxHp * 0.65) {
          u.surrendered = true;
          u.selected = false;
          if (u.selRing) u.selRing.visible = false;
          u.obj.state = "surrender";
          if (onUnitLostCb) onUnitLostCb(u, null);
          continue;
        }
        if (getSquadAliveRatio(u.squadId) <= (beh.retreatLossRatio || 0.50) && u.hp < u.maxHp * 0.5) {
          commandUnitsOrder([u], "retreat");
        }
      }

      // Đặc công sửa cầu sập gần đó
      if (u.kind === "commando") {
        var crossings = d.CROSSINGS || [];
        var repTime = (c.STRUCTURES && c.STRUCTURES.bridgeRepairSec) || 12;
        for (var bc = 0; bc < crossings.length; bc++) {
          var cr = crossings[bc];
          if (cr.destroyed && Math.hypot(u.x - cr.x, u.z - cr.z) <= cr.len * 0.75) {
            cr.repairProgress += dt;
            if (cr.repairProgress >= repTime) {
              d.setBridgeDestroyed(cr.id, false);
              if (PF() && PF().rebuild) PF().rebuild();
              if (onStructureEventCb) onStructureEventCb("bridge_repaired", cr);
            }
          }
        }
      }

      // Tìm mục tiêu
      var target = null;
      if (u.targetId) {
        for (var ti = 0; ti < units.length; ti++) {
          if (units[ti].id === u.targetId && units[ti].alive && !units[ti].surrendered) { target = units[ti]; break; }
        }
        if (!target) u.targetId = null;
      }
      if (!target && u.order !== "retreat") target = findBestTarget(u);

      var hillMult = d.isHighHill(u.x, u.z) ? ((c.TERRAIN && c.TERRAIN.highHillRangeMult) || 1.25) : 1.0;
      var inRange = target && (Math.hypot(target.x - u.x, target.z - u.z) <= u.range * hillMult);

      if (target && !inRange && u.targetId && u.speed > 0 && (!u.waypoints || u.waypoints.length === 0)) {
        u.waypoints = PF() && PF().isReady() ? PF().findPath(u.x, u.z, target.x, target.z, u.pfKind) : [{ x: target.x, z: target.z }];
        u.wpIndex = 0;
      }

      // Di chuyển A* (nếu bị bắn rát nằm xuống thì dừng trừ khi Xung phong hoặc Rút lui)
      var moved = false;
      var canMoveNow = u.speed > 0 && u.waypoints && u.wpIndex < u.waypoints.length &&
        !(inRange && u.targetId) &&
        !(u.suppressedTimer > 0 && u.order !== "charge" && u.order !== "retreat");

      if (canMoveNow) {
        var wp = u.waypoints[u.wpIndex];
        var dx = wp.x - u.x, dz = wp.z - u.z;
        var dist = Math.hypot(dx, dz);
        if (dist < (u.isVehicle ? 3.4 : 1.8)) {
          u.wpIndex++;
          if (u.wpIndex >= u.waypoints.length) { u.waypoints = null; u.moveGoal = null; }
        } else {
          var dirX = dx / dist, dirZ = dz / dist;
          // Xe 2 chiều đi 2 làn phải (+1.5m) trên đường/cầu
          if (u.isVehicle && (d.isNearRoad(u.x, u.z, 2.0) || d.getCrossingAt(u.x, u.z))) {
            var rX = -dirZ, rZ = dirX;
            var lx = wp.x + rX * 1.5, lz = wp.z + rZ * 1.5;
            if (!d.isWater(lx, lz)) {
              var ldx = lx - u.x, ldz = lz - u.z, ld = Math.hypot(ldx, ldz) || 1;
              dirX = ldx / ld; dirZ = ldz / ld;
            }
          }
          var spd = u.speed;
          if (u.kind === "tank" && d.isInForest(u.x, u.z)) spd *= ((c.TERRAIN && c.TERRAIN.forestTankSpeedMult) || 0.55);
          if (u.carryingWounded) spd *= (beh.carryWoundedSpeedMult || 0.65);
          if (u.order === "charge") spd *= 1.15;

          var step = Math.min(dist, spd * dt);
          var nx = u.x + dirX * step, nz = u.z + dirZ * step;
          if (!d.isWater(nx, nz) && !d.isSteepSlope(nx, nz) && !(u.kind === "truck" && d.isInForest(nx, nz))) {
            u.x = nx; u.z = nz;
            u.curSpeed = spd;
            u.rotY = Math.atan2(dirX, dirZ);
            moved = true;
          } else if (u.moveGoal && PF() && PF().isReady()) {
            u.waypoints = PF().findPath(u.x, u.z, u.moveGoal.x, u.moveGoal.z, u.pfKind);
            u.wpIndex = 0;
          } else {
            u.waypoints = null;
          }
        }
      }

      // Không lệnh -> tự tìm chỗ nấp gần (bán kính 12m) và bắn, KHÔNG tự chạy đi chiếm cả map
      if (!u.isVehicle && !moved && !u.carryingWounded && u.suppressedTimer <= 0) {
        var cov = d.findNearestCover ? d.findNearestCover(u.x, u.z, 12) : null;
        if (cov) {
          var cdx = cov.x - u.x, cdz = cov.z - u.z, cd = Math.hypot(cdx, cdz);
          if (cd > 1.3 && !d.isWater(u.x + (cdx / cd) * 0.5, u.z + (cdz / cd) * 0.5)) {
            u.x += (cdx / cd) * Math.min(cd, u.speed * 0.75 * dt);
            u.z += (cdz / cd) * Math.min(cd, u.speed * 0.75 * dt);
            u.rotY = Math.atan2(cdx, cdz);
            u.obj.state = "crouch";
            moved = true;
          } else {
            u.inCover = true;
          }
        }
      }

      // Giao chiến khi có mục tiêu trong tầm
      if (inRange && target && u.ammo > 0 && !u.carryingWounded) {
        u.rotY = Math.atan2(target.x - u.x, target.z - u.z);
        if (!u.isVehicle && !moved) u.obj.state = u.suppressedTimer > 0 ? "prone" : "aim";
        if (u.fireCooldown <= 0) {
          u.fireCooldown = u.fireRate * (0.9 + Math.random() * 0.2);
          spawnProjectile(u, target);
        }
      } else if (!u.isVehicle) {
        if (u.carryingWounded) u.obj.state = "carry";
        else if (u.suppressedTimer > 0) u.obj.state = "prone";
        else u.obj.state = moved ? (u.order === "charge" ? "run" : "walk") : (u.inCover ? "crouch" : "idle");
      }
    }

    // 2. Giải va chạm cứng
    resolveCollisions();

    // 3. Đồng bộ 3D & áp dụng Tầm nhìn (Fog of War cho quân địch)
    for (var k = 0; k < units.length; k++) {
      var u2 = units[k];
      var y0 = d.getSurfaceHeightAt(u2.x, u2.z);
      u2.obj.root.position.set(u2.x, y0, u2.z);
      u2.obj.root.rotation.y = u2.rotY;

      if (fogOfWarEnabled && u2.team === "enemy" && u2.alive) {
        u2.obj.root.visible = isEnemyVisibleToTeam(u2, "player");
      } else {
        u2.obj.root.visible = true;
      }

      if (u2.kind === "howitzer") {
        if (u2.obj.recoil > 0) {
          u2.obj.recoil = Math.max(0, u2.obj.recoil - dt * 1.6);
          u2.obj.barrelGroup.position.z = 0.48 - u2.obj.recoil;
          if (u2.obj.flash && u2.obj.recoil < 0.38) u2.obj.flash.visible = false;
        }
        if (u2.obj.crew && window.FrontlineSoldiers) {
          for (var ci = 0; ci < u2.obj.crew.length; ci++) window.FrontlineSoldiers.updateSoldier(u2.obj.crew[ci], dt, elapsedSec);
        }
      } else if (u2.isVehicle && window.FrontlineVehicles) {
        var y1 = d.getSurfaceHeightAt(u2.x + Math.sin(u2.rotY) * 2.2, u2.z + Math.cos(u2.rotY) * 2.2);
        u2.obj.speed = u2.curSpeed;
        window.FrontlineVehicles.updateVehicle(u2.obj, dt, elapsedSec, -Math.atan2(y1 - y0, 2.2));
      } else if (!u2.isVehicle && window.FrontlineSoldiers) {
        window.FrontlineSoldiers.updateSoldier(u2.obj, dt, elapsedSec);
      }
    }

    // 4. Cập nhật đạn bay & vụ nổ
    for (var p = projectiles.length - 1; p >= 0; p--) {
      var pr = projectiles[p];
      pr.age += dt;
      var f = Math.min(1, pr.age / pr.dur);
      pr.mesh.position.set(
        pr.sx + (pr.tx - pr.sx) * f,
        pr.sy + (pr.ty - pr.sy) * f + Math.sin(f * Math.PI) * pr.arc,
        pr.sz + (pr.tz - pr.sz) * f
      );
      if (f >= 1) {
        if (mapGroup) mapGroup.remove(pr.mesh);
        pr.mesh.geometry.dispose(); pr.mesh.material.dispose();

        if (pr.target && pr.target.alive) {
          applyDamageToUnit(pr.target, pr.damage, pr.attacker);
        }
        if (pr.splash > 0 || pr.houseDamage >= 15) {
          applyAreaExplosion(pr.team, pr.tx, pr.tz, Math.max(2.5, pr.splash), pr.damage * 0.55, pr.houseDamage);
        }
        if (window.BattleFX && pr.splash > 0) {
          window.BattleFX.spawnExplosion({ x: pr.tx, y: pr.ty, z: pr.tz }, pr.splash > 5 ? "artillery" : "medium");
        }
        projectiles.splice(p, 1);
      }
    }
  }

  return {
    init: init,
    clear: clear,
    update: update,
    spawnUnit: spawnUnit,
    spawnSquad: spawnSquad,
    spawnOutpost: spawnOutpost,
    deployUavRecon: deployUavRecon,
    triggerArtilleryStrike: triggerArtilleryStrike,
    commandUnitsMove: commandUnitsMove,
    commandUnitsOrder: commandUnitsOrder,
    commandUnitsAttack: commandUnitsAttack,
    isEnemyVisibleToTeam: isEnemyVisibleToTeam,
    getUnits: function () { return units; },
    getOutposts: function () { return outposts; },
    getHouses: function () { return destructibleHouses; },
    setFogOfWar: function (v) { fogOfWarEnabled = Boolean(v); }
  };
})();