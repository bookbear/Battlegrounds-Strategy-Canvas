import React, { useRef } from "react";
import { html } from "../html.js";
import { CARD_SIZE_LIST, EDGE_PRESETS } from "../constants.js";

export function TopBar({
  maps,
  activeMap,
  onSelectMap,
  onCreateBlankMap,
  onDuplicateCurrentMap,
  onDeleteCurrentMap,
  onRenameCurrentMap,
  onLoadTemplate,
  onOpenPowerLogModal,
  hasLoadedPowerLog,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onFitView,
  onClearCanvas,
  onExportJson,
  onImportJsonFile,
  onExportPng,
  isExportingPng,
  onRefreshCatalog,
  isRefreshingCatalog,
  defaultEdgePreset,
  onChangeDefaultEdgePreset,
  cardSize,
  onChangeCardSize,
}) {
  const fileInputRef = useRef(null);

  return html`
    <header className="topbar">
      <div className="topbar-left">
        <div className="brand">
          <span className="brand-emblem">✦</span>
          <span className="brand-text">BG Strategy Canvas</span>
        </div>

        <div className="map-selector-group">
          <select
            className="map-select"
            value=${activeMap?.id || ""}
            onChange=${(e) => onSelectMap(e.target.value)}
            title="保存済みマップを切り替え（自動保存）"
          >
            ${maps.map(
              (m) => html`
                <option key=${m.id} value=${m.id}>
                  🗺 ${m.name} (${m.nodes?.length || 0})
                </option>
              `
            )}
          </select>

          <input
            type="text"
            className="map-title-input"
            value=${activeMap?.name || ""}
            onChange=${(e) => onRenameCurrentMap(e.target.value)}
            placeholder="戦略マップ名..."
            title="現在のマップ名を直接編集"
          />

          <button type="button" className="top-btn primary" onClick=${onCreateBlankMap}>
            ＋ 新規
          </button>
          <button
            type="button"
            className="top-btn"
            onClick=${onDuplicateCurrentMap}
            title="現在のマップを複製"
          >
            複製
          </button>
          <button
            type="button"
            className="top-btn"
            onClick=${onLoadTemplate}
            title="サンプル戦略テンプレートを追加"
          >
            テンプレ
          </button>
          ${maps.length > 1 &&
          html`
            <button
              type="button"
              className="top-btn danger"
              onClick=${onDeleteCurrentMap}
              title="現在のマップを削除"
            >
              削除
            </button>
          `}
        </div>
      </div>

      <div className="topbar-right">
        <button
          type="button"
          className=${`top-btn powerlog ${hasLoadedPowerLog ? "is-loaded" : ""}`}
          onClick=${onOpenPowerLogModal}
          title="Hearthstone の Power.log を読み込んで、任意の試合・ターンの自盤面や敵盤面をキャンバスに配置します"
        >
          ⚔ Power.log読込${hasLoadedPowerLog ? " ✓" : ""}
        </button>

        <div className="card-size-pill" title="キャンバス上のカード表示サイズを切り替え">
          <span className="edge-mode-lbl">カード:</span>
          <div className="card-size-seg">
            ${CARD_SIZE_LIST.map(
              (sz) => html`
                <button
                  key=${sz.id}
                  type="button"
                  className=${cardSize === sz.id ? "active" : ""}
                  title=${sz.title}
                  onClick=${() => onChangeCardSize(sz.id)}
                >
                  ${sz.label}
                </button>
              `
            )}
          </div>
        </div>

        <div className="edge-mode-pill" title="新しく引く線の種類">
          <span className="edge-mode-lbl">線:</span>
          <select
            value=${defaultEdgePreset}
            onChange=${(e) => onChangeDefaultEdgePreset(e.target.value)}
          >
            ${EDGE_PRESETS.map(
              (p) => html`<option key=${p.id} value=${p.id}>${p.label}</option>`
            )}
          </select>
        </div>

        <div className="btn-cluster">
          <button
            type="button"
            className="top-btn icon"
            disabled=${!canUndo}
            onClick=${onUndo}
            title="元に戻す (Ctrl+Z)"
          >
            ↶
          </button>
          <button
            type="button"
            className="top-btn icon"
            disabled=${!canRedo}
            onClick=${onRedo}
            title="やり直し (Ctrl+Y)"
          >
            ↷
          </button>
          <button
            type="button"
            className="top-btn"
            onClick=${onFitView}
            title="全ノードが収まるよう表示調整"
          >
            全体表示
          </button>
          <button
            type="button"
            className="top-btn"
            onClick=${onClearCanvas}
            title="現在のマップ内ノードをすべて消去"
          >
            全消去
          </button>
        </div>

        <div className="btn-cluster">
          <button
            type="button"
            className="top-btn"
            onClick=${onExportJson}
            title="現在のマップをJSONファイルとして保存"
          >
            JSON保存
          </button>
          <button
            type="button"
            className="top-btn"
            onClick=${() => fileInputRef.current?.click()}
            title="保存したJSONマップファイルを読み込む"
          >
            JSON読込
          </button>
          <input
            ref=${fileInputRef}
            type="file"
            accept=".json,application/json"
            style=${{ display: "none" }}
            onChange=${(e) => {
              const file = e.target.files?.[0];
              if (file) onImportJsonFile(file);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            className="top-btn accent"
            disabled=${isExportingPng}
            onClick=${onExportPng}
            title="戦略マップを高解像度PNG画像として書き出す"
          >
            ${isExportingPng ? "PNG生成中..." : "📷 PNG出力"}
          </button>
        </div>

        <button
          type="button"
          className="top-btn ghost"
          disabled=${isRefreshingCatalog}
          onClick=${onRefreshCatalog}
          title="HearthstoneJSONから最新のカードデータを再取得してキャッシュ更新"
        >
          ${isRefreshingCatalog ? "DB更新中..." : "↻ DB更新"}
        </button>
      </div>
    </header>
  `;
}
