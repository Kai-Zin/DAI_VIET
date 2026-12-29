// Màn hình Bản đồ thế giới cách điệu nhìn THẲNG ĐỨNG từ trên xuống (v1.0.2):
// - Các lãnh thổ to, rõ, tách biệt nhau, viền nổi, mỗi nước một màu riêng
// - Biểu tượng công trình và tên nước nằm gọn trong từng lãnh thổ
// - Phủ kín toàn màn hình, giữ nguyên liên kết giữa các nước; Việt Nam hình chữ S có Hoàng Sa & Trường Sa
window.WorldMap = (function () {
  var seaTex = null;
  var selectRing = null;
  var countryGroups = {};
  var selectedCountryId = null;
  var currentSelection = {};
  var elapsedSec = 0;
  var occupationListenerBound = false;

  var MAP_HALF_X = 165;
  var MAP_HALF_Z = 88;

  var AIR_UNITS = ["uav", "helicopter", "fighter"];
  var NAVAL_UNITS = ["landing_craft", "patrol_boat", "warship", "submarine", "destroyer"];

  function isAirUnit(uid) { return AIR_UNITS.indexOf(uid) !== -1; }
  function isNavalUnit(uid) { return NAVAL_UNITS.indexOf(uid) !== -1; }

  function getAllowedUnitsForCountry(country) {
    var all = (window.GameConfig.BATTLE && window.GameConfig.BATTLE.ALLOWED_UNITS) || ["infantry", "tank"];
    var terrain = (country && country.terrain) || "land";
    if (terrain === "land") return all.filter(function (uid) { return !isNavalUnit(uid); });
    return all.slice();
  }

  function getRegion(id) {
    var WD = window.WorldData;
    if (WD && WD.REGIONS && WD.REGIONS[id]) return WD.REGIONS[id];
    return { x: 0, z: 0, rx: 16, rz: 12, color: 0x475569 };
  }

  function getSeaTexture() {
    if (seaTex) return seaTex;
    var c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#0b3352";
    ctx.fillRect(0, 0, 256, 256);
    for (var i = 0; i < 80; i++) {
      var x = (i * 53) % 256;
      var y = (i * 37) % 256;
      var w = 18 + (i % 24);
      ctx.fillStyle = i % 2 === 0 ? "rgba(56, 148, 196, 0.18)" : "rgba(7, 25, 42, 0.25)";
      ctx.fillRect(x, y, w, 2);
    }
    seaTex = new THREE.CanvasTexture(c);
    seaTex.wrapS = THREE.RepeatWrapping;
    seaTex.wrapT = THREE.RepeatWrapping;
    seaTex.repeat.set(20, 12);
    seaTex.userData = { sharedCache: true };
    return seaTex;
  }

  function createTerritoryBlock(pts2d, fillColor, borderColor, cx, cz) {
    var group = new THREE.Group();
    group.position.set(cx, 0, cz);

    var shape = new THREE.Shape();
    for (var i = 0; i < pts2d.length; i++) {
      var px = pts2d[i][0];
      var py = -pts2d[i][1];
      if (i === 0) shape.moveTo(px, py);
      else shape.lineTo(px, py);
    }
    shape.closePath();

    // Bóng đổ nhẹ dưới khối lãnh thổ để tách khỏi mặt biển
    var shadowGeo = new THREE.ShapeGeometry(shape);
    shadowGeo.rotateX(-Math.PI / 2);
    var shadowMesh = new THREE.Mesh(
      shadowGeo,
      new THREE.MeshBasicMaterial({ color: 0x041524, transparent: true, opacity: 0.55 })
    );
    shadowMesh.position.set(1.2, 0.08, 1.4);
    group.add(shadowMesh);

    // Mặt lãnh thổ màu riêng
    var fillGeo = new THREE.ShapeGeometry(shape);
    fillGeo.rotateX(-Math.PI / 2);
    var fillMesh = new THREE.Mesh(
      fillGeo,
      new THREE.MeshBasicMaterial({ color: fillColor, side: THREE.DoubleSide })
    );
    fillMesh.position.y = 0.22;
    group.add(fillMesh);

    // Viền nổi sáng rõ quanh lãnh thổ
    var linePts = [];
    for (var j = 0; j < pts2d.length; j++) {
      linePts.push(new THREE.Vector3(pts2d[j][0], 0.3, pts2d[j][1]));
    }
    var borderGeo = new THREE.BufferGeometry().setFromPoints(linePts);
    var borderLine = new THREE.LineLoop(
      borderGeo,
      new THREE.LineBasicMaterial({ color: borderColor })
    );
    group.add(borderLine);

    return group;
  }

  function createFlatNamePlane(name, bgHex, borderHex, maxW) {
    var c = document.createElement("canvas");
    var fontSize = 26;
    var ctx = c.getContext("2d");
    ctx.font = "bold " + fontSize + "px Segoe UI, Arial, sans-serif";
    var textW = Math.ceil(ctx.measureText(name).width);
    var w = Math.max(120, Math.min(300, textW + 34));
    var h = 44;
    c.width = w;
    c.height = h;
    ctx = c.getContext("2d");

    ctx.fillStyle = bgHex || "rgba(15, 23, 42, 0.85)";
    ctx.strokeStyle = borderHex || "#e2e8f0";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(3, 3, w - 6, h - 6, 10) : ctx.rect(3, 3, w - 6, h - 6);
    ctx.fill();
    ctx.stroke();

    ctx.font = "bold " + fontSize + "px Segoe UI, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(name, w * 0.5, h * 0.5 + 1);

    var tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    var planeH = 4.2;
    var planeW = Math.min(maxW || 22, planeH * (w / h));
    var mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
    var mesh = new THREE.Mesh(new THREE.PlaneGeometry(planeW, planeH), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.renderOrder = 8;
    return mesh;
  }

  function tagCountry(obj, countryId) {
    obj.userData.countryId = countryId;
    obj.traverse(function (child) {
      child.userData.countryId = countryId;
    });
  }

  function buildScene() {
    countryGroups = {};
    selectRing = null;

    window.Engine3D.clearWorldGroup();
    var world = window.Engine3D.getWorldGroup();
    var WD = window.WorldData;

    // Mặt biển phủ rộng kín màn hình
    var sea = new THREE.Mesh(
      new THREE.PlaneGeometry(460, 260),
      new THREE.MeshBasicMaterial({ map: getSeaTexture(), color: 0x11456b })
    );
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = 0;
    world.add(sea);

    var countries = window.CountriesData || window.GameConfig.COUNTRIES || [];
    var posById = {};
    var vnReg = getRegion("vietnam");
    posById.vietnam = { x: vnReg.x, z: vnReg.z };

    for (var p = 0; p < countries.length; p++) {
      var pc = countries[p];
      var reg = getRegion(pc.id);
      pc.mapPos = { x: reg.x, z: reg.z };
      posById[pc.id] = pc.mapPos;
    }

    // 1. Vẽ đường liên kết giữa các nước
    var drawn = {};
    for (var r = 0; r < countries.length; r++) {
      var rc = countries[r];
      var nbrs = rc.neighbors || [];
      var rcUnlocked = window.GameState.isCountryUnlocked
        ? window.GameState.isCountryUnlocked(rc.id)
        : Boolean(rc.unlockedByDefault);

      for (var n = 0; n < nbrs.length; n++) {
        var nid = nbrs[n];
        var key = rc.id < nid ? (rc.id + "_" + nid) : (nid + "_" + rc.id);
        if (drawn[key] || !posById[nid]) continue;
        drawn[key] = true;

        var pA = rc.mapPos;
        var pB = posById[nid];
        var isSea = Boolean(rc.seaRoute);
        var activeLine = rcUnlocked || nid === "vietnam";

        var lineGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(pA.x, 0.16, pA.z),
          new THREE.Vector3(pB.x, 0.16, pB.z)
        ]);
        var lineMat = new THREE.LineDashedMaterial({
          color: activeLine ? (isSea ? 0x38bdf8 : 0xfbbf24) : 0x64748b,
          dashSize: isSea ? 3.2 : 2.0,
          gapSize: 1.8,
          transparent: true,
          opacity: activeLine ? 0.78 : 0.3
        });
        var link = new THREE.Line(lineGeo, lineMat);
        link.computeLineDistances();
        world.add(link);
      }
    }

    // 2. Vẽ Việt Nam hình chữ S + biểu tượng + tên + Hoàng Sa & Trường Sa
    var vnBlock = createTerritoryBlock(WD.vietnamS, vnReg.color, 0x86efac, vnReg.x, vnReg.z);
    world.add(vnBlock);

    if (window.WorldLandmarks && window.WorldLandmarks.createFlatLandmarkMesh) {
      var vnLm = window.WorldLandmarks.createFlatLandmarkMesh("vietnam", 8.5);
      vnLm.position.set(vnReg.x, 0.36, vnReg.z - 4.5);
      world.add(vnLm);
    }
    var vnLbl = createFlatNamePlane("Việt Nam", "rgba(21, 128, 61, 0.95)", "#86efac", 18);
    vnLbl.position.set(vnReg.x, 0.42, vnReg.z + 5.5);
    world.add(vnLbl);

    var islandMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
    function addArchipelago(arch) {
      if (!arch) return;
      for (var k = 0; k < arch.dots.length; k++) {
        var m = new THREE.Mesh(new THREE.CircleGeometry(0.75, 10), islandMat);
        m.rotation.x = -Math.PI / 2;
        m.position.set(arch.x + arch.dots[k][0], 0.28, arch.z + arch.dots[k][1]);
        world.add(m);
      }
      var lbl = createFlatNamePlane(arch.name, "rgba(21, 128, 61, 0.92)", "#4ade80", 16);
      lbl.scale.set(0.72, 0.72, 1);
      lbl.position.set(arch.x + 2.0, 0.4, arch.z + 3.8);
      world.add(lbl);
    }
    addArchipelago(WD.hoangSa);
    addArchipelago(WD.truongSa);

    // 3. Vẽ 16 quốc gia: khối to rõ, tách nhau, viền nổi, mỗi nước 1 màu, biểu tượng & tên gọn trong lãnh thổ
    for (var i = 0; i < countries.length; i++) {
      var c = countries[i];
      var regC = getRegion(c.id);
      var cState = (window.OccupationSystem && window.OccupationSystem.ensureCountryState)
        ? window.OccupationSystem.ensureCountryState(c.id)
        : window.GameState.getCountryState(c.id);
      var isConquered = Boolean(cState && cState.conquered);
      var isUnlocked = window.GameState.isCountryUnlocked
        ? window.GameState.isCountryUnlocked(c.id)
        : Boolean(c.unlockedByDefault);

      var fillCol = isConquered ? 0x15803d : (isUnlocked ? regC.color : 0x475569);
      var borderCol = isConquered ? 0x86efac : (isUnlocked ? 0xfef08a : 0x94a3b8);

      var cg = new THREE.Group();
      var block = createTerritoryBlock(regC.shape, fillCol, borderCol, regC.x, regC.z);
      cg.add(block);

      if (window.WorldLandmarks && window.WorldLandmarks.createFlatLandmarkMesh) {
        var lmSize = Math.min(regC.rx * 0.72, regC.rz * 0.9, 10.5);
        var lmMesh = window.WorldLandmarks.createFlatLandmarkMesh(c.landmark || c.id, lmSize);
        lmMesh.position.set(regC.x, 0.38, regC.z - regC.rz * 0.24);
        cg.add(lmMesh);
      }

      var bgHex = isConquered
        ? "rgba(21, 128, 61, 0.94)"
        : (isUnlocked ? "rgba(15, 23, 42, 0.86)" : "rgba(51, 65, 85, 0.9)");
      var lblBorder = isConquered ? "#86efac" : (isUnlocked ? "#fde047" : "#94a3b8");
      var namePlane = createFlatNamePlane(c.name, bgHex, lblBorder, regC.rx * 1.65);
      namePlane.position.set(regC.x, 0.44, regC.z + regC.rz * 0.36);
      cg.add(namePlane);

      tagCountry(cg, c.id);
      countryGroups[c.id] = cg;
      world.add(cg);
    }

    selectRing = new THREE.Mesh(
      new THREE.RingGeometry(10.5, 12.2, 32),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide })
    );
    selectRing.rotation.x = -Math.PI / 2;
    selectRing.visible = false;
    world.add(selectRing);
  }

  function findCountryById(id) {
    var list = window.CountriesData || window.GameConfig.COUNTRIES || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return null;
  }

  function getCountryBattleParams(country) {
    if (window.OccupationSystem && window.OccupationSystem.getEffectiveBattleParams) {
      return window.OccupationSystem.getEffectiveBattleParams(country);
    }
    var baseCp = window.GameState.getCommandPointLimit();
    var enemyPts = (country && country.enemyPoints) || 18;
    return {
      lostCount: 0, isRecapture: false, enemyMult: 1, fortMult: 1, playerCpMult: 1,
      basePlayerCp: baseCp, playerCpLimit: baseCp, enemyPoints: enemyPts,
      minAttackPoints: Math.min(baseCp, Math.max(1, Math.ceil(enemyPts * 0.6))),
      enemyForce: (country && country.enemyForce) || {},
      enemyReserve: (country && country.enemyReserve) || {}
    };
  }

  function buildReconDetailsHTML(battleParams, country) {
    var f = (battleParams && battleParams.enemyForce) || {};
    var r = (battleParams && battleParams.enemyReserve) || {};
    var unitsCfg = (window.GameConfig && window.GameConfig.UNITS) || {};
    var isLandOnly = (country && country.terrain === "land");

    var landParts = [], airParts = [], navyParts = [];
    var landOrder = ["infantry", "commando", "engineer", "apc", "tank", "heavy_tank", "howitzer", "spg", "mlrs", "aa_gun"];

    for (var i = 0; i < landOrder.length; i++) {
      var uid = landOrder[i];
      if (f[uid] > 0) landParts.push(((unitsCfg[uid] && unitsCfg[uid].shortName) || uid) + " ×" + f[uid]);
    }
    for (var a = 0; a < AIR_UNITS.length; a++) {
      var aid = AIR_UNITS[a];
      if (f[aid] > 0) airParts.push(((unitsCfg[aid] && unitsCfg[aid].shortName) || aid) + " ×" + f[aid]);
    }
    if (!isLandOnly) {
      for (var n = 0; n < NAVAL_UNITS.length; n++) {
        var nid = NAVAL_UNITS[n];
        if (f[nid] > 0) navyParts.push(((unitsCfg[nid] && unitsCfg[nid].shortName) || nid) + " ×" + f[nid]);
      }
    }

    var fortParts = [];
    if (f.bunker) fortParts.push("Lô cốt ×" + f.bunker);
    if (f.at_gun) fortParts.push("Chống tăng ×" + f.at_gun);
    if (f.mine) fortParts.push("Mìn ×" + f.mine);
    if (f.base) fortParts.push("Căn cứ ×" + f.base);

    var resTotal = 0;
    var rKeys = Object.keys(r);
    for (var k = 0; k < rKeys.length; k++) {
      if (isLandOnly && isNavalUnit(rKeys[k])) continue;
      resTotal += Math.max(0, Math.floor(r[rKeys[k]] || 0));
    }

    var out = "<div style='background:rgba(14,116,144,0.24);border:1px solid rgba(56,189,248,0.45);border-radius:7px;padding:7px 8px;margin-bottom:8px;font-size:12px;line-height:1.45;'>";
    out += "<p style='color:#7dd3fc;font-weight:700;margin-bottom:3px;'>🛰️ Đã trinh sát UAV (đủ điều kiện phóng ICBM):</p>";
    out += "<p style='color:#e2e8f0;'><b>Lục quân:</b> " + (landParts.join(", ") || "Không có") + "</p>";
    out += "<p style='color:#fde68a;'><b>Không quân:</b> " + (airParts.join(", ") || "Không phát hiện") + "</p>";
    if (!isLandOnly) out += "<p style='color:#7dd3fc;'><b>Hải quân:</b> " + (navyParts.join(", ") || "Không phát hiện") + "</p>";
    out += "<p style='color:#fca5a5;'><b>Phòng thủ:</b> " + (fortParts.join(", ") || "Cơ bản") + " • <b>Dự bị:</b> " + resTotal + " đơn vị</p>";
    out += "</div>";
    return out;
  }

  function initDefaultSelection(country) {
    var allowed = getAllowedUnitsForCountry(country);
    var army = window.GameState.data.army || {};
    var params = getCountryBattleParams(country);
    var cpLimit = params.playerCpLimit;
    var usedCp = 0;
    var sel = {};

    var ordered = allowed.slice().sort(function (a, b) {
      return window.GameState.getUnitCommandPoints(b) - window.GameState.getUnitCommandPoints(a);
    });

    for (var i = 0; i < ordered.length; i++) {
      var uid = ordered[i];
      var avail = Math.max(0, Math.floor(army[uid] || 0));
      var cost = window.GameState.getUnitCommandPoints(uid);
      var maxFit = Math.floor((cpLimit - usedCp) / cost);
      var take = Math.min(avail, maxFit);
      sel[uid] = take;
      usedCp += take * cost;
    }
    currentSelection = sel;
  }

  function getSelectedCommandPoints() {
    var total = 0;
    var keys = Object.keys(currentSelection);
    for (var i = 0; i < keys.length; i++) {
      var uid = keys[i];
      total += Math.max(0, Math.floor(currentSelection[uid] || 0)) * window.GameState.getUnitCommandPoints(uid);
    }
    return total;
  }

  function formatReward(reward) {
    if (!reward) return "Không có";
    var parts = [];
    if (reward.money) parts.push("+" + reward.money + " Tiền");
    if (reward.steel) parts.push("+" + reward.steel + " Thép");
    if (reward.oil) parts.push("+" + reward.oil + " Dầu");
    if (reward.manpower) parts.push("+" + reward.manpower + " Lính");
    return parts.join(", ");
  }

  function getAttackLockReason(country, isUnlocked, usedCp, minPts, cpLimit) {
    if (!isUnlocked) return "Chưa mở đường tới " + country.name + " (hãy chiếm nước liền kề hoặc mở đường biển trước).";
    var allowed = getAllowedUnitsForCountry(country);
    var army = window.GameState.data.army || {};
    var totalAvail = 0;
    for (var i = 0; i < allowed.length; i++) totalAvail += Math.max(0, Math.floor(army[allowed[i]] || 0));
    if (totalAvail <= 0) return "Kho Quân khu chưa có đơn vị phù hợp địa hình.";
    if (usedCp <= 0) return "Bạn chưa chọn đơn vị nào để xuất kích.";
    if (usedCp < minPts) return "Chưa đủ quân tối thiểu (" + usedCp + "/" + minPts + " ĐCH).";
    if (usedCp > cpLimit) return "Vượt quá giới hạn Điểm chỉ huy (" + usedCp + "/" + cpLimit + " ĐCH).";
    return "";
  }

  function openCountryPanel(countryId, keepSelection) {
    var country = findCountryById(countryId);
    if (!country) return;

    selectedCountryId = country.id;
    if (selectRing && country.mapPos) {
      selectRing.position.set(country.mapPos.x, 0.45, country.mapPos.z);
      selectRing.visible = true;
    }

    if (!keepSelection) initDefaultSelection(country);

    var cState = (window.OccupationSystem && window.OccupationSystem.ensureCountryState)
      ? window.OccupationSystem.ensureCountryState(country.id)
      : window.GameState.getCountryState(country.id);
    var isUnlocked = window.GameState.isCountryUnlocked
      ? window.GameState.isCountryUnlocked(country.id)
      : Boolean(country.unlockedByDefault);
    var isScouted = window.GameState.isCountryScouted ? window.GameState.isCountryScouted(country.id) : true;
    var battleParams = getCountryBattleParams(country);
    var cpLimit = battleParams.playerCpLimit;
    var minPts = battleParams.minAttackPoints;
    var enemyPtsDisplay = battleParams.enemyPoints;
    var usedCp = getSelectedCommandPoints();
    var allowed = getAllowedUnitsForCountry(country);
    var army = window.GameState.data.army || {};
    var isLandOnly = (country.terrain === "land");

    var reconCfg = (window.GameConfig && window.GameConfig.BATTLE && window.GameConfig.BATTLE.UAV_RECON) || {};
    var spread = typeof reconCfg.ESTIMATE_SPREAD === "number" ? reconCfg.ESTIMATE_SPREAD : 0.22;
    var estLow = Math.max(4, Math.floor(enemyPtsDisplay * (1 - spread)));
    var estHigh = Math.ceil(enemyPtsDisplay * (1 + spread));
    var reconOilCost = typeof reconCfg.OIL_COST === "number" ? reconCfg.OIL_COST : 15;
    var uavCount = window.GameState.getAvailableArmyCount ? window.GameState.getAvailableArmyCount("uav") : 0;
    var icbmStock = window.GameState.getAvailableArmyCount ? window.GameState.getAvailableArmyCount("icbm_missile") : 0;
    var icbmMaxPerBattle = (window.BattleICBM && window.BattleICBM.getConfiguredMaxPerBattle)
      ? window.BattleICBM.getConfiguredMaxPerBattle()
      : 2;

    var html = "<p style='color:#cbd5e1;font-size:13px;margin-bottom:8px;'>" + (country.description || "") + "</p>";
    html += "<div style='background:rgba(15,23,42,0.58);border:1px solid rgba(255,255,255,0.14);border-radius:8px;padding:8px;margin-bottom:9px;font-size:13px;'>";
    html += "<div style='display:flex;justify-content:space-between;margin-bottom:4px;'><span>Châu lục:</span><b style='color:#93c5fd;'>" + (country.continent || "") + "</b></div>";
    html += "<div style='display:flex;justify-content:space-between;margin-bottom:4px;'><span>Cấp quốc gia:</span><b style='color:#fde68a;'>" + (country.tierLabel || "") + "</b></div>";
    html += "<div style='display:flex;justify-content:space-between;margin-bottom:4px;'><span>Chiến trường:</span><b style='color:" + (isLandOnly ? "#fde68a" : "#7dd3fc") + ";'>" + (country.terrainLabel || "Đất liền") + "</b></div>";
    if (isScouted) {
      html += "<div style='display:flex;justify-content:space-between;margin-bottom:4px;'><span>Sức địch:</span><b style='color:#fca5a5;'>" + enemyPtsDisplay + " ĐCH</b></div>";
    } else {
      html += "<div style='display:flex;justify-content:space-between;margin-bottom:4px;'><span>Sức địch (ước lượng):</span><b style='color:#fdba74;'>~" + estLow + " - " + estHigh + " ĐCH</b></div>";
    }
    html += "<div style='display:flex;justify-content:space-between;margin-bottom:4px;'><span>Quân tối thiểu cần:</span><b style='color:#93c5fd;'>" + minPts + " ĐCH</b></div>";
    html += "<div style='margin-top:5px;padding-top:5px;border-top:1px solid rgba(255,255,255,0.1);font-size:12px;color:#80ed99;'><b>Thưởng thắng:</b> " + formatReward(country.reward) + "</div>";
    html += "</div>";

    if (cState.conquered && window.OccupationSystem) {
      var taxYield = window.OccupationSystem.getTaxYield(country, cState);
      var pac = window.OccupationSystem.getPacificationInfo(country.id);
      var schoolCost = window.OccupationSystem.getCivicBuildingCost(country, "school");
      var hospCost = window.OccupationSystem.getCivicBuildingCost(country, "hospital");
      var gar = cState.garrison || { infantry: 0, tank: 0 };

      html += "<div style='background:rgba(20,83,45,0.32);border:1px solid rgba(74,222,128,0.4);border-radius:8px;padding:8px;font-size:12px;'>";
      html += "<div style='display:flex;justify-content:space-between;margin-bottom:4px;'><b style='color:#4ade80;'>Quản lý chiếm đóng</b><span>Thuế sau: <b>" + Math.ceil(cState.taxTimer || 30) + "s</b></span></div>";
      html += "<div style='display:flex;gap:4px;margin-bottom:6px;'>";
      var tOpts = [["low", "Thấp"], ["medium", "Vừa"], ["high", "Cao"]];
      for (var to = 0; to < tOpts.length; to++) {
        var tKey = tOpts[to][0];
        html += "<button class='ctrl-btn btn-occ-tax" + (cState.taxLevel === tKey ? " active" : "") + "' data-tax='" + tKey + "' style='flex:1;min-height:30px;padding:0;font-size:12px;' type='button'>" + tOpts[to][1] + "</button>";
      }
      html += "</div>";
      html += "<p style='color:#fde68a;margin-bottom:3px;'>Kỳ 30s: +" + taxYield.money + " Tiền, +" + taxYield.steel + " Thép, +" + taxYield.oil + " Dầu</p>";
      html += "<p style='margin-bottom:3px;'>Tài nguyên: <b>" + Math.round(cState.resourcePct) + "%</b> • Bất mãn: <b style='color:" + (cState.unrestPct >= 70 ? "#f87171" : "#fde047") + ";'>" + Math.round(cState.unrestPct) + "%</b></p>";
      html += "<p style='color:#93c5fd;margin-bottom:6px;'>Làm chậm bất mãn: <b>" + Math.round(pac.totalSlow * 100) + "%</b></p>";

      html += "<div style='display:flex;align-items:center;justify-content:space-between;gap:4px;margin-bottom:5px;'>";
      html += "<span>Đồn trú BB: <b>" + (gar.infantry || 0) + "</b> (Kho: " + Math.floor(army.infantry || 0) + ")</span>";
      html += "<div style='display:flex;gap:4px;'><button class='ctrl-btn btn-occ-gar' data-unit='infantry' data-delta='-1' style='min-width:30px;min-height:28px;padding:0;' type='button'>-</button><button class='ctrl-btn btn-occ-gar' data-unit='infantry' data-delta='1' style='min-width:30px;min-height:28px;padding:0;' type='button'>+</button></div></div>";

      html += "<div style='display:flex;align-items:center;justify-content:space-between;gap:4px;margin-bottom:6px;'>";
      html += "<span>Đồn trú Tăng: <b>" + (gar.tank || 0) + "</b> (Kho: " + Math.floor(army.tank || 0) + ")</span>";
      html += "<div style='display:flex;gap:4px;'><button class='ctrl-btn btn-occ-gar' data-unit='tank' data-delta='-1' style='min-width:30px;min-height:28px;padding:0;' type='button'>-</button><button class='ctrl-btn btn-occ-gar' data-unit='tank' data-delta='1' style='min-width:30px;min-height:28px;padding:0;' type='button'>+</button></div></div>";

      html += "<div style='display:flex;gap:5px;'>";
      html += "<button id='btn-occ-school' class='ctrl-btn" + (cState.schoolBuilt ? " active" : "") + "' style='flex:1;min-height:32px;padding:0 4px;font-size:11px;' type='button'>" + (cState.schoolBuilt ? "✓ Trường học" : "Xây Trường (" + schoolCost.money + "T)") + "</button>";
      html += "<button id='btn-occ-hosp' class='ctrl-btn" + (cState.hospitalBuilt ? " active" : "") + "' style='flex:1;min-height:32px;padding:0 4px;font-size:11px;' type='button'>" + (cState.hospitalBuilt ? "✓ Bệnh viện" : "Xây BV (" + hospCost.money + "T)") + "</button>";
      html += "</div></div>";
    } else {
      if (isScouted) {
        html += buildReconDetailsHTML(battleParams, country);
      } else {
        html += "<div style='background:rgba(120,53,15,0.28);border:1px solid rgba(251,191,36,0.45);border-radius:7px;padding:7px 8px;margin-bottom:8px;font-size:12px;'>";
        html += "<button id='btn-wm-uav-recon' class='ctrl-btn" + (uavCount > 0 ? " active" : " disabled-btn") + "' style='width:100%;min-height:34px;font-size:12px;' type='button'>🛰️ Trinh sát UAV (" + reconOilCost + " Dầu • Kho: " + uavCount + ")</button></div>";
      }

      html += "<div style='display:flex;align-items:center;justify-content:space-between;gap:6px;background:rgba(127,29,29,0.28);border:1px solid rgba(251,146,60,0.45);border-radius:7px;padding:6px 8px;margin-bottom:8px;font-size:12px;'>";
      html += "<div><b style='color:#fdba74;'>☢️ Kho ICBM: " + icbmStock + "</b> (Tối đa/trận: " + icbmMaxPerBattle + ")</div>";
      html += "<button id='btn-wm-icbm-max' class='ctrl-btn' style='min-height:30px;padding:0 8px;font-size:11px;border-color:#fb923c;' type='button'>Đổi 2/3</button></div>";

      html += "<div style='background:rgba(30,41,59,0.62);border:1px solid rgba(255,255,255,0.14);border-radius:8px;padding:8px;margin-bottom:8px;'>";
      html += "<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-size:13px;'><b>Quân xuất kích:</b><span style='color:" + (usedCp >= minPts && usedCp <= cpLimit ? "#4ade80" : "#fde047") + ";font-weight:700;'>" + usedCp + " / " + cpLimit + " ĐCH</span></div>";

      for (var u = 0; u < allowed.length; u++) {
        var uid = allowed[u];
        var uCfg = window.GameConfig.UNITS[uid];
        var uName = uCfg ? uCfg.name : uid;
        var unitCp = window.GameState.getUnitCommandPoints(uid);
        var avail = Math.max(0, Math.floor(army[uid] || 0));
        var chosen = Math.max(0, Math.floor(currentSelection[uid] || 0));
        if (avail === 0 && chosen === 0 && uid !== "infantry" && uid !== "tank") continue;

        html += "<div style='display:flex;align-items:center;justify-content:space-between;gap:5px;margin-bottom:5px;padding:4px 6px;background:rgba(15,23,42,0.58);border-radius:6px;font-size:12px;'>";
        html += "<div><b>" + uName + "</b> (" + unitCp + ")<br><span style='color:#80ed99;'>Kho: " + avail + "</span> • <span style='color:#fde68a;'>Chọn: <b>" + chosen + "</b></span></div>";
        html += "<div style='display:flex;gap:3px;'><button class='ctrl-btn btn-wm-step' data-uid='" + uid + "' data-delta='-1' style='min-width:28px;min-height:28px;padding:0;' type='button'>-</button><button class='ctrl-btn btn-wm-step' data-uid='" + uid + "' data-delta='1' style='min-width:28px;min-height:28px;padding:0;' type='button'>+</button><button class='ctrl-btn btn-wm-max' data-uid='" + uid + "' style='min-width:34px;min-height:28px;padding:0 5px;font-size:11px;' type='button'>Max</button></div></div>";
      }

      html += "<div style='display:flex;gap:6px;margin-top:6px;'><button id='btn-wm-auto' class='ctrl-btn' style='flex:1;min-height:34px;font-size:12px;' type='button'>Tự chọn mạnh nhất</button><button id='btn-wm-clear' class='ctrl-btn' style='flex:1;min-height:34px;font-size:12px;' type='button'>Bỏ chọn</button></div></div>";

      var lockReason = getAttackLockReason(country, isUnlocked, usedCp, minPts, cpLimit);
      var canAttack = lockReason === "";
      html += "<button id='btn-wm-attack' class='ctrl-btn" + (canAttack ? " active" : " disabled-btn") + "' style='width:100%;min-height:44px;font-size:15px;' type='button'>" + (canAttack ? ("⚔️ Tấn công (" + usedCp + " ĐCH)") : "🔒 Tấn công đang khóa") + "</button>";
      if (lockReason) {
        html += "<p style='margin-top:6px;font-size:12px;color:#fecaca;'>" + lockReason + "</p>";
      }
    }

    window.GameUI.showPanel(country.name, html);
    bindPanelEvents(country, isUnlocked);
  }

  function adjustUnitSelection(uid, delta) {
    var country = findCountryById(selectedCountryId);
    if (country && country.terrain === "land" && isNavalUnit(uid)) return;
    var params = getCountryBattleParams(country);
    var army = window.GameState.data.army || {};
    var avail = Math.max(0, Math.floor(army[uid] || 0));
    var cur = Math.max(0, Math.floor(currentSelection[uid] || 0));
    var unitCp = window.GameState.getUnitCommandPoints(uid);
    var otherCp = getSelectedCommandPoints() - cur * unitCp;
    var maxByCp = Math.max(0, Math.floor((params.playerCpLimit - otherCp) / unitCp));
    currentSelection[uid] = Math.max(0, Math.min(Math.min(avail, maxByCp), cur + delta));
    openCountryPanel(selectedCountryId, true);
  }

  function bindPanelEvents(country, isUnlocked) {
    var btnRecon = document.getElementById("btn-wm-uav-recon");
    if (btnRecon) {
      btnRecon.addEventListener("click", function () {
        var res = window.GameState.scoutCountryWithUAV(country.id);
        if (!res.ok) { window.GameUI.showToast(res.reason || "Không thể trinh sát."); return; }
        window.GameUI.showToast("🛰️ Đã trinh sát " + country.name + "!");
        openCountryPanel(country.id, true);
      });
    }
    var btnIcbmMax = document.getElementById("btn-wm-icbm-max");
    if (btnIcbmMax) {
      btnIcbmMax.addEventListener("click", function () {
        if (!window.BattleICBM || !window.BattleICBM.toggleMaxPerBattle) return;
        var next = window.BattleICBM.toggleMaxPerBattle();
        window.GameUI.showToast("☢️ Giới hạn ICBM/trận: " + next + " quả");
        openCountryPanel(country.id, true);
      });
    }
    var taxBtns = document.querySelectorAll(".btn-occ-tax");
    for (var tb = 0; tb < taxBtns.length; tb++) {
      taxBtns[tb].addEventListener("click", function () {
        if (window.OccupationSystem && window.OccupationSystem.setTaxLevel(country.id, this.getAttribute("data-tax"))) {
          openCountryPanel(country.id, true);
        }
      });
    }
    var garBtns = document.querySelectorAll(".btn-occ-gar");
    for (var gb = 0; gb < garBtns.length; gb++) {
      garBtns[gb].addEventListener("click", function () {
        var res = window.OccupationSystem.adjustGarrison(country.id, this.getAttribute("data-unit"), parseInt(this.getAttribute("data-delta"), 10) || 0);
        if (!res.ok) { window.GameUI.showToast(res.reason || "Không thể điều quân."); return; }
        openCountryPanel(country.id, true);
      });
    }
    var btnSchool = document.getElementById("btn-occ-school");
    if (btnSchool) {
      btnSchool.addEventListener("click", function () {
        var res = window.OccupationSystem.buildCivicFacility(country.id, "school");
        if (!res.ok) { window.GameUI.showToast(res.reason || "Không thể xây."); return; }
        openCountryPanel(country.id, true);
      });
    }
    var btnHosp = document.getElementById("btn-occ-hosp");
    if (btnHosp) {
      btnHosp.addEventListener("click", function () {
        var res = window.OccupationSystem.buildCivicFacility(country.id, "hospital");
        if (!res.ok) { window.GameUI.showToast(res.reason || "Không thể xây."); return; }
        openCountryPanel(country.id, true);
      });
    }
    var stepBtns = document.querySelectorAll(".btn-wm-step");
    for (var i = 0; i < stepBtns.length; i++) {
      stepBtns[i].addEventListener("click", function () {
        adjustUnitSelection(this.getAttribute("data-uid"), parseInt(this.getAttribute("data-delta"), 10) || 0);
      });
    }
    var maxBtns = document.querySelectorAll(".btn-wm-max");
    for (var m = 0; m < maxBtns.length; m++) {
      maxBtns[m].addEventListener("click", function () {
        adjustUnitSelection(this.getAttribute("data-uid"), 999);
      });
    }
    var btnAuto = document.getElementById("btn-wm-auto");
    if (btnAuto) btnAuto.addEventListener("click", function () { initDefaultSelection(country); openCountryPanel(country.id, true); });
    var btnClear = document.getElementById("btn-wm-clear");
    if (btnClear) {
      btnClear.addEventListener("click", function () {
        var allowed = getAllowedUnitsForCountry(country);
        for (var k = 0; k < allowed.length; k++) currentSelection[allowed[k]] = 0;
        openCountryPanel(country.id, true);
      });
    }
    var btnAttack = document.getElementById("btn-wm-attack");
    if (btnAttack) {
      btnAttack.addEventListener("click", function () {
        var params = getCountryBattleParams(country);
        var usedCp = getSelectedCommandPoints();
        var lockReason = getAttackLockReason(country, isUnlocked, usedCp, params.minAttackPoints, params.playerCpLimit);
        if (lockReason) { window.GameUI.showToast(lockReason); return; }
        if (!window.GameState.deductArmyForBattle(currentSelection)) {
          window.GameUI.showToast("Quân trong kho không đủ!");
          openCountryPanel(country.id, true);
          return;
        }
        var launchArmy = Object.assign({}, currentSelection);
        window.GameUI.hidePanel();
        if (window.GameBattle && window.GameBattle.start) window.GameBattle.start(country, launchArmy);
      });
    }
  }

  function onTap(hits) {
    var foundId = null;
    for (var i = 0; i < hits.length; i++) {
      if (hits[i].object && hits[i].object.userData && hits[i].object.userData.countryId) {
        foundId = hits[i].object.userData.countryId;
        break;
      }
    }
    if (foundId) {
      openCountryPanel(foundId, false);
    } else {
      selectedCountryId = null;
      if (selectRing) selectRing.visible = false;
      window.GameUI.hidePanel();
    }
  }

  function bindOccupationListenerOnce() {
    if (occupationListenerBound || !window.OccupationSystem || !window.OccupationSystem.onOccupationChanged) return;
    occupationListenerBound = true;
    window.OccupationSystem.onOccupationChanged(function (evt) {
      if (!window.GameState || window.GameState.data.mode !== "world") return;
      if (evt && evt.type === "rebellion") {
        buildScene();
        if (selectedCountryId && findCountryById(selectedCountryId)) openCountryPanel(selectedCountryId, false);
      }
    });
  }

  function enter() {
    bindOccupationListenerOnce();
    window.GameState.data.mode = "world";
    elapsedSec = 0;

    if (window.UpgradeFX && window.UpgradeFX.clearAll) window.UpgradeFX.clearAll();
    if (window.GameUI && window.GameUI.hidePanel) window.GameUI.hidePanel();

    var vnReg = getRegion("vietnam");
    window.Engine3D.configureView({
      topDown: true,
      coverBounds: true,
      background: 0x0b3352,
      groundHalfX: MAP_HALF_X,
      groundHalfZ: MAP_HALF_Z,
      maxPanX: MAP_HALF_X,
      maxPanZ: MAP_HALF_Z,
      zoom: 0.48,
      maxZoom: 2.2,
      target: { x: vnReg.x - 15, z: vnReg.z - 5 }
    });

    buildScene();
    window.Engine3D.setClickHandler(onTap);

    if (window.GameUI && window.GameUI.updateModeUI) window.GameUI.updateModeUI();
    if (window.CounterAttackSystem && window.CounterAttackSystem.updateBannerUI) window.CounterAttackSystem.updateBannerUI();
  }

  function update(dtRealSec) {
    if (window.GameState.data.mode !== "world") return;
    elapsedSec += dtRealSec;
    if (seaTex) {
      seaTex.offset.x = (elapsedSec * 0.008) % 1;
      seaTex.offset.y = (elapsedSec * 0.005) % 1;
    }
  }

  return { enter: enter, update: update };
})();
