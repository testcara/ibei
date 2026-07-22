/**
 * File System Access API 封装
 * 让用户选择本地目录作为存储后端
 * 不支持时自动降级到 IndexedDB
 */
import { OriginalItem, SyncRecord } from './storageUtils';

const FILE_ORIGINALS = 'ibei_originals.json';
const FILE_HISTORY = 'ibei_history.json';
const FILE_SETTINGS = 'ibei_settings.json';
const FILE_LAST_ORIGINAL = 'ibei_last_original.json';

// 检查 File System Access API 是否可用
export function isFileSystemAccessSupported(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

// 获取已授权的目录句柄
async function getStoredHandle(): Promise<FileSystemDirectoryHandle | null> {
  try {
    // 目录句柄可以存到 IndexedDB 中持久化
    const DB = 'ibei_handle_db';
    return new Promise((resolve) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = (e) => {
        const db = (e.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains('handles')) {
          db.createObjectStore('handles');
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('handles', 'readonly');
        const get = tx.objectStore('handles').get('dir_handle');
        get.onsuccess = () => resolve(get.result ?? null);
        get.onerror = () => resolve(null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function storeHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  return new Promise((resolve) => {
    const req = indexedDB.open('ibei_handle_db', 1);
    req.onsuccess = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('handles')) {
        db.close();
        const req2 = indexedDB.open('ibei_handle_db', 2);
        req2.onupgradeneeded = (e) => {
          const d = (e.target as IDBOpenDBRequest).result;
          if (!d.objectStoreNames.contains('handles')) {
            d.createObjectStore('handles');
          }
        };
        req2.onsuccess = () => {
          const db2 = req2.result;
          const tx = db2.transaction('handles', 'readwrite');
          tx.objectStore('handles').put(handle, 'dir_handle');
          tx.oncomplete = () => { db2.close(); resolve(); };
        };
        return;
      }
      const tx = db.transaction('handles', 'readwrite');
      tx.objectStore('handles').put(handle, 'dir_handle');
      tx.oncomplete = () => { db.close(); resolve(); };
    };
  });
}

/** 移除已存储的目录句柄 */
async function removeStoredHandle(): Promise<void> {
  return new Promise((resolve) => {
    const req = indexedDB.open('ibei_handle_db', 1);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction('handles', 'readwrite');
      tx.objectStore('handles').delete('dir_handle');
      tx.oncomplete = () => { db.close(); resolve(); };
    };
    req.onerror = () => resolve();
  });
}

/** 请求权限并获取目录句柄 */
async function requestPermission(handle: FileSystemDirectoryHandle): Promise<boolean> {
  const opts: { mode: 'read' | 'readwrite' } = { mode: 'readwrite' };
  const result = await handle.queryPermission(opts);
  if (result === 'granted') return true;
  if (result === 'prompt') {
    const newResult = await handle.requestPermission(opts);
    return newResult === 'granted';
  }
  return false;
}

/** 弹出目录选择器 */
export async function pickDirectory(): Promise<{ handle: FileSystemDirectoryHandle; dirName: string }> {
  const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
  await storeHandle(handle);
  return { handle, dirName: handle.name };
}

/** 恢复之前选择的目录（需要重新授权） */
export async function restoreDirectory(): Promise<{ handle: FileSystemDirectoryHandle; dirName: string } | null> {
  const handle = await getStoredHandle();
  if (!handle) return null;
  const granted = await requestPermission(handle);
  if (!granted) return null;
  return { handle, dirName: handle.name };
}

/** 从目录读取 JSON 文件 */
async function readFile<T>(handle: FileSystemDirectoryHandle, fileName: string): Promise<T | null> {
  try {
    const fileHandle = await handle.getFileHandle(fileName);
    const file = await fileHandle.getFile();
    const text = await file.text();
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

/** 向目录写入 JSON 文件 */
async function writeFile<T>(handle: FileSystemDirectoryHandle, fileName: string, data: T): Promise<void> {
  const fileHandle = await handle.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(JSON.stringify(data, null, 2));
  await writable.close();
}

/** 加载目录中的原文库 */
async function loadOriginalsFromDir(handle: FileSystemDirectoryHandle): Promise<OriginalItem[]> {
  const result = await readFile<OriginalItem[]>(handle, FILE_ORIGINALS);
  return result ?? [];
}

/** 加载目录中的历史记录 */
async function loadHistoryFromDir(handle: FileSystemDirectoryHandle): Promise<SyncRecord[]> {
  const result = await readFile<SyncRecord[]>(handle, FILE_HISTORY);
  return result ?? [];
}

/** 加载目录中的 last_original */
async function loadLastOriginalFromDir(handle: FileSystemDirectoryHandle): Promise<string> {
  const result = await readFile<string>(handle, FILE_LAST_ORIGINAL);
  return result ?? '';
}

/** 保存原文库到目录 */
async function saveOriginalsToDir(handle: FileSystemDirectoryHandle, items: OriginalItem[]): Promise<void> {
  await writeFile(handle, FILE_ORIGINALS, items);
}

/** 保存历史记录到目录 */
async function saveHistoryToDir(handle: FileSystemDirectoryHandle, items: SyncRecord[]): Promise<void> {
  await writeFile(handle, FILE_HISTORY, items);
}

/** 保存 last_original 到目录 */
async function saveLastOriginalToDir(handle: FileSystemDirectoryHandle, text: string): Promise<void> {
  await writeFile(handle, FILE_LAST_ORIGINAL, text);
}

/** 放弃目录存储，恢复 IndexedDB */
export async function clearDirectoryStorage(): Promise<void> {
  await removeStoredHandle();
}

// ============ 为 storageUtils 提供的统一接口 ============

let activeDirHandle: FileSystemDirectoryHandle | null = null;
let useFileSystem = false;
let currentDirName = '';

export function isUsingFileSystem(): boolean {
  return useFileSystem;
}

/** 同步获取当前目录名（用于 UI） */
export function getCurrentDirectoryName(): string {
  return currentDirName;
}

export async function initFileStorage(): Promise<boolean> {
  if (!isFileSystemAccessSupported()) return false;
  const result = await restoreDirectory();
  if (result) {
    activeDirHandle = result.handle;
    currentDirName = result.dirName;
    useFileSystem = true;
    return true;
  }
  return false;
}

export async function switchToDirectory(): Promise<string> {
  const { handle, dirName } = await pickDirectory();
  activeDirHandle = handle;
  currentDirName = dirName;
  useFileSystem = true;
  return dirName;
}

export async function switchToBrowser(): Promise<void> {
  await clearDirectoryStorage();
  activeDirHandle = null;
  currentDirName = '';
  useFileSystem = false;
}

export function getDirHandle(): FileSystemDirectoryHandle | null {
  return activeDirHandle;
}

// 读取
export async function fsLoadOriginals(): Promise<OriginalItem[]> {
  return activeDirHandle ? loadOriginalsFromDir(activeDirHandle) : [];
}

export async function fsLoadHistory(): Promise<SyncRecord[]> {
  return activeDirHandle ? loadHistoryFromDir(activeDirHandle) : [];
}

export async function fsLoadLastOriginal(): Promise<string> {
  return activeDirHandle ? loadLastOriginalFromDir(activeDirHandle) : '';
}

// 写入
export async function fsSaveOriginals(items: OriginalItem[]): Promise<void> {
  if (activeDirHandle) await saveOriginalsToDir(activeDirHandle, items);
}

export async function fsSaveHistory(items: SyncRecord[]): Promise<void> {
  if (activeDirHandle) await saveHistoryToDir(activeDirHandle, items);
}

export async function fsSaveLastOriginal(text: string): Promise<void> {
  if (activeDirHandle) await saveLastOriginalToDir(activeDirHandle, text);
}
