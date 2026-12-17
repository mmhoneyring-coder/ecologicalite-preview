// Deterministic simulation, session rules, result export and configuration. No DOM access.
const V1R=(()=>{
const V1R={};

/* BEGIN ./core.mjs — preserve ecology/progression; renderer and score-view are display code. */
V1R["./core.mjs"]=(()=>{
const module={exports:{}};
"use strict";

/*
 * v1R ability-screen ecosystem engine.
 *
 * This file is deliberately a small, diagnosis-only sibling of
 * runner_v1R_core_search.js.  The old runner remains the reference for the
 * no-ability trajectory and RNG order.  Reward choice, stage progression and
 * minimum-population guarantees belong to the parent driver and are not part
 * of this module.
 */

const VERSION = "ability-screen-v1.1-set2";

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/*
 * All provisional knobs live here.  The base member is intentionally kept in
 * the public object as a convenience for a driver, while effectiveState
 * always gives an explicit cfgBase argument precedence over it.
 */
const DEFAULT_VALUES = Object.freeze({
  base: Object.freeze({
    cols: 40,
    rows: 25,
    initialPlants: 130,
    initialHerbs: 8,
    initialCarns: 1,
    herbMax: 180,
    carnMax: 300,
    herbGain: 34,
    carnGain: 100,
    herbInitialHpFrac: 0.5,
    carnInitialHpFrac: 0.5,
    herbParentHpFrac: 0.5,
    carnParentHpFrac: 0.5,
    herbChildHpFrac: 0.5,
    carnChildHpFrac: 0.5,
    herbMoveEvery: 3,
    carnMoveEvery: 6,
    herbMoveChance: 1,
    carnMoveChance: 1,
    /* Keep the old field name for callers that use it. */
    carnMove: 1,
    /* Retained for old-core compatibility; all new defaults are 100%. */
    carnMoveLowHpFrac: 0.25,
    carnMoveHighHpFrac: 0.65,
    carnMoveLowChance: 1,
    carnMoveHighChance: 1,
    hpDrainEvery: 3,
    hpDrainAmount: 1,
    plantLife: 180,
    plantRegrow: 72,
    lifecycleSeedChance: 0.25,
    lifecycleSeedRadius: 2,
    eatenDormancyChance: 0.10,
    eatenDormancyLife: 72,
    predationCorpseChance: 0.20,
    corpseLife: 40,
    corpseInterval: 8,
    corpseRadius: 2,
    inertiaStraight: 0.60,
    inertiaLeft: 0.15,
    inertiaRight: 0.15,
    inertiaReverse: 0.10,
    activityHerbWeight: 6,
    activityCarnWeight: 18,
    activityPlantThreshold: 12,
    herbPlantSenseHpFrac: 0.40,
    herbPlantSenseRadius: 2,
    herbDangerSenseHpFrac: 0.65,
    dangerSenseRadius: 2,
    dangerAvoidChance: 0.70,
    carnHighHpSenseFrac: 0.70,
    carnHighHpSenseRadius: 2,
    turnsPerSecond: 4,
    scoreHerbFeed: 1,
    scoreCarnPred: 30,
    scoreHerbBirth: 20,
    scoreCarnBirth: 120,
    scoreHerbSurvival: 4,
    scoreCarnSurvival: 15,
    tacticalPlantAdd: 12,
    tacticalHerbAdd: 2
  }),
  normal: Object.freeze({
    N_FEED_SCORE: 0.15,
    N_BIRTH_SCORE: 0.15,
    N_SURV_SCORE: 0.15,
    N_HERB_SCORE: 0.10,
    N_CARN_SCORE: 0.10,
    N_HERB_GAIN: 2,
    N_CARN_GAIN: 10,
    N_HERB_CHILD: 10,
    N_CARN_CHILD: 15,
    N_ACTIVITY_PLANTS: 1,
    N_BURST_PLANTS: 12,
    N_BURST_HERBS: 3
  }),
  set: Object.freeze({
    S_STAGE_TIME: Object.freeze({secondsPerStage: 1}),
    S_HERB_PLANT_SENSE: Object.freeze({hpFrac: 0.40, radius: 2}),
    S_HERB_DANGER_SENSE: Object.freeze({hpFrac: 0.65, radius: 2, chance: 0.70}),
    S_PLANT_LIFECYCLE: Object.freeze({life: 180, regrow: 72, seedChance: 0.25, radius: 2}),
    S_EATEN_PLANT_DORMANCY: Object.freeze({chance: 0.10, life: 72}),
    S_PREDATION_CORPSE: Object.freeze({chance: 0.20}),
    S_DOUBLE_BIRTH: Object.freeze({chance: 0.10}),
    S_CARN_HIGH_HP_SENSE: Object.freeze({hpFrac: 0.70, radius: 2})
  }),
  normalStackCap: 3
});

const NORMAL_ABILITIES = Object.freeze({
  N_FEED_SCORE: {name: "摂食得点アップ", kind: "score", field: "feedScore"},
  N_BIRTH_SCORE: {name: "繁殖得点アップ", kind: "score", field: "birthScore"},
  N_SURV_SCORE: {name: "生存得点アップ", kind: "score", field: "survivalScore"},
  N_HERB_SCORE: {name: "草食系得点アップ", kind: "score", field: "herbScore"},
  N_CARN_SCORE: {name: "肉食系得点アップ", kind: "score", field: "carnScore"},
  N_HERB_GAIN: {name: "草食摂食時HP回復+2", kind: "config", field: "herbGain"},
  N_CARN_GAIN: {name: "肉食捕食時HP回復+10", kind: "config", field: "carnGain"},
  N_HERB_CHILD: {name: "草食の子HP+10", kind: "childBonus", field: "herb"},
  N_CARN_CHILD: {name: "肉食の子HP+15", kind: "childBonus", field: "carn"},
  N_ACTIVITY_PLANTS: {name: "活動植物生成 必要pt-1", kind: "activityThreshold", field: "activityPlantThreshold"},
  N_BURST_PLANTS: {name: "植物+12（一時投入）", kind: "oneShot", field: "plants"},
  N_BURST_HERBS: {name: "草食+3（一時投入）", kind: "oneShot", field: "herbs"}
});

const SET_REWARDS = Object.freeze({
  S_STAGE_TIME: {name: "時間延長"},
  S_HERB_PLANT_SENSE: {name: "草食・植物察知"},
  S_HERB_DANGER_SENSE: {name: "草食・危険察知"},
  S_PLANT_LIFECYCLE: {name: "植物周期＋自然枯死時の種子散布"},
  S_EATEN_PLANT_DORMANCY: {name: "被食植物10%休眠化"},
  S_PREDATION_CORPSE: {name: "捕食死体化20%"},
  S_DOUBLE_BIRTH: {name: "通常繁殖10%追加子"},
  S_CARN_HIGH_HP_SENSE: {name: "高HP肉食・草食察知"}
});

const SCORE_IDS = Object.freeze(["N_FEED_SCORE", "N_BIRTH_SCORE", "N_SURV_SCORE", "N_HERB_SCORE", "N_CARN_SCORE"]);
const NORMAL_IDS = Object.freeze(Object.keys(NORMAL_ABILITIES));
const SET_IDS = Object.freeze(Object.keys(SET_REWARDS));

function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const child of Object.values(value)) deepFreeze(child);
  return value;
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function mergeSettings(input) {
  const supplied = isObject(input) ? input : {};
  const base = {...DEFAULT_VALUES.base, ...(isObject(supplied.base) ? supplied.base : {})};
  const normal = {...DEFAULT_VALUES.normal, ...(isObject(supplied.normal) ? supplied.normal : {})};
  const set = {};
  for (const id of SET_IDS) {
    const defaultValue = DEFAULT_VALUES.set[id];
    const suppliedValue = isObject(supplied.set) ? supplied.set[id] : undefined;
    if (isObject(defaultValue)) {
      set[id] = {...defaultValue, ...(isObject(suppliedValue) ? suppliedValue : {})};
      if (Array.isArray(defaultValue.extraAges)) set[id].extraAges = [...defaultValue.extraAges];
      if (Array.isArray(defaultValue.extraOffsets)) set[id].extraOffsets = [...defaultValue.extraOffsets];
    } else if (suppliedValue !== undefined) {
      set[id] = suppliedValue;
    } else {
      set[id] = defaultValue;
    }
  }
  const cap = Number.isFinite(Number(supplied.normalStackCap))
    ? Math.max(0, Math.floor(Number(supplied.normalStackCap)))
    : DEFAULT_VALUES.normalStackCap;
  return {base, normal, set, normalStackCap: cap};
}

function numericSetting(settings, id, key, fallback) {
  const value = settings.set[id];
  if (Number.isFinite(Number(value))) return Number(value);
  if (isObject(value) && Number.isFinite(Number(value[key]))) return Number(value[key]);
  return fallback;
}

function scoreAmount(settings, id) {
  const raw = Number(settings.normal[id]);
  if (!Number.isFinite(raw)) return 0;
  /* Accept both 0.15 and the human-facing 15 notation in external config. */
  return Math.abs(raw) > 1 ? raw / 100 : raw;
}

function hashSeed(value) {
  let hash = 2166136261 >>> 0;
  const text = String(value);
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function seedState(seed) {
  return hashSeed(String(seed)) || 0x6D2B79F5;
}

function randomStateObj(obj) {
  let a = obj.rngState | 0;
  a = (a + 0x6D2B79F5) | 0;
  obj.rngState = a;
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function makeRng(seed) {
  return {rngState: seedState(seed)};
}

function rnum(rng) {
  return randomStateObj(rng);
}

function rint(rng, n) {
  return Math.floor(rnum(rng) * n);
}

function deriveSeed(root, label) {
  return `${root}|${label}`;
}

function key(x, y) {
  return `${x},${y}`;
}

function wx(x, cfg) {
  return (x + cfg.cols) % cfg.cols;
}

function wy(y, cfg) {
  return (y + cfg.rows) % cfg.rows;
}

function torusAxisDist(a, b, size) {
  const d = Math.abs(a - b);
  return Math.min(d, size - d);
}

function torusManhattan(x1, y1, x2, y2, cfg) {
  return torusAxisDist(x1, x2, cfg.cols) + torusAxisDist(y1, y2, cfg.rows);
}

function observeIndividual(world, event) {
  if (typeof world.observer === "function") world.observer(world, event);
}

function makeEvents() {
  /* Keep legacy keys and expose all diagnosis counters as flat camelCase. */
  const names = [
    "plantEaten", "herbEaten", "herbBirths", "carnBirths",
    "herbNaturalDeaths", "carnNaturalDeaths", "herbMoveOpportunities", "herbMoves",
    "carnMoveOpportunities", "carnMoves", "herbHpDrains", "carnHpDrains",
    "naturalCorpsesCreated", "predationCorpsesCreated", "plantWithered", "plantRegrown",
    "lifecycleSeedAttempts", "lifecycleSeedsCreated", "corpsePlantAttempts", "corpsePlantsCreated",
    "eatenPlantDormant", "activityPlantsCreated",
    "plantSenseEligible", "plantSenseDetected", "plantSenseGuided",
    "herbPlantSenseEligible", "herbPlantSenseDetected", "herbPlantSenseGuided",
    "dangerSenseEligible", "dangerSenseDetected", "dangerSenseAttempts", "dangerSenseGuided",
    "herbDangerSenseEligible", "herbDangerSenseDetected", "herbDangerSenseAttempts", "herbDangerSenseGuided",
    "lifecycleWither", "lifecycleRegrow", "lifecycleSeedChanceTrials", "lifecycleSeedChanceFailures",
    "lifecycleSeedNoEmptyFailures", "lifecycleSeedSuccess", "lifecycleSeedFailure",
    "eatenPlantDormancyTrials", "eatenPlantDormancySuccess", "eatenPlantDormancyFailure",
    "eatenPlantDormancyRegrow",
    "predationCorpseTrials", "predationCorpseSuccess", "predationCorpseFailure",
    "corpseExtension47Attempts", "corpseExtension47Success", "corpseExtension47Failure",
    "corpseExtension55Attempts", "corpseExtension55Success", "corpseExtension55Failure",
    "doubleBirthHerbTrials", "doubleBirthHerbActivations", "doubleBirthHerbExtraBirths", "doubleBirthHerbFailures",
    "doubleBirthCarnTrials", "doubleBirthCarnActivations", "doubleBirthCarnExtraBirths", "doubleBirthCarnFailures",
    "carnHighHpSenseEligible", "carnHighHpSenseDetected", "carnHighHpSenseGuided",
    "carnHighHpSenseGuidedPredations",
    "oneShotPlantsRequested", "oneShotPlantsCreated", "oneShotHerbsRequested", "oneShotHerbsAdded",
    "pRequested", "pCreated", "hRequested", "hAdded",
    "activityHerbPlantsCreated", "activityCarnPlantsCreated"
  ];
  const out = {};
  for (const name of names) out[name] = 0;
  return out;
}

function inc(world, name, amount = 1, aliases = []) {
  world.events[name] = (world.events[name] || 0) + amount;
  for (const alias of aliases) {
    if (alias === name) continue;
    world.events[alias] = (world.events[alias] || 0) + amount;
  }
}

function freshWorld(seed) {
  return {
    plantSites: new Map(),
    herbs: [],
    carns: [],
    corpses: [],
    turn: 0,
    id: 1,
    rngState: seedState(seed),
    activityPlantPool: 0,
    events: makeEvents()
  };
}

function hasSet(state, id) {
  return Array.isArray(state && state.setRewards) && state.setRewards.includes(id);
}

function stackCount(state, id) {
  const n = Number(state && state.normalStacks && state.normalStacks[id]);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function alivePlantCount(world) {
  let count = 0;
  for (const plant of world.plantSites.values()) if (plant.state === "alive") count++;
  return count;
}

function dormantPlantCount(world) {
  return world.plantSites.size - alivePlantCount(world);
}

function worldCounts(world) {
  return {
    plants: alivePlantCount(world),
    dormantPlants: dormantPlantCount(world),
    plantSites: world.plantSites.size,
    herbs: world.herbs.length,
    carns: world.carns.length,
    corpses: world.corpses.length
  };
}

function eventsCopy(world) {
  return {...world.events};
}

function eventDelta(after, before) {
  const result = {};
  for (const keyName of Object.keys(after)) result[keyName] = after[keyName] - (before[keyName] || 0);
  return result;
}

function createEngine(inputValues = DEFAULT_VALUES) {
  const settings = mergeSettings(inputValues);

  function initialAbilityState() {
    return {
      normalStacks: {},
      setRewards: [],
      pendingOneShots: {N_BURST_PLANTS: 0, N_BURST_HERBS: 0}
    };
  }

  function acquireAbility(state, id, type = null) {
    const inferredType = type || (NORMAL_ABILITIES[id] ? "normal" : (SET_REWARDS[id] ? "set" : null));
    if (inferredType === "normal") {
      if (!NORMAL_ABILITIES[id]) throw new Error(`Unknown normal ability: ${id}`);
      const cap = settings.normalStackCap;
      if (stackCount(state, id) >= cap) throw new Error(`Normal ability stack cap reached: ${id}`);
      state.normalStacks[id] = stackCount(state, id) + 1;
      if (NORMAL_ABILITIES[id].kind === "oneShot") {
        state.pendingOneShots[id] = (state.pendingOneShots[id] || 0) + 1;
      }
      return state;
    }
    if (inferredType === "set") {
      if (!SET_REWARDS[id]) throw new Error(`Unknown set reward: ${id}`);
      if (!Array.isArray(state.setRewards)) state.setRewards = [];
      if (state.setRewards.includes(id)) throw new Error(`Duplicate set reward not allowed: ${id}`);
      state.setRewards.push(id);
      return state;
    }
    throw new Error(`Unknown ability: ${id}`);
  }

  function effectiveState(state, baseStageSeconds, cfgBase = settings.base) {
    const callerCfg = isObject(cfgBase) ? cfgBase : {};
    const cfg = {...settings.base, ...callerCfg};
    /* An old cfg has carnMove plus HP-band fields but no carnMoveChance.  Do
       not let the new default alias mask that legacy branch. */
    if (!Object.prototype.hasOwnProperty.call(callerCfg, "carnMoveChance") &&
        Object.prototype.hasOwnProperty.call(callerCfg, "carnMove")) {
      delete cfg.carnMoveChance;
    }

    const normal = settings.normal;
    cfg.herbGain = Number(cfg.herbGain || 0) + Number(normal.N_HERB_GAIN || 0) * stackCount(state, "N_HERB_GAIN");
    cfg.carnGain = Number(cfg.carnGain || 0) + Number(normal.N_CARN_GAIN || 0) * stackCount(state, "N_CARN_GAIN");
    cfg.activityPlantThreshold = Math.max(
      1,
      Number(cfg.activityPlantThreshold || 1) - Number(normal.N_ACTIVITY_PLANTS || 0) * stackCount(state, "N_ACTIVITY_PLANTS")
    );
    cfg.tacticalPlantAdd = Number(normal.N_BURST_PLANTS || 0);
    cfg.tacticalHerbAdd = Number(normal.N_BURST_HERBS || 0);

    const scoreMultipliers = {
      herbFeed: 1 + scoreAmount(settings, "N_FEED_SCORE") * stackCount(state, "N_FEED_SCORE") + scoreAmount(settings, "N_HERB_SCORE") * stackCount(state, "N_HERB_SCORE"),
      carnPred: 1 + scoreAmount(settings, "N_FEED_SCORE") * stackCount(state, "N_FEED_SCORE") + scoreAmount(settings, "N_CARN_SCORE") * stackCount(state, "N_CARN_SCORE"),
      herbBirth: 1 + scoreAmount(settings, "N_BIRTH_SCORE") * stackCount(state, "N_BIRTH_SCORE") + scoreAmount(settings, "N_HERB_SCORE") * stackCount(state, "N_HERB_SCORE"),
      carnBirth: 1 + scoreAmount(settings, "N_BIRTH_SCORE") * stackCount(state, "N_BIRTH_SCORE") + scoreAmount(settings, "N_CARN_SCORE") * stackCount(state, "N_CARN_SCORE"),
      herbSurvival: 1 + scoreAmount(settings, "N_SURV_SCORE") * stackCount(state, "N_SURV_SCORE") + scoreAmount(settings, "N_HERB_SCORE") * stackCount(state, "N_HERB_SCORE"),
      carnSurvival: 1 + scoreAmount(settings, "N_SURV_SCORE") * stackCount(state, "N_SURV_SCORE") + scoreAmount(settings, "N_CARN_SCORE") * stackCount(state, "N_CARN_SCORE")
    };

    const childBonuses = {
      herb: Number(normal.N_HERB_CHILD || 0) * stackCount(state, "N_HERB_CHILD"),
      carn: Number(normal.N_CARN_CHILD || 0) * stackCount(state, "N_CARN_CHILD")
    };

    const setConfig = {};
    for (const id of SET_IDS) setConfig[id] = deepClone(settings.set[id]);

    /* A set value is authoritative only while its ability is enabled. */
    if (hasSet(state, "S_PLANT_LIFECYCLE")) {
      cfg.plantLife = numericSetting(settings, "S_PLANT_LIFECYCLE", "life", cfg.plantLife);
      cfg.plantRegrow = numericSetting(settings, "S_PLANT_LIFECYCLE", "regrow", cfg.plantRegrow);
      cfg.lifecycleSeedChance = numericSetting(settings, "S_PLANT_LIFECYCLE", "seedChance", cfg.lifecycleSeedChance);
      cfg.lifecycleSeedRadius = numericSetting(settings, "S_PLANT_LIFECYCLE", "radius", cfg.lifecycleSeedRadius);
    }
    if (hasSet(state, "S_EATEN_PLANT_DORMANCY")) {
      cfg.eatenDormancyChance = numericSetting(settings, "S_EATEN_PLANT_DORMANCY", "chance", cfg.eatenDormancyChance);
      cfg.eatenDormancyLife = numericSetting(settings, "S_EATEN_PLANT_DORMANCY", "life", cfg.eatenDormancyLife || cfg.plantRegrow || 72);
      cfg.plantRegrow = cfg.eatenDormancyLife;
    }
    if (hasSet(state, "S_PREDATION_CORPSE")) {
      cfg.predationCorpseChance = numericSetting(settings, "S_PREDATION_CORPSE", "chance", cfg.predationCorpseChance);
    }
    if (hasSet(state, "S_HERB_PLANT_SENSE")) {
      cfg.herbPlantSenseHpFrac = numericSetting(settings, "S_HERB_PLANT_SENSE", "hpFrac", cfg.herbPlantSenseHpFrac);
      cfg.herbPlantSenseRadius = numericSetting(settings, "S_HERB_PLANT_SENSE", "radius", cfg.herbPlantSenseRadius);
    }
    if (hasSet(state, "S_HERB_DANGER_SENSE")) {
      cfg.herbDangerSenseHpFrac = numericSetting(settings, "S_HERB_DANGER_SENSE", "hpFrac", cfg.herbDangerSenseHpFrac);
      cfg.dangerSenseRadius = numericSetting(settings, "S_HERB_DANGER_SENSE", "radius", cfg.dangerSenseRadius);
      cfg.dangerAvoidChance = numericSetting(settings, "S_HERB_DANGER_SENSE", "chance", cfg.dangerAvoidChance);
    }
    if (hasSet(state, "S_CARN_HIGH_HP_SENSE")) {
      cfg.carnHighHpSenseFrac = numericSetting(settings, "S_CARN_HIGH_HP_SENSE", "hpFrac", cfg.carnHighHpSenseFrac);
      cfg.carnHighHpSenseRadius = numericSetting(settings, "S_CARN_HIGH_HP_SENSE", "radius", cfg.carnHighHpSenseRadius);
    }

    const stageInSet = Number(cfg.stageInSet ?? 1);
    if (!Number.isInteger(stageInSet) || stageInSet < 1 || stageInSet > 6) throw new Error('stageInSet must be 1..6');
    const stageTimeBonusSeconds = hasSet(state, "S_STAGE_TIME")
      ? stageInSet * numericSetting(settings, "S_STAGE_TIME", "secondsPerStage", 1)
      : 0;
    const stageTimeBonusTurns = stageTimeBonusSeconds * Number(cfg.turnsPerSecond || 4);
    const baseSeconds = Number(baseStageSeconds || 0);
    const stageSecondsWithAbility = baseSeconds + stageTimeBonusSeconds;
    const stageTurns = Math.round(baseSeconds * Number(cfg.turnsPerSecond || 4));
    const stageTurnsWithAbility = stageTurns + Math.round(stageTimeBonusTurns);

    return {
      cfg,
      scoreMultipliers,
      childBonuses,
      /* stageSeconds is deliberately the driver's base value. */
      stageSeconds: baseSeconds,
      stageTurns,
      stageTimeBonusSeconds,
      stageTimeBonusTurns,
      stageSecondsWithAbility,
      stageTurnsWithAbility,
      corpseLife: Number(cfg.corpseLife || 0),
      setRewards: [...(state.setRewards || [])],
      abilityValues: {
        normal: {...normal},
        set: deepClone(setConfig),
        normalStackCap: settings.normalStackCap
      }
    };
  }

  function animal(world, type, cfg, x = null, y = null, hp = null, dir = null, parentId = null) {
    if (x === null) x = rint(world, cfg.cols);
    if (y === null) y = rint(world, cfg.rows);
    if (dir === null) dir = rint(world, 4);
    const maxHp = type === "herb" ? cfg.herbMax : cfg.carnMax;
    const initialFrac = cfg[`${type}InitialHpFrac`] ?? 0.5;
    const id = world.id++;
    const moveEvery = type === "herb" ? cfg.herbMoveEvery : cfg.carnMoveEvery;
    const hpEvery = Math.max(1, Math.round(cfg.hpDrainEvery || 1));
    const out = {
      id,
      type,
      x,
      y,
      hp: hp ?? maxHp * initialFrac,
      dir,
      alive: true,
      movePhase: (id - 1) % Math.max(1, moveEvery || 1),
      hpPhase: (id - 1) % hpEvery
    };
    observeIndividual(world, {kind: "spawn", actor: out, parentId});
    return out;
  }

  function addPlantSite(world, x, y, age = 0) {
    const siteKey = key(x, y);
    if (world.plantSites.has(siteKey)) return false;
    world.plantSites.set(siteKey, {x, y, state: "alive", age});
    return true;
  }

  function seedWorld(seed, cfg, abilityState, observer = null) {
    const world = freshWorld(seed);
    if (observer) world.observer = observer;
    Object.defineProperty(world, "abilityState", {value: abilityState, writable: true, enumerable: false});
    const lifecycle = hasSet(abilityState, "S_PLANT_LIFECYCLE");
    const target = Math.min(Number(cfg.initialPlants || 0), cfg.cols * cfg.rows);
    while (world.plantSites.size < target) {
      const x = rint(world, cfg.cols);
      const y = rint(world, cfg.rows);
      const age = lifecycle ? rint(world, Math.max(1, Math.round(cfg.plantLife || 180))) : 0;
      addPlantSite(world, x, y, age);
    }
    for (let i = 0; i < Number(cfg.initialHerbs || 0); i++) world.herbs.push(animal(world, "herb", cfg));
    for (let i = 0; i < Number(cfg.initialCarns || 0); i++) world.carns.push(animal(world, "carn", cfg));
    return world;
  }

  function globalEmptyPlantSpot(world, cfg) {
    const total = cfg.cols * cfg.rows;
    if (world.plantSites.size >= total) return null;
    for (let tries = 0; tries < 64; tries++) {
      const x = rint(world, cfg.cols);
      const y = rint(world, cfg.rows);
      if (!world.plantSites.has(key(x, y))) return [x, y];
    }
    const spots = [];
    for (let x = 0; x < cfg.cols; x++) {
      for (let y = 0; y < cfg.rows; y++) {
        if (!world.plantSites.has(key(x, y))) spots.push([x, y]);
      }
    }
    return spots.length ? spots[rint(world, spots.length)] : null;
  }

  function localEmptyPlantSpots(world, cx, cy, radius, cfg, includeCenter = false) {
    const result = [];
    const seen = new Set();
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dy = -radius; dy <= radius; dy++) {
        if (!includeCenter && dx === 0 && dy === 0) continue;
        const x = wx(cx + dx, cfg);
        const y = wy(cy + dy, cfg);
        const siteKey = key(x, y);
        if (seen.has(siteKey) || world.plantSites.has(siteKey)) continue;
        seen.add(siteKey);
        result.push([x, y]);
      }
    }
    return result;
  }

  function placeGeneratedPlant(world, origin, radius, cfg) {
    const spots = localEmptyPlantSpots(world, origin.x, origin.y, radius, cfg, false);
    const spot = spots.length ? spots[rint(world, spots.length)] : null;
    return spot ? addPlantSite(world, spot[0], spot[1], 0) : false;
  }

  function plantStep(world, cfg, state) {
    const lifecycle = hasSet(state, "S_PLANT_LIFECYCLE");
    const eatenDormancy = hasSet(state, "S_EATEN_PLANT_DORMANCY");
    if (!lifecycle && !eatenDormancy) return;

    const withered = [];
    for (const plant of world.plantSites.values()) {
      plant.age++;
      if (lifecycle && plant.state === "alive" && plant.age >= cfg.plantLife) {
        plant.state = "dormant";
        plant.age = 0;
        plant.dormantReason = "lifecycle";
        inc(world, "plantWithered");
        inc(world, "lifecycleWither");
        withered.push({x: plant.x, y: plant.y});
      } else if (plant.state === "dormant" && plant.age >= cfg.plantRegrow) {
        const dormantReason = plant.dormantReason;
        plant.state = "alive";
        plant.age = 0;
        if (dormantReason === "eaten") inc(world, "eatenPlantDormancyRegrow");
        delete plant.dormantReason;
        inc(world, "plantRegrown");
        if (dormantReason === "lifecycle") inc(world, "lifecycleRegrow");
      }
    }

    if (!lifecycle) return;
    for (const origin of withered) {
      inc(world, "lifecycleSeedAttempts");
      inc(world, "lifecycleSeedChanceTrials");
      const chance = Math.max(0, Math.min(1, Number(cfg.lifecycleSeedChance || 0)));
      if (rnum(world) >= chance) {
        inc(world, "lifecycleSeedChanceFailures");
        inc(world, "lifecycleSeedFailure");
        continue;
      }
      if (placeGeneratedPlant(world, origin, Number(cfg.lifecycleSeedRadius || 2), cfg)) {
        inc(world, "lifecycleSeedsCreated");
        inc(world, "lifecycleSeedSuccess");
      } else {
        inc(world, "lifecycleSeedNoEmptyFailures");
        inc(world, "lifecycleSeedFailure");
      }
    }
  }

  function normalDir(world, actor, cfg) {
    const random = rnum(world);
    if (random < cfg.inertiaStraight) return actor.dir;
    if (random < cfg.inertiaStraight + cfg.inertiaLeft) return (actor.dir + 3) % 4;
    if (random < cfg.inertiaStraight + cfg.inertiaLeft + cfg.inertiaRight) return (actor.dir + 1) % 4;
    return (actor.dir + 2) % 4;
  }

  function move(actor, direction, cfg) {
    actor.dir = direction;
    const [dx, dy] = DIRS[direction];
    actor.x = wx(actor.x + dx, cfg);
    actor.y = wy(actor.y + dy, cfg);
  }

  function stepDirsToward(actor, target, cfg) {
    let best = Infinity;
    const dirs = [];
    for (let direction = 0; direction < 4; direction++) {
      const [dx, dy] = DIRS[direction];
      const nx = wx(actor.x + dx, cfg);
      const ny = wy(actor.y + dy, cfg);
      const distance = torusManhattan(nx, ny, target.x, target.y, cfg);
      if (distance < best) {
        best = distance;
        dirs.length = 0;
        dirs.push(direction);
      } else if (distance === best) {
        dirs.push(direction);
      }
    }
    return dirs;
  }

  /* Manhattan radius 2 and random tie break are the documented provisional rule. */
  function nearestPlantTarget(world, actor, cfg, radius = 2) {
    for (let distance = 1; distance <= radius; distance++) {
      const candidates = [];
      for (let dx = -distance; dx <= distance; dx++) {
        const remainder = distance - Math.abs(dx);
        const dys = remainder === 0 ? [0] : [-remainder, remainder];
        for (const dy of dys) {
          const x = wx(actor.x + dx, cfg);
          const y = wy(actor.y + dy, cfg);
          const plant = world.plantSites.get(key(x, y));
          if (plant && plant.state === "alive") candidates.push(plant);
        }
      }
      if (candidates.length) return candidates[rint(world, candidates.length)];
    }
    return null;
  }

  function nearestAnimalTarget(world, actor, type, cfg, radius = 2) {
    const candidates = world[type === "herb" ? "herbs" : "carns"].filter(
      candidate => candidate.alive && candidate !== actor && torusManhattan(actor.x, actor.y, candidate.x, candidate.y, cfg) <= radius
    );
    if (!candidates.length) return null;
    let nearestDistance = Infinity;
    let nearest = [];
    for (const candidate of candidates) {
      const distance = torusManhattan(actor.x, actor.y, candidate.x, candidate.y, cfg);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearest = [candidate];
      } else if (distance === nearestDistance) {
        nearest.push(candidate);
      }
    }
    return nearest[rint(world, nearest.length)];
  }

  function directionsAway(actor, target, cfg) {
    let best = -Infinity;
    const dirs = [];
    for (let direction = 0; direction < 4; direction++) {
      const [dx, dy] = DIRS[direction];
      const nx = wx(actor.x + dx, cfg);
      const ny = wy(actor.y + dy, cfg);
      const distance = torusManhattan(nx, ny, target.x, target.y, cfg);
      if (distance > best) {
        best = distance;
        dirs.length = 0;
        dirs.push(direction);
      } else if (distance === best) {
        dirs.push(direction);
      }
    }
    return dirs;
  }

  function herbMove(world, herb, cfg, state) {
    herb.__guidedPlantSense = false;
    herb.__guidedDangerSense = false;

    if (hasSet(state, "S_HERB_DANGER_SENSE") && herb.hp >= cfg.herbMax * cfg.herbDangerSenseHpFrac) {
      inc(world, "dangerSenseEligible", 1, ["herbDangerSenseEligible"]);
      /* Latest rule is nearest carnivore in radius 2; tie is random. */
      const carn = nearestAnimalTarget(world, herb, "carn", cfg, Number(cfg.dangerSenseRadius || 2));
      if (carn) {
        inc(world, "dangerSenseDetected", 1, ["herbDangerSenseDetected"]);
        inc(world, "dangerSenseAttempts", 1, ["herbDangerSenseAttempts"]);
        if (rnum(world) < Math.max(0, Math.min(1, Number(cfg.dangerAvoidChance || 0)))) {
          const dirs = directionsAway(herb, carn, cfg);
          move(herb, dirs[rint(world, dirs.length)], cfg);
          herb.__guidedDangerSense = true;
          inc(world, "dangerSenseGuided", 1, ["herbDangerSenseGuided"]);
          return;
        }
      }
    }

    if (hasSet(state, "S_HERB_PLANT_SENSE") && herb.hp <= cfg.herbMax * cfg.herbPlantSenseHpFrac) {
      inc(world, "plantSenseEligible", 1, ["herbPlantSenseEligible"]);
      const plant = nearestPlantTarget(world, herb, cfg, Number(cfg.herbPlantSenseRadius || 2));
      if (plant) {
        inc(world, "plantSenseDetected", 1, ["herbPlantSenseDetected"]);
        const dirs = stepDirsToward(herb, plant, cfg);
        move(herb, dirs[rint(world, dirs.length)], cfg);
        herb.__guidedPlantSense = true;
        inc(world, "plantSenseGuided", 1, ["herbPlantSenseGuided"]);
        return;
      }
    }
    move(herb, normalDir(world, herb, cfg), cfg);
  }

  function legacyCarnMoveChance(carn, cfg) {
    const hasLegacyThresholds = Number.isFinite(Number(cfg.carnMoveLowHpFrac)) || Number.isFinite(Number(cfg.carnMoveHighHpFrac));
    if (hasLegacyThresholds && cfg.carnMoveChance === undefined) {
      const fraction = cfg.carnMax > 0 ? carn.hp / cfg.carnMax : 0;
      return fraction <= Number(cfg.carnMoveLowHpFrac)
        ? Number(cfg.carnMoveLowChance)
        : (fraction >= Number(cfg.carnMoveHighHpFrac) ? Number(cfg.carnMoveHighChance) : Number(cfg.carnMove ?? 1));
    }
    return Number(cfg.carnMoveChance ?? cfg.carnMove ?? 1);
  }

  function carnMove(world, carn, cfg, state) {
    carn.__guidedHighHpSense = false;
    if (rnum(world) >= Math.max(0, Math.min(1, legacyCarnMoveChance(carn, cfg)))) return false;

    if (hasSet(state, "S_CARN_HIGH_HP_SENSE") && carn.hp >= cfg.carnMax * cfg.carnHighHpSenseFrac) {
      inc(world, "carnHighHpSenseEligible");
      const herb = nearestAnimalTarget(world, carn, "herb", cfg, Number(cfg.carnHighHpSenseRadius || 2));
      if (herb) {
        inc(world, "carnHighHpSenseDetected");
        const dirs = stepDirsToward(carn, herb, cfg);
        move(carn, dirs[rint(world, dirs.length)], cfg);
        carn.__guidedHighHpSense = true;
        inc(world, "carnHighHpSenseGuided");
        return true;
      }
    }
    move(carn, normalDir(world, carn, cfg), cfg);
    return true;
  }

  function opportunityDue(world, actor, every) {
    const period = Math.max(1, Math.round(every || 1));
    return (world.turn + (actor.movePhase || 0)) % period === 0;
  }

  function hpDrainDue(world, actor, cfg) {
    const period = Math.max(1, Math.round(cfg.hpDrainEvery || 1));
    return (world.turn + (actor.hpPhase || 0)) % period === 0;
  }

  function addActivityPlantCredit(world, cfg, amount, source) {
    if (!amount || amount <= 0) return;
    world.activityPlantPool += amount;
    const threshold = Math.max(1e-9, cfg.activityPlantThreshold || 1);
    while (world.activityPlantPool >= threshold) {
      const spot = globalEmptyPlantSpot(world, cfg);
      if (!spot) break;
      if (!addPlantSite(world, spot[0], spot[1], 0)) break;
      inc(world, "activityPlantsCreated");
      if (source === "herb_feed") inc(world, "activityHerbPlantsCreated");
      if (source === "carn_predation") inc(world, "activityCarnPlantsCreated");
      world.activityPlantPool -= threshold;
      observeIndividual(world, {kind: "plant_supply", source, amount: 1});
    }
  }

  function eatPlant(world, x, y, cfg, state) {
    const plant = world.plantSites.get(key(x, y));
    if (!plant || plant.state !== "alive") return false;
    if (hasSet(state, "S_EATEN_PLANT_DORMANCY")) {
      inc(world, "eatenPlantDormancyTrials");
      const chance = Math.max(0, Math.min(1, Number(cfg.eatenDormancyChance || 0)));
      if (rnum(world) < chance) {
        plant.state = "dormant";
        plant.age = 0;
        plant.dormantReason = "eaten";
        inc(world, "eatenPlantDormant");
        inc(world, "eatenPlantDormancySuccess");
      } else {
        world.plantSites.delete(key(x, y));
        inc(world, "eatenPlantDormancyFailure");
      }
    } else {
      world.plantSites.delete(key(x, y));
    }
    inc(world, "plantEaten");
    addActivityPlantCredit(world, cfg, cfg.activityHerbWeight || 0, "herb_feed");
    return true;
  }

  function createCorpseAt(world, x, y, cause) {
    world.corpses.push({id: world.id++, x, y, age: 0});
    if (cause === "predation") inc(world, "predationCorpsesCreated");
    else inc(world, "naturalCorpsesCreated");
  }

  function doubleBirth(world, parent, newborn, births, cfg, state) {
    if (!hasSet(state, "S_DOUBLE_BIRTH")) return;
    const prefix = parent.type === "herb" ? "doubleBirthHerb" : "doubleBirthCarn";
    inc(world, `${prefix}Trials`);
    const setValue = settings.set.S_DOUBLE_BIRTH;
    const chance = isObject(setValue) ? Number(setValue.chance) : Number(setValue);
    if (rnum(world) < Math.max(0, Math.min(1, Number.isFinite(chance) ? chance : 0.10))) {
      inc(world, `${prefix}Activations`);
      const extra = animal(world, parent.type, cfg, parent.x, parent.y, newborn.hp, parent.dir, parent.id);
      births.push(extra);
      if (parent.type === "herb") inc(world, "herbBirths");
      else inc(world, "carnBirths");
      inc(world, `${prefix}ExtraBirths`);
    } else {
      inc(world, `${prefix}Failures`);
    }
  }

  function feed(world, actor, gain, max, child, births, cfg, childBonus = 0, preyId = null, state = null) {
    const hpBefore = actor.hp;
    let childId = null;
    let extraChildIds = [];
    const reachesMax = actor.hp < max && actor.hp + gain >= max;
    if (reachesMax) {
      const parentFrac = cfg[`${actor.type}ParentHpFrac`] ?? 0.5;
      const childFrac = cfg[`${actor.type}ChildHpFrac`] ?? 0.5;
      actor.hp = max * parentFrac;
      const newborn = animal(world, actor.type, cfg, actor.x, actor.y, Math.min(max, max * childFrac + childBonus), actor.dir, actor.id);
      (births || []).push(newborn);
      childId = newborn.id;
      if (actor.type === "herb") inc(world, "herbBirths");
      else inc(world, "carnBirths");
      if (state) {
        const before = (births || []).length;
        doubleBirth(world, actor, newborn, births || [], cfg, state);
        const current = (births || []).slice(before);
        extraChildIds = current.map(childActor => childActor.id);
      }
    } else {
      actor.hp = Math.min(max, actor.hp + gain);
    }
    observeIndividual(world, {
      kind: actor.type === "herb" ? "feed" : "predation",
      actor,
      hpBefore,
      hpAfter: actor.hp,
      childId,
      extraChildIds,
      preyId,
      gain
    });
  }

  function corpseNormalGenerationAttempts(world, corpse, cfg) {
    inc(world, "corpsePlantAttempts");
    const success = placeGeneratedPlant(world, corpse, Number(cfg.corpseRadius || 2), cfg);
    if (success) inc(world, "corpsePlantsCreated");
    if (success) observeIndividual(world, {kind: "plant_supply", source: "corpse", amount: 1});
  }

  function corpseStep(world, cfg, state, effective) {
    const totalLife = Number(effective.corpseLife || cfg.corpseLife || 0);
    const interval = Math.max(1, Math.round(cfg.corpseInterval || 1));
    for (const corpse of world.corpses) {
      corpse.age++;
      if (corpse.age <= totalLife && corpse.age % interval === 0) {
        corpseNormalGenerationAttempts(world, corpse, cfg);
      }
    }
    world.corpses = world.corpses.filter(corpse => corpse.age < totalLife);
  }

  function step(world, effective, state) {
    const cfg = effective.cfg;
    world.turn++;
    plantStep(world, cfg, state);
    const herbBirths = [];
    const carnBirths = [];

    for (const herb of world.herbs) {
      if (!herb.alive) continue;
      const hpBefore = herb.hp;
      if (hpDrainDue(world, herb, cfg)) {
        herb.hp -= cfg.hpDrainAmount;
        inc(world, "herbHpDrains");
      }
      const opportunity = opportunityDue(world, herb, cfg.herbMoveEvery);
      let moved = false;
      if (opportunity) {
        inc(world, "herbMoveOpportunities");
        if (rnum(world) < Number(cfg.herbMoveChance ?? 1)) {
          herbMove(world, herb, cfg, state);
          inc(world, "herbMoves");
          moved = true;
        }
      }
      observeIndividual(world, {kind: "tick", actor: herb, hpBefore, hpAfter: herb.hp, opportunity, moved});
      if (eatPlant(world, herb.x, herb.y, cfg, state)) {
        feed(world, herb, cfg.herbGain, cfg.herbMax, cfg.herbChild, herbBirths, cfg, effective.childBonuses.herb, null, state);
      }
      if (herb.hp <= 0) {
        herb.alive = false;
        inc(world, "herbNaturalDeaths");
        observeIndividual(world, {kind: "death", actor: herb, cause: "starvation", hpBefore: herb.hp, hpAfter: herb.hp});
        createCorpseAt(world, herb.x, herb.y, "natural");
      }
      delete herb.__guidedPlantSense;
      delete herb.__guidedDangerSense;
    }
    world.herbs = world.herbs.filter(herb => herb.alive);
    world.herbs.push(...herbBirths);

    const herbCells = new Map();
    for (const herb of world.herbs) {
      const cellKey = key(herb.x, herb.y);
      if (!herbCells.has(cellKey)) herbCells.set(cellKey, []);
      herbCells.get(cellKey).push(herb);
    }

    for (const carn of world.carns) {
      if (!carn.alive) continue;
      const hpBefore = carn.hp;
      if (hpDrainDue(world, carn, cfg)) {
        carn.hp -= cfg.hpDrainAmount;
        inc(world, "carnHpDrains");
      }
      let moved = false;
      const opportunity = opportunityDue(world, carn, cfg.carnMoveEvery);
      if (opportunity) {
        inc(world, "carnMoveOpportunities");
        moved = carnMove(world, carn, cfg, state);
        if (moved) inc(world, "carnMoves");
      }
      observeIndividual(world, {kind: "tick", actor: carn, hpBefore, hpAfter: carn.hp, opportunity, moved});
      const cellList = herbCells.get(key(carn.x, carn.y));
      const prey = cellList ? cellList.find(herb => herb.alive) : null;
      if (prey) {
        prey.alive = false;
        inc(world, "herbEaten");
        addActivityPlantCredit(world, cfg, cfg.activityCarnWeight || 0, "carn_predation");
        observeIndividual(world, {kind: "death", actor: prey, cause: "predation", killerId: carn.id, hpBefore: prey.hp, hpAfter: prey.hp});
        if (hasSet(state, "S_PREDATION_CORPSE")) {
          inc(world, "predationCorpseTrials");
          if (rnum(world) < Math.max(0, Math.min(1, Number(cfg.predationCorpseChance || 0)))) {
            createCorpseAt(world, prey.x, prey.y, "predation");
            inc(world, "predationCorpseSuccess");
          } else {
            inc(world, "predationCorpseFailure");
          }
        }
        if (carn.__guidedHighHpSense) inc(world, "carnHighHpSenseGuidedPredations");
        feed(world, carn, cfg.carnGain, cfg.carnMax, cfg.carnChild, carnBirths, cfg, effective.childBonuses.carn, prey.id, state);
      }
      if (carn.hp <= 0) {
        carn.alive = false;
        inc(world, "carnNaturalDeaths");
        observeIndividual(world, {kind: "death", actor: carn, cause: "starvation", hpBefore: carn.hp, hpAfter: carn.hp});
        createCorpseAt(world, carn.x, carn.y, "natural");
      }
      delete carn.__guidedHighHpSense;
    }
    world.herbs = world.herbs.filter(herb => herb.alive);
    world.carns = world.carns.filter(carn => carn.alive);
    world.carns.push(...carnBirths);
    corpseStep(world, cfg, state, effective);
  }

  function applyPendingOneShots(world, state, effective) {
    const cfg = effective.cfg;
    const pending = state.pendingOneShots || {};
    const requested = {
      plants: Number(pending.N_BURST_PLANTS || 0) * Number(cfg.tacticalPlantAdd || 0),
      herbs: Number(pending.N_BURST_HERBS || 0) * Number(cfg.tacticalHerbAdd || 0)
    };
    const added = {plants: 0, herbs: 0};
    inc(world, "oneShotPlantsRequested", requested.plants, ["pRequested"]);
    inc(world, "oneShotHerbsRequested", requested.herbs, ["hRequested"]);
    for (let i = 0; i < requested.plants; i++) {
      const spot = globalEmptyPlantSpot(world, cfg);
      if (!spot) break;
      if (addPlantSite(world, spot[0], spot[1], 0)) added.plants++;
    }
    for (let i = 0; i < requested.herbs; i++) {
      world.herbs.push(animal(world, "herb", cfg));
      added.herbs++;
    }
    inc(world, "oneShotPlantsCreated", added.plants, ["pCreated"]);
    inc(world, "oneShotHerbsAdded", added.herbs, ["hAdded"]);
    if (!state.pendingOneShots) state.pendingOneShots = {};
    state.pendingOneShots.N_BURST_PLANTS = 0;
    state.pendingOneShots.N_BURST_HERBS = 0;
    return {requested, added};
  }

  function scoreStage(raw, effective) {
    const cfg = effective.cfg;
    const m = effective.scoreMultipliers;
    const units = {
      herbFeed: Number(cfg.scoreHerbFeed || 0) * m.herbFeed,
      carnPred: Number(cfg.scoreCarnPred || 0) * m.carnPred,
      herbBirth: Number(cfg.scoreHerbBirth || 0) * m.herbBirth,
      carnBirth: Number(cfg.scoreCarnBirth || 0) * m.carnBirth,
      herbSurvival: Number(cfg.scoreHerbSurvival || 0) * m.herbSurvival,
      carnSurvival: Number(cfg.scoreCarnSurvival || 0) * m.carnSurvival
    };
    const components = {
      herbFeed: Number(raw.plantEaten || 0) * units.herbFeed,
      carnPred: Number(raw.herbEaten || 0) * units.carnPred,
      herbBirth: Number(raw.herbBirths || 0) * units.herbBirth,
      carnBirth: Number(raw.carnBirths || 0) * units.carnBirth,
      herbSurvival: Number(raw.endHerbs || 0) * units.herbSurvival,
      carnSurvival: Number(raw.endCarns || 0) * units.carnSurvival
    };
    return {units, multipliers: {...m}, components, total: Object.values(components).reduce((sum, value) => sum + value, 0)};
  }

  return {
    VERSION,
    values: deepFreeze(deepClone(settings)),
    NORMAL_ABILITIES,
    SET_REWARDS,
    NORMAL_IDS,
    SET_IDS,
    createEngine,
    seedWorld,
    animal,
    step,
    worldCounts,
    eventsCopy,
    eventDelta,
    initialAbilityState,
    acquireAbility,
    effectiveState,
    applyPendingOneShots,
    makeRng,
    rnum,
    rint,
    makeEvents,
    freshWorld,
    feed,
    scoreStage,
    deriveSeed,
    addPlantSite,
    torusManhattan
  };
}

module.exports = {createEngine, DEFAULT_VALUES, VERSION};


return {createEngine,DEFAULT_VALUES,VERSION};
})();
/* END ./core.mjs */

/* BEGIN ./pairing.mjs — preserve ecology/progression; renderer and score-view are display code. */
V1R["./pairing.mjs"]=(()=>{
const assert={equal(a,b,message){if(a!==b)throw new Error(message)}};
const pairedWorld=function pairedWorld(e,c,x,seed,state){
  const cfg={...c.base,...c.master},w=e.seedWorld(seed+'|core-world',cfg,e.initialAbilityState());
  if(state.setRewards.includes('S_PLANT_LIFECYCLE')){const rng=e.makeRng(seed+'|lifecycle-initial-age'),life=c.values.set.S_PLANT_LIFECYCLE.life;
    for(const p of w.plantSites.values())p.age=e.rint(rng,life);}
  const plants=new Map();for(const p of w.plantSites.values()){
    const px=Math.floor(p.x*x.cols/c.master.cols),py=Math.floor(p.y*x.rows/c.master.rows),k=px+','+py;
    if(!plants.has(k)&&plants.size<x.plants)plants.set(k,{...p,x:px,y:py});}
  assert.equal(plants.size,x.plants,'insufficient projected unique plants');w.plantSites=plants;w.herbs=w.herbs.slice(0,x.herbs);
  for(const a of [...w.herbs,...w.carns]){a.x=Math.floor(a.x*x.cols/c.master.cols);a.y=Math.floor(a.y*x.rows/c.master.rows);}
  return w;
};
const worldState=function worldState(w){return {turn:w.turn,id:w.id,rngState:w.rngState,activityPlantPool:w.activityPlantPool,plants:[...w.plantSites.values()],herbs:w.herbs,carns:w.carns,corpses:w.corpses};};

return {pairedWorld,worldState};
})();
/* END ./pairing.mjs */

/* BEGIN ./session.mjs — preserve ecology/progression; renderer and score-view are display code. */
V1R["./session.mjs"]=(()=>{
// Runtime-neutral Stage1 orchestration; all ecology and initial projection are injected from the existing runner.
const SCORE = Object.freeze({scoreHerbFeed:1,scoreCarnPred:30,scoreHerbBirth:20,scoreCarnBirth:120,scoreHerbSurvival:4,scoreCarnSurvival:15});
const DEFAULT_SEED = 'v1r-individual-363|run:1';
const SET_TEXT = Object.freeze({
  S_STAGE_TIME:['時間延長','各SETのSTAGE 1〜6で＋1〜＋6秒。次のSETでは＋1秒から。'],
  S_HERB_PLANT_SENSE:['植物察知','HP40%以下の草食が半径2の最寄りの植物へ向かう。'],
  S_HERB_DANGER_SENSE:['危険察知','HP65%以上の草食が半径2の肉食から70%の確率で離れる。'],
  S_PLANT_LIFECYCLE:['植物の周期','植物は180 Turnで休眠し、72 Turnで再生。自然枯死時25%で半径2に種子を散布。'],
  S_EATEN_PLANT_DORMANCY:['被食植物の再生','食べられた植物の10%が休眠し、72 Turn後に同じ場所で再生。'],
  S_PREDATION_CORPSE:['捕食の還元','捕食された草食の20%が死体を残す。'],
  S_DOUBLE_BIRTH:['双子の誕生','草食・肉食の通常繁殖時、10%で子がもう1体生まれる。'],
  S_CARN_HIGH_HP_SENSE:['肉食の獲物察知','HP70%以上の肉食が半径2の最寄りの草食へ向かう。']
});
function offerAbilities(createEngine, values, seed) {
  const engine=createEngine(values),rng=engine.makeRng(seed+'|stage1-set-offers-v1'),pool=[...engine.SET_IDS];
  // Independent choice RNG; offers never consume world RNG.
  for(let i=pool.length-1;i>0;i--){const j=engine.rint(rng,i+1);[pool[i],pool[j]]=[pool[j],pool[i]];}
  return pool.slice(0,3);
}
function createSession(api, base, seed, ability=null) {
  const engine=api.createEngine(base.values),state=engine.initialAbilityState();
  if(ability)engine.acquireAbility(state,ability,'set');
  const condition={id:'map28x18_h6',cols:28,rows:18,expandedCols:33,expandedRows:21,plants:66,herbs:6};
  const cfg={...base.base,...SCORE,cols:28,rows:18,initialPlants:66,initialHerbs:6,initialCarns:1,turnsPerSecond:4,stageInSet:1};
  const world=api.pairedWorld(engine,base,condition,seed,state),effective=engine.effectiveState(state,25,cfg);
  const limit=effective.stageTurnsWithAbility;
  const metrics=()=>{const n=engine.worldCounts(world),e=world.events;return {turn:world.turn,plants:n.plants,herbs:n.herbs,carns:n.carns,plantEaten:e.plantEaten,herbBirths:e.herbBirths,carnBirths:e.carnBirths,herbEaten:e.herbEaten};};
  return {engine,state,world,cfg,effective,seed,ability,limit,turnsPerSecond:4,
    get done(){return world.turn>=limit;},
    step(){if(world.turn>=limit)return false;engine.step(world,effective,state);return true;},
    snapshot:()=>api.worldState(world),metrics,
    score(){const n=engine.worldCounts(world);return engine.scoreStage({...world.events,endHerbs:world.turn===limit?n.herbs:0,endCarns:world.turn===limit?n.carns:0},effective);},
    diagnostic(){return {seed,ability,limit,turnsPerSecond:4,...metrics(),score:this.score(),events:{...world.events}};}
  };
}
class FixedClock {
  constructor(session,startMs,speed=1){
    if(![1,4,8].includes(speed))throw Error('再生速度は1x/4x/8xです');
    this.session=session;this.lastMs=startMs;this.startTurn=session.world.turn;this.turnBudget=0;this.speed=speed;
  }
  advance(nowMs){
    const delta=Math.max(0,nowMs-this.lastMs);this.lastMs=Math.max(nowMs,this.lastMs);
    this.turnBudget+=delta*this.session.turnsPerSecond*this.speed/1000;
    const target=Math.min(this.session.limit,this.startTurn+Math.floor(this.turnBudget+1e-9));
    let changed=false;while(this.session.world.turn<target){if(!this.session.step())break;changed=true;}return changed;
  }
  setSpeed(speed,nowMs){
    if(![1,4,8].includes(speed))throw Error('再生速度は1x/4x/8xです');
    this.advance(nowMs);this.speed=speed;
  }
}

return {SCORE,DEFAULT_SEED,SET_TEXT,offerAbilities,createSession,FixedClock};
})();
/* END ./session.mjs */

/* BEGIN ./set1-session.mjs — preserve ecology/progression; renderer and score-view are display code. */
V1R["./set1-session.mjs"]=(()=>{
const {createSession,offerAbilities}=V1R["./session.mjs"];
const RESULT_SCHEMA_VERSION=1;
const RUN_LOG_VERSION=1;
const RNG_VERSION='fnv1a32+mulberry32-v1';
const COUNT_KEYS=Object.freeze(['plants','dormantPlants','plantSites','herbs','carns','corpses']);

function normalOffers(engine,state,seed,nextStage){
  const rng=engine.makeRng(`${seed}|set1-normal-offers-v1|stage:${nextStage}`);
  const eligible=engine.NORMAL_IDS.filter(id=>(state.normalStacks[id]||0)<engine.values.normalStackCap);
  const sample=(pool,n)=>{pool=[...pool];for(let i=pool.length-1;i>0;i--){const j=engine.rint(rng,i+1);[pool[i],pool[j]]=[pool[j],pool[i]];}return pool.slice(0,n);};
  return [...sample(eligible.filter(id=>engine.NORMAL_ABILITIES[id].kind==='score'),1),...sample(eligible.filter(id=>engine.NORMAL_ABILITIES[id].kind!=='score'),2)];
}
function createSetSession(api,base,seed,ability=null){
  return createRunSession(api,base,seed,ability,1);
}
function setOffers(engine,state,seed,set){
  const pool=engine.SET_IDS.filter(id=>!state.setRewards.includes(id)),rng=engine.makeRng(`${seed}|set-offers-v2|set:${set}`);
  for(let i=pool.length-1;i>0;i--){const j=engine.rint(rng,i+1);[pool[i],pool[j]]=[pool[j],pool[i]];}
  return pool.slice(0,3);
}
function stableJson(value){
  if(Array.isArray(value))return `[${value.map(stableJson).join(',')}]`;
  if(value&&typeof value==='object')return `{${Object.keys(value).sort().map(k=>`${JSON.stringify(k)}:${stableJson(value[k])}`).join(',')}}`;
  return JSON.stringify(value);
}
function fnv1a32(text){let hash=2166136261>>>0;for(let i=0;i<text.length;i++){hash^=text.charCodeAt(i);hash=Math.imul(hash,16777619);}return (hash>>>0).toString(16).padStart(8,'0');}
function makeConfigHash(base){
  const relevant={experimentId:base.experimentId,schemaVersion:base.schemaVersion,base:base.base,values:base.values,master:base.master,maps:base.maps,stageSeconds:base.stageSeconds,turnsPerSecond:base.turnsPerSecond,stages:base.stages,expansionAfterStage:base.expansionAfterStage};
  return `fnv1a32:${fnv1a32(stableJson(relevant))}`;
}
function csvEscape(value){const text=value===null||value===undefined?'':String(value);return /[",\n\r]/.test(text)?`"${text.replaceAll('"','""')}"`:text;}
function abilityName(engine,id){return engine.NORMAL_ABILITIES[id]?.name||engine.SET_REWARDS[id]?.name||id||'';}
function abilityState(state){return {setRewards:[...(state.setRewards||[])],normalStacks:{...(state.normalStacks||{})}};}
function countsCopy(counts){const out={};for(const k of COUNT_KEYS)out[k]=Number(counts[k]||0);return out;}
function extremaSeed(counts){return {min:countsCopy(counts),max:countsCopy(counts)};}
function updateExtrema(extrema,counts){for(const k of COUNT_KEYS){const n=Number(counts[k]||0);extrema.min[k]=Math.min(extrema.min[k],n);extrema.max[k]=Math.max(extrema.max[k],n);}}
function selectionRecord(engine,{type,set,stage,slot,offeredIds,selectedId,state}){
  return {type,set,stage,slot,offered:(offeredIds||[]).map(id=>({id,name:abilityName(engine,id)})),selected:selectedId?{id:selectedId,name:abilityName(engine,selectedId)}:null,abilityState:abilityState(state)};
}
function stackText(stacks){return Object.keys(stacks||{}).sort().map(id=>`${id}:${stacks[id]}`).join('|');}
function idList(items){return (items||[]).map(x=>typeof x==='string'?x:x.id).join('|');}
function nameList(items){return (items||[]).map(x=>typeof x==='string'?x:x.name).join('|');}

function createRunSession(api,base,seed,ability=null,maxSets=2){
  if(![1,2].includes(maxSets))throw Error('対応するSET数は1または2です');
  const initial=createSession(api,base,seed,ability),{engine,state}=initial;
  let world=initial.world,cfg=initial.cfg,effective=initial.effective,stage=1,set=1,phase='running',startTurn=0,runOffset=0,beforeEvents={...world.events},currentWorldSeed=seed;
  const results=[],history=[],expansions=[],setStarts=[],selectionHistory=[],timeline=[];
  const initialOffers=offerAbilities(api.createEngine,base.values,seed);
  let currentEntry=selectionRecord(engine,{type:'set',set:1,stage:1,slot:'set-start',offeredIds:initialOffers,selectedId:ability,state});
  if(ability)selectionHistory.push(currentEntry);
  let stageStartCounts=engine.worldCounts(world),stageExtrema=extremaSeed(stageStartCounts),stageStartActivity=world.activityPlantPool,stageStartAbilityState=abilityState(state),extinction={plants:null,herbs:null,carns:null};
  const runMeta={resultSchemaVersion:RESULT_SCHEMA_VERSION,runLogVersion:RUN_LOG_VERSION,gameVersion:engine.VERSION,rulesetVersion:base.experimentId||`schema-${base.schemaVersion??'unknown'}`,rngVersion:RNG_VERSION,configHash:makeConfigHash(base),seed,startedAt:new Date().toISOString(),endedAt:null};
  const stagePlan=()=>Array.from({length:6},(_,i)=>engine.effectiveState(state,25,{...cfg,stageInSet:i+1}).stageTurnsWithAbility);
  const refresh=()=>{cfg={...cfg,stageInSet:stage};effective=engine.effectiveState(state,25,cfg);};
  const metrics=()=>{const n=engine.worldCounts(world);return {turn:world.turn,...n};};
  const recordStart=worldSeed=>setStarts.push({set,worldSeed,counts:engine.worldCounts(world),sets:[...state.setRewards],normalStacks:{...state.normalStacks},pendingOneShots:{...state.pendingOneShots}});
  recordStart(seed);
  const events=()=>engine.eventDelta(world.events,beforeEvents);
  const liveScore=()=>{const n=engine.worldCounts(world);return engine.scoreStage({...events(),endHerbs:phase==='running'?0:n.herbs,endCarns:phase==='running'?0:n.carns},effective);};
  const total=which=>results.filter(r=>!which||r.set===which).reduce((s,r)=>s+r.score.total,0);
  const beginStageTracking=entry=>{currentEntry=entry;stageStartCounts=engine.worldCounts(world);stageExtrema=extremaSeed(stageStartCounts);stageStartActivity=world.activityPlantPool;stageStartAbilityState=abilityState(state);extinction={plants:stageStartCounts.plants===0?0:null,herbs:stageStartCounts.herbs===0?0:null,carns:stageStartCounts.carns===0?0:null};};
  const updateStageTracking=()=>{const n=engine.worldCounts(world);updateExtrema(stageExtrema,n);const t=world.turn-startTurn;if(extinction.plants===null&&n.plants===0)extinction.plants=t;if(extinction.herbs===null&&n.herbs===0)extinction.herbs=t;if(extinction.carns===null&&n.carns===0)extinction.carns=t;return n;};
  const timelinePoint=()=>{const n=engine.worldCounts(world),stageScore=phase==='running'?liveScore().total:(results.at(-1)?.score.total||0);return {runTurn:runOffset+world.turn,set,stage,worldTurn:world.turn,stageTurn:world.turn-startTurn,...n,activity:world.activityPlantPool,stageScore,setScore:total(set)+(phase==='running'?stageScore:0),runScore:total()+(phase==='running'?stageScore:0)};};
  const recordTimeline=()=>timeline.push(timelinePoint());
  const makeResult=()=>{
    const endCounts=engine.worldCounts(world),ev=events(),raw={...ev,endHerbs:endCounts.herbs,endCarns:endCounts.carns},score=engine.scoreStage(raw,effective),setBefore=total(set),runBefore=total();
    const result={set,stage,worldSeed:currentWorldSeed,fromTurn:startTurn,toTurn:world.turn,stageTurns:world.turn-startTurn,displaySeconds:(world.turn-startTurn)/Number(effective.cfg.turnsPerSecond||4),cols:cfg.cols,rows:cfg.rows,startCounts:countsCopy(stageStartCounts),counts:countsCopy(endCounts),minCounts:countsCopy(stageExtrema.min),maxCounts:countsCopy(stageExtrema.max),extinctionTurns:{...extinction},activity:{start:stageStartActivity,end:world.activityPlantPool,earned:Number(ev.plantEaten||0)*Number(cfg.activityHerbWeight||0)+Number(ev.herbEaten||0)*Number(cfg.activityCarnWeight||0),spent:Number(ev.activityPlantsCreated||0)*Number(cfg.activityPlantThreshold||0)},events:ev,scoreRaw:raw,score,stacks:{...state.normalStacks},sets:[...state.setRewards],abilityStateStart:stageStartAbilityState,abilityStateEnd:abilityState(state),entrySelection:currentEntry,setCumulative:setBefore+score.total,runCumulative:runBefore+score.total};
    return result;
  };
  const csvColumns=['result_schema_version','run_log_version','game_version','ruleset_version','rng_version','config_hash','seed','set','stage','world_seed','from_turn','to_turn','stage_turns','display_seconds','cols','rows','entry_slot','offered_ids','offered_names','selected_ability_id','selected_ability_name','set_rewards','normal_stacks','start_plants','end_plants','min_plants','max_plants','start_herbs','end_herbs','min_herbs','max_herbs','start_carns','end_carns','min_carns','max_carns','start_corpses','end_corpses','min_corpses','max_corpses','plant_extinction_turn','herb_extinction_turn','carn_extinction_turn','plant_eaten','herb_eaten','herb_births','carn_births','herb_natural_deaths','carn_natural_deaths','activity_plants_created','corpse_plants_created','lifecycle_seeds_created','plant_regrown','eaten_plant_dormancy_regrow','one_shot_plants_created','one_shot_herbs_added','activity_start','activity_end','activity_earned','activity_spent','score_herb_feed_unit','score_carn_pred_unit','score_herb_birth_unit','score_carn_birth_unit','score_herb_survival_unit','score_carn_survival_unit','score_herb_feed_multiplier','score_carn_pred_multiplier','score_herb_birth_multiplier','score_carn_birth_multiplier','score_herb_survival_multiplier','score_carn_survival_multiplier','score_herb_feed','score_carn_pred','score_herb_birth','score_carn_birth','score_herb_survival','score_carn_survival','stage_score','set_cumulative','run_cumulative'];
  const resultRow=r=>{const e=r.events,u=r.score.units,m=r.score.multipliers,c=r.score.components,entry=r.entrySelection||{};return {
    result_schema_version:runMeta.resultSchemaVersion,run_log_version:runMeta.runLogVersion,game_version:runMeta.gameVersion,ruleset_version:runMeta.rulesetVersion,rng_version:runMeta.rngVersion,config_hash:runMeta.configHash,seed:runMeta.seed,set:r.set,stage:r.stage,world_seed:r.worldSeed,from_turn:r.fromTurn,to_turn:r.toTurn,stage_turns:r.stageTurns,display_seconds:r.displaySeconds,cols:r.cols,rows:r.rows,entry_slot:entry.slot||'',offered_ids:idList(entry.offered),offered_names:nameList(entry.offered),selected_ability_id:entry.selected?.id||'',selected_ability_name:entry.selected?.name||'',set_rewards:(r.sets||[]).join('|'),normal_stacks:stackText(r.stacks),start_plants:r.startCounts.plants,end_plants:r.counts.plants,min_plants:r.minCounts.plants,max_plants:r.maxCounts.plants,start_herbs:r.startCounts.herbs,end_herbs:r.counts.herbs,min_herbs:r.minCounts.herbs,max_herbs:r.maxCounts.herbs,start_carns:r.startCounts.carns,end_carns:r.counts.carns,min_carns:r.minCounts.carns,max_carns:r.maxCounts.carns,start_corpses:r.startCounts.corpses,end_corpses:r.counts.corpses,min_corpses:r.minCounts.corpses,max_corpses:r.maxCounts.corpses,plant_extinction_turn:r.extinctionTurns.plants??'',herb_extinction_turn:r.extinctionTurns.herbs??'',carn_extinction_turn:r.extinctionTurns.carns??'',plant_eaten:e.plantEaten,herb_eaten:e.herbEaten,herb_births:e.herbBirths,carn_births:e.carnBirths,herb_natural_deaths:e.herbNaturalDeaths,carn_natural_deaths:e.carnNaturalDeaths,activity_plants_created:e.activityPlantsCreated,corpse_plants_created:e.corpsePlantsCreated,lifecycle_seeds_created:e.lifecycleSeedsCreated,plant_regrown:e.plantRegrown,eaten_plant_dormancy_regrow:e.eatenPlantDormancyRegrow,one_shot_plants_created:e.oneShotPlantsCreated,one_shot_herbs_added:e.oneShotHerbsAdded,activity_start:r.activity.start,activity_end:r.activity.end,activity_earned:r.activity.earned,activity_spent:r.activity.spent,score_herb_feed_unit:u.herbFeed,score_carn_pred_unit:u.carnPred,score_herb_birth_unit:u.herbBirth,score_carn_birth_unit:u.carnBirth,score_herb_survival_unit:u.herbSurvival,score_carn_survival_unit:u.carnSurvival,score_herb_feed_multiplier:m.herbFeed,score_carn_pred_multiplier:m.carnPred,score_herb_birth_multiplier:m.herbBirth,score_carn_birth_multiplier:m.carnBirth,score_herb_survival_multiplier:m.herbSurvival,score_carn_survival_multiplier:m.carnSurvival,score_herb_feed:c.herbFeed,score_carn_pred:c.carnPred,score_herb_birth:c.herbBirth,score_carn_birth:c.carnBirth,score_herb_survival:c.herbSurvival,score_carn_survival:c.carnSurvival,stage_score:r.score.total,set_cumulative:r.setCumulative,run_cumulative:r.runCumulative};};
  const session={engine,state,seed,ability,results,history,expansions,setStarts,selectionHistory,timeline,runMeta,turnsPerSecond:4,
    get world(){return world;},get cfg(){return cfg;},get effective(){return effective;},get set(){return set;},get stage(){return stage;},get phase(){return phase;},get startTurn(){return startTurn;},
    get stageLength(){return effective.stageTurnsWithAbility;},get limit(){return startTurn+session.stageLength;},get done(){return phase!=='running';},get setDone(){return ['set-result','run-result'].includes(phase);},get runDone(){return phase==='run-result';},
    snapshot:()=>api.worldState(world),metrics,
    score:()=>phase==='running'?liveScore():results.at(-1).score,
    setScore:()=>total(set)+(phase==='running'?liveScore().total:0),
    runScore:()=>total()+(phase==='running'?liveScore().total:0),
    offers:()=>phase==='stage-result'?normalOffers(engine,state,set===1?seed:`${seed}|set:${set}`,stage+1):[],
    setOffers:()=>phase==='set-result'&&set<maxSets?setOffers(engine,state,seed,set+1):[],
    resultRows:()=>results.map(resultRow),
    exportCsv:()=>[csvColumns.join(','),...results.map(r=>{const row=resultRow(r);return csvColumns.map(k=>csvEscape(row[k])).join(',');})].join('\n'),
    runRecord:()=>({meta:{...runMeta,endState:phase,runScore:session.runScore()},selectionHistory:[...selectionHistory],setStarts:[...setStarts],expansions:[...expansions],history:[...history],timeline:[...timeline],results:[...results]}),
    step(){
      if(phase!=='running')return false;
      engine.step(world,effective,state);updateStageTracking();
      if(world.turn===session.limit){
        phase=stage===6?(set===maxSets?'run-result':'set-result'):'stage-result';
        const result=makeResult();results.push(result);if(phase==='run-result')runMeta.endedAt=new Date().toISOString();
      }
      recordTimeline();return true;
    },
    beginNext(id){
      if(phase!=='stage-result')throw Error('次STAGEへ進める状態ではありません');
      if(!engine.NORMAL_IDS.includes(id)||(state.normalStacks[id]||0)>=engine.values.normalStackCap)throw Error('取得できない通常能力です');
      const offered=session.offers(),before=engine.worldCounts(world);
      // Existing runner order: expand without world/RNG changes, then acquire and apply one-shots.
      if(stage===3){const from=[cfg.cols,cfg.rows],to=set===1?[33,21]:[32,20];cfg={...cfg,cols:to[0],rows:to[1]};expansions.push({set,turn:world.turn,from,to});}
      stage++;engine.acquireAbility(state,id,'normal');refresh();
      const injection=engine.applyPendingOneShots(world,state,effective),entry=selectionRecord(engine,{type:'normal',set,stage,slot:`normal-stage-${stage}`,offeredIds:offered,selectedId:id,state});
      selectionHistory.push(entry);history.push({set,stage,turn:world.turn,id,stack:state.normalStacks[id],before,after:engine.worldCounts(world),injection});
      startTurn=world.turn;beforeEvents={...world.events};phase='running';beginStageTracking(entry);recordTimeline();
    },
    beginSet(id){
      if(phase!=='set-result'||set>=maxSets)throw Error('次SETへ進める状態ではありません');
      if(!engine.SET_IDS.includes(id)||state.setRewards.includes(id))throw Error('未取得のSET能力を選んでください');
      if(Object.values(state.pendingOneShots).some(n=>n!==0))throw Error('未処理の一時能力があります');
      const offered=session.setOffers();engine.acquireAbility(state,id,'set');runOffset+=world.turn;set++;stage=1;startTurn=0;
      cfg={...cfg,cols:30,rows:19,initialPlants:75,initialHerbs:7,initialCarns:2,stageInSet:1};
      // New Set is a new world. Derive its seed without consuming the previous world's RNG.
      currentWorldSeed=`${seed}|set:2`;const setBase={...base,master:{...base.master,initialCarns:2}};
      world=api.pairedWorld(engine,setBase,{cols:30,rows:19,plants:75,herbs:7},currentWorldSeed,state);
      refresh();beforeEvents={...world.events};phase='running';recordStart(currentWorldSeed);
      const entry=selectionRecord(engine,{type:'set',set,stage:1,slot:'set-start',offeredIds:offered,selectedId:id,state});selectionHistory.push(entry);beginStageTracking(entry);recordTimeline();
    },
    diagnostic(){return {seed,ability,set,stage,phase,stageTurn:world.turn-startTurn,stageLength:session.stageLength,stagePlan:stagePlan(),limit:session.limit,setLimit:stagePlan().reduce((a,b)=>a+b,0),runTurn:runOffset+world.turn,turnsPerSecond:4,...metrics(),score:session.score(),setScore:session.setScore(),runScore:session.runScore(),events:{...world.events},normalStacks:{...state.normalStacks},setRewards:[...state.setRewards],history,expansions,setStarts,selectionHistory,runMeta,results};}
  };
  recordTimeline();return session;
}

return {normalOffers,createSetSession,setOffers,createRunSession,RESULT_SCHEMA_VERSION,RUN_LOG_VERSION,RNG_VERSION};
})();
/* END ./set1-session.mjs */

/* BEGIN ./environment.mjs — preserve ecology/progression; renderer and score-view are display code. */
V1R["./environment.mjs"]=(()=>{
async function loadConfig(){return {
  "experimentId": "v1r-current-set2-20260831",
  "schemaVersion": 1,
  "base": {
    "cols": 40,
    "rows": 25,
    "initialPlants": 130,
    "initialHerbs": 8,
    "initialCarns": 1,
    "herbMax": 180,
    "carnMax": 300,
    "herbGain": 34,
    "carnGain": 100,
    "herbChild": 0,
    "carnChild": 0,
    "herbBirthCost": 0,
    "carnBirthCost": 0,
    "carnMove": 1,
    "herbMoveEvery": 3,
    "carnMoveEvery": 6,
    "herbMoveChance": 1,
    "carnMoveLowHpFrac": 0.25,
    "carnMoveHighHpFrac": 0.65,
    "carnMoveLowChance": 1,
    "carnMoveHighChance": 1,
    "hpDrainEvery": 3,
    "hpDrainAmount": 1,
    "plantLife": 180,
    "plantRegrow": 72,
    "lifecycleSeedChance": 0.25,
    "lifecycleSeedRadius": 2,
    "corpseLife": 40,
    "corpseInterval": 8,
    "corpseRadius": 2,
    "predationCorpseChance": 0.2,
    "inertiaStraight": 0.6,
    "inertiaLeft": 0.15,
    "inertiaRight": 0.15,
    "inertiaReverse": 0.1,
    "minPlants": 0,
    "minHerbs": 0,
    "minCarns": 0,
    "scoreHerbFeed": 1,
    "scoreCarnPred": 30,
    "scoreHerbBirth": 20,
    "scoreCarnBirth": 120,
    "scoreHerbSurvival": 4,
    "scoreCarnSurvival": 15,
    "tacticalPlantAdd": 12,
    "tacticalHerbAdd": 2,
    "herbPlantSenseHpFrac": 0.4,
    "herbDangerSenseHpFrac": 0.65,
    "dangerAvoidChance": 0.7,
    "dangerSenseRadius": 2,
    "eatenDormancyChance": 0.1,
    "activityHerbWeight": 6,
    "activityCarnWeight": 18,
    "activityPlantThreshold": 12,
    "herbInitialHpFrac": 0.5,
    "carnInitialHpFrac": 0.5,
    "herbChildHpFrac": 0.5,
    "carnChildHpFrac": 0.5,
    "carnMoveChance": 1,
    "turnsPerSecond": 4
  },
  "values": {
    "normal": {
      "N_FEED_SCORE": 0.15,
      "N_BIRTH_SCORE": 0.15,
      "N_SURV_SCORE": 0.15,
      "N_HERB_SCORE": 0.1,
      "N_CARN_SCORE": 0.1,
      "N_HERB_GAIN": 2,
      "N_CARN_GAIN": 10,
      "N_HERB_CHILD": 10,
      "N_CARN_CHILD": 15,
      "N_ACTIVITY_PLANTS": 1,
      "N_BURST_PLANTS": 12,
      "N_BURST_HERBS": 3
    },
    "set": {
      "S_STAGE_TIME": {
        "secondsPerStage": 1
      },
      "S_HERB_PLANT_SENSE": {
        "hpFrac": 0.4,
        "radius": 2
      },
      "S_HERB_DANGER_SENSE": {
        "hpFrac": 0.65,
        "radius": 2,
        "chance": 0.7
      },
      "S_PLANT_LIFECYCLE": {
        "life": 180,
        "regrow": 72,
        "seedChance": 0.25,
        "radius": 2
      },
      "S_EATEN_PLANT_DORMANCY": {
        "chance": 0.1,
        "life": 72
      },
      "S_PREDATION_CORPSE": {
        "chance": 0.2
      },
      "S_DOUBLE_BIRTH": {
        "chance": 0.1
      },
      "S_CARN_HIGH_HP_SENSE": {
        "hpFrac": 0.7,
        "radius": 2
      }
    },
    "normalStackCap": 3
  },
  "master": {
    "cols": 40,
    "rows": 25,
    "initialPlants": 130,
    "initialHerbs": 8,
    "initialCarns": 1
  },
  "maps": [
    {
      "id": "24x15",
      "cols": 24,
      "rows": 15,
      "expandedCols": 28,
      "expandedRows": 18
    },
    {
      "id": "28x18",
      "cols": 28,
      "rows": 18,
      "expandedCols": 33,
      "expandedRows": 21
    },
    {
      "id": "32x20",
      "cols": 32,
      "rows": 20,
      "expandedCols": 38,
      "expandedRows": 24
    }
  ],
  "herbs": [
    5,
    6,
    8
  ],
  "plantDensity": 0.13,
  "stageSeconds": 25,
  "turnsPerSecond": 4,
  "stages": 6,
  "expansionAfterStage": 3,
  "worldSeedPrefix": "v1r-individual-363|run:",
  "buildSeedPrefix": "v1r-ability-build|run:",
  "worldSeedsA": 20,
  "worldSeedsB": 10,
  "buildSeedsB": 50,
  "safetyMaxAnimals": 2000
};}
return {loadConfig};
})();
/* END ./environment.mjs */
return V1R;
})();
