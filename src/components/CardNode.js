import React, { memo, useContext } from "react";
import { Handle, Position } from "@xyflow/react";
import { html } from "../html.js";
import { CardImage } from "./CardImage.js";
import {
  CATEGORY_MAP,
  DEFAULT_CARD_SIZE,
  KEYWORD_OPTIONS,
  ROLE_PRESETS,
  TRIBE_LABELS,
} from "../constants.js";

export const CatalogContext = React.createContext({
  cardById: new Map(),
  onInspectCard: () => {},
  cardSize: DEFAULT_CARD_SIZE,
});

const KEYWORD_MAP = Object.fromEntries(KEYWORD_OPTIONS.map((k) => [k.id, k]));
const ROLE_MAP = Object.fromEntries(ROLE_PRESETS.map((r) => [r.id, r]));

export const CardNode = memo(function CardNode({ data, selected }) {
  const { cardById, onInspectCard, cardSize } = useContext(CatalogContext);
  const sizeClass = `size-${cardSize || DEFAULT_CARD_SIZE}`;
  const card = cardById.get(data.cardId) || data.fallbackCard;

  if (!card) {
    return html`
      <div className=${`bg-card-node missing ${sizeClass} ${selected ? "is-selected" : ""}`}>
        <${Handle} type="source" position=${Position.Top} id="top" className="bg-handle" />
        <${Handle} type="source" position=${Position.Right} id="right" className="bg-handle" />
        <${Handle} type="source" position=${Position.Bottom} id="bottom" className="bg-handle" />
        <${Handle} type="source" position=${Position.Left} id="left" className="bg-handle" />
        <div className="missing-label">不明なカード (${data.cardId})</div>
      </div>
    `;
  }

  const isGolden = Boolean(data.golden);
  const displayCardId = isGolden && card.golden?.id ? card.golden.id : card.id;
  const catMeta = CATEGORY_MAP[card.category] || CATEGORY_MAP.MINION;
  const roleMeta = data.role ? ROLE_MAP[data.role] || { label: data.role, color: "#f59e0b" } : null;

  const baseAtk = isGolden && card.golden?.atk != null ? card.golden.atk : card.atk;
  const baseHp = isGolden && card.golden?.hp != null ? card.golden.hp : card.hp;
  const shownAtk = data.customAtk !== "" && data.customAtk != null ? data.customAtk : baseAtk;
  const shownHp = data.customHp !== "" && data.customHp != null ? data.customHp : baseHp;
  const hasCustomStats =
    (data.customAtk !== "" && data.customAtk != null && String(data.customAtk) !== String(baseAtk)) ||
    (data.customHp !== "" && data.customHp != null && String(data.customHp) !== String(baseHp));

  const effectText = isGolden && card.golden?.text ? card.golden.text : card.text;

  const tribeStr = (card.tribes || [])
    .map((t) => TRIBE_LABELS[t] || t)
    .join("・");

  const attachedDgs = (data.darkGiftIds || [])
    .map((dgId) => cardById.get(dgId))
    .filter(Boolean);

  const keywords = (data.keywords || [])
    .map((k) => KEYWORD_MAP[k])
    .filter(Boolean);

  let metaBadge = "";
  if (card.tier != null) {
    metaBadge = `★${card.tier}`;
  } else if (card.category === "TRINKET") {
    metaBadge = `${card.trinketSlot === "GREATER" ? "上級" : "下級"} ${card.cost ?? 0}G`;
  } else if (card.category === "DARK_GIFT") {
    metaBadge = "✦ 恵み";
  } else if (card.category === "HERO") {
    metaBadge = `🛡${card.armor ?? 0}`;
  } else if (card.cost != null) {
    metaBadge = `${card.cost}G`;
  }

  return html`
    <div
      className=${[
        "bg-card-node",
        sizeClass,
        `cat-${card.category.toLowerCase()}`,
        selected ? "is-selected" : "",
        isGolden ? "is-golden" : "",
        attachedDgs.length > 0 ? "has-dark-gift" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      style=${{ "--cat-accent": catMeta.accent }}
      onDoubleClick=${(e) => {
        e.stopPropagation();
        onInspectCard(card, isGolden && Boolean(card.golden));
      }}
    >
      <${Handle} type="source" position=${Position.Top} id="top" className="bg-handle" />
      <${Handle} type="source" position=${Position.Right} id="right" className="bg-handle" />
      <${Handle} type="source" position=${Position.Bottom} id="bottom" className="bg-handle" />
      <${Handle} type="source" position=${Position.Left} id="left" className="bg-handle" />

      <div className="node-top-badges">
        <span className="node-cat-pill" style=${{ borderColor: catMeta.accent }}>
          ${metaBadge || catMeta.label}
        </span>
        ${isGolden &&
        html`<span className="node-golden-pill" title="ゴールデン">★ 金</span>`}
        ${roleMeta &&
        html`
          <span
            className="node-role-pill"
            style=${{ backgroundColor: `${roleMeta.color}28`, borderColor: roleMeta.color, color: "#fff" }}
          >
            ${roleMeta.label}
          </span>
        `}
        <button
          type="button"
          className="node-zoom-btn nodrag"
          title="カード詳細を拡大表示（ダブルクリックでも表示）"
          onClick=${(e) => {
            e.stopPropagation();
            onInspectCard(card, isGolden && Boolean(card.golden));
          }}
        >
          🔍
        </button>
      </div>

      <div className="node-art-wrap">
        <${CardImage}
          cardId=${displayCardId}
          alt=${card.name}
          isHero=${card.category === "HERO"}
          hiRes=${true}
          className="node-card-img"
        />
      </div>

      <div className="node-title-area">
        <div className="node-card-name" title=${`${card.name} (${card.nameEn || card.id})`}>
          ${card.name}
        </div>
        ${tribeStr && html`<div className="node-card-tribe">${tribeStr}</div>`}
        ${card.category === "HERO" &&
        card.heroPower &&
        html`
          <div className="node-hp-chip" title=${card.heroPower.text}>
            ヒロパ：${card.heroPower.name}
            ${card.heroPower.cost != null ? ` (${card.heroPower.cost}G)` : ""}
          </div>
        `}
      </div>

      ${card.cardType === "MINION" &&
      html`
        <div className=${`node-stats-bar ${hasCustomStats ? "is-buffed" : ""}`}>
          <span className="stat-atk" title="攻撃力">⚔ ${shownAtk}</span>
          <span className="stat-sep">/</span>
          <span className="stat-hp" title="体力">♥ ${shownHp}</span>
        </div>
      `}

      ${keywords.length > 0 &&
      html`
        <div className="node-kw-list">
          ${keywords.map(
            (kw) => html`
              <span
                key=${kw.id}
                className="node-kw-chip"
                style=${{ borderColor: kw.color, color: kw.color }}
              >
                ${kw.label}
              </span>
            `
          )}
        </div>
      `}

      ${attachedDgs.length > 0 &&
      html`
        <div className="node-dg-list">
          ${attachedDgs.map(
            (dg) => html`
              <div key=${dg.id} className="node-dg-chip" title=${dg.text}>
                <span className="dg-star">✦</span>
                <span>${dg.name}</span>
              </div>
            `
          )}
        </div>
      `}

      ${data.showEffect &&
      effectText &&
      html`<div className="node-effect-box">${effectText}</div>`}

      ${data.note && html`<div className="node-memo-box">${data.note}</div>`}
    </div>
  `;
});
