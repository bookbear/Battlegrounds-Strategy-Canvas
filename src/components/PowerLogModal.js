import React, { useState, useEffect, useRef, useMemo } from "react";
import { html } from "../html.js";
import { CardImage } from "./CardImage.js";
import { KEYWORD_OPTIONS, TRIBE_LABELS } from "../constants.js";
import { resolveLogCard } from "../catalog.js";
import { parsePowerLogFile, parsePowerLogStream } from "../powerLogParser.js";

const KW_MAP = Object.fromEntries(KEYWORD_OPTIONS.map((k) => [k.id, k]));
const IS_LOCAL_SERVER =
  typeof window !== "undefined" &&
  (window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost");

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return "0 MB";
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatLife(hp, armor) {
  if (hp == null) return "?";
  if (hp <= 0) return "脱落";
  return armor && armor > 0 ? `${hp}+${armor}` : `${hp}`;
}

function MinionPreviewTile({ minion, index, lookups, onInspectCard }) {
  const res = resolveLogCard(minion.cardId, lookups, {
    category: "MINION",
    cardType: "MINION",
    name: minion.name,
    atk: minion.atk,
    hp: minion.health,
    golden: minion.golden,
  });
  const card = res.card || res.fallbackCard;
  const isGolden = Boolean(minion.golden || res.isGolden);
  const displayCardId = isGolden && card?.golden?.id ? card.golden.id : card?.id || minion.cardId;

  const dgs = (minion.darkGifts || [])
    .map((id) => lookups.cardById.get(id))
    .filter(Boolean);

  const kws = (minion.keywords || [])
    .map((k) => KW_MAP[k])
    .filter(Boolean);

  return html`
    <div
      className=${`pl-minion-tile ${isGolden ? "is-golden" : ""} ${dgs.length > 0 ? "has-dg" : ""}`}
      onClick=${() => card && onInspectCard(card, isGolden && Boolean(card.golden))}
      title="クリックでカード詳細を表示"
    >
      <div className="pl-tile-top">
        <span className="pl-pos-badge">#${index + 1}</span>
        ${card?.tier != null && html`<span className="pl-tier-badge">★${card.tier}</span>`}
        ${isGolden && html`<span className="pl-gold-badge">金</span>`}
      </div>
      <div className="pl-tile-art">
        <${CardImage}
          cardId=${displayCardId}
          alt=${card?.name || minion.cardId}
          className="pl-tile-img"
        />
      </div>
      <div className="pl-tile-name" title=${card?.name || minion.cardId}>
        ${card?.name || minion.name || minion.cardId}
      </div>
      <div className="pl-tile-stats">
        <span className="atk">⚔ ${minion.atk}</span>
        <span className="sep">/</span>
        <span className="hp">♥ ${minion.health}</span>
      </div>
      ${kws.length > 0 &&
      html`
        <div className="pl-tile-kws">
          ${kws.map(
            (kw) => html`
              <span
                key=${kw.id}
                className="pl-kw-pill"
                style=${{ borderColor: kw.color, color: kw.color }}
              >
                ${kw.label}
              </span>
            `
          )}
        </div>
      `}
      ${dgs.length > 0 &&
      html`
        <div className="pl-tile-dgs">
          ${dgs.map(
            (dg) => html`
              <div key=${dg.id} className="pl-dg-pill" title=${dg.text}>
                ✦ ${dg.name}
              </div>
            `
          )}
        </div>
      `}
    </div>
  `;
}

export function PowerLogModal({
  isOpen,
  onClose,
  lookups,
  powerLogSession,
  onSessionLoaded,
  onPlaceBoard,
  onInspectCard,
  pendingDroppedFile,
  onClearPendingDroppedFile,
}) {
  const fileInputRef = useRef(null);
  const [selectedGameIndex, setSelectedGameIndex] = useState(1);
  const [selectedTurn, setSelectedTurn] = useState(null);

  const [isParsing, setIsParsing] = useState(false);
  const [progress, setProgress] = useState({ pct: 0, done: 0, total: 0 });
  const [parseError, setParseError] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [localLogMeta, setLocalLogMeta] = useState(null);

  // Placement options
  const [withFrame, setWithFrame] = useState(true);
  const [withHeroAndTrinkets, setWithHeroAndTrinkets] = useState(true);
  const [withHand, setWithHand] = useState(true);
  const [asNewMap, setAsNewMap] = useState(false);
  const [keepOpen, setKeepOpen] = useState(false);

  // Probe optional local server endpoint (/api/latest-power-log?meta=1) only on localhost
  useEffect(() => {
    if (!isOpen || !IS_LOCAL_SERVER) return;
    let cancelled = false;
    fetch("./api/latest-power-log?meta=1")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data && typeof data.found === "boolean") {
          setLocalLogMeta(data);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const applyLoadedGames = (games, sourceLabel) => {
    if (!games || games.length === 0) {
      setParseError(
        "バトルグラウンドの試合データが見つかりませんでした。Hearthstoneのログ出力設定（Power.log）をご確認ください。"
      );
      return;
    }
    setParseError("");
    onSessionLoaded({ sourceLabel, games });
    const lastGame = games[games.length - 1];
    setSelectedGameIndex(lastGame.gameIndex);
    const lastTurn = lastGame.turns[lastGame.turns.length - 1];
    setSelectedTurn(lastTurn ? lastTurn.turn : 1);
  };

  const handleParseFile = async (file) => {
    if (!file) return;
    setIsParsing(true);
    setParseError("");
    setProgress({ pct: 0, done: 0, total: file.size || 0 });
    try {
      const games = await parsePowerLogFile(file, (pct, done, total) => {
        setProgress({ pct, done, total });
      });
      applyLoadedGames(games, `${file.name} (${formatBytes(file.size)})`);
    } catch (err) {
      setParseError(err.message || "Power.log の解析中にエラーが発生しました");
    } finally {
      setIsParsing(false);
    }
  };

  const handleLoadLatestLocalLog = async () => {
    setIsParsing(true);
    setParseError("");
    setProgress({ pct: 0, done: 0, total: localLogMeta?.size || 0 });
    try {
      const res = await fetch("./api/latest-power-log");
      if (!res.ok || !res.body) {
        throw new Error("ローカルの最新 Power.log を取得できませんでした");
      }
      const total = Number(res.headers.get("Content-Length") || localLogMeta?.size || 0);
      const games = await parsePowerLogStream(res.body, total, (pct, done, tot) => {
        setProgress({ pct, done, total: tot });
      });
      const label = localLogMeta?.label || "PC内最新 Power.log";
      applyLoadedGames(games, `${label} (${formatBytes(total)})`);
    } catch (err) {
      setParseError(err.message || "最新 Power.log の読み込みに失敗しました");
    } finally {
      setIsParsing(false);
    }
  };

  // Auto-parse if user dropped a .log file directly onto the main Canvas
  useEffect(() => {
    if (isOpen && pendingDroppedFile) {
      const f = pendingDroppedFile;
      onClearPendingDroppedFile();
      handleParseFile(f);
    }
  }, [isOpen, pendingDroppedFile]);

  const games = powerLogSession?.games || [];

  // Keep selectedGameIndex & selectedTurn valid whenever games change
  const activeGame = useMemo(() => {
    if (games.length === 0) return null;
    return games.find((g) => g.gameIndex === selectedGameIndex) || games[games.length - 1];
  }, [games, selectedGameIndex]);

  const activeTurnData = useMemo(() => {
    if (!activeGame || activeGame.turns.length === 0) return null;
    return (
      activeGame.turns.find((t) => t.turn === selectedTurn) ||
      activeGame.turns[activeGame.turns.length - 1]
    );
  }, [activeGame, selectedTurn]);

  if (!isOpen) return null;

  const selectGame = (g) => {
    setSelectedGameIndex(g.gameIndex);
    const lastT = g.turns[g.turns.length - 1];
    setSelectedTurn(lastT ? lastT.turn : 1);
  };

  const triggerPlace = (target) => {
    if (!activeGame || !activeTurnData) return;
    onPlaceBoard({
      game: activeGame,
      turnData: activeTurnData,
      target,
      options: {
        withFrame,
        withHeroAndTrinkets,
        withHand,
      },
      asNewMap,
      keepOpen,
    });
  };

  const resolveHeroName = (cardId, fallbackName = "") => {
    if (!cardId) return fallbackName || "不明";
    const r = resolveLogCard(cardId, lookups, { category: "HERO", name: fallbackName });
    return r.card?.name || r.fallbackCard?.name || fallbackName || cardId;
  };

  const renderTrinketBadges = (heroSnap) => {
    const items = [];
    for (const [idx, dbf] of [
      [1, heroSnap?.trinket1],
      [2, heroSnap?.trinket2],
    ]) {
      if (!dbf) continue;
      const tc = lookups.cardByDbfId.get(Number(dbf));
      if (!tc) continue;
      items.push(html`
        <button
          key=${`${idx}-${dbf}`}
          type="button"
          className="pl-trinket-chip"
          title=${tc.text}
          onClick=${() => onInspectCard(tc, false)}
        >
          🏺 ${tc.trinketSlot === "GREATER" ? "上級" : "下級"}: ${tc.name}
        </button>
      `);
    }
    return items;
  };

  const defaultWinLogPath =
    "C:\\Program Files (x86)\\Hearthstone\\Logs\\Hearthstone_YYYY_MM_DD_...\\Power.log";

  return html`
    <div className="modal-backdrop" onClick=${onClose}>
      <div className="pl-modal-panel" onClick=${(e) => e.stopPropagation()}>
        <div className="pl-modal-header">
          <div className="pl-header-title">
            <span className="pl-title-icon">⚔</span>
            <div>
              <h3>Power.log から試合・ターンの盤面を読み込む</h3>
              <div className="pl-header-sub">
                ${powerLogSession
                  ? `読込中: ${powerLogSession.sourceLabel}（全 ${games.length} 試合）`
                  : "Hearthstone の Power.log をブラウザ内で高速解析し、自分の盤面・敵の盤面をキャンバスへ配置します"}
              </div>
            </div>
          </div>

          <div className="pl-header-actions">
            ${localLogMeta?.found &&
            html`
              <button
                type="button"
                className="top-btn accent"
                disabled=${isParsing}
                onClick=${handleLoadLatestLocalLog}
                title=${`${localLogMeta.label} (${formatBytes(localLogMeta.size)})`}
              >
                ⚡ 最新 Power.log 自動読込
              </button>
            `}
            <button
              type="button"
              className="top-btn"
              disabled=${isParsing}
              onClick=${() => fileInputRef.current?.click()}
            >
              📂 ファイルを選択...
            </button>
            <input
              ref=${fileInputRef}
              type="file"
              accept=".log,.txt,text/plain"
              style=${{ display: "none" }}
              onChange=${(e) => {
                const f = e.target.files?.[0];
                if (f) handleParseFile(f);
                e.target.value = "";
              }}
            />
            <button type="button" className="modal-close-btn static" onClick=${onClose}>
              ×
            </button>
          </div>
        </div>

        ${isParsing &&
        html`
          <div className="pl-progress-box">
            <div className="pl-progress-label">
              <span>Power.log をストリーミング解析中... ${progress.pct}%</span>
              <span>
                ${formatBytes(progress.done)}
                ${progress.total ? ` / ${formatBytes(progress.total)}` : ""}
              </span>
            </div>
            <div className="pl-progress-track">
              <div className="pl-progress-fill" style=${{ width: `${progress.pct}%` }} />
            </div>
          </div>
        `}

        ${parseError && html`<div className="pl-error-banner">⚠ ${parseError}</div>`}

        ${games.length === 0 && !isParsing
          ? html`
              <div
                className=${`pl-dropzone ${dragActive ? "is-dragover" : ""}`}
                onDragOver=${(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave=${() => setDragActive(false)}
                onDrop=${(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) handleParseFile(f);
                }}
              >
                <div className="pl-drop-icon">📜</div>
                <h4>ここに <code>Power.log</code> をドラッグ＆ドロップ</h4>
                <p>
                  100MB超の複数試合ログでもブラウザ内で直接ストリーム解析します（外部送信なし）。
                </p>
                <div className="pl-drop-buttons">
                  ${localLogMeta?.found &&
                  html`
                    <button
                      type="button"
                      className="primary-cta-btn"
                      onClick=${handleLoadLatestLocalLog}
                    >
                      ⚡ PC内の最新 Power.log を自動読込 (${localLogMeta.label} / ${formatBytes(localLogMeta.size)})
                    </button>
                  `}
                  <button
                    type="button"
                    className=${localLogMeta?.found ? "top-btn" : "primary-cta-btn"}
                    onClick=${() => fileInputRef.current?.click()}
                  >
                    📂 Power.log ファイルを選択する
                  </button>
                </div>
                <div className="pl-path-hint">
                  標準ログ保存先（Windows）：
                  <code>${defaultWinLogPath}</code>
                </div>
              </div>
            `
          : activeGame &&
            activeTurnData &&
            html`
              <div className="pl-game-strip">
                ${games.map((g) => {
                  const isSel = g.gameIndex === activeGame.gameIndex;
                  const heroName = resolveHeroName(g.heroCardId, g.heroName);
                  const heroRes = resolveLogCard(g.heroCardId, lookups, { category: "HERO" });
                  const heroImgId = heroRes.card?.id || g.heroCardId;
                  const placeText = g.finalPlace
                    ? `${g.finalPlace}位${!g.gameCompleted && g.finalPlace !== 1 ? "(途中)" : ""}`
                    : "順位不明";
                  return html`
                    <button
                      key=${g.gameIndex}
                      type="button"
                      className=${`pl-game-pill ${isSel ? "active" : ""} ${g.finalPlace === 1 ? "is-first" : ""}`}
                      onClick=${() => selectGame(g)}
                    >
                      <${CardImage}
                        cardId=${heroImgId}
                        alt=${heroName}
                        isHero=${true}
                        className="pl-game-hero-icon"
                      />
                      <div className="pl-game-pill-body">
                        <div className="pl-game-pill-top">
                          <span className="pl-game-num">第 ${g.gameIndex} 試合</span>
                          <span className=${`pl-place-tag p-${g.finalPlace || "x"}`}>
                            ${g.finalPlace === 1 ? "🏆 " : ""}${placeText}
                          </span>
                        </div>
                        <div className="pl-game-hero-name">${heroName}</div>
                        <div className="pl-game-meta">
                          全${g.turns.length}T ・ 最大★${g.maxTier}
                        </div>
                      </div>
                    </button>
                  `;
                })}
              </div>

              <div className="pl-lobby-bar">
                <span className="pl-tribe-group ok">
                  <strong>出現種族:</strong>
                  ${activeGame.activeTribes.length > 0
                    ? activeGame.activeTribes.map((t) => TRIBE_LABELS[t] || t).join("・")
                    : "不明"}
                </span>
                ${activeGame.bannedTribes.length > 0 &&
                html`
                  <span className="pl-tribe-group ban">
                    <strong>BAN種族:</strong>
                    ${activeGame.bannedTribes.map((t) => TRIBE_LABELS[t] || t).join("・")}
                  </span>
                `}
              </div>

              <div className="pl-main-split">
                <div className="pl-turn-list">
                  <div className="pl-turn-list-hdr">ターン選択 (${activeGame.turns.length})</div>
                  <div className="pl-turn-scroll">
                    ${activeGame.turns.map((td) => {
                      const isSel = td.turn === activeTurnData.turn;
                      const c = td.combat;
                      const oppName = c?.oppHero
                        ? resolveHeroName(c.oppHero.cardId, c.oppHero.name)
                        : "戦闘なし";
                      const tierLbl =
                        td.tierStart !== td.tierEnd
                          ? `★${td.tierStart}→${td.tierEnd}`
                          : `★${td.tierEnd}`;
                      let resBadge = null;
                      if (c) {
                        if (c.result === "WIN") {
                          resBadge = html`<span className="pl-res win">勝 +${c.damage}</span>`;
                        } else if (c.result === "LOSS") {
                          resBadge = html`<span className="pl-res loss">敗 -${c.damage}</span>`;
                        } else {
                          resBadge = html`<span className="pl-res tie">引分</span>`;
                        }
                      }
                      return html`
                        <button
                          key=${td.turn}
                          type="button"
                          className=${`pl-turn-row ${isSel ? "active" : ""}`}
                          onClick=${() => setSelectedTurn(td.turn)}
                        >
                          <div className="pl-turn-row-top">
                            <span className="pl-turn-num">T${td.turn}</span>
                            <span className="pl-turn-tier">${tierLbl}</span>
                            ${resBadge}
                          </div>
                          <div className="pl-turn-row-sub">
                            <span className="pl-turn-opp" title=${oppName}>
                              vs ${oppName}${c?.oppIsGhost ? "(死体)" : ""}
                            </span>
                            <span className="pl-turn-cnt">
                              自${td.boardEnd.length}${c ? `/敵${c.oppBoard.length}` : ""}
                            </span>
                          </div>
                        </button>
                      `;
                    })}
                  </div>
                </div>

                <div className="pl-board-preview">
                  <div className="pl-preview-section opp">
                    <div className="pl-side-hdr">
                      <div className="pl-side-left">
                        <span className="pl-side-tag opp">⚔ 相手の盤面</span>
                        ${activeTurnData.combat
                          ? html`
                              <${CardImage}
                                cardId=${resolveLogCard(
                                  activeTurnData.combat.oppHero?.cardId,
                                  lookups,
                                  { category: "HERO" }
                                ).baseCardId}
                                alt="相手ヒーロー"
                                isHero=${true}
                                className="pl-mini-hero"
                              />
                              <strong>
                                ${resolveHeroName(
                                  activeTurnData.combat.oppHero?.cardId,
                                  activeTurnData.combat.oppHero?.name
                                )}
                                ${activeTurnData.combat.oppIsGhost ? "（死体）" : ""}
                              </strong>
                              ${activeTurnData.combat.oppHero?.tierEnd != null &&
                              html`<span className="pl-meta-chip">★${activeTurnData.combat.oppHero.tierEnd}</span>`}
                              ${activeTurnData.combat.oppHero?.hp != null &&
                              html`
                                <span className="pl-meta-chip">
                                  ♥ ${formatLife(
                                    activeTurnData.combat.oppHero.hp,
                                    activeTurnData.combat.oppHero.armor
                                  )}
                                </span>
                              `}
                              ${renderTrinketBadges(activeTurnData.combat.oppHero)}
                            `
                          : html`<span className="pl-muted">このターンの戦闘ログはありません</span>`}
                      </div>
                    </div>

                    ${activeTurnData.combat
                      ? activeTurnData.combat.oppBoard.length > 0
                        ? html`
                            <div className="pl-minion-row">
                              ${activeTurnData.combat.oppBoard.map(
                                (m, idx) => html`
                                  <${MinionPreviewTile}
                                    key=${`opp-${idx}-${m.cardId}`}
                                    minion=${m}
                                    index=${idx}
                                    lookups=${lookups}
                                    onInspectCard=${onInspectCard}
                                  />
                                `
                              )}
                            </div>
                          `
                        : html`<div className="pl-empty-board">相手盤面にミニオンなし（0体）</div>`
                      : html`<div className="pl-empty-board">戦闘開始前に試合が終了しました</div>`}
                  </div>

                  <div className="pl-preview-section my">
                    <div className="pl-side-hdr">
                      <div className="pl-side-left">
                        <span className="pl-side-tag my">🛡 自分の盤面</span>
                        <${CardImage}
                          cardId=${resolveLogCard(
                            activeTurnData.myHero?.cardId || activeGame.heroCardId,
                            lookups,
                            { category: "HERO" }
                          ).baseCardId}
                          alt="自ヒーロー"
                          isHero=${true}
                          className="pl-mini-hero"
                        />
                        <strong>
                          ${resolveHeroName(
                            activeTurnData.myHero?.cardId || activeGame.heroCardId,
                            activeTurnData.myHero?.name || activeGame.heroName
                          )}
                        </strong>
                        <span className="pl-meta-chip">
                          ★${activeTurnData.tierStart !== activeTurnData.tierEnd
                            ? `${activeTurnData.tierStart}→${activeTurnData.tierEnd}`
                            : activeTurnData.tierEnd}
                        </span>
                        ${activeTurnData.myHpEndRecruit &&
                        html`
                          <span className="pl-meta-chip">
                            ♥ ${formatLife(
                              activeTurnData.myHpEndRecruit[0],
                              activeTurnData.myHpEndRecruit[1]
                            )}
                          </span>
                        `}
                        ${renderTrinketBadges(activeTurnData.myHero)}
                      </div>
                    </div>

                    ${activeTurnData.boardEnd.length > 0
                      ? html`
                          <div className="pl-minion-row">
                            ${activeTurnData.boardEnd.map(
                              (m, idx) => html`
                                <${MinionPreviewTile}
                                  key=${`my-${idx}-${m.cardId}`}
                                  minion=${m}
                                  index=${idx}
                                  lookups=${lookups}
                                  onInspectCard=${onInspectCard}
                                />
                              `
                            )}
                          </div>
                        `
                      : html`<div className="pl-empty-board">自分盤面にミニオンなし（0体）</div>`}

                    ${activeTurnData.handEnd.length > 0 &&
                    html`
                      <div className="pl-hand-strip">
                        <span className="pl-hand-lbl">✋ 手札 (${activeTurnData.handEnd.length}枚):</span>
                        <div className="pl-hand-chips">
                          ${activeTurnData.handEnd.map((h, i) => {
                            const hr = resolveLogCard(h.cardId, lookups, {
                              cardType: h.cardType,
                              name: h.name,
                              golden: h.golden,
                            });
                            const hc = hr.card || hr.fallbackCard;
                            const isMinion = hc?.cardType === "MINION";
                            return html`
                              <button
                                key=${`hand-${i}-${h.cardId}`}
                                type="button"
                                className=${`pl-hand-chip ${h.golden || hr.isGolden ? "is-golden" : ""}`}
                                onClick=${() => hc && onInspectCard(hc, Boolean(h.golden && hc.golden))}
                              >
                                ${h.golden || hr.isGolden ? "★" : ""}${hc?.name || h.name || h.cardId}
                                ${isMinion ? ` (${h.atk}/${h.health})` : ""}
                              </button>
                            `;
                          })}
                        </div>
                      </div>
                    `}
                  </div>
                </div>
              </div>

              <div className="pl-footer-bar">
                <div className="pl-options-row">
                  <label className="check-pill">
                    <input
                      type="checkbox"
                      checked=${withFrame}
                      onChange=${(e) => setWithFrame(e.target.checked)}
                    />
                    <span>エリア枠で囲む</span>
                  </label>
                  <label className="check-pill">
                    <input
                      type="checkbox"
                      checked=${withHeroAndTrinkets}
                      onChange=${(e) => setWithHeroAndTrinkets(e.target.checked)}
                    />
                    <span>ヒーロー＆装飾品も配置</span>
                  </label>
                  <label className="check-pill">
                    <input
                      type="checkbox"
                      checked=${withHand}
                      onChange=${(e) => setWithHand(e.target.checked)}
                    />
                    <span>手札も配置</span>
                  </label>
                  <label className="check-pill">
                    <input
                      type="checkbox"
                      checked=${asNewMap}
                      onChange=${(e) => setAsNewMap(e.target.checked)}
                    />
                    <span>新規マップを作成して配置</span>
                  </label>
                  <label className="check-pill">
                    <input
                      type="checkbox"
                      checked=${keepOpen}
                      onChange=${(e) => setKeepOpen(e.target.checked)}
                    />
                    <span>配置後もウィンドウを閉じない</span>
                  </label>
                </div>

                <div className="pl-place-btns">
                  <button
                    type="button"
                    className="pl-btn my"
                    onClick=${() => triggerPlace("MY")}
                  >
                    🛡 自分の盤面を配置
                  </button>
                  <button
                    type="button"
                    className="pl-btn opp"
                    disabled=${!activeTurnData.combat}
                    onClick=${() => triggerPlace("OPP")}
                  >
                    ⚔ 敵の盤面を配置
                  </button>
                  <button
                    type="button"
                    className="pl-btn both"
                    disabled=${!activeTurnData.combat}
                    onClick=${() => triggerPlace("BOTH")}
                  >
                    ⚡ 自分 vs 敵を対峙配置
                  </button>
                </div>
              </div>
            `}
      </div>
    </div>
  `;
}
