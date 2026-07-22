import { Scores, Grade } from './textAnalyzer';
import {
  initFileStorage,
  isUsingFileSystem,
  fsLoadOriginals,
  fsLoadHistory,
  fsLoadLastOriginal,
  fsSaveOriginals,
  fsSaveHistory,
  fsSaveLastOriginal,
  getCurrentDirectoryName,
} from './fileStorageUtils';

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
  // 优先尝试从文件系统加载
  const fsActive = await initFileStorage();

  if (fsActive) {
    // 从文件系统加载数据到内存缓存
    const [originals, history, lastOriginal] = await Promise.all([
      fsLoadOriginals(),
      fsLoadHistory(),
      fsLoadLastOriginal(),
    ]);
    originalsCache = originals;
    historyCache = history;
    lastOriginalCache = lastOriginal;
    return;
  }

  // 回退到 IndexedDB
  const db = await getDB();
  await migrateFromLocalStorage(db);

  // 加载到内存缓存
  const [originals, history] = await Promise.all([
    storeGetAll<OriginalItem>(db, STORE_ORIGINALS),
    storeGetAll<SyncRecord>(db, STORE_HISTORY),
  ]);

  originalsCache = originals;
  historyCache = history;

  // 加载 last_original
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
}

// 获取当前存储模式信息（同步，用于 UI 渲染）
export function getStorageInfo(): { mode: 'file' | 'browser'; dirName?: string } {
  if (isUsingFileSystem()) {
    return { mode: 'file', dirName: getCurrentDirectoryName() };
  }
  return { mode: 'browser' };
}

// 获取存储目录名
export function getStorageDirName(): string {
  return getCurrentDirectoryName();
}

// 文件系统后端：刷新全量数据到目录文件
async function flushOriginalsToFS(): Promise<void> {
  if (isUsingFileSystem() && originalsCache) {
    await fsSaveOriginals(originalsCache);
  }
}

async function flushHistoryToFS(): Promise<void> {
  if (isUsingFileSystem() && historyCache) {
    await fsSaveHistory(historyCache);
  }
}

async function flushLastOriginalToFS(): Promise<void> {
  if (isUsingFileSystem() && lastOriginalCache !== null) {
    await fsSaveLastOriginal(lastOriginalCache);
  }
}

// 通用写后刷新：IndexedDB 写入 + 文件系统同步
async function persistWithFS<T>(
  dbOp: () => Promise<void>,
  fsOp: () => Promise<void>
): Promise<void> {
  // IndexedDB 总是写入作为备份
  dbOp().catch(() => {});
  // 文件系统写入（如果激活）
  fsOp().catch(() => {});
}

// 重建 IndexedDB 承诺（切换存储后端后需要）
function resetDB(): void {
  dbPromise = null;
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
  flushHistoryToFS();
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
  flushHistoryToFS();
}

export async function clearAllHistory(): Promise<void> {
  historyCache = [];
  getDB().then(db => storeClear(db, STORE_HISTORY)).catch(() => {});
  flushHistoryToFS();
}

export function saveLastOriginal(original: string): void {
  lastOriginalCache = original;
  getDB().then(db => 
    storePut(db, STORE_SETTINGS, { key: SETTINGS_KEY_LAST_ORIGINAL, value: original })
  ).catch(() => {});
  flushLastOriginalToFS();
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
  flushOriginalsToFS();
}

export function getOriginals(): OriginalItem[] {
  return originalsCache ?? [];
}

export function deleteOriginal(id: string): void {
  if (originalsCache) {
    originalsCache = originalsCache.filter(item => item.id !== id);
  }
  getDB().then(db => storeDelete(db, STORE_ORIGINALS, id)).catch(() => {});
  flushOriginalsToFS();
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
  flushOriginalsToFS();
}

export function loadFromLocal(): OriginalItem[] {
  return originalsCache ?? [];
}

export function clearLocal(): void {
  originalsCache = [];
  getDB().then(db => storeClear(db, STORE_ORIGINALS)).catch(() => {});
  flushOriginalsToFS();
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

  if (!originalsCache) {
    originalsCache = [];
  }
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

// ============ 存储后端切换 ============

import { switchToDirectory, switchToBrowser } from './fileStorageUtils';

export async function useFileStorage(): Promise<string> {
  const dirName = await switchToDirectory();
  // 把当前 IndexedDB 中的数据写入文件目录
  if (originalsCache) await fsSaveOriginals(originalsCache);
  if (historyCache) await fsSaveHistory(historyCache);
  if (lastOriginalCache !== null) await fsSaveLastOriginal(lastOriginalCache);
  return dirName;
}

export async function useBrowserStorage(): Promise<void> {
  await switchToBrowser();
}
