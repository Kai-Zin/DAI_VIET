// Điểm khởi động và vòng lặp chính của game (Quân khu + Bản đồ thế giới + Trận đánh)
// - Tự động tải bản lưu khi mở game & hiện thu nhập ngoại tuyến (tối đa 4h - 50%)
// - Tự động lưu mỗi 15 giây và lưu tức thì khi ẩn / thoát ứng dụng
// - Tạm dừng vòng lặp 3D khi tab/ứng dụng đang ẩn để tiết kiệm pin và GPU
// - Tích hợp hệ thống thời tiết ngẫu nhiên thay đổi theo ngày & cập nhật OTA trong game
(function () {
  var lastTimestamp = 0;
  var rafId = 0;
  var isHidden = Boolean(document.hidden);
  var autoSaveTimer = 0;
  var AUTO_SAVE_INTERVAL_SEC = 15;

  function showMissingLibraryMessage() {
    var container = document.getElementById("canvas-container");
    if (container) {
      container.innerHTML =
        "<div style='position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:24px;background:#101920;color:#f8fafc;text-align:center;'>" +
        "<div style='max-width:420px;background:rgba(30,46,56,0.95);border:2px solid #ef4444;border-radius:12px;padding:20px;'>" +
        "<h2 style='color:#fca5a5;margin-bottom:8px;font-size:18px;'>Không tìm thấy thư viện 3D</h2>" +
        "<p style='color:#cbd5e1;font-size:14px;line-height:1.5;'>Hãy kiểm tra lại file <b>libs/three.min.js</b> trong thư mục game rồi tải lại trang.</p>" +
        "</div></div>";
    }
  }

  function autoSaveSafe() {
    if (!window.GameState || !window.GameState.data) return;
    if (window.GameState.data.mode === "battle") return;
    window.GameState.save();
  }

  function scheduleNextFrame() {
    if (isHidden || rafId) return;
    lastTimestamp = performance.now();
    rafId = requestAnimationFrame(gameLoop);
  }

  function stopFrameLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function onVisibilityChange() {
    isHidden = Boolean(document.hidden);
    if (isHidden) {
      autoSaveSafe();
      stopFrameLoop();
    } else {
      scheduleNextFrame();
    }
  }

  function startGame() {
    if (typeof window.THREE === "undefined") {
      showMissingLibraryMessage();
      return;
    }

    try {
      window.GameState.load();

      window.Engine3D.init("canvas-container");

      window.GameUI.init({
        onAfterLoad: function () {
          if (window.GameBattle && window.GameBattle.leave) {
            window.GameBattle.leave();
          }
          if (window.GameBase && window.GameBase.enter) {
            window.GameBase.enter();
          }
          if (window.WeatherSystem && window.WeatherSystem.syncDay) {
            window.WeatherSystem.syncDay(true);
          }
        }
      });

      window.GameBase.enter();

      if (window.WeatherSystem && window.WeatherSystem.init) {
        window.WeatherSystem.init();
      }

      if (window.GameUpdater && window.GameUpdater.init) {
        window.GameUpdater.init();
      }

      var offlineReport = window.GameState.consumeOfflineReport
        ? window.GameState.consumeOfflineReport()
        : null;
      if (offlineReport && window.GameUI && window.GameUI.showOfflineReward) {
        window.GameUI.showOfflineReward(offlineReport);
        autoSaveSafe();
      }

      document.addEventListener("visibilitychange", onVisibilityChange);
      window.addEventListener("pagehide", function () {
        autoSaveSafe();
        isHidden = true;
        stopFrameLoop();
      });
      window.addEventListener("beforeunload", function () {
        autoSaveSafe();
      });
      window.addEventListener("pageshow", function () {
        isHidden = Boolean(document.hidden);
        if (!isHidden) scheduleNextFrame();
      });

      isHidden = Boolean(document.hidden);
      scheduleNextFrame();
    } catch (err) {
      console.error("Lỗi khởi động game:", err);
      if (window.GameUI && window.GameUI.showToast) {
        window.GameUI.showToast("Có lỗi khi khởi động game, vui lòng kiểm tra Console.");
      }
    }
  }

  function gameLoop(timestamp) {
    rafId = 0;
    if (isHidden || document.hidden) return;

    rafId = requestAnimationFrame(gameLoop);

    var dtRealSec = (timestamp - lastTimestamp) / 1000;
    lastTimestamp = timestamp;
    if (dtRealSec > 0.1) dtRealSec = 0.1;
    if (dtRealSec < 0) dtRealSec = 0;

    window.GameState.tick(dtRealSec);

    autoSaveTimer += dtRealSec;
    if (autoSaveTimer >= AUTO_SAVE_INTERVAL_SEC) {
      autoSaveTimer = 0;
      autoSaveSafe();
    }

    if (window.Engine3D && window.Engine3D.updateCamera) {
      window.Engine3D.updateCamera(dtRealSec);
    }

    var mode = window.GameState.data.mode;
    if (mode === "battle") {
      if (window.GameBattle && window.GameBattle.update) {
        window.GameBattle.update(dtRealSec);
      }
    } else if (mode === "world") {
      if (window.WorldMap && window.WorldMap.update) {
        window.WorldMap.update(dtRealSec);
      }
    } else {
      if (window.GameBase && window.GameBase.update) {
        window.GameBase.update(dtRealSec);
      }
    }

    if (window.WeatherSystem && window.WeatherSystem.update) {
      window.WeatherSystem.update(dtRealSec);
    }

    // Map chiến đấu luôn là ánh sáng ban ngày tươi rõ (không bị tối theo giờ đêm, vẫn giữ mưa/mây/tuyết)
    if (mode === "battle" && window.Engine3D) {
      var lights = window.Engine3D.getLights ? window.Engine3D.getLights() : null;
      if (lights && lights.dir) {
        lights.dir.intensity = 1.15;
        lights.dir.color.setHex(0xfff4dc);
      }
      if (lights && lights.hemi) {
        lights.hemi.intensity = 0.85;
        lights.hemi.color.setHex(0xe0f2fe);
        lights.hemi.groundColor.setHex(0x647a52);
      }
      var sc = window.Engine3D.getScene ? window.Engine3D.getScene() : null;
      if (sc && sc.fog && sc.fog.density > 0.0008) {
        sc.fog.density = 0.00055;
      }
    }

    window.GameUI.update();
    window.Engine3D.render();
  }

  window.addEventListener("DOMContentLoaded", startGame);
})();
