import React, { useState, useEffect, useMemo } from "react";
import { html } from "../html.js";

export function buildImageCandidates(cardId, { isHero = false, hiRes = false, artOnly = false } = {}) {
  if (!cardId) return [];
  const res = hiRes ? "512x" : "256x";
  const baseId = cardId.endsWith("_G") ? cardId.slice(0, -2) : cardId;

  if (artOnly) {
    return [
      `https://art.hearthstonejson.com/v1/256x/${baseId}.jpg`,
      `https://art.hearthstonejson.com/v1/256x/${cardId}.jpg`,
      `https://art.hearthstonejson.com/v1/bgs/latest/jaJP/256x/${cardId}.png`,
    ];
  }

  if (isHero) {
    return [
      `https://art.hearthstonejson.com/v1/render/latest/jaJP/${res}/${cardId}.png`,
      `https://art.hearthstonejson.com/v1/bgs/latest/jaJP/${res}/${cardId}.png`,
      `https://art.hearthstonejson.com/v1/render/latest/enUS/${res}/${cardId}.png`,
      `https://art.hearthstonejson.com/v1/256x/${baseId}.jpg`,
    ];
  }

  return [
    `https://art.hearthstonejson.com/v1/bgs/latest/jaJP/${res}/${cardId}.png`,
    `https://art.hearthstonejson.com/v1/render/latest/jaJP/${res}/${cardId}.png`,
    ...(cardId.endsWith("_G")
      ? [`https://art.hearthstonejson.com/v1/bgs/latest/jaJP/${res}/${baseId}.png`]
      : []),
    `https://art.hearthstonejson.com/v1/bgs/latest/enUS/${res}/${cardId}.png`,
    `https://art.hearthstonejson.com/v1/256x/${baseId}.jpg`,
  ];
}

export function CardImage({
  cardId,
  alt = "",
  className = "",
  isHero = false,
  hiRes = false,
  artOnly = false,
  draggable = false,
}) {
  const candidates = useMemo(
    () => buildImageCandidates(cardId, { isHero, hiRes, artOnly }),
    [cardId, isHero, hiRes, artOnly]
  );
  const [idx, setIdx] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setIdx(0);
    setFailed(false);
  }, [candidates]);

  if (!cardId || failed || candidates.length === 0) {
    return html`
      <div className=${`card-img-fallback ${className}`}>
        <span>${alt || cardId || "?"}</span>
      </div>
    `;
  }

  const handleError = () => {
    if (idx + 1 < candidates.length) {
      setIdx(idx + 1);
    } else {
      setFailed(true);
    }
  };

  return html`
    <img
      src=${candidates[idx]}
      alt=${alt || cardId}
      className=${className}
      loading="lazy"
      draggable=${draggable}
      onError=${handleError}
    />
  `;
}
