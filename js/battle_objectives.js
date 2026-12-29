// Hệ thống Cứ Điểm Chiếm Được (Đợt 2 - v1.0.18):
// - Mỗi bản đồ 4x có 4 cứ điểm trên đất đi được: Sân bay, Cảng, Đầu cầu/Thị trấn, Radar/Kho dầu
// - Bộ binh hoặc Đặc công đứng trong vùng (không có địch) 10 giây sẽ chiếm được; địch có thể giành lại
// - Hiệu ứng: Sân bay (thả máy bay nhanh x2), Cảng (thả tàu gần mặt trận),
//   Đầu cầu/Thị trấn (thả quân Bộ tại đó), Radar (địch không chặn được ICBM), Kho dầu (hồi kỹ năng tướng nhanh)
window.BattleObjectives = (function () {
  var group = null;
  var points = [];
  var active = false;

  function getCfg() {
    var b = (window.GameConfig && window.GameConfig.BATTLE) || {};
    return b.CAPTURE_POINTS || {
      CAPTURE_TIME_SEC: 10.0,
      CAPTURE_RADIUS: 14.0,
      DEPLOY_RADIUS: 18.0,
      AIRFIELD_COOLDOWN_MULT: 0.5,
      OIL_SKILL_COOLDOWN_MULT: 0.65,
      BY_TERRAIN: {}
    };
  }

  function ownerColorHex(owner) {
    if (owner === "player") return 0x22c55e;
    if (owner === "enemy") return 0xef4444;
    return 0x94a3b8;
  }

  function createPointVisual(pt, radius) {
    var g = new THREE.Group();
    g.position.set(pt.x, pt.y, pt.z);

    // Vòng ranh giới cứ điểm trên mặt đất
    var ringMat = new THREE.MeshBasicMaterial({
      color: ownerColorHex(pt.owner),
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    var outerRing = new THREE.Mesh(new THREE.RingGeometry(radius - 0.65, radius, 32), ringMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.25;
    g.add(outerRing);

    // Đĩa tiến độ chiếm (phóng to dần từ 0 -> 1 khi đang chiếm)
    var progMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    var progDisk = new THREE.Mesh(new THREE.CircleGeometry(radius - 0.8, 32), progMat);
    progDisk.rotation.x = -Math.PI / 2;
    progDisk.position.y = 0.22;
    progDisk.scale.set(0.01, 0.01, 1);
    progDisk.visible = false;
    g.add(progDisk);

    // Cột cờ & lá cờ 3D
    var pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.18, 7.5, 6),
      new THREE.MeshLambertMaterial({ color: 0xe2e8f0 })
    );
    pole.position.y = 3.75;
    pole.castShadow = true;
    g.add(pole);

    var flagMat = new THREE.MeshBasicMaterial({ color: ownerColorHex(pt.owner), side: THREE.DoubleSide });
    var flag = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.2), flagMat);
    flag.position.set(1.85, 6.2, 0);
    g.add(flag);

    return {
      group: g,
      ringMat: ringMat,
      progMat: progMat,
      progDisk: progDisk,
      flag: flag,
      flagMat: flagMat
    };
  }

  function init(parentGroup, terrainType) {
    clear();
    if (!parentGroup) return;
    var cfg = getCfg();
    var defs = (cfg.BY_TERRAIN && cfg.BY_TERRAIN[terrainType]) || [];
    if (!defs || defs.length === 0) return;

    group = new THREE.Group();
    group.name = "battle_objectives_group";
    points = [];

    var capRad = cfg.CAPTURE_RADIUS || 14.0;
    for (var i = 0; i < defs.length; i++) {
      var d = defs[i];
      var px = d.x;
      var pz = d.z;
      if (window.BattleMap && window.BattleMap.isLand && !window.BattleMap.isLand(px, pz)) {
        var safe = window.BattleMap.findNearestLandPoint ? window.BattleMap.findNearestLandPoint(px, pz, 40) : null;
        if (safe) { px = safe.x; pz = safe.z; }
      }
      var py = (window.BattleMap && window.BattleMap.getHeightAt) ? window.BattleMap.getHeightAt(px, pz) : 0.2;
      var pt = {
        id: d.id,
        name: d.name,
        kind: d.kind, // "airfield" | "port" | "town" | "bridgehead" | "radar" | "oil_depot"
        x: px,
        y: py,
        z: pz,
        seaSpawn: d.seaSpawn || null,
        radius: capRad,
        owner: "neutral", // "neutral" | "player" | "enemy"
        capturingTeam: null,
        progress: 0, // 0..1
        visual: null
      };
      pt.visual = createPointVisual(pt, capRad);
      group.add(pt.visual.group);
      points.push(pt);
    }

    parentGroup.add(group);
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
    points = [];
    active = false;
  }

  function update(dt, elapsedSec) {
    if (!active || points.length === 0) return;
    var cfg = getCfg();
    var capTime = Math.max(1.0, cfg.CAPTURE_TIME_SEC || 10.0);
    var allUnits = (window.BattleUnits && window.BattleUnits.getAll) ? window.BattleUnits.getAll() : [];

    for (var i = 0; i < points.length; i++) {
      var pt = points[i];
      if (pt.visual && pt.visual.flag) {
        pt.visual.flag.rotation.y = Math.sin((elapsedSec || 0) * 3.8 + i) * 0.18;
      }
      if (dt <= 0) continue;

      var pCap = 0, pAny = 0, eCap = 0, eAny = 0;
      var r2 = pt.radius * pt.radius;
      for (var uIdx = 0; uIdx < allUnits.length; uIdx++) {
        var u = allUnits[uIdx];
        if (!u.alive || u.isMine || u.isAir || u.isNaval || u.isBuilding) continue;
        var dx = u.x - pt.x;
        var dz = u.z - pt.z;
        if (dx * dx + dz * dz <= r2) {
          var isInf = (u.type === "infantry" || u.type === "commando");
          if (u.team === "player") {
            pAny++;
            if (isInf) pCap++;
          } else if (u.team === "enemy") {
            eAny++;
            if (isInf) eCap++;
          }
        }
      }

      var capTeam = null;
      if (pCap > 0 && eAny === 0 && pt.owner !== "player") capTeam = "player";
      else if (eCap > 0 && pAny === 0 && pt.owner !== "enemy") capTeam = "enemy";

      if (capTeam) {
        if (pt.capturingTeam !== capTeam) {
          pt.capturingTeam = capTeam;
          pt.progress = 0;
        }
        pt.progress = Math.min(1, pt.progress + dt / capTime);
        if (pt.progress >= 1) {
          pt.owner = capTeam;
          pt.capturingTeam = null;
          pt.progress = 0;
          if (pt.visual) {
            var col = ownerColorHex(pt.owner);
            pt.visual.ringMat.color.setHex(col);
            pt.visual.flagMat.color.setHex(col);
          }
          if (window.GameUI && window.GameUI.showToast) {
            var who = capTeam === "player" ? "🏳️ Đã chiếm" : "⚠️ Địch chiếm";
            window.GameUI.showToast(who + " cứ điểm: " + pt.name);
          }
        }
      } else if (pAny === 0 && eAny === 0 && pt.progress > 0) {
        pt.progress = Math.max(0, pt.progress - dt * 0.15);
        if (pt.progress <= 0) pt.capturingTeam = null;
      }

      if (pt.visual && pt.visual.progDisk) {
        if (pt.progress > 0.01) {
          pt.visual.progDisk.visible = true;
          pt.visual.progDisk.scale.set(pt.progress, pt.progress, 1);
          pt.visual.progMat.color.setHex(pt.capturingTeam === "player" ? 0x4ade80 : 0xf87171);
        } else {
          pt.visual.progDisk.visible = false;
        }
      }
    }
  }

  function hasKind(team, kind) {
    for (var i = 0; i < points.length; i++) {
      if (points[i].owner === team && points[i].kind === kind) return true;
    }
    return false;
  }

  function getAirCooldownMult(team) {
    var cfg = getCfg();
    return hasKind(team, "airfield") ? (cfg.AIRFIELD_COOLDOWN_MULT || 0.5) : 1.0;
  }

  function getSkillCooldownMult(team) {
    var cfg = getCfg();
    return hasKind(team, "oil_depot") ? (cfg.OIL_SKILL_COOLDOWN_MULT || 0.65) : 1.0;
  }

  function hasRadar(team) {
    return hasKind(team, "radar");
  }

  function isInsideCapturedDeployZone(team, domain, x, z) {
    var cfg = getCfg();
    var depR = cfg.DEPLOY_RADIUS || 18.0;
    for (var i = 0; i < points.length; i++) {
      var pt = points[i];
      if (pt.owner !== team) continue;
      if (domain === "ground" && (pt.kind === "town" || pt.kind === "bridgehead")) {
        if (Math.hypot(x - pt.x, z - pt.z) <= depR) return true;
      }
      if (domain === "sea" && pt.kind === "port" && pt.seaSpawn) {
        if (Math.hypot(x - pt.seaSpawn.x, z - pt.seaSpawn.z) <= depR + 8) return true;
      }
    }
    return false;
  }

  function getNearestUncapturedForTeam(team, x, z) {
    var best = null;
    var bestD = 1e9;
    for (var i = 0; i < points.length; i++) {
      var pt = points[i];
      if (pt.owner === team) continue;
      var d = Math.hypot(pt.x - x, pt.z - z);
      if (d < bestD) { bestD = d; best = pt; }
    }
    return best;
  }

  function getById(id) {
    for (var i = 0; i < points.length; i++) {
      if (points[i].id === id) return points[i];
    }
    return null;
  }

  return {
    init: init,
    clear: clear,
    update: update,
    getAll: function () { return points; },
    getById: getById,
    hasRadar: hasRadar,
    getAirCooldownMult: getAirCooldownMult,
    getSkillCooldownMult: getSkillCooldownMult,
    isInsideCapturedDeployZone: isInsideCapturedDeployZone,
    getNearestUncapturedForTeam: getNearestUncapturedForTeam
  };
})();
