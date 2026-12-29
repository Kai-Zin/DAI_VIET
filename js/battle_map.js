// Dựng chiến trường 3D isometric (v1.0.3):
// - Map "coastal" (Ven biển): dùng hệ thống địa hình liên tục 4x (BattleCoastalTerrain + BattleCoastalProps + BattlePathfinding)
// - 3 map còn lại ("land", "archipelago", "combined"): giữ nguyên hoàn toàn như cũ
window.BattleMap = (function () {
  var mapGroup = null;
  var deployZonesGroup = null;
  var deployZoneVisuals = { ground: null, sea: null, air: null };
  var currentTerrain = "land";
  var currentBattleMode = "attack";
  var currentDefenseKind = "territory";
  var currentLayeredDefense = false;
  var usingCoastal4x = false;
  var activeTerrainMod = null;

  var waterTex = null;
  var animatedFlags = [];
  var animatedRadars = [];
  var obstacles = [];
  var staticObstacles = [];
  var mapHalfW = 60;
  var mapHalfH = 37;

  function toHexCss(num) {
    var s = (num >>> 0).toString(16);
    while (s.length < 6) s = "0" + s;
    return "#" + s;
  }

  function makeBox(w, h, d, mat, x, y, z, shadow) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = shadow !== false;
    m.receiveShadow = true;
    return m;
  }

  function makeCyl(rt, rb, h, segs, mat, x, y, z, shadow) {
    var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs || 8), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = shadow !== false;
    m.receiveShadow = true;
    return m;
  }

  function getBattleCfg() {
    return (window.GameConfig && window.GameConfig.BATTLE) || {};
  }

  function isCoastal4x() {
    return Boolean(activeTerrainMod);
  }

  function isLarge4x() {
    return Boolean(activeTerrainMod);
  }

  function getActiveTerrainMod() {
    return activeTerrainMod;
  }

  function addStaticObstacle(x, z, radius, domain) {
    staticObstacles.push({ x: x, z: z, radius: radius || 4.0, domain: domain || "ground" });
  }

  function getStaticObstacles() {
    return staticObstacles;
  }

  // Tính độ cao mặt cầu mượt mà (gồm nhịp chính + 2 nhịp dốc nối êm xuống mặt đất)
  function getBridgeHeightAt(x, z) {
    if (!activeTerrainMod || !activeTerrainMod.getBridges) return null;
    var bridges = activeTerrainMod.getBridges();
    for (var i = 0; i < bridges.length; i++) {
      var b = bridges[i];
      var dx = x - b.x;
      var dz = z - b.z;
      var ang = b.angle || 0;
      var ca = Math.cos(ang);
      var sa = Math.sin(ang);
      var lx = dx * ca - dz * sa;
      var lz = dx * sa + dz * ca;

      var len = usingCoastal4x ? ((b.length || 24) + 6) : (b.length || 30);
      var w = b.width || 12.0;
      var mainHalf = len * 0.34;
      var rampLen = len * 0.28 + 3.0;
      var totalHalf = mainHalf + rampLen;

      if (Math.abs(lx) <= w * 0.65 && Math.abs(lz) <= totalHalf) {
        var deckY = (usingCoastal4x ? 4.5 : (b.deckY || 4.8)) + 0.38;
        if (Math.abs(lz) <= mainHalf) {
          return deckY;
        }
        var t = (Math.abs(lz) - mainHalf) / Math.max(0.5, rampLen);
        t = Math.max(0, Math.min(1, t));
        var groundH = Math.max(1.5, activeTerrainMod.getHeightAt(x, z));
        return deckY * (1 - t) + groundH * t;
      }
    }
    return null;
  }

  function getHeightAt(x, z) {
    if (activeTerrainMod) {
      var bh = getBridgeHeightAt(x, z);
      if (bh !== null) return bh;
      return Math.max(0.02, activeTerrainMod.getHeightAt(x, z));
    }
    return hasWater() ? 0.28 : 0.0;
  }

  function getWaterTexture() {
    if (waterTex) return waterTex;
    var c = document.createElement("canvas");
    c.width = 256; c.height = 256;
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#165578";
    ctx.fillRect(0, 0, 256, 256);
    for (var i = 0; i < 75; i++) {
      var x = (i * 47) % 256;
      var y = (i * 31) % 256;
      ctx.fillStyle = i % 2 === 0 ? "rgba(96, 178, 214, 0.28)" : "rgba(12, 48, 72, 0.35)";
      ctx.fillRect(x, y, 18 + (i % 26), 3);
    }
    waterTex = new THREE.CanvasTexture(c);
    waterTex.wrapS = THREE.RepeatWrapping;
    waterTex.wrapT = THREE.RepeatWrapping;
    waterTex.repeat.set(18, 12);
    return waterTex;
  }

  // HÀM DUY NHẤT quyết định loại địa hình: "bridge" | "water" | "mountain" | "land"
  // Dùng chung cho vùng đặt quân, tìm đường A*, di chuyển đơn vị và bản đồ nhỏ
  function getTerrainCellType(x, z) {
    if (activeTerrainMod) {
      if (getBridgeHeightAt(x, z) !== null) return "bridge";
      var h = activeTerrainMod.getHeightAt ? activeTerrainMod.getHeightAt(x, z) : 0;
      if (h < 0.08) return "water";
      if (activeTerrainMod.isHighMountain && activeTerrainMod.isHighMountain(x, z)) return "mountain";
      return "land";
    }
    if (currentTerrain === "land") return "land";
    if (currentTerrain === "coastal") return z > 6.5 ? "water" : "land";
    if (currentTerrain === "combined") {
      if (x >= 26 && z <= 20) return "land";
      return z > 7.5 ? "water" : "land";
    }
    if (currentTerrain === "archipelago") {
      if (x >= -56 && x <= -28 && z >= -22 && z <= 12) return "land";
      if (x >= -14 && x <= 12 && z >= -20 && z <= 9) return "land";
      if (x >= 22 && x <= 56 && z >= -25 && z <= 14) return "land";
      if (x >= -29 && x <= -13 && z >= -6.5 && z <= 1.5) return "bridge";
      if (x >= 11 && x <= 23 && z >= -6.5 && z <= 1.5) return "bridge";
      return "water";
    }
    return "land";
  }

  function isBridge(x, z) { return getTerrainCellType(x, z) === "bridge"; }
  function isWater(x, z) { return getTerrainCellType(x, z) === "water"; }
  function isLand(x, z) {
    var t = getTerrainCellType(x, z);
    return t === "land" || t === "bridge";
  }
  function hasWater() { return currentTerrain !== "land"; }
  function getTerrainType() { return currentTerrain; }
  function getBattleMode() { return currentBattleMode; }
  function getDefenseKind() { return currentDefenseKind; }
  function isLayeredDefense() { return currentLayeredDefense; }

  function findNearestLandPoint(x, z, maxDist) {
    if (!hasWater()) return { x: x, z: z };
    var limit = maxDist || (activeTerrainMod ? 26 : 10.5);
    var best = null;
    var bestD2 = limit * limit;
    var step = activeTerrainMod ? 2.5 : 1.6;
    for (var dx = -limit; dx <= limit; dx += step) {
      for (var dz = -limit; dz <= limit; dz += step) {
        var d2 = dx * dx + dz * dz;
        if (d2 > bestD2) continue;
        var px = x + dx;
        var pz = z + dz;
        if (Math.abs(px) > mapHalfW - 4 || Math.abs(pz) > mapHalfH - 4) continue;
        if (isLand(px, pz) && (!activeTerrainMod || !activeTerrainMod.isHighMountain(px, pz))) {
          bestD2 = d2;
          best = { x: px, z: pz };
        }
      }
    }
    return best;
  }

  function getDeployZones() {
    var cfg = getBattleCfg();
    if (usingCoastal4x && cfg.COASTAL_4X) {
      return currentBattleMode === "defense" ? cfg.COASTAL_4X.DEFENSE_DEPLOY_ZONES : cfg.COASTAL_4X.DEPLOY_ZONES;
    }
    if (currentTerrain === "archipelago" && activeTerrainMod && cfg.ARCHIPELAGO_4X) {
      return currentBattleMode === "defense" ? cfg.ARCHIPELAGO_4X.DEFENSE_DEPLOY_ZONES : cfg.ARCHIPELAGO_4X.DEPLOY_ZONES;
    }
    if (currentTerrain === "combined" && activeTerrainMod && cfg.COMBINED_4X) {
      return currentBattleMode === "defense" ? cfg.COMBINED_4X.DEFENSE_DEPLOY_ZONES : cfg.COMBINED_4X.DEPLOY_ZONES;
    }
    if (currentTerrain === "land" && activeTerrainMod && cfg.LAND_4X) {
      return currentBattleMode === "defense" ? cfg.LAND_4X.DEFENSE_DEPLOY_ZONES : cfg.LAND_4X.DEPLOY_ZONES;
    }
    var byT = cfg.DEPLOY_ZONES_BY_TERRAIN || {};
    var zSet = byT[currentTerrain] || byT.land;
    if (zSet) return zSet;
    return {
      ground: cfg.DEPLOY_ZONE || { minX: -52, maxX: -30, minZ: -24, maxZ: 24 },
      sea: null,
      air: { minX: -55, maxX: -38, minZ: -32, maxZ: -18 }
    };
  }

  function getUnitDomain(unitType) {
    if (!unitType) return "ground";
    var uMap = getBattleCfg().UNIT_COMBAT || {};
    var uc = uMap[unitType];
    if (uc && uc.isAir) return "air";
    if (uc && uc.isNaval) return "sea";
    if (unitType === "uav" || unitType === "helicopter" || unitType === "fighter") return "air";
    if (unitType === "landing_craft" || unitType === "patrol_boat" || unitType === "warship" ||
        unitType === "submarine" || unitType === "destroyer") return "sea";
    return "ground";
  }

  function getDeployZoneForUnit(unitType) {
    var zones = getDeployZones();
    var dom = getUnitDomain(unitType);
    if (dom === "sea") return zones.sea;
    if (dom === "air") return zones.air || zones.ground;
    return zones.ground;
  }

  function getLayoutPositions() {
    var cfg = getBattleCfg();

    // Bố cục riêng cho Chiến trường Nội Lục 4x
    if (currentTerrain === "land" && activeTerrainMod && cfg.LAND_4X) {
      var l4 = cfg.LAND_4X;
      if (currentBattleMode === "defense") {
        return {
          playerHqPos: l4.PLAYER_HQ_DEFENSE_POS || { x: 146, z: 0 },
          playerBunkers: [{ x: 108, z: -28 }, { x: 108, z: 28 }],
          capitalPos: l4.CAPITAL_POS, bunkers: [], atGuns: [], mines: [], enemyBases: [],
          enemyFrontX: -102, enemyMidX: -132, enemyBackX: -158, enemyLineCenterZ: 0,
          defenseEnemySpawns: [{ x: -168, z: -38 }, { x: -168, z: 0 }, { x: -168, z: 38 }],
          navalEnemySpots: []
        };
      }
      return {
        capitalPos: l4.CAPITAL_POS, bunkers: l4.BUNKERS, atGuns: l4.AT_GUNS,
        mines: l4.MINES, enemyBases: l4.ENEMY_BASES,
        enemyFrontX: 48, enemyMidX: 88, enemyBackX: 124,
        enemyLineCenterZ: 0, navalEnemySpots: []
      };
    }

    // Bố cục riêng cho Chiến trường Tổng Hợp 4x
    if (currentTerrain === "combined" && activeTerrainMod && cfg.COMBINED_4X) {
      var cb4 = cfg.COMBINED_4X;
      if (currentBattleMode === "defense") {
        return {
          playerHqPos: cb4.PLAYER_HQ_DEFENSE_POS || { x: 148, z: -94 },
          playerBunkers: [{ x: 112, z: -64 }, { x: 138, z: -46 }],
          capitalPos: cb4.CAPITAL_POS, bunkers: [], atGuns: [], mines: [], enemyBases: [],
          enemyFrontX: -48, enemyMidX: -24, enemyBackX: 6, enemyLineCenterZ: 92,
          defenseEnemySpawns: [{ x: -96, z: -92 }, { x: -88, z: 18 }, { x: -24, z: 116 }],
          navalEnemySpots: cb4.NAVAL_ENEMY_SPOTS
        };
      }
      return {
        capitalPos: cb4.CAPITAL_POS, bunkers: cb4.BUNKERS, atGuns: cb4.AT_GUNS,
        mines: cb4.MINES, enemyBases: cb4.ENEMY_BASES,
        enemyFrontX: 12, enemyMidX: 68, enemyBackX: 124,
        enemyLineCenterZ: -68, navalEnemySpots: cb4.NAVAL_ENEMY_SPOTS
      };
    }

    // Bố cục riêng cho Chiến trường Quần Đảo 4x
    if (currentTerrain === "archipelago" && activeTerrainMod && cfg.ARCHIPELAGO_4X) {
      var a4 = cfg.ARCHIPELAGO_4X;
      if (currentBattleMode === "defense") {
        return {
          playerHqPos: a4.PLAYER_HQ_DEFENSE_POS || { x: 146, z: -76 },
          playerBunkers: [{ x: 112, z: -56 }, { x: 136, z: -42 }],
          capitalPos: a4.CAPITAL_POS,
          bunkers: [], atGuns: [], mines: [], enemyBases: [],
          enemyFrontX: -124, enemyMidX: -144, enemyBackX: -162,
          enemyLineCenterZ: 74,
          defenseEnemySpawns: [{ x: -138, z: 74 }, { x: -128, z: -76 }, { x: 132, z: 78 }],
          navalEnemySpots: a4.NAVAL_ENEMY_SPOTS
        };
      }
      return {
        capitalPos: a4.CAPITAL_POS, bunkers: a4.BUNKERS, atGuns: a4.AT_GUNS,
        mines: a4.MINES, enemyBases: a4.ENEMY_BASES,
        enemyFrontX: -14, enemyMidX: 114, enemyBackX: 136,
        enemyLineCenterZ: -64, navalEnemySpots: a4.NAVAL_ENEMY_SPOTS
      };
    }

    // Bố cục riêng cho Chiến trường Ven Biển 4x
    if (usingCoastal4x && cfg.COASTAL_4X) {
      var c4 = cfg.COASTAL_4X;
      if (currentBattleMode === "defense") {
        return {
          playerHqPos: c4.PLAYER_HQ_DEFENSE_POS || { x: 148, z: -96 },
          playerBunkers: [{ x: 112, z: -64 }, { x: 138, z: -48 }],
          capitalPos: c4.CAPITAL_POS,
          bunkers: [], atGuns: [], mines: [], enemyBases: [],
          enemyFrontX: -12, enemyMidX: 16, enemyBackX: 44,
          enemyLineCenterZ: 96,
          defenseEnemySpawns: [{ x: -46, z: -74 }, { x: -40, z: 28 }, { x: 12, z: 118 }],
          navalEnemySpots: c4.NAVAL_ENEMY_SPOTS
        };
      }
      return {
        capitalPos: c4.CAPITAL_POS,
        bunkers: c4.BUNKERS,
        atGuns: c4.AT_GUNS,
        mines: c4.MINES,
        enemyBases: c4.ENEMY_BASES,
        enemyFrontX: 28,
        enemyMidX: 78,
        enemyBackX: 126,
        enemyLineCenterZ: -64,
        navalEnemySpots: c4.NAVAL_ENEMY_SPOTS
      };
    }

    // Các bản đồ cũ (land, archipelago, combined) giữ nguyên
    if (currentBattleMode === "defense") {
      if (currentTerrain === "archipelago") {
        return {
          playerHqPos: { x: -42, z: -5 }, playerBunkers: [{ x: -32, z: -14 }, { x: -32, z: 5 }],
          capitalPos: { x: 44, z: -5 }, bunkers: [], atGuns: [], mines: [], enemyBases: [],
          enemyFrontX: 28, enemyMidX: 38, enemyBackX: 46, enemyLineCenterZ: -5,
          defenseEnemySpawns: [{ x: 48, z: -15 }, { x: 48, z: -4 }, { x: 48, z: 6 }],
          navalEnemySpots: [{ x: 18, z: 20 }, { x: 30, z: 24 }, { x: 42, z: 22 }, { x: 26, z: -29 }]
        };
      }
      if (currentTerrain === "combined") {
        return {
          playerHqPos: { x: -41, z: -11 }, playerBunkers: [{ x: -28, z: -20 }, { x: -28, z: -2 }],
          capitalPos: { x: 43, z: -9 }, bunkers: [], atGuns: [], mines: [], enemyBases: [],
          enemyFrontX: 28, enemyMidX: 38, enemyBackX: 46, enemyLineCenterZ: -10,
          defenseEnemySpawns: [{ x: 49, z: -20 }, { x: 49, z: -9 }, { x: 49, z: 1 }],
          navalEnemySpots: [{ x: 22, z: 18 }, { x: 34, z: 23 }, { x: 44, z: 26 }, { x: 28, z: 28 }]
        };
      }
      return {
        playerHqPos: { x: -42, z: 0 }, playerBunkers: [{ x: -29, z: -12 }, { x: -29, z: 12 }],
        capitalPos: { x: 42, z: 0 }, bunkers: [], atGuns: [], mines: [], enemyBases: [],
        enemyFrontX: 28, enemyMidX: 38, enemyBackX: 46, enemyLineCenterZ: 0,
        defenseEnemySpawns: [{ x: 49, z: -14 }, { x: 49, z: 0 }, { x: 49, z: 14 }],
        navalEnemySpots: []
      };
    }

    if (currentTerrain === "land") {
      return {
        capitalPos: cfg.CAPITAL_POS || { x: 42, z: 0 },
        bunkers: cfg.BUNKER_POSITIONS || [{ x: 18, z: -15 }, { x: 15, z: 0 }, { x: 18, z: 15 }],
        atGuns: cfg.AT_GUN_POSITIONS || [{ x: 12, z: -7.5 }, { x: 12, z: 7.5 }, { x: 25, z: -10 }, { x: 25, z: 10 }],
        mines: cfg.MINE_POSITIONS || [],
        enemyBases: cfg.ENEMY_BASE_POSITIONS || [{ x: 28, z: -18 }, { x: 28, z: 18 }],
        enemyFrontX: 10, enemyMidX: 24, enemyBackX: 34, enemyLineCenterZ: 0, navalEnemySpots: []
      };
    }
    if (currentTerrain === "archipelago") {
      return {
        capitalPos: { x: 44, z: -5 },
        bunkers: [{ x: 26, z: -14 }, { x: 26, z: 4 }, { x: 6, z: -4 }],
        atGuns: [{ x: 25, z: -4 }, { x: 34, z: -12 }, { x: 34, z: 5 }, { x: 4, z: -12 }],
        mines: [{ x: -10, z: -4 }, { x: -4, z: -9 }, { x: -2, z: 2 }, { x: 6, z: 4 }, { x: 24, z: -9 }, { x: 24, z: 0 }],
        enemyBases: [{ x: 36, z: -18 }, { x: 36, z: 8 }],
        enemyFrontX: -2, enemyMidX: 27, enemyBackX: 37, enemyLineCenterZ: -5,
        navalEnemySpots: [{ x: 10, z: 20 }, { x: 22, z: 24 }, { x: 34, z: 22 }, { x: 18, z: -28 }, { x: 42, z: 26 }]
      };
    }
    return {
      capitalPos: { x: 43, z: -9 },
      bunkers: [{ x: 18, z: -20 }, { x: 16, z: -8 }, { x: 20, z: 2 }],
      atGuns: [{ x: 12, z: -14 }, { x: 12, z: -1 }, { x: 26, z: -16 }, { x: 26, z: 1 }],
      mines: [{ x: -4, z: -15 }, { x: -2, z: -8 }, { x: 4, z: -20 }, { x: 5, z: -11 }, { x: 13, z: -8 }],
      enemyBases: [{ x: 30, z: -22 }, { x: 32, z: 2 }],
      enemyFrontX: 10, enemyMidX: 24, enemyBackX: 35, enemyLineCenterZ: -10,
      navalEnemySpots: [{ x: 12, z: 16 }, { x: 24, z: 22 }, { x: 34, z: 26 }, { x: 16, z: 27 }]
    };
  }

  function addLandRect(group, x1, x2, z1, z2, grassMat, sandMat) {
    var w = x2 - x1, d = z2 - z1, cx = (x1 + x2) * 0.5, cz = (z1 + z2) * 0.5;
    var sand = new THREE.Mesh(new THREE.BoxGeometry(w + 2.4, 0.32, d + 2.4), sandMat);
    sand.position.set(cx, 0.02, cz); sand.receiveShadow = true; group.add(sand);
    var grass = new THREE.Mesh(new THREE.BoxGeometry(w, 0.42, d), grassMat);
    grass.position.set(cx, 0.08, cz); grass.receiveShadow = true; group.add(grass);
  }

  function buildLegacyTerrain(group) {
    var cfg = getBattleCfg();
    var w = cfg.MAP_WIDTH || 120, h = cfg.MAP_HEIGHT || 74;
    mapHalfW = w * 0.5; mapHalfH = h * 0.5;

    var grassTex = (window.GameTextures && window.GameTextures.getGrass) ? window.GameTextures.getGrass(26, 20) : null;
    var groundMat = grassTex ? new THREE.MeshLambertMaterial({ map: grassTex }) : new THREE.MeshLambertMaterial({ color: 0x5c6b42 });
    var sandMat = new THREE.MeshLambertMaterial({ color: 0xc9b47c });
    var dirtMat = new THREE.MeshLambertMaterial({ color: 0x7a6e50 });

    if (currentTerrain === "land") {
      var outerGround = new THREE.Mesh(new THREE.PlaneGeometry(w + 140, h + 140), groundMat);
      outerGround.rotation.x = -Math.PI / 2; outerGround.receiveShadow = true; group.add(outerGround);
      var mainRoad = new THREE.Mesh(new THREE.PlaneGeometry(w - 14, 7.6), dirtMat);
      mainRoad.rotation.x = -Math.PI / 2; mainRoad.position.set(0, 0.03, 0); group.add(mainRoad);
    } else {
      var seaPlane = new THREE.Mesh(new THREE.PlaneGeometry(w + 150, h + 150), new THREE.MeshLambertMaterial({ map: getWaterTexture(), color: 0x26749c }));
      seaPlane.rotation.x = -Math.PI / 2; seaPlane.position.y = -0.02; group.add(seaPlane);
      if (currentTerrain === "combined") {
        addLandRect(group, -(mapHalfW + 65), mapHalfW + 65, -(mapHalfH + 65), 7.5, groundMat, sandMat);
        addLandRect(group, 26, mapHalfW + 65, 5.5, 20, groundMat, sandMat);
      } else if (currentTerrain === "archipelago") {
        addLandRect(group, -56, -28, -22, 12, groundMat, sandMat);
        addLandRect(group, -14, 12, -20, 9, groundMat, sandMat);
        addLandRect(group, 22, 56, -25, 14, groundMat, sandMat);
        var bridgeMat = new THREE.MeshLambertMaterial({ color: 0x8b8679 });
        group.add(makeBox(16.5, 0.36, 7.6, bridgeMat, -21, 0.14, -2.5, false));
        group.add(makeBox(12.5, 0.36, 7.6, bridgeMat, 17, 0.14, -2.5, false));
      }
    }
  }

  function createSingleDeployZoneMesh(zoneRect, fillHex, borderHex, yHeight, isSea) {
    if (!zoneRect) return null;
    var g = new THREE.Group();
    var w = zoneRect.maxX - zoneRect.minX;
    var h = zoneRect.maxZ - zoneRect.minZ;
    var cx = (zoneRect.minX + zoneRect.maxX) * 0.5;
    var cz = (zoneRect.minZ + zoneRect.maxZ) * 0.5;

    var segX = activeTerrainMod ? 24 : 4;
    var segZ = activeTerrainMod ? 24 : 4;
    var planeGeo = new THREE.PlaneGeometry(w, h, segX, segZ);
    planeGeo.rotateX(-Math.PI / 2);
    var pos = planeGeo.attributes.position;
    for (var i = 0; i < pos.count; i++) {
      var wx = cx + pos.getX(i);
      var wz = cz + pos.getZ(i);
      var wy = isSea ? 0.35 : (activeTerrainMod ? (getHeightAt(wx, wz) + 0.35) : (yHeight || 0.34));
      pos.setY(i, wy);
    }

    var fillMat = new THREE.MeshBasicMaterial({
      color: fillHex,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      depthTest: false
    });
    var fill = new THREE.Mesh(planeGeo, fillMat);
    fill.position.set(cx, 0, cz);
    fill.renderOrder = 20;
    g.add(fill);

    // Viền ôm sát địa hình, luôn vẽ đè lên trên đồi núi & cây
    var pts = [];
    var steps = 16;
    function pushEdge(x0, z0, x1, z1) {
      for (var s = 0; s < steps; s++) {
        var t = s / steps;
        var ex = x0 + (x1 - x0) * t;
        var ez = z0 + (z1 - z0) * t;
        var ey = isSea ? 0.45 : (activeTerrainMod ? (getHeightAt(ex, ez) + 0.45) : ((yHeight || 0.34) + 0.1));
        pts.push(new THREE.Vector3(ex, ey, ez));
      }
    }
    pushEdge(zoneRect.minX, zoneRect.minZ, zoneRect.maxX, zoneRect.minZ);
    pushEdge(zoneRect.maxX, zoneRect.minZ, zoneRect.maxX, zoneRect.maxZ);
    pushEdge(zoneRect.maxX, zoneRect.maxZ, zoneRect.minX, zoneRect.maxZ);
    pushEdge(zoneRect.minX, zoneRect.maxZ, zoneRect.minX, zoneRect.minZ);
    pts.push(pts[0].clone());

    var borderMat = new THREE.LineBasicMaterial({
      color: borderHex,
      transparent: true,
      opacity: 0.95,
      depthTest: false
    });
    var borderLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), borderMat);
    borderLine.renderOrder = 21;
    g.add(borderLine);

    return { group: g, fillMat: fillMat, borderMat: borderMat, baseOpacity: 0.28 };
  }

  function getDeployZoneCenter(domain) {
    var zones = getDeployZones();
    var rect = domain === "sea" ? zones.sea : (domain === "air" ? (zones.air || zones.ground) : zones.ground);
    if (!rect) return null;
    return {
      x: (rect.minX + rect.maxX) * 0.5,
      z: (rect.minZ + rect.maxZ) * 0.5
    };
  }

  function buildDeployZones(group) {
    deployZonesGroup = new THREE.Group();
    var zones = getDeployZones();
    var landY = usingCoastal4x ? 4.8 : (currentTerrain === "land" ? 0.06 : 0.34);
    var seaY = usingCoastal4x ? 0.25 : 0.14;

    deployZoneVisuals.ground = createSingleDeployZoneMesh(zones.ground, 0x22c55e, 0x86efac, landY, false);
    deployZoneVisuals.sea = createSingleDeployZoneMesh(zones.sea, 0x0ea5e9, 0x7dd3fc, seaY, true);
    deployZoneVisuals.air = createSingleDeployZoneMesh(zones.air, 0xa855f7, 0xd8b4fe, landY + 0.25, true);

    if (deployZoneVisuals.ground) deployZonesGroup.add(deployZoneVisuals.ground.group);
    if (deployZoneVisuals.sea) deployZonesGroup.add(deployZoneVisuals.sea.group);
    if (deployZoneVisuals.air) deployZonesGroup.add(deployZoneVisuals.air.group);
    group.add(deployZonesGroup);
  }

  // Các hàm dựng mô hình công trình chiến trường (Lô cốt, Chống tăng, Mìn, Căn cứ, Thủ đô, Sở chỉ huy)
  function createBunkerMesh() {
    var g = new THREE.Group();
    var concMat = new THREE.MeshLambertMaterial({ color: 0x7f7d74 });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x3b3d3b });
    g.add(makeCyl(2.45, 2.75, 0.5, 8, concMat, 0, 0.25, 0));
    g.add(makeCyl(1.75, 2.05, 1.35, 8, concMat, 0, 1.15, 0));
    var turret = new THREE.Group(); turret.position.set(0, 2.15, 0);
    turret.add(makeBox(1.1, 0.56, 1.25, darkMat, 0, 0.22, 0));
    var bL = makeCyl(0.06, 0.07, 1.75, 6, darkMat, -0.2, 0.24, 1.05); bL.rotation.x = Math.PI / 2; turret.add(bL);
    var bR = makeCyl(0.06, 0.07, 1.75, 6, darkMat, 0.2, 0.24, 1.05); bR.rotation.x = Math.PI / 2; turret.add(bR);
    g.add(turret); g.userData.turret = turret;
    return g;
  }

  function createATGunMesh() {
    var g = new THREE.Group();
    var concMat = new THREE.MeshLambertMaterial({ color: 0x6f6e66 });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x2d3130 });
    g.add(makeCyl(2.2, 2.5, 0.36, 8, concMat, 0, 0.18, 0));
    var turret = new THREE.Group(); turret.position.set(0, 0.72, 0);
    turret.add(makeBox(1.85, 1.05, 0.18, concMat, 0, 0.42, 0.48));
    var barrelGroup = new THREE.Group(); barrelGroup.position.set(0, 0.46, 0.45);
    var barrel = makeCyl(0.085, 0.11, 3.1, 8, darkMat, 0, 0, 1.55); barrel.rotation.x = Math.PI / 2;
    barrelGroup.add(barrel); turret.add(barrelGroup);
    g.add(turret); g.userData.turret = turret; g.userData.barrelGroup = barrelGroup;
    return g;
  }

  function createMineMesh() {
    var g = new THREE.Group();
    g.add(makeCyl(0.62, 0.72, 0.18, 10, new THREE.MeshLambertMaterial({ color: 0x3b3f36 }), 0, 0.09, 0, false));
    var warnRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.28, 18),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false })
    );
    warnRing.rotation.x = -Math.PI / 2; warnRing.position.y = 0.06; warnRing.visible = false;
    g.add(warnRing); g.userData.warnRing = warnRing;
    return g;
  }

  function createEnemyBaseMesh() {
    var g = new THREE.Group();
    var concMat = new THREE.MeshLambertMaterial({ color: 0x727067 });
    var wallMat = new THREE.MeshLambertMaterial({ color: 0x8c847b });
    var roofMat = new THREE.MeshLambertMaterial({ color: 0x5e3434 });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x2e3130 });
    g.add(makeBox(7.4, 0.28, 6.6, concMat, 0, 0.14, 0));
    g.add(makeBox(6.2, 2.45, 3.2, wallMat, 0, 1.5, -1.25));
    g.add(makeBox(6.6, 0.32, 3.6, roofMat, 0, 2.85, -1.25));
    var turret = new THREE.Group(); turret.position.set(1.85, 3.45, -0.25);
    turret.add(makeBox(0.75, 0.42, 0.9, darkMat, 0, 0.16, 0));
    var barrel = makeCyl(0.055, 0.065, 1.45, 6, darkMat, 0, 0.18, 0.85); barrel.rotation.x = Math.PI / 2;
    turret.add(barrel); g.add(turret);
    g.userData.turret = turret;
    return g;
  }

  function createCapitalMesh() {
    var g = new THREE.Group();
    var wallMat = new THREE.MeshLambertMaterial({ color: 0x9c9489 });
    var roofMat = new THREE.MeshLambertMaterial({ color: 0x6b3232 });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x2f3335 });
    g.add(makeBox(9.2, 0.55, 9.2, wallMat, 0, 0.28, 0));
    g.add(makeBox(7.2, 4.4, 6.2, wallMat, 0, 2.75, 0));
    g.add(makeBox(7.6, 0.32, 6.6, roofMat, 0, 5.05, 0));
    var dome = new THREE.Mesh(new THREE.SphereGeometry(2.1, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), roofMat);
    dome.position.set(0, 5.2, 0); g.add(dome);
    g.add(makeCyl(0.06, 0.09, 3.6, 6, darkMat, 0, 8.2, 0));
    var flag = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.45), new THREE.MeshLambertMaterial({ color: 0xb91c1c, side: THREE.DoubleSide }));
    flag.position.set(1.25, 9.3, 0); g.add(flag);
    animatedFlags.push({ mesh: flag, phase: 0.6 });
    return g;
  }

  function createPlayerHQMesh(defenseKind) {
    var g = new THREE.Group();
    var wallMat = new THREE.MeshLambertMaterial({ color: 0xd2ccb8 });
    var roofMat = new THREE.MeshLambertMaterial({ color: 0x2f5f3c });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x2c3230 });
    var vnFlagMat = (window.GameTextures && window.GameTextures.getVietnamFlag)
      ? new THREE.MeshLambertMaterial({ map: window.GameTextures.getVietnamFlag(), side: THREE.DoubleSide })
      : new THREE.MeshLambertMaterial({ color: 0xc81d25, side: THREE.DoubleSide });
    g.add(makeBox(8.8, 0.55, 8.8, wallMat, 0, 0.28, 0));
    g.add(makeBox(6.8, 3.8, 5.8, wallMat, 0, 2.45, 0));
    g.add(makeBox(7.2, 0.3, 6.2, roofMat, 0, 4.5, 0));
    var turret = new THREE.Group(); turret.position.set(1.85, 4.8, 1.45);
    turret.add(makeBox(1.2, 0.55, 1.25, darkMat, 0, 0.22, 0));
    g.add(turret);
    g.add(makeCyl(0.065, 0.095, 4.2, 6, new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }), 0, 7.2, -0.6));
    var flag = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.55), vnFlagMat);
    flag.position.set(1.3, 8.5, -0.6); g.add(flag);
    animatedFlags.push({ mesh: flag, phase: 0.4 });
    g.userData.turret = turret;
    return g;
  }

  function build(parentGroup, terrainType, options) {
    var opts = options || {};
    animatedFlags = [];
    animatedRadars = [];
    obstacles = [];
    staticObstacles = [];
    deployZoneVisuals = { ground: null, sea: null, air: null };

    currentTerrain = terrainType || "land";
    currentBattleMode = opts.mode === "defense" ? "defense" : "attack";
    currentDefenseKind = opts.defenseKind === "base" ? "base" : "territory";
    currentLayeredDefense = Boolean(opts.layeredDefense && currentBattleMode === "attack");
    usingCoastal4x = (currentTerrain === "coastal" && Boolean(window.BattleCoastalTerrain));
    activeTerrainMod = null;
    if (usingCoastal4x) activeTerrainMod = window.BattleCoastalTerrain;
    else if (currentTerrain === "archipelago" && window.BattleArchipelagoMap) activeTerrainMod = window.BattleArchipelagoMap;
    else if (currentTerrain === "combined" && window.BattleCombinedMap) activeTerrainMod = window.BattleCombinedMap;
    else if (currentTerrain === "land" && window.BattleInlandMap) activeTerrainMod = window.BattleInlandMap;

    mapGroup = new THREE.Group();
    mapGroup.name = "battle_map_group";

    if (usingCoastal4x) {
      mapHalfW = window.BattleCoastalTerrain.HALF_W;
      mapHalfH = window.BattleCoastalTerrain.HALF_H;
      window.BattleCoastalTerrain.build(mapGroup);
      if (window.BattleCoastalProps) window.BattleCoastalProps.build(mapGroup);
      if (window.BattlePathfinding) window.BattlePathfinding.buildFromTerrain(window.BattleCoastalTerrain);
    } else if (activeTerrainMod) {
      mapHalfW = activeTerrainMod.HALF_W;
      mapHalfH = activeTerrainMod.HALF_H;
      activeTerrainMod.build(mapGroup);
      if (window.BattlePathfinding) window.BattlePathfinding.buildFromTerrain(activeTerrainMod);
    } else {
      if (window.BattlePathfinding) window.BattlePathfinding.clear();
      buildLegacyTerrain(mapGroup);
    }

    buildDeployZones(mapGroup);
    parentGroup.add(mapGroup);
    return { mapGroup: mapGroup, mapHalfW: mapHalfW, mapHalfH: mapHalfH, terrain: currentTerrain, isCoastal4x: usingCoastal4x };
  }

  function setDeployZoneMode(mode, highlightDomain) {
    if (!deployZonesGroup) return;
    if (!mode || mode === "hidden") { deployZonesGroup.visible = false; return; }
    deployZonesGroup.visible = true;
    var domains = ["ground", "sea", "air"];
    for (var i = 0; i < domains.length; i++) {
      var dom = domains[i];
      var vis = deployZoneVisuals[dom];
      if (!vis) continue;
      var isHi = !highlightDomain || highlightDomain === dom;
      vis.baseOpacity = mode === "active_reinforce" ? (isHi ? 0.26 : 0.04) : (mode === "reinforce" ? 0.06 : 0.18);
      vis.borderMat.opacity = mode === "active_reinforce" ? (isHi ? 1.0 : 0.2) : 0.65;
      vis.fillMat.opacity = vis.baseOpacity;
    }
  }

  function isInsideDeployZone(x, z, unitType) {
    var dz = getDeployZoneForUnit(unitType);
    if (!dz) return false;
    return x >= dz.minX && x <= dz.maxX && z >= dz.minZ && z <= dz.maxZ;
  }

  function clampToDeployZone(x, z, pad, unitType) {
    var p = pad || 2.0;
    var dz = getDeployZoneForUnit(unitType) || getDeployZones().ground;
    return {
      x: Math.max(dz.minX + p, Math.min(dz.maxX - p, x)),
      z: Math.max(dz.minZ + p, Math.min(dz.maxZ - p, z))
    };
  }

  function clampToMap(x, z, margin) {
    var m = margin || 3.0;
    return {
      x: Math.max(-mapHalfW + m, Math.min(mapHalfW - m, x)),
      z: Math.max(-mapHalfH + m, Math.min(mapHalfH - m, z))
    };
  }

  function resolveObstaclePush(x, z, unitRadius, prevX, prevZ) {
    var clamped = clampToMap(x, z, unitRadius || 2.0);
    var blocked = isWater(clamped.x, clamped.z) ||
      (activeTerrainMod && activeTerrainMod.isHighMountain && activeTerrainMod.isHighMountain(clamped.x, clamped.z));
    if (blocked) {
      if (typeof prevX === "number" && typeof prevZ === "number" && !isWater(prevX, prevZ)) {
        if (!isWater(clamped.x, prevZ)) return { x: clamped.x, z: prevZ };
        if (!isWater(prevX, clamped.z)) return { x: prevX, z: clamped.z };
        return { x: prevX, z: prevZ };
      }
      var nearLand = findNearestLandPoint(clamped.x, clamped.z, 24);
      if (nearLand) return nearLand;
    }
    // Đẩy lính & xe tránh vật cản cứng (nhà, pháo đài, cầu cảng, công trình)
    var rUnit = unitRadius || 1.8;
    for (var s = 0; s < staticObstacles.length; s++) {
      var ob = staticObstacles[s];
      if (ob.domain === "sea") continue;
      var dx = clamped.x - ob.x;
      var dz = clamped.z - ob.z;
      var minD = ob.radius + rUnit;
      var d2 = dx * dx + dz * dz;
      if (d2 < minD * minD && d2 > 0.0001) {
        var d = Math.sqrt(d2);
        clamped.x = ob.x + (dx / d) * minD;
        clamped.z = ob.z + (dz / d) * minD;
      }
    }
    return clamped;
  }

  function resolveNavalMove(x, z, unitRadius, prevX, prevZ) {
    var clamped = clampToMap(x, z, unitRadius || 2.5);
    var rShip = unitRadius || 2.8;
    // Đẩy tàu tránh đê chắn sóng, cầu cảng và công trình ven biển
    for (var s = 0; s < staticObstacles.length; s++) {
      var ob = staticObstacles[s];
      if (ob.domain !== "sea" && ob.domain !== "both") continue;
      var dx = clamped.x - ob.x;
      var dz = clamped.z - ob.z;
      var minD = ob.radius + rShip;
      var d2 = dx * dx + dz * dz;
      if (d2 < minD * minD && d2 > 0.0001) {
        var d = Math.sqrt(d2);
        clamped.x = ob.x + (dx / d) * minD;
        clamped.z = ob.z + (dz / d) * minD;
      }
    }
    var validSea = activeTerrainMod && activeTerrainMod.isOcean
      ? activeTerrainMod.isOcean(clamped.x, clamped.z)
      : isWater(clamped.x, clamped.z);
    if (validSea) return clamped;
    if (typeof prevX === "number" && typeof prevZ === "number") {
      return { x: prevX, z: prevZ };
    }
    return clamped;
  }

  function update(elapsedSec, dt) {
    if (usingCoastal4x) {
      if (window.BattleCoastalTerrain) window.BattleCoastalTerrain.update(elapsedSec);
      if (window.BattleCoastalProps) window.BattleCoastalProps.update(dt || 0.016, elapsedSec);
    } else if (activeTerrainMod && activeTerrainMod.update) {
      activeTerrainMod.update(elapsedSec, dt || 0.016);
    } else if (waterTex) {
      waterTex.offset.x = (elapsedSec * 0.014) % 1;
      waterTex.offset.y = (elapsedSec * 0.009) % 1;
    }
    for (var i = 0; i < animatedFlags.length; i++) {
      animatedFlags[i].mesh.rotation.y = Math.sin(elapsedSec * 3.4 + animatedFlags[i].phase) * 0.16;
    }
  }

  return {
    build: build,
    isCoastal4x: isCoastal4x,
    isLarge4x: isLarge4x,
    getActiveTerrainMod: getActiveTerrainMod,
    getHeightAt: getHeightAt,
    getTerrainType: getTerrainType,
    getBattleMode: getBattleMode,
    getDefenseKind: getDefenseKind,
    isLayeredDefense: isLayeredDefense,
    hasWater: hasWater,
    getTerrainCellType: getTerrainCellType,
    isBridge: isBridge,
    isWater: isWater,
    isLand: isLand,
    findNearestLandPoint: findNearestLandPoint,
    getDeployZones: getDeployZones,
    getDeployZoneCenter: getDeployZoneCenter,
    getUnitDomain: getUnitDomain,
    getDeployZoneForUnit: getDeployZoneForUnit,
    getLayoutPositions: getLayoutPositions,
    setDeployZoneMode: setDeployZoneMode,
    createBunkerMesh: createBunkerMesh,
    createATGunMesh: createATGunMesh,
    createMineMesh: createMineMesh,
    createEnemyBaseMesh: createEnemyBaseMesh,
    createCapitalMesh: createCapitalMesh,
    createPlayerHQMesh: createPlayerHQMesh,
    getObstacles: function () { return obstacles; },
    addStaticObstacle: addStaticObstacle,
    getStaticObstacles: getStaticObstacles,
    isInsideDeployZone: isInsideDeployZone,
    clampToDeployZone: clampToDeployZone,
    clampToMap: clampToMap,
    resolveObstaclePush: resolveObstaclePush,
    resolveNavalMove: resolveNavalMove,
    update: update
  };
})();
