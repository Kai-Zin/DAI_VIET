// Dữ liệu Bản đồ Thế giới cách điệu (v1.0.2):
// - Các lãnh thổ to, rõ, tách biệt nhau, mỗi nước một màu riêng, viền nổi
// - Biểu tượng & tên nằm gọn trong lãnh thổ; giữ nguyên liên kết giữa các nước
// - Việt Nam giữ dáng hình chữ S nổi bật kèm quần đảo Hoàng Sa và Trường Sa
window.WorldData = {
  SCALE_X: 1.0,
  SCALE_Z: 1.0,
  MAP_HALF_X: 165,
  MAP_HALF_Z: 88,

  COLORS: {
    ocean: 0x0b3352,
    border: 0xe2e8f0
  },

  // Hình chữ S Việt Nam (tỷ lệ to rõ để nhìn nổi bật ở trung tâm bản đồ)
  vietnamS: [
    [-4.5, -15.5], [1.5, -16.5], [5.8, -13.5], [3.5, -9.0],
    [1.8, -4.5], [4.2, 0.5], [7.2, 5.5], [6.5, 11.5],
    [2.5, 15.5], [-2.5, 16.5], [-4.5, 13.0], [-0.5, 9.5],
    [1.5, 4.5], [0.5, -0.5], [-2.8, -5.5], [-5.2, -10.5]
  ],

  // Tọa độ tâm, kích thước bán kính (rx, rz), màu riêng & hình dáng cho từng quốc gia
  // Bố cục phủ đều 6 châu lục, tách nhau rõ ràng trên khung [-165..165] x [-88..88]
  REGIONS: {
    vietnam:     { x: 52,   z: 18,  rx: 12, rz: 18, color: 0x16a34a, isVietnamS: true },
    mongolia:    { x: 46,   z: -42, rx: 22, rz: 14, color: 0xd97706, shape: [[-20,-8],[-8,-14],[10,-13],[22,-5],[18,10],[4,13],[-14,11],[-22,2]] },
    china:       { x: 64,   z: -14, rx: 24, rz: 15, color: 0xdc2626, shape: [[-23,-10],[-6,-15],[14,-13],[24,-3],[21,11],[6,15],[-12,13],[-22,4]] },
    japan:       { x: 112,  z: -18, rx: 16, rz: 17, color: 0xe11d48, shape: [[-10,-16],[4,-14],[14,-4],[12,10],[0,16],[-12,11],[-14,-3]] },
    india:       { x: 12,   z: 2,   rx: 19, rz: 18, color: 0xea580c, shape: [[-17,-12],[0,-16],[17,-10],[14,2],[2,18],[-12,4]] },
    sri_lanka:   { x: 14,   z: 36,  rx: 14, rz: 12, color: 0x0d9488, shape: [[-10,-10],[2,-12],[12,-4],[11,8],[0,12],[-12,6],[-13,-3]] },

    russia:      { x: 62,   z: -68, rx: 46, rz: 14, color: 0x7c3aed, shape: [[-44,-8],[-20,-14],[18,-13],[44,-7],[42,9],[16,13],[-18,12],[-42,7]] },
    poland:      { x: -12,  z: -50, rx: 19, rz: 14, color: 0xdb2777, shape: [[-17,-10],[0,-14],[18,-9],[16,10],[0,13],[-16,9]] },
    france:      { x: -56,  z: -42, rx: 20, rz: 15, color: 0x2563eb, shape: [[-18,-9],[-2,-15],[17,-10],[18,7],[4,15],[-14,12],[-19,2]] },

    egypt:       { x: -34,  z: -8,  rx: 20, rz: 15, color: 0xca8a04, shape: [[-18,-12],[16,-12],[19,4],[14,14],[-17,13],[-19,-2]] },
    kenya:       { x: -24,  z: 30,  rx: 19, rz: 15, color: 0x65a30d, shape: [[-16,-12],[4,-14],[18,-6],[16,11],[0,15],[-15,10],[-18,-1]] },

    usa:         { x: -116, z: -34, rx: 34, rz: 18, color: 0x0284c7, shape: [[-32,-12],[-10,-17],[18,-16],[33,-8],[30,11],[12,17],[-14,15],[-32,8]] },
    cuba:        { x: -102, z: 4,   rx: 18, rz: 11, color: 0x0891b2, shape: [[-17,-4],[-5,-11],[12,-9],[18,0],[12,9],[-6,10],[-17,4]] },

    peru:        { x: -118, z: 42,  rx: 19, rz: 17, color: 0xb45309, shape: [[-15,-14],[4,-16],[17,-5],[14,13],[-2,17],[-16,10],[-18,-3]] },
    brazil:      { x: -72,  z: 44,  rx: 25, rz: 19, color: 0x059669, shape: [[-20,-14],[4,-18],[23,-8],[21,10],[4,19],[-14,15],[-23,3]] },

    australia:   { x: 96,   z: 52,  rx: 26, rz: 17, color: 0xc2410c, shape: [[-24,-8],[-8,-16],[14,-15],[25,-4],[22,12],[6,17],[-16,14],[-25,4]] },
    new_zealand: { x: 140,  z: 62,  rx: 16, rz: 14, color: 0x4f46e5, shape: [[-12,-12],[4,-13],[15,-3],[12,11],[-2,14],[-14,7],[-14,-4]] }
  },

  // Quần đảo Hoàng Sa & Trường Sa (thuộc chủ quyền Việt Nam, đặt rõ phía Đông hình chữ S)
  hoangSa: {
    name: "Hoàng Sa (VN)",
    x: 69,
    z: 14,
    dots: [[-1.6, -1.0], [1.2, -0.6], [0.2, 1.3], [-1.1, 1.1], [2.2, 0.5]]
  },
  truongSa: {
    name: "Trường Sa (VN)",
    x: 73,
    z: 29,
    dots: [[-2.0, -1.0], [0.0, -1.8], [2.0, -0.4], [-0.8, 1.5], [1.6, 1.3], [2.8, -1.2]]
  },

  toWorld: function (lon, lat) {
    return { x: lon * this.SCALE_X, z: -lat * this.SCALE_Z };
  }
};
