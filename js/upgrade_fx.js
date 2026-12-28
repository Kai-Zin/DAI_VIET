// Hiệu ứng nâng cấp công trình: giàn giáo 3D vài giây, bụi xây dựng và ánh sáng vàng khi hoàn thành
window.UpgradeFX = (function () {
  var activeJobs = [];
  var completionBursts = [];

  // Tạo khung giàn giáo 3D (trụ sắt, thanh giằng ngang và sàn gỗ) bao quanh công trình
  function createScaffoldMesh(w, h, d) {
    var group = new THREE.Group();
    var poleMat = new THREE.MeshLambertMaterial({ color: 0x9aa0a6 });
    var plankMat = new THREE.MeshLambertMaterial({ color: 0xb58d58 });
    var wrapMat = new THREE.MeshLambertMaterial({
      color: 0x4b6b53,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide
    });

    var hw = w / 2 + 0.6;
    var hd = d / 2 + 0.6;

    // Các trụ đứng xung quanh 4 cạnh
    var poleGeo = new THREE.CylinderGeometry(0.08, 0.08, h + 1.2, 6);
    var xSteps = Math.max(2, Math.round(w / 3.5));
    var zSteps = Math.max(2, Math.round(d / 3.5));

    function addPole(px, pz) {
      var p = new THREE.Mesh(poleGeo, poleMat);
      p.position.set(px, (h + 1.2) / 2, pz);
      group.add(p);
    }

    for (var ix = 0; ix <= xSteps; ix++) {
      var px = -hw + (ix / xSteps) * (hw * 2);
      addPole(px, -hd);
      addPole(px, hd);
    }
    for (var iz = 1; iz < zSteps; iz++) {
      var pz = -hd + (iz / zSteps) * (hd * 2);
      addPole(-hw, pz);
      addPole(hw, pz);
    }

    // Các tầng giằng ngang & sàn gỗ công nhân
    var levels = Math.max(2, Math.floor(h / 2.2));
    for (var lv = 1; lv <= levels; lv++) {
      var y = (lv / levels) * h;

      var barFront = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.12, 0.12), poleMat);
      barFront.position.set(0, y, hd);
      group.add(barFront);

      var barBack = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.12, 0.12), poleMat);
      barBack.position.set(0, y, -hd);
      group.add(barBack);

      var barLeft = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, hd * 2), poleMat);
      barLeft.position.set(-hw, y, 0);
      group.add(barLeft);

      var barRight = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, hd * 2), poleMat);
      barRight.position.set(hw, y, 0);
      group.add(barRight);

      // Sàn ván gỗ phía trước & bên phải
      var plankF = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.9, 0.08, 0.55), plankMat);
      plankF.position.set(0, y + 0.06, hd - 0.15);
      group.add(plankF);
    }

    // Lưới che công trường bán trong suốt bao quanh
    var netGeo = new THREE.BoxGeometry(hw * 2.02, h * 0.85, hd * 2.02);
    var net = new THREE.Mesh(netGeo, wrapMat);
    net.position.set(0, h * 0.45, 0);
    group.add(net);

    return group;
  }

  // Tạo nhóm hạt bụi xây dựng bay nhẹ quanh chân công trình
  function createDustParticles(w, d) {
    var group = new THREE.Group();
    var geo = new THREE.DodecahedronGeometry(0.45, 0);
    var particles = [];

    for (var i = 0; i < 18; i++) {
      var mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xcfc4a8 : 0xb5aa8f,
        transparent: true,
        opacity: 0.65
      });
      var m = new THREE.Mesh(geo, mat);
      var angle = (i / 18) * Math.PI * 2;
      var rx = (w / 2 + 0.8) * (0.75 + Math.random() * 0.4);
      var rz = (d / 2 + 0.8) * (0.75 + Math.random() * 0.4);

      m.position.set(Math.cos(angle) * rx, Math.random() * 1.5, Math.sin(angle) * rz);
      group.add(m);

      particles.push({
        mesh: m,
        vx: Math.cos(angle) * (0.5 + Math.random() * 0.7),
        vy: 1.0 + Math.random() * 1.4,
        vz: Math.sin(angle) * (0.5 + Math.random() * 0.7),
        life: Math.random(),
        rx: rx,
        rz: rz,
        angle: angle
      });
    }

    return { group: group, particles: particles };
  }

  // Tạo vòng ánh sáng vàng + cột sáng nhẹ bừng lên khi hoàn thành nâng cấp
  function spawnCompletionLight(parentGroup, x, z, radius) {
    var fxGroup = new THREE.Group();
    fxGroup.position.set(x, 0.12, z);

    // Vòng sóng ánh sáng lan rộng trên mặt đất
    var ringGeo = new THREE.RingGeometry(radius * 0.45, radius * 0.72, 28);
    var ringMat = new THREE.MeshBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide
    });
    var ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    fxGroup.add(ring);

    // Trụ ánh sáng hoàn thành mờ dần
    var beamGeo = new THREE.CylinderGeometry(radius * 0.55, radius * 0.75, 11, 16, 1, true);
    var beamMat = new THREE.MeshBasicMaterial({
      color: 0xfff3b0,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide
    });
    var beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.y = 5.5;
    fxGroup.add(beam);

    // Đèn điểm hắt sáng vàng lên công trình mới
    var pointLight = new THREE.PointLight(0xffdf73, 2.2, radius * 3.5);
    pointLight.position.set(0, 5.5, 0);
    fxGroup.add(pointLight);

    parentGroup.add(fxGroup);
    completionBursts.push({
      parent: parentGroup,
      group: fxGroup,
      ring: ring,
      ringMat: ringMat,
      beam: beam,
      beamMat: beamMat,
      light: pointLight,
      elapsed: 0,
      duration: 1.35
    });
  }

  // Bắt đầu 1 tiến trình nâng cấp có giàn giáo và bụi
  function start(opts) {
    var parent = window.Engine3D.getWorldGroup();
    var w = opts.width || 12;
    var h = opts.height || 6;
    var d = opts.depth || 7;
    var x = opts.x || 0;
    var z = opts.z || 0;
    var duration = opts.duration || 2.4;

    var scaffold = createScaffoldMesh(w, h, d);
    scaffold.position.set(x, 0, z);
    parent.add(scaffold);

    var dust = createDustParticles(w, d);
    dust.group.position.set(x, 0, z);
    parent.add(dust.group);

    activeJobs.push({
      id: opts.id || "bld",
      parent: parent,
      scaffold: scaffold,
      dust: dust,
      x: x,
      z: z,
      radius: Math.max(w, d) * 0.75,
      elapsed: 0,
      duration: duration,
      onComplete: opts.onComplete
    });
  }

  // Kiểm tra công trình có đang trong quá trình dựng giàn giáo không
  function isUpgrading(id) {
    for (var i = 0; i < activeJobs.length; i++) {
      if (activeJobs[i].id === id) return true;
    }
    return false;
  }

  // Xóa sạch hiệu ứng (dùng khi dựng lại toàn cảnh / tải game)
  function clearAll() {
    for (var i = 0; i < activeJobs.length; i++) {
      var j = activeJobs[i];
      if (j.parent) {
        j.parent.remove(j.scaffold);
        j.parent.remove(j.dust.group);
      }
    }
    for (var k = 0; k < completionBursts.length; k++) {
      var b = completionBursts[k];
      if (b.parent) b.parent.remove(b.group);
    }
    activeJobs = [];
    completionBursts = [];
  }

  // Cập nhật hiệu ứng bụi, giàn giáo và ánh sáng mỗi khung hình
  function update(dtRealSec) {
    // 1. Cập nhật các công trình đang dựng giàn giáo
    for (var i = activeJobs.length - 1; i >= 0; i--) {
      var job = activeJobs[i];
      job.elapsed += dtRealSec;

      // Hiệu ứng bụi bay lên và xoay nhẹ
      var parts = job.dust.particles;
      for (var p = 0; p < parts.length; p++) {
        var pt = parts[p];
        pt.life += dtRealSec * 0.9;
        if (pt.life >= 1) {
          pt.life = 0;
          pt.mesh.position.set(Math.cos(pt.angle) * pt.rx, 0.2, Math.sin(pt.angle) * pt.rz);
        } else {
          pt.mesh.position.x += pt.vx * dtRealSec;
          pt.mesh.position.y += pt.vy * dtRealSec;
          pt.mesh.position.z += pt.vz * dtRealSec;
        }
        var sc = 0.5 + pt.life * 1.4;
        pt.mesh.scale.set(sc, sc, sc);
        pt.mesh.material.opacity = (1 - pt.life) * 0.6;
      }

      // Khi hết thời gian giàn giáo: tháo giàn giáo, gọi callback đổi hình, bật ánh sáng hoàn thành
      if (job.elapsed >= job.duration) {
        job.parent.remove(job.scaffold);
        job.parent.remove(job.dust.group);
        activeJobs.splice(i, 1);

        if (typeof job.onComplete === "function") {
          job.onComplete();
        }
        spawnCompletionLight(window.Engine3D.getWorldGroup(), job.x, job.z, job.radius);
      }
    }

    // 2. Cập nhật vòng ánh sáng hoàn thành lan rộng và mờ dần
    for (var k = completionBursts.length - 1; k >= 0; k--) {
      var burst = completionBursts[k];
      burst.elapsed += dtRealSec;
      var t = Math.min(1, burst.elapsed / burst.duration);

      var ringScale = 1 + t * 1.35;
      burst.ring.scale.set(ringScale, ringScale, 1);
      burst.ringMat.opacity = (1 - t) * 0.9;

      burst.beam.scale.set(1 + t * 0.35, 1 + t * 0.4, 1 + t * 0.35);
      burst.beamMat.opacity = (1 - t) * 0.45;
      burst.light.intensity = (1 - t) * 2.2;

      if (t >= 1) {
        burst.parent.remove(burst.group);
        completionBursts.splice(k, 1);
      }
    }
  }

  return {
    start: start,
    isUpgrading: isUpgrading,
    clearAll: clearAll,
    update: update
  };
})();