// Vẽ 17 công trình biểu tượng quốc gia bằng Canvas 2D (offline 100%, góc nhìn nghiêng nhẹ 2.5D,
// nét đậm rõ ràng cả khi thu nhỏ và đặt phẳng trên Bản đồ thế giới)
window.WorldLandmarks = (function () {
  var textureCache = {};

  function drawRoundedBaseShadow(ctx, cx, cy, rx, ry) {
    ctx.save();
    ctx.fillStyle = "rgba(8, 15, 26, 0.45)";
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function strokeAndFill(ctx, fill, stroke, lineW) {
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineW || 3.2;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.stroke();
    }
  }

  // 1. Việt Nam: Chùa Một Cột (hồ sen, trụ đá đơn, đài gỗ vuông, mái cong đỏ và bậc thang)
  function drawVietnam(ctx) {
    drawRoundedBaseShadow(ctx, 80, 138, 54, 13);

    // Hồ nước vuông nhìn nghiêng
    ctx.beginPath();
    ctx.moveTo(26, 130);
    ctx.lineTo(80, 116);
    ctx.lineTo(134, 130);
    ctx.lineTo(80, 145);
    ctx.closePath();
    strokeAndFill(ctx, "#2b8cbe", "#e2e8f0", 3);

    // Lá sen nhỏ trên mặt hồ
    ctx.fillStyle = "#4ade80";
    var pads = [[52, 131], [106, 132], [74, 138], [94, 125]];
    for (var i = 0; i < pads.length; i++) {
      ctx.beginPath();
      ctx.ellipse(pads[i][0], pads[i][1], 6, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Trụ đá tròn ở giữa
    ctx.beginPath();
    ctx.rect(71, 82, 18, 46);
    strokeAndFill(ctx, "#cbd5e1", "#1e293b", 3);

    // Hệ khung kèo gỗ đỡ đài sen
    ctx.beginPath();
    ctx.moveTo(52, 78);
    ctx.lineTo(108, 78);
    ctx.lineTo(92, 92);
    ctx.lineTo(68, 92);
    ctx.closePath();
    strokeAndFill(ctx, "#92400e", "#1e293b", 2.8);

    // Cầu thang dẫn lên bên trái
    ctx.beginPath();
    ctx.moveTo(36, 126);
    ctx.lineTo(60, 82);
    ctx.lineTo(67, 86);
    ctx.lineTo(44, 129);
    ctx.closePath();
    strokeAndFill(ctx, "#d6d3d1", "#1e293b", 2.5);

    // Thân chùa gỗ sơn đỏ vàng
    ctx.beginPath();
    ctx.rect(52, 54, 56, 25);
    strokeAndFill(ctx, "#b45309", "#1e293b", 3);
    ctx.fillStyle = "#fde047";
    ctx.fillRect(68, 60, 24, 17);

    // Mái ngói đỏ đầu đao cong vút
    ctx.beginPath();
    ctx.moveTo(30, 56);
    ctx.quadraticCurveTo(45, 52, 80, 30);
    ctx.quadraticCurveTo(115, 52, 130, 56);
    ctx.quadraticCurveTo(116, 61, 108, 58);
    ctx.lineTo(52, 58);
    ctx.quadraticCurveTo(44, 61, 30, 56);
    ctx.closePath();
    strokeAndFill(ctx, "#dc2626", "#1e293b", 3.2);

    // Đỉnh bờ nóc vàng
    ctx.beginPath();
    ctx.arc(80, 28, 4.5, 0, Math.PI * 2);
    strokeAndFill(ctx, "#facc15", "#1e293b", 2);
  }

  // 2. Trung Quốc: Vạn Lý Trường Thành (tháp canh gạch đá + tường thành uốn lượn có lỗ châu mai)
  function drawChina(ctx) {
    drawRoundedBaseShadow(ctx, 82, 136, 58, 14);

    // Thân tường thành uốn chéo phía sau
    ctx.beginPath();
    ctx.moveTo(92, 92);
    ctx.quadraticCurveTo(122, 82, 146, 56);
    ctx.lineTo(146, 82);
    ctx.quadraticCurveTo(122, 108, 92, 118);
    ctx.closePath();
    strokeAndFill(ctx, "#94a3b8", "#1e293b", 3);

    // Thân tường thành phía trước bên trái
    ctx.beginPath();
    ctx.moveTo(14, 110);
    ctx.quadraticCurveTo(36, 116, 56, 104);
    ctx.lineTo(56, 130);
    ctx.quadraticCurveTo(34, 140, 14, 132);
    ctx.closePath();
    strokeAndFill(ctx, "#cbd5e1", "#1e293b", 3);

    // Tháp canh chính ở trung tâm (nhìn nghiêng 3D)
    ctx.beginPath();
    ctx.moveTo(50, 128);
    ctx.lineTo(56, 66);
    ctx.lineTo(94, 66);
    ctx.lineTo(100, 128);
    ctx.closePath();
    strokeAndFill(ctx, "#d6d3d1", "#1e293b", 3.4);

    // Mặt hông tối hơn tạo khối 3D
    ctx.beginPath();
    ctx.moveTo(94, 66);
    ctx.lineTo(110, 58);
    ctx.lineTo(114, 118);
    ctx.lineTo(100, 128);
    ctx.closePath();
    strokeAndFill(ctx, "#9ca3af", "#1e293b", 3);

    // Lỗ châu mai trên đỉnh tháp
    for (var m = 0; m < 4; m++) {
      ctx.beginPath();
      ctx.rect(55 + m * 11, 55, 7, 12);
      strokeAndFill(ctx, "#e5e7eb", "#1e293b", 2.4);
    }

    // Cửa vòm đen của tháp canh
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.arc(75, 104, 9, Math.PI, 0);
    ctx.lineTo(84, 128);
    ctx.lineTo(66, 128);
    ctx.closePath();
    ctx.fill();
  }

  // 3. Nhật Bản: Núi Phú Sĩ phủ tuyết trắng và cổng Torii đỏ phía trước
  function drawJapan(ctx) {
    drawRoundedBaseShadow(ctx, 80, 138, 60, 13);

    // Thân núi Phú Sĩ xanh lam
    ctx.beginPath();
    ctx.moveTo(12, 126);
    ctx.quadraticCurveTo(50, 92, 66, 42);
    ctx.lineTo(94, 42);
    ctx.quadraticCurveTo(110, 92, 148, 126);
    ctx.closePath();
    strokeAndFill(ctx, "#3b82f6", "#1e293b", 3.2);

    // Chỏm tuyết trắng răng cưa trên đỉnh Phú Sĩ
    ctx.beginPath();
    ctx.moveTo(66, 42);
    ctx.lineTo(94, 42);
    ctx.lineTo(105, 72);
    ctx.lineTo(92, 65);
    ctx.lineTo(80, 75);
    ctx.lineTo(68, 65);
    ctx.lineTo(55, 72);
    ctx.closePath();
    strokeAndFill(ctx, "#f8fafc", "#1e293b", 2.6);

    // Cổng Torii đỏ nổi bật phía trước
    ctx.fillStyle = "#ef4444";
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 2.8;

    // Hai cột trụ đứng
    ctx.fillRect(58, 84, 9, 54);
    ctx.strokeRect(58, 84, 9, 54);
    ctx.fillRect(103, 84, 9, 54);
    ctx.strokeRect(103, 84, 9, 54);

    // Thanh ngang dưới
    ctx.fillRect(50, 95, 70, 7);
    ctx.strokeRect(50, 95, 70, 7);

    // Xà ngang cong trên cùng (Kasagi)
    ctx.beginPath();
    ctx.moveTo(42, 78);
    ctx.quadraticCurveTo(85, 84, 128, 78);
    ctx.lineTo(124, 87);
    ctx.quadraticCurveTo(85, 91, 46, 87);
    ctx.closePath();
    strokeAndFill(ctx, "#dc2626", "#1e293b", 2.8);
  }

  // 4. Ấn Độ: Đền Taj Mahal (mái vòm củ hành trắng ngà, 4 tháp minaret và cổng vòm)
  function drawIndia(ctx) {
    drawRoundedBaseShadow(ctx, 80, 138, 60, 12);

    // Bệ đá cẩm thạch
    ctx.beginPath();
    ctx.rect(18, 126, 124, 12);
    strokeAndFill(ctx, "#e2e8f0", "#1e293b", 2.8);

    // 4 tháp Minaret hai bên
    var towers = [
      { x: 22, w: 8, h: 56, y: 70 },
      { x: 36, w: 7, h: 46, y: 80 },
      { x: 117, w: 7, h: 46, y: 80 },
      { x: 130, w: 8, h: 56, y: 70 }
    ];
    for (var i = 0; i < towers.length; i++) {
      var t = towers[i];
      ctx.beginPath();
      ctx.rect(t.x, t.y, t.w, t.h);
      strokeAndFill(ctx, "#f8fafc", "#1e293b", 2.4);
      ctx.beginPath();
      ctx.arc(t.x + t.w / 2, t.y, t.w * 0.65, Math.PI, 0);
      strokeAndFill(ctx, "#f1f5f9", "#1e293b", 2.2);
    }

    // Khối thân chính
    ctx.beginPath();
    ctx.rect(46, 76, 68, 50);
    strokeAndFill(ctx, "#ffffff", "#1e293b", 3.2);

    // Mái vòm củ hành lớn ở giữa
    ctx.beginPath();
    ctx.moveTo(58, 76);
    ctx.bezierCurveTo(50, 48, 72, 34, 80, 24);
    ctx.bezierCurveTo(88, 34, 110, 48, 102, 76);
    ctx.closePath();
    strokeAndFill(ctx, "#f8fafc", "#1e293b", 3.2);

    // Kim đỉnh vàng
    ctx.beginPath();
    ctx.moveTo(80, 14);
    ctx.lineTo(80, 25);
    ctx.strokeStyle = "#eab308";
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Hốc cổng vòm chính
    ctx.beginPath();
    ctx.moveTo(68, 126);
    ctx.lineTo(68, 98);
    ctx.quadraticCurveTo(80, 84, 92, 98);
    ctx.lineTo(92, 126);
    ctx.closePath();
    strokeAndFill(ctx, "#475569", "#1e293b", 2.5);
  }

  // 5. Mông Cổ: Lều du mục (Ger / Yurt tròn trắng, chỏm đỏ cam và đai hoa văn)
  function drawMongolia(ctx) {
    drawRoundedBaseShadow(ctx, 80, 134, 56, 15);

    // Thân lều hình trụ thấp nhìn nghiêng
    ctx.beginPath();
    ctx.moveTo(28, 88);
    ctx.lineTo(28, 124);
    ctx.quadraticCurveTo(80, 142, 132, 124);
    ctx.lineTo(132, 88);
    ctx.closePath();
    strokeAndFill(ctx, "#f8fafc", "#1e293b", 3.2);

    // Đai hoa văn truyền thống màu cam đỏ chạy ngang thân lều
    ctx.beginPath();
    ctx.moveTo(28, 96);
    ctx.quadraticCurveTo(80, 110, 132, 96);
    ctx.lineTo(132, 105);
    ctx.quadraticCurveTo(80, 119, 28, 105);
    ctx.closePath();
    strokeAndFill(ctx, "#ea580c", "#1e293b", 2.2);

    // Mái vòm nón tròn thoải
    ctx.beginPath();
    ctx.moveTo(25, 90);
    ctx.quadraticCurveTo(80, 42, 135, 90);
    ctx.quadraticCurveTo(80, 104, 25, 90);
    ctx.closePath();
    strokeAndFill(ctx, "#f1f5f9", "#1e293b", 3.2);

    // Chỏm vòng gỗ Toono đỏ vàng trên đỉnh lều
    ctx.beginPath();
    ctx.ellipse(80, 62, 18, 7, 0, 0, Math.PI * 2);
    strokeAndFill(ctx, "#dc2626", "#1e293b", 2.8);
    ctx.beginPath();
    ctx.ellipse(80, 62, 8, 3.5, 0, 0, Math.PI * 2);
    strokeAndFill(ctx, "#facc15", "#1e293b", 1.8);

    // Cửa gỗ sơn đỏ cam phía trước
    ctx.beginPath();
    ctx.rect(67, 100, 26, 32);
    strokeAndFill(ctx, "#d97706", "#1e293b", 2.8);
    ctx.fillStyle = "#fef08a";
    ctx.fillRect(73, 107, 14, 18);
  }

  // 6. Sri Lanka: Núi đá Sigiriya (khối đá nâu cam dựng đứng phẳng đỉnh giữa rừng xanh, di tích trên đỉnh)
  function drawSriLanka(ctx) {
    drawRoundedBaseShadow(ctx, 80, 138, 60, 13);

    // Tán rừng xanh bao quanh chân núi
    var bushes = [[32, 128, 18], [54, 132, 20], [106, 132, 20], [128, 128, 18], [80, 134, 22]];
    for (var b = 0; b < bushes.length; b++) {
      ctx.beginPath();
      ctx.arc(bushes[b][0], bushes[b][1], bushes[b][2], 0, Math.PI * 2);
      strokeAndFill(ctx, "#16a34a", "#1e293b", 2.6);
    }

    // Khối núi đá Sigiriya vách dựng đứng, đỉnh bằng
    ctx.beginPath();
    ctx.moveTo(34, 126);
    ctx.lineTo(44, 62);
    ctx.lineTo(56, 52);
    ctx.lineTo(106, 52);
    ctx.lineTo(120, 64);
    ctx.lineTo(126, 126);
    ctx.closePath();
    strokeAndFill(ctx, "#c26a2d", "#1e293b", 3.4);

    // Vách đá mặt tối bên phải tạo khối 3D
    ctx.beginPath();
    ctx.moveTo(94, 52);
    ctx.lineTo(106, 52);
    ctx.lineTo(120, 64);
    ctx.lineTo(126, 126);
    ctx.lineTo(98, 126);
    ctx.closePath();
    strokeAndFill(ctx, "#9a4e1c", "#1e293b", 2.5);

    // Vân đá ngang tự nhiên
    ctx.strokeStyle = "#7c2d12";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(46, 78);
    ctx.lineTo(92, 78);
    ctx.moveTo(42, 100);
    ctx.lineTo(88, 100);
    ctx.stroke();

    // Di tích cung điện cổ trên đỉnh bằng của núi đá
    ctx.beginPath();
    ctx.rect(58, 40, 44, 12);
    strokeAndFill(ctx, "#fde68a", "#1e293b", 2.6);
    ctx.beginPath();
    ctx.rect(68, 32, 22, 8);
    strokeAndFill(ctx, "#ea580c", "#1e293b", 2.4);
  }

  // 7. Nga: Nhà thờ St. Basil (các chóp củ hành rực rỡ sắc màu trên tháp gạch đỏ)
  function drawRussia(ctx) {
    drawRoundedBaseShadow(ctx, 80, 140, 56, 12);

    // Khối đế nhà thờ gạch đỏ
    ctx.beginPath();
    ctx.rect(30, 114, 100, 24);
    strokeAndFill(ctx, "#b91c1c", "#1e293b", 3);

    // Tháp trung tâm cao nhất
    ctx.beginPath();
    ctx.rect(68, 56, 24, 60);
    strokeAndFill(ctx, "#dc2626", "#1e293b", 3);

    // Tháp trái & tháp phải
    ctx.beginPath();
    ctx.rect(36, 78, 22, 38);
    strokeAndFill(ctx, "#f8fafc", "#1e293b", 2.8);

    ctx.beginPath();
    ctx.rect(102, 78, 22, 38);
    strokeAndFill(ctx, "#f8fafc", "#1e293b", 2.8);

    // Hàm vẽ chóp củ hành nhiều màu
    function drawOnion(cx, baseY, r, color) {
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.75, baseY);
      ctx.bezierCurveTo(cx - r * 1.25, baseY - r * 0.9, cx - r * 0.3, baseY - r * 1.55, cx, baseY - r * 2.05);
      ctx.bezierCurveTo(cx + r * 0.3, baseY - r * 1.55, cx + r * 1.25, baseY - r * 0.9, cx + r * 0.75, baseY);
      ctx.closePath();
      strokeAndFill(ctx, color, "#1e293b", 2.8);

      // Thánh giá vàng nhỏ trên đỉnh
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx, baseY - r * 2.05);
      ctx.lineTo(cx, baseY - r * 2.45);
      ctx.stroke();
    }

    drawOnion(80, 56, 17, "#f59e0b");  // Chóp giữa vàng cam
    drawOnion(47, 78, 14, "#2563eb");  // Chóp trái xanh lam
    drawOnion(113, 78, 14, "#16a34a"); // Chóp phải xanh lục
    drawOnion(63, 98, 11, "#ec4899");  // Chóp phụ hồng đỏ
    drawOnion(97, 98, 11, "#06b6d4");  // Chóp phụ xanh ngọc
  }

  // 8. Pháp: Tháp Eiffel (khung thép chữ A thanh thoát, 3 tầng sàn và vòm chân tháp)
  function drawFrance(ctx) {
    drawRoundedBaseShadow(ctx, 80, 140, 48, 11);

    // Thân tháp chữ A cong mềm
    ctx.beginPath();
    ctx.moveTo(77, 14);
    ctx.lineTo(83, 14);
    ctx.quadraticCurveTo(88, 78, 122, 138);
    ctx.lineTo(102, 138);
    ctx.quadraticCurveTo(80, 108, 58, 138);
    ctx.lineTo(38, 138);
    ctx.quadraticCurveTo(72, 78, 77, 14);
    ctx.closePath();
    strokeAndFill(ctx, "#b47b44", "#1e293b", 3.2);

    // Các đường đan khung thép
    ctx.strokeStyle = "#451a03";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(68, 62);
    ctx.lineTo(92, 62);
    ctx.moveTo(56, 98);
    ctx.lineTo(104, 98);
    ctx.moveTo(73, 40);
    ctx.lineTo(88, 62);
    ctx.moveTo(87, 40);
    ctx.lineTo(72, 62);
    ctx.moveTo(68, 64);
    ctx.lineTo(98, 98);
    ctx.moveTo(92, 64);
    ctx.lineTo(62, 98);
    ctx.stroke();

    // 2 sàn quan sát ngang nổi bật
    ctx.beginPath();
    ctx.rect(63, 58, 34, 7);
    strokeAndFill(ctx, "#d99b52", "#1e293b", 2.5);

    ctx.beginPath();
    ctx.rect(50, 94, 60, 8);
    strokeAndFill(ctx, "#d99b52", "#1e293b", 2.6);
  }

  // 9. Ba Lan: Cung Văn hóa và Khoa học Warsaw (tháp đá giật tầng cao vút có mặt đồng hồ & kim nhọn)
  function drawPoland(ctx) {
    drawRoundedBaseShadow(ctx, 80, 140, 56, 11);

    // Hai cánh nhà thấp đối xứng hai bên
    ctx.beginPath();
    ctx.rect(24, 106, 26, 32);
    strokeAndFill(ctx, "#d6d3d1", "#1e293b", 2.8);

    ctx.beginPath();
    ctx.rect(110, 106, 26, 32);
    strokeAndFill(ctx, "#a8a29e", "#1e293b", 2.8);

    // Bậc giật tầng thứ nhất
    ctx.beginPath();
    ctx.rect(46, 82, 68, 56);
    strokeAndFill(ctx, "#e7e5e4", "#1e293b", 3);

    // Thân tháp chính cao ở giữa
    ctx.beginPath();
    ctx.rect(58, 44, 44, 94);
    strokeAndFill(ctx, "#f5f5f4", "#1e293b", 3.2);

    // Dải cửa sổ dọc đặc trưng
    ctx.fillStyle = "#475569";
    for (var col = 0; col < 3; col++) {
      ctx.fillRect(66 + col * 11, 66, 5, 64);
    }

    // Mặt đồng hồ tròn phía trên thân tháp
    ctx.beginPath();
    ctx.arc(80, 54, 7, 0, Math.PI * 2);
    strokeAndFill(ctx, "#fef08a", "#1e293b", 2.2);

    // Đỉnh tháp thu nhỏ & kim thu lôi cao vút
    ctx.beginPath();
    ctx.rect(68, 30, 24, 14);
    strokeAndFill(ctx, "#d6d3d1", "#1e293b", 2.6);

    ctx.beginPath();
    ctx.moveTo(80, 10);
    ctx.lineTo(85, 30);
    ctx.lineTo(75, 30);
    ctx.closePath();
    strokeAndFill(ctx, "#94a3b8", "#1e293b", 2.4);
  }

  // 10. Ai Cập: Kim tự tháp Giza nhìn nghiêng 3D (mặt sáng và mặt tối rõ khối)
  function drawEgypt(ctx) {
    drawRoundedBaseShadow(ctx, 80, 136, 62, 13);

    // Kim tự tháp nhỏ phía sau bên trái
    ctx.beginPath();
    ctx.moveTo(44, 68);
    ctx.lineTo(14, 126);
    ctx.lineTo(58, 130);
    ctx.closePath();
    strokeAndFill(ctx, "#facc15", "#1e293b", 2.8);

    ctx.beginPath();
    ctx.moveTo(44, 68);
    ctx.lineTo(58, 130);
    ctx.lineTo(78, 122);
    ctx.closePath();
    strokeAndFill(ctx, "#ca8a04", "#1e293b", 2.8);

    // Kim tự tháp lớn chính diện (mặt sáng bên trái, mặt tối bên phải)
    ctx.beginPath();
    ctx.moveTo(94, 34);
    ctx.lineTo(42, 134);
    ctx.lineTo(106, 138);
    ctx.closePath();
    strokeAndFill(ctx, "#fde047", "#1e293b", 3.4);

    ctx.beginPath();
    ctx.moveTo(94, 34);
    ctx.lineTo(106, 138);
    ctx.lineTo(146, 122);
    ctx.closePath();
    strokeAndFill(ctx, "#b45309", "#1e293b", 3.4);
  }

  // 11. Kenya: Cây keo tán phẳng thảo nguyên và hươu cao cổ bên cạnh
  function drawKenya(ctx) {
    drawRoundedBaseShadow(ctx, 80, 138, 58, 12);

    // Thân và nhánh cây keo (Acacia) bên trái
    ctx.strokeStyle = "#5c3a21";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(54, 134);
    ctx.lineTo(52, 74);
    ctx.moveTo(52, 86);
    ctx.lineTo(28, 66);
    ctx.moveTo(52, 82);
    ctx.lineTo(78, 64);
    ctx.stroke();

    // Tán lá cây keo dẹt ngang đặc trưng châu Phi
    ctx.beginPath();
    ctx.ellipse(54, 60, 44, 13, 0, 0, Math.PI * 2);
    strokeAndFill(ctx, "#16a34a", "#1e293b", 3);
    ctx.beginPath();
    ctx.ellipse(34, 66, 22, 8, 0, 0, Math.PI * 2);
    strokeAndFill(ctx, "#22c55e", "#1e293b", 2.4);

    // Hươu cao cổ bên phải (cổ cao vươn lên, chân dài, đốm nâu)
    ctx.beginPath();
    // Thân & cổ + đầu hươu cao cổ
    ctx.moveTo(98, 106);
    ctx.lineTo(116, 44);
    ctx.lineTo(134, 42);
    ctx.lineTo(134, 50);
    ctx.lineTo(123, 53);
    ctx.lineTo(114, 96);
    ctx.lineTo(132, 102);
    ctx.lineTo(130, 136);
    ctx.lineTo(123, 136);
    ctx.lineTo(124, 112);
    ctx.lineTo(106, 112);
    ctx.lineTo(104, 136);
    ctx.lineTo(97, 136);
    ctx.closePath();
    strokeAndFill(ctx, "#f59e0b", "#1e293b", 2.8);

    // Đốm nâu trên cổ và mình hươu
    ctx.fillStyle = "#78350f";
    var spots = [[113, 66], [110, 80], [107, 96], [118, 103]];
    for (var s = 0; s < spots.length; s++) {
      ctx.beginPath();
      ctx.arc(spots[s][0], spots[s][1], 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 12. Mỹ: Tượng Nữ thần Tự do (màu xanh đồng ngọc, vương miện tia, tay giơ cao đuốc lửa vàng)
  function drawUSA(ctx) {
    drawRoundedBaseShadow(ctx, 80, 140, 46, 11);

    // Bệ đá xám
    ctx.beginPath();
    ctx.rect(52, 114, 56, 26);
    strokeAndFill(ctx, "#cbd5e1", "#1e293b", 3);

    // Áo choàng xanh ngọc đồng
    ctx.beginPath();
    ctx.moveTo(58, 114);
    ctx.lineTo(64, 60);
    ctx.lineTo(94, 64);
    ctx.lineTo(102, 114);
    ctx.closePath();
    strokeAndFill(ctx, "#34d399", "#1e293b", 3.2);

    // Cánh tay phải giơ cao ngọn đuốc
    ctx.beginPath();
    ctx.moveTo(64, 66);
    ctx.lineTo(54, 30);
    ctx.lineTo(63, 28);
    ctx.lineTo(73, 62);
    ctx.closePath();
    strokeAndFill(ctx, "#34d399", "#1e293b", 2.8);

    // Cán đuốc và ngọn lửa vàng cam rực sáng
    ctx.beginPath();
    ctx.rect(52, 22, 13, 7);
    strokeAndFill(ctx, "#065f46", "#1e293b", 2.2);

    ctx.beginPath();
    ctx.moveTo(58, 6);
    ctx.quadraticCurveTo(68, 14, 63, 22);
    ctx.quadraticCurveTo(58, 25, 53, 22);
    ctx.quadraticCurveTo(48, 14, 58, 6);
    ctx.closePath();
    strokeAndFill(ctx, "#facc15", "#b45309", 2.4);

    // Đầu tượng và vương miện 5 tia nhọn
    ctx.beginPath();
    ctx.arc(80, 52, 10, 0, Math.PI * 2);
    strokeAndFill(ctx, "#6ee7b7", "#1e293b", 2.8);

    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 2.6;
    var rays = [-0.9, -0.45, 0, 0.45, 0.9];
    for (var r = 0; r < rays.length; r++) {
      var ang = -Math.PI / 2 + rays[r];
      ctx.beginPath();
      ctx.moveTo(80 + Math.cos(ang) * 10, 52 + Math.sin(ang) * 10);
      ctx.lineTo(80 + Math.cos(ang) * 20, 52 + Math.sin(ang) * 20);
      ctx.stroke();
    }
  }

  // 13. Cuba: Tòa Capitol Havana (mặt tiền hàng cột tân cổ điển trắng ngà, bậc thềm rộng và mái vòm cao)
  function drawCuba(ctx) {
    drawRoundedBaseShadow(ctx, 80, 138, 60, 12);

    // Bậc thềm rộng
    ctx.beginPath();
    ctx.rect(20, 124, 120, 14);
    strokeAndFill(ctx, "#cbd5e1", "#1e293b", 2.8);

    // Hai cánh tòa nhà đối xứng
    ctx.beginPath();
    ctx.rect(24, 92, 112, 32);
    strokeAndFill(ctx, "#f8fafc", "#1e293b", 3);

    // Hàng cột mặt tiền
    ctx.fillStyle = "#475569";
    for (var c = 0; c < 7; c++) {
      ctx.fillRect(34 + c * 14, 98, 5, 22);
    }

    // Tam giác trán tường cổ điển ở giữa
    ctx.beginPath();
    ctx.moveTo(54, 92);
    ctx.lineTo(80, 76);
    ctx.lineTo(106, 92);
    ctx.closePath();
    strokeAndFill(ctx, "#e2e8f0", "#1e293b", 2.8);

    // Trống đỡ mái vòm (Drum)
    ctx.beginPath();
    ctx.rect(62, 58, 36, 22);
    strokeAndFill(ctx, "#f1f5f9", "#1e293b", 2.8);

    // Mái vòm cao có gờ đặc trưng Capitol Havana
    ctx.beginPath();
    ctx.moveTo(60, 58);
    ctx.bezierCurveTo(60, 26, 100, 26, 100, 58);
    ctx.closePath();
    strokeAndFill(ctx, "#fde68a", "#1e293b", 3.2);

    // Đèn đỉnh vòm (Lantern)
    ctx.beginPath();
    ctx.rect(76, 18, 8, 14);
    strokeAndFill(ctx, "#f8fafc", "#1e293b", 2.2);
  }

  // 14. Brazil: Tượng Chúa Cứu Thế dang rộng hai tay trên đỉnh núi xanh Corcovado
  function drawBrazil(ctx) {
    drawRoundedBaseShadow(ctx, 80, 140, 54, 12);

    // Đỉnh núi xanh Corcovado phía dưới
    ctx.beginPath();
    ctx.moveTo(24, 138);
    ctx.quadraticCurveTo(80, 86, 136, 138);
    ctx.closePath();
    strokeAndFill(ctx, "#16a34a", "#1e293b", 3.2);

    // Bệ tượng đá
    ctx.beginPath();
    ctx.rect(64, 96, 32, 18);
    strokeAndFill(ctx, "#94a3b8", "#1e293b", 2.8);

    // Thân tượng và đôi cánh tay dang ngang rộng đặc trưng
    ctx.beginPath();
    ctx.moveTo(68, 96);
    ctx.lineTo(70, 52);
    ctx.lineTo(28, 52);
    ctx.lineTo(28, 42);
    ctx.lineTo(72, 40);
    ctx.lineTo(88, 40);
    ctx.lineTo(132, 42);
    ctx.lineTo(132, 52);
    ctx.lineTo(90, 52);
    ctx.lineTo(92, 96);
    ctx.closePath();
    strokeAndFill(ctx, "#f1f5f9", "#1e293b", 3.2);

    // Đầu tượng hơi cúi nhẹ
    ctx.beginPath();
    ctx.arc(80, 28, 10, 0, Math.PI * 2);
    strokeAndFill(ctx, "#f8fafc", "#1e293b", 3);
  }

  // 15. Peru: Machu Picchu (đỉnh núi nhọn xanh Huayna Picchu phía sau + ruộng bậc thang & tường đá Inca)
  function drawPeru(ctx) {
    drawRoundedBaseShadow(ctx, 80, 138, 60, 13);

    // Đỉnh núi nhọn Huayna Picchu xanh thẫm phía sau
    ctx.beginPath();
    ctx.moveTo(22, 124);
    ctx.lineTo(66, 24);
    ctx.lineTo(104, 82);
    ctx.lineTo(126, 48);
    ctx.lineTo(146, 124);
    ctx.closePath();
    strokeAndFill(ctx, "#15803d", "#1e293b", 3.2);

    // Các bậc thang đá & thềm cỏ xanh Inca xếp tầng phía trước
    var steps = [
      { x: 20, y: 120, w: 120, h: 14, grass: "#4ade80" },
      { x: 32, y: 104, w: 98, h: 16, grass: "#22c55e" },
      { x: 46, y: 88, w: 72, h: 16, grass: "#4ade80" }
    ];
    for (var i = 0; i < steps.length; i++) {
      var st = steps[i];
      ctx.beginPath();
      ctx.rect(st.x, st.y, st.w, st.h);
      strokeAndFill(ctx, "#a8a29e", "#1e293b", 2.8);
      ctx.fillStyle = st.grass;
      ctx.fillRect(st.x + 3, st.y + 2, st.w - 6, 5);
    }

    // Khu nhà đá cổ Inca trên bậc trên
    ctx.beginPath();
    ctx.moveTo(58, 88);
    ctx.lineTo(58, 70);
    ctx.lineTo(72, 60);
    ctx.lineTo(86, 70);
    ctx.lineTo(86, 88);
    ctx.closePath();
    strokeAndFill(ctx, "#d6d3d1", "#1e293b", 2.6);
  }

  // 16. Úc: Nhà hát Opera Sydney (các cánh buồm vỏ sò trắng xếp lớp trên bệ cảng xanh)
  function drawAustralia(ctx) {
    drawRoundedBaseShadow(ctx, 80, 136, 62, 13);

    // Mặt nước cảng Sydney xanh biếc dưới chân
    ctx.beginPath();
    ctx.ellipse(80, 130, 62, 11, 0, 0, Math.PI * 2);
    strokeAndFill(ctx, "#0284c7", "#e0f2fe", 2.4);

    // Bệ bê tông kem nâng các vòm sò
    ctx.beginPath();
    ctx.moveTo(18, 124);
    ctx.lineTo(28, 110);
    ctx.lineTo(136, 110);
    ctx.lineTo(144, 124);
    ctx.closePath();
    strokeAndFill(ctx, "#d6d3d1", "#1e293b", 2.8);

    // 4 cánh buồm vỏ sò trắng xếp lớp hướng sang phải
    var sails = [
      { x1: 28, peakX: 52, peakY: 54, x2: 68 },
      { x1: 48, peakX: 78, peakY: 36, x2: 96 },
      { x1: 74, peakX: 104, peakY: 44, x2: 118 },
      { x1: 98, peakX: 126, peakY: 64, x2: 136 }
    ];
    for (var i = 0; i < sails.length; i++) {
      var s = sails[i];
      ctx.beginPath();
      ctx.moveTo(s.x1, 110);
      ctx.quadraticCurveTo(s.x1 + 4, s.peakY + 12, s.peakX, s.peakY);
      ctx.quadraticCurveTo(s.x2 - 2, s.peakY + 26, s.x2, 110);
      ctx.closePath();
      strokeAndFill(ctx, "#ffffff", "#1e293b", 3.2);
    }
  }

  // 17. New Zealand: Chim Kiwi (thân tròn lông nâu ấm, mỏ dài cong mảnh, chân khỏe)
  function drawNewZealand(ctx) {
    drawRoundedBaseShadow(ctx, 76, 136, 48, 12);

    // Hai chân chim Kiwi màu vàng nâu
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(62, 108);
    ctx.lineTo(58, 134);
    ctx.lineTo(70, 134);
    ctx.moveTo(82, 108);
    ctx.lineTo(84, 134);
    ctx.lineTo(96, 134);
    ctx.stroke();

    // Mỏ dài mảnh hơi cong đặc trưng của chim Kiwi
    ctx.beginPath();
    ctx.moveTo(108, 66);
    ctx.quadraticCurveTo(136, 74, 148, 96);
    ctx.quadraticCurveTo(132, 82, 104, 74);
    ctx.closePath();
    strokeAndFill(ctx, "#fde68a", "#1e293b", 2.6);

    // Thân chim tròn trịa màu nâu hạt dẻ
    ctx.beginPath();
    ctx.ellipse(64, 86, 36, 28, -0.15, 0, Math.PI * 2);
    strokeAndFill(ctx, "#854d0e", "#1e293b", 3.4);

    // Đầu chim tròn nối mượt với thân
    ctx.beginPath();
    ctx.arc(98, 66, 18, 0, Math.PI * 2);
    strokeAndFill(ctx, "#a16207", "#1e293b", 3.2);

    // Nét lông tơ mềm trên lưng
    ctx.strokeStyle = "#fef08a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(46, 78);
    ctx.lineTo(56, 74);
    ctx.moveTo(54, 90);
    ctx.lineTo(66, 86);
    ctx.moveTo(42, 94);
    ctx.lineTo(52, 92);
    ctx.stroke();

    // Mắt đen có chấm sáng trắng sinh động
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(103, 62, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(104.5, 60.8, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  var DRAWERS = {
    vietnam: drawVietnam,
    china: drawChina,
    japan: drawJapan,
    india: drawIndia,
    mongolia: drawMongolia,
    sri_lanka: drawSriLanka,
    russia: drawRussia,
    france: drawFrance,
    poland: drawPoland,
    egypt: drawEgypt,
    kenya: drawKenya,
    usa: drawUSA,
    cuba: drawCuba,
    brazil: drawBrazil,
    peru: drawPeru,
    australia: drawAustralia,
    new_zealand: drawNewZealand
  };

  // Lấy hoặc tạo mới texture biểu tượng cho một quốc gia
  function getTexture(code) {
    var key = code || "vietnam";
    if (textureCache[key]) return textureCache[key];

    var c = document.createElement("canvas");
    c.width = 160;
    c.height = 160;
    var ctx = c.getContext("2d");

    var fn = DRAWERS[key] || drawVietnam;
    fn(ctx);

    var tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    textureCache[key] = tex;
    return tex;
  }

  // Tạo mặt phẳng đặt nằm ngang phẳng trên bản đồ (Bắc ở trên -Z, nhìn thẳng từ trên xuống)
  function createFlatLandmarkMesh(code, baseSize) {
    var size = baseSize || 8.0;
    var tex = getTexture(code);
    var mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false
    });
    var mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.renderOrder = 6;
    return mesh;
  }

  return {
    getTexture: getTexture,
    createFlatLandmarkMesh: createFlatLandmarkMesh
  };
})();