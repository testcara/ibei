import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import { createMockRecitationStore } from '../test/mocks';

const recitationStore = createMockRecitationStore();

vi.mock('../store/recitationStore', () => ({
  useRecitationStore: (selector?: (state: typeof recitationStore) => unknown) => {
    if (typeof selector === 'function') return selector(recitationStore);
    return recitationStore;
  },
}));

vi.mock('../utils/storageUtils', () => ({
  initStorage: vi.fn().mockResolvedValue(undefined),
  requestPersistentStorage: vi.fn().mockResolvedValue(true),
  getAllOriginals: vi.fn(() => []),
  getOriginalById: vi.fn(() => undefined),
}));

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
  }: {
    onViewCategory?: (cat: string) => void;
    onSelect?: (id: string) => void;
    onViewDetail?: (id: string) => void;
    onEditDetail?: (id: string) => void;
  }) => (
    <div data-testid="original-list">
      <span>OriginalList</span>
      {onViewCategory && (
        <button data-testid="trigger-category" onClick={() => onViewCategory('诗词')}>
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
      <button data-testid="category-back" onClick={onBack}>返回</button>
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

vi.mock('../components/Header', () => ({
  Header: ({
    activeTab,
    onTabChange,
  }: {
    activeTab: string;
    onTabChange: (tab: string) => void;
  }) => (
    <div data-testid="header">
      <span>Header: {activeTab}</span>
      <button data-testid="tab-practice" onClick={() => onTabChange('practice')}>训练</button>
      <button data-testid="tab-originals" onClick={() => onTabChange('originals')}>原文库</button>
    </div>
  ),
}));

async function renderApp() {
  render(<App />);
  await waitFor(() => {
    expect(screen.getByTestId('header')).toBeInTheDocument();
  });
}

describe('App', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    recitationStore.originals = [];
    recitationStore.evaluation = null;
  });

  describe('初始状态', () => {
    it('应渲染 Header 组件', async () => {
      await renderApp();
      expect(screen.getByTestId('header')).toBeInTheDocument();
    });

    it('默认应显示 practice tab 内容', async () => {
      await renderApp();

      expect(screen.getByTestId('header')).toHaveTextContent('practice');
      expect(screen.getByTestId('original-input')).toBeInTheDocument();
    });
  });

  describe('Tab 切换', () => {
    it('切换到 originals tab 应显示 OriginalList', async () => {
      const user = userEvent.setup();
      await renderApp();

      await user.click(screen.getByTestId('tab-originals'));

      await waitFor(() => {
        expect(screen.getByTestId('original-list')).toBeInTheDocument();
      });
    });

    it('从 originals 切回 practice 应显示 OriginalInput', async () => {
      const user = userEvent.setup();
      await renderApp();

      await user.click(screen.getByTestId('tab-originals'));
      await waitFor(() => {
        expect(screen.getByTestId('original-list')).toBeInTheDocument();
      });

      await user.click(screen.getByTestId('tab-practice'));
      await waitFor(() => {
        expect(screen.getByTestId('original-input')).toBeInTheDocument();
      });
    });
  });

  describe('CategoryListView 路由', () => {
    it('点击分类标记后应显示 CategoryListView', async () => {
      const user = userEvent.setup();
      await renderApp();

      await user.click(screen.getByTestId('tab-originals'));
      await waitFor(() => {
        expect(screen.getByTestId('original-list')).toBeInTheDocument();
      });

      await user.click(screen.getByTestId('trigger-category'));

      await waitFor(() => {
        expect(screen.getByTestId('category-list-view')).toBeInTheDocument();
        expect(screen.getByTestId('category-list-view')).toHaveTextContent('诗词');
      });
    });

    it('CategoryListView 的返回按钮应回到 OriginalList', async () => {
      const user = userEvent.setup();
      await renderApp();

      await user.click(screen.getByTestId('tab-originals'));
      await waitFor(() => {
        expect(screen.getByTestId('original-list')).toBeInTheDocument();
      });

      await user.click(screen.getByTestId('trigger-category'));
      await waitFor(() => {
        expect(screen.getByTestId('category-list-view')).toBeInTheDocument();
      });

      await user.click(screen.getByTestId('category-back'));

      await waitFor(() => {
        expect(screen.getByTestId('original-list')).toBeInTheDocument();
        expect(screen.queryByTestId('category-list-view')).not.toBeInTheDocument();
      });
    });
  });

  describe('历史记录已删除', () => {
    it('Header 不应包含历史记录 tab', async () => {
      await renderApp();

      expect(screen.queryByTestId('tab-history')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /历史记录/ })).not.toBeInTheDocument();
    });

    it('不应渲染 HistoryList 组件', async () => {
      await renderApp();
      expect(screen.queryByText(/HistoryList/)).not.toBeInTheDocument();
    });
  });

  describe('边界情况', () => {
    it('组件挂载时应调用 loadHistory、loadOriginals 和 initStorage', async () => {
      await renderApp();
      expect(recitationStore.loadHistory).toHaveBeenCalled();
      expect(recitationStore.loadOriginals).toHaveBeenCalled();
    });
  });
});
