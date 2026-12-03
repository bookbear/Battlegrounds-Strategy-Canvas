import React, {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
} from "react";
import { createRoot } from "react-dom/client";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  ConnectionMode,
  useNodesState,
  useEdgesState,
  useReactFlow,
} from "@xyflow/react";

import { html } from "./html.js";
import {
  CARD_SIZE_PRESETS,
  CATEGORY_MAP,
  DEFAULT_CARD_SIZE,
  buildEdgeFromPreset,
  createSampleMaps,
} from "./constants.js";
import {
  loadInitialCatalog,
  fetchLatestCatalogOnline,
  buildCatalogLookups,
} from "./catalog.js";
import {
  loadSavedMaps,
  saveMaps,
  loadActiveMapId,
  saveActiveMapId,
  loadCardSize,
  saveCardSize,
} from "./storage.js";
import {
  downloadJson,
  readJsonFile,
  exportCanvasToPng,
} from "./exportUtils.js";
import {
  buildBoardCanvasElements,
  computeNextCanvasOrigin,
} from "./boardLayout.js";
import { CardNode, CatalogContext } from "./components/CardNode.js";
import { NoteNode, FrameNode, NodeEditContext } from "./components/NoteNode.js";
import { StrategyEdge } from "./components/StrategyEdge.js";
import { Sidebar } from "./components/Sidebar.js";
import { Inspector } from "./components/Inspector.js";
import { TopBar } from "./components/TopBar.js";
import { CardModal } from "./components/CardModal.js";
import { PowerLogModal } from "./components/PowerLogModal.js";
import { CanvasContextMenu } from "./components/CanvasContextMenu.js";

const NODE_TYPES = {
  cardNode: CardNode,
  noteNode: NoteNode,
  frameNode: FrameNode,
};

const EDGE_TYPES = {
  strategyEdge: StrategyEdge,
};

function makeId(prefix = "id") {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function stripSelection(list) {
  return (list || []).map(({ selected, dragging, ...rest }) => rest);
}

function Workspace({ catalog, onCatalogReplaced }) {
  const reactFlowWrapper = useRef(null);
  const staggerRef = useRef(0);
  const { screenToFlowPosition, fitView } = useReactFlow();

  const lookups = useMemo(() => buildCatalogLookups(catalog), [catalog]);
  const { cardById } = lookups;

  const darkGifts = useMemo(
    () => (catalog.cards || []).filter((c) => c.category === "DARK_GIFT" && c.inPool !== false),
    [catalog]
  );

  // Initialize maps once
  const initialData = useMemo(() => {
    const saved = loadSavedMaps();
    const mapsList = saved || createSampleMaps(cardById);
    const savedActiveId = loadActiveMapId();
    const found = mapsList.find((m) => m.id === savedActiveId) || mapsList[0];
    return { mapsList, initialMap: found };
  }, []);

  const [maps, setMaps] = useState(initialData.mapsList);
  const [activeMapId, setActiveMapId] = useState(initialData.initialMap.id);
  const [nodes, setNodes, onNodesChange] = useNodesState(
    initialData.initialMap.nodes || []
  );
  const [edges, setEdges, onEdgesChange] = useEdgesState(
    initialData.initialMap.edges || []
  );

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [defaultEdgePreset, setDefaultEdgePreset] = useState("synergy");
  const [cardSize, setCardSize] = useState(() => loadCardSize(DEFAULT_CARD_SIZE));
  const [modalState, setModalState] = useState(null);
  const [toast, setToast] = useState(null);
  const [isExportingPng, setIsExportingPng] = useState(false);
  const [isRefreshingCatalog, setIsRefreshingCatalog] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);

  const handleChangeCardSize = useCallback((nextSize) => {
    if (!CARD_SIZE_PRESETS[nextSize]) return;
    setCardSize(nextSize);
    saveCardSize(nextSize);
  }, []);

  // Context menu & inline editing state
  const [contextMenu, setContextMenu] = useState(null);
  const [editingNodeId, setEditingNodeId] = useState(null);

  // Power.log modal & in-memory parsed session
  const [powerLogModalOpen, setPowerLogModalOpen] = useState(false);
  const [powerLogSession, setPowerLogSession] = useState(null);
  const [pendingDroppedLogFile, setPendingDroppedLogFile] = useState(null);

  // Undo / Redo history per active map
  const [past, setPast] = useState([]);
  const [future, setFuture] = useState([]);
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  nodesRef.current = nodes;
  edgesRef.current = edges;

  const showToast = useCallback((msg, kind = "info") => {
    setToast({ msg, kind });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3400);
    return () => clearTimeout(timer);
  }, [toast]);

  const recordSnapshot = useCallback(() => {
    const snap = {
      nodes: structuredClone(stripSelection(nodesRef.current)),
      edges: structuredClone(stripSelection(edgesRef.current)),
    };
    setPast((prev) => [...prev.slice(-39), snap]);
    setFuture([]);
  }, []);

  // Auto-save active map into maps list + localStorage (debounced)
  useEffect(() => {
    const timer = setTimeout(() => {
      setMaps((prevMaps) => {
        const updated = prevMaps.map((m) =>
          m.id === activeMapId
            ? {
                ...m,
                updatedAt: Date.now(),
                nodes: stripSelection(nodes),
                edges: stripSelection(edges),
              }
            : m
        );
        saveMaps(updated);
        return updated;
      });
      saveActiveMapId(activeMapId);
    }, 220);
    return () => clearTimeout(timer);
  }, [nodes, edges, activeMapId]);

  const activeMap = useMemo(
    () => maps.find((m) => m.id === activeMapId) || maps[0],
    [maps, activeMapId]
  );

  const switchToMap = useCallback(
    (targetId, listOverride = null) => {
      const sourceList = listOverride || maps;
      const target = sourceList.find((m) => m.id === targetId);
      if (!target) return;
      setContextMenu(null);
      setEditingNodeId(null);
      // Flush current map state before switching
      const syncedList = sourceList.map((m) =>
        m.id === activeMapId
          ? {
              ...m,
              updatedAt: Date.now(),
              nodes: stripSelection(nodesRef.current),
              edges: stripSelection(edgesRef.current),
            }
          : m
      );
      setMaps(syncedList);
      saveMaps(syncedList);
      setActiveMapId(target.id);
      saveActiveMapId(target.id);
      setNodes(target.nodes || []);
      setEdges(target.edges || []);
      setPast([]);
      setFuture([]);
      setTimeout(() => fitView({ padding: 0.18, duration: 280 }), 40);
    },
    [maps, activeMapId, setNodes, setEdges, fitView]
  );

  const handleCreateBlankMap = useCallback(() => {
    setContextMenu(null);
    setEditingNodeId(null);
    const newMap = {
      id: makeId("map"),
      name: `新規戦略マップ ${maps.length + 1}`,
      updatedAt: Date.now(),
      nodes: [],
      edges: [],
    };
    const nextList = [
      ...maps.map((m) =>
        m.id === activeMapId
          ? {
              ...m,
              nodes: stripSelection(nodesRef.current),
              edges: stripSelection(edgesRef.current),
            }
          : m
      ),
      newMap,
    ];
    setMaps(nextList);
    saveMaps(nextList);
    setActiveMapId(newMap.id);
    saveActiveMapId(newMap.id);
    setNodes([]);
    setEdges([]);
    setPast([]);
    setFuture([]);
    showToast("新しい空のマップを作成しました");
  }, [maps, activeMapId, setNodes, setEdges, showToast]);

  const handleDuplicateCurrentMap = useCallback(() => {
    if (!activeMap) return;
    setContextMenu(null);
    setEditingNodeId(null);
    const copy = {
      id: makeId("map"),
      name: `${activeMap.name} (コピー)`,
      updatedAt: Date.now(),
      nodes: structuredClone(stripSelection(nodesRef.current)),
      edges: structuredClone(stripSelection(edgesRef.current)),
    };
    const nextList = [...maps, copy];
    setMaps(nextList);
    saveMaps(nextList);
    setActiveMapId(copy.id);
    saveActiveMapId(copy.id);
    setPast([]);
    setFuture([]);
    showToast("現在のマップを複製しました");
  }, [activeMap, maps, showToast]);

  const handleDeleteCurrentMap = useCallback(() => {
    if (maps.length <= 1 || !activeMap) return;
    if (!window.confirm(`「${activeMap.name}」を削除しますか？`)) return;
    setContextMenu(null);
    setEditingNodeId(null);
    const remaining = maps.filter((m) => m.id !== activeMapId);
    const nextActive = remaining[0];
    setMaps(remaining);
    saveMaps(remaining);
    setActiveMapId(nextActive.id);
    saveActiveMapId(nextActive.id);
    setNodes(nextActive.nodes || []);
    setEdges(nextActive.edges || []);
    setPast([]);
    setFuture([]);
    setTimeout(() => fitView({ padding: 0.18, duration: 250 }), 40);
    showToast("マップを削除しました");
  }, [maps, activeMap, activeMapId, setNodes, setEdges, fitView, showToast]);

  const handleRenameCurrentMap = useCallback(
    (newName) => {
      setMaps((prev) => {
        const next = prev.map((m) =>
          m.id === activeMapId ? { ...m, name: newName } : m
        );
        saveMaps(next);
        return next;
      });
    },
    [activeMapId]
  );

  const handleInsertSampleMap = useCallback(
    (sampleMap) => {
      setContextMenu(null);
      setEditingNodeId(null);
      const copy = {
        ...structuredClone(sampleMap),
        id: makeId("map"),
        updatedAt: Date.now(),
      };
      const nextList = [
        ...maps.map((m) =>
          m.id === activeMapId
            ? {
                ...m,
                nodes: stripSelection(nodesRef.current),
                edges: stripSelection(edgesRef.current),
              }
            : m
        ),
        copy,
      ];
      setMaps(nextList);
      saveMaps(nextList);
      setActiveMapId(copy.id);
      saveActiveMapId(copy.id);
      setNodes(copy.nodes || []);
      setEdges(copy.edges || []);
      setPast([]);
      setFuture([]);
      setTemplateModalOpen(false);
      setTimeout(() => fitView({ padding: 0.18, duration: 300 }), 50);
      showToast(`テンプレート「${copy.name}」を読み込みました`);
    },
    [maps, activeMapId, setNodes, setEdges, fitView, showToast]
  );

  // Place board(s) from Power.log onto current or new map
  const handlePlacePowerLogBoard = useCallback(
    ({ game, turnData, target, options, asNewMap, keepOpen }) => {
      if (asNewMap) {
        const { nodes: builtNodes, edges: builtEdges, suggestedMapName } =
          buildBoardCanvasElements({
            game,
            turnData,
            target,
            options,
            lookups,
            startPos: { x: 60, y: 60 },
            cardSize,
          });
        const newMap = {
          id: makeId("map"),
          name: suggestedMapName,
          updatedAt: Date.now(),
          nodes: builtNodes,
          edges: builtEdges,
        };
        const nextList = [
          ...maps.map((m) =>
            m.id === activeMapId
              ? {
                  ...m,
                  nodes: stripSelection(nodesRef.current),
                  edges: stripSelection(edgesRef.current),
                }
              : m
          ),
          newMap,
        ];
        setMaps(nextList);
        saveMaps(nextList);
        setActiveMapId(newMap.id);
        saveActiveMapId(newMap.id);
        setNodes(builtNodes);
        setEdges(builtEdges);
        setPast([]);
        setFuture([]);
        if (!keepOpen) setPowerLogModalOpen(false);
        setTimeout(() => fitView({ padding: 0.14, duration: 320 }), 60);
        showToast(`新規マップ「${suggestedMapName}」に盤面を配置しました`, "success");
        return;
      }

      const startPos = computeNextCanvasOrigin(nodesRef.current, cardSize);
      const { nodes: builtNodes, edges: builtEdges } = buildBoardCanvasElements({
        game,
        turnData,
        target,
        options,
        lookups,
        startPos,
        cardSize,
      });
      if (builtNodes.length === 0) return;

      recordSnapshot();
      const frameNodes = builtNodes.filter((n) => n.type === "frameNode");
      const contentNodes = builtNodes
        .filter((n) => n.type !== "frameNode")
        .map((n) => ({ ...n, selected: true }));

      setNodes((nds) => [
        ...frameNodes,
        ...nds.map((n) => ({ ...n, selected: false })),
        ...contentNodes,
      ]);
      if (builtEdges.length > 0) {
        setEdges((eds) => [
          ...eds.map((e) => ({ ...e, selected: false })),
          ...builtEdges,
        ]);
      }
      if (!keepOpen) setPowerLogModalOpen(false);
      setTimeout(() => fitView({ padding: 0.14, duration: 320 }), 60);
      showToast(
        `第${game.gameIndex}試合 T${turnData.turn} の盤面を配置しました（Ctrl+Zで戻せます）`,
        "success"
      );
    },
    [lookups, maps, activeMapId, cardSize, recordSnapshot, setNodes, setEdges, fitView, showToast]
  );

  // Undo / Redo handlers
  const handleUndo = useCallback(() => {
    if (past.length === 0) return;
    setEditingNodeId(null);
    const previous = past[past.length - 1];
    const currentSnap = {
      nodes: structuredClone(stripSelection(nodesRef.current)),
      edges: structuredClone(stripSelection(edgesRef.current)),
    };
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [currentSnap, ...f.slice(0, 39)]);
    setNodes(previous.nodes);
    setEdges(previous.edges);
  }, [past, setNodes, setEdges]);

  const handleRedo = useCallback(() => {
    if (future.length === 0) return;
    setEditingNodeId(null);
    const next = future[0];
    const currentSnap = {
      nodes: structuredClone(stripSelection(nodesRef.current)),
      edges: structuredClone(stripSelection(edgesRef.current)),
    };
    setFuture((f) => f.slice(1));
    setPast((p) => [...p.slice(-39), currentSnap]);
    setNodes(next.nodes);
    setEdges(next.edges);
  }, [future, setNodes, setEdges]);

  const getCenterPosition = useCallback(() => {
    const metrics = CARD_SIZE_PRESETS[cardSize] || CARD_SIZE_PRESETS[DEFAULT_CARD_SIZE];
    const rect = reactFlowWrapper.current?.getBoundingClientRect();
    const cx = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
    const cy = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
    const step = (staggerRef.current++ % 7) * 28 - 84;
    const pos = screenToFlowPosition({ x: cx + step, y: cy + step });
    return {
      x: Math.round(pos.x - metrics.width / 2),
      y: Math.round(pos.y - metrics.approxHeight / 2),
    };
  }, [screenToFlowPosition, cardSize]);

  const addCardNodeAt = useCallback(
    (cardId, position, extra = {}) => {
      if (!cardById.has(cardId)) return;
      recordSnapshot();
      const newNode = {
        id: makeId("node"),
        type: "cardNode",
        position,
        selected: true,
        data: {
          cardId,
          golden: Boolean(extra.golden),
          role: extra.role || "",
          customAtk: "",
          customHp: "",
          keywords: [],
          darkGiftIds: [],
          showEffect: false,
          note: "",
        },
      };
      setNodes((nds) => [
        ...nds.map((n) => ({ ...n, selected: false })),
        newNode,
      ]);
      setEdges((eds) => eds.map((e) => ({ ...e, selected: false })));
    },
    [cardById, recordSnapshot, setNodes, setEdges]
  );

  const handleAddCardCentered = useCallback(
    (cardId, extra = {}) => {
      addCardNodeAt(cardId, getCenterPosition(), extra);
    },
    [addCardNodeAt, getCenterPosition]
  );

  const addTextAt = useCallback(
    (position, { autoEdit = true } = {}) => {
      recordSnapshot();
      const id = makeId("text");
      const newNode = {
        id,
        type: "noteNode",
        position: {
          x: Math.round(position.x),
          y: Math.round(position.y - 18),
        },
        selected: true,
        data: {
          variant: "text",
          title: "",
          text: "テキストを入力",
          theme: "slate",
          fontSize: "md",
        },
      };
      setNodes((nds) => [...nds.map((n) => ({ ...n, selected: false })), newNode]);
      setEdges((eds) => eds.map((e) => ({ ...e, selected: false })));
      if (autoEdit) {
        setTimeout(() => setEditingNodeId(id), 0);
      }
    },
    [recordSnapshot, setNodes, setEdges]
  );

  const addNoteAt = useCallback(
    (position, { autoEdit = false } = {}) => {
      recordSnapshot();
      const id = makeId("note");
      const newNode = {
        id,
        type: "noteNode",
        position: {
          x: Math.round(position.x),
          y: Math.round(position.y),
        },
        selected: true,
        data: {
          variant: "note",
          title: "戦略メモ",
          text: "参入条件やターン進行メモを記入...",
          theme: "gold",
        },
      };
      setNodes((nds) => [...nds.map((n) => ({ ...n, selected: false })), newNode]);
      setEdges((eds) => eds.map((e) => ({ ...e, selected: false })));
      if (autoEdit) {
        setTimeout(() => setEditingNodeId(id), 0);
      }
    },
    [recordSnapshot, setNodes, setEdges]
  );

  const addFrameAt = useCallback(
    (position, { autoEdit = false } = {}) => {
      recordSnapshot();
      const id = makeId("frame");
      const newNode = {
        id,
        type: "frameNode",
        position: {
          x: Math.round(position.x),
          y: Math.round(position.y),
        },
        zIndex: -1,
        style: { width: 520, height: 520 },
        selected: true,
        data: {
          title: "フェーズ / グループ枠",
          subtitle: "カードを重ねて整理できます（角をドラッグでサイズ変更）",
          theme: "blue",
        },
      };
      setNodes((nds) => [
        newNode,
        ...nds.map((n) => ({ ...n, selected: false })),
      ]);
      setEdges((eds) => eds.map((e) => ({ ...e, selected: false })));
      if (autoEdit) {
        setTimeout(() => setEditingNodeId(id), 0);
      }
    },
    [recordSnapshot, setNodes, setEdges]
  );

  const handleAddNote = useCallback(() => {
    addNoteAt(getCenterPosition());
  }, [addNoteAt, getCenterPosition]);

  const handleAddFrame = useCallback(() => {
    const pos = getCenterPosition();
    addFrameAt({ x: pos.x - 100, y: pos.y - 60 });
  }, [addFrameAt, getCenterPosition]);

  // JSON Export & Import
  const handleExportJson = useCallback(() => {
    const payload = {
      format: "bg-strategy-canvas-v1",
      exportedAt: new Date().toISOString(),
      map: {
        id: activeMap?.id || makeId("map"),
        name: activeMap?.name || "戦略マップ",
        nodes: stripSelection(nodesRef.current),
        edges: stripSelection(edgesRef.current),
      },
    };
    const safeName = (activeMap?.name || "bg-strategy")
      .replace(/[\\/:*?"<>|]/g, "_")
      .trim();
    downloadJson(payload, `${safeName}.json`);
    showToast("JSONファイルを書き出しました", "success");
  }, [activeMap, showToast]);

  const handleImportJsonFile = useCallback(
    async (file) => {
      try {
        const parsed = await readJsonFile(file);
        let importedMaps = [];
        if (parsed?.map && Array.isArray(parsed.map.nodes)) {
          importedMaps = [parsed.map];
        } else if (Array.isArray(parsed?.maps)) {
          importedMaps = parsed.maps;
        } else if (Array.isArray(parsed?.nodes)) {
          importedMaps = [
            {
              name: file.name.replace(/\.json$/i, ""),
              nodes: parsed.nodes,
              edges: parsed.edges || [],
            },
          ];
        } else {
          throw new Error("対応していないJSONフォーマットです");
        }

        const sanitized = importedMaps.map((m) => ({
          id: makeId("map"),
          name: m.name || "インポートしたマップ",
          updatedAt: Date.now(),
          nodes: m.nodes || [],
          edges: m.edges || [],
        }));

        const nextList = [
          ...maps.map((m) =>
            m.id === activeMapId
              ? {
                  ...m,
                  nodes: stripSelection(nodesRef.current),
                  edges: stripSelection(edgesRef.current),
                }
              : m
          ),
          ...sanitized,
        ];
        const firstNew = sanitized[0];
        setMaps(nextList);
        saveMaps(nextList);
        setActiveMapId(firstNew.id);
        saveActiveMapId(firstNew.id);
        setNodes(firstNew.nodes);
        setEdges(firstNew.edges);
        setPast([]);
        setFuture([]);
        setTimeout(() => fitView({ padding: 0.18, duration: 280 }), 50);
        showToast(`「${firstNew.name}」を読み込みました`, "success");
      } catch (err) {
        showToast(err.message || "JSONの読み込みに失敗しました", "error");
      }
    },
    [maps, activeMapId, setNodes, setEdges, fitView, showToast]
  );

  // Drag & Drop from Sidebar OR external Power.log / .json file onto React Flow canvas
  const handleDragOver = useCallback((event) => {
    event.preventDefault();
    event.dataTransfer.dropEffect =
      event.dataTransfer.types?.includes("Files") ? "copy" : "move";
  }, []);

  const handleDrop = useCallback(
    (event) => {
      event.preventDefault();
      const droppedFile = event.dataTransfer.files?.[0];
      if (droppedFile) {
        const lower = droppedFile.name.toLowerCase();
        if (lower.endsWith(".json")) {
          handleImportJsonFile(droppedFile);
        } else {
          setPendingDroppedLogFile(droppedFile);
          setPowerLogModalOpen(true);
        }
        return;
      }

      const cardId = event.dataTransfer.getData("application/bg-card-id");
      if (!cardId) return;
      const metrics = CARD_SIZE_PRESETS[cardSize] || CARD_SIZE_PRESETS[DEFAULT_CARD_SIZE];
      const flowPos = screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });
      addCardNodeAt(cardId, {
        x: Math.round(flowPos.x - metrics.width / 2),
        y: Math.round(flowPos.y - metrics.approxHeight / 2),
      });
    },
    [screenToFlowPosition, addCardNodeAt, handleImportJsonFile, cardSize]
  );

  // Connecting two nodes
  const handleConnect = useCallback(
    (params) => {
      if (!params.source || !params.target) return;
      if (params.source === params.target && params.sourceHandle === params.targetHandle) {
        return;
      }
      recordSnapshot();
      const srcNode = nodesRef.current.find((n) => n.id === params.source);
      const srcCard = srcNode?.data?.cardId ? cardById.get(srcNode.data.cardId) : null;
      // Smart auto-preset: if connecting from a Dark Gift or Spell/Trinket, use "grant" if default is synergy
      const effectivePreset =
        defaultEdgePreset === "synergy" && srcCard?.category === "DARK_GIFT"
          ? "grant"
          : defaultEdgePreset;

      const newEdge = {
        id: makeId("edge"),
        source: params.source,
        target: params.target,
        sourceHandle: params.sourceHandle,
        targetHandle: params.targetHandle,
        selected: true,
        ...buildEdgeFromPreset(effectivePreset),
      };
      setNodes((nds) => nds.map((n) => ({ ...n, selected: false })));
      setEdges((eds) => [
        ...eds.map((e) => ({ ...e, selected: false })),
        newEdge,
      ]);
    },
    [defaultEdgePreset, cardById, recordSnapshot, setNodes, setEdges]
  );

  const handleNodeDragStart = useCallback(() => {
    setContextMenu(null);
    recordSnapshot();
  }, [recordSnapshot]);

  const handleUpdateNodeData = useCallback(
    (nodeId, patch) => {
      setNodes((nds) =>
        nds.map((n) =>
          n.id === nodeId ? { ...n, data: { ...n.data, ...patch } } : n
        )
      );
    },
    [setNodes]
  );

  const handleUpdateEdge = useCallback(
    (edgeId, patch) => {
      setEdges((eds) =>
        eds.map((e) => (e.id === edgeId ? { ...e, ...patch } : e))
      );
    },
    [setEdges]
  );

  const handleReverseEdge = useCallback(
    (edgeId) => {
      recordSnapshot();
      setEdges((eds) =>
        eds.map((e) =>
          e.id === edgeId
            ? {
                ...e,
                source: e.target,
                target: e.source,
                sourceHandle: e.targetHandle,
                targetHandle: e.sourceHandle,
              }
            : e
        )
      );
    },
    [recordSnapshot, setEdges]
  );

  const handleDeleteSelected = useCallback(() => {
    const selNodeIds = new Set(
      nodesRef.current.filter((n) => n.selected).map((n) => n.id)
    );
    const selEdgeIds = new Set(
      edgesRef.current.filter((e) => e.selected).map((e) => e.id)
    );
    if (selNodeIds.size === 0 && selEdgeIds.size === 0) return;
    recordSnapshot();
    setNodes((nds) => nds.filter((n) => !selNodeIds.has(n.id)));
    setEdges((eds) =>
      eds.filter(
        (e) =>
          !selEdgeIds.has(e.id) &&
          !selNodeIds.has(e.source) &&
          !selNodeIds.has(e.target)
      )
    );
  }, [recordSnapshot, setNodes, setEdges]);

  const handleDeleteNodeById = useCallback(
    (nodeId) => {
      if (!nodeId) return;
      recordSnapshot();
      setEditingNodeId((cur) => (cur === nodeId ? null : cur));
      setNodes((nds) => nds.filter((n) => n.id !== nodeId));
      setEdges((eds) =>
        eds.filter((e) => e.source !== nodeId && e.target !== nodeId)
      );
    },
    [recordSnapshot, setNodes, setEdges]
  );

  const handleDeleteEdgeById = useCallback(
    (edgeId) => {
      if (!edgeId) return;
      recordSnapshot();
      setEdges((eds) => eds.filter((e) => e.id !== edgeId));
    },
    [recordSnapshot, setEdges]
  );

  const handleToggleGoldenNode = useCallback(
    (node) => {
      if (!node) return;
      recordSnapshot();
      handleUpdateNodeData(node.id, { golden: !node.data?.golden });
    },
    [recordSnapshot, handleUpdateNodeData]
  );

  const handleDuplicateNode = useCallback(
    (targetNode) => {
      const sourceNodes = targetNode
        ? [targetNode]
        : nodesRef.current.filter((n) => n.selected);
      if (sourceNodes.length === 0) return;
      recordSnapshot();
      const clones = sourceNodes.map((n) => ({
        ...structuredClone(n),
        id: makeId(
          n.type === "frameNode" ? "frame" : n.type === "noteNode" ? "note" : "node"
        ),
        position: { x: n.position.x + 42, y: n.position.y + 42 },
        selected: true,
      }));
      const frameClones = clones.filter((n) => n.type === "frameNode");
      const otherClones = clones.filter((n) => n.type !== "frameNode");
      setNodes((nds) => [
        ...frameClones,
        ...nds.map((n) => ({ ...n, selected: false })),
        ...otherClones,
      ]);
    },
    [recordSnapshot, setNodes]
  );

  // Canvas right-click context menu handlers
  const getMenuPosition = useCallback(
    (event) => {
      const rect = reactFlowWrapper.current?.getBoundingClientRect();
      const x = rect ? event.clientX - rect.left : event.clientX;
      const y = rect ? event.clientY - rect.top : event.clientY;
      const flowPos = screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });
      return { x, y, flowPos };
    },
    [screenToFlowPosition]
  );

  const handlePaneContextMenu = useCallback(
    (event) => {
      event.preventDefault();
      setEditingNodeId(null);
      const { x, y, flowPos } = getMenuPosition(event);
      setContextMenu({ kind: "pane", x, y, flowPos });
    },
    [getMenuPosition]
  );

  const handleNodeContextMenu = useCallback(
    (event, node) => {
      event.preventDefault();
      setEditingNodeId(null);
      const { x, y, flowPos } = getMenuPosition(event);
      setNodes((nds) => nds.map((n) => ({ ...n, selected: n.id === node.id })));
      setEdges((eds) => eds.map((e) => ({ ...e, selected: false })));
      setContextMenu({ kind: "node", x, y, flowPos, node });
    },
    [getMenuPosition, setNodes, setEdges]
  );

  const handleEdgeContextMenu = useCallback(
    (event, edge) => {
      event.preventDefault();
      setEditingNodeId(null);
      const { x, y, flowPos } = getMenuPosition(event);
      setNodes((nds) => nds.map((n) => ({ ...n, selected: false })));
      setEdges((eds) => eds.map((e) => ({ ...e, selected: e.id === edge.id })));
      setContextMenu({ kind: "edge", x, y, flowPos, edge });
    },
    [getMenuPosition, setNodes, setEdges]
  );

  const handleSpawnLinkedDarkGift = useCallback(
    (minionNode, dgCardId) => {
      if (!minionNode || !cardById.has(dgCardId)) return;
      recordSnapshot();
      const metrics = CARD_SIZE_PRESETS[cardSize] || CARD_SIZE_PRESETS[DEFAULT_CARD_SIZE];
      const dgNodeId = makeId("node");
      const dgNode = {
        id: dgNodeId,
        type: "cardNode",
        position: {
          x: minionNode.position.x - (metrics.width + 64),
          y: minionNode.position.y,
        },
        selected: false,
        data: {
          cardId: dgCardId,
          golden: false,
          role: "バフ源",
          customAtk: "",
          customHp: "",
          keywords: [],
          darkGiftIds: [],
          showEffect: true,
          note: "",
        },
      };
      const newEdge = {
        id: makeId("edge"),
        source: dgNodeId,
        target: minionNode.id,
        sourceHandle: "right",
        targetHandle: "left",
        ...buildEdgeFromPreset("grant", { label: "悪夢の恵み付与" }),
      };
      setNodes((nds) => [...nds, dgNode]);
      setEdges((eds) => [...eds, newEdge]);
      showToast("悪夢の恵みノードを配置して接続しました");
    },
    [cardById, cardSize, recordSnapshot, setNodes, setEdges, showToast]
  );

  const handleClearCanvas = useCallback(() => {
    if (nodesRef.current.length === 0 && edgesRef.current.length === 0) return;
    if (!window.confirm("現在のマップ内の全ノード・接続線を消去しますか？（Ctrl+Zで戻せます）")) {
      return;
    }
    setContextMenu(null);
    setEditingNodeId(null);
    recordSnapshot();
    setNodes([]);
    setEdges([]);
  }, [recordSnapshot, setNodes, setEdges]);

  // Global keyboard shortcuts (Undo / Redo / Duplicate)
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
      } else if (mod && e.key.toLowerCase() === "d") {
        e.preventDefault();
        handleDuplicateNode(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleUndo, handleRedo, handleDuplicateNode]);

  // PNG Export
  const handleExportPng = useCallback(async () => {
    try {
      setContextMenu(null);
      setEditingNodeId(null);
      setIsExportingPng(true);
      await exportCanvasToPng(nodesRef.current, activeMap?.name || "bg-strategy");
      showToast("PNG画像を出力しました！", "success");
    } catch (err) {
      showToast(err.message || "PNG出力に失敗しました", "error");
    } finally {
      setIsExportingPng(false);
    }
  }, [activeMap, showToast]);

  // Live HearthstoneJSON Catalog Refresh
  const handleRefreshCatalog = useCallback(async () => {
    try {
      setIsRefreshingCatalog(true);
      const updated = await fetchLatestCatalogOnline((msg) => showToast(msg));
      onCatalogReplaced(updated);
      showToast(
        `最新カードDBへ更新しました（全 ${updated.cards.length} 枚）`,
        "success"
      );
    } catch (err) {
      showToast(err.message || "カードDB更新に失敗しました", "error");
    } finally {
      setIsRefreshingCatalog(false);
    }
  }, [onCatalogReplaced, showToast]);

  const selectedNode = useMemo(() => {
    const sel = nodes.filter((n) => n.selected);
    return sel.length === 1 ? sel[0] : null;
  }, [nodes]);

  const selectedEdge = useMemo(() => {
    if (selectedNode) return null;
    const sel = edges.filter((e) => e.selected);
    return sel.length === 1 ? sel[0] : null;
  }, [edges, selectedNode]);

  const handleInspectCard = useCallback((card, initialGolden = false) => {
    setModalState({ card, initialGolden });
  }, []);

  const catalogCtxValue = useMemo(
    () => ({ cardById, onInspectCard: handleInspectCard, cardSize }),
    [cardById, handleInspectCard, cardSize]
  );

  const nodeEditCtxValue = useMemo(
    () => ({
      editingNodeId,
      setEditingNodeId,
      onUpdateNodeData: handleUpdateNodeData,
    }),
    [editingNodeId, handleUpdateNodeData]
  );

  const sampleTemplates = useMemo(() => createSampleMaps(cardById), [cardById]);

  return html`
    <${CatalogContext.Provider} value=${catalogCtxValue}>
      <${NodeEditContext.Provider} value=${nodeEditCtxValue}>
        <div className="app-shell">
          <${TopBar}
            maps=${maps}
            activeMap=${activeMap}
            onSelectMap=${(id) => switchToMap(id)}
            onCreateBlankMap=${handleCreateBlankMap}
            onDuplicateCurrentMap=${handleDuplicateCurrentMap}
            onDeleteCurrentMap=${handleDeleteCurrentMap}
            onRenameCurrentMap=${handleRenameCurrentMap}
            onLoadTemplate=${() => setTemplateModalOpen(true)}
            onOpenPowerLogModal=${() => setPowerLogModalOpen(true)}
            hasLoadedPowerLog=${Boolean(powerLogSession?.games?.length)}
            canUndo=${past.length > 0}
            canRedo=${future.length > 0}
            onUndo=${handleUndo}
            onRedo=${handleRedo}
            onFitView=${() => fitView({ padding: 0.18, duration: 280 })}
            onClearCanvas=${handleClearCanvas}
            onExportJson=${handleExportJson}
            onImportJsonFile=${handleImportJsonFile}
            onExportPng=${handleExportPng}
            isExportingPng=${isExportingPng}
            onRefreshCatalog=${handleRefreshCatalog}
            isRefreshingCatalog=${isRefreshingCatalog}
            defaultEdgePreset=${defaultEdgePreset}
            onChangeDefaultEdgePreset=${setDefaultEdgePreset}
            cardSize=${cardSize}
            onChangeCardSize=${handleChangeCardSize}
          />

          <div className="workspace-body">
            <${Sidebar}
              cards=${catalog.cards || []}
              onAddCard=${handleAddCardCentered}
              onAddNote=${handleAddNote}
              onAddFrame=${handleAddFrame}
              onInspectCard=${handleInspectCard}
              collapsed=${sidebarCollapsed}
              onToggleCollapse=${() => setSidebarCollapsed((v) => !v)}
            />

            <main
              className="canvas-stage"
              ref=${reactFlowWrapper}
              onDragOver=${handleDragOver}
              onDrop=${handleDrop}
            >
              <${ReactFlow}
                nodes=${nodes}
                edges=${edges}
                onNodesChange=${onNodesChange}
                onEdgesChange=${onEdgesChange}
                onConnect=${handleConnect}
                onNodeDragStart=${handleNodeDragStart}
                onPaneContextMenu=${handlePaneContextMenu}
                onNodeContextMenu=${handleNodeContextMenu}
                onEdgeContextMenu=${handleEdgeContextMenu}
                onPaneClick=${() => {
                  setContextMenu(null);
                  setEditingNodeId(null);
                }}
                onNodeClick=${() => setContextMenu(null)}
                onEdgeClick=${() => setContextMenu(null)}
                onMoveStart=${() => setContextMenu(null)}
                nodeTypes=${NODE_TYPES}
                edgeTypes=${EDGE_TYPES}
                connectionMode=${ConnectionMode.Loose}
                deleteKeyCode=${["Backspace", "Delete"]}
                fitView
                fitViewOptions=${{ padding: 0.18 }}
                minZoom=${0.12}
                maxZoom=${2.5}
                proOptions=${{ hideAttribution: true }}
              >
                <${Background} color="#262c3d" gap=${24} size=${1.5} />
                <${Controls} showInteractive=${false} />
                <${MiniMap}
                  pannable
                  zoomable
                  nodeColor=${(n) => {
                    if (n.type === "frameNode") return "#1e3a5f";
                    if (n.type === "noteNode") {
                      return n.data?.variant === "text" ? "#e2e8f0" : "#eab308";
                    }
                    const c = cardById.get(n.data?.cardId) || n.data?.fallbackCard;
                    return CATEGORY_MAP[c?.category]?.accent || "#94a3b8";
                  }}
                  maskColor="rgba(10, 13, 20, 0.72)"
                />
              </${ReactFlow}>

              <${CanvasContextMenu}
                menu=${contextMenu}
                containerRef=${reactFlowWrapper}
                cardById=${cardById}
                canUndo=${past.length > 0}
                canRedo=${future.length > 0}
                onClose=${() => setContextMenu(null)}
                onAddTextAt=${(pos) => addTextAt(pos, { autoEdit: true })}
                onAddNoteAt=${(pos) => addNoteAt(pos, { autoEdit: false })}
                onAddFrameAt=${(pos) => addFrameAt(pos, { autoEdit: false })}
                onStartEditNode=${(nodeId) => setEditingNodeId(nodeId)}
                onDuplicateNode=${handleDuplicateNode}
                onDeleteNode=${handleDeleteNodeById}
                onInspectCard=${handleInspectCard}
                onToggleGolden=${handleToggleGoldenNode}
                onReverseEdge=${handleReverseEdge}
                onDeleteEdge=${handleDeleteEdgeById}
                onOpenPowerLogModal=${() => setPowerLogModalOpen(true)}
                onFitView=${() => fitView({ padding: 0.18, duration: 280 })}
                onUndo=${handleUndo}
                onRedo=${handleRedo}
              />

              ${nodes.length === 0 &&
              html`
                <div className="empty-canvas-overlay">
                  <div className="empty-canvas-card">
                    <div className="empty-icon">✦</div>
                    <h3>左の一覧からカードを配置、または Power.log から盤面を展開</h3>
                    <p>
                      ミニオン・酒場の呪文・悪夢の恵み・装飾品・ヒーローを自由に並べ、<br />
                      右クリックでテキストやエリア枠を追加したり、ノード端からドラッグして線で繋げられます。
                    </p>
                    <div className="empty-actions">
                      <button
                        type="button"
                        className="primary-cta-btn"
                        onClick=${() => setPowerLogModalOpen(true)}
                      >
                        ⚔ Power.log から試合・ターンの盤面を読み込む
                      </button>
                    </div>
                  </div>
                </div>
              `}

              ${toast &&
              html`
                <div className=${`toast-banner ${toast.kind}`}>
                  ${toast.msg}
                </div>
              `}
            </main>

            <${Inspector}
              selectedNode=${selectedNode}
              selectedEdge=${selectedEdge}
              cardById=${cardById}
              darkGifts=${darkGifts}
              onUpdateNodeData=${handleUpdateNodeData}
              onUpdateEdge=${handleUpdateEdge}
              onReverseEdge=${handleReverseEdge}
              onDeleteSelected=${handleDeleteSelected}
              onDuplicateNode=${handleDuplicateNode}
              onSpawnLinkedDarkGift=${handleSpawnLinkedDarkGift}
              onInspectCard=${handleInspectCard}
              defaultEdgePreset=${defaultEdgePreset}
              onChangeDefaultEdgePreset=${setDefaultEdgePreset}
            />
          </div>

          ${templateModalOpen &&
          html`
            <div className="modal-backdrop" onClick=${() => setTemplateModalOpen(false)}>
              <div className="template-dialog" onClick=${(e) => e.stopPropagation()}>
                <div className="template-dialog-hdr">
                  <h3>サンプル戦略テンプレートを追加</h3>
                  <button
                    type="button"
                    className="modal-close-btn static"
                    onClick=${() => setTemplateModalOpen(false)}
                  >
                    ×
                  </button>
                </div>
                <p className="template-dialog-desc">
                  選択したテンプレートが新しいマップとして追加されます（作成後に自由に編集できます）。
                </p>
                <div className="template-list">
                  ${sampleTemplates.map(
                    (tpl) => html`
                      <button
                        key=${tpl.id}
                        type="button"
                        className="template-item-btn"
                        onClick=${() => handleInsertSampleMap(tpl)}
                      >
                        <div className="tpl-name">${tpl.name}</div>
                        <div className="tpl-meta">
                          ノード ${tpl.nodes.length} 個 / 接続線 ${tpl.edges.length} 本
                        </div>
                      </button>
                    `
                  )}
                </div>
              </div>
            </div>
          `}

          <${PowerLogModal}
            isOpen=${powerLogModalOpen}
            onClose=${() => setPowerLogModalOpen(false)}
            lookups=${lookups}
            powerLogSession=${powerLogSession}
            onSessionLoaded=${setPowerLogSession}
            onPlaceBoard=${handlePlacePowerLogBoard}
            onInspectCard=${handleInspectCard}
            pendingDroppedFile=${pendingDroppedLogFile}
            onClearPendingDroppedFile=${() => setPendingDroppedLogFile(null)}
          />

          <${CardModal}
            modalState=${modalState}
            onClose=${() => setModalState(null)}
            onAddCard=${handleAddCardCentered}
          />
        </div>
      </${NodeEditContext.Provider}>
    </${CatalogContext.Provider}>
  `;
}

function RootApp() {
  const [catalog, setCatalog] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    loadInitialCatalog()
      .then((cat) => setCatalog(cat))
      .catch((err) => setError(err.message || "カードカタログの読み込みに失敗しました"));
  }, []);

  if (error) {
    return html`
      <div className="boot-splash error">
        <div className="boot-title">読み込みエラー：${error}</div>
        <div className="boot-sub">
          ローカル環境では <code>python serve.py</code>（または静的Webサーバー）経由で開いてください。
        </div>
      </div>
    `;
  }

  if (!catalog) {
    return html`
      <div className="boot-splash">
        <div className="boot-spinner"></div>
        <div className="boot-title">バトルグラウンド カードカタログを読み込み中...</div>
      </div>
    `;
  }

  return html`
    <${ReactFlowProvider}>
      <${Workspace} catalog=${catalog} onCatalogReplaced=${setCatalog} />
    </${ReactFlowProvider}>
  `;
}

const root = createRoot(document.getElementById("root"));
root.render(html`<${RootApp} />`);
