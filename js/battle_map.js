// Dựng chiến trường 3D isometric hỗ trợ 4 kiểu địa hình (GĐ4B) & chế độ GĐ5:
// - "land": Đất liền (như Mông Cổ / Quân khu Việt Nam -> chỉ đánh Bộ & Không)
// - "coastal": Ven biển (đất phía Bắc, biển phía Nam, tàu hỗ trợ vào bờ & đổ bộ)
// - "archipelago": Quần đảo (3 cụm đảo lớn nối bằng cầu cạn hẹp giữa biển xanh)
// - "combined": Tổng hợp Bộ - Biển - Không (đất liền rộng + vịnh biển sâu phía Nam)
// - GĐ5A: Bố cục phòng thủ 3 lớp (răng rồng bê tông, vạch tuyến phòng thủ, đài radar đánh chặn ICBM) cho Siêu cường
// - GĐ5C: Bố cục Sở chỉ huy / Trận địa phòng thủ phe ta có cờ Việt Nam & pháo tự vệ khi địch phản công
// - 3 vùng đặt quân riêng biệt: Bộ (xanh lá), Biển (xanh dương), Không (tím)
window.BattleMap = (function () {
  var mapGroup = null;
  var deployZonesGroup = null;
  var deployZoneVisuals = { ground: null, sea: null, air: null };
  var currentTerrain = "land";
  var currentBattleMode = "attack"; // "attack" | "defense"
  var currentDefenseKind = "territory"; // "territory" | "base"
  var currentLayeredDefense = false;

  var waterTex = null;
  var animatedFlags = [];
  var animatedRadars = [];
  var obstacles = [];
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

  function getWaterTexture() {
    if (waterTex) return waterTex;
    var c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#165578";
    ctx.fillRect(0, 0, 256, 256);
    for (var i = 0; i < 75; i++) {
      var x = (i * 47) % 256;
      var y = (i * 31) % 256;
      var w = 18 + (i % 26);
      ctx.fillStyle = i % 2 === 0 ? "rgba(96, 178, 214, 0.28)" : "rgba(12, 48, 72, 0.35)";
      ctx.fillRect(x, y, w, 3);
    }
    waterTex = new THREE.CanvasTexture(c);
    waterTex.wrapS = THREE.RepeatWrapping;
    waterTex.wrapT = THREE.RepeatWrapping;
    waterTex.repeat.set(18, 12);
    return waterTex;
  }

  // ===================== PHÂN ĐỊNH ĐẤT / NƯỚC CHO 4 LOẠI ĐỊA HÌNH =====================
  function isWater(x, z) {
    if (currentTerrain === "land") return false;
    if (currentTerrain === "coastal") {
      return z > 6.5;
    }
    if (currentTerrain === "combined") {
      // Bán đảo phía Đông Nam đất liền ăn xuống z = 20 để Thủ đô & căn cứ có chiều sâu; phần còn lại phía Nam là biển
      if (x >= 26 && z <= 20) return false;
      return z > 7.5;
    }
    if (currentTerrain === "archipelago") {
      // Đảo Tây (phe ta)
      if (x >= -56 && x <= -28 && z >= -22 && z <= 12) return false;
      // Đảo Trung tâm
      if (x >= -14 && x <= 12 && z >= -20 && z <= 9) return false;
      // Đảo Đông (Thủ đô địch)
      if (x >= 22 && x <= 56 && z >= -25 && z <= 14) return false;
      // 2 cầu cạn hẹp nối giữa các đảo (cho bộ binh & tăng vượt qua)
      if (x >= -29 && x <= -13 && z >= -6.5 && z <= 1.5) return false;
      if (x >= 11 && x <= 23 && z >= -6.5 && z <= 1.5) return false;
      return true;
    }
    return false;
  }

  function isLand(x, z) {
    return !isWater(x, z);
  }

  function hasWater() {
    return currentTerrain !== "land";
  }

  function getTerrainType() {
    return currentTerrain;
  }

  function getBattleMode() {
    return currentBattleMode;
  }

  function getDefenseKind() {
    return currentDefenseKind;
  }

  function isLayeredDefense() {
    return currentLayeredDefense;
  }

  // Tìm điểm đất liền gần nhất quanh (x, z) trong bán kính maxDist (dùng cho Tàu đổ bộ thả quân lên bờ)
  function findNearestLandPoint(x, z, maxDist) {
    if (!hasWater()) return { x: x, z: z };
    var limit = maxDist || 10.5;
    var best = null;
    var bestD2 = limit * limit;
    var step = 1.6;
    for (var dx = -limit; dx <= limit; dx += step) {
      for (var dz = -limit; dz <= limit; dz += step) {
        var d2 = dx * dx + dz * dz;
        if (d2 > bestD2) continue;
        var px = x + dx;
        var pz = z + dz;
        if (Math.abs(px) > mapHalfW - 3 || Math.abs(pz) > mapHalfH - 3) continue;
        if (isLand(px, pz) && isLand(px + 1.2, pz) && isLand(px - 1.2, pz) && isLand(px, pz - 1.2)) {
          bestD2 = d2;
          best = { x: px, z: pz };
        }
      }
    }
    return best;
  }

  // ===================== VÙNG ĐẶT QUÂN RIÊNG CHO BỘ / BIỂN / KHÔNG =====================
  function getDeployZones() {
    var cfg = getBattleCfg();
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

  // ===================== TỌA ĐỘ BỐ TRÍ THEO ĐỊA HÌNH & CHẾ ĐỘ (THƯỜNG / SIÊU CƯỜNG / PHÒNG THỦ) =====================
  function getLayoutPositions() {
    var cfg = getBattleCfg();

    // 1. Chế độ PHÒNG THỦ (GĐ5C - Địch phản công vào lãnh thổ đã chiếm hoặc Quân khu Việt Nam)
    if (currentBattleMode === "defense") {
      if (currentTerrain === "archipelago") {
        return {
          playerHqPos: { x: -42, z: -5 },
          playerBunkers: [{ x: -32, z: -14 }, { x: -32, z: 5 }],
          capitalPos: { x: 44, z: -5 },
          bunkers: [],
          atGuns: [],
          mines: [],
          enemyBases: [],
          enemyFrontX: 28,
          enemyMidX: 38,
          enemyBackX: 46,
          enemyLineCenterZ: -5,
          defenseEnemySpawns: [{ x: 48, z: -15 }, { x: 48, z: -4 }, { x: 48, z: 6 }],
          navalEnemySpots: [
            { x: 18, z: 20 }, { x: 30, z: 24 }, { x: 42, z: 22 }, { x: 26, z: -29 }
          ]
        };
      }
      if (currentTerrain === "coastal" || currentTerrain === "combined") {
        return {
          playerHqPos: { x: -41, z: -11 },
          playerBunkers: [{ x: -28, z: -20 }, { x: -28, z: -2 }],
          capitalPos: { x: 43, z: -9 },
          bunkers: [],
          atGuns: [],
          mines: [],
          enemyBases: [],
          enemyFrontX: 28,
          enemyMidX: 38,
          enemyBackX: 46,
          enemyLineCenterZ: -10,
          defenseEnemySpawns: [{ x: 49, z: -20 }, { x: 49, z: -9 }, { x: 49, z: 1 }],
          navalEnemySpots: [
            { x: 22, z: 18 }, { x: 34, z: 23 }, { x: 44, z: 26 }, { x: 28, z: 28 }
          ]
        };
      }
      // Đất liền (Quân khu Việt Nam hoặc lãnh thổ nội lục như Mông Cổ)
      return {
        playerHqPos: { x: -42, z: 0 },
        playerBunkers: [{ x: -29, z: -12 }, { x: -29, z: 12 }],
        capitalPos: { x: 42, z: 0 },
        bunkers: [],
        atGuns: [],
        mines: [],
        enemyBases: [],
        enemyFrontX: 28,
        enemyMidX: 38,
        enemyBackX: 46,
        enemyLineCenterZ: 0,
        defenseEnemySpawns: [{ x: 49, z: -14 }, { x: 49, z: 0 }, { x: 49, z: 14 }],
        navalEnemySpots: []
      };
    }

    // 2. Chế độ TẤN CÔNG SIÊU CƯỜNG - PHÒNG THỦ 3 LỚP (GĐ5A)
    if (currentLayeredDefense) {
      if (currentTerrain === "land") {
        return {
          capitalPos: { x: 43, z: 0 },
          bunkers: [
            { x: 16, z: -16 }, { x: 14, z: 0 }, { x: 16, z: 16 },
            { x: 30, z: -9 }, { x: 30, z: 9 }
          ],
          atGuns: [
            { x: 8, z: -10 }, { x: 8, z: 10 },
            { x: 22, z: -12 }, { x: 22, z: 12 },
            { x: 35, z: 0 }
          ],
          mines: [
            { x: -6, z: -11 }, { x: -4, z: -3 }, { x: -4, z: 4 }, { x: -6, z: 12 },
            { x: 2, z: -18 }, { x: 2, z: 18 }, { x: 4, z: -1 }, { x: 11, z: -18 },
            { x: 11, z: 18 }, { x: 18, z: -7 }, { x: 18, z: 7 }, { x: 25, z: 0 }
          ],
          enemyBases: [{ x: 30, z: -20 }, { x: 30, z: 20 }],
          enemyFrontX: 11,
          enemyMidX: 24,
          enemyBackX: 35,
          enemyLineCenterZ: 0,
          navalEnemySpots: [],
          defenseLinesX: [7, 19, 31]
        };
      }
      if (currentTerrain === "archipelago") {
        return {
          capitalPos: { x: 44, z: -5 },
          bunkers: [
            { x: 6, z: -12 }, { x: 6, z: 3 },
            { x: 26, z: -15 }, { x: 26, z: 5 }, { x: 34, z: -5 }
          ],
          atGuns: [
            { x: 2, z: -4 }, { x: 24, z: -5 },
            { x: 31, z: -13 }, { x: 31, z: 4 }, { x: 38, z: -12 }
          ],
          mines: [
            { x: -11, z: -9 }, { x: -10, z: 1 }, { x: -4, z: -12 }, { x: -3, z: -2 },
            { x: -2, z: 5 }, { x: 4, z: -5 }, { x: 24, z: -11 }, { x: 24, z: 0 },
            { x: 28, z: -5 }, { x: 30, z: 7 }, { x: 35, z: -16 }, { x: 36, z: 2 }
          ],
          enemyBases: [{ x: 36, z: -19 }, { x: 36, z: 9 }],
          enemyFrontX: -2,
          enemyMidX: 27,
          enemyBackX: 37,
          enemyLineCenterZ: -5,
          navalEnemySpots: [
            { x: 8, z: 20 }, { x: 20, z: 24 }, { x: 32, z: 22 }, { x: 18, z: -28 },
            { x: 42, z: 26 }, { x: 2, z: 26 }, { x: 30, z: -30 }, { x: 44, z: -26 }
          ],
          defenseLinesX: [7, 25, 35]
        };
      }
      // Siêu cường địa hình Ven biển (Nga) / Tổng hợp (Trung Quốc, Mỹ)
      return {
        capitalPos: { x: 44, z: -9 },
        bunkers: [
          { x: 17, z: -21 }, { x: 15, z: -9 }, { x: 18, z: 2 },
          { x: 30, z: -15 }, { x: 30, z: -4 }
        ],
        atGuns: [
          { x: 10, z: -15 }, { x: 10, z: -2 },
          { x: 23, z: -18 }, { x: 23, z: -6 },
          { x: 36, z: -10 }
        ],
        mines: [
          { x: -4, z: -21 }, { x: -3, z: -12 }, { x: -2, z: -3 }, { x: -2, z: 2 },
          { x: 4, z: -18 }, { x: 4, z: -11 }, { x: 5, z: 1 }, { x: 11, z: -21 },
          { x: 12, z: -9 }, { x: 14, z: 1 }, { x: 20, z: -13 }, { x: 21, z: -1 }
        ],
        enemyBases: [{ x: 31, z: -23 }, { x: 32, z: 2 }],
        enemyFrontX: 11,
        enemyMidX: 25,
        enemyBackX: 35,
        enemyLineCenterZ: -10,
        navalEnemySpots: [
          { x: 10, z: 16 }, { x: 20, z: 20 }, { x: 30, z: 26 }, { x: 14, z: 27 },
          { x: 4, z: 22 }, { x: 42, z: 28 }, { x: 23, z: 14 }, { x: 38, z: 22 }
        ],
        defenseLinesX: [9, 19, 31]
      };
    }

    // 3. Chế độ TẤN CÔNG TIÊU CHUẨN (Nước nhỏ & Khu vực - giữ nguyên từ GĐ4B)
    if (currentTerrain === "land") {
      return {
        capitalPos: cfg.CAPITAL_POS || { x: 42, z: 0 },
        bunkers: cfg.BUNKER_POSITIONS || [{ x: 18, z: -15 }, { x: 15, z: 0 }, { x: 18, z: 15 }],
        atGuns: cfg.AT_GUN_POSITIONS || [{ x: 12, z: -7.5 }, { x: 12, z: 7.5 }, { x: 25, z: -10 }, { x: 25, z: 10 }],
        mines: cfg.MINE_POSITIONS || [],
        enemyBases: cfg.ENEMY_BASE_POSITIONS || [{ x: 28, z: -18 }, { x: 28, z: 18 }],
        enemyFrontX: 10,
        enemyMidX: 24,
        enemyBackX: 34,
        enemyLineCenterZ: 0,
        navalEnemySpots: []
      };
    }

    if (currentTerrain === "archipelago") {
      return {
        capitalPos: { x: 44, z: -5 },
        bunkers: [{ x: 26, z: -14 }, { x: 26, z: 4 }, { x: 6, z: -4 }],
        atGuns: [{ x: 25, z: -4 }, { x: 34, z: -12 }, { x: 34, z: 5 }, { x: 4, z: -12 }],
        mines: [
          { x: -10, z: -4 }, { x: -4, z: -9 }, { x: -2, z: 2 }, { x: 6, z: 4 },
          { x: 24, z: -9 }, { x: 24, z: 0 }, { x: 30, z: -4 }, { x: 30, z: 7 }
        ],
        enemyBases: [{ x: 36, z: -18 }, { x: 36, z: 8 }],
        enemyFrontX: -2,
        enemyMidX: 27,
        enemyBackX: 37,
        enemyLineCenterZ: -5,
        navalEnemySpots: [
          { x: 10, z: 20 }, { x: 22, z: 24 }, { x: 34, z: 22 }, { x: 18, z: -28 },
          { x: 42, z: 26 }, { x: 2, z: 26 }, { x: 30, z: -30 }
        ]
      };
    }

    // "coastal" và "combined": đất phía Bắc (z <= 6.5), biển phía Nam (z > 6.5)
    return {
      capitalPos: { x: 43, z: -9 },
      bunkers: [{ x: 18, z: -20 }, { x: 16, z: -8 }, { x: 20, z: 2 }],
      atGuns: [{ x: 12, z: -14 }, { x: 12, z: -1 }, { x: 26, z: -16 }, { x: 26, z: 1 }],
      mines: [
        { x: -4, z: -15 }, { x: -2, z: -8 }, { x: -2, z: -1 }, { x: 4, z: -20 },
        { x: 5, z: -11 }, { x: 6, z: -3 }, { x: 13, z: -8 }, { x: 19, z: -14 }, { x: 20, z: -4 }
      ],
      enemyBases: [{ x: 30, z: -22 }, { x: 32, z: 2 }],
      enemyFrontX: 10,
      enemyMidX: 24,
      enemyBackX: 35,
      enemyLineCenterZ: -10,
      navalEnemySpots: [
        { x: 12, z: 16 }, { x: 24, z: 22 }, { x: 34, z: 26 }, { x: 16, z: 27 },
        { x: 6, z: 22 }, { x: 42, z: 28 }, { x: 28, z: 15 }
      ]
    };
  }

  // ===================== DỰNG ĐỊA HÌNH 3D THEO LOẠI BẢN ĐỒ =====================
  function addLandRect(group, x1, x2, z1, z2, grassMat, sandMat) {
    var w = x2 - x1;
    var d = z2 - z1;
    var cx = (x1 + x2) * 0.5;
    var cz = (z1 + z2) * 0.5;

    var sand = new THREE.Mesh(new THREE.BoxGeometry(w + 2.4, 0.32, d + 2.4), sandMat);
    sand.position.set(cx, 0.02, cz);
    sand.receiveShadow = true;
    group.add(sand);

    var grass = new THREE.Mesh(new THREE.BoxGeometry(w, 0.42, d), grassMat);
    grass.position.set(cx, 0.08, cz);
    grass.receiveShadow = true;
    group.add(grass);
  }

  function buildTerrain(group) {
    var cfg = getBattleCfg();
    var w = cfg.MAP_WIDTH || 120;
    var h = cfg.MAP_HEIGHT || 74;
    mapHalfW = w * 0.5;
    mapHalfH = h * 0.5;

    var grassTex = (window.GameTextures && window.GameTextures.getGrass)
      ? window.GameTextures.getGrass(26, 20)
      : null;
    var groundMat = grassTex
      ? new THREE.MeshLambertMaterial({ map: grassTex })
      : new THREE.MeshLambertMaterial({ color: 0x5c6b42 });
    var sandMat = new THREE.MeshLambertMaterial({ color: 0xc9b47c });
    var dirtMat = new THREE.MeshLambertMaterial({ color: 0x7a6e50 });
    var concMat = (window.GameTextures && window.GameTextures.getConcrete)
      ? new THREE.MeshLambertMaterial({ map: window.GameTextures.getConcrete(3, 3) })
      : new THREE.MeshLambertMaterial({ color: 0x99978c });

    if (currentTerrain === "land") {
      var outerGround = new THREE.Mesh(new THREE.PlaneGeometry(w + 140, h + 140), groundMat);
      outerGround.rotation.x = -Math.PI / 2;
      outerGround.position.y = 0;
      outerGround.receiveShadow = true;
      outerGround.name = "battle_ground";
      group.add(outerGround);

      var mainRoad = new THREE.Mesh(new THREE.PlaneGeometry(w - 14, 7.6), dirtMat);
      mainRoad.rotation.x = -Math.PI / 2;
      mainRoad.position.set(0, 0.03, 0);
      mainRoad.receiveShadow = true;
      group.add(mainRoad);

      // Nếu là trận phòng thủ Quân khu Việt Nam, thêm nhánh đường bê tông chữ thập gợi nét Quân khu
      if (currentBattleMode === "defense" && currentDefenseKind === "base") {
        var roadMat = new THREE.MeshLambertMaterial({ color: 0x565a5c });
        var crossRoad = new THREE.Mesh(new THREE.PlaneGeometry(6.4, h - 10), roadMat);
        crossRoad.rotation.x = -Math.PI / 2;
        crossRoad.position.set(-28, 0.036, 0);
        crossRoad.receiveShadow = true;
        group.add(crossRoad);
      }
    } else {
      var seaMat = new THREE.MeshLambertMaterial({ map: getWaterTexture(), color: 0x26749c });
      var seaPlane = new THREE.Mesh(new THREE.PlaneGeometry(w + 150, h + 150), seaMat);
      seaPlane.rotation.x = -Math.PI / 2;
      seaPlane.position.y = -0.02;
      seaPlane.receiveShadow = true;
      seaPlane.name = "battle_sea";
      group.add(seaPlane);

      if (currentTerrain === "coastal") {
        addLandRect(group, -(mapHalfW + 65), mapHalfW + 65, -(mapHalfH + 65), 6.5, groundMat, sandMat);
        var cRoad = new THREE.Mesh(new THREE.PlaneGeometry(w - 14, 6.8), dirtMat);
        cRoad.rotation.x = -Math.PI / 2;
        cRoad.position.set(0, 0.31, -9);
        cRoad.receiveShadow = true;
        group.add(cRoad);
      } else if (currentTerrain === "combined") {
        addLandRect(group, -(mapHalfW + 65), mapHalfW + 65, -(mapHalfH + 65), 7.5, groundMat, sandMat);
        addLandRect(group, 26, mapHalfW + 65, 5.5, 20, groundMat, sandMat);
        var cbRoad = new THREE.Mesh(new THREE.PlaneGeometry(w - 14, 6.8), dirtMat);
        cbRoad.rotation.x = -Math.PI / 2;
        cbRoad.position.set(0, 0.31, -9);
        cbRoad.receiveShadow = true;
        group.add(cbRoad);
      } else if (currentTerrain === "archipelago") {
        addLandRect(group, -56, -28, -22, 12, groundMat, sandMat);
        addLandRect(group, -14, 12, -20, 9, groundMat, sandMat);
        addLandRect(group, 22, 56, -25, 14, groundMat, sandMat);
        var bridgeMat = new THREE.MeshLambertMaterial({ color: 0x8b8679 });
        group.add(makeBox(16.5, 0.36, 7.6, bridgeMat, -21, 0.14, -2.5, false));
        group.add(makeBox(12.5, 0.36, 7.6, bridgeMat, 17, 0.14, -2.5, false));
      }
    }

    // Đường biên chiến trường mờ
    var borderPts = [
      new THREE.Vector3(-mapHalfW, 0.35, -mapHalfH),
      new THREE.Vector3(mapHalfW, 0.35, -mapHalfH),
      new THREE.Vector3(mapHalfW, 0.35, mapHalfH),
      new THREE.Vector3(-mapHalfW, 0.35, mapHalfH),
      new THREE.Vector3(-mapHalfW, 0.35, -mapHalfH)
    ];
    var borderLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(borderPts),
      new THREE.LineBasicMaterial({ color: 0xd6d3c4, transparent: true, opacity: 0.42 })
    );
    group.add(borderLine);

    var layout = getLayoutPositions();
    var padY = currentTerrain === "land" ? 0.04 : 0.32;

    if (currentBattleMode === "defense" && layout.playerHqPos) {
      // Sân bê tông phòng thủ của phe ta bên cánh Tây
      var hqPad = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), concMat);
      hqPad.rotation.x = -Math.PI / 2;
      hqPad.position.set(layout.playerHqPos.x, padY, layout.playerHqPos.z);
      hqPad.receiveShadow = true;
      group.add(hqPad);

      // Vòng vạch vàng cảnh báo khu vực phòng thủ trọng yếu
      var defRing = new THREE.Mesh(
        new THREE.RingGeometry(8.2, 8.9, 28),
        new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.52, side: THREE.DoubleSide, depthWrite: false })
      );
      defRing.rotation.x = -Math.PI / 2;
      defRing.position.set(layout.playerHqPos.x, padY + 0.03, layout.playerHqPos.z);
      group.add(defRing);

      // Bao cát dã chiến bao vòng phía Đông bảo vệ Sở chỉ huy
      var bagMat = new THREE.MeshLambertMaterial({ color: 0xa5926c });
      for (var s = -3; s <= 3; s++) {
        var ang = s * 0.34;
        var bx = layout.playerHqPos.x + Math.cos(ang) * 7.8;
        var bz = layout.playerHqPos.z + Math.sin(ang) * 7.8;
        var bag = makeBox(0.85, 0.55, 1.9, bagMat, bx, padY + 0.28, bz);
        bag.rotation.y = -ang;
        group.add(bag);
      }

      // Đánh dấu 3 mũi hướng tiến công của địch phía Đông
      if (layout.defenseEnemySpawns) {
        var atkMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.48, side: THREE.DoubleSide, depthWrite: false });
        for (var e = 0; e < layout.defenseEnemySpawns.length; e++) {
          var sp = layout.defenseEnemySpawns[e];
          var arrow = new THREE.Mesh(new THREE.RingGeometry(1.8, 2.5, 16), atkMat);
          arrow.rotation.x = -Math.PI / 2;
          arrow.position.set(sp.x, padY + 0.04, sp.z);
          group.add(arrow);
        }
      }
    } else {
      // Chế độ Tấn công: sân bê tông dưới Thủ đô & Căn cứ địch
      var capPad = new THREE.Mesh(new THREE.PlaneGeometry(15.5, 15.5), concMat);
      capPad.rotation.x = -Math.PI / 2;
      capPad.position.set(layout.capitalPos.x, padY, layout.capitalPos.z);
      capPad.receiveShadow = true;
      group.add(capPad);

      for (var b = 0; b < layout.enemyBases.length; b++) {
        var bp = layout.enemyBases[b];
        var basePad = new THREE.Mesh(new THREE.PlaneGeometry(10.2, 9.0), concMat);
        basePad.rotation.x = -Math.PI / 2;
        basePad.position.set(bp.x, padY - 0.005, bp.z);
        basePad.receiveShadow = true;
        group.add(basePad);
      }
    }
  }

  // ===================== CHI TIẾT PHÒNG THỦ 3 LỚP CỦA SIÊU CƯỜNG (GĐ5A) =====================
  function buildLayeredDefenseProps(group) {
    if (!currentLayeredDefense || currentBattleMode !== "attack") return;
    var layout = getLayoutPositions();
    var padY = currentTerrain === "land" ? 0.07 : 0.34;

    // 1. Vạch mờ đánh dấu 3 lớp phòng thủ trên mặt đất
    var lines = layout.defenseLinesX || [9, 19, 31];
    var lineColors = [0xf59e0b, 0xf97316, 0xef4444];
    var toothPositions = [];

    for (var l = 0; l < lines.length; l++) {
      var lx = lines[l];
      var zStart = -25;
      var zEnd = currentTerrain === "land" ? 25 : 4;
      var lineMat = new THREE.LineDashedMaterial({
        color: lineColors[l % lineColors.length],
        dashSize: 2.2,
        gapSize: 1.5,
        transparent: true,
        opacity: 0.45
      });
      var lGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(lx, padY + 0.02, zStart),
        new THREE.Vector3(lx, padY + 0.02, zEnd)
      ]);
      var line = new THREE.Line(lGeo, lineMat);
      line.computeLineDistances();
      group.add(line);

      // Rải răng rồng bê tông chống tăng dọc Lớp 1 & Lớp 2 (thuần thị giác, không kẹt AI)
      if (l < 2) {
        for (var tz = zStart + 1.5; tz <= zEnd - 1.5; tz += 4.2) {
          if (isWater(lx, tz)) continue;
          if (currentTerrain === "archipelago" && Math.abs(tz + 2.5) < 4.0 && lx > 10 && lx < 22) continue;
          // Tránh chắn trục giữa nếu nằm sát cầu cạn
          if (Math.abs(tz) < 2.2 && currentTerrain === "land") continue;
          toothPositions.push({ x: lx + ((tz % 2 === 0) ? 0.4 : -0.4), z: tz });
        }
      }
    }

    if (toothPositions.length > 0) {
      var toothGeo = new THREE.ConeGeometry(0.62, 1.05, 4);
      var toothMat = new THREE.MeshLambertMaterial({ color: 0x8f8e86 });
      var toothInst = new THREE.InstancedMesh(toothGeo, toothMat, toothPositions.length);
      toothInst.castShadow = true;
      toothInst.receiveShadow = true;
      var dummy = new THREE.Object3D();
      for (var i = 0; i < toothPositions.length; i++) {
        dummy.position.set(toothPositions[i].x, padY + 0.42, toothPositions[i].z);
        dummy.rotation.set(0, Math.PI * 0.25 + (i % 3) * 0.15, 0);
        dummy.updateMatrix();
        toothInst.setMatrixAt(i, dummy.matrix);
      }
      toothInst.instanceMatrix.needsUpdate = true;
      group.add(toothInst);
    }

    // 2. Đài radar phòng thủ tên lửa đạn đạo (báo hiệu khả năng đánh chặn ICBM) đặt sau Thủ đô Siêu cường
    var cap = layout.capitalPos;
    var rx = Math.min(mapHalfW - 5, cap.x + 8.5);
    var rz = cap.z - 6.5;
    if (isLand(rx, rz)) {
      var radarGroup = new THREE.Group();
      radarGroup.position.set(rx, padY - 0.02, rz);

      var baseMat = new THREE.MeshLambertMaterial({ color: 0x575b5c });
      var domeMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
      var accentMat = new THREE.MeshLambertMaterial({ color: 0x38bdf8 });
      var darkMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });

      radarGroup.add(makeBox(4.4, 0.5, 4.4, baseMat, 0, 0.25, 0));
      radarGroup.add(makeCyl(1.4, 1.65, 2.2, 8, baseMat, 0, 1.6, 0));
      // Mái vòm radome trắng bảo vệ
      var dome = new THREE.Mesh(new THREE.SphereGeometry(1.55, 12, 8), domeMat);
      dome.position.set(-0.9, 3.0, 0.4);
      dome.castShadow = true;
      radarGroup.add(dome);

      // Chảo radar quét bầu trời xoay liên tục
      var rotor = new THREE.Group();
      rotor.position.set(0.85, 3.2, -0.35);
      rotor.add(makeBox(0.45, 0.45, 0.45, darkMat, 0, 0, 0));
      rotor.add(makeBox(2.4, 0.9, 0.18, domeMat, 0, 0.35, 0.22));
      rotor.add(makeBox(2.45, 0.14, 0.22, accentMat, 0, 0.82, 0.22, false));
      radarGroup.add(rotor);
      animatedRadars.push({ rotor: rotor, speed: 1.65 });

      // Bệ ống phóng tên lửa đánh chặn cạnh radar
      for (var t = 0; t < 2; t++) {
        var tube = makeCyl(0.28, 0.32, 2.6, 8, accentMat, 1.5 - t * 0.7, 1.65, 1.3);
        tube.rotation.z = 0.28;
        radarGroup.add(tube);
      }

      group.add(radarGroup);
    }
  }

  // Tạo nhãn chữ phẳng nhỏ gọn cho mỗi vùng đặt quân
  function createZoneLabel(text, colorHex) {
    var c = document.createElement("canvas");
    c.width = 256;
    c.height = 64;
    var ctx = c.getContext("2d");
    ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
    ctx.fillRect(10, 10, 236, 44);
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, 236, 44);
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 24px Segoe UI, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 128, 33);

    var tex = new THREE.CanvasTexture(c);
    var mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
    var mesh = new THREE.Mesh(new THREE.PlaneGeometry(12.5, 3.1), mat);
    mesh.rotation.x = -Math.PI / 2;
    return mesh;
  }

  function createSingleDeployZoneMesh(zoneRect, fillHex, borderHex, labelText, yHeight) {
    if (!zoneRect) return null;
    var g = new THREE.Group();
    var w = zoneRect.maxX - zoneRect.minX;
    var h = zoneRect.maxZ - zoneRect.minZ;
    var cx = (zoneRect.minX + zoneRect.maxX) * 0.5;
    var cz = (zoneRect.minZ + zoneRect.maxZ) * 0.5;
    var y = yHeight || 0.34;

    var fillMat = new THREE.MeshBasicMaterial({
      color: fillHex,
      transparent: true,
      opacity: 0.22,
      depthWrite: false
    });
    var fill = new THREE.Mesh(new THREE.PlaneGeometry(w, h), fillMat);
    fill.rotation.x = -Math.PI / 2;
    fill.position.set(cx, y, cz);
    g.add(fill);

    var pts = [
      new THREE.Vector3(zoneRect.minX, y + 0.05, zoneRect.minZ),
      new THREE.Vector3(zoneRect.maxX, y + 0.05, zoneRect.minZ),
      new THREE.Vector3(zoneRect.maxX, y + 0.05, zoneRect.maxZ),
      new THREE.Vector3(zoneRect.minX, y + 0.05, zoneRect.maxZ),
      new THREE.Vector3(zoneRect.minX, y + 0.05, zoneRect.minZ)
    ];
    var borderMat = new THREE.LineBasicMaterial({
      color: borderHex,
      transparent: true,
      opacity: 0.92
    });
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), borderMat));

    var lbl = createZoneLabel(labelText, toHexCss(borderHex));
    lbl.position.set(cx, y + 0.07, zoneRect.minZ + 2.1);
    g.add(lbl);

    return {
      group: g,
      fillMat: fillMat,
      borderMat: borderMat,
      baseOpacity: 0.22
    };
  }

  function buildDeployZones(group) {
    deployZonesGroup = new THREE.Group();
    deployZonesGroup.name = "battle_deploy_zones";

    var zones = getDeployZones();
    var landY = currentTerrain === "land" ? 0.06 : 0.34;
    var groundLabel = currentBattleMode === "defense" ? "PHÒNG THỦ BỘ" : "VÙNG BỘ";

    deployZoneVisuals.ground = createSingleDeployZoneMesh(zones.ground, 0x22c55e, 0x86efac, groundLabel, landY);
    deployZoneVisuals.sea = createSingleDeployZoneMesh(zones.sea, 0x0ea5e9, 0x7dd3fc, "VÙNG BIỂN", 0.14);
    deployZoneVisuals.air = createSingleDeployZoneMesh(zones.air, 0xa855f7, 0xd8b4fe, "VÙNG KHÔNG", landY + 0.08);

    if (deployZoneVisuals.ground) deployZonesGroup.add(deployZoneVisuals.ground.group);
    if (deployZoneVisuals.sea) deployZonesGroup.add(deployZoneVisuals.sea.group);
    if (deployZoneVisuals.air) deployZonesGroup.add(deployZoneVisuals.air.group);

    group.add(deployZonesGroup);
  }

  function buildObstacles(group) {
    var cfg = getBattleCfg();
    var list = cfg.OBSTACLES || [];
    obstacles = [];

    var hillMat = new THREE.MeshLambertMaterial({ color: 0x526139 });
    var rockMat = new THREE.MeshLambertMaterial({ color: 0x6f7068 });
    var rockDarkMat = new THREE.MeshLambertMaterial({ color: 0x565752 });

    for (var i = 0; i < list.length; i++) {
      var ob = list[i];
      if (isWater(ob.x, ob.z)) continue;
      if (currentTerrain === "archipelago" && Math.abs(ob.z + 2.5) < 6.5) continue;

      var rad = Math.max(ob.rx || 3, ob.rz || 3);
      obstacles.push({ x: ob.x, z: ob.z, radius: rad });

      if (ob.kind === "rock") {
        var rGroup = new THREE.Group();
        rGroup.position.set(ob.x, currentTerrain === "land" ? 0 : 0.25, ob.z);
        var mainRock = new THREE.Mesh(new THREE.DodecahedronGeometry(rad * 0.78, 0), rockMat);
        mainRock.position.y = rad * 0.42;
        mainRock.scale.set(1.15, 0.72, 1.0);
        mainRock.castShadow = true;
        mainRock.receiveShadow = true;
        rGroup.add(mainRock);

        var subRock = new THREE.Mesh(new THREE.DodecahedronGeometry(rad * 0.48, 0), rockDarkMat);
        subRock.position.set(rad * 0.42, rad * 0.28, rad * 0.3);
        subRock.castShadow = true;
        subRock.receiveShadow = true;
        rGroup.add(subRock);
        group.add(rGroup);
      } else {
        var hill = new THREE.Mesh(
          new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.52),
          hillMat
        );
        hill.position.set(ob.x, currentTerrain === "land" ? -0.1 : 0.16, ob.z);
        hill.scale.set(ob.rx || 4, 2.2, ob.rz || 3.4);
        hill.castShadow = true;
        hill.receiveShadow = true;
        group.add(hill);
      }
    }
  }

  function buildBorderTrees(group) {
    var spots = [];
    var seed = 73;
    function rand() {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }

    for (var i = 0; i < 200; i++) {
      var x = (rand() * 2 - 1) * (mapHalfW + 46);
      var z = (rand() * 2 - 1) * (mapHalfH + 46);
      if (Math.abs(x) < mapHalfW + 3.5 && Math.abs(z) < mapHalfH + 3.5) continue;
      if (isWater(x, z)) continue;
      spots.push({ x: x, z: z, s: 0.85 + rand() * 0.85 });
    }
    if (spots.length === 0) return;

    var dummy = new THREE.Object3D();
    var trunkInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.22, 0.34, 1.7, 6),
      new THREE.MeshLambertMaterial({ color: 0x5c4734 }),
      spots.length
    );
    var crownInst = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(1.65, 0),
      new THREE.MeshLambertMaterial({ color: 0x465932 }),
      spots.length
    );
    crownInst.castShadow = true;
    crownInst.receiveShadow = true;

    for (var k = 0; k < spots.length; k++) {
      var sp = spots[k];
      dummy.position.set(sp.x, 0.85 * sp.s, sp.z);
      dummy.rotation.set(0, k * 1.2, 0);
      dummy.scale.set(sp.s, sp.s, sp.s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(k, dummy.matrix);

      dummy.position.set(sp.x, 2.45 * sp.s, sp.z);
      dummy.scale.set(sp.s * 1.15, sp.s * 0.92, sp.s * 1.15);
      dummy.updateMatrix();
      crownInst.setMatrixAt(k, dummy.matrix);
    }
    trunkInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;
    group.add(trunkInst);
    group.add(crownInst);
  }

  // ===================== MÔ HÌNH 3D CÔNG TRÌNH CHIẾN TRƯỜNG =====================
  function createBunkerMesh() {
    var g = new THREE.Group();
    var concMat = new THREE.MeshLambertMaterial({ color: 0x7f7d74 });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x3b3d3b });
    var bagMat = new THREE.MeshLambertMaterial({ color: 0xa5926c });
    var stripeMat = new THREE.MeshLambertMaterial({ color: 0x9e2a2b });

    g.add(makeCyl(2.45, 2.75, 0.5, 8, concMat, 0, 0.25, 0));
    for (var i = 0; i < 8; i++) {
      var ang = (i / 8) * Math.PI * 2;
      var bag = makeBox(0.95, 0.42, 0.48, bagMat, Math.cos(ang) * 2.35, 0.56, Math.sin(ang) * 2.35);
      bag.rotation.y = -ang + Math.PI / 2;
      g.add(bag);
    }
    g.add(makeCyl(1.75, 2.05, 1.35, 8, concMat, 0, 1.15, 0));
    g.add(makeCyl(1.9, 1.9, 0.2, 8, stripeMat, 0, 1.62, 0, false));
    g.add(makeCyl(1.82, 1.88, 0.28, 8, darkMat, 0, 1.92, 0));

    var turret = new THREE.Group();
    turret.position.set(0, 2.15, 0);
    turret.add(makeBox(1.1, 0.56, 1.25, darkMat, 0, 0.22, 0));
    var barrelL = makeCyl(0.06, 0.07, 1.75, 6, darkMat, -0.2, 0.24, 1.05);
    barrelL.rotation.x = Math.PI / 2;
    turret.add(barrelL);
    var barrelR = makeCyl(0.06, 0.07, 1.75, 6, darkMat, 0.2, 0.24, 1.05);
    barrelR.rotation.x = Math.PI / 2;
    turret.add(barrelR);
    g.add(turret);

    g.userData.turret = turret;
    return g;
  }

  function createATGunMesh() {
    var g = new THREE.Group();
    var concMat = new THREE.MeshLambertMaterial({ color: 0x6f6e66 });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x2d3130 });
    var bagMat = new THREE.MeshLambertMaterial({ color: 0xa6946e });
    var stripeMat = new THREE.MeshLambertMaterial({ color: 0xb91c1c });
    var shieldMat = new THREE.MeshLambertMaterial({ color: 0x524d47 });

    g.add(makeCyl(2.2, 2.5, 0.36, 8, concMat, 0, 0.18, 0));
    for (var i = 0; i < 9; i++) {
      var ang = (i / 9) * Math.PI * 2;
      var bag = makeBox(0.9, 0.45, 0.5, bagMat, Math.cos(ang) * 2.15, 0.48, Math.sin(ang) * 2.15);
      bag.rotation.y = -ang + Math.PI / 2;
      g.add(bag);
    }

    var turret = new THREE.Group();
    turret.position.set(0, 0.72, 0);
    var shield = makeBox(1.85, 1.05, 0.18, shieldMat, 0, 0.42, 0.48);
    shield.rotation.x = -0.22;
    turret.add(shield);
    turret.add(makeBox(1.88, 0.18, 0.2, stripeMat, 0, 0.78, 0.45, false));
    turret.add(makeBox(0.75, 0.52, 1.1, darkMat, 0, 0.35, -0.1));

    var barrelGroup = new THREE.Group();
    barrelGroup.position.set(0, 0.46, 0.45);
    var barrel = makeCyl(0.085, 0.11, 3.1, 8, darkMat, 0, 0, 1.55);
    barrel.rotation.x = Math.PI / 2;
    barrelGroup.add(barrel);
    barrelGroup.add(makeBox(0.28, 0.2, 0.36, stripeMat, 0, 0, 3.05, false));
    turret.add(barrelGroup);

    g.add(turret);
    g.userData.turret = turret;
    g.userData.barrelGroup = barrelGroup;
    return g;
  }

  function createMineMesh() {
    var g = new THREE.Group();
    var bodyMat = new THREE.MeshLambertMaterial({ color: 0x3b3f36 });
    var plateMat = new THREE.MeshLambertMaterial({ color: 0x565c4f });
    var ledMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    var warnRingMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    g.add(makeCyl(0.62, 0.72, 0.18, 10, bodyMat, 0, 0.09, 0, false));
    g.add(makeCyl(0.34, 0.38, 0.1, 8, plateMat, 0, 0.2, 0, false));
    var led = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), ledMat);
    led.position.set(0, 0.28, 0);
    g.add(led);

    var warnRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.28, 18), warnRingMat);
    warnRing.rotation.x = -Math.PI / 2;
    warnRing.position.y = 0.06;
    warnRing.visible = false;
    g.add(warnRing);

    g.userData.ledMat = ledMat;
    g.userData.warnRing = warnRing;
    return g;
  }

  function createEnemyBaseMesh() {
    var g = new THREE.Group();
    var concMat = new THREE.MeshLambertMaterial({ color: 0x727067 });
    var apronMat = new THREE.MeshLambertMaterial({ color: 0x5d5b54 });
    var wallMat = new THREE.MeshLambertMaterial({ color: 0x8c847b });
    var roofMat = new THREE.MeshLambertMaterial({ color: 0x5e3434 });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x2e3130 });
    var doorMat = new THREE.MeshLambertMaterial({ color: 0x464440 });
    var stripeMat = new THREE.MeshLambertMaterial({ color: 0x9e2a2b });
    var amberMat = new THREE.MeshLambertMaterial({ color: 0xc99c32 });
    var bagMat = new THREE.MeshLambertMaterial({ color: 0xa5926c });
    var glassMat = new THREE.MeshLambertMaterial({ color: 0x222d33 });
    var beaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

    g.add(makeBox(7.4, 0.28, 6.6, concMat, 0, 0.14, 0));
    g.add(makeBox(4.8, 0.08, 2.8, apronMat, -0.3, 0.3, 1.9, false));
    g.add(makeBox(6.2, 2.45, 3.2, wallMat, 0, 1.5, -1.25));
    g.add(makeBox(6.5, 0.18, 3.45, stripeMat, 0, 2.38, -1.25, false));
    g.add(makeBox(6.6, 0.32, 3.6, roofMat, 0, 2.85, -1.25));

    var slopeF = makeBox(6.4, 0.16, 1.95, roofMat, 0, 3.24, -0.45);
    slopeF.rotation.x = 0.26;
    g.add(slopeF);
    var slopeB = makeBox(6.4, 0.16, 1.95, roofMat, 0, 3.24, -2.05);
    slopeB.rotation.x = -0.26;
    g.add(slopeB);

    g.add(makeBox(2.6, 1.85, 0.16, darkMat, -0.9, 1.22, 0.38, false));
    g.add(makeBox(2.25, 0.55, 0.18, doorMat, -0.9, 1.86, 0.4, false));
    g.add(makeBox(2.8, 0.22, 0.22, amberMat, -0.9, 2.22, 0.42, false));
    g.add(makeBox(1.5, 0.62, 0.12, glassMat, 1.75, 1.65, 0.38, false));

    var bagSpots = [
      { x: -2.95, z: 2.35, rot: 0.35 },
      { x: -2.95, z: 1.25, rot: 0 },
      { x: 2.75, z: 2.35, rot: -0.35 },
      { x: 2.75, z: 1.25, rot: 0 }
    ];
    for (var i = 0; i < bagSpots.length; i++) {
      var bs = bagSpots[i];
      var bag = makeBox(0.56, 0.52, 1.05, bagMat, bs.x, 0.52, bs.z);
      bag.rotation.y = bs.rot;
      g.add(bag);
    }

    g.add(makeCyl(0.68, 0.78, 0.62, 8, darkMat, 1.85, 3.08, -0.25));
    var turret = new THREE.Group();
    turret.position.set(1.85, 3.45, -0.25);
    turret.add(makeBox(0.75, 0.42, 0.9, darkMat, 0, 0.16, 0));
    var barrel = makeCyl(0.055, 0.065, 1.45, 6, darkMat, 0, 0.18, 0.85);
    barrel.rotation.x = Math.PI / 2;
    turret.add(barrel);
    g.add(turret);

    g.add(makeCyl(0.05, 0.08, 3.2, 6, darkMat, -2.55, 4.45, -2.15));
    var beacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), beaconMat);
    beacon.position.set(-2.55, 6.12, -2.15);
    g.add(beacon);

    g.add(makeCyl(0.055, 0.08, 4.2, 6, darkMat, 2.55, 4.9, -2.2));
    var flagMat = new THREE.MeshLambertMaterial({ color: 0xb91c1c, side: THREE.DoubleSide });
    var flag = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.05), flagMat);
    flag.position.set(3.45, 6.45, -2.2);
    flag.castShadow = true;
    g.add(flag);
    animatedFlags.push({ mesh: flag, phase: Math.random() * 6.28 });

    g.userData.turret = turret;
    g.userData.flag = flag;
    return g;
  }

  function createCapitalMesh() {
    var g = new THREE.Group();
    var facadeMat = (window.GameTextures && window.GameTextures.getBuildingFacade)
      ? new THREE.MeshLambertMaterial({ map: window.GameTextures.getBuildingFacade(5, 3, "#b8afa3") })
      : new THREE.MeshLambertMaterial({ color: 0xb8afa3 });
    var wallMat = new THREE.MeshLambertMaterial({ color: 0x9c9489 });
    var roofMat = new THREE.MeshLambertMaterial({ color: 0x6b3232 });
    var trimMat = new THREE.MeshLambertMaterial({ color: 0x69655d });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x2f3335 });

    g.add(makeBox(9.2, 0.55, 9.2, trimMat, 0, 0.28, 0));
    var mainBody = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 4.4, 6.2),
      [facadeMat, facadeMat, roofMat, roofMat, facadeMat, facadeMat]
    );
    mainBody.position.set(0, 2.75, 0);
    mainBody.castShadow = true;
    mainBody.receiveShadow = true;
    g.add(mainBody);

    g.add(makeBox(2.0, 5.2, 2.0, wallMat, -3.5, 3.1, -2.5));
    g.add(makeBox(2.2, 0.3, 2.2, roofMat, -3.5, 5.8, -2.5));
    g.add(makeBox(2.0, 5.2, 2.0, wallMat, 3.5, 3.1, 2.5));
    g.add(makeBox(2.2, 0.3, 2.2, roofMat, 3.5, 5.8, 2.5));

    g.add(makeBox(7.6, 0.32, 6.6, roofMat, 0, 5.05, 0));
    var dome = new THREE.Mesh(
      new THREE.SphereGeometry(2.1, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      roofMat
    );
    dome.position.set(0, 5.2, 0);
    dome.castShadow = true;
    g.add(dome);

    g.add(makeCyl(0.06, 0.09, 3.6, 6, darkMat, 0, 8.2, 0));
    var flagMat = new THREE.MeshLambertMaterial({ color: 0xb91c1c, side: THREE.DoubleSide });
    var flag = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.45), flagMat);
    flag.position.set(1.25, 9.3, 0);
    flag.castShadow = true;
    g.add(flag);
    animatedFlags.push({ mesh: flag, phase: 0.6 });

    g.userData.flag = flag;
    return g;
  }

  // Mô hình 3D Sở chỉ huy Quân khu / Trận địa phòng thủ phe ta (GĐ5C - Địch phản công)
  function createPlayerHQMesh(defenseKind) {
    var isBase = (defenseKind || currentDefenseKind) === "base";
    var g = new THREE.Group();

    var facadeMat = (window.GameTextures && window.GameTextures.getBuildingFacade)
      ? new THREE.MeshLambertMaterial({ map: window.GameTextures.getBuildingFacade(5, isBase ? 3 : 2, "#d2ccb8") })
      : new THREE.MeshLambertMaterial({ color: 0xd2ccb8 });
    var oliveMat = new THREE.MeshLambertMaterial({ color: 0x4b5c3e });
    var roofMat = new THREE.MeshLambertMaterial({ color: isBase ? 0x2f5f3c : 0x3b4d42 });
    var trimMat = new THREE.MeshLambertMaterial({ color: 0x8f8c80 });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x2c3230 });
    var emblemMat = new THREE.MeshLambertMaterial({ color: 0xe6be3c });
    var vnFlagMat = (window.GameTextures && window.GameTextures.getVietnamFlag)
      ? new THREE.MeshLambertMaterial({ map: window.GameTextures.getVietnamFlag(), side: THREE.DoubleSide })
      : new THREE.MeshLambertMaterial({ color: 0xc81d25, side: THREE.DoubleSide });

    // Nền móng bê tông kiên cố
    g.add(makeBox(8.8, 0.55, 8.8, trimMat, 0, 0.28, 0));

    // Khối nhà chính (Sở chỉ huy Quân khu cao 3 tầng, Tiền đồn lãnh thổ cao 2 tầng)
    var bodyH = isBase ? 4.4 : 3.0;
    var body = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, bodyH, 5.8),
      [facadeMat, facadeMat, roofMat, roofMat, facadeMat, facadeMat]
    );
    body.position.set(0, 0.55 + bodyH * 0.5, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    var roofY = 0.55 + bodyH;
    g.add(makeBox(7.2, 0.3, 6.2, roofMat, 0, roofY + 0.15, 0));

    // Tháp chỉ huy & phù hiệu sao vàng
    g.add(makeBox(3.4, 1.35, 3.0, oliveMat, 0, roofY + 0.9, -0.6));
    g.add(makeBox(3.7, 0.22, 3.3, roofMat, 0, roofY + 1.65, -0.6));
    var emblem = makeCyl(0.42, 0.42, 0.12, 12, emblemMat, 0, roofY - 0.65, 2.95, false);
    emblem.rotation.x = Math.PI / 2;
    g.add(emblem);

    // Ụ pháo tự vệ phòng không / pháo tự động trên mái (xoay khóa mục tiêu địch)
    var turret = new THREE.Group();
    turret.position.set(1.85, roofY + 0.45, 1.45);
    turret.add(makeBox(1.2, 0.55, 1.25, darkMat, 0, 0.22, 0));
    var bL = makeCyl(0.055, 0.065, 1.9, 6, darkMat, -0.22, 0.28, 1.05);
    bL.rotation.x = Math.PI / 2;
    turret.add(bL);
    var bR = makeCyl(0.055, 0.065, 1.9, 6, darkMat, 0.22, 0.28, 1.05);
    bR.rotation.x = Math.PI / 2;
    turret.add(bR);
    g.add(turret);

    // Đài radar cảnh giới quay trên nóc
    var rotor = new THREE.Group();
    rotor.position.set(-1.95, roofY + 1.05, 1.35);
    rotor.add(makeBox(0.32, 0.32, 0.32, darkMat, 0, 0, 0));
    rotor.add(makeBox(1.9, 0.55, 0.14, emblemMat, 0, 0.32, 0.16));
    g.add(rotor);
    animatedRadars.push({ rotor: rotor, speed: 1.8 });

    // Cột cờ Việt Nam lớn tung bay trên đỉnh Sở chỉ huy
    g.add(makeCyl(0.065, 0.095, 4.2, 6, new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }), 0, roofY + 3.65, -0.6));
    var flag = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.55), vnFlagMat);
    flag.position.set(1.3, roofY + 4.95, -0.6);
    flag.castShadow = true;
    g.add(flag);
    animatedFlags.push({ mesh: flag, phase: 0.4 });

    g.userData.turret = turret;
    g.userData.flag = flag;
    return g;
  }

  // Khởi tạo chiến trường (hỗ trợ tùy chọn GĐ5: { layeredDefense, mode: "attack"|"defense", defenseKind: "territory"|"base" })
  function build(parentGroup, terrainType, options) {
    var opts = options || {};
    animatedFlags = [];
    animatedRadars = [];
    obstacles = [];
    deployZoneVisuals = { ground: null, sea: null, air: null };

    currentTerrain = terrainType || "land";
    currentBattleMode = opts.mode === "defense" ? "defense" : "attack";
    currentDefenseKind = opts.defenseKind === "base" ? "base" : "territory";
    currentLayeredDefense = Boolean(opts.layeredDefense && currentBattleMode === "attack");

    mapGroup = new THREE.Group();
    mapGroup.name = "battle_map_group";
    buildTerrain(mapGroup);
    buildLayeredDefenseProps(mapGroup);
    buildDeployZones(mapGroup);
    buildObstacles(mapGroup);
    buildBorderTrees(mapGroup);

    parentGroup.add(mapGroup);
    return {
      mapGroup: mapGroup,
      obstacles: obstacles,
      mapHalfW: mapHalfW,
      mapHalfH: mapHalfH,
      terrain: currentTerrain,
      mode: currentBattleMode,
      layeredDefense: currentLayeredDefense
    };
  }

  // Hiển thị 3 vùng đặt quân theo chế độ ("prep" | "reinforce" | "active_reinforce" | "hidden")
  function setDeployZoneMode(mode, highlightDomain) {
    if (!deployZonesGroup) return;
    if (!mode || mode === "hidden") {
      deployZonesGroup.visible = false;
      return;
    }
    deployZonesGroup.visible = true;

    var domains = ["ground", "sea", "air"];
    for (var i = 0; i < domains.length; i++) {
      var dom = domains[i];
      var vis = deployZoneVisuals[dom];
      if (!vis) continue;
      var isHighlighted = !highlightDomain || highlightDomain === dom;
      if (mode === "reinforce") {
        vis.baseOpacity = 0.08;
        vis.borderMat.opacity = 0.55;
      } else if (mode === "active_reinforce") {
        vis.baseOpacity = isHighlighted ? 0.28 : 0.05;
        vis.borderMat.opacity = isHighlighted ? 1.0 : 0.25;
      } else {
        vis.baseOpacity = isHighlighted ? 0.22 : 0.1;
        vis.borderMat.opacity = isHighlighted ? 0.92 : 0.45;
      }
      vis.fillMat.opacity = vis.baseOpacity;
    }
  }

  function setDeployZoneVisible(visible) {
    setDeployZoneMode(visible ? "prep" : "hidden");
  }

  function isInsideDeployZone(x, z, unitType) {
    var dz = getDeployZoneForUnit(unitType);
    if (!dz) return false;
    return x >= dz.minX && x <= dz.maxX && z >= dz.minZ && z <= dz.maxZ;
  }

  function clampToDeployZone(x, z, pad, unitType) {
    var p = pad || 1.8;
    var dz = getDeployZoneForUnit(unitType) || getDeployZones().ground;
    return {
      x: Math.max(dz.minX + p, Math.min(dz.maxX - p, x)),
      z: Math.max(dz.minZ + p, Math.min(dz.maxZ - p, z))
    };
  }

  function clampToMap(x, z, margin) {
    var m = margin || 2.5;
    return {
      x: Math.max(-mapHalfW + m, Math.min(mapHalfW - m, x)),
      z: Math.max(-mapHalfH + m, Math.min(mapHalfH - m, z))
    };
  }

  function resolveObstaclePush(x, z, unitRadius, prevX, prevZ) {
    var rx = x;
    var rz = z;
    for (var i = 0; i < obstacles.length; i++) {
      var ob = obstacles[i];
      var dx = rx - ob.x;
      var dz = rz - ob.z;
      var minDist = ob.radius + (unitRadius || 1.5);
      var distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        var dist = Math.sqrt(distSq) || 0.001;
        rx = ob.x + (dx / dist) * minDist;
        rz = ob.z + (dz / dist) * minDist;
      }
    }
    var clamped = clampToMap(rx, rz, unitRadius || 2.0);
    if (hasWater() && isWater(clamped.x, clamped.z)) {
      if (typeof prevX === "number" && typeof prevZ === "number" && isLand(prevX, prevZ)) {
        if (isLand(clamped.x, prevZ)) return { x: clamped.x, z: prevZ };
        if (isLand(prevX, clamped.z)) return { x: prevX, z: clamped.z };
        return { x: prevX, z: prevZ };
      }
      var nearLand = findNearestLandPoint(clamped.x, clamped.z, 18);
      if (nearLand) return nearLand;
    }
    return clamped;
  }

  function resolveNavalMove(x, z, unitRadius, prevX, prevZ) {
    var clamped = clampToMap(x, z, unitRadius || 2.4);
    if (isWater(clamped.x, clamped.z)) return clamped;
    if (typeof prevX === "number" && typeof prevZ === "number" && isWater(prevX, prevZ)) {
      if (isWater(clamped.x, prevZ)) return { x: clamped.x, z: prevZ };
      if (isWater(prevX, clamped.z)) return { x: prevX, z: clamped.z };
      return { x: prevX, z: prevZ };
    }
    return clamped;
  }

  function update(elapsedSec) {
    if (waterTex) {
      waterTex.offset.x = (elapsedSec * 0.014) % 1;
      waterTex.offset.y = (elapsedSec * 0.009) % 1;
    }
    for (var i = 0; i < animatedFlags.length; i++) {
      var f = animatedFlags[i];
      f.mesh.rotation.y = Math.sin(elapsedSec * 3.4 + f.phase) * 0.16;
    }
    for (var r = 0; r < animatedRadars.length; r++) {
      animatedRadars[r].rotor.rotation.y = elapsedSec * animatedRadars[r].speed;
    }
    if (deployZonesGroup && deployZonesGroup.visible) {
      var keys = ["ground", "sea", "air"];
      for (var k = 0; k < keys.length; k++) {
        var v = deployZoneVisuals[keys[k]];
        if (!v) continue;
        var pulseAmp = v.baseOpacity >= 0.16 ? 0.05 : 0.02;
        v.fillMat.opacity = Math.max(0.03, v.baseOpacity + Math.sin(elapsedSec * 3.0 + k) * pulseAmp);
      }
    }
  }

  return {
    build: build,
    getTerrainType: getTerrainType,
    getBattleMode: getBattleMode,
    getDefenseKind: getDefenseKind,
    isLayeredDefense: isLayeredDefense,
    hasWater: hasWater,
    isWater: isWater,
    isLand: isLand,
    findNearestLandPoint: findNearestLandPoint,
    getDeployZones: getDeployZones,
    getUnitDomain: getUnitDomain,
    getDeployZoneForUnit: getDeployZoneForUnit,
    getLayoutPositions: getLayoutPositions,
    setDeployZoneVisible: setDeployZoneVisible,
    setDeployZoneMode: setDeployZoneMode,
    createBunkerMesh: createBunkerMesh,
    createATGunMesh: createATGunMesh,
    createMineMesh: createMineMesh,
    createEnemyBaseMesh: createEnemyBaseMesh,
    createCapitalMesh: createCapitalMesh,
    createPlayerHQMesh: createPlayerHQMesh,
    getObstacles: function () { return obstacles; },
    isInsideDeployZone: isInsideDeployZone,
    clampToDeployZone: clampToDeployZone,
    clampToMap: clampToMap,
    resolveObstaclePush: resolveObstaclePush,
    resolveNavalMove: resolveNavalMove,
    update: update
  };
})();