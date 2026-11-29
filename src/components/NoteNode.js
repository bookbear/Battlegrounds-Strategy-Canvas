import React, { memo } from "react";
import { Handle, Position, NodeResizer } from "@xyflow/react";
import { html } from "../html.js";
import { NOTE_THEMES } from "../constants.js";

const THEME_MAP = Object.fromEntries(NOTE_THEMES.map((t) => [t.id, t]));

export const NoteNode = memo(function NoteNode({ data, selected }) {
  const theme = THEME_MAP[data.theme] || THEME_MAP.gold;

  return html`
    <div
      className=${`bg-note-node ${selected ? "is-selected" : ""}`}
      style=${{
        "--note-bg": theme.bg,
        "--note-border": theme.border,
        "--note-accent": theme.accent,
      }}
    >
      <${Handle} type="source" position=${Position.Top} id="top" className="bg-handle" />
      <${Handle} type="source" position=${Position.Right} id="right" className="bg-handle" />
      <${Handle} type="source" position=${Position.Bottom} id="bottom" className="bg-handle" />
      <${Handle} type="source" position=${Position.Left} id="left" className="bg-handle" />

      <div className="note-header">
        <span className="note-icon">📝</span>
        <span className="note-title">${data.title || "戦略メモ"}</span>
      </div>
      ${data.text && html`<div className="note-body">${data.text}</div>`}
    </div>
  `;
});

export const FrameNode = memo(function FrameNode({ data, selected }) {
  const theme = THEME_MAP[data.theme] || THEME_MAP.blue;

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

      <div className="frame-header">
        <div className="frame-title">${data.title || "グループ枠（序盤 / 最終盤面など）"}</div>
        ${data.subtitle && html`<div className="frame-subtitle">${data.subtitle}</div>`}
      </div>
    </div>
  `;
});
