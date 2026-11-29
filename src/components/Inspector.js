import React, { useState, useMemo } from "react";
import { MarkerType } from "@xyflow/react";
import { html } from "../html.js";
import {
  EDGE_PRESETS,
  KEYWORD_OPTIONS,
  NOTE_THEMES,
  ROLE_PRESETS,
  buildEdgeFromPreset,
} from "../constants.js";

const EDGE_LABEL_SUGGESTIONS = [
  "シナジー",
  "無限回転",
  "移行先",
  "雄叫び2倍",
  "断末魔起動",
  "永続バフ",
  "発見・供給",
  "対策・メタ",
  "入れ替え候補",
];

const TEXT_SIZE_OPTIONS = [
  { id: "sm", label: "小" },
  { id: "md", label: "中" },
  { id: "lg", label: "大" },
  { id: "xl", label: "特大" },
];

export function Inspector({
  selectedNode,
  selectedEdge,
  cardById,
  darkGifts,
  onUpdateNodeData,
  onUpdateEdge,
  onReverseEdge,
  onDeleteSelected,
  onDuplicateNode,
  onSpawnLinkedDarkGift,
  onInspectCard,
  defaultEdgePreset,
  onChangeDefaultEdgePreset,
}) {
  const [dgQuery, setDgQuery] = useState("");

  const filteredDgs = useMemo(() => {
    const q = dgQuery.trim().toLowerCase();
    if (!q) return darkGifts;
    return darkGifts.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.text.toLowerCase().includes(q) ||
        (d.nameEn || "").toLowerCase().includes(q)
    );
  }, [darkGifts, dgQuery]);

  if (!selectedNode && !selectedEdge) {
    return html`
      <aside className="inspector is-idle">
        <div className="inspector-section">
          <div className="inspector-title">新規接続線のデフォルト種類</div>
          <p className="inspector-help">
            カードの四辺にある丸ハンドルから他のカードへドラッグすると線で繋げます。
          </p>
          <div className="preset-grid">
            ${EDGE_PRESETS.map(
              (p) => html`
                <button
                  key=${p.id}
                  type="button"
                  className=${`preset-chip ${defaultEdgePreset === p.id ? "active" : ""}`}
                  style=${{ "--chip-color": p.color }}
                  onClick=${() => onChangeDefaultEdgePreset(p.id)}
                >
                  <span className="preset-dot" style=${{ backgroundColor: p.color }} />
                  <span>${p.label}</span>
                </button>
              `
            )}
          </div>
        </div>

        <div className="inspector-section">
          <div className="inspector-title">操作ショートカット</div>
          <ul className="shortcut-list">
            <li><span>テキスト・枠の追加</span><kbd>キャンバス右クリック</kbd></li>
            <li><span>カード追加</span><kbd>左クリック / ドラッグ</kbd></li>
            <li><span>線を繋ぐ</span><kbd>ノード端の丸をドラッグ</kbd></li>
            <li><span>拡大 / 直接編集</span><kbd>ノードをダブルクリック</kbd></li>
            <li><span>複数選択</span><kbd>Shift + ドラッグ</kbd></li>
            <li><span>複製</span><kbd>Ctrl + D</kbd></li>
            <li><span>元に戻す / やり直し</span><kbd>Ctrl + Z / Y</kbd></li>
            <li><span>削除</span><kbd>Delete / Backspace</kbd></li>
          </ul>
        </div>
      </aside>
    `;
  }

  if (selectedEdge) {
    const ed = selectedEdge.data || {};
    const currentColor = ed.color || "#f6c445";
    const currentCurve = ed.curve || "bezier";

    const applyPreset = (presetId) => {
      const built = buildEdgeFromPreset(presetId, {
        curve: currentCurve,
      });
      onUpdateEdge(selectedEdge.id, built);
    };

    const patchEdgeData = (patch, topPatch = {}) => {
      const nextColor = patch.color || currentColor;
      const nextBidir =
        patch.bidirectional !== undefined ? patch.bidirectional : Boolean(ed.bidirectional);
      onUpdateEdge(selectedEdge.id, {
        ...topPatch,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: nextColor,
          width: 18,
          height: 18,
        },
        markerStart: nextBidir
          ? {
              type: MarkerType.ArrowClosed,
              color: nextColor,
              width: 18,
              height: 18,
            }
          : undefined,
        data: {
          ...ed,
          ...patch,
        },
      });
    };

    return html`
      <aside className="inspector">
        <div className="inspector-header">
          <span className="inspector-badge edge">🔗 接続線の編集</span>
          <button
            type="button"
            className="danger-sm-btn"
            onClick=${onDeleteSelected}
            title="この線を削除 (Delete)"
          >
            削除
          </button>
        </div>

        <div className="inspector-section">
          <div className="field-label">関係プリセット</div>
          <div className="preset-grid">
            ${EDGE_PRESETS.map(
              (p) => html`
                <button
                  key=${p.id}
                  type="button"
                  className=${`preset-chip ${ed.presetId === p.id ? "active" : ""}`}
                  style=${{ "--chip-color": p.color }}
                  onClick=${() => applyPreset(p.id)}
                >
                  <span className="preset-dot" style=${{ backgroundColor: p.color }} />
                  <span>${p.label}</span>
                </button>
              `
            )}
          </div>
        </div>

        <div className="inspector-section">
          <label className="field-label">ラベルテキスト（線の上に表示）</label>
          <input
            type="text"
            className="text-input"
            value=${ed.label ?? ""}
            placeholder="例：雄叫び2倍 / 移行先 / 対策..."
            onChange=${(e) => patchEdgeData({ label: e.target.value })}
          />
          <div className="suggestion-chips">
            ${EDGE_LABEL_SUGGESTIONS.map(
              (s) => html`
                <button
                  key=${s}
                  type="button"
                  className="mini-suggest-btn"
                  onClick=${() => patchEdgeData({ label: s })}
                >
                  ${s}
                </button>
              `
            )}
            <button
              type="button"
              className="mini-suggest-btn clear"
              onClick=${() => patchEdgeData({ label: "" })}
            >
              ラベル消去
            </button>
          </div>
        </div>

        <div className="inspector-section">
          <div className="field-label">矢印とスタイル</div>
          <div className="inline-actions">
            <button
              type="button"
              className="action-btn"
              onClick=${() => onReverseEdge(selectedEdge.id)}
            >
              ⇄ 矢印の向きを反転
            </button>
            <label className="check-pill">
              <input
                type="checkbox"
                checked=${Boolean(ed.bidirectional)}
                onChange=${(e) => patchEdgeData({ bidirectional: e.target.checked })}
              />
              <span>両方向矢印 (↔)</span>
            </label>
          </div>

          <div className="inline-actions" style=${{ marginTop: "8px" }}>
            <label className="check-pill">
              <input
                type="checkbox"
                checked=${Boolean(selectedEdge.animated)}
                onChange=${(e) => patchEdgeData({}, { animated: e.target.checked })}
              />
              <span>アニメーション</span>
            </label>
            <label className="check-pill">
              <input
                type="checkbox"
                checked=${Boolean(ed.dashed)}
                onChange=${(e) => patchEdgeData({ dashed: e.target.checked })}
              />
              <span>破線（点線）</span>
            </label>
            <label className="color-picker-wrap">
              <span>色</span>
              <input
                type="color"
                value=${currentColor}
                onChange=${(e) => patchEdgeData({ color: e.target.value })}
              />
            </label>
          </div>

          <div className="field-label" style=${{ marginTop: "10px" }}>線の形状</div>
          <div className="seg-row">
            ${[
              { id: "bezier", label: "曲線" },
              { id: "smoothstep", label: "折れ線" },
              { id: "straight", label: "直線" },
            ].map(
              (c) => html`
                <button
                  key=${c.id}
                  type="button"
                  className=${currentCurve === c.id ? "active" : ""}
                  onClick=${() => patchEdgeData({ curve: c.id })}
                >
                  ${c.label}
                </button>
              `
            )}
          </div>
        </div>
      </aside>
    `;
  }

  // Note, Text, or Frame Node selected
  if (selectedNode.type === "noteNode" || selectedNode.type === "frameNode") {
    const isFrame = selectedNode.type === "frameNode";
    const nd = selectedNode.data || {};
    const isText = !isFrame && nd.variant === "text";
    const defaultTheme = isFrame ? "blue" : isText ? "slate" : "gold";

    return html`
      <aside className="inspector">
        <div className="inspector-header">
          <span className="inspector-badge note">
            ${isFrame
              ? "🔲 エリア枠の編集"
              : isText
              ? "🔤 テキストの編集"
              : "📝 戦略メモの編集"}
          </span>
          <div className="header-btns">
            <button
              type="button"
              className="secondary-sm-btn"
              onClick=${() => onDuplicateNode(selectedNode)}
            >
              複製
            </button>
            <button type="button" className="danger-sm-btn" onClick=${onDeleteSelected}>
              削除
            </button>
          </div>
        </div>

        ${!isFrame &&
        html`
          <div className="inspector-section">
            <div className="field-label">表示スタイル</div>
            <div className="seg-row">
              <button
                type="button"
                className=${isText ? "active" : ""}
                onClick=${() =>
                  onUpdateNodeData(selectedNode.id, {
                    variant: "text",
                    fontSize: nd.fontSize || "md",
                  })}
              >
                🔤 テキスト
              </button>
              <button
                type="button"
                className=${!isText ? "active" : ""}
                onClick=${() =>
                  onUpdateNodeData(selectedNode.id, {
                    variant: "note",
                    title: nd.title || "戦略メモ",
                  })}
              >
                📝 戦略メモ
              </button>
            </div>
          </div>
        `}

        ${!isText &&
        html`
          <div className="inspector-section">
            <label className="field-label">タイトル</label>
            <input
              type="text"
              className="text-input"
              value=${nd.title ?? ""}
              onChange=${(e) => onUpdateNodeData(selectedNode.id, { title: e.target.value })}
            />
          </div>
        `}

        <div className="inspector-section">
          <label className="field-label">
            ${isFrame ? "サブタイトル・条件" : isText ? "テキスト内容" : "メモ本文"}
          </label>
          ${isFrame
            ? html`
                <input
                  type="text"
                  className="text-input"
                  value=${nd.subtitle ?? ""}
                  placeholder="例：海賊＋アンデッド同居時..."
                  onChange=${(e) =>
                    onUpdateNodeData(selectedNode.id, { subtitle: e.target.value })}
                />
              `
            : html`
                <textarea
                  rows=${isText ? "4" : "5"}
                  className="textarea-input"
                  value=${nd.text ?? ""}
                  placeholder=${isText
                    ? "見出しやコメントを自由に入力..."
                    : "参入条件、ターン目安、入替基準など..."}
                  onChange=${(e) => onUpdateNodeData(selectedNode.id, { text: e.target.value })}
                />
              `}
        </div>

        ${isText &&
        html`
          <div className="inspector-section">
            <div className="field-label">文字サイズ</div>
            <div className="seg-row">
              ${TEXT_SIZE_OPTIONS.map(
                (sz) => html`
                  <button
                    key=${sz.id}
                    type="button"
                    className=${(nd.fontSize || "md") === sz.id ? "active" : ""}
                    onClick=${() => onUpdateNodeData(selectedNode.id, { fontSize: sz.id })}
                  >
                    ${sz.label}
                  </button>
                `
              )}
            </div>
          </div>
        `}

        <div className="inspector-section">
          <div className="field-label">カラーテーマ</div>
          <div className="theme-list">
            ${NOTE_THEMES.map(
              (t) => html`
                <button
                  key=${t.id}
                  type="button"
                  className=${`theme-btn ${(nd.theme || defaultTheme) === t.id ? "active" : ""}`}
                  style=${{ borderColor: t.border, backgroundColor: t.bg, color: t.accent }}
                  onClick=${() => onUpdateNodeData(selectedNode.id, { theme: t.id })}
                >
                  ${t.label}
                </button>
              `
            )}
          </div>
        </div>
      </aside>
    `;
  }

  // Card Node selected
  const nd = selectedNode.data || {};
  const card = cardById.get(nd.cardId) || nd.fallbackCard;
  if (!card) return null;

  const isGolden = Boolean(nd.golden);
  const canToggleGolden = Boolean(card.golden || card.cardType === "MINION" || nd.golden);
  const effectText = isGolden && card.golden?.text ? card.golden.text : card.text;
  const attachedDgSet = new Set(nd.darkGiftIds || []);
  const kwSet = new Set(nd.keywords || []);

  const toggleKw = (kwId) => {
    const next = kwSet.has(kwId)
      ? (nd.keywords || []).filter((k) => k !== kwId)
      : [...(nd.keywords || []), kwId];
    onUpdateNodeData(selectedNode.id, { keywords: next });
  };

  const toggleDarkGift = (dgId) => {
    const next = attachedDgSet.has(dgId)
      ? (nd.darkGiftIds || []).filter((id) => id !== dgId)
      : [...(nd.darkGiftIds || []), dgId];
    onUpdateNodeData(selectedNode.id, { darkGiftIds: next });
  };

  return html`
    <aside className="inspector">
      <div className="inspector-header">
        <span className="inspector-badge card">${card.name}</span>
        <div className="header-btns">
          <button
            type="button"
            className="secondary-sm-btn"
            onClick=${() => onInspectCard(card, isGolden && Boolean(card.golden))}
            title="高解像度カード画像を表示"
          >
            拡大
          </button>
          <button
            type="button"
            className="secondary-sm-btn"
            onClick=${() => onDuplicateNode(selectedNode)}
          >
            複製
          </button>
          <button type="button" className="danger-sm-btn" onClick=${onDeleteSelected}>
            削除
          </button>
        </div>
      </div>

      <div className="inspector-card-summary">
        <div className="summary-en">${card.nameEn || card.id}</div>
        ${effectText && html`<div className="summary-effect">${effectText}</div>`}
        ${card.variantText &&
        html`<div className="summary-variant">別段階：${card.variantText}</div>`}
        ${card.heroPower &&
        html`
          <div className="summary-hp">
            <strong>ヒロパ「${card.heroPower.name}」</strong>
            ${card.heroPower.cost != null ? ` (${card.heroPower.cost}G)` : ""}：
            ${card.heroPower.text}
          </div>
        `}
      </div>

      <div className="inspector-section">
        <div className="inline-actions">
          ${canToggleGolden &&
          html`
            <button
              type="button"
              className=${`gold-toggle-btn ${isGolden ? "active" : ""}`}
              onClick=${() => onUpdateNodeData(selectedNode.id, { golden: !isGolden })}
            >
              ★ ゴールデン ${isGolden ? "ON" : "OFF"}
            </button>
          `}
          <label className="check-pill">
            <input
              type="checkbox"
              checked=${Boolean(nd.showEffect)}
              onChange=${(e) =>
                onUpdateNodeData(selectedNode.id, { showEffect: e.target.checked })}
            />
            <span>効果を常時表示</span>
          </label>
        </div>
      </div>

      <div className="inspector-section">
        <div className="field-label">構成内の役割タグ</div>
        <div className="role-chips">
          ${ROLE_PRESETS.map(
            (r) => html`
              <button
                key=${r.id || "none"}
                type="button"
                className=${`role-chip ${(nd.role || "") === r.id ? "active" : ""}`}
                style=${{ "--role-color": r.color }}
                onClick=${() => onUpdateNodeData(selectedNode.id, { role: r.id })}
              >
                ${r.label}
              </button>
            `
          )}
        </div>
      </div>

      ${card.cardType === "MINION" &&
      html`
        <div className="inspector-section">
          <div className="field-label">想定スタッツ＆ボーナスキーワード</div>
          <div className="stats-inputs">
            <label>
              <span>⚔ 攻撃</span>
              <input
                type="text"
                className="stat-input"
                placeholder=${String(isGolden && card.golden?.atk != null ? card.golden.atk : card.atk)}
                value=${nd.customAtk ?? ""}
                onChange=${(e) =>
                  onUpdateNodeData(selectedNode.id, { customAtk: e.target.value })}
              />
            </label>
            <label>
              <span>♥ 体力</span>
              <input
                type="text"
                className="stat-input"
                placeholder=${String(isGolden && card.golden?.hp != null ? card.golden.hp : card.hp)}
                value=${nd.customHp ?? ""}
                onChange=${(e) =>
                  onUpdateNodeData(selectedNode.id, { customHp: e.target.value })}
              />
            </label>
            ${(nd.customAtk || nd.customHp) &&
            html`
              <button
                type="button"
                className="mini-reset-btn"
                onClick=${() =>
                  onUpdateNodeData(selectedNode.id, { customAtk: "", customHp: "" })}
              >
                リセット
              </button>
            `}
          </div>

          <div className="kw-toggle-grid">
            ${KEYWORD_OPTIONS.map(
              (kw) => html`
                <button
                  key=${kw.id}
                  type="button"
                  className=${`kw-toggle-btn ${kwSet.has(kw.id) ? "active" : ""}`}
                  style=${{ "--kw-color": kw.color }}
                  onClick=${() => toggleKw(kw.id)}
                >
                  ${kw.label}
                </button>
              `
            )}
          </div>
        </div>
      `}

      ${card.cardType === "MINION" &&
      html`
        <div className="inspector-section">
          <div className="field-label">✦ 相性の良い「悪夢の恵み」を付与 / 連結</div>
          <input
            type="search"
            className="text-input compact"
            placeholder="悪夢の恵みを名前・効果で絞り込み..."
            value=${dgQuery}
            onChange=${(e) => setDgQuery(e.target.value)}
          />
          <div className="dg-picker-list">
            ${filteredDgs.map((dg) => {
              const attached = attachedDgSet.has(dg.id);
              return html`
                <div key=${dg.id} className=${`dg-picker-row ${attached ? "attached" : ""}`}>
                  <button
                    type="button"
                    className="dg-attach-btn"
                    onClick=${() => toggleDarkGift(dg.id)}
                    title=${dg.text}
                  >
                    <span className="dg-check">${attached ? "✓" : "＋"}</span>
                    <span className="dg-row-body">
                      <span className="dg-row-name">✦ ${dg.name}</span>
                      <span className="dg-row-desc">${dg.text}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="dg-spawn-btn"
                    title="恵みカードを隣にノード配置して線で繋ぐ"
                    onClick=${() => onSpawnLinkedDarkGift(selectedNode, dg.id)}
                  >
                    ノード連結
                  </button>
                </div>
              `;
            })}
          </div>
        </div>
      `}

      <div className="inspector-section">
        <label className="field-label">ノードメモ（カード下に表示）</label>
        <textarea
          rows="3"
          className="textarea-input"
          placeholder="例：ブラン下で回す / 蘇り付与優先 / T8までに確保..."
          value=${nd.note ?? ""}
          onChange=${(e) => onUpdateNodeData(selectedNode.id, { note: e.target.value })}
        />
      </div>
    </aside>
  `;
}
