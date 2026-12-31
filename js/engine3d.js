// Động cơ 3D: hỗ trợ cả góc nhìn Isometric (Quân khu & Trận đánh),
// góc nhìn THẲNG ĐỨNG từ trên xuống (Bản đồ thế giới) và góc nhìn 3D nghiêng song song cạnh màn hình (Mặt Trận),
// hỗ trợ chế độ phủ kín màn hình (coverBounds), ACESFilmicToneMapping tùy chọn riêng cho Mặt Trận,
// mặc định Đồ họa Cao (pixelRatio <= 2), rung camera và giải phóng bộ nhớ GPU an toàn
window.Engine3D = (function () {
  var scene = null;
  var camera = null;
  var renderer = null;
  var worldGroup = null;
  var dirLight = null;
  var hemiLight = null;

  var container = null;
  var frustumSize = 46;
  var camDist = 95;
  var camTarget = new THREE.Vector3(0, 0, 0);

  var isTopDown = false;
  var aligned3D = false;
  var coverBounds = false;
  var fitFullMap = false;
  var ALIGNED_SIN_TILT = 0.95 / Math.sqrt(0.95 * 0.95 + 1.15 * 1.15);

  var groundHalfX = 180;
  var groundHalfZ = 180;
  var maxPanX = 85;
  var maxPanZ = 85;
  var baseSpanX = 160;
  var baseSpanY = 92;
  var minZoom = 0.5;
  var maxZoom = 2.6;

  var shakeTime = 0;
  var shakeDuration = 0;
  var shakeIntensity = 0;

  var isPointerDown = false;
  var dragMoved = 0;
  var lastPos = { x: 0, y: 0 };
  var pinchStartDist = 0;
  var pinchStartZoom = 1;
  var isPinching = false;
  var tapCallback = null;

  var raycaster = new THREE.Raycaster();
  var ndc = new THREE.Vector2();
  var groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  var HIGH_PRESET = {
    antialias: true,
    shadows: true,
    shadowMapSize: 2048,
    pixelRatioCap: 2
  };

  function getViewportSize() {
    var w = (container && container.clientWidth) ? container.clientWidth : window.innerWidth;
    var h = (container && container.clientHeight) ? container.clientHeight : window.innerHeight;
    return {
      width: Math.max(1, w),
      height: Math.max(1, h)
    };
  }

  function init(containerId) {
    container = document.getElementById(containerId);

    if (window.ZoneGround && window.ZoneGround.LAYOUT) {
      var gh = window.ZoneGround.LAYOUT.GROUND_SIZE / 2;
      groundHalfX = gh;
      groundHalfZ = gh;
    }

    var vp = getViewportSize();

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x55633e);

    var aspect = vp.width / vp.height;
    camera = new THREE.OrthographicCamera(
      (-frustumSize * aspect) / 2,
      (frustumSize * aspect) / 2,
      frustumSize / 2,
      -frustumSize / 2,
      -1000,
      2500
    );

    recalcZoomLimits();
    camera.zoom = Math.max(minZoom, 1.05);
    updateCameraPosition();

    renderer = new THREE.WebGLRenderer({
      antialias: HIGH_PRESET.antialias,
      powerPreference: "high-performance"
    });
    renderer.setSize(vp.width, vp.height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, HIGH_PRESET.pixelRatioCap));
    renderer.shadowMap.enabled = HIGH_PRESET.shadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    worldGroup = new THREE.Group();
    scene.add(worldGroup);

    setupLights();
    bindEvents();
  }

  function applyGraphicsQuality() {
    if (!renderer) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, HIGH_PRESET.pixelRatioCap));
    renderer.shadowMap.enabled = HIGH_PRESET.shadows;
    if (dirLight) dirLight.castShadow = HIGH_PRESET.shadows;
    renderer.shadowMap.needsUpdate = true;
  }

  function configureView(opts) {
    if (!opts) return;

    isTopDown = Boolean(opts.topDown);
    aligned3D = Boolean(opts.aligned3D);
    coverBounds = Boolean(opts.coverBounds);
    fitFullMap = Boolean(opts.fitFullMap);

    if (typeof opts.background === "number" && scene) {
      scene.background = new THREE.Color(opts.background);
    }
    if (typeof opts.groundHalf === "number") {
      groundHalfX = opts.groundHalf;
      groundHalfZ = opts.groundHalf;
    }
    if (typeof opts.groundHalfX === "number") groundHalfX = opts.groundHalfX;
    if (typeof opts.groundHalfZ === "number") groundHalfZ = opts.groundHalfZ;

    if (typeof opts.maxPanRadius === "number") {
      maxPanX = opts.maxPanRadius;
      maxPanZ = opts.maxPanRadius;
    }
    if (typeof opts.maxPanX === "number") maxPanX = opts.maxPanX;
    if (typeof opts.maxPanZ === "number") maxPanZ = opts.maxPanZ;

    if (typeof opts.baseSpanX === "number") baseSpanX = opts.baseSpanX;
    if (typeof opts.baseSpanY === "number") baseSpanY = opts.baseSpanY;
    if (typeof opts.maxZoom === "number") maxZoom = opts.maxZoom;
    if (typeof opts.minZoom === "number") minZoom = opts.minZoom;

    if (camera) {
      camera.near = typeof opts.camNear === "number" ? opts.camNear : -1000;
      camera.far = typeof opts.camFar === "number" ? opts.camFar : 2500;
    }

    // ToneMapping & ánh nắng tùy chọn riêng cho bản đồ Mặt Trận (tự trả về mặc định ở các chế độ khác)
    if (renderer) {
      if (opts.acesToneMapping) {
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = typeof opts.toneExposure === "number" ? opts.toneExposure : 1.06;
      } else {
        renderer.toneMapping = THREE.NoToneMapping;
        renderer.toneMappingExposure = 1.0;
      }
    }
    if (dirLight) {
      dirLight.intensity = typeof opts.sunIntensity === "number" ? opts.sunIntensity : 0.98;
      if (opts.sunPos) {
        dirLight.position.set(opts.sunPos.x, opts.sunPos.y, opts.sunPos.z);
      } else {
        dirLight.position.set(110, 92, 68);
      }
      if (typeof opts.shadowRange === "number" && dirLight.shadow && dirLight.shadow.camera) {
        var sd = opts.shadowRange;
        dirLight.shadow.camera.left = -sd; dirLight.shadow.camera.right = sd;
        dirLight.shadow.camera.top = sd; dirLight.shadow.camera.bottom = -sd;
        dirLight.shadow.camera.far = Math.max(280, sd * 3.5);
        dirLight.shadow.camera.updateProjectionMatrix();
      }
    }
    if (hemiLight) {
      hemiLight.intensity = typeof opts.hemiIntensity === "number" ? opts.hemiIntensity : 0.72;
      if (typeof opts.hemiSky === "number") hemiLight.color.setHex(opts.hemiSky);
      else hemiLight.color.setHex(0xf6f0dc);
      if (typeof opts.hemiGround === "number") hemiLight.groundColor.setHex(opts.hemiGround);
      else hemiLight.groundColor.setHex(0x4a523c);
    }

    if (scene) {
      if (opts.fogColor && opts.fogDensity) {
        scene.fog = new THREE.FogExp2(opts.fogColor, opts.fogDensity);
      } else {
        scene.fog = null;
      }
    }

    onResize();

    if (typeof opts.zoom === "number" && camera) {
      camera.zoom = Math.max(minZoom, Math.min(maxZoom, opts.zoom));
    }
    if (opts.target && typeof opts.target.x === "number" && typeof opts.target.z === "number") {
      camTarget.set(opts.target.x, 0, opts.target.z);
    }
    updateCameraPosition();
  }

  function recalcZoomLimits() {
    var vp = getViewportSize();
    var aspect = vp.width / vp.height;

    if (coverBounds) {
      var coverZoomX = (frustumSize * aspect) / Math.max(1, groundHalfX * 2);
      var effZ = aligned3D ? (groundHalfZ * 2 * ALIGNED_SIN_TILT) : (groundHalfZ * 2);
      var coverZoomY = frustumSize / Math.max(1, effZ);
      minZoom = Math.max(coverZoomX, coverZoomY);
      if (maxZoom < minZoom) {
        maxZoom = minZoom * 3.0;
      }
    } else if (fitFullMap) {
      var fmW = (frustumSize * aspect) / Math.max(1, baseSpanX);
      var fmH = frustumSize / Math.max(1, baseSpanY);
      minZoom = Math.max(0.035, Math.min(0.95, Math.min(fmW, fmH)));
    } else {
      var fitWidthZoom = (frustumSize * aspect) / baseSpanX;
      var fitHeightZoom = frustumSize / baseSpanY;
      var minFloor = isTopDown ? 0.16 : 0.14;
      minZoom = Math.max(minFloor, Math.min(0.95, Math.min(fitWidthZoom, fitHeightZoom)));
    }

    if (camera) {
      camera.zoom = Math.max(minZoom, Math.min(maxZoom, camera.zoom));
    }
  }

  function getDynamicPanLimits() {
    var vp = getViewportSize();
    var aspect = vp.width / vp.height;
    var zoom = camera ? camera.zoom : 1;
    var halfW = (frustumSize * aspect) / (2 * zoom);
    var halfH = frustumSize / (2 * zoom);

    if (isTopDown) {
      var limX = Math.max(0, Math.min(maxPanX, groundHalfX - halfW));
      var limZ = Math.max(0, Math.min(maxPanZ, groundHalfZ - halfH));
      return { x: limX, z: limZ };
    }
    if (aligned3D) {
      var aHalfZ = halfH / ALIGNED_SIN_TILT;
      var aLimX = Math.max(0, Math.min(maxPanX, groundHalfX - halfW));
      var aLimZ = Math.max(0, Math.min(maxPanZ, groundHalfZ - aHalfZ));
      return { x: aLimX, z: aLimZ };
    }

    if (fitFullMap) {
      var panRatio = Math.max(0, Math.min(1, (zoom - minZoom) / Math.max(0.05, minZoom * 2.0)));
      return { x: maxPanX * panRatio, z: maxPanZ * panRatio };
    }
    var reach = halfW * 0.7071 + halfH * 1.32;
    var safeLimit = groundHalfX - reach - 6;
    var isoLim = Math.max(0, Math.min(maxPanX, safeLimit));
    return { x: isoLim, z: isoLim };
  }

  function setupLights() {
    hemiLight = new THREE.HemisphereLight(0xf6f0dc, 0x4a523c, 0.72);
    hemiLight.position.set(0, 80, 0);
    scene.add(hemiLight);

    dirLight = new THREE.DirectionalLight(0xfff1d6, 0.98);
    dirLight.position.set(110, 92, 68);
    dirLight.castShadow = HIGH_PRESET.shadows;
    dirLight.shadow.mapSize.width = HIGH_PRESET.shadowMapSize;
    dirLight.shadow.mapSize.height = HIGH_PRESET.shadowMapSize;
    dirLight.shadow.camera.near = 10;
    dirLight.shadow.camera.far = 280;

    var d = 76;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    dirLight.shadow.bias = -0.0004;
    scene.add(dirLight);
  }

  function updateCameraPosition() {
    if (!camera) return;
    var limits = getDynamicPanLimits();
    camTarget.x = Math.max(-limits.x, Math.min(limits.x, camTarget.x));
    camTarget.z = Math.max(-limits.z, Math.min(limits.z, camTarget.z));

    var sx = 0;
    var sy = 0;
    var sz = 0;
    if (shakeTime > 0 && shakeDuration > 0) {
      var decay = shakeTime / shakeDuration;
      var mag = shakeIntensity * decay;
      sx = (Math.random() - 0.5) * mag;
      sy = (Math.random() - 0.5) * mag * 0.6;
      sz = (Math.random() - 0.5) * mag;
    }

    if (isTopDown) {
      camera.up.set(0, 0, -1);
      camera.position.set(camTarget.x + sx, camDist * 1.6 + sy, camTarget.z + sz);
      camera.lookAt(camTarget.x + sx, 0, camTarget.z + sz);
    } else if (aligned3D) {
      camera.up.set(0, 1, 0);
      camera.position.set(camTarget.x + sx, camDist * 0.95 + sy, camTarget.z + camDist * 1.15 + sz);
      camera.lookAt(camTarget.x + sx * 0.4, 0, camTarget.z + sz * 0.4);
    } else {
      camera.up.set(0, 1, 0);
      camera.position.set(camTarget.x + camDist + sx, camDist * 0.92 + sy, camTarget.z + camDist + sz);
      camera.lookAt(camTarget.x + sx * 0.4, 0, camTarget.z + sz * 0.4);
    }
    camera.updateProjectionMatrix();
  }

  function shake(intensity, duration) {
    var newMag = intensity || 0.6;
    var newDur = duration || 0.25;
    if (newMag >= shakeIntensity || shakeTime <= 0) {
      shakeIntensity = newMag;
      shakeDuration = newDur;
      shakeTime = newDur;
    }
  }

  function updateCamera(dtRealSec) {
    if (shakeTime > 0) {
      shakeTime = Math.max(0, shakeTime - (dtRealSec || 0.016));
      updateCameraPosition();
    }
  }

  function panByPixels(dx, dy) {
    var vp = getViewportSize();
    var unitsPerPx = (frustumSize / camera.zoom) / vp.height;
    if (isTopDown) {
      camTarget.x -= dx * unitsPerPx;
      camTarget.z -= dy * unitsPerPx;
    } else if (aligned3D) {
      camTarget.x -= dx * unitsPerPx;
      camTarget.z -= (dy / ALIGNED_SIN_TILT) * unitsPerPx;
    } else {
      var invSqrt2 = 0.7071;
      camTarget.x += (-dx * invSqrt2 - dy * invSqrt2 * 1.65) * unitsPerPx;
      camTarget.z += (dx * invSqrt2 - dy * invSqrt2 * 1.65) * unitsPerPx;
    }
    updateCameraPosition();
  }

  function applyZoom(newZoom) {
    if (!camera) return;
    camera.zoom = Math.max(minZoom, Math.min(maxZoom, newZoom));
    updateCameraPosition();
  }

  function getTouchDistance(t1, t2) {
    var dx = t1.clientX - t2.clientX;
    var dy = t1.clientY - t2.clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function bindEvents() {
    var dom = renderer.domElement;

    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", function () {
      setTimeout(onResize, 120);
    });
    if (window.visualViewport && window.visualViewport.addEventListener) {
      window.visualViewport.addEventListener("resize", onResize);
    }

    dom.addEventListener("touchstart", onTouchStart, { passive: false });
    dom.addEventListener("touchmove", onTouchMove, { passive: false });
    dom.addEventListener("touchend", onTouchEnd, { passive: false });
    dom.addEventListener("touchcancel", onTouchEnd, { passive: false });

    dom.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    dom.addEventListener("wheel", onWheel, { passive: false });
  }

  function onResize() {
    if (!camera || !renderer) return;
    var vp = getViewportSize();
    var aspect = vp.width / vp.height;
    camera.left = (-frustumSize * aspect) / 2;
    camera.right = (frustumSize * aspect) / 2;
    camera.top = frustumSize / 2;
    camera.bottom = -frustumSize / 2;

    renderer.setSize(vp.width, vp.height);
    recalcZoomLimits();
    updateCameraPosition();
  }

  function onTouchStart(e) {
    e.preventDefault();
    if (e.touches.length === 1) {
      isPinching = false;
      isPointerDown = true;
      dragMoved = 0;
      lastPos.x = e.touches[0].clientX;
      lastPos.y = e.touches[0].clientY;
    } else if (e.touches.length === 2) {
      isPinching = true;
      isPointerDown = false;
      pinchStartDist = getTouchDistance(e.touches[0], e.touches[1]);
      pinchStartZoom = camera.zoom;
    }
  }

  function onTouchMove(e) {
    e.preventDefault();
    if (e.touches.length === 1 && isPointerDown && !isPinching) {
      var tx = e.touches[0].clientX;
      var ty = e.touches[0].clientY;
      var dx = tx - lastPos.x;
      var dy = ty - lastPos.y;
      lastPos.x = tx;
      lastPos.y = ty;
      dragMoved += Math.abs(dx) + Math.abs(dy);
      panByPixels(dx, dy);
    } else if (e.touches.length === 2 && isPinching && pinchStartDist > 0) {
      var curDist = getTouchDistance(e.touches[0], e.touches[1]);
      applyZoom(pinchStartZoom * (curDist / pinchStartDist));
    }
  }

  function onTouchEnd(e) {
    e.preventDefault();
    if (isPointerDown && !isPinching && dragMoved < 12 && e.changedTouches.length > 0) {
      var t = e.changedTouches[0];
      handleTap(t.clientX, t.clientY);
    }
    if (e.touches.length === 0) {
      isPointerDown = false;
      isPinching = false;
    } else if (e.touches.length === 1) {
      isPinching = false;
      isPointerDown = true;
      dragMoved = 999;
      lastPos.x = e.touches[0].clientX;
      lastPos.y = e.touches[0].clientY;
    }
  }

  function onMouseDown(e) {
    if (e.button !== 0) return;
    isPointerDown = true;
    dragMoved = 0;
    lastPos.x = e.clientX;
    lastPos.y = e.clientY;
  }

  function onMouseMove(e) {
    if (!isPointerDown) return;
    var dx = e.clientX - lastPos.x;
    var dy = e.clientY - lastPos.y;
    lastPos.x = e.clientX;
    lastPos.y = e.clientY;
    dragMoved += Math.abs(dx) + Math.abs(dy);
    panByPixels(dx, dy);
  }

  function onMouseUp(e) {
    if (!isPointerDown || e.button !== 0) return;
    isPointerDown = false;
    if (dragMoved < 8) {
      handleTap(e.clientX, e.clientY);
    }
  }

  function onWheel(e) {
    e.preventDefault();
    var delta = Math.max(-180, Math.min(180, e.deltaY));
    var factor = Math.pow(0.9985, delta);
    applyZoom(camera.zoom * factor);
  }

  function handleTap(clientX, clientY) {
    if (!tapCallback || !renderer) return;
    var rect = renderer.domElement.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    ndc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);

    var hits = raycaster.intersectObjects(worldGroup.children, true);
    var groundPoint = new THREE.Vector3();
    raycaster.ray.intersectPlane(groundPlane, groundPoint);
    tapCallback(hits, groundPoint);
  }

  function disposeMaterialSafe(mat) {
    if (!mat) return;
    if (mat.map && mat.map.userData && mat.map.userData.disposable && mat.map.dispose) {
      mat.map.dispose();
    }
    if (!(mat.userData && mat.userData.shared) && mat.dispose) {
      mat.dispose();
    }
  }

  function disposeObject3D(root) {
    if (!root || !root.traverse) return;
    root.traverse(function (obj) {
      if (obj.geometry && !(obj.geometry.userData && obj.geometry.userData.shared) && obj.geometry.dispose) {
        obj.geometry.dispose();
      }
      if (obj.material) {
        if (Array.isArray(obj.material)) {
          for (var i = 0; i < obj.material.length; i++) {
            disposeMaterialSafe(obj.material[i]);
          }
        } else {
          disposeMaterialSafe(obj.material);
        }
      }
    });
  }

  function clearWorldGroup() {
    while (worldGroup.children.length > 0) {
      var child = worldGroup.children[0];
      worldGroup.remove(child);
      disposeObject3D(child);
    }
    if (renderer && renderer.renderLists && renderer.renderLists.dispose) {
      renderer.renderLists.dispose();
    }
  }

  function setCameraTarget(x, z) {
    camTarget.set(x, 0, z);
    updateCameraPosition();
  }

  function setZoom(z) {
    applyZoom(z);
  }

  function setClickHandler(fn) {
    tapCallback = fn;
  }

  function render() {
    if (renderer && scene && camera) {
      renderer.render(scene, camera);
    }
  }

  return {
    init: init,
    render: render,
    updateCamera: updateCamera,
    applyGraphicsQuality: applyGraphicsQuality,
    configureView: configureView,
    shake: shake,
    isTopDownView: function () { return isTopDown; },
    getScene: function () { return scene; },
    getCamera: function () { return camera; },
    getCameraTarget: function () { return camTarget; },
    getLights: function () { return { dir: dirLight, hemi: hemiLight }; },
    getWorldGroup: function () { return worldGroup; },
    disposeObject3D: disposeObject3D,
    clearWorldGroup: clearWorldGroup,
    setCameraTarget: setCameraTarget,
    setZoom: setZoom,
    getMinZoom: function () { return minZoom; },
    setClickHandler: setClickHandler
  };
})();