import type { CityPreset, CurrencyCode, RiddleItem, StageDefinition, StoreItem, TreasureBox } from './types';

export const GENESIS_HASH = 'GENESIS_LOOTOGALI_SHA512';
export const CLAIM_RADIUS_METERS = 35;

export const CURRENCY_META: Record<CurrencyCode, { symbol: string; label: string; pkrPerUnit: number; decimals: number }> = {
  PKR: { symbol: 'Rs.', label: 'PKR', pkrPerUnit: 1, decimals: 0 },
  AED: { symbol: 'AED', label: 'AED', pkrPerUnit: 76, decimals: 2 },
  USD: { symbol: '$', label: 'USD', pkrPerUnit: 278, decimals: 2 },
  GBP: { symbol: '£', label: 'GBP', pkrPerUnit: 352, decimals: 2 },
};

export function formatFromPkr(amountPkr: number, currency: CurrencyCode): string {
  const meta = CURRENCY_META[currency];
  const converted = amountPkr / meta.pkrPerUnit;
  if (meta.decimals === 0) {
    return `${meta.symbol} ${Math.round(converted).toLocaleString()}`;
  }
  return `${meta.symbol} ${converted.toFixed(meta.decimals)}`;
}

export const STREAK_REWARDS = [
  { day: 1, coins: 15, labelUr: 'Day 1', labelEn: 'Day 1' },
  { day: 2, coins: 25, labelUr: 'Day 2', labelEn: 'Day 2' },
  { day: 3, coins: 40, labelUr: 'Day 3', labelEn: 'Day 3' },
  { day: 4, coins: 55, labelUr: 'Day 4', labelEn: 'Day 4' },
  { day: 5, coins: 75, labelUr: 'Day 5', labelEn: 'Day 5' },
  { day: 6, coins: 100, labelUr: 'Day 6', labelEn: 'Day 6' },
  { day: 7, coins: 200, labelUr: 'Day 7 Jackpot', labelEn: 'Day 7 Jackpot' },
];

export const ASSETS = {
  bronzeChest: '/src/assets/images/chest_bronze_1798013717951.jpg',
  goldenChest: '/src/assets/images/chest_golden_1798013718940.jpg',
  vipChest: '/src/assets/images/chest_vip_1798013718948.jpg',
  heroCity: '/src/assets/images/hero_city_treasure_1798013719380.jpg',
  securityVault: '/src/assets/images/security_vault_emblem_1798013719029.jpg',
};

export const ADMIN_EMAIL = 'luxeverse77@gmail.com';

export const CITY_PRESETS: CityPreset[] = [
  {
    id: 'karachi',
    name: 'Karachi',
    country: 'Pakistan',
    lat: 24.8607,
    lng: 67.0011,
    currencyLabel: 'PKR',
    landmarks: [
      'Clifton Sea View Corner',
      'Burns Road Chai Spot',
      'Frere Hall Gardens',
      'Tariq Road Chowrangi',
      'Boat Basin Food Street',
      'Empress Market Gate',
    ],
  },
  {
    id: 'lahore',
    name: 'Lahore',
    country: 'Pakistan',
    lat: 31.5204,
    lng: 74.3587,
    currencyLabel: 'PKR',
    landmarks: [
      'Liberty Chowk Fountain',
      'Model Town Park Track',
      'Anarkali Bazaar Arch',
      'MM Alam Cafe Strip',
      'Jillani Park North',
      'Gaddafi Plaza Square',
    ],
  },
  {
    id: 'islamabad',
    name: 'Islamabad',
    country: 'Pakistan',
    lat: 33.6844,
    lng: 73.0479,
    currencyLabel: 'PKR',
    landmarks: [
      'F-9 Park Jogging Loop',
      'Jinnah Super Courtyard',
      'F-7 Markaz Corner',
      'Centaurus Boulevard',
      'Blue Area Plaza',
      'Shakarparian Viewpoint',
    ],
  },
  {
    id: 'dubai',
    name: 'Dubai',
    country: 'UAE',
    lat: 25.2048,
    lng: 55.2708,
    currencyLabel: 'AED',
    landmarks: [
      'Marina Walk Promenade',
      'Downtown Fountain Edge',
      'JBR Courtyard Cafe',
      'City Walk Arcade',
      'Al Seef Creek Deck',
      'Zabeel Park Gate',
    ],
  },
  {
    id: 'london',
    name: 'London',
    country: 'UK',
    lat: 51.5072,
    lng: -0.1276,
    currencyLabel: 'GBP',
    landmarks: [
      'Covent Garden Piazza',
      'Hyde Park East Walk',
      'Southbank River Steps',
      'Soho Square Bench',
      'Borough Market Lane',
      'Trafalgar Terrace',
    ],
  },
];

export const STAGES: StageDefinition[] = [
  {
    stage: 1,
    nameUr: 'Naya Musafir',
    nameEn: 'New Explorer',
    radarMeters: 500,
    coinMultiplier: 1,
    reqBoxes: 0,
    reqInvites: 0,
    reqDistanceKm: 0,
    reqBossWins: 0,
    perkUr: '500 meter tak ke khazane radar par dikhein ge.',
    perkEn: 'Reveals hidden treasure boxes within a 500m radar radius.',
    requirementUr: 'Game shuru karte hi unlocked',
    requirementEn: 'Unlocked on account creation',
  },
  {
    stage: 2,
    nameUr: 'Gali Shikari',
    nameEn: 'Street Hunter',
    radarMeters: 1000,
    coinMultiplier: 1,
    reqBoxes: 10,
    reqInvites: 0,
    reqDistanceKm: 0,
    reqBossWins: 0,
    perkUr: 'Radar range 1 km + rozana extra step bonus.',
    perkEn: '1 km radar scan radius plus daily step bonus boost.',
    requirementUr: '10 Boxes kholein',
    requirementEn: 'Open 10 treasure boxes',
  },
  {
    stage: 3,
    nameUr: 'Mohalla Boss',
    nameEn: 'District Boss',
    radarMeters: 1250,
    coinMultiplier: 1.25,
    reqBoxes: 50,
    reqInvites: 3,
    reqDistanceKm: 0,
    reqBossWins: 0,
    perkUr: 'Golden Boxes ki full power aur 1.25x coin boost.',
    perkEn: 'Full Golden Box unlocks plus 1.25x coin multiplier.',
    requirementUr: '50 Boxes + 3 doston ko invite',
    requirementEn: '50 boxes opened and 3 invites',
  },
  {
    stage: 4,
    nameUr: 'Shehar Ka Khiladi',
    nameEn: 'City Champion',
    radarMeters: 1500,
    coinMultiplier: 1.5,
    reqBoxes: 150,
    reqInvites: 3,
    reqDistanceKm: 10,
    reqBossWins: 0,
    perkUr: 'Partner cafes par VIP Free Deals unlock.',
    perkEn: 'Unlocks exclusive partner cafe VIP deals.',
    requirementUr: '150 Boxes + 10 km walk',
    requirementEn: '150 boxes opened and 10 km walked',
  },
  {
    stage: 5,
    nameUr: 'Khazana Badshah',
    nameEn: 'Treasure Sovereign',
    radarMeters: 2000,
    coinMultiplier: 2,
    reqBoxes: 500,
    reqInvites: 3,
    reqDistanceKm: 10,
    reqBossWins: 5,
    perkUr: 'Har box par 2x Double Coins + priority cashout.',
    perkEn: '2x Double Coins on every chest and priority payouts.',
    requirementUr: '500 Boxes + 5 Boss jeetein',
    requirementEn: '500 boxes opened and 5 boss wins',
  },
];

export const STORE_ITEMS: StoreItem[] = [
  {
    id: 'chai_cup',
    titleUr: '1 Cup Karak Chai (Free)',
    titleEn: '1 Cup Artisan Chai (Free)',
    partnerShop: 'Chai Chowk Partner Cafe',
    category: 'cafe',
    coinCost: 80,
    settlementPkr: 100,
    minStage: 1,
    descriptionUr: 'Partner dhaba ya cafe par Rs. 0 mein taza karak chai.',
    descriptionEn: 'Redeem for a freshly brewed signature chai at any partner cafe.',
  },
  {
    id: 'samosa_combo',
    titleUr: '2 Crispy Samosa + Chutney',
    titleEn: 'Street Samosa Snack Box',
    partnerShop: 'Mohalla Bakers & Snacks',
    category: 'food',
    coinCost: 120,
    settlementPkr: 150,
    minStage: 1,
    descriptionUr: 'Sham ki bhook ke liye garam samosa combo single-use code ke sath.',
    descriptionEn: 'Warm crisp samosa combo redeemed via single-use merchant PIN.',
  },
  {
    id: 'mobile_load_50',
    titleUr: 'Rs. 50 Mobile Load',
    titleEn: 'PKR 50 Mobile Top-Up',
    partnerShop: 'LootoGali Direct Telecom',
    category: 'mobile',
    coinCost: 200,
    settlementPkr: 50,
    minStage: 1,
    isPayout: true,
    descriptionUr: 'Jazz, Zong, Telenor ya Ufone number par admin-verified load.',
    descriptionEn: 'Admin-verified prepaid mobile balance across supported carriers.',
  },
  {
    id: 'burger_deal',
    titleUr: 'VIP Zinger Burger Deal',
    titleEn: 'Signature Crispy Burger',
    partnerShop: 'Corner Grill & Fries',
    category: 'vip',
    coinCost: 350,
    settlementPkr: 450,
    minStage: 1,
    descriptionUr: 'Partner restaurant par VIP sponsor burger deal Rs. 0 mein.',
    descriptionEn: 'Claim a sponsor burger meal at zero cost with verified QR voucher.',
  },
  {
    id: 'mobile_load_100',
    titleUr: 'Rs. 100 Cashout / Load',
    titleEn: 'PKR 100 Wallet Cashout',
    partnerShop: 'EasyPaisa / JazzCash / Global',
    category: 'mobile',
    coinCost: 400,
    settlementPkr: 100,
    minStage: 1,
    isPayout: true,
    descriptionUr: 'EasyPaisa, JazzCash ya international gift card payout request.',
    descriptionEn: 'Submit a verified payout request for wallet or gift card fulfillment.',
  },
  {
    id: 'vip_cafe_pass',
    titleUr: 'VIP Two-Person Cafe Pass',
    titleEn: 'VIP Coffee & Dessert Pass',
    partnerShop: 'Metro Roast Lounge',
    category: 'vip',
    coinCost: 600,
    settlementPkr: 900,
    minStage: 4,
    descriptionUr: 'Stage 4+ players ke liye exclusive coffee + dessert voucher.',
    descriptionEn: 'Exclusive coffee and dessert voucher unlocked at Stage 4+.',
  },
];

export const RIDDLES: RiddleItem[] = [
  {
    id: 'r1',
    questionUr: 'Woh kaun si cheez hai jo jitni zyada baatein karein, utni hi chhoti nahi balkay barhti hai — par sab isay har subah dhundte hain?',
    questionEn: 'I have cities, but no houses. I have roads, but no cars. What am I?',
    optionsUr: ['Aik Naksha (Map)', 'Aik Chabi', 'Aik Ghari'],
    optionsEn: ['A Map', 'A Key', 'A Clock'],
    answerIndex: 0,
    bonusCoins: 25,
  },
  {
    id: 'r2',
    questionUr: 'Jis ke paas taala nahi hota, phir bhi raaz mehfooz rakhta hai — aur subah sab se pehle bazar mein khulta hai?',
    questionEn: 'What gets wetter the more it dries?',
    optionsUr: ['Chaata', 'Tauliya (Towel)', 'Baarish'],
    optionsEn: ['Umbrella', 'A Towel', 'Rain'],
    answerIndex: 1,
    bonusCoins: 25,
  },
  {
    id: 'r3',
    questionUr: 'Chalti rehti hai bina pairon ke, din raat waqt batati hai — batayein yeh kya hai?',
    questionEn: 'What has hands, can never clap, and tells you when the evening boss opens?',
    optionsUr: ['Ghari (Clock)', 'Compass', 'Kitaab'],
    optionsEn: ['A Clock', 'A Compass', 'A Book'],
    answerIndex: 0,
    bonusCoins: 25,
  },
  {
    id: 'r4',
    questionUr: 'Har gali mein mere sath chalta hai, dhoop mein bara aur raat mein gayab ho jata hai?',
    questionEn: 'I follow you down every street in daylight, yet vanish completely at midnight. What am I?',
    optionsUr: ['Saya (Shadow)', 'Rasta', 'Hawa'],
    optionsEn: ['Your Shadow', 'A Road', 'The Wind'],
    answerIndex: 0,
    bonusCoins: 30,
  },
  {
    id: 'r5',
    questionUr: 'Aisi kaun si cheez hai jisay todne se pehle istemal nahi kiya ja sakta?',
    questionEn: 'What has to be broken before you can use it?',
    optionsUr: ['Lock', 'Anda (Egg)', 'Sikka'],
    optionsEn: ['A Lock', 'An Egg', 'A Coin'],
    answerIndex: 1,
    bonusCoins: 25,
  },
];

export function buildNearbyWalkingBoxes(
  centerLat: number,
  centerLng: number,
  areaLabel: string,
  creatorUid = 'system_walk',
  isLocalPreview = true,
  customLandmarks?: string[],
): TreasureBox[] {
  // Exact walking-distance offsets around player (~55m to ~300m so every box is reachable on foot)
  const offsets: Array<{
    suffix: string;
    dLat: number;
    dLng: number;
    tier: 'bronze' | 'golden' | 'vip';
    roundType: 'warmup' | 'riddle' | 'boss';
    coinReward: number;
    sponsorName: string;
    voucherBonus: string;
    unlockStage: number;
    desc: string;
    dirLabel: string;
  }> = [
    {
      suffix: 'warmup-1',
      dLat: 0.00042,
      dLng: 0.00028,
      tier: 'bronze',
      roundType: 'warmup',
      coinReward: 25,
      sponsorName: 'Gali Corner Drop',
      voucherBonus: '',
      unlockStage: 1,
      desc: 'Easy warmup box just ~55m walk from your spot.',
      dirLabel: 'North-East Lane',
    },
    {
      suffix: 'warmup-2',
      dLat: -0.00062,
      dLng: 0.00058,
      tier: 'bronze',
      roundType: 'warmup',
      coinReward: 35,
      sponsorName: 'Neighborhood Walk',
      voucherBonus: '',
      unlockStage: 1,
      desc: 'Quick bronze street chest ~95m walk along the nearby lane.',
      dirLabel: 'South-East Street',
    },
    {
      suffix: 'riddle-1',
      dLat: 0.00095,
      dLng: -0.00078,
      tier: 'golden',
      roundType: 'riddle',
      coinReward: 95,
      sponsorName: 'Mohalla Riddle Spot',
      voucherBonus: '',
      unlockStage: 1,
      desc: 'Solve a 10s Urdu/English paheli ~135m away to open.',
      dirLabel: 'North-West Corner',
    },
    {
      suffix: 'vip-1',
      dLat: -0.00118,
      dLng: -0.00112,
      tier: 'vip',
      roundType: 'riddle',
      coinReward: 200,
      sponsorName: 'Chai Chowk Partner Cafe',
      voucherBonus: 'Free 1 Cup Chai',
      unlockStage: 1,
      desc: 'Sponsor VIP chest ~180m walk with a bonus chai voucher.',
      dirLabel: 'West Market Road',
    },
    {
      suffix: 'boss-1',
      dLat: 0.00168,
      dLng: 0.00135,
      tier: 'vip',
      roundType: 'boss',
      coinReward: 250,
      sponsorName: 'Evening Mega Boss Vault',
      voucherBonus: 'Free Burger Deal Ticket',
      unlockStage: 1,
      desc: 'Tap-lock Mega Boss vault ~235m walk away!',
      dirLabel: 'Main Chowk North',
    },
    {
      suffix: 'golden-2',
      dLat: -0.00192,
      dLng: 0.00148,
      tier: 'golden',
      roundType: 'riddle',
      coinReward: 140,
      sponsorName: 'Bazaar Courtyard Drop',
      voucherBonus: '',
      unlockStage: 1,
      desc: 'High-value golden cache ~270m walk from center.',
      dirLabel: 'South Bazaar Gate',
    },
  ];

  const safeSlug = areaLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24) || 'live';

  return offsets.map((o, idx) => {
    const landmark = customLandmarks?.[idx] || `${areaLabel} — ${o.dirLabel}`;
    return {
      id: `${safeSlug}-${o.suffix}`,
      title: landmark,
      description: o.desc,
      city: areaLabel,
      areaName: `${landmark}`,
      tier: o.tier,
      roundType: o.roundType,
      lat: Number((centerLat + o.dLat).toFixed(6)),
      lng: Number((centerLng + o.dLng).toFixed(6)),
      coinReward: o.coinReward,
      sponsorName: o.sponsorName,
      voucherBonus: o.voucherBonus,
      unlockStage: o.unlockStage,
      active: true,
      createdBy: creatorUid,
      isLocalPreview,
    };
  });
}

export function buildCityStarterBoxes(city: CityPreset, creatorUid = 'system_starter', isLocalPreview = false): TreasureBox[] {
  return buildNearbyWalkingBoxes(city.lat, city.lng, city.name, creatorUid, isLocalPreview, city.landmarks);
}

export function getStageForStats(boxesOpened: number, invitesCount: number, distanceKm: number, bossWins: number): StageDefinition {
  let active = STAGES[0];
  for (const s of STAGES) {
    if (
      boxesOpened >= s.reqBoxes &&
      invitesCount >= s.reqInvites &&
      distanceKm >= s.reqDistanceKm &&
      bossWins >= s.reqBossWins
    ) {
      active = s;
    }
  }
  return active;
}
