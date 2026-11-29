import React, { memo } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
} from "@xyflow/react";
import { html } from "../html.js";

export const StrategyEdge = memo(function StrategyEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  markerStart,
  selected,
  data = {},
}) {
  const curve = data.curve || "bezier";
  const color = data.color || "#f6c445";
  const dashed = Boolean(data.dashed);
  const label = data.label ?? "";

  const pathParams = {
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  };

  let edgePath;
  let labelX;
  let labelY;

  if (curve === "smoothstep") {
    [edgePath, labelX, labelY] = getSmoothStepPath({ ...pathParams, borderRadius: 14 });
  } else if (curve === "straight") {
    [edgePath, labelX, labelY] = getStraightPath(pathParams);
  } else {
    [edgePath, labelX, labelY] = getBezierPath(pathParams);
  }

  return html`
    <${React.Fragment}>
      <${BaseEdge}
        id=${id}
        path=${edgePath}
        markerEnd=${markerEnd}
        markerStart=${markerStart}
        style=${{
          stroke: color,
          strokeWidth: selected ? 3.4 : 2.4,
          strokeDasharray: dashed ? "7 5" : undefined,
          filter: selected ? `drop-shadow(0 0 6px ${color})` : undefined,
        }}
      />
      ${label &&
      html`
        <${EdgeLabelRenderer}>
          <div
            className=${`strategy-edge-label nodrag nopan ${selected ? "is-selected" : ""}`}
            style=${{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              borderColor: color,
              color: "#f8fafc",
            }}
          >
            <span className="edge-dot" style=${{ backgroundColor: color }} />
            <span>${label}</span>
          </div>
        </${EdgeLabelRenderer}>
      `}
    </${React.Fragment}>
  `;
});
