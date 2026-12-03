import {
  CARD_SIZE_PRESETS,
  DEFAULT_CARD_SIZE,
  TRIBE_LABELS,
} from "./constants.js";
import { resolveLogCard } from "./catalog.js";

const LEFT_GAP_TO_BOARD = 56;
const FRAME_PAD_X = 32;
const FRAME_PAD_TOP = 68;
const SECTION_GAP_Y = 76;

function makeId(prefix = "node") {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function formatLife(hp, armor) {
  if (hp == null) return "?";
  return armor && armor > 0 ? `${hp}+${armor}` : `${hp}`;
}

function formatCombatSummary(combat, forSide = "MY") {
  if (!combat) return "";
  if (combat.result === "TIE") return "戦闘: 引き分け";
  const dmg = combat.damage ? `${combat.damage}点` : "";
  if (forSide === "MY") {
    return combat.result === "WIN"
      ? `戦闘: 勝利 ${dmg ? `(+${dmg})` : ""}`.trim()
      : `戦闘: 敗北 ${dmg ? `(-${dmg})` : ""}`.trim();
  }
  return combat.result === "LOSS"
    ? `戦闘: 相手勝利 ${dmg ? `(+${dmg})` : ""}`.trim()
    : `戦闘: 相手敗北 ${dmg ? `(-${dmg})` : ""}`.trim();
}

export function computeNextCanvasOrigin(existingNodes = [], cardSize = DEFAULT_CARD_SIZE) {
  if (!existingNodes || existingNodes.length === 0) {
    return { x: 60, y: 60 };
  }
  const metrics = CARD_SIZE_PRESETS[cardSize] || CARD_SIZE_PRESETS[DEFAULT_CARD_SIZE];
  let minX = Infinity;
  let maxY = -Infinity;
  for (const n of existingNodes) {
    const x = n.position?.x ?? 0;
    const y = n.position?.y ?? 0;
    const h =
      Number(n.style?.height) ||
      Number(n.measured?.height) ||
      (n.type === "noteNode" ? 160 : metrics.approxHeight);
    if (x < minX) minX = x;
    if (y + h > maxY) maxY = y + h;
  }
  return {
    x: Number.isFinite(minX) ? Math.round(minX) : 60,
    y: Number.isFinite(maxY) ? Math.round(maxY + 120) : 60,
  };
}

function buildHeroAndTrinketSpecs(heroSnap, isEnemy, lookups, fallbackHeroCardId = "", fallbackHeroName = "") {
  const specs = [];
  const rawHeroId = heroSnap?.cardId || fallbackHeroCardId;
  if (rawHeroId) {
    const res = resolveLogCard(rawHeroId, lookups, {
      category: "HERO",
      cardType: "HERO",
      name: heroSnap?.name || fallbackHeroName,
      hp: heroSnap?.hp ?? 30,
      armor: heroSnap?.armor ?? 0,
    });
    const heroCard = res.card || res.fallbackCard;
    const lifeParts = [];
    if (heroSnap?.place > 0) lifeParts.push(`${heroSnap.place}位`);
    if (heroSnap?.hp != null) {
      lifeParts.push(
        heroSnap.hp <= 0 ? "脱落" : `HP ${formatLife(heroSnap.hp, heroSnap.armor)}`
      );
    }
    if (heroSnap?.triples > 0) lifeParts.push(`トリプル ${heroSnap.triples}`);

    specs.push({
      cardId: res.baseCardId,
      fallbackCard: res.fallbackCard || undefined,
      golden: false,
      role: isEnemy ? (heroSnap?.isGhost ? "死体(Ghost)" : "対戦相手") : "自ヒーロー",
      showEffect: false,
      note: lifeParts.join(" / "),
      displayName: heroCard?.name || heroSnap?.name || rawHeroId,
    });
  }

  for (const [slotIdx, dbfId] of [
    [1, heroSnap?.trinket1],
    [2, heroSnap?.trinket2],
  ]) {
    if (!dbfId) continue;
    const tCard = lookups.cardByDbfId.get(Number(dbfId));
    if (!tCard) continue;
    specs.push({
      cardId: tCard.id,
      golden: false,
      role: tCard.trinketSlot === "GREATER" || slotIdx === 2 ? "上級装飾品" : "下級装飾品",
      showEffect: true,
      note: "",
      displayName: tCard.name,
    });
  }

  return specs;
}

export function buildBoardCanvasElements({
  game,
  turnData,
  target = "BOTH", // "MY" | "OPP" | "BOTH"
  options = {},
  lookups,
  startPos = { x: 60, y: 60 },
  cardSize = DEFAULT_CARD_SIZE,
}) {
  const {
    withFrame = true,
    withHeroAndTrinkets = true,
    withHand = true,
    showEffect = false,
  } = options;

  const metrics = CARD_SIZE_PRESETS[cardSize] || CARD_SIZE_PRESETS[DEFAULT_CARD_SIZE];
  const CARD_STEP_X = metrics.stepX;
  const LEFT_STEP_X = metrics.leftStepX;
  const CARD_WIDTH = metrics.width;
  const BOARD_ROW_HEIGHT = metrics.rowHeight;
  const HAND_ROW_HEIGHT = metrics.handRowHeight;

  const includeOpp = (target === "OPP" || target === "BOTH") && Boolean(turnData.combat);
  const includeMy = target === "MY" || target === "BOTH";

  const oppHeroSnap = turnData.combat?.oppHero || null;
  const myHeroSnap = turnData.myHero || null;

  const oppLeftSpecs =
    includeOpp && withHeroAndTrinkets
      ? buildHeroAndTrinketSpecs(oppHeroSnap, true, lookups)
      : [];
  const myLeftSpecs =
    includeMy && withHeroAndTrinkets
      ? buildHeroAndTrinketSpecs(
          myHeroSnap,
          false,
          lookups,
          game.heroCardId,
          game.heroName
        )
      : [];

  const maxLeftCount = Math.max(oppLeftSpecs.length, myLeftSpecs.length);
  const baseLeftX = startPos.x + (withFrame ? FRAME_PAD_X : 0);
  const minionStartX =
    baseLeftX + (maxLeftCount > 0 ? maxLeftCount * LEFT_STEP_X + LEFT_GAP_TO_BOARD : 0);

  const oppMinions = includeOpp ? turnData.combat?.oppBoard || [] : [];
  const myMinions = includeMy ? turnData.boardEnd || [] : [];
  const myHand = includeMy && withHand ? turnData.handEnd || [] : [];

  const maxCardsInRow = Math.max(
    1,
    oppMinions.length,
    myMinions.length,
    myHand.length > 0 ? Math.min(myHand.length, 10) : 0,
    7
  );

  const frameWidth =
    (minionStartX - startPos.x) +
    (maxCardsInRow - 1) * CARD_STEP_X +
    CARD_WIDTH +
    FRAME_PAD_X;

  const nodes = [];
  const edges = [];
  let cursorY = startPos.y;

  const emitBoardRow = ({
    isEnemy,
    frameTitle,
    frameSubtitle,
    frameTheme,
    leftSpecs,
    minions,
  }) => {
    const rowTopY = cursorY;
    const cardY = rowTopY + (withFrame ? FRAME_PAD_TOP : 0);
    const frameHeight = (withFrame ? FRAME_PAD_TOP : 0) + BOARD_ROW_HEIGHT + 24;

    if (withFrame) {
      nodes.push({
        id: makeId("frame"),
        type: "frameNode",
        position: { x: startPos.x, y: rowTopY },
        zIndex: -1,
        style: { width: frameWidth, height: frameHeight },
        data: {
          title: frameTitle,
          subtitle: frameSubtitle,
          theme: frameTheme,
        },
      });
    }

    leftSpecs.forEach((spec, i) => {
      nodes.push({
        id: makeId("node"),
        type: "cardNode",
        position: {
          x: baseLeftX + i * LEFT_STEP_X,
          y: cardY,
        },
        data: {
          cardId: spec.cardId,
          fallbackCard: spec.fallbackCard,
          golden: Boolean(spec.golden),
          role: spec.role || "",
          customAtk: "",
          customHp: "",
          keywords: [],
          darkGiftIds: [],
          showEffect: Boolean(spec.showEffect),
          note: spec.note || "",
        },
      });
    });

    if (minions.length === 0) {
      nodes.push({
        id: makeId("note"),
        type: "noteNode",
        position: { x: minionStartX, y: cardY + 60 },
        data: {
          title: isEnemy ? "相手盤面：ミニオンなし (0体)" : "自分盤面：ミニオンなし (0体)",
          text: "このターンの戦闘開始時点で盤面にミニオンがいませんでした。",
          theme: "slate",
        },
      });
    } else {
      minions.forEach((m, idx) => {
        const res = resolveLogCard(m.cardId, lookups, {
          category: "MINION",
          cardType: "MINION",
          name: m.name,
          atk: m.atk,
          hp: m.health,
          golden: m.golden,
        });
        nodes.push({
          id: makeId("node"),
          type: "cardNode",
          position: {
            x: minionStartX + idx * CARD_STEP_X,
            y: cardY,
          },
          data: {
            cardId: res.baseCardId,
            fallbackCard: res.fallbackCard || undefined,
            golden: Boolean(m.golden || res.isGolden),
            role: `#${idx + 1}`,
            customAtk: String(m.atk ?? 0),
            customHp: String(m.health ?? 0),
            keywords: [...(m.keywords || [])],
            darkGiftIds: [...(m.darkGifts || [])],
            showEffect: Boolean(showEffect),
            note: "",
          },
        });
      });
    }

    cursorY += frameHeight + SECTION_GAP_Y;
  };

  // 1. Opponent Board (Top Row in VS mode, just like Hearthstone screen)
  if (includeOpp) {
    const oppRes = oppHeroSnap?.cardId
      ? resolveLogCard(oppHeroSnap.cardId, lookups, {
          category: "HERO",
          cardType: "HERO",
          name: oppHeroSnap.name,
        })
      : null;
    const oppHeroName =
      oppRes?.card?.name ||
      oppRes?.fallbackCard?.name ||
      oppHeroSnap?.name ||
      "対戦相手";
    const ghostTag = turnData.combat?.oppIsGhost ? "（死体）" : "";
    const tierStr =
      oppHeroSnap?.tierEnd != null
        ? oppHeroSnap.tierStart && oppHeroSnap.tierStart !== oppHeroSnap.tierEnd
          ? `★${oppHeroSnap.tierStart}→★${oppHeroSnap.tierEnd}`
          : `★${oppHeroSnap.tierEnd}`
        : "";
    const subParts = [];
    if (oppHeroSnap?.place > 0) subParts.push(`${oppHeroSnap.place}位`);
    if (tierStr) subParts.push(`酒場 ${tierStr}`);
    if (oppHeroSnap?.hp != null) {
      subParts.push(
        oppHeroSnap.hp <= 0
          ? "脱落"
          : `ライフ ${formatLife(oppHeroSnap.hp, oppHeroSnap.armor)}`
      );
    }
    const combatTxt = formatCombatSummary(turnData.combat, "OPP");
    if (combatTxt) subParts.push(combatTxt);

    emitBoardRow({
      isEnemy: true,
      frameTitle: `⚔ 相手の盤面 — 第${game.gameIndex}試合 T${turnData.turn}：${oppHeroName}${ghostTag} (${oppMinions.length}体)`,
      frameSubtitle: subParts.join(" ｜ "),
      frameTheme: "red",
      leftSpecs: oppLeftSpecs,
      minions: oppMinions,
    });
  }

  // 2. My Board (Bottom Row in VS mode)
  if (includeMy) {
    const myHeroId = myHeroSnap?.cardId || game.heroCardId;
    const myRes = myHeroId
      ? resolveLogCard(myHeroId, lookups, {
          category: "HERO",
          cardType: "HERO",
          name: myHeroSnap?.name || game.heroName,
        })
      : null;
    const myHeroName =
      myRes?.card?.name ||
      myRes?.fallbackCard?.name ||
      myHeroSnap?.name ||
      game.heroName ||
      "自分";

    const tierStr =
      turnData.tierStart !== turnData.tierEnd
        ? `★${turnData.tierStart}→★${turnData.tierEnd} UP`
        : `★${turnData.tierEnd}`;
    const hpPair = turnData.myHpEndRecruit || turnData.myHpStart;
    const subParts = [`酒場 ${tierStr}`];
    if (hpPair) subParts.push(`ライフ ${formatLife(hpPair[0], hpPair[1])}`);
    if (turnData.goldEnd != null && turnData.maxGoldEnd != null) {
      subParts.push(`終了時残金 ${turnData.goldEnd}/${turnData.maxGoldEnd}G`);
    }
    const combatTxt = formatCombatSummary(turnData.combat, "MY");
    if (combatTxt) subParts.push(combatTxt);
    if (game.bannedTribes?.length > 0) {
      const banStr = game.bannedTribes.map((t) => TRIBE_LABELS[t] || t).join("・");
      subParts.push(`BAN: ${banStr}`);
    }

    emitBoardRow({
      isEnemy: false,
      frameTitle: `🛡 自分の盤面 — 第${game.gameIndex}試合 T${turnData.turn}：${myHeroName} (${myMinions.length}体)`,
      frameSubtitle: subParts.join(" ｜ "),
      frameTheme: "blue",
      leftSpecs: myLeftSpecs,
      minions: myMinions,
    });

    // 3. Optional Hand Row beneath My Board
    if (myHand.length > 0) {
      const handTopY = cursorY - 24;
      const handCardY = handTopY + (withFrame ? FRAME_PAD_TOP : 0);
      const handFrameHeight = (withFrame ? FRAME_PAD_TOP : 0) + HAND_ROW_HEIGHT + 20;
      const handFrameWidth = Math.max(
        420,
        FRAME_PAD_X * 2 + (myHand.length - 1) * CARD_STEP_X + CARD_WIDTH
      );

      if (withFrame) {
        nodes.push({
          id: makeId("frame"),
          type: "frameNode",
          position: { x: minionStartX - FRAME_PAD_X, y: handTopY },
          zIndex: -1,
          style: { width: handFrameWidth, height: handFrameHeight },
          data: {
            title: `✋ 自分の手札 — 第${game.gameIndex}試合 T${turnData.turn}終了時 (${myHand.length}枚)`,
            subtitle: "戦闘開始前に手札に保持していたカード",
            theme: "gold",
          },
        });
      }

      myHand.forEach((h, idx) => {
        const res = resolveLogCard(h.cardId, lookups, {
          cardType: h.cardType || "MINION",
          name: h.name,
          atk: h.atk,
          hp: h.health,
          golden: h.golden,
        });
        const resolvedCard = res.card || res.fallbackCard;
        const isMinion = resolvedCard?.cardType === "MINION";
        nodes.push({
          id: makeId("node"),
          type: "cardNode",
          position: {
            x: minionStartX + idx * CARD_STEP_X,
            y: handCardY,
          },
          data: {
            cardId: res.baseCardId,
            fallbackCard: res.fallbackCard || undefined,
            golden: Boolean(h.golden || res.isGolden),
            role: `手札#${idx + 1}`,
            customAtk: isMinion && h.atk != null ? String(h.atk) : "",
            customHp: isMinion && h.health != null ? String(h.health) : "",
            keywords: [],
            darkGiftIds: [...(h.darkGifts || [])],
            showEffect: !isMinion,
            note: "",
          },
        });
      });
    }
  }

  const labelTarget =
    target === "BOTH" ? "VS対峙" : target === "OPP" ? "敵盤面" : "自盤面";
  const heroRes = game.heroCardId
    ? resolveLogCard(game.heroCardId, lookups, { category: "HERO", name: game.heroName })
    : null;
  const heroTitle = heroRes?.card?.name || game.heroName || "BG";
  const suggestedMapName = `第${game.gameIndex}試合 T${turnData.turn} (${heroTitle}・${labelTarget})`;

  return { nodes, edges, suggestedMapName };
}
