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
      tank: 4,
      spg: 4,
      aa_gun: 3,
      uav: 2,
      helicopter: 5,
      fighter: 5,
      landing_craft: 3,
      destroyer: 6,
      submarine: 5,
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
      units: ["infantry", "commando"]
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
      units: ["tank"]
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
      units: ["spg", "aa_gun"]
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
      units: []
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
      units: ["landing_craft", "destroyer", "submarine", "aircraft_carrier"]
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
      description: "Lực lượng nòng cốt chiếm cứ điểm, khắc chế Đặc công; yếu trước Xe tăng và Pháo.",
      building: "barracks", reqLevel: 1, trainTime: 6, dispatchKind: "squad", dispatchZone: "barracks",
      cost: { money: 60, steel: 0, oil: 0, manpower: 10 },
      stats: { hp: 140, attack: 15, defense: 5, speed: 4.2, range: 15 }
    },
    commando: {
      id: "commando", name: "Đặc công", shortName: "ĐC",
      description: "Lực lượng tinh nhuệ kiêm phát hiện & gỡ mìn, rất mạnh trước Pháo, Lô cốt, Radar; yếu trước Bộ binh và Trực thăng.",
      building: "barracks", reqLevel: 2, trainTime: 10, dispatchKind: "squad", dispatchZone: "barracks",
      cost: { money: 130, steel: 25, oil: 10, manpower: 12 },
      stats: { hp: 175, attack: 26, defense: 10, speed: 5.4, range: 14 }
    },
    icbm_missile: {
      id: "icbm_missile", name: "Tên lửa ICBM", shortName: "ICBM",
      description: "Vũ khí răn đe chiến lược tầm xa, diệt lính trong vùng nổ và phá hủy 60% giáp/công sự.",
      building: "icbm", reqLevel: 1, trainTime: 45, dispatchKind: "icbm", dispatchZone: "icbm",
      cost: { money: 1500, steel: 600, oil: 350, manpower: 25 },
      stats: { hp: 300, attack: 500, defense: 20, speed: 0, range: 999 }
    },
    tank: {
      id: "tank", name: "Xe tăng", shortName: "Tăng",
      description: "Thiết giáp nòng cốt giáp dày, khắc chế Bộ binh và Phòng không; sợ Trực thăng và Mìn.",
      building: "armor", reqLevel: 1, trainTime: 20, dispatchKind: "tank", dispatchZone: "armor",
      cost: { money: 380, steel: 180, oil: 65, manpower: 10 },
      stats: { hp: 560, attack: 68, defense: 38, speed: 3.6, range: 22 }
    },
    spg: {
      id: "spg", name: "Pháo", shortName: "Pháo",
      description: "Pháo cơ động tầm xa nổ lan mạnh diệt Lô cốt và đám đông; yếu khi bị Đặc công áp sát hoặc Tiêm kích.",
      building: "artillery", reqLevel: 1, trainTime: 22, dispatchKind: "spg", dispatchZone: "artillery",
      cost: { money: 420, steel: 200, oil: 75, manpower: 12 },
      stats: { hp: 300, attack: 95, defense: 18, speed: 3.2, range: 43 }
    },
    aa_gun: {
      id: "aa_gun", name: "Phòng không", shortName: "PK",
      description: "Pháo phòng không chuyên bắn hạ máy bay và đánh chặn rocket; yếu trước Xe tăng và Pháo.",
      building: "artillery", reqLevel: 2, trainTime: 18, dispatchKind: "apc", dispatchZone: "artillery",
      cost: { money: 250, steel: 130, oil: 45, manpower: 10 },
      stats: { hp: 250, attack: 18, defense: 14, speed: 3.5, range: 33 }
    },
    uav: {
      id: "uav", name: "UAV", shortName: "UAV",
      description: "Trinh sát địch trước trận (mở khóa ICBM), soi mìn và chỉ điểm tăng sát thương/tầm cho Pháo; sợ Phòng không và Tiêm kích.",
      building: "airfield", reqLevel: 1, trainTime: 10, dispatchKind: "plane", dispatchZone: "airfield",
      cost: { money: 150, steel: 70, oil: 30, manpower: 4 },
      stats: { hp: 130, attack: 24, defense: 6, speed: 9.2, range: 24 }
    },
    helicopter: {
      id: "helicopter", name: "Trực thăng", shortName: "TT",
      description: "Bay vượt địa hình, săn Xe tăng và Tàu ngầm cực mạnh; sợ Phòng không và Tiêm kích.",
      building: "airfield", reqLevel: 2, trainTime: 22, dispatchKind: "helicopter", dispatchZone: "airfield",
      cost: { money: 420, steel: 160, oil: 95, manpower: 8 },
      stats: { hp: 370, attack: 72, defense: 16, speed: 7.4, range: 23 }
    },
    fighter: {
      id: "fighter", name: "Tiêm kích", shortName: "TK",
      description: "Chiếm ưu thế bầu trời, diệt máy bay và Pháo địch; sợ Phòng không và Khu trục hạm.",
      building: "airfield", reqLevel: 4, trainTime: 34, dispatchKind: "plane", dispatchZone: "airfield",
      cost: { money: 780, steel: 320, oil: 180, manpower: 10 },
      stats: { hp: 430, attack: 98, defense: 22, speed: 12.2, range: 28 }
    },
    landing_craft: {
      id: "landing_craft", name: "Tàu đổ bộ", shortName: "Đổ bộ",
      description: "Chở theo 2 Bộ binh + 1 Xe tăng vượt biển, cập bờ tự động đổ quân; yếu trước mọi tàu chiến.",
      building: "port", reqLevel: 1, trainTime: 20, dispatchKind: "naval", dispatchZone: "port",
      cost: { money: 340, steel: 160, oil: 70, manpower: 16 },
      stats: { hp: 400, attack: 18, defense: 18, speed: 5.4, range: 18 }
    },
    destroyer: {
      id: "destroyer", name: "Khu trục hạm", shortName: "K.Trục",
      description: "Chiến hạm đa năng bắn pháo hạm phá công sự ven bờ và phòng không mạnh; sợ Tàu ngầm.",
      building: "port", reqLevel: 2, trainTime: 34, dispatchKind: "naval", dispatchZone: "port",
      cost: { money: 920, steel: 440, oil: 200, manpower: 18 },
      stats: { hp: 980, attack: 82, defense: 45, speed: 4.5, range: 42 }
    },
    submarine: {
      id: "submarine", name: "Tàu ngầm", shortName: "Ngầm",
      description: "Tàu ngầm ẩn mình phóng ngư lôi uy lực diệt Khu trục hạm và Tàu sân bay; sợ Trực thăng.",
      building: "port", reqLevel: 3, trainTime: 34, dispatchKind: "naval", dispatchZone: "port",
      cost: { money: 740, steel: 340, oil: 160, manpower: 14 },
      stats: { hp: 520, attack: 125, defense: 24, speed: 4.6, range: 32 }
    },
    aircraft_carrier: {
      id: "aircraft_carrier", name: "Tàu sân bay", shortName: "TSB",
      description: "Soái hạm cỡ lớn (tối đa 2 chiếc), chỉ đi vùng nước sâu, mang 4 máy bay hỗ trợ từ xa; sợ Tàu ngầm.",
      building: "port", reqLevel: 5, trainTime: 90, maxCount: 2, dispatchKind: "naval", dispatchZone: "port",
      cost: { money: 3200, steel: 1600, oil: 900, manpower: 60 },
      stats: { hp: 1800, attack: 22, defense: 48, speed: 2.8, range: 28 }
    }
  },

  COUNTRIES: [],

  BATTLE: {
    ALLOWED_UNITS: [
      "infantry", "commando",
      "tank", "spg", "aa_gun",
      "uav", "helicopter", "fighter",
      "landing_craft", "destroyer", "submarine", "aircraft_carrier"
    ],
    UNIT_GROUPS: {
      infantry_group: { label: "Bộ binh", units: ["infantry", "commando"] },
      armor_group: { label: "Thiết giáp & Pháo", units: ["tank", "spg", "aa_gun"] },
      air_group: { label: "Không quân", units: ["uav", "helicopter", "fighter"] },
      navy_group: { label: "Hải quân", units: ["landing_craft", "destroyer", "submarine", "aircraft_carrier"] }
    },
    UAV_RECON: { OIL_COST: 15, ESTIMATE_SPREAD: 0.22 },
    CAPTURE_POINTS: {
      CAPTURE_TIME_SEC: 10.0,
      CAPTURE_RADIUS: 14.0,
      DEPLOY_RADIUS: 18.0,
      AIRFIELD_COOLDOWN_MULT: 0.5,
      OIL_SKILL_COOLDOWN_MULT: 0.65,
      BY_TERRAIN: {
        coastal: [
          { id: "c_port", name: "Cảng Thị Trấn", kind: "port", x: -12, z: -16, seaSpawn: { x: -72, z: -16 } },
          { id: "c_bridge", name: "Đầu Cầu Giữa", kind: "bridgehead", x: 34, z: 4 },
          { id: "c_air", name: "Sân Bay Bắc", kind: "airfield", x: 46, z: -68 },
          { id: "c_radar", name: "Trạm Radar Đông", kind: "radar", x: 104, z: 16 },
          { id: "c_oil", name: "Kho Dầu Nam", kind: "oil_depot", x: 76, z: 72 }
        ],
        archipelago: [
          { id: "a_center", name: "Đầu Cầu Đảo Giữa", kind: "bridgehead", x: 0, z: 0 },
          { id: "a_port", name: "Cảng Đảo Bắc", kind: "port", x: -124, z: -68, seaSpawn: { x: -82, z: -88 } },
          { id: "a_air", name: "Sân Bay Đảo Nam", kind: "airfield", x: 126, z: 70 },
          { id: "a_radar", name: "Trạm Radar Trung Tâm", kind: "radar", x: 18, z: -12 }
        ],
        combined: [
          { id: "cb_port", name: "Cảng Thành Phố", kind: "port", x: -56, z: 12, seaSpawn: { x: -144, z: 12 } },
          { id: "cb_bridge", name: "Đầu Cầu Sông", kind: "bridgehead", x: 18, z: -18 },
          { id: "cb_air", name: "Sân Bay Nam", kind: "airfield", x: 56, z: 66 },
          { id: "cb_radar", name: "Trạm Radar Đồi", kind: "radar", x: 92, z: 16 },
          { id: "cb_oil", name: "Kho Dầu Đông", kind: "oil_depot", x: 124, z: 54 }
        ],
        land: [
          { id: "l_town", name: "Thị Trấn Trung Tâm", kind: "town", x: -46, z: -4 },
          { id: "l_bridge", name: "Đầu Cầu Sông", kind: "bridgehead", x: 12, z: 20 },
          { id: "l_air", name: "Sân Bay Tây Nam", kind: "airfield", x: -116, z: 68 },
          { id: "l_radar", name: "Trạm Radar Bắc", kind: "radar", x: 96, z: -54 },
          { id: "l_oil", name: "Kho Dầu Nam", kind: "oil_depot", x: 96, z: 56 }
        ]
      }
    },
    AIR_SUPERIORITY: { GROUND_DAMAGE_BONUS: 0.20, DOMINANCE_RATIO: 1.5 },
    COMMANDER_SKILLS: {
      WARNING_SEC: 3.0,
      LEVEL_XP: [0, 100, 250, 450, 700],
      LEVEL_POWER_MULT: [1.0, 1.1, 1.2, 1.3, 1.45],
      LEVEL_CD_MULT: [1.0, 0.95, 0.9, 0.85, 0.8],
      BATTLE_XP: {
        win_small: 60,
        win_regional: 110,
        win_superpower: 180,
        win_defense: 90,
        loss_or_retreat: 25
      },
      SKILLS: {
        smoke_screen: { id: "smoke_screen", domain: "ground", reqLevel: 1, name: "💨 Màn khói", cooldown: 60, radius: 18.0, duration: 8.0, missChance: 0.65 },
        field_repair: { id: "field_repair", domain: "ground", reqLevel: 3, name: "🩹 Sửa chữa & Cấp cứu", cooldown: 75, radius: 18.0, healRatio: 0.45 },
        naval_barrage: { id: "naval_barrage", domain: "sea", reqLevel: 1, name: "🚢 Pháo kích biển", cooldown: 70, radius: 16.0, shots: 6, damage: 140, splash: 5.5 },
        sea_mines: { id: "sea_mines", domain: "sea", reqLevel: 3, name: "💣 Thủy lôi", cooldown: 80, radius: 15.0, count: 5, damage: 260 },
        airstrike_run: { id: "airstrike_run", domain: "air", reqLevel: 1, name: "✈️ Không kích dải", cooldown: 75, radius: 16.0, stripLength: 34.0, shots: 5, damage: 135, splash: 6.0 },
        paratroopers: { id: "paratroopers", domain: "air", reqLevel: 3, name: "🪂 Thả lính dù", cooldown: 90, radius: 12.0 }
      }
    },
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
        ground: { minX: 62, maxX: 136, minZ: -128, maxZ: -82 },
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
        ground: { minX: -164, maxX: -112, minZ: 56, maxZ: 92 },
        sea:    { minX: -222, maxX: -148, minZ: -38, maxZ: 34 },
        air:    { minX: -215, maxX: -135, minZ: 68, maxZ: 132 }
      },
      DEFENSE_DEPLOY_ZONES: {
        ground: { minX: 112, maxX: 164, minZ: -92, maxZ: -56 },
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
        ground: { minX: 105, maxX: 165, minZ: -70, maxZ: -20 },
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
        ground: { minX: -176, maxX: -98, minZ: -46, maxZ: 46 },
        sea:    null,
        air:    { minX: -182, maxX: -98, minZ: -116, maxZ: -58 }
      },
      DEFENSE_DEPLOY_ZONES: {
        ground: { minX: 92, maxX: 174, minZ: -46, maxZ: 46 },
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
      infantry: { category: "infantry", hp: 140, damage: 15, fireRate: 0.95, range: 15.0, aggroRange: 26.0, speed: 4.2, radius: 1.55, projectileType: "bullet", projectileSpeed: 42.0, splashRadius: 0, soldiersPerSquad: 4, vsMult: { commando: 1.65, tank: 0.45, fort: 0.65, naval: 0.45 } },
      commando: { category: "commando", hp: 175, damage: 26, fireRate: 0.85, range: 14.0, aggroRange: 28.0, speed: 5.4, radius: 1.55, projectileType: "commando_burst", projectileSpeed: 46.0, splashRadius: 1.4, soldiersPerSquad: 4, canDefuseMine: true, mineDetectRange: 13.5, mineDefuseRange: 7.5, mineDefuseRate: 1.2, vsMult: { fort: 1.9, artillery: 2.0, infantry: 0.65, tank: 0.85 } },
      tank: { category: "tank", isVehicle: true, hp: 560, damage: 68, fireRate: 2.25, range: 22.0, aggroRange: 30.0, speed: 3.6, radius: 2.45, projectileType: "shell", projectileSpeed: 29.0, arcHeight: 3.0, splashRadius: 3.2, vsMult: { infantry: 1.65, commando: 1.35, aa: 1.65, fort: 1.15 } },
      spg: { category: "artillery", isVehicle: true, hp: 300, damage: 95, fireRate: 3.0, range: 43.0, aggroRange: 46.0, closeRangeThreshold: 12.0, closeRangeDamageMult: 0.45, closeRangeTakenMult: 1.6, speed: 3.2, radius: 2.55, projectileType: "artillery_shell", projectileSpeed: 26.0, arcHeight: 9.0, splashRadius: 5.5, vsMult: { fort: 1.5, infantry: 1.5, commando: 1.15, tank: 0.95, naval: 1.15 } },
      aa_gun: { category: "aa", isVehicle: true, canTargetAir: true, prioritizeAir: true, hp: 250, damage: 18, fireRate: 0.52, range: 33.0, aggroRange: 38.0, speed: 3.5, radius: 2.25, projectileType: "aa_burst", projectileSpeed: 64.0, splashRadius: 0.8, vsMult: { air: 3.4, infantry: 0.9, tank: 0.35, artillery: 0.4, fort: 0.4 } },
      uav: { category: "air", isAir: true, flyHeight: 9.2, canTargetAir: false, canDetectMine: true, mineDetectRange: 18.0, canSpotForArtillery: true, spotRange: 26.0, hp: 130, damage: 24, fireRate: 1.55, range: 24.0, aggroRange: 36.0, speed: 9.2, radius: 1.7, projectileType: "air_rocket", projectileSpeed: 42.0, arcHeight: 0, splashRadius: 2.4, vsMult: { artillery: 1.35, infantry: 1.2, fort: 1.1 } },
      helicopter: { category: "air", isAir: true, flyHeight: 7.4, canTargetAir: true, hp: 370, damage: 36, salvoCount: 2, salvoDelay: 0.16, fireRate: 2.0, range: 23.0, aggroRange: 36.0, speed: 7.4, radius: 2.25, projectileType: "air_rocket", projectileSpeed: 45.0, arcHeight: 0, splashRadius: 2.9, vsMult: { tank: 1.75, submarine: 2.1, commando: 1.5, infantry: 1.3, naval: 1.2, air: 0.75 } },
      fighter: { category: "air", isAir: true, flyHeight: 12.2, canTargetAir: true, prioritizeAir: true, hp: 430, damage: 98, fireRate: 3.1, range: 28.0, aggroRange: 48.0, speed: 12.2, radius: 2.5, projectileType: "air_bomb", projectileSpeed: 30.0, arcHeight: 0, splashRadius: 5.5, vsMult: { air: 1.9, artillery: 1.75, fort: 1.45, tank: 1.25, naval: 1.1 } },
      landing_craft: { category: "naval", isNaval: true, isTransport: true, cargoUnits: ["infantry", "infantry", "tank"], hp: 400, damage: 18, fireRate: 1.0, range: 18.0, aggroRange: 26.0, speed: 5.4, radius: 2.6, projectileType: "autocannon", projectileSpeed: 46.0, splashRadius: 0.8, vsMult: { infantry: 1.2, naval: 0.4, submarine: 0.3 } },
      destroyer: { category: "naval", isNaval: true, canTargetAir: true, prioritizeAir: false, hp: 980, damage: 82, salvoCount: 2, salvoDelay: 0.22, fireRate: 3.1, range: 42.0, aggroRange: 48.0, speed: 4.5, radius: 3.4, projectileType: "naval_shell", projectileSpeed: 34.0, arcHeight: 7.4, splashRadius: 5.0, vsMult: { air: 2.0, fort: 1.65, infantry: 1.35, tank: 1.25, naval: 1.35, submarine: 0.55 } },
      submarine: { category: "submarine", isNaval: true, isSubmarine: true, hp: 520, damage: 125, fireRate: 2.8, range: 32.0, aggroRange: 42.0, speed: 4.6, radius: 2.5, projectileType: "torpedo", projectileSpeed: 24.0, arcHeight: 0, splashRadius: 3.4, vsMult: { naval: 2.2, carrier: 2.4, fort: 1.1, tank: 0.8 } },
      aircraft_carrier: { category: "carrier", isNaval: true, isCarrier: true, deepWaterOnly: true, canTargetAir: true, prioritizeAir: true, hp: 1800, damage: 22, fireRate: 1.4, range: 28.0, aggroRange: 44.0, closeRangeThreshold: 14.0, closeRangeTakenMult: 1.5, speed: 2.8, radius: 5.4, projectileType: "aa_burst", projectileSpeed: 60.0, splashRadius: 0.8, maxAircraft: 4, launchInterval: 4.0, vsMult: { air: 2.2, naval: 0.55, fort: 0.4 } },
      bunker: { category: "fort", hp: 360, damage: 24, fireRate: 1.15, range: 21.0, aggroRange: 23.0, speed: 0, radius: 2.8, projectileType: "bullet", projectileSpeed: 44.0, splashRadius: 0, vsMult: { infantry: 1.2, commando: 0.8, tank: 0.6 } },
      at_gun: { category: "fort", hp: 320, damage: 74, fireRate: 2.0, range: 26.0, aggroRange: 28.0, speed: 0, radius: 2.6, projectileType: "heavy_shell", projectileSpeed: 42.0, arcHeight: 1.2, splashRadius: 1.4, vsMult: { tank: 2.05, aa: 1.5, naval: 1.35, infantry: 0.45 } },
      mine: { category: "mine", hp: 10, damage: 175, triggerRadius: 2.7, splashRadius: 4.5, radius: 1.2, vsMult: { tank: 1.65, aa: 1.35, infantry: 0.65 } },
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

  FRONTLINE: {
    VERSION: "1.0.34",
    SPEEDS: {
      infantry: 4.2,
      commando: 4.6,
      tank: 4.6,
      truck: 7.5,
      howitzer: 0
    },
    UNITS: {
      infantry: { name: "Bộ binh",   hp: 140, damage: 16, range: 28, fireRate: 0.9,  radius: 0.85, houseDamage: 5,   ammo: 40, cost: 35, squadSize: 5, sight: 44 },
      commando: { name: "Đặc công",  hp: 175, damage: 24, range: 26, fireRate: 0.75, radius: 0.85, houseDamage: 18,  ammo: 36, cost: 55, squadSize: 4, sight: 50, canRepairBridge: true },
      tank:     { name: "Xe tăng",   hp: 580, damage: 78, range: 44, fireRate: 2.3,  radius: 3.4,  splash: 4.5, houseDamage: 90,  ammo: 18, cost: 90, squadSize: 1, sight: 52, frontArmorMult: 0.55 },
      truck:    { name: "Xe tiếp tế", hp: 220, damage: 0,  range: 0,  fireRate: 99,   radius: 2.8,  splash: 0,   houseDamage: 0,   ammo: 0,  cost: 30, squadSize: 1, sight: 36 },
      howitzer: { name: "Pháo",      hp: 250, damage: 95, range: 82, fireRate: 3.4,  radius: 3.0,  splash: 6.5, houseDamage: 125, ammo: 15, cost: 80, squadSize: 1, sight: 42 }
    },
    COVER_REDUCTION: {
      trench: 0.45,
      stone_wall: 0.45,
      wreck: 0.40,
      house: 0.50
    },
    TERRAIN: {
      forestTankSpeedMult: 0.55,
      forestConcealRange: 20,
      highHillMinY: 5.2,
      highHillRangeMult: 1.25,
      steepSlopeLimit: 0.46
    },
    STRUCTURES: {
      houseMaxHp: 300,
      fortMaxHp: 260,
      bridgeMaxHp: 450,
      bridgeRepairSec: 12,
      outpostMaxHp: 360,
      outpostCost: 75,
      outpostBlastRadius: 12,
      outpostBlastDamage: 110
    },
    OBJECTIVES: {
      initialMorale: 100,
      matchDurationSec: 780, // 13 phút (trong khung 10-15 phút)
      moraleDrainIntervalSec: 5,
      moraleDrainPerTownDiff: 1,
      moraleOnCapture: 2,
      moraleOnLoseTown: -4,
      moraleOnLoseTank: -2,
      moraleOnLoseSupplyTruck: -3,
      captureTimeSec: 10,
      captureRadius: 20
    },
    SUPPLY: {
      initialPoints: 80,
      truckDeliverPoints: 45,
      truckSpawnIntervalSec: 28,
      maxActiveTrucksPerTeam: 2,
      uavSkillCost: 35,
      uavDurationSec: 18,
      artillerySkillCost: 60
    },
    SOLDIER_BEHAVIOR: {
      suppressionThreshold: 3,   // bị bắn >= 3 phát trong 4s thì nằm (prone)
      retreatLossRatio: 0.50,    // mất >= 50% tiểu đội hoặc bị đánh sườn thì rút
      surrenderEnemyRatio: 2.5,  // bị vây áp đảo thì đầu hàng
      carryWoundedSpeedMult: 0.65,
      veterancyKills: [2, 5, 10],
      veterancyBonusPerRank: 0.12
    },
    AI: {
      DIFFICULTIES: {
        easy:   { label: "Dễ",         thinkInterval: 3.5, reactionDelay: 1.2 },
        normal: { label: "Trung bình", thinkInterval: 2.2, reactionDelay: 0.6 },
        hard:   { label: "Khó",        thinkInterval: 1.2, reactionDelay: 0.2 }
      },
      PERSONALITIES: ["rush", "defend", "ambush_supply", "armor_focus"]
    },
    MISSIONS: {
      conquest: { id: "conquest", name: "Giành đất",  durationSec: 840, desc: "Chiếm giữ đa số trong 5 thị trấn để kéo sĩ khí địch về 0." },
      defense:  { id: "defense",  name: "Phòng thủ",  durationSec: 720, desc: "Ta giữ sẵn 3 thị trấn; giữ ít nhất 2 thị trấn đến hết 12 phút hoặc đánh sĩ khí địch về 0." },
      raid:     { id: "raid",     name: "Đột kích",   durationSec: 720, desc: "Đánh chiếm 2 thị trấn bờ Đông (Đồi Thông & Thị Trấn Đông) hoặc phá tiền đồn địch trong 12 phút." },
      escort:   { id: "escort",   name: "Hộ tống",    durationSec: 780, desc: "Hộ tống thành công 3 chuyến xe tiếp tế tới tiền tuyến; mất quá 3 xe tiếp tế là thua." },
      landing:  { id: "landing",  name: "Đổ bộ",      durationSec: 840, desc: "Xuất phát từ ven biển, chiếm Cảng + Cầu Giữa + ít nhất 1 thị trấn bờ Đông trong 14 phút." }
    },
    WEATHERS: {
      sunny: { id: "sunny", name: "Nắng ráo",        sightMult: 1.0,  fogDensity: 0.00042, sunIntensity: 1.22, bg: 0x8fa3a8 },
      rain:  { id: "rain",  name: "Mưa rào",         sightMult: 0.85, fogDensity: 0.00068, sunIntensity: 0.82, bg: 0x67777d },
      fog:   { id: "fog",   name: "Sương mù",        sightMult: 0.65, fogDensity: 0.00115, sunIntensity: 0.90, bg: 0xaab4b0 },
      night: { id: "night", name: "Đêm sáng trăng",  sightMult: 0.72, fogDensity: 0.00062, sunIntensity: 0.58, bg: 0x1e2b38 }
    },
    EVENTS: {
      airdrop:       { id: "airdrop",       name: "📦 Thả hàng tiếp tế", bonusPoints: 50 },
      reinforcement: { id: "reinforcement", name: "🪖 Viện binh tăng cường" },
      barrage:       { id: "barrage",       name: "💥 Pháo kích chiến trường", damage: 85, radius: 14 }
    },
    REWARDS: {
      winBase: { money: 650, steel: 280, oil: 180, commanderXp: 90 },
      lossRatio: 0.25,
      fastWinSec: 480,
      lowLossRatio: 0.40,
      streakChestCount: 3,
      streakChestBonus: { money: 900, steel: 400, oil: 260 }
    },
    PATHFINDING: {
      CELL_SIZE: 6,
      MAX_STEPS: 6000
    }
  },

  CAMERA: {
    FRUSTUM_SIZE: 36, MIN_ZOOM: 0.5, MAX_ZOOM: 2.2, PAN_LIMIT: 45, BASE_GROUND_SIZE: 100
  }
};
