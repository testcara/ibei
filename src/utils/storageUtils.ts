import { Scores, Grade } from './textAnalyzer';

export interface SyncRecord {
  id: string;
  original: string;
  recitation: string;
  scores: Scores;
  grade: Grade;
  timestamp: number;
  attemptIndex?: number;
}

export interface OriginalItem {
  id: string;
  title: string;
  content: string;
  category?: string;
  createdAt: number;
  updatedAt?: number;
  attemptCount?: number;
  lastScore?: number;
}

// IndexedDB 配置
const DB_NAME = 'ibei_db';
const DB_VERSION = 1;
const STORE_ORIGINALS = 'originals';
const STORE_HISTORY = 'history';
const STORE_SETTINGS = 'settings';
const SETTINGS_KEY_LAST_ORIGINAL = 'last_original';

// 内存缓存
let originalsCache: OriginalItem[] | null = null;
let historyCache: SyncRecord[] | null = null;
let lastOriginalCache: string | null = null;

// ============ IndexedDB 底层 ============

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    
    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_ORIGINALS)) {
        db.createObjectStore(STORE_ORIGINALS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_HISTORY)) {
        db.createObjectStore(STORE_HISTORY, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS, { keyPath: 'key' });
      }
    };
    
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function getStore(db: IDBDatabase, name: string, mode: IDBTransactionMode): IDBObjectStore {
  return db.transaction(name, mode).objectStore(name);
}

function storeGetAll<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const request = getStore(db, storeName, 'readonly').getAll();
    request.onsuccess = () => resolve(request.result as T[]);
    request.onerror = () => reject(request.error);
  });
}

function storePut<T>(db: IDBDatabase, storeName: string, item: T): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = getStore(db, storeName, 'readwrite').put(item);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

function storeDelete(db: IDBDatabase, storeName: string, id: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = getStore(db, storeName, 'readwrite').delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

function storeClear(db: IDBDatabase, storeName: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = getStore(db, storeName, 'readwrite').clear();
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

// ============ 旧 localStorage 数据迁移 ============

const HISTORY_KEY = 'recitation_history';
const LAST_ORIGINAL_KEY = 'last_original';
const ORIGINALS_KEY = 'original_list';

async function migrateFromLocalStorage(db: IDBDatabase): Promise<void> {
  // 迁移原文库
  const originalsRaw = localStorage.getItem(ORIGINALS_KEY);
  if (originalsRaw) {
    try {
      const items: OriginalItem[] = JSON.parse(originalsRaw);
      for (const item of items) {
        await storePut(db, STORE_ORIGINALS, item);
      }
    } catch { /* ignore parse errors */ }
    localStorage.removeItem(ORIGINALS_KEY);
  }

  // 迁移历史记录
  const historyRaw = localStorage.getItem(HISTORY_KEY);
  if (historyRaw) {
    try {
      const items: SyncRecord[] = JSON.parse(historyRaw);
      for (const item of items) {
        await storePut(db, STORE_HISTORY, item);
      }
    } catch { /* ignore parse errors */ }
    localStorage.removeItem(HISTORY_KEY);
  }

  // 迁移最后原文
  const lastOrig = localStorage.getItem(LAST_ORIGINAL_KEY);
  if (lastOrig) {
    await storePut(db, STORE_SETTINGS, { key: SETTINGS_KEY_LAST_ORIGINAL, value: lastOrig });
    localStorage.removeItem(LAST_ORIGINAL_KEY);
  }

  // 也迁移 Zustand persist 的数据
  const zustandRaw = localStorage.getItem('recitation-store');
  if (zustandRaw) {
    try {
      const parsed = JSON.parse(zustandRaw);
      if (parsed?.state?.originals && Array.isArray(parsed.state.originals)) {
        for (const item of parsed.state.originals as OriginalItem[]) {
          await storePut(db, STORE_ORIGINALS, item);
        }
      }
    } catch { /* ignore parse errors */ }
    localStorage.removeItem('recitation-store');
  }
}

// ============ 初始化 ============

let dbPromise: Promise<IDBDatabase> | null = null;

function getDB(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = openDB();
  }
  return dbPromise;
}

export async function initStorage(): Promise<void> {
  try {
    const db = await getDB();
    await migrateFromLocalStorage(db);

    const [originals, history] = await Promise.all([
      storeGetAll<OriginalItem>(db, STORE_ORIGINALS),
      storeGetAll<SyncRecord>(db, STORE_HISTORY),
    ]);

    originalsCache = originals;
    historyCache = history;

    try {
      const result = await new Promise<{ key: string; value: string } | undefined>((resolve, reject) => {
        const request = getStore(db, STORE_SETTINGS, 'readonly').get(SETTINGS_KEY_LAST_ORIGINAL);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      lastOriginalCache = result?.value ?? '';
    } catch {
      lastOriginalCache = '';
    }
  } catch (error) {
    console.error('[Storage] 初始化失败，使用空数据', error);
    originalsCache ??= [];
    historyCache ??= [];
    lastOriginalCache ??= '';
  }
}

// ============ 持久化与备份 ============

export interface BackupData {
  version: number;
  exportedAt: string;
  originals: OriginalItem[];
  history: SyncRecord[];
  lastOriginal?: string;
}

/** 向浏览器申请持久化存储，降低站点数据被自动清理的概率 */
export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false;
  try {
    if (await navigator.storage.persisted?.()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

/** 从 IndexedDB 读取完整数据，生成备份对象 */
export async function createBackup(): Promise<BackupData> {
  const db = await getDB();
  const [originals, history] = await Promise.all([
    storeGetAll<OriginalItem>(db, STORE_ORIGINALS),
    storeGetAll<SyncRecord>(db, STORE_HISTORY),
  ]);

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    originals,
    history,
    lastOriginal: getLastOriginal(),
  };
}

/** 解析并校验备份文本 */
export function parseBackup(text: string): BackupData {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('备份文件不是有效的 JSON');
  }

  if (!data || typeof data !== 'object') {
    throw new Error('备份文件格式不正确');
  }

  const raw = data as Partial<BackupData>;
  if (!Array.isArray(raw.originals) || !Array.isArray(raw.history)) {
    throw new Error('备份文件缺少原文库或历史记录');
  }

  const originals = raw.originals.filter(
    (item): item is OriginalItem =>
      !!item && typeof item.id === 'string' && typeof item.content === 'string'
  );
  const history = raw.history.filter(
    (item): item is SyncRecord =>
      !!item && typeof item.id === 'string' && typeof item.original === 'string' && !!item.scores
  );

  return {
    version: typeof raw.version === 'number' ? raw.version : 1,
    exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : '',
    originals,
    history,
    lastOriginal: typeof raw.lastOriginal === 'string' ? raw.lastOriginal : undefined,
  };
}

/** 用给定列表完整替换历史记录（保留 id） */
export async function replaceAllHistory(items: SyncRecord[]): Promise<void> {
  historyCache = items;
  const db = await getDB();
  await storeClear(db, STORE_HISTORY);
  await Promise.all(items.map((item) => storePut(db, STORE_HISTORY, item)));
}

/** 恢复备份。merge 按 id 合并，replace 完整覆盖 */
export async function restoreBackup(
  data: BackupData,
  mode: 'merge' | 'replace' = 'merge'
): Promise<{ originals: number; history: number }> {
  if (mode === 'replace') {
    saveToLocal(data.originals);
    await replaceAllHistory(data.history);
    if (data.lastOriginal !== undefined) saveLastOriginal(data.lastOriginal);
    return { originals: data.originals.length, history: data.history.length };
  }

  const existingOriginals = getOriginals();
  const byId = new Map(existingOriginals.map((item) => [item.id, item]));
  for (const item of data.originals) {
    const current = byId.get(item.id);
    if (!current || (item.updatedAt ?? 0) > (current.updatedAt ?? 0)) {
      byId.set(item.id, item);
    }
  }
  const mergedOriginals = Array.from(byId.values());
  saveToLocal(mergedOriginals);

  const existingHistory = getHistory();
  const historyById = new Map(existingHistory.map((item) => [item.id, item]));
  for (const item of data.history) {
    historyById.set(item.id, item);
  }
  const mergedHistory = Array.from(historyById.values())
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, 20);
  await replaceAllHistory(mergedHistory);

  if (data.lastOriginal && !getLastOriginal()) {
    saveLastOriginal(data.lastOriginal);
  }

  return { originals: mergedOriginals.length, history: mergedHistory.length };
}

export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

// ============ 历史记录 ============

export function saveHistory(record: Omit<SyncRecord, 'id'>): void {
  const newRecord: SyncRecord = {
    ...record,
    id: generateId(),
  };
  
  if (!historyCache) {
    historyCache = [];
  }
  historyCache.unshift(newRecord);
  if (historyCache.length > 20) {
    historyCache.splice(20);
  }

  // 双写：IndexedDB + 文件系统
  getDB().then(db => storePut(db, STORE_HISTORY, newRecord)).catch(() => {});
}

export function getHistory(): SyncRecord[] {
  return historyCache ?? [];
}

export async function loadHistory(): Promise<SyncRecord[]> {
  if (!historyCache) {
    await initStorage();
  }
  return historyCache ?? [];
}

export async function deleteHistory(id: string): Promise<void> {
  if (historyCache) {
    historyCache = historyCache.filter(r => r.id !== id);
  }
  getDB().then(db => storeDelete(db, STORE_HISTORY, id)).catch(() => {});
}

export async function clearAllHistory(): Promise<void> {
  historyCache = [];
  getDB().then(db => storeClear(db, STORE_HISTORY)).catch(() => {});
}

export function saveLastOriginal(original: string): void {
  lastOriginalCache = original;
  getDB().then(db => 
    storePut(db, STORE_SETTINGS, { key: SETTINGS_KEY_LAST_ORIGINAL, value: original })
  ).catch(() => {});
}

export function getLastOriginal(): string {
  return lastOriginalCache ?? '';
}

// ============ 原文库 ============

export function saveOriginal(item: OriginalItem): void {
  if (!originalsCache) {
    originalsCache = [];
  }
  const index = originalsCache.findIndex(i => i.id === item.id);
  if (index >= 0) {
    originalsCache[index] = { ...item, updatedAt: Date.now() };
  } else {
    originalsCache.unshift(item);
  }
  getDB().then(db => storePut(db, STORE_ORIGINALS, item)).catch(() => {});
}

export function getOriginals(): OriginalItem[] {
  return originalsCache ?? [];
}

export function deleteOriginal(id: string): void {
  if (originalsCache) {
    originalsCache = originalsCache.filter(item => item.id !== id);
  }
  getDB().then(db => storeDelete(db, STORE_ORIGINALS, id)).catch(() => {});
}

export function getOriginalById(id: string): OriginalItem | undefined {
  return (originalsCache ?? []).find(item => item.id === id);
}

export function saveToLocal(items: OriginalItem[]): void {
  originalsCache = items;
  getDB().then(async db => {
    await storeClear(db, STORE_ORIGINALS);
    await Promise.all(items.map(item => storePut(db, STORE_ORIGINALS, item)));
  }).catch(() => {});
}

export function loadFromLocal(): OriginalItem[] {
  return originalsCache ?? [];
}

export function clearLocal(): void {
  originalsCache = [];
  getDB().then(db => storeClear(db, STORE_ORIGINALS)).catch(() => {});
}

export function getCategories(): string[] {
  const list = originalsCache ?? [];
  const categories = new Set<string>();
  list.forEach(item => {
    if (item.category) categories.add(item.category);
  });
  return Array.from(categories).sort();
}

// ============ 用户自定义分类管理 ============

const USER_CATEGORIES_KEY = 'user_categories';

export function getUserCategories(): string[] {
  try {
    const raw = localStorage.getItem(USER_CATEGORIES_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as string[];
  } catch {
    return [];
  }
}

export function saveUserCategories(categories: string[]): void {
  localStorage.setItem(USER_CATEGORIES_KEY, JSON.stringify(categories));
}

export function addUserCategory(name: string): string[] {
  const existing = getUserCategories();
  if (existing.includes(name)) return existing;
  existing.push(name);
  saveUserCategories(existing);
  return existing;
}

export function removeUserCategory(name: string): string[] {
  const existing = getUserCategories().filter(c => c !== name);
  saveUserCategories(existing);
  return existing;
}

/**
 * 获取全部分类（默认 + 用户自定义 + 原文已使用的）
 */
export function getAllCategories(): string[] {
  const defaults = ['诗词', '散文'];
  const userCats = getUserCategories();
  const usedCats = getCategories();
  const all = new Set([...defaults, ...userCats, ...usedCats]);
  return Array.from(all).sort();
}

/**
 * 更新某条原文的分类
 */
export function updateItemCategory(itemId: string, newCategory: string): void {
  const list = originalsCache ?? [];
  const item = list.find(i => i.id === itemId);
  if (item) {
    item.category = newCategory;
    item.updatedAt = Date.now();
    saveOriginal(item);
  }
}

// 根据内容查找或创建原文库记录，返回更新后的完整列表
export function upsertOriginalByContent(content: string, score: number): OriginalItem[] {
  const trimmed = content.trim();
  if (!trimmed) return getOriginals();

  // 存储尚未初始化时不要从空列表开始写，避免覆盖已有数据
  if (!originalsCache) return getOriginals();
  const list = originalsCache;
  const existing = list.find(i => i.content.trim() === trimmed);

  if (existing) {
    existing.attemptCount = (existing.attemptCount || 0) + 1;
    existing.lastScore = score;
    existing.updatedAt = Date.now();
    saveOriginal(existing);
    return list;
  } else {
    const title = trimmed.length > 10 ? trimmed.slice(0, 10) + '...' : trimmed;
    const newItem: OriginalItem = {
      id: generateId(),
      title,
      content: trimmed,
      category: '未分类',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      attemptCount: 1,
      lastScore: score,
    };
    saveOriginal(newItem);
    return [newItem, ...list];
  }
}
