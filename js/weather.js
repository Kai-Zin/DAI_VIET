// Hệ thống Thời tiết & Chu kỳ Ngày/Đêm (thay đổi mượt mà theo giờ & ngẫu nhiên thời tiết theo ngày):
// - 6 loại thời tiết: Nắng đẹp/Trời quang, Nhiều mây, Mưa rào, Bão giông (kèm chớp sét), Sương mù, Tuyết rơi
// - Chu kỳ Ngày/Đêm theo đồng hồ game (totalGameMinutes % 1440):
//   + 05:00 - 07:30: Bình minh (sáng dần, ánh cam hồng nhẹ)
//   + 07:30 - 16:30: Ban ngày (sáng rõ theo thời tiết)
//   + 16:30 - 19:00: Chiều tối / Hoàng hôn (ánh cam ấm chuyển dần sang tối)
//   + 19:00 - 05:00: Ban đêm (ánh trăng xanh dịu, đủ nhìn rõ địa hình)
// - Tự động thắp sáng Quân khu dần lên khi chiều tối (đèn chiếu ấm + quầng đèn sân bãi), tắt dần khi bình minh
// - Tự ẩn hạt mưa/tuyết, sương mù, đèn đêm & giữ ánh sáng rõ khi ở Bản đồ thế giới
window.WeatherSystem = (function () {
  var STORAGE_KEY = "dai_chien_luoc_weather_v1";

  var WEATHERS = {
    sunny: {
      id: "sunny",
      name: "Nắng đẹp",
      nightName: "Trời quang",
      icon: "☀️",
      nightIcon: "🌙",
      weight: 32,
      hemiColor: 0xf6f0dc,
      hemiIntensity: 0.76,
      dirColor: 0xfff1d6,
      dirIntensity: 1.05,
      fogColor: 0xdbeafe,
      fogDensity: 0,
      rainCount: 0,
      snowCount: 0,
      windX: 0,
      lightning: false
    },
    cloudy: {
      id: "cloudy",
      name: "Nhiều mây",
      nightName: "Đêm có mây",
      icon: "⛅",
      nightIcon: "☁️",
      weight: 22,
      hemiColor: 0xdbe4ee,
      hemiIntensity: 0.66,
      dirColor: 0xe2e8f0,
      dirIntensity: 0.72,
      fogColor: 0x94a3b8,
      fogDensity: 0.0012,
      rainCount: 0,
      snowCount: 0,
      windX: 0,
      lightning: false
    },
    rain: {
      id: "rain",
      name: "Mưa rào",
      icon: "🌧️",
      weight: 18,
      hemiColor: 0xa5b8cc,
      hemiIntensity: 0.56,
      dirColor: 0xbcd0e6,
      dirIntensity: 0.52,
      fogColor: 0x64748b,
      fogDensity: 0.0024,
      rainCount: 380,
      snowCount: 0,
      windX: -5.5,
      lightning: false
    },
    storm: {
      id: "storm",
      name: "Bão giông",
      icon: "⛈️",
      weight: 10,
      hemiColor: 0x7c8fa6,
      hemiIntensity: 0.44,
      dirColor: 0x94a8c0,
      dirIntensity: 0.36,
      fogColor: 0x475569,
      fogDensity: 0.0032,
      rainCount: 520,
      snowCount: 0,
      windX: -10.5,
      lightning: true
    },
    fog: {
      id: "fog",
      name: "Sương mù",
      icon: "🌫️",
      weight: 10,
      hemiColor: 0xcbd5e1,
      hemiIntensity: 0.68,
      dirColor: 0xdce5f0,
      dirIntensity: 0.55,
      fogColor: 0xb8c5d0,
      fogDensity: 0.0048,
      rainCount: 0,
      snowCount: 0,
      windX: 0,
      lightning: false
    },
    snow: {
      id: "snow",
      name: "Tuyết rơi",
      icon: "❄️",
      weight: 8,
      hemiColor: 0xe8f1fa,
      hemiIntensity: 0.78,
      dirColor: 0xeff6ff,
      dirIntensity: 0.78,
      fogColor: 0xcbd5e1,
      fogDensity: 0.0022,
      rainCount: 0,
      snowCount: 320,
      windX: -2.2,
      lightning: false
    }
  };

  var NEUTRAL_LIGHT = {
    hemiColor: new THREE.Color(0xf6f0dc),
    hemiIntensity: 0.72,
    dirColor: new THREE.Color(0xfff1d6),
    dirIntensity: 0.98
  };

  // Màu sắc cho hoàng hôn / bình minh & ban đêm
  var DUSK_HEMI_COLOR = new THREE.Color(0xd98a5b);
  var DUSK_DIR_COLOR = new THREE.Color(0xff944d);
  var NIGHT_HEMI_COLOR = new THREE.Color(0x283c63);
  var NIGHT_DIR_COLOR = new THREE.Color(0x5275b5);
  var NIGHT_FOG_COLOR = new THREE.Color(0x0f1a2e);
  var BASE_DAY_BG = new THREE.Color(0x55633e);
  var BASE_DUSK_BG = new THREE.Color(0x3a3234);
  var BASE_NIGHT_BG = new THREE.Color(0x0e1726);

  var MAX_RAIN = 520;
  var MAX_SNOW = 320;
  var BOX_W = 130;
  var BOX_H = 52;
  var BOX_D = 130;

  var initialized = false;
  var currentDay = 0;
  var currentWeather = WEATHERS.sunny;
  var lastNightBadge = false;

  var weatherGroup = null;
  var rainMesh = null;
  var rainPositions = null;
  var rainSpeeds = null;
  var snowMesh = null;
  var snowPositions = null;
  var snowPhases = null;

  // Hệ thống đèn thắp sáng Quân khu khi trời tối
  var baseLightsGroup = null;
  var basePointLights = [];
  var baseGlowMaterials = [];
  var baseLampMaterials = [];

  var badgeEl = null;
  var lightningEl = null;
  var lightningTimer = 8;
  var lightningFlash = 0;

  var tmpHemiColor = new THREE.Color();
  var tmpDirColor = new THREE.Color();
  var tmpFogTarget = new THREE.Color();
  var tmpBgTarget = new THREE.Color();
  var curFogColor = new THREE.Color(0x94a3b8);
  var curFogDensity = 0;

  function clamp01(v) {
    return v < 0 ? 0 : (v > 1 ? 1 : v);
  }

  function smoothstep(edge0, edge1, x) {
    var t = clamp01((x - edge0) / (edge1 - edge0));
    return t * t * (3 - 2 * t);
  }

  function getTotalMinutes() {
    return (window.GameState && window.GameState.data && window.GameState.data.totalGameMinutes) || 0;
  }

  function getGameDay() {
    return Math.floor(getTotalMinutes() / 1440) + 1;
  }

  function getHourOfDay() {
    var mins = getTotalMinutes() % 1440;
    if (mins < 0) mins += 1440;
    return mins / 60;
  }

  // Tính hệ số ban đêm (0 = ban ngày, 1 = đêm khuya) và hệ số hoàng hôn/bình minh (0..1)
  function getDayNightFactors(hour) {
    var night = 0;
    if (hour >= 16.5 && hour < 19.5) {
      night = smoothstep(16.5, 19.5, hour);
    } else if (hour >= 19.5 || hour < 4.5) {
      night = 1;
    } else if (hour >= 4.5 && hour < 7.5) {
      night = 1 - smoothstep(4.5, 7.5, hour);
    }

    var dusk = 0;
    if (hour >= 16.0 && hour < 19.5) {
      dusk = Math.sin(clamp01((hour - 16.0) / 3.5) * Math.PI);
    } else if (hour >= 4.5 && hour < 7.5) {
      dusk = Math.sin(clamp01((hour - 4.5) / 3.0) * Math.PI) * 0.75;
    }

    // Đèn Quân khu bắt đầu bật dần từ 17:00, sáng rõ lúc 19:00, tắt dần từ 05:00 đến 06:30
    var lamp = 0;
    if (hour >= 17.0 && hour < 19.0) {
      lamp = smoothstep(17.0, 19.0, hour);
    } else if (hour >= 19.0 || hour < 5.0) {
      lamp = 1;
    } else if (hour >= 5.0 && hour < 6.5) {
      lamp = 1 - smoothstep(5.0, 6.5, hour);
    }

    return { night: night, dusk: dusk, lamp: lamp };
  }

  function loadSavedWeather() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed.day === "number" && WEATHERS[parsed.weatherId]) {
        return parsed;
      }
    } catch (e) {
      // Bỏ qua lỗi bộ nhớ
    }
    return null;
  }

  function saveWeather(day, weatherId) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ day: day, weatherId: weatherId }));
    } catch (e) {
      // Bỏ qua lỗi bộ nhớ
    }
  }

  function pickRandomWeather(prevId) {
    var keys = Object.keys(WEATHERS);
    var totalWeight = 0;
    for (var i = 0; i < keys.length; i++) {
      var w = WEATHERS[keys[i]];
      var mult = (prevId && keys[i] === prevId && prevId !== "sunny") ? 0.35 : 1;
      totalWeight += w.weight * mult;
    }

    var roll = Math.random() * totalWeight;
    var acc = 0;
    for (var j = 0; j < keys.length; j++) {
      var k = keys[j];
      var mult2 = (prevId && k === prevId && prevId !== "sunny") ? 0.35 : 1;
      acc += WEATHERS[k].weight * mult2;
      if (roll <= acc) return WEATHERS[k];
    }
    return WEATHERS.sunny;
  }

  function updateBadge(isNight) {
    if (!badgeEl) return;
    var useNight = Boolean(isNight);
    lastNightBadge = useNight;
    var icon = (useNight && currentWeather.nightIcon) ? currentWeather.nightIcon : currentWeather.icon;
    var name = (useNight && currentWeather.nightName) ? currentWeather.nightName : currentWeather.name;
    badgeEl.textContent = icon + " " + name;
    badgeEl.title = "Thời tiết Ngày " + currentDay + ": " + name;
  }

  // Tạo texture quầng sáng tròn mềm cho đèn Quân khu
  function createGlowTexture() {
    var size = 64;
    var canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext("2d");
    var grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    grad.addColorStop(0, "rgba(255, 240, 190, 0.95)");
    grad.addColorStop(0.35, "rgba(255, 200, 110, 0.45)");
    grad.addColorStop(1, "rgba(255, 180, 80, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    var tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  // Xây hệ thống đèn chiếu sáng toàn Quân khu (tối ưu 5 PointLight + 13 cụm đèn & quầng sáng)
  function buildBaseNightLights() {
    var scene = window.Engine3D && window.Engine3D.getScene ? window.Engine3D.getScene() : null;
    if (!scene) return;

    baseLightsGroup = new THREE.Group();
    baseLightsGroup.name = "base_night_lights";
    baseLightsGroup.visible = false;
    scene.add(baseLightsGroup);

    // 5 nguồn sáng PointLight phủ đều 9 khu của Quân khu (HQ trung tâm + 4 góc)
    var lightDefs = [
      { x: 0, y: 11, z: 0, color: 0xffe4a8, maxIntensity: 1.55, distance: 46 },
      { x: -25, y: 9.5, z: -25, color: 0xffcc7a, maxIntensity: 1.25, distance: 42 },
      { x: 25, y: 9.5, z: -25, color: 0xffcc7a, maxIntensity: 1.25, distance: 42 },
      { x: -25, y: 9.5, z: 25, color: 0xffcc7a, maxIntensity: 1.25, distance: 42 },
      { x: 25, y: 9.5, z: 25, color: 0xffcc7a, maxIntensity: 1.25, distance: 42 }
    ];

    for (var i = 0; i < lightDefs.length; i++) {
      var ld = lightDefs[i];
      var pl = new THREE.PointLight(ld.color, 0, ld.distance, 1.5);
      pl.position.set(ld.x, ld.y, ld.z);
      pl.userData.maxIntensity = ld.maxIntensity;
      baseLightsGroup.add(pl);
      basePointLights.push(pl);
    }

    // Các bóng đèn cao áp & quầng sáng mặt đất tại 9 ô Quân khu + 4 ngã tư chính
    var glowTex = createGlowTexture();
    var glowGeo = new THREE.PlaneGeometry(14, 14);
    var bulbGeo = new THREE.SphereGeometry(0.42, 8, 8);

    var lampCoords = [
      { x: 0, z: 0, s: 1.35 },
      { x: -26, z: -26, s: 1.0 },
      { x: 0, z: -26, s: 1.0 },
      { x: 26, z: -26, s: 1.0 },
      { x: -26, z: 0, s: 1.0 },
      { x: 26, z: 0, s: 1.0 },
      { x: -26, z: 26, s: 1.0 },
      { x: 0, z: 26, s: 1.0 },
      { x: 26, z: 26, s: 1.0 },
      { x: -13, z: -13, s: 0.72 },
      { x: 13, z: -13, s: 0.72 },
      { x: -13, z: 13, s: 0.72 },
      { x: 13, z: 13, s: 0.72 }
    ];

    var sharedGlowMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    var sharedBulbMat = new THREE.MeshBasicMaterial({
      color: 0xfff0b3,
      transparent: true,
      opacity: 0
    });
    baseGlowMaterials.push(sharedGlowMat);
    baseLampMaterials.push(sharedBulbMat);

    for (var j = 0; j < lampCoords.length; j++) {
      var c = lampCoords[j];
      var glow = new THREE.Mesh(glowGeo, sharedGlowMat);
      glow.rotation.x = -Math.PI / 2;
      glow.position.set(c.x, 0.14, c.z);
      glow.scale.set(c.s, c.s, 1);
      baseLightsGroup.add(glow);

      var bulb = new THREE.Mesh(bulbGeo, sharedBulbMat);
      bulb.position.set(c.x, 4.8, c.z);
      baseLightsGroup.add(bulb);
    }
  }

  function buildParticles() {
    var scene = window.Engine3D && window.Engine3D.getScene ? window.Engine3D.getScene() : null;
    if (!scene) return;

    weatherGroup = new THREE.Group();
    weatherGroup.name = "weather_group";
    scene.add(weatherGroup);

    // 1. Hạt mưa dạng vệt rơi (1 draw call với LineSegments)
    rainPositions = new Float32Array(MAX_RAIN * 2 * 3);
    rainSpeeds = new Float32Array(MAX_RAIN);
    for (var i = 0; i < MAX_RAIN; i++) {
      var rx = (Math.random() - 0.5) * BOX_W;
      var ry = Math.random() * BOX_H;
      var rz = (Math.random() - 0.5) * BOX_D;
      rainSpeeds[i] = 34 + Math.random() * 14;
      setRainSegment(i, rx, ry, rz, -0.35, -1.7);
    }
    var rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPositions, 3));
    rainGeo.setDrawRange(0, 0);
    var rainMat = new THREE.LineBasicMaterial({
      color: 0xcbe3ff,
      transparent: true,
      opacity: 0.48,
      depthWrite: false
    });
    rainMesh = new THREE.LineSegments(rainGeo, rainMat);
    rainMesh.frustumCulled = false;
    weatherGroup.add(rainMesh);

    // 2. Hạt tuyết rơi nhẹ (1 draw call với Points)
    snowPositions = new Float32Array(MAX_SNOW * 3);
    snowPhases = new Float32Array(MAX_SNOW);
    for (var j = 0; j < MAX_SNOW; j++) {
      snowPositions[j * 3] = (Math.random() - 0.5) * BOX_W;
      snowPositions[j * 3 + 1] = Math.random() * BOX_H;
      snowPositions[j * 3 + 2] = (Math.random() - 0.5) * BOX_D;
      snowPhases[j] = Math.random() * Math.PI * 2;
    }
    var snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPositions, 3));
    snowGeo.setDrawRange(0, 0);
    var snowMat = new THREE.PointsMaterial({
      color: 0xf8fafc,
      size: 0.55,
      transparent: true,
      opacity: 0.82,
      depthWrite: false
    });
    snowMesh = new THREE.Points(snowGeo, snowMat);
    snowMesh.frustumCulled = false;
    weatherGroup.add(snowMesh);
  }

  function setRainSegment(idx, x, y, z, dx, dy) {
    var base = idx * 6;
    rainPositions[base] = x;
    rainPositions[base + 1] = y;
    rainPositions[base + 2] = z;
    rainPositions[base + 3] = x + dx;
    rainPositions[base + 4] = y + dy;
    rainPositions[base + 5] = z + dx * 0.25;
  }

  function syncDay(forceReset) {
    var day = getGameDay();
    var isNightNow = getDayNightFactors(getHourOfDay()).night > 0.55;

    if (!forceReset && day === currentDay) {
      if (isNightNow !== lastNightBadge) {
        updateBadge(isNightNow);
      }
      return;
    }

    if (forceReset || currentDay === 0) {
      var saved = !forceReset ? loadSavedWeather() : null;
      if (saved && saved.day === day) {
        currentDay = day;
        currentWeather = WEATHERS[saved.weatherId] || WEATHERS.sunny;
      } else {
        currentDay = day;
        currentWeather = day === 1 ? WEATHERS.sunny : pickRandomWeather(null);
        saveWeather(currentDay, currentWeather.id);
      }
      updateBadge(isNightNow);
      return;
    }

    var prevId = currentWeather ? currentWeather.id : null;
    currentDay = day;
    currentWeather = pickRandomWeather(prevId);
    saveWeather(currentDay, currentWeather.id);
    updateBadge(isNightNow);

    if (window.GameUI && window.GameUI.showToast) {
      window.GameUI.showToast("Ngày " + currentDay + ": Thời tiết " + currentWeather.icon + " " + currentWeather.name);
    }
  }

  function init() {
    if (initialized) return;
    initialized = true;
    badgeEl = document.getElementById("weather-badge");
    lightningEl = document.getElementById("lightning-flash-overlay");
    buildParticles();
    buildBaseNightLights();
    syncDay(false);
  }

  function updateLightning(dt, inWorld, isPaused) {
    if (!lightningEl) return;
    if (inWorld || isPaused || !currentWeather.lightning) {
      if (lightningFlash > 0) {
        lightningFlash = 0;
        lightningEl.style.opacity = "0";
        lightningEl.classList.add("hidden");
      }
      return;
    }

    if (lightningFlash > 0) {
      lightningFlash = Math.max(0, lightningFlash - dt * 3.4);
      lightningEl.style.opacity = String((lightningFlash * 0.36).toFixed(3));
      if (lightningFlash <= 0) {
        lightningEl.classList.add("hidden");
      }
    } else {
      lightningTimer -= dt;
      if (lightningTimer <= 0) {
        lightningTimer = 7 + Math.random() * 9;
        lightningFlash = 1;
        lightningEl.classList.remove("hidden");
        lightningEl.style.opacity = "0.36";
      }
    }
  }

  function updateBaseNightLights(mode, lampFactor) {
    if (!baseLightsGroup) return;
    var showLights = (mode === "base") && lampFactor > 0.02;
    baseLightsGroup.visible = showLights;
    if (!showLights) return;

    for (var i = 0; i < basePointLights.length; i++) {
      var pl = basePointLights[i];
      pl.intensity = (pl.userData.maxIntensity || 1.2) * lampFactor;
    }
    for (var j = 0; j < baseGlowMaterials.length; j++) {
      baseGlowMaterials[j].opacity = 0.42 * lampFactor;
    }
    for (var k = 0; k < baseLampMaterials.length; k++) {
      baseLampMaterials[k].opacity = 0.92 * lampFactor;
    }
  }

  function update(dtRealSec) {
    if (!initialized) return;
    syncDay(false);

    var mode = (window.GameState && window.GameState.data && window.GameState.data.mode) || "base";
    var isPaused = Boolean(window.GameState && window.GameState.data && window.GameState.data.paused && mode === "battle");
    var inWorld = mode === "world" || (window.Engine3D && window.Engine3D.isTopDownView && window.Engine3D.isTopDownView());

    var hour = getHourOfDay();
    var dn = getDayNightFactors(hour);

    var scene = window.Engine3D && window.Engine3D.getScene ? window.Engine3D.getScene() : null;
    var lights = window.Engine3D && window.Engine3D.getLights ? window.Engine3D.getLights() : null;
    var lerpStep = Math.min(1, dtRealSec * 2.2);

    updateLightning(dtRealSec, inWorld, isPaused);
    updateBaseNightLights(mode, dn.lamp);

    // 1. Điều chỉnh ánh sáng môi trường & mặt trời/mặt trăng theo cả Thời tiết lẫn Giờ trong ngày
    if (lights && lights.hemi && lights.dir) {
      if (inWorld) {
        lights.hemi.color.lerp(NEUTRAL_LIGHT.hemiColor, lerpStep);
        lights.hemi.intensity += (NEUTRAL_LIGHT.hemiIntensity - lights.hemi.intensity) * lerpStep;
        lights.dir.color.lerp(NEUTRAL_LIGHT.dirColor, lerpStep);
        lights.dir.intensity += (NEUTRAL_LIGHT.dirIntensity - lights.dir.intensity) * lerpStep;
      } else {
        tmpHemiColor.setHex(currentWeather.hemiColor);
        tmpDirColor.setHex(currentWeather.dirColor);

        if (dn.dusk > 0.01) {
          tmpHemiColor.lerp(DUSK_HEMI_COLOR, dn.dusk * 0.48);
          tmpDirColor.lerp(DUSK_DIR_COLOR, dn.dusk * 0.65);
        }
        if (dn.night > 0.01) {
          tmpHemiColor.lerp(NIGHT_HEMI_COLOR, dn.night * 0.85);
          tmpDirColor.lerp(NIGHT_DIR_COLOR, dn.night * 0.88);
        }

        // Ban đêm giảm độ sáng xuống mức trăng dịu (vẫn đủ rõ để điều khiển)
        var nightHemiMult = 1 - dn.night * 0.62;
        var nightDirMult = 1 - dn.night * 0.72;
        var flashBoost = lightningFlash * 0.85;

        var targetHemiInt = Math.max(0.2, currentWeather.hemiIntensity * nightHemiMult) + flashBoost;
        var targetDirInt = Math.max(0.16, currentWeather.dirIntensity * nightDirMult) + flashBoost * 0.5;

        lights.hemi.color.lerp(tmpHemiColor, lerpStep);
        lights.hemi.intensity += (targetHemiInt - lights.hemi.intensity) * lerpStep;
        lights.dir.color.lerp(tmpDirColor, lerpStep);
        lights.dir.intensity += (targetDirInt - lights.dir.intensity) * lerpStep;
      }
    }

    // 2. Điều chỉnh màu nền bầu trời ở Quân khu chuyển dần từ sáng -> chiều -> tối
    if (scene && mode === "base" && scene.background && scene.background.isColor) {
      tmpBgTarget.copy(BASE_DAY_BG);
      if (dn.dusk > 0.01) tmpBgTarget.lerp(BASE_DUSK_BG, dn.dusk * 0.65);
      if (dn.night > 0.01) tmpBgTarget.lerp(BASE_NIGHT_BG, dn.night);
      scene.background.lerp(tmpBgTarget, lerpStep);
    }

    // 3. Sương mù (tắt hoàn toàn ở Bản đồ thế giới, nhuốm tối dần vào ban đêm)
    if (scene) {
      var baseFog = inWorld ? 0 : currentWeather.fogDensity;
      var nightFogBonus = (!inWorld && dn.night > 0.1) ? (dn.night * 0.0012) : 0;
      var targetFogDens = baseFog + nightFogBonus;
      curFogDensity += (targetFogDens - curFogDensity) * lerpStep;

      if (curFogDensity < 0.00015) {
        if (scene.fog) scene.fog = null;
      } else {
        tmpFogTarget.setHex(currentWeather.fogColor);
        if (dn.night > 0.01) tmpFogTarget.lerp(NIGHT_FOG_COLOR, dn.night * 0.85);
        curFogColor.lerp(tmpFogTarget, lerpStep);
        if (!scene.fog) {
          scene.fog = new THREE.FogExp2(curFogColor.getHex(), curFogDensity);
        } else {
          scene.fog.color.copy(curFogColor);
          scene.fog.density = curFogDensity;
        }
      }
    }

    // 4. Hạt mưa & tuyết (tắt ở Bản đồ thế giới)
    if (!weatherGroup) return;
    if (inWorld) {
      weatherGroup.visible = false;
      return;
    }

    var rainCount = currentWeather.rainCount || 0;
    var snowCount = currentWeather.snowCount || 0;
    weatherGroup.visible = rainCount > 0 || snowCount > 0;
    if (!weatherGroup.visible) return;

    var target = window.Engine3D && window.Engine3D.getCameraTarget ? window.Engine3D.getCameraTarget() : null;
    if (target) {
      weatherGroup.position.set(target.x, 0, target.z);
    }

    var simDt = isPaused ? 0 : dtRealSec;

    if (rainMesh) {
      rainMesh.visible = rainCount > 0;
      if (rainCount > 0) {
        rainMesh.geometry.setDrawRange(0, rainCount * 2);
        var windX = currentWeather.windX || -5;
        var dxSeg = windX * 0.055;
        var dySeg = -1.95;
        for (var i = 0; i < rainCount; i++) {
          var base = i * 6;
          var x = rainPositions[base] + windX * simDt;
          var y = rainPositions[base + 1] - rainSpeeds[i] * simDt;
          var z = rainPositions[base + 2] + windX * 0.25 * simDt;

          if (y < 0) {
            y = BOX_H;
            x = (Math.random() - 0.5) * BOX_W;
            z = (Math.random() - 0.5) * BOX_D;
          } else {
            if (x < -BOX_W * 0.5) x += BOX_W;
            if (x > BOX_W * 0.5) x -= BOX_W;
            if (z < -BOX_D * 0.5) z += BOX_D;
            if (z > BOX_D * 0.5) z -= BOX_D;
          }
          setRainSegment(i, x, y, z, dxSeg, dySeg);
        }
        rainMesh.geometry.attributes.position.needsUpdate = true;
      }
    }

    if (snowMesh) {
      snowMesh.visible = snowCount > 0;
      if (snowCount > 0) {
        snowMesh.geometry.setDrawRange(0, snowCount);
        var windSnow = currentWeather.windX || -2;
        for (var j = 0; j < snowCount; j++) {
          var idx3 = j * 3;
          snowPhases[j] += simDt * 1.6;
          var sx = snowPositions[idx3] + (windSnow + Math.sin(snowPhases[j]) * 1.6) * simDt;
          var sy = snowPositions[idx3 + 1] - 5.2 * simDt;
          var sz = snowPositions[idx3 + 2] + Math.cos(snowPhases[j] * 0.8) * 1.1 * simDt;

          if (sy < 0) {
            sy = BOX_H;
            sx = (Math.random() - 0.5) * BOX_W;
            sz = (Math.random() - 0.5) * BOX_D;
          } else {
            if (sx < -BOX_W * 0.5) sx += BOX_W;
            if (sx > BOX_W * 0.5) sx -= BOX_W;
            if (sz < -BOX_D * 0.5) sz += BOX_D;
            if (sz > BOX_D * 0.5) sz -= BOX_D;
          }
          snowPositions[idx3] = sx;
          snowPositions[idx3 + 1] = sy;
          snowPositions[idx3 + 2] = sz;
        }
        snowMesh.geometry.attributes.position.needsUpdate = true;
      }
    }
  }

  return {
    init: init,
    update: update,
    syncDay: syncDay,
    getCurrentWeather: function () { return currentWeather; }
  };
})();
