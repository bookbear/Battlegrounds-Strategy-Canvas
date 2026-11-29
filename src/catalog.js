import { loadCachedCatalog, saveCachedCatalog } from "./storage.js";

const RACE_NORMALIZE = {
  ABERRATION: "ABERRATION",
  UNDEAD: "UNDEAD",
  ELEMENTAL: "ELEMENTAL",
  ELEMENTALS: "ELEMENTAL",
  QUILBOAR: "QUILBOAR",
  QUILLBOAR: "QUILBOAR",
  DRAGON: "DRAGON",
  MURLOC: "MURLOC",
  MECHANICAL: "MECH",
  MECH: "MECH",
  DEMON: "DEMON",
  PIRATE: "PIRATE",
  BEAST: "BEAST",
  NAGA: "NAGA",
  ALL: "ALL",
};

const EXCLUDED_HERO_PREFIXES = [
  "TB_BaconShopBob",
  "TB_BaconShop_HERO_KelThuzad",
  "TB_BaconShop_8P_Player",
  "TB_BaconShop_HERO_PH",
  "BG_ShopKeeper",
];

const IMPORTANT_NON_POOL_IDS = new Set([
  "BG20_GEM",
  "BG26_813t",
  "BG28_509",
  "BG28_843",
  "TB_BaconShop_Triples_01",
]);

function cleanText(raw, lang = "ja") {
  if (!raw) return "";
  let text = String(raw).replace(/\[x\]/g, "").replace(/\u00a0/g, " ").replace(/\$/g, "");
  text = text.replace(/<[^>]+>/g, "");
  if (lang === "ja") {
    text = text.replace(/\s*\n+\s*/g, "");
    text = text.replace(/（0[回枚個体]?）$/g, "").replace(/\(0\)$/g, "").trim();
  } else {
    text = text.replace(/\s*\n+\s*/g, " ").replace(/\s{2,}/g, " ");
    text = text.replace(/\s*\(0\)$/g, "").trim();
  }
  return text;
}

function normalizeRaces(list) {
  const out = [];
  for (const r of list || []) {
    const norm = RACE_NORMALIZE[r] || r;
    if (norm && !out.includes(norm)) out.push(norm);
  }
  return out;
}

export async function loadInitialCatalog() {
  const res = await fetch("./data/bg_catalog.json");
  if (!res.ok) {
    throw new Error(`カタログ読込エラー (${res.status})`);
  }
  const bundled = await res.json();
  const cached = await loadCachedCatalog();
  if (
    cached &&
    cached.version === bundled.version &&
    cached.generatedAt &&
    cached.generatedAt > (bundled.generatedAt || 0)
  ) {
    return cached;
  }
  return bundled;
}

export async function fetchLatestCatalogOnline(onProgress) {
  if (onProgress) onProgress("日本語カードデータを取得中...");
  const [jaRes, enRes] = await Promise.all([
    fetch("https://api.hearthstonejson.com/v1/latest/jaJP/cards.json"),
    fetch("https://api.hearthstonejson.com/v1/latest/enUS/cards.json"),
  ]);
  if (!jaRes.ok || !enRes.ok) {
    throw new Error("HearthstoneJSON API からの取得に失敗しました");
  }
  if (onProgress) onProgress("バトルグラウンド用カードを解析中...");
  const [jaCards, enCards] = await Promise.all([jaRes.json(), enRes.json()]);

  const jaByDbf = new Map();
  const jaById = new Map();
  for (const c of jaCards) {
    if (c.dbfId != null) jaByDbf.set(c.dbfId, c);
    if (c.id) jaById.set(c.id, c);
  }
  const enById = new Map();
  const enByDbf = new Map();
  for (const c of enCards) {
    if (c.id) enById.set(c.id, c);
    if (c.dbfId != null) enByDbf.set(c.dbfId, c);
  }

  const getEn = (c) => enById.get(c.id || "") || enByDbf.get(c.dbfId) || {};
  const entries = [];
  const seenIds = new Set();

  const buildGolden = (c) => {
    let gc = c.battlegroundsPremiumDbfId ? jaByDbf.get(c.battlegroundsPremiumDbfId) : null;
    if (!gc && c.id) gc = jaById.get(`${c.id}_G`) || null;
    if (!gc) return undefined;
    const gcEn = getEn(gc);
    return {
      id: gc.id || "",
      atk: gc.attack,
      hp: gc.health,
      text: cleanText(gc.text, "ja"),
      textEn: cleanText(gcEn.text, "en"),
    };
  };

  for (const c of jaCards) {
    const cid = c.id || "";
    if (!cid || seenIds.has(cid)) continue;
    if (c.battlegroundsNormalDbfId || cid.endsWith("_G")) continue;
    const isPoolMinion = Boolean(c.isBattlegroundsPoolMinion);
    const isTimewarp = Boolean(c.battlegroundsTimewarpCard);
    const isBuddy = Boolean(c.isBattlegroundsBuddy) || c.type === "BATTLEGROUND_HERO_BUDDY";
    const isBgTokenOrMinion =
      c.type === "MINION" &&
      (c.set === "BATTLEGROUNDS" || cid.startsWith("BG") || cid.startsWith("TB_Bacon"));

    if ((c.type === "MINION" && (isPoolMinion || isTimewarp || isBgTokenOrMinion)) || isBuddy) {
      const ec = getEn(c);
      const rawRaces = c.races || (c.race ? [c.race] : []);
      const entry = {
        id: cid,
        dbfId: c.dbfId,
        category: isTimewarp && !isPoolMinion ? "TIMEWARP" : "MINION",
        cardType: "MINION",
        name: c.name || cid,
        nameEn: ec.name || c.name || cid,
        text: cleanText(c.text, "ja"),
        textEn: cleanText(ec.text, "en"),
        tier: c.techLevel ?? null,
        cost: isTimewarp ? (c.cost ?? null) : null,
        atk: c.attack ?? 0,
        hp: c.health ?? 0,
        tribes: normalizeRaces(rawRaces),
        assocTribes: normalizeRaces(c.battlegroundsAssociatedRaces),
        inPool: isPoolMinion,
        duosOnly: Boolean(c.isBattlegroundsDuosExclusive),
      };
      const golden = buildGolden(c);
      if (golden) entry.golden = golden;
      entries.push(entry);
      seenIds.add(cid);
    }
  }

  for (const c of jaCards) {
    const cid = c.id || "";
    if (!cid || seenIds.has(cid) || cid.endsWith("_G")) continue;
    const isPoolSpell = Boolean(c.isBattlegroundsPoolSpell);
    const isBgSpell = c.type === "BATTLEGROUND_SPELL";
    const isTimewarp = Boolean(c.battlegroundsTimewarpCard);
    const isExtra = IMPORTANT_NON_POOL_IDS.has(cid);
    const isSpellcraftOrBgSpell =
      c.type === "SPELL" &&
      !c.isBattlegroundsDarkGift &&
      (c.set === "BATTLEGROUNDS" || cid.startsWith("BG")) &&
      Boolean(c.name);

    if (
      isPoolSpell ||
      isBgSpell ||
      (isTimewarp && (c.type === "SPELL" || c.type === "BATTLEGROUND_SPELL")) ||
      isExtra ||
      isSpellcraftOrBgSpell
    ) {
      const ec = getEn(c);
      entries.push({
        id: cid,
        dbfId: c.dbfId,
        category: isTimewarp && !isPoolSpell ? "TIMEWARP" : "SPELL",
        cardType: "SPELL",
        name: c.name || cid,
        nameEn: ec.name || c.name || cid,
        text: cleanText(c.text, "ja"),
        textEn: cleanText(ec.text, "en"),
        tier: c.techLevel ?? null,
        cost: c.cost ?? null,
        tribes: [],
        assocTribes: normalizeRaces(c.battlegroundsAssociatedRaces),
        inPool: isPoolSpell,
        duosOnly: Boolean(c.isBattlegroundsDuosExclusive),
      });
      seenIds.add(cid);
    }
  }

  const dgCards = jaCards
    .filter((c) => c.isBattlegroundsDarkGift)
    .sort((a, b) => (a.id || "").localeCompare(b.id || ""));
  const dgById = new Map(dgCards.map((c) => [c.id, c]));
  for (const c of dgCards) {
    const cid = c.id || "";
    if (!cid || seenIds.has(cid)) continue;
    const isPlaceholder = cid === "BG36_MidGameEffect_000t51";
    if (cid.endsWith("t") && cid !== "BG36_MidGameEffect_000t" && dgById.has(cid.slice(0, -1))) {
      continue;
    }
    const ec = getEn(c);
    const textJa = cleanText(c.text, "ja");
    const subVar = dgById.get(cid + "t");
    const variantText = subVar ? cleanText(subVar.text, "ja") : undefined;
    const entry = {
      id: cid,
      dbfId: c.dbfId,
      category: "DARK_GIFT",
      cardType: "DARK_GIFT",
      name: c.name || cid,
      nameEn: ec.name || c.name || cid,
      text: textJa,
      textEn: cleanText(ec.text, "en"),
      tier: null,
      cost: 3,
      tribes: [],
      assocTribes: normalizeRaces(c.battlegroundsAssociatedRaces),
      inPool: !isPlaceholder,
      duosOnly: Boolean(c.isBattlegroundsDuosExclusive),
    };
    if (variantText && variantText !== textJa) entry.variantText = variantText;
    entries.push(entry);
    seenIds.add(cid);
  }

  const seenTrinketSigs = new Set();
  const trinketCards = jaCards
    .filter((c) => c.type === "BATTLEGROUND_TRINKET")
    .sort((a, b) => (a.id || "").localeCompare(b.id || ""));
  for (const c of trinketCards) {
    const cid = c.id || "";
    if (!cid || seenIds.has(cid) || cid.endsWith("_G")) continue;
    const slot = c.spellSchool === "GREATER_TRINKET" ? "GREATER" : "LESSER";
    const textJa = cleanText(c.text, "ja");
    const sig = `${c.name}|${slot}|${textJa}`;
    const isPrimary = !seenTrinketSigs.has(sig);
    seenTrinketSigs.add(sig);
    const ec = getEn(c);
    entries.push({
      id: cid,
      dbfId: c.dbfId,
      category: "TRINKET",
      cardType: "TRINKET",
      trinketSlot: slot,
      name: c.name || cid,
      nameEn: ec.name || c.name || cid,
      text: textJa,
      textEn: cleanText(ec.text, "en"),
      tier: null,
      cost: c.cost ?? 0,
      tribes: [],
      assocTribes: normalizeRaces(c.battlegroundsAssociatedRaces),
      inPool: isPrimary,
      duosOnly: Boolean(c.isBattlegroundsDuosExclusive),
    });
    seenIds.add(cid);
  }

  const heroCards = jaCards
    .filter(
      (c) =>
        (c.battlegroundsHero ||
          (c.type === "HERO" && c.set === "BATTLEGROUNDS" && Boolean(c.name))) &&
        !c.battlegroundsSkinParentId
    )
    .sort((a, b) => (a.id || "").localeCompare(b.id || ""));

  for (const c of heroCards) {
    const cid = c.id || "";
    if (!cid || seenIds.has(cid) || cid.includes("_SKIN_")) continue;
    if (EXCLUDED_HERO_PREFIXES.some((p) => cid.startsWith(p))) continue;
    const ec = getEn(c);
    let hpObj = null;
    if (c.heroPowerDbfId && jaByDbf.has(c.heroPowerDbfId)) {
      const hpc = jaByDbf.get(c.heroPowerDbfId);
      const hpcEn = getEn(hpc);
      hpObj = {
        id: hpc.id || "",
        name: hpc.name || "",
        nameEn: hpcEn.name || "",
        cost: hpc.cost ?? null,
        text: cleanText(hpc.text, "ja"),
        textEn: cleanText(hpcEn.text, "en"),
      };
    }
    entries.push({
      id: cid,
      dbfId: c.dbfId,
      category: "HERO",
      cardType: "HERO",
      name: c.name || cid,
      nameEn: ec.name || c.name || cid,
      text: hpObj ? hpObj.text : cleanText(c.text, "ja"),
      textEn: hpObj ? hpObj.textEn : cleanText(ec.text, "en"),
      tier: null,
      cost: hpObj ? hpObj.cost : null,
      hp: c.health ?? 30,
      armor: c.armor ?? 0,
      tribes: [],
      assocTribes: normalizeRaces(c.battlegroundsAssociatedRaces),
      inPool: Boolean(c.battlegroundsHero),
      duosOnly: Boolean(c.isBattlegroundsDuosExclusive),
      heroPower: hpObj,
    });
    seenIds.add(cid);
  }

  entries.sort((a, b) => {
    if (a.category !== b.category) return a.category.localeCompare(b.category);
    const pa = a.inPool ? 0 : 1;
    const pb = b.inPool ? 0 : 1;
    if (pa !== pb) return pa - pb;
    const ta = a.tier ?? 99;
    const tb = b.tier ?? 99;
    if (ta !== tb) return ta - tb;
    const ca = a.cost ?? 99;
    const cb = b.cost ?? 99;
    if (ca !== cb) return ca - cb;
    return (a.name || "").localeCompare(b.name || "", "ja");
  });

  const counts = {};
  for (const e of entries) counts[e.category] = (counts[e.category] || 0) + 1;

  const catalog = {
    version: 2,
    generatedAt: Math.floor(Date.now() / 1000),
    source: "HearthstoneJSON (Live Updated)",
    counts,
    cards: entries,
  };
  await saveCachedCatalog(catalog);
  return catalog;
}

export function buildCatalogLookups(catalog) {
  const cardById = new Map();
  const cardByDbfId = new Map();
  const goldenIdToBase = new Map();

  for (const c of catalog?.cards || []) {
    cardById.set(c.id, c);
    if (c.dbfId != null) {
      cardByDbfId.set(Number(c.dbfId), c);
    }
    if (c.golden && c.golden.id) {
      goldenIdToBase.set(c.golden.id, c);
    }
  }

  return { cardById, cardByDbfId, goldenIdToBase };
}

export function resolveLogCard(rawCardId, lookups, hint = {}) {
  const { cardById, goldenIdToBase } = lookups;
  if (!rawCardId) {
    return { card: null, baseCardId: "", isGolden: Boolean(hint.golden), fallbackCard: null };
  }

  // 1. Direct match
  const direct = cardById.get(rawCardId);
  if (direct) {
    return {
      card: direct,
      baseCardId: direct.id,
      isGolden: Boolean(hint.golden),
      fallbackCard: null,
    };
  }

  // 2. Golden card ID match via golden.id map
  const byGolden = goldenIdToBase.get(rawCardId);
  if (byGolden) {
    return {
      card: byGolden,
      baseCardId: byGolden.id,
      isGolden: true,
      fallbackCard: null,
    };
  }

  // 3. Strip _G suffix
  if (rawCardId.endsWith("_G")) {
    const stripped = rawCardId.slice(0, -2);
    const base = cardById.get(stripped);
    if (base) {
      return {
        card: base,
        baseCardId: base.id,
        isGolden: true,
        fallbackCard: null,
      };
    }
  }

  // 4. Strip Hero Skin suffix (_SKIN_*)
  if (rawCardId.includes("_SKIN_")) {
    const baseHeroId = rawCardId.split("_SKIN_")[0];
    const heroCard = cardById.get(baseHeroId);
    if (heroCard) {
      return {
        card: heroCard,
        baseCardId: heroCard.id,
        isGolden: Boolean(hint.golden),
        fallbackCard: null,
      };
    }
  }

  // 5. Fallback card for Ghost / exotic constructed tokens
  const isGhost = rawCardId === "TB_BaconShop_HERO_KelThuzad";
  const category =
    hint.category ||
    (isGhost || hint.cardType === "HERO"
      ? "HERO"
      : hint.cardType === "SPELL" || hint.cardType === "BATTLEGROUND_SPELL"
      ? "SPELL"
      : "MINION");

  const cardType =
    category === "HERO" ? "HERO" : category === "SPELL" ? "SPELL" : "MINION";

  const fallbackCard = {
    id: rawCardId,
    category,
    cardType,
    name: isGhost ? "ケルスザード（死体）" : hint.name || rawCardId,
    nameEn: rawCardId,
    text: "",
    textEn: "",
    tier: null,
    cost: hint.cost ?? null,
    atk: hint.atk ?? 0,
    hp: hint.hp ?? 0,
    armor: hint.armor ?? 0,
    tribes: [],
    assocTribes: [],
    inPool: false,
  };

  return {
    card: null,
    baseCardId: rawCardId,
    isGolden: Boolean(hint.golden || rawCardId.endsWith("_G")),
    fallbackCard,
  };
}

export function filterCards(cards, filters) {
  const {
    category = "MINION",
    query = "",
    tier = null,
    tribe = "",
    trinketSlot = "",
    includeNonPool = false,
    mode = "SOLO", // "SOLO" | "ALL" | "DUOS_ONLY"
  } = filters;

  const q = query.trim().toLowerCase();

  return cards.filter((c) => {
    // Allow cross-category search if user explicitly selects ALL, else filter by category
    if (category !== "ALL" && c.category !== category) return false;

    // Secondary trinket dbfIds and Dark Gift placeholders are strictly for log lookup
    if ((c.category === "TRINKET" || c.category === "DARK_GIFT") && !c.inPool) {
      return false;
    }

    if (
      !includeNonPool &&
      (c.category === "MINION" || c.category === "SPELL" || c.category === "HERO") &&
      !c.inPool
    ) {
      return false;
    }

    if (mode === "SOLO" && c.duosOnly) return false;
    if (mode === "DUOS_ONLY" && !c.duosOnly) return false;

    if (tier !== null && c.tier !== tier) return false;

    if (trinketSlot && c.category === "TRINKET" && c.trinketSlot !== trinketSlot) {
      return false;
    }

    if (tribe) {
      if (tribe === "NEUTRAL") {
        const hasTribe =
          (c.tribes && c.tribes.length > 0) || (c.assocTribes && c.assocTribes.length > 0);
        if (hasTribe) return false;
      } else {
        const inTribes = c.tribes && (c.tribes.includes(tribe) || c.tribes.includes("ALL"));
        const inAssoc = c.assocTribes && c.assocTribes.includes(tribe);
        if (!inTribes && !inAssoc) return false;
      }
    }

    if (q) {
      const hay = [
        c.name,
        c.nameEn,
        c.text,
        c.textEn,
        c.id,
        c.heroPower?.name,
        c.heroPower?.text,
        c.variantText,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });
}
