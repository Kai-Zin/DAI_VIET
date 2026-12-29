// Hệ thống giao thông & thay phiên đơn vị liên tục (chỉ hình ảnh, không làm đổi quân số đã lưu):
// - Cứ 10-15 giây tự chọn ngẫu nhiên một khu và cho 1 đơn vị cùng binh chủng từ ngoài cổng vào
// - Khu đã đầy: đơn vị đỗ lâu nhất rời đi trước, ra khỏi cổng rồi đơn vị mới vào đúng ô đó
// - Mỗi khu luôn giữ ít nhất ~70% ô có đơn vị (không bao giờ trống trơn)
// - Luôn duy trì 3-5 xe đang chạy trên đường (tối đa 8 xe)
// - Đoàn ICBM thay phiên mỗi 2-3 phút; máy bay/trực thăng thay phiên chậm hơn (35-60 giây)
// - Đội lính thỉnh thoảng đi tập / hành quân trong khu rồi về đúng chỗ cũ
// - Đơn vị người chơi mới tuyển luôn được ưu tiên đi vào trước
window.TrafficSystem = (function () {
  var MAX_MOVING_VEHICLES = 8;
  var MIN_ACTIVE_VEHICLES = 3;
  var TARGET_ACTIVE_VEHICLES = 5;
  var MAX_AMBIENT_TRANSIT = 2;
  var STALL_REMOVE_SEC = 8.0;
  var GATE_EXIT_BOUND = 55.0;

  var TRANSIT_VEHICLE_TYPES = ["truck", "jeep", "tank", "apc", "spg", "mlrs", "fuel", "ambulance"];

  var ZONE_VEHICLE_POOL = {
    hq: ["jeep"],
    barracks: ["truck", "ambulance"],
    armor: ["tank", "apc"],
    artillery: ["spg", "mlrs"],
    logistics: ["truck", "fuel"],
    training: ["jeep", "truck"],
    airfield_ground: ["fuel"]
  };
  var ROTATION_ZONES = Object.keys(ZONE_VEHICLE_POOL);

  var VEHICLE_SPEEDS = {
    jeep: 6.2,
    ambulance: 6.0,
    truck: 5.0,
    fuel: 4.8,
    mlrs: 4.6,
    apc: 4.9,
    tank: 4.0,
    spg: 3.8
  };

  var vehicles = [];
  var aircrafts = [];
  var squads = [];
  var dustParticles = [];
  var gateBarriers = {};
  var intersectionLocks = {};
  var icbmConvoy = null;

  var pendingVehicleArrivals = [];
  var pendingAirArrivals = [];
  var pendingSquadArrivals = [];
  var pendingICBMArrivals = [];

  var ICBM_SPEED = 2.5;
  var ICBM_JEEP_OFFSET = 9.6;

  var nextUnitId = 1;
  var simTime = 0;

  var vehicleRotationTimer = 3.0;
  var activityCheckTimer = 2.5;
  var icbmRotationTimer = 140.0;
  var airRotationTimer = 38.0;
  var squadDrillTimer = 16.0;
  var squadRotationTimer = 42.0;

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function initIntersectionLocks() {
    intersectionLocks = {};
    if (!window.TrafficGraph || !window.TrafficGraph.INTERSECTIONS) return;
    var list = window.TrafficGraph.INTERSECTIONS;
    for (var i = 0; i < list.length; i++) {
      intersectionLocks[list[i].id] = { ownerId: null, queue: [] };
    }
  }

  function registerGateBarriers(barriersMap) {
    gateBarriers = barriersMap || {};
  }

  function reset() {
    var world = window.Engine3D ? window.Engine3D.getWorldGroup() : null;
    if (world) {
      for (var i = 0; i < vehicles.length; i++) world.remove(vehicles[i].mesh);
      for (var a = 0; a < aircrafts.length; a++) world.remove(aircrafts[a].mesh);
      for (var s = 0; s < squads.length; s++) world.remove(squads[s].mesh);
      for (var d = 0; d < dustParticles.length; d++) {
        world.remove(dustParticles[d].mesh);
        dustParticles[d].mesh.geometry.dispose();
        dustParticles[d].mat.dispose();
      }
      if (icbmConvoy) {
        for (var c = 0; c < icbmConvoy.units.length; c++) {
          world.remove(icbmConvoy.units[c].mesh);
        }
      }
    }

    vehicles = [];
    aircrafts = [];
    squads = [];
    dustParticles = [];
    icbmConvoy = null;
    pendingVehicleArrivals = [];
    pendingAirArrivals = [];
    pendingSquadArrivals = [];
    pendingICBMArrivals = [];

    gateBarriers = {};
    window.TrafficSystem.__barriers = {};
    simTime = 0;

    vehicleRotationTimer = 3.0;
    activityCheckTimer = 2.5;
    icbmRotationTimer = randRange(120, 180);
    airRotationTimer = randRange(35, 60);
    squadDrillTimer = randRange(14, 24);
    squadRotationTimer = randRange(35, 55);

    if (window.TrafficGraph && window.TrafficGraph.resetAllSlots) {
      window.TrafficGraph.resetAllSlots();
    }
    initIntersectionLocks();
  }

  function countMovingVehicles() {
    var c = 0;
    for (var i = 0; i < vehicles.length; i++) {
      if (vehicles[i].state !== "parked") c++;
    }
    return c;
  }

  function countAmbientTransit() {
    var c = 0;
    for (var i = 0; i < vehicles.length; i++) {
      if (vehicles[i].state === "transit") c++;
    }
    return c;
  }

  function countParkedInZone(zoneName) {
    var c = 0;
    for (var i = 0; i < vehicles.length; i++) {
      var v = vehicles[i];
      if (v.zone === zoneName && v.state === "parked" && !v.fading) c++;
    }
    return c;
  }

  function isZoneVacating(zoneName) {
    for (var i = 0; i < vehicles.length; i++) {
      var v = vehicles[i];
      if (v.zone === zoneName && v.state === "departing" && v.vacatingSlot) {
        return true;
      }
    }
    return false;
  }

  function getMinParkedForZone(zoneName) {
    if (!window.TrafficGraph || !window.TrafficGraph.getParkingSlots) return 1;
    var slots = window.TrafficGraph.getParkingSlots(zoneName);
    var total = slots ? slots.length : 0;
    if (total <= 1) return 0;
    return Math.min(total - 1, Math.ceil(total * 0.7));
  }

  function isSpawnPointClear(x, z) {
    for (var i = 0; i < vehicles.length; i++) {
      var other = vehicles[i];
      if (!other || other.fading || other.state === "parked") continue;
      var dx = other.mesh.position.x - x;
      var dz = other.mesh.position.z - z;
      if (dx * dx + dz * dz < 196.0) {
        return false;
      }
    }
    return true;
  }

  function lerpAngle(current, target, alpha) {
    var diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * Math.min(1, alpha);
  }

  function insertPriorityRequest(queue, req, matchSameKeyFn) {
    if (req.priority) {
      if (matchSameKeyFn) {
        for (var r = queue.length - 1; r >= 0; r--) {
          if (!queue[r].priority && matchSameKeyFn(queue[r])) {
            if (queue[r].evicted) req.evicted = true;
            queue.splice(r, 1);
            break;
          }
        }
      }
      var insertIdx = 0;
      while (insertIdx < queue.length && queue[insertIdx].priority) {
        insertIdx++;
      }
      queue.splice(insertIdx, 0, req);
    } else {
      queue.push(req);
    }
  }

  function placeParkedVehicle(type, zoneName) {
    if (!window.VehicleModels || !window.TrafficGraph) return false;
    var unitId = "veh_" + (nextUnitId++);
    var slot = window.TrafficGraph.reserveParkingSlot(zoneName, unitId);
    if (!slot) return false;

    var mesh = window.VehicleModels.createVehicle(type);
    mesh.position.set(slot.x, 0, slot.z);
    mesh.rotation.y = slot.rotY;
    window.Engine3D.getWorldGroup().add(mesh);

    vehicles.push({
      id: unitId,
      type: type,
      zone: zoneName,
      mesh: mesh,
      waypoints: null,
      wpIndex: 0,
      slot: slot,
      vacatingSlot: null,
      finalRotY: slot.rotY,
      state: "parked",
      parkedAt: simTime + vehicles.length * 0.01,
      maxSpeed: VEHICLE_SPEEDS[type] || 4.8,
      speed: 0,
      accel: 2.6,
      decel: 5.5,
      length: mesh.userData.length || 4.2,
      isTracked: Boolean(mesh.userData.isTracked),
      stallTimer: 0,
      dustTimer: 0,
      lockedInterId: null,
      fading: false,
      fadeAlpha: 1.0
    });
    return true;
  }

  function placeStandingSquad(zoneName) {
    if (!window.VehicleModels || !window.TrafficGraph) return false;
    var unitId = "sq_" + (nextUnitId++);
    var slot = window.TrafficGraph.reserveSquadSlot(zoneName, unitId);
    if (!slot) return false;

    var mesh = window.VehicleModels.createMarchingSquad(4, 2);
    mesh.position.set(slot.x, 0, slot.z);
    mesh.rotation.y = slot.rotY;
    window.Engine3D.getWorldGroup().add(mesh);

    squads.push({
      id: unitId,
      zone: zoneName,
      mesh: mesh,
      waypoints: null,
      wpIndex: 0,
      slot: slot,
      vacatingSlot: null,
      finalRotY: slot.rotY,
      state: "standing",
      parkedAt: simTime + squads.length * 0.01,
      speed: 2.3,
      phase: 0
    });
    return true;
  }

  function placeParkedAircraft(type) {
    if (!window.VehicleModels || !window.TrafficGraph) return false;
    var unitId = "air_" + (nextUnitId++);
    var pad = window.TrafficGraph.reserveAirPad(type, unitId);
    if (!pad) return false;

    var mesh = window.VehicleModels.createVehicle(type);
    mesh.position.set(pad.x, 0.05, pad.z);
    mesh.rotation.y = pad.rotY;
    window.Engine3D.getWorldGroup().add(mesh);

    aircrafts.push({
      id: unitId,
      type: type,
      mesh: mesh,
      pad: pad,
      vacatingPad: null,
      cruiseY: type === "helicopter" ? 16 : 22,
      speed: type === "helicopter" ? 11.0 : 16.0,
      phase: "parked",
      parkedAt: simTime + aircrafts.length * 0.01
    });
    return true;
  }

  function placeParkedICBM() {
    if (icbmConvoy) return false;
    if (!window.VehicleModels || !window.TrafficGraph || !window.TrafficGraph.buildICBMConvoyRoute) {
      return false;
    }
    var route = window.TrafficGraph.buildICBMConvoyRoute();
    var world = window.Engine3D ? window.Engine3D.getWorldGroup() : null;
    if (!route || !world) return false;

    var leadMesh = window.VehicleModels.createVehicle("jeep");
    var icbmMesh = window.VehicleModels.createVehicle("icbm");
    var rearMesh = window.VehicleModels.createVehicle("jeep");
    world.add(leadMesh);
    world.add(icbmMesh);
    world.add(rearMesh);

    icbmConvoy = {
      route: route,
      dist: route.stopDist,
      speed: 0,
      maxSpeed: ICBM_SPEED,
      phase: "holding",
      phaseTimer: 0,
      raiseDur: 5.5,
      lowerDur: 5.5,
      departRequested: false,
      units: [
        { role: "lead", mesh: leadMesh, offset: ICBM_JEEP_OFFSET, length: leadMesh.userData.length || 2.8 },
        { role: "icbm", mesh: icbmMesh, offset: 0, length: icbmMesh.userData.length || 11.6 },
        { role: "rear", mesh: rearMesh, offset: -ICBM_JEEP_OFFSET, length: rearMesh.userData.length || 2.8 }
      ]
    };

    var pivot = icbmMesh.userData ? icbmMesh.userData.launcherPivot : null;
    if (pivot) pivot.rotation.x = -Math.PI * 0.5;
    placeICBMConvoyUnits(1.0);
    return true;
  }

  function seedInitialUnits() {
    placeParkedVehicle("jeep", "hq");
    placeParkedVehicle("jeep", "hq");
    placeParkedVehicle("jeep", "hq");

    placeParkedVehicle("truck", "barracks");
    placeParkedVehicle("ambulance", "barracks");
    placeParkedVehicle("truck", "barracks");

    placeParkedVehicle("tank", "armor");
    placeParkedVehicle("tank", "armor");
    placeParkedVehicle("tank", "armor");
    placeParkedVehicle("apc", "armor");
    placeParkedVehicle("apc", "armor");
    placeParkedVehicle("apc", "armor");

    placeParkedVehicle("spg", "artillery");
    placeParkedVehicle("spg", "artillery");
    placeParkedVehicle("spg", "artillery");
    placeParkedVehicle("mlrs", "artillery");
    placeParkedVehicle("mlrs", "artillery");
    placeParkedVehicle("mlrs", "artillery");

    placeParkedVehicle("truck", "logistics");
    placeParkedVehicle("truck", "logistics");
    placeParkedVehicle("truck", "logistics");
    placeParkedVehicle("fuel", "logistics");
    placeParkedVehicle("fuel", "logistics");
    placeParkedVehicle("fuel", "logistics");

    placeParkedVehicle("jeep", "training");
    placeParkedVehicle("truck", "training");
    placeParkedVehicle("jeep", "training");

    placeParkedVehicle("fuel", "airfield_ground");
    placeParkedVehicle("fuel", "airfield_ground");

    placeStandingSquad("barracks");
    placeStandingSquad("barracks");
    placeStandingSquad("barracks");
    placeStandingSquad("hq");
    placeStandingSquad("hq");

    placeParkedAircraft("helicopter");
    placeParkedAircraft("helicopter");
    placeParkedAircraft("plane");
    placeParkedAircraft("plane");

    placeParkedICBM();

    spawnTransitVehicle("jeep", 36);
    spawnTransitVehicle("truck", 18);
    triggerRandomZoneVehicleRotation();
  }

  function findOldestParkedVehicle(zoneName) {
    var oldest = null;
    for (var i = 0; i < vehicles.length; i++) {
      var v = vehicles[i];
      if (v.zone === zoneName && v.state === "parked" && !v.fading && v.slot) {
        if (!oldest || v.parkedAt < oldest.parkedAt) {
          oldest = v;
        }
      }
    }
    return oldest;
  }

  function commandVehicleToDepart(v) {
    if (!v || v.state !== "parked" || !v.slot) return false;
    var dep = window.TrafficGraph.buildDepartureRoute(v.slot);
    if (!dep || !dep.waypoints || dep.waypoints.length < 2) {
      startFadeOut(v);
      return true;
    }
    v.vacatingSlot = v.slot;
    v.slot = null;
    v.waypoints = dep.waypoints;
    v.wpIndex = 1;
    v.state = "departing";
    v.stallTimer = 0;
    return true;
  }

  function spawnTransitVehicle(vehicleType, advanceDist) {
    if (countMovingVehicles() >= MAX_MOVING_VEHICLES) return false;
    if (!window.VehicleModels || !window.TrafficGraph) return false;

    var type = vehicleType || TRANSIT_VEHICLE_TYPES[Math.floor(Math.random() * TRANSIT_VEHICLE_TYPES.length)];
    var unitId = "veh_" + (nextUnitId++);
    var route = window.TrafficGraph.buildTransitRoute(unitId);
    if (!route || !route.waypoints || route.waypoints.length < 2) return false;

    var sp0 = route.waypoints[0];
    var sp1 = route.waypoints[1];
    var spawnX = sp0.x;
    var spawnZ = sp0.z;
    if (advanceDist && advanceDist > 0) {
      var adx = sp1.x - sp0.x;
      var adz = sp1.z - sp0.z;
      var alen = Math.sqrt(adx * adx + adz * adz) || 1;
      var move = Math.min(advanceDist, alen * 0.7);
      spawnX += (adx / alen) * move;
      spawnZ += (adz / alen) * move;
    }
    if (!isSpawnPointClear(spawnX, spawnZ)) return false;

    var mesh = window.VehicleModels.createVehicle(type);
    mesh.position.set(spawnX, 0, spawnZ);
    mesh.rotation.y = Math.atan2(sp1.x - spawnX, sp1.z - spawnZ);
    window.Engine3D.getWorldGroup().add(mesh);

    vehicles.push({
      id: unitId,
      type: type,
      zone: null,
      mesh: mesh,
      waypoints: route.waypoints,
      wpIndex: 1,
      slot: null,
      vacatingSlot: null,
      finalRotY: mesh.rotation.y,
      state: "transit",
      parkedAt: 0,
      maxSpeed: VEHICLE_SPEEDS[type] || 4.8,
      speed: 0,
      accel: 2.6,
      decel: 5.5,
      length: mesh.userData.length || 4.2,
      isTracked: Boolean(mesh.userData.isTracked),
      stallTimer: 0,
      dustTimer: 0,
      lockedInterId: null,
      fading: false,
      fadeAlpha: 1.0
    });
    return true;
  }

  function trySpawnVehicleToFreeSlot(type, zone, options) {
    if (countMovingVehicles() >= MAX_MOVING_VEHICLES) return false;
    if (!window.VehicleModels || !window.TrafficGraph) return false;
    if (!window.TrafficGraph.hasFreeParkingSlot(zone)) return false;

    var opts = options || {};
    var unitId = "veh_" + (nextUnitId++);
    var route = window.TrafficGraph.buildArrivalRoute(type, unitId, zone);
    if (!route || !route.waypoints || route.waypoints.length < 2) return false;

    var sp0 = route.waypoints[0];
    var sp1 = route.waypoints[1];
    var spawnX = sp0.x;
    var spawnZ = sp0.z;

    if (opts.advanceDist && opts.advanceDist > 0) {
      var adx = sp1.x - sp0.x;
      var adz = sp1.z - sp0.z;
      var alen = Math.sqrt(adx * adx + adz * adz) || 1;
      var move = Math.min(opts.advanceDist, alen * 0.7);
      spawnX += (adx / alen) * move;
      spawnZ += (adz / alen) * move;
    }

    if (!isSpawnPointClear(spawnX, spawnZ)) {
      window.TrafficGraph.releaseParkingSlot(route.slot);
      return false;
    }

    var mesh = window.VehicleModels.createVehicle(type);
    mesh.position.set(spawnX, 0, spawnZ);
    mesh.rotation.y = Math.atan2(sp1.x - spawnX, sp1.z - spawnZ);
    window.Engine3D.getWorldGroup().add(mesh);

    vehicles.push({
      id: unitId,
      type: type,
      zone: zone,
      mesh: mesh,
      waypoints: route.waypoints,
      wpIndex: 1,
      slot: route.slot,
      vacatingSlot: null,
      finalRotY: typeof route.finalRotY === "number" ? route.finalRotY : mesh.rotation.y,
      state: "arriving",
      parkedAt: 0,
      maxSpeed: VEHICLE_SPEEDS[type] || 4.8,
      speed: 0,
      accel: 2.6,
      decel: 5.5,
      length: mesh.userData.length || 4.2,
      isTracked: Boolean(mesh.userData.isTracked),
      stallTimer: 0,
      dustTimer: 0,
      lockedInterId: null,
      fading: false,
      fadeAlpha: 1.0
    });
    return true;
  }

  function spawnVehicle(vehicleType, forcedZone, options) {
    var opts = options || {};
    if (opts.forceTransit) {
      return spawnTransitVehicle(vehicleType, opts.advanceDist || 0);
    }
    if (!window.TrafficGraph) return false;

    var type = vehicleType || "truck";
    var zone = forcedZone || window.TrafficGraph.getZoneForVehicle(type);
    var isPriority = opts.priority !== false;

    var speedLimit = isPriority ? MAX_MOVING_VEHICLES : TARGET_ACTIVE_VEHICLES;
    if (window.TrafficGraph.hasFreeParkingSlot(zone) && countMovingVehicles() < speedLimit) {
      if (trySpawnVehicleToFreeSlot(type, zone, opts)) {
        return true;
      }
    }

    var req = {
      type: type,
      zone: zone,
      options: opts,
      priority: isPriority,
      evicted: false
    };

    if (!window.TrafficGraph.hasFreeParkingSlot(zone) &&
        !isZoneVacating(zone) &&
        countParkedInZone(zone) > getMinParkedForZone(zone) &&
        countMovingVehicles() < MAX_MOVING_VEHICLES) {
      var oldest = findOldestParkedVehicle(zone);
      if (oldest && commandVehicleToDepart(oldest)) {
        req.evicted = true;
      }
    }

    insertPriorityRequest(pendingVehicleArrivals, req, function (item) {
      return item.zone === zone;
    });
    return true;
  }

  function triggerRandomZoneVehicleRotation() {
    if (!window.TrafficGraph) return false;
    if (countMovingVehicles() >= MAX_MOVING_VEHICLES) return false;

    var candidates = [];
    for (var i = 0; i < ROTATION_ZONES.length; i++) {
      var z = ROTATION_ZONES[i];
      if (isZoneVacating(z)) continue;
      var hasPending = false;
      for (var p = 0; p < pendingVehicleArrivals.length; p++) {
        if (pendingVehicleArrivals[p].zone === z) {
          hasPending = true;
          break;
        }
      }
      if (hasPending) continue;
      if (countParkedInZone(z) > getMinParkedForZone(z) || window.TrafficGraph.hasFreeParkingSlot(z)) {
        candidates.push(z);
      }
    }

    if (candidates.length === 0) return false;
    var chosenZone = candidates[Math.floor(Math.random() * candidates.length)];
    var pool = ZONE_VEHICLE_POOL[chosenZone] || ["truck"];
    var chosenType = pool[Math.floor(Math.random() * pool.length)];

    return spawnVehicle(chosenType, chosenZone, { priority: false });
  }

  function processPendingVehicles() {
    if (pendingVehicleArrivals.length === 0) return;

    for (var i = 0; i < pendingVehicleArrivals.length; i++) {
      var req = pendingVehicleArrivals[i];
      var movingNow = countMovingVehicles();
      var cap = req.priority ? MAX_MOVING_VEHICLES : TARGET_ACTIVE_VEHICLES;

      if (window.TrafficGraph.hasFreeParkingSlot(req.zone)) {
        if (movingNow < MAX_MOVING_VEHICLES && (req.priority || movingNow < cap || req.evicted)) {
          if (trySpawnVehicleToFreeSlot(req.type, req.zone, req.options)) {
            pendingVehicleArrivals.splice(i, 1);
            i--;
            continue;
          }
        }
      } else if (!req.evicted && !isZoneVacating(req.zone)) {
        if (countParkedInZone(req.zone) > getMinParkedForZone(req.zone) && movingNow < MAX_MOVING_VEHICLES) {
          var oldest = findOldestParkedVehicle(req.zone);
          if (oldest && commandVehicleToDepart(oldest)) {
            req.evicted = true;
          }
        }
      }
    }
  }

  function releaseIntersectionLocks(v) {
    var ids = Object.keys(intersectionLocks);
    for (var i = 0; i < ids.length; i++) {
      var lock = intersectionLocks[ids[i]];
      if (lock.ownerId === v.id) lock.ownerId = null;
      var qIdx = lock.queue.indexOf(v.id);
      if (qIdx !== -1) lock.queue.splice(qIdx, 1);
    }
    v.lockedInterId = null;
  }

  function startFadeOut(v) {
    if (v.fading || v.state === "parked") return;
    v.fading = true;
    v.fadeAlpha = 1.0;
    releaseIntersectionLocks(v);
    if (v.slot) {
      window.TrafficGraph.releaseParkingSlot(v.slot);
      v.slot = null;
    }
    if (v.vacatingSlot) {
      window.TrafficGraph.releaseParkingSlot(v.vacatingSlot);
      v.vacatingSlot = null;
    }
    v.mesh.traverse(function (child) {
      if (child.isMesh && child.material) {
        child.material = child.material.clone();
        child.material.transparent = true;
      }
    });
  }

  function removeVehicleAt(index) {
    var v = vehicles[index];
    releaseIntersectionLocks(v);
    if (v.slot) {
      window.TrafficGraph.releaseParkingSlot(v.slot);
      v.slot = null;
    }
    if (v.vacatingSlot) {
      window.TrafficGraph.releaseParkingSlot(v.vacatingSlot);
      v.vacatingSlot = null;
    }
    var world = window.Engine3D ? window.Engine3D.getWorldGroup() : null;
    if (world) world.remove(v.mesh);
    if (window.Engine3D && window.Engine3D.disposeObject3D) {
      window.Engine3D.disposeObject3D(v.mesh);
    }
    vehicles.splice(index, 1);
  }

  function getAheadSpeedFactor(v, dirX, dirZ) {
    var px = v.mesh.position.x;
    var pz = v.mesh.position.z;
    var rightX = -dirZ;
    var rightZ = dirX;
    var minFactor = 1.0;

    var vWidth = v.type === "tank" || v.type === "spg" || v.type === "apc" ? 2.4 : 1.9;

    for (var i = 0; i < vehicles.length; i++) {
      var other = vehicles[i];
      if (!other || other === v || other.fading) continue;

      var ox = other.mesh.position.x - px;
      var oz = other.mesh.position.z - pz;
      var distSq = ox * ox + oz * oz;
      if (distSq > 225.0) continue;

      var forward = ox * dirX + oz * dirZ;
      if (forward <= 0.1) continue;

      var oWidth = other.type === "tank" || other.type === "spg" || other.type === "apc" ? 2.4 : 1.9;
      var lateral = Math.abs(ox * rightX + oz * rightZ);
      var safeLat = (vWidth + oWidth) * 0.5 + 0.55;
      var stopGap = (v.length + other.length) * 0.5 + (other.state === "parked" ? 1.4 : 2.6);
      var slowGap = stopGap + 5.0;

      if (lateral < safeLat) {
        if (forward < stopGap) return 0;
        if (forward < slowGap) {
          var f = (forward - stopGap) / (slowGap - stopGap);
          if (f < minFactor) minFactor = f;
        }
      }
    }

    if (icbmConvoy && (icbmConvoy.phase === "driving_in" || icbmConvoy.phase === "driving_out")) {
      for (var k = 0; k < icbmConvoy.units.length; k++) {
        var cu = icbmConvoy.units[k];
        var cx = cu.mesh.position.x - px;
        var cz = cu.mesh.position.z - pz;
        if (cx * cx + cz * cz > 324.0) continue;

        var cForward = cx * dirX + cz * dirZ;
        if (cForward <= 0.1) continue;

        var cLateral = Math.abs(cx * rightX + cz * rightZ);
        var cStopGap = (v.length + cu.length) * 0.5 + 3.0;
        var cSlowGap = cStopGap + 5.5;

        if (cLateral < 2.65) {
          if (cForward < cStopGap) return 0;
          if (cForward < cSlowGap) {
            var cf = (cForward - cStopGap) / (cSlowGap - cStopGap);
            if (cf < minFactor) minFactor = cf;
          }
        }
      }
    }
    return minFactor;
  }

  function isIntersectionReservedByICBM(inter) {
    if (!icbmConvoy) return false;
    if (icbmConvoy.phase !== "driving_in" && icbmConvoy.phase !== "driving_out") return false;

    for (var i = 0; i < icbmConvoy.units.length; i++) {
      var pos = icbmConvoy.units[i].mesh.position;
      var dx = pos.x - inter.x;
      var dz = pos.z - inter.z;
      if (dx * dx + dz * dz < 289.0) return true;
    }

    var lookAhead = icbmConvoy.route.sampleAt(icbmConvoy.dist + ICBM_JEEP_OFFSET + 12.0);
    var ldx = lookAhead.x - inter.x;
    var ldz = lookAhead.z - inter.z;
    return (ldx * ldx + ldz * ldz < 225.0);
  }

  function checkIntersectionYield(v, dirX, dirZ) {
    if (!window.TrafficGraph || !window.TrafficGraph.INTERSECTIONS) return false;
    var inters = window.TrafficGraph.INTERSECTIONS;
    var px = v.mesh.position.x;
    var pz = v.mesh.position.z;

    for (var i = 0; i < inters.length; i++) {
      var inter = inters[i];
      var lock = intersectionLocks[inter.id];
      if (!lock) continue;

      var toX = inter.x - px;
      var toZ = inter.z - pz;
      var dist = Math.sqrt(toX * toX + toZ * toZ);

      if (lock.ownerId === v.id) {
        var dot = (toX * dirX + toZ * dirZ) / (dist || 1);
        if (dist > 7.4 && dot < 0) {
          lock.ownerId = null;
          v.lockedInterId = null;
        }
        continue;
      }

      if (dist < 12.8 && dist > 5.4) {
        var approachingDot = (toX * dirX + toZ * dirZ) / (dist || 1);
        if (approachingDot > 0.65) {
          if (lock.queue.indexOf(v.id) === -1) {
            lock.queue.push(v.id);
          }

          var isFirst = lock.queue[0] === v.id;
          var icbmBusy = isIntersectionReservedByICBM(inter);
          var exitClear = window.TrafficGraph.isExitClearAfterIntersection(inter, dirX, dirZ, vehicles, v);

          if (!lock.ownerId && !icbmBusy && isFirst && exitClear) {
            lock.ownerId = v.id;
            lock.queue.shift();
            v.lockedInterId = inter.id;
            return false;
          }

          if (dist <= 10.6) return true;
        }
      } else if (dist >= 13.8) {
        var qIdx = lock.queue.indexOf(v.id);
        if (qIdx !== -1) lock.queue.splice(qIdx, 1);
      }
    }

    return false;
  }

  function triggerNearbyBarriers(x, z) {
    if (!window.TrafficGraph || !window.TrafficGraph.NODES) return;
    var nodes = window.TrafficGraph.NODES;
    var gateKeys = ["GATE_SE", "GATE_SW", "GATE_ES", "GATE_WN"];

    for (var i = 0; i < gateKeys.length; i++) {
      var g = nodes[gateKeys[i]];
      if (!g) continue;
      var dx = x - g.x;
      var dz = z - g.z;
      if (dx * dx + dz * dz < 156.0) {
        var bar = gateBarriers[g.gateId];
        if (bar) bar.openTimer = Math.max(bar.openTimer, 1.8);
      }
    }
  }

  function updateBarriers(dt) {
    var keys = Object.keys(gateBarriers);
    for (var i = 0; i < keys.length; i++) {
      var bar = gateBarriers[keys[i]];
      if (!bar || !bar.pivot) continue;
      if (bar.openTimer > 0) bar.openTimer = Math.max(0, bar.openTimer - dt);
      var targetAngle = bar.openTimer > 0 ? Math.PI * 0.44 : 0;
      bar.angle += (targetAngle - bar.angle) * Math.min(1, dt * 5.0);
      bar.pivot.rotation.z = bar.angle;
    }
  }

  function spawnTrackDust(x, z, rotY) {
    if (dustParticles.length > 45) return;
    var backX = x - Math.sin(rotY) * 1.9 + (Math.random() - 0.5) * 0.9;
    var backZ = z - Math.cos(rotY) * 1.9 + (Math.random() - 0.5) * 0.9;

    var geo = new THREE.DodecahedronGeometry(0.32, 0);
    var mat = new THREE.MeshBasicMaterial({
      color: 0xb7aa8d,
      transparent: true,
      opacity: 0.48
    });
    var m = new THREE.Mesh(geo, mat);
    m.position.set(backX, 0.28, backZ);
    window.Engine3D.getWorldGroup().add(m);

    dustParticles.push({
      mesh: m,
      mat: mat,
      vy: 0.55 + Math.random() * 0.35,
      age: 0,
      life: 0.9 + Math.random() * 0.4
    });
  }

  function updateDust(dt) {
    var world = window.Engine3D ? window.Engine3D.getWorldGroup() : null;
    for (var i = dustParticles.length - 1; i >= 0; i--) {
      var p = dustParticles[i];
      p.age += dt;
      var t = p.age / p.life;
      if (t >= 1) {
        if (world) world.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mat.dispose();
        dustParticles.splice(i, 1);
      } else {
        p.mesh.position.y += p.vy * dt;
        var s = 1 + t * 1.6;
        p.mesh.scale.set(s, s, s);
        p.mat.opacity = (1 - t) * 0.48;
      }
    }
  }

  function updateVehicles(dt) {
    for (var i = vehicles.length - 1; i >= 0; i--) {
      var v = vehicles[i];

      if (v.fading) {
        v.fadeAlpha -= dt * 0.85;
        if (v.fadeAlpha <= 0) {
          removeVehicleAt(i);
          continue;
        }
        v.mesh.traverse(function (child) {
          if (child.isMesh && child.material) {
            child.material.opacity = Math.max(0, v.fadeAlpha);
          }
        });
        continue;
      }

      if (v.state === "parked") {
        v.speed = 0;
        v.stallTimer = 0;
        v.mesh.rotation.y = lerpAngle(v.mesh.rotation.y, v.finalRotY, dt * 4.0);
        continue;
      }

      if (v.state === "departing" && v.vacatingSlot) {
        if (Math.abs(v.mesh.position.x) >= GATE_EXIT_BOUND ||
            Math.abs(v.mesh.position.z) >= GATE_EXIT_BOUND) {
          window.TrafficGraph.releaseParkingSlot(v.vacatingSlot);
          v.vacatingSlot = null;
        }
      }

      if (!v.waypoints || v.wpIndex >= v.waypoints.length) {
        if (v.state === "arriving") {
          v.state = "parked";
          v.speed = 0;
          v.stallTimer = 0;
          v.parkedAt = simTime;
        } else {
          removeVehicleAt(i);
        }
        continue;
      }

      var target = v.waypoints[v.wpIndex];
      var dx = target.x - v.mesh.position.x;
      var dz = target.z - v.mesh.position.z;
      var dist = Math.sqrt(dx * dx + dz * dz);

      if (dist < 0.75) {
        v.wpIndex++;
        continue;
      }

      var dirX = dx / dist;
      var dirZ = dz / dist;

      triggerNearbyBarriers(v.mesh.position.x, v.mesh.position.z);

      var aheadFactor = getAheadSpeedFactor(v, dirX, dirZ);
      var mustYieldInter = checkIntersectionYield(v, dirX, dirZ);
      var targetSpeed = mustYieldInter ? 0 : (v.maxSpeed * aheadFactor);

      if (v.state === "arriving" && v.wpIndex >= v.waypoints.length - 2) {
        targetSpeed = Math.min(targetSpeed, 2.4);
      }

      if (v.speed < targetSpeed) {
        v.speed = Math.min(targetSpeed, v.speed + v.accel * dt);
      } else {
        v.speed = Math.max(targetSpeed, v.speed - v.decel * dt);
      }

      if (v.speed < 0.25) {
        v.stallTimer += dt;
        if (v.stallTimer >= STALL_REMOVE_SEC) {
          startFadeOut(v);
          continue;
        }
      } else {
        v.stallTimer = 0;
      }

      if (v.speed > 0.02) {
        var step = Math.min(dist, v.speed * dt);
        v.mesh.position.x += dirX * step;
        v.mesh.position.z += dirZ * step;
        var desiredRot = Math.atan2(dirX, dirZ);
        v.mesh.rotation.y = lerpAngle(v.mesh.rotation.y, desiredRot, dt * 6.5);

        if (v.isTracked) {
          v.dustTimer -= dt;
          if (v.dustTimer <= 0) {
            spawnTrackDust(v.mesh.position.x, v.mesh.position.z, v.mesh.rotation.y);
            v.dustTimer = 0.24;
          }
        }
      }
    }
  }

  function isAirTypeVacating(type) {
    for (var i = 0; i < aircrafts.length; i++) {
      var a = aircrafts[i];
      if (a.type === type && a.vacatingPad) return true;
    }
    return false;
  }

  function findOldestParkedAircraft(type) {
    var oldest = null;
    for (var i = 0; i < aircrafts.length; i++) {
      var a = aircrafts[i];
      if (a.type === type && a.phase === "parked" && a.pad) {
        if (!oldest || a.parkedAt < oldest.parkedAt) {
          oldest = a;
        }
      }
    }
    return oldest;
  }

  function commandAircraftToTakeoff(a) {
    if (!a || a.phase !== "parked" || !a.pad) return false;
    a.vacatingPad = a.pad;
    a.pad = null;
    a.phase = "takeoff";
    return true;
  }

  function trySpawnAircraftToFreePad(type) {
    if (!window.VehicleModels || !window.TrafficGraph) return false;
    var unitId = "air_" + (nextUnitId++);
    var pad = window.TrafficGraph.reserveAirPad(type, unitId);
    if (!pad) return false;

    var mesh = window.VehicleModels.createVehicle(type);
    var startX = -135;
    var startZ = pad.z + (Math.random() - 0.5) * 24;
    var cruiseY = type === "helicopter" ? 16 : 22;

    mesh.position.set(startX, cruiseY, startZ);
    mesh.rotation.y = Math.atan2(pad.x - startX, pad.z - startZ);
    window.Engine3D.getWorldGroup().add(mesh);

    aircrafts.push({
      id: unitId,
      type: type,
      mesh: mesh,
      pad: pad,
      vacatingPad: null,
      cruiseY: cruiseY,
      speed: type === "helicopter" ? 11.0 : 16.0,
      phase: "approach",
      parkedAt: 0
    });
    return true;
  }

  function spawnAircraft(forcedType, options) {
    if (!window.TrafficGraph) return false;
    var opts = options || {};
    var type = forcedType || "helicopter";
    var isPriority = opts.priority !== false;

    if (window.TrafficGraph.hasFreeAirPad(type)) {
      return trySpawnAircraftToFreePad(type);
    }

    var req = { type: type, priority: isPriority, evicted: false };
    if (!isAirTypeVacating(type)) {
      var oldest = findOldestParkedAircraft(type);
      if (oldest && commandAircraftToTakeoff(oldest)) {
        req.evicted = true;
      }
    }
    insertPriorityRequest(pendingAirArrivals, req, function (item) {
      return item.type === type;
    });
    return true;
  }

  function processPendingAircraft() {
    if (pendingAirArrivals.length === 0) return;
    for (var i = 0; i < pendingAirArrivals.length; i++) {
      var req = pendingAirArrivals[i];
      if (window.TrafficGraph.hasFreeAirPad(req.type)) {
        if (trySpawnAircraftToFreePad(req.type)) {
          pendingAirArrivals.splice(i, 1);
          i--;
        }
      } else if (!req.evicted && !isAirTypeVacating(req.type)) {
        var oldest = findOldestParkedAircraft(req.type);
        if (oldest && commandAircraftToTakeoff(oldest)) {
          req.evicted = true;
        }
      }
    }
  }

  function updateAircraft(dt) {
    var world = window.Engine3D ? window.Engine3D.getWorldGroup() : null;

    for (var i = aircrafts.length - 1; i >= 0; i--) {
      var a = aircrafts[i];
      var ud = a.mesh.userData;
      var spin = a.phase === "parked" ? 2.8 : 18.0;

      if (ud.mainRotor) ud.mainRotor.rotation.y += dt * spin;
      if (ud.tailRotor) ud.tailRotor.rotation.x += dt * spin * 1.4;
      if (ud.props) {
        for (var p = 0; p < ud.props.length; p++) {
          ud.props[p].rotation.z += dt * spin * 1.3;
        }
      }

      if (a.phase === "approach") {
        var dx = a.pad.x - a.mesh.position.x;
        var dz = a.pad.z - a.mesh.position.z;
        var dist = Math.sqrt(dx * dx + dz * dz);
        if (dist < 1.5) {
          a.phase = "land";
        } else {
          var step = Math.min(dist, a.speed * dt);
          a.mesh.position.x += (dx / dist) * step;
          a.mesh.position.z += (dz / dist) * step;
          a.mesh.rotation.y = lerpAngle(a.mesh.rotation.y, Math.atan2(dx, dz), dt * 4);
          var targetY = dist < 24 ? Math.max(2.2, (dist / 24) * a.cruiseY) : a.cruiseY;
          a.mesh.position.y += (targetY - a.mesh.position.y) * Math.min(1, dt * 2.5);
        }
      } else if (a.phase === "land") {
        a.mesh.position.y = Math.max(0.05, a.mesh.position.y - dt * 3.8);
        a.mesh.rotation.y = lerpAngle(a.mesh.rotation.y, a.pad.rotY, dt * 3.5);
        if (a.mesh.position.y <= 0.06) {
          a.mesh.position.y = 0.05;
          a.phase = "parked";
          a.parkedAt = simTime;
        }
      } else if (a.phase === "parked") {
        continue;
      } else if (a.phase === "takeoff") {
        a.mesh.position.y += dt * 4.2;
        if (a.mesh.position.y >= a.cruiseY * 0.72) {
          a.phase = "depart";
        }
      } else if (a.phase === "depart") {
        if (a.vacatingPad && (Math.abs(a.mesh.position.x) >= GATE_EXIT_BOUND || Math.abs(a.mesh.position.z) >= GATE_EXIT_BOUND)) {
          window.TrafficGraph.releaseAirPad(a.vacatingPad);
          a.vacatingPad = null;
        }

        var outX = 145;
        var outZ = -45;
        var odx = outX - a.mesh.position.x;
        var odz = outZ - a.mesh.position.z;
        var odist = Math.sqrt(odx * odx + odz * odz);
        if (odist < 4) {
          if (a.vacatingPad) {
            window.TrafficGraph.releaseAirPad(a.vacatingPad);
            a.vacatingPad = null;
          }
          if (world) world.remove(a.mesh);
          if (window.Engine3D && window.Engine3D.disposeObject3D) {
            window.Engine3D.disposeObject3D(a.mesh);
          }
          aircrafts.splice(i, 1);
        } else {
          a.mesh.position.x += (odx / odist) * a.speed * dt;
          a.mesh.position.z += (odz / odist) * a.speed * dt;
          a.mesh.position.y += (a.cruiseY - a.mesh.position.y) * Math.min(1, dt * 2.0);
          a.mesh.rotation.y = lerpAngle(a.mesh.rotation.y, Math.atan2(odx, odz), dt * 3.5);
        }
      }
    }
  }

  function isSquadZoneVacating(zoneName) {
    for (var i = 0; i < squads.length; i++) {
      var s = squads[i];
      if (s.zone === zoneName && s.vacatingSlot) return true;
    }
    return false;
  }

  function findOldestStandingSquad(zoneName) {
    var oldest = null;
    for (var i = 0; i < squads.length; i++) {
      var s = squads[i];
      if (s.zone === zoneName && s.state === "standing" && s.slot) {
        if (!oldest || s.parkedAt < oldest.parkedAt) {
          oldest = s;
        }
      }
    }
    if (oldest) return oldest;
    for (var j = 0; j < squads.length; j++) {
      var s2 = squads[j];
      if (s2.zone === zoneName && s2.state === "drilling" && s2.slot) {
        if (!oldest || s2.parkedAt < oldest.parkedAt) {
          oldest = s2;
        }
      }
    }
    return oldest;
  }

  function commandSquadToDepart(s) {
    if (!s || (s.state !== "standing" && s.state !== "drilling") || !s.slot) return false;
    var dep = window.TrafficGraph.buildSquadDepartureRoute(s.slot);
    if (!dep || !dep.waypoints || dep.waypoints.length < 2) return false;
    s.vacatingSlot = s.slot;
    s.slot = null;
    s.waypoints = dep.waypoints;
    s.wpIndex = 1;
    s.state = "departing";
    return true;
  }

  function triggerSquadLocalDrill() {
    var candidates = [];
    for (var i = 0; i < squads.length; i++) {
      var s = squads[i];
      if (s.state === "standing" && s.slot) {
        var alreadyDrilling = false;
        for (var j = 0; j < squads.length; j++) {
          if (squads[j].zone === s.zone && squads[j].state === "drilling") {
            alreadyDrilling = true;
            break;
          }
        }
        if (!alreadyDrilling) candidates.push(s);
      }
    }
    if (candidates.length === 0) return false;

    var chosen = candidates[Math.floor(Math.random() * candidates.length)];
    var loopPts;
    if (chosen.zone === "hq") {
      loopPts = [
        { x: 3.8, z: 5.8 },
        { x: -4.6, z: 5.8 },
        { x: -4.6, z: 0.4 },
        { x: 3.8, z: 0.4 },
        { x: chosen.slot.x, z: chosen.slot.z }
      ];
    } else {
      loopPts = [
        { x: -32.2, z: -34.0 },
        { x: -35.8, z: -37.2 },
        { x: -39.4, z: -34.2 },
        { x: chosen.slot.x, z: chosen.slot.z }
      ];
    }

    chosen.waypoints = loopPts;
    chosen.wpIndex = 0;
    chosen.state = "drilling";
    return true;
  }

  function trySpawnSquadToFreeSlot(zoneName) {
    if (!window.VehicleModels || !window.TrafficGraph) return false;
    var unitId = "sq_" + (nextUnitId++);
    var route = window.TrafficGraph.buildSquadArrivalRoute(zoneName, unitId);
    if (!route || !route.waypoints || route.waypoints.length < 2) return false;

    var mesh = window.VehicleModels.createMarchingSquad(4, 2);
    var p0 = route.waypoints[0];
    var p1 = route.waypoints[1];
    var dx = p1.x - p0.x;
    var dz = p1.z - p0.z;
    var len = Math.sqrt(dx * dx + dz * dz) || 1;
    var advance = Math.min(55, len * 0.65);

    mesh.position.set(p0.x + (dx / len) * advance, 0, p0.z + (dz / len) * advance);
    mesh.rotation.y = Math.atan2(dx, dz);
    window.Engine3D.getWorldGroup().add(mesh);

    squads.push({
      id: unitId,
      zone: route.zone,
      mesh: mesh,
      waypoints: route.waypoints,
      wpIndex: 1,
      slot: route.slot,
      vacatingSlot: null,
      finalRotY: route.finalRotY,
      state: "arriving",
      parkedAt: 0,
      speed: 2.3,
      phase: 0
    });
    return true;
  }

  function spawnSquad(targetZone, options) {
    if (!window.TrafficGraph) return false;
    var opts = options || {};
    var zone = targetZone === "hq" ? "hq" : "barracks";
    var isPriority = opts.priority !== false;

    if (window.TrafficGraph.hasFreeSquadSlot(zone)) {
      return trySpawnSquadToFreeSlot(zone);
    }

    var req = { zone: zone, priority: isPriority, evicted: false };
    if (!isSquadZoneVacating(zone)) {
      var oldest = findOldestStandingSquad(zone);
      if (oldest && commandSquadToDepart(oldest)) {
        req.evicted = true;
      }
    }
    insertPriorityRequest(pendingSquadArrivals, req, function (item) {
      return item.zone === zone;
    });
    return true;
  }

  function processPendingSquads() {
    if (pendingSquadArrivals.length === 0) return;
    for (var i = 0; i < pendingSquadArrivals.length; i++) {
      var req = pendingSquadArrivals[i];
      if (window.TrafficGraph.hasFreeSquadSlot(req.zone)) {
        if (trySpawnSquadToFreeSlot(req.zone)) {
          pendingSquadArrivals.splice(i, 1);
          i--;
        }
      } else if (!req.evicted && !isSquadZoneVacating(req.zone)) {
        var oldest = findOldestStandingSquad(req.zone);
        if (oldest && commandSquadToDepart(oldest)) {
          req.evicted = true;
        }
      }
    }
  }

  function updateSquads(dt) {
    var world = window.Engine3D ? window.Engine3D.getWorldGroup() : null;
    for (var i = squads.length - 1; i >= 0; i--) {
      var s = squads[i];

      if (s.state === "standing") {
        s.mesh.rotation.y = lerpAngle(s.mesh.rotation.y, s.finalRotY, dt * 4.0);
        var standingSoldiers = s.mesh.userData.soldiers || [];
        for (var st = 0; st < standingSoldiers.length; st++) {
          var sud = standingSoldiers[st].userData;
          if (sud.leftLeg) sud.leftLeg.rotation.x = 0;
          if (sud.rightLeg) sud.rightLeg.rotation.x = 0;
          if (sud.leftArm) sud.leftArm.rotation.x = 0;
          if (sud.rightArm) sud.rightArm.rotation.x = 0;
        }
        continue;
      }

      if (s.state === "departing" && s.vacatingSlot) {
        if (Math.abs(s.mesh.position.x) >= GATE_EXIT_BOUND ||
            Math.abs(s.mesh.position.z) >= GATE_EXIT_BOUND) {
          window.TrafficGraph.releaseSquadSlot(s.vacatingSlot);
          s.vacatingSlot = null;
        }
      }

      if (!s.waypoints || s.wpIndex >= s.waypoints.length) {
        if (s.state === "arriving") {
          s.state = "standing";
          s.parkedAt = simTime;
        } else if (s.state === "drilling") {
          s.state = "standing";
          s.waypoints = null;
        } else {
          if (s.vacatingSlot) {
            window.TrafficGraph.releaseSquadSlot(s.vacatingSlot);
            s.vacatingSlot = null;
          }
          if (world) world.remove(s.mesh);
          if (window.Engine3D && window.Engine3D.disposeObject3D) {
            window.Engine3D.disposeObject3D(s.mesh);
          }
          squads.splice(i, 1);
        }
        continue;
      }

      var target = s.waypoints[s.wpIndex];
      var dx = target.x - s.mesh.position.x;
      var dz = target.z - s.mesh.position.z;
      var dist = Math.sqrt(dx * dx + dz * dz);

      if (dist < 0.6) {
        s.wpIndex++;
        continue;
      }

      var step = Math.min(dist, s.speed * dt);
      s.mesh.position.x += (dx / dist) * step;
      s.mesh.position.z += (dz / dist) * step;
      s.mesh.rotation.y = lerpAngle(s.mesh.rotation.y, Math.atan2(dx, dz), dt * 6);

      s.phase += dt * 7.5;
      var swing = Math.sin(s.phase) * 0.55;
      var soldiers = s.mesh.userData.soldiers || [];
      for (var k = 0; k < soldiers.length; k++) {
        var ud = soldiers[k].userData;
        if (ud.leftLeg) ud.leftLeg.rotation.x = swing;
        if (ud.rightLeg) ud.rightLeg.rotation.x = -swing;
        if (ud.leftArm) ud.leftArm.rotation.x = -swing * 0.7;
        if (ud.rightArm) ud.rightArm.rotation.x = swing * 0.35;
      }
    }
  }

  function createIncomingICBMConvoy(options) {
    if (icbmConvoy) return false;
    if (!window.VehicleModels || !window.TrafficGraph || !window.TrafficGraph.buildICBMConvoyRoute) {
      return false;
    }

    var route = window.TrafficGraph.buildICBMConvoyRoute();
    var world = window.Engine3D ? window.Engine3D.getWorldGroup() : null;
    if (!route || !route.points || route.points.length < 2 || !world) return false;

    var leadMesh = window.VehicleModels.createVehicle("jeep");
    var icbmMesh = window.VehicleModels.createVehicle("icbm");
    var rearMesh = window.VehicleModels.createVehicle("jeep");
    world.add(leadMesh);
    world.add(icbmMesh);
    world.add(rearMesh);

    var opts = options || {};
    var startDist = opts.nearGate ? 52.0 : 12.0;

    icbmConvoy = {
      route: route,
      dist: startDist,
      speed: 0,
      maxSpeed: ICBM_SPEED,
      phase: "driving_in",
      phaseTimer: 0,
      raiseDur: 5.5,
      lowerDur: 5.5,
      departRequested: false,
      units: [
        { role: "lead", mesh: leadMesh, offset: ICBM_JEEP_OFFSET, length: leadMesh.userData.length || 2.8 },
        { role: "icbm", mesh: icbmMesh, offset: 0, length: icbmMesh.userData.length || 11.6 },
        { role: "rear", mesh: rearMesh, offset: -ICBM_JEEP_OFFSET, length: rearMesh.userData.length || 2.8 }
      ]
    };

    placeICBMConvoyUnits(1.0);
    return true;
  }

  function spawnICBMConvoy(options) {
    var opts = options || {};
    var isPriority = opts.priority !== false;
    if (isPriority) {
      icbmRotationTimer = randRange(120, 180);
    }

    if (!icbmConvoy) {
      return createIncomingICBMConvoy(opts);
    }

    insertPriorityRequest(pendingICBMArrivals, {
      nearGate: Boolean(opts.nearGate),
      priority: isPriority
    }, function () { return true; });

    if (icbmConvoy.phase === "holding") {
      icbmConvoy.phase = "lowering";
      icbmConvoy.phaseTimer = 0;
    } else if (icbmConvoy.phase === "driving_in" || icbmConvoy.phase === "raising") {
      icbmConvoy.departRequested = true;
    }
    return true;
  }

  function placeICBMConvoyUnits(rotAlpha) {
    if (!icbmConvoy) return;
    var route = icbmConvoy.route;
    for (var i = 0; i < icbmConvoy.units.length; i++) {
      var u = icbmConvoy.units[i];
      var sample = route.sampleAt(icbmConvoy.dist + u.offset);
      u.mesh.position.set(sample.x, 0, sample.z);
      if (rotAlpha >= 1.0) {
        u.mesh.rotation.y = sample.rotY;
      } else {
        u.mesh.rotation.y = lerpAngle(u.mesh.rotation.y, sample.rotY, rotAlpha);
      }
      triggerNearbyBarriers(sample.x, sample.z);
    }
  }

  function updateICBMConvoy(dt) {
    if (!icbmConvoy) {
      if (pendingICBMArrivals.length > 0) {
        var nextReq = pendingICBMArrivals.shift();
        createIncomingICBMConvoy({ nearGate: nextReq.nearGate });
      }
      return;
    }

    var c = icbmConvoy;
    var icbmMesh = c.units[1].mesh;
    var pivot = icbmMesh.userData ? icbmMesh.userData.launcherPivot : null;

    if (c.phase === "driving_in") {
      var remain = c.route.stopDist - c.dist;
      var targetSpeed = remain < 8.0 ? Math.max(0.55, c.maxSpeed * (remain / 8.0)) : c.maxSpeed;
      if (c.speed < targetSpeed) {
        c.speed = Math.min(targetSpeed, c.speed + 1.4 * dt);
      } else {
        c.speed = Math.max(targetSpeed, c.speed - 2.6 * dt);
      }

      c.dist += c.speed * dt;
      if (c.dist >= c.route.stopDist) {
        c.dist = c.route.stopDist;
        c.speed = 0;
        c.phase = "raising";
        c.phaseTimer = 0;
      }
      placeICBMConvoyUnits(Math.min(1, dt * 5.0));
    } else if (c.phase === "raising") {
      c.phaseTimer += dt;
      var tRaise = Math.min(1, c.phaseTimer / c.raiseDur);
      var easeRaise = tRaise * tRaise * (3 - 2 * tRaise);
      if (pivot) pivot.rotation.x = -Math.PI * 0.5 * easeRaise;
      if (tRaise >= 1) {
        if (c.departRequested || pendingICBMArrivals.length > 0) {
          c.departRequested = false;
          c.phase = "lowering";
          c.phaseTimer = 0;
        } else {
          c.phase = "holding";
          c.phaseTimer = 0;
        }
      }
    } else if (c.phase === "holding") {
      if (pivot) pivot.rotation.x = -Math.PI * 0.5;
      if (c.departRequested || pendingICBMArrivals.length > 0) {
        c.departRequested = false;
        c.phase = "lowering";
        c.phaseTimer = 0;
      }
    } else if (c.phase === "lowering") {
      c.phaseTimer += dt;
      var tLower = Math.min(1, c.phaseTimer / c.lowerDur);
      var easeLower = tLower * tLower * (3 - 2 * tLower);
      if (pivot) pivot.rotation.x = -Math.PI * 0.5 * (1 - easeLower);
      if (tLower >= 1) {
        if (pivot) pivot.rotation.x = 0;
        c.phase = "driving_out";
        c.phaseTimer = 0;
      }
    } else if (c.phase === "driving_out") {
      c.speed = Math.min(c.maxSpeed, c.speed + 1.2 * dt);
      c.dist += c.speed * dt;
      placeICBMConvoyUnits(Math.min(1, dt * 5.0));

      if (c.dist - ICBM_JEEP_OFFSET >= c.route.totalLength) {
        var world = window.Engine3D ? window.Engine3D.getWorldGroup() : null;
        if (world) {
          for (var i = 0; i < c.units.length; i++) {
            world.remove(c.units[i].mesh);
            if (window.Engine3D && window.Engine3D.disposeObject3D) {
              window.Engine3D.disposeObject3D(c.units[i].mesh);
            }
          }
        }
        icbmConvoy = null;
      }
    }
  }

  function update(dtRealSec) {
    var data = window.GameState ? window.GameState.data : { paused: false, speed: 1 };
    if (data.paused) return;

    var dt = dtRealSec * (data.speed || 1);
    if (dt <= 0) return;

    simTime += dt;

    vehicleRotationTimer -= dt;
    if (vehicleRotationTimer <= 0) {
      if (countMovingVehicles() < TARGET_ACTIVE_VEHICLES) {
        triggerRandomZoneVehicleRotation();
      }
      vehicleRotationTimer = randRange(10.0, 15.0);
    }

    activityCheckTimer -= dt;
    if (activityCheckTimer <= 0) {
      var moving = countMovingVehicles();
      if (moving < MIN_ACTIVE_VEHICLES) {
        if (!triggerRandomZoneVehicleRotation() && countAmbientTransit() < MAX_AMBIENT_TRANSIT) {
          spawnTransitVehicle();
        }
      } else if (moving < TARGET_ACTIVE_VEHICLES && countAmbientTransit() < 1) {
        spawnTransitVehicle();
      }
      activityCheckTimer = randRange(2.5, 4.0);
    }

    icbmRotationTimer -= dt;
    if (icbmRotationTimer <= 0) {
      if (icbmConvoy && icbmConvoy.phase === "holding" && pendingICBMArrivals.length === 0) {
        spawnICBMConvoy({ nearGate: false, priority: false });
      }
      icbmRotationTimer = randRange(120.0, 180.0);
    }

    airRotationTimer -= dt;
    if (airRotationTimer <= 0) {
      var airType = Math.random() < 0.5 ? "helicopter" : "plane";
      if (!isAirTypeVacating(airType)) {
        spawnAircraft(airType, { priority: false });
      }
      airRotationTimer = randRange(35.0, 60.0);
    }

    squadDrillTimer -= dt;
    if (squadDrillTimer <= 0) {
      triggerSquadLocalDrill();
      squadDrillTimer = randRange(18.0, 30.0);
    }

    squadRotationTimer -= dt;
    if (squadRotationTimer <= 0) {
      var sqZone = Math.random() < 0.65 ? "barracks" : "hq";
      if (!isSquadZoneVacating(sqZone)) {
        spawnSquad(sqZone, { priority: false });
      }
      squadRotationTimer = randRange(35.0, 55.0);
    }

    processPendingVehicles();
    processPendingAircraft();
    processPendingSquads();

    updateBarriers(dt);
    updateVehicles(dt);
    updateICBMConvoy(dt);
    updateAircraft(dt);
    updateSquads(dt);
    updateDust(dt);
  }

  return {
    reset: reset,
    registerGateBarriers: registerGateBarriers,
    seedInitialUnits: seedInitialUnits,
    spawnVehicle: spawnVehicle,
    spawnAircraft: spawnAircraft,
    spawnSquad: spawnSquad,
    spawnICBMConvoy: spawnICBMConvoy,
    hasActiveICBMConvoy: function () { return Boolean(icbmConvoy); },
    update: update
  };
})();