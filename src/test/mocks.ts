/**
 * 共享测试 Mock 工具
 * 集中管理 zustand store、storageUtils 等模块的 mock
 */
import { vi } from 'vitest';
import type { OriginalItem, SyncRecord } from '../utils/storageUtils';
import type { EvaluationResult } from '../utils/textAnalyzer';

// ============================================================
// 工厂函数：创建 OriginalItem
// ============================================================
export function createOriginalItem(overrides: Partial<OriginalItem> = {}): OriginalItem {
  return {
    id: overrides.id ?? 'item-1',
    title: overrides.title ?? '静夜思',
    content: overrides.content ?? '床前明月光，疑是地上霜。举头望明月，低头思故乡。',
    category: 'category' in overrides ? overrides.category : '诗词',
    createdAt: overrides.createdAt ?? 1700000000000,
    updatedAt: overrides.updatedAt ?? 1700000000000,
    attemptCount: overrides.attemptCount,
    lastScore: overrides.lastScore,
  };
}

// ============================================================
// 默认 mock originals 数据
// ============================================================
export const mockOriginals: OriginalItem[] = [
  createOriginalItem({ id: '1', title: '静夜思', category: '诗词' }),
  createOriginalItem({ id: '2', title: '春晓', category: '诗词', content: '春眠不觉晓，处处闻啼鸟。夜来风雨声，花落知多少。' }),
  createOriginalItem({ id: '3', title: '背影', category: '散文', content: '我与父亲不相见已二年余了，我最不能忘记的是他的背影。' }),
  createOriginalItem({ id: '4', title: '无分类文章', category: undefined, content: '这是一篇没有分类的文章' }),
  createOriginalItem({ id: '5', title: '高分文章', category: '诗词', attemptCount: 5, lastScore: 92 }),
  createOriginalItem({ id: '6', title: '低分文章', category: '散文', attemptCount: 2, lastScore: 55 }),
];

// ============================================================
// Mock useRecitationStore
// ============================================================
export interface MockRecitationStore {
  original: string;
  recitation: string;
  isReciting: boolean;
  evaluation: EvaluationResult | null;
  isEvaluating: boolean;
  error: string | null;
  attempts: Array<{ score: number; grade: string; timestamp: number }>;
  currentOriginalHash: string;
  history: SyncRecord[];
  isLoadingHistory: boolean;
  originals: OriginalItem[];
  setOriginal: ReturnType<typeof vi.fn>;
  setRecitation: ReturnType<typeof vi.fn>;
  toggleRecording: ReturnType<typeof vi.fn>;
  startReciting: ReturnType<typeof vi.fn>;
  stopReciting: ReturnType<typeof vi.fn>;
  evaluate: ReturnType<typeof vi.fn>;
  retry: ReturnType<typeof vi.fn>;
  reset: ReturnType<typeof vi.fn>;
  setEvaluationById: ReturnType<typeof vi.fn>;
  loadHistory: ReturnType<typeof vi.fn>;
  deleteRecord: ReturnType<typeof vi.fn>;
  clearHistory: ReturnType<typeof vi.fn>;
  addOriginal: ReturnType<typeof vi.fn>;
  removeOriginal: ReturnType<typeof vi.fn>;
  getOriginalById: ReturnType<typeof vi.fn>;
  loadOriginals: ReturnType<typeof vi.fn>;
}

export function createMockRecitationStore(
  overrides: Partial<MockRecitationStore> = {}
): MockRecitationStore {
  return {
    original: '',
    recitation: '',
    isReciting: false,
    evaluation: null,
    isEvaluating: false,
    error: null,
    attempts: [],
    currentOriginalHash: '',
    history: [],
    isLoadingHistory: false,
    originals: [...mockOriginals],
    setOriginal: vi.fn(),
    setRecitation: vi.fn(),
    toggleRecording: vi.fn(),
    startReciting: vi.fn(),
    stopReciting: vi.fn(),
    evaluate: vi.fn(),
    retry: vi.fn(),
    reset: vi.fn(),
    setEvaluationById: vi.fn(),
    loadHistory: vi.fn(),
    deleteRecord: vi.fn(),
    clearHistory: vi.fn(),
    addOriginal: vi.fn(),
    removeOriginal: vi.fn(),
    getOriginalById: vi.fn(),
    loadOriginals: vi.fn(),
    ...overrides,
  };
}

// ============================================================
// Mock useAuthStore
// ============================================================
export interface MockAuthStore {
  user: { id: string; email: string; username: string | null; avatar_url: string | null } | null;
  isLoading: boolean;
  error: string | null;
  login: ReturnType<typeof vi.fn>;
  signup: ReturnType<typeof vi.fn>;
  logout: ReturnType<typeof vi.fn>;
  updateUser: ReturnType<typeof vi.fn>;
  loadUser: ReturnType<typeof vi.fn>;
}

export function createMockAuthStore(
  overrides: Partial<MockAuthStore> = {}
): MockAuthStore {
  return {
    user: null,
    isLoading: false,
    error: null,
    login: vi.fn(),
    signup: vi.fn(),
    logout: vi.fn(),
    updateUser: vi.fn(),
    loadUser: vi.fn(),
    ...overrides,
  };
}

// ============================================================
// 设置 recitationStore mock（用于需要完整 store 的测试文件内部使用）
// ============================================================
export function setupRecitationStoreMock(overrides?: Partial<MockRecitationStore>) {
  return createMockRecitationStore(overrides);
}

// ============================================================
// 设置 authStore mock
// ============================================================
export function setupAuthStoreMock(overrides?: Partial<MockAuthStore>) {
  return createMockAuthStore(overrides);
}
