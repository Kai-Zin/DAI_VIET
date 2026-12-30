// Hệ thống Lính ghép khớp & 11 động tác chuẩn thực tế - Chế độ "Mặt Trận" (v1.0.22)
// - Đã sửa hoàn toàn 5 lỗi tư thế:
//   1. Nằm / Ngã nổi rõ trên mặt đất, không bị chìm nền
//   2. Cõng thương binh có đủ người thương binh vắt ngang vai (đầu, mũ, băng gạc trắng, tay chân)
//   3. Ném lựu đạn dùng tay trái vung ném (tay phải giữ súng), có quả lựu đạn 3D bay parabol & nổ
//   4. Ngắm bắn bù góc nòng súng chuẩn xác, súng chĩa thẳng ngang tầm mắt về phía trước
//   5. Khom tính đúng độ cao hông & góc gập gối, giày đặt sát mặt đất không bị chìm
window.FrontlineSoldiers = (function () {
  var mats = null;

  function makeCamoTex() {
    var c = document.createElement("canvas");
    c.width = 128; c.height = 128;
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#5c574d";
    ctx.fillRect(0, 0, 128, 128);
    var blobs = [
      ["#433f39", 18, 22, 26, 16], ["#746b5a", 72, 18, 30, 18],
      ["#383530", 98, 66, 24, 22], ["#6c6352", 34, 82, 28, 18],
      ["#49443c", 66, 102, 26, 16], ["#7d7564", 12, 108, 20, 14]
    ];
    for (var i = 0; i < blobs.length; i++) {
      ctx.fillStyle = blobs[i][0];
      ctx.beginPath();
      ctx.ellipse(blobs[i][1], blobs[i][2], blobs[i][3], blobs[i][4], i * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  function getMats() {
    if (mats) return mats;
    mats = {
      playerUniform: new THREE.MeshStandardMaterial({ color: 0x455936, roughness: 0.9 }),
      playerCommando: new THREE.MeshStandardMaterial({ color: 0x2f3e26, roughness: 0.92 }),
      playerPithHelmet: new THREE.MeshStandardMaterial({ color: 0x52643d, roughness: 0.88 }),
      enemyCamo: new THREE.MeshStandardMaterial({ map: makeCamoTex(), roughness: 0.92 }),
      enemyHelmet: new THREE.MeshStandardMaterial({ color: 0x464844, roughness: 0.72, metalness: 0.22 }),
      skin: new THREE.MeshStandardMaterial({ color: 0xd6a982, roughness: 0.85 }),
      boots: new THREE.MeshStandardMaterial({ color: 0x242220, roughness: 0.95 }),
      pack: new THREE.MeshStandardMaterial({ color: 0x4c4a39, roughness: 0.95 }),
      belt: new THREE.MeshStandardMaterial({ color: 0x332b22, roughness: 0.9 }),
      bandage: new THREE.MeshStandardMaterial({ color: 0xeae6dc, roughness: 0.92 }),
      gunMetal: new THREE.MeshStandardMaterial({ color: 0x2c3033, roughness: 0.6, metalness: 0.45 }),
      gunWood: new THREE.MeshStandardMaterial({ color: 0x6b472b, roughness: 0.85 }),
      rpgWarhead: new THREE.MeshStandardMaterial({ color: 0x3f4f32, roughness: 0.8 }),
      grenadeBody: new THREE.MeshStandardMaterial({ color: 0x3c4a2e, roughness: 0.7, metalness: 0.25 }),
      redBand: new THREE.MeshBasicMaterial({ color: 0xc82828 }),
      muzzleFlash: new THREE.MeshBasicMaterial({ color: 0xffd166 }),
      blastOrange: new THREE.MeshBasicMaterial({ color: 0xff7b1a, transparent: true, opacity: 0.85 }),
      shadow: new THREE.MeshBasicMaterial({ color: 0x090b0c, transparent: true, opacity: 0.36, depthWrite: false })
    };
    return mats;
  }

  function box(w, h, d, mat, x, y, z) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  function cyl(rt, rb, h, seg, mat, x, y, z) {
    var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 8), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true;
    return m;
  }

  function createWeapon(role, M) {
    var g = new THREE.Group();
    if (role === "at") {
      var tube = cyl(0.055, 0.055, 1.15, 8, M.gunMetal, 0, 0.08, 0.08);
      tube.rotation.x = Math.PI / 2;
      g.add(tube);
      var cone = cyl(0.02, 0.085, 0.26, 8, M.rpgWarhead, 0, 0.08, 0.72);
      cone.rotation.x = Math.PI / 2;
      g.add(cone);
    } else if (role === "mg") {
      g.add(box(0.08, 0.1, 0.56, M.gunMetal, 0, 0, 0.18));
      g.add(box(0.07, 0.09, 0.26, M.gunWood, 0, -0.02, -0.2));
      var bMg = cyl(0.022, 0.026, 0.55, 6, M.gunMetal, 0, 0.02, 0.68);
      bMg.rotation.x = Math.PI / 2;
      g.add(bMg);
      g.add(box(0.14, 0.12, 0.09, M.pack, 0.08, -0.05, 0.25));
    } else if (role === "commando" || role === "leader") {
      g.add(box(0.06, 0.09, 0.42, M.gunMetal, 0, 0, 0.16));
      var bSmg = cyl(0.018, 0.02, 0.24, 6, M.gunMetal, 0, 0.01, 0.46);
      bSmg.rotation.x = Math.PI / 2;
      g.add(bSmg);
      g.add(box(0.04, 0.15, 0.05, M.gunMetal, 0, -0.1, 0.24));
    } else {
      g.add(box(0.065, 0.085, 0.48, M.gunMetal, 0, 0, 0.18));
      g.add(box(0.06, 0.08, 0.24, M.gunWood, 0, -0.015, -0.16));
      var bRif = cyl(0.018, 0.022, 0.44, 6, M.gunMetal, 0, 0.015, 0.56);
      bRif.rotation.x = Math.PI / 2;
      g.add(bRif);
      g.add(box(0.04, 0.14, 0.05, M.gunMetal, 0, -0.1, 0.24));
    }
    var flash = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), M.muzzleFlash);
    flash.position.set(0, 0.02, role === "at" ? 0.92 : (role === "mg" ? 0.98 : 0.8));
    flash.visible = false;
    g.add(flash);
    g.userData.flash = flash;
    return g;
  }

  // Người thương binh vắt ngang vai (đủ thân, đầu, băng gạc trắng, tay & chân buông xuống)
  function createWoundedDummy(team, M) {
    var g = new THREE.Group();
    var uMat = team === "enemy" ? M.enemyCamo : M.playerUniform;
    // Thân thương binh nằm ngang trên vai
    g.add(box(0.68, 0.24, 0.34, uMat, 0, 0.06, 0));
    // Băng gạc trắng quấn quanh ngực để nhận ra ngay là thương binh
    g.add(box(0.22, 0.26, 0.36, M.bandage, 0.06, 0.06, 0));
    // Đầu + băng trắng ở bên trái
    g.add(cyl(0.12, 0.11, 0.22, 8, M.skin, -0.44, 0.06, 0.02));
    g.add(box(0.16, 0.09, 0.24, M.bandage, -0.44, 0.12, 0.02));
    // 2 tay buông thõng phía trước
    g.add(box(0.11, 0.44, 0.11, uMat, -0.22, -0.16, 0.22));
    g.add(box(0.11, 0.42, 0.11, uMat, 0.08, -0.16, 0.22));
    // 2 chân + giày buông phía bên phải
    g.add(box(0.13, 0.56, 0.13, uMat, 0.40, -0.22, -0.06));
    g.add(box(0.14, 0.11, 0.20, M.boots, 0.40, -0.52, -0.02));
    g.add(box(0.13, 0.54, 0.13, uMat, 0.42, -0.22, 0.12));
    g.add(box(0.14, 0.11, 0.20, M.boots, 0.42, -0.50, 0.16));
    g.visible = false;
    return g;
  }

  function createSoldier(opts) {
    var o = opts || {};
    var team = o.team === "enemy" ? "enemy" : "player";
    var role = o.role || "rifleman";
    var M = getMats();

    var root = new THREE.Group();
    root.position.set(o.x || 0, o.y || 0, o.z || 0);
    root.rotation.y = o.rotY || 0;

    var shadow = new THREE.Mesh(new THREE.CircleGeometry(0.55, 14), M.shadow);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.04;
    root.add(shadow);

    var rig = new THREE.Group();
    rig.scale.set(1.2, 1.2, 1.2);
    root.add(rig);

    var uMat = team === "enemy" ? M.enemyCamo : (role === "commando" ? M.playerCommando : M.playerUniform);

    var hips = new THREE.Group();
    hips.position.set(0, 0.88, 0);
    rig.add(hips);

    var torso = new THREE.Group();
    hips.add(torso);
    torso.add(box(0.38, 0.50, 0.22, uMat, 0, 0.25, 0));
    torso.add(box(0.40, 0.06, 0.24, M.belt, 0, 0.04, 0));
    torso.add(box(0.28, 0.34, 0.14, M.pack, 0, 0.26, -0.17));
    if (role === "leader") {
      torso.add(cyl(0.008, 0.01, 0.65, 5, M.gunMetal, -0.1, 0.62, -0.2));
      torso.add(box(0.41, 0.07, 0.23, M.redBand, 0, 0.38, 0));
    }

    // Thương binh vắt ngang vai (đặt cao trên 2 vai để thấy rõ)
    var woundedDummy = createWoundedDummy(team, M);
    woundedDummy.position.set(0, 0.58, -0.06);
    torso.add(woundedDummy);

    var head = new THREE.Group();
    head.position.set(0, 0.52, 0);
    torso.add(head);
    head.add(cyl(0.11, 0.10, 0.21, 8, M.skin, 0, 0.11, 0));
    if (team === "player") {
      head.add(cyl(0.14, 0.15, 0.11, 10, M.playerPithHelmet, 0, 0.23, 0));
      head.add(cyl(0.22, 0.23, 0.03, 12, M.playerPithHelmet, 0, 0.18, 0));
    } else {
      var helm = new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), M.enemyHelmet);
      helm.position.set(0, 0.18, 0);
      helm.castShadow = true;
      head.add(helm);
    }

    // Tay trái (dùng để đỡ súng & ném lựu đạn)
    var leftArm = new THREE.Group();
    leftArm.position.set(-0.24, 0.44, 0);
    leftArm.add(box(0.11, 0.28, 0.11, uMat, 0, -0.13, 0));
    var leftForearm = new THREE.Group();
    leftForearm.position.set(0, -0.26, 0);
    leftForearm.add(box(0.095, 0.26, 0.095, uMat, 0, -0.12, 0));
    leftForearm.add(box(0.08, 0.08, 0.08, M.skin, 0, -0.27, 0));
    // Quả lựu đạn cầm trên tay trái (chỉ hiện lúc chuẩn bị ném)
    var handGrenade = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), M.grenadeBody);
    handGrenade.position.set(0, -0.30, 0.05);
    handGrenade.visible = false;
    leftForearm.add(handGrenade);
    leftArm.add(leftForearm);
    torso.add(leftArm);

    // Tay phải (cầm súng)
    var rightArm = new THREE.Group();
    rightArm.position.set(0.24, 0.44, 0);
    rightArm.add(box(0.11, 0.28, 0.11, uMat, 0, -0.13, 0));
    var rightForearm = new THREE.Group();
    rightForearm.position.set(0, -0.26, 0);
    rightForearm.add(box(0.095, 0.26, 0.095, uMat, 0, -0.12, 0));
    rightForearm.add(box(0.08, 0.08, 0.08, M.skin, 0, -0.27, 0));
    rightArm.add(rightForearm);
    torso.add(rightArm);

    var weapon = createWeapon(role, M);
    weapon.position.set(-0.04, -0.26, 0.08);
    rightForearm.add(weapon);

    // Quả lựu đạn bay & chớp nổ gắn trong root (tọa độ cục bộ của lính)
    var flyingGrenade = new THREE.Mesh(new THREE.SphereGeometry(0.10, 8, 6), M.grenadeBody);
    flyingGrenade.castShadow = true;
    flyingGrenade.visible = false;
    root.add(flyingGrenade);

    var grenadeBlast = new THREE.Mesh(new THREE.SphereGeometry(0.85, 10, 8), M.blastOrange);
    grenadeBlast.visible = false;
    root.add(grenadeBlast);

    var leftLeg = new THREE.Group();
    leftLeg.position.set(-0.10, 0, 0);
    leftLeg.add(box(0.13, 0.44, 0.14, uMat, 0, -0.22, 0));
    var leftShin = new THREE.Group();
    leftShin.position.set(0, -0.44, 0);
    leftShin.add(box(0.11, 0.36, 0.12, uMat, 0, -0.18, 0));
    leftShin.add(box(0.12, 0.10, 0.20, M.boots, 0, -0.39, 0.04));
    leftLeg.add(leftShin);
    hips.add(leftLeg);

    var rightLeg = new THREE.Group();
    rightLeg.position.set(0.10, 0, 0);
    rightLeg.add(box(0.13, 0.44, 0.14, uMat, 0, -0.22, 0));
    var rightShin = new THREE.Group();
    rightShin.position.set(0, -0.44, 0);
    rightShin.add(box(0.11, 0.36, 0.12, uMat, 0, -0.18, 0));
    rightShin.add(box(0.12, 0.10, 0.20, M.boots, 0, -0.39, 0.04));
    rightLeg.add(rightShin);
    hips.add(rightLeg);

    return {
      root: root,
      team: team,
      role: role,
      state: "idle",
      phaseOffset: Math.random() * 6.28,
      parts: {
        hips: hips, torso: torso, head: head,
        leftArm: leftArm, leftForearm: leftForearm, handGrenade: handGrenade,
        rightArm: rightArm, rightForearm: rightForearm,
        leftLeg: leftLeg, leftShin: leftShin,
        rightLeg: rightLeg, rightShin: rightShin,
        weapon: weapon, woundedDummy: woundedDummy,
        flyingGrenade: flyingGrenade, grenadeBlast: grenadeBlast
      }
    };
  }

  function lerp(a, b, t) { return a + (b - a) * Math.min(1, t); }

  function updateSoldier(s, dt, elapsedSec) {
    var p = s.parts;
    var t = elapsedSec + s.phaseOffset;
    var k = Math.min(1, dt * 10);

    var hipY = 0.88, hipRx = 0, torsoRx = 0, headRx = 0, headRy = Math.sin(t * 0.9) * 0.22;
    var lArmRx = -0.35, lArmRz = 0.08, lForeRx = -0.6;
    var rArmRx = -0.45, rArmRz = -0.08, rForeRx = -0.55;
    var lLegRx = 0, lShinRx = 0, rLegRx = 0, rShinRx = 0;
    var wepRx = 1.0, showFlash = false, showWounded = false;
    var showHandGrenade = false;
    p.flyingGrenade.visible = false;
    p.grenadeBlast.visible = false;

    if (s.state === "idle") {
      hipY = 0.88 + Math.sin(t * 2.2) * 0.015;
      wepRx = -(rArmRx + rForeRx) + 0.25; // giữ súng hơi chúc nhẹ tự nhiên
    } else if (s.state === "walk") {
      var sw = Math.sin(t * 6.5);
      hipY = 0.87 + Math.abs(Math.cos(t * 6.5)) * 0.03;
      torsoRx = 0.08;
      lLegRx = sw * 0.55; lShinRx = Math.max(0, -sw * 0.5);
      rLegRx = -sw * 0.55; rShinRx = Math.max(0, sw * 0.5);
      lArmRx = -0.35 - sw * 0.25; rArmRx = -0.45 + sw * 0.2;
      wepRx = -(torsoRx + rArmRx + rForeRx) + 0.15;
    } else if (s.state === "run") {
      var rs = Math.sin(t * 11.5);
      hipY = 0.84 + Math.abs(Math.cos(t * 11.5)) * 0.05;
      torsoRx = 0.24;
      lLegRx = rs * 0.85; lShinRx = Math.max(0.15, -rs * 0.85);
      rLegRx = -rs * 0.85; rShinRx = Math.max(0.15, rs * 0.85);
      lArmRx = -0.6 - rs * 0.35; rArmRx = -0.6 + rs * 0.25;
      wepRx = -(torsoRx + rArmRx + rForeRx) + 0.15;
    } else if (s.state === "crouch") {
      // Lỗi 5 đã fix: tính đúng độ cao hông & góc gập gối để giày đặt sát mặt đất
      var cs = Math.sin(t * 5.2);
      hipY = 0.68 + Math.abs(Math.cos(t * 5.2)) * 0.025;
      torsoRx = 0.22;
      lLegRx = -0.82 + cs * 0.22; lShinRx = 1.28 - cs * 0.15;
      rLegRx = -0.82 - cs * 0.22; rShinRx = 1.28 + cs * 0.15;
      lArmRx = -1.05; lForeRx = -0.45;
      rArmRx = -1.15; rForeRx = -0.35;
      wepRx = -(torsoRx + rArmRx + rForeRx); // chĩa thẳng ngang phía trước
    } else if (s.state === "prone") {
      // Lỗi 1 đã fix: nâng hipY = 0.30 để toàn bộ người nổi rõ trên mặt đất
      hipY = 0.30;
      hipRx = Math.PI * 0.46;
      torsoRx = -0.24;
      headRx = -0.75;
      headRy = 0;
      lArmRx = -1.25; lForeRx = -0.4;
      rArmRx = -1.35; rForeRx = -0.3;
      lLegRx = 0.08; rLegRx = -0.08;
      wepRx = -(hipRx + torsoRx + rArmRx + rForeRx);
    } else if (s.state === "aim") {
      // Lỗi 4 đã fix: bù góc xoay tay + cẳng tay để nòng súng chĩa thẳng ngang tầm mắt
      var recoil = Math.sin(t * 14) > 0.82 ? 0.12 : 0;
      showFlash = recoil > 0;
      torsoRx = 0.06;
      lArmRx = -1.15; lForeRx = -0.42;
      rArmRx = -1.22 - recoil; rForeRx = -0.30;
      wepRx = -(torsoRx + rArmRx + rForeRx); // tổng góc súng = 0 -> ngang tuyệt đối về +Z
      headRy = 0;
    } else if (s.state === "reload") {
      var cyc = (t * 1.4) % 1;
      torsoRx = 0.14;
      rArmRx = -0.85; rForeRx = -0.6;
      lArmRx = cyc < 0.5 ? -0.35 : -1.05;
      lForeRx = cyc < 0.5 ? -0.85 : -0.5;
      wepRx = -(torsoRx + rArmRx + rForeRx) + 0.3;
    } else if (s.state === "grenade") {
      // Lỗi 3 đã fix: tay phải giữ súng ngang hông, tay trái vung ném lựu đạn thật bay parabol & nổ
      var gCyc = (t * 0.55) % 1; // chu kỳ ~1.8s
      rArmRx = -0.55; rForeRx = -0.55;
      wepRx = -(torsoRx + rArmRx + rForeRx) + 0.2;
      if (gCyc < 0.35) {
        // Vung tay trái ra sau cầm lựu đạn
        var wT = gCyc / 0.35;
        torsoRx = -0.15 * wT;
        lArmRx = lerp(-0.4, -2.75, wT);
        lForeRx = -0.35;
        showHandGrenade = true;
      } else if (gCyc < 0.82) {
        // Ném mạnh về trước, quả lựu đạn bay theo parabol ra xa 7m
        var fT = (gCyc - 0.35) / 0.47;
        torsoRx = 0.22 * (1 - fT * 0.5);
        lArmRx = -0.45; lForeRx = -0.2;
        p.flyingGrenade.visible = true;
        p.flyingGrenade.position.set(-0.25, 1.55 + Math.sin(fT * Math.PI) * 2.6 - fT * 1.35, 0.4 + fT * 7.2);
      } else {
        // Nổ lựu đạn tại điểm rơi
        var bT = (gCyc - 0.82) / 0.18;
        p.grenadeBlast.visible = true;
        p.grenadeBlast.position.set(-0.25, 0.45, 7.6);
        var bSc = 0.5 + bT * 1.4;
        p.grenadeBlast.scale.set(bSc, bSc, bSc);
      }
    } else if (s.state === "carry") {
      // Lỗi 2 đã fix: hiện rõ người thương binh vắt ngang vai + dáng đi khom nặng
      showWounded = true;
      var cw = Math.sin(t * 5.0);
      hipY = 0.80 + Math.abs(Math.cos(t * 5.0)) * 0.03;
      torsoRx = 0.22;
      lLegRx = cw * 0.42; lShinRx = Math.max(0.1, -cw * 0.42);
      rLegRx = -cw * 0.42; rShinRx = Math.max(0.1, cw * 0.42);
      lArmRx = -1.65; lForeRx = -0.75; // tay trái ôm giữ thương binh
      rArmRx = -1.65; rForeRx = -0.75; // tay phải đỡ chân thương binh
      wepRx = 1.6;
    } else if (s.state === "surrender") {
      hipY = 0.86;
      lArmRx = -2.85; lArmRz = 0.25; lForeRx = -0.15;
      rArmRx = -2.85; rArmRz = -0.25; rForeRx = -0.15;
      wepRx = 2.6;
      headRy = Math.sin(t * 2.5) * 0.35;
    } else if (s.state === "fall") {
      // Lỗi 1 đã fix: nâng hipY = 0.28 để người ngã ngửa nằm hẳn trên mặt đất
      hipY = 0.28;
      hipRx = -Math.PI * 0.46;
      lArmRx = -0.45; lArmRz = 0.75;
      rArmRx = -0.35; rArmRz = -0.85;
      lLegRx = 0.12; rLegRx = -0.10;
      headRy = 0.28;
      wepRx = 0.6;
    }

    p.hips.position.y = lerp(p.hips.position.y, hipY, k);
    p.hips.rotation.x = lerp(p.hips.rotation.x, hipRx, k);
    p.torso.rotation.x = lerp(p.torso.rotation.x, torsoRx, k);
    p.head.rotation.x = lerp(p.head.rotation.x, headRx, k);
    p.head.rotation.y = lerp(p.head.rotation.y, headRy, k);
    p.leftArm.rotation.x = lerp(p.leftArm.rotation.x, lArmRx, k);
    p.leftArm.rotation.z = lerp(p.leftArm.rotation.z, lArmRz, k);
    p.leftForearm.rotation.x = lerp(p.leftForearm.rotation.x, lForeRx, k);
    p.rightArm.rotation.x = lerp(p.rightArm.rotation.x, rArmRx, k);
    p.rightArm.rotation.z = lerp(p.rightArm.rotation.z, rArmRz, k);
    p.rightForearm.rotation.x = lerp(p.rightForearm.rotation.x, rForeRx, k);
    p.leftLeg.rotation.x = lerp(p.leftLeg.rotation.x, lLegRx, k);
    p.leftShin.rotation.x = lerp(p.leftShin.rotation.x, lShinRx, k);
    p.rightLeg.rotation.x = lerp(p.rightLeg.rotation.x, rLegRx, k);
    p.rightShin.rotation.x = lerp(p.rightShin.rotation.x, rShinRx, k);
    p.weapon.rotation.x = lerp(p.weapon.rotation.x, wepRx, k);
    p.woundedDummy.visible = showWounded;
    p.handGrenade.visible = showHandGrenade;
    if (p.weapon.userData && p.weapon.userData.flash) {
      p.weapon.userData.flash.visible = showFlash;
    }
  }

  return {
    createSoldier: createSoldier,
    updateSoldier: updateSoldier
  };
})();
