// Hệ thống cập nhật trực tiếp trong game (OTA) bằng @capgo/capacitor-updater (v1.0.14)
// - Đọc version.json từ GitHub Releases (kho Public, không cần token)
// - Tự động phân giải link chuyển hướng (redirect) của GitHub sang CDN trực tiếp trước khi tải OTA
// - Tự thử lại nếu lỗi mạng tạm thời, hiển thị rõ lý do lỗi và có nút dự phòng tải APK nếu cần
// - Gọi notifyAppReady() khi khởi động để bản lỗi tự quay về bản cũ, giữ nguyên file lưu (localStorage)
window.GameUpdater = (function () {
  var GITHUB_REPO = "Kai-Zin/DAI_VIET";

  var currentWebVersion = window.APP_WEB_VERSION || "1.0.0";
  var currentNativeVersion = window.APP_NATIVE_FALLBACK || "1.0.0";
  var isChecking = false;
  var isDownloading = false;
  var downloadListener = null;
  var els = {};

  function getUpdaterPlugin() {
    if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.CapacitorUpdater) {
      return window.Capacitor.Plugins.CapacitorUpdater;
    }
    return null;
  }

  function isNativeAndroid() {
    return Boolean(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  }

  function compareVersions(a, b) {
    var pa = String(a || "0.0.0").replace(/^v/i, "").split(".");
    var pb = String(b || "0.0.0").replace(/^v/i, "").split(".");
    var len = Math.max(pa.length, pb.length);
    for (var i = 0; i < len; i++) {
      var na = parseInt(pa[i], 10) || 0;
      var nb = parseInt(pb[i], 10) || 0;
      if (na > nb) return 1;
      if (na < nb) return -1;
    }
    return 0;
  }

  function bindElements() {
    els.overlay = document.getElementById("update-overlay");
    els.title = document.getElementById("update-title");
    els.message = document.getElementById("update-message");
    els.progressWrap = document.getElementById("update-progress-wrap");
    els.progressFill = document.getElementById("update-progress-fill");
    els.progressText = document.getElementById("update-progress-text");
    els.btnConfirm = document.getElementById("btn-update-confirm");
    els.btnLater = document.getElementById("btn-update-later");
    els.versionLabel = document.getElementById("settings-version-text");
  }

  function refreshVersionLabel() {
    if (els.versionLabel) {
      els.versionLabel.textContent = "Phiên bản: v" + currentWebVersion;
    }
  }

  function hideModal() {
    if (isDownloading) return;
    if (els.overlay) els.overlay.classList.add("hidden");
  }

  function setProgress(percent, text) {
    var pct = Math.max(0, Math.min(100, Math.round(percent || 0)));
    if (els.progressWrap) els.progressWrap.classList.remove("hidden");
    if (els.progressFill) els.progressFill.style.width = pct + "%";
    if (els.progressText) els.progressText.textContent = text || (pct + "%");
  }

  function fetchVersionJson() {
    var url = "https://github.com/" + GITHUB_REPO + "/releases/latest/download/version.json?t=" + Date.now();
    var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, 10000) : null;

    var opts = { cache: "no-store" };
    if (controller) opts.signal = controller.signal;

    return fetch(url, opts).then(function (res) {
      if (timer) clearTimeout(timer);
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    }).catch(function (err) {
      if (timer) clearTimeout(timer);
      throw err;
    });
  }

  // Phân giải link chuyển hướng 302 của GitHub Releases sang link CDN trực tiếp để CapacitorUpdater tải mượt trên Android
  function resolveDirectUrl(rawUrl) {
    if (!rawUrl) return Promise.resolve(rawUrl);
    var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, 7000) : null;
    var opts = { method: "HEAD", redirect: "follow", cache: "no-store" };
    if (controller) opts.signal = controller.signal;

    return fetch(rawUrl, opts).then(function (res) {
      if (timer) clearTimeout(timer);
      if (res && res.ok && res.url) return res.url;
      return rawUrl;
    }).catch(function () {
      if (timer) clearTimeout(timer);
      return rawUrl;
    });
  }

  function showApkRequiredModal(remote) {
    if (!els.overlay) return;
    if (els.title) els.title.textContent = "📲 Cần cài APK mới (v" + remote.version + ")";
    if (els.message) {
      els.message.textContent =
        "Phiên bản " + remote.version + " có thay đổi hệ thống và cần cài đặt file APK mới (từ bản " +
        remote.minApkVersion + " trở lên). Hãy tải APK mới để tiếp tục cập nhật.";
    }
    if (els.progressWrap) els.progressWrap.classList.add("hidden");

    if (els.btnConfirm) {
      els.btnConfirm.textContent = "Tải APK mới";
      els.btnConfirm.disabled = false;
      els.btnConfirm.onclick = function () {
        if (window.GameState && window.GameState.save) window.GameState.save();
        var apkLink = remote.apkUrl || ("https://github.com/" + GITHUB_REPO + "/releases/latest");
        window.open(apkLink, "_system");
      };
    }
    if (els.btnLater) {
      els.btnLater.textContent = "Để sau";
      els.btnLater.disabled = false;
      els.btnLater.onclick = hideModal;
    }

    els.overlay.classList.remove("hidden");
  }

  function showOtaPromptModal(remote) {
    if (!els.overlay) return;
    if (els.title) els.title.textContent = "🚀 Có bản " + remote.version + ", cập nhật?";
    if (els.message) {
      els.message.textContent =
        "Đã có phiên bản mới v" + remote.version + " (hiện tại: v" + currentWebVersion +
        "). Game sẽ tự lưu tiến trình trước khi tải và không làm mất dữ liệu.";
    }
    if (els.progressWrap) els.progressWrap.classList.add("hidden");
    if (els.progressFill) els.progressFill.style.width = "0%";

    if (els.btnConfirm) {
      els.btnConfirm.textContent = "Cập nhật";
      els.btnConfirm.disabled = false;
      els.btnConfirm.onclick = function () {
        startOtaDownload(remote);
      };
    }
    if (els.btnLater) {
      els.btnLater.textContent = "Để sau";
      els.btnLater.disabled = false;
      els.btnLater.onclick = hideModal;
    }

    els.overlay.classList.remove("hidden");
  }

  function downloadWithRetry(plugin, primaryUrl, fallbackUrl, versionStr) {
    return plugin.download({
      url: primaryUrl,
      version: versionStr
    }).catch(function (firstErr) {
      if (fallbackUrl && fallbackUrl !== primaryUrl) {
        setProgress(10, "Đang thử lại máy chủ dự phòng...");
        return plugin.download({
          url: fallbackUrl,
          version: versionStr
        });
      }
      throw firstErr;
    });
  }

  function startOtaDownload(remote) {
    var plugin = getUpdaterPlugin();
    if (!plugin || !isNativeAndroid()) {
      if (window.GameUI && window.GameUI.showToast) {
        window.GameUI.showToast("Cập nhật trực tiếp chỉ hoạt động trên ứng dụng APK Android.");
      }
      hideModal();
      return;
    }

    if (window.GameState && window.GameState.save) {
      window.GameState.save();
    }

    isDownloading = true;
    if (els.btnConfirm) els.btnConfirm.disabled = true;
    if (els.btnLater) els.btnLater.disabled = true;
    setProgress(4, "Đang kết nối máy chủ tải v" + remote.version + "...");

    if (downloadListener && downloadListener.remove) {
      try { downloadListener.remove(); } catch (e) {}
      downloadListener = null;
    }

    var rawBundleUrl = remote.bundleUrl || ("https://github.com/" + GITHUB_REPO + "/releases/latest/download/dist.zip");

    Promise.resolve(plugin.addListener("download", function (info) {
      if (info && typeof info.percent === "number") {
        setProgress(info.percent, "Đang tải: " + Math.round(info.percent) + "%");
      }
    })).then(function (handle) {
      downloadListener = handle;
      return resolveDirectUrl(rawBundleUrl);
    }).then(function (directUrl) {
      setProgress(8, "Đang tải gói cập nhật v" + remote.version + "...");
      return downloadWithRetry(plugin, directUrl, rawBundleUrl, String(remote.version));
    }).then(function (bundle) {
      setProgress(100, "Đang áp dụng bản mới...");
      if (window.GameState && window.GameState.save) {
        window.GameState.save();
      }
      return plugin.set(bundle);
    }).catch(function (err) {
      isDownloading = false;
      var errMsg = (err && (err.message || err.errorMessage)) ? String(err.message || err.errorMessage) : "Lỗi mạng hoặc file zip";
      if (els.btnConfirm) {
        els.btnConfirm.textContent = "Thử lại";
        els.btnConfirm.disabled = false;
      }
      if (els.btnLater) {
        els.btnLater.textContent = "Tải APK";
        els.btnLater.disabled = false;
        els.btnLater.onclick = function () {
          var apkLink = remote.apkUrl || ("https://github.com/" + GITHUB_REPO + "/releases/latest");
          window.open(apkLink, "_system");
          hideModal();
        };
      }
      if (els.progressText) els.progressText.textContent = "Lỗi: " + errMsg;
      if (window.GameUI && window.GameUI.showToast) {
        window.GameUI.showToast("Cập nhật thất bại (" + errMsg + "). Đã giữ bản cũ.");
      }
      console.error("Lỗi cập nhật OTA:", err);
    });
  }

  function checkUpdate(isManual) {
    if (isChecking || isDownloading) return;

    if (GITHUB_REPO.indexOf("TEN_REPO_CUA_BAN") !== -1) {
      if (isManual && window.GameUI && window.GameUI.showToast) {
        window.GameUI.showToast("Chưa điền tên kho GitHub trong js/updater.js!");
      }
      return;
    }

    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      if (isManual && window.GameUI && window.GameUI.showToast) {
        window.GameUI.showToast("Không có kết nối mạng.");
      }
      return;
    }

    isChecking = true;
    if (isManual && window.GameUI && window.GameUI.showToast) {
      window.GameUI.showToast("Đang kiểm tra cập nhật...");
    }

    fetchVersionJson().then(function (remote) {
      isChecking = false;
      if (!remote || !remote.version) {
        if (isManual && window.GameUI && window.GameUI.showToast) {
          window.GameUI.showToast("Không đọc được thông tin phiên bản.");
        }
        return;
      }

      if (remote.minApkVersion && compareVersions(remote.minApkVersion, currentNativeVersion) > 0) {
        showApkRequiredModal(remote);
        return;
      }

      if (compareVersions(remote.version, currentWebVersion) > 0) {
        showOtaPromptModal(remote);
        return;
      }

      if (isManual && window.GameUI && window.GameUI.showToast) {
        window.GameUI.showToast("Bạn đang dùng phiên bản mới nhất (v" + currentWebVersion + ").");
      }
    }).catch(function () {
      isChecking = false;
      if (isManual && window.GameUI && window.GameUI.showToast) {
        window.GameUI.showToast("Không thể kiểm tra cập nhật (kiểm tra mạng hoặc GitHub Releases).");
      }
    });
  }

  function init() {
    bindElements();
    refreshVersionLabel();

    var plugin = getUpdaterPlugin();
    if (plugin && isNativeAndroid()) {
      try {
        plugin.notifyAppReady();
      } catch (e) {
        console.error("Lỗi notifyAppReady:", e);
      }

      Promise.resolve(plugin.current()).then(function (info) {
        if (info) {
          if (info.native) currentNativeVersion = String(info.native);
          if (info.bundle && info.bundle.version && info.bundle.version !== "builtin") {
            currentWebVersion = String(info.bundle.version);
          }
        }
        refreshVersionLabel();
        checkUpdate(false);
      }).catch(function () {
        refreshVersionLabel();
        checkUpdate(false);
      });
    } else {
      checkUpdate(false);
    }
  }

  return {
    init: init,
    checkUpdate: checkUpdate,
    getCurrentVersion: function () { return currentWebVersion; }
  };
})();
