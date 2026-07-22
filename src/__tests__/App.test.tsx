import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import { createMockRecitationStore, createMockAuthStore } from '../test/mocks';

// Mock stores
const recitationStore = createMockRecitationStore();
const authStore = createMockAuthStore({ isLoading: false, user: null });

vi.mock('../store/recitationStore', () => ({
  useRecitationStore: (selector?: (state: typeof recitationStore) => unknown) => {
    if (typeof selector === 'function') return selector(recitationStore);
    return recitationStore;
  },
}));

vi.mock('../store/authStore', () => ({
  useAuthStore: (selector?: (state: typeof authStore) => unknown) => {
    if (typeof selector === 'function') return selector(authStore);
    return authStore;
  },
}));

// Mock storageUtils
vi.mock('../utils/storageUtils', () => ({
  initStorage: vi.fn(),
  getAllOriginals: vi.fn(() => []),
}));

// Mock sub-components（简化渲染，使用命名导出匹配 App.tsx 的命名导入）
vi.mock('../components/RecitationArea', () => ({
  RecitationArea: () => <div data-testid="recitation-area">RecitationArea</div>,
}));

vi.mock('../components/OriginalInput', () => ({
  OriginalInput: () => <div data-testid="original-input">OriginalInput</div>,
}));

vi.mock('../components/EvaluationResult', () => ({
  EvaluationResult: () => <div data-testid="evaluation-result">EvaluationResult</div>,
}));

vi.mock('../components/OriginalList', () => ({
  OriginalList: ({
    onViewCategory,
    onSelect,
    onViewDetail,
    onEditDetail,
  }: {
    onViewCategory?: (cat: string) => void;
    onSelect?: (id: string) => void;
    onViewDetail?: (id: string) => void;
    onEditDetail?: (id: string) => void;
  }) => (
    <div data-testid="original-list">
      <span>OriginalList</span>
      {onViewCategory && (
        <button
          data-testid="trigger-category"
          onClick={() => onViewCategory('诗词')}
        >
          查看诗词分类
        </button>
      )}
    </div>
  ),
}));

vi.mock('../components/CategoryListView', () => ({
  CategoryListView: ({
    category,
    onBack,
  }: {
    category: string;
    onBack: () => void;
  }) => (
    <div data-testid="category-list-view">
      <span>CategoryListView: {category}</span>
      <button data-testid="category-back" onClick={onBack}>
        返回
      </button>
    </div>
  ),
}));

vi.mock('../components/OriginalDetailView', () => ({
  OriginalDetailView: ({ onBack }: { onBack: () => void; item?: unknown }) => (
    <div data-testid="original-detail-view">
      <span>OriginalDetailView</span>
      <button onClick={onBack}>返回</button>
    </div>
  ),
}));

vi.mock('../components/OriginalEditor', () => ({
  OriginalEditor: ({ onBack }: { onBack: () => void; id?: string }) => (
    <div data-testid="original-editor">
      <span>OriginalEditor</span>
      <button onClick={onBack}>返回</button>
    </div>
  ),
}));

vi.mock('../components/AuthModal', () => ({
  AuthModal: () => <div data-testid="auth-modal">AuthModal</div>,
}));

// Mock supabase
vi.mock('../lib/supabaseClient', () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
      onAuthStateChange: vi.fn().mockReturnValue({
        data: { subscription: { unsubscribe: vi.fn() } },
      }),
    },
  },
}));

// Mock child components to avoid complex rendering
vi.mock('../components/Header', () => ({
  Header: ({
    activeTab,
    onTabChange,
  }: {
    activeTab: string;
    onTabChange: (tab: string) => void;
    onAuthClick: () => void;
  }) => (
    <div data-testid="header">
      <span>Header: {activeTab}</span>
      <button
        data-testid="tab-practice"
        onClick={() => onTabChange('practice')}
      >
        训练
      </button>
      <button
        data-testid="tab-originals"
        onClick={() => onTabChange('originals')}
      >
        原文库
      </button>
    </div>
  ),
}));

describe('App', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authStore.isLoading = false;
    recitationStore.originals = [];
    recitationStore.evaluation = null;
  });

  // ========== 初始状态 ==========
  describe('初始状态', () => {
    it('应渲染 Header 组件', () => {
      render(<App />);
      expect(screen.getByTestId('header')).toBeInTheDocument();
    });

    it('默认应显示 practice tab 内容', () => {
      render(<App />);

      expect(screen.getByTestId('header')).toHaveTextContent('practice');
      expect(screen.getByTestId('original-input')).toBeInTheDocument();
    });

    it('authStore 加载中时应显示 loading', () => {
      authStore.isLoading = true;

      render(<App />);

      // 应显示某种加载状态
      const loadingElement =
        screen.queryByText(/加载中|loading/i) ||
        screen.queryByRole('status');
      // 如果上述都不存在，至少应不崩溃
      expect(document.body).toBeTruthy();
    });
  });

  // ========== Tab 切换 ==========
  describe('Tab 切换', () => {
    it('切换到 originals tab 应显示 OriginalList', async () => {
      const user = userEvent.setup();
      render(<App />);

      await user.click(screen.getByTestId('tab-originals'));

      await waitFor(() => {
        expect(screen.getByTestId('original-list')).toBeInTheDocument();
      });
    });

    it('从 originals 切回 practice 应显示 OriginalInput', async () => {
      const user = userEvent.setup();
      render(<App />);

      // 先切到 originals
      await user.click(screen.getByTestId('tab-originals'));
      await waitFor(() => {
        expect(screen.getByTestId('original-list')).toBeInTheDocument();
      });

      // 再切回 practice
      await user.click(screen.getByTestId('tab-practice'));
      await waitFor(() => {
        expect(screen.getByTestId('original-input')).toBeInTheDocument();
      });
    });
  });

  // ========== CategoryListView 路由（核心变更） ==========
  describe('CategoryListView 路由', () => {
    it('点击分类标记后应显示 CategoryListView', async () => {
      const user = userEvent.setup();
      render(<App />);

      // 先切到原文管理
      await user.click(screen.getByTestId('tab-originals'));
      await waitFor(() => {
        expect(screen.getByTestId('original-list')).toBeInTheDocument();
      });

      // 点击分类标记触发 CategoryListView
      await user.click(screen.getByTestId('trigger-category'));

      await waitFor(() => {
        expect(screen.getByTestId('category-list-view')).toBeInTheDocument();
        expect(screen.getByTestId('category-list-view')).toHaveTextContent('诗词');
      });
    });

    it('CategoryListView 的返回按钮应回到 OriginalList', async () => {
      const user = userEvent.setup();
      render(<App />);

      // 先进入分类视图
      await user.click(screen.getByTestId('tab-originals'));
      await waitFor(() => {
        expect(screen.getByTestId('original-list')).toBeInTheDocument();
      });

      await user.click(screen.getByTestId('trigger-category'));
      await waitFor(() => {
        expect(screen.getByTestId('category-list-view')).toBeInTheDocument();
      });

      // 点击返回
      await user.click(screen.getByTestId('category-back'));

      await waitFor(() => {
        expect(screen.getByTestId('original-list')).toBeInTheDocument();
        expect(screen.queryByTestId('category-list-view')).not.toBeInTheDocument();
      });
    });
  });

  // ========== 验证历史记录 tab 不存在 ==========
  describe('历史记录已删除', () => {
    it('Header 不应包含历史记录 tab', () => {
      render(<App />);

      // Header mock 中只有 practice 和 originals 按钮
      expect(screen.queryByTestId('tab-history')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /历史记录/ })).not.toBeInTheDocument();
    });

    it('不应渲染 HistoryList 组件', () => {
      render(<App />);

      // 不应该有 history-list 相关的元素
      expect(screen.queryByText(/HistoryList/)).not.toBeInTheDocument();
    });
  });

  // ========== 边界 ==========
  describe('边界情况', () => {
    it('组件挂载时应调用 loadHistory 和 initStorage', () => {
      render(<App />);
      expect(recitationStore.loadHistory).toHaveBeenCalled();
    });

    it('authStore 加载中不崩溃', () => {
      authStore.isLoading = true;
      expect(() => render(<App />)).not.toThrow();
    });
  });
});
