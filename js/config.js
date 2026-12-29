// Kho cấu hình và chỉ số cân bằng của game (v1.0.2)
// - Hệ số giá nâng cấp theo cấp: Cấp 2 x3, Cấp 3 x6, Cấp 4 x10, Cấp 5 x20
// - Tăng sức chứa kho tương ứng để mua được mọi cấp (kể cả ICBM Cấp 5) không bị kẹt
window.GameConfig = {
  SAVE_KEY: "dai_chien_luoc_save_v1",

  // Công tắc Chế độ Thử chiến đấu (Test Mode) - đặt false để ẩn hoàn toàn nút Test trong Cài đặt
  TEST_MODE: {
    ENABLED: true
  },

  GRAPHICS: {
    STORAGE_KEY: "dai_chien_luoc_graphics_v1",
    DEFAULT: "high",
    PRESETS: {
      high: {
        label: "Cao",
        antialias: true,
        shadows: true,
        shadowMapSize: 2048,
        pixelRatioCap: 2,
        smokeMult: 1.0,
        debrisMult: 1.0,
        craters: true
      },
      low: {
        label: "Thấp",
        antialias: false,
        shadows: false,
        shadowMapSize: 512,
        pixelRatioCap: 1,
        smokeMult: 0.35,
        debrisMult: 0.3,
        craters: false
      }
    }
  },

  TIME: {
    GAME_MINUTES_PER_REAL_SEC: 10,
    SPEEDS: [1, 2, 4]
  },

  // Hệ số nhân giá nâng cấp so với giá gốc cũ ở từng cấp mục tiêu (Cấp 2 -> Cấp 5)
  UPGRADE_LEVEL_MULTIPLIERS: {
    2: 3,
    3: 6,
    4: 10,
    5: 20
  },

  // Thời gian thi công nâng cấp công trình (giây thực) - chạy cả khi thoát game
  UPGRADE_DURATIONS_SEC: {
    2: 12,
    3: 30,
    4: 75,
    5: 180
  },

  INITIAL_RESOURCES: {
    money: 500,
    steel: 150,
    oil: 100,
    manpower: 100
  },

  // Sức chứa tài nguyên cơ bản (đã nâng tương ứng với bảng giá mới)
  BASE_STORAGE: {
    money: 10000,
    steel: 5000,
    oil: 4000,
    manpower: 1500
  },

  BASE_PRODUCTION_PER_SEC: {
    money: 5,
    steel: 1.5,
    oil: 0.8,
    manpower: 0.8
  },

  COMMAND_POINTS: {
    LIMIT_BY_HQ_LEVEL: [30, 45, 60, 80, 100],
    UNIT_COST: {
      infantry: 1,
      commando: 2,
      engineer: 2,
      apc: 3,
      howitzer: 3,
      aa_gun: 3,
      tank: 4,
      spg: 4,
      heavy_tank: 5,
      mlrs: 5,
      uav: 2,
      helicopter: 5,
      fighter: 5,
      landing_craft: 3,
      patrol_boat: 3,
      warship: 4,
      submarine: 5,
      destroyer: 6,
      aircraft_carrier: 10
    }
  },

  BUILDINGS: {
    hq: {
      id: "hq",
      name: "Sở chỉ huy",
      description: "Trung tâm điều hành quân khu, tăng thu nhập cơ bản và mở khóa nâng cấp.",
      maxLevel: 5,
      position: { x: 0, z: 0 },
      scaffold: { x: 2.0, z: -6.2, width: 13.5, height: 7.5, depth: 7.4 },
      baseUpgradeCost: { money: 250, steel: 60 },
      costMultiplier: 1.7,
      moneyPerSecPerLevel: 4,
      storageBonusPerLevel: 5000
    },
    barracks: {
      id: "barracks",
      name: "Doanh trại",
      description: "Huấn luyện Bộ binh, Đặc công, Công binh và tăng tốc độ phục hồi nhân lực.",
      maxLevel: 5,
      position: { x: -36, z: -36 },
      scaffold: { x: -36, z: -36, width: 22.5, height: 6.4, depth: 22.5 },
      baseUpgradeCost: { money: 180, steel: 45 },
      costMultiplier: 1.65,
      manpowerPerSecPerLevel: 0.8,
      speedBonusPerLevel: 0.15,
      maxQueue: 5,
      units: ["infantry", "commando", "engineer"]
    },
    icbm: {
      id: "icbm",
      name: "Khu tên lửa ICBM",
      description: "Tổ hợp lắp ráp và bảo quản tên lửa đạn đạo chiến lược tầm xa.",
      maxLevel: 5,
      position: { x: 0, z: -36 },
      scaffold: { x: 0, z: -39.5, width: 24.0, height: 8.5, depth: 18.0 },
      baseUpgradeCost: { money: 900, steel: 350, oil: 180 },
      costMultiplier: 1.75,
      reqHQLevel: 5,
      reqResearch: "icbm",
      speedBonusPerLevel: 0.1,
      maxCapacityPerLevel: 1,
      maxQueue: 2,
      units: ["icbm_missile"]
    },
    armor: {
      id: "armor",
      name: "Xưởng tăng",
      description: "Chế tạo Thiết giáp, Xe tăng chủ lực và bảo dưỡng cơ giới hạng nặng.",
      maxLevel: 5,
      position: { x: 36, z: -36 },
      scaffold: { x: 36, z: -36, width: 23.0, height: 6.8, depth: 23.0 },
      baseUpgradeCost: { money: 280, steel: 110, oil: 40 },
      costMultiplier: 1.68,
      speedBonusPerLevel: 0.15,
      maxQueue: 5,
      units: ["apc", "tank", "heavy_tank"]
    },
    artillery: {
      id: "artillery",
      name: "Trận địa pháo",
      description: "Bố trí hỏa lực pháo binh, pháo tự hành, tên lửa phóng loạt và lưới lửa phòng không.",
      maxLevel: 5,
      position: { x: 36, z: 0 },
      scaffold: { x: 36, z: 0, width: 23.0, height: 6.2, depth: 23.0 },
      baseUpgradeCost: { money: 300, steel: 120, oil: 50 },
      costMultiplier: 1.68,
      speedBonusPerLevel: 0.15,
      maxQueue: 5,
      units: ["howitzer", "aa_gun", "spg", "mlrs"]
    },
    airfield: {
      id: "airfield",
      name: "Sân bay",
      description: "Căn cứ không quân gồm đường băng, bãi đáp trực thăng, nhà vòm và đài chỉ huy không lưu.",
      maxLevel: 5,
      position: { x: -36, z: 0 },
      scaffold: { x: -36, z: 0, width: 23.0, height: 7.5, depth: 23.0 },
      baseUpgradeCost: { money: 360, steel: 150, oil: 80 },
      costMultiplier: 1.7,
      speedBonusPerLevel: 0.15,
      maxQueue: 5,
      units: ["uav", "helicopter", "fighter"]
    },
    logistics: {
      id: "logistics",
      name: "Kho hậu cần",
      description: "Hệ thống kho hàng và bồn dầu dự trữ, tăng mạnh sức chứa tài nguyên và cung ứng vận tải.",
      maxLevel: 5,
      position: { x: 0, z: 36 },
      scaffold: { x: 0, z: 36, width: 23.0, height: 6.5, depth: 23.0 },
      baseUpgradeCost: { money: 220, steel: 90, oil: 30 },
      costMultiplier: 1.65,
      storageBonusPerLevel: {
        money: 16000,
        steel: 7000,
        oil: 4000,
        manpower: 800
      },
      steelPerSecPerLevel: 0.5,
      oilPerSecPerLevel: 0.4,
      speedBonusPerLevel: 0.15,
      maxQueue: 5,
      units: ["supply_truck", "fuel_tanker"]
    },
    research: {
      id: "research",
      name: "Viện nghiên cứu",
      description: "Nghiên cứu công nghệ quân sự và mở khóa các hệ thống vũ khí hiện đại.",
      maxLevel: 5,
      position: { x: 36, z: 36 },
      scaffold: { x: 36, z: 36, width: 23.0, height: 7.5, depth: 23.0 },
      baseUpgradeCost: { money: 320, steel: 130, oil: 50 },
      costMultiplier: 1.72,
      speedBonusPerLevel: 0.15,
      maxQueue: 3
    },
    port: {
      id: "port",
      name: "Quân cảng",
      description: "Căn cứ hải quân ven vịnh, đóng mới tàu đổ bộ, tàu tuần tra, hộ vệ, tàu ngầm và khu trục hạm.",
      maxLevel: 5,
      position: { x: -36, z: 36 },
      scaffold: { x: -33, z: 31, width: 18.0, height: 7.2, depth: 15.0 },
      baseUpgradeCost: { money: 380, steel: 170, oil: 90 },
      costMultiplier: 1.72,
      speedBonusPerLevel: 0.15,
      maxQueue: 5,
      units: ["landing_craft", "patrol_boat", "warship", "submarine", "destroyer", "aircraft_carrier", "aircraft_carrier"]
    }
  },

  TECHNOLOGIES: {
    infantry_gear: {
      id: "infantry_gear",
      name: "Trang bị tác chiến hiện đại",
      description: "Cải tiến khí tài bộ binh, đặc công và công cụ công binh chiến trường.",
      reqLevel: 1,
      researchTime: 18,
      cost: { money: 240, steel: 80, oil: 20 }
    },
    composite_armor: {
      id: "composite_armor",
      name: "Giáp tổng hợp & pháo nòng trơn",
      description: "Công nghệ luyện kim giáp chịu lực cao phục vụ các dòng xe tăng hạng nặng.",
      reqLevel: 2,
      researchTime: 28,
      cost: { money: 450, steel: 200, oil: 60 }
    },
    guided_rockets: {
      id: "guided_rockets",
      name: "Radar mảng pha & tên lửa dẫn đường",
      description: "Nâng cao độ chính xác cho pháo tự hành, tên lửa phóng loạt và phòng không.",
      reqLevel: 3,
      researchTime: 36,
      cost: { money: 680, steel: 280, oil: 110 }
    },
    jet_propulsion: {
      id: "jet_propulsion",
      name: "Động cơ phản lực & khí động học",
      description: "Công nghệ động cơ siêu thanh cho tiêm kích và hệ thống đẩy hải quân.",
      reqLevel: 4,
      researchTime: 48,
      cost: { money: 950, steel: 400, oil: 220 }
    },
    icbm: {
      id: "icbm",
      name: "Tên lửa đạn đạo chiến lược ICBM",
      description: "Mở khóa vận hành Khu tên lửa ICBM (kết hợp cùng Sở chỉ huy Cấp 5).",
      reqLevel: 5,
      researchTime: 65,
      cost: { money: 1600, steel: 650, oil: 360 }
    }
  },

  UNITS: {
    infantry: {
      id: "infantry", name: "Bộ binh", shortName: "BB",
      description: "Lực lượng nòng cốt, chi phí thấp, huấn luyện nhanh.",
      building: "barracks", reqLevel: 1, trainTime: 6, dispatchKind: "squad", dispatchZone: "barracks",
      cost: { money: 60, steel: 0, oil: 0, manpower: 10 },
      stats: { hp: 130, attack: 12, defense: 5, speed: 3.5, range: 4 }
    },
    commando: {
      id: "commando", name: "Đặc công", shortName: "ĐC",
      description: "Lực lượng tinh nhuệ, cơ động cao, rất mạnh trước lô cốt, pháo và công sự.",
      building: "barracks", reqLevel: 2, trainTime: 10, dispatchKind: "squad", dispatchZone: "barracks",
      cost: { money: 120, steel: 15, oil: 5, manpower: 12 },
      stats: { hp: 165, attack: 24, defense: 9, speed: 4.6, range: 5 }
    },
    engineer: {
      id: "engineer", name: "Công binh", shortName: "CB",
      description: "Tự phát hiện & gỡ mìn địch, đồng thời sửa chữa xe cơ giới phe ta trong trận.",
      building: "barracks", reqLevel: 3, trainTime: 12, dispatchKind: "truck", dispatchZone: "barracks",
      cost: { money: 120, steel: 35, oil: 10, manpower: 10 },
      stats: { hp: 155, attack: 14, defense: 12, speed: 3.8, range: 4 }
    },
    icbm_missile: {
      id: "icbm_missile", name: "Tên lửa ICBM", shortName: "ICBM",
      description: "Vũ khí răn đe chiến lược tầm xa, diệt lính trong vùng nổ và phá hủy 60% giáp/công sự.",
      building: "icbm", reqLevel: 1, trainTime: 45, dispatchKind: "icbm", dispatchZone: "icbm",
      cost: { money: 1500, steel: 600, oil: 350, manpower: 25 },
      stats: { hp: 300, attack: 500, defense: 20, speed: 0, range: 999 }
    },
    apc: {
      id: "apc", name: "Thiết giáp", shortName: "TG",
      description: "Xe thiết giáp 8 bánh cơ động cao, pháo tự động diệt bộ binh và đặc công rất tốt.",
      building: "armor", reqLevel: 1, trainTime: 14, dispatchKind: "apc", dispatchZone: "armor",
      cost: { money: 220, steel: 90, oil: 35, manpower: 8 },
      stats: { hp: 320, attack: 22, defense: 18, speed: 4.8, range: 5 }
    },
    tank: {
      id: "tank", name: "Xe tăng chủ lực", shortName: "Tăng",
      description: "Hỏa lực pháo mạnh, giáp dày, mạnh trước bộ binh nhưng yếu trước công sự chống tăng.",
      building: "armor", reqLevel: 2, trainTime: 22, dispatchKind: "tank", dispatchZone: "armor",
      cost: { money: 380, steel: 180, oil: 65, manpower: 10 },
      stats: { hp: 500, attack: 52, defense: 34, speed: 3.6, range: 6 }
    },
    heavy_tank: {
      id: "heavy_tank", name: "Xe tăng hạng nặng", shortName: "T.Nặng",
      description: "Giáp siêu dày và pháo xuyên giáp cỡ lớn, chuyên đột phá phòng tuyến kiên cố.",
      building: "armor", reqLevel: 4, trainTime: 28, dispatchKind: "tank", dispatchZone: "armor",
      cost: { money: 620, steel: 310, oil: 110, manpower: 12 },
      stats: { hp: 860, attack: 95, defense: 58, speed: 2.9, range: 7 }
    },
    howitzer: {
      id: "howitzer", name: "Pháo mặt đất", shortName: "Pháo",
      description: "Lựu pháo tầm xa bắn gián tiếp, nổ lan mạnh; yếu khi bị địch áp sát.",
      building: "artillery", reqLevel: 1, trainTime: 14, dispatchKind: "truck", dispatchZone: "artillery",
      cost: { money: 200, steel: 95, oil: 25, manpower: 10 },
      stats: { hp: 190, attack: 48, defense: 8, speed: 2.4, range: 11 }
    },
    aa_gun: {
      id: "aa_gun", name: "Phòng không", shortName: "PK",
      description: "Pháo phòng không nòng đôi ưu tiên bắn hạ UAV, trực thăng và tiêm kích địch.",
      building: "artillery", reqLevel: 2, trainTime: 18, dispatchKind: "apc", dispatchZone: "artillery",
      cost: { money: 240, steel: 130, oil: 45, manpower: 10 },
      stats: { hp: 235, attack: 52, defense: 14, speed: 3.4, range: 10 }
    },
    spg: {
      id: "spg", name: "Pháo tự hành", shortName: "PTH",
      description: "Pháo nòng dài bánh xích cơ động, tầm bắn rất xa và sát thương lan mạnh; yếu khi áp sát.",
      building: "artillery", reqLevel: 3, trainTime: 24, dispatchKind: "spg", dispatchZone: "artillery",
      cost: { money: 440, steel: 210, oil: 80, manpower: 12 },
      stats: { hp: 340, attack: 78, defense: 22, speed: 3.3, range: 13 }
    },
    mlrs: {
      id: "mlrs", name: "Tên lửa phóng loạt", shortName: "MLRS",
      description: "Giàn rocket phóng loạt 4 quả hủy diệt diện rộng tầm siêu xa; yếu khi bị áp sát.",
      building: "artillery", reqLevel: 4, trainTime: 30, dispatchKind: "mlrs", dispatchZone: "artillery",
      cost: { money: 620, steel: 280, oil: 120, manpower: 12 },
      stats: { hp: 280, attack: 92, defense: 16, speed: 3.8, range: 15 }
    },
    uav: {
      id: "uav", name: "UAV", shortName: "UAV",
      description: "Trinh sát địch trước trận (mở khóa bắn ICBM), bay qua mọi địa hình, soi mìn và phóng tên lửa nhẹ.",
      building: "airfield", reqLevel: 1, trainTime: 10, dispatchKind: "plane", dispatchZone: "airfield",
      cost: { money: 150, steel: 70, oil: 30, manpower: 4 },
      stats: { hp: 125, attack: 32, defense: 6, speed: 7.2, range: 8 }
    },
    helicopter: {
      id: "helicopter", name: "Trực thăng vũ trang", shortName: "TT",
      description: "Bay vượt địa hình, bắn loạt rocket không đối đất diệt xe tăng & cơ giới cực mạnh.",
      building: "airfield", reqLevel: 2, trainTime: 22, dispatchKind: "helicopter", dispatchZone: "airfield",
      cost: { money: 420, steel: 160, oil: 95, manpower: 8 },
      stats: { hp: 360, attack: 68, defense: 16, speed: 6.5, range: 7 }
    },
    fighter: {
      id: "fighter", name: "Tiêm kích", shortName: "TK",
      description: "Siêu thanh chiếm ưu thế bầu trời, bắn hạ máy bay địch và ném bom phá công sự.",
      building: "airfield", reqLevel: 4, trainTime: 34, dispatchKind: "plane", dispatchZone: "airfield",
      cost: { money: 780, steel: 320, oil: 180, manpower: 10 },
      stats: { hp: 420, attack: 98, defense: 22, speed: 10.5, range: 10 }
    },
    supply_truck: {
      id: "supply_truck", name: "Xe tải hậu cần", shortName: "Tải",
      description: "Vận chuyển đạn dược, lương thực và vật tư sửa chữa tiếp tế cho chiến trường.",
      building: "logistics", reqLevel: 1, trainTime: 10, dispatchKind: "truck", dispatchZone: "logistics",
      cost: { money: 110, steel: 40, oil: 15, manpower: 4 },
      stats: { hp: 150, attack: 4, defense: 8, speed: 5.0, range: 2 }
    },
    fuel_tanker: {
      id: "fuel_tanker", name: "Xe bồn nhiên liệu", shortName: "Bồn",
      description: "Chuyên chở nhiên liệu cơ giới và xăng hàng không, đảm bảo hành quân đường dài.",
      building: "logistics", reqLevel: 2, trainTime: 14, dispatchKind: "fuel", dispatchZone: "logistics",
      cost: { money: 170, steel: 65, oil: 35, manpower: 4 },
      stats: { hp: 165, attack: 0, defense: 7, speed: 4.6, range: 2 }
    },
    landing_craft: {
      id: "landing_craft", name: "Tàu đổ bộ", shortName: "Đổ bộ",
      description: "Chở theo 2 Bộ binh + 1 Xe tăng vượt biển, cập bờ tự động đổ quân lên đất địch.",
      building: "port", reqLevel: 1, trainTime: 20, dispatchKind: "naval", dispatchZone: "port",
      cost: { money: 340, steel: 160, oil: 70, manpower: 16 },
      stats: { hp: 380, attack: 20, defense: 18, speed: 5.0, range: 6 }
    },
    patrol_boat: {
      id: "patrol_boat", name: "Tàu tuần tra", shortName: "Tuần",
      description: "Tàu cao tốc cơ động bảo vệ vùng biển ven bờ, săn tàu ngầm và yểm trợ đổ bộ.",
      building: "port", reqLevel: 1, trainTime: 14, dispatchKind: "naval", dispatchZone: "port",
      cost: { money: 220, steel: 100, oil: 45, manpower: 8 },
      stats: { hp: 310, attack: 26, defense: 14, speed: 6.4, range: 7 }
    },
    warship: {
      id: "warship", name: "Tàu chiến hộ vệ", shortName: "Hộ vệ",
      description: "Tàu hộ vệ trang bị pháo hạm tầm xa bắn hỗ trợ vào bờ và phòng không hạm đội.",
      building: "port", reqLevel: 2, trainTime: 26, dispatchKind: "naval", dispatchZone: "port",
      cost: { money: 480, steel: 240, oil: 110, manpower: 14 },
      stats: { hp: 620, attack: 74, defense: 32, speed: 5.2, range: 10 }
    },
    submarine: {
      id: "submarine", name: "Tàu ngầm", shortName: "Ngầm",
      description: "Tàu ngầm ẩn mình dưới mặt nước, phóng ngư lôi uy lực cực mạnh diệt tàu chiến địch.",
      building: "port", reqLevel: 3, trainTime: 34, dispatchKind: "naval", dispatchZone: "port",
      cost: { money: 740, steel: 340, oil: 160, manpower: 14 },
      stats: { hp: 500, attack: 106, defense: 24, speed: 4.8, range: 9 }
    },
    destroyer: {
      id: "destroyer", name: "Khu trục hạm", shortName: "K.Trục",
      description: "Chiến hạm cỡ lớn bắn pháo hạm siêu xa vào bờ và lưới lửa phòng không cực mạnh.",
      building: "port", reqLevel: 4, trainTime: 44, dispatchKind: "naval", dispatchZone: "port",
      cost: { money: 1120, steel: 520, oil: 240, manpower: 20 },
      stats: { hp: 1050, attack: 112, defense: 50, speed: 4.5, range: 13 }
    },
    aircraft_carrier: {
      id: "aircraft_carrier", name: "Tàu sân bay", shortName: "TSB",
      description: "Soái hạm cỡ lớn (tối đa 2 chiếc), chỉ đi vùng nước sâu, mang 4 máy bay cất/hạ cánh trên boong; yếu khi bị áp sát.",
      building: "port", reqLevel: 5, trainTime: 90, maxCount: 2, dispatchKind: "naval", dispatchZone: "port",
      cost: { money: 3200, steel: 1600, oil: 900, manpower: 60 },
      stats: { hp: 1800, attack: 22, defense: 48, speed: 2.8, range: 10 }
    }
  },

  COUNTRIES: [],

  BATTLE: {
    ALLOWED_UNITS: [
      "infantry", "commando", "engineer",
      "apc", "tank", "heavy_tank",
      "howitzer", "spg", "mlrs", "aa_gun",
      "uav", "helicopter", "fighter",
      "landing_craft", "patrol_boat", "warship", "submarine", "destroyer", "aircraft_carrier"
    ],
    UNIT_GROUPS: {
      infantry_group: { label: "Bộ binh", units: ["infantry", "commando", "engineer"] },
      armor_group: { label: "Cơ giới", units: ["apc", "tank", "heavy_tank"] },
      support_group: { label: "Pháo/PK", units: ["howitzer", "spg", "mlrs", "aa_gun"] },
      air_group: { label: "Không quân", units: ["uav", "helicopter", "fighter"] },
      navy_group: { label: "Hải quân", units: ["landing_craft", "patrol_boat", "warship", "submarine", "destroyer", "aircraft_carrier", "aircraft_carrier"] }
    },
    UAV_RECON: { OIL_COST: 15, ESTIMATE_SPREAD: 0.22 },
    AIR_SUPERIORITY: { GROUND_DAMAGE_BONUS: 0.20, DOMINANCE_RATIO: 1.5 },
    MAP_WIDTH: 120,
    MAP_HEIGHT: 74,

    // Cấu hình riêng cho Chiến trường Ven Biển quy mô 4x (480 x 296)
    COASTAL_4X: {
      WIDTH: 480,
      HEIGHT: 296,
      DEPLOY_ZONES: {
        ground: { minX: -28, maxX: 62, minZ: 74, maxZ: 136 },
        sea:    { minX: -210, maxX: -88, minZ: -115, maxZ: 115 },
        air:    { minX: -210, maxX: -110, minZ: -135, maxZ: -60 }
      },
      DEFENSE_DEPLOY_ZONES: {
        ground: { minX: 70, maxX: 180, minZ: -132, maxZ: -38 },
        sea:    { minX: -195, maxX: -85, minZ: -115, maxZ: 115 },
        air:    { minX: 110, maxX: 205, minZ: -135, maxZ: -55 }
      },
      CAPITAL_POS: { x: 158, z: -102 },
      PLAYER_HQ_DEFENSE_POS: { x: 148, z: -96 },
      ENEMY_BASES: [
        { x: 96, z: -76 },
        { x: 146, z: -26 }
      ],
      BUNKERS: [
        { x: -16, z: -72 }, { x: -12, z: 26 }, { x: -20, z: 88 },
        { x: 46, z: -42 }, { x: 108, z: -56 }
      ],
      AT_GUNS: [
        { x: 12, z: -56 }, { x: 16, z: 18 },
        { x: 78, z: -22 }, { x: 124, z: -76 }
      ],
      MINES: [
        { x: -34, z: -74 }, { x: -32, z: -64 }, { x: -28, z: 24 }, { x: -26, z: 36 },
        { x: -38, z: 92 }, { x: -34, z: 102 }, { x: 4, z: -24 }, { x: 38, z: -26 },
        { x: 76, z: -46 }, { x: 120, z: -78 }
      ],
      NAVAL_ENEMY_SPOTS: [
        { x: -125, z: -85 }, { x: -108, z: -32 }, { x: -118, z: 18 },
        { x: -130, z: 72 }, { x: -95, z: -105 }, { x: -98, z: 102 }
      ]
    },

    // Cấu hình riêng cho Chiến trường Quần Đảo quy mô 4x (480 x 296)
    ARCHIPELAGO_4X: {
      WIDTH: 480,
      HEIGHT: 296,
      DEPLOY_ZONES: {
        ground: { minX: -178, maxX: -104, minZ: 48, maxZ: 102 },
        sea:    { minX: -222, maxX: -148, minZ: -38, maxZ: 34 },
        air:    { minX: -215, maxX: -135, minZ: 68, maxZ: 132 }
      },
      DEFENSE_DEPLOY_ZONES: {
        ground: { minX: 102, maxX: 176, minZ: -102, maxZ: -44 },
        sea:    { minX: 148, maxX: 222, minZ: -34, maxZ: 38 },
        air:    { minX: 130, maxX: 215, minZ: -132, maxZ: -68 }
      },
      CAPITAL_POS: { x: 148, z: -76 },
      PLAYER_HQ_DEFENSE_POS: { x: 146, z: -76 },
      ENEMY_BASES: [
        { x: 12,  z: 10  },
        { x: 134, z: 76  }
      ],
      BUNKERS: [
        { x: -32, z: 14  }, { x: 28,  z: -16 }, { x: -118, z: -64 },
        { x: 112, z: 62  }, { x: 118, z: -56 }
      ],
      AT_GUNS: [
        { x: -14, z: -12 }, { x: 18,  z: 16  },
        { x: 116, z: -84 }, { x: 138, z: 46  }
      ],
      MINES: [
        { x: -46, z: 22  }, { x: -24, z: 12  }, { x: 26,  z: -12 }, { x: 42, z: -22 },
        { x: 96,  z: -48 }, { x: 108, z: -60 }, { x: 122, z: 54  }, { x: -104, z: -56 }
      ],
      NAVAL_ENEMY_SPOTS: [
        { x: 64,  z: -86 }, { x: 68,  z: 84  }, { x: -58, z: -86 },
        { x: 196, z: -18 }, { x: -62, z: 96  }, { x: 184, z: 24  }
      ]
    },

    // Cấu hình riêng cho Chiến trường Tổng Hợp quy mô 4x (480 x 296)
    COMBINED_4X: {
      WIDTH: 480,
      HEIGHT: 296,
      DEPLOY_ZONES: {
        ground: { minX: -66, maxX: 22, minZ: 68, maxZ: 132 },
        sea:    { minX: -222, maxX: -124, minZ: -115, maxZ: 115 },
        air:    { minX: -215, maxX: -125, minZ: -135, maxZ: -62 }
      },
      DEFENSE_DEPLOY_ZONES: {
        ground: { minX: 80, maxX: 176, minZ: -124, maxZ: -36 },
        sea:    { minX: -215, maxX: -125, minZ: -115, maxZ: 115 },
        air:    { minX: 115, maxX: 205, minZ: -135, maxZ: -60 }
      },
      CAPITAL_POS: { x: 154, z: -96 },
      PLAYER_HQ_DEFENSE_POS: { x: 148, z: -94 },
      ENEMY_BASES: [
        { x: 56,  z: -82 },
        { x: 132, z: -22 }
      ],
      BUNKERS: [
        { x: -48, z: -24 }, { x: -16, z: -18 }, { x: 44, z: -22 },
        { x: 86,  z: 14  }, { x: 116, z: -68 }
      ],
      AT_GUNS: [
        { x: -34, z: 16  }, { x: 24,  z: -24 },
        { x: 84,  z: -52 }, { x: 128, z: -78 }
      ],
      MINES: [
        { x: -58, z: 46  }, { x: -36, z: 48  }, { x: -12, z: 32  }, { x: 18, z: -12 },
        { x: 52,  z: -48 }, { x: 82,  z: -62 }, { x: 110, z: -56 }, { x: 74, z: 24  }
      ],
      NAVAL_ENEMY_SPOTS: [
        { x: -154, z: -88 }, { x: -148, z: -38 }, { x: -152, z: 18 },
        { x: -158, z: 72  }, { x: -134, z: -108 }, { x: -132, z: 102 }
      ]
    },

    // Cấu hình riêng cho Chiến trường Nội Lục quy mô 4x (480 x 296 - chỉ Bộ & Không)
    LAND_4X: {
      WIDTH: 480,
      HEIGHT: 296,
      DEPLOY_ZONES: {
        ground: { minX: -182, maxX: -98, minZ: -46, maxZ: 46 },
        sea:    null,
        air:    { minX: -182, maxX: -98, minZ: -116, maxZ: -58 }
      },
      DEFENSE_DEPLOY_ZONES: {
        ground: { minX: 92, maxX: 180, minZ: -46, maxZ: 46 },
        sea:    null,
        air:    { minX: 92, maxX: 180, minZ: -116, maxZ: -58 }
      },
      CAPITAL_POS: { x: 152, z: 0 },
      PLAYER_HQ_DEFENSE_POS: { x: 146, z: 0 },
      ENEMY_BASES: [
        { x: 104, z: -56 },
        { x: 104, z: 56  }
      ],
      BUNKERS: [
        { x: -24, z: -32 }, { x: -22, z: 28  }, { x: 42, z: -26 },
        { x: 42,  z: 26  }, { x: 98,  z: 0   }
      ],
      AT_GUNS: [
        { x: 34, z: -42 }, { x: 34, z: 42  },
        { x: 92, z: -24 }, { x: 92, z: 24  }
      ],
      MINES: [
        { x: -34, z: -18 }, { x: -34, z: 18 }, { x: 24, z: -34 }, { x: 24, z: 34 },
        { x: 56,  z: -12 }, { x: 56,  z: 12 }, { x: 84, z: -32 }, { x: 84, z: 32 }
      ]
    },
    DEPLOY_ZONE: { minX: -52, maxX: -30, minZ: -24, maxZ: 24 },
    DEPLOY_ZONES_BY_TERRAIN: {
      land: {
        ground: { minX: -52, maxX: -30, minZ: -24, maxZ: 24 },
        sea: null,
        air: { minX: -55, maxX: -38, minZ: -32, maxZ: -18 }
      },
      coastal: {
        ground: { minX: -52, maxX: -30, minZ: -28, maxZ: 1 },
        sea: { minX: -54, maxX: -24, minZ: 10, maxZ: 32 },
        air: { minX: -55, maxX: -36, minZ: -33, maxZ: -18 }
      },
      archipelago: {
        ground: { minX: -52, maxX: -31, minZ: -18, maxZ: 12 },
        sea: { minX: -27, maxX: -9, minZ: 13, maxZ: 33 },
        air: { minX: -55, maxX: -36, minZ: -33, maxZ: -20 }
      },
      combined: {
        ground: { minX: -52, maxX: -28, minZ: -29, maxZ: 2 },
        sea: { minX: -54, maxX: -22, minZ: 11, maxZ: 33 },
        air: { minX: -55, maxX: -36, minZ: -34, maxZ: -20 }
      }
    },
    CAPITAL_POS: { x: 42, z: 0 },
    BUNKER_POSITIONS: [
      { x: 18, z: -15 }, { x: 15, z: 0 }, { x: 18, z: 15 }, { x: 31, z: -9 }, { x: 31, z: 9 }
    ],
    AT_GUN_POSITIONS: [
      { x: 12, z: -7.5 }, { x: 12, z: 7.5 }, { x: 25, z: -10 }, { x: 25, z: 10 }, { x: 35, z: 0 }
    ],
    MINE_POSITIONS: [
      { x: -4, z: -9 }, { x: -1, z: -2.5 }, { x: -1, z: 3.5 }, { x: -4, z: 9.5 },
      { x: 4, z: -14 }, { x: 4, z: 14 }, { x: 6, z: -3.5 }, { x: 6, z: 4.5 },
      { x: 11, z: 0 }, { x: 14, z: -19 }, { x: 14, z: 19 }, { x: 20, z: -6 }
    ],
    ENEMY_BASE_POSITIONS: [{ x: 28, z: -18 }, { x: 28, z: 18 }],
    REINFORCE: {
      PLAYER_COOLDOWN: 5.0,
      ENEMY_MIN_INTERVAL: 10.0,
      ENEMY_MAX_INTERVAL: 20.0,
      ENEMY_NORMAL_MIN_WAVE: 1,
      ENEMY_NORMAL_MAX_WAVE: 2,
      ENEMY_LOW_HP_THRESHOLD: 0.5,
      ENEMY_LOW_HP_MIN_WAVE: 2,
      ENEMY_LOW_HP_MAX_WAVE: 4
    },
    OBSTACLES: [
      { x: -12, z: -16, rx: 4.6, rz: 3.4, kind: "hill" },
      { x: -6, z: 14, rx: 4.2, rz: 3.6, kind: "hill" },
      { x: 4, z: -5, rx: 3.0, rz: 3.0, kind: "rock" },
      { x: -16, z: 2, rx: 2.8, rz: 2.8, kind: "rock" },
      { x: 8, z: 18, rx: 3.5, rz: 2.8, kind: "hill" }
    ],
    UNIT_COMBAT: {
      infantry: { category: "infantry", hp: 130, damage: 14, fireRate: 0.95, range: 15.0, aggroRange: 26.0, speed: 4.2, radius: 1.55, projectileType: "bullet", projectileSpeed: 42.0, splashRadius: 0, soldiersPerSquad: 4, vsMult: { tank: 0.5, fort: 0.65, naval: 0.45 } },
      commando: { category: "infantry", hp: 165, damage: 24, fireRate: 0.85, range: 14.0, aggroRange: 28.0, speed: 5.4, radius: 1.55, projectileType: "commando_burst", projectileSpeed: 46.0, splashRadius: 1.4, soldiersPerSquad: 4, vsMult: { fort: 1.85, artillery: 1.9, tank: 0.85 } },
      engineer: { category: "infantry", hp: 155, damage: 11, fireRate: 1.1, range: 12.5, aggroRange: 22.0, speed: 4.3, radius: 1.55, projectileType: "bullet", projectileSpeed: 40.0, splashRadius: 0, soldiersPerSquad: 4, canDefuseMine: true, mineDetectRange: 13.5, mineDefuseRange: 7.5, mineDefuseRate: 1.2, canRepair: true, repairRange: 9.0, repairAmount: 32, repairCooldown: 1.15, vsMult: { tank: 0.55, fort: 0.9 } },
      apc: { category: "vehicle", isVehicle: true, hp: 320, damage: 17, fireRate: 0.65, range: 18.0, aggroRange: 28.0, speed: 5.2, radius: 2.25, projectileType: "autocannon", projectileSpeed: 48.0, splashRadius: 0.8, vsMult: { infantry: 1.5, tank: 0.6, fort: 0.8 } },
      tank: { category: "tank", isVehicle: true, hp: 500, damage: 64, fireRate: 2.35, range: 21.5, aggroRange: 30.0, speed: 3.5, radius: 2.45, projectileType: "shell", projectileSpeed: 28.0, arcHeight: 3.2, splashRadius: 3.2, vsMult: { infantry: 1.45, vehicle: 1.2, fort: 1.1 } },
      heavy_tank: { category: "tank", isVehicle: true, hp: 860, damage: 108, fireRate: 2.75, range: 23.0, aggroRange: 31.0, speed: 2.75, radius: 2.75, projectileType: "heavy_shell", projectileSpeed: 34.0, arcHeight: 2.1, splashRadius: 3.8, vsMult: { infantry: 1.4, tank: 1.25, fort: 1.3 } },
      howitzer: { category: "artillery", isVehicle: true, hp: 190, damage: 78, fireRate: 3.3, range: 38.0, aggroRange: 42.0, closeRangeThreshold: 11.5, closeRangeDamageMult: 0.45, closeRangeTakenMult: 1.55, speed: 2.2, radius: 2.2, projectileType: "artillery_shell", projectileSpeed: 24.0, arcHeight: 8.5, splashRadius: 5.2, vsMult: { infantry: 1.35, fort: 1.3, tank: 0.9, naval: 1.15 } },
      spg: { category: "artillery", isVehicle: true, hp: 310, damage: 102, fireRate: 3.0, range: 43.0, aggroRange: 46.0, closeRangeThreshold: 12.0, closeRangeDamageMult: 0.5, closeRangeTakenMult: 1.45, speed: 3.2, radius: 2.55, projectileType: "artillery_shell", projectileSpeed: 26.0, arcHeight: 9.2, splashRadius: 5.8, vsMult: { infantry: 1.35, fort: 1.4, tank: 1.05, naval: 1.2 } },
      mlrs: { category: "artillery", isVehicle: true, hp: 250, damage: 36, salvoCount: 4, salvoDelay: 0.14, fireRate: 5.0, range: 46.0, aggroRange: 48.0, closeRangeThreshold: 13.0, closeRangeDamageMult: 0.4, closeRangeTakenMult: 1.6, speed: 3.6, radius: 2.55, projectileType: "rocket", projectileSpeed: 30.0, arcHeight: 7.5, splashRadius: 4.8, vsMult: { infantry: 1.45, vehicle: 1.25, fort: 1.25 } },
      aa_gun: { category: "vehicle", isVehicle: true, canTargetAir: true, prioritizeAir: true, hp: 235, damage: 14, fireRate: 0.52, range: 32.0, aggroRange: 38.0, speed: 3.5, radius: 2.25, projectileType: "aa_burst", projectileSpeed: 64.0, splashRadius: 0.8, vsMult: { air: 3.4, infantry: 1.0, tank: 0.35, fort: 0.4 } },
      uav: { category: "air", isAir: true, flyHeight: 9.2, canTargetAir: false, canDetectMine: true, mineDetectRange: 18.0, hp: 125, damage: 26, fireRate: 1.55, range: 24.0, aggroRange: 36.0, speed: 9.2, radius: 1.7, projectileType: "air_rocket", projectileSpeed: 42.0, arcHeight: 0, splashRadius: 2.4, vsMult: { artillery: 1.45, infantry: 1.25, fort: 1.1 } },
      helicopter: { category: "air", isAir: true, flyHeight: 7.4, canTargetAir: true, hp: 360, damage: 34, salvoCount: 2, salvoDelay: 0.16, fireRate: 2.0, range: 23.0, aggroRange: 36.0, speed: 7.4, radius: 2.25, projectileType: "air_rocket", projectileSpeed: 45.0, arcHeight: 0, splashRadius: 2.9, vsMult: { tank: 1.65, vehicle: 1.45, infantry: 1.35, naval: 1.25, air: 0.85 } },
      fighter: { category: "air", isAir: true, flyHeight: 12.2, canTargetAir: true, prioritizeAir: true, hp: 420, damage: 98, fireRate: 3.1, range: 28.0, aggroRange: 48.0, speed: 12.2, radius: 2.5, projectileType: "air_bomb", projectileSpeed: 30.0, arcHeight: 0, splashRadius: 5.5, vsMult: { air: 1.85, fort: 1.55, artillery: 1.5, tank: 1.35, naval: 1.35 } },
      landing_craft: { category: "naval", isNaval: true, isTransport: true, cargoUnits: ["infantry", "infantry", "tank"], hp: 380, damage: 18, fireRate: 1.0, range: 18.0, aggroRange: 26.0, speed: 5.4, radius: 2.6, projectileType: "autocannon", projectileSpeed: 46.0, splashRadius: 0.8, vsMult: { infantry: 1.2, fort: 0.7 } },
      patrol_boat: { category: "naval", isNaval: true, canTargetAir: true, hp: 310, damage: 21, fireRate: 0.72, range: 25.0, aggroRange: 36.0, speed: 6.8, radius: 2.2, projectileType: "autocannon", projectileSpeed: 52.0, splashRadius: 1.0, vsMult: { naval: 1.35, infantry: 1.35, air: 1.25 } },
      warship: { category: "naval", isNaval: true, canTargetAir: true, hp: 620, damage: 78, fireRate: 2.2, range: 36.0, aggroRange: 44.0, speed: 4.8, radius: 2.9, projectileType: "naval_shell", projectileSpeed: 32.0, arcHeight: 6.0, splashRadius: 4.2, vsMult: { fort: 1.4, infantry: 1.3, tank: 1.15, naval: 1.25, air: 1.4 } },
      submarine: { category: "naval", isNaval: true, isSubmarine: true, hp: 500, damage: 120, fireRate: 2.8, range: 32.0, aggroRange: 42.0, speed: 4.6, radius: 2.5, projectileType: "torpedo", projectileSpeed: 24.0, arcHeight: 0, splashRadius: 3.4, vsMult: { naval: 2.1, fort: 1.2, tank: 0.85 } },
      destroyer: { category: "naval", isNaval: true, canTargetAir: true, prioritizeAir: false, hp: 1050, damage: 82, salvoCount: 2, salvoDelay: 0.22, fireRate: 3.1, range: 44.0, aggroRange: 50.0, speed: 4.2, radius: 3.4, projectileType: "naval_shell", projectileSpeed: 34.0, arcHeight: 7.4, splashRadius: 5.2, vsMult: { fort: 1.6, naval: 1.45, tank: 1.3, infantry: 1.35, air: 1.85 } },
      aircraft_carrier: { category: "naval", isNaval: true, isCarrier: true, deepWaterOnly: true, canTargetAir: true, prioritizeAir: true, hp: 1800, damage: 22, fireRate: 1.4, range: 28.0, aggroRange: 44.0, closeRangeThreshold: 14.0, closeRangeTakenMult: 1.5, speed: 2.8, radius: 5.4, projectileType: "aa_burst", projectileSpeed: 60.0, splashRadius: 0.8, maxAircraft: 4, launchInterval: 4.0, vsMult: { air: 2.2, naval: 0.55, fort: 0.4 } },
      bunker: { category: "fort", hp: 360, damage: 24, fireRate: 1.15, range: 21.0, aggroRange: 23.0, speed: 0, radius: 2.8, projectileType: "bullet", projectileSpeed: 44.0, splashRadius: 0, vsMult: { infantry: 1.2, tank: 0.6 } },
      at_gun: { category: "fort", hp: 320, damage: 74, fireRate: 2.0, range: 26.0, aggroRange: 28.0, speed: 0, radius: 2.6, projectileType: "heavy_shell", projectileSpeed: 42.0, arcHeight: 1.2, splashRadius: 1.4, vsMult: { tank: 2.05, vehicle: 1.55, naval: 1.35, infantry: 0.45 } },
      mine: { category: "mine", hp: 10, damage: 175, triggerRadius: 2.7, splashRadius: 4.5, radius: 1.2, vsMult: { tank: 1.55, vehicle: 1.35, infantry: 0.65 } },
      enemy_base: { category: "fort", hp: 520, damage: 18, fireRate: 1.4, range: 18.0, aggroRange: 20.0, speed: 0, radius: 3.6, projectileType: "bullet", projectileSpeed: 42.0, splashRadius: 0 },
      capital: { category: "fort", hp: 1100, damage: 0, fireRate: 99, range: 0, aggroRange: 0, speed: 0, radius: 5.2 },
      player_hq: { category: "fort", hp: 1800, damage: 28, fireRate: 1.1, range: 22.0, aggroRange: 24.0, canTargetAir: true, speed: 0, radius: 4.8, projectileType: "autocannon", projectileSpeed: 48.0, splashRadius: 1.0 }
    },
    FX_POOL: { MAX_PROJECTILES: 120, MAX_PARTICLES: 250, MAX_CRATERS: 36, WRECK_DURATION: 12.0 }
  },

  ICBM: {
    MAX_PER_BATTLE: 2, MAX_PER_BATTLE_CAP: 3, COUNTDOWN_SEC: 8.0, COOLDOWN_SEC: 60.0,
    BLAST_RADIUS: 18.0, INFANTRY_DAMAGE_RATIO: 1.0, ARMOR_FORT_DAMAGE_RATIO: 0.60,
    CAPITAL_MAX_DAMAGE_RATIO: 0.25, AIR_DAMAGE_RATIO: 0.75, SUPERPOWER_INTERCEPT_CHANCE: 0.40,
    REQUIRE_SCOUTED: true
  },

  COUNTERATTACK: {
    MIN_CONQUERED_COUNTRIES: 3, WARNING_SEC: 60.0, MIN_INTERVAL_SEC: 300.0, MAX_INTERVAL_SEC: 480.0,
    BASE_ATTACK_CHANCE: 0.35, BASE_LOSS_RESOURCE_RATIO: 0.20,
    DEFENSE_WIN_REWARD: { money: 550, steel: 220, oil: 150, manpower: 40 }
  },

  OCCUPATION: {
    RECAPTURE_ENEMY_BONUS: 0.30, RECAPTURE_FORT_BONUS: 0.20, MAX_ENEMY_MULTIPLIER: 2.5,
    RECAPTURE_CP_BONUS: 0.15, MIN_ATTACK_RATIO: 0.60, TAX_INTERVAL_SEC: 30,
    TAX_BASE_YIELD_RATIO: 0.22, FREE_REGEN_PCT_PER_SEC: 0.35,
    TAX_LEVELS: {
      low: { label: "Thấp", incomeMult: 0.7, depletionPerTax: 4.5, unrestPerSec: 0.08 },
      medium: { label: "Vừa", incomeMult: 1.0, depletionPerTax: 6.0, unrestPerSec: 0.24 },
      high: { label: "Cao", incomeMult: 1.5, depletionPerTax: 10.0, unrestPerSec: 0.58 }
    },
    PACIFICATION: {
      GARRISON_SLOW_PER_CP: 0.025, GARRISON_MAX_SLOW: 0.35, SCHOOL_SLOW: 0.25,
      HOSPITAL_SLOW: 0.25, MAX_TOTAL_SLOW: 0.85,
      TIER_COST_MULT: { small: 1.0, regional: 1.8, superpower: 3.0 },
      SCHOOL_BASE_COST: { money: 320, steel: 110, oil: 0 },
      HOSPITAL_BASE_COST: { money: 380, steel: 130, oil: 40 }
    }
  },

  CAMERA: {
    FRUSTUM_SIZE: 36, MIN_ZOOM: 0.5, MAX_ZOOM: 2.2, PAN_LIMIT: 45, BASE_GROUND_SIZE: 100
  }
};
