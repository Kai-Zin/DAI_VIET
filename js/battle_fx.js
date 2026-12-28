// Hệ thống hiệu ứng chiến trường 3D tối ưu bằng Object Pooling (hỗ trợ Đồ họa Cao / Thấp & Âm thanh Web Audio):
// - Đạn riêng cho từng binh chủng:
//   + Lục quân: bullet, commando_burst, autocannon, aa_burst, shell, heavy_shell, artillery_shell, rocket
//   + Không quân: air_rocket, air_bomb
//   + Hải quân (GĐ4B): naval_shell (pháo hạm tầm xa), torpedo (ngư lôi chạy sát mặt nước có vệt bọt trắng)
// - Vụ nổ nhiều cỡ, cột nước nổ trên biển (water_splash), sóng xung kích, hố đạn, xác xe/tàu
// - Hiệu ứng riêng của Công binh: tia hàn sửa xe (xanh lá) & vòng gỡ mìn (xanh dương)
window.BattleFX = (function () {
  var fxGroup = null;
  var initialized = false;
  var sharedGeos = null;

  var projectilePool = [];
  var particlePool = [];
  var debrisPool = [];
  var ringPool = [];
  var craters = [];
  var craterCursor = 0;
  var wrecks = [];

  function getGraphicsPreset() {
    var q = (window.GameState && window.GameState.getGraphicsQuality)
      ? window.GameState.getGraphicsQuality()
      : "high";
    var presets = window.GameConfig && window.GameConfig.GRAPHICS && window.GameConfig.GRAPHICS.PRESETS;
    if (presets && presets[q]) return presets[q];
    return q === "low"
      ? { smokeMult: 0.35, debrisMult: 0.3, craters: false }
      : { smokeMult: 1.0, debrisMult: 1.0, craters: true };
  }

  function getPoolLimits() {
    var cfg = (window.GameConfig && window.GameConfig.BATTLE && window.GameConfig.BATTLE.FX_POOL) || {};
    return {
      maxProjectiles: cfg.MAX_PROJECTILES || 120,
      maxParticles: cfg.MAX_PARTICLES || 250,
      maxCraters: cfg.MAX_CRATERS || 36,
      wreckDuration: cfg.WRECK_DURATION || 12.0
    };
  }

  function ensureSharedGeos() {
    if (sharedGeos) return sharedGeos;
    sharedGeos = {
      bullet: new THREE.BoxGeometry(0.14, 0.14, 1.35),
      shell: new THREE.SphereGeometry(0.24, 6, 6),
      rocket: new THREE.CylinderGeometry(0.1, 0.16, 1.45, 6),
      torpedo: new THREE.CylinderGeometry(0.14, 0.14, 1.85, 8),
      bombBody: new THREE.CylinderGeometry(0.19, 0.27, 1.45, 8),
      bombBand: new THREE.CylinderGeometry(0.28, 0.28, 0.24, 8),
      bombFin: new THREE.BoxGeometry(0.72, 0.42, 0.12),
      particle: new THREE.DodecahedronGeometry(0.35, 0),
      debris: new THREE.BoxGeometry(0.26, 0.18, 0.34),
      ring: new THREE.RingGeometry(0.65, 1.0, 20),
      craterOuter: new THREE.CircleGeometry(1.0, 12),
      craterInner: new THREE.CircleGeometry(0.55, 10)
    };
    sharedGeos.rocket.rotateX(Math.PI / 2);
    sharedGeos.torpedo.rotateX(Math.PI / 2);
    return sharedGeos;
  }

  function init(parentGroup) {
    clear();
    if (!parentGroup) return;

    var geos = ensureSharedGeos();
    var lim = getPoolLimits();

    fxGroup = new THREE.Group();
    fxGroup.name = "battle_fx_group";
    parentGroup.add(fxGroup);

    // 1. Pool đạn bay (súng, pháo, tên lửa, bom, pháo hạm, ngư lôi)
    projectilePool = [];
    for (var i = 0; i < lim.maxProjectiles; i++) {
      var holder = new THREE.Group();
      holder.visible = false;

      var bulletMesh = new THREE.Mesh(
        geos.bullet,
        new THREE.MeshBasicMaterial({ color: 0xffe066 })
      );
      var shellMesh = new THREE.Mesh(
        geos.shell,
        new THREE.MeshBasicMaterial({ color: 0xffa94d })
      );
      var rocketMesh = new THREE.Mesh(
        geos.rocket,
        new THREE.MeshBasicMaterial({ color: 0xf97316 })
      );
      var torpedoMesh = new THREE.Mesh(
        geos.torpedo,
        new THREE.MeshLambertMaterial({ color: 0x1e293b })
      );

      var bombMesh = new THREE.Group();
      bombMesh.add(new THREE.Mesh(
        geos.bombBody,
        new THREE.MeshLambertMaterial({ color: 0x26292b })
      ));
      var bombBand = new THREE.Mesh(
        geos.bombBand,
        new THREE.MeshBasicMaterial({ color: 0xf59e0b })
      );
      bombBand.position.y = -0.32;
      bombMesh.add(bombBand);
      var bombFinA = new THREE.Mesh(
        geos.bombFin,
        new THREE.MeshLambertMaterial({ color: 0x4b5563 })
      );
      bombFinA.position.y = 0.56;
      bombMesh.add(bombFinA);
      var bombFinB = new THREE.Mesh(
        geos.bombFin,
        new THREE.MeshLambertMaterial({ color: 0x4b5563 })
      );
      bombFinB.position.y = 0.56;
      bombFinB.rotation.y = Math.PI / 2;
      bombMesh.add(bombFinB);

      holder.add(bulletMesh);
      holder.add(shellMesh);
      holder.add(rocketMesh);
      holder.add(torpedoMesh);
      holder.add(bombMesh);
      fxGroup.add(holder);

      projectilePool.push({
        active: false,
        group: holder,
        bulletMesh: bulletMesh,
        shellMesh: shellMesh,
        rocketMesh: rocketMesh,
        torpedoMesh: torpedoMesh,
        bombMesh: bombMesh,
        kind: "bullet",
        startX: 0, startY: 0, startZ: 0,
        endX: 0, endY: 0, endZ: 0,
        arcHeight: 0,
        elapsed: 0,
        duration: 0.3,
        smokeTimer: 0,
        onHit: null
      });
    }

    // 2. Pool hạt lửa / khói / bọt nước
    particlePool = [];
    for (var p = 0; p < lim.maxParticles; p++) {
      var pMat = new THREE.MeshBasicMaterial({
        color: 0xffb703,
        transparent: true,
        opacity: 0.9,
        depthWrite: false
      });
      var pMesh = new THREE.Mesh(geos.particle, pMat);
      pMesh.visible = false;
      fxGroup.add(pMesh);

      particlePool.push({
        active: false,
        mesh: pMesh,
        mat: pMat,
        vx: 0, vy: 0, vz: 0,
        age: 0, life: 0.5,
        startScale: 0.5, endScale: 1.5,
        baseOpacity: 0.9
      });
    }

    // 3. Pool mảnh văng vật lý
    debrisPool = [];
    for (var d = 0; d < 72; d++) {
      var dMat = new THREE.MeshLambertMaterial({ color: 0x3b3d3b });
      var dMesh = new THREE.Mesh(geos.debris, dMat);
      dMesh.visible = false;
      fxGroup.add(dMesh);

      debrisPool.push({
        active: false,
        mesh: dMesh,
        vx: 0, vy: 0, vz: 0,
        rx: 0, ry: 0,
        age: 0, life: 1.0
      });
    }

    // 4. Pool vòng sóng xung kích / sóng nước / phản hồi lệnh
    ringPool = [];
    for (var r = 0; r < 28; r++) {
      var rMat = new THREE.MeshBasicMaterial({
        color: 0x4ade80,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      var rMesh = new THREE.Mesh(geos.ring, rMat);
      rMesh.rotation.x = -Math.PI / 2;
      rMesh.visible = false;
      fxGroup.add(rMesh);

      ringPool.push({
        active: false,
        mesh: rMesh,
        mat: rMat,
        age: 0, life: 0.45,
        startR: 0.4, endR: 2.5,
        baseOpacity: 0.85
      });
    }

    // 5. Pool hố đạn mặt đất
    craters = [];
    craterCursor = 0;
    for (var c = 0; c < lim.maxCraters; c++) {
      var cGroup = new THREE.Group();
      cGroup.visible = false;

      var outer = new THREE.Mesh(
        geos.craterOuter,
        new THREE.MeshBasicMaterial({ color: 0x3e3529, transparent: true, opacity: 0.72, depthWrite: false })
      );
      outer.rotation.x = -Math.PI / 2;
      outer.position.y = 0.045;
      cGroup.add(outer);

      var inner = new THREE.Mesh(
        geos.craterInner,
        new THREE.MeshBasicMaterial({ color: 0x1f1c18, transparent: true, opacity: 0.82, depthWrite: false })
      );
      inner.rotation.x = -Math.PI / 2;
      inner.position.y = 0.052;
      cGroup.add(inner);

      fxGroup.add(cGroup);
      craters.push(cGroup);
    }

    wrecks = [];
    initialized = true;
  }

  function clear() {
    if (fxGroup && fxGroup.parent) {
      fxGroup.parent.remove(fxGroup);
    }
    fxGroup = null;
    projectilePool = [];
    particlePool = [];
    debrisPool = [];
    ringPool = [];
    craters = [];
    craterCursor = 0;
    wrecks = [];
    initialized = false;
  }

  function emitParticle(opts) {
    if (!initialized) return;
    for (var i = 0; i < particlePool.length; i++) {
      var p = particlePool[i];
      if (!p.active) {
        p.active = true;
        p.age = 0;
        p.life = opts.life || 0.5;
        p.vx = opts.vx || 0;
        p.vy = opts.vy || 0;
        p.vz = opts.vz || 0;
        p.startScale = opts.startScale || 0.5;
        p.endScale = opts.endScale || 1.4;
        p.baseOpacity = typeof opts.opacity === "number" ? opts.opacity : 0.85;
        p.mat.color.setHex(opts.color || 0xffb703);
        p.mat.opacity = p.baseOpacity;
        p.mesh.position.set(opts.x || 0, opts.y || 0.5, opts.z || 0);
        p.mesh.scale.set(p.startScale, p.startScale, p.startScale);
        p.mesh.visible = true;
        return;
      }
    }
  }

  function emitDebris(x, y, z, power) {
    if (!initialized) return;
    for (var i = 0; i < debrisPool.length; i++) {
      var d = debrisPool[i];
      if (!d.active) {
        d.active = true;
        d.age = 0;
        d.life = 0.65 + Math.random() * 0.55;
        var ang = Math.random() * Math.PI * 2;
        var spd = (2.5 + Math.random() * 5.0) * (power || 1);
        d.vx = Math.cos(ang) * spd;
        d.vy = (4.5 + Math.random() * 5.0) * (power || 1);
        d.vz = Math.sin(ang) * spd;
        d.rx = (Math.random() - 0.5) * 10;
        d.ry = (Math.random() - 0.5) * 10;
        d.mesh.position.set(x, y, z);
        var sc = 0.7 + Math.random() * 0.8;
        d.mesh.scale.set(sc, sc, sc);
        d.mesh.visible = true;
        return;
      }
    }
  }

  function emitRing(x, y, z, colorHex, startR, endR, life, opacity) {
    if (!initialized) return;
    for (var i = 0; i < ringPool.length; i++) {
      var r = ringPool[i];
      if (!r.active) {
        r.active = true;
        r.age = 0;
        r.life = life || 0.45;
        r.startR = startR || 0.4;
        r.endR = endR || 2.5;
        r.baseOpacity = typeof opacity === "number" ? opacity : 0.85;
        r.mat.color.setHex(colorHex || 0xffd166);
        r.mat.opacity = r.baseOpacity;
        r.mesh.position.set(x, y || 0.09, z);
        r.mesh.scale.set(r.startR, r.startR, 1);
        r.mesh.visible = true;
        return;
      }
    }
  }

  function placeCrater(x, z, radius) {
    if (!initialized || craters.length === 0) return;
    var preset = getGraphicsPreset();
    if (preset.craters === false) return;
    // Không đặt hố đất trên mặt biển
    if (window.BattleMap && window.BattleMap.isWater && window.BattleMap.isWater(x, z)) return;

    var c = craters[craterCursor % craters.length];
    craterCursor++;
    c.position.set(x, 0, z);
    c.scale.set(radius, 1, radius);
    c.visible = true;
  }

  function spawnMuzzleFlash(pos, scale) {
    if (!initialized || !pos) return;
    var s = scale || 1.0;
    emitParticle({
      x: pos.x, y: pos.y || 1.0, z: pos.z,
      vy: 0.4,
      life: 0.14,
      startScale: 0.75 * s,
      endScale: 1.55 * s,
      color: 0xfff3b0,
      opacity: 0.95
    });
  }

  // Bắn 1 viên đạn theo loại binh chủng (Lục quân + Không quân + Hải quân)
  function spawnProjectile(opts) {
    if (!initialized || !opts || !opts.start || !opts.target) return false;
    var kind = opts.kind || "bullet";

    if (window.GameAudio && window.GameAudio.playShot) {
      window.GameAudio.playShot(kind);
    }

    var slot = null;
    for (var i = 0; i < projectilePool.length; i++) {
      if (!projectilePool[i].active) {
        slot = projectilePool[i];
        break;
      }
    }
    if (!slot) {
      if (typeof opts.onHit === "function") opts.onHit(opts.target);
      return false;
    }

    var isTorpedo = (kind === "torpedo");
    var sx = opts.start.x;
    var sy = isTorpedo ? 0.18 : (typeof opts.start.y === "number" ? opts.start.y : 1.0);
    var sz = opts.start.z;
    var ex = opts.target.x;
    var ey = isTorpedo ? 0.18 : (typeof opts.target.y === "number" ? opts.target.y : 0.4);
    var ez = opts.target.z;

    var dx = ex - sx;
    var dy = ey - sy;
    var dz = ez - sz;
    var dist2D = Math.sqrt(dx * dx + dz * dz);
    var dist3D = Math.sqrt(dx * dx + dy * dy + dz * dz);
    var isArc = (kind === "shell" || kind === "heavy_shell" || kind === "artillery_shell" || kind === "naval_shell" || kind === "rocket");
    var isAirOrFlak = (kind === "air_bomb" || kind === "air_rocket" || kind === "aa_burst");
    var speed = opts.speed || (kind === "air_bomb" ? 26.0 : (isTorpedo ? 22.0 : (isArc ? 28.0 : 44.0)));
    var moveDist = isAirOrFlak ? dist3D : dist2D;
    var dur = Math.max(kind === "air_bomb" ? 0.34 : 0.07, moveDist / speed);

    slot.active = true;
    slot.kind = kind;
    slot.startX = sx;
    slot.startY = sy;
    slot.startZ = sz;
    slot.endX = ex;
    slot.endY = ey;
    slot.endZ = ez;
    slot.arcHeight = isArc
      ? (typeof opts.arcHeight === "number" ? opts.arcHeight : Math.min(6.4, 1.8 + dist2D * 0.14))
      : 0;
    slot.elapsed = 0;
    slot.duration = dur;
    slot.smokeTimer = 0;
    slot.onHit = typeof opts.onHit === "function" ? opts.onHit : null;

    var isRocket = (kind === "rocket" || kind === "air_rocket");
    var isShell = (kind === "shell" || kind === "heavy_shell" || kind === "artillery_shell" || kind === "naval_shell");
    var isBomb = (kind === "air_bomb");
    slot.bulletMesh.visible = !isShell && !isRocket && !isBomb && !isTorpedo;
    slot.shellMesh.visible = isShell;
    slot.rocketMesh.visible = isRocket;
    slot.torpedoMesh.visible = isTorpedo;
    slot.bombMesh.visible = isBomb;

    if (isRocket) {
      var rSc = kind === "air_rocket" ? 1.18 : 1.0;
      slot.rocketMesh.scale.set(rSc, rSc, rSc);
      slot.rocketMesh.material.color.setHex(opts.color || 0xf97316);
    } else if (isBomb) {
      slot.bombMesh.rotation.set(0.85, 0, 0);
    } else if (isTorpedo) {
      slot.torpedoMesh.material.color.setHex(0x0f172a);
    } else if (isShell) {
      var sc = (kind === "artillery_shell" || kind === "naval_shell") ? 1.5 : (kind === "heavy_shell" ? 1.35 : 1.0);
      slot.shellMesh.scale.set(sc, sc, sc);
      slot.shellMesh.material.color.setHex(opts.color || (kind === "naval_shell" ? 0xfbbf24 : (kind === "heavy_shell" ? 0xff5722 : 0xff9f1c)));
    } else {
      var bScaleX = kind === "autocannon" ? 1.55 : (kind === "commando_burst" ? 1.35 : 1.0);
      var bScaleZ = kind === "aa_burst" ? 1.65 : (kind === "autocannon" ? 1.25 : 1.0);
      slot.bulletMesh.scale.set(bScaleX, bScaleX, bScaleZ);
      slot.bulletMesh.material.color.setHex(
        opts.color || (kind === "aa_burst" ? 0x7dd3fc : (kind === "autocannon" ? 0xfde047 : 0xffe066))
      );
    }

    slot.group.position.set(sx, sy, sz);
    slot.group.rotation.set(0, Math.atan2(dx, dz), 0);
    if (kind === "air_rocket" || kind === "aa_burst") {
      slot.group.lookAt(ex, ey, ez);
    }
    slot.group.visible = true;
    return true;
  }

  // Hiệu ứng cột nước nổ tung khi đạn hoặc ngư lôi nổ trên mặt biển (GĐ4B)
  function spawnWaterSplash(pos, power) {
    if (!initialized || !pos) return;
    if (window.GameAudio && window.GameAudio.playWaterSplash) {
      window.GameAudio.playWaterSplash();
    }

    var p = power || 1.2;
    var x = pos.x;
    var z = pos.z;

    emitRing(x, 0.16, z, 0xbae6fd, 0.55, 4.4 * p, 0.62, 0.9);
    emitRing(x, 0.14, z, 0x38bdf8, 0.35, 3.0 * p, 0.48, 0.72);

    var count = Math.max(5, Math.round(10 * p));
    for (var i = 0; i < count; i++) {
      var ang = Math.random() * Math.PI * 2;
      var spd = (0.4 + Math.random() * 1.4) * p;
      emitParticle({
        x: x + (Math.random() - 0.5) * 0.8,
        y: 0.3 + Math.random() * 0.5,
        z: z + (Math.random() - 0.5) * 0.8,
        vx: Math.cos(ang) * spd,
        vy: (3.2 + Math.random() * 3.8) * p,
        vz: Math.sin(ang) * spd,
        life: 0.55 + Math.random() * 0.35,
        startScale: 0.55 * p,
        endScale: 1.65 * p,
        color: i % 2 === 0 ? 0xe0f2fe : 0x7dd3fc,
        opacity: 0.82
      });
    }
  }

  // Vụ nổ nhiều cỡ riêng theo loại đạn/đơn vị (tự bổ sung cột nước nếu nổ trên mặt biển)
  function spawnExplosion(pos, size) {
    if (!initialized || !pos) return;
    if (window.GameAudio && window.GameAudio.playExplosion) {
      window.GameAudio.playExplosion(size);
    }

    var preset = getGraphicsPreset();
    var smokeMult = typeof preset.smokeMult === "number" ? preset.smokeMult : 1.0;
    var debrisMult = typeof preset.debrisMult === "number" ? preset.debrisMult : 1.0;

    var x = pos.x;
    var y = typeof pos.y === "number" ? pos.y : 0.5;
    var z = pos.z;
    var onWater = y < 2.2 && window.BattleMap && window.BattleMap.isWater && window.BattleMap.isWater(x, z);

    if (size === "torpedo") {
      spawnWaterSplash({ x: x, z: z }, 1.65);
    } else if (onWater && size !== "small" && size !== "aa" && size !== "autocannon") {
      spawnWaterSplash({ x: x, z: z }, size === "large" || size === "naval" ? 1.4 : 1.0);
    }

    var cfg;
    if (size === "capital") {
      cfg = { flash: 3.6, fires: 18, smokes: 22, debris: 18, ring: 9.5, crater: 3.8, shake: 1.5, shakeDur: 0.55, ringColor: 0xff7b00 };
    } else if (size === "air_bomb") {
      cfg = { flash: 3.1, fires: 15, smokes: 18, debris: 15, ring: 7.8, crater: 3.2, shake: 1.25, shakeDur: 0.42, ringColor: 0xff5722 };
    } else if (size === "naval") {
      cfg = { flash: 2.6, fires: 12, smokes: 14, debris: 12, ring: 6.2, crater: 2.4, shake: 0.95, shakeDur: 0.32, ringColor: 0xfbbf24 };
    } else if (size === "torpedo") {
      cfg = { flash: 2.4, fires: 10, smokes: 12, debris: 10, ring: 5.8, crater: 0, shake: 0.85, shakeDur: 0.28, ringColor: 0x38bdf8 };
    } else if (size === "air_crash") {
      cfg = { flash: 2.6, fires: 13, smokes: 16, debris: 14, ring: 6.2, crater: 2.5, shake: 0.9, shakeDur: 0.35, ringColor: 0xf97316 };
    } else if (size === "artillery") {
      cfg = { flash: 2.5, fires: 11, smokes: 14, debris: 12, ring: 6.4, crater: 2.6, shake: 0.95, shakeDur: 0.32, ringColor: 0xff9f1c };
    } else if (size === "mine") {
      cfg = { flash: 2.4, fires: 12, smokes: 13, debris: 14, ring: 5.8, crater: 2.3, shake: 0.85, shakeDur: 0.3, ringColor: 0xef4444 };
    } else if (size === "rocket") {
      cfg = { flash: 2.0, fires: 9, smokes: 10, debris: 8, ring: 4.8, crater: 1.85, shake: 0.65, shakeDur: 0.24, ringColor: 0xf97316 };
    } else if (size === "air_rocket") {
      cfg = { flash: 1.75, fires: 8, smokes: 8, debris: 6, ring: 3.9, crater: 1.45, shake: 0.48, shakeDur: 0.18, ringColor: 0xfb923c };
    } else if (size === "heavy") {
      cfg = { flash: 1.9, fires: 8, smokes: 9, debris: 9, ring: 4.2, crater: 1.7, shake: 0.62, shakeDur: 0.24, ringColor: 0xff6b35 };
    } else if (size === "large") {
      cfg = { flash: 2.3, fires: 10, smokes: 12, debris: 10, ring: 5.5, crater: 2.2, shake: 0.9, shakeDur: 0.34, ringColor: 0xffd166 };
    } else if (size === "medium") {
      cfg = { flash: 1.45, fires: 6, smokes: 7, debris: 6, ring: 3.2, crater: 1.35, shake: 0.42, shakeDur: 0.2, ringColor: 0xffd166 };
    } else if (size === "commando") {
      cfg = { flash: 1.05, fires: 4, smokes: 4, debris: 3, ring: 1.9, crater: 0.65, shake: 0.18, shakeDur: 0.12, ringColor: 0xfb923c };
    } else if (size === "autocannon") {
      cfg = { flash: 0.85, fires: 3, smokes: 2, debris: 2, ring: 1.3, crater: 0, shake: 0, shakeDur: 0, ringColor: 0xfde047 };
    } else if (size === "aa") {
      cfg = { flash: 0.95, fires: 3, smokes: 5, debris: 1, ring: 1.9, crater: 0, shake: 0, shakeDur: 0, ringColor: 0x7dd3fc };
    } else {
      cfg = { flash: 0.65, fires: 2, smokes: 2, debris: 1, ring: 0, crater: 0, shake: 0, shakeDur: 0, ringColor: 0xffd166 };
    }

    emitParticle({
      x: x, y: y + 0.3, z: z,
      vy: 0.5,
      life: 0.2,
      startScale: cfg.flash,
      endScale: cfg.flash * 1.9,
      color: 0xfff3b0,
      opacity: 0.95
    });

    var fireCount = Math.max(1, Math.round(cfg.fires * Math.max(0.5, smokeMult)));
    for (var f = 0; f < fireCount; f++) {
      var ang = Math.random() * Math.PI * 2;
      var spd = (0.8 + Math.random() * 2.2) * (cfg.flash * 0.7);
      emitParticle({
        x: x + (Math.random() - 0.5) * 0.7,
        y: y + Math.random() * 0.5,
        z: z + (Math.random() - 0.5) * 0.7,
        vx: Math.cos(ang) * spd,
        vy: 1.4 + Math.random() * 2.4,
        vz: Math.sin(ang) * spd,
        life: 0.35 + Math.random() * 0.28,
        startScale: 0.65 * cfg.flash,
        endScale: 1.4 * cfg.flash,
        color: f % 2 === 0 ? 0xff7b00 : 0xffb703,
        opacity: 0.92
      });
    }

    var smokeCount = Math.max(1, Math.round(cfg.smokes * smokeMult));
    for (var s = 0; s < smokeCount; s++) {
      var sAng = Math.random() * Math.PI * 2;
      var sSpd = (0.4 + Math.random() * 1.3) * (cfg.flash * 0.6);
      emitParticle({
        x: x + (Math.random() - 0.5) * 1.0,
        y: y + 0.3 + Math.random() * 0.6,
        z: z + (Math.random() - 0.5) * 1.0,
        vx: Math.cos(sAng) * sSpd,
        vy: 1.6 + Math.random() * 2.2,
        vz: Math.sin(sAng) * sSpd,
        life: 0.75 + Math.random() * 0.55,
        startScale: 0.55 * cfg.flash,
        endScale: 2.1 * cfg.flash,
        color: s % 3 === 0 ? 0x2f3133 : 0x56595c,
        opacity: 0.68
      });
    }

    var debCount = Math.round(cfg.debris * debrisMult);
    for (var d = 0; d < debCount; d++) {
      emitDebris(x, y + 0.3, z, cfg.flash * 0.55);
    }

    if (cfg.ring > 0) {
      var ringY = (y > 2.0 && (size === "aa" || size === "medium" || size === "large" || size === "air_rocket")) ? y : (onWater ? 0.16 : 0.09);
      emitRing(x, ringY, z, cfg.ringColor || 0xffd166, 0.5, cfg.ring, 0.45, 0.85);
    }

    if (cfg.crater > 0 && y < 2.2 && !onWater) {
      placeCrater(x, z, cfg.crater);
    }

    if (cfg.shake > 0 && window.Engine3D && window.Engine3D.shake) {
      window.Engine3D.shake(cfg.shake, cfg.shakeDur);
    }
  }

  function spawnDamageSmoke(pos) {
    if (!initialized || !pos) return;
    var preset = getGraphicsPreset();
    if (Math.random() > (preset.smokeMult || 1.0)) return;
    emitParticle({
      x: pos.x + (Math.random() - 0.5) * 0.6,
      y: pos.y || 1.2,
      z: pos.z + (Math.random() - 0.5) * 0.6,
      vx: (Math.random() - 0.5) * 0.4,
      vy: 1.5 + Math.random() * 0.9,
      vz: (Math.random() - 0.5) * 0.4,
      life: 0.85 + Math.random() * 0.4,
      startScale: 0.45,
      endScale: 1.5,
      color: 0x2b2d2f,
      opacity: 0.55
    });
  }

  function spawnOrderMarker(pos, isAttack) {
    if (!initialized || !pos) return;
    var color = isAttack ? 0xef4444 : 0x4ade80;
    emitRing(pos.x, 0.14, pos.z, color, 0.45, 2.2, 0.48, 0.92);
  }

  function spawnRepairEffect(targetPos) {
    if (!initialized || !targetPos) return;
    emitRing(targetPos.x, 0.14, targetPos.z, 0x4ade80, 0.7, 2.6, 0.55, 0.85);
    for (var i = 0; i < 5; i++) {
      var ang = Math.random() * Math.PI * 2;
      emitParticle({
        x: targetPos.x + Math.cos(ang) * 0.6,
        y: (targetPos.y || 0.9) + 0.3,
        z: targetPos.z + Math.sin(ang) * 0.6,
        vx: Math.cos(ang) * 1.1,
        vy: 1.8 + Math.random() * 1.2,
        vz: Math.sin(ang) * 1.1,
        life: 0.45,
        startScale: 0.35,
        endScale: 0.1,
        color: i % 2 === 0 ? 0x4ade80 : 0x86efac,
        opacity: 0.95
      });
    }
  }

  function spawnDefuseEffect(pos) {
    if (!initialized || !pos) return;
    emitRing(pos.x, 0.14, pos.z, 0x38bdf8, 0.4, 2.5, 0.52, 0.9);
    for (var i = 0; i < 4; i++) {
      emitParticle({
        x: pos.x + (Math.random() - 0.5) * 0.5,
        y: 0.35,
        z: pos.z + (Math.random() - 0.5) * 0.5,
        vy: 1.6,
        life: 0.4,
        startScale: 0.35,
        endScale: 0.7,
        color: 0x38bdf8,
        opacity: 0.85
      });
    }
  }

  function spawnWreck(pos, rotY, kind) {
    if (!initialized || !pos) return;
    var g = new THREE.Group();
    var charMat = new THREE.MeshLambertMaterial({ color: 0x262624 });
    var rustMat = new THREE.MeshLambertMaterial({ color: 0x4a3b32 });

    if (kind === "capital") {
      var m1 = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.4, 5.2), charMat);
      m1.position.y = 0.7;
      g.add(m1);
      var m2 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.2, 3.0), rustMat);
      m2.position.set(1.2, 1.4, -0.8);
      m2.rotation.z = 0.25;
      g.add(m2);
    } else if (kind === "bunker") {
      var b1 = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.3, 0.85, 8), charMat);
      b1.position.y = 0.42;
      g.add(b1);
    } else if (kind === "naval") {
      var s1 = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.65, 4.4), charMat);
      s1.position.y = 0.2;
      s1.rotation.z = 0.35;
      g.add(s1);
    } else {
      var t1 = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.65, 3.4), charMat);
      t1.position.y = 0.35;
      g.add(t1);
      var t2 = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.45, 1.4), rustMat);
      t2.position.set(0.3, 0.82, -0.2);
      t2.rotation.y = 0.55;
      t2.rotation.z = 0.2;
      g.add(t2);
    }

    g.position.set(pos.x, 0, pos.z);
    g.rotation.y = rotY || 0;
    fxGroup.add(g);

    wrecks.push({
      mesh: g,
      age: 0,
      life: kind === "naval" ? 5.5 : getPoolLimits().wreckDuration,
      isNaval: kind === "naval",
      smokeTimer: 0.3
    });
  }

  function update(dt) {
    if (!initialized || dt <= 0) return;

    // 1. Đạn bay
    for (var i = 0; i < projectilePool.length; i++) {
      var pr = projectilePool[i];
      if (!pr.active) continue;

      pr.elapsed += dt;
      var t = Math.min(1, pr.elapsed / Math.max(0.01, pr.duration));
      var cx = pr.startX + (pr.endX - pr.startX) * t;
      var cy = pr.kind === "air_bomb"
        ? (pr.startY + (pr.endY - pr.startY) * (t * t))
        : (pr.startY + (pr.endY - pr.startY) * t + Math.sin(t * Math.PI) * pr.arcHeight);
      var cz = pr.startZ + (pr.endZ - pr.startZ) * t;
      pr.group.position.set(cx, cy, cz);

      if (pr.kind === "air_bomb") {
        pr.bombMesh.rotation.x = 0.85 * (1 - t) + 0.05;
      }

      // Vệt bọt trắng trên mặt nước cho ngư lôi (GĐ4B)
      if (pr.kind === "torpedo") {
        pr.smokeTimer -= dt;
        if (pr.smokeTimer <= 0) {
          pr.smokeTimer = 0.028;
          emitParticle({
            x: cx + (Math.random() - 0.5) * 0.22,
            y: 0.16,
            z: cz + (Math.random() - 0.5) * 0.22,
            vy: 0.12,
            life: 0.52,
            startScale: 0.28,
            endScale: 0.85,
            color: 0xe0f2fe,
            opacity: 0.72
          });
        }
      } else if (pr.kind === "shell" || pr.kind === "heavy_shell" || pr.kind === "artillery_shell" ||
          pr.kind === "naval_shell" || pr.kind === "rocket" || pr.kind === "air_rocket" || pr.kind === "air_bomb") {
        pr.smokeTimer -= dt;
        if (pr.smokeTimer <= 0) {
          var isRkt = (pr.kind === "rocket" || pr.kind === "air_rocket");
          pr.smokeTimer = isRkt ? 0.022 : (pr.kind === "air_bomb" ? 0.032 : 0.045);
          emitParticle({
            x: cx, y: cy, z: cz,
            vy: isRkt ? 0.45 : (pr.kind === "air_bomb" ? 0.65 : 0.35),
            life: isRkt ? 0.36 : 0.32,
            startScale: isRkt ? 0.34 : (pr.kind === "air_bomb" ? 0.28 : 0.22),
            endScale: isRkt ? 0.98 : (pr.kind === "air_bomb" ? 0.82 : 0.68),
            color: isRkt ? 0xfb923c : (pr.kind === "air_bomb" ? 0x9ca3af : 0xd6d3cb),
            opacity: isRkt ? 0.72 : 0.46
          });
        }
      }

      if (t >= 1) {
        pr.active = false;
        pr.group.visible = false;
        var cb = pr.onHit;
        pr.onHit = null;
        if (cb) cb({ x: pr.endX, y: pr.endY, z: pr.endZ });
      }
    }

    // 2. Hạt lửa, khói & bọt nước
    for (var p = 0; p < particlePool.length; p++) {
      var pt = particlePool[p];
      if (!pt.active) continue;
      pt.age += dt;
      var k = pt.age / pt.life;
      if (k >= 1) {
        pt.active = false;
        pt.mesh.visible = false;
      } else {
        pt.mesh.position.x += pt.vx * dt;
        pt.mesh.position.y += pt.vy * dt;
        pt.mesh.position.z += pt.vz * dt;
        var sc = pt.startScale + (pt.endScale - pt.startScale) * k;
        pt.mesh.scale.set(sc, sc, sc);
        pt.mat.opacity = Math.max(0, (1 - k) * pt.baseOpacity);
      }
    }

    // 3. Mảnh văng vật lý
    for (var d = 0; d < debrisPool.length; d++) {
      var db = debrisPool[d];
      if (!db.active) continue;
      db.age += dt;
      if (db.age >= db.life) {
        db.active = false;
        db.mesh.visible = false;
      } else {
        db.vy -= 14.5 * dt;
        db.mesh.position.x += db.vx * dt;
        db.mesh.position.y = Math.max(0.1, db.mesh.position.y + db.vy * dt);
        db.mesh.position.z += db.vz * dt;
        db.mesh.rotation.x += db.rx * dt;
        db.mesh.rotation.y += db.ry * dt;
      }
    }

    // 4. Vòng sóng xung kích & vòng lệnh
    for (var r = 0; r < ringPool.length; r++) {
      var rg = ringPool[r];
      if (!rg.active) continue;
      rg.age += dt;
      var rk = rg.age / rg.life;
      if (rk >= 1) {
        rg.active = false;
        rg.mesh.visible = false;
      } else {
        var curR = rg.startR + (rg.endR - rg.startR) * rk;
        rg.mesh.scale.set(curR, curR, 1);
        rg.mat.opacity = Math.max(0, (1 - rk) * rg.baseOpacity);
      }
    }

    // 5. Xác xe & tàu chìm dần
    for (var w = wrecks.length - 1; w >= 0; w--) {
      var wr = wrecks[w];
      wr.age += dt;
      if (wr.isNaval) {
        wr.mesh.position.y = -0.35 * (wr.age / wr.life);
      }
      wr.smokeTimer -= dt;
      if (wr.smokeTimer <= 0 && wr.age < wr.life * 0.75) {
        wr.smokeTimer = 0.6;
        spawnDamageSmoke({ x: wr.mesh.position.x, y: 0.7, z: wr.mesh.position.z });
      }
      if (wr.age >= wr.life) {
        if (fxGroup) fxGroup.remove(wr.mesh);
        wrecks.splice(w, 1);
      }
    }
  }

  return {
    init: init,
    clear: clear,
    spawnMuzzleFlash: spawnMuzzleFlash,
    spawnProjectile: spawnProjectile,
    spawnWaterSplash: spawnWaterSplash,
    spawnExplosion: spawnExplosion,
    spawnDamageSmoke: spawnDamageSmoke,
    spawnOrderMarker: spawnOrderMarker,
    spawnRepairEffect: spawnRepairEffect,
    spawnDefuseEffect: spawnDefuseEffect,
    spawnWreck: spawnWreck,
    update: update
  };
})();