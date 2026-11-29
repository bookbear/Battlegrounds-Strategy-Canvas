import React, { useState, useEffect } from "react";
import { html } from "../html.js";
import { CardImage } from "./CardImage.js";
import { CATEGORY_MAP, TRIBE_LABELS } from "../constants.js";

export function CardModal({ modalState, onClose, onAddCard }) {
  const [showGolden, setShowGolden] = useState(false);

  useEffect(() => {
    setShowGolden(Boolean(modalState?.initialGolden));
  }, [modalState]);

  useEffect(() => {
    if (!modalState) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalState, onClose]);

  if (!modalState || !modalState.card) return null;

  const { card } = modalState;
  const isGolden = Boolean(showGolden && card.golden);
  const displayId = isGolden && card.golden?.id ? card.golden.id : card.id;
  const catMeta = CATEGORY_MAP[card.category] || CATEGORY_MAP.MINION;
  const text = isGolden && card.golden?.text ? card.golden.text : card.text;
  const textEn = isGolden && card.golden?.textEn ? card.golden.textEn : card.textEn;
  const tribes = (card.tribes || []).map((t) => TRIBE_LABELS[t] || t).join("・");

  return html`
    <div className="modal-backdrop" onClick=${onClose}>
      <div className="modal-panel" onClick=${(e) => e.stopPropagation()}>
        <button type="button" className="modal-close-btn" onClick=${onClose}>
          ×
        </button>

        <div className="modal-Visual">
          <${CardImage}
            cardId=${displayId}
            alt=${card.name}
            isHero=${card.category === "HERO"}
            hiRes=${true}
            className="modal-card-img"
          />
          ${card.heroPower?.id &&
          html`
            <div className="modal-hp-visual">
              <div className="modal-hp-lbl">ヒーローパワー</div>
              <${CardImage}
                cardId=${card.heroPower.id}
                alt=${card.heroPower.name}
                hiRes=${true}
                className="modal-hp-img"
              />
            </div>
          `}
        </div>

        <div className="modal-details">
          <div className="modal-badges">
            <span className="modal-cat" style=${{ borderColor: catMeta.accent, color: catMeta.accent }}>
              ${catMeta.icon} ${catMeta.label}
            </span>
            ${card.tier != null && html`<span className="modal-pill">グレード ★${card.tier}</span>`}
            ${card.cost != null && html`<span className="modal-pill">コスト ${card.cost}G</span>`}
            ${tribes && html`<span className="modal-pill">${tribes}</span>`}
            ${card.duosOnly && html`<span className="modal-pill duos">デュオ限定</span>`}
          </div>

          <h2 className="modal-title">${card.name}</h2>
          <div className="modal-sub-en">${card.nameEn} <span className="cid">(${displayId})</span></div>

          ${card.golden &&
          html`
            <div className="modal-gold-bar">
              <button
                type="button"
                className=${`gold-toggle-btn ${!isGolden ? "active" : ""}`}
                onClick=${() => setShowGolden(false)}
              >
                通常 (${card.atk}/${card.hp})
              </button>
              <button
                type="button"
                className=${`gold-toggle-btn ${isGolden ? "active" : ""}`}
                onClick=${() => setShowGolden(true)}
              >
                ★ ゴールデン (${card.golden.atk ?? card.atk * 2}/${card.golden.hp ?? card.hp * 2})
              </button>
            </div>
          `}

          ${text && html`<div className="modal-text-ja">${text}</div>`}
          ${card.variantText &&
          html`<div className="modal-variant">ターン強化差分：${card.variantText}</div>`}
          ${textEn && html`<div className="modal-text-en">${textEn}</div>`}

          ${card.heroPower &&
          html`
            <div className="modal-hp-box">
              <div className="modal-hp-title">
                ヒロパ：${card.heroPower.name}
                ${card.heroPower.cost != null ? ` (${card.heroPower.cost}G)` : ""}
              </div>
              <div>${card.heroPower.text}</div>
            </div>
          `}

          <div className="modal-footer-actions">
            <button
              type="button"
              className="top-btn primary lg"
              onClick=${() => {
                onAddCard(card.id, { golden: isGolden });
                onClose();
              }}
            >
              ＋ この状態でマップに追加
            </button>
          </div>
        </div>
      </div>
    </div>
  `;
}
