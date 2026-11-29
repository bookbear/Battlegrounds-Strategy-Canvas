import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { html } from "../html.js";

export function CanvasContextMenu({
  menu,
  containerRef,
  cardById,
  canUndo,
  canRedo,
  onClose,
  onAddTextAt,
  onAddNoteAt,
  onAddFrameAt,
  onStartEditNode,
  onDuplicateNode,
  onDeleteNode,
  onInspectCard,
  onToggleGolden,
  onReverseEdge,
  onDeleteEdge,
  onOpenPowerLogModal,
  onFitView,
  onUndo,
  onRedo,
}) {
  const menuRef = useRef(null);
  const [pos, setPos] = useState(null);

  useLayoutEffect(() => {
    if (!menu || !menuRef.current) {
      setPos(null);
      return;
    }
    const containerRect = containerRef.current?.getBoundingClientRect();
    const menuRect = menuRef.current.getBoundingClientRect();
    const pad = 10;
    const maxX = containerRect
      ? Math.max(pad, containerRect.width - menuRect.width - pad)
      : menu.x;
    const maxY = containerRect
      ? Math.max(pad, containerRect.height - menuRect.height - pad)
      : menu.y;

    setPos({
      x: Math.max(pad, Math.min(menu.x, maxX)),
      y: Math.max(pad, Math.min(menu.y, maxY)),
    });
  }, [menu, containerRef]);

  useEffect(() => {
    if (!menu) return;
    const onPointerDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        onClose();
      }
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menu, onClose]);

  if (!menu) return null;

  const run = (fn) => {
    onClose();
    fn();
  };

  const renderAddItems = () => html`
    <div className="ctx-menu-section">この位置に追加</div>
    <button
      type="button"
      className="ctx-menu-item"
      onClick=${() => run(() => onAddTextAt(menu.flowPos))}
    >
      <span className="ctx-item-icon">🔤</span>
      <span className="ctx-item-label">テキストを追加</span>
    </button>
    <button
      type="button"
      className="ctx-menu-item"
      onClick=${() => run(() => onAddNoteAt(menu.flowPos))}
    >
      <span className="ctx-item-icon">📝</span>
      <span className="ctx-item-label">戦略メモを追加</span>
    </button>
    <button
      type="button"
      className="ctx-menu-item"
      onClick=${() => run(() => onAddFrameAt(menu.flowPos))}
    >
      <span className="ctx-item-icon">🔲</span>
      <span className="ctx-item-label">エリア枠を追加</span>
    </button>
  `;

  const renderContent = () => {
    if (menu.kind === "pane") {
      return html`
        ${renderAddItems()}
        <div className="ctx-menu-divider" />
        <div className="ctx-menu-section">キャンバス操作</div>
        <button
          type="button"
          className="ctx-menu-item"
          onClick=${() => run(onOpenPowerLogModal)}
        >
          <span className="ctx-item-icon">⚔</span>
          <span className="ctx-item-label">Power.log から盤面を展開</span>
        </button>
        <button
          type="button"
          className="ctx-menu-item"
          onClick=${() => run(onFitView)}
        >
          <span className="ctx-item-icon">⌖</span>
          <span className="ctx-item-label">全体表示（フィット）</span>
        </button>
        <div className="ctx-menu-divider" />
        <button
          type="button"
          className="ctx-menu-item"
          disabled=${!canUndo}
          onClick=${() => run(onUndo)}
        >
          <span className="ctx-item-icon">↶</span>
          <span className="ctx-item-label">元に戻す</span>
          <span className="ctx-menu-kbd">Ctrl+Z</span>
        </button>
        <button
          type="button"
          className="ctx-menu-item"
          disabled=${!canRedo}
          onClick=${() => run(onRedo)}
        >
          <span className="ctx-item-icon">↷</span>
          <span className="ctx-item-label">やり直し</span>
          <span className="ctx-menu-kbd">Ctrl+Y</span>
        </button>
      `;
    }

    if (menu.kind === "node" && menu.node) {
      const node = menu.node;
      if (node.type === "frameNode") {
        return html`
          ${renderAddItems()}
          <div className="ctx-menu-divider" />
          <div className="ctx-menu-section">エリア枠の操作</div>
          <button
            type="button"
            className="ctx-menu-item"
            onClick=${() => run(() => onStartEditNode(node.id))}
          >
            <span className="ctx-item-icon">✏️</span>
            <span className="ctx-item-label">枠タイトルを編集</span>
          </button>
          <button
            type="button"
            className="ctx-menu-item"
            onClick=${() => run(() => onDuplicateNode(node))}
          >
            <span className="ctx-item-icon">📋</span>
            <span className="ctx-item-label">この枠を複製</span>
            <span className="ctx-menu-kbd">Ctrl+D</span>
          </button>
          <button
            type="button"
            className="ctx-menu-item danger"
            onClick=${() => run(() => onDeleteNode(node.id))}
          >
            <span className="ctx-item-icon">🗑</span>
            <span className="ctx-item-label">この枠を削除</span>
            <span className="ctx-menu-kbd">Del</span>
          </button>
        `;
      }

      if (node.type === "noteNode") {
        const isText = node.data?.variant === "text";
        return html`
          <div className="ctx-menu-section">${isText ? "テキストの操作" : "戦略メモの操作"}</div>
          <button
            type="button"
            className="ctx-menu-item"
            onClick=${() => run(() => onStartEditNode(node.id))}
          >
            <span className="ctx-item-icon">✏️</span>
            <span className="ctx-item-label">テキストを編集</span>
          </button>
          <button
            type="button"
            className="ctx-menu-item"
            onClick=${() => run(() => onDuplicateNode(node))}
          >
            <span className="ctx-item-icon">📋</span>
            <span className="ctx-item-label">複製</span>
            <span className="ctx-menu-kbd">Ctrl+D</span>
          </button>
          <button
            type="button"
            className="ctx-menu-item danger"
            onClick=${() => run(() => onDeleteNode(node.id))}
          >
            <span className="ctx-item-icon">🗑</span>
            <span className="ctx-item-label">削除</span>
            <span className="ctx-menu-kbd">Del</span>
          </button>
        `;
      }

      // cardNode
      const card = cardById.get(node.data?.cardId) || node.data?.fallbackCard;
      const canGolden = Boolean(card && (card.category === "MINION" || card.golden));
      return html`
        <div className="ctx-menu-section">${card?.name || "カードの操作"}</div>
        ${card &&
        html`
          <button
            type="button"
            className="ctx-menu-item"
            onClick=${() => run(() => onInspectCard(card, Boolean(node.data?.golden)))}
          >
            <span className="ctx-item-icon">🔍</span>
            <span className="ctx-item-label">カード詳細を拡大表示</span>
          </button>
        `}
        ${canGolden &&
        html`
          <button
            type="button"
            className="ctx-menu-item"
            onClick=${() => run(() => onToggleGolden(node))}
          >
            <span className="ctx-item-icon">⭐</span>
            <span className="ctx-item-label">
              ${node.data?.golden ? "通常に戻す" : "ゴールデンにする"}
            </span>
          </button>
        `}
        <button
          type="button"
          className="ctx-menu-item"
          onClick=${() => run(() => onDuplicateNode(node))}
        >
          <span className="ctx-item-icon">📋</span>
          <span className="ctx-item-label">カードを複製</span>
          <span className="ctx-menu-kbd">Ctrl+D</span>
        </button>
        <div className="ctx-menu-divider" />
        <button
          type="button"
          className="ctx-menu-item danger"
          onClick=${() => run(() => onDeleteNode(node.id))}
        >
          <span className="ctx-item-icon">🗑</span>
          <span className="ctx-item-label">削除</span>
          <span className="ctx-menu-kbd">Del</span>
        </button>
      `;
    }

    if (menu.kind === "edge" && menu.edge) {
      return html`
        <div className="ctx-menu-section">接続線の操作</div>
        <button
          type="button"
          className="ctx-menu-item"
          onClick=${() => run(() => onReverseEdge(menu.edge.id))}
        >
          <span className="ctx-item-icon">⇄</span>
          <span className="ctx-item-label">矢印の向きを反転</span>
        </button>
        <button
          type="button"
          className="ctx-menu-item danger"
          onClick=${() => run(() => onDeleteEdge(menu.edge.id))}
        >
          <span className="ctx-item-icon">🗑</span>
          <span className="ctx-item-label">接続線を削除</span>
          <span className="ctx-menu-kbd">Del</span>
        </button>
      `;
    }

    return null;
  };

  return html`
    <div
      ref=${menuRef}
      className="canvas-context-menu"
      style=${{
        left: `${pos ? pos.x : menu.x}px`,
        top: `${pos ? pos.y : menu.y}px`,
        visibility: pos ? "visible" : "hidden",
      }}
      onContextMenu=${(e) => e.preventDefault()}
    >
      ${renderContent()}
    </div>
  `;
}
