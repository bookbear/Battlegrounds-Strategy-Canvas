/**
 * Hearthstone Battlegrounds Power.log ストリーミングパーサー (ブラウザ対応・省メモリ設計)
 * - 100MB超の巨大な Power.log でも ReadableStream チャンク処理により低メモリ・高速に解析
 * - 各試合 (Game 1..N) の各ターンにおける「自分の盤面・手札・ヒーロー・装飾品」および
 *   「対戦相手の盤面・ヒーロー・装飾品・勝敗結果」を正確に抽出する
 */

const BG_BASE_TRIBES = [
  "ABERRATION",
  "UNDEAD",
  "ELEMENTALS",
  "QUILLBOAR",
  "DRAGON",
  "MURLOC",
  "MECH",
  "DEMON",
  "PIRATE",
  "BEAST",
];

const BG_TRIBE_TO_CANONICAL = {
  ABERRATION: "ABERRATION",
  UNDEAD: "UNDEAD",
  ELEMENTALS: "ELEMENTAL",
  ELEMENTAL: "ELEMENTAL",
  QUILLBOAR: "QUILBOAR",
  QUILBOAR: "QUILBOAR",
  DRAGON: "DRAGON",
  MURLOC: "MURLOC",
  MECH: "MECH",
  MECHANICAL: "MECH",
  DEMON: "DEMON",
  PIRATE: "PIRATE",
  BEAST: "BEAST",
  NAGA: "NAGA",
};

const RE_EDR_DG = /^EDR_100t(\d+)e\d*$/;
const RE_BG_DG = /^BG36_MidGameEffect_000t(\d+)/;
const RE_PLAYER = /Player EntityID=(\d+) PlayerID=(\d+) GameAccountId=\[hi=\d+ lo=(\d+)\]/;
const RE_PLAYER_NAME = /^PlayerID=(\d+), PlayerName=(.+)/;
const RE_GAME_TYPE = /^GameType=(\S+)/;
const RE_FULL_ENTITY = /FULL_ENTITY - (?:Creating|Updating).*?(?:ID=|id=)(\d+).*?CardID=([^\s\]]*)/;
const RE_SHOW_ENTITY = /SHOW_ENTITY - Updating Entity=(?:\[.*?id=(\d+).*?\]|(\d+))\s+CardID=([^\s\]]*)/;
const RE_CHANGE_ENTITY = /CHANGE_ENTITY - Updating Entity=(?:\[.*?id=(\d+).*?\]|(\d+))\s+CardID=([^\s\]]*)/;
const RE_TAG_CHANGE = /TAG_CHANGE Entity=(?:\[.*?id=(\d+).*?\]|(.+?))\s+tag=(\S+)\s+value=(\S+)/;
const RE_SUB_TAG = /^tag=(\S+)\s+value=(\S+)/;
const RE_ENTITY_NAME = /\[entityName=(.+?) id=(\d+) /g;
const RE_ATTACK_BLOCK = /BLOCK_START BlockType=ATTACK Entity=\[.*?id=(\d+).*?\]/;

export function normalizeDarkGiftId(cardId) {
  if (!cardId) return "";
  const mEdr = RE_EDR_DG.exec(cardId);
  if (mEdr) {
    return `BG36_MidGameEffect_000t${mEdr[1]}`;
  }
  const mBg = RE_BG_DG.exec(cardId);
  if (mBg) {
    return `BG36_MidGameEffect_000t${mBg[1]}`;
  }
  if (cardId.startsWith("BG36_MidGameEffect_000t")) {
    return cardId.replace(/e\d*$/, "");
  }
  return "";
}

function safeInt(val, fallback = 0) {
  const n = parseInt(val, 10);
  return Number.isNaN(n) ? fallback : n;
}

function safeIntOrNull(val) {
  const n = parseInt(val, 10);
  return Number.isNaN(n) ? null : n;
}

function createParserSession() {
  const games = [];
  let currentGame = null;
  let entities = new Map();
  let attachedByTarget = new Map(); // targetEid -> Set<enchantEid>

  let myPid = null;
  let bobPid = null;
  let myName = null;
  let myHeroEid = null;
  let isRecruitPhase = false;
  let currentTurn = 0;
  let activeEntityId = null;

  let resources = 0;
  let resourcesUsed = 0;
  let tempResources = 0;

  let inMyPlayerBlock = false;
  let nextOppPid = null;
  let prevLbTiersEnd = {};
  let combatSnapDone = false;
  let oppCombatHeroEid = null;
  let combatHeroAttacker = null; // "ME" | "OPP" | null
  let combatDmg = 0;
  let combatOppBoardSnap = [];
  let combatOppHeroSnap = null;
  let combatOppHeroPowersSnap = [];
  let combatMyHpBefore = null;

  function currentGold() {
    return Math.max(0, resources + tempResources - resourcesUsed);
  }

  function currentMaxGold() {
    return Math.max(resources + tempResources, currentGold());
  }

  function getEntity(eid) {
    let ent = entities.get(eid);
    if (!ent) {
      ent = {
        id: eid,
        cardId: "",
        name: "",
        zone: "",
        controller: "",
        cardType: "",
        atk: 0,
        health: 0,
        damage: 0,
        armor: 0,
        cost: null,
        zonePos: 0,
        premium: 0,
        taunt: 0,
        divineShield: 0,
        reborn: 0,
        poisonous: 0,
        venomous: 0,
        windfury: 0,
        stealth: 0,
        playerId: "",
        techLevel: 1,
        place: 0,
        triples: 0,
        trinket1: 0,
        trinket2: 0,
        transient: 0,
        attached: "",
        darkGifts: [],
        isPoolMinion: 0,
        enteredPlay: false,
        subsets: new Set(),
      };
      entities.set(eid, ent);
    }
    return ent;
  }

  function addDarkGift(ent, dgCid) {
    const norm = normalizeDarkGiftId(dgCid);
    if (norm && !ent.darkGifts.includes(norm)) {
      ent.darkGifts.push(norm);
    }
  }

  function applyEntityTag(ent, tag, value) {
    switch (tag) {
      case "ZONE":
        ent.zone = value;
        if (value === "PLAY") ent.enteredPlay = true;
        break;
      case "CONTROLLER":
        ent.controller = value;
        break;
      case "CARDTYPE":
        ent.cardType = value;
        break;
      case "ATK":
        ent.atk = safeInt(value, ent.atk);
        break;
      case "HEALTH":
        ent.health = safeInt(value, ent.health);
        break;
      case "DAMAGE":
        ent.damage = safeInt(value, ent.damage);
        break;
      case "ARMOR":
        ent.armor = safeInt(value, ent.armor);
        break;
      case "COST": {
        const c = safeIntOrNull(value);
        if (c !== null) ent.cost = c;
        break;
      }
      case "ZONE_POSITION":
        ent.zonePos = safeInt(value, ent.zonePos);
        break;
      case "PREMIUM":
        ent.premium = safeInt(value, ent.premium);
        break;
      case "TAUNT":
        ent.taunt = safeInt(value, ent.taunt);
        break;
      case "DIVINE_SHIELD":
        ent.divineShield = safeInt(value, ent.divineShield);
        break;
      case "REBORN":
        ent.reborn = safeInt(value, ent.reborn);
        break;
      case "POISONOUS":
        ent.poisonous = safeInt(value, ent.poisonous);
        break;
      case "VENOMOUS":
        ent.venomous = safeInt(value, ent.venomous);
        break;
      case "WINDFURY":
        ent.windfury = safeInt(value, ent.windfury);
        break;
      case "STEALTH":
        ent.stealth = safeInt(value, ent.stealth);
        break;
      case "PLAYER_ID":
        ent.playerId = value;
        break;
      case "PLAYER_TECH_LEVEL":
        ent.techLevel = safeInt(value, ent.techLevel);
        break;
      case "PLAYER_LEADERBOARD_PLACE":
        ent.place = safeInt(value, ent.place);
        break;
      case "PLAYER_TRIPLES":
        ent.triples = safeInt(value, ent.triples);
        break;
      case "BACON_FIRST_TRINKET_DATABASE_ID":
        ent.trinket1 = safeInt(value, ent.trinket1);
        break;
      case "BACON_SECOND_TRINKET_DATABASE_ID":
        ent.trinket2 = safeInt(value, ent.trinket2);
        break;
      case "TRANSIENT_ENTITY":
        ent.transient = safeInt(value, ent.transient);
        break;
      case "IS_BACON_POOL_MINION":
        ent.isPoolMinion = safeInt(value, ent.isPoolMinion);
        break;
      case "ATTACHED": {
        const oldTarget = ent.attached;
        if (oldTarget && oldTarget !== value) {
          const oldSet = attachedByTarget.get(oldTarget);
          if (oldSet) {
            oldSet.delete(ent.id);
            if (oldSet.size === 0) attachedByTarget.delete(oldTarget);
          }
        }
        ent.attached = value;
        if (value && value !== "0") {
          let set = attachedByTarget.get(value);
          if (!set) {
            set = new Set();
            attachedByTarget.set(value, set);
          }
          set.add(ent.id);
          if (ent.cardId) {
            const dg = normalizeDarkGiftId(ent.cardId);
            if (dg) addDarkGift(getEntity(value), dg);
          }
        }
        break;
      }
      case "DARK_GIFT_ENTITY": {
        if (value && value !== "0") {
          const dgEnt = entities.get(value);
          if (dgEnt && dgEnt.cardId) addDarkGift(ent, dgEnt.cardId);
        }
        break;
      }
      case "COPIED_FROM_ENTITY_ID": {
        if (value && value !== "0") {
          const src = entities.get(value);
          if (src) {
            for (const dg of src.darkGifts) addDarkGift(ent, dg);
          }
        }
        break;
      }
      default:
        if (tag.startsWith("BACON_SUBSET_") && value === "1") {
          ent.subsets.add(tag.slice("BACON_SUBSET_".length));
        }
        break;
    }
  }

  function collectDarkGifts(ent) {
    const gifts = [...ent.darkGifts];
    const bucket = attachedByTarget.get(ent.id);
    if (bucket) {
      for (const otherEid of bucket) {
        const other = entities.get(otherEid);
        if (other && other.attached === ent.id && other.zone === "PLAY") {
          const dg = normalizeDarkGiftId(other.cardId);
          if (dg && !gifts.includes(dg)) gifts.push(dg);
        }
      }
    }
    return gifts;
  }

  function getTurnData(turn) {
    if (!currentGame.turns[turn]) {
      currentGame.turns[turn] = {
        turn,
        tierStart: 1,
        tierEnd: 1,
        goldStart: null,
        maxGoldStart: null,
        goldEnd: null,
        maxGoldEnd: null,
        myHero: null,
        heroPowersEnd: [],
        boardEnd: [],
        handEnd: [],
        oppPid: null,
        lbTiersStart: {},
        leaderboard: [],
        myHpStart: null,
        myHpEndRecruit: null,
        combat: null,
        endRecorded: false,
      };
    }
    return currentGame.turns[turn];
  }

  function getActiveLeaderboardHeroes() {
    const byPid = new Map();
    for (const e of entities.values()) {
      if (
        e.zone === "SETASIDE" &&
        e.cardType === "HERO" &&
        e.controller === bobPid &&
        e.playerId &&
        e.playerId !== myPid &&
        e.place > 0 &&
        !e.transient &&
        e.cardId
      ) {
        const prev = byPid.get(e.playerId);
        if (!prev || safeInt(e.id) > safeInt(prev.id)) {
          byPid.set(e.playerId, e);
        }
      }
    }
    if (myHeroEid && entities.has(myHeroEid) && myPid) {
      const mh = entities.get(myHeroEid);
      if (mh.cardId) byPid.set(myPid, mh);
    }
    return byPid;
  }

  function buildMinionSnapshot(ent) {
    const keywords = [];
    if (ent.taunt) keywords.push("taunt");
    if (ent.divineShield) keywords.push("ds");
    if (ent.reborn) keywords.push("reborn");
    if (ent.poisonous) keywords.push("poison");
    if (ent.venomous) keywords.push("venom");
    if (ent.windfury) keywords.push("wf");
    if (ent.stealth) keywords.push("stealth");

    return {
      cardId: ent.cardId,
      name: ent.name || "",
      atk: ent.atk,
      health: ent.health,
      golden: Boolean(ent.premium || ent.cardId.endsWith("_G")),
      keywords,
      darkGifts: collectDarkGifts(ent),
    };
  }

  function snapshotCombatStart() {
    const oppHeroes = [];
    const oppBoardEnts = [];
    const oppHpEnts = [];

    for (const e of entities.values()) {
      if (e.controller !== bobPid || e.zone !== "PLAY" || !e.cardId) continue;
      if (e.cardType === "HERO" && e.cardId !== "TB_BaconShopBob") {
        oppHeroes.push(e);
      } else if (e.cardType === "MINION") {
        oppBoardEnts.push(e);
      } else if (e.cardType === "HERO_POWER") {
        oppHpEnts.push(e);
      }
    }

    oppBoardEnts.sort((a, b) => a.zonePos - b.zonePos);
    oppHpEnts.sort((a, b) => a.zonePos - b.zonePos || safeInt(a.id) - safeInt(b.id));

    oppCombatHeroEid = oppHeroes[0] ? oppHeroes[0].id : null;
    combatOppBoardSnap = oppBoardEnts.map(buildMinionSnapshot);
    combatOppHeroPowersSnap = oppHpEnts.map((e) => ({
      cardId: e.cardId,
      name: e.name,
      cost: e.cost,
    }));

    if (oppHeroes[0]) {
      const oh = oppHeroes[0];
      combatOppHeroSnap = {
        cardId: oh.cardId,
        name: oh.name,
        hp: oh.health - oh.damage,
        armor: oh.armor,
        isGhost: oh.cardId === "TB_BaconShop_HERO_KelThuzad",
      };
    } else {
      combatOppHeroSnap = null;
    }
    combatSnapDone = true;
  }

  function finalizeCombatResult() {
    if (!currentGame || currentTurn <= 0) return;
    const turnData = getTurnData(currentTurn);
    if (turnData.combat !== null) return;

    const mh = myHeroEid ? entities.get(myHeroEid) : null;
    const myHpAfter = mh ? [mh.health - mh.damage, mh.armor] : null;

    const oppPid = turnData.oppPid || nextOppPid;
    let oppLb = null;
    for (const entry of turnData.leaderboard) {
      if (!entry.isMe && oppPid && entry.pid === oppPid) {
        oppLb = entry;
        break;
      }
    }
    if (!oppLb && combatOppHeroSnap) {
      for (const entry of turnData.leaderboard) {
        if (!entry.isMe && entry.cardId === combatOppHeroSnap.cardId) {
          oppLb = entry;
          break;
        }
      }
    }

    let result = "TIE";
    if (combatHeroAttacker === "ME") result = "WIN";
    else if (combatHeroAttacker === "OPP") result = "LOSS";

    turnData.combat = {
      result,
      damage: combatDmg,
      myHpBefore: combatMyHpBefore || turnData.myHpEndRecruit,
      myHpAfter,
      oppBoard: [...combatOppBoardSnap],
      oppHero: oppLb || combatOppHeroSnap,
      oppHeroPowers: [...combatOppHeroPowersSnap],
      oppIsGhost: Boolean(combatOppHeroSnap?.isGhost),
    };
  }

  function snapshotEndOfTurn() {
    if (!currentGame || currentTurn <= 0) return;
    const turnData = getTurnData(currentTurn);
    if (turnData.endRecorded) return;

    const hpEnts = [];
    const boardEnts = [];
    const handEnts = [];

    for (const e of entities.values()) {
      if (e.controller !== myPid || !e.cardId) continue;
      if (e.zone === "PLAY") {
        if (e.cardType === "HERO_POWER") hpEnts.push(e);
        else if (e.cardType === "MINION") boardEnts.push(e);
      } else if (e.zone === "HAND") {
        handEnts.push(e);
      }
    }

    hpEnts.sort((a, b) => a.zonePos - b.zonePos || safeInt(a.id) - safeInt(b.id));
    boardEnts.sort((a, b) => a.zonePos - b.zonePos);
    handEnts.sort((a, b) => a.zonePos - b.zonePos);

    turnData.heroPowersEnd = hpEnts.map((e) => ({
      cardId: e.cardId,
      name: e.name,
      cost: e.cost,
    }));
    turnData.boardEnd = boardEnts.map(buildMinionSnapshot);
    turnData.handEnd = handEnts.map((e) => ({
      cardId: e.cardId,
      name: e.name || "",
      cardType: e.cardType,
      atk: e.atk,
      health: e.health,
      golden: Boolean(e.premium || e.cardId.endsWith("_G")),
      darkGifts: collectDarkGifts(e),
    }));

    turnData.goldEnd = currentGold();
    turnData.maxGoldEnd = currentMaxGold();

    if (myHeroEid && entities.has(myHeroEid)) {
      const mh = entities.get(myHeroEid);
      turnData.myHpEndRecruit = [mh.health - mh.damage, mh.armor];
    }

    const oppPid = nextOppPid || turnData.oppPid;
    turnData.oppPid = oppPid;
    const lbMap = getActiveLeaderboardHeroes();
    const lbEntries = [];
    const newPrevTiers = {};

    for (const [pid, ent] of lbMap.entries()) {
      const isMe = pid === myPid;
      const tEnd = isMe ? turnData.tierEnd : ent.techLevel;
      const tStart = isMe
        ? turnData.tierStart
        : turnData.lbTiersStart[pid] ?? prevLbTiersEnd[pid] ?? tEnd;
      newPrevTiers[pid] = tEnd;
      lbEntries.push({
        pid,
        isMe,
        isOpponent: !isMe && pid === oppPid,
        cardId: ent.cardId,
        name: ent.name,
        place: ent.place,
        tierStart: tStart,
        tierEnd: tEnd,
        hp: ent.health - ent.damage,
        armor: ent.armor,
        triples: ent.triples,
        trinket1: ent.trinket1,
        trinket2: ent.trinket2,
      });
    }

    lbEntries.sort(
      (a, b) =>
        (a.place > 0 ? a.place : 99) - (b.place > 0 ? b.place : 99) ||
        String(a.pid).localeCompare(String(b.pid))
    );
    turnData.leaderboard = lbEntries;
    turnData.myHero =
      lbEntries.find((x) => x.isMe) ||
      (myHeroEid && entities.has(myHeroEid)
        ? (() => {
            const mh = entities.get(myHeroEid);
            return {
              cardId: mh.cardId,
              name: mh.name,
              place: mh.place,
              tierStart: turnData.tierStart,
              tierEnd: turnData.tierEnd,
              hp: mh.health - mh.damage,
              armor: mh.armor,
              triples: mh.triples,
              trinket1: mh.trinket1,
              trinket2: mh.trinket2,
            };
          })()
        : null);

    if (Object.keys(newPrevTiers).length > 0) {
      prevLbTiersEnd = newPrevTiers;
    }
    turnData.endRecorded = true;
  }

  function finalizeGameMeta() {
    if (!currentGame) return;
    const activeRaw = new Set();
    for (const ent of entities.values()) {
      if (ent.isPoolMinion === 1 && ent.enteredPlay && ent.subsets.size === 1) {
        const sub = ent.subsets.values().next().value;
        if (BG_TRIBE_TO_CANONICAL[sub]) {
          activeRaw.add(sub);
        }
      }
    }
    const roster = [...BG_BASE_TRIBES];
    for (const extra of Array.from(activeRaw).sort()) {
      if (!roster.includes(extra)) roster.push(extra);
    }
    currentGame.activeTribes = roster
      .filter((t) => activeRaw.has(t))
      .map((t) => BG_TRIBE_TO_CANONICAL[t] || t);
    currentGame.bannedTribes = roster
      .filter((t) => !activeRaw.has(t))
      .map((t) => BG_TRIBE_TO_CANONICAL[t] || t);
  }

  function finalizeCurrentGame() {
    if (!currentGame || currentGame.isBattlegrounds === false) return;
    if (isRecruitPhase && currentTurn > 0) {
      snapshotEndOfTurn();
    } else if (!isRecruitPhase && currentTurn > 0) {
      if (!combatSnapDone) snapshotCombatStart();
      finalizeCombatResult();
    }
    finalizeGameMeta();
  }

  function processLine(rawLine) {
    // Fast pre-check: ignore PowerTaskList lines (~85% of Power.log) immediately
    if (rawLine.indexOf("GameState.DebugPrint") === -1) return;

    if (rawLine.indexOf("GameState.DebugPrintGame() - ") !== -1 && currentGame) {
      const gLine = rawLine.split("GameState.DebugPrintGame() - ")[1].trim();
      const mGtype = RE_GAME_TYPE.exec(gLine);
      if (mGtype) {
        const gtype = mGtype[1];
        currentGame.gameType = gtype;
        currentGame.isBattlegrounds = gtype.startsWith("GT_BATTLEGROUNDS");
        return;
      }
      if (currentGame.isBattlegrounds === false) return;
      const mPname = RE_PLAYER_NAME.exec(gLine);
      if (mPname && mPname[1] === myPid) {
        myName = mPname[2].trim();
      }
      return;
    }

    const pIdx = rawLine.indexOf("GameState.DebugPrintPower() - ");
    if (pIdx === -1) return;
    const line = rawLine.slice(pIdx + 30).trim();

    if (line.startsWith("CREATE_GAME")) {
      finalizeCurrentGame();
      currentGame = {
        turns: {},
        heroCardId: "",
        heroName: "",
        activeTribes: [],
        bannedTribes: [],
        finalPlace: null,
        gameCompleted: false,
        playstate: "",
        gameType: "",
        isBattlegrounds: null,
        hasBgMarker: false,
      };
      games.push(currentGame);
      entities = new Map();
      attachedByTarget = new Map();
      myPid = null;
      bobPid = null;
      myName = null;
      myHeroEid = null;
      isRecruitPhase = false;
      currentTurn = 0;
      activeEntityId = null;
      resources = 0;
      resourcesUsed = 0;
      tempResources = 0;
      inMyPlayerBlock = false;
      nextOppPid = null;
      prevLbTiersEnd = {};
      combatSnapDone = false;
      oppCombatHeroEid = null;
      combatHeroAttacker = null;
      combatDmg = 0;
      combatOppBoardSnap = [];
      combatOppHeroSnap = null;
      combatOppHeroPowersSnap = [];
      combatMyHpBefore = null;
      return;
    }

    if (!currentGame || currentGame.isBattlegrounds === false) return;

    if (line.indexOf("[entityName=") !== -1) {
      RE_ENTITY_NAME.lastIndex = 0;
      let mEn;
      while ((mEn = RE_ENTITY_NAME.exec(line)) !== null) {
        if (mEn[1]) getEntity(mEn[2]).name = mEn[1];
      }
    }

    if (
      !currentGame.hasBgMarker &&
      (line.indexOf("CardID=TB_BaconShopBob") !== -1 ||
        line.indexOf("CardID=TB_BaconShop_8P_PlayerE") !== -1 ||
        line.indexOf("tag=BACON_BARTENDER_CARD_ID ") !== -1 ||
        line.indexOf("tag=TECH_LEVEL_MANA_GEM ") !== -1)
    ) {
      currentGame.hasBgMarker = true;
    }

    if (!isRecruitPhase && currentTurn > 0 && line.indexOf("BLOCK_START BlockType=ATTACK") !== -1) {
      if (!combatSnapDone) snapshotCombatStart();
      const mAtk = RE_ATTACK_BLOCK.exec(line);
      if (mAtk) {
        const atkEid = mAtk[1];
        if (myHeroEid && atkEid === myHeroEid) combatHeroAttacker = "ME";
        else if (oppCombatHeroEid && atkEid === oppCombatHeroEid) combatHeroAttacker = "OPP";
      }
      return;
    }

    const mPlayer = RE_PLAYER.exec(line);
    if (mPlayer) {
      activeEntityId = null;
      const pid = mPlayer[2];
      const lo = mPlayer[3];
      if (lo !== "0") {
        myPid = pid;
        inMyPlayerBlock = true;
      } else {
        bobPid = pid;
        inMyPlayerBlock = false;
      }
      return;
    }

    const mFull = RE_FULL_ENTITY.exec(line);
    if (mFull) {
      inMyPlayerBlock = false;
      const eid = mFull[1];
      const cardId = mFull[2];
      activeEntityId = eid;
      const ent = getEntity(eid);
      if (cardId) ent.cardId = cardId;
      return;
    }

    const mShow = RE_SHOW_ENTITY.exec(line);
    if (mShow) {
      inMyPlayerBlock = false;
      const eid = mShow[1] || mShow[2];
      const cardId = mShow[3];
      activeEntityId = eid;
      const ent = getEntity(eid);
      if (cardId) {
        ent.cardId = cardId;
        if (ent.attached && ent.attached !== "0") {
          const dg = normalizeDarkGiftId(cardId);
          if (dg) addDarkGift(getEntity(ent.attached), dg);
        }
      }
      return;
    }

    const mChange = RE_CHANGE_ENTITY.exec(line);
    if (mChange) {
      inMyPlayerBlock = false;
      const eid = mChange[1] || mChange[2];
      const cardId = mChange[3];
      activeEntityId = eid;
      const ent = getEntity(eid);
      if (cardId) {
        ent.cardId = cardId;
        if (eid === myHeroEid) {
          currentGame.heroCardId = cardId;
          if (ent.name) currentGame.heroName = ent.name;
        }
      }
      return;
    }

    const mTc = RE_TAG_CHANGE.exec(line);
    if (mTc) {
      inMyPlayerBlock = false;
      activeEntityId = null;
      let eid = mTc[1];
      const entityName = mTc[2];
      const tag = mTc[3];
      const value = mTc[4];
      if (!eid && entityName && /^\d+$/.test(entityName)) {
        eid = entityName;
      }

      if (!isRecruitPhase && currentTurn > 0 && tag === "PREDAMAGE") {
        const dmgVal = safeInt(value, 0);
        if (dmgVal > 0) {
          if (combatHeroAttacker === "ME" && eid === oppCombatHeroEid) combatDmg = dmgVal;
          else if (combatHeroAttacker === "OPP" && eid === myHeroEid) combatDmg = dmgVal;
        }
      }

      if (entityName === "GameEntity" && tag === "STATE" && value === "COMPLETE") {
        if (isRecruitPhase && currentTurn > 0) {
          snapshotEndOfTurn();
        } else if (!isRecruitPhase && currentTurn > 0) {
          if (!combatSnapDone) snapshotCombatStart();
          finalizeCombatResult();
        }
        currentGame.gameCompleted = true;
        isRecruitPhase = false;
        return;
      }

      if (entityName === "GameEntity" && tag === "STEP" && !isRecruitPhase && currentTurn > 0) {
        if ((value === "MAIN_START" || value === "MAIN_ACTION") && !combatSnapDone) {
          snapshotCombatStart();
          if (!oppCombatHeroEid && value === "MAIN_START") {
            combatSnapDone = false;
          }
        } else if (value === "MAIN_END") {
          if (!combatSnapDone) snapshotCombatStart();
          finalizeCombatResult();
        }
        return;
      }

      if (entityName === "GameEntity" && tag === "STEP" && value === "MAIN_ACTION") {
        if (isRecruitPhase && currentTurn > 0) {
          const turnData = getTurnData(currentTurn);
          if (nextOppPid) turnData.oppPid = nextOppPid;
          for (const [pid, lbEnt] of getActiveLeaderboardHeroes().entries()) {
            if (turnData.lbTiersStart[pid] === undefined) {
              turnData.lbTiersStart[pid] = lbEnt.techLevel;
            }
          }
          if (turnData.myHpStart === null && myHeroEid && entities.has(myHeroEid)) {
            const mh = entities.get(myHeroEid);
            turnData.myHpStart = [mh.health - mh.damage, mh.armor];
          }
          if (turnData.goldStart === null) {
            turnData.goldStart = currentGold();
            turnData.maxGoldStart = currentMaxGold();
          }
        }
        return;
      }

      if (myName && entityName === myName) {
        if (tag === "CURRENT_PLAYER") {
          if (value === "1") {
            isRecruitPhase = true;
            tempResources = 0;
          } else {
            if (isRecruitPhase && currentTurn > 0) snapshotEndOfTurn();
            isRecruitPhase = false;
            combatSnapDone = false;
            oppCombatHeroEid = null;
            combatHeroAttacker = null;
            combatDmg = 0;
            combatOppBoardSnap = [];
            combatOppHeroSnap = null;
            combatOppHeroPowersSnap = [];
            const mh = myHeroEid ? entities.get(myHeroEid) : null;
            combatMyHpBefore = mh ? [mh.health - mh.damage, mh.armor] : null;
          }
        } else if (tag === "TURN" && isRecruitPhase) {
          const turnVal = safeIntOrNull(value);
          if (turnVal !== null) currentTurn = turnVal;
          if (currentTurn > 0) {
            const turnData = getTurnData(currentTurn);
            if (Object.keys(prevLbTiersEnd).length > 0) {
              turnData.lbTiersStart = { ...prevLbTiersEnd };
            }
            if (nextOppPid) turnData.oppPid = nextOppPid;
            const prevTurn = currentGame.turns[currentTurn - 1];
            if (prevTurn) {
              turnData.tierStart = prevTurn.tierEnd;
              turnData.tierEnd = prevTurn.tierEnd;
            }
          }
        } else if (tag === "NEXT_OPPONENT_PLAYER_ID") {
          nextOppPid = value;
          if (isRecruitPhase && currentTurn > 0) getTurnData(currentTurn).oppPid = value;
        } else if (tag === "HERO_ENTITY") {
          myHeroEid = value;
          const heroEnt = entities.get(value);
          if (heroEnt && heroEnt.cardId) {
            currentGame.heroCardId = heroEnt.cardId;
            currentGame.heroName = heroEnt.name || "";
          }
        } else if (tag === "PLAYSTATE" && (value === "WON" || value === "LOST")) {
          currentGame.playstate = value;
          currentGame.gameCompleted = true;
          if (value === "WON") currentGame.finalPlace = 1;
        } else if (tag === "PLAYER_TECH_LEVEL" && isRecruitPhase && currentTurn > 0) {
          const tv = safeIntOrNull(value);
          if (tv !== null) getTurnData(currentTurn).tierEnd = tv;
        } else if (tag === "RESOURCES") {
          resources = safeInt(value, resources);
        } else if (tag === "RESOURCES_USED") {
          resourcesUsed = safeInt(value, resourcesUsed);
        } else if (tag === "TEMP_RESOURCES") {
          tempResources = safeInt(value, tempResources);
        }
        return;
      }

      if (eid && myHeroEid && eid === myHeroEid) {
        if (tag === "NEXT_OPPONENT_PLAYER_ID") {
          nextOppPid = value;
          if (isRecruitPhase && currentTurn > 0) getTurnData(currentTurn).oppPid = value;
        } else if (tag === "PLAYER_LEADERBOARD_PLACE") {
          const pv = safeInt(value, 0);
          if (pv > 0 && currentGame.playstate !== "WON") currentGame.finalPlace = pv;
        }
      }

      if (eid && tag === "PLAYER_TECH_LEVEL" && isRecruitPhase && currentTurn > 0) {
        const ent = getEntity(eid);
        if (ent.controller === myPid && ent.zone === "PLAY") {
          const tv = safeIntOrNull(value);
          if (tv !== null) getTurnData(currentTurn).tierEnd = tv;
        }
      }

      if (eid) {
        const ent = getEntity(eid);
        applyEntityTag(ent, tag, value);
        if (eid === myHeroEid && ent.cardId && !currentGame.heroCardId) {
          currentGame.heroCardId = ent.cardId;
          currentGame.heroName = ent.name || "";
        }
      }
      return;
    }

    const mSub = RE_SUB_TAG.exec(line);
    if (mSub) {
      const tag = mSub[1];
      const value = mSub[2];
      if (inMyPlayerBlock && tag === "NEXT_OPPONENT_PLAYER_ID") {
        nextOppPid = value;
      } else if (activeEntityId) {
        const ent = getEntity(activeEntityId);
        applyEntityTag(ent, tag, value);
        if (activeEntityId === myHeroEid && ent.cardId && !currentGame.heroCardId) {
          currentGame.heroCardId = ent.cardId;
          currentGame.heroName = ent.name || "";
        }
      }
    }
  }

  function finish() {
    finalizeCurrentGame();
    return games
      .filter(
        (g) =>
          Object.keys(g.turns).length > 0 &&
          (g.isBattlegrounds === true || (g.isBattlegrounds === null && g.hasBgMarker))
      )
      .map((g, idx) => {
        const turnNums = Object.keys(g.turns)
          .map((n) => parseInt(n, 10))
          .sort((a, b) => a - b);
        const turnList = turnNums.map((t) => g.turns[t]);
        const maxTier = turnList.reduce((acc, td) => Math.max(acc, td.tierEnd || 1), 1);
        return {
          gameIndex: idx + 1,
          heroCardId: g.heroCardId,
          heroName: g.heroName,
          finalPlace: g.finalPlace,
          gameCompleted: g.gameCompleted,
          activeTribes: g.activeTribes,
          bannedTribes: g.bannedTribes,
          maxTier,
          turns: turnList,
        };
      });
  }

  return { processLine, finish };
}

export async function parsePowerLogStream(readableStream, totalBytes = 0, onProgress = null) {
  const session = createParserSession();
  const reader = readableStream.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: false });

  let leftover = "";
  let processedBytes = 0;
  let lastYieldBytes = 0;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    processedBytes += value.byteLength;
    const chunkStr = leftover + decoder.decode(value, { stream: true });

    let start = 0;
    let nl = chunkStr.indexOf("\n", start);
    while (nl !== -1) {
      const line =
        nl > start && chunkStr.charCodeAt(nl - 1) === 13
          ? chunkStr.slice(start, nl - 1)
          : chunkStr.slice(start, nl);
      session.processLine(line);
      start = nl + 1;
      nl = chunkStr.indexOf("\n", start);
    }
    leftover = chunkStr.slice(start);

    if (processedBytes - lastYieldBytes >= 8 * 1024 * 1024) {
      lastYieldBytes = processedBytes;
      if (onProgress && totalBytes > 0) {
        const pct = Math.min(99, Math.round((processedBytes / totalBytes) * 100));
        onProgress(pct, processedBytes, totalBytes);
      }
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  leftover += decoder.decode();
  if (leftover) {
    session.processLine(leftover);
  }
  if (onProgress) onProgress(100, processedBytes, totalBytes || processedBytes);
  return session.finish();
}

export async function parsePowerLogFile(file, onProgress = null) {
  if (file.stream) {
    return parsePowerLogStream(file.stream(), file.size || 0, onProgress);
  }
  const text = await file.text();
  return parsePowerLogText(text);
}

export function parsePowerLogText(text) {
  const session = createParserSession();
  let start = 0;
  let nl = text.indexOf("\n", start);
  while (nl !== -1) {
    const line =
      nl > start && text.charCodeAt(nl - 1) === 13
        ? text.slice(start, nl - 1)
        : text.slice(start, nl);
    session.processLine(line);
    start = nl + 1;
    nl = text.indexOf("\n", start);
  }
  if (start < text.length) {
    session.processLine(text.slice(start));
  }
  return session.finish();
}
