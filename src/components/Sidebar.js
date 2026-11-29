import React, { useState, useMemo } from "react";
import { html } from "../html.js";
import { CATEGORIES, TRIBES, TRIBE_LABELS } from "../constants.js";
import { filterCards } from "../catalog.js";
import { CardImage } from "./CardImage.js";

const QUICK_KEYWORDS = [
  "雄叫び",
  "断末魔",
  "勝鬨",
  "発動",
  "聖なる盾",
  "蘇り",
  "超電磁",
  "血の宝石",
  "酒場の呪文",
  "神祇",
];

export function Sidebar({
  cards,
  onAddCard,
  onAddNote,
  onAddFrame,
  onInspectCard,
  collapsed,
  onToggleCollapse,
}) {
  const [category, setCategory] = useState("MINION");
  const [query, setQuery] = useState("");
  const [tier, setTier] = useState(null);
  const [tribe, setTribe] = useState("");
  const [trinketSlot, setTrinketSlot] = useState("");
  const [includeNonPool, setIncludeNonPool] = useState(false);
  const [mode, setMode] = useState("SOLO");

  const filtered = useMemo(
    () =>
      filterCards(cards, {
        category,
        query,
        tier,
        tribe,
        trinketSlot,
        includeNonPool,
        mode,
      }),
    [cards, category, query, tier, tribe, trinketSlot, includeNonPool, mode]
  );

  const handleDragStart = (event, cardId) => {
    event.dataTransfer.setData("application/bg-card-id", cardId);
    event.dataTransfer.effectAllowed = "move";
  };

  if (collapsed) {
    return html`
      <aside className="sidebar is-collapsed">
        <button
          type="button"
          className="sidebar-expand-btn"
          onClick=${onToggleCollapse}
          title="カード一覧パネルを開く"
        >
          ▶ カード
        </button>
      </aside>
    `;
  }

  const showTierFilter =
    category === "MINION" || category === "SPELL" || category === "TIMEWARP" || category === "ALL";
  const showTribeFilter =
    category === "MINION" || category === "TRINKET" || category === "SPELL" || category === "ALL";

  return html`
    <aside className="sidebar">
      <div className="sidebar-top">
        <div className="sidebar-header-row">
          <span className="sidebar-heading">カード＆パーツ一覧</span>
          <button
            type="button"
            className="icon-btn"
            onClick=${onToggleCollapse}
            title="サイドバーを折りたたむ"
          >
            ◀
          </button>
        </div>

        <div className="quick-node-buttons">
          <button type="button" className="quick-add-btn note" onClick=${onAddNote}>
            📝 メモ追加
          </button>
          <button type="button" className="quick-add-btn frame" onClick=${onAddFrame}>
            🔲 エリア枠追加
          </button>
        </div>

        <div className="cat-tabs">
          ${CATEGORIES.map(
            (c) => html`
              <button
                key=${c.id}
                type="button"
                className=${`cat-tab ${category === c.id ? "active" : ""}`}
                style=${category === c.id ? { "--tab-accent": c.accent } : undefined}
                onClick=${() => {
                  setCategory(c.id);
                  setTier(null);
                  if (c.id === "DARK_GIFT" || c.id === "HERO") setTribe("");
                }}
              >
                <span className="cat-icon">${c.icon}</span>
                <span>${c.label}</span>
              </button>
            `
          )}
          <button
            type="button"
            className=${`cat-tab ${category === "ALL" ? "active" : ""}`}
            style=${category === "ALL" ? { "--tab-accent": "#fbbf24" } : undefined}
            onClick=${() => setCategory("ALL")}
          >
            <span>🔎 全種横断</span>
          </button>
        </div>

        <div className="search-box">
          <input
            type="search"
            value=${query}
            onChange=${(e) => setQuery(e.target.value)}
            placeholder="カード名(日/英)・効果テキスト検索..."
            className="search-input"
          />
          ${query &&
          html`
            <button
              type="button"
              className="search-clear"
              onClick=${() => setQuery("")}
              title="検索クリア"
            >
              ×
            </button>
          `}
        </div>

        <div className="kw-quick-bar">
          ${QUICK_KEYWORDS.map(
            (kw) => html`
              <button
                key=${kw}
                type="button"
                className=${`kw-filter-chip ${query === kw ? "active" : ""}`}
                onClick=${() => setQuery(query === kw ? "" : kw)}
              >
                ${kw}
              </button>
            `
          )}
        </div>

        ${showTierFilter &&
        html`
          <div className="filter-row">
            <span className="filter-lbl">グレード</span>
            <div className="tier-pills">
              <button
                type="button"
                className=${`tier-pill ${tier === null ? "active" : ""}`}
                onClick=${() => setTier(null)}
              >
                全
              </button>
              ${[1, 2, 3, 4, 5, 6, 7].map(
                (t) => html`
                  <button
                    key=${t}
                    type="button"
                    className=${`tier-pill ${tier === t ? "active" : ""}`}
                    onClick=${() => setTier(tier === t ? null : t)}
                  >
                    ★${t}
                  </button>
                `
              )}
            </div>
          </div>
        `}

        ${category === "TRINKET" &&
        html`
          <div className="filter-row">
            <span className="filter-lbl">枠</span>
            <div className="tier-pills">
              <button
                type="button"
                className=${`tier-pill ${trinketSlot === "" ? "active" : ""}`}
                onClick=${() => setTrinketSlot("")}
              >
                全て
              </button>
              <button
                type="button"
                className=${`tier-pill ${trinketSlot === "LESSER" ? "active" : ""}`}
                onClick=${() => setTrinketSlot("LESSER")}
              >
                下級装飾品
              </button>
              <button
                type="button"
                className=${`tier-pill ${trinketSlot === "GREATER" ? "active" : ""}`}
                onClick=${() => setTrinketSlot("GREATER")}
              >
                上級装飾品
              </button>
            </div>
          </div>
        `}

        ${showTribeFilter &&
        html`
          <div className="tribe-filter-wrap">
            <button
              type="button"
              className=${`tribe-pill ${tribe === "" ? "active" : ""}`}
              onClick=${() => setTribe("")}
            >
              全種族
            </button>
            ${TRIBES.map(
              (t) => html`
                <button
                  key=${t.id}
                  type="button"
                  className=${`tribe-pill ${tribe === t.id ? "active" : ""}`}
                  onClick=${() => setTribe(tribe === t.id ? "" : t.id)}
                >
                  ${t.label}
                </button>
              `
            )}
          </div>
        `}

        <div className="sub-filter-bar">
          <div className="mode-seg">
            <button
              type="button"
              className=${mode === "SOLO" ? "active" : ""}
              onClick=${() => setMode("SOLO")}
              title="ソロ通常プール"
            >
              ソロ
            </button>
            <button
              type="button"
              className=${mode === "ALL" ? "active" : ""}
              onClick=${() => setMode("ALL")}
              title="デュオ限定カードも含む"
            >
              ＋デュオ
            </button>
          </div>
          ${(category === "MINION" || category === "SPELL" || category === "ALL") &&
          html`
            <label className="pool-toggle">
              <input
                type="checkbox"
                checked=${includeNonPool}
                onChange=${(e) => setIncludeNonPool(e.target.checked)}
              />
              <span>プール外含む</span>
            </label>
          `}
          <span className="result-count">${filtered.length} 件</span>
        </div>
      </div>

      <div className="card-list" role="list">
        ${filtered.length === 0 &&
        html`
          <div className="empty-list-msg">
            条件に一致するカードがありません。<br />
            検索語やフィルタを変更してください。
          </div>
        `}
        ${filtered.slice(0, 250).map((card) => {
          const tribeLabel = (card.tribes || [])
            .map((t) => TRIBE_LABELS[t] || t)
            .join("・");
          return html`
            <div
              key=${card.id}
              className=${`sidebar-card-row cat-${card.category.toLowerCase()}`}
              draggable="true"
              onDragStart=${(e) => handleDragStart(e, card.id)}
              onClick=${() => onAddCard(card.id)}
              title="ドラッグして配置、またはクリックでキャンバス中央に追加"
            >
              <div className="sidebar-thumb-wrap">
                <${CardImage}
                  cardId=${card.id}
                  alt=${card.name}
                  artOnly=${true}
                  className="sidebar-thumb"
                />
                ${card.tier != null &&
                html`<span className="thumb-tier">★${card.tier}</span>`}
                ${card.tier == null &&
                card.cost != null &&
                card.category !== "DARK_GIFT" &&
                html`<span className="thumb-cost">${card.cost}G</span>`}
              </div>

              <div className="sidebar-card-info">
                <div className="sidebar-card-title-row">
                  <span className="sidebar-card-name">${card.name}</span>
                  ${card.duosOnly && html`<span className="mini-tag duos">デュオ</span>`}
                  ${card.category === "TRINKET" &&
                  html`
                    <span className="mini-tag trinket">
                      ${card.trinketSlot === "GREATER" ? "上級" : "下級"}
                    </span>
                  `}
                </div>

                <div className="sidebar-card-sub">
                  ${card.cardType === "MINION" &&
                  html`<span className="sub-stat">${card.atk}/${card.hp}</span>`}
                  ${tribeLabel && html`<span className="sub-tribe">${tribeLabel}</span>`}
                  ${card.category === "HERO" &&
                  card.heroPower &&
                  html`<span className="sub-hp">HP: ${card.heroPower.name}</span>`}
                </div>

                ${card.text &&
                html`<div className="sidebar-card-desc">${card.text}</div>`}
              </div>

              <button
                type="button"
                className="sidebar-zoom-btn"
                title="カードを拡大確認"
                onClick=${(e) => {
                  e.stopPropagation();
                  onInspectCard(card, false);
                }}
              >
                🔍
              </button>
            </div>
          `;
        })}
        ${filtered.length > 250 &&
        html`
          <div className="more-hint">
            上位 250 件を表示中（全 ${filtered.length} 件）— 検索・絞り込みでさらに絞れます
          </div>
        `}
      </div>
    </aside>
  `;
}
