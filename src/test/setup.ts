import '@testing-library/jest-dom/vitest';
import { beforeEach, vi } from 'vitest';

// ============================================================
// Mock window.speechSynthesis（非浏览器环境下不存在）
// ============================================================
const mockSpeechSynthesisUtterance = vi.fn();
const mockSpeak = vi.fn();
const mockCancel = vi.fn();
const mockGetVoices = vi.fn(() => []);

// 暴露到全局，供测试文件引用
(vi as unknown as Record<string, unknown>).mockSpeechSynthesisUtterance = mockSpeechSynthesisUtterance;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(globalThis as any).mockSpeechSynthesisUtterance = mockSpeechSynthesisUtterance;

Object.defineProperty(window, 'SpeechSynthesisUtterance', {
  value: mockSpeechSynthesisUtterance,
  writable: true,
});
Object.defineProperty(window, 'speechSynthesis', {
  value: {
    speak: mockSpeak,
    cancel: mockCancel,
    getVoices: mockGetVoices,
    onvoiceschanged: null,
  },
  writable: true,
});

// ============================================================
// Mock localStorage
// ============================================================
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: vi.fn((key: string) => store[key] ?? null),
    setItem: vi.fn((key: string, value: string) => {
      store[key] = value;
    }),
    removeItem: vi.fn((key: string) => {
      delete store[key];
    }),
    clear: vi.fn(() => {
      store = {};
    }),
    get length() {
      return Object.keys(store).length;
    },
    key: vi.fn((index: number) => Object.keys(store)[index] ?? null),
  };
})();

Object.defineProperty(window, 'localStorage', {
  value: localStorageMock,
  writable: true,
});

// ============================================================
// Mock matchMedia（tailwind 响应式可能需要）
// ============================================================
Object.defineProperty(window, 'matchMedia', {
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
  writable: true,
});

// ============================================================
// Mock IntersectionObserver
// ============================================================
Object.defineProperty(window, 'IntersectionObserver', {
  value: vi.fn().mockImplementation(() => ({
    observe: vi.fn(),
    unobserve: vi.fn(),
    disconnect: vi.fn(),
  })),
  writable: true,
});

// ============================================================
// 重置所有 mock 在每个测试之间
// ============================================================
beforeEach(() => {
  localStorageMock.clear();
  vi.clearAllMocks();
});
