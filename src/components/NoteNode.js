import React, { memo, useContext, useEffect, useRef } from "react";
import { Handle, Position, NodeResizer } from "@xyflow/react";
import { html } from "../html.js";
import { NOTE_THEMES } from "../constants.js";

const THEME_MAP = Object.fromEntries(NOTE_THEMES.map((t) => [t.id, t]));

export const NodeEditContext = React.createContext({
  editingNodeId: null,
  setEditingNodeId: () => {},
  onUpdateNodeData: () => {},
});

const DEFAULT_PLACEHOLDERS = new Set([
  "テキストを入力",
  "戦略メモ",
  "フェーズ / グループ枠",
]);

export const NoteNode = memo(function NoteNode({ id, data, selected }) {
  const { editingNodeId, setEditingNodeId, onUpdateNodeData } =
    useContext(NodeEditContext);
  const isEditing = editingNodeId === id;
  const isText = data.variant === "text";
  const theme = THEME_MAP[data.theme] || (isText ? THEME_MAP.slate : THEME_MAP.gold);
  const sizeClass = `size-${data.fontSize || "md"}`;
  const primaryInputRef = useRef(null);

  useEffect(() => {
    if (!isEditing) return;
    const el = primaryInputRef.current;
    if (!el) return;
    el.focus();
    const val = el.value || "";
    if (DEFAULT_PLACEHOLDERS.has(val.trim())) {
      el.select();
    } else {
      el.setSelectionRange(val.length, val.length);
    }
  }, [isEditing]);

  const stopEdit = () => {
    if (editingNodeId === id) setEditingNodeId(null);
  };

  const handleWrapperBlur = (e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) {
      stopEdit();
    }
  };

  const handleTextareaKeyDown = (e) => {
    if (e.key === "Escape" || ((e.ctrlKey || e.metaKey) && e.key === "Enter")) {
      e.preventDefault();
      e.stopPropagation();
      stopEdit();
    }
  };

  const handleSingleLineKeyDown = (e) => {
    if (e.key === "Escape" || e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      stopEdit();
    }
  };

  if (isText) {
    return html`
      <div
        className=${`bg-text-node ${sizeClass} ${selected ? "is-selected" : ""} ${
          isEditing ? "is-editing" : ""
        }`}
        style=${{
          "--note-bg": theme.bg,
          "--note-border": theme.border,
          "--note-accent": theme.accent,
        }}
        onDoubleClick=${(e) => {
          e.stopPropagation();
          setEditingNodeId(id);
        }}
        onBlur=${isEditing ? handleWrapperBlur : undefined}
      >
        <${Handle} type="source" position=${Position.Top} id="top" className="bg-handle" />
        <${Handle} type="source" position=${Position.Right} id="right" className="bg-handle" />
        <${Handle} type="source" position=${Position.Bottom} id="bottom" className="bg-handle" />
        <${Handle} type="source" position=${Position.Left} id="left" className="bg-handle" />

        ${isEditing
          ? html`
              <textarea
                ref=${primaryInputRef}
                className="inline-node-textarea text-variant nodrag nowheel"
                rows=${Math.max(1, (data.text || "").split("\n").length)}
                value=${data.text ?? ""}
                placeholder="テキストを入力..."
                onChange=${(e) => onUpdateNodeData(id, { text: e.target.value })}
                onKeyDown=${handleTextareaKeyDown}
              />
            `
          : html`
              <div className=${`text-node-content ${!data.text ? "is-empty" : ""}`}>
                ${data.text || "ダブルクリックでテキストを入力"}
              </div>
            `}
      </div>
    `;
  }

  return html`
    <div
      className=${`bg-note-node ${selected ? "is-selected" : ""} ${
        isEditing ? "is-editing" : ""
      }`}
      style=${{
        "--note-bg": theme.bg,
        "--note-border": theme.border,
        "--note-accent": theme.accent,
      }}
      onDoubleClick=${(e) => {
        e.stopPropagation();
        setEditingNodeId(id);
      }}
      onBlur=${isEditing ? handleWrapperBlur : undefined}
    >
      <${Handle} type="source" position=${Position.Top} id="top" className="bg-handle" />
      <${Handle} type="source" position=${Position.Right} id="right" className="bg-handle" />
      <${Handle} type="source" position=${Position.Bottom} id="bottom" className="bg-handle" />
      <${Handle} type="source" position=${Position.Left} id="left" className="bg-handle" />

      ${isEditing
        ? html`
            <div className="note-header">
              <span className="note-icon">📝</span>
              <input
                ref=${primaryInputRef}
                type="text"
                className="inline-node-input note-title-input nodrag nowheel"
                value=${data.title ?? ""}
                placeholder="タイトル"
                onChange=${(e) => onUpdateNodeData(id, { title: e.target.value })}
                onKeyDown=${handleSingleLineKeyDown}
              />
            </div>
            <textarea
              className="inline-node-textarea note-body-input nodrag nowheel"
              rows=${Math.max(3, (data.text || "").split("\n").length)}
              value=${data.text ?? ""}
              placeholder="メモ本文を入力...（Ctrl+Enterで確定）"
              onChange=${(e) => onUpdateNodeData(id, { text: e.target.value })}
              onKeyDown=${handleTextareaKeyDown}
            />
          `
        : html`
            <div className="note-header">
              <span className="note-icon">📝</span>
              <span className="note-title">${data.title || "戦略メモ"}</span>
            </div>
            ${data.text && html`<div className="note-body">${data.text}</div>`}
          `}
    </div>
  `;
});

export const FrameNode = memo(function FrameNode({ id, data, selected }) {
  const { editingNodeId, setEditingNodeId, onUpdateNodeData } =
    useContext(NodeEditContext);
  const isEditing = editingNodeId === id;
  const theme = THEME_MAP[data.theme] || THEME_MAP.blue;
  const titleInputRef = useRef(null);

  useEffect(() => {
    if (!isEditing) return;
    const el = titleInputRef.current;
    if (!el) return;
    el.focus();
    const val = el.value || "";
    if (DEFAULT_PLACEHOLDERS.has(val.trim())) {
      el.select();
    } else {
      el.setSelectionRange(val.length, val.length);
    }
  }, [isEditing]);

  const stopEdit = () => {
    if (editingNodeId === id) setEditingNodeId(null);
  };

  const handleHeaderBlur = (e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) {
      stopEdit();
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Escape" || e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      stopEdit();
    }
  };

  return html`
    <div
      className=${`bg-frame-node ${selected ? "is-selected" : ""}`}
      style=${{
        "--frame-bg": `${theme.bg}78`,
        "--frame-border": theme.border,
        "--frame-accent": theme.accent,
      }}
    >
      <${NodeResizer}
        color=${theme.accent}
        isVisible=${selected}
        minWidth=${220}
        minHeight=${160}
      />
      <${Handle} type="source" position=${Position.Top} id="top" className="bg-handle" />
      <${Handle} type="source" position=${Position.Right} id="right" className="bg-handle" />
      <${Handle} type="source" position=${Position.Bottom} id="bottom" className="bg-handle" />
      <${Handle} type="source" position=${Position.Left} id="left" className="bg-handle" />

      <div
        className="frame-header"
        onDoubleClick=${(e) => {
          e.stopPropagation();
          setEditingNodeId(id);
        }}
        onBlur=${isEditing ? handleHeaderBlur : undefined}
      >
        ${isEditing
          ? html`
              <input
                ref=${titleInputRef}
                type="text"
                className="inline-node-input frame-title-input nodrag nowheel"
                value=${data.title ?? ""}
                placeholder="枠のタイトル"
                onChange=${(e) => onUpdateNodeData(id, { title: e.target.value })}
                onKeyDown=${handleKeyDown}
              />
              <input
                type="text"
                className="inline-node-input frame-subtitle-input nodrag nowheel"
                value=${data.subtitle ?? ""}
                placeholder="サブタイトル・条件（任意）"
                onChange=${(e) => onUpdateNodeData(id, { subtitle: e.target.value })}
                onKeyDown=${handleKeyDown}
              />
            `
          : html`
              <div className="frame-title">
                ${data.title || "グループ枠（序盤 / 最終盤面など）"}
              </div>
              ${data.subtitle && html`<div className="frame-subtitle">${data.subtitle}</div>`}
            `}
      </div>
    </div>
  `;
});
