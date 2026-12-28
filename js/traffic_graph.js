// Đồ thị đường nhựa 2 làn rộng 7.2, tính toán làn phải tách rõ, bo cua rộng,
// lối hành quân, ô đứng lính và quản lý ô đỗ theo từng khu
window.TrafficGraph = (function () {
  var LANE_OFFSET = 1.75;     // Lệch về bên phải tim đường (2 làn cách nhau 3.5, đường rộng 7.2)
  var SIDEWALK_OFFSET = 3.25; // Lề đường bê tông dành riêng cho các đội lính hành quân
  var TURN_RADIUS = 3.6;      // Bán kính bo cua rộng & mượt tại ngã tư và điểm rẽ

  var NODES = {
    OUT_SE: { x: 18, z: 132, type: "outside" },
    OUT_SW: { x: -18, z: 132, type: "outside" },
    OUT_ES: { x: 132, z: 18, type: "outside" },
    OUT_WN: { x: -132, z: -18, type: "outside" },

    GATE_SE: { x: 18, z: 52, type: "gate", gateId: "gate_se" },
    GATE_SW: { x: -18, z: 52, type: "gate", gateId: "gate_sw" },
    GATE_ES: { x: 52, z: 18, type: "gate", gateId: "gate_es" },
    GATE_WN: { x: -52, z: -18, type: "gate", gateId: "gate_wn" },

    I_NW: { x: -18, z: -18, type: "intersection" },
    I_NE: { x: 18, z: -18, type: "intersection" },
    I_SW: { x: -18, z: 18, type: "intersection" },
    I_SE: { x: 18, z: 18, type: "intersection" },

    E_HQ:        { x: 18, z: 2.8, type: "entry" },
    E_BARRACKS:  { x: -18, z: -29.5, type: "entry" },
    E_ARMOR:     { x: 18, z: -34, type: "entry" },
    E_ARTILLERY: { x: 18, z: -4, type: "entry" },
    E_LOGISTICS: { x: 2, z: 18, type: "entry" },
    E_AIRFIELD:  { x: -29, z: 18, type: "entry" },
    E_TRAINING:  { x: 34, z: 18, type: "entry" }
  };

  var EDGES = [
    ["OUT_SE", "GATE_SE"],
    ["OUT_SW", "GATE_SW"],
    ["OUT_ES", "GATE_ES"],
    ["OUT_WN", "GATE_WN"],

    ["GATE_SE", "I_SE"],
    ["GATE_SW", "I_SW"],
    ["GATE_ES", "E_TRAINING"],
    ["E_TRAINING", "I_SE"],
    ["GATE_WN", "I_NW"],

    ["E_BARRACKS", "I_NW"],
    ["I_NW", "I_SW"],

    ["E_ARMOR", "I_NE"],
    ["I_NE", "E_ARTILLERY"],
    ["E_ARTILLERY", "E_HQ"],
    ["E_HQ", "I_SE"],

    ["I_NW", "I_NE"],

    ["E_AIRFIELD", "I_SW"],
    ["I_SW", "E_LOGISTICS"],
    ["E_LOGISTICS", "I_SE"]
  ];

  var ADJ = {};
  (function buildAdjacency() {
    var keys = Object.keys(NODES);
    for (var i = 0; i < keys.length; i++) {
      ADJ[keys[i]] = [];
    }
    for (var e = 0; e < EDGES.length; e++) {
      var a = EDGES[e][0];
      var b = EDGES[e][1];
      if (ADJ[a] && ADJ[b]) {
        ADJ[a].push(b);
        ADJ[b].push(a);
      }
    }
  })();

  var INTERSECTIONS = [
    { id: "I_NW", x: -18, z: -18 },
    { id: "I_NE", x: 18, z: -18 },
    { id: "I_SW", x: -18, z: 18 },
    { id: "I_SE", x: 18, z: 18 }
  ];

  var OUTSIDE_NODES = ["OUT_SE", "OUT_SW", "OUT_ES", "OUT_WN"];

  // Ô đỗ xe cố định cho từng khu công trình
  var PARKING_ZONES = {
    hq: [
      { id: "hq_1", zone: "hq", entry: "E_HQ", approach: { x: 11.4, z: 2.8 }, x: 9.6, z: 4.8, rotY: Math.PI, occupiedBy: null },
      { id: "hq_2", zone: "hq", entry: "E_HQ", approach: { x: 11.4, z: 2.8 }, x: 9.6, z: 0.6, rotY: 0, occupiedBy: null },
      { id: "hq_3", zone: "hq", entry: "E_HQ", approach: { x: 11.4, z: 2.8 }, x: 11.2, z: 5.4, rotY: Math.PI, occupiedBy: null }
    ],
    barracks: [
      { id: "bar_1", zone: "barracks", entry: "E_BARRACKS", approach: { x: -24.6, z: -29.5 }, x: -27.8, z: -30.65, rotY: -Math.PI / 2, occupiedBy: null },
      { id: "bar_2", zone: "barracks", entry: "E_BARRACKS", approach: { x: -24.6, z: -29.5 }, x: -27.8, z: -28.35, rotY: -Math.PI / 2, occupiedBy: null },
      { id: "bar_3", zone: "barracks", entry: "E_BARRACKS", approach: { x: -24.6, z: -29.5 }, x: -27.8, z: -26.05, rotY: -Math.PI / 2, occupiedBy: null }
    ],
    armor: [
      { id: "arm_1", zone: "armor", entry: "E_ARMOR", approach: { x: 26, z: -34 }, x: 29.5, z: -29.5, rotY: -Math.PI / 2, occupiedBy: null },
      { id: "arm_2", zone: "armor", entry: "E_ARMOR", approach: { x: 26, z: -34 }, x: 29.5, z: -34.5, rotY: -Math.PI / 2, occupiedBy: null },
      { id: "arm_3", zone: "armor", entry: "E_ARMOR", approach: { x: 26, z: -34 }, x: 29.5, z: -39.5, rotY: -Math.PI / 2, occupiedBy: null },
      { id: "arm_4", zone: "armor", entry: "E_ARMOR", approach: { x: 26, z: -34 }, x: 36.5, z: -29.5, rotY: -Math.PI / 2, occupiedBy: null },
      { id: "arm_5", zone: "armor", entry: "E_ARMOR", approach: { x: 26, z: -34 }, x: 36.5, z: -34.5, rotY: -Math.PI / 2, occupiedBy: null },
      { id: "arm_6", zone: "armor", entry: "E_ARMOR", approach: { x: 26, z: -34 }, x: 36.5, z: -39.5, rotY: -Math.PI / 2, occupiedBy: null }
    ],
    artillery: [
      { id: "art_1", zone: "artillery", entry: "E_ARTILLERY", approach: { x: 26, z: -4 }, x: 29.5, z: -7.5, rotY: -Math.PI / 2, occupiedBy: null },
      { id: "art_2", zone: "artillery", entry: "E_ARTILLERY", approach: { x: 26, z: -4 }, x: 29.5, z: -2.0, rotY: -Math.PI / 2, occupiedBy: null },
      { id: "art_3", zone: "artillery", entry: "E_ARTILLERY", approach: { x: 26, z: -4 }, x: 29.5, z: 3.5, rotY: -Math.PI / 2, occupiedBy: null },
      { id: "art_4", zone: "artillery", entry: "E_ARTILLERY", approach: { x: 26, z: -4 }, x: 36.5, z: -7.5, rotY: -Math.PI / 2, occupiedBy: null },
      { id: "art_5", zone: "artillery", entry: "E_ARTILLERY", approach: { x: 26, z: -4 }, x: 36.5, z: -2.0, rotY: -Math.PI / 2, occupiedBy: null },
      { id: "art_6", zone: "artillery", entry: "E_ARTILLERY", approach: { x: 26, z: -4 }, x: 36.5, z: 3.5, rotY: -Math.PI / 2, occupiedBy: null }
    ],
    logistics: [
      { id: "log_1", zone: "logistics", entry: "E_LOGISTICS", approach: { x: 2, z: 26 }, x: -4.5, z: 30.5, rotY: 0, occupiedBy: null },
      { id: "log_2", zone: "logistics", entry: "E_LOGISTICS", approach: { x: 2, z: 26 }, x: 0.0, z: 30.5, rotY: 0, occupiedBy: null },
      { id: "log_3", zone: "logistics", entry: "E_LOGISTICS", approach: { x: 2, z: 26 }, x: 4.5, z: 30.5, rotY: 0, occupiedBy: null },
      { id: "log_4", zone: "logistics", entry: "E_LOGISTICS", approach: { x: 2, z: 26 }, x: -4.5, z: 38.0, rotY: 0, occupiedBy: null },
      { id: "log_5", zone: "logistics", entry: "E_LOGISTICS", approach: { x: 2, z: 26 }, x: 0.0, z: 38.0, rotY: 0, occupiedBy: null },
      { id: "log_6", zone: "logistics", entry: "E_LOGISTICS", approach: { x: 2, z: 26 }, x: 4.5, z: 38.0, rotY: 0, occupiedBy: null }
    ],
    training: [
      { id: "trn_1", zone: "training", entry: "E_TRAINING", approach: { x: 34, z: 26 }, x: 30.0, z: 30.0, rotY: 0, occupiedBy: null },
      { id: "trn_2", zone: "training", entry: "E_TRAINING", approach: { x: 34, z: 26 }, x: 35.5, z: 30.0, rotY: 0, occupiedBy: null },
      { id: "trn_3", zone: "training", entry: "E_TRAINING", approach: { x: 34, z: 26 }, x: 41.0, z: 30.0, rotY: 0, occupiedBy: null }
    ],
    airfield_ground: [
      { id: "airg_1", zone: "airfield_ground", entry: "E_AIRFIELD", approach: { x: -29.0, z: 11.2 }, x: -28.2, z: 8.8, rotY: Math.PI, occupiedBy: null },
      { id: "airg_2", zone: "airfield_ground", entry: "E_AIRFIELD", approach: { x: -29.0, z: 11.2 }, x: -28.2, z: 5.2, rotY: Math.PI, occupiedBy: null }
    ]
  };

  // Ô đứng cố định cho các đội lính trong Doanh trại và Sở chỉ huy
  var SQUAD_ZONES = {
    barracks: [
      { id: "sq_bar_1", zone: "barracks", entry: "E_BARRACKS", approach: { x: -24.6, z: -29.5 }, x: -32.2, z: -31.8, rotY: Math.PI / 2, occupiedBy: null },
      { id: "sq_bar_2", zone: "barracks", entry: "E_BARRACKS", approach: { x: -24.6, z: -29.5 }, x: -35.8, z: -31.8, rotY: Math.PI / 2, occupiedBy: null },
      { id: "sq_bar_3", zone: "barracks", entry: "E_BARRACKS", approach: { x: -24.6, z: -29.5 }, x: -39.2, z: -31.8, rotY: Math.PI / 2, occupiedBy: null }
    ],
    hq: [
      { id: "sq_hq_1", zone: "hq", entry: "E_HQ", approach: { x: 11.4, z: 2.8 }, x: 5.4, z: 5.4, rotY: -Math.PI / 2, occupiedBy: null },
      { id: "sq_hq_2", zone: "hq", entry: "E_HQ", approach: { x: 11.4, z: 2.8 }, x: 5.4, z: 0.2, rotY: -Math.PI / 2, occupiedBy: null }
    ]
  };

  var AIR_PADS = {
    helicopter: [
      { id: "heli_1", type: "helicopter", x: -34.2, z: 6.8, rotY: Math.PI * 0.25, occupiedBy: null },
      { id: "heli_2", type: "helicopter", x: -34.2, z: -0.2, rotY: Math.PI * 0.25, occupiedBy: null }
    ],
    plane: [
      { id: "plane_1", type: "plane", x: -42.8, z: -4.8, rotY: 0, occupiedBy: null },
      { id: "plane_2", type: "plane", x: -42.8, z: 5.2, rotY: Math.PI, occupiedBy: null }
    ]
  };

  var VEHICLE_HOME_ZONE = {
    jeep: "hq",
    ambulance: "barracks",
    truck: "logistics",
    fuel: "logistics",
    tank: "armor",
    apc: "armor",
    spg: "artillery",
    mlrs: "artillery"
  };

  function pickRandomOutsideNode(excludeId) {
    var list = [];
    for (var i = 0; i < OUTSIDE_NODES.length; i++) {
      if (OUTSIDE_NODES[i] !== excludeId) list.push(OUTSIDE_NODES[i]);
    }
    return list[Math.floor(Math.random() * list.length)] || OUTSIDE_NODES[0];
  }

  function findNodePath(startId, endId) {
    if (!NODES[startId] || !NODES[endId]) return null;
    if (startId === endId) return [startId];

    var queue = [[startId]];
    var visited = {};
    visited[startId] = true;

    while (queue.length > 0) {
      var path = queue.shift();
      var last = path[path.length - 1];
      var neighbors = ADJ[last] || [];

      for (var i = 0; i < neighbors.length; i++) {
        var next = neighbors[i];
        if (next === endId) return path.concat([next]);
        if (!visited[next]) {
          visited[next] = true;
          queue.push(path.concat([next]));
        }
      }
    }
    return null;
  }

  function getRightVector(dx, dz) {
    var len = Math.sqrt(dx * dx + dz * dz) || 1;
    return { x: -dz / len, z: dx / len };
  }

  function buildLaneWaypoints(nodeIds, laneOffset) {
    var offset = typeof laneOffset === "number" ? laneOffset : LANE_OFFSET;
    if (!nodeIds || nodeIds.length < 2) return [];

    var segments = [];
    for (var i = 0; i < nodeIds.length - 1; i++) {
      var a = NODES[nodeIds[i]];
      var b = NODES[nodeIds[i + 1]];
      var dx = b.x - a.x;
      var dz = b.z - a.z;
      var r = getRightVector(dx, dz);
      var len = Math.sqrt(dx * dx + dz * dz) || 1;
      segments.push({
        ax: a.x + r.x * offset,
        az: a.z + r.z * offset,
        bx: b.x + r.x * offset,
        bz: b.z + r.z * offset,
        dirX: dx / len,
        dirZ: dz / len
      });
    }

    var rawPts = [{ x: segments[0].ax, z: segments[0].az }];
    for (var s = 0; s < segments.length - 1; s++) {
      var s1 = segments[s];
      var s2 = segments[s + 1];
      var dot = s1.dirX * s2.dirX + s1.dirZ * s2.dirZ;

      if (dot > 0.95) {
        rawPts.push({ x: (s1.bx + s2.ax) * 0.5, z: (s1.bz + s2.az) * 0.5 });
      } else {
        var det = s1.dirX * (-s2.dirZ) - s1.dirZ * (-s2.dirX);
        if (Math.abs(det) > 0.001) {
          var t = ((s2.ax - s1.ax) * (-s2.dirZ) - (s2.az - s1.az) * (-s2.dirX)) / det;
          rawPts.push({ x: s1.ax + s1.dirX * t, z: s1.az + s1.dirZ * t });
        } else {
          rawPts.push({ x: s1.bx, z: s1.bz });
        }
      }
    }
    var lastSeg = segments[segments.length - 1];
    rawPts.push({ x: lastSeg.bx, z: lastSeg.bz });

    return smoothCorners(rawPts, TURN_RADIUS);
  }

  function smoothCorners(pts, radius) {
    if (pts.length < 3) return pts;
    var out = [pts[0]];

    for (var i = 1; i < pts.length - 1; i++) {
      var pPrev = pts[i - 1];
      var pCur = pts[i];
      var pNext = pts[i + 1];

      var v1x = pCur.x - pPrev.x;
      var v1z = pCur.z - pPrev.z;
      var len1 = Math.sqrt(v1x * v1x + v1z * v1z);

      var v2x = pNext.x - pCur.x;
      var v2z = pNext.z - pCur.z;
      var len2 = Math.sqrt(v2x * v2x + v2z * v2z);

      if (len1 < 0.2 || len2 < 0.2) continue;

      var dot = (v1x * v2x + v1z * v2z) / (len1 * len2);
      if (dot > 0.96) {
        out.push(pCur);
        continue;
      }

      var r = Math.min(radius, len1 * 0.42, len2 * 0.42);
      var startX = pCur.x - (v1x / len1) * r;
      var startZ = pCur.z - (v1z / len1) * r;
      var endX = pCur.x + (v2x / len2) * r;
      var endZ = pCur.z + (v2z / len2) * r;

      var steps = 4;
      for (var k = 0; k <= steps; k++) {
        var t = k / steps;
        var inv = 1 - t;
        out.push({
          x: inv * inv * startX + 2 * inv * t * pCur.x + t * t * endX,
          z: inv * inv * startZ + 2 * inv * t * pCur.z + t * t * endZ
        });
      }
    }

    out.push(pts[pts.length - 1]);
    return out;
  }

  function resetAllSlots() {
    var zKeys = Object.keys(PARKING_ZONES);
    for (var i = 0; i < zKeys.length; i++) {
      var list = PARKING_ZONES[zKeys[i]];
      for (var j = 0; j < list.length; j++) {
        list[j].occupiedBy = null;
      }
    }
    var sKeys = Object.keys(SQUAD_ZONES);
    for (var s = 0; s < sKeys.length; s++) {
      var sList = SQUAD_ZONES[sKeys[s]];
      for (var k = 0; k < sList.length; k++) {
        sList[k].occupiedBy = null;
      }
    }
    var aKeys = Object.keys(AIR_PADS);
    for (var a = 0; a < aKeys.length; a++) {
      var pads = AIR_PADS[aKeys[a]];
      for (var p = 0; p < pads.length; p++) {
        pads[p].occupiedBy = null;
      }
    }
  }

  function getParkingStats() {
    var total = 0;
    var free = 0;
    var zKeys = Object.keys(PARKING_ZONES);
    for (var i = 0; i < zKeys.length; i++) {
      var list = PARKING_ZONES[zKeys[i]];
      total += list.length;
      for (var j = 0; j < list.length; j++) {
        if (!list[j].occupiedBy) free++;
      }
    }
    return { free: free, total: total };
  }

  function getZoneForVehicle(vehicleType) {
    if (vehicleType === "truck" && Math.random() < 0.35) return "barracks";
    if (vehicleType === "fuel" && Math.random() < 0.3) return "airfield_ground";
    return VEHICLE_HOME_ZONE[vehicleType] || "logistics";
  }

  function getParkingSlots(zoneName) {
    return PARKING_ZONES[zoneName] || [];
  }

  function hasFreeParkingSlot(zoneName) {
    var list = PARKING_ZONES[zoneName] || [];
    for (var i = 0; i < list.length; i++) {
      if (!list[i].occupiedBy) return true;
    }
    return false;
  }

  function reserveParkingSlot(zoneName, unitId) {
    var list = PARKING_ZONES[zoneName];
    if (!list) return null;

    var free = [];
    for (var i = 0; i < list.length; i++) {
      if (!list[i].occupiedBy) free.push(list[i]);
    }
    if (free.length === 0) return null;

    var chosen = free[0];
    chosen.occupiedBy = unitId;
    return chosen;
  }

  function releaseParkingSlot(slot) {
    if (slot) slot.occupiedBy = null;
  }

  function getSquadSlots(zoneName) {
    return SQUAD_ZONES[zoneName] || [];
  }

  function hasFreeSquadSlot(zoneName) {
    var list = SQUAD_ZONES[zoneName] || [];
    for (var i = 0; i < list.length; i++) {
      if (!list[i].occupiedBy) return true;
    }
    return false;
  }

  function reserveSquadSlot(zoneName, unitId) {
    var list = SQUAD_ZONES[zoneName];
    if (!list) return null;
    for (var i = 0; i < list.length; i++) {
      if (!list[i].occupiedBy) {
        list[i].occupiedBy = unitId;
        return list[i];
      }
    }
    return null;
  }

  function releaseSquadSlot(slot) {
    if (slot) slot.occupiedBy = null;
  }

  function getAirPads(airType) {
    return AIR_PADS[airType] || [];
  }

  function hasFreeAirPad(airType) {
    var list = AIR_PADS[airType] || [];
    for (var i = 0; i < list.length; i++) {
      if (!list[i].occupiedBy) return true;
    }
    return false;
  }

  function reserveAirPad(airType, unitId) {
    var list = AIR_PADS[airType];
    if (!list) return null;

    for (var i = 0; i < list.length; i++) {
      if (!list[i].occupiedBy) {
        list[i].occupiedBy = unitId;
        return list[i];
      }
    }
    return null;
  }

  function releaseAirPad(pad) {
    if (pad) pad.occupiedBy = null;
  }

  function buildArrivalRoute(vehicleType, unitId, forcedZone) {
    var zone = forcedZone || getZoneForVehicle(vehicleType);
    var slot = reserveParkingSlot(zone, unitId);
    if (!slot) return null;

    var startNode = pickRandomOutsideNode(null);
    var nodePath = findNodePath(startNode, slot.entry);
    if (!nodePath) {
      releaseParkingSlot(slot);
      return null;
    }

    var waypoints = buildLaneWaypoints(nodePath, LANE_OFFSET);
    waypoints.push({ x: slot.approach.x, z: slot.approach.z });
    waypoints.push({ x: slot.x, z: slot.z });

    return {
      waypoints: waypoints,
      slot: slot,
      zone: zone,
      finalRotY: slot.rotY,
      startNode: startNode
    };
  }

  function buildDepartureRoute(slot) {
    if (!slot) return null;
    var exitNode = pickRandomOutsideNode(null);
    var nodePath = findNodePath(slot.entry, exitNode);
    if (!nodePath) return null;

    var roadPts = buildLaneWaypoints(nodePath, LANE_OFFSET);
    var turnOut = {
      x: slot.approach.x + (slot.approach.x - slot.x) * 0.25,
      z: slot.approach.z + (slot.approach.z - slot.z) * 0.25
    };
    var fullPts = [
      { x: slot.x, z: slot.z },
      turnOut,
      { x: slot.approach.x, z: slot.approach.z }
    ].concat(roadPts);

    return {
      waypoints: smoothCorners(fullPts, 2.2),
      exitNode: exitNode
    };
  }

  function buildTransitRoute(unitId) {
    var pairs = [
      ["OUT_SE", "OUT_WN"],
      ["OUT_WN", "OUT_SE"],
      ["OUT_SW", "OUT_ES"],
      ["OUT_ES", "OUT_SW"]
    ];
    var pair = pairs[Math.floor(Math.random() * pairs.length)];
    var nodePath = findNodePath(pair[0], pair[1]);
    if (!nodePath) return null;

    return {
      waypoints: buildLaneWaypoints(nodePath, LANE_OFFSET),
      startNode: pair[0],
      exitNode: pair[1],
      unitId: unitId
    };
  }

  function isExitClearAfterIntersection(inter, headingX, headingZ, vehicles, selfVehicle) {
    var checkDist = 11.5;
    var targetX = inter.x + headingX * checkDist;
    var targetZ = inter.z + headingZ * checkDist;

    for (var i = 0; i < vehicles.length; i++) {
      var other = vehicles[i];
      if (!other || other === selfVehicle || other.state === "parked" || other.fading) continue;
      var dx = other.mesh.position.x - targetX;
      var dz = other.mesh.position.z - targetZ;
      if (dx * dx + dz * dz < 52.0) {
        return false;
      }
    }
    return true;
  }

  // Lộ trình đội lính hành quân từ cổng vào đúng ô đứng trong khu
  function buildSquadArrivalRoute(targetZone, unitId) {
    var zone = SQUAD_ZONES[targetZone] ? targetZone : "barracks";
    var slot = reserveSquadSlot(zone, unitId);
    if (!slot) return null;

    var startNode = Math.random() < 0.5 ? "OUT_SE" : "OUT_SW";
    var nodePath = findNodePath(startNode, slot.entry);
    if (!nodePath) {
      releaseSquadSlot(slot);
      return null;
    }

    var walkPts = buildLaneWaypoints(nodePath, SIDEWALK_OFFSET);
    walkPts.push({ x: slot.approach.x, z: slot.approach.z });
    walkPts.push({ x: slot.x, z: slot.z });

    return {
      waypoints: smoothCorners(walkPts, 1.8),
      slot: slot,
      zone: zone,
      finalRotY: slot.rotY,
      startNode: startNode
    };
  }

  // Lộ trình đội lính rời ô đứng đi ra cổng khi có đội mới thay phiên
  function buildSquadDepartureRoute(slot) {
    if (!slot) return null;
    var exitNode = Math.random() < 0.5 ? "OUT_SE" : "OUT_SW";
    var nodePath = findNodePath(slot.entry, exitNode);
    if (!nodePath) return null;

    var walkPts = buildLaneWaypoints(nodePath, SIDEWALK_OFFSET);
    var fullPts = [
      { x: slot.x, z: slot.z },
      { x: slot.approach.x, z: slot.approach.z }
    ].concat(walkPts);

    return {
      waypoints: smoothCorners(fullPts, 1.8),
      exitNode: exitNode
    };
  }

  // =========================================================================
  // LỘ TRÌNH RIÊNG CHO ĐOÀN XE TÊN LỬA ĐẠN ĐẠO (ICBM)
  // =========================================================================
  function buildICBMConvoyRoute() {
    var arrivalRaw = [
      { x: -138, z: -16.25 },
      { x: -52,  z: -16.25 },
      { x: -18,  z: -16.25 },
      { x: -12.6, z: -16.25 },
      { x: -9.4, z: -21.0 },
      { x: -9.4, z: -30.0 },
      { x: -9.4, z: -36.0 },
      { x: 0.0,  z: -36.0 }
    ];
    var arrivalPts = smoothCorners(arrivalRaw, 4.4);

    var departureRaw = [
      { x: 0.0,   z: -36.0 },
      { x: 9.4,   z: -36.0 },
      { x: 9.4,   z: -30.0 },
      { x: 9.4,   z: -21.0 },
      { x: 12.2,  z: -16.25 },
      { x: 16.25, z: -16.25 },
      { x: 16.25, z: -10.5 },
      { x: 16.25, z: 18.0 },
      { x: 16.25, z: 52.0 },
      { x: 16.25, z: 140.0 }
    ];
    var departurePts = smoothCorners(departureRaw, 4.6);

    var combined = arrivalPts.concat(departurePts.slice(1));
    var stopIndex = arrivalPts.length - 1;

    var points = [];
    var accDist = 0;
    for (var i = 0; i < combined.length; i++) {
      if (i > 0) {
        var dx = combined[i].x - combined[i - 1].x;
        var dz = combined[i].z - combined[i - 1].z;
        accDist += Math.sqrt(dx * dx + dz * dz);
      }
      points.push({ x: combined[i].x, z: combined[i].z, dist: accDist });
    }

    var totalLength = accDist;
    var stopDist = points[stopIndex].dist;

    function sampleAt(d) {
      var clamped = Math.max(0, Math.min(totalLength, d));
      for (var k = 0; k < points.length - 1; k++) {
        var p0 = points[k];
        var p1 = points[k + 1];
        if (clamped <= p1.dist || k === points.length - 2) {
          var segLen = Math.max(0.0001, p1.dist - p0.dist);
          var t = Math.max(0, Math.min(1, (clamped - p0.dist) / segLen));
          var x = p0.x + (p1.x - p0.x) * t;
          var z = p0.z + (p1.z - p0.z) * t;
          var rotY = Math.atan2(p1.x - p0.x, p1.z - p0.z);
          return { x: x, z: z, rotY: rotY };
        }
      }
      var last = points[points.length - 1];
      return { x: last.x, z: last.z, rotY: 0 };
    }

    return {
      points: points,
      totalLength: totalLength,
      stopDist: stopDist,
      sampleAt: sampleAt
    };
  }

  return {
    NODES: NODES,
    INTERSECTIONS: INTERSECTIONS,
    LANE_OFFSET: LANE_OFFSET,
    resetAllSlots: resetAllSlots,
    getParkingStats: getParkingStats,
    getZoneForVehicle: getZoneForVehicle,
    getParkingSlots: getParkingSlots,
    hasFreeParkingSlot: hasFreeParkingSlot,
    reserveParkingSlot: reserveParkingSlot,
    releaseParkingSlot: releaseParkingSlot,
    getSquadSlots: getSquadSlots,
    hasFreeSquadSlot: hasFreeSquadSlot,
    reserveSquadSlot: reserveSquadSlot,
    releaseSquadSlot: releaseSquadSlot,
    getAirPads: getAirPads,
    hasFreeAirPad: hasFreeAirPad,
    reserveAirPad: reserveAirPad,
    releaseAirPad: releaseAirPad,
    findNodePath: findNodePath,
    buildArrivalRoute: buildArrivalRoute,
    buildDepartureRoute: buildDepartureRoute,
    buildTransitRoute: buildTransitRoute,
    isExitClearAfterIntersection: isExitClearAfterIntersection,
    buildSquadArrivalRoute: buildSquadArrivalRoute,
    buildSquadDepartureRoute: buildSquadDepartureRoute,
    buildICBMConvoyRoute: buildICBMConvoyRoute
  };
})();