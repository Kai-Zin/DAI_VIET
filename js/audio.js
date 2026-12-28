// Hệ thống âm thanh 100% Web Audio API (không tải file âm thanh ngoài):
// - Tổng hợp đầy đủ: súng, pháo, rocket/ngư lôi, nổ nhiều cỡ, cột nước, ICBM (phóng/đánh chặn/nổ),
//   xe cơ giới, máy bay, tàu biển, còi báo động, nút bấm, thắng/thua và nhạc nền nhẹ
// - Giới hạn số âm phát cùng lúc (MAX_VOICES) + bộ nén (DynamicsCompressor) + chống spam để không rè, không giật
// - Lưu riêng cấu hình Bật/tắt & Âm lượng cho Nhạc và Hiệu ứng vào localStorage
// - Tự động tắt âm ngay khi ẩn tab / thoát ra ngoài game và khôi phục khi quay lại
window.GameAudio = (function () {
  var STORAGE_KEY = "dai_chien_luoc_audio_v1";
  var MAX_VOICES = 10;

  var ctx = null;
  var masterGain = null;
  var compressor = null;
  var sfxGain = null;
  var musicGain = null;
  var noiseBuffer = null;

  var activeVoices = 0;
  var lastPlayedAt = {};
  var isPageHidden = false;
  var unlocked = false;

  // Trạng thái nhạc nền nhẹ (procedural ambient strategy)
  var bgmTimer = null;
  var bgmStep = 0;
  var bgmMood = "calm"; // "calm" (Quân khu / Bản đồ) | "battle" (Trận đánh)

  // Cấu hình mặc định (lưu nhớ vào trình duyệt)
  var settings = {
    sfxEnabled: true,
    sfxVolume: 0.75,
    musicEnabled: true,
    musicVolume: 0.35
  };

  function loadSettings() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return;
      if (typeof parsed.sfxEnabled === "boolean") settings.sfxEnabled = parsed.sfxEnabled;
      if (typeof parsed.musicEnabled === "boolean") settings.musicEnabled = parsed.musicEnabled;
      if (typeof parsed.sfxVolume === "number") {
        settings.sfxVolume = Math.max(0, Math.min(1, parsed.sfxVolume));
      }
      if (typeof parsed.musicVolume === "number") {
        settings.musicVolume = Math.max(0, Math.min(1, parsed.musicVolume));
      }
    } catch (e) {
      // Bỏ qua nếu trình duyệt chặn localStorage
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch (e) {
      // Bỏ qua lỗi lưu
    }
  }

  function ensureContext() {
    if (ctx) return ctx;
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, ctx.currentTime);
      compressor.knee.setValueAtTime(18, ctx.currentTime);
      compressor.ratio.setValueAtTime(8, ctx.currentTime);
      compressor.attack.setValueAtTime(0.004, ctx.currentTime);
      compressor.release.setValueAtTime(0.16, ctx.currentTime);

      sfxGain = ctx.createGain();
      musicGain = ctx.createGain();

      sfxGain.connect(compressor);
      musicGain.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);

      noiseBuffer = createNoiseBuffer(ctx);
      applyGains();
      return ctx;
    } catch (e) {
      ctx = null;
      return null;
    }
  }

  function createNoiseBuffer(audioCtx) {
    var length = Math.floor(audioCtx.sampleRate * 1.6);
    var buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  function applyGains() {
    if (!ctx || !masterGain || !sfxGain || !musicGain) return;
    var now = ctx.currentTime;
    var mVal = isPageHidden ? 0 : 1;
    masterGain.gain.setTargetAtTime(mVal, now, 0.02);
    sfxGain.gain.setTargetAtTime(settings.sfxEnabled ? settings.sfxVolume : 0, now, 0.02);
    musicGain.gain.setTargetAtTime(settings.musicEnabled ? settings.musicVolume * 0.42 : 0, now, 0.04);
  }

  function unlock() {
    var c = ensureContext();
    if (!c) return;
    if (!isPageHidden && c.state === "suspended") {
      c.resume().catch(function () {});
    }
    unlocked = true;
    startBgmLoop();
  }

  function handleVisibilityOff() {
    isPageHidden = true;
    if (ctx && masterGain) {
      masterGain.gain.setValueAtTime(0, ctx.currentTime);
      if (ctx.state === "running") {
        ctx.suspend().catch(function () {});
      }
    }
  }

  function handleVisibilityOn() {
    isPageHidden = false;
    if (!ctx) return;
    if (unlocked && ctx.state === "suspended") {
      ctx.resume().catch(function () {});
    }
    applyGains();
  }

  function init() {
    loadSettings();

    var onFirstGesture = function () {
      unlock();
      window.removeEventListener("touchstart", onFirstGesture);
      window.removeEventListener("mousedown", onFirstGesture);
      window.removeEventListener("keydown", onFirstGesture);
    };
    window.addEventListener("touchstart", onFirstGesture, { passive: true });
    window.addEventListener("mousedown", onFirstGesture, { passive: true });
    window.addEventListener("keydown", onFirstGesture, { passive: true });

    // Tắt âm ngay khi người chơi ẩn tab, khóa màn hình hoặc chuyển sang ứng dụng khác
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) handleVisibilityOff();
      else handleVisibilityOn();
    });
    window.addEventListener("pagehide", handleVisibilityOff);
    window.addEventListener("blur", handleVisibilityOff);
    window.addEventListener("focus", function () {
      if (!document.hidden) handleVisibilityOn();
    });
  }

  // Kiểm tra giới hạn số âm phát cùng lúc & khoảng cách chống spam theo loại âm
  function canPlaySfx(key, cooldownMs, highPriority) {
    if (isPageHidden || !settings.sfxEnabled || settings.sfxVolume <= 0.01) return false;
    var c = ensureContext();
    if (!c || c.state !== "running") return false;

    var limit = highPriority ? (MAX_VOICES + 2) : MAX_VOICES;
    if (activeVoices >= limit) return false;

    var nowMs = performance.now();
    var last = lastPlayedAt[key] || 0;
    if (nowMs - last < (cooldownMs || 45)) return false;
    lastPlayedAt[key] = nowMs;
    return true;
  }

  function trackVoice(durationSec) {
    activeVoices++;
    setTimeout(function () {
      activeVoices = Math.max(0, activeVoices - 1);
    }, Math.max(40, Math.ceil(durationSec * 1000) + 25));
  }

  // Tạo 1 dao động ngắn gọn nối vào sfxGain
  function playTone(opts) {
    if (!ctx || !sfxGain) return;
    var now = ctx.currentTime + (opts.delay || 0);
    var dur = opts.duration || 0.12;
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = opts.type || "triangle";
    osc.frequency.setValueAtTime(opts.freqStart || 440, now);
    if (opts.freqEnd && opts.freqEnd !== opts.freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), now + dur);
    }

    var vol = opts.volume || 0.25;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + Math.min(0.015, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    if (opts.filterFreq) {
      var flt = ctx.createBiquadFilter();
      flt.type = opts.filterType || "lowpass";
      flt.frequency.setValueAtTime(opts.filterFreq, now);
      osc.connect(flt);
      flt.connect(g);
    } else {
      osc.connect(g);
    }

    g.connect(opts.dest || sfxGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  // Tạo 1 luồng nhiễu lọc (súng, pháo, nổ, khói, sóng nước)
  function playNoise(opts) {
    if (!ctx || !sfxGain || !noiseBuffer) return;
    var now = ctx.currentTime + (opts.delay || 0);
    var dur = opts.duration || 0.2;
    var src = ctx.createBufferSource();
    src.buffer = noiseBuffer;

    var flt = ctx.createBiquadFilter();
    flt.type = opts.filterType || "lowpass";
    flt.frequency.setValueAtTime(opts.freqStart || 1000, now);
    if (opts.freqEnd && opts.freqEnd !== opts.freqStart) {
      flt.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqEnd), now + dur);
    }
    if (opts.q) flt.Q.setValueAtTime(opts.q, now);

    var g = ctx.createGain();
    var vol = opts.volume || 0.3;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + Math.min(0.012, dur * 0.15));
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(flt);
    flt.connect(g);
    g.connect(opts.dest || sfxGain);
    src.start(now, Math.random() * 0.4, dur + 0.03);
  }

  // ===================== 1. ÂM THANH GIAO DIỆN & BÁO ĐỘNG =====================
  function playClick() {
    if (!canPlaySfx("click", 35, false)) return;
    trackVoice(0.07);
    playTone({ type: "triangle", freqStart: 760, freqEnd: 420, duration: 0.055, volume: 0.16 });
  }

  function playAlarm() {
    if (!canPlaySfx("alarm", 650, true)) return;
    trackVoice(1.05);
    // 2 hồi còi báo động rõ ràng, không chói gắt
    playTone({ type: "sawtooth", freqStart: 560, freqEnd: 840, duration: 0.42, volume: 0.18, filterFreq: 1600 });
    playTone({ type: "sawtooth", freqStart: 560, freqEnd: 840, duration: 0.42, delay: 0.5, volume: 0.18, filterFreq: 1600 });
  }

  function playResult(isVictory) {
    if (!canPlaySfx("result", 500, true)) return;
    trackVoice(1.1);
    var notes = isVictory ? [523.25, 659.25, 783.99, 1046.5] : [392.0, 349.23, 311.13, 261.63];
    for (var i = 0; i < notes.length; i++) {
      playTone({
        type: "triangle",
        freqStart: notes[i],
        freqEnd: notes[i],
        duration: i === notes.length - 1 ? 0.45 : 0.18,
        delay: i * 0.14,
        volume: 0.22
      });
    }
  }

  // ===================== 2. ÂM THANH VŨ KHÍ TRONG TRẬN =====================
  function playShot(projectileKind) {
    var k = projectileKind || "bullet";
    if (k === "bullet" || k === "commando_burst") {
      if (!canPlaySfx("gun", 65, false)) return;
      trackVoice(0.09);
      playNoise({ filterType: "bandpass", freqStart: 1900, freqEnd: 700, q: 1.4, duration: 0.065, volume: 0.16 });
      playTone({ type: "square", freqStart: 220, freqEnd: 95, duration: 0.05, volume: 0.09 });
      return;
    }

    if (k === "autocannon" || k === "aa_burst") {
      if (!canPlaySfx("aa", 75, false)) return;
      trackVoice(0.11);
      var hi = k === "aa_burst" ? 1350 : 980;
      playNoise({ filterType: "bandpass", freqStart: hi, freqEnd: 380, q: 1.8, duration: 0.09, volume: 0.19 });
      playTone({ type: "sawtooth", freqStart: 260, freqEnd: 110, duration: 0.08, volume: 0.12 });
      return;
    }

    if (k === "shell" || k === "heavy_shell" || k === "artillery_shell" || k === "naval_shell") {
      if (!canPlaySfx("cannon", 95, false)) return;
      var heavy = (k === "artillery_shell" || k === "naval_shell" || k === "heavy_shell");
      var dur = heavy ? 0.34 : 0.24;
      trackVoice(dur);
      playTone({ type: "sine", freqStart: heavy ? 130 : 165, freqEnd: 36, duration: dur, volume: heavy ? 0.34 : 0.28 });
      playNoise({ filterType: "lowpass", freqStart: heavy ? 850 : 1100, freqEnd: 140, duration: dur * 0.85, volume: 0.26 });
      return;
    }

    if (k === "rocket" || k === "air_rocket") {
      if (!canPlaySfx("rocket", 85, false)) return;
      trackVoice(0.28);
      playNoise({ filterType: "bandpass", freqStart: 2400, freqEnd: 650, q: 1.1, duration: 0.26, volume: 0.2 });
      playTone({ type: "sawtooth", freqStart: 320, freqEnd: 150, duration: 0.22, volume: 0.1, filterFreq: 900 });
      return;
    }

    if (k === "torpedo") {
      if (!canPlaySfx("torpedo", 160, false)) return;
      trackVoice(0.32);
      playTone({ type: "sine", freqStart: 280, freqEnd: 95, duration: 0.28, volume: 0.2 });
      playNoise({ filterType: "bandpass", freqStart: 620, freqEnd: 260, q: 2.2, duration: 0.26, volume: 0.18 });
      return;
    }

    if (k === "air_bomb") {
      if (!canPlaySfx("bomb_drop", 180, false)) return;
      trackVoice(0.38);
      playTone({ type: "sine", freqStart: 780, freqEnd: 240, duration: 0.36, volume: 0.13 });
    }
  }

  function playExplosion(size) {
    var s = size || "medium";
    var isHuge = (s === "capital" || s === "air_bomb" || s === "naval" || s === "artillery" || s === "mine");
    var isSmall = (s === "small" || s === "autocannon" || s === "aa" || s === "commando");
    var cd = isHuge ? 110 : (isSmall ? 85 : 95);
    if (!canPlaySfx("exp_" + (isHuge ? "big" : (isSmall ? "sm" : "md")), cd, isHuge)) return;

    var dur = isHuge ? 0.65 : (isSmall ? 0.18 : 0.38);
    trackVoice(dur);

    playTone({
      type: "sine",
      freqStart: isHuge ? 95 : (isSmall ? 180 : 125),
      freqEnd: 26,
      duration: dur,
      volume: isHuge ? 0.42 : (isSmall ? 0.16 : 0.3)
    });
    playNoise({
      filterType: "lowpass",
      freqStart: isHuge ? 950 : (isSmall ? 1400 : 1100),
      freqEnd: 90,
      duration: dur * 0.95,
      volume: isHuge ? 0.38 : (isSmall ? 0.15 : 0.26)
    });
  }

  function playWaterSplash() {
    if (!canPlaySfx("splash", 130, false)) return;
    trackVoice(0.36);
    playNoise({ filterType: "bandpass", freqStart: 1600, freqEnd: 340, q: 0.9, duration: 0.34, volume: 0.22 });
  }

  // ===================== 3. ÂM THANH ICBM =====================
  function playICBMLaunch() {
    if (!canPlaySfx("icbm_launch", 400, true)) return;
    trackVoice(1.45);
    // Tiếng gầm động cơ tên lửa đẩy bay vút lên
    playNoise({ filterType: "lowpass", freqStart: 320, freqEnd: 1650, duration: 1.35, volume: 0.42 });
    playTone({ type: "sawtooth", freqStart: 75, freqEnd: 210, duration: 1.3, volume: 0.22, filterFreq: 520 });
  }

  function playICBMIntercept() {
    if (!canPlaySfx("icbm_int", 300, true)) return;
    trackVoice(0.65);
    playTone({ type: "triangle", freqStart: 920, freqEnd: 160, duration: 0.28, volume: 0.24 });
    playNoise({ filterType: "lowpass", freqStart: 1600, freqEnd: 180, delay: 0.12, duration: 0.5, volume: 0.35 });
  }

  function playICBMImpact() {
    if (!canPlaySfx("icbm_impact", 400, true)) return;
    trackVoice(1.8);
    // Tiếng nổ hạt nhân trầm sâu rền vang
    playTone({ type: "sine", freqStart: 88, freqEnd: 22, duration: 1.65, volume: 0.55 });
    playNoise({ filterType: "lowpass", freqStart: 1100, freqEnd: 70, duration: 1.75, volume: 0.5 });
    playNoise({ filterType: "bandpass", freqStart: 500, freqEnd: 120, delay: 0.15, duration: 1.4, volume: 0.3 });
  }

  // ===================== 4. ÂM THANH PHƯƠNG TIỆN (XE / MÁY BAY / TÀU) =====================
  function playVehicle() {
    if (!canPlaySfx("veh", 220, false)) return;
    trackVoice(0.26);
    playTone({ type: "sawtooth", freqStart: 68, freqEnd: 92, duration: 0.24, volume: 0.15, filterFreq: 260 });
  }

  function playAircraft() {
    if (!canPlaySfx("air", 240, false)) return;
    trackVoice(0.36);
    playNoise({ filterType: "bandpass", freqStart: 680, freqEnd: 1850, q: 1.8, duration: 0.34, volume: 0.16 });
    playTone({ type: "triangle", freqStart: 220, freqEnd: 340, duration: 0.3, volume: 0.09, filterFreq: 600 });
  }

  function playShip() {
    if (!canPlaySfx("ship", 280, false)) return;
    trackVoice(0.45);
    // Tiếng còi tàu trầm ngắn gọn
    playTone({ type: "sawtooth", freqStart: 146, freqEnd: 142, duration: 0.4, volume: 0.16, filterFreq: 420 });
    playTone({ type: "sine", freqStart: 73, freqEnd: 71, duration: 0.42, volume: 0.18 });
  }

  function playUnitOrder(domain) {
    if (domain === "air") playAircraft();
    else if (domain === "sea") playShip();
    else playVehicle();
  }

  // ===================== 5. NHẠC NỀN NHẸ (KHÔNG TẢI FILE) =====================
  var CALM_CHORDS = [
    [130.81, 196.0, 261.63],  // C
    [146.83, 220.0, 293.66],  // Dm
    [110.0, 164.81, 220.0],   // Am
    [174.61, 220.0, 261.63]   // F
  ];
  var BATTLE_BASS = [98.0, 98.0, 116.54, 110.0, 98.0, 87.31, 98.0, 130.81];

  function scheduleBgmTick() {
    if (!ctx || !musicGain || isPageHidden || !settings.musicEnabled || settings.musicVolume <= 0.01) {
      return;
    }
    if (ctx.state !== "running") return;
    if (window.GameState && window.GameState.data && window.GameState.data.paused) return;

    var mode = (window.GameState && window.GameState.data && window.GameState.data.mode) || "base";
    bgmMood = mode === "battle" ? "battle" : "calm";

    if (bgmMood === "battle") {
      // Nhịp trầm nhẹ căng thẳng trong trận đánh
      var bassNote = BATTLE_BASS[bgmStep % BATTLE_BASS.length];
      playTone({
        type: "triangle",
        freqStart: bassNote,
        freqEnd: bassNote * 0.99,
        duration: 0.48,
        volume: 0.24,
        filterFreq: 380,
        dest: musicGain
      });
      if (bgmStep % 2 === 0) {
        playTone({
          type: "sine",
          freqStart: bassNote * 2,
          freqEnd: bassNote * 2,
          duration: 0.36,
          volume: 0.1,
          dest: musicGain
        });
      }
    } else {
      // Hợp âm chiến lược dịu nhẹ ở Quân khu & Bản đồ thế giới
      if (bgmStep % 2 === 0) {
        var chord = CALM_CHORDS[(bgmStep / 2) % CALM_CHORDS.length];
        for (var i = 0; i < chord.length; i++) {
          playTone({
            type: "sine",
            freqStart: chord[i],
            freqEnd: chord[i],
            duration: 1.75,
            volume: i === 0 ? 0.16 : 0.09,
            filterFreq: 680,
            dest: musicGain
          });
        }
      }
    }
    bgmStep++;
  }

  function startBgmLoop() {
    if (bgmTimer) return;
    bgmTimer = setInterval(scheduleBgmTick, 820);
  }

  // ===================== 6. CÀI ĐẶT ÂM THANH =====================
  function getSettings() {
    return Object.assign({}, settings);
  }

  function setSfxEnabled(val) {
    settings.sfxEnabled = Boolean(val);
    saveSettings();
    applyGains();
  }

  function setSfxVolume(val) {
    settings.sfxVolume = Math.max(0, Math.min(1, Number(val) || 0));
    saveSettings();
    applyGains();
  }

  function setMusicEnabled(val) {
    settings.musicEnabled = Boolean(val);
    saveSettings();
    applyGains();
    if (settings.musicEnabled) unlock();
  }

  function setMusicVolume(val) {
    settings.musicVolume = Math.max(0, Math.min(1, Number(val) || 0));
    saveSettings();
    applyGains();
  }

  return {
    init: init,
    unlock: unlock,
    getSettings: getSettings,
    setSfxEnabled: setSfxEnabled,
    setSfxVolume: setSfxVolume,
    setMusicEnabled: setMusicEnabled,
    setMusicVolume: setMusicVolume,
    playClick: playClick,
    playAlarm: playAlarm,
    playResult: playResult,
    playShot: playShot,
    playExplosion: playExplosion,
    playWaterSplash: playWaterSplash,
    playICBMLaunch: playICBMLaunch,
    playICBMIntercept: playICBMIntercept,
    playICBMImpact: playICBMImpact,
    playVehicle: playVehicle,
    playAircraft: playAircraft,
    playShip: playShip,
    playUnitOrder: playUnitOrder
  };
})();