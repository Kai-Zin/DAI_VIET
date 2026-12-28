// Màn hình Bản đồ thế giới PHẲNG nhìn THẲNG ĐỨNG từ trên xuống (Bắc ở trên, không nghiêng, không xoay):
// - Bỏ toàn bộ lá cờ trên bản đồ; giữ 17 công trình biểu tượng & đặt TÊN NƯỚC rõ nét ngay dưới mỗi biểu tượng
// - Phân biệt trạng thái bằng màu nền tên nước: Việt Nam & nước đã chiếm (xanh lá), nước đánh được (đỏ), nước chưa mở (xám)
// - Phủ kín toàn màn hình kiểu "cover" ở mọi cỡ máy và mọi mức thu phóng, giới hạn kéo sát mép bản đồ
// - Đã dọn sạch toàn bộ nút thử nghiệm (cộng quân thử, tua nhanh 5 phút, gọi địch phản công thử), giữ nguyên toàn bộ nút thật
window.WorldMap = (function () {
  var seaTex = null;
  var selectRing = null;
  var countryGroups = {};
  var territoryMeshes = {};
  var labelItems = [];
  var landmarkItems = [];
  var landmarkById = {};
  var selectedCountryId = null;
  var currentSelection = {};
  var elapsedSec = 0;
  var lastLayoutZoom = -1;
  var occupationListenerBound = false;

  var MAP_HALF_X = 180;
  var MAP_HALF_Z = 90;
  var HOME_LON = 106.0;
  var HOME_LAT = 16.0;
  var HOME_POS = { x: HOME_LON, z: -HOME_LAT };

  var AIR_UNITS = ["uav", "helicopter", "fighter"];
  var NAVAL_UNITS = ["landing_craft", "patrol_boat", "warship", "submarine", "destroyer"];

  function isAirUnit(uid) {
    return AIR_UNITS.indexOf(uid) !== -1;
  }

  function isNavalUnit(uid) {
    return NAVAL_UNITS.indexOf(uid) !== -1;
  }

  function getAllowedUnitsForCountry(country) {
    var all = (window.GameConfig.BATTLE && window.GameConfig.BATTLE.ALLOWED_UNITS) || ["infantry", "tank"];
    var terrain = (country && country.terrain) || "land";
    if (terrain === "land") {
      return all.filter(function (uid) { return !isNavalUnit(uid); });
    }
    return all.slice();
  }

  function toW(lon, lat) {
    if (window.WorldData && window.WorldData.toWorld) {
      return window.WorldData.toWorld(lon, lat);
    }
    return { x: lon, z: -lat };
  }

  function getSeaTexture() {
    if (seaTex) return seaTex;
    var c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    var ctx = c.getContext("2d");

    ctx.fillStyle = "#0f3b5c";
    ctx.fillRect(0, 0, 256, 256);

    for (var i = 0; i < 90; i++) {
      var x = (i * 53) % 256;
      var y = (i * 37) % 256;
      var w = 16 + (i % 24);
      ctx.fillStyle = i % 2 === 0 ? "rgba(38, 108, 150, 0.22)" : "rgba(8, 30, 50, 0.28)";
      ctx.fillRect(x, y, w, 2);
    }

    seaTex = new THREE.CanvasTexture(c);
    seaTex.wrapS = THREE.RepeatWrapping;
    seaTex.wrapT = THREE.RepeatWrapping;
    seaTex.repeat.set(22, 14);
    seaTex.userData = { sharedCache: true };
    return seaTex;
  }

  // Tạo nhãn TÊN NƯỚC rõ nét không có lá cờ, phân biệt bằng màu nền (Xanh / Đỏ / Xám)
  function createNameSprite(name, bgHex, borderHex, isCompact) {
    var c = document.createElement("canvas");
    var fontSize = isCompact ? 24 : 28;
    var ctx = c.getContext("2d");
    ctx.font = "bold " + fontSize + "px Segoe UI, Arial, sans-serif";
    var textW = Math.ceil(ctx.measureText(name).width);
    var padX = isCompact ? 22 : 28;
    var w = Math.max(isCompact ? 150 : 128, Math.min(340, textW + padX * 2));
    var h = isCompact ? 48 : 54;

    c.width = w;
    c.height = h;
    ctx = c.getContext("2d");

    var r = 12;
    ctx.fillStyle = bgHex || "rgba(71, 85, 105, 0.92)";
    ctx.strokeStyle = borderHex || "#94a3b8";
    ctx.lineWidth = 3.5;

    ctx.beginPath();
    ctx.moveTo(r + 3, 3);
    ctx.lineTo(w - r - 3, 3);
    ctx.quadraticCurveTo(w - 3, 3, w - 3, r + 3);
    ctx.lineTo(w - 3, h - r - 3);
    ctx.quadraticCurveTo(w - 3, h - 3, w - r - 3, h - 3);
    ctx.lineTo(r + 3, h - 3);
    ctx.quadraticCurveTo(3, h - 3, 3, h - r - 3);
    ctx.lineTo(3, r + 3);
    ctx.quadraticCurveTo(3, 3, r + 3, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.font = "bold " + fontSize + "px Segoe UI, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
    ctx.fillText(name, w * 0.5 + 1, h * 0.5 + 2);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(name, w * 0.5, h * 0.5 + 1);

    var tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    var mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    var sp = new THREE.Sprite(mat);
    sp.renderOrder = 12;

    var baseH = isCompact ? 2.75 : 3.25;
    var baseW = baseH * (w / h);
    sp.scale.set(baseW, baseH, 1);

    return { sprite: sp, baseW: baseW, baseH: baseH };
  }

  function createFlatPolygon(lonLatList, colorHex, yPos) {
    if (!lonLatList || lonLatList.length < 3) return null;
    var shape = new THREE.Shape();
    for (var i = 0; i < lonLatList.length; i++) {
      var p = toW(lonLatList[i][0], lonLatList[i][1]);
      if (i === 0) shape.moveTo(p.x, -p.z);
      else shape.lineTo(p.x, -p.z);
    }
    shape.closePath();

    var geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    var mat = new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = yPos || 0.1;
    return mesh;
  }

  function createFlatBorder(lonLatList, colorHex, yPos) {
    var pts = [];
    for (var i = 0; i < lonLatList.length; i++) {
      var p = toW(lonLatList[i][0], lonLatList[i][1]);
      pts.push(new THREE.Vector3(p.x, yPos || 0.18, p.z));
    }
    var geo = new THREE.BufferGeometry().setFromPoints(pts);
    return new THREE.LineLoop(geo, new THREE.LineBasicMaterial({ color: colorHex }));
  }

  function createOceanText(text, lon, lat) {
    var c = document.createElement("canvas");
    c.width = 400;
    c.height = 60;
    var ctx = c.getContext("2d");
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(186, 230, 253, 0.32)";
    ctx.font = "italic bold 22px Segoe UI, Arial, sans-serif";
    ctx.fillText(text, 200, 38);
    var tex = new THREE.CanvasTexture(c);
    var mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    var sp = new THREE.Sprite(mat);
    var pos = toW(lon, lat);
    sp.position.set(pos.x, 0.12, pos.z);
    sp.scale.set(36, 5.4, 1);
    return sp;
  }

  function tagCountry(obj, countryId) {
    obj.userData.countryId = countryId;
    obj.traverse(function (child) {
      child.userData.countryId = countryId;
    });
  }

  function buildWorldGeography(world) {
    var WD = window.WorldData;
    if (!WD) return;
    var C = WD.COLORS || {
      ocean: 0x0f3b5c,
      landPlain: 0x4d8b46,
      desert: 0xd8be6c,
      polar: 0xeef2f6,
      vietnam: 0x2f8547,
      border: 0x1e293b
    };

    var landList = [
      WD.northAmerica, WD.southAmerica, WD.europe, WD.africa, WD.asia,
      WD.cuba, WD.britain, WD.ireland, WD.madagascar, WD.japan,
      WD.indonesiaSumatra, WD.indonesiaJava, WD.indonesiaBorneo,
      WD.philippines, WD.sriLanka, WD.australia, WD.newZealand
    ];
    for (var i = 0; i < landList.length; i++) {
      var poly = landList[i];
      if (!poly) continue;
      world.add(createFlatPolygon(poly, C.landPlain, 0.12));
      world.add(createFlatBorder(poly, C.border, 0.17));
    }

    if (WD.mongolia) {
      world.add(createFlatBorder(WD.mongolia, C.border, 0.19));
    }
    var silentNeighbors = [WD.laos, WD.cambodia];
    for (var sn = 0; sn < silentNeighbors.length; sn++) {
      if (!silentNeighbors[sn]) continue;
      world.add(createFlatPolygon(silentNeighbors[sn], C.neighborLand || 0x458040, 0.18));
      world.add(createFlatBorder(silentNeighbors[sn], C.border, 0.22));
    }

    if (WD.greenland) {
      world.add(createFlatPolygon(WD.greenland, C.polar, 0.14));
      world.add(createFlatBorder(WD.greenland, 0x94a3b8, 0.18));
    }
    if (WD.antarctica) {
      world.add(createFlatPolygon(WD.antarctica, C.polar, 0.14));
    }

    if (WD.deserts) {
      for (var d = 0; d < WD.deserts.length; d++) {
        world.add(createFlatPolygon(WD.deserts[d].poly, C.desert, 0.15));
      }
    }

    if (WD.vietnam) {
      world.add(createFlatPolygon(WD.vietnam, C.vietnam, 0.24));
      world.add(createFlatBorder(WD.vietnam, 0x86efac, 0.28));
    }

    territoryMeshes = {};
    var cList = window.CountriesData || window.GameConfig.COUNTRIES || [];
    for (var tp = 0; tp < cList.length; tp++) {
      var tc = cList[tp];
      if (!tc.territoryPoly || tc.territoryPoly.length < 3) continue;
      var tState = (window.OccupationSystem && window.OccupationSystem.ensureCountryState)
        ? window.OccupationSystem.ensureCountryState(tc.id)
        : window.GameState.getCountryState(tc.id);
      var isOcc = Boolean(tState && tState.conquered);
      var tMesh = createFlatPolygon(tc.territoryPoly, isOcc ? 0x16a34a : C.landPlain, 0.2);
      if (tMesh) {
        tMesh.visible = isOcc;
        tagCountry(tMesh, tc.id);
        world.add(tMesh);
        territoryMeshes[tc.id] = tMesh;
      }
    }

    var islandMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
    function addArchipelago(arch, text) {
      if (!arch) return;
      var base = toW(arch.lon, arch.lat);
      for (var k = 0; k < arch.dots.length; k++) {
        var dotPos = toW(arch.lon + arch.dots[k][0], arch.lat + arch.dots[k][1]);
        var m = new THREE.Mesh(new THREE.CircleGeometry(0.42, 8), islandMat);
        m.rotation.x = -Math.PI / 2;
        m.position.set(dotPos.x, 0.25, dotPos.z);
        world.add(m);
      }
      var lblObj = createNameSprite(text, "rgba(21, 128, 61, 0.94)", "#4ade80", true);
      lblObj.sprite.position.set(base.x + 2.5, 1.0, base.z + 2.2);
      world.add(lblObj.sprite);
      labelItems.push({
        id: text,
        anchorX: base.x,
        anchorZ: base.z,
        landmarkItem: null,
        labelSprite: lblObj.sprite,
        baseW: lblObj.baseW,
        baseH: lblObj.baseH,
        line: null,
        isIsland: true
      });
    }
    addArchipelago(WD.hoangSa, "Hoàng Sa (VN)");
    addArchipelago(WD.truongSa, "Trường Sa (VN)");

    world.add(createOceanText("THÁI BÌNH DƯƠNG", -145, 5));
    world.add(createOceanText("THÁI BÌNH DƯƠNG", 156, 5));
    world.add(createOceanText("ĐẠI TÂY DƯƠNG", -38, 12));
    world.add(createOceanText("ẤN ĐỘ DƯƠNG", 78, -22));
    world.add(createOceanText("BIỂN ĐÔNG", 114, 13.5));
  }

  function resolveLandmarkPositions() {
    var minDist = 9.0;
    for (var pass = 0; pass < 6; pass++) {
      for (var i = 0; i < landmarkItems.length; i++) {
        for (var j = i + 1; j < landmarkItems.length; j++) {
          var A = landmarkItems[i];
          var B = landmarkItems[j];
          var dx = B.x - A.x;
          var dz = B.z - A.z;
          var dist = Math.hypot(dx, dz);
          if (dist < minDist) {
            var push = (minDist - dist) * 0.52;
            var ux = dist > 0.01 ? dx / dist : 1;
            var uz = dist > 0.01 ? dz / dist : 0;
            A.x -= ux * push;
            A.z -= uz * push;
            B.x += ux * push;
            B.z += uz * push;
          }
        }
      }
      for (var c = 0; c < landmarkItems.length; c++) {
        var lm = landmarkItems[c];
        lm.x = Math.max(-MAP_HALF_X + 8, Math.min(MAP_HALF_X - 8, lm.x));
        lm.z = Math.max(-MAP_HALF_Z + 8, Math.min(MAP_HALF_Z - 12, lm.z));
      }
    }
    for (var k = 0; k < landmarkItems.length; k++) {
      var item = landmarkItems[k];
      item.mesh.position.set(item.x, 0.34, item.z);
    }
  }

  function layoutAntiOverlapLabels(forceLayout) {
    var cam = window.Engine3D && window.Engine3D.getCamera ? window.Engine3D.getCamera() : null;
    var zoom = cam ? cam.zoom : 0.85;
    if (!forceLayout && Math.abs(zoom - lastLayoutZoom) < 0.008) return;
    lastLayoutZoom = zoom;

    var lmScale = Math.max(0.72, Math.min(2.15, 0.98 / Math.pow(Math.max(0.22, zoom), 0.56)));
    for (var m = 0; m < landmarkItems.length; m++) {
      landmarkItems[m].mesh.scale.set(lmScale, lmScale, 1);
    }

    var lblScale = Math.max(0.58, Math.min(2.05, 0.88 / Math.pow(Math.max(0.22, zoom), 0.62)));

    var active = [];
    for (var i = 0; i < labelItems.length; i++) {
      var it = labelItems[i];
      if (!it.labelSprite) continue;

      it.labelSprite.visible = true;
      var curW = it.baseW * lblScale;
      var curH = it.baseH * lblScale;
      it.labelSprite.scale.set(curW, curH, 1);
      it.curW = curW;
      it.curH = curH;

      var lm = it.landmarkItem;
      if (lm) {
        var lmHalfH = (lm.baseSize * lmScale) * 0.48;
        it.lx = lm.x;
        it.lz = lm.z + lmHalfH + curH * 0.56;
      } else {
        it.lx = it.anchorX + 2.8;
        it.lz = it.anchorZ + curH * 0.72;
      }
      active.push(it);
    }

    for (var pass = 0; pass < 8; pass++) {
      for (var p = 0; p < active.length; p++) {
        var L = active[p];
        for (var q = 0; q < landmarkItems.length; q++) {
          var LM = landmarkItems[q];
          var lmHalf = (LM.baseSize * lmScale) * 0.44;
          var minDx = L.curW * 0.5 + lmHalf;
          var minDz = L.curH * 0.5 + lmHalf;
          var ldx = L.lx - LM.x;
          var ldz = L.lz - LM.z;
          if (Math.abs(ldx) < minDx && Math.abs(ldz) < minDz) {
            if (L.landmarkItem === LM) {
              L.lz = LM.z + minDz + 0.25;
            } else {
              var penX = minDx - Math.abs(ldx);
              var penZ = minDz - Math.abs(ldz);
              if (penZ <= penX) {
                L.lz += (ldz >= 0 ? 1 : -1) * (penZ + 0.25);
              } else {
                L.lx += (ldx >= 0 ? 1 : -1) * (penX + 0.25);
              }
            }
          }
        }
      }

      for (var a = 0; a < active.length; a++) {
        for (var b = a + 1; b < active.length; b++) {
          var A = active[a];
          var B = active[b];
          var padX = 0.8;
          var padZ = 0.55;
          var reqW = (A.curW + B.curW) * 0.5 + padX;
          var reqH = (A.curH + B.curH) * 0.5 + padZ;
          var dx = B.lx - A.lx;
          var dz = B.lz - A.lz;
          if (Math.abs(dx) < reqW && Math.abs(dz) < reqH) {
            var ovX = reqW - Math.abs(dx);
            var ovZ = reqH - Math.abs(dz);
            if (ovZ <= ovX * 0.85) {
              var dirZ = dz >= 0 ? 1 : -1;
              var pushZ = ovZ * 0.54;
              A.lz -= dirZ * pushZ;
              B.lz += dirZ * pushZ;
            } else {
              var dirX = dx >= 0 ? 1 : -1;
              var pushX = ovX * 0.54;
              A.lx -= dirX * pushX;
              B.lx += dirX * pushX;
            }
          }
        }
      }

      for (var c = 0; c < active.length; c++) {
        var itC = active[c];
        var marginX = itC.curW * 0.5 + 1.5;
        var marginZ = itC.curH * 0.5 + 1.5;
        itC.lx = Math.max(-MAP_HALF_X + marginX, Math.min(MAP_HALF_X - marginX, itC.lx));
        itC.lz = Math.max(-MAP_HALF_Z + marginZ, Math.min(MAP_HALF_Z - marginZ, itC.lz));
      }
    }

    for (var k = 0; k < active.length; k++) {
      var item = active[k];
      item.labelSprite.position.set(item.lx, 1.0, item.lz);
      if (item.line) {
        var refX = item.landmarkItem ? item.landmarkItem.x : item.anchorX;
        var refZ = item.landmarkItem ? item.landmarkItem.z : item.anchorZ;
        var dist = Math.hypot(item.lx - refX, item.lz - refZ);
        var naturalDist = item.landmarkItem ? ((item.landmarkItem.baseSize * lmScale) * 0.48 + item.curH * 0.56) : 2.6;
        if (dist > naturalDist + 2.2) {
          item.line.visible = true;
          item.line.geometry.setFromPoints([
            new THREE.Vector3(refX, 0.45, refZ),
            new THREE.Vector3(item.lx, 0.45, item.lz)
          ]);
        } else {
          item.line.visible = false;
        }
      }
    }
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
      lostCount: 0,
      isRecapture: false,
      enemyMult: 1,
      fortMult: 1,
      playerCpMult: 1,
      basePlayerCp: baseCp,
      playerCpLimit: baseCp,
      enemyPoints: enemyPts,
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

    var landParts = [];
    var airParts = [];
    var navyParts = [];
    var landOrder = ["infantry", "commando", "engineer", "apc", "tank", "heavy_tank", "howitzer", "spg", "mlrs", "aa_gun"];

    for (var i = 0; i < landOrder.length; i++) {
      var uid = landOrder[i];
      if (f[uid] && f[uid] > 0) {
        var uName = (unitsCfg[uid] && unitsCfg[uid].shortName) || uid;
        landParts.push(uName + " ×" + f[uid]);
      }
    }
    for (var a = 0; a < AIR_UNITS.length; a++) {
      var aid = AIR_UNITS[a];
      if (f[aid] && f[aid] > 0) {
        var aName = (unitsCfg[aid] && unitsCfg[aid].shortName) || aid;
        airParts.push(aName + " ×" + f[aid]);
      }
    }
    if (!isLandOnly) {
      for (var n = 0; n < NAVAL_UNITS.length; n++) {
        var nid = NAVAL_UNITS[n];
        if (f[nid] && f[nid] > 0) {
          var nName = (unitsCfg[nid] && unitsCfg[nid].shortName) || nid;
          navyParts.push(nName + " ×" + f[nid]);
        }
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
    if (!isLandOnly) {
      out += "<p style='color:#7dd3fc;'><b>Hải quân:</b> " + (navyParts.join(", ") || "Không phát hiện") + "</p>";
    }
    out += "<p style='color:#fca5a5;'><b>Phòng thủ:</b> " + (fortParts.join(", ") || "Cơ bản") + " • <b>Dự bị:</b> " + resTotal + " đơn vị</p>";
    out += "</div>";
    return out;
  }

  function buildScene() {
    countryGroups = {};
    labelItems = [];
    landmarkItems = [];
    landmarkById = {};
    selectRing = null;
    lastLayoutZoom = -1;

    window.Engine3D.clearWorldGroup();
    var world = window.Engine3D.getWorldGroup();

    var sea = new THREE.Mesh(
      new THREE.PlaneGeometry(440, 240),
      new THREE.MeshBasicMaterial({ map: getSeaTexture(), color: 0x164a72 })
    );
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = 0;
    world.add(sea);

    buildWorldGeography(world);

    var vnPos = toW(HOME_LON, HOME_LAT);
    var vnLandmarkItem = null;
    if (window.WorldLandmarks && window.WorldLandmarks.createFlatLandmarkMesh) {
      var vnLandmark = window.WorldLandmarks.createFlatLandmarkMesh("vietnam", 7.4);
      var vnLmX = vnPos.x - 2.2;
      var vnLmZ = vnPos.z - 2.6;
      vnLandmark.position.set(vnLmX, 0.34, vnLmZ);
      world.add(vnLandmark);
      vnLandmarkItem = {
        id: "vietnam",
        mesh: vnLandmark,
        x: vnLmX,
        z: vnLmZ,
        baseSize: 7.4
      };
      landmarkItems.push(vnLandmarkItem);
      landmarkById.vietnam = vnLandmarkItem;
    }

    var vnLabelObj = createNameSprite("Việt Nam", "rgba(21, 128, 61, 0.95)", "#4ade80", false);
    var vnLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(vnPos.x, 0.45, vnPos.z),
        new THREE.Vector3(vnPos.x, 0.45, vnPos.z)
      ]),
      new THREE.LineBasicMaterial({ color: 0x86efac })
    );
    world.add(vnLabelObj.sprite);
    world.add(vnLine);
    labelItems.push({
      id: "vietnam",
      anchorX: vnPos.x,
      anchorZ: vnPos.z,
      landmarkItem: vnLandmarkItem,
      labelSprite: vnLabelObj.sprite,
      baseW: vnLabelObj.baseW,
      baseH: vnLabelObj.baseH,
      line: vnLine,
      isVietnam: true
    });

    var countries = window.CountriesData || window.GameConfig.COUNTRIES || [];
    var posById = { vietnam: HOME_POS };
    for (var p = 0; p < countries.length; p++) {
      var pc = countries[p];
      if (!pc.mapPos) pc.mapPos = toW(pc.lon, pc.lat);
      posById[pc.id] = pc.mapPos;
    }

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
          new THREE.Vector3(pA.x, 0.35, pA.z),
          new THREE.Vector3(pB.x, 0.35, pB.z)
        ]);
        var lineMat = new THREE.LineDashedMaterial({
          color: activeLine ? (isSea ? 0x38bdf8 : 0xfbbf24) : 0x64748b,
          dashSize: isSea ? 2.4 : 1.4,
          gapSize: 1.2,
          transparent: true,
          opacity: activeLine ? 0.72 : 0.28
        });
        var link = new THREE.Line(lineGeo, lineMat);
        link.computeLineDistances();
        world.add(link);
      }
    }

    for (var i = 0; i < countries.length; i++) {
      var c = countries[i];
      var cState = (window.OccupationSystem && window.OccupationSystem.ensureCountryState)
        ? window.OccupationSystem.ensureCountryState(c.id)
        : window.GameState.getCountryState(c.id);
      var isConquered = Boolean(cState && cState.conquered);
      var isUnlocked = window.GameState.isCountryUnlocked
        ? window.GameState.isCountryUnlocked(c.id)
        : Boolean(c.unlockedByDefault);

      var cg = new THREE.Group();
      var cx = c.mapPos.x;
      var cz = c.mapPos.z;

      var dotColor = isConquered ? 0x4ade80 : (isUnlocked ? 0xf87171 : 0x94a3b8);
      var dot = new THREE.Mesh(
        new THREE.CircleGeometry(c.tier === "superpower" ? 2.0 : (c.tier === "regional" ? 1.6 : 1.3), 16),
        new THREE.MeshBasicMaterial({ color: dotColor })
      );
      dot.rotation.x = -Math.PI / 2;
      dot.position.set(cx, 0.4, cz);
      cg.add(dot);

      var bgHex = isConquered
        ? "rgba(21, 128, 61, 0.94)"
        : (isUnlocked ? "rgba(185, 28, 28, 0.94)" : "rgba(71, 85, 105, 0.92)");
      var borderHex = isConquered ? "#4ade80" : (isUnlocked ? "#fca5a5" : "#94a3b8");

      var lmItem = null;
      if (window.WorldLandmarks && window.WorldLandmarks.createFlatLandmarkMesh) {
        var lmSize = c.tier === "superpower" ? 8.4 : (c.tier === "regional" ? 7.8 : 7.2);
        var lmMesh = window.WorldLandmarks.createFlatLandmarkMesh(c.landmark || c.id, lmSize);
        var off = c.landmarkOffset || { dx: 0, dz: -2.8 };
        var lmX = cx + (off.dx || 0);
        var lmZ = cz + (off.dz || 0);
        lmMesh.position.set(lmX, 0.34, lmZ);
        cg.add(lmMesh);
        lmItem = {
          id: c.id,
          mesh: lmMesh,
          x: lmX,
          z: lmZ,
          baseSize: lmSize
        };
        landmarkItems.push(lmItem);
        landmarkById[c.id] = lmItem;
      }

      var lblObj = createNameSprite(c.name, bgHex, borderHex, false);
      lblObj.sprite.position.set(cx, 1.0, cz + 2.8);
      cg.add(lblObj.sprite);

      var connector = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(cx, 0.45, cz),
          new THREE.Vector3(cx, 0.45, cz)
        ]),
        new THREE.LineBasicMaterial({ color: isConquered ? 0x4ade80 : (isUnlocked ? 0xfca5a5 : 0x94a3b8) })
      );
      world.add(connector);

      tagCountry(cg, c.id);
      countryGroups[c.id] = cg;
      world.add(cg);

      labelItems.push({
        id: c.id,
        anchorX: cx,
        anchorZ: cz,
        landmarkItem: lmItem,
        labelSprite: lblObj.sprite,
        baseW: lblObj.baseW,
        baseH: lblObj.baseH,
        line: connector
      });
    }

    selectRing = new THREE.Mesh(
      new THREE.RingGeometry(2.4, 3.2, 24),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide })
    );
    selectRing.rotation.x = -Math.PI / 2;
    selectRing.visible = false;
    world.add(selectRing);

    resolveLandmarkPositions();
    layoutAntiOverlapLabels(true);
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
      var qty = Math.max(0, Math.floor(currentSelection[uid] || 0));
      total += qty * window.GameState.getUnitCommandPoints(uid);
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
    if (!isUnlocked) {
      return "Chưa mở đường tới " + country.name + " (hãy chiếm nước liền kề hoặc mở đường biển trước).";
    }
    var allowed = getAllowedUnitsForCountry(country);
    var army = window.GameState.data.army || {};
    var totalAvail = 0;
    for (var i = 0; i < allowed.length; i++) {
      totalAvail += Math.max(0, Math.floor(army[allowed[i]] || 0));
    }
    if (totalAvail <= 0) {
      return "Kho Quân khu chưa có đơn vị phù hợp địa hình. Hãy về Quân khu để tuyển thêm quân.";
    }
    if (usedCp <= 0) {
      return "Bạn chưa chọn đơn vị nào để xuất kích (hãy bấm + hoặc Tự chọn mạnh nhất).";
    }
    if (usedCp < minPts) {
      return "Chưa đủ quân tối thiểu (" + usedCp + "/" + minPts + " ĐCH — cần ít nhất 60% sức địch).";
    }
    if (usedCp > cpLimit) {
      return "Vượt quá giới hạn Điểm chỉ huy (" + usedCp + "/" + cpLimit + " ĐCH).";
    }
    return "";
  }

  function openCountryPanel(countryId, keepSelection) {
    var country = findCountryById(countryId);
    if (!country) return;

    selectedCountryId = country.id;
    if (selectRing && country.mapPos) {
      selectRing.position.set(country.mapPos.x, 0.42, country.mapPos.z);
      selectRing.visible = true;
    }

    if (!keepSelection) {
      initDefaultSelection(country);
    }

    var cState = (window.OccupationSystem && window.OccupationSystem.ensureCountryState)
      ? window.OccupationSystem.ensureCountryState(country.id)
      : window.GameState.getCountryState(country.id);
    var isUnlocked = window.GameState.isCountryUnlocked
      ? window.GameState.isCountryUnlocked(country.id)
      : Boolean(country.unlockedByDefault);
    var isScouted = window.GameState.isCountryScouted
      ? window.GameState.isCountryScouted(country.id)
      : true;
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

    var html = "";
    html += "<p style='color:#cbd5e1;font-size:13px;margin-bottom:8px;'>" + (country.description || "") + "</p>";

    html += "<div style='background:rgba(15,23,42,0.58);border:1px solid rgba(255,255,255,0.14);border-radius:8px;padding:8px;margin-bottom:9px;font-size:13px;'>";
    html += "<div style='display:flex;justify-content:space-between;margin-bottom:4px;'><span>Châu lục:</span><b style='color:#93c5fd;'>" + (country.continent || "") + "</b></div>";
    html += "<div style='display:flex;justify-content:space-between;margin-bottom:4px;'><span>Cấp quốc gia:</span><b style='color:#fde68a;'>" + (country.tierLabel || "") + "</b></div>";
    html += "<div style='display:flex;justify-content:space-between;margin-bottom:4px;'><span>Chiến trường:</span><b style='color:" + (isLandOnly ? "#fde68a" : "#7dd3fc") + ";'>" + (country.terrainLabel || "Đất liền") + "</b></div>";
    if (country.aiStyleLabel) {
      html += "<div style='display:flex;justify-content:space-between;margin-bottom:4px;'><span>Cách đánh:</span><b style='color:#f9a8d4;'>" + country.aiStyleLabel + "</b></div>";
    }

    if (isScouted) {
      html += "<div style='display:flex;justify-content:space-between;margin-bottom:4px;'><span>Sức địch (chính xác):</span><b style='color:#fca5a5;'>" + enemyPtsDisplay + " ĐCH" + (battleParams.isRecapture ? " (×" + battleParams.enemyMult + ")" : "") + "</b></div>";
    } else {
      html += "<div style='display:flex;justify-content:space-between;margin-bottom:4px;'><span>Sức địch (ước lượng):</span><b style='color:#fdba74;'>~" + estLow + " - " + estHigh + " ĐCH</b></div>";
    }

    html += "<div style='display:flex;justify-content:space-between;margin-bottom:4px;'><span>Quân tối thiểu cần:</span><b style='color:#93c5fd;'>" + minPts + " ĐCH</b></div>";
    html += "<div style='margin-top:5px;padding-top:5px;border-top:1px solid rgba(255,255,255,0.1);font-size:12px;color:#80ed99;'><b>Thưởng thắng:</b> " + formatReward(country.reward) + "</div>";

    if (country.layeredDefense || (country.icbmInterceptChance && country.icbmInterceptChance > 0)) {
      var pct = Math.round((country.icbmInterceptChance || 0.4) * 100);
      html += "<p style='margin-top:5px;padding:5px 7px;background:rgba(127,29,29,0.45);border:1px solid rgba(248,113,113,0.45);border-radius:6px;font-size:11px;color:#fecaca;'>";
      html += "🛡️ <b>Siêu cường phòng thủ 3 lớp:</b> Đủ Bộ-Biển-Không + viện binh mạnh &amp; khả năng đánh chặn ICBM (~" + pct + "%).";
      html += "</p>";
    }

    if (cState.conquered) {
      html += "<p style='margin-top:4px;font-size:12px;color:#4ade80;'><b>Trạng thái:</b> Đang chiếm đóng (" + (cState.victories || 1) + " lần).</p>";
    } else {
      html += "<p style='margin-top:4px;font-size:12px;color:#fde68a;'><b>Tài nguyên địa phương:</b> " + Math.round(cState.resourcePct || 100) + "% (tự hồi khi tự do)</p>";
      if (battleParams.isRecapture) {
        html += "<p style='margin-top:3px;font-size:12px;color:#fca5a5;'><b>Nghĩa quân đã giành lại (" + battleParams.lostCount + " lần):</b> Địch ×" + battleParams.enemyMult + ", Công sự/Thủ đô ×" + battleParams.fortMult + ", ĐCH ta ×" + battleParams.playerCpMult + "</p>";
      } else if (!isUnlocked) {
        html += "<p style='margin-top:4px;font-size:12px;color:#fca5a5;'><b>Đang khóa:</b> Hãy chiếm nước liền kề hoặc mở đường biển tới nước này trước.</p>";
      }
    }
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
      html += "<p style='color:#93c5fd;margin-bottom:6px;'>Làm chậm bất mãn: <b>" + Math.round(pac.totalSlow * 100) + "%</b> (tăng +" + pac.effectiveUnrestPerSec.toFixed(2) + "%/s)</p>";

      html += "<div style='display:flex;align-items:center;justify-content:space-between;gap:4px;margin-bottom:5px;'>";
      html += "<span>Đồn trú BB: <b>" + (gar.infantry || 0) + "</b> (Kho: " + Math.floor(army.infantry || 0) + ")</span>";
      html += "<div style='display:flex;gap:4px;'>";
      html += "<button class='ctrl-btn btn-occ-gar' data-unit='infantry' data-delta='-1' style='min-width:30px;min-height:28px;padding:0;' type='button'>-</button>";
      html += "<button class='ctrl-btn btn-occ-gar' data-unit='infantry' data-delta='1' style='min-width:30px;min-height:28px;padding:0;' type='button'>+</button>";
      html += "</div></div>";

      html += "<div style='display:flex;align-items:center;justify-content:space-between;gap:4px;margin-bottom:6px;'>";
      html += "<span>Đồn trú Tăng: <b>" + (gar.tank || 0) + "</b> (Kho: " + Math.floor(army.tank || 0) + ")</span>";
      html += "<div style='display:flex;gap:4px;'>";
      html += "<button class='ctrl-btn btn-occ-gar' data-unit='tank' data-delta='-1' style='min-width:30px;min-height:28px;padding:0;' type='button'>-</button>";
      html += "<button class='ctrl-btn btn-occ-gar' data-unit='tank' data-delta='1' style='min-width:30px;min-height:28px;padding:0;' type='button'>+</button>";
      html += "</div></div>";

      html += "<div style='display:flex;gap:5px;'>";
      html += "<button id='btn-occ-school' class='ctrl-btn" + (cState.schoolBuilt ? " active" : "") + "' style='flex:1;min-height:32px;padding:0 4px;font-size:11px;' type='button'>" + (cState.schoolBuilt ? "✓ Trường học" : "Xây Trường (" + schoolCost.money + "T)") + "</button>";
      html += "<button id='btn-occ-hosp' class='ctrl-btn" + (cState.hospitalBuilt ? " active" : "") + "' style='flex:1;min-height:32px;padding:0 4px;font-size:11px;' type='button'>" + (cState.hospitalBuilt ? "✓ Bệnh viện" : "Xây BV (" + hospCost.money + "T)") + "</button>";
      html += "</div>";
      html += "</div>";
    } else {
      if (isScouted) {
        html += buildReconDetailsHTML(battleParams, country);
      } else {
        html += "<div style='background:rgba(120,53,15,0.28);border:1px solid rgba(251,191,36,0.45);border-radius:7px;padding:7px 8px;margin-bottom:8px;font-size:12px;'>";
        html += "<p style='color:#fde68a;margin-bottom:5px;'><b>🛰️ Chưa trinh sát UAV:</b> Chỉ thấy ước lượng sức địch và <b>chưa mở khóa phóng ICBM</b>.</p>";
        html += "<button id='btn-wm-uav-recon' class='ctrl-btn" + (uavCount > 0 ? " active" : " disabled-btn") + "' style='width:100%;min-height:34px;font-size:12px;' type='button'>";
        html += "🛰️ Trinh sát UAV (" + reconOilCost + " Dầu • Kho UAV: " + uavCount + ")";
        html += "</button>";
        html += "</div>";
      }

      // Khung cài đặt giới hạn ICBM/trận (2 hoặc 3 quả) & hiển thị kho ICBM
      html += "<div style='display:flex;align-items:center;justify-content:space-between;gap:6px;background:rgba(127,29,29,0.28);border:1px solid rgba(251,146,60,0.45);border-radius:7px;padding:6px 8px;margin-bottom:8px;font-size:12px;'>";
      html += "<div><b style='color:#fdba74;'>☢️ Kho ICBM: " + icbmStock + "</b><br><span style='color:#cbd5e1;font-size:11px;'>Tối đa/trận: <b>" + icbmMaxPerBattle + " quả</b></span></div>";
      html += "<button id='btn-wm-icbm-max' class='ctrl-btn' style='min-height:30px;padding:0 8px;font-size:11px;border-color:#fb923c;' type='button'>Đổi 2/3 quả</button>";
      html += "</div>";

      html += "<div style='background:rgba(30,41,59,0.62);border:1px solid rgba(255,255,255,0.14);border-radius:8px;padding:8px;margin-bottom:8px;'>";
      html += "<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-size:13px;'>";
      html += "<b>Quân xuất kích:</b>";
      html += "<span style='color:" + (usedCp >= minPts && usedCp <= cpLimit ? "#4ade80" : "#fde047") + ";font-weight:700;'>" + usedCp + " / " + cpLimit + " ĐCH</span>";
      html += "</div>";

      if (isLandOnly) {
        html += "<p style='font-size:11px;color:#fcd34d;margin-bottom:6px;'>⛰️ Nước không giáp biển — Hải quân không thể tham chiến tại đây.</p>";
      }

      for (var u = 0; u < allowed.length; u++) {
        var uid = allowed[u];
        var uCfg = window.GameConfig.UNITS[uid];
        var uName = uCfg ? uCfg.name : uid;
        var unitCp = window.GameState.getUnitCommandPoints(uid);
        var avail = Math.max(0, Math.floor(army[uid] || 0));
        var chosen = Math.max(0, Math.floor(currentSelection[uid] || 0));

        if (avail === 0 && chosen === 0 && uid !== "infantry" && uid !== "tank") continue;

        var isAir = isAirUnit(uid);
        var isNavy = isNavalUnit(uid);
        var rowBg = isNavy
          ? "rgba(8,51,68,0.62)"
          : (isAir ? "rgba(59,7,100,0.45)" : "rgba(15,23,42,0.58)");
        var icon = isNavy ? "⚓ " : (isAir ? "✈️ " : "");

        html += "<div style='display:flex;align-items:center;justify-content:space-between;gap:5px;margin-bottom:5px;padding:4px 6px;background:" + rowBg + ";border-radius:6px;font-size:12px;'>";
        html += "<div style='line-height:1.25;'><b>" + icon + uName + "</b> <span style='color:#94a3b8;'>(" + unitCp + " ĐCH)</span><br><span style='color:#80ed99;'>Kho: " + avail + "</span> • <span style='color:#fde68a;'>Chọn: <b>" + chosen + "</b></span></div>";
        html += "<div style='display:flex;gap:3px;flex-shrink:0;'>";
        html += "<button class='ctrl-btn btn-wm-step' data-uid='" + uid + "' data-delta='-1' style='min-width:28px;min-height:28px;padding:0;font-size:14px;' type='button'>-</button>";
        html += "<button class='ctrl-btn btn-wm-step' data-uid='" + uid + "' data-delta='1' style='min-width:28px;min-height:28px;padding:0;font-size:14px;' type='button'>+</button>";
        html += "<button class='ctrl-btn btn-wm-max' data-uid='" + uid + "' style='min-width:34px;min-height:28px;padding:0 5px;font-size:11px;' type='button'>Max</button>";
        html += "</div></div>";
      }

      html += "<div style='display:flex;gap:6px;margin-top:6px;'>";
      html += "<button id='btn-wm-auto' class='ctrl-btn' style='flex:1;min-height:34px;font-size:12px;' type='button'>Tự chọn mạnh nhất</button>";
      html += "<button id='btn-wm-clear' class='ctrl-btn' style='flex:1;min-height:34px;font-size:12px;' type='button'>Bỏ chọn</button>";
      html += "</div>";
      html += "</div>";

      var lockReason = getAttackLockReason(country, isUnlocked, usedCp, minPts, cpLimit);
      var canAttack = lockReason === "";
      var atkLabel = battleParams.isRecapture ? "⚔️ Tái chiếm" : "⚔️ Tấn công";

      html += "<button id='btn-wm-attack' class='ctrl-btn" + (canAttack ? " active" : " disabled-btn") + "' style='width:100%;min-height:44px;font-size:15px;' type='button'>";
      if (canAttack) {
        html += atkLabel + " (" + usedCp + " ĐCH)";
      } else {
        html += "🔒 Tấn công đang khóa";
      }
      html += "</button>";

      if (lockReason) {
        html += "<div style='background:rgba(127,29,29,0.42);border:1px solid rgba(248,113,113,0.55);border-radius:7px;padding:7px 8px;margin-top:6px;font-size:12px;color:#fecaca;line-height:1.4;'>";
        html += "<b>Lý do khóa:</b> " + lockReason;
        html += "</div>";
      }
    }

    window.GameUI.showPanel(country.name, html);
    bindPanelEvents(country, isUnlocked);
  }

  function adjustUnitSelection(uid, delta) {
    var country = findCountryById(selectedCountryId);
    if (country && country.terrain === "land" && isNavalUnit(uid)) {
      window.GameUI.showToast("Nước nội lục không thể chọn Hải quân!");
      return;
    }
    var params = getCountryBattleParams(country);
    var army = window.GameState.data.army || {};
    var avail = Math.max(0, Math.floor(army[uid] || 0));
    var cur = Math.max(0, Math.floor(currentSelection[uid] || 0));
    var unitCp = window.GameState.getUnitCommandPoints(uid);
    var cpLimit = params.playerCpLimit;
    var otherCp = getSelectedCommandPoints() - cur * unitCp;
    var maxByCp = Math.max(0, Math.floor((cpLimit - otherCp) / unitCp));
    var cap = Math.min(avail, maxByCp);

    var next = Math.max(0, Math.min(cap, cur + delta));
    currentSelection[uid] = next;
    openCountryPanel(selectedCountryId, true);
  }

  function bindPanelEvents(country, isUnlocked) {
    var btnRecon = document.getElementById("btn-wm-uav-recon");
    if (btnRecon) {
      btnRecon.addEventListener("click", function () {
        if (!window.GameState.scoutCountryWithUAV) return;
        var res = window.GameState.scoutCountryWithUAV(country.id);
        if (!res.ok) {
          window.GameUI.showToast(res.reason || "Không thể trinh sát UAV.");
          return;
        }
        window.GameUI.update();
        window.GameUI.showToast("🛰️ UAV đã quét rõ " + country.name + " & mở khóa phóng ICBM!");
        openCountryPanel(country.id, true);
      });
    }

    var btnIcbmMax = document.getElementById("btn-wm-icbm-max");
    if (btnIcbmMax) {
      btnIcbmMax.addEventListener("click", function () {
        if (!window.BattleICBM || !window.BattleICBM.toggleMaxPerBattle) return;
        var next = window.BattleICBM.toggleMaxPerBattle();
        window.GameUI.showToast("☢️ Đã chỉnh giới hạn ICBM mỗi trận: tối đa " + next + " quả.");
        openCountryPanel(country.id, true);
      });
    }

    var taxBtns = document.querySelectorAll(".btn-occ-tax");
    for (var tb = 0; tb < taxBtns.length; tb++) {
      taxBtns[tb].addEventListener("click", function () {
        var lvl = this.getAttribute("data-tax");
        if (window.OccupationSystem && window.OccupationSystem.setTaxLevel(country.id, lvl)) {
          window.GameUI.showToast("Đã đổi mức thuế " + country.name + ".");
          openCountryPanel(country.id, true);
        }
      });
    }

    var garBtns = document.querySelectorAll(".btn-occ-gar");
    for (var gb = 0; gb < garBtns.length; gb++) {
      garBtns[gb].addEventListener("click", function () {
        var uid = this.getAttribute("data-unit");
        var delta = parseInt(this.getAttribute("data-delta"), 10) || 0;
        if (!window.OccupationSystem) return;
        var res = window.OccupationSystem.adjustGarrison(country.id, uid, delta);
        if (!res.ok) {
          window.GameUI.showToast(res.reason || "Không thể điều quân.");
          return;
        }
        window.GameUI.update();
        openCountryPanel(country.id, true);
      });
    }

    var btnSchool = document.getElementById("btn-occ-school");
    if (btnSchool) {
      btnSchool.addEventListener("click", function () {
        if (!window.OccupationSystem) return;
        var res = window.OccupationSystem.buildCivicFacility(country.id, "school");
        if (!res.ok) {
          window.GameUI.showToast(res.reason || "Không thể xây Trường học.");
          return;
        }
        window.GameUI.update();
        window.GameUI.showToast("Đã xây Trường học tại " + country.name + "!");
        openCountryPanel(country.id, true);
      });
    }

    var btnHosp = document.getElementById("btn-occ-hosp");
    if (btnHosp) {
      btnHosp.addEventListener("click", function () {
        if (!window.OccupationSystem) return;
        var res = window.OccupationSystem.buildCivicFacility(country.id, "hospital");
        if (!res.ok) {
          window.GameUI.showToast(res.reason || "Không thể xây Bệnh viện.");
          return;
        }
        window.GameUI.update();
        window.GameUI.showToast("Đã xây Bệnh viện tại " + country.name + "!");
        openCountryPanel(country.id, true);
      });
    }

    var stepBtns = document.querySelectorAll(".btn-wm-step");
    for (var i = 0; i < stepBtns.length; i++) {
      stepBtns[i].addEventListener("click", function () {
        var uid = this.getAttribute("data-uid");
        var delta = parseInt(this.getAttribute("data-delta"), 10) || 0;
        adjustUnitSelection(uid, delta);
      });
    }

    var maxBtns = document.querySelectorAll(".btn-wm-max");
    for (var m = 0; m < maxBtns.length; m++) {
      maxBtns[m].addEventListener("click", function () {
        var uid = this.getAttribute("data-uid");
        adjustUnitSelection(uid, 999);
      });
    }

    var btnAuto = document.getElementById("btn-wm-auto");
    if (btnAuto) {
      btnAuto.addEventListener("click", function () {
        initDefaultSelection(country);
        openCountryPanel(country.id, true);
      });
    }

    var btnClear = document.getElementById("btn-wm-clear");
    if (btnClear) {
      btnClear.addEventListener("click", function () {
        var allowed = getAllowedUnitsForCountry(country);
        for (var k = 0; k < allowed.length; k++) {
          currentSelection[allowed[k]] = 0;
        }
        openCountryPanel(country.id, true);
      });
    }

    var btnAttack = document.getElementById("btn-wm-attack");
    if (btnAttack) {
      btnAttack.addEventListener("click", function () {
        var params = getCountryBattleParams(country);
        var usedCp = getSelectedCommandPoints();
        var lockReason = getAttackLockReason(country, isUnlocked, usedCp, params.minAttackPoints, params.playerCpLimit);

        if (lockReason) {
          window.GameUI.showToast(lockReason);
          return;
        }
        if (!window.GameState.deductArmyForBattle(currentSelection)) {
          window.GameUI.showToast("Quân trong kho không đủ với số đã chọn!");
          openCountryPanel(country.id, true);
          return;
        }

        var launchArmy = Object.assign({}, currentSelection);
        window.GameUI.hidePanel();
        if (window.GameBattle && window.GameBattle.start) {
          window.GameBattle.start(country, launchArmy);
        } else {
          window.GameState.returnArmyFromBattle(launchArmy);
          window.GameUI.showToast("Lỗi: không tìm thấy module trận đánh (GameBattle)!");
        }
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
        if (selectedCountryId && findCountryById(selectedCountryId)) {
          openCountryPanel(selectedCountryId, false);
        }
      }
    });
  }

  function enter() {
    bindOccupationListenerOnce();
    window.GameState.data.mode = "world";
    elapsedSec = 0;
    lastLayoutZoom = -1;

    if (window.UpgradeFX && window.UpgradeFX.clearAll) {
      window.UpgradeFX.clearAll();
    }
    if (window.GameUI && window.GameUI.hidePanel) {
      window.GameUI.hidePanel();
    }

    window.Engine3D.configureView({
      topDown: true,
      coverBounds: true,
      background: 0x0f3b5c,
      groundHalfX: MAP_HALF_X,
      groundHalfZ: MAP_HALF_Z,
      maxPanX: MAP_HALF_X,
      maxPanZ: MAP_HALF_Z,
      zoom: 0.85,
      maxZoom: 3.4,
      target: { x: HOME_POS.x, z: HOME_POS.z }
    });

    buildScene();
    window.Engine3D.setClickHandler(onTap);

    if (window.GameUI && window.GameUI.updateModeUI) {
      window.GameUI.updateModeUI();
    }
    if (window.CounterAttackSystem && window.CounterAttackSystem.updateBannerUI) {
      window.CounterAttackSystem.updateBannerUI();
    }

    var list = window.CountriesData || window.GameConfig.COUNTRIES || [];
    if (selectedCountryId && !findCountryById(selectedCountryId)) {
      selectedCountryId = null;
    }
    if (list.length > 0) {
      openCountryPanel(selectedCountryId || list[0].id, false);
    }
  }

  function update(dtRealSec) {
    if (window.GameState.data.mode !== "world") return;
    elapsedSec += dtRealSec;

    if (seaTex) {
      seaTex.offset.x = (elapsedSec * 0.008) % 1;
      seaTex.offset.y = (elapsedSec * 0.005) % 1;
    }

    layoutAntiOverlapLabels(false);
  }

  return {
    enter: enter,
    update: update
  };
})();