const MAPS_STORAGE_KEY = "bg_strategy_canvas_maps_v1";
const ACTIVE_MAP_KEY = "bg_strategy_canvas_active_id_v1";
const CARD_SIZE_KEY = "bg_strategy_canvas_card_size_v1";
const IDB_NAME = "bg_strategy_canvas_db";
const IDB_STORE = "catalog_cache";

export function loadCardSize(fallback = "md") {
  try {
    const val = localStorage.getItem(CARD_SIZE_KEY);
    if (val === "sm" || val === "md" || val === "lg") return val;
    return fallback;
  } catch {
    return fallback;
  }
}

export function saveCardSize(size) {
  try {
    localStorage.setItem(CARD_SIZE_KEY, size);
  } catch {
    // ignore quota/private mode errors
  }
}

export function loadSavedMaps() {
  try {
    const raw = localStorage.getItem(MAPS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    return parsed;
  } catch (err) {
    console.warn("Failed to read maps from localStorage:", err);
    return null;
  }
}

export function saveMaps(maps) {
  try {
    localStorage.setItem(MAPS_STORAGE_KEY, JSON.stringify(maps));
  } catch (err) {
    console.error("Failed to save maps to localStorage:", err);
  }
}

export function loadActiveMapId() {
  try {
    return localStorage.getItem(ACTIVE_MAP_KEY) || "";
  } catch {
    return "";
  }
}

export function saveActiveMapId(id) {
  try {
    localStorage.setItem(ACTIVE_MAP_KEY, id);
  } catch {
    // ignore quota/private mode errors
  }
}

function openCatalogDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadCachedCatalog() {
  try {
    const db = await openCatalogDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get("latest");
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function saveCachedCatalog(catalog) {
  try {
    const db = await openCatalogDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(catalog, "latest");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn("Failed to cache catalog in IndexedDB:", err);
  }
}

export async function clearCachedCatalog() {
  try {
    const db = await openCatalogDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete("latest");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}
