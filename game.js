(() => {
  'use strict';

  const START_PACE = 330;
  const MAX_PACE = 860;
  const PACE_ACCELERATION = 15;
  const GRAVITY = 2500;
  const JUMP_VELOCITY = 840;
  const TARGET_FPS = 60;
  const JUMP_BUFFER_SECONDS = 0.12;
  const SCORE_PER_PACE_SECOND = 0.03;
  const SPRITE_UNIT = 2;
  const MAX_DPR = 2;
  const HISTORY_KEY = 'gatehumex_history_v1';
  const LEGACY_HIGH_SCORE_KEY = 'dino.highScore.v1';
  const HISTORY_LIMIT = 25;
  const SKIN_IDS = ['classic', 'mint', 'ember', 'ocean'];
  const MAX_SCORE = 99999999;
  const CORRUPTION_START = 99999000;
  const DEFAULT_MAX_HEALTH = 5;
  const MAX_HEARTS_CAP = 10;
  const INVULNERABLE_SECONDS = 1.15;
  const WEAPON_ORDER = ['sword', 'gun', 'knife', 'laser', 'shotgun', 'rocket', 'whip', 'arcane', 'frost', 'storm', 'boomerang', 'teleport'];
  const AMMO_RANGES = {
    gun: [2, 6],
    knife: [2, 5],
    laser: [2, 4],
    shotgun: [2, 4],
    rocket: [1, 2],
  };
  const MAGIC_WEAPONS = {
    arcane: { name: '奥术飞弹', short: '奥术', baseDamage: 8, cooldown: 0.8, color: '#c39bff' },
    frost: { name: '霜冻新星', short: '霜冻', baseDamage: 6, cooldown: 1.05, color: '#8fe6ff' },
    storm: { name: '雷暴法球', short: '雷暴', baseDamage: 5, cooldown: 1.3, color: '#ffe66b' },
  };
  const BOSS_BOARD_KEY = 'gatehumex_boss_board_v1';
  const BOSS_BOARD_ORDER = ['skull', 'ufo', 'moonLord', 'blackSabbath', 'eyeOfGod', 'skyTrumpet', 'megalophobia', 'deathLaser', 'colossus', 'mothQueen', 'aegisWarden', 'giantWorm', 'demonSummoner', 'fleshEye'];
  const SKILL_STATE_KEY = 'gatehumex_skill_state_v1';
  const ACHIEVEMENT_KEY = 'gatehumex_achievements_v1';
  const CODEX_KEY = 'gatehumex_codex_v1';
  const SKILL_ORDER = ['heal', 'power', 'magnet', 'jump', 'purge'];
  const SKILL_DEFS = {
    heal: { name: '回血', short: '回血', price: 200, description: '立即回复 2 颗心（不超过上限）；一局内可多次释放，但冷却会越来越长。' },
    power: { name: '增加伤害', short: '增伤', price: 140, description: '8 秒内所有武器伤害翻倍，可重复释放刷新时间；每次冷却更长。' },
    magnet: { name: '吸铁石', short: '磁铁', price: 160, description: '8 秒内吸附约 420px 范围内的所有可拾取物；每次冷却更长。' },
    jump: { name: '高跳', short: '高跳', price: 130, description: '10 秒内跳跃与二段跳高度显著提高；每次冷却更长。' },
    purge: { name: '清除', short: '清除', price: 120, description: '清除周围 420px 内丧尸、飞行小鬼、装甲丧尸、死亡飞蛾与僵尸手；障碍物无敌，Boss 和 Boss 弹幕不受影响。' },
  };
  const SKILL_COOLDOWNS = {
    heal: { base: 3, step: 1.2 },
    power: { base: 5, step: 1.5 },
    magnet: { base: 5, step: 1.5 },
    jump: { base: 4, step: 1.4 },
    purge: { base: 7, step: 2 },
  };
  const BOOMERANG_MAX_CHARGE = 1.4;
  const MAX_MANA = 100;
  const MANA_REGEN_PER_SECOND = 22;
  const MAGIC_MANA_COST = { arcane: 18, frost: 22, storm: 28 };
  const TRUCK_MAX_HP = 50;
  const TRUCK_DURATION = 120;
  const TRUCK_CAR_DAMAGE = 12;
  const TRUCK_PIT_DAMAGE = 30;
  const TRUCK_HAZARD_DAMAGE = 2;
  const COIN_VALUE_MIN = 5;
  const COIN_VALUE_MAX = 10;
  const OBSTACLE_GAP_MIN_SECONDS = 1.0;
  const OBSTACLE_GAP_MAX_SECONDS = 1.55;

  const PALETTES = {
    D: '#f4f2ec',
    W: '#0b0d10',
    O: '#ff7a3d',
    R: '#d85a25',
    G: '#2e9d6c',
    g: '#75d8a6',
    S: '#c5ceda',
    s: '#eff3f8',
    C: '#1c2530',
    Y: '#ffb900',
    U: '#00a4ef',
    L: '#7fba00',
  };

  const GAME_STYLES = {
    ground: '#e9e5db',
    groundBand: '#0b1017',
    markA: 'rgba(244, 242, 236, 0.24)',
    markB: 'rgba(244, 242, 236, 0.12)',
    dust: 'rgba(244, 242, 236, 0.36)',
    crash: ['#ff7a3d', '#ffb900', '#75d8a6', '#00a4ef', '#f4f2ec'],
  };

  // 皮肤只替换恐龙身体、眼睛与围巾的颜色，障碍物与场景保持黑色主题配色。
  const SKIN_PALETTES = {
    classic: { D: '#f4f2ec', W: '#0b0d10', O: '#ff7a3d', R: '#d85a25' },
    mint: { D: '#8fe2b4', W: '#0b0d10', O: '#f5b942', R: '#c98d17' },
    ember: { D: '#ff9b6f', W: '#0b0d10', O: '#f5d27a', R: '#c49a3e' },
    ocean: { D: '#7cc9ff', W: '#0b0d10', O: '#ff9cc2', R: '#d1638e' },
  };

  const BOSS_DEFS = {
    skull: { name: 'FLYING SKULL', hp: 95, damage: 1, duration: 480, attack: 1.0, color: '#ffb7a1' },
    ufo: { name: 'UFO', hp: 115, damage: 1, duration: 480, attack: 1.05, color: '#8fffe0' },
    moonLord: { name: 'CTHULHU MOON LORD', hp: 135, damage: 2, duration: 480, attack: 1.0, color: '#6fd5b4' },
    blackSabbath: { name: 'BLACK SABBATH', hp: 155, damage: 2, duration: 480, attack: 0.92, color: '#ffad42' },
    eyeOfGod: { name: 'EYE OF GOD', hp: 180, damage: 2, duration: 480, attack: 0.88, color: '#f1d080' },
    skyTrumpet: { name: 'SKY TRUMPET', hp: 205, damage: 2, duration: 480, attack: 0.82, color: '#f3c76b' },
    megalophobia: { name: 'MEGALOPHOBIA', hp: 240, damage: 3, duration: 480, attack: 0.8, color: '#c8d6e0' },
    deathLaser: { name: 'DEATH LASER', hp: 380, damage: 3, duration: 480, attack: 0.9, color: '#ff3856' },
    colossus: { name: 'THREE-FOLD COLOSSUS', hp: 520, damage: 3, duration: 480, attack: 0.95, color: '#9b7cff' },
    mothQueen: { name: 'MOTH QUEEN', hp: 340, damage: 3, duration: 480, attack: 0.88, color: '#ff86b3' },
    aegisWarden: { name: 'AEGIS WARDEN', hp: 430, damage: 3, duration: 480, attack: 0.92, color: '#8fd6ff' },
    giantWorm: { name: 'EATER OF WORLDS', hp: 300, damage: 3, duration: 480, attack: 1.0, color: '#d9a05b' },
    demonSummoner: { name: 'DEMON SUMMONER', hp: 360, damage: 3, duration: 480, attack: 1.05, color: '#b78cff' },
    fleshEye: { name: 'THE FLESH EYE', hp: 2200, damage: 3, duration: 9999, attack: 0.72, color: '#ff5d6c' },
  };
  const SUMMON_ORDER = Object.keys(BOSS_DEFS).map((type) => `summon:${type}`);
  const SUMMON_WEAPONS = Object.fromEntries(
    Object.keys(BOSS_DEFS).map((type) => [
      `summon:${type}`,
      { bossType: type, name: `${BOSS_DEFS[type].name} SUMMONER` },
    ]),
  );
  const SUMMON_ROLES = {
    skull: 'attack', ufo: 'collect', moonLord: 'attack', blackSabbath: 'attack', eyeOfGod: 'heal',
    skyTrumpet: 'buff', megalophobia: 'attack', deathLaser: 'attack', colossus: 'attack', giantWorm: 'attack', demonSummoner: 'attack',
    mothQueen: 'collect', aegisWarden: 'heal', fleshEye: 'attack',
  };
  const SUMMON_ROLE_LABELS = { attack: '打怪', collect: '拾取', heal: '回血', buff: '增伤' };
  const BOSS_DEBUFFS = {
    skull: ['lowJump'], ufo: ['overSpeed'], moonLord: ['confusion'], blackSabbath: ['poison'],
    eyeOfGod: ['confusion'], skyTrumpet: ['lowJump'], megalophobia: ['confusion'], deathLaser: ['overSpeed'],
    colossus: ['poison'], mothQueen: ['poison', 'confusion'], aegisWarden: ['lowJump'],
    giantWorm: ['poison'], demonSummoner: ['overSpeed', 'confusion'], fleshEye: ['poison', 'confusion'],
  };
  const CHARACTERS = {
    dino: { name: '小恐龙', desc: '原版 · 无加成', hearts: 0, score: 1, damage: 1, require: {} },
    runner: { name: '奔跑的人', desc: '+1 颗最大生命', hearts: 1, score: 1, damage: 1, require: { skull: 2 } },
    mage: { name: '星术士', desc: '得分速度 +6%', hearts: 0, score: 1.06, damage: 1, require: { ufo: 1, moonLord: 1 } },
    knight: { name: '机械骑士', desc: '攻击伤害 +5%', hearts: 0, score: 1, damage: 1.05, require: { colossus: 1, giantWorm: 1, demonSummoner: 1 } },
  };
  const ACHIEVEMENT_DEFS = [
    { id: 'score_1000', name: '小有名气', desc: '最高分达到 1,000', stat: 'bestScore', target: 1000 },
    { id: 'score_10000', name: '万分跑者', desc: '最高分达到 10,000', stat: 'bestScore', target: 10000 },
    { id: 'score_100000', name: '十万分传说', desc: '最高分达到 100,000', stat: 'bestScore', target: 100000 },
    { id: 'time_60', name: '坚持一分钟', desc: '单局坚持 60 秒', stat: 'bestRunSeconds', target: 60 },
    { id: 'time_180', name: '长跑健将', desc: '单局坚持 180 秒', stat: 'bestRunSeconds', target: 180 },
    { id: 'distance_1000', name: '千里之行', desc: '单局跑出 1,000 距离', stat: 'bestDistance', target: 1000 },
    { id: 'distance_5000', name: '远征者', desc: '单局跑出 5,000 距离', stat: 'bestDistance', target: 5000 },
    { id: 'coins_200', name: '小富翁', desc: '累计拾取 200 金币', stat: 'totalCoins', target: 200 },
    { id: 'coins_1000', name: '金币大亨', desc: '累计拾取 1,000 金币', stat: 'totalCoins', target: 1000 },
    { id: 'zombies_10', name: '丧尸克星', desc: '击败 10 只丧尸', stat: 'totalZombieKills', target: 10 },
    { id: 'moths_10', name: '灭蛾者', desc: '击败 10 只死亡飞蛾', stat: 'totalMothKills', target: 10 },
    { id: 'boss_first', name: '初次讨伐', desc: '击败任意 Boss 1 次', stat: 'totalBossKills', target: 1 },
    { id: 'boss_ten', name: 'Boss 猎人', desc: '累计击败 Boss 10 次', stat: 'totalBossKills', target: 10 },
    { id: 'skill_chain_3', name: '连招入门', desc: '单局连续释放 3 次技能', stat: 'maxSkillChain', target: 3 },
    { id: 'skill_chain_6', name: '技能循环', desc: '单局连续释放 6 次技能', stat: 'maxSkillChain', target: 6 },
    { id: 'skill_chain_10', name: '技能大师', desc: '单局连续释放 10 次技能', stat: 'maxSkillChain', target: 10 },
    { id: 'death_pit', name: '深渊失足', desc: '掉进大坑 1 次', stat: 'pitDeaths', target: 1 },
    { id: 'death_zombie', name: '丧尸围城', desc: '被丧尸或盾卫击败 1 次', stat: 'zombieDeaths', target: 1 },
    { id: 'death_boss', name: '弹幕洗礼', desc: '被 Boss 弹幕击败 1 次', stat: 'bossDeaths', target: 1 },
    { id: 'death_moth', name: '蛾群缠身', desc: '被死亡飞蛾击败 1 次', stat: 'mothDeaths', target: 1 },
    { id: 'death_imp', name: '小鬼得逞', desc: '被飞行小鬼击败 1 次', stat: 'impDeaths', target: 1 },
    { id: 'death_obstacle', name: '障碍克星', desc: '被汽车或障碍击败 1 次', stat: 'obstacleDeaths', target: 1 },
    { id: 'magic_five', name: '魔力叠加', desc: '单局把同一种魔法武器叠到 5 层', stat: 'maxMagicStacks', target: 5 },
    { id: 'whip_twenty', name: '鞭笞者', desc: '累计挥鞭 20 次', stat: 'totalWhipUses', target: 20 },
    { id: 'highjump_ten', name: '弹簧腿', desc: '累计使用高跳药或高跳技能 10 次', stat: 'highJumpUses', target: 10 },
    { id: 'summon_two', name: '双召唤', desc: '同时拥有 2 个召唤物', stat: 'bestSummoners', target: 2 },
    { id: 'deflect_once', name: '以彼之道', desc: '用飞刀击回 Boss 弹幕 1 次', stat: 'deflects', target: 1 },
  ];
  const CODEX_NAMES = {
    heal: 'Heal Heart', goldHeart: 'Gold Heart', holyCross: 'Holy Cross', gun: 'Pistol', knife: 'Knife', laser: 'Laser Gun',
    shotgun: 'Shotgun', rocket: 'Rocket Launcher', slowPill: 'Slow Pill', hastePill: 'Haste Pill', magnet: 'Magnet',
    shield: 'Shield', syringe: 'Syringe', coin: 'Coin', scoreSurge: 'Score Surge', carKey: 'Car Key', manhole: 'Manhole',
    sword: 'Sword', whip: 'Whip', boomerang: 'Boomerang', teleport: 'Teleport Wand', arcane: 'Arcane Bolt', frost: 'Frost Nova', storm: 'Storm Orb', highJump: 'High Jump Potion', zombie: 'Zombie', zombieHand: 'Zombie Hand', deathMoth: 'Death Moth', flyingImp: 'Flying Imp', armoredZombie: 'Shield Ghoul',
    cactusSmall: 'Small Cactus', cactusLarge: 'Big Cactus', cactusSmallDouble: 'Twin Small Cacti',
    cactusSmallTriple: 'Triple Small Cacti', cactusLargeDouble: 'Twin Big Cacti', bird: 'Bird', grave: 'Gravestone',
    crossGrave: 'Cross Gravestone', carCompact: 'Compact Car', carSedan: 'Sedan', carVan: 'Van', carTruck: 'Cargo Truck',
    cone: 'Traffic Cone', pit: 'Pit', sofa: 'Sofa', chair: 'Chair', cabinet: 'Cabinet', table: 'Table',
    haunted: 'Haunted', zombieHands: 'Zombie Hands', graveyard: 'Graveyard', lowGravity: 'Low Gravity', city: 'City',
    rain: 'Rain', bloodMoon: 'Blood Moon', sea: 'Sea', house: 'House', earthquake: 'Earthquake',
    snow: 'Snow', gale: 'Gale', tornado: 'Tornado', sandstorm: 'Sandstorm', desert: 'Desert',
    skull: 'Flying Skull', ufo: 'UFO', moonLord: 'Cthulhu Moon Lord', blackSabbath: 'Black Sabbath',
    eyeOfGod: 'Eye of God', skyTrumpet: 'Sky Trumpet', megalophobia: 'Megalophobia', deathLaser: 'Death Laser',
    colossus: 'Three-Fold Colossus', mothQueen: 'Moth Queen', aegisWarden: 'Aegis Warden', giantWorm: 'Eater of Worlds', demonSummoner: 'Demon Summoner', fleshEye: 'The Flesh Eye',
  };
  const BOSS_CYCLE = ['skull', 'ufo', 'moonLord', 'blackSabbath', 'eyeOfGod', 'skyTrumpet', 'megalophobia', 'deathLaser', 'colossus', 'mothQueen', 'aegisWarden', 'giantWorm', 'demonSummoner'];
  const BOSS_THRESHOLDS = [160, 470, 880, 1420, 2120, 3000, 4200, 5700, 7400, 9300, 11600, 14300, 17200, 20500];
  const EVENT_DEFS = {
    haunted: { duration: 6500 },
    zombieHands: { duration: 7000 },
    graveyard: { duration: 7000 },
    lowGravity: { duration: 8500 },
    city: { duration: 9000 },
    rain: { duration: 8500 },
    bloodMoon: { duration: 10000 },
    sea: { duration: 9500 },
    house: { duration: 9500 },
    earthquake: { duration: 9500 },
    snow: { duration: 9000 },
    gale: { duration: 8500 },
    tornado: { duration: 8000 },
    sandstorm: { duration: 9000 },
    desert: { duration: 10000 },
  };
  const EVENT_KEYS = Object.keys(EVENT_DEFS);
  const CAR_TYPES = ['carCompact', 'carSedan', 'carVan', 'carTruck'];
  const ROOF_TYPES = ['carVan', 'carTruck'];
  const GRAVE_TYPES = ['grave', 'crossGrave'];
  const HEART_SVG =
    '<svg class="heart" viewBox="0 0 14 12" aria-hidden="true"><g fill="currentColor">' +
    '<rect x="1" y="1" width="4" height="4"></rect><rect x="9" y="1" width="4" height="4"></rect>' +
    '<rect x="2" y="5" width="10" height="3"></rect><rect x="4" y="8" width="6" height="2"></rect>' +
    '<rect x="6" y="10" width="2" height="1"></rect></g></svg>';
  const BUFF_META = {
    haste: { label: '加速', debuff: false },
    slow: { label: '减速', debuff: false },
    shield: { label: '护盾', debuff: false },
    magnet: { label: '磁铁', debuff: false },
    highJump: { label: '高跳', debuff: false },
    magic: { label: '魔法', debuff: false },
    whip: { label: '皮鞭', debuff: false },
    boomerang: { label: '回旋镖', debuff: false },
    teleport: { label: '传送杖', debuff: false },
    power: { label: '增伤', debuff: false },
    coins: { label: '金币', debuff: false },
    keys: { label: '车钥匙', debuff: false },
    truck: { label: '大卡车', debuff: false },
    skill: { label: '技能', debuff: false },
    summon: { label: '召唤物', debuff: false },
    scoreSurge: { label: '积分加速', debuff: false },
    weak: { label: '虚弱', debuff: true },
    poison: { label: '中毒', debuff: true },
    lowJump: { label: '低跳', debuff: true },
    overSpeed: { label: '过速', debuff: true },
    confusion: { label: '迷茫', debuff: true },
  };
  const BUFF_SVGS = {
    haste: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M9 1 3 9h4l-1 6 7-9H9z" fill="currentColor"></path></svg>',
    slow: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3h10v2L9 8l4 3v2H3v-2l4-3-4-3z" fill="currentColor"></path></svg>',
    shield: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2h12v7l-6 5-6-5z" fill="currentColor"></path></svg>',
    magnet: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2h4v6h4V2h4v7a6 6 0 0 1-12 0z" fill="currentColor"></path></svg>',
    highJump: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1 14 8h-3v4H5V8H2zM3 14h10v2H3z" fill="currentColor"></path></svg>',
    magic: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m8 1 1.8 4.2L14 7l-4.2 1.8L8 13 6.2 8.8 2 7l4.2-1.8zM12 11l.8 1.7L14 13l-1.2.3L12 15l-.8-1.7L10 13l1.2-.3z" fill="currentColor"></path></svg>',
    whip: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 11h7v3H2zM9 10c3 0 4-2 4-5V2h2v3c0 4-2 7-6 8z" fill="currentColor"></path></svg>',
    boomerang: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 3h4v4h4V3h4v6a4 4 0 0 1-4 4H6v-4H2z" fill="currentColor"></path></svg>',
    teleport: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M7 1h2v4h4v2h-4v4H7V7H3V5h4zM2 13h12v2H2z" fill="currentColor"></path></svg>',
    power: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1 14 7h-4v4H6V7H2zM3 13h10v2H3z" fill="currentColor"></path></svg>',
    coins: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 3h12v10H2zM4 5v6h2V5zm3 0v6h2V5zm3 0v6h2V5z" fill="currentColor" fill-rule="evenodd"></path></svg>',
    keys: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 5h7a3 3 0 1 1 0 6H2v-2h2V7H2zm10 2h3v2h-3z" fill="currentColor"></path></svg>',
    truck: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 4h9v7H1zm10 2h3l2 3v2h-5zM3 12h3v2H3zm7 0h3v2h-3z" fill="currentColor"></path></svg>',
    skill: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m8 1 2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="currentColor"></path></svg>',
    summon: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4h3l2-3 2 3h3v7H9l-1 3-1-3H3z" fill="currentColor"></path></svg>',
    weak: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 2h10v3h-3v4l-2 1 2 1v3H3v-2h2V5H3z" fill="currentColor"></path></svg>',
    scoreSurge: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1l5 5H9v2H7V6H3zM8 15l-5-5h4V8h2v2h4z" fill="currentColor"></path></svg>',
    poison: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1l2 4h4l-3 2 2 4-5-2-5 2 2-4-3-2h4z" fill="currentColor"></path></svg>',
    lowJump: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 11h10v2H3zM8 3l3 4H9v3H7V7H5z" fill="currentColor"></path></svg>',
    overSpeed: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 4h7l-2 3h5l-6 6 1-4H1z" fill="currentColor"></path></svg>',
    confusion: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 5c3-3 5 3 8 0s4-1 4-1M2 11c3-3 5 3 8 0s4-1 4-1" fill="none" stroke="currentColor" stroke-width="2"></path></svg>',
  };

  const DINO_W = 56;
  const DINO_H = 50;
  const DUCK_W = 68;
  const DUCK_H = 32;

  // ── 像素精灵：所有图案都由本扩展自己的小方块绘制，不依赖网络图片 ───────────

  const DINO_BODY = {
    0: [[15, 7]],
    1: [[14, 11]],
    2: [[14, 3], [17, 2, 'W'], [19, 6]],
    3: [[14, 3], [17, 2, 'W'], [19, 6]],
    4: [[14, 11]],
    5: [[14, 11]],
    6: [[14, 8]],
    7: [[15, 9]],
    8: [[15, 8]],
    9: [[7, 4], [14, 9]],
    10: [[4, 7], [12, 12]],
    11: [[2, 21]],
    12: [[1, 22]],
    13: [[0, 23]],
    14: [[2, 21]],
    15: [[5, 18]],
    16: [[8, 15]],
    17: [[10, 12]],
  };

  const DINO_LEGS = {
    runA: {
      18: [[11, 4], [17, 4]],
      19: [[11, 4], [17, 4]],
      20: [[11, 4], [17, 4]],
      21: [[11, 4], [17, 4]],
      22: [[11, 4], [17, 6]],
      23: [[10, 6]],
      24: [[10, 6]],
    },
    runB: {
      18: [[11, 4], [17, 4]],
      19: [[11, 4], [17, 4]],
      20: [[11, 4], [17, 4]],
      21: [[11, 6], [17, 4]],
      22: [[17, 4]],
      23: [[15, 7]],
      24: [[15, 7]],
    },
    jump: {
      18: [[11, 4], [17, 4]],
      19: [[11, 4], [18, 4]],
      20: [[10, 4], [18, 4]],
      21: [[9, 5], [18, 5]],
      22: [[19, 4]],
    },
    over: {
      18: [[11, 4], [17, 4]],
      19: [[11, 4], [17, 4]],
      20: [[11, 4], [17, 4]],
      21: [[11, 4], [17, 4]],
      22: [[11, 4], [17, 4]],
      23: [[9, 7], [16, 6]],
      24: [[9, 7], [16, 6]],
    },
  };

  const DUCK_BODY = {
    1: [[24, 6]],
    2: [[23, 8]],
    3: [[22, 3], [25, 2, 'W'], [27, 7]],
    4: [[22, 3], [25, 2, 'W'], [27, 7]],
    5: [[22, 12]],
    6: [[17, 17]],
    7: [[6, 17], [23, 9]],
    8: [[2, 25]],
    9: [[0, 27]],
    10: [[1, 26]],
    11: [[4, 23]],
    12: [[8, 18]],
  };

  const DUCK_LEGS = {
    runA: {
      13: [[11, 4], [18, 4]],
      14: [[11, 2], [18, 4]],
      15: [[9, 5], [19, 3]],
    },
    runB: {
      13: [[11, 4], [18, 4]],
      14: [[11, 4], [19, 3]],
      15: [[10, 4], [17, 6]],
    },
  };

  const CACTUS_SMALL_RUNS = {
    0: [[4, 3]],
    1: [[4, 3]],
    2: [[4, 3]],
    3: [[4, 3]],
    4: [[4, 3]],
    5: [[4, 3]],
    6: [[1, 2], [4, 3]],
    7: [[1, 2], [4, 3]],
    8: [[1, 2], [4, 3], [8, 2]],
    9: [[1, 2], [4, 3], [8, 2]],
    10: [[1, 2], [4, 3], [8, 2]],
    11: [[1, 6], [8, 2]],
    12: [[2, 5], [8, 2]],
    13: [[4, 3], [8, 2]],
    14: [[4, 6]],
    15: [[4, 6]],
    16: [[4, 3]],
    17: [[4, 3]],
    18: [[4, 3]],
    19: [[4, 3]],
    20: [[4, 3]],
    21: [[4, 3]],
  };

  const CACTUS_LARGE_RUNS = {
    0: [[5, 4]],
    1: [[5, 4]],
    2: [[5, 4]],
    3: [[5, 4]],
    4: [[5, 4]],
    5: [[5, 4]],
    6: [[5, 4]],
    7: [[1, 3], [5, 4]],
    8: [[1, 3], [5, 4]],
    9: [[1, 3], [5, 4], [10, 3]],
    10: [[1, 3], [5, 4], [10, 3]],
    11: [[1, 3], [5, 4], [10, 3]],
    12: [[1, 3], [5, 4], [10, 3]],
    13: [[1, 3], [5, 4], [10, 3]],
    14: [[1, 3], [5, 4], [10, 3]],
    15: [[1, 3], [5, 4], [10, 3]],
    16: [[1, 8], [10, 3]],
    17: [[2, 7], [10, 3]],
    18: [[5, 4], [10, 3]],
    19: [[5, 4], [10, 3]],
    20: [[5, 8]],
    21: [[5, 7]],
    22: [[5, 4]],
    23: [[5, 4]],
    24: [[5, 4]],
    25: [[5, 4]],
    26: [[5, 4]],
    27: [[5, 4]],
    28: [[5, 4]],
  };

  const BIRD_UP_RUNS = {
    0: [[16, 3]],
    1: [[15, 4]],
    2: [[14, 5]],
    3: [[4, 5], [12, 7]],
    4: [[2, 7], [10, 10]],
    5: [[0, 20]],
    6: [[1, 18]],
    7: [[4, 14]],
    8: [[7, 6]],
    9: [[8, 4]],
  };

  const BIRD_DOWN_RUNS = {
    3: [[4, 5]],
    4: [[2, 7]],
    5: [[0, 16]],
    6: [[1, 18]],
    7: [[4, 18]],
    8: [[7, 14]],
    9: [[8, 4], [16, 6]],
    10: [[19, 4]],
    11: [[21, 3]],
  };

  const CLOUD_RUNS = {
    0: [[4, 4]],
    1: [[2, 4], [7, 4]],
    2: [[0, 10], [10, 3]],
    3: [[1, 13]],
    4: [[0, 14]],
    5: [[3, 9]],
  };

  function cloneRuns(baseRuns, height, extras = {}) {
    const runs = {};
    for (let y = 0; y < height; y += 1) {
      runs[y] = (baseRuns[y] || []).map((item) => item.slice());
    }
    for (const [row, items] of Object.entries(extras)) {
      if (!runs[row]) runs[row] = [];
      for (const item of items) runs[row].push(item.slice());
    }
    return runs;
  }

  function makeDinoRuns(legRuns) {
    return cloneRuns(DINO_BODY, 25, {
      9: [[8, 3, 'O'], [15, 8, 'O']],
      10: [[11, 4, 'O'], [15, 8, 'R']],
      13: [[22, 4]],
      14: [[25, 1]],
      ...legRuns,
    });
  }

  function makeDuckRuns(legRuns) {
    return cloneRuns(DUCK_BODY, 16, {
      5: [[12, 5, 'O']],
      6: [[15, 10, 'O']],
      7: [[18, 7, 'O']],
      10: [[26, 3]],
      11: [[29, 1]],
      ...legRuns,
    });
  }

  function createSprite(
    widthUnits,
    heightUnits,
    runs,
    { defaultKey = 'D', palette = PALETTES } = {},
  ) {
    const sprite = document.createElement('canvas');
    sprite.width = widthUnits * SPRITE_UNIT;
    sprite.height = heightUnits * SPRITE_UNIT;
    const ctx = sprite.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    for (let y = 0; y < heightUnits; y += 1) {
      for (const item of runs[y] || []) {
        const [x, width, key = defaultKey] = item;
        const color = palette[key];
        if (!color) continue;
        ctx.fillStyle = color;
        ctx.fillRect(x * SPRITE_UNIT, y * SPRITE_UNIT, width * SPRITE_UNIT, SPRITE_UNIT);
      }
    }
    return sprite;
  }

  function buildSprites(palette) {
    const smallHighlights = {};
    for (let y = 0; y < 22; y += 1) smallHighlights[y] = [[4, 1, 'g']];
    for (let y = 6; y <= 10; y += 1) smallHighlights[y].push([1, 1, 'g']);
    for (let y = 8; y <= 13; y += 1) smallHighlights[y].push([8, 1, 'g']);

    const largeHighlights = {};
    for (let y = 0; y < 29; y += 1) largeHighlights[y] = [[5, 1, 'g']];
    for (let y = 7; y <= 15; y += 1) largeHighlights[y].push([1, 1, 'g']);
    for (let y = 9; y <= 19; y += 1) largeHighlights[y].push([10, 1, 'g']);

    const upHighlights = {
      0: [[16, 1, 's']],
      1: [[15, 1, 's']],
      2: [[14, 1, 's']],
      3: [[12, 1, 's']],
      4: [[10, 1, 's'], [6, 1, 'W']],
    };
    const downHighlights = {
      4: [[6, 1, 'W']],
      7: [[17, 1, 's']],
      8: [[13, 1, 's']],
      9: [[16, 1, 's']],
      10: [[19, 1, 's']],
      11: [[21, 1, 's']],
    };

    return {
      dinoRunA: createSprite(28, 25, makeDinoRuns(DINO_LEGS.runA), { palette }),
      dinoRunB: createSprite(28, 25, makeDinoRuns(DINO_LEGS.runB), { palette }),
      dinoJump: createSprite(28, 25, makeDinoRuns(DINO_LEGS.jump), { palette }),
      dinoOver: createSprite(28, 25, makeDinoRuns(DINO_LEGS.over), { palette }),
      duckA: createSprite(34, 16, makeDuckRuns(DUCK_LEGS.runA), { palette }),
      duckB: createSprite(34, 16, makeDuckRuns(DUCK_LEGS.runB), { palette }),
      cactusSmall: createSprite(
        11,
        22,
        cloneRuns(CACTUS_SMALL_RUNS, 22, smallHighlights),
        { defaultKey: 'G', palette },
      ),
      cactusLarge: createSprite(
        14,
        29,
        cloneRuns(CACTUS_LARGE_RUNS, 29, largeHighlights),
        { defaultKey: 'G', palette },
      ),
      birdUp: createSprite(
        26,
        12,
        cloneRuns(BIRD_UP_RUNS, 12, upHighlights),
        { defaultKey: 'S', palette },
      ),
      birdDown: createSprite(
        26,
        12,
        cloneRuns(BIRD_DOWN_RUNS, 12, downHighlights),
        { defaultKey: 'S', palette },
      ),
      cloud: createSprite(14, 6, CLOUD_RUNS, { defaultKey: 'C', palette }),
    };
  }

  const SPRITE_SETS = Object.fromEntries(
    SKIN_IDS.map((skin) => [
      skin,
      buildSprites({ ...PALETTES, ...SKIN_PALETTES[skin] }),
    ]),
  );

  // ── 障碍物定义：宽度、高度、精灵部件与碰撞盒都以逻辑像素计 ────────────────

  const OBSTACLE_DEFS = {
    cactusSmall: {
      width: 22,
      height: 44,
      extraSpeed: 0,
      parts: [{ sprite: 'cactusSmall', dx: 0, dy: 0, w: 22, h: 44 }],
      hitboxes: [[4, 2, 16, 42]],
    },
    cactusLarge: {
      width: 28,
      height: 58,
      extraSpeed: 0,
      parts: [{ sprite: 'cactusLarge', dx: 0, dy: 0, w: 28, h: 58 }],
      hitboxes: [[5, 2, 18, 56]],
    },
    cactusSmallDouble: {
      width: 40,
      height: 44,
      extraSpeed: 0,
      parts: [
        { sprite: 'cactusSmall', dx: 0, dy: 0, w: 22, h: 44 },
        { sprite: 'cactusSmall', dx: 18, dy: 0, w: 22, h: 44 },
      ],
      hitboxes: [
        [4, 2, 16, 42],
        [22, 2, 16, 42],
      ],
    },
    cactusSmallTriple: {
      width: 58,
      height: 44,
      extraSpeed: 0,
      parts: [
        { sprite: 'cactusSmall', dx: 0, dy: 0, w: 22, h: 44 },
        { sprite: 'cactusSmall', dx: 18, dy: 0, w: 22, h: 44 },
        { sprite: 'cactusSmall', dx: 36, dy: 0, w: 22, h: 44 },
      ],
      hitboxes: [
        [4, 2, 16, 42],
        [22, 2, 16, 42],
        [40, 2, 16, 42],
      ],
    },
    cactusLargeDouble: {
      width: 52,
      height: 58,
      extraSpeed: 0,
      parts: [
        { sprite: 'cactusLarge', dx: 0, dy: 0, w: 28, h: 58 },
        { sprite: 'cactusLarge', dx: 24, dy: 0, w: 28, h: 58 },
      ],
      hitboxes: [
        [5, 2, 18, 56],
        [29, 2, 18, 56],
      ],
    },
    bird: {
      width: 52,
      height: 24,
      extraSpeed: 18,
      parts: [],
      hitboxes: [[6, 6, 34, 16]],
    },
    grave: {
      width: 26,
      height: 40,
      extraSpeed: 0,
      parts: [],
      hitboxes: [[2, 2, 22, 38]],
    },
    crossGrave: {
      width: 30,
      height: 56,
      extraSpeed: 0,
      parts: [],
      hitboxes: [[9, 2, 12, 54]],
    },
    carCompact: {
      width: 44,
      height: 24,
      extraSpeed: 12,
      parts: [],
      hitboxes: [[2, 6, 40, 18]],
    },
    carSedan: {
      width: 62,
      height: 30,
      extraSpeed: 8,
      parts: [],
      hitboxes: [[4, 8, 54, 22]],
    },
    carVan: {
      width: 78,
      height: 38,
      extraSpeed: 4,
      parts: [],
      hitboxes: [[4, 6, 70, 32]],
    },
    carTruck: {
      width: 108,
      height: 44,
      extraSpeed: 0,
      parts: [],
      hitboxes: [[4, 8, 100, 36]],
    },
    cone: {
      width: 24,
      height: 34,
      extraSpeed: 0,
      parts: [],
      hitboxes: [[3, 2, 18, 32]],
    },
    pit: {
      width: 100,
      height: 18,
      extraSpeed: 0,
      parts: [],
      hitboxes: [[6, 0, 88, 30]],
    },
    sofa: {
      width: 72,
      height: 30,
      extraSpeed: 0,
      parts: [],
      hitboxes: [[4, 4, 64, 26]],
    },
    cabinet: {
      width: 46,
      height: 72,
      extraSpeed: 0,
      parts: [],
      hitboxes: [[4, 2, 38, 70]],
    },
    table: {
      width: 68,
      height: 36,
      extraSpeed: 0,
      parts: [],
      hitboxes: [[4, 4, 60, 10], [6, 14, 6, 22], [56, 14, 6, 22]],
    },
    chair: {
      width: 32,
      height: 46,
      extraSpeed: 0,
      parts: [],
      hitboxes: [[5, 4, 22, 40]],
    },
  };
  const HOUSE_TYPES = ['sofa', 'cabinet', 'table', 'chair'];
  const SEA_TYPES = ['bird'];

  const SPAWN_TABLE = [
    { type: 'cactusSmall', weight: 22 },
    { type: 'cactusLarge', weight: 18 },
    { type: 'cactusSmallDouble', weight: 15 },
    { type: 'cactusSmallTriple', weight: 6 },
    { type: 'cactusLargeDouble', weight: 6 },
    { type: 'cone', weight: 12 },
    { type: 'pit', weight: 7 },
  ];

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function randomBetween(min, max) {
    return min + Math.random() * (max - min);
  }

  function randomInt(min, max) {
    return Math.floor(randomBetween(min, max + 1));
  }

  const TERRAIN_SEGMENTS = [
    [1250, 0, 0],
    [420, 0, 64],
    [300, 64, 64],
    [460, 64, 0],
    [320, 0, 0],
    [420, 0, -42],
    [260, -42, -42],
    [470, -42, 0],
    // 6.0：超长平地 → 连续长下坡 → 深谷 → 大上坡 → 高台 → 单向悬崖落差 → 谷底 → 缓坡回平
    [1000, 0, 0],
    [1200, 0, -90],
    [360, -90, -90],
    [650, -90, 130],
    [240, 130, 130],
    [14, 130, -140],
    [700, -140, -140],
    [520, -140, 0],
  ];
  const TERRAIN_PERIOD = TERRAIN_SEGMENTS.reduce((sum, segment) => sum + segment[0], 0);
  const TERRAIN_FEATURE_OFFSETS = {
    flatStart: 3900,
    downhillStart: 4900,
    valleyStart: 6100,
    bigUphillStart: 6460,
    cliffStart: 7350,
    cliffEnd: 7364,
    period: TERRAIN_PERIOD,
  };

  function terrainElevationAtWorld(worldX) {
    let p = ((worldX % TERRAIN_PERIOD) + TERRAIN_PERIOD) % TERRAIN_PERIOD;
    for (const [length, from, to] of TERRAIN_SEGMENTS) {
      if (p <= length) return from + ((to - from) * p) / length;
      p -= length;
    }
    return 0;
  }

  function rectsOverlap(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  function formatScore(value) {
    return String(Math.max(0, Math.floor(value))).padStart(5, '0');
  }

  function isEditableTarget(target) {
    return (
      target instanceof Element &&
      Boolean(target.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]'))
    );
  }

  function isInteractiveTarget(target) {
    return (
      target instanceof Element &&
      Boolean(
        target.closest(
          'button, a, summary, input, select, textarea, [role="button"], [role="switch"]',
        ),
      )
    );
  }

  function normalizeRecord(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const score = Number(raw.score);
    const at = Number(raw.at);
    if (!Number.isFinite(score) || !Number.isFinite(at)) return null;
    return {
      score: Math.max(0, Math.floor(score)),
      at: Math.max(0, Math.floor(at)),
    };
  }

  function loadRunHistory() {
    try {
      const raw = window.localStorage.getItem(HISTORY_KEY);
      if (raw) {
        const data = JSON.parse(raw);
        const recent = Array.isArray(data.recent)
          ? data.recent.map(normalizeRecord).filter(Boolean).slice(0, HISTORY_LIMIT)
          : [];
        let best = normalizeRecord(data.best);
        if (!best) {
          for (const record of recent) {
            if (!best || record.score > best.score) best = record;
          }
        }
        return { best, recent };
      }
      const legacy = Number(window.localStorage.getItem(LEGACY_HIGH_SCORE_KEY));
      if (Number.isFinite(legacy) && legacy > 0) {
        return {
          best: { score: Math.floor(legacy), at: Date.now() },
          recent: [],
        };
      }
    } catch {
      // 本地存储损坏或被禁用时从空纪录开始。
    }
    return { best: null, recent: [] };
  }

  function saveRunHistory(history) {
    try {
      window.localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    } catch {
      // 存储不可用时仅保留本次会话内的纪录。
    }
  }

  function loadBossBoard() {
    const board = Object.fromEntries(BOSS_BOARD_ORDER.map((type) => [type, 0]));
    try {
      const raw = window.localStorage.getItem(BOSS_BOARD_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        for (const type of BOSS_BOARD_ORDER) {
          const value = Number(parsed && parsed[type]);
          if (Number.isFinite(value) && value > 0) board[type] = Math.floor(value);
        }
      }
    } catch {
      // 损坏或被禁用时从零击杀开始。
    }
    return board;
  }

  function saveBossBoard(board) {
    try {
      window.localStorage.setItem(BOSS_BOARD_KEY, JSON.stringify(board));
    } catch {
      // 存储不可用时保留本次会话计数。
    }
  }

  function defaultSkillState() {
    return {
      coins: 0,
      stocks: Object.fromEntries(SKILL_ORDER.map((id) => [id, 0])),
      equipped: null,
    };
  }

  function loadSkillState() {
    const state = defaultSkillState();
    try {
      const raw = window.localStorage.getItem(SKILL_STATE_KEY);
      if (!raw) return state;
      const parsed = JSON.parse(raw);
      state.coins = Math.max(0, Math.floor(Number(parsed && parsed.coins) || 0));
      for (const id of SKILL_ORDER) {
        state.stocks[id] = Math.max(0, Math.floor(Number(parsed?.stocks?.[id]) || 0));
      }
      const equipped = parsed && parsed.equipped;
      if (typeof equipped === 'string' && SKILL_DEFS[equipped] && state.stocks[equipped] > 0) {
        state.equipped = equipped;
      }
    } catch {
      return defaultSkillState();
    }
    return state;
  }

  function loadAchievementStats() {
    const defaults = {
      bestRunSeconds: 0,
      bestDistance: 0,
      bestScore: 0,
      totalCoins: 0,
      totalZombieKills: 0,
      totalMothKills: 0,
      totalBossKills: 0,
      maxSkillChain: 0,
      pitDeaths: 0,
      zombieDeaths: 0,
      bossDeaths: 0,
      mothDeaths: 0,
      impDeaths: 0,
      obstacleDeaths: 0,
      maxMagicStacks: 0,
      totalWhipUses: 0,
      highJumpUses: 0,
      bestSummoners: 0,
      deflects: 0,
    };
    try {
      const parsed = JSON.parse(window.localStorage.getItem(ACHIEVEMENT_KEY) || '{}');
      for (const key of Object.keys(defaults)) {
        defaults[key] = Math.max(0, Number(parsed && parsed[key]) || 0);
      }
    } catch {
      // 使用默认统计。
    }
    return defaults;
  }

  function loadCodexSeen() {
    try {
      const parsed = JSON.parse(window.localStorage.getItem(CODEX_KEY) || '{}');
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }

  class DinoGame {
    constructor({ canvas, viewport, panel, ui, invincible = false }) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.sceneCanvas = document.createElement('canvas');
      this.sceneCtx = this.sceneCanvas.getContext('2d');
      this.pixelDpr = 1;
      this.viewport = viewport;
      this.panel = panel;
      this.ui = ui;
      this.invincibleMode = Boolean(invincible);
      this.renderInventoryIcons();

      this.reduceMotion =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      this.history = loadRunHistory();
      this.highScore = this.history.best ? this.history.best.score : 0;
      this.baselineHigh = this.highScore;
      this.bossBoard = loadBossBoard();
      const skillState = loadSkillState();
      this.coins = skillState.coins;
      this.skillStocks = skillState.stocks;
      this.equippedSkill = skillState.equipped;
      this.activeSkill = null;
      this.skillUseCount = 0;
      this.skillCooldown = 0;
      this.skillCooldownTotal = 0;
      this.coinTimer = randomBetween(0.9, 1.8);
      this.carKeys = 0;
      this.truckActive = false;
      this.truckHp = 0;
      this.truckTimer = 0;
      this.powerTimer = 0;
      this.sewerBusy = false;
      this.achievementStats = loadAchievementStats();
      this.codexSeen = loadCodexSeen();
      this.runTime = 0;
      this.moths = [];
      this.imps = [];
      this.armoreds = [];
      this.coinDrops = [];
      this.itemDrops = [];
      this.manholes = [];
      this.summoners = [];
      this.summonItems = {};
      this.bossMinions = [];
      this.poisonAcc = 0;
      this.scoreSurgeStacks = 0;
      this.scoreSurgeTimer = 0;
      this.summonBuffTimer = 0;
      this.runCoins = 0;
      this.mana = MAX_MANA;
      this.maxMana = MAX_MANA;
      this.manaRegenDelay = 0;
      this._manaBucket = null;
      this.currentSpeed = 0;
      this.motionBlurAmount = 0;
      this.hitPulse = 0;
      this.playerHitFlash = 0;
      this.weaponKickTimer = 0;
      this.frameTimeAvg = 16.7;
      this.lowFxMode = false;
      this._scanlinePattern = null;
      this._vignette = null;
      this._vignetteKey = '';
      this.earlyWarningTimer = 0;
      this.earlyCorruption = 0;
      this.earlyFleshEyePending = false;

      this.view = { width: 700, height: 360, scale: 1, cssWidth: 700, cssHeight: 360 };
      this.groundY = 318;
      this.dinoX = 60;
      this.speedFactor = 1;
      this.clouds = [];
      this.stars = [];
      this.meteors = [];
      this.meteorTimer = randomBetween(1.8, 4.5);
      this.meteorShowerTimer = randomBetween(7, 13);
      this.meteorBurstLeft = 0;
      this.meteorBurstGap = 0;
      this.groundMarks = [];
      this.obstacles = [];
      this.particles = [];
      this.pickups = [];
      this.groundHazards = [];
      this.zombies = [];
      this.bossHazards = [];
      this.bossProjectiles = [];
      this.projectiles = [];
      this.boss = null;
      this.bossIndex = 0;
      this.nextBossThreshold = BOSS_THRESHOLDS[0];
      this.bossCooldown = 0;
      this.finalBossSpawned = false;
      this.maxedOut = false;
      this.onMaxScore = null;
      this.corruption = 0;
      let savedCharacter = 'dino';
      try { savedCharacter = window.localStorage.getItem('gatehumex_character_v1') || 'dino'; } catch { /* 使用默认 */ }
      this.characterId = CHARACTERS[savedCharacter] ? savedCharacter : 'dino';
      const characterHearts = CHARACTERS[this.characterId].hearts || 0;
      this.hp = DEFAULT_MAX_HEALTH + characterHearts;
      this.maxHp = DEFAULT_MAX_HEALTH + characterHearts;
      this.invulnerable = 0;
      this.knifeAmmo = 0;
      this.gunAmmo = 0;
      this.laserAmmo = 0;
      this.shotgunAmmo = 0;
      this.rocketAmmo = 0;
      this.whipAmmo = 0;
      this.whipCooldown = 0;
      this.whipSlash = null;
      this.magicStacks = { arcane: 0, frost: 0, storm: 0 };
      this.magicCooldowns = { arcane: 0, frost: 0, storm: 0 };
      this.jumpBoostTimer = 0;
      this.boomerangOwned = false;
      this.teleportOwned = false;
      this.teleportCooldown = 0;
      this.boomerang = null;
      this.boomerangCharge = 0;
      this.pointerFiring = false;
      this.autoFireTimer = 0;
      this.pointerTarget = { clientX: null, clientY: null };
      this.pointerView = null;
      this.lastDamageCause = 'obstacle';
      this._lastGroundedY = null;
      this.speedWave = 1;
      this.weapon = 'sword';
      this.slash = null;
      this.slashCooldown = 0;
      this.slowTimer = 0;
      this.hasteTimer = 0;
      this.magnetTimer = 0;
      this.shieldTimer = 0;
      this.debuffs = {};
      if (this._wasConfused) { this._wasConfused = false; document.documentElement.classList.remove('is-confused'); }
      this._buffSignature = '';
      this.activeSkill = null;
      this.skillUseCount = 0;
      this.skillCooldown = 0;
      this.skillCooldownTotal = 0;
      this.powerTimer = 0;
      this.carKeys = 0;
      this.truckActive = false;
      this.truckHp = 0;
      this.truckTimer = 0;
      this.coinTimer = randomBetween(0.9, 1.8);
      this.runTime = 0;
      this.moths = [];
      this.imps = [];
      this.armoreds = [];
      this.coinDrops = [];
      this.itemDrops = [];
      this.manholes = [];
      this.summoners = [];
      this.earlyWarningTimer = 0;
      this.earlyCorruption = 0;
      this.earlyFleshEyePending = false;
      this.diedByPit = false;
      this.pickupTimer = 5;
      this.event = null;
      this.eventCooldown = 6;
      this.lastEventType = '';
      this.ghosts = [];
      this.rainDrops = [];
      this.flash = 0;
      this.customSkins = new Map();
      this.hasStarted = false;
      this.damageFlash = 0;
      this.healthDirty = true;
      this.state = 'idle';
      this.skin = 'classic';
      this.sprites = SPRITE_SETS.classic;
      this.gameStyle = GAME_STYLES;
      this.skinPulse = 0;
      this.logicalClock = 0;
      this.score = 0;
      this.scoreFloat = 0;
      this.pace = START_PACE;
      this.distance = 0;
      this.nextSpawnAt = 0;
      this.lastObstacleType = '';
      this.lastMilestone = 0;
      this.milestoneTimer = 0;
      this.newRecord = false;
      this.shake = 0;
      this.overTime = 0;
      this.lastTime = 0;
      this.targetFps = TARGET_FPS;
      this.frameRequest = 0;
      this.pointerStart = null;
      this.dino = this.createDino();

      this.resizeCanvas();
      this.createEnvironment();
      this.resetRun();

      this.onKeyDown = (event) => this.handleKeyDown(event);
      this.onKeyUp = (event) => this.handleKeyUp(event);
      this.onBlur = () => this.setDuck(false);
      this.onVisibilityChange = () => this.handleVisibilityChange();
      this.onPageHide = () => this.persistHistory();
      this.onPageShow = () => {
        this.lastTime = performance.now();
      };
      this.onCanvasPointerDown = (event) => this.handleCanvasPointerDown(event);
      this.onInventoryClick = (event) => {
        if (this.state !== 'running') return;
        const slot = event.target instanceof Element ? event.target.closest('.item-slot') : null;
        if (!slot || slot.hidden || !slot.dataset.weapon) return;
        event.preventDefault();
        event.stopPropagation();
        if (this.selectWeapon(slot.dataset.weapon)) this.playSound('uiClick');
      };
      if (this.ui && this.ui.inventory) this.ui.inventory.addEventListener('click', this.onInventoryClick);
      this.onCanvasPointerUp = (event) => this.handleCanvasPointerUp(event);
      this.onCanvasPointerMove = (event) => {
        if (this.state !== 'running') return;
        this.pointerTarget = { clientX: event.clientX, clientY: event.clientY };
        this.pointerView = this.clientToView(event.clientX, event.clientY);
      };
      this.onCanvasPointerCancel = () => {
        this.pointerStart = null;
        this.pointerFiring = false;
        this.boomerangCharge = 0;
      };
      this.onContextMenu = (event) => {
        if (this.state === 'running') event.preventDefault();
      };
      this.onWheel = (event) => {
        if (this.state !== 'running' || event.ctrlKey || !event.deltaY) return;
        event.preventDefault();
        this.cycleWeapon(event.deltaY > 0 ? 1 : -1);
      };

      window.addEventListener('keydown', this.onKeyDown);
      window.addEventListener('keyup', this.onKeyUp);
      window.addEventListener('blur', this.onBlur);
      window.addEventListener('pagehide', this.onPageHide);
      window.addEventListener('pageshow', this.onPageShow);
      window.addEventListener('pointerup', this.onCanvasPointerUp);
      window.addEventListener('pointercancel', this.onCanvasPointerCancel);
      window.addEventListener('pointermove', this.onCanvasPointerMove);
      window.addEventListener('wheel', this.onWheel, { passive: false });
      document.addEventListener('visibilitychange', this.onVisibilityChange);
      this.canvas.addEventListener('pointerdown', this.onCanvasPointerDown);
      this.canvas.addEventListener('contextmenu', this.onContextMenu);

      this.resizeObserver = new ResizeObserver(() => this.resizeCanvas());
      this.resizeObserver.observe(this.viewport);

      // 进入页面时只让恐龙站着等，玩家按下空格后才开跑。
      this.setLogicalState('idle');

      this.lastTime = performance.now();
      this.frameRequest = requestAnimationFrame((time) => this.loop(time));
    }

    createDino() {
      return {
        rise: 0,
        vy: 0,
        airborne: false,
        duckHeld: false,
        ducking: false,
        jumpBuffer: 0,
        airJumps: 0,
        onRoof: false,
        platformObstacle: null,
        runClock: 0,
        dustTimer: 0,
      };
    }

    // ── 尺寸与世界速度 ────────────────────────────────────────────────────

    resizeCanvas() {
      const rect = this.viewport.getBoundingClientRect();
      const cssWidth = Math.max(260, Math.round(rect.width));
      const cssHeight = Math.max(180, Math.round(rect.height));
      const scale = clamp(cssHeight / 360, 0.72, 1.35);
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const logicalWidth = cssWidth / scale;
      const logicalHeight = cssHeight / scale;

      this.view = {
        width: logicalWidth,
        height: logicalHeight,
        scale,
        cssWidth,
        cssHeight,
      };
      this.groundY = logicalHeight - 86;
      this.dinoX = Math.min(92, Math.max(42, logicalWidth * 0.085));

      const usableWidth = Math.max(210, logicalWidth - this.dinoX - 28);
      this.speedFactor = clamp(usableWidth / 760, 0.36, 1);

      const pixelWidth = Math.max(1, Math.round(cssWidth * dpr));
      const pixelHeight = Math.max(1, Math.round(cssHeight * dpr));
      if (this.canvas.width !== pixelWidth) this.canvas.width = pixelWidth;
      if (this.canvas.height !== pixelHeight) this.canvas.height = pixelHeight;
      if (this.sceneCanvas.width !== pixelWidth) this.sceneCanvas.width = pixelWidth;
      if (this.sceneCanvas.height !== pixelHeight) this.sceneCanvas.height = pixelHeight;

      this.pixelDpr = dpr;
      // 尺寸/DPR 变化后强制重建屏幕空间缓存，并把暂停画面标脏，避免缩放后沿用旧尺寸缓冲。
      this._vignetteKey = '';
      this._waveGradient = null;
      this._pausedFrameDrawn = false;
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.imageSmoothingEnabled = false;
      this.sceneCtx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
      this.sceneCtx.imageSmoothingEnabled = false;

      for (const cloud of this.clouds) {
        if (cloud.x > this.view.width + 100) cloud.x = Math.random() * this.view.width;
      }
      for (const mark of this.groundMarks) {
        if (mark.x > this.view.width + 160) mark.x = Math.random() * (this.view.width + 60);
      }
    }

    createEnvironment() {
      const cloudCount = this.view.width > 680 ? 4 : 3;
      this.clouds = Array.from({ length: cloudCount }, (_, index) => ({
        x: (this.view.width * (index + 0.35)) / cloudCount + randomBetween(-20, 50),
        yRatio: randomBetween(0.06, 0.56),
        scale: randomBetween(1.3, 2.25),
        speed: randomBetween(0.035, 0.075),
        alpha: randomBetween(0.68, 0.95),
      }));

      this.groundMarks = Array.from({ length: 18 }, () => ({
        x: Math.random() * (this.view.width + 120),
        offsetY: randomBetween(8, 31),
        w: randomBetween(2, 9),
        h: randomBetween(1, 2.2),
        tone: Math.random() > 0.45 ? 'a' : 'b',
      }));

      this.stars = Array.from({ length: 88 }, () => ({
        x: Math.random(),
        yRatio: randomBetween(0.02, 0.78),
        size: randomBetween(1.1, 2.8),
        phase: randomBetween(0, Math.PI * 2),
        twinkle: randomBetween(1.1, 4.2),
        depth: randomBetween(0.15, 0.9),
        tone: Math.random() < 0.16 ? '#ffe6a8' : Math.random() < 0.22 ? '#9ed8ff' : '#f4f2ec',
      }));
    }

    resetRun() {
      this.score = 0;
      this.scoreFloat = 0;
      this.pace = START_PACE;
      this.distance = 0;
      this.nextSpawnAt = Math.max(190, 330 * this.speedFactor * 0.65);
      this.obstacles = [];
      this.particles = [];
      this.lastObstacleType = '';
      this.lastMilestone = 0;
      this.newRecord = false;
      this.shake = 0;
      this.overTime = 0;
      // 角色加成在每局重置时生效：小恐龙无加成，奔跑的人多 1 颗心。
      let savedCharacterId = 'dino';
      try { savedCharacterId = window.localStorage.getItem('gatehumex_character_v1') || 'dino'; } catch { /* 默认角色 */ }
      this.characterId = CHARACTERS[savedCharacterId] ? savedCharacterId : 'dino';
      const bonusHearts = CHARACTERS[this.characterId].hearts || 0;
      this.hp = DEFAULT_MAX_HEALTH + bonusHearts;
      this.maxHp = DEFAULT_MAX_HEALTH + bonusHearts;
      this.invulnerable = 0;
      this.knifeAmmo = 0;
      this.gunAmmo = 0;
      this.laserAmmo = 0;
      this.shotgunAmmo = 0;
      this.rocketAmmo = 0;
      this.whipAmmo = 0;
      this.whipCooldown = 0;
      this.whipSlash = null;
      this.magicStacks = { arcane: 0, frost: 0, storm: 0 };
      this.magicCooldowns = { arcane: 0, frost: 0, storm: 0 };
      this.jumpBoostTimer = 0;
      this.boomerangOwned = false;
      this.teleportOwned = false;
      this.teleportCooldown = 0;
      this.boomerang = null;
      this.boomerangCharge = 0;
      this.pointerFiring = false;
      this.autoFireTimer = 0;
      this.pointerTarget = { clientX: null, clientY: null };
      this.pointerView = null;
      this.lastDamageCause = 'obstacle';
      this._lastGroundedY = null;
      this.speedWave = 1;
      this.weapon = 'sword';
      this.slash = null;
      this.slashCooldown = 0;
      this.slowTimer = 0;
      this.hasteTimer = 0;
      this.magnetTimer = 0;
      this.shieldTimer = 0;
      this.debuffs = {};
      if (this._wasConfused) { this._wasConfused = false; document.documentElement.classList.remove('is-confused'); }
      this._buffSignature = '';
      this.activeSkill = null;
      this.skillUseCount = 0;
      this.skillCooldown = 0;
      this.skillCooldownTotal = 0;
      this.powerTimer = 0;
      this.carKeys = 0;
      this.truckActive = false;
      this.truckHp = 0;
      this.truckTimer = 0;
      this.coinTimer = randomBetween(0.9, 1.8);
      this.diedByPit = false;
      this.pickups = [];
      this.pickupTimer = randomBetween(3.5, 6);
      this.groundHazards = [];
      this.zombies = [];
      this.moths = [];
      this.imps = [];
      this.armoreds = [];
      this.coinDrops = [];
      this.itemDrops = [];
      this.manholes = [];
      this.summoners = [];
      this.summonItems = {};
      this.bossMinions = [];
      this.poisonAcc = 0;
      this.scoreSurgeStacks = 0;
      this.scoreSurgeTimer = 0;
      this.summonBuffTimer = 0;
      this.runCoins = 0;
      this.mana = MAX_MANA;
      this.maxMana = MAX_MANA;
      this.manaRegenDelay = 0;
      this._manaBucket = null;
      this.currentSpeed = 0;
      this.motionBlurAmount = 0;
      this.hitPulse = 0;
      this.playerHitFlash = 0;
      this.weaponKickTimer = 0;
      this.frameTimeAvg = 16.7;
      this.lowFxMode = false;
      this._scanlinePattern = null;
      this._vignette = null;
      this._vignetteKey = '';
      this.runTime = 0;
      this.earlyWarningTimer = 0;
      this.earlyCorruption = 0;
      this.earlyFleshEyePending = false;
      this.bossHazards = [];
      this.bossProjectiles = [];
      this.projectiles = [];
      this.boss = null;
      this.bossIndex = 0;
      this.nextBossThreshold = BOSS_THRESHOLDS[0];
      this.bossCooldown = 0;
      this.finalBossSpawned = false;
      this.maxedOut = false;
      this.corruption = 0;
      this.event = null;
      this.eventCooldown = 6;
      this.lastEventType = '';
      this.ghosts = [];
      this.rainDrops = [];
      this.flash = 0;
      this.damageFlash = 0;
      this.baselineHigh = this.highScore;
      this.dino = this.createDino();
      this.clearMilestoneFlash();
      this.updateCorruptionVisuals(true);
      this.syncStatusHud();
      this.updateScoreDisplay();
    }

    // ── 状态与界面同步 ───────────────────────────────────────────────────

    setLogicalState(nextState) {
      this.state = nextState;
      if (nextState === 'paused') this._pausedFrameDrawn = false;
      if (nextState === 'running' && typeof this.onRunning === 'function') this.onRunning();
      this.panel.dataset.state = nextState;
      if (nextState === 'running' && !this.hasStarted) {
        this.hasStarted = true;
        document.documentElement.classList.add('has-started');
      }
      this.syncBgm(nextState);
      this.syncOverlay();
    }

    syncBgm(state = this.state) {
      const bgm = this.ui && this.ui.bgm;
      if (!bgm) return;
      if (state === 'running') {
        bgm.volume = Math.max(0, Math.min(1, Number(bgm.dataset.volume || 0.34)));
        try {
          const played = bgm.play();
          if (played && typeof played.catch === 'function') played.catch(() => {});
        } catch {
          // 自动播放被浏览器阻止时静默等待下一次用户手势。
        }
      } else {
        bgm.pause();
        if (state === 'idle' || state === 'over') {
          try { bgm.currentTime = 0; } catch { /* 未加载时忽略 */ }
        }
      }
    }

    syncOverlay() {
      const overlay = this.ui.overlay;
      if (this.state === 'running') {
        overlay.hidden = true;
        return;
      }

      overlay.hidden = false;
      overlay.dataset.state = this.state;
      if (this.state === 'paused') {
        this.ui.overlayTitle.textContent = '已暂停';
        this.ui.overlayDesc.textContent = '空格继续 · Esc 菜单';
        if (this.ui.overlayControls) this.ui.overlayControls.hidden = true;
        this.ui.overlayStats.hidden = true;
      } else if (this.state === 'over') {
        this.ui.overlayTitle.textContent = '你死了！';
        this.ui.overlayDesc.textContent = '空格 - 重新开始';
        if (this.ui.overlayControls) this.ui.overlayControls.hidden = true;
        this.ui.overlayStats.hidden = false;
        this.ui.overlayScore.textContent = formatScore(this.score);
        this.ui.overlayHi.textContent = formatScore(this.highScore);
      } else {
        // 刚进入时：大标题显示网站没有加载出来的原因/握手协议错误，下面小字才是开始与玩法提示。
        this.ui.overlayTitle.textContent = this.idleErrorTitle || '网络连接异常 · ERR_FAILED';
        this.ui.overlayDesc.textContent = '按空格开始游戏';
        if (this.ui.overlayControls) {
          this.ui.overlayControls.hidden = false;
          this.ui.overlayControls.textContent = '玩法：↑ 二段跳 · S 空中速坠 / 地面下蹲 · E / 滚轮 换武器 · V 手动召唤 · 左键长按连发 · Esc 菜单';
        }
        this.ui.overlayStats.hidden = true;
      }
    }

    updateScoreDisplay() {
      this.ui.score.textContent = formatScore(Math.min(MAX_SCORE, this.score));
      this.ui.hiScore.textContent = formatScore(Math.min(MAX_SCORE, Math.max(this.highScore, this.score)));
    }

    flashMilestone() {
      this.clearMilestoneFlash();
      this.ui.score.classList.add('is-milestone');
      this.ui.announcer.textContent = `${this.score} 分！继续加油。`;
      this.milestoneTimer = window.setTimeout(() => {
        this.ui.score.classList.remove('is-milestone');
        this.milestoneTimer = 0;
      }, 460);
    }

    clearMilestoneFlash() {
      if (this.milestoneTimer) {
        window.clearTimeout(this.milestoneTimer);
        this.milestoneTimer = 0;
      }
      this.ui?.score?.classList.remove('is-milestone');
    }

    // ── 生命周期操作 ─────────────────────────────────────────────────────

    startRun() {
      this.resetRun();
      this.consumeEquippedSkill();
      this.markSeen('weapon', 'sword');
      if (Math.random() < 0.000001) this.scheduleEarlyFleshEye();
      this.setLogicalState('running');
      this.lastTime = performance.now();
    }

    saveSkillState() {
      try {
        window.localStorage.setItem(
          SKILL_STATE_KEY,
          JSON.stringify({ coins: this.coins, stocks: this.skillStocks, equipped: this.equippedSkill }),
        );
      } catch {
        // 存储不可用时只在本次页面内保留。
      }
    }

    consumeEquippedSkill() {
      const id = this.equippedSkill;
      if (id && SKILL_DEFS[id] && (this.skillStocks[id] || 0) > 0) {
        this.skillStocks[id] -= 1;
        this.activeSkill = id;
        if (this.skillStocks[id] <= 0) this.equippedSkill = null;
        this.saveSkillState();
      } else {
        this.activeSkill = null;
      }
      this._buffSignature = '';
      this.syncBuffHud();
    }

    buySkill(id) {
      const def = SKILL_DEFS[id];
      if (!def || this.coins < def.price) return false;
      this.coins -= def.price;
      this.skillStocks[id] = (this.skillStocks[id] || 0) + 2;
      this.saveSkillState();
      this._buffSignature = '';
      this.syncBuffHud();
      return true;
    }

    equipSkill(id) {
      if (id === null) {
        this.equippedSkill = null;
        this.saveSkillState();
        return true;
      }
      if (!SKILL_DEFS[id] || (this.skillStocks[id] || 0) <= 0) return false;
      this.equippedSkill = id;
      this.saveSkillState();
      return true;
    }

    getShopState() {
      return {
        coins: this.coins,
        equipped: this.equippedSkill,
        skills: SKILL_ORDER.map((id) => ({
          id,
          name: SKILL_DEFS[id].name,
          description: SKILL_DEFS[id].description,
          price: SKILL_DEFS[id].price,
          stock: this.skillStocks[id] || 0,
          equipped: this.equippedSkill === id,
        })),
      };
    }

    restart() {
      this.startRun();
    }

    saveCodexSeen() {
      try {
        window.localStorage.setItem(CODEX_KEY, JSON.stringify(this.codexSeen));
      } catch {
        // 存储不可用时仅保留当前页面内的图鉴进度。
      }
    }

    markSeen(category, id) {
      if (!category || !id) return;
      const key = `${category}:${id}`;
      if (this.codexSeen[key]) return;
      this.codexSeen[key] = true;
      this.saveCodexSeen();
    }

    getCodex() {
      const obstacleEntries = Object.keys(OBSTACLE_DEFS).map((id) => ({ id, name: CODEX_NAMES[id] || id }));
      const enemyEntries = ['zombie', 'zombieHand', 'deathMoth', 'flyingImp', 'armoredZombie', ...BOSS_BOARD_ORDER].map((id) => ({
        id,
        name: CODEX_NAMES[id] || BOSS_DEFS[id]?.name || id,
      }));
      const eventEntries = Object.keys(EVENT_DEFS).map((id) => ({ id, name: CODEX_NAMES[id] || id }));
      const dropEntries = ['heal', 'goldHeart', 'holyCross', 'gun', 'knife', 'laser', 'shotgun', 'rocket', 'whip', 'boomerang', 'teleport', 'arcane', 'frost', 'storm', 'slowPill', 'hastePill', 'highJump', 'magnet', 'shield', 'syringe', 'coin', 'carKey', 'manhole'].map((id) => ({
        id,
        name: CODEX_NAMES[id] || id,
      }));
      const weaponEntries = [...WEAPON_ORDER, ...SUMMON_ORDER].map((id) => ({
        id,
        name: SUMMON_WEAPONS[id]?.name || CODEX_NAMES[id] || id,
      }));
      const groups = [
        ['obstacles', 'OBSTACLES', obstacleEntries],
        ['enemies', 'ENEMIES', enemyEntries],
        ['events', 'EVENTS', eventEntries],
        ['drops', 'DROPS', dropEntries],
        ['weapons', 'WEAPONS', weaponEntries],
      ];
      return groups.map(([id, name, entries]) => ({
        id,
        name,
        entries: entries.map((entry) => ({ ...entry, seen: Boolean(this.codexSeen[`${id}:${entry.id}`]) })),
      }));
    }

    saveAchievementStats() {
      try {
        window.localStorage.setItem(ACHIEVEMENT_KEY, JSON.stringify(this.achievementStats));
      } catch {
        // 存储不可用时保留会话统计。
      }
    }

    commitAchievementStats() {
      const stats = this.achievementStats;
      stats.bestRunSeconds = Math.max(stats.bestRunSeconds || 0, this.runTime || 0);
      stats.bestDistance = Math.max(stats.bestDistance || 0, this.distance || 0);
      stats.bestScore = Math.max(stats.bestScore || 0, Math.floor(this.score || 0));
      this.saveAchievementStats();
    }

    clearAchievementAndBossProgress() {
      try {
        window.localStorage.removeItem(ACHIEVEMENT_KEY);
      } catch {
        // 存储不可用时仅清空当前内存统计。
      }
      this.achievementStats = loadAchievementStats();
      for (const type of BOSS_BOARD_ORDER) this.bossBoard[type] = 0;
      saveBossBoard(this.bossBoard);
      return true;
    }

    getAchievements() {
      const stats = {
        ...this.achievementStats,
        bestRunSeconds: this.achievementStats.bestRunSeconds || 0,
        bestDistance: this.achievementStats.bestDistance || 0,
        bestScore: this.achievementStats.bestScore || 0,
        totalCoins: this.achievementStats.totalCoins || 0,
        totalZombieKills: this.achievementStats.totalZombieKills || 0,
        totalMothKills: this.achievementStats.totalMothKills || 0,
        totalBossKills: this.achievementStats.totalBossKills || 0,
      };
      return ACHIEVEMENT_DEFS.map((def) => ({
        id: def.id,
        name: def.name,
        desc: def.desc,
        value: Math.floor(stats[def.stat] || 0),
        target: def.target,
        unlocked: (stats[def.stat] || 0) >= def.target,
      }));
    }

    scheduleEarlyFleshEye() {
      this.earlyWarningTimer = 4;
      this.earlyCorruption = 0;
      this.earlyFleshEyePending = true;
      this.shake = Math.max(this.shake, 0.2);
      this.ui.announcer.textContent = '警告：血肉巨眼的气息正在提前侵蚀这个世界……';
      this.playSound('event:haunted');
    }

    pause() {
      this.commitAchievementStats();
      if (this.state !== 'running') return;
      this.setDuck(false);
      this.playSound('pause');
      this.setLogicalState('paused');
      this.persistHistory();
    }

    resume() {
      if (this.state !== 'paused') return;
      this.playSound('resume');
      this.setLogicalState('running');
      this.lastTime = performance.now();
    }

    togglePause() {
      if (this.state === 'running') this.pause();
      else if (this.state === 'paused') this.resume();
      else if (this.state === 'idle') this.startRun();
    }

    handleJumpInput() {
      if (this.state === 'running') this.jump();
      else if (this.state === 'paused') this.resume();
      else if (this.state === 'over') this.restart();
      else if (this.state === 'idle') this.startRun();
    }

    clientToView(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / Math.max(1, rect.width)) * this.view.width,
        y: ((clientY - rect.top) / Math.max(1, rect.height)) * this.view.height,
      };
    }

    handleCanvasPointerDown(event) {
      const isMouse = event.pointerType === 'mouse';
      if (isMouse && event.button !== 0 && event.button !== 2) return;
      // 触屏/手写笔触摸画布时阻止浏览器默认的点击高亮（网页闪蓝）与合成鼠标事件。
      if (!isMouse) event.preventDefault();
      if (this.state === 'running') {
        event.preventDefault();
        this.focusGameSurface();
        // 鼠标与触摸统一：点击/点按画面任意位置就是攻击目标，按住可连发，回旋镖按住蓄力。
        this.pointerTarget = { clientX: event.clientX, clientY: event.clientY };
        this.pointerView = this.clientToView(event.clientX, event.clientY);
        if (isMouse && event.button === 2) {
          this.castSkill();
          return;
        }
        this.pointerFiring = true;
        this.autoFireTimer = 0.16;
        if (this.weapon === 'boomerang') {
          // 回旋镖不立即出手：按住蓄力，松开（或满蓄力）才投掷；同时最多存在一个。
          this.boomerangCharge = 0;
          return;
        }
        this.fireWeaponAt(event.clientX, event.clientY);
        return;
      }
      if (isMouse && event.button !== 0) return;
      // 等待、暂停、结算状态下先记录按下位置：轻点才继续/重开，上滑留给重试手势。
      this.pointerStart = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
      };
      this.focusGameSurface();
    }

    handleCanvasPointerUp(event) {
      if (event.pointerType !== 'mouse') event.preventDefault();
      if (this.state === 'running') {
        if (this.pointerFiring) {
          const charge = this.boomerangCharge || 0;
          const throwOnRelease =
            this.weapon === 'boomerang' &&
            this.boomerangOwned &&
            !this.boomerang &&
            this.pointerTarget &&
            this.pointerTarget.clientX !== null;
          this.pointerFiring = false;
          this.boomerangCharge = 0;
          if (throwOnRelease) {
            this.throwBoomerangAtClient(this.pointerTarget.clientX, this.pointerTarget.clientY, charge);
          }
        }
        return;
      }
      const start = this.pointerStart;
      if (!start || event.pointerId !== start.id) return;
      this.pointerStart = null;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      if (Math.hypot(dx, dy) <= 14) {
        this.focusGameSurface();
        this.handleJumpInput();
      }
    }

    focusGameSurface() {
      try {
        this.canvas.focus({ preventScroll: true });
      } catch {
        // 极旧内核不支持 focus(options) 时退回普通 focus。
        try {
          this.canvas.focus();
        } catch {
          // 无法聚焦时仍由 window 键盘监听接管游戏按键。
        }
      }
    }

    handleVisibilityChange() {
      if (document.hidden) {
        this.setDuck(false);
        if (this.state === 'running') this.pause();
        this.persistHistory();
      } else {
        this.lastTime = performance.now();
      }
    }

    triggerSkinPulse() {
      this.skinPulse = 0.45;
      this._pausedFrameDrawn = false;
    }

    recordRun() {
      this.commitAchievementStats();
      const entry = {
        score: Math.max(0, Math.floor(this.score)),
        at: Date.now(),
      };
      this.history.recent.unshift(entry);
      if (this.history.recent.length > HISTORY_LIMIT) {
        this.history.recent.length = HISTORY_LIMIT;
      }
      if (!this.history.best || entry.score > this.history.best.score) {
        this.history.best = { ...entry };
      }
      this.highScore = this.history.best ? this.history.best.score : 0;
      this.persistHistory();
      this.updateScoreDisplay();
    }

    persistHistory() {
      saveRunHistory(this.history);
    }

    getHistory() {
      return {
        best: this.history.best ? { ...this.history.best } : null,
        recent: this.history.recent.map((record) => ({ ...record })),
      };
    }

    // ── 输入 ─────────────────────────────────────────────────────────────

    handleKeyDown(event) {
      if (event.defaultPrevented || isEditableTarget(event.target)) return;
      const code = event.code || event.key;

      if (code === 'Space' || event.key === ' ') {
        if (isInteractiveTarget(event.target)) return;
        event.preventDefault();
        if (event.repeat) return;
        if (this.state === 'running') this.jump();
        else if (this.state === 'paused') this.resume();
        else if (this.state === 'over') this.restart();
        else if (this.state === 'idle') this.startRun();
        return;
      }

      if (code === 'ArrowUp' || code === 'KeyW') {
        event.preventDefault();
        if (event.repeat || this.state !== 'running') return;
        this.jump();
        return;
      }

      if (code === 'ArrowDown' || code === 'KeyS') {
        if (this.state === 'running') {
          event.preventDefault();
          this.setDuck(true);
        }
        return;
      }

      if (code === 'KeyP') {
        if (event.repeat) return;
        if (isEditableTarget(event.target)) return;
        if (this.state === 'running' || this.state === 'paused') {
          event.preventDefault();
          this.togglePause();
        }
        return;
      }

      if (code === 'KeyF') {
        if (event.repeat) return;
        if (this.state === 'running') {
          event.preventDefault();
          this.castSkill();
        }
        return;
      }

      if (code === 'KeyC') {
        if (event.repeat) return;
        if (this.state === 'running') {
          event.preventDefault();
          this.activateTruck();
        }
        return;
      }

      if (code === 'KeyV') {
        if (event.repeat) return;
        if (this.state === 'running') {
          event.preventDefault();
          this.useSummonItem();
        }
        return;
      }

      if (code === 'KeyE') {
        if (event.repeat) return;
        if (this.state === 'running') {
          event.preventDefault();
          this.cycleWeapon(1);
        }
        return;
      }

      const digitMatch = /^(?:Digit|Numpad)([0-9])$/.exec(code);
      if (digitMatch) {
        if (this.state !== 'running') return;
        event.preventDefault();
        const digit = Number(digitMatch[1]);
        this.selectWeapon(WEAPON_ORDER[digit === 0 ? 9 : digit - 1]);
        return;
      }

      if (code === 'Enter' || event.key === 'Enter') {
        if (isInteractiveTarget(event.target)) return;
        if (this.state === 'over') {
          event.preventDefault();
          this.restart();
        } else if (this.state === 'idle') {
          event.preventDefault();
          this.startRun();
        } else if (this.state === 'paused') {
          event.preventDefault();
          this.resume();
        }
      }
    }

    handleKeyUp(event) {
      const code = event.code || event.key;
      if (code === 'ArrowDown' || code === 'KeyS') {
        this.setDuck(false);
      }
    }

    setDuck(held) {
      if (this.state !== 'running') {
        if (!held) this.dino.duckHeld = false;
        return;
      }
      this.dino.duckHeld = Boolean(held);
    }

    jump() {
      if (this.state !== 'running') return;
      if (this.truckActive) return;
      if (!this.dino.airborne) {
        this.performJump();
      } else if (this.dino.airJumps > 0) {
        this.performAirJump();
      } else {
        this.dino.jumpBuffer = JUMP_BUFFER_SECONDS;
      }
    }

    performJump() {
      this.dino.airborne = true;
      this.dino.vy = JUMP_VELOCITY * (this.jumpBoostTimer > 0 ? 1.28 : 1) * (this.debuffs.lowJump > 0 ? 0.68 : 1);
      this.dino.airJumps = 1;
      this.dino.onRoof = false;
      this.dino.platformObstacle = null;
      this.dino.duckHeld = false;
      this.dino.ducking = false;
      this.playSound('jump');
    }

    performAirJump() {
      this.dino.airborne = true;
      this.dino.vy = JUMP_VELOCITY * 0.9 * (this.jumpBoostTimer > 0 ? 1.28 : 1) * (this.debuffs.lowJump > 0 ? 0.68 : 1);
      this.dino.airJumps = Math.max(0, this.dino.airJumps - 1);
      this.dino.jumpBuffer = 0;
      this.dino.onRoof = false;
      this.dino.platformObstacle = null;
      this.dino.duckHeld = false;
      this.dino.ducking = false;
      this.spawnBurst(
        this.dinoX + 28,
        this.getDinoGroundY() - DINO_H - this.dino.rise + 20,
        ['#8fe2b4', '#f4f2ec', '#7cc9ff'],
        8,
        150,
      );
      this.shake = Math.max(this.shake, 0.045);
      this.playSound('doubleJump');
    }

    // ── 状态、生命、拾取与武器 ─────────────────────────────────────────────

    syncManaStars() {
      if (!this.ui.manaStars) return;
      const stars = 5;
      if (this.ui.manaStars.querySelectorAll('.mana-star').length !== stars) {
        const star =
          '<span class="mana-star"><svg viewBox="0 0 14 14" shape-rendering="crispEdges" aria-hidden="true"><g fill="currentColor">' +
          '<rect x="6" y="0" width="2" height="4"/><rect x="4" y="3" width="6" height="2"/>' +
          '<rect x="2" y="5" width="10" height="2"/><rect x="0" y="6" width="14" height="2"/>' +
          '<rect x="3" y="8" width="8" height="2"/><rect x="2" y="10" width="4" height="3"/>' +
          '<rect x="8" y="10" width="4" height="3"/></g></svg></span>';
        this.ui.manaStars.innerHTML = star.repeat(stars);
      }
      const ratio = clamp(this.mana / Math.max(1, this.maxMana), 0, 1);
      const filled = ratio <= 0 ? 0 : Math.max(1, Math.ceil(ratio * stars));
      this.ui.manaStars.querySelectorAll('.mana-star').forEach((node, index) => {
        node.classList.toggle('is-lost', index >= filled);
      });
      this.ui.manaStars.setAttribute('aria-label', `魔法值 ${Math.ceil(this.mana)}/${this.maxMana}`);
    }

    updateMana(dt) {
      if (this.manaRegenDelay > 0) {
        this.manaRegenDelay = Math.max(0, this.manaRegenDelay - dt);
      } else if (this.mana < this.maxMana) {
        this.mana = Math.min(this.maxMana, this.mana + MANA_REGEN_PER_SECOND * dt);
      }
      const bucket = Math.ceil(this.mana * 2);
      if (bucket !== this._manaBucket) {
        this._manaBucket = bucket;
        this.syncManaStars();
      }
    }

    syncStatusHud() {
      this.syncManaStars();
      if (this.ui.hearts) {
        const heartCount = Math.max(1, Math.min(MAX_HEARTS_CAP, this.maxHp));
        if (this.ui.hearts.querySelectorAll('.heart').length !== heartCount) {
          this.ui.hearts.innerHTML = HEART_SVG.repeat(heartCount);
        }
        const hearts = this.ui.hearts.querySelectorAll('.heart');
        hearts.forEach((heart, index) => {
          heart.classList.toggle('is-lost', index >= this.hp);
        });
        this.ui.hearts.classList.toggle('is-many', heartCount > 6);
        this.ui.hearts.setAttribute('aria-label', `生命值 ${this.hp}/${this.maxHp}`);
      }
      if (this.ui.inventory) {
        const counts = {
          sword: '∞',
          gun: String(this.gunAmmo),
          knife: String(this.knifeAmmo),
          laser: String(this.laserAmmo),
          shotgun: String(this.shotgunAmmo),
          rocket: String(this.rocketAmmo),
          whip: String(this.whipAmmo),
          arcane: String(this.magicStacks.arcane || 0),
          frost: String(this.magicStacks.frost || 0),
          storm: String(this.magicStacks.storm || 0),
          boomerang: this.boomerangOwned ? '∞' : '0',
          teleport: this.teleportOwned ? '∞' : '0',
        };
        const labels = {
          sword: '宝剑',
          gun: '手枪',
          knife: '飞刀',
          laser: '激光枪',
          shotgun: '霰弹枪',
          rocket: '火箭筒',
          whip: '皮鞭',
          arcane: '奥术飞弹',
          frost: '霜冻新星',
          storm: '雷暴法球',
          boomerang: '回旋镖',
          teleport: '传送魔杖',
        };
        for (const slot of this.ui.inventory.querySelectorAll('.item-slot')) {
          const id = slot.dataset.weapon;
          if (!id) continue;
          slot.hidden = !this.hasWeaponAmmo(id);
          const selected = id === this.weapon;
          slot.classList.toggle('is-selected', selected);
          slot.setAttribute('aria-pressed', String(selected));
          slot.setAttribute('aria-label', `${labels[id] || id}，剩余 ${counts[id] ?? 0}`);
          const count = slot.querySelector('.item-count');
          if (count) count.textContent = counts[id] ?? '0';
        }
      }
      this.syncBuffHud();
      this.healthDirty = false;
    }

    syncBuffHud() {
      if (!this.ui.buffDock) return;
      const entries = [];
      entries.push({ id: 'coins', text: `金币 ${this.coins}` });
      if (this.activeSkill && SKILL_DEFS[this.activeSkill]) {
        entries.push({
          id: 'skill',
          time: this.skillCooldown,
          text:
            this.skillCooldown > 0
              ? `技能 ${SKILL_DEFS[this.activeSkill].short} · 冷却 ${this.skillCooldown.toFixed(1)}s`
              : `技能 ${SKILL_DEFS[this.activeSkill].short} · 可释放`,
        });
      }
      if (this.carKeys > 0) entries.push({ id: 'keys', text: `钥匙 ×${this.carKeys} · C` });
      if (this.truckActive) {
        entries.push({
          id: 'truck',
          text: `卡车 ${Math.ceil(this.truckHp)}/${TRUCK_MAX_HP} · ${Math.ceil(this.truckTimer)}s`,
        });
      }
      for (const summoner of this.summoners || []) {
        const role = summoner.role || SUMMON_ROLES[summoner.type] || 'attack';
        entries.push({
          id: 'summon',
          text: `召唤 ${summoner.type} · ${SUMMON_ROLE_LABELS[role]} · ${this.summoners.length}/2`,
        });
      }
      for (const [type, count] of Object.entries(this.summonItems || {})) {
        if (count > 0) entries.push({ id: 'summon', text: `召唤道具 ${type}×${count} · V` });
      }
      if (this.summonBuffTimer > 0) entries.push({ id: 'power', time: this.summonBuffTimer, text: `召唤增伤 ${this.summonBuffTimer.toFixed(1)}s` });
      if (this.scoreSurgeTimer > 0) entries.push({ id: 'scoreSurge', time: this.scoreSurgeTimer, text: `积分加速 ×${this.scoreSurgeStacks} · ${this.scoreSurgeTimer.toFixed(1)}s` });
      if (this.hasteTimer > 0) entries.push({ id: 'haste', time: this.hasteTimer });
      if (this.slowTimer > 0) entries.push({ id: 'slow', time: this.slowTimer });
      if (this.shieldTimer > 0) entries.push({ id: 'shield', time: this.shieldTimer });
      if (this.magnetTimer > 0) entries.push({ id: 'magnet', time: this.magnetTimer });
      if (this.powerTimer > 0) entries.push({ id: 'power', time: this.powerTimer });
      if (this.jumpBoostTimer > 0) entries.push({ id: 'highJump', time: this.jumpBoostTimer });
      if (this.whipAmmo > 0) {
        entries.push({ id: 'whip', text: `皮鞭 ${this.whipAmmo} · ${this.whipCooldown > 0 ? `${this.whipCooldown.toFixed(1)}s` : '就绪'}` });
      }
      if (this.boomerang) {
        entries.push({ id: 'boomerang', text: `回旋镖 ${Math.max(0, this.boomerang.totalTime - this.boomerang.age).toFixed(1)}s` });
      }
      if (this.teleportCooldown > 0) entries.push({ id: 'teleport', time: this.teleportCooldown });
      for (const id of Object.keys(MAGIC_WEAPONS)) {
        const stacks = this.magicStacks[id] || 0;
        if (stacks <= 0) continue;
        const cd = this.magicCooldowns[id] || 0;
        entries.push({ id: 'magic', text: `${MAGIC_WEAPONS[id].short} ×${stacks} · ${cd > 0 ? `${cd.toFixed(1)}s` : '就绪'}` });
      }
      for (const [id, time] of Object.entries(this.debuffs)) {
        if (time > 0) entries.push({ id, time });
      }
      const signature = entries
        .map((entry) => `${entry.id}:${Math.ceil((entry.time || 0) * 10)}:${entry.text || ''}`)
        .join('|');
      if (signature === this._buffSignature) return;
      this._buffSignature = signature;
      this.ui.buffDock.replaceChildren();
      for (const entry of entries) {
        const meta = BUFF_META[entry.id] || { label: entry.id, debuff: true };
        const chip = document.createElement('div');
        chip.className = `buff-chip buff-chip--${entry.id}${meta.debuff ? ' is-debuff' : ''}`;
        chip.dataset.buff = entry.id;
        chip.setAttribute('aria-label', entry.text ? `${meta.label}，${entry.text}` : `${meta.label}，剩余 ${entry.time.toFixed(1)} 秒`);
        const icon = document.createElement('span');
        icon.className = 'buff-icon';
        icon.innerHTML = BUFF_SVGS[entry.id] || '';
        const text = document.createElement('span');
        text.className = 'buff-label';
        text.textContent = entry.text || `${meta.label} ${entry.time.toFixed(1)}s`;
        chip.append(icon, text);
        this.ui.buffDock.append(chip);
      }
    }

    applyDebuff(id, seconds) {
      this.debuffs[id] = Math.max(this.debuffs[id] || 0, seconds);
      this._buffSignature = '';
      this.playSound('debuff');
      this.syncBuffHud();
    }

    removeRandomDebuff() {
      const active = Object.keys(this.debuffs).filter((id) => this.debuffs[id] > 0);
      if (!active.length) return null;
      const id = active[Math.floor(Math.random() * active.length)];
      delete this.debuffs[id];
      this._buffSignature = '';
      this.syncBuffHud();
      return id;
    }

    getMonsterDamageMultiplier() {
      return this.debuffs.weak > 0 ? 0.52 : 1;
    }

    getDamageMultiplier() {
      const characterDamage = CHARACTERS[this.characterId]?.damage || 1;
      return this.getMonsterDamageMultiplier() * characterDamage * (this.powerTimer > 0 ? 2 : 1) * (this.summonBuffTimer > 0 ? 1.35 : 1);
    }

    isCharacterUnlocked(id) {
      const def = CHARACTERS[id];
      if (!def) return false;
      return Object.entries(def.require || {}).every(([boss, count]) => (this.bossBoard[boss] || 0) >= count);
    }

    getCharacterMeta() {
      return Object.entries(CHARACTERS).map(([id, def]) => ({
        id, name: def.name, desc: def.desc, require: def.require, unlocked: this.isCharacterUnlocked(id), selected: this.characterId === id,
      }));
    }

    setCharacter(id) {
      if (!this.isCharacterUnlocked(id)) return false;
      const previous = CHARACTERS[this.characterId]?.hearts || 0;
      this.characterId = id;
      try { window.localStorage.setItem('gatehumex_character_v1', id); } catch { /* 忽略 */ }
      const next = CHARACTERS[id].hearts || 0;
      if (this.state === 'running' || this.state === 'paused') {
        this.maxHp += next - previous;
        this.hp = Math.min(this.maxHp, this.hp + Math.max(0, next - previous));
        this.syncStatusHud();
      }
      return true;
    }

    castSkill() {
      if (this.state !== 'running' || !this.activeSkill || this.skillCooldown > 0) return false;
      const id = this.activeSkill;
      const x = this.dinoX + 30;
      const y = this.getDinoGroundY() - this.dino.rise - 24;
      if (id === 'heal') {
        this.hp = Math.min(this.maxHp, this.hp + 2);
        this.spawnBurst(x, y, ['#79d68f', '#8fffe0', '#f4f2ec'], 18, 190);
        this.playSound('skillHeal');
        this.syncStatusHud();
      } else if (id === 'power') {
        this.powerTimer = 8;
        this.spawnBurst(x, y, ['#ffb347', '#ff5a6e', '#fff3c4'], 20, 210);
        this.playSound('skillPower');
      } else if (id === 'magnet') {
        this.magnetTimer = Math.max(this.magnetTimer, 8);
        this.spawnBurst(x, y, ['#ff8fa4', '#8fffe0', '#f4f2ec'], 20, 210);
        this.playSound('skillMagnet');
      } else if (id === 'jump') {
        this.jumpBoostTimer = Math.max(this.jumpBoostTimer, 10);
        this.achievementStats.highJumpUses = (this.achievementStats.highJumpUses || 0) + 1;
        this.saveAchievementStats();
        this.spawnBurst(x, y, ['#79d68f', '#8fe2b4', '#fff3c4'], 20, 220);
        this.playSound('skillPower');
      } else if (id === 'purge') {
        this.purgeHazards();
      } else {
        return false;
      }
      this.skillUseCount += 1;
      this.achievementStats.maxSkillChain = Math.max(this.achievementStats.maxSkillChain || 0, this.skillUseCount);
      this.saveAchievementStats();
      const timing = SKILL_COOLDOWNS[id] || { base: 4, step: 1.2 };
      this.skillCooldown = Math.min(60, timing.base + Math.max(0, this.skillUseCount - 1) * timing.step);
      this.skillCooldownTotal = this.skillCooldown;
      this._buffSignature = '';
      this.syncBuffHud();
      return true;
    }

    purgeHazards() {
      const radius = 420;
      const cx = this.dinoX + 30;
      const cy = this.getDinoGroundY() - this.dino.rise - 22;
      const nearBox = (box) => {
        const nx = clamp(cx, box.x, box.x + box.w);
        const ny = clamp(cy, box.y, box.y + box.h);
        return Math.hypot(nx - cx, ny - cy) <= radius;
      };
      // 障碍物无敌：清除技能不再破坏任何障碍物。
      for (const hand of this.groundHazards) {
        const handX = hand.x + hand.w / 2;
        if (Math.abs(handX - cx) <= radius) {
          hand.dead = true;
          this.spawnBurst(handX, this.getGroundYAt(handX) - 20, ['#86a17c', '#8fffe0', '#f4f2ec'], 9, 180);
        }
      }
      this.groundHazards = this.groundHazards.filter((hand) => !hand.dead);
      for (const zombie of this.zombies) {
        const zombieX = zombie.x + zombie.w / 2;
        if (zombie.dead || Math.abs(zombieX - cx) > radius) continue;
        zombie.dead = true;
        this.rewardZombieKill(zombie);
        this.spawnBurst(zombieX, this.getGroundYAt(zombieX) - zombie.h / 2, ['#7c9a74', '#8fffe0', '#f4f2ec'], 12, 200);
      }
      this.zombies = this.zombies.filter((zombie) => !zombie.dead && zombie.hp > 0);
      for (const moth of this.moths) {
        if (moth.dead || Math.abs(moth.x - cx) > radius) continue;
        moth.dead = true;
        this.rewardMothKill(moth);
        this.spawnBurst(moth.x, moth.y, ['#ff5d7a', '#8fffe0', '#f4f2ec'], 10, 180);
      }
      this.moths = this.moths.filter((moth) => !moth.dead);
      for (const imp of this.imps) {
        if (imp.dead || Math.abs(imp.x - cx) > radius) continue;
        imp.dead = true;
        this.rewardImpKill(imp);
        this.spawnBurst(imp.x, imp.y, ['#ffb347', '#8fffe0', '#f4f2ec'], 10, 180);
      }
      this.imps = this.imps.filter((imp) => !imp.dead);
      for (const armored of this.armoreds) {
        const ax = armored.x + armored.w / 2;
        if (armored.dead || Math.abs(ax - cx) > radius) continue;
        armored.dead = true;
        this.rewardZombieKill(armored);
        this.spawnBurst(ax, this.getGroundYAt(ax) - armored.h / 2, ['#8fd6ff', '#8fffe0', '#f4f2ec'], 14, 210);
      }
      this.armoreds = this.armoreds.filter((armored) => !armored.dead && armored.hp > 0);
      this.spawnBurst(cx, cy, ['#8fffe0', '#7cc9ff', '#f4f2ec', '#ffd35c'], 34, 330);
      this.shake = Math.max(this.shake, 0.12);
      this.playSound('skillPurge');
    }

    activateTruck() {
      if (this.state !== 'running' || this.truckActive || this.carKeys <= 0) return false;
      this.carKeys -= 1;
      this.truckActive = true;
      this.truckHp = TRUCK_MAX_HP;
      this.truckTimer = TRUCK_DURATION;
      this.dino.airborne = false;
      this.dino.onRoof = false;
      this.dino.platformObstacle = null;
      this.dino.rise = 0;
      this.dino.vy = 0;
      this.dino.duckHeld = false;
      this.dino.ducking = false;
      this.slash = null;
      this._buffSignature = '';
      this.playSound('truckStart');
      this.syncBuffHud();
      return true;
    }

    damageTruck(amount) {
      if (!this.truckActive) return false;
      this.truckHp = Math.max(0, this.truckHp - amount);
      this.damageFlash = 1;
      this.shake = Math.max(this.shake, 0.24);
      this.playSound('truckHit');
      this._buffSignature = '';
      this.syncBuffHud();
      if (this.truckHp <= 0) this.endTruck(true);
      return true;
    }

    endTruck(exploded = false) {
      if (!this.truckActive) return;
      this.truckActive = false;
      this.truckTimer = 0;
      this.truckHp = 0;
      this.invulnerable = Math.max(this.invulnerable, 1.2);
      this.spawnBurst(
        this.dinoX + 30,
        this.getDinoGroundY() - this.dino.rise - 26,
        exploded ? ['#ffd35c', '#ff8a5c', '#f4f2ec', '#3a4540'] : ['#8fffe0', '#f4f2ec', '#5f7380'],
        exploded ? 28 : 12,
        exploded ? 290 : 170,
      );
      this.shake = Math.max(this.shake, exploded ? 0.28 : 0.08);
      this.playSound(exploded ? 'truckExplode' : 'truckStop');
      this._buffSignature = '';
      this.syncBuffHud();
    }

    playSound(name) {
      try {
        window.DinoAudio?.play(name);
      } catch {
        // 音频不可用时不影响游戏逻辑。
      }
    }

    getWorldSpeedMultiplier() {
      let multiplier = this.slowTimer > 0 ? 0.58 : this.hasteTimer > 0 ? 1.3 : 1;
      if (this.debuffs && this.debuffs.overSpeed > 0) multiplier *= 1.42;
      return multiplier;
    }

    selectWeapon(kind) {
      if (!WEAPON_ORDER.includes(kind) || !this.hasWeaponAmmo(kind)) return false;
      this.weapon = kind;
      this.markSeen('weapons', kind);
      this.syncStatusHud();
      return true;
    }

    cycleWeapon(step = 1) {
      const index = WEAPON_ORDER.indexOf(this.weapon);
      for (let offset = 1; offset <= WEAPON_ORDER.length; offset += 1) {
        const nextIndex = (index + step * offset + WEAPON_ORDER.length * WEAPON_ORDER.length) % WEAPON_ORDER.length;
        const next = WEAPON_ORDER[nextIndex];
        if (this.hasWeaponAmmo(next)) return this.selectWeapon(next);
      }
      return false;
    }

    hasWeaponAmmo(kind) {
      if (kind === 'sword') return true;
      if (kind === 'gun') return this.gunAmmo > 0;
      if (kind === 'knife') return this.knifeAmmo > 0;
      if (kind === 'laser') return this.laserAmmo > 0;
      if (kind === 'shotgun') return this.shotgunAmmo > 0;
      if (kind === 'rocket') return this.rocketAmmo > 0;
      if (kind === 'whip') return this.whipAmmo > 0;
      if (MAGIC_WEAPONS[kind]) return (this.magicStacks[kind] || 0) > 0;
      if (kind === 'boomerang') return this.boomerangOwned;
      if (kind === 'teleport') return this.teleportOwned;
      return false;
    }

    ensureUsableWeapon() {
      if (this.hasWeaponAmmo(this.weapon)) return;
      this.weapon = 'sword';
      this.cycleWeapon(1);
    }

    getGravityMultiplier() {
      return this.event &&
        this.event.type === 'lowGravity' &&
        !this.event.leaving
        ? 0.5
        : 1;
    }

    getGroundYAt(x) {
      if (this.event && this.event.type === 'house') return this.groundY;
      let elevation = terrainElevationAtWorld(this.distance + x);
      if (this.event && this.event.type === 'earthquake' && !this.event.leaving && !(this.event.warning > 0)) {
        const wx = this.distance + x;
        elevation += Math.sin(wx * 0.019 + this.logicalClock * 2.1) * 9 + Math.sin(wx * 0.0075 - this.logicalClock * 1.3) * 5;
      }
      return clamp(this.groundY - elevation, 56, this.view.height - 16);
    }

    getDinoGroundY() {
      return this.getGroundYAt(this.dinoX + 30);
    }

    getTerrainInfo() {
      return { period: TERRAIN_PERIOD, features: { ...TERRAIN_FEATURE_OFFSETS } };
    }

    spawnBurst(x, y, colors, count = 10, force = 180) {
      for (let i = 0; i < count; i += 1) {
        const life = randomBetween(0.28, 0.7);
        const angle = Math.random() * Math.PI * 2;
        const speed = randomBetween(force * 0.25, force);
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - force * 0.25,
          gravity: 520,
          size: randomBetween(2.2, 4.6),
          color: colors[i % colors.length],
          life,
          maxLife: life,
        });
      }
    }

    damagePlayer(amount = 1, source = 'obstacle', cause = null) {
      if (this.state !== 'running') return false;
      if (this.invincibleMode) return false;
      if (this.truckActive) {
        this.damageTruck(TRUCK_HAZARD_DAMAGE);
        return true;
      }
      if (this.invulnerable > 0) return false;
      if (source !== 'obstacle' && this.shieldTimer > 0) {
        this.spawnBurst(
          this.dinoX + 30,
          this.getDinoGroundY() - DINO_H - this.dino.rise + 22,
          ['#8fffe0', '#7cc9ff', '#ffffff'],
          12,
          150,
        );
        this.shake = Math.max(this.shake, 0.06);
        this.playSound('shieldBlock');
        return false;
      }
      this.lastDamageCause = cause || (source === 'obstacle' ? 'obstacle' : 'hazard');
      this.hp = Math.max(0, this.hp - amount);
      this.invulnerable = INVULNERABLE_SECONDS;
      this.shake = Math.max(this.shake, 0.28);
      this.damageFlash = 1;
      this.playerHitFlash = 0.22;
      const obstacleHit = source === 'obstacle' || cause === 'obstacle';
      const hitColors = obstacleHit
        ? ['#ffd35c', '#ff8a5c', '#f4f2ec', '#ff5a6e', '#b8c8dc']
        : ['#ff2c4e', '#d21232', '#8c0c21', '#ff8a97', '#f4f2ec'];
      // 被怪攻击喷血、撞上障碍溅出碎片：更多更大的像素粒子 + 一层二次飞溅。
      this.spawnBurst(
        this.dinoX + 28,
        this.getDinoGroundY() - DINO_H - this.dino.rise + 24,
        hitColors,
        obstacleHit ? 20 : 24,
        obstacleHit ? 250 : 310,
      );
      this.spawnBurst(this.dinoX + 20 + randomBetween(-8, 12), this.getDinoGroundY() - 34 - this.dino.rise, hitColors.slice(0, 3), 9, 170);
      this.playSound('hurt');
      this.syncStatusHud();
      if (this.hp <= 0) {
        this.gameOver();
        return true;
      }
      return true;
    }

    killPlayer() {
      if (this.state !== 'running') return;
      if (this.invincibleMode) return;
      this.hp = 0;
      this.invulnerable = 0;
      this.shake = Math.max(this.shake, 0.32);
      this.damageFlash = 1;
      this.spawnBurst(this.dinoX + 28, this.getDinoGroundY() - 24, ['#79d68f', '#f4f2ec', '#8c1d2b'], 14, 210);
      this.syncStatusHud();
      this.gameOver();
    }

    applyPickup(pickup) {
      if (pickup.type === 'heal') {
        this.hp = Math.min(this.maxHp, this.hp + 1);
        this.spawnBurst(pickup.x, pickup.y, ['#ff5a6e', '#ffd0d6', '#f4f2ec'], 10, 140);
      } else if (pickup.type === 'goldHeart') {
        if (this.maxHp >= MAX_HEARTS_CAP) {
          // 生命上限已到顶峰：金心不再浪费，直接转为回复一颗心。
          this.hp = Math.min(this.maxHp, this.hp + 1);
          this.ui.announcer.textContent = this.hp >= this.maxHp ? '生命上限已满 · 当前生命已满' : '生命上限已满 · 金心转为回复 1 心';
        } else {
          this.maxHp = Math.min(MAX_HEARTS_CAP, this.maxHp + 1);
          this.hp = Math.min(this.maxHp, this.hp + 1);
        }
        this.spawnBurst(pickup.x, pickup.y, ['#ffd35c', '#f5b942', '#fff3c4'], 14, 170);
      } else if (pickup.type === 'holyCross') {
        this.maxHp = Math.min(MAX_HEARTS_CAP, 10);
        this.hp = this.maxHp;
        this.spawnBurst(pickup.x, pickup.y, ['#fffdf4', '#ffe38a', '#ffffff'], 24, 230);
        this.shake = Math.max(this.shake, 0.08);
      } else if (pickup.type === 'knife') {
        this.knifeAmmo += randomInt(AMMO_RANGES.knife[0], AMMO_RANGES.knife[1]);
        this.spawnBurst(pickup.x, pickup.y, ['#d8e4ee', '#f4f2ec', '#f5b942'], 10, 150);
      } else if (pickup.type === 'gun') {
        this.gunAmmo += randomInt(AMMO_RANGES.gun[0], AMMO_RANGES.gun[1]);
        this.spawnBurst(pickup.x, pickup.y, ['#f5b942', '#ff8a5c', '#f4f2ec'], 12, 160);
      } else if (pickup.type === 'laser') {
        this.laserAmmo += randomInt(AMMO_RANGES.laser[0], AMMO_RANGES.laser[1]);
        this.spawnBurst(pickup.x, pickup.y, ['#8fffe0', '#5ee7ff', '#f4f2ec'], 12, 165);
      } else if (pickup.type === 'shotgun') {
        this.shotgunAmmo += randomInt(AMMO_RANGES.shotgun[0], AMMO_RANGES.shotgun[1]);
        this.spawnBurst(pickup.x, pickup.y, ['#ff8a5c', '#ffd35c', '#f4f2ec'], 12, 160);
      } else if (pickup.type === 'rocket') {
        this.rocketAmmo += randomInt(AMMO_RANGES.rocket[0], AMMO_RANGES.rocket[1]);
        this.spawnBurst(pickup.x, pickup.y, ['#ffb347', '#ff5a3c', '#4a5562'], 14, 180);
      } else if (pickup.type === 'whip') {
        this.whipAmmo += 10;
        this.spawnBurst(pickup.x, pickup.y, ['#c98a55', '#ffd35c', '#f4f2ec'], 14, 180);
        this.ui.announcer.textContent = 'WHIP +10 次挥击';
      } else if (MAGIC_WEAPONS[pickup.type]) {
        const def = MAGIC_WEAPONS[pickup.type];
        this.magicStacks[pickup.type] = (this.magicStacks[pickup.type] || 0) + 1;
        this.achievementStats.maxMagicStacks = Math.max(this.achievementStats.maxMagicStacks || 0, this.magicStacks[pickup.type]);
        this.saveAchievementStats();
        this.spawnBurst(pickup.x, pickup.y, [def.color, '#f4f2ec', '#fff3c4'], 16, 200);
        this.ui.announcer.textContent = `${def.name} ×${this.magicStacks[pickup.type]} — 伤害翻倍累计`;
      } else if (pickup.type === 'highJump') {
        this.jumpBoostTimer = Math.max(this.jumpBoostTimer, 8);
        this.achievementStats.highJumpUses = (this.achievementStats.highJumpUses || 0) + 1;
        this.saveAchievementStats();
        this.spawnBurst(pickup.x, pickup.y, ['#79d68f', '#8fe2b4', '#fff3c4'], 14, 180);
      } else if (pickup.type === 'boomerang') {
        this.boomerangOwned = true;
        this.spawnBurst(pickup.x, pickup.y, ['#ffd35c', '#8fffe0', '#f4f2ec'], 16, 190);
        this.ui.announcer.textContent = 'BOOMERANG ACQUIRED — 无限使用 / 等它飞回来';
      } else if (pickup.type === 'teleport') {
        this.teleportOwned = true;
        this.spawnBurst(pickup.x, pickup.y, ['#8fd6ff', '#d9b8ff', '#ffffff'], 18, 210);
        this.ui.announcer.textContent = 'TELEPORT WAND ACQUIRED — 点击屏幕锚点传送';
      } else if (pickup.type === 'slowPill') {
        this.slowTimer = 6;
        this.hasteTimer = 0;
        this.spawnBurst(pickup.x, pickup.y, ['#7cc9ff', '#8fffe0', '#f4f2ec'], 12, 150);
      } else if (pickup.type === 'hastePill') {
        this.hasteTimer = 6;
        this.slowTimer = 0;
        this.spawnBurst(pickup.x, pickup.y, ['#ffb347', '#ffe38a', '#ff8a5c'], 12, 165);
      } else if (pickup.type === 'magnet') {
        this.magnetTimer = 8;
        this.spawnBurst(pickup.x, pickup.y, ['#ff5a6e', '#8fffe0', '#f4f2ec'], 14, 170);
      } else if (pickup.type === 'shield') {
        this.shieldTimer = 8;
        this.spawnBurst(pickup.x, pickup.y, ['#8fffe0', '#7cc9ff', '#ffffff'], 16, 180);
      } else if (pickup.type === 'syringe') {
        this.removeRandomDebuff();
        this.spawnBurst(pickup.x, pickup.y, ['#e6fffb', '#8fffe0', '#f4f2ec'], 14, 170);
      } else if (pickup.type === 'scoreSurge') {
        this.scoreSurgeStacks = Math.min(45, (this.scoreSurgeStacks || 0) + 1);
        const addTime = 12 + this.scoreSurgeStacks * 0.6;
        this.scoreSurgeTimer = Math.min(300, (this.scoreSurgeTimer || 0) + addTime);
        this.spawnBurst(pickup.x, pickup.y, ['#ffffff', '#8fffe0', '#59c8ff', '#ffd35c'], 16, 190);
        this.ui.announcer.textContent = `SCORE SURGE ×${this.scoreSurgeStacks} · +${addTime.toFixed(1)}s`;
        this.playSound('pill');
      } else if (pickup.type === 'coin') {
        const value = pickup.value || randomInt(COIN_VALUE_MIN, COIN_VALUE_MAX);
        this.addCoins(value);
        this.spawnBurst(pickup.x, pickup.y, ['#ffd35c', '#f5b942', '#fff3c4'], 8, 140);
      } else if (pickup.type === 'manhole') {
        const bonus = randomInt(10000, 13000);
        this.scoreFloat = Math.min(MAX_SCORE, this.scoreFloat + bonus);
        this.score = Math.min(MAX_SCORE, Math.floor(this.scoreFloat));
        if (this.score > this.baselineHigh) this.newRecord = true;
        this.lastMilestone = Math.floor(this.score / 100);
        this.updateScoreDisplay();
        this.spawnBurst(pickup.x, pickup.y, ['#5f7380', '#141b22', '#8fffe0'], 20, 230);
        this.triggerSewerFade();
      } else if (pickup.type === 'carKey') {
        this.carKeys += 1;
        this.spawnBurst(pickup.x, pickup.y, ['#8fffe0', '#f5b942', '#f4f2ec'], 12, 165);
      }
      this.playSound(
        pickup.type === 'coin'
          ? 'coin'
          : pickup.type === 'manhole'
            ? 'manhole'
            : pickup.type === 'carKey'
              ? 'key'
              : pickup.type === 'heal' || pickup.type === 'goldHeart' || pickup.type === 'holyCross'
                ? 'heal'
                : pickup.type === 'slowPill' || pickup.type === 'hastePill'
                  ? 'pill'
                  : 'pickup',
      );
      this.markSeen('drops', pickup.type);
      if (WEAPON_ORDER.includes(pickup.type)) this.markSeen('weapons', pickup.type);
      this._buffSignature = '';
      this.syncBuffHud();
      this.syncStatusHud();
    }

    triggerSewerFade() {
      if (this.sewerBusy) return;
      const curtain = this.panel.querySelector('.sewer-fade');
      this.sewerBusy = true;
      if (curtain) curtain.classList.add('is-black');
      window.setTimeout(() => {
        this.relocateToNewPlace();
        if (curtain) curtain.classList.remove('is-black');
        window.setTimeout(() => {
          this.sewerBusy = false;
        }, 220);
      }, 190);
    }

    relocateToNewPlace() {
      this.distance += randomBetween(2200, 4200);
      this.obstacles = [];
      this.groundHazards = [];
      this.zombies = [];
      this.moths = [];
      this.imps = [];
      this.armoreds = [];
      this.coinDrops = [];
      this.itemDrops = [];
      this.manholes = [];
      this.pickups = [];
      this.particles = [];
      this.projectiles = [];
      this.slash = null;
      if (this.boss) {
        this.boss = null;
        this.bossHazards = [];
        this.bossCooldown = 1.4;
      }
      this.event = null;
      this.eventCooldown = 0.9;
      this.lastEventType = '';
      this.nextSpawnAt = this.distance + 360;
      this.pickupTimer = randomBetween(2.2, 3.6);
      this.coinTimer = randomBetween(0.8, 1.4);
      this.flash = 0;
      this.damageFlash = 0;
      this.ui.announcer.textContent = '穿过下水道，来到新的地方。';
      this.updateScoreDisplay();
      this.syncBuffHud();
    }

    getWindStrength() {
      if (!this.event) return 0;
      const type = this.event.type;
      const base = type === 'gale' ? 1 : type === 'tornado' ? 0.85 : type === 'sandstorm' ? 0.7 : 0;
      if (!base) return 0;
      const enter = clamp((this.event.elapsed || 0) / Math.max(0.05, (this.event.enterMs || 600) / 1000), 0, 1);
      const leave = this.event.leaving ? 1 - clamp(this.event.exit || 0, 0, 1) : 1;
      return (this.event.leaving ? leave : enter) * base;
    }

    triggerHitFeedback() {
      this.hitPulse = Math.max(this.hitPulse || 0, 0.14);
      this.shake = Math.max(this.shake || 0, 0.035);
    }

    chipBossFromHazard(hazard) {
      if (!this.boss || this.boss.enter < 1 || hazard._bossChip) return;
      hazard._bossChip = true;
      const pos = this.getBossPosition(this.boss);
      // 打掉 Boss 弹幕只反馈极少量伤害（0.6），鼓励清弹但不替代直接输出。
      this.damageBoss(0.6, pos.x, pos.y);
      this.spawnBurst(hazard.x, hazard.y, ['#ffd35c', '#ff9aa5', '#f4f2ec'], 5, 110);
    }

    resolveEnemyHitFeedback() {
      const boss = this.boss;
      if (boss) {
        if (boss._feedbackHp !== undefined && boss.hp < boss._feedbackHp) {
          boss.hitFlash = 0.16;
          this.triggerHitFeedback();
          const pos = this.getBossPosition(boss);
          this.spawnBurst(pos.x, pos.y, ['#ff2847', '#b0122c', '#ff8a97'], 12, 210);
        }
        boss._feedbackHp = boss.hp;
        if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - 0.016);
      }
      const groups = [this.zombies, this.imps, this.armoreds, this.moths];
      for (const group of groups) {
        if (!group) continue;
        for (const enemy of group) {
          if (!enemy) continue;
          if (enemy.dead) {
            enemy._feedbackHp = enemy.hp;
            continue;
          }
          if (enemy._feedbackHp !== undefined && enemy.hp < enemy._feedbackHp) {
            enemy.hitFlash = 0.16;
            this.triggerHitFeedback();
            const cx = enemy.x + (enemy.w ? enemy.w / 2 : 0);
            const cy = enemy.y !== undefined ? enemy.y : this.getGroundYAt(cx) - (enemy.h || 30) / 2 - (enemy.windRise || 0);
            this.spawnBurst(cx, cy, ['#ff2847', '#b0122c', '#7c0a1d', '#ff8a97'], 10, 190);
          }
          enemy._feedbackHp = enemy.hp;
          if (enemy.hitFlash > 0) enemy.hitFlash -= 0.016;
        }
      }
    }

    updateBossMinions(dt) {
      if (!this.boss || this.boss.enter < 1) return;
      const boss = this.boss;
      if (boss.type === 'demonSummoner') {
        boss.servantTimer = (boss.servantTimer === undefined ? 2.2 : boss.servantTimer) - dt;
        if (boss.servantTimer <= 0 && (this.bossMinions || []).length < 3) {
          boss.servantTimer = 6.2;
          const pos = this.getBossPosition(boss);
          const hp = 28 + (boss.level || 1) * 10;
          this.bossMinions.push({
            type: 'impServant',
            x: pos.x - 70,
            y: pos.y + 40,
            hp,
            maxHp: hp,
            angle: Math.random() * Math.PI * 2,
            radius: randomBetween(48, 84),
            speed: randomBetween(1.1, 1.8) * (Math.random() < 0.5 ? 1 : -1),
            phase: Math.random() * Math.PI * 2,
            age: 0,
            dead: false,
            hitFlash: 0,
            attackTimer: 1.8,
          });
          this.ui.announcer.textContent = `${boss.name} 召唤了拥有独立血量的恶魔仆从！`;
          this.spawnBurst(pos.x - 70, pos.y + 40, ['#b78cff', '#ff5d6c', '#f4f2ec'], 14, 190);
        }
      }
      const summoners = ['skull', 'blackSabbath', 'megalophobia', 'mothQueen'];
      if (summoners.includes(boss.type)) {
        boss.summonTimer = (boss.summonTimer === undefined ? 6.5 : boss.summonTimer) - dt;
        if (boss.summonTimer <= 0 && this.moths.length < 8) {
          boss.summonTimer = randomBetween(7.5, 11);
          const count = boss.type === 'mothQueen' ? 2 : 1;
          this.spawnMothSwarm(count);
          this.ui.announcer.textContent = `${boss.name} 召唤了缠绕飞蛾！`;
        }
      }
      if (this.bossMinions && this.bossMinions.length) {
        const pos = this.getBossPosition(boss);
        for (const minion of this.bossMinions) {
          if (!minion || minion.dead) continue;
          minion.age += dt;
          minion.angle += minion.speed * dt;
          minion.x = pos.x + Math.cos(minion.angle) * minion.radius - 40;
          minion.y = pos.y + Math.sin(minion.angle) * minion.radius * 0.55 + 24;
          if (minion.hitFlash > 0) minion.hitFlash = Math.max(0, minion.hitFlash - dt);
          minion.attackTimer -= dt;
          if (minion.attackTimer <= 0) {
            minion.attackTimer = randomBetween(2.3, 3.2);
            const target = { x: this.dinoX + 28, y: this.getDinoGroundY() - 46 - this.dino.rise };
            const len = Math.hypot(target.x - minion.x, target.y - minion.y) || 1;
            this.addBossHazard('plasma', {
              x: minion.x, y: minion.y,
              vx: ((target.x - minion.x) / len) * 260, vy: ((target.y - minion.y) / len) * 260,
              gravity: 40, life: 4.5, damage: 1, w: 18, h: 18, color: '#b78cff',
            });
          }
        }
        this.bossMinions = this.bossMinions.filter((minion) => !minion.dead && minion.hp > 0);
      }
    }

    cleanupOffscreenStuff(dt) {
      const width = this.view.width;
      const height = this.view.height;
      const prune = (list, low, high, grace, yLimit = height + 320) => {
        if (!list || !list.length) return list;
        for (const item of list) {
          if (!item) continue;
          const off = item.x < low || item.x > high || (item.y !== undefined && item.y > yLimit);
          if (off) {
            item._offscreen = (item._offscreen || 0) + dt;
            if (item._offscreen >= grace) item.dead = true;
          } else {
            item._offscreen = 0;
          }
        }
        return list.filter((item) => item && !item.dead);
      };
      // 离开玩家相机一段时间后自动回收，避免无限积累占内存；足够长的宽限期避免 Boss/小怪刚刷在右侧就被删。
      this.zombies = prune(this.zombies, -140, width + 260, 3.5);
      this.imps = prune(this.imps, -140, width + 340, 3.5);
      this.armoreds = prune(this.armoreds, -140, width + 260, 3.5);
      this.moths = prune(this.moths, -160, width + 380, 4.5);
      this.projectiles = prune(this.projectiles, -150, width + 220, 1.0);
      this.pickups = prune(this.pickups, -100, width + 760, 2.5);
      this.coinDrops = prune(this.coinDrops, -120, width + 420, 2.0);
      this.itemDrops = prune(this.itemDrops, -120, width + 420, 2.0);
    }

    damageBossMinion(minion, amount, x = null, y = null) {
      if (!minion || minion.dead) return false;
      minion.hp -= amount;
      minion.hitFlash = 0.16;
      this.triggerHitFeedback();
      this.spawnBurst(x ?? minion.x, y ?? minion.y, ['#b78cff', '#ff5d6c', '#f4f2ec'], 8, 180);
      if (minion.hp <= 0) {
        minion.dead = true;
        this.spawnBurst(minion.x, minion.y, ['#b78cff', '#ffd35c', '#f4f2ec'], 16, 240);
        this.spawnCoinDrops(minion.x, minion.y, 2);
      }
      return true;
    }

    updateBossMinionsLegacy(dt) {
      if (!this.boss || this.boss.enter < 1) return;
      const summoners = ['skull', 'blackSabbath', 'megalophobia', 'mothQueen'];
      if (!summoners.includes(this.boss.type)) return;
      this.boss.summonTimer = (this.boss.summonTimer === undefined ? 6.5 : this.boss.summonTimer) - dt;
      if (this.boss.summonTimer > 0) return;
      this.boss.summonTimer = randomBetween(7.5, 11);
      if (this.moths.length >= 8) return;
      const count = this.boss.type === 'mothQueen' ? 2 : 1;
      this.spawnMothSwarm(count);
      this.ui.announcer.textContent = `${this.boss.name} 召唤了缠绕飞蛾！`;
    }

    damageBoss(amount, x = null, y = null) {
      if (!this.boss) return;
      if (this.boss.type === 'aegisWarden' && this.boss.aegisShield > 0) {
        const pos = this.getBossPosition(this.boss);
        this.spawnBurst(x ?? pos.x, y ?? pos.y, ['#8fd6ff', '#d9f4ff', '#5f8ca8'], 8, 160);
        this.playSound('shieldBlock');
        return;
      }
      if (this.boss.parts) {
        let bestId = 'head';
        let bestDistance = Infinity;
        const center = this.getBossPosition(this.boss);
        const offsets = { head: [0, -24], leftHand: [-88, 24], rightHand: [88, 24] };
        if (x !== null && y !== null) {
          for (const id of Object.keys(this.boss.parts)) {
            const [ox, oy] = offsets[id];
            const distance = Math.hypot(center.x + ox - x, center.y + oy - y);
            if (distance < bestDistance) {
              bestDistance = distance;
              bestId = id;
            }
          }
        }
        const part = this.boss.parts[bestId];
        part.hp = Math.max(0, part.hp - amount);
        this.boss.hp = Object.values(this.boss.parts).reduce((sum, item) => sum + Math.max(0, item.hp), 0);
      } else {
        this.boss.hp -= amount;
      }
    }

    spawnCoinDrops(x, y, count = 3) {
      for (let i = 0; i < count; i += 1) {
        this.coinDrops.push({
          kind: 'coin',
          value: randomInt(COIN_VALUE_MIN, COIN_VALUE_MAX),
          x: x + randomBetween(-34, 34),
          y: y + randomBetween(-14, 14),
          vx: randomBetween(-270, 270),
          vy: randomBetween(-70, 110),
          life: 15,
          collectDelay: 0.22,
          phase: Math.random() * Math.PI * 2,
        });
      }
    }

    spawnSummonDrop(bossType, x, y) {
      this.itemDrops.push({
        kind: 'summon',
        weapon: `summon:${bossType}`,
        x,
        y,
        vx: randomBetween(-95, 170),
        vy: randomBetween(-30, 70),
        life: 22,
        collectDelay: 0.3,
        phase: Math.random() * Math.PI * 2,
      });
    }

    collectSummonDrop(drop) {
      const def = SUMMON_WEAPONS[drop.weapon];
      if (!def) return;
      this.markSeen('weapons', drop.weapon);
      const type = def.bossType;
      this.summonItems[type] = (this.summonItems[type] || 0) + 1;
      this.ui.announcer.textContent = `SUMMON ITEM: ${def.name} ×${this.summonItems[type]} — 按 V 手动召唤（仅本局）`;
      this.playSound('pickup');
      this._buffSignature = '';
      this.syncBuffHud();
    }

    useSummonItem() {
      if (this.state !== 'running') return false;
      if (this.summoners.length >= 2) {
        this.ui.announcer.textContent = '召唤栏已满（最多 2 个召唤物）。';
        return false;
      }
      const type = Object.keys(this.summonItems || {}).find(
        (key) => (this.summonItems[key] || 0) > 0 && !this.summoners.some((summoner) => summoner.type === key),
      );
      if (!type) {
        this.ui.announcer.textContent = '没有可用的召唤道具（每种召唤物只能存在 1 个）。';
        return false;
      }
      this.summonItems[type] -= 1;
      if (this.summonItems[type] <= 0) delete this.summonItems[type];
      const role = SUMMON_ROLES[type] || 'attack';
      const index = this.summoners.length;
      this.summoners.push({
        type,
        role,
        color: BOSS_DEFS[type].color,
        phase: index * 2.4 + Math.random(),
        orbitAngle: index * Math.PI + Math.random() * Math.PI,
        orbitSpeed: randomBetween(1.5, 2.2) * (index % 2 === 0 ? 1 : -1),
        orbitRadius: randomBetween(54, 78),
        attackTimer: role === 'attack' ? 0.6 : randomBetween(0.8, 1.5),
        collectTimer: 0,
        target: null,
        age: 0,
        x: this.dinoX + 20,
        y: this.getDinoGroundY() - 80,
      });
      this.achievementStats.bestSummoners = Math.max(this.achievementStats.bestSummoners || 0, this.summoners.length);
      this.saveAchievementStats();
      this.ui.announcer.textContent = `召唤 ${BOSS_DEFS[type].name} · ${SUMMON_ROLE_LABELS[role]}`;
      this.playSound('summon');
      this._buffSignature = '';
      this.syncBuffHud();
      return true;
    }

    addCoins(amount) {
      const value = Math.max(0, Math.floor(Number(amount) || 0));
      if (value <= 0) return 0;
      this.coins += value;
      this.runCoins = (this.runCoins || 0) + value;
      this.achievementStats.totalCoins = (this.achievementStats.totalCoins || 0) + value;
      this.saveSkillState();
      this.saveAchievementStats();
      return value;
    }

    settleRunCoins() {
      if (!this.runCoins || this.runCoins <= 0) return 0;
      // 一局结束时只保留本局金币的 80%（扣除 20% 结算手续费）。
      const fee = Math.floor(this.runCoins * 0.2);
      this.coins = Math.max(0, this.coins - fee);
      this.lastCoinFee = fee;
      this.runCoins = 0;
      this.saveSkillState();
      return fee;
    }

    updateDrops(dt, speed = 0) {
      const playerBoxes = this.getPlayerHitboxes();
      const updateList = (list) => {
        for (const drop of list) {
          if (drop.dead) continue;
          drop.collectDelay = Math.max(0, (drop.collectDelay || 0) - dt);
          // 掉落物留在世界坐标里，随跑道一起向左滚动；玩家继续前进就会把它们甩在身后。
          drop.x += (drop.vx - speed) * dt;
          drop.vy += 2400 * dt;
          drop.y += drop.vy * dt;
          const groundY = this.getGroundYAt(drop.x) - 10;
          if (drop.y >= groundY) {
            drop.y = groundY;
            if (drop.vy > 180) drop.vy = -drop.vy * 0.34;
            else {
              drop.vy = 0;
              drop.vx *= 0.72;
            }
          }
          drop.life -= dt;
          if (drop.life <= 0 || drop.x < -90 || drop.y > this.view.height + 120) drop.dead = true;
          const box = { x: drop.x - 10, y: drop.y - 10, w: 20, h: 20 };
          if (drop.collectDelay <= 0 && this.state === 'running' && playerBoxes.some((playerBox) => rectsOverlap(playerBox, box))) {
            drop.dead = true;
            if (drop.kind === 'summon') {
              this.collectSummonDrop(drop);
            } else {
              const value = drop.value || randomInt(COIN_VALUE_MIN, COIN_VALUE_MAX);
              this.addCoins(value);
              this.markSeen('drops', 'coin');
              this.spawnBurst(drop.x, drop.y, ['#ffd35c', '#f5b942', '#fff3c4'], 7, 140);
              this.playSound('coin');
            }
          }
        }
      };
      updateList(this.coinDrops);
      updateList(this.itemDrops);
      this.coinDrops = this.coinDrops.filter((drop) => !drop.dead);
      this.itemDrops = this.itemDrops.filter((drop) => !drop.dead);
    }

    rewardZombieKill(zombie) {
      if (!zombie || zombie.rewarded) return;
      zombie.rewarded = true;
      this.achievementStats.totalZombieKills = (this.achievementStats.totalZombieKills || 0) + 1;
      this.saveAchievementStats();
      const centerX = zombie.x + zombie.w / 2;
      this.spawnCoinDrops(centerX, this.getGroundYAt(centerX) - zombie.h * 0.6, randomInt(1, 2));
      this.maybeHealFromKill(centerX, this.getGroundYAt(centerX) - zombie.h * 0.6);
    }

    rewardMothKill(moth) {
      if (!moth || moth.rewarded) return;
      moth.rewarded = true;
      this.achievementStats.totalMothKills = (this.achievementStats.totalMothKills || 0) + 1;
      this.saveAchievementStats();
      this.spawnCoinDrops(moth.x, moth.y, 1);
      this.maybeHealFromKill(moth.x, moth.y);
    }

    maybeHealFromKill(x, y) {
      if (this.hp >= this.maxHp) return false;
      if (Math.random() >= 0.25) return false;
      this.hp = Math.min(this.maxHp, this.hp + 1);
      this.spawnBurst(x, y, ['#79d68f', '#8fffe0', '#fff3c4', '#f4f2ec'], 14, 190);
      this.ui.announcer.textContent = '击杀回复 +1 心';
      this.playSound('heal');
      this.syncStatusHud();
      return true;
    }

    spawnMothSwarm(count = randomInt(3, 5)) {
      this.markSeen('enemies', 'deathMoth');
      const ground = this.getDinoGroundY() - this.dino.rise;
      let entryOffset = randomBetween(20, 70);
      for (let i = 0; i < count; i += 1) {
        entryOffset += randomBetween(26, 74);
        this.moths.push({
          angle: Math.random() * Math.PI * 2,
          radiusBase: randomBetween(54, 104),
          radiusAmp: randomBetween(18, 38),
          radiusFreq: randomBetween(1.1, 1.9),
          speed: randomBetween(1.5, 2.7) * (i % 2 === 0 ? 1 : -1),
          age: 0,
          phase: Math.random() * Math.PI * 2,
          life: randomBetween(12, 17),
          variant: i % 3,
          // 每一只都从镜头右侧外面单独飞进来，起始距离和高度错开
          x: this.view.width + entryOffset,
          y: ground - randomBetween(90, 300),
          hp: 1,
          maxHp: 1,
          dead: false,
          rewarded: false,
        });
      }
      this.ui.announcer.textContent = '死亡飞蛾群正在从画外飞近！';
      this.playSound('moth');
    }

    updateMoths(dt) {
      if (!this.moths.length) return;
      const playerBoxes = this.getPlayerHitboxes();
      const cx = this.dinoX + 30;
      const cy = this.getDinoGroundY() - this.dino.rise - 82;
      for (const moth of this.moths) {
        moth.age += dt;
        moth.life -= dt;
        moth.angle += moth.speed * dt;
        // 半径周期伸缩：靠近玩家头顶，再向外飞远，始终围绕玩家盘旋。
        const orbitRadius = moth.radiusBase + Math.sin(moth.age * moth.radiusFreq + moth.phase) * moth.radiusAmp;
        const targetX = cx + Math.cos(moth.angle) * orbitRadius + Math.sin(moth.age * 1.3 + moth.phase) * 8;
        const targetY = cy + Math.sin(moth.angle) * orbitRadius * 0.56 + Math.sin(moth.age * 2.7 + moth.phase) * 7;
        const entering = moth.x > this.view.width - 4;
        const follow = Math.min(1, dt * (entering ? 2.3 : 3.8));
        moth.x += (targetX - moth.x) * follow;
        moth.y += (targetY - moth.y) * follow;
        if (moth.life <= 0) moth.dead = true;
        const box = { x: moth.x - 8, y: moth.y - 6, w: 16, h: 12 };
        if (this.state === 'running' && this.invulnerable <= 0 && playerBoxes.some((playerBox) => rectsOverlap(playerBox, box))) {
          moth.dead = true;
          this.damagePlayer(1, 'hazard', 'moth');
          if (this.state !== 'running') return;
        }
      }
      this.moths = this.moths.filter((moth) => !moth.dead);
    }

    spawnImpPack(count = randomInt(1, 2)) {
      this.markSeen('enemies', 'flyingImp');
      const ground = this.getDinoGroundY() - this.dino.rise;
      let entryOffset = randomBetween(24, 90);
      for (let i = 0; i < count; i += 1) {
        entryOffset += randomBetween(34, 110);
        this.imps.push({
          x: this.view.width + entryOffset,
          baseY: ground - randomBetween(150, 300),
          y: ground - randomBetween(150, 300),
          w: 26,
          h: 22,
          hp: 2,
          maxHp: 2,
          speed: randomBetween(155, 225),
          variant: Math.random() < 0.32 ? 'bomber' : 'imp',
          phase: Math.random() * Math.PI * 2,
          age: 0,
          swoopTimer: randomBetween(1.2, 2.4),
          swoop: 0,
          bombTimer: randomBetween(1.3, 2.3),
          dead: false,
          rewarded: false,
        });
      }
      this.ui.announcer.textContent = '飞行小鬼正在接近！';
      this.playSound('moth');
    }

    updateImps(dt, speed) {
      if (!this.imps.length) return;
      const playerBoxes = this.getPlayerHitboxes();
      const ground = this.getDinoGroundY() - this.dino.rise;
      for (const imp of this.imps) {
        imp.age += dt;
        imp.x -= (speed * 0.45 + imp.speed * 0.52) * dt;
        const impWind = this.getWindStrength();
        if (impWind > 0.1) {
          imp.x += impWind * 250 * dt;
          imp.y -= impWind * 52 * dt + Math.sin(imp.age * 5 + imp.phase) * 18 * impWind * dt;
        }
        imp.swoopTimer -= dt;
        if (imp.swoopTimer <= 0) {
          imp.swoopTimer = randomBetween(2.2, 3.4);
          imp.swoop = 0.65;
        }
        let targetY = imp.baseY + Math.sin(imp.age * 2.8 + imp.phase) * 26;
        if (imp.swoop > 0) {
          imp.swoop -= dt;
          targetY = ground - 28 + Math.sin(imp.age * 8 + imp.phase) * 8;
          imp.x -= 62 * dt;
        }
        imp.y += (targetY - imp.y) * Math.min(1, dt * 3.5);
        if (imp.variant === 'bomber') {
          imp.bombTimer -= dt;
          if (imp.bombTimer <= 0 && imp.x > 40 && imp.x < this.view.width + 40) {
            imp.bombTimer = randomBetween(1.9, 2.8);
            this.addBossHazard('plasma', {
              x: imp.x,
              y: imp.y + 12,
              vx: randomBetween(-18, 18),
              vy: 250,
              gravity: 480,
              life: 5,
              damage: 1,
              w: 16,
              h: 16,
              color: '#ffb347',
            });
          }
        }
        if (imp.x < -90) imp.dead = true;
        const box = { x: imp.x - 11, y: imp.y - 9, w: 22, h: 18 };
        if (this.state === 'running' && this.invulnerable <= 0 && playerBoxes.some((playerBox) => rectsOverlap(playerBox, box))) {
          imp.dead = true;
          if (this.truckActive) {
            this.rewardImpKill(imp);
            this.spawnBurst(imp.x, imp.y, ['#ffb347', '#8fffe0', '#f4f2ec'], 12, 190);
            this.playSound('truckSmash');
          } else {
            this.damagePlayer(1, 'hazard', 'imp');
            if (this.state !== 'running') return;
          }
        }
      }
      this.imps = this.imps.filter((imp) => !imp.dead);
    }

    rewardImpKill(imp) {
      if (!imp || imp.rewarded) return;
      imp.rewarded = true;
      this.spawnCoinDrops(imp.x, imp.y, randomInt(1, 2));
      this.maybeHealFromKill(imp.x, imp.y);
    }

    spawnArmoredZombie(x = null) {
      this.markSeen('enemies', 'armoredZombie');
      this.armoreds.push({
        x: x === null ? this.view.width + randomBetween(44, 104) : x,
        w: 28,
        h: 46,
        speed: randomBetween(82, 112),
        hp: 4,
        maxHp: 4,
        shieldHp: 2,
        maxShield: 2,
        phase: Math.random() * Math.PI * 2,
        age: 0,
        dead: false,
        rewarded: false,
      });
    }

    updateArmoreds(dt) {
      if (!this.armoreds.length) return;
      const playerBoxes = this.getPlayerHitboxes();
      for (const armored of this.armoreds) {
        if (armored.dead) continue;
        armored.age += dt;
        const aToward = this.dinoX + 28 - (armored.x + armored.w / 2);
        armored.x += Math.abs(aToward) > 8 ? Math.sign(aToward) * armored.speed * dt : 0;
        const groundY = this.getGroundYAt(armored.x + armored.w / 2);
        const box = { x: armored.x + 3, y: groundY - armored.h, w: armored.w - 6, h: armored.h };
        if (this.state === 'running' && playerBoxes.some((playerBox) => rectsOverlap(playerBox, box))) {
          if (this.truckActive) {
            armored.dead = true;
            this.rewardZombieKill(armored);
            this.spawnBurst(armored.x + 14, groundY - 22, ['#5e7990', '#8fffe0', '#f4f2ec'], 14, 210);
            this.playSound('truckSmash');
          } else if (this.invulnerable <= 0) {
            armored.dead = true;
            this.damagePlayer(2, 'hazard', 'zombie');
            if (this.state !== 'running') return;
          }
        }
      }
      this.armoreds = this.armoreds.filter((armored) => !armored.dead && armored.hp > 0);
    }

    updateSummoners(dt) {
      if (!this.summoners.length) return;
      const cx = this.dinoX + 30;
      const cy = this.getDinoGroundY() - this.dino.rise - 82;
      for (let index = 0; index < this.summoners.length; index += 1) {
        const summoner = this.summoners[index];
        summoner.age += dt;
        // 所有召唤物都在玩家身边盘旋，像死亡飞蛾一样飞来飞去。
        summoner.orbitAngle = (summoner.orbitAngle ?? summoner.phase) + summoner.orbitSpeed * dt;
        const orbitX = cx + Math.cos(summoner.orbitAngle) * (summoner.orbitRadius || 62);
        const orbitY = cy + Math.sin(summoner.orbitAngle) * (summoner.orbitRadius || 62) * 0.56;
        const role = summoner.role || SUMMON_ROLES[summoner.type] || 'attack';
        if (role === 'collect') {
          summoner.collectTimer -= dt;
          if (summoner.target) {
            const target = summoner.target;
            const alive =
              (target.kind === 'pickup' && this.pickups.includes(target.ref)) ||
              (target.kind === 'coin' && this.coinDrops.includes(target.ref)) ||
              (target.kind === 'item' && this.itemDrops.includes(target.ref));
            if (!alive) {
              summoner.target = null;
            } else {
              const dx = target.ref.x - summoner.x;
              const dy = target.ref.y - summoner.y;
              const dist = Math.hypot(dx, dy) || 1;
              const speed = 410;
              summoner.x += (dx / dist) * Math.min(dist, speed * dt);
              summoner.y += (dy / dist) * Math.min(dist, speed * dt);
              if (dist < 27) {
                // 一次只捡一个东西，捡到后送回玩家并回到盘旋轨道。
                if (target.kind === 'pickup') {
                  this.pickups = this.pickups.filter((item) => item !== target.ref);
                  this.applyPickup(target.ref);
                } else if (target.kind === 'coin') {
                  this.coinDrops = this.coinDrops.filter((item) => item !== target.ref);
                  this.addCoins(target.ref.value || randomInt(COIN_VALUE_MIN, COIN_VALUE_MAX));
                  this.markSeen('drops', 'coin');
                  this.spawnBurst(target.ref.x, target.ref.y, ['#ffd35c', '#fff3c4'], 8, 140);
                  this.playSound('coin');
                } else if (target.kind === 'item') {
                  this.itemDrops = this.itemDrops.filter((item) => item !== target.ref);
                  this.collectSummonDrop(target.ref);
                }
                summoner.target = null;
                summoner.collectTimer = 0.35;
              }
              continue;
            }
          }
          if (summoner.collectTimer <= 0 && !summoner.target) {
            summoner.collectTimer = 0.4;
            const candidates = [];
            for (const pickup of this.pickups) candidates.push({ kind: 'pickup', ref: pickup, x: pickup.x, y: pickup.y });
            for (const drop of this.coinDrops) candidates.push({ kind: 'coin', ref: drop, x: drop.x, y: drop.y });
            for (const drop of this.itemDrops) candidates.push({ kind: 'item', ref: drop, x: drop.x, y: drop.y });
            candidates.sort((a, b) => Math.hypot(a.x - summoner.x, a.y - summoner.y) - Math.hypot(b.x - summoner.x, b.y - summoner.y));
            const pick = candidates.find((item) => item.x > -30 && item.x < this.view.width + 30 && item.y > -40 && item.y < this.view.height + 30) || null;
            if (pick) {
              summoner.target = pick;
              continue;
            }
          }
          summoner.x += (orbitX - summoner.x) * Math.min(1, dt * 4);
          summoner.y += (orbitY - summoner.y) * Math.min(1, dt * 4);
          continue;
        }
        summoner.x += (orbitX - summoner.x) * Math.min(1, dt * 4.2);
        summoner.y += (orbitY - summoner.y) * Math.min(1, dt * 4.2);
        summoner.attackTimer -= dt;
        if (summoner.attackTimer > 0) continue;
        const color = BOSS_DEFS[summoner.type].color;
        if (role === 'heal') {
          summoner.attackTimer = 5.2;
          if (this.hp < this.maxHp) {
            this.hp = Math.min(this.maxHp, this.hp + 1);
            this.spawnBurst(this.dinoX + 28, this.getDinoGroundY() - 46 - this.dino.rise, ['#79d68f', '#8fffe0', '#f4f2ec'], 12, 150);
            this.playSound('heal');
            this.syncStatusHud();
          }
          continue;
        }
        if (role === 'buff') {
          summoner.attackTimer = 7;
          this.summonBuffTimer = Math.max(this.summonBuffTimer || 0, 4.5);
          this.spawnBurst(this.dinoX + 28, this.getDinoGroundY() - 50 - this.dino.rise, [color, '#ffd35c', '#f4f2ec'], 12, 160);
          this.playSound('skillPower');
          this._buffSignature = '';
          this.syncBuffHud();
          continue;
        }
        // 打怪型：每次只攻击一个目标，伤害远低于玩家本体武器。
        let target = null;
        if (this.boss) {
          target = { kind: 'boss', x: this.getBossPosition(this.boss).x, y: this.getBossPosition(this.boss).y };
        } else {
          const zombie = this.zombies.find((item) => !item.dead && item.x > -20 && item.x < this.view.width + 80);
          const imp = this.imps.find((item) => !item.dead);
          const armored = this.armoreds.find((item) => !item.dead);
          const moth = this.moths.find((item) => !item.dead);
          if (zombie) target = { kind: 'zombie', entity: zombie, x: zombie.x + zombie.w / 2, y: this.getGroundYAt(zombie.x + zombie.w / 2) - zombie.h / 2 };
          else if (imp) target = { kind: 'imp', entity: imp, x: imp.x, y: imp.y };
          else if (armored) target = { kind: 'armored', entity: armored, x: armored.x + armored.w / 2, y: this.getGroundYAt(armored.x + armored.w / 2) - armored.h / 2 };
          else if (moth) target = { kind: 'moth', entity: moth, x: moth.x, y: moth.y };
        }
        if (!target) continue;
        summoner.attackTimer = randomBetween(1.45, 2.05);
        const damage = (summoner.type === 'fleshEye' ? 11 : 8) * this.getDamageMultiplier();
        this.spawnBurst(summoner.x, summoner.y, [color, '#f4f2ec'], 5, 100);
        this.spawnBurst(target.x, target.y, [color, '#ffd35c', '#f4f2ec'], 7, 140);
        if (target.kind === 'boss') {
          this.damageBoss(damage, summoner.x, summoner.y);
        } else if (target.kind === 'moth') {
          target.entity.hp -= damage;
          if (target.entity.hp <= 0) {
            target.entity.dead = true;
            this.rewardMothKill(target.entity);
          }
        } else if (target.kind === 'zombie' || target.kind === 'imp' || target.kind === 'armored') {
          target.entity.hp -= damage;
          if (target.entity.hp <= 0) {
            target.entity.dead = true;
            if (target.kind === 'zombie' || target.kind === 'armored') this.rewardZombieKill(target.entity);
            else this.rewardImpKill(target.entity);
          }
        }
        this.shake = Math.max(this.shake, 0.012);
      }
    }

    spawnManhole(x = null) {
      let manholeX = x;
      if (manholeX === null) {
        const width = 52;
        manholeX = this.view.width + randomBetween(40, 110);
        for (let pass = 0; pass < 14; pass += 1) {
          let moved = false;
          for (const other of [...this.obstacles.filter((item) => !item.dead), ...this.manholes]) {
            if (!other || other.dead || other.used) continue;
            if (manholeX + width > other.x - 62 && manholeX < other.x + other.width + 62) {
              manholeX = other.x + other.width + randomBetween(66, 112);
              moved = true;
              break;
            }
          }
          if (!moved) {
            for (const pickup of this.pickups) {
              if (Math.abs(pickup.x - (manholeX + width / 2)) < 46) {
                manholeX = pickup.x + 54;
                moved = true;
                break;
              }
            }
          }
          if (!moved) break;
        }
      }
      this.manholes.push({
        x: manholeX,
        width: 52,
        animClock: Math.random() * 3,
        used: false,
      });
    }

    updateManholes(dt, speed) {
      if (!this.manholes.length) return;
      const playerBoxes = this.getPlayerHitboxes();
      for (const manhole of this.manholes) {
        manhole.x -= speed * dt;
        manhole.animClock += dt;
        if (manhole.x + manhole.width < -60) {
          manhole.dead = true;
          continue;
        }
        if (manhole.used || this.state !== 'running') continue;
        const centerX = manhole.x + manhole.width / 2;
        const box = { x: manhole.x + 4, y: this.getGroundYAt(centerX) - 12, w: manhole.width - 8, h: 16 };
        if (playerBoxes.some((playerBox) => rectsOverlap(playerBox, box))) {
          manhole.used = true;
          this.markSeen('drops', 'manhole');
          const bonus = randomInt(10000, 13000);
          this.scoreFloat = Math.min(MAX_SCORE, this.scoreFloat + bonus);
          this.score = Math.min(MAX_SCORE, Math.floor(this.scoreFloat));
          if (this.score > this.baselineHigh) this.newRecord = true;
          this.lastMilestone = Math.floor(this.score / 100);
          this.updateScoreDisplay();
          this.spawnBurst(centerX, this.getGroundYAt(centerX) - 10, ['#5f7380', '#141b22', '#8fffe0'], 20, 230);
          this.playSound('manhole');
          this.triggerSewerFade();
          break;
        }
      }
      this.manholes = this.manholes.filter((manhole) => !manhole.dead && !manhole.used);
    }

    getObstacleVisualBox(obstacle) {
      const gy = this.getGroundYAt(obstacle.x + obstacle.width / 2);
      if (obstacle.type === 'pit') {
        return { x: obstacle.x, y: gy - 18, w: obstacle.width, h: 42 };
      }
      const top = gy - obstacle.height - (obstacle.bottomOffset || 0);
      return { x: obstacle.x, y: top, w: obstacle.width, h: obstacle.height };
    }

    pickupConflictsAt(x, y, ignore = null) {
      const box = { x: x - 15, y: y - 15, w: 30, h: 30 };
      for (const obstacle of this.obstacles) {
        if (obstacle.dead) continue;
        if (obstacle.type === 'pit') {
          if (box.x + box.w > obstacle.x - 10 && box.x < obstacle.x + obstacle.width + 10) {
            return true;
          }
        } else {
          const visual = this.getObstacleVisualBox(obstacle);
          if (
            rectsOverlap(box, {
              x: visual.x - 7,
              y: visual.y - 7,
              w: visual.w + 14,
              h: visual.h + 14,
            })
          ) {
            return true;
          }
        }
      }
      for (const hand of this.groundHazards) {
        const handGroundY = this.getGroundYAt(hand.x + hand.w / 2);
        const handBox = {
          x: hand.x - 8,
          y: handGroundY - hand.h,
          w: hand.w + 16,
          h: hand.h + 8,
        };
        if (rectsOverlap(box, handBox)) return true;
      }
      for (const other of this.pickups) {
        if (other === ignore) continue;
        if (Math.abs(other.x - x) < 44 && Math.abs(other.y - y) < 40) return true;
      }
      for (const manhole of this.manholes) {
        if (manhole.dead || manhole.used) continue;
        if (Math.abs(manhole.x + manhole.width / 2 - x) < 48) return true;
      }
      return false;
    }

    nudgePickupsFromObstacle(obstacle) {
      for (const pickup of this.pickups) {
        for (let pass = 0; pass < 8; pass += 1) {
          const box = { x: pickup.x - 15, y: pickup.y - 15, w: 30, h: 30 };
          let conflict = false;
          let pushTo = -Infinity;
          if (obstacle.type === 'pit') {
            conflict = box.x + box.w > obstacle.x - 10 && box.x < obstacle.x + obstacle.width + 10;
          } else {
            const visual = this.getObstacleVisualBox(obstacle);
            conflict = rectsOverlap(box, {
              x: visual.x - 7,
              y: visual.y - 7,
              w: visual.w + 14,
              h: visual.h + 14,
            });
          }
          if (conflict) pushTo = Math.max(pushTo, obstacle.x + obstacle.width + 42);
          for (const manhole of this.manholes) {
            if (manhole.dead || manhole.used) continue;
            if (Math.abs(pickup.x - (manhole.x + manhole.width / 2)) < 48) {
              conflict = true;
              pushTo = Math.max(pushTo, manhole.x + manhole.width + 44);
            }
          }
          if (!conflict) break;
          pickup.x = Math.max(pickup.x + 42, pushTo);
          pickup.altitude = this.getGroundYAt(pickup.x) - pickup.y;
        }
      }
    }

    spawnPickup(type = null, x = null, y = null, options = {}) {
      const { bossBoost = false, nearPlayer = false } = options;
      const explicitlyRequested = Boolean(type);
      let kind = type;
      if (!kind && !bossBoost) {
        const special = Math.random();
        if (special < 0.03) kind = 'carKey';
      }
      if (!kind) {
        const roll = Math.random();
        if (roll < 0.01) {
          kind = 'holyCross';
        } else if (roll < 0.1) {
          kind = 'goldHeart';
        } else if (bossBoost) {
          if (this.hp < this.maxHp && roll < 0.4) {
            kind = 'heal';
          } else {
            const pool = this.hp < this.maxHp
              ? ['gun', 'knife', 'laser', 'shotgun', 'rocket', 'arcane', 'frost', 'storm', 'whip', 'boomerang', 'teleport', 'highJump', 'heal', 'scoreSurge', 'scoreSurge']
              : ['gun', 'knife', 'laser', 'shotgun', 'rocket', 'arcane', 'frost', 'storm', 'whip', 'boomerang', 'teleport', 'highJump', 'scoreSurge', 'scoreSurge'];
            kind = pool[Math.floor(Math.random() * pool.length)];
          }
        } else if (this.hp < this.maxHp && roll < 0.28) {
          kind = 'heal';
        } else {
          const pool = ['gun', 'knife', 'laser', 'shotgun', 'rocket', 'arcane', 'frost', 'storm', 'whip', 'slowPill', 'hastePill', 'highJump', 'magnet', 'shield', 'syringe', 'scoreSurge', 'scoreSurge', 'scoreSurge', 'scoreSurge', 'scoreSurge'];
          kind = pool[Math.floor(Math.random() * pool.length)];
        }
      }
      // 皮鞭出现概率约 25%：每次刷出武器类道具时按该概率替换为皮鞭。
      if (!explicitlyRequested && ['gun', 'knife', 'laser', 'shotgun', 'rocket', 'arcane', 'frost', 'storm'].includes(kind) && Math.random() < 0.25) {
        kind = 'whip';
      }

      let chosenX = x;
      let chosenY = y;
      if (chosenX === null) {
        const minX = nearPlayer
          ? Math.max(this.dinoX + 180, this.view.width - 330)
          : this.view.width + (kind === 'coin' ? 115 : 90);
        const maxX = nearPlayer
          ? Math.max(minX + 76, this.view.width - 58)
          : this.view.width + (kind === 'coin' ? 640 : 560);
        for (let attempt = 0; attempt < 18; attempt += 1) {
          const candidateX = randomBetween(minX, Math.max(minX + 76, maxX));
          const candidateY = this.getGroundYAt(candidateX) - (kind === 'coin' ? randomBetween(30, 118) : randomBetween(28, 128));
          if (!this.pickupConflictsAt(candidateX, candidateY)) {
            chosenX = candidateX;
            chosenY = candidateY;
            break;
          }
          if (attempt === 17) {
            chosenX = candidateX;
            chosenY = this.getGroundYAt(chosenX) - 96;
          }
        }
        if (this.pickupConflictsAt(chosenX, chosenY)) {
          let found = false;
          const columns = 26;
          for (const lift of [42, 58, 74, 90, 106, 122, 138, 154, 170, 186, 202, 218]) {
            for (let c = 0; c <= columns; c += 1) {
              const candidateX = minX + ((Math.max(maxX, minX + 76) - minX) * c) / columns;
              const candidateY = this.getGroundYAt(candidateX) - lift;
              if (!this.pickupConflictsAt(candidateX, candidateY)) {
                chosenX = candidateX;
                chosenY = candidateY;
                found = true;
                break;
              }
            }
            if (found) break;
          }
          if (!found) {
            for (let k = 1; k <= 24 && !found; k += 1) {
              for (const lift of [40, 70, 100, 130, 160, 190, 220]) {
                const candidateX = maxX + k * 68;
                const candidateY = this.getGroundYAt(candidateX) - lift;
                if (!this.pickupConflictsAt(candidateX, candidateY)) {
                  chosenX = candidateX;
                  chosenY = candidateY;
                  found = true;
                  break;
                }
              }
            }
          }
        }
      } else if (chosenY === null) {
        chosenY = this.getGroundYAt(chosenX) - randomBetween(24, 56);
        if (this.pickupConflictsAt(chosenX, chosenY)) {
          for (const lift of [64, 84, 104]) {
            const candidateY = this.getGroundYAt(chosenX) - lift;
            if (!this.pickupConflictsAt(chosenX, candidateY)) {
              chosenY = candidateY;
              break;
            }
          }
        }
      }

      this.pickups.push({
        type: kind,
        x: chosenX,
        y: chosenY,
        altitude: this.getGroundYAt(chosenX) - chosenY,
        value: kind === 'coin' ? randomInt(COIN_VALUE_MIN, COIN_VALUE_MAX) : 0,
        w: 22,
        h: 22,
        phase: Math.random() * Math.PI * 2,
      });
      return kind;
    }

    spawnBossSupplies(boss) {
      const kinds = [];
      if (this.hp < this.maxHp) kinds.push('heal');
      if (Math.random() < 0.14) kinds.push('goldHeart');
      const weaponKind = ['laser', 'gun', 'shotgun', 'rocket'][Math.floor(Math.random() * 4)];
      kinds.push(weaponKind);
      if (boss.final) kinds.push('heal');
      else if (this.hp >= this.maxHp) kinds.push('knife');
      else kinds.push('heal');
      for (const kind of kinds) {
        this.spawnPickup(kind, null, null, { nearPlayer: true, bossBoost: true });
      }
    }

    fireWeaponAt(clientX, clientY) {
      if (this.state !== 'running') return false;
      const rect = this.canvas.getBoundingClientRect();
      const targetX = ((clientX - rect.left) / Math.max(1, rect.width)) * this.view.width;
      const targetY = ((clientY - rect.top) / Math.max(1, rect.height)) * this.view.height;
      const originX = this.dinoX + 36;
      const originY = this.getDinoGroundY() - DINO_H - this.dino.rise + 24;
      let dx = targetX - originX;
      let dy = targetY - originY;
      const length = Math.hypot(dx, dy) || 1;
      dx /= length;
      dy /= length;

      const kind = this.weapon;
      this.weaponKickTimer = 0.16;
      if (kind === 'sword') {
        if (this.slashCooldown > 0) return false;
        this.slashCooldown = 0.26;
        this.slash = {
          x: originX,
          y: originY,
          dx,
          dy,
          angle: Math.atan2(dy, dx),
          t: 0,
          duration: 0.18,
        };
        this.performSwordStrike(originX, originY, dx, dy);
        this.shake = Math.max(this.shake, 0.04);
        this.playSound('attackSword');
        return true;
      }

      if (kind === 'boomerang') {
        if (!this.boomerangOwned || this.boomerang) return false;
        return this.throwBoomerang(dx, dy, this.boomerangCharge || 0, originX, originY);
      }

      if (kind === 'teleport') {
        if (!this.teleportOwned || this.teleportCooldown > 0) return false;
        return this.teleportToView(targetX, targetY);
      }

      if (kind === 'whip') {
        if (this.whipCooldown > 0 || this.whipAmmo <= 0) return false;
        this.whipCooldown = 0.5;
        this.whipAmmo -= 1;
        this.whipSlash = {
          x: originX,
          y: originY,
          dx,
          dy,
          angle: Math.atan2(dy, dx),
          t: 0,
          duration: 0.34,
          radius: Math.max(this.view.width, this.view.height) * 0.86 + 80,
        };
        this.performWhipStrike(originX, originY, dx, dy);
        this.achievementStats.totalWhipUses = (this.achievementStats.totalWhipUses || 0) + 1;
        this.saveAchievementStats();
        this.shake = Math.max(this.shake, 0.055);
        this.playSound('attackKnife');
        this.ensureUsableWeapon();
        this._buffSignature = '';
        this.syncBuffHud();
        this.syncStatusHud();
        return true;
      }

      if (MAGIC_WEAPONS[kind]) {
        const def = MAGIC_WEAPONS[kind];
        const stacks = this.magicStacks[kind] || 0;
        if (stacks <= 0 || (this.magicCooldowns[kind] || 0) > 0) return false;
        const manaCost = MAGIC_MANA_COST[kind] || 18;
        if (this.mana < manaCost) {
          this.manaRegenDelay = Math.max(this.manaRegenDelay || 0, 0.9);
          this.playSound('debuff');
          return false;
        }
        this.mana -= manaCost;
        // 每次使用魔法都会暂停回蓝；把蓝条用空后进入更长冷却再开始回复。
        this.manaRegenDelay = this.mana <= 0 ? 2.2 : 0.9;
        this._manaBucket = null;
        this.syncManaStars();
        this.magicCooldowns[kind] = def.cooldown;
        const multiplier = 2 ** Math.min(12, Math.max(0, stacks - 1));
        const damage = def.baseDamage * multiplier * this.getDamageMultiplier();
        const shootMagic = (angle, speed, life) => {
          this.projectiles.push({
            kind: 'magic',
            x: originX + dx * 24,
            y: originY + dy * 24,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            gravity: 0,
            life,
            damage,
            rot: angle,
            spin: 0,
            color: def.color,
          });
        };
        if (kind === 'arcane') {
          shootMagic(Math.atan2(dy, dx), 930, 1.35);
        } else if (kind === 'frost') {
          const baseAngle = Math.atan2(dy, dx);
          for (const spread of [-0.17, 0, 0.17]) shootMagic(baseAngle + spread, 830, 1.15);
        } else {
          shootMagic(Math.atan2(dy, dx), 760, 1.45);
        }
        this.markSeen('weapons', kind);
        this.shake = Math.max(this.shake, 0.065);
        this.playSound(kind === 'storm' ? 'attackShotgun' : 'attackLaser');
        this._buffSignature = '';
        this.syncBuffHud();
        this.syncStatusHud();
        return true;
      }

      const ammoField =
        kind === 'gun'
          ? 'gunAmmo'
          : kind === 'knife'
            ? 'knifeAmmo'
            : kind === 'laser'
              ? 'laserAmmo'
              : kind === 'shotgun'
                ? 'shotgunAmmo'
                : kind === 'rocket'
                  ? 'rocketAmmo'
                  : null;
      if (!ammoField || this[ammoField] <= 0) return false;
      this.playSound(
        kind === 'gun'
          ? 'attackGun'
          : kind === 'knife'
            ? 'attackKnife'
            : kind === 'laser'
              ? 'attackLaser'
              : kind === 'shotgun'
                ? 'attackShotgun'
                : 'attackRocket',
      );

      if (kind === 'gun') {
        this.gunAmmo -= 1;
        this.projectiles.push({
          kind: 'bullet',
          x: originX + dx * 22,
          y: originY + dy * 22,
          vx: dx * 1500,
          vy: dy * 1500,
          gravity: 0,
          life: 0.95,
          damage: 18,
          rot: Math.atan2(dy, dx),
          spin: 0,
        });
      } else if (kind === 'knife') {
        this.knifeAmmo -= 1;
        this.projectiles.push({
          kind: 'knife',
          x: originX + dx * 16,
          y: originY + dy * 16,
          vx: dx * 560 + this.pace * this.speedFactor * 0.35,
          vy: dy * 560 - 130,
          gravity: 950,
          life: 1.9,
          damage: 16,
          rot: Math.atan2(dy, dx),
          spin: 13,
        });
      } else if (kind === 'laser') {
        this.laserAmmo -= 1;
        this.projectiles.push({
          kind: 'laser',
          x: originX + dx * 26,
          y: originY + dy * 26,
          vx: dx * 1900,
          vy: dy * 1900,
          gravity: 0,
          life: 0.85,
          damage: 28,
          rot: Math.atan2(dy, dx),
          spin: 0,
        });
      } else if (kind === 'shotgun') {
        this.shotgunAmmo -= 1;
        const base = Math.atan2(dy, dx);
        for (const spread of [-0.19, -0.095, 0, 0.095, 0.19]) {
          const angle = base + spread + randomBetween(-0.018, 0.018);
          const pelletSpeed = randomBetween(1080, 1240);
          this.projectiles.push({
            kind: 'pellet',
            x: originX + dx * 24,
            y: originY + dy * 24,
            vx: Math.cos(angle) * pelletSpeed,
            vy: Math.sin(angle) * pelletSpeed,
            gravity: 0,
            life: randomBetween(0.42, 0.56),
            damage: 9,
            rot: angle,
            spin: 0,
          });
        }
      } else {
        this.rocketAmmo -= 1;
        this.projectiles.push({
          kind: 'rocket',
          x: originX + dx * 26,
          y: originY + dy * 26,
          vx: dx * 900,
          vy: dy * 900,
          gravity: 140,
          life: 1.7,
          damage: 40,
          rot: Math.atan2(dy, dx),
          spin: 0,
        });
      }
      this.shake = Math.max(this.shake, kind === 'shotgun' || kind === 'rocket' ? 0.085 : 0.055);
      this.ensureUsableWeapon();
      this.syncStatusHud();
      return true;
    }

    throwBoomerangAtClient(clientX, clientY, charge = 0) {
      const target = this.clientToView(clientX, clientY);
      const ox = this.dinoX + 36;
      const oy = this.getDinoGroundY() - DINO_H - this.dino.rise + 24;
      let dx = target.x - ox;
      let dy = target.y - oy;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len;
      dy /= len;
      return this.throwBoomerang(dx, dy, charge, ox, oy);
    }

    throwBoomerang(dx, dy, charge = 0, originX = this.dinoX + 36, originY = this.getDinoGroundY() - DINO_H - this.dino.rise + 24) {
      if (!this.boomerangOwned || this.boomerang) return false;
      const chargeNorm = clamp(charge / BOOMERANG_MAX_CHARGE, 0, 1);
      const distance = 170 + 720 * chargeNorm;
      const outTime = 0.26 + 0.56 * chargeNorm;
      const speed = distance / outTime;
      this.boomerang = {
        x: originX,
        y: originY,
        vx: dx * speed,
        vy: dy * speed,
        age: 0,
        outTime,
        totalTime: outTime * 2.25,
        damage: 6 + 18 * chargeNorm,
        returning: false,
        hits: new Set(),
        hitBoss: false,
        charge: chargeNorm,
      };
      this.markSeen('weapons', 'boomerang');
      this.playSound('attackKnife');
      this.shake = Math.max(this.shake, 0.04);
      this._buffSignature = '';
      this.syncBuffHud();
      return true;
    }

    updateBoomerang(dt) {
      const b = this.boomerang;
      if (!b) return;
      b.age += dt;
      if (!b.returning) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.age >= b.outTime) b.returning = true;
      } else {
        const homeX = this.dinoX + 36;
        const homeY = this.getDinoGroundY() - DINO_H - this.dino.rise + 24;
        const dx = homeX - b.x;
        const dy = homeY - b.y;
        const dist = Math.hypot(dx, dy) || 1;
        const speed = Math.max(440, Math.hypot(b.vx, b.vy) * 1.06);
        b.x += (dx / dist) * speed * dt;
        b.y += (dy / dist) * speed * dt;
        if (dist < 30 || b.age > b.totalTime + 1.5) {
          this.boomerang = null;
          this._buffSignature = '';
          this.syncBuffHud();
          return;
        }
      }
      this.boomerangHits(b);
    }

    boomerangHits(b) {
      const radius = 24;
      const circleBox = (bx, by, rx, ry, rw, rh) => {
        const nx = clamp(bx, rx, rx + rw);
        const ny = clamp(by, ry, ry + rh);
        return Math.hypot(bx - nx, by - ny) <= radius;
      };
      for (const obstacle of this.obstacles) {
        if (obstacle.type !== 'bird' || obstacle.dead || b.hits.has(obstacle)) continue;
        if (this.getObstacleBoxes(obstacle).some((box) => circleBox(b.x, b.y, box.x, box.y, box.w, box.h))) {
          b.hits.add(obstacle);
          obstacle.hp = (obstacle.hp ?? 1) - b.damage;
          this.spawnBurst(b.x, b.y, ['#ffd35c', '#8fffe0', '#f4f2ec'], 9, 170);
          if (obstacle.hp <= 0) {
            obstacle.dead = true;
            if (obstacle.type === 'bird') {
              this.spawnBurst(b.x, b.y, ['#dbe7ef', '#f4f2ec', '#8fffe0'], 14, 220);
            }
          }
        }
      }
      this.obstacles = this.obstacles.filter((obstacle) => !obstacle.dead);
      for (const hazard of this.bossHazards) {
        if (hazard.dead || b.hits.has(hazard)) continue;
        if (Math.hypot(hazard.x - b.x, hazard.y - b.y) <= radius + Math.max(hazard.w, hazard.h) / 2) {
          b.hits.add(hazard);
          hazard.dead = true;
          this.chipBossFromHazard(hazard);
          this.spawnBurst(hazard.x, hazard.y, [hazard.color, '#ffd35c'], 8, 170);
        }
      }
      this.bossHazards = this.bossHazards.filter((hazard) => !hazard.dead);
      for (const zombie of this.zombies) {
        if (zombie.dead || b.hits.has(zombie)) continue;
        const zy = this.getGroundYAt(zombie.x + zombie.w / 2) - zombie.h / 2;
        if (circleBox(b.x, b.y, zombie.x + 1, zy - zombie.h / 2, zombie.w - 2, zombie.h)) {
          b.hits.add(zombie);
          zombie.hp -= b.damage;
          this.spawnBurst(zombie.x + zombie.w / 2, zy, ['#ffd35c', '#7c9a74', '#f4f2ec'], 9, 170);
          if (zombie.hp <= 0) {
            zombie.dead = true;
            this.rewardZombieKill(zombie);
          }
        }
      }
      this.zombies = this.zombies.filter((zombie) => !zombie.dead && zombie.hp > 0);
      for (const moth of this.moths) {
        if (moth.dead || b.hits.has(moth)) continue;
        if (Math.hypot(moth.x - b.x, moth.y - b.y) <= radius + 12) {
          b.hits.add(moth);
          moth.dead = true;
          this.rewardMothKill(moth);
          this.spawnBurst(moth.x, moth.y, ['#ff5d7a', '#ffd35c', '#f4f2ec'], 9, 170);
        }
      }
      this.moths = this.moths.filter((moth) => !moth.dead);
      for (const imp of this.imps) {
        if (imp.dead || b.hits.has(imp)) continue;
        if (Math.hypot(imp.x - b.x, imp.y - b.y) <= radius + 14) {
          b.hits.add(imp);
          imp.hp -= b.damage;
          this.spawnBurst(imp.x, imp.y, ['#ffb347', '#ffd35c', '#f4f2ec'], 9, 170);
          if (imp.hp <= 0) {
            imp.dead = true;
            this.rewardImpKill(imp);
          }
        }
      }
      this.imps = this.imps.filter((imp) => !imp.dead);
      for (const armored of this.armoreds) {
        if (armored.dead || b.hits.has(armored)) continue;
        const ax = armored.x + armored.w / 2;
        const gy = this.getGroundYAt(ax);
        if (circleBox(b.x, b.y, ax - armored.w / 2, gy - armored.h, armored.w, armored.h)) {
          b.hits.add(armored);
          armored.hp -= b.damage;
          this.spawnBurst(ax, gy - armored.h / 2, ['#8fd6ff', '#ffd35c', '#f4f2ec'], 10, 180);
          if (armored.hp <= 0) {
            armored.dead = true;
            this.rewardZombieKill(armored);
          }
        }
      }
      this.armoreds = this.armoreds.filter((armored) => !armored.dead && armored.hp > 0);
      if (this.boss && !b.hitBoss) {
        const bossBox = this.getBossHitbox();
        if (bossBox && rectsOverlap({ x: b.x - radius, y: b.y - radius, w: radius * 2, h: radius * 2 }, bossBox)) {
          b.hitBoss = true;
          this.damageBoss(b.damage, b.x, b.y);
          this.spawnBurst(b.x, b.y, ['#ffd35c', '#8fffe0', '#f4f2ec'], 14, 210);
        }
      }
    }

    teleportToView(viewX, viewY) {
      if (this.teleportCooldown > 0 || !this.teleportOwned) return false;
      const centerX = this.dinoX + 30;
      let delta = viewX - centerX;
      if (this.distance + delta < 0) delta = -this.distance;
      const shift = -delta;
      const lists = [
        this.obstacles, this.pickups, this.groundHazards, this.zombies, this.moths, this.imps, this.armoreds,
        this.bossHazards, this.manholes, this.coinDrops, this.itemDrops, this.particles, this.projectiles,
      ];
      for (const list of lists) {
        if (!list) continue;
        for (const item of list) {
          if (item && typeof item.x === 'number') item.x += shift;
        }
      }
      this.distance = Math.max(0, this.distance + delta);
      const gy = this.getGroundYAt(centerX);
      const targetY = clamp(viewY, 16, this.view.height - 8);
      const diff = gy - targetY;
      this.dino.airborne = false;
      this.dino.rise = 0;
      this.dino.vy = 0;
      this.dino.onRoof = false;
      this.dino.platformObstacle = null;
      this.dino.duckHeld = false;
      this.dino.ducking = false;
      this.dino.jumpBuffer = 0;
      if (diff > 16) {
        this.dino.airborne = true;
        this.dino.rise = Math.min(300, diff);
        this.dino.airJumps = 1;
      } else {
        this._lastGroundedY = gy;
      }
      this.invulnerable = Math.max(this.invulnerable, 0.35);
      this.teleportCooldown = 1.2;
      this.spawnBurst(centerX, targetY, ['#8fd6ff', '#d9b8ff', '#ffffff'], 22, 240);
      this.spawnBurst(centerX, gy - 20, ['#8fd6ff', '#ffffff'], 10, 160);
      this.playSound('shieldBlock');
      this.shake = Math.max(this.shake, 0.08);
      this.markSeen('weapons', 'teleport');
      this._buffSignature = '';
      this.syncBuffHud();
      return true;
    }

    performWhipStrike(ox, oy, dx, dy) {
      // 皮鞭绕玩家横扫整个屏幕：圆形范围必须覆盖 Boss 站位与所有弹幕。
      const reach = Math.max(this.view.width, this.view.height) * 0.86 + 130;
      const halfWidth = 0;
      const damage = 4 * this.getDamageMultiplier();
      const inSweep = (cx, cy, radius = 0) => {
        return Math.hypot(cx - ox, cy - oy) <= reach + radius;
      };
      for (const obstacle of this.obstacles) {
        if (obstacle.type !== 'bird' || obstacle.dead) continue;
        const box = this.getObstacleVisualBox(obstacle);
        if (inSweep(box.x + box.w / 2, box.y + box.h / 2, Math.max(box.w, box.h) * 0.25)) {
          obstacle.hp = (obstacle.hp ?? 1) - damage * 0.5;
          this.spawnBurst(box.x + box.w / 2, box.y + box.h / 2, ['#c98a55', '#f4f2ec'], 8, 170);
          if (obstacle.hp <= 0) obstacle.dead = true;
        }
      }
      this.obstacles = this.obstacles.filter((obstacle) => !obstacle.dead);
      for (const minion of this.bossMinions || []) {
        if (!minion.dead && inSweep(minion.x, minion.y, 20)) this.damageBossMinion(minion, damage, minion.x, minion.y);
      }
      for (const hazard of this.bossHazards) {
        if (!hazard.dead && inSweep(hazard.x, hazard.y, Math.max(hazard.w, hazard.h) / 2)) {
          hazard.dead = true;
          this.chipBossFromHazard(hazard);
          this.spawnBurst(hazard.x, hazard.y, [hazard.color, '#ffd35c'], 8, 170);
        }
      }
      this.bossHazards = this.bossHazards.filter((hazard) => !hazard.dead);
      for (const hand of this.groundHazards) {
        if (hand.dead) continue;
        const hx = hand.x + hand.w / 2;
        if (inSweep(hx, this.getGroundYAt(hx) - hand.h / 2, hand.h / 2)) {
          hand.dead = true;
          this.spawnBurst(hx, this.getGroundYAt(hx) - 24, ['#86a17c', '#ffd35c'], 10, 170);
        }
      }
      this.groundHazards = this.groundHazards.filter((hand) => !hand.dead);
      for (const zombie of this.zombies) {
        if (zombie.dead) continue;
        const zx = zombie.x + zombie.w / 2;
        if (inSweep(zx, this.getGroundYAt(zx) - zombie.h / 2, zombie.h / 2)) {
          zombie.hp -= damage;
          this.spawnBurst(zx, this.getGroundYAt(zx) - zombie.h / 2, ['#c98a55', '#ffd35c', '#f4f2ec'], 9, 160);
          if (zombie.hp <= 0) {
            zombie.dead = true;
            this.rewardZombieKill(zombie);
          }
        }
      }
      this.zombies = this.zombies.filter((zombie) => !zombie.dead && zombie.hp > 0);
      for (const moth of this.moths) {
        if (moth.dead) continue;
        if (inSweep(moth.x, moth.y, 12)) {
          moth.dead = true;
          this.rewardMothKill(moth);
          this.spawnBurst(moth.x, moth.y, ['#ff5d7a', '#ffd35c'], 9, 160);
        }
      }
      this.moths = this.moths.filter((moth) => !moth.dead);
      for (const imp of this.imps) {
        if (imp.dead) continue;
        if (inSweep(imp.x, imp.y, 14)) {
          imp.hp -= damage;
          this.spawnBurst(imp.x, imp.y, ['#ffb347', '#ffd35c', '#f4f2ec'], 9, 160);
          if (imp.hp <= 0) {
            imp.dead = true;
            this.rewardImpKill(imp);
          }
        }
      }
      this.imps = this.imps.filter((imp) => !imp.dead);
      for (const armored of this.armoreds) {
        if (armored.dead) continue;
        const ax = armored.x + armored.w / 2;
        if (inSweep(ax, this.getGroundYAt(ax) - armored.h / 2, armored.h / 2)) {
          // 皮鞭绕过正面盾牌直接伤本体。
          armored.hp -= damage;
          this.spawnBurst(ax, this.getGroundYAt(ax) - armored.h / 2, ['#c98a55', '#ffd35c', '#f4f2ec'], 10, 170);
          if (armored.hp <= 0) {
            armored.dead = true;
            this.rewardZombieKill(armored);
          }
        }
      }
      this.armoreds = this.armoreds.filter((armored) => !armored.dead && armored.hp > 0);
      if (this.boss) {
        const bossBox = this.getBossHitbox();
        if (bossBox && inSweep(bossBox.x + bossBox.w / 2, bossBox.y + bossBox.h / 2, Math.max(bossBox.w, bossBox.h) * 0.3)) {
          this.damageBoss(damage, bossBox.x + bossBox.w / 2, bossBox.y + bossBox.h / 2);
          this.spawnBurst(bossBox.x + bossBox.w / 2, bossBox.y + bossBox.h / 2, ['#c98a55', '#ffd35c', '#f4f2ec'], 12, 190);
        }
      }
    }

    performSwordStrike(ox, oy, dx, dy) {
      const reach = 120;
      const nearDirection = (cx, cy, radius = 0) => {
        const nx = clamp(ox, cx - radius, cx + radius);
        const ny = clamp(oy, cy - radius, cy + radius);
        const distance = Math.hypot(nx - ox, ny - oy);
        const dot = (cx - ox) * dx + (cy - oy) * dy;
        return distance <= reach && dot > -24;
      };

      for (const obstacle of this.obstacles) {
        if (obstacle.type !== 'bird' || obstacle.dead) continue;
        const box = this.getObstacleVisualBox(obstacle);
        const cx = box.x + box.w / 2;
        const cy = box.y + box.h / 2;
        if (nearDirection(cx, cy, Math.max(box.w, box.h) / 2)) {
          obstacle.hp = (obstacle.hp ?? 1) - 1 * this.getDamageMultiplier();
          this.spawnBurst(cx, cy, ['#f4f2ec', '#f5b942', '#8fffe0'], 8, 170);
          if (obstacle.hp <= 0) obstacle.dead = true;
        }
      }
      this.obstacles = this.obstacles.filter((obstacle) => !obstacle.dead);

      for (const minion of this.bossMinions || []) {
        if (!minion.dead && nearDirection(minion.x, minion.y, 20)) this.damageBossMinion(minion, this.getDamageMultiplier(), minion.x, minion.y);
      }
      for (const hazard of this.bossHazards) {
        if (hazard.dead) continue;
        if (nearDirection(hazard.x, hazard.y, Math.max(hazard.w, hazard.h) / 2)) {
          hazard.dead = true;
          this.chipBossFromHazard(hazard);
          this.spawnBurst(hazard.x, hazard.y, [hazard.color, '#f4f2ec'], 7, 160);
        }
      }
      this.bossHazards = this.bossHazards.filter((hazard) => !hazard.dead);

      for (const hand of this.groundHazards) {
        const handGroundY = this.getGroundYAt(hand.x + hand.w / 2);
        if (nearDirection(hand.x + hand.w / 2, handGroundY - hand.h / 2, hand.h / 2)) {
          hand.dead = true;
          this.spawnBurst(hand.x + hand.w / 2, handGroundY - 28, ['#86a17c', '#f4f2ec'], 10, 165);
        }
      }
      this.groundHazards = this.groundHazards.filter((hand) => !hand.dead);

      for (const zombie of this.zombies) {
        if (zombie.dead) continue;
        const zombieGroundY = this.getGroundYAt(zombie.x + zombie.w / 2);
        if (
          nearDirection(
            zombie.x + zombie.w / 2,
            zombieGroundY - zombie.h / 2,
            zombie.h / 2,
          )
        ) {
          zombie.hp -= 2 * this.getDamageMultiplier();
          this.spawnBurst(
            zombie.x + zombie.w / 2,
            zombieGroundY - zombie.h / 2,
            ['#7c9a74', '#8c1d2b', '#f4f2ec'],
            9,
            165,
          );
          if (zombie.hp <= 0) { zombie.dead = true; this.rewardZombieKill(zombie); }
        }
      }
      this.zombies = this.zombies.filter((zombie) => !zombie.dead && zombie.hp > 0);
      for (const moth of this.moths) {
        if (moth.dead) continue;
        if (nearDirection(moth.x, moth.y, 12)) {
          moth.dead = true;
          this.rewardMothKill(moth);
          this.spawnBurst(moth.x, moth.y, ['#ff5d7a', '#f4f2ec', '#ffd35c'], 8, 150);
        }
      }
      this.moths = this.moths.filter((moth) => !moth.dead);
      for (const imp of this.imps) {
        if (imp.dead) continue;
        if (nearDirection(imp.x, imp.y, 14)) {
          imp.hp -= 2 * this.getDamageMultiplier();
          this.spawnBurst(imp.x, imp.y, ['#ffb347', '#ff6f61', '#f4f2ec'], 9, 165);
          if (imp.hp <= 0) {
            imp.dead = true;
            this.rewardImpKill(imp);
          }
        }
      }
      this.imps = this.imps.filter((imp) => !imp.dead);
      for (const armored of this.armoreds) {
        if (armored.dead) continue;
        const groundY = this.getGroundYAt(armored.x + armored.w / 2);
        if (nearDirection(armored.x + armored.w / 2, groundY - armored.h / 2, armored.h / 2)) {
          armored.hp -= 3 * this.getDamageMultiplier();
          armored.shieldHp = 0;
          this.spawnBurst(armored.x + 14, groundY - 22, ['#8fd6ff', '#f4f2ec', '#ff8a5c'], 12, 180);
          if (armored.hp <= 0) {
            armored.dead = true;
            this.rewardZombieKill(armored);
          }
        }
      }
      this.armoreds = this.armoreds.filter((armored) => !armored.dead && armored.hp > 0);
    }

    // ── 随机事件、僵尸手、墓碑与城市 ───────────────────────────────────────

    startEvent(type) {
      if (!EVENT_DEFS[type]) return false;
      if (type === 'bloodMoon' && this.boss) return false;
      this.markSeen('events', type);
      if (this.event) this.endEvent(false);
      this.event = {
        type,
        elapsed: 0,
        duration: EVENT_DEFS[type].duration / 1000,
        enterMs:
          type === 'city'
            ? 2200
            : type === 'sea'
              ? 2000
              : type === 'house'
                ? 1800
                : type === 'lowGravity' || type === 'bloodMoon'
                  ? 1600
                  : 600,
        leaving: false,
        exit: 0,
        actionTimer: type === 'zombieHands' ? 0.35 : type === 'bloodMoon' ? 0.15 : 0.75,
        lightningTimer: 0.6,
        bolt: null,
      };
      this.lastEventType = type;
      this.playSound(`event:${type}`);
      if (type === 'earthquake') {
        this.event.warning = 1.6;
        this.event.actionTimer = 0.7;
        this.ui.announcer.textContent = '地面开始震动……地震即将来临！';
      }

      this.zombies = [];
      if (type === 'haunted') {
        this.ghosts = Array.from({ length: 5 }, (_, index) => ({
          x: this.view.width * (0.2 + index * 0.17) + randomBetween(-20, 30),
          yRatio: randomBetween(0.18, 0.56),
          scale: randomBetween(1.2, 2.15),
          speed: randomBetween(14, 34),
          phase: Math.random() * Math.PI * 2,
          alpha: randomBetween(0.24, 0.52),
        }));
      } else if (type === 'rain') {
        this.rainDrops = Array.from({ length: 110 }, () => ({
          x: Math.random() * this.view.width,
          y: Math.random() * this.view.height,
          len: randomBetween(10, 26),
          speed: randomBetween(650, 1050),
          drift: randomBetween(-140, -65),
        }));
      }
      return true;
    }

    endEvent(giveCooldown = true) {
      this.event = null;
      this.ghosts = [];
      this.rainDrops = [];
      this.zombies = [];
      if (giveCooldown) this.eventCooldown = randomBetween(5, 8);
    }

    updateEvent(dt, speed) {
      if (!this.event) {
        this.eventCooldown -= dt;
        if (this.score >= 50 && this.eventCooldown <= 0) {
          const options = EVENT_KEYS.filter(
            (key) => key !== this.lastEventType && !(key === 'bloodMoon' && this.boss),
          );
          const type = options[Math.floor(Math.random() * options.length)];
          this.startEvent(type);
        }
        return;
      }

      const event = this.event;
      if (event.leaving) {
        event.exit = Math.min(1, event.exit + dt / 1.2);
        if (event.type === 'haunted') {
          for (const ghost of this.ghosts) {
            ghost.x -= (speed * 0.18 + ghost.speed) * dt;
          }
        }
        if (event.exit >= 1) {
          this.event = null;
          this.ghosts = [];
          this.rainDrops = [];
          this.zombies = [];
          this.eventCooldown = randomBetween(5, 8);
        }
        return;
      }

      event.elapsed += dt;
      if (event.elapsed >= event.duration) {
        event.leaving = true;
        event.exit = 0;
        event.bolt = null;
        return;
      }

      if (event.type === 'haunted') {
        for (const ghost of this.ghosts) {
          ghost.x -= (speed * 0.18 + ghost.speed) * dt;
          if (ghost.x < -140) ghost.x = this.view.width + 100;
        }
      } else if (event.type === 'rain') {
        for (const drop of this.rainDrops) {
          drop.y += drop.speed * dt;
          drop.x += drop.drift * dt;
          if (drop.y > this.view.height + 30) {
            drop.y = -30;
            drop.x = Math.random() * this.view.width;
          }
          if (drop.x < -30) drop.x += this.view.width + 60;
        }
        event.lightningTimer -= dt;
        if (event.lightningTimer <= 0) {
          event.lightningTimer = randomBetween(0.75, 1.8);
          this.flash = 1;
          this.playSound('thunder');
          event.bolt = {
            x: randomBetween(this.view.width * 0.12, this.view.width * 0.88),
            phase: Math.random() * Math.PI * 2,
          };
          this.shake = Math.max(this.shake, 0.09);
        }
      } else if (event.type === 'zombieHands') {
        event.actionTimer -= dt;
        if (event.actionTimer <= 0) {
          this.spawnZombieHand();
          event.actionTimer = randomBetween(0.92, 1.28);
        }
      } else if (event.type === 'bloodMoon') {
        event.actionTimer -= dt;
        if (event.actionTimer <= 0) {
          this.spawnZombieWave();
          event.actionTimer = randomBetween(0.95, 1.45);
        }
      } else if (event.type === 'house') {
        event.actionTimer -= dt;
        if (event.actionTimer <= 0) {
          this.spawnZombie();
          event.actionTimer = randomBetween(1.8, 2.6);
        }
      } else if (event.type === 'earthquake') {
        if (event.warning > 0) {
          event.warning -= dt;
          this.shake = Math.max(this.shake, 0.15);
          if (event.warning <= 0) {
            this.ui.announcer.textContent = '地震来了！避开大坑，断裂的地面仍留有跳跃的路。';
            this.playSound('event:earthquake');
          }
        } else {
          this.shake = Math.max(this.shake, 0.075 + 0.05 * Math.abs(Math.sin(this.logicalClock * 8)));
          event.actionTimer -= dt;
          if (event.actionTimer <= 0) {
            event.actionTimer = randomBetween(1.25, 1.9);
            const pitX = this.view.width + randomBetween(26, 86);
            const clash = [...this.obstacles, ...this.manholes].some(
              (item) => Math.abs(item.x + item.width / 2 - (pitX + 46)) < 170,
            );
            if (!clash && this.obstacles.length < 12) {
              const pit = this.spawnObstacle('pit');
              pit.x = pitX;
              pit.width = randomBetween(82, 104);
              pit.hp = 1;
              this.spawnBurst(pitX + 40, this.getGroundYAt(pitX + 40) - 8, ['#4a4038', '#131b24', '#ff8a5c'], 8, 150);
            }
          }
        }
      }
    }

    spawnZombie(x = null, speed = null) {
      this.markSeen('enemies', 'zombie');
      const zombie = {
        x: x === null ? this.view.width + randomBetween(-30, 150) : x,
        speed: speed === null ? randomBetween(125, 185) : speed,
        w: randomBetween(16, 22),
        h: randomBetween(30, 38),
        hp: 2,
        maxHp: 2,
        age: 0,
        phase: Math.random() * Math.PI * 2,
        variant: randomInt(0, 2),
        blocked: false,
        dead: false,
      };
      this.zombies.push(zombie);
      return zombie;
    }

    spawnZombieWave() {
      const count = randomInt(2, 4);
      const baseX = this.view.width + randomBetween(20, 100);
      for (let i = 0; i < count; i += 1) {
        this.spawnZombie(baseX + i * randomBetween(20, 46), randomBetween(135, 195));
      }
    }

    updateZombies(dt) {
      if (!this.zombies.length) return;
      const playerBoxes = this.getPlayerHitboxes();
      const windStrength = this.getWindStrength();
      for (const zombie of this.zombies) {
        zombie.age += dt;
        // 强风把部分小怪吹离地面，再以真实重力落回地面。
        if (windStrength > 0.2) {
          if ((zombie.windRise || 0) <= 0) {
            zombie.windHold = (zombie.windHold || 0) + dt * windStrength * (zombie.variant === 0 ? 1.5 : 0.7);
            if (zombie.windHold > 0.8) {
              zombie.windHold = 0;
              zombie.windVy = randomBetween(170, 330) * windStrength;
              zombie.windRise = 0.1;
            }
          }
          if (zombie.windRise > 0) {
            zombie.windVy -= 760 * dt;
            zombie.windRise += zombie.windVy * dt;
            zombie.x += windStrength * 185 * dt;
            if (zombie.windRise <= 0) { zombie.windRise = 0; zombie.windVy = 0; }
          }
        } else if ((zombie.windRise || 0) > 0) {
          zombie.windRise = 0;
          zombie.windVy = 0;
        }
        const groundY = this.getGroundYAt(zombie.x + zombie.w / 2);
        const zombieBox = {
          x: zombie.x + 2,
          y: groundY - zombie.h,
          w: zombie.w - 4,
          h: zombie.h,
        };
        let blocked = false;
        for (const obstacle of this.obstacles) {
          if (obstacle.dead) continue;
          if (obstacle.type === 'pit') {
            if (zombieBox.x + zombieBox.w > obstacle.x && zombieBox.x < obstacle.x + obstacle.width) {
              blocked = true;
              break;
            }
          } else {
            const visual = this.getObstacleVisualBox(obstacle);
            if (
              rectsOverlap(zombieBox, {
                x: visual.x,
                y: visual.y,
                w: visual.w,
                h: visual.h,
              })
            ) {
              blocked = true;
              break;
            }
          }
        }
        zombie.blocked = blocked;
        const zSpeed = zombie.speed * (blocked ? 0.2 : 1);
        const zToward = this.dinoX + 28 - (zombie.x + zombie.w / 2);
        zombie.x += Math.abs(zToward) > 8 ? Math.sign(zToward) * zSpeed * dt : 0;
        const nextGroundY = this.getGroundYAt(zombie.x + zombie.w / 2);
        const nextBox = {
          x: zombie.x + 2,
          y: nextGroundY - zombie.h,
          w: zombie.w - 4,
          h: zombie.h,
        };
        const hitsPlayer =
          this.state === 'running' &&
          nextBox.x + nextBox.w > this.dinoX + 12 &&
          nextBox.x < this.dinoX + 50 &&
          playerBoxes.some((playerBox) => rectsOverlap(playerBox, nextBox));
        if (hitsPlayer && this.truckActive) {
          zombie.dead = true;
          this.rewardZombieKill(zombie);
          this.spawnBurst(
            zombie.x + zombie.w / 2,
            nextGroundY - zombie.h / 2,
            ['#7c9a74', '#8fffe0', '#f4f2ec', '#ffd35c'],
            14,
            220,
          );
          this.shake = Math.max(this.shake, 0.05);
          this.playSound('truckSmash');
          continue;
        }
        if (hitsPlayer) {
          const headY = nextGroundY - zombie.h;
          const feetY = this.getDinoGroundY() - this.dino.rise - 4;
          const stomping =
            this.dino.airborne &&
            this.dino.vy <= 0 &&
            feetY >= headY - 10 &&
            feetY <= headY + 28;
          zombie.dead = true;
          this.spawnBurst(
            zombie.x + zombie.w / 2,
            headY + zombie.h / 2,
            stomping ? ['#8fffe0', '#7c9a74', '#f4f2ec'] : ['#7c9a74', '#8c1d2b', '#f4f2ec'],
            stomping ? 12 : 10,
            165,
          );
          if (stomping) {
            this.rewardZombieKill(zombie);
            this.dino.airborne = true;
            this.dino.vy = JUMP_VELOCITY * 0.74;
            this.dino.airJumps = Math.max(1, this.dino.airJumps);
            this.dino.duckHeld = false;
            this.dino.ducking = false;
            this.shake = Math.max(this.shake, 0.08);
            this.playSound('stomp');
          } else if (this.invulnerable <= 0) {
            this.damagePlayer(2, 'hazard', 'zombie');
            if (this.state !== 'running') return;
          }
        }
        if (zombie.x < -80) zombie.dead = true;
      }
      this.zombies = this.zombies.filter((zombie) => !zombie.dead && zombie.hp > 0);
    }

    spawnZombieHand(x = null) {
      this.markSeen('enemies', 'zombieHand');
      this.groundHazards.push({
        type: 'zombieHand',
        x: x === null ? this.view.width + randomBetween(24, 70) : x,
        age: 0,
        life: 2.15,
        w: 22,
        h: 48,
        phase: Math.random() * Math.PI * 2,
      });
    }

    spawnGraveObstacle() {
      const type = GRAVE_TYPES[Math.floor(Math.random() * GRAVE_TYPES.length)];
      return this.spawnObstacle(type);
    }

    updatePickups(dt, speed) {
      this.coinTimer -= dt;
      if (this.coinTimer <= 0) {
        this.coinTimer = randomBetween(0.95, 1.85);
        if (this.pickups.filter((pickup) => pickup.type === 'coin').length < 6) {
          this.spawnPickup('coin');
        }
      }
      const playerBoxes = this.getPlayerHitboxes();
      const remaining = [];
      for (const pickup of this.pickups) {
        const previousX = pickup.x;
        pickup.x -= speed * dt;
        if (this.magnetTimer > 0) {
          const targetX = this.dinoX + 30;
          const targetY = this.getDinoGroundY() - DINO_H - this.dino.rise + 22;
          const dx = targetX - pickup.x;
          const dy = targetY - pickup.y;
          const distance = Math.hypot(dx, dy);
          if (distance < 420 && distance > 1) {
            const pull = Math.min(1, dt * 7.5);
            pickup.x += dx * pull;
            pickup.y += dy * pull;
          }
          pickup.altitude = this.getGroundYAt(pickup.x) - pickup.y;
        } else if (pickup.altitude !== undefined) {
          pickup.y = this.getGroundYAt(pickup.x) - pickup.altitude;
        }
        if (pickup.x < -50) continue;
        // 用本帧移动轨迹做扫掠碰撞：低帧率/高速时道具也不会一步跨过玩家漏拾取。
        const sweptLeft = Math.min(previousX, pickup.x) - 15;
        const sweptRight = Math.max(previousX, pickup.x) + 15;
        const box = { x: sweptLeft, y: pickup.y - 16, w: sweptRight - sweptLeft, h: 32 };
        if (playerBoxes.some((playerBox) => rectsOverlap(playerBox, box))) {
          this.applyPickup(pickup);
          continue;
        }
        remaining.push(pickup);
      }
      this.pickups = remaining;

      const bossActive = Boolean(this.boss);
      this.pickupTimer -= dt * (bossActive ? 1.65 : 1);
      const pickupCap = bossActive ? 5 : 3;
      if (this.pickupTimer <= 0 && this.pickups.length < pickupCap) {
        this.spawnPickup(null, null, null, { bossBoost: bossActive });
        this.pickupTimer = bossActive ? randomBetween(1.7, 3.0) : randomBetween(4.8, 8.4);
      }
    }

    updateGroundHazards(dt, speed) {
      const playerBoxes = this.getPlayerHitboxes();
      const remaining = [];
      for (const hand of this.groundHazards) {
        hand.x -= speed * dt;
        hand.age += dt;
        if (hand.age >= hand.life || hand.x + hand.w < -40) continue;
        const rise = Math.min(1, hand.age / 0.4);
        if (hand.age > 0.12 && hand.age < hand.life - 0.2) {
          const handGroundY = this.getGroundYAt(hand.x + hand.w / 2);
          const box = {
            x: hand.x + 4,
            y: handGroundY - hand.h * rise,
            w: hand.w - 8,
            h: hand.h * rise,
          };
          if (playerBoxes.some((playerBox) => rectsOverlap(playerBox, box))) {
            if (this.truckActive) {
              hand.dead = true;
              this.spawnBurst(hand.x + hand.w / 2, handGroundY - 26, ['#86a17c', '#f4f2ec', '#5f7380'], 10, 170);
              continue;
            }
            hand.dead = true;
            this.applyDebuff('weak', 6);
            this.spawnBurst(
              hand.x + hand.w / 2,
              handGroundY - 26,
              ['#86a17c', '#7a58a8', '#f4f2ec'],
              12,
              165,
            );
            continue;
          }
        }
        if (!hand.dead) remaining.push(hand);
      }
      this.groundHazards = remaining;
    }

    // ── Boss 战：天空实体、弹幕与最终巨眼 ────────────────────────────────────

    getBossPosition(boss = this.boss) {
      if (!boss) return null;
      const t = this.logicalClock;
      const vw = this.view.width;
      const gy = this.groundY;
      const enter = clamp(boss.enter ?? 1, 0, 1);
      const ease = 1 - Math.pow(1 - enter, 3);

      if (boss.type === 'giantWorm') {
        const baseX = vw * 0.62 + Math.sin(t * 0.42 + boss.seed) * vw * 0.07;
        return {
          x: baseX + (1 - ease) * vw * 0.55,
          y: gy * 0.66 + Math.sin(t * 2.1 + boss.seed) * 12,
          enter,
          ease,
        };
      }
      if (boss.final) {
        const baseX = vw * 0.68 + Math.sin(t * 0.17) * vw * 0.035;
        const baseY = gy * 0.36 + Math.sin(t * 0.43) * 6;
        return {
          x: baseX + (1 - ease) * vw * 0.62,
          y: baseY - (1 - ease) * gy * 0.46,
          enter,
          ease,
        };
      }
      if (boss.type === 'megalophobia') {
        const baseX = vw * 0.78 + Math.sin(t * 0.16) * 16;
        return {
          x: baseX + (1 - ease) * vw * 0.66,
          y: gy * 0.28,
          enter,
          ease,
        };
      }
      const baseX = vw * (0.65 + Math.sin(t * 0.35 + boss.seed) * 0.055);
      const baseY = gy * 0.26 + Math.sin(t * 1.35 + boss.seed) * 7;
      return {
        x: baseX + (1 - ease) * vw * 0.55,
        y: baseY - (1 - ease) * gy * 0.66,
        enter,
        ease,
      };
    }

    spawnBoss(type, index = this.bossIndex, isFinal = false) {
      if (!BOSS_DEFS[type] || this.boss) return null;
      if (this.event && this.event.type === 'bloodMoon') return null;
      this.markSeen('enemies', type);
      const def = BOSS_DEFS[type];
      const scale = isFinal ? 1 : 1 + index * 0.16 + Math.max(0, index - 3) * 0.08;
      const maxHp = Math.round(def.hp * scale);
      const level = isFinal ? Math.max(1, Math.floor(this.bossIndex / BOSS_CYCLE.length) + 1) : Math.floor(index / BOSS_CYCLE.length) + 1;
      const damage = def.damage + (isFinal ? (this.corruption > 0.5 ? 1 : 0) : level - 1);
      this.boss = {
        type,
        name: def.name,
        hp: maxHp,
        maxHp,
        damage,
        level,
        elapsed: 0,
        duration: isFinal ? 9999 : def.duration,
        attackTimer: 1.0,
        attackInterval: def.attack,
        color: def.color,
        seed: Math.random() * Math.PI * 2,
        final: isFinal,
        index,
        enter: 0,
        enterDuration: isFinal ? 3.0 : 2.4,
        debuffTimer: 2.6,
        debuffIndex: 0,
        servantTimer: 2.2,
      };
      if (type === 'colossus') {
        const headHp = Math.round(maxHp * 0.4);
        const leftHp = Math.round(maxHp * 0.3);
        const rightHp = maxHp - headHp - leftHp;
        this.boss.parts = {
          head: { hp: headHp, maxHp: headHp },
          leftHand: { hp: leftHp, maxHp: leftHp },
          rightHand: { hp: rightHp, maxHp: rightHp },
        };
      }
      this.boss.aegisShield = 0;
      this.boss.aegisCooldown = 4.2;
      this.boss.mothSummonTimer = 4.5;
      this.bossHazards = [];
      this.shake = Math.max(this.shake, 0.12);
      this.playSound(`boss:${type}`);
      this.spawnBossSupplies(this.boss);
      return this.boss;
    }

    endBoss(defeated = true) {
      if (!this.boss) return;
      const boss = this.boss;
      if (defeated && !boss.final) {
        this.scoreFloat = Math.min(MAX_SCORE, this.scoreFloat + 80);
      }
      if (defeated) this.recordBossKill(boss.type);
      const colors = [boss.color, '#f4f2ec', '#ff8a5c', '#b8c8dc'];
      const position = this.getBossPosition(boss);
      this.spawnBurst(position.x, position.y, colors, 22, 250);
      if (defeated) {
        this.spawnCoinDrops(position.x, position.y, 8 + Math.max(1, boss.level) * 2);
        // 击败 Boss 必定掉落其专属召唤物武器（4.9 的 70% 概率过低，5.0 起 100%）。
        this.spawnSummonDrop(boss.type, position.x, position.y - 10);
        this.maybeHealFromKill(position.x, position.y);
      }
      this.boss = null;
      this.bossHazards = [];
      this.bossCooldown = 4.5;
      this.shake = Math.max(this.shake, 0.16);
    }

    recordBossKill(type) {
      if (!Object.prototype.hasOwnProperty.call(this.bossBoard, type)) return;
      this.bossBoard[type] += 1;
      saveBossBoard(this.bossBoard);
      this.achievementStats.totalBossKills = (this.achievementStats.totalBossKills || 0) + 1;
      this.saveAchievementStats();
      if (typeof this.onBossKill === 'function') this.onBossKill(type);
    }

    getBossBoard() {
      return BOSS_BOARD_ORDER.map((type) => ({
        type,
        name: BOSS_DEFS[type].name,
        kills: this.bossBoard[type] || 0,
        killed: (this.bossBoard[type] || 0) > 0,
      }));
    }

    addBossHazard(kind, props) {
      this.bossHazards.push({
        kind,
        x: props.x,
        y: props.y,
        originX: props.originX ?? props.x,
        originY: props.originY ?? props.y,
        vx: props.vx || 0,
        vy: props.vy || 0,
        gravity: props.gravity || 0,
        w: props.w || 18,
        h: props.h || 18,
        life: props.life || 7,
        age: 0,
        rot: props.rot || 0,
        spin: props.spin || 0,
        wave: props.wave || 0,
        phase: props.phase || Math.random() * Math.PI * 2,
        color: props.color || '#ffffff',
        damage: props.damage || 1,
      });
    }

    spawnBossAttack(boss) {
      this.playSound(`bossAttack:${boss.type}`);
      const target = {
        x: this.dinoX + 28,
        y: this.getDinoGroundY() - DINO_H - this.dino.rise + 22,
      };
      const origin = this.getBossPosition(boss);
      const finalPower = Math.min(3, 1 + Math.floor(this.corruption * 2.5));
      const power = boss.final ? finalPower : Math.min(3, Math.max(1, boss.level));
      const extraShots = power - 1;
      const speedScale =
        1 + Math.max(0, boss.level - 1) * 0.1 + (boss.final ? this.corruption * 0.16 : 0);
      const ox = origin.x;
      const oy = origin.y;

      const shoot = (kind, { speed = 290, spread = 0, dx = 0, dy = 0, gravity = 0, ...rest }) => {
        const fromX = ox + dx;
        const fromY = oy + dy;
        const angle = Math.atan2(target.y - fromY, target.x - fromX) + spread;
        this.addBossHazard(kind, {
          x: fromX,
          y: fromY,
          originX: fromX,
          originY: fromY,
          vx: Math.cos(angle) * speed * speedScale,
          vy: Math.sin(angle) * speed * speedScale,
          gravity,
          damage: boss.damage,
          color: boss.color,
          ...rest,
        });
      };

      const fanSpreads = (count, step) =>
        Array.from({ length: count }, (_, index) =>
          count === 1 ? 0 : (index - (count - 1) / 2) * step,
        );

      switch (boss.type) {
        case 'skull': {
          for (const spread of fanSpreads(1 + extraShots, 0.16)) {
            shoot('skullBolt', { speed: 285, spread, dy: 18, w: 24, h: 24, color: '#f4e8d4' });
          }
          break;
        }
        case 'ufo': {
          const spreads = fanSpreads(1 + extraShots, 0.14);
          spreads.forEach((spread, index) => {
            shoot('plasma', {
              speed: 265,
              spread,
              dy: 10,
              w: 22,
              h: 22,
              color: index % 2 === 0 ? '#8fffe0' : '#b8ff95',
            });
          });
          break;
        }
        case 'moonLord': {
          for (const spread of fanSpreads(1 + extraShots, 0.15)) {
            shoot('moonOrb', { speed: 245, spread, dy: 22, wave: 18, w: 28, h: 28, color: '#bca0ff' });
          }
          break;
        }
        case 'blackSabbath': {
          for (const spread of fanSpreads(1 + extraShots, 0.18)) {
            shoot('blackShard', { speed: 295, spread, dy: 10, w: 22, h: 22, color: '#ffad42', spin: 4 });
          }
          break;
        }
        case 'eyeOfGod': {
          for (const spread of fanSpreads(1 + extraShots, 0.085)) {
            shoot('lightRay', { speed: 365, spread, dy: 6, w: 16, h: 16, color: '#ffe08a' });
          }
          break;
        }
        case 'skyTrumpet': {
          for (const spread of fanSpreads(1 + extraShots, 0.16)) {
            shoot('soundNote', { speed: 265, spread, dy: 32, wave: 28, w: 22, h: 22, color: '#f3c76b' });
          }
          break;
        }
        case 'megalophobia': {
          const spreads = fanSpreads(1 + extraShots, 0.2);
          for (const spread of spreads) {
            shoot('boulder', {
              speed: 285,
              spread,
              dy: 42,
              gravity: 190,
              w: 44,
              h: 44,
              color: '#7a8794',
              spin: 1.8,
            });
          }
          break;
        }
        case 'deathLaser': {
          for (const spread of fanSpreads(1 + extraShots, 0.12)) {
            shoot('lightRay', { speed: 340, spread, dy: 20, w: 20, h: 20, color: '#ff3856' });
          }
          if (power >= 2) {
            shoot('plasma', { speed: 280, spread: 0, dy: 28, w: 22, h: 22, color: '#ff6a7e' });
          }
          break;
        }
        case 'colossus': {
          for (const spread of fanSpreads(1 + extraShots, 0.16)) {
            shoot('plasma', { speed: 275, spread, dy: 26, w: 26, h: 26, color: '#b99aff' });
          }
          break;
        }
        case 'mothQueen': {
          for (const spread of fanSpreads(1 + extraShots, 0.17)) {
            shoot('plasma', { speed: 265, spread, dy: 14, w: 22, h: 22, color: spread < 0 ? '#ff86b3' : '#ffc0d6' });
          }
          if (power >= 2) shoot('soundNote', { speed: 235, spread: 0.1, dy: 24, w: 22, h: 22, color: '#ff86b3' });
          break;
        }
        case 'aegisWarden': {
          for (const spread of fanSpreads(1 + extraShots, 0.14)) {
            shoot('lightRay', { speed: 345, spread, dy: 10, w: 18, h: 18, color: '#8fd6ff' });
          }
          if (power >= 2) shoot('plasma', { speed: 250, spread: 0, dy: 30, w: 24, h: 24, color: '#b7ecff' });
          break;
        }
        case 'giantWorm': {
          for (const spread of fanSpreads(1 + extraShots, 0.2)) {
            shoot('boulder', { speed: 285, spread, dy: 14, gravity: 210, w: 28, h: 28, color: '#d9a05b' });
          }
          if (power >= 2) shoot('plasma', { speed: 235, spread: 0, dy: 30, gravity: 120, w: 24, h: 24, color: '#c78a45' });
          break;
        }
        case 'demonSummoner': {
          for (const spread of fanSpreads(1 + extraShots, 0.16)) {
            shoot('plasma', { speed: 280, spread, dy: 16, w: 22, h: 22, color: spread < 0 ? '#b78cff' : '#ff6a8e' });
          }
          if (power >= 2) shoot('soundNote', { speed: 240, spread: 0.08, dy: 22, gravity: 60, w: 22, h: 22, color: '#d8b4ff' });
          break;
        }
        case 'fleshEye':
        default: {
          const orbSpreads = fanSpreads(1 + extraShots, 0.17);
          orbSpreads.forEach((spread, index) => {
            shoot('bloodOrb', {
              speed: 275 + this.corruption * 65,
              spread,
              dy: 12,
              w: 24,
              h: 24,
              color: index % 2 === 0 ? '#ff5d6c' : '#ff7f8e',
            });
          });
          shoot('eyeball', {
            speed: 255 + this.corruption * 55,
            spread: 0.04,
            dy: 20,
            w: 26,
            h: 26,
            color: '#f0c6b8',
          });
          if (power >= 3) {
            shoot('eyeball', {
              speed: 235 + this.corruption * 45,
              spread: -0.24,
              dy: -12,
              w: 22,
              h: 22,
              color: '#e8b6a8',
            });
          }
          break;
        }
      }
      this.shake = Math.max(this.shake, 0.04);
    }

    updateBoss(dt, speed) {
      if (this.bossCooldown > 0) this.bossCooldown -= dt;
      if (this.event && this.event.type === 'bloodMoon') return;

      if (this.earlyFleshEyePending && !this.finalBossSpawned) {
        if (this.earlyWarningTimer > 0) return;
        this.earlyFleshEyePending = false;
        this.finalBossSpawned = true;
        this.boss = null;
        this.bossHazards = [];
        this.earlyCorruption = Math.max(this.earlyCorruption, 0.35);
        this.spawnBoss('fleshEye', this.bossIndex, true);
        return;
      }

      if (this.score >= CORRUPTION_START && !this.finalBossSpawned) {
        this.finalBossSpawned = true;
        this.boss = null;
        this.bossHazards = [];
        this.spawnBoss('fleshEye', this.bossIndex, true);
      } else if (
        !this.boss &&
        this.score < CORRUPTION_START &&
        this.score >= this.nextBossThreshold &&
        this.bossCooldown <= 0
      ) {
        const type = BOSS_CYCLE[this.bossIndex % BOSS_CYCLE.length];
        this.spawnBoss(type, this.bossIndex, false);
        this.bossIndex += 1;
        this.nextBossThreshold =
          this.bossIndex < BOSS_THRESHOLDS.length ? BOSS_THRESHOLDS[this.bossIndex] : Infinity;
      }

      if (!this.boss) return;
      const boss = this.boss;
      if (boss.enter < 1) {
        boss.enter = Math.min(1, boss.enter + dt / boss.enterDuration);
        if (boss.enter < 1) return;
        boss.attackTimer = Math.min(boss.attackTimer, 0.8);
      }

      boss.elapsed += dt;
      boss.debuffTimer = (boss.debuffTimer === undefined ? 2.6 : boss.debuffTimer) - dt;
      if (boss.debuffTimer <= 0) {
        boss.debuffTimer = 6.2;
        const pool = BOSS_DEBUFFS[boss.type] || [];
        if (pool.length) {
          const id = pool[(boss.debuffIndex || 0) % pool.length];
          boss.debuffIndex = (boss.debuffIndex || 0) + 1;
          this.applyDebuff(id, 4.8);
          this.ui.announcer.textContent = `${boss.name}: ${BUFF_META[id]?.label || id}`;
        }
      }
      if (boss.type === 'aegisWarden') {
        if (boss.aegisShield > 0) {
          boss.aegisShield = Math.max(0, boss.aegisShield - dt);
          if (boss.aegisShield === 0) boss.aegisCooldown = 5.4;
        } else {
          boss.aegisCooldown -= dt;
          if (boss.aegisCooldown <= 0) {
            boss.aegisShield = 1.9;
            boss.aegisCooldown = Infinity;
            const shieldPos = this.getBossPosition(boss);
            this.spawnBurst(shieldPos.x, shieldPos.y, ['#8fd6ff', '#d9f4ff', '#5f8ca8'], 16, 190);
            this.playSound('shieldBlock');
          }
        }
      }
      if (boss.type === 'mothQueen') {
        boss.mothSummonTimer -= dt;
        if (boss.mothSummonTimer <= 0 && this.moths.length < 10) {
          boss.mothSummonTimer = randomBetween(5.5, 7.5);
          this.spawnMothSwarm(randomInt(2, 3));
        }
      }
      boss.attackTimer -= dt;
      if (boss.attackTimer <= 0) {
        this.spawnBossAttack(boss);
        const levelPace = boss.final
          ? Math.max(0.58, 1 - this.corruption * 0.3)
          : Math.max(0.75, 1 - (boss.level - 1) * 0.08);
        const interval = boss.final
          ? Math.max(0.62, boss.attackInterval * levelPace)
          : Math.max(0.78, boss.attackInterval * randomBetween(0.95, 1.16) * levelPace);
        boss.attackTimer = interval;
      }
      if (boss.hp <= 0) {
        this.endBoss(true);
      } else if (!boss.final && boss.elapsed >= boss.duration) {
        this.endBoss(false);
      }
    }

    updateBossHazards(dt) {
      if (!this.bossHazards.length) return;
      const playerBoxes = this.getPlayerHitboxes();
      const windStrength = this.getWindStrength();
      for (const hazard of this.bossHazards) {
        hazard.age += dt;
        if (hazard.kind === 'boulder') {
          // 投石落地后变成沿地面朝玩家滚动的巨石，滚动约 4.5 秒后消失；不再凭空飞过玩家。
          if (!hazard.rolling) {
            hazard.vy += Math.max(420, hazard.gravity || 0) * dt;
            hazard.x += hazard.vx * dt;
            hazard.y += hazard.vy * dt;
            const floorY = this.getGroundYAt(hazard.x) - hazard.h * 0.42;
            if (hazard.y >= floorY) {
              hazard.y = floorY;
              hazard.rolling = true;
              hazard.vy = 0;
              hazard.vx = 220 * (hazard.x > this.dinoX + 28 ? -1 : 1);
              hazard.life = Math.min(hazard.life, hazard.age + 4.5);
              this.spawnDust(hazard.x, hazard.y + hazard.h * 0.3, 8);
            }
          } else {
            hazard.vx = 230 * (hazard.x > this.dinoX + 28 ? -1 : 1);
            hazard.x += hazard.vx * dt;
            hazard.y = this.getGroundYAt(hazard.x) - hazard.h * 0.42;
            hazard.rot += (hazard.vx * dt) / Math.max(8, hazard.h * 0.5);
          }
        } else {
          hazard.vy += hazard.gravity * dt;
          // 风只给弹幕一个很小的有界横向漂移，不累加到 vx，避免把 Boss 弹幕反向吹回。
          const windDrift = windStrength > 0.05 ? windStrength * 46 : 0;
          hazard.x += (hazard.vx + windDrift + Math.sin(hazard.age * 8 + hazard.phase) * hazard.wave) * dt;
          if (windDrift) hazard.y += windStrength * 9 * dt;
          hazard.y += hazard.vy * dt;
          hazard.rot += hazard.spin * dt;
        }
        const hitBox = {
          x: hazard.x - hazard.w * 0.38,
          y: hazard.y - hazard.h * 0.38,
          w: hazard.w * 0.76,
          h: hazard.h * 0.76,
        };
        if (hazard.deflected && this.boss) {
          const bossBox = this.getBossHitbox();
          if (bossBox && rectsOverlap(hitBox, bossBox)) {
            hazard.dead = true;
            this.damageBoss(hazard.deflectedDamage || hazard.damage * 1.5, hazard.x, hazard.y);
            this.spawnBurst(hazard.x, hazard.y, [hazard.color, '#8fffe0', '#f4f2ec'], 16, 220);
            this.playSound('shieldBlock');
            continue;
          }
        }
        if (!hazard.deflected && hazard.age > 0.05 && this.state === 'running') {
          if (playerBoxes.some((playerBox) => rectsOverlap(playerBox, hitBox))) {
            hazard.dead = true;
            if (this.invulnerable <= 0) {
              this.damagePlayer(hazard.damage, 'hazard', 'boss');
              if (this.state !== 'running') return;
            }
          }
        }
      }
      this.bossHazards = this.bossHazards.filter(
        (hazard) =>
          !hazard.dead &&
          hazard.age < hazard.life &&
          hazard.x > -100 &&
          hazard.x < this.view.width + 130 &&
          hazard.y < this.view.height + 120,
      );
    }

    getBossHitbox() {
      if (!this.boss) return null;
      if (this.boss.type === 'giantWorm') {
        return { x: this.view.width * 0.62 - 120, y: this.groundY * 0.66 - 72, w: 240, h: 144 };
      }
      if (this.boss.parts) {
        const pos = this.getBossPosition(this.boss);
        return { x: pos.x - 120, y: pos.y - 82, w: 240, h: 160 };
      }
      if (this.boss.final) {
        const radius = Math.min(this.groundY * 0.26, this.view.width * 0.18);
        return {
          x: this.view.width * 0.68 - radius,
          y: this.groundY * 0.36 - radius,
          w: radius * 2,
          h: radius * 2,
        };
      }
      return {
        x: this.view.width * 0.65 - 66,
        y: this.groundY * 0.26 - 62,
        w: 132,
        h: 124,
      };
    }

    explodeRocket(x, y) {
      const radius = 92;
      this.playSound('explosion');
      this.spawnBurst(x, y, ['#ffd35c', '#ff8a5c', '#f4f2ec', '#4a3a2f'], 26, 320);
      this.shake = Math.max(this.shake, 0.22);
      for (const obstacle of this.obstacles) {
        if (obstacle.type !== 'bird' || obstacle.dead) continue;
        const box = this.getObstacleVisualBox(obstacle);
        const nx = clamp(x, box.x, box.x + box.w);
        const ny = clamp(y, box.y, box.y + box.h);
        if (Math.hypot(nx - x, ny - y) <= radius) {
          obstacle.hp = (obstacle.hp ?? 1) - 3 * this.getDamageMultiplier();
          if (obstacle.hp <= 0) obstacle.dead = true;
        }
      }
      this.obstacles = this.obstacles.filter((obstacle) => !obstacle.dead);
      for (const minion of this.bossMinions || []) {
        if (!minion.dead && Math.hypot(minion.x - x, minion.y - y) <= radius + 14) this.damageBossMinion(minion, 3 * this.getDamageMultiplier(), minion.x, minion.y);
      }
      for (const hazard of this.bossHazards) {
        if (hazard.dead) continue;
        if (Math.hypot(hazard.x - x, hazard.y - y) <= radius + 10) {
          hazard.dead = true;
          this.chipBossFromHazard(hazard);
        }
      }
      this.bossHazards = this.bossHazards.filter((hazard) => !hazard.dead);
      for (const zombie of this.zombies) {
        if (zombie.dead) continue;
        if (
          Math.hypot(
            zombie.x + zombie.w / 2 - x,
            this.getGroundYAt(zombie.x + zombie.w / 2) - zombie.h / 2 - y,
          ) <= radius
        ) {
          zombie.hp -= 3 * this.getDamageMultiplier();
          if (zombie.hp <= 0) { zombie.dead = true; this.rewardZombieKill(zombie); }
        }
      }
      this.zombies = this.zombies.filter((zombie) => !zombie.dead && zombie.hp > 0);
      for (const imp of this.imps) {
        if (imp.dead) continue;
        if (Math.hypot(imp.x - x, imp.y - y) <= radius) {
          imp.hp -= 3 * this.getDamageMultiplier();
          if (imp.hp <= 0) {
            imp.dead = true;
            this.rewardImpKill(imp);
          }
        }
      }
      this.imps = this.imps.filter((imp) => !imp.dead);
      for (const armored of this.armoreds) {
        if (armored.dead) continue;
        const ax = armored.x + armored.w / 2;
        if (Math.hypot(ax - x, this.getGroundYAt(ax) - armored.h / 2 - y) <= radius) {
          armored.hp -= 3 * this.getDamageMultiplier();
          if (armored.hp <= 0) {
            armored.dead = true;
            this.rewardZombieKill(armored);
          }
        }
      }
      this.armoreds = this.armoreds.filter((armored) => !armored.dead && armored.hp > 0);
    }

    updateProjectiles(dt) {
      if (!this.projectiles.length) return;
      const projectileWind = this.getWindStrength();
      for (const projectile of this.projectiles) {
        if (projectileWind > 0.05) {
          // 迎面强风拖慢玩家远程弹道并使其略微下坠偏移。
          if (projectile.vx > 0) projectile.vx = Math.max(70, projectile.vx * (1 - projectileWind * 0.45 * dt) + projectileWind * 170 * dt);
          projectile.vy += projectileWind * 55 * dt;
        }
        projectile.vy += projectile.gravity * dt;
        projectile.x += projectile.vx * dt;
        projectile.y += projectile.vy * dt;
        projectile.rot += projectile.spin * dt;
        projectile.life -= dt;
        if (projectile.dead) continue;
        if (projectile.life <= 0) {
          if (projectile.kind === 'rocket') this.explodeRocket(projectile.x, projectile.y);
          projectile.dead = true;
          continue;
        }
        const half = projectile.kind === 'pellet' ? 4.5 : 6;
        const pbox = {
          x: projectile.x - half,
          y: projectile.y - half,
          w: half * 2,
          h: half * 2,
        };

        for (const moth of this.moths) {
          if (moth.dead) continue;
          if (rectsOverlap(pbox, { x: moth.x - 9, y: moth.y - 7, w: 18, h: 14 })) {
            moth.dead = true;
            projectile.dead = true;
            this.rewardMothKill(moth);
            this.spawnBurst(moth.x, moth.y, ['#ff5d7a', '#f4f2ec', '#ffd35c'], 9, 160);
            if (projectile.kind === 'rocket') this.explodeRocket(projectile.x, projectile.y);
            break;
          }
        }
        if (projectile.dead) continue;

        for (const minion of this.bossMinions || []) {
          if (minion.dead || !rectsOverlap(pbox, { x: minion.x - 18, y: minion.y - 18, w: 36, h: 36 })) continue;
          this.damageBossMinion(minion, (projectile.kind === 'rocket' ? 3 : 1) * this.getDamageMultiplier(), projectile.x, projectile.y);
          projectile.dead = true;
          if (projectile.kind === 'rocket') this.explodeRocket(projectile.x, projectile.y);
          break;
        }
        if (projectile.dead) continue;

        if (this.boss) {
          const bossBox = this.getBossHitbox();
          if (bossBox && rectsOverlap(pbox, bossBox)) {
            this.damageBoss(projectile.damage * this.getDamageMultiplier(), projectile.x, projectile.y);
            projectile.dead = true;
            this.spawnBurst(projectile.x, projectile.y, [this.boss.color, '#f4f2ec'], 6, 150);
            if (projectile.kind === 'rocket') {
              this.explodeRocket(projectile.x, projectile.y);
              this.shake = Math.max(this.shake, 0.2);
            }
            if (this.boss && this.boss.hp <= 0) this.endBoss(true);
            continue;
          }
        }

        for (const obstacle of this.obstacles) {
          if (obstacle.dead) continue;
          if (this.getObstacleBoxes(obstacle).some((box) => rectsOverlap(pbox, box))) {
            projectile.dead = true;
            if (obstacle.type === 'bird') {
              // 飞鸟是飞行生物，仍可被击杀；其余障碍物默认无敌。
              obstacle.hp = (obstacle.hp ?? 1) - (projectile.kind === 'rocket' ? 3 : 1) * this.getDamageMultiplier();
              this.spawnBurst(projectile.x, projectile.y, ['#f5b942', '#f4f2ec', '#ff8a5c'], 7, 150);
              if (obstacle.hp <= 0) {
                obstacle.dead = true;
                this.spawnBurst(obstacle.x + obstacle.width / 2, this.getGroundYAt(obstacle.x + obstacle.width / 2) - obstacle.height / 2, ['#dbe7ef', '#f4f2ec', '#8fffe0'], 14, 200);
              }
            } else {
              // 无敌障碍：只溅出火花，血量与存活状态不变。
              this.spawnBurst(projectile.x, projectile.y, ['#f4f2ec', '#8a96a3', '#ffd35c'], 5, 115);
            }
            if (projectile.kind === 'rocket') this.explodeRocket(projectile.x, projectile.y);
            break;
          }
        }
        if (projectile.dead) continue;

        for (const hazard of this.bossHazards) {
          if (hazard.dead) continue;
          const hbox = {
            x: hazard.x - hazard.w / 2,
            y: hazard.y - hazard.h / 2,
            w: hazard.w,
            h: hazard.h,
          };
          if (rectsOverlap(pbox, hbox)) {
            if (projectile.kind === 'knife' && !hazard.deflected && this.boss) {
              const knifeLength = Math.hypot(projectile.vx, projectile.vy) || 1;
              const reflectSpeed = Math.max(330, Math.hypot(hazard.vx, hazard.vy) * 1.3);
              hazard.vx = (projectile.vx / knifeLength) * reflectSpeed;
              hazard.vy = (projectile.vy / knifeLength) * reflectSpeed;
              hazard.gravity = 0;
              hazard.wave = 0;
              hazard.spin = 0;
              hazard.deflected = true;
              hazard.deflectedDamage = (hazard.damage || 1) * 1.5;
              hazard.life = Math.max(hazard.life, hazard.age + 4);
              hazard.color = '#8fffe0';
              hazard.age = Math.min(hazard.age, 0.06);
              projectile.dead = true;
              this.achievementStats.deflects = (this.achievementStats.deflects || 0) + 1;
              this.saveAchievementStats();
              this.spawnBurst(projectile.x, projectile.y, ['#8fffe0', '#f4f2ec', hazard.color], 12, 190);
              this.playSound('shieldBlock');
              break;
            }
            hazard.dead = true;
            this.chipBossFromHazard(hazard);
            projectile.dead = true;
            this.spawnBurst(projectile.x, projectile.y, [hazard.color, '#f4f2ec'], 7, 160);
            if (projectile.kind === 'rocket') this.explodeRocket(projectile.x, projectile.y);
            break;
          }
        }
        if (projectile.dead) continue;

        for (const imp of this.imps) {
          if (imp.dead) continue;
          if (rectsOverlap(pbox, { x: imp.x - 12, y: imp.y - 10, w: 24, h: 20 })) {
            imp.hp -= (projectile.kind === 'rocket' ? 3 : 1) * this.getDamageMultiplier();
            projectile.dead = true;
            this.spawnBurst(imp.x, imp.y, ['#ffb347', '#ff6f61', '#f4f2ec'], 9, 165);
            if (imp.hp <= 0) {
              imp.dead = true;
              this.rewardImpKill(imp);
            }
            if (projectile.kind === 'rocket') this.explodeRocket(projectile.x, projectile.y);
            break;
          }
        }
        if (projectile.dead) continue;

        for (const armored of this.armoreds) {
          if (armored.dead) continue;
          const groundY = this.getGroundYAt(armored.x + armored.w / 2);
          const abox = { x: armored.x + 2, y: groundY - armored.h, w: armored.w - 4, h: armored.h };
          if (!rectsOverlap(pbox, abox)) continue;
          projectile.dead = true;
          if (armored.shieldHp > 0 && projectile.vx > 0) {
            // 正面护盾挡下飞行物；绕后 / 近战 / 清除技能才能直接伤到本体。
            armored.shieldHp = Math.max(0, armored.shieldHp - (projectile.kind === 'rocket' ? 2 : 1));
            this.spawnBurst(projectile.x, projectile.y, ['#8fd6ff', '#d9f4ff', '#5f8ca8'], 10, 180);
            this.playSound('shieldBlock');
            if (armored.shieldHp === 0) {
              this.spawnBurst(armored.x + 10, groundY - armored.h / 2, ['#8fd6ff', '#f4f2ec'], 14, 220);
            }
          } else {
            armored.hp -= (projectile.kind === 'rocket' ? 3 : 1) * this.getDamageMultiplier();
            this.spawnBurst(projectile.x, projectile.y, ['#7c9a74', '#8c1d2b', '#f4f2ec'], 8, 160);
            if (armored.hp <= 0) {
              armored.dead = true;
              this.rewardZombieKill(armored);
            }
          }
          if (projectile.kind === 'rocket') this.explodeRocket(projectile.x, projectile.y);
          break;
        }
        if (projectile.dead) continue;

        for (const zombie of this.zombies) {
          if (zombie.dead) continue;
          const zbox = {
            x: zombie.x + 1,
            y: this.getGroundYAt(zombie.x + zombie.w / 2) - zombie.h,
            w: zombie.w - 2,
            h: zombie.h,
          };
          if (rectsOverlap(pbox, zbox)) {
            zombie.hp -= (projectile.kind === 'rocket' ? 3 : 1) * this.getDamageMultiplier();
            projectile.dead = true;
            this.spawnBurst(projectile.x, projectile.y, ['#7c9a74', '#8c1d2b', '#f4f2ec'], 8, 160);
            if (zombie.hp <= 0) { zombie.dead = true; this.rewardZombieKill(zombie); }
            if (projectile.kind === 'rocket') this.explodeRocket(projectile.x, projectile.y);
            break;
          }
        }
      }

      this.projectiles = this.projectiles.filter(
        (p) =>
          !p.dead &&
          p.life > 0 &&
          p.x > -120 &&
          p.x < this.view.width + 160 &&
          p.y > -160 &&
          p.y < this.view.height + 130,
      );
      if (this.obstacles.some((obstacle) => obstacle.dead)) {
        this.obstacles = this.obstacles.filter((obstacle) => !obstacle.dead);
      }
      if (this.bossHazards.some((hazard) => hazard.dead)) {
        this.bossHazards = this.bossHazards.filter((hazard) => !hazard.dead);
      }
      if (this.zombies.some((zombie) => zombie.dead || zombie.hp <= 0)) {
        this.zombies = this.zombies.filter((zombie) => !zombie.dead && zombie.hp > 0);
      }
      if (this.imps.some((imp) => imp.dead || imp.hp <= 0)) {
        this.imps = this.imps.filter((imp) => !imp.dead && imp.hp > 0);
      }
      if (this.armoreds.some((armored) => armored.dead || armored.hp <= 0)) {
        this.armoreds = this.armoreds.filter((armored) => !armored.dead && armored.hp > 0);
      }
      if (this.moths.some((moth) => moth.dead)) {
        this.moths = this.moths.filter((moth) => !moth.dead);
      }
    }

    // ── 主循环与更新 ───────────────────────────────────────────────────────

    triggerMeteorShower() {
      this.meteorBurstLeft = Math.max(this.meteorBurstLeft, randomInt(5, 9));
      this.meteorBurstGap = 0;
      this.spawnMeteor(1);
    }

    spawnMeteor(count = 1) {
      for (let i = 0; i < count; i += 1) {
        const angle = randomBetween(2.15, 2.58);
        const speed = randomBetween(330, 520);
        const life = randomBetween(0.65, 1.05);
        this.meteors.push({
          x: randomBetween(this.view.width * 0.28, this.view.width * 1.04),
          y: randomBetween(-30, Math.max(46, this.groundY * 0.32)),
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life,
          maxLife: life,
          length: randomBetween(26, 64),
          color: Math.random() < 0.35 ? '#9ed8ff' : Math.random() < 0.25 ? '#ffe6a8' : '#f4f2ec',
        });
      }
    }

    updateSky(dt) {
      this.meteorShowerTimer -= dt;
      if (this.meteorShowerTimer <= 0) {
        this.meteorShowerTimer = randomBetween(9, 17);
        this.triggerMeteorShower();
      }
      this.meteorTimer -= dt;
      if (this.meteorTimer <= 0) {
        this.spawnMeteor(1);
        this.meteorTimer = randomBetween(2.2, 5.2);
      }
      if (this.meteorBurstLeft > 0) {
        this.meteorBurstGap -= dt;
        if (this.meteorBurstGap <= 0) {
          this.spawnMeteor(1);
          this.meteorBurstLeft -= 1;
          this.meteorBurstGap = randomBetween(0.08, 0.22);
        }
      }
      for (const meteor of this.meteors) {
        meteor.x += meteor.vx * dt;
        meteor.y += meteor.vy * dt;
        meteor.life -= dt;
      }
      this.meteors = this.meteors.filter(
        (meteor) => meteor.life > 0 && meteor.x > -140 && meteor.y < this.view.height + 60,
      );
    }

    loop(timestamp) {
      // 锁 60 FPS：高刷新率屏幕（120/144Hz）下按相位累积跳过多余 rAF 帧，平均稳定在 60 帧/秒。
      const frameMs = 1000 / (this.targetFps || TARGET_FPS);
      if (!Number.isFinite(this._frameClock)) this._frameClock = timestamp - frameMs;
      const sinceFrame = timestamp - this._frameClock;
      if (sinceFrame < frameMs - 0.75) {
        this.frameRequest = requestAnimationFrame((time) => this.loop(time));
        return;
      }
      this._frameClock = timestamp - (((sinceFrame % frameMs) + frameMs) % frameMs);
      const elapsed = (timestamp - this.lastTime) / 1000;
      const dt = clamp(Number.isFinite(elapsed) ? elapsed : 0, 0, 0.05);
      this.lastTime = timestamp;
      // 性能自适应：持续统计帧耗时，卡顿时降低鱼眼采样条带与关闭额外柔化，平稳后再恢复画质。
      if (Number.isFinite(elapsed) && elapsed > 0 && elapsed < 0.25) {
        this.frameTimeAvg = this.frameTimeAvg * 0.92 + elapsed * 1000 * 0.08;
        const nextLow = this.lowFxMode ? this.frameTimeAvg > 22 : this.frameTimeAvg > 34;
        if (nextLow !== this.lowFxMode) this.lowFxMode = nextLow;
      }
      this.logicalClock += dt;
      this.skinPulse = Math.max(0, this.skinPulse - dt);
      this.updateSky(dt);

      if (this.state === 'running') {
        this.update(dt);
      } else if (this.state === 'over') {
        this.overTime += dt;
        this.updateParticles(dt);
        this.shake = Math.max(0, this.shake - dt);
        this.damageFlash = Math.max(0, this.damageFlash - dt * 2.6);
        this.flash = Math.max(0, this.flash - dt * 3.8);
        this.hitPulse = Math.max(0, (this.hitPulse || 0) - dt);
        this.playerHitFlash = Math.max(0, (this.playerHitFlash || 0) - dt);
        this.weaponKickTimer = Math.max(0, (this.weaponKickTimer || 0) - dt);
      }

      // 暂停/打开菜单时画布内容静止：只绘制第一帧，其余帧直接跳过昂贵的鱼眼和全屏合成。
      if (this.state === 'paused' && this._pausedFrameDrawn) {
        this.frameRequest = requestAnimationFrame((time) => this.loop(time));
        return;
      }
      this.render();
      if (this.state === 'paused') this._pausedFrameDrawn = true;
      this.frameRequest = requestAnimationFrame((time) => this.loop(time));
    }

    update(dt) {
      this.runTime += dt;
      this.invulnerable = Math.max(0, this.invulnerable - dt);
      this.damageFlash = Math.max(0, this.damageFlash - dt * 2.6);
      this.flash = Math.max(0, this.flash - dt * 3.8);
      this.hitPulse = Math.max(0, (this.hitPulse || 0) - dt);
      this.playerHitFlash = Math.max(0, (this.playerHitFlash || 0) - dt);
      this.weaponKickTimer = Math.max(0, (this.weaponKickTimer || 0) - dt);
      this.slowTimer = Math.max(0, this.slowTimer - dt);
      this.hasteTimer = Math.max(0, this.hasteTimer - dt);
      this.magnetTimer = Math.max(0, this.magnetTimer - dt);
      this.shieldTimer = Math.max(0, this.shieldTimer - dt);
      this.powerTimer = Math.max(0, this.powerTimer - dt);
      this.jumpBoostTimer = Math.max(0, this.jumpBoostTimer - dt);
      this.summonBuffTimer = Math.max(0, (this.summonBuffTimer || 0) - dt);
      if (this.scoreSurgeTimer > 0) {
        this.scoreSurgeTimer = Math.max(0, this.scoreSurgeTimer - dt);
        if (this.scoreSurgeTimer <= 0) this.scoreSurgeStacks = 0;
      }
      this.updateMana(dt);
      this.whipCooldown = Math.max(0, this.whipCooldown - dt);
      for (const id of Object.keys(this.magicCooldowns)) {
        this.magicCooldowns[id] = Math.max(0, (this.magicCooldowns[id] || 0) - dt);
      }
      if (this.whipSlash) {
        this.whipSlash.t += dt;
        if (this.whipSlash.t >= this.whipSlash.duration) this.whipSlash = null;
      }
      this.teleportCooldown = Math.max(0, this.teleportCooldown - dt);
      this.skillCooldown = Math.max(0, this.skillCooldown - dt);
      // 长按左键：所有远程武器自动连发；回旋镖按住则蓄力，满蓄力/松开才出手，同时只能飞一个。
      if (this.pointerFiring && this.state === 'running' && this.pointerTarget && this.pointerTarget.clientX !== null) {
        if (this.weapon === 'boomerang') {
          if (this.boomerangOwned && !this.boomerang) {
            this.boomerangCharge = Math.min(BOOMERANG_MAX_CHARGE, (this.boomerangCharge || 0) + dt);
            if (this.boomerangCharge >= BOOMERANG_MAX_CHARGE) {
              if (this.throwBoomerangAtClient(this.pointerTarget.clientX, this.pointerTarget.clientY, this.boomerangCharge)) {
                this.boomerangCharge = 0;
              }
            }
          }
        } else {
          this.autoFireTimer -= dt;
          if (this.autoFireTimer <= 0) {
            this.fireWeaponAt(this.pointerTarget.clientX, this.pointerTarget.clientY);
            this.autoFireTimer = 0.16;
          }
        }
      } else {
        this.autoFireTimer = Math.max(0, this.autoFireTimer - dt);
      }
      if (this.truckActive) {
        this.truckTimer -= dt;
        if (this.truckTimer <= 0) this.endTruck(false);
      }
      for (const id of Object.keys(this.debuffs)) {
        this.debuffs[id] = Math.max(0, (this.debuffs[id] || 0) - dt);
        if (this.debuffs[id] <= 0) delete this.debuffs[id];
      }
      if (this.debuffs.poison > 0) {
        this.poisonAcc = (this.poisonAcc || 0) + dt;
        if (this.poisonAcc >= 0.9) {
          this.poisonAcc = 0;
      this.scoreSurgeStacks = 0;
      this.scoreSurgeTimer = 0;
          this.hp = Math.max(0, this.hp - 1);
          this.playerHitFlash = 0.18;
          this.spawnBurst(this.dinoX + 28, this.getDinoGroundY() - 42 - this.dino.rise, ['#79d68f', '#b6ff6a', '#3a7a33'], 10, 150);
          this.playSound('hurt');
          this.syncStatusHud();
          if (this.hp <= 0) { this.gameOver(); return; }
        }
      } else {
        this.poisonAcc = 0;
      this.scoreSurgeStacks = 0;
      this.scoreSurgeTimer = 0;
      }
      const confusedNow = this.debuffs.confusion > 0;
      if (confusedNow !== Boolean(this._wasConfused)) {
        this._wasConfused = confusedNow;
        document.documentElement.classList.toggle('is-confused', confusedNow);
      }
      this.syncBuffHud();
      this.slashCooldown = Math.max(0, this.slashCooldown - dt);
      if (this.slash) {
        this.slash.t += dt;
        if (this.slash.t >= this.slash.duration) this.slash = null;
      }

      // 有规律的周期速度波：12 秒一轮，速度在 ×0.82 到 ×1.18 之间平滑加快/减慢。
      const speedWave = 1 + 0.18 * Math.sin((this.runTime * Math.PI * 2) / 12);
      this.speedWave = speedWave;
      const speedMultiplier = this.getWorldSpeedMultiplier() * speedWave;
      const speed = this.pace * this.speedFactor * speedMultiplier;
      this.currentSpeed = speed;
      this.motionBlurAmount = clamp((speed - 450) / 550, 0, 1) * 0.6 + (this.hasteTimer > 0 ? 0.22 : 0);
      this.pace = Math.min(MAX_PACE, this.pace + PACE_ACCELERATION * dt);
      this.distance += speed * dt;
      const surgeStacks = this.scoreSurgeTimer > 0 ? Math.max(0, this.scoreSurgeStacks || 0) : 0;
      const surgeMultiplier = (surgeStacks > 0 ? 1 + 0.6 * surgeStacks + 0.18 * surgeStacks * surgeStacks + 0.012 * surgeStacks * surgeStacks * surgeStacks : 1) * (CHARACTERS[this.characterId]?.score || 1);
      this.scoreFloat = Math.min(
        MAX_SCORE,
        this.scoreFloat + this.pace * speedMultiplier * SCORE_PER_PACE_SECOND * surgeMultiplier * dt,
      );
      this.shake = Math.max(0, this.shake - dt);

      const nextScore = Math.floor(this.scoreFloat);
      if (nextScore !== this.score) {
        this.score = Math.min(MAX_SCORE, nextScore);
        if (this.score > this.baselineHigh) this.newRecord = true;
        const milestone = Math.floor(this.score / 100);
        if (milestone > this.lastMilestone) {
          this.lastMilestone = milestone;
          this.flashMilestone();
        }
        this.updateScoreDisplay();
      }

      let corruption = 0;
      if (this.score >= CORRUPTION_START) {
        corruption = clamp(
          (this.score - CORRUPTION_START) / (MAX_SCORE - CORRUPTION_START),
          0,
          1,
        );
      }
      if (this.earlyWarningTimer > 0) {
        this.earlyWarningTimer = Math.max(0, this.earlyWarningTimer - dt);
        this.earlyCorruption = Math.min(0.45, this.earlyCorruption + dt * 0.11);
        this.shake = Math.max(this.shake, 0.1);
      }
      this.corruption = Math.max(corruption, this.earlyCorruption);
      this.updateCorruptionVisuals();
      if (this.score >= MAX_SCORE) {
        this.finishAtMaxScore();
        return;
      }

      this.updateBoss(dt, speed);
      this.updateBossMinions(dt);
      this.updateDino(dt, speed);
      this.updateObstacles(dt, speed);
      this.updatePickups(dt, speed);
      this.updateGroundHazards(dt, speed);
      this.updateZombies(dt);
      this.updateMoths(dt);
      this.updateImps(dt, speed);
      this.updateArmoreds(dt);
      this.updateSummoners(dt);
      this.updateDrops(dt, speed);
      this.updateManholes(dt, speed);
      this.updateProjectiles(dt);
      this.updateBoomerang(dt);
      this.updateBossHazards(dt);
      this.updateEvent(dt, speed);
      this.updateParticles(dt);
      this.updateEnvironment(dt, speed);

      if (this.state !== 'running') return;
      if (this.distance >= this.nextSpawnAt) {
        const bossFight = Boolean(this.boss);
        if (bossFight && Math.random() > 0.06) {
          // Boss 战期间几乎停止普通障碍，把空间留给弹幕、回血和武器补给。
          this.nextSpawnAt = this.distance + speed * randomBetween(0.45, 0.8);
        } else if (!bossFight && this.score >= 110 && Math.random() < 0.12) {
          this.spawnImpPack();
          this.nextSpawnAt = this.distance + speed * randomBetween(1.2, 1.75);
        } else if (!bossFight && this.score >= 190 && Math.random() < 0.10) {
          this.spawnArmoredZombie();
          this.nextSpawnAt = this.distance + speed * randomBetween(1.3, 1.85);
        } else if (!bossFight && this.score >= 50 && Math.random() < 0.15) {
          this.spawnMothSwarm();
          this.nextSpawnAt = this.distance + speed * randomBetween(1.2, 1.8);
        } else {
          const obstacle = this.spawnObstacle();
          if (!bossFight && Math.random() < 0.005) this.spawnManhole();
          const breathe = Math.random() < 0.22 ? randomBetween(0.3, 0.65) : 0;
          const seaBirds = Boolean(
            this.event &&
              this.event.type === 'sea' &&
              !this.event.leaving &&
              obstacle.type === 'bird',
          );
          this.nextSpawnAt =
            this.distance +
            obstacle.width +
            speed *
              (randomBetween(
                seaBirds ? 0.52 : bossFight ? 1.3 : OBSTACLE_GAP_MIN_SECONDS,
                seaBirds ? 0.86 : bossFight ? 1.8 : OBSTACLE_GAP_MAX_SECONDS,
              ) +
                breathe);
        }
      }
      this.cleanupOffscreenStuff(dt);
      this.resolveEnemyHitFeedback();
      this.checkCollisions();
    }

    getRoofGeometry(obstacle) {
      if (!obstacle || obstacle.dead) return null;
      if (obstacle.type === 'carTruck') {
        return {
          x: obstacle.x + obstacle.width * 0.3 + 2,
          w: obstacle.width * 0.67 - 6,
          rise: obstacle.height - 5,
        };
      }
      if (obstacle.type === 'carVan') {
        return {
          x: obstacle.x + obstacle.width * 0.12 + 2,
          w: obstacle.width * 0.74 - 4,
          rise: obstacle.height - 2,
        };
      }
      return null;
    }

    isStandingOnRoof(obstacle) {
      const roof = this.getRoofGeometry(obstacle);
      if (!roof) return false;
      const centerX = this.dinoX + 30;
      return centerX >= roof.x + 2 && centerX <= roof.x + roof.w - 2;
    }

    findRoofLanding(previousRise, nextRise) {
      if (this.dino.vy > 0) return null;
      const dinoGroundY = this.getDinoGroundY();
      const previousFeetY = dinoGroundY - previousRise;
      const nextFeetY = dinoGroundY - nextRise;
      for (const obstacle of this.obstacles) {
        if (obstacle.dead || !ROOF_TYPES.includes(obstacle.type)) continue;
        const roof = this.getRoofGeometry(obstacle);
        if (!roof) continue;
        const centerX = this.dinoX + 30;
        if (centerX < roof.x + 3 || centerX > roof.x + roof.w - 3) continue;
        const roofTopY = this.getGroundYAt(obstacle.x + obstacle.width / 2) - roof.rise;
        if (previousFeetY <= roofTopY + 2 && nextFeetY >= roofTopY - 2) return obstacle;
      }
      return null;
    }

    findSofaBounce(previousRise, nextRise) {
      if (this.dino.vy > 0) return null;
      const dinoGroundY = this.getDinoGroundY();
      const previousFeetY = dinoGroundY - previousRise;
      const nextFeetY = dinoGroundY - nextRise;
      const centerX = this.dinoX + 30;
      for (const obstacle of this.obstacles) {
        if (obstacle.dead || obstacle.type !== 'sofa') continue;
        const top = this.getGroundYAt(obstacle.x + obstacle.width / 2) - obstacle.height;
        if (centerX < obstacle.x + 6 || centerX > obstacle.x + obstacle.width - 6) continue;
        if (previousFeetY <= top + 2 && nextFeetY >= top - 2) return obstacle;
      }
      return null;
    }

    updateDino(dt, speed) {
      const dino = this.dino;
      dino.runClock += dt * (this.pace / START_PACE);
      dino.jumpBuffer = Math.max(0, dino.jumpBuffer - dt);
      const dinoGroundY = this.getDinoGroundY();

      if (dino.airborne) {
        const previousRise = dino.rise;
        const gravityMultiplier = (dino.duckHeld ? 2.25 : 1) * this.getGravityMultiplier();
        dino.vy -= GRAVITY * gravityMultiplier * dt;
        if (dino.duckHeld) {
          // 空中按住 S / ↓：额外向下加速度，越坠越快，但有终端速度限制。
          dino.vy -= 3500 * dt;
          dino.vy = Math.max(dino.vy, -2000);
        }
        dino.rise += dino.vy * dt;
        dino.ducking = false;
        dino.onRoof = false;
        dino.platformObstacle = null;

        const sofa = this.findSofaBounce(previousRise, dino.rise);
        if (sofa) {
          const sofaTopY = this.getGroundYAt(sofa.x + sofa.width / 2) - sofa.height;
          dino.rise = Math.max(0, dinoGroundY - sofaTopY);
          dino.vy = JUMP_VELOCITY * 1.12;
          dino.airborne = true;
          dino.onRoof = false;
          dino.platformObstacle = null;
          dino.airJumps = Math.max(1, dino.airJumps);
          dino.ducking = false;
          dino.duckHeld = false;
          this.shake = Math.max(this.shake, 0.06);
          this.spawnBurst(
            this.dinoX + 28,
            sofaTopY,
            ['#ffd35c', '#f4f2ec', '#965562'],
            14,
            190,
          );
          this.playSound('sofaBounce');
        } else if (dino.rise <= 0) {
          dino.rise = 0;
          dino.vy = 0;
          dino.airborne = false;
          dino.airJumps = 0;
          this._lastGroundedY = dinoGroundY;
          this.shake = Math.max(this.shake, 0.05);
          this.spawnDust(this.dinoX + 21, dinoGroundY, 4);
          if (dino.jumpBuffer > 0) {
            dino.jumpBuffer = 0;
            this.performJump();
          }
        } else if (dino.vy <= 0) {
          const platform = this.findRoofLanding(previousRise, dino.rise);
          if (platform) {
            const roof = this.getRoofGeometry(platform);
            const roofTopY = this.getGroundYAt(platform.x + platform.width / 2) - roof.rise;
            dino.rise = Math.max(0, dinoGroundY - roofTopY);
            dino.vy = 0;
            dino.airborne = false;
            dino.airJumps = 0;
            dino.onRoof = true;
            dino.platformObstacle = platform;
            this.shake = Math.max(this.shake, 0.035);
            this.spawnDust(this.dinoX + 28, roofTopY, 3);
            if (dino.jumpBuffer > 0) {
              dino.jumpBuffer = 0;
              this.performJump();
            }
          }
        }
      } else if (dino.onRoof) {
        const platform = dino.platformObstacle;
        if (
          platform &&
          !platform.dead &&
          this.obstacles.includes(platform) &&
          this.isStandingOnRoof(platform)
        ) {
          const roof = this.getRoofGeometry(platform);
          const roofTopY = this.getGroundYAt(platform.x + platform.width / 2) - roof.rise;
          dino.rise = Math.max(0, dinoGroundY - roofTopY);
          dino.vy = 0;
          dino.ducking = dino.duckHeld;
          dino.airJumps = 0;
          if (dino.jumpBuffer > 0) {
            dino.jumpBuffer = 0;
            this.performJump();
          }
        } else {
          dino.onRoof = false;
          dino.platformObstacle = null;
          dino.airborne = true;
          dino.vy = 0;
        }
      } else {
        const lastGroundY = typeof this._lastGroundedY === 'number' ? this._lastGroundedY : dinoGroundY;
        const suddenDrop = dinoGroundY - lastGroundY;
        if (suddenDrop > 28) {
          // 单向悬崖：地面瞬间降低时不是贴地瞬移，而是从原高度自由下落，落地无伤害。
          dino.airborne = true;
          dino.rise = Math.min(240, suddenDrop);
          dino.vy = 0;
          dino.airJumps = 1;
          dino.ducking = false;
          dino.duckHeld = false;
          dino.onRoof = false;
          dino.platformObstacle = null;
        } else {
          dino.rise = 0;
          dino.vy = 0;
          dino.ducking = dino.duckHeld;
          dino.airJumps = 0;
          if (dino.jumpBuffer > 0) {
            dino.jumpBuffer = 0;
            this.performJump();
          }
        }
        this._lastGroundedY = dinoGroundY;
      }

      if (this.state === 'running' && !dino.airborne) {
        dino.dustTimer -= dt;
        if (dino.dustTimer <= 0) {
          this.spawnDust(this.dinoX + 15, dinoGroundY - dino.rise - 1, dino.onRoof ? 2 : 1);
          dino.dustTimer = 0.18;
        }
      }
      if (this.state === 'running' && speed > 600 && Math.random() < dt * 5) {
        this.spawnDust(
          this.dinoX + 8,
          dinoGroundY - dino.rise - randomBetween(2, 8),
          1,
        );
      }
    }

    updateObstacles(dt, speed) {
      for (const obstacle of this.obstacles) {
        // 额外速度与主速度同倍率缩放；这样用 extraSpeed=-pace 固定在屏幕上的货车顶不会被速度波带跑。
        const extra = (obstacle.extraSpeed || 0) * this.speedFactor * (this.speedWave || 1) * this.getWorldSpeedMultiplier();
        obstacle.x -= (speed + extra) * dt;
        if (obstacle.type === 'bird') obstacle.animClock += dt;
      }
      this.obstacles = this.obstacles.filter(
        (obstacle) => !obstacle.dead && obstacle.x + obstacle.width > -48,
      );
    }

    updateEnvironment(dt, speed) {
      for (const cloud of this.clouds) {
        cloud.x -= speed * cloud.speed * dt;
        if (cloud.x + 28 * cloud.scale < -24) {
          cloud.x = this.view.width + randomBetween(20, 140);
          cloud.yRatio = randomBetween(0.06, 0.56);
          cloud.scale = randomBetween(1.3, 2.25);
          cloud.alpha = randomBetween(0.68, 0.95);
        }
      }
      for (const mark of this.groundMarks) {
        mark.x -= speed * dt;
        if (mark.x + mark.w < 0) {
          mark.x = this.view.width + randomBetween(10, 130);
          mark.offsetY = randomBetween(8, 31);
          mark.w = randomBetween(2, 9);
          mark.h = randomBetween(1, 2.2);
          mark.tone = Math.random() > 0.45 ? 'a' : 'b';
        }
      }
    }

    pickObstacleType() {
      const choices = SPAWN_TABLE.map((entry) => ({ ...entry }));
      if (this.score >= 260 && this.lastObstacleType !== 'bird') {
        choices.push({ type: 'bird', weight: 10 });
      }
      const total = choices.reduce((sum, entry) => sum + entry.weight, 0);
      let roll = Math.random() * total;
      for (const entry of choices) {
        roll -= entry.weight;
        if (roll <= 0) return entry.type;
      }
      return 'cactusSmall';
    }

    spawnObstacle(forcedType = null) {
      let type = forcedType;
      const cityActive = Boolean(
        this.event && this.event.type === 'city' && !this.event.leaving,
      );
      const graveyardActive = Boolean(
        this.event && this.event.type === 'graveyard' && !this.event.leaving,
      );
      const seaActive = Boolean(this.event && this.event.type === 'sea' && !this.event.leaving);
      const houseActive = Boolean(
        this.event && this.event.type === 'house' && !this.event.leaving,
      );
      if (!type) {
        if (houseActive) {
          type = HOUSE_TYPES[Math.floor(Math.random() * HOUSE_TYPES.length)];
        } else if (seaActive) {
          type =
            Math.random() < 0.05
              ? CAR_TYPES[Math.floor(Math.random() * CAR_TYPES.length)]
              : 'bird';
        } else if (cityActive) {
          type = CAR_TYPES[Math.floor(Math.random() * CAR_TYPES.length)];
        } else if (graveyardActive && Math.random() < 0.62) {
          type = GRAVE_TYPES[Math.floor(Math.random() * GRAVE_TYPES.length)];
        } else {
          type = this.pickObstacleType();
        }
      }
      this.lastObstacleType = type;
      const def = OBSTACLE_DEFS[type];
      this.markSeen('obstacles', type);
      const baseHp =
        type === 'carTruck'
          ? 3
          : type === 'carVan' || type === 'carSedan' || type === 'cactusLargeDouble' || type === 'bird'
            ? 2
            : 1;
      const clearance = Math.max(150, this.pace * this.speedFactor * 0.72);
      let spawnX = this.view.width + randomBetween(46, 78);
      for (const other of this.obstacles) {
        if (other.dead) continue;
        const right = other.x + other.width;
        if (right > this.view.width - 60) {
          spawnX = Math.max(spawnX, right + clearance + randomBetween(0, 28));
        }
      }
      // 地面井盖也是实体机关：生成新障碍时主动避开，避免仙人掌等压在井盖上。
      for (const manhole of this.manholes) {
        if (manhole.dead || manhole.used) continue;
        if (spawnX + def.width > manhole.x - 46 && spawnX < manhole.x + manhole.width + 46) {
          spawnX = manhole.x + manhole.width + randomBetween(48, 96);
        }
      }
      const obstacle = {
        type,
        x: spawnX,
        width: def.width,
        height: def.height,
        hitboxes: def.hitboxes,
        parts: def.parts,
        extraSpeed: def.extraSpeed,
        bottomOffset: 0,
        animClock: Math.random() * 0.4,
        hp: type === 'bird' ? baseHp : Infinity,
        variant: Math.floor(Math.random() * 3),
      };

      if (type === 'bird') {
        const roll = Math.random();
        obstacle.bottomOffset = roll < 0.52 ? 40 : roll < 0.78 ? 70 : 100;
        obstacle.extraSpeed = randomBetween(14, 26);
      }
      this.obstacles.push(obstacle);
      this.nudgePickupsFromObstacle(obstacle);
      return obstacle;
    }

    getObstacleBoxes(obstacle) {
      const top =
        this.getGroundYAt(obstacle.x + obstacle.width / 2) -
        obstacle.height -
        (obstacle.bottomOffset || 0);
      return obstacle.hitboxes.map((hitbox) => ({
        x: obstacle.x + hitbox[0],
        y: top + hitbox[1],
        w: hitbox[2],
        h: hitbox[3],
      }));
    }

    getPlayerHitboxes() {
      const dino = this.dino;
      const gy = this.getDinoGroundY();
      if (this.truckActive) {
        return [{ x: this.dinoX - 18, y: gy - 62, w: 104, h: 50 }];
      }
      if (dino.airborne) {
        return [
          {
            x: this.dinoX + 15,
            y: gy - DINO_H - dino.rise + 3,
            w: 30,
            h: 43,
          },
        ];
      }
      if (dino.ducking) {
        return [{ x: this.dinoX + 11, y: gy - 25 - dino.rise, w: 49, h: 22 }];
      }
      return [
        {
          x: this.dinoX + 15,
          y: gy - DINO_H + 3 - dino.rise,
          w: 30,
          h: 43,
        },
      ];
    }

    checkCollisions() {
      if (this.truckActive) {
        this.checkTruckObstacleCollisions();
        return;
      }
      const playerBoxes = this.getPlayerHitboxes();
      for (const obstacle of this.obstacles) {
        if (obstacle.dead) continue;
        if (
          obstacle.type === 'pit' &&
          this.getObstacleBoxes(obstacle).some((box) =>
            playerBoxes.some((playerBox) => rectsOverlap(playerBox, box)),
          )
        ) {
          this.fallIntoPit(obstacle);
          return true;
        }
      }
      if (this.invulnerable > 0) return false;
      for (const obstacle of this.obstacles) {
        if (obstacle.dead || obstacle.type === 'pit') continue;
        if (this.getObstacleBoxes(obstacle).some((box) => playerBoxes.some((playerBox) => rectsOverlap(playerBox, box)))) {
          this.damagePlayer(1);
          return this.state !== 'running';
        }
      }
      return false;
    }

    checkTruckObstacleCollisions() {
      const truckBoxes = this.getPlayerHitboxes();
      for (const obstacle of this.obstacles) {
        if (obstacle.dead || obstacle.truckHit) continue;
        const boxes = this.getObstacleBoxes(obstacle);
        if (!boxes.some((box) => truckBoxes.some((truckBox) => rectsOverlap(truckBox, box)))) {
          continue;
        }
        obstacle.truckHit = true;
        const cx = obstacle.x + obstacle.width / 2;
        const cy = this.getGroundYAt(cx) - obstacle.height / 2;
        if (obstacle.type === 'bird') {
          obstacle.dead = true;
          this.spawnBurst(cx, cy, ['#ffd35c', '#f4f2ec', '#dbe7ef'], 14, 230);
          this.playSound('truckSmash');
        } else if (obstacle.type === 'pit') {
          // 大坑同样是无敌地形，不因卡车经过而消失。
          this.damageTruck(TRUCK_PIT_DAMAGE);
          this.spawnBurst(cx, cy, ['#4a4038', '#131b24', '#8fffe0', '#ff5a6e'], 20, 250);
        } else if (CAR_TYPES.includes(obstacle.type)) {
          this.damageTruck(TRUCK_CAR_DAMAGE);
          this.spawnBurst(cx, cy, ['#ffd35c', '#ff8a5c', '#f4f2ec', '#5f7380'], 22, 260);
        } else {
          this.damageTruck(8);
          this.spawnBurst(cx, cy, ['#ffd35c', '#f4f2ec', '#8fffe0', '#5f7380'], 16, 230);
          this.shake = Math.max(this.shake, 0.08);
          this.playSound('truckHit');
        }
        if (!this.truckActive) break;
      }
      this.obstacles = this.obstacles.filter((obstacle) => !obstacle.dead);
    }

    fallIntoPit(pit) {
      if (this.state !== 'running') return;
      if (this.invincibleMode) return;
      this.diedByPit = true;
      this.hp = 0;
      this.invulnerable = 0;
      this.shake = Math.max(this.shake, 0.3);
      this.spawnBurst(
        pit.x + pit.width / 2,
        this.getGroundYAt(pit.x + pit.width / 2) - 12,
        ['#4a4038', '#131b24', '#f4f2ec', '#ff5a6e'],
        18,
        220,
      );
      this.syncStatusHud();
      this.gameOver();
    }

    gameOver() {
      if (this.state !== 'running') return;
      this.playSound('death');
      this.dino.duckHeld = false;
      this.dino.ducking = false;
      this.dino.airborne = false;
      this.dino.vy = 0;
      this.shake = this.reduceMotion ? 0 : 0.24;
      this.spawnCrashParticles();
      // 死亡瞬间玩家模型隐藏，并喷出大量鲜血粒子。
      const deathX = this.dinoX + 30;
      const deathY = this.getDinoGroundY() - 38 - this.dino.rise;
      this.spawnBurst(deathX, deathY, ['#ff2847', '#d41435', '#8a0b20', '#ff8a97', '#f4f2ec'], 48, 430);
      this.spawnBurst(deathX - 8, deathY + 12, ['#ff2847', '#b10f2a', '#ff9aa5'], 24, 340);
      const cause = this.diedByPit ? 'pit' : (this.lastDamageCause || 'obstacle');
      const deathKey = {
        pit: 'pitDeaths', zombie: 'zombieDeaths', boss: 'bossDeaths', moth: 'mothDeaths', imp: 'impDeaths', obstacle: 'obstacleDeaths',
      }[cause] || 'obstacleDeaths';
      this.achievementStats[deathKey] = (this.achievementStats[deathKey] || 0) + 1;
      this.saveAchievementStats();
      this.settleRunCoins();
      this.recordRun();
      this.setLogicalState('over');
    }

    finishAtMaxScore() {
      if (this.maxedOut) return;
      this.maxedOut = true;
      this.score = MAX_SCORE;
      this.scoreFloat = MAX_SCORE;
      this.corruption = 1;
      this.updateCorruptionVisuals(true);
      this.updateScoreDisplay();
      this.settleRunCoins();
      this.recordRun();
      this.persistHistory();
      if (this.state === 'running') this.pause();
      if (typeof this.onMaxScore === 'function') this.onMaxScore();
    }

    updateCorruptionVisuals(force = false) {
      const value = clamp(this.corruption, 0, 1);
      if (!force && this._lastCorruption === value) return;
      this._lastCorruption = value;
      const root = document.documentElement;
      root.dataset.corrupt = value > 0.0001 ? 'true' : 'false';
      root.style.setProperty('--corruption', value.toFixed(3));
      root.style.setProperty('--corrupt-r', `${(value * 0.75).toFixed(2)}px`);
      root.style.setProperty('--corrupt-b', `${(-value * 0.75).toFixed(2)}px`);
    }

    // ── 粒子 ─────────────────────────────────────────────────────────────

    spawnDust(x, y, count) {
      for (let i = 0; i < count; i += 1) {
        const life = randomBetween(0.26, 0.48);
        this.particles.push({
          x: x + randomBetween(-6, 6),
          y: y - randomBetween(0, 4),
          vx: -randomBetween(18, 70),
          vy: -randomBetween(8, 42),
          gravity: 60,
          size: randomBetween(1.3, 2.8),
          color: this.gameStyle.dust,
          life,
          maxLife: life,
        });
      }
    }

    spawnCrashParticles() {
      this.spawnBurst(
        this.dinoX + 34,
        this.getDinoGroundY() - DINO_H - this.dino.rise + 22,
        this.gameStyle.crash,
        22,
        260,
      );
    }

    updateParticles(dt) {
      for (const particle of this.particles) {
        particle.vy += particle.gravity * dt;
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
        particle.life -= dt;
      }
      this.particles = this.particles.filter((particle) => particle.life > 0);
    }

    // ── 绘制、镜头、视差与崩坏合成 ─────────────────────────────────────────

    syncActiveSkin() {
      const skinId = document.documentElement.dataset.skin || 'classic';
      const custom = this.customSkins.get(skinId) || null;
      this.customSkin = custom && (!custom.characterId || custom.characterId === this.characterId) ? custom : null;
      this.skin = skinId;
      const builtin = SKIN_IDS.includes(skinId) ? skinId : 'classic';
      this.sprites = SPRITE_SETS[builtin] || SPRITE_SETS.classic;
      this.gameStyle = GAME_STYLES;
    }

    render() {
      const visuals = window.DinoVisuals;
      this.syncActiveSkin();
      const ctx = this.sceneCtx;
      const view = this.view;
      const dpr = this.pixelDpr;
      const scale = view.scale;
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.filter = 'none';
      ctx.clearRect(0, 0, view.width, view.height);
      // 命中敌怪时的轻微放大 + 抖动，给玩家清晰打击感。
      const hitZoom = 1 + (this.hitPulse > 0 ? Math.sin(clamp(this.hitPulse / 0.14, 0, 1) * Math.PI) * 0.011 : 0);
      if (hitZoom > 1.0001) {
        ctx.save();
        ctx.translate(view.width / 2, view.height / 2);
        ctx.scale(hitZoom, hitZoom);
        ctx.translate(-view.width / 2, -view.height / 2);
      }

      const shx = this.shake > 0 ? Math.sin(this.logicalClock * 173) * this.shake * 5.5 : 0;
      const shy = this.shake > 0 ? Math.cos(this.logicalClock * 211) * this.shake * 3.8 : 0;
      const swayX = Math.sin(this.logicalClock * 1.1) * 0.9;
      const swayY = Math.cos(this.logicalClock * 0.85) * 0.7;
      const jumpLift = this.dino.airborne ? this.dino.rise * 0.045 : 0;

      ctx.save();
      ctx.translate(swayX + shx, swayY + jumpLift + shy);
      const bossMood = Boolean(this.boss && this.boss.enter >= 1);
      visuals.drawStars(ctx, this);
      visuals.drawMeteors(ctx, this);
      visuals.drawParallax(ctx, this);
      visuals.drawEventBackdrop(ctx, this);
      visuals.drawWeatherBackdrop(ctx, this);
      this.drawSky(ctx);
      if (bossMood) {
        // 只用低成本混合/半透明色压背景：去饱和、轻降对比并压入 Boss 环境色；之后绘制的角色/弹幕/UI不受影响。
        ctx.save();
        ctx.globalCompositeOperation = 'saturation';
        ctx.fillStyle = '#808080';
        ctx.fillRect(-40, -40, view.width + 80, view.height + 80);
        ctx.restore();
        ctx.save();
        ctx.globalAlpha = 0.065;
        ctx.fillStyle = '#263244';
        ctx.fillRect(-40, -40, view.width + 80, view.height + 80);
        ctx.globalAlpha = 0.085;
        ctx.fillStyle = this.boss.color || '#8fd6ff';
        ctx.fillRect(-40, -40, view.width + 80, view.height + 80);
        ctx.restore();
      }
      visuals.drawBoss(ctx, this);
      visuals.drawBossMinions(ctx, this);
      this.drawGround(ctx);
      visuals.drawManholes(ctx, this);
      this.drawObstacles(ctx);
      visuals.drawPickups(ctx, this);
      visuals.drawCoinDrops(ctx, this);
      visuals.drawGroundHazards(ctx, this);
      visuals.drawZombies(ctx, this);
      visuals.drawMoths(ctx, this);
      visuals.drawImps(ctx, this);
      visuals.drawArmoreds(ctx, this);
      visuals.drawBossHazards(ctx, this);
      visuals.drawEnemyOverlays(ctx, this);
      if (this.state !== 'over') {
        this.drawPlayerTrails(ctx);
        if (this.truckActive) {
          this.drawTruck(ctx);
        } else {
          this.drawDino(ctx);
          if (this.playerHitFlash > 0) {
            // 玩家受伤时自身闪红（与全屏红闪同时生效）。
            this.drawDinoSilhouetteGhost(ctx, this.dinoX, this.getDinoGroundY() - this.dino.rise, '#ff2642', this.playerHitFlash / 0.22 * 0.6, this.dino.ducking && !this.dino.airborne);
          }
        }
      }
      if (this.state !== 'over' && this.hp > 0) {
        if (this.truckActive) this.drawTruckHealthBar(ctx);
        else this.drawPlayerHealthBar(ctx);
      }
      visuals.drawSummoners(ctx, this);
      visuals.drawPlayerProjectiles(ctx, this);
      visuals.drawBoomerang(ctx, this);
      this.drawParticles(ctx);
      if (this.state === 'running' && this.weapon === 'teleport' && this.teleportOwned && this.pointerView) {
        const anchor = this.pointerView;
        ctx.save();
        ctx.translate(anchor.x, anchor.y);
        ctx.rotate(this.logicalClock * 1.4);
        ctx.globalAlpha = 0.86;
        ctx.strokeStyle = '#8fd6ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-23, 0); ctx.lineTo(-8, 0);
        ctx.moveTo(8, 0); ctx.lineTo(23, 0);
        ctx.moveTo(0, -23); ctx.lineTo(0, -8);
        ctx.moveTo(0, 8); ctx.lineTo(0, 23);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-2, -2, 4, 4);
        ctx.restore();
      }
      visuals.drawForeground(ctx, this);
      visuals.drawWeatherForeground(ctx, this);
      visuals.drawBossBar(ctx, this);
      ctx.restore();
      if (hitZoom > 1.0001) ctx.restore();

      if (this.damageFlash > 0) {
        // 受伤红闪只染屏幕边缘，不再把整片黑色天空突然刷红；角色本身仍会闪红。
        const flashAlpha = Math.min(0.3, this.damageFlash * 0.24);
        const redEdge = ctx.createRadialGradient(view.width / 2, view.height / 2, Math.min(view.width, view.height) * 0.32, view.width / 2, view.height / 2, Math.hypot(view.width, view.height) * 0.56);
        redEdge.addColorStop(0, 'rgba(255,42,74,0)');
        redEdge.addColorStop(0.62, 'rgba(255,42,74,0)');
        redEdge.addColorStop(1, `rgba(255,42,74,${flashAlpha.toFixed(3)})`);
        ctx.fillStyle = redEdge;
        ctx.fillRect(0, 0, view.width, view.height);
      }
      if (this.flash > 0) {
        ctx.fillStyle = `rgba(210, 232, 255, ${(this.flash * 0.28).toFixed(3)})`;
        ctx.fillRect(0, 0, view.width, view.height);
      }

      this.compositeFrame();
    }

    compositeFrame() {
      const out = this.ctx;
      const width = this.canvas.width;
      const height = this.canvas.height;
      const corruption = this.corruption;
      out.save();
      out.setTransform(1, 0, 0, 1, 0, 0);
      out.globalAlpha = 1;
      out.globalCompositeOperation = 'source-over';
      out.filter = 'none';
      out.clearRect(0, 0, width, height);

      if (corruption <= 0.001) {
        // 只输出单帧场景：不再叠加整屏偏移副本（会产生重影、颜色减淡/剪贴蒙版状色漏并拖慢性能）。
        // 高速残影只保留角色身后的尾影，背景/掉落物始终保持干净稳定。
        out.drawImage(this.sceneCanvas, 0, 0);
        this.applyScreenFx(out);
        out.restore();
        return;
      }

      out.filter = `blur(${(corruption * 1.5).toFixed(2)}px)`;
      out.drawImage(this.sceneCanvas, 0, 0);
      // 故障艺术收至极细：RGB 错位满崩坏单边约 1.2dp，避免任何遮挡或眩晕。
      const shift = (0.35 + corruption * 0.85) * this.pixelDpr;
      out.globalCompositeOperation = 'screen';
      out.globalAlpha = 0.28 + corruption * 0.34;
      out.filter = `blur(${(corruption * 1.8).toFixed(2)}px) sepia(1) saturate(45) hue-rotate(-55deg)`;
      out.drawImage(this.sceneCanvas, -shift, 0);
      out.filter = `blur(${(corruption * 1.8).toFixed(2)}px) sepia(1) saturate(45) hue-rotate(145deg)`;
      out.drawImage(this.sceneCanvas, shift, 0);

      out.globalCompositeOperation = 'source-over';
      out.globalAlpha = 1;
      out.filter = 'none';
      const bands = 2 + Math.floor(corruption * 2);
      for (let i = 0; i < bands; i += 1) {
        const seed = Math.sin((this.logicalClock * 3.1 + i * 17.7) * 13.3) * 43758.5453;
        const r = seed - Math.floor(seed);
        const y = Math.floor(r * height);
        // 每一条故障带只有 2–3dp 高，极小范围轻微撕裂，不影响游戏体验。
        const bh = Math.max(1, Math.round((2 + Math.floor(r * 2)) * this.pixelDpr));
        const dx =
          Math.sin(this.logicalClock * 37 + i * 2.1) *
          corruption *
          3 *
          this.pixelDpr *
          (r > 0.5 ? 1 : -1);
        out.drawImage(this.sceneCanvas, 0, y, width, bh, dx, y, width, bh);
      }
      if (corruption > 0.35 && Math.sin(this.logicalClock * 77) > 0.82) {
        out.fillStyle = `rgba(255, 255, 255, ${(corruption * 0.06).toFixed(3)})`;
        out.fillRect(0, 0, width, height);
      }
      this.applyScreenFx(out);
      out.restore();
    }

    ensureFisheyeGl(width, height) {
      if (this.fisheyeGl === null) return null;
      if (!this.fisheyeGlCanvas) {
        try {
          const canvas = document.createElement('canvas');
          const gl = canvas.getContext('webgl', {
            alpha: false,
            antialias: false,
            premultipliedAlpha: false,
            powerPreference: 'high-performance',
            failIfMajorPerformanceCaveat: true,
            desynchronized: true,
          });
          if (!gl) {
            this.fisheyeGl = null;
            this.fisheyeBackend = 'canvas2d';
            return null;
          }
          const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
          const renderer = debugInfo ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
          if (/swiftshader|llvmpipe|software|basic render/i.test(String(renderer || ''))) {
            // 拒绝 CPU 软件光栅化的“假 WebGL”，把资源留给 Canvas2D 路径。
            this.fisheyeGl = null;
            this.fisheyeBackend = 'canvas2d';
            return null;
          }
          const compile = (type, source) => {
            const shader = gl.createShader(type);
            gl.shaderSource(shader, source);
            gl.compileShader(shader);
            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'shader');
            return shader;
          };
          const vs = compile(gl.VERTEX_SHADER, 'attribute vec2 a_pos; varying vec2 v_uv; void main(){ v_uv=a_pos*0.5+0.5; gl_Position=vec4(a_pos,0.0,1.0); }');
          const fs = compile(gl.FRAGMENT_SHADER, 'precision mediump float; varying vec2 v_uv; uniform sampler2D u_tex; uniform float u_k; void main(){ vec2 p=v_uv*2.0-1.0; float r2=dot(p,p); float scale=1.0-u_k+u_k*(r2*0.5); vec2 src=p*scale*0.5+0.5; gl_FragColor=vec4(texture2D(u_tex,clamp(src,0.0,1.0)).rgb,1.0); }');
          const program = gl.createProgram();
          gl.attachShader(program, vs);
          gl.attachShader(program, fs);
          gl.linkProgram(program);
          if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'link');
          const buffer = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
          const loc = gl.getAttribLocation(program, 'a_pos');
          gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
          const texture = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
          gl.useProgram(program);
          gl.uniform1i(gl.getUniformLocation(program, 'u_tex'), 0);
          gl.uniform1f(gl.getUniformLocation(program, 'u_k'), 0.08);
          gl.disable(gl.DEPTH_TEST);
          gl.disable(gl.BLEND);
          this.fisheyeGlCanvas = canvas;
          this.fisheyeGl = gl;
          this.fisheyeTexture = texture;
          this.fisheyeBackend = 'webgl-gpu';
        } catch {
          this.fisheyeGl = null;
          this.fisheyeBackend = 'canvas2d';
          return null;
        }
      }
      const gl = this.fisheyeGl;
      if (this.fisheyeGlCanvas.width !== width || this.fisheyeGlCanvas.height !== height) {
        this.fisheyeGlCanvas.width = width;
        this.fisheyeGlCanvas.height = height;
      }
      gl.viewport(0, 0, width, height);
      return gl;
    }

    applyWebGLFisheye(out, width, height) {
      const gl = this.ensureFisheyeGl(width, height);
      if (!gl) return false;
      gl.bindTexture(gl.TEXTURE_2D, this.fisheyeTexture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.fxCanvas);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      out.save();
      out.setTransform(1, 0, 0, 1, 0, 0);
      out.globalAlpha = 1;
      out.globalCompositeOperation = 'source-over';
      out.imageSmoothingEnabled = true;
      out.imageSmoothingQuality = 'high';
      out.drawImage(this.fisheyeGlCanvas, 0, 0);
      out.restore();
      return true;
    }

    applyScreenFx(out) {
      const width = this.canvas.width;
      const height = this.canvas.height;
      out.save();
      out.setTransform(1, 0, 0, 1, 0, 0);
      out.globalAlpha = 1;
      out.globalCompositeOperation = 'source-over';
      out.filter = 'none';
      const cx = width / 2;
      // 渲染稳定性优先：不经过额外的 WebGL 中间画布/纹理回读，统一在当前单一 2D 画布上输出。
      // 浏览器自身仍通过硬件 GPU 合成这个画布；窗口缩放、吸附 1/4 屏或 DPR 变化时不会产生
      // WebGL 缓冲尺寸不同步导致的颜色泄漏、剪贴蒙版、红闪或近景模糊丢失。
      this.fisheyeBackend = 'canvas2d';
      const distortion = 0.08; // 保留旧版参数供兼容读取，不参与软件条带变形
      // 固定密度细扫描线：不随帧率/画质切换密度，避免明暗跳动。
      out.fillStyle = 'rgba(0, 0, 0, 0.085)';
      for (let y = 0; y < height; y += 4) out.fillRect(0, y, width, 1);
      const waveY = ((this.logicalClock * 0.035) % 1) * height;
      if (!this._waveGradient) {
        this._waveGradient = out.createLinearGradient(0, -100, 0, 100);
        this._waveGradient.addColorStop(0, 'rgba(255,255,255,0)');
        this._waveGradient.addColorStop(0.5, 'rgba(180,230,255,0.09)');
        this._waveGradient.addColorStop(1, 'rgba(255,255,255,0)');
      }
      out.save();
      out.translate(0, waveY);
      out.fillStyle = this._waveGradient;
      out.fillRect(0, -100, width, 200);
      out.restore();
      const vignetteKey = `${width}x${height}`;
      if (this._vignetteKey !== vignetteKey) {
        this._vignetteKey = vignetteKey;
        this._vignette = out.createRadialGradient(cx, height / 2, Math.min(width, height) * 0.38, cx, height / 2, Math.hypot(width, height) * 0.58);
        this._vignette.addColorStop(0, 'rgba(0,0,0,0)');
        this._vignette.addColorStop(1, 'rgba(0,0,0,0.34)');
      }
      out.fillStyle = this._vignette;
      out.fillRect(0, 0, width, height);
      out.restore();
    }

    drawSky(ctx) {
      if (this.event && this.event.type === 'house') return;
      const skyHeight = Math.max(80, this.groundY - 150);
      for (const cloud of this.clouds) {
        const width = 28 * cloud.scale;
        const height = 12 * cloud.scale;
        const y = 30 + cloud.yRatio * skyHeight;
        ctx.globalAlpha = cloud.alpha * 0.85;
        ctx.drawImage(this.sprites.cloud, Math.round(cloud.x), Math.round(y), width, height);
      }
      ctx.globalAlpha = 1;
    }

    drawGround(ctx) {
      const view = this.view;
      const step = 8;
      ctx.beginPath();
      ctx.moveTo(0, view.height);
      for (let x = 0; x <= view.width + step; x += step) {
        ctx.lineTo(x, this.getGroundYAt(x) + 3);
      }
      ctx.lineTo(view.width, view.height);
      ctx.closePath();
      ctx.fillStyle = this.gameStyle.groundBand;
      ctx.fill();

      ctx.beginPath();
      for (let x = 0; x <= view.width + step; x += step) {
        const gy = this.getGroundYAt(x);
        if (x === 0) ctx.moveTo(x, gy);
        else ctx.lineTo(x, gy);
      }
      ctx.strokeStyle = this.gameStyle.ground;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'miter';
      ctx.stroke();
      ctx.globalAlpha = 0.22;
      ctx.beginPath();
      for (let x = 0; x <= view.width + step; x += step) {
        const gy = this.getGroundYAt(x) + 2;
        if (x === 0) ctx.moveTo(x, gy);
        else ctx.lineTo(x, gy);
      }
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.globalAlpha = 1;

      for (const mark of this.groundMarks) {
        const markGroundY = this.getGroundYAt(mark.x);
        ctx.fillStyle = mark.tone === 'a' ? this.gameStyle.markA : this.gameStyle.markB;
        ctx.fillRect(Math.round(mark.x), markGroundY + mark.offsetY, Math.round(mark.w), mark.h);
      }
    }

    drawObstacles(ctx) {
      const visuals = window.DinoVisuals;
      for (const obstacle of this.obstacles) {
        const dangerBox = this.getObstacleVisualBox(obstacle);
        const top =
          this.getGroundYAt(obstacle.x + obstacle.width / 2) -
          obstacle.height -
          obstacle.bottomOffset;
        const frameIndex = Math.floor((this.logicalClock + obstacle.animClock) * 7) % 2;
        const birdSprite = frameIndex === 0 ? this.sprites.birdUp : this.sprites.birdDown;
        const paintShape = (target) => {
          if (
            CAR_TYPES.includes(obstacle.type) ||
            GRAVE_TYPES.includes(obstacle.type) ||
            HOUSE_TYPES.includes(obstacle.type) ||
            obstacle.type === 'cone' ||
            obstacle.type === 'pit'
          ) {
            visuals.drawObstacle(target, this, obstacle, top);
            return;
          }
          if (obstacle.type === 'bird') {
            target.drawImage(birdSprite, Math.round(obstacle.x), Math.round(top), obstacle.width, obstacle.height);
            return;
          }
          for (const part of obstacle.parts) {
            target.drawImage(
              this.sprites[part.sprite],
              Math.round(obstacle.x + part.dx),
              Math.round(top + part.dy),
              part.w,
              part.h,
            );
          }
        };
        // 轮廓来自真实像素形状（离屏遮罩膨胀），不是包围框。
        visuals.drawDangerOutline(
          ctx,
          { x: dangerBox.x - 4, y: dangerBox.y - 4, w: dangerBox.w + 8, h: dangerBox.h + 8 },
          paintShape,
          2,
          1.0,
        );
        paintShape(ctx);
      }
    }

    drawTruck(ctx) {
      const gy = this.getDinoGroundY();
      const x = Math.round(this.dinoX - 16);
      const y = Math.round(gy - 62);
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.fillRect(x + 4, gy - 5, 100, 7);
      // 车轮与轮毂
      ctx.fillStyle = '#141920';
      ctx.fillRect(x + 8, y + 38, 24, 22);
      ctx.fillRect(x + 68, y + 38, 24, 22);
      ctx.fillStyle = '#596775';
      ctx.fillRect(x + 15, y + 46, 10, 8);
      ctx.fillRect(x + 75, y + 46, 10, 8);
      // 货厢
      ctx.fillStyle = '#7a4a2c';
      ctx.fillRect(x + 4, y + 6, 62, 38);
      ctx.fillStyle = '#a36a42';
      ctx.fillRect(x + 8, y + 10, 54, 4);
      ctx.fillRect(x + 8, y + 19, 54, 3);
      ctx.fillRect(x + 8, y + 28, 54, 3);
      ctx.fillStyle = '#4b2d1e';
      ctx.fillRect(x + 4, y + 36, 62, 4);
      // 驾驶室
      ctx.fillStyle = '#c66b3d';
      ctx.fillRect(x + 54, y + 12, 44, 32);
      ctx.fillStyle = '#dc8b58';
      ctx.fillRect(x + 58, y + 15, 32, 4);
      ctx.fillStyle = '#10202e';
      ctx.fillRect(x + 63, y + 20, 20, 14);
      ctx.fillStyle = '#8fffe0';
      ctx.fillRect(x + 66, y + 22, 4, 3);
      ctx.fillStyle = '#ffd35c';
      ctx.fillRect(x + 88, y + 28, 6, 5);
      ctx.fillStyle = '#e8ecf1';
      ctx.fillRect(x + 90, y + 19, 8, 4);
      // 保险杠、车灯与底盘
      ctx.fillStyle = '#2b313b';
      ctx.fillRect(x + 2, y + 46, 98, 5);
      ctx.fillStyle = '#ffd35c';
      ctx.fillRect(x + 93, y + 38, 7, 5);
      ctx.fillStyle = '#ff5a6e';
      ctx.fillRect(x + 2, y + 38, 6, 5);
      ctx.fillStyle = '#5f7380';
      ctx.fillRect(x + 34, y + 4, 12, 3);
      ctx.restore();
    }

    drawTruckHealthBar(ctx) {
      const gy = this.getDinoGroundY();
      const width = 70;
      const height = 5;
      const x = Math.round(this.dinoX + 26);
      const y = Math.round(gy - 78);
      const ratio = clamp(this.truckHp / TRUCK_MAX_HP, 0, 1);
      ctx.fillStyle = 'rgba(8, 12, 17, 0.85)';
      ctx.fillRect(x - 2, y - 2, width + 4, height + 4);
      ctx.fillStyle = ratio > 0.35 ? '#8fffe0' : '#ff8a5c';
      ctx.fillRect(x, y, Math.round(width * ratio), height);
      ctx.fillStyle = 'rgba(8, 12, 17, 0.55)';
      for (let i = 1; i < 5; i += 1) ctx.fillRect(x + Math.round((width * i) / 5), y, 1, height);
    }

    drawHumanCharacter(ctx, x, y, w, h, ducking) {
      const id = this.characterId;
      const main = id === 'mage' ? '#a77bff' : id === 'knight' ? '#8fa9c4' : '#ff8a5c';
      const dark = id === 'mage' ? '#3b2263' : id === 'knight' ? '#394a5e' : '#31465e';
      const run = Math.sin(this.dino.runClock * 12);
      const gy = y + h;
      const lean = ducking ? 10 : 0;
      const bodyTop = y + lean;
      const rect = (rx, ry, rw, rh, color) => { ctx.fillStyle = color; ctx.fillRect(rx, ry, rw, rh); };
      // 像素小人：头部、躯干、挥动的手臂和交替迈步的双腿。
      rect(x + w * 0.3, bodyTop + 2, w * 0.38, h * 0.26, '#f2c8a0');
      rect(x + w * 0.29, bodyTop, w * 0.4, h * 0.09, id === 'knight' ? '#c8d6e0' : id === 'mage' ? '#d9b8ff' : '#2d2a35');
      rect(x + w * 0.38, bodyTop + h * 0.13, 4, 4, '#1b2028');
      rect(x + w * 0.2, bodyTop + h * 0.27, w * 0.58, h * 0.38, main);
      rect(x + w * 0.28, bodyTop + h * 0.33, w * 0.42, 5, id === 'knight' ? '#d6e4f0' : '#f4f2ec');
      rect(x + w * 0.74, bodyTop + h * 0.32 + run * 4, w * 0.2, h * 0.27, dark);
      rect(x + w * 0.28, gy - h * 0.34, w * 0.19, h * 0.34 + run * 2, dark);
      rect(x + w * 0.52, gy - h * 0.34, w * 0.19, h * 0.34 - run * 2, dark);
      rect(x + w * 0.22, gy - 4, w * 0.29, 4, '#111820');
      rect(x + w * 0.5, gy - 4, w * 0.29, 4, '#111820');
    }

    drawDino(ctx) {
      const dino = this.dino;
      const dinoGroundY = this.getDinoGroundY();
      const pulseOffset = this.skinPulse > 0 ? -Math.sin((this.skinPulse / 0.45) * Math.PI) * 8 : 0;
      const flicker =
        this.invulnerable > 0 && Math.floor(this.logicalClock * 18) % 2 === 0 ? 0.35 : 1;

      let boxX = this.dinoX;
      let boxY = dinoGroundY - DINO_H - dino.rise + pulseOffset;
      let boxW = DINO_W;
      let boxH = DINO_H;
      const duckingNow = dino.ducking && !dino.airborne && this.state !== 'over';
      if (duckingNow) {
        boxY = dinoGroundY - DUCK_H - dino.rise + pulseOffset;
        boxW = DUCK_W;
        boxH = DUCK_H;
      }

      ctx.save();
      ctx.globalAlpha = flicker;
      if (this.customSkin) {
        // 三种动作各 5 帧：奔跑 / 蹲下 / 跳跃；死亡时玩家模型直接消失，不再需要死亡帧。
        let frames = this.customSkin.normal;
        if (dino.airborne) frames = this.customSkin.jump || this.customSkin.normal;
        else if (duckingNow) frames = this.customSkin.duck || this.customSkin.normal;
        const frameIndex = this.state === 'running' ? Math.floor(dino.runClock * 12 + (dino.airborne ? dino.rise * 0.03 : 0)) % frames.length : 0;
        const frame = frames[frameIndex] || frames[0];
        const ratio = Math.min(boxW / frame.width, boxH / frame.height);
        const drawW = frame.width * ratio;
        const drawH = frame.height * ratio;
        ctx.drawImage(
          frame.bitmap,
          Math.round(boxX + (boxW - drawW) / 2),
          Math.round(boxY + boxH - drawH),
          Math.round(drawW),
          Math.round(drawH),
        );
      } else if (this.characterId && this.characterId !== 'dino') {
        this.drawHumanCharacter(ctx, boxX, boxY, boxW, boxH, duckingNow);
      } else {
        let sprite;
        if (this.state === 'over') {
          sprite = this.sprites.dinoOver;
        } else if (dino.airborne) {
          sprite = this.sprites.dinoJump;
        } else if (duckingNow) {
          const frameIndex = Math.floor(dino.runClock * 10) % 2;
          sprite = frameIndex === 0 ? this.sprites.duckA : this.sprites.duckB;
        } else {
          const frameIndex = Math.floor(dino.runClock * 10) % 2;
          sprite = frameIndex === 0 ? this.sprites.dinoRunA : this.sprites.dinoRunB;
        }
        ctx.drawImage(sprite, Math.round(boxX), Math.round(boxY), boxW, boxH);
      }
      ctx.restore();

      if (this.state !== 'over') this.drawHeldWeapon(ctx, duckingNow);

      if (this.state === 'over') {
        const orbitX = this.dinoX + 39;
        const orbitY = dinoGroundY - DINO_H - dino.rise - 8;
        const dizzyColors = [
          this.gameStyle.crash[0],
          this.gameStyle.crash[1],
          this.gameStyle.crash[3],
        ];
        for (let i = 0; i < 3; i += 1) {
          const angle = this.overTime * 5 + (i * Math.PI * 2) / 3;
          ctx.fillStyle = dizzyColors[i];
          ctx.fillRect(
            Math.round(orbitX + Math.cos(angle) * 13 - 2),
            Math.round(orbitY + Math.sin(angle) * 4 - 2),
            4,
            4,
          );
        }
      }
    }

    renderInventoryIcons() {
      if (!this.ui.inventory) return;
      for (const slot of this.ui.inventory.querySelectorAll('.item-slot')) {
        const id = slot.dataset.weapon;
        const canvas = slot.querySelector('canvas');
        if (!canvas || !id) continue;
        slot.tabIndex = 0;
        slot.setAttribute('role', 'button');
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(6, 20);
        ctx.scale(1.04, 1.04);
        this.drawWeaponShape(ctx, id);
        ctx.restore();
      }
    }

    drawHeldWeapon(ctx, duckingNow) {
      const dino = this.dino;
      const handX = this.dinoX + (duckingNow ? 45 : 43);
      const handY = this.getDinoGroundY() - (duckingNow ? 15 : 27) - dino.rise;
      const bob =
        this.state === 'running' && !dino.airborne ? Math.sin(dino.runClock * 19) * 0.9 : 0;
      ctx.save();
      ctx.globalAlpha = 0.96;
      if (this.whipSlash) {
        const progress = clamp(this.whipSlash.t / this.whipSlash.duration, 0, 1);
        const radius = this.whipSlash.radius || Math.max(this.view.width, this.view.height) * 0.86;
        const sweep = -Math.PI * 0.5 + progress * Math.PI * 2;
        ctx.save();
        ctx.translate(handX, handY + bob);
        // 从近到远逐渐甩开的长鞭圆环，完整转一圈绕住整个屏幕。
        for (let i = 3; i >= 0; i -= 1) {
          const trail = sweep - (i + 1) * 0.22;
          ctx.globalAlpha = (1 - progress) * (0.7 - i * 0.14);
          ctx.strokeStyle = i === 0 ? '#ffe4a3' : '#c98a55';
          ctx.lineWidth = i === 0 ? 4 : 2.2;
          ctx.beginPath();
          ctx.arc(0, 0, radius * (0.55 + progress * 0.45), trail - 0.2, trail, false);
          ctx.stroke();
        }
        ctx.globalAlpha = (1 - progress) * 0.96;
        ctx.strokeStyle = '#ffe4a3';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(sweep) * radius, Math.sin(sweep) * radius);
        ctx.stroke();
        ctx.fillStyle = '#ffd35c';
        ctx.fillRect(Math.cos(sweep) * radius - 5, Math.sin(sweep) * radius - 5, 10, 10);
        ctx.globalAlpha = (1 - progress) * 0.26;
        ctx.strokeStyle = '#f4f2ec';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.82, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      if (this.slash) {
        const progress = clamp(this.slash.t / this.slash.duration, 0, 1);
        const aim = Math.atan2(this.slash.dy, this.slash.dx);
        const swing = aim - 1.1 + progress * 2.2;
        for (let i = 4; i >= 1; i -= 1) {
          ctx.save();
          ctx.translate(handX, handY + bob);
          ctx.rotate(swing - i * 0.11);
          ctx.globalAlpha = (1 - progress) * (0.2 - i * 0.025);
          ctx.fillStyle = '#f4f2ec';
          ctx.fillRect(22, -2, 28, 4);
          ctx.restore();
        }
        ctx.save();
        ctx.translate(handX, handY + bob);
        ctx.rotate(swing);
        ctx.globalAlpha = 1;
        this.drawWeaponShape(ctx, 'sword');
        ctx.restore();
      } else {
        const angle =
          this.weapon === 'sword'
            ? -0.58
            : this.weapon === 'gun'
              ? -0.16
              : this.weapon === 'knife'
                ? -0.46
                : -0.08;
        const kick = clamp((this.weaponKickTimer || 0) / 0.16, 0, 1);
        // 所有武器挥动/开火时留下动作残影。
        for (let i = 2; i >= 1; i -= 1) {
          ctx.save();
          ctx.translate(handX - i * 4.2 * kick, handY + bob + i * 1.3 * kick);
          ctx.rotate(angle - i * 0.12 * kick);
          ctx.globalAlpha = 0.24 * kick / i;
          this.drawWeaponShape(ctx, this.weapon);
          ctx.restore();
        }
        ctx.save();
        ctx.translate(handX, handY + bob);
        ctx.rotate(angle);
        this.drawWeaponShape(ctx, this.weapon);
        ctx.restore();
      }
      ctx.restore();
    }

    drawDinoSilhouetteGhost(ctx, x, baseY, color, alpha, ducking) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      if (ducking) {
        ctx.fillRect(x + 4, baseY - 24, 58, 16);
        ctx.fillRect(x + 46, baseY - 32, 22, 18);
        ctx.fillRect(x + 30, baseY - 10, 24, 6);
        ctx.fillRect(x + 6, baseY - 8, 28, 5);
      } else {
        ctx.fillRect(x + 2, baseY - 30, 34, 18);
        ctx.fillRect(x + 28, baseY - 48, 24, 20);
        ctx.fillRect(x + 44, baseY - 45, 16, 8);
        ctx.fillRect(x + 8, baseY - 45, 9, 14);
        ctx.fillRect(x + 12, baseY - 13, 8, 13);
        ctx.fillRect(x + 28, baseY - 13, 8, 13);
      }
      ctx.restore();
    }

    drawPlayerTrails(ctx) {
      const dino = this.dino;
      const baseY = this.getDinoGroundY() - dino.rise;
      const colors = [];
      if (this.hasteTimer > 0) colors.push('#ffb347');
      if (this.jumpBoostTimer > 0) colors.push('#79d68f');
      if (this.shieldTimer > 0) colors.push('#8fd6ff');
      if (this.powerTimer > 0) colors.push('#ff5a6e');
      if (this.magnetTimer > 0) colors.push('#ff8fa4');
      if (this.slowTimer > 0) colors.push('#7cc9ff');
      if (this.summonBuffTimer > 0) colors.push('#ffd35c');
      if (!colors.length && (this.motionBlurAmount || 0) > 0.08) colors.push('#8fffe0');
      if (!colors.length) return;
      const ducking = dino.ducking && !dino.airborne;
      colors.forEach((color, colorIndex) => {
        for (let i = 1; i <= 2; i += 1) {
          const offset = -(colorIndex * 6 + i * 13 + (this.motionBlurAmount || 0) * 12);
          const alpha = (0.2 / i) * (0.65 + Math.min(0.35, this.motionBlurAmount || 0));
          this.drawDinoSilhouetteGhost(ctx, this.dinoX + offset, baseY, color, alpha, ducking);
        }
      });
    }

    drawPlayerHealthBar(ctx) {
      const dino = this.dino;
      const duckingNow = dino.ducking && !dino.airborne;
      const width = 46;
      const height = 4;
      const x = Math.round(this.dinoX + DINO_W / 2 - width / 2);
      const y = Math.round(
        this.getDinoGroundY() - (duckingNow ? DUCK_H : DINO_H) - dino.rise - 12,
      );
      const ratio = clamp(this.hp / Math.max(1, this.maxHp), 0, 1);
      ctx.save();
      ctx.fillStyle = 'rgba(6, 9, 14, 0.82)';
      ctx.fillRect(x - 2, y - 2, width + 4, height + 4);
      ctx.fillStyle = 'rgba(244, 242, 236, 0.22)';
      ctx.fillRect(x, y, width, height);
      ctx.fillStyle = ratio > 0.35 ? '#f5b942' : '#ff5a6e';
      const filled = Math.round(width * ratio);
      ctx.fillRect(x, y, filled, height);
      if (filled > 0) {
        ctx.fillStyle = '#fff4d7';
        ctx.fillRect(x + filled - 1, y, 1, height);
      }
      for (let i = 1; i < 5; i += 1) {
        ctx.fillStyle = 'rgba(6, 9, 14, 0.55)';
        ctx.fillRect(x + Math.round((width * i) / 5), y, 1, height);
      }
      // 恐龙头顶血条上方紧贴的一条很细的蓝色魔法线。
      const manaRatio = clamp(this.mana / Math.max(1, this.maxMana), 0, 1);
      const manaY = y - 5;
      ctx.fillStyle = 'rgba(6, 9, 14, 0.82)';
      ctx.fillRect(x - 1, manaY - 1, width + 2, 3);
      ctx.fillStyle = 'rgba(88, 170, 230, 0.26)';
      ctx.fillRect(x, manaY, width, 1.5);
      ctx.fillStyle = '#58c8ff';
      ctx.fillRect(x, manaY, Math.round(width * manaRatio), 1.5);
      ctx.restore();
    }

    drawCodexArt(ctx, group, id) {
      const visuals = window.DinoVisuals;
      const W = ctx.canvas.width;
      const H = ctx.canvas.height;
      const fit = (bounds, draw) => {
        const scale = Math.min((W - 8) / Math.max(1, bounds.w), (H - 8) / Math.max(1, bounds.h));
        ctx.save();
        ctx.translate(W / 2 - (bounds.x + bounds.w / 2) * scale, H / 2 - (bounds.y + bounds.h / 2) * scale);
        ctx.scale(scale, scale);
        draw();
        ctx.restore();
      };
      const drawObstacleArt = (type, def) => {
        const obstacle = {
          type,
          x: 0,
          width: def.width,
          height: def.height,
          parts: def.parts || [],
          variant: 0,
          bottomOffset: 0,
          animClock: 0,
          hp: 1,
        };
        const mock = { view: { width: W, height: H }, getGroundYAt: () => H * 0.68, logicalClock: 0.4 };
        if (type === 'bird') {
          fit({ x: 0, y: 0, w: def.width, h: def.height }, () => ctx.drawImage(this.sprites.birdUp, 0, 0, def.width, def.height));
          return;
        }
        if (def.parts && def.parts.length) {
          fit({ x: 0, y: 0, w: def.width, h: def.height }, () => {
            for (const part of def.parts) {
              ctx.drawImage(this.sprites[part.sprite], part.dx, part.dy, part.w, part.h);
            }
          });
          return;
        }
        fit({ x: -4, y: -4, w: def.width + 8, h: def.height + 12 }, () => {
          visuals.drawObstacle(ctx, mock, obstacle, 0);
        });
      };
      ctx.save();
      ctx.imageSmoothingEnabled = false;

      if (group === 'obstacles') {
        const def = OBSTACLE_DEFS[id];
        if (def) drawObstacleArt(id, def);
      } else if (group === 'drops') {
        if (id === 'manhole') {
          ctx.save();
          ctx.translate(W / 2, H * 0.16);
          visuals.drawManholes(ctx, {
            manholes: [{ x: -26, width: 52, animClock: 0 }],
            getGroundYAt: () => H * 0.6,
          });
          ctx.restore();
        } else {
          ctx.save();
          ctx.translate(W / 2, H / 2 + 2);
          ctx.scale(0.88, 0.88);
          visuals.drawPickups(ctx, {
            pickups: [{ type: id, x: 0, y: 0, phase: 0 }],
            logicalClock: 0,
          });
          ctx.restore();
        }
      } else if (group === 'weapons') {
        if (id.startsWith('summon:')) {
          ctx.save();
          ctx.translate(W / 2, H / 2);
          ctx.scale(0.9, 0.9);
          visuals.drawCoinDrops(ctx, {
            coinDrops: [],
            itemDrops: [{ kind: 'summon', weapon: id, x: 0, y: 0, phase: 0, life: 7 }],
            logicalClock: 0,
          });
          ctx.restore();
        } else {
          ctx.save();
          ctx.translate(W / 2, H / 2);
          ctx.scale(0.9, 0.9);
          this.drawWeaponShape(ctx, id);
          ctx.restore();
        }
      } else if (group === 'enemies') {
        if (id === 'zombie') {
          visuals.drawZombies(ctx, {
            event: null,
            logicalClock: 0.4,
            getGroundYAt: () => H - 6,
            zombies: [{ x: Math.round(W / 2 - 11), w: 22, h: 36, variant: 0, age: 0.3, phase: 0.5, blocked: false }],
          });
        } else if (id === 'zombieHand') {
          visuals.drawGroundHazards(ctx, {
            groundHazards: [{ x: Math.round(W / 2 - 11), w: 22, h: 36, age: 1, life: 7 }],
            getGroundYAt: () => H - 4,
            logicalClock: 0.4,
          });
        } else if (id === 'deathMoth') {
          visuals.drawMoths(ctx, {
            moths: [{ x: W / 2, y: H / 2, age: 0.32, phase: 0.2, variant: 0, dead: false }],
            logicalClock: 0.4,
          });
        } else if (id === 'flyingImp') {
          visuals.drawImps(ctx, {
            imps: [{ x: W / 2, y: H / 2 - 1, w: 26, h: 22, variant: 'imp', phase: 0.4, age: 0.2, dead: false }],
            logicalClock: 0.4,
          });
        } else if (id === 'armoredZombie') {
          visuals.drawArmoreds(ctx, {
            armoreds: [{ x: W / 2 - 14, w: 28, h: 46, shieldHp: 2, maxShield: 2, phase: 0.4, age: 0.2, dead: false }],
            getGroundYAt: () => H - 2,
          });
        } else if (id === 'fleshEye') {
          ctx.save();
          ctx.scale(0.28, 0.28);
          visuals.drawFleshEye(ctx, {
            boss: { final: true, type: 'fleshEye' },
            getBossPosition: () => ({ x: 130, y: 78, enter: 1, ease: 1 }),
            view: { width: 260, height: 180 },
            groundY: 180,
            logicalClock: 0.75,
            dinoX: 0,
          });
          ctx.restore();
        } else if (BOSS_BOARD_ORDER.includes(id)) {
          const parts =
            id === 'colossus'
              ? { head: { hp: 70, maxHp: 70 }, leftHand: { hp: 50, maxHp: 50 }, rightHand: { hp: 50, maxHp: 50 } }
              : undefined;
          const boss = { type: id, enter: 1, enterDuration: 1.35, final: false, level: 1, parts };
          const mock = {
            boss,
            groundY: H * 4.3,
            view: { width: W, height: H },
            logicalClock: 0.7,
            getBossPosition: () => ({ x: 0, y: 0, enter: 1, ease: 1 }),
          };
          ctx.save();
          ctx.translate(W / 2, H / 2 + 2);
          const scale = id === 'colossus' ? 0.2 : 0.25;
          ctx.scale(scale, scale);
          visuals.drawBoss(ctx, mock);
          ctx.restore();
        }
      } else if (group === 'events') {
        if (id === 'graveyard') {
          drawObstacleArt('grave', OBSTACLE_DEFS.grave);
        } else if (id === 'zombieHands') {
          visuals.drawGroundHazards(ctx, {
            groundHazards: [{ x: Math.round(W / 2 - 11), w: 22, h: 36, age: 1, life: 7 }],
            getGroundYAt: () => H - 4,
            logicalClock: 0.4,
          });
        } else {
          const ev = {
            type: id,
            elapsed: 2,
            enterMs: 1,
            leaving: false,
            exit: 0,
            warning: 0,
            bolt: { x: 190, phase: 1.2 },
          };
          const mock = {
            view: { width: 360, height: 240 },
            groundY: 185,
            distance: 0,
            logicalClock: 0.7,
            event: ev,
            finalBossSpawned: false,
            ghosts: id === 'haunted' ? [{ x: 180, yRatio: 0.42, phase: 0.3, scale: 1.5, alpha: 0.95 }] : [],
            rainDrops: Array.from({ length: 34 }, (_, index) => ({
              x: (index * 41) % 360,
              y: (index * 57) % 220,
              len: 14 + (index % 4) * 3,
            })),
            flash: 0.8,
            getGroundYAt: () => 185,
          };
          ctx.save();
          ctx.scale(W / 360, H / 240);
          visuals.drawParallax(ctx, mock);
          if (['snow', 'gale', 'tornado', 'sandstorm', 'desert'].includes(id)) {
            visuals.drawWeatherBackdrop(ctx, mock);
            visuals.drawWeatherForeground(ctx, mock);
          }
          if (id === 'rain') visuals.drawForeground(ctx, mock);
          else if (id === 'haunted' || id === 'earthquake' || id === 'bloodMoon') visuals.drawEventBackdrop(ctx, mock);
          ctx.restore();
        }
      }
      ctx.restore();
    }

    drawWeaponShape(ctx, kind) {
      if (kind === 'whip') {
        ctx.fillStyle = '#6b4226';
        ctx.fillRect(-6, -1, 12, 8);
        ctx.fillStyle = '#b87c42';
        ctx.fillRect(2, -4, 26, 4);
        ctx.fillRect(24, -9, 4, 22);
        ctx.fillStyle = '#ffd35c';
        ctx.fillRect(28, -8, 13, 4);
        ctx.fillRect(37, -4, 4, 15);
        ctx.fillStyle = '#d8e4ee';
        ctx.fillRect(33, 6, 9, 3);
        return;
      }
      if (kind === 'arcane' || kind === 'frost' || kind === 'storm') {
        const color = kind === 'arcane' ? '#c39bff' : kind === 'frost' ? '#8fe6ff' : '#ffe66b';
        ctx.fillStyle = '#6b4226';
        ctx.fillRect(-8, -1, 24, 5);
        ctx.fillRect(10, -6, 5, 16);
        ctx.fillStyle = '#241c38';
        ctx.fillRect(16, -11, 20, 22);
        ctx.fillStyle = color;
        ctx.fillRect(19, -8, 14, 16);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(23, -5, 5, 5);
        ctx.fillRect(28, 2, 4, 4);
        if (kind === 'storm') {
          ctx.fillStyle = '#fff8cc';
          ctx.fillRect(34, -12, 3, 8);
          ctx.fillRect(30, -15, 3, 3);
        }
        return;
      }
      if (kind === 'boomerang') {
        ctx.fillStyle = '#6b4226';
        ctx.fillRect(-4, -2, 26, 5);
        ctx.fillRect(18, -12, 5, 26);
        ctx.fillStyle = '#ffd35c';
        ctx.fillRect(-9, -10, 10, 5);
        ctx.fillRect(-14, -17, 12, 5);
        ctx.fillStyle = '#8fffe0';
        ctx.fillRect(20, -16, 5, 8);
        ctx.fillRect(24, -12, 6, 4);
        ctx.fillStyle = '#f4f2ec';
        ctx.fillRect(-5, -1, 18, 2);
        return;
      }
      if (kind === 'teleport') {
        ctx.fillStyle = '#6b4a2c';
        ctx.fillRect(-12, -1, 27, 5);
        ctx.fillStyle = '#c39bff';
        ctx.fillRect(10, -8, 14, 18);
        ctx.fillStyle = '#8fd6ff';
        ctx.fillRect(14, -4, 7, 10);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(16, -1, 3, 3);
        ctx.fillStyle = '#d9b8ff';
        ctx.fillRect(29, -11, 3, 6);
        ctx.fillRect(27, -8, 8, 2);
        return;
      }
      if (kind === 'sword') {
        ctx.fillStyle = '#28333f';
        ctx.fillRect(-3, -2, 9, 4);
        ctx.fillStyle = '#f5b942';
        ctx.fillRect(6, -6, 3, 12);
        ctx.fillStyle = '#dbe6f0';
        ctx.beginPath();
        ctx.moveTo(9, -3);
        ctx.lineTo(31, -3);
        ctx.lineTo(38, 0);
        ctx.lineTo(31, 3);
        ctx.lineTo(9, 3);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(12, -2, 17, 1.5);
        ctx.fillStyle = '#8ea4b8';
        ctx.fillRect(27, 1, 6, 1.5);
      } else if (kind === 'gun') {
        ctx.fillStyle = '#f5b942';
        ctx.fillRect(0, -4, 18, 7);
        ctx.fillRect(13, -7, 12, 4);
        ctx.fillStyle = '#26323f';
        ctx.fillRect(1, 3, 6, 8);
        ctx.fillRect(8, 3, 5, 5);
        ctx.fillStyle = '#ff8a5c';
        ctx.fillRect(2, -3, 4, 4);
        ctx.fillStyle = '#fff1bf';
        ctx.fillRect(24, -6, 2, 2);
      } else if (kind === 'knife') {
        ctx.fillStyle = '#a86d3f';
        ctx.fillRect(-2, -2, 8, 4);
        ctx.fillStyle = '#f5b942';
        ctx.fillRect(6, -4, 2, 8);
        ctx.fillStyle = '#dfeaf2';
        ctx.beginPath();
        ctx.moveTo(8, -3);
        ctx.lineTo(23, -5);
        ctx.lineTo(27, 0);
        ctx.lineTo(23, 3);
        ctx.lineTo(8, 2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(11, -2, 10, 1.4);
      } else if (kind === 'shotgun') {
        ctx.fillStyle = '#8f5e2a';
        ctx.fillRect(-6, -3, 12, 8);
        ctx.fillRect(-3, 4, 6, 7);
        ctx.fillStyle = '#e0a04a';
        ctx.fillRect(5, -5, 16, 9);
        ctx.fillStyle = '#4b5560';
        ctx.fillRect(18, -7, 22, 4);
        ctx.fillRect(18, -1, 22, 4);
        ctx.fillStyle = '#f5c06a';
        ctx.fillRect(8, -3, 8, 3);
        ctx.fillStyle = '#fff1bf';
        ctx.fillRect(37, -7, 3, 4);
        ctx.fillRect(37, -1, 3, 4);
      } else if (kind === 'rocket') {
        ctx.fillStyle = '#354b3b';
        ctx.fillRect(-6, -5, 32, 12);
        ctx.fillStyle = '#506b54';
        ctx.fillRect(0, -4, 36, 4);
        ctx.fillStyle = '#a93f2e';
        ctx.fillRect(35, -6, 16, 14);
        ctx.fillStyle = '#ffb347';
        ctx.fillRect(42, -4, 9, 10);
        ctx.fillStyle = '#1a2520';
        ctx.fillRect(1, 6, 6, 8);
        ctx.fillRect(12, 6, 5, 6);
        ctx.fillStyle = '#ffd35c';
        ctx.fillRect(39, -2, 4, 6);
      } else {
        ctx.fillStyle = '#1c4c59';
        ctx.fillRect(0, -4, 18, 8);
        ctx.fillStyle = '#5ee7ff';
        ctx.fillRect(13, -7, 14, 5);
        ctx.fillStyle = '#bafff2';
        ctx.fillRect(25, -6, 3, 3);
        ctx.fillStyle = '#8fffe0';
        ctx.fillRect(3, -8, 6, 4);
        ctx.fillStyle = '#132c35';
        ctx.fillRect(2, 4, 5, 7);
        ctx.fillStyle = '#2f7888';
        ctx.fillRect(9, 4, 4, 4);
      }
      // 统一给武器加上握把、枪管、准星、宝石/线圈等高对比细节，让手持与物品栏图标更容易辨认。
      if (kind === 'gun') {
        ctx.fillStyle = '#17232e';
        ctx.fillRect(-2, -6, 23, 3);
        ctx.fillRect(22, -4, 9, 2);
        ctx.fillRect(9, 3, 8, 2);
        ctx.fillRect(17, -9, 2, 3);
        ctx.fillStyle = '#d7e6f2';
        ctx.fillRect(28, -6, 2, 2);
      } else if (kind === 'laser') {
        ctx.fillStyle = '#0c202a';
        ctx.fillRect(5, -7, 15, 17);
        ctx.fillStyle = '#61e8ff';
        ctx.fillRect(8, -2, 3, 8);
        ctx.fillRect(14, -2, 3, 8);
        ctx.fillRect(20, -2, 3, 8);
        ctx.fillStyle = '#d8ffff';
        ctx.fillRect(29, -8, 3, 3);
        ctx.fillStyle = '#1c4450';
        ctx.fillRect(1, 4, 5, 9);
      } else if (kind === 'shotgun') {
        ctx.fillStyle = '#70451d';
        ctx.fillRect(-8, -4, 5, 13);
        ctx.fillStyle = '#b77a31';
        ctx.fillRect(8, 4, 12, 4);
        ctx.fillStyle = '#303a44';
        ctx.fillRect(12, 8, 3, 3);
        ctx.fillRect(26, -8, 2, 15);
        ctx.fillStyle = '#ffe1a3';
        ctx.fillRect(38, -8, 2, 2);
      } else if (kind === 'rocket') {
        ctx.fillStyle = '#20302a';
        ctx.fillRect(8, -7, 4, 17);
        ctx.fillRect(24, -7, 4, 17);
        ctx.fillStyle = '#ff6b47';
        ctx.fillRect(40, -3, 4, 3);
        ctx.fillRect(45, -1, 9, 2);
        ctx.fillRect(45, 2, 6, 1);
        ctx.fillStyle = '#ffd35c';
        ctx.fillRect(16, -9, 2, 4);
      } else if (kind === 'arcane' || kind === 'frost' || kind === 'storm') {
        const glow = kind === 'arcane' ? '#e2c7ff' : kind === 'frost' ? '#e0fbff' : '#fff4a8';
        ctx.fillStyle = '#17202e';
        ctx.fillRect(-11, -3, 4, 8);
        ctx.fillRect(-13, -5, 3, 12);
        if (kind === 'arcane') {
          ctx.fillStyle = glow;
          ctx.fillRect(23, -16, 5, 32);
          ctx.fillRect(17, -10, 17, 20);
          ctx.fillStyle = '#7c4de0';
          ctx.fillRect(20, -7, 11, 14);
          ctx.fillRect(23, -11, 5, 22);
        } else if (kind === 'frost') {
          ctx.fillStyle = glow;
          ctx.fillRect(22, -19, 4, 36);
          ctx.fillRect(10, -3, 28, 4);
          ctx.fillStyle = '#8fe6ff';
          ctx.fillRect(16, -13, 4, 26);
          ctx.fillRect(28, -13, 4, 26);
          ctx.fillRect(15, -14, 14, 4);
          ctx.fillRect(15, 10, 14, 4);
        } else {
          ctx.fillStyle = glow;
          ctx.fillRect(25, -20, 4, 11);
          ctx.fillRect(21, -12, 5, 6);
          ctx.fillRect(26, -8, 4, 8);
          ctx.fillRect(29, -3, 5, 9);
          ctx.fillRect(24, 4, 5, 6);
          ctx.fillRect(18, -14, 4, 4);
        }
      } else if (kind === 'teleport') {
        ctx.fillStyle = '#e6fbff';
        ctx.fillRect(13, -13, 8, 3);
        ctx.fillRect(10, -10, 3, 8);
        ctx.fillRect(21, -10, 3, 8);
        ctx.fillRect(13, 6, 8, 3);
        ctx.fillStyle = '#8fd6ff';
        ctx.fillRect(16, -17, 2, 3);
        ctx.fillRect(16, 11, 2, 3);
        ctx.fillRect(6, -15, 2, 2);
        ctx.fillStyle = '#d9b8ff';
        ctx.fillRect(27, -5, 4, 4);
      } else if (kind === 'whip') {
        ctx.fillStyle = '#3a2415';
        ctx.fillRect(-8, -2, 3, 9);
        ctx.fillRect(-3, -2, 3, 9);
        ctx.fillStyle = '#ffe4a3';
        ctx.fillRect(8, -4, 12, 2);
        ctx.fillRect(29, -9, 3, 15);
        ctx.fillRect(36, 3, 4, 8);
      } else if (kind === 'boomerang') {
        ctx.fillStyle = '#fff3c4';
        ctx.fillRect(-7, -8, 6, 2);
        ctx.fillRect(20, -12, 2, 10);
        ctx.fillStyle = '#b56b2d';
        ctx.fillRect(6, -2, 10, 2);
        ctx.fillRect(18, 4, 2, 7);
      }
    }

    drawParticles(ctx) {
      for (const particle of this.particles) {
        const alpha = clamp(particle.life / particle.maxLife, 0, 1);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = particle.color;
        ctx.fillRect(
          Math.round(particle.x),
          Math.round(particle.y),
          particle.size,
          particle.size,
        );
      }
      ctx.globalAlpha = 1;
    }

    // ── 上传皮肤、模板帧 ────────────────────────────────────────────────────

    async registerCustomSkin(record) {
      const duckSource = Array.isArray(record.duck) ? record.duck : record.normal;
      const jumpSource = Array.isArray(record.jump) ? record.jump : record.normal;
      if (!record || !Array.isArray(record.normal) || record.normal.length !== 5 || duckSource.length !== 5 || jumpSource.length !== 5) {
        throw new Error('皮肤必须包含 奔跑/蹲下/跳跃 三个动作各 5 帧（1.png–5.png）');
      }
      const load = async (blobs) =>
        Promise.all(
          blobs.map(async (blob) => {
            const bitmap = await createImageBitmap(blob);
            return { bitmap, width: bitmap.width, height: bitmap.height };
          }),
        );
      const normal = await load(record.normal);
      const duck = await load(duckSource);
      const jump = await load(jumpSource);
      this.unregisterCustomSkin(record.id);
      this.customSkins.set(record.id, {
        id: record.id,
        name: record.name || 'Custom Skin',
        characterId: record.characterId || 'dino',
        normal,
        duck,
        jump,
      });
      return true;
    }

    unregisterCustomSkin(id) {
      const skin = this.customSkins.get(id);
      if (!skin) return;
      for (const frame of [...skin.normal, ...(skin.duck || []), ...(skin.jump || []), ...(skin.failed || [])]) {
        frame.bitmap?.close?.();
      }
      this.customSkins.delete(id);
    }

    getCustomSkinMeta() {
      return [...this.customSkins.values()].map((skin) => ({ id: skin.id, name: skin.name }));
    }

    async renderTemplateFrames() {
      return window.DinoVisuals.renderTemplateFrames(SPRITE_SETS.classic);
    }


    destroy() {
      cancelAnimationFrame(this.frameRequest);
      this.resizeObserver.disconnect();
      this.clearMilestoneFlash();
      window.removeEventListener('keydown', this.onKeyDown);
      window.removeEventListener('keyup', this.onKeyUp);
      window.removeEventListener('blur', this.onBlur);
      window.removeEventListener('pagehide', this.onPageHide);
      window.removeEventListener('pageshow', this.onPageShow);
      window.removeEventListener('pointerup', this.onCanvasPointerUp);
      window.removeEventListener('pointercancel', this.onCanvasPointerCancel);
      window.removeEventListener('pointermove', this.onCanvasPointerMove);
      this.ui?.inventory?.removeEventListener('click', this.onInventoryClick);
      window.removeEventListener('wheel', this.onWheel);
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
      this.canvas.removeEventListener('pointerdown', this.onCanvasPointerDown);
      this.canvas.removeEventListener('contextmenu', this.onContextMenu);
      for (const skin of this.customSkins.values()) {
        for (const frame of [...skin.normal, ...(skin.duck || []), ...(skin.jump || []), ...(skin.failed || [])]) frame.bitmap?.close?.();
      }
      this.customSkins.clear();
    }
  }

  window.DinoRunGame = DinoGame;
})();
