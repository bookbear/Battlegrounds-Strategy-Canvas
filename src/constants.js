import { MarkerType } from "@xyflow/react";

export const CARD_SIZE_PRESETS = {
  sm: {
    id: "sm",
    label: "小",
    title: "コンパクト表示（一覧重視・既存マップ向け）",
    width: 180,
    artHeight: 210,
    approxHeight: 330,
    stepX: 204,
    leftStepX: 200,
    rowHeight: 405,
    handRowHeight: 370,
  },
  md: {
    id: "md",
    label: "標準",
    title: "標準表示（カードの説明文がそのまま読めるサイズ）",
    width: 244,
    artHeight: 336,
    approxHeight: 465,
    stepX: 274,
    leftStepX: 268,
    rowHeight: 540,
    handRowHeight: 505,
  },
  lg: {
    id: "lg",
    label: "大",
    title: "特大表示（効果テキストを大きくくっきり表示）",
    width: 312,
    artHeight: 436,
    approxHeight: 575,
    stepX: 344,
    leftStepX: 338,
    rowHeight: 650,
    handRowHeight: 615,
  },
};

export const CARD_SIZE_LIST = [
  CARD_SIZE_PRESETS.sm,
  CARD_SIZE_PRESETS.md,
  CARD_SIZE_PRESETS.lg,
];

export const DEFAULT_CARD_SIZE = "md";

export const CATEGORIES = [
  { id: "MINION", label: "ミニオン", icon: "🐉", accent: "#f6c445" },
  { id: "SPELL", label: "酒場の呪文", icon: "📜", accent: "#52b6ff" },
  { id: "DARK_GIFT", label: "悪夢の恵み", icon: "✦", accent: "#b66dff" },
  { id: "TRINKET", label: "装飾品", icon: "🏺", accent: "#ff8c42" },
  { id: "HERO", label: "ヒーロー", icon: "👑", accent: "#4ade80" },
  { id: "TIMEWARP", label: "時渡", icon: "⏳", accent: "#38bdf8" },
];

export const CATEGORY_MAP = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

export const TRIBES = [
  { id: "UNDEAD", label: "アンデッド", color: "#8b9fe8" },
  { id: "ELEMENTAL", label: "エレメンタル", color: "#5ec8f8" },
  { id: "QUILBOAR", label: "キルボア", color: "#e8926b" },
  { id: "MURLOC", label: "マーロック", color: "#5fd38d" },
  { id: "BEAST", label: "獣", color: "#a8d864" },
  { id: "MECH", label: "メカ", color: "#9eb4c8" },
  { id: "DEMON", label: "悪魔", color: "#c97bf2" },
  { id: "PIRATE", label: "海賊", color: "#f6b95e" },
  { id: "DRAGON", label: "ドラゴン", color: "#f47b7b" },
  { id: "ABERRATION", label: "異形", color: "#8ee3d8" },
  { id: "NAGA", label: "ナーガ", color: "#4dd4ac" },
  { id: "ALL", label: "すべて", color: "#ffe074" },
  { id: "NEUTRAL", label: "無種族", color: "#9aa5b8" },
];

export const TRIBE_LABELS = Object.fromEntries(TRIBES.map((t) => [t.id, t.label]));

export const KEYWORD_OPTIONS = [
  { id: "taunt", label: "挑発", color: "#9ca8bc" },
  { id: "ds", label: "聖盾", color: "#ffd447" },
  { id: "reborn", label: "蘇り", color: "#72d8ff" },
  { id: "venom", label: "毒袋", color: "#5be37d" },
  { id: "poison", label: "猛毒", color: "#4ade80" },
  { id: "wf", label: "疾風", color: "#a5f3fc" },
  { id: "stealth", label: "隠れ身", color: "#a78bfa" },
];

export const ROLE_PRESETS = [
  { id: "", label: "なし", color: "#64748b" },
  { id: "コア", label: "コア", color: "#f59e0b" },
  { id: "エンジン", label: "エンジン", color: "#10b981" },
  { id: "バフ源", label: "バフ源", color: "#3b82f6" },
  { id: "フィニッシャー", label: "フィニッシャー", color: "#ec4899" },
  { id: "繋ぎ・移行", label: "繋ぎ・移行", color: "#06b6d4" },
  { id: "対策・スキャム", label: "対策・スキャム", color: "#ef4444" },
];

export const EDGE_PRESETS = [
  {
    id: "synergy",
    label: "シナジー",
    defaultText: "シナジー",
    color: "#f6c445",
    animated: false,
    dashed: false,
  },
  {
    id: "loop",
    label: "無限・回転",
    defaultText: "ループ回転",
    color: "#34d399",
    animated: true,
    dashed: false,
  },
  {
    id: "transition",
    label: "移行・進化",
    defaultText: "移行",
    color: "#38bdf8",
    animated: false,
    dashed: false,
  },
  {
    id: "grant",
    label: "恵み・バフ付与",
    defaultText: "付与",
    color: "#c084fc",
    animated: true,
    dashed: false,
  },
  {
    id: "counter",
    label: "対策・メタ",
    defaultText: "対策",
    color: "#f87171",
    animated: false,
    dashed: true,
  },
  {
    id: "condition",
    label: "条件・分岐",
    defaultText: "条件",
    color: "#94a3b8",
    animated: false,
    dashed: true,
  },
];

export const NOTE_THEMES = [
  { id: "gold", label: "ゴールド（軸・結論）", bg: "#2b2312", border: "#d99b26", accent: "#ffd15c" },
  { id: "purple", label: "パープル（悪夢の恵み・コンボ）", bg: "#231934", border: "#9d5cff", accent: "#d8b4fe" },
  { id: "blue", label: "ブルー（進行・移行プラン）", bg: "#142436", border: "#3b82f6", accent: "#93c5fd" },
  { id: "green", label: "グリーン（経済・条件）", bg: "#132a22", border: "#10b981", accent: "#86efac" },
  { id: "red", label: "レッド（注意・BAN・対策）", bg: "#2e171d", border: "#ef4444", accent: "#fca5a5" },
  { id: "slate", label: "スレート（一般メモ）", bg: "#1e2330", border: "#4b5563", accent: "#cbd5e1" },
];

export function buildEdgeFromPreset(presetId, overrides = {}) {
  const preset = EDGE_PRESETS.find((p) => p.id === presetId) || EDGE_PRESETS[0];
  const color = overrides.color || preset.color;
  const bidirectional = Boolean(overrides.bidirectional);
  return {
    type: "strategyEdge",
    animated: overrides.animated !== undefined ? overrides.animated : preset.animated,
    markerEnd: {
      type: MarkerType.ArrowClosed,
      color,
      width: 18,
      height: 18,
    },
    markerStart: bidirectional
      ? {
          type: MarkerType.ArrowClosed,
          color,
          width: 18,
          height: 18,
        }
      : undefined,
    data: {
      presetId: preset.id,
      label: overrides.label !== undefined ? overrides.label : preset.defaultText,
      color,
      dashed: overrides.dashed !== undefined ? overrides.dashed : preset.dashed,
      curve: overrides.curve || "bezier",
      bidirectional,
    },
  };
}

export function createSampleMaps(cardById) {
  const mkCardNode = (id, cardId, x, y, extra = {}) => {
    const base = cardById.get(cardId);
    if (!base) return null;
    return {
      id,
      type: "cardNode",
      position: { x, y },
      data: {
        cardId: base.id,
        golden: Boolean(extra.golden),
        role: extra.role || "",
        customAtk: extra.customAtk ?? "",
        customHp: extra.customHp ?? "",
        keywords: extra.keywords || [],
        darkGiftIds: extra.darkGiftIds || [],
        showEffect: Boolean(extra.showEffect),
        note: extra.note || "",
      },
    };
  };

  const sample1Nodes = [
    {
      id: "frame-engine",
      type: "frameNode",
      position: { x: 40, y: 90 },
      zIndex: -1,
      style: { width: 700, height: 1120 },
      data: {
        title: "① 無限ゴールド＆恵みエンジン（海賊枠）",
        subtitle: "海賊＋アンデッド同居ロビーで参入",
        theme: "green",
      },
    },
    {
      id: "frame-scale",
      type: "frameNode",
      position: { x: 860, y: 90 },
      zIndex: -1,
      style: { width: 700, height: 1120 },
      data: {
        title: "② アンデッド永続スケーリング＆最終盤面",
        subtitle: "呪文連打＋蘇り破壊で永続スタッツ蓄積",
        theme: "purple",
      },
    },
    {
      id: "note-guide",
      type: "noteNode",
      position: { x: 40, y: -55 },
      data: {
        title: "S Tier：APMアンデッド 戦略マップ",
        text: "・参入条件：海賊＋アンデッド同居ロビーで早期に《空軍提督ロジャース》確保\n・ロジャース＋私掠船員で資金と呪文を無限供給し、織り手＆しゃれた幽霊で盤面強化",
        theme: "gold",
      },
    },
    mkCardNode("n-rogers", "BG33_823", 75, 165, {
      role: "エンジン",
      note: "9G消費ごとに海賊の戦利品獲得",
    }),
    mkCardNode("n-privateer", "BG33_825", 455, 165, {
      role: "エンジン",
      note: "ゴールド＆呪文回転の相棒",
    }),
    mkCardNode("n-brann", "BG_LOE_077", 75, 695, {
      role: "バフ源",
      darkGiftIds: ["BG36_MidGameEffect_000t10"],
      note: "雄叫び2倍で経済加速",
    }),
    mkCardNode("n-trinket-priv", "BG35_MagicItem_712", 455, 695, {
      role: "繋ぎ・移行",
      note: "装飾品で私掠船員アクセス補助",
    }),
    mkCardNode("n-weaver", "BG34_692", 895, 165, {
      role: "コア",
      note: "呪文連打でアンデッド攻撃力UP",
    }),
    mkCardNode("n-butchery", "BG28_604", 1275, 165, {
      role: "バフ源",
      note: "蘇り破壊＋全体永続攻撃バフ",
    }),
    mkCardNode("n-phantom", "BG36_515", 895, 695, {
      role: "コア",
      note: "味方破壊トリガーで永続蓄積",
    }),
    mkCardNode("n-forsaken", "BG25_010", 1275, 695, {
      golden: true,
      role: "フィニッシャー",
      keywords: ["reborn"],
      darkGiftIds: ["BG36_MidGameEffect_000t12"],
      note: "手数＆高攻撃力を多重展開",
    }),
  ].filter(Boolean);

  const sample1Edges = [
    {
      id: "e-1",
      source: "n-rogers",
      target: "n-privateer",
      sourceHandle: "right",
      targetHandle: "left",
      ...buildEdgeFromPreset("loop", { label: "無限ゴールド回転", bidirectional: true }),
    },
    {
      id: "e-2",
      source: "n-brann",
      target: "n-rogers",
      sourceHandle: "top",
      targetHandle: "bottom",
      ...buildEdgeFromPreset("synergy", { label: "経済雄叫び2倍" }),
    },
    {
      id: "e-3",
      source: "n-trinket-priv",
      target: "n-privateer",
      sourceHandle: "top",
      targetHandle: "bottom",
      ...buildEdgeFromPreset("transition", { label: "確定確保" }),
    },
    {
      id: "e-4",
      source: "n-privateer",
      target: "n-weaver",
      sourceHandle: "right",
      targetHandle: "left",
      ...buildEdgeFromPreset("loop", { label: "大量の酒場呪文供給" }),
    },
    {
      id: "e-5",
      source: "n-weaver",
      target: "n-forsaken",
      sourceHandle: "right",
      targetHandle: "top",
      ...buildEdgeFromPreset("grant", { label: "永続攻撃力バフ" }),
    },
    {
      id: "e-6",
      source: "n-butchery",
      target: "n-phantom",
      sourceHandle: "left",
      targetHandle: "top",
      ...buildEdgeFromPreset("synergy", { label: "破壊起動で永続強化" }),
    },
    {
      id: "e-7",
      source: "n-butchery",
      target: "n-forsaken",
      sourceHandle: "bottom",
      targetHandle: "top",
      ...buildEdgeFromPreset("synergy", { label: "蘇り・断末魔を能動割り" }),
    },
  ];

  const sample2Nodes = [
    {
      id: "note-s2",
      type: "noteNode",
      position: { x: 80, y: 20 },
      data: {
        title: "ロブスター獣（非APM・断末魔多重起動）",
        text: "・海賊BANロビーでも安定して高上限を狙える構成\n・《死のアギト》や《リーヴェンデアの肖像画》で断末魔回数を最大化",
        theme: "blue",
      },
    },
    mkCardNode("s2-lobster", "BG36_202", 80, 175, {
      golden: true,
      role: "コア",
      keywords: ["taunt", "reborn"],
      note: "断末魔のたびに獣バフ＆以後のロブスター強化",
    }),
    mkCardNode("s2-dg-jaws", "BG36_MidGameEffect_000t16", 80, 710, {
      role: "バフ源",
      note: "戦闘開始時に断末魔を即起動",
    }),
    mkCardNode("s2-titus", "BG25_354", 490, 175, {
      role: "コア",
      keywords: ["stealth"],
      note: "断末魔を追加発動",
    }),
    mkCardNode("s2-portrait", "BG30_MagicItem_310", 490, 710, {
      role: "エンジン",
      note: "タイタス確保＆体力2倍でスナイプ対策",
    }),
  ].filter(Boolean);

  const sample2Edges = [
    {
      id: "s2-e1",
      source: "s2-dg-jaws",
      target: "s2-lobster",
      sourceHandle: "top",
      targetHandle: "bottom",
      ...buildEdgeFromPreset("grant", { label: "戦闘開始時起動を付与" }),
    },
    {
      id: "s2-e2",
      source: "s2-titus",
      target: "s2-lobster",
      sourceHandle: "left",
      targetHandle: "right",
      ...buildEdgeFromPreset("synergy", { label: "断末魔多重発動" }),
    },
    {
      id: "s2-e3",
      source: "s2-portrait",
      target: "s2-titus",
      sourceHandle: "top",
      targetHandle: "bottom",
      ...buildEdgeFromPreset("transition", { label: "獲得＋体力2倍" }),
    },
  ];

  return [
    {
      id: "sample-apm-undead",
      name: "サンプル①：APMアンデッド（無限ゴールド軸）",
      updatedAt: Date.now(),
      nodes: sample1Nodes,
      edges: sample1Edges,
    },
    {
      id: "sample-lobster-beast",
      name: "サンプル②：おいしいロブスター獣",
      updatedAt: Date.now() - 1000,
      nodes: sample2Nodes,
      edges: sample2Edges,
    },
  ];
}
