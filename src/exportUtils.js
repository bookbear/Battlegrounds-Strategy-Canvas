import { getNodesBounds, getViewportForBounds } from "@xyflow/react";
import { toPng } from "html-to-image";

const IS_LOCAL_SERVER =
  typeof window !== "undefined" &&
  (window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost");

export function downloadJson(data, filename) {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function readJsonFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        resolve(JSON.parse(String(reader.result)));
      } catch (err) {
        reject(new Error("JSON形式として解析できませんでした"));
      }
    };
    reader.onerror = () => reject(new Error("ファイルの読み込みに失敗しました"));
    reader.readAsText(file, "utf-8");
  });
}

const dataUrlCache = new Map();

async function fetchAsDataUrl(url) {
  if (!url || url.startsWith("data:")) return url;
  if (dataUrlCache.has(url)) return dataUrlCache.get(url);

  const candidates = [];
  if (IS_LOCAL_SERVER) {
    candidates.push(`./api/img-proxy?url=${encodeURIComponent(url)}`);
  }
  candidates.push(`https://wsrv.nl/?url=${encodeURIComponent(url)}`);

  for (const proxyUrl of candidates) {
    try {
      const resp = await fetch(proxyUrl, { mode: "cors" });
      if (!resp.ok) continue;
      const contentType = resp.headers.get("content-type") || "";
      if (!contentType.startsWith("image/")) continue;
      const blob = await resp.blob();
      const dataUrl = await new Promise((resolve, reject) => {
        const fr = new FileReader();
        fr.onloadend = () => resolve(String(fr.result));
        fr.onerror = reject;
        fr.readAsDataURL(blob);
      });
      dataUrlCache.set(url, dataUrl);
      return dataUrl;
    } catch {
      // try next candidate
    }
  }
  return null;
}

const FALLBACK_PLACEHOLDER_SVG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
      <rect width="256" height="256" rx="18" fill="#1e2433" stroke="#475569" stroke-width="4"/>
      <text x="128" y="136" text-anchor="middle" fill="#94a3b8" font-family="sans-serif" font-size="22" font-weight="bold">BG CARD</text>
    </svg>`
  );

export async function exportCanvasToPng(nodes, mapName = "strategy-map") {
  if (!nodes || nodes.length === 0) {
    throw new Error("出力するノードがキャンバス上にありません");
  }

  const viewportEl = document.querySelector(".react-flow__viewport");
  if (!viewportEl) {
    throw new Error("キャンバス要素が見つかりません");
  }

  // Temporarily swap external card <img> src to CORS-clean data URLs so html-to-image renders all card art crisply
  const imgElements = Array.from(viewportEl.querySelectorAll("img"));
  const originalSrcs = [];

  await Promise.all(
    imgElements.map(async (img) => {
      const current = img.currentSrc || img.src;
      if (!current || current.startsWith("data:")) return;
      originalSrcs.push({ img, src: img.src });
      const inlined = await fetchAsDataUrl(current);
      if (inlined) {
        img.src = inlined;
      } else {
        img.src = FALLBACK_PLACEHOLDER_SVG;
      }
    })
  );

  try {
    const bounds = getNodesBounds(nodes);
    const padding = 80;
    const width = Math.max(960, Math.ceil(bounds.width + padding * 2));
    const height = Math.max(640, Math.ceil(bounds.height + padding * 2));
    const viewport = getViewportForBounds(bounds, width, height, 0.25, 1.5, 0.08);

    const pngDataUrl = await toPng(viewportEl, {
      backgroundColor: "#0f121a",
      width,
      height,
      pixelRatio: 2,
      imagePlaceholder: FALLBACK_PLACEHOLDER_SVG,
      style: {
        width: `${width}px`,
        height: `${height}px`,
        transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
      },
    });

    const safeName = (mapName || "bg-strategy")
      .replace(/[\\/:*?"<>|]/g, "_")
      .trim();
    const a = document.createElement("a");
    a.href = pngDataUrl;
    a.download = `${safeName}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    for (const { img, src } of originalSrcs) {
      img.src = src;
    }
  }
}
