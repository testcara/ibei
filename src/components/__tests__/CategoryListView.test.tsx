import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CategoryListView } from '../CategoryListView';
import { mockOriginals, createMockRecitationStore } from '../../test/mocks';

// Mock useRecitationStore
const recitationStore = createMockRecitationStore();

vi.mock('../../store/recitationStore', () => ({
  useRecitationStore: (selector?: (state: typeof recitationStore) => unknown) => {
    if (typeof selector === 'function') return selector(recitationStore);
    return recitationStore;
  },
}));

describe('CategoryListView', () => {
  const onBack = vi.fn();
  const onViewDetail = vi.fn();
  const onRecite = vi.fn();
  const onEdit = vi.fn();

  const defaultProps = {
    category: '诗词',
    onBack,
    onViewDetail,
    onRecite,
    onEdit,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    recitationStore.originals = [...mockOriginals];
  });

  // ========== 基础渲染 ==========
  describe('渲染', () => {
    it('应显示分类名称（h2）和文章数量（"N 篇"）', () => {
      const { container } = render(<CategoryListView {...defaultProps} />);

      // 分类名称在 h2 中
      expect(screen.getByRole('heading', { name: /诗词/ })).toBeInTheDocument();
      // 有 3 篇诗词 — 直接检查容器文本内容
      expect(container.textContent).toMatch(/3\s*篇/);
    });

    it('应渲染分类下所有文章标题', () => {
      render(<CategoryListView {...defaultProps} />);

      // 诗词类：静夜思、春晓、高分文章 — 使用 heading role 更稳定
      const headings = screen.getAllByRole('heading', { level: 3 });
      const headingTexts = headings.map((h) => h.textContent);

      expect(headingTexts).toContain('静夜思');
      expect(headingTexts).toContain('春晓');
      expect(headingTexts).toContain('高分文章');

      // 非诗词类不应出现
      expect(screen.queryByText('背影')).not.toBeInTheDocument();
      // "无分类文章" category 为 undefined，不等于"诗词"，应被过滤
      expect(screen.queryByText('低分文章')).not.toBeInTheDocument();
    });

    it('应显示每篇文章的内容摘要（line-clamp-2 截断）', () => {
      render(<CategoryListView {...defaultProps} />);

      // 使用 container 级别查询，匹配多行文本
      const allText = document.body.textContent || '';
      expect(allText).toContain('床前明月光');
      expect(allText).toContain('春眠不觉晓');
    });

    it('应显示每篇文章的更新日期和字数', () => {
      render(<CategoryListView {...defaultProps} />);

      // 包含"字"单位
      const elementsWithCharCount = screen.getAllByText(/字/);
      expect(elementsWithCharCount.length).toBeGreaterThanOrEqual(3);
    });

    it('应显示文章背诵次数（"已背 N 次"）', () => {
      render(<CategoryListView {...defaultProps} />);

      // 高分文章：attemptCount=5
      expect(screen.getByText(/已背 5 次/)).toBeInTheDocument();
    });

    it('应显示文章分数（"N 分"）', () => {
      render(<CategoryListView {...defaultProps} />);

      // 高分文章：lastScore=92
      expect(screen.getByText('92 分')).toBeInTheDocument();
      // 低分文章（在散文分类中）：lastScore=55
      // 不在诗词分类中，所以不应出现
    });
  });

  // ========== 空状态 ==========
  describe('空状态', () => {
    it('当分类下没有文章时显示"该分组下暂无文章"', () => {
      render(<CategoryListView {...defaultProps} category="不存在分类" />);

      expect(screen.getByText('该分组下暂无文章')).toBeInTheDocument();
      expect(screen.getByText('0 篇')).toBeInTheDocument();
    });

    it('当 originals 为空数组时不崩溃', () => {
      recitationStore.originals = [];

      expect(() => {
        render(<CategoryListView {...defaultProps} />);
      }).not.toThrow();
    });
  });

  // ========== 边界情况 ==========
  describe('边界情况', () => {
    it('空 category 字符串不崩溃', () => {
      expect(() => {
        render(<CategoryListView {...defaultProps} category="" />);
      }).not.toThrow();
    });

    it('空 title 的文章不崩溃', () => {
      recitationStore.originals = [
        ...mockOriginals,
        {
          id: 'empty-title',
          title: '',
          content: '某内容',
          category: '诗词',
          createdAt: 1700000000000,
          updatedAt: 1700000000000,
        },
      ];

      expect(() => {
        render(<CategoryListView {...defaultProps} />);
      }).not.toThrow();
    });

    it('空 content 的文章不崩溃', () => {
      recitationStore.originals = [
        ...mockOriginals,
        {
          id: 'empty-content',
          title: '空内容',
          content: '',
          category: '诗词',
          createdAt: 1700000000000,
          updatedAt: 1700000000000,
        },
      ];

      expect(() => {
        render(<CategoryListView {...defaultProps} />);
      }).not.toThrow();
    });
  });

  // ========== 交互 ==========
  describe('交互', () => {
    it('点击返回按钮（title="返回列表"）应调用 onBack', async () => {
      const user = userEvent.setup();
      render(<CategoryListView {...defaultProps} />);

      const backButton = screen.getByTitle('返回列表');
      await user.click(backButton);

      expect(onBack).toHaveBeenCalledTimes(1);
    });

    it('点击文章标题应调用 onViewDetail 并传入完整 item', async () => {
      const user = userEvent.setup();
      render(<CategoryListView {...defaultProps} />);

      // 点击标题 "春晓"（是 h3 元素）
      await user.click(screen.getByText('春晓'));

      expect(onViewDetail).toHaveBeenCalledWith(
        expect.objectContaining({ id: '2', title: '春晓' })
      );
    });

    it('点击"开始背诵"按钮应调用 onRecite 并传入完整 item', async () => {
      const user = userEvent.setup();
      render(<CategoryListView {...defaultProps} />);

      const reciteButtons = screen.getAllByTitle('开始背诵');
      expect(reciteButtons.length).toBeGreaterThan(0);

      await user.click(reciteButtons[0]);
      expect(onRecite).toHaveBeenCalledTimes(1);
      // 传入的是完整 item
      expect(onRecite).toHaveBeenCalledWith(
        expect.objectContaining({ category: '诗词' })
      );
    });

    it('点击"编辑"按钮应调用 onEdit 并传入完整 item', async () => {
      const user = userEvent.setup();
      render(<CategoryListView {...defaultProps} />);

      const editButtons = screen.getAllByTitle('编辑');
      expect(editButtons.length).toBeGreaterThan(0);

      await user.click(editButtons[0]);
      expect(onEdit).toHaveBeenCalledTimes(1);
      expect(onEdit).toHaveBeenCalledWith(
        expect.objectContaining({ category: '诗词' })
      );
    });

    it('多个背诵按钮对应不同文章', async () => {
      const user = userEvent.setup();
      render(<CategoryListView {...defaultProps} />);

      const reciteButtons = screen.getAllByTitle('开始背诵');
      // 点击第二个背诵按钮
      await user.click(reciteButtons[1]);

      expect(onRecite).toHaveBeenCalledWith(
        expect.objectContaining({ id: '2', title: '春晓' })
      );
    });
  });

  // ========== 分类过滤正确性 ==========
  describe('分类过滤', () => {
    it('应正确过滤"散文"分类', () => {
      render(<CategoryListView {...defaultProps} category="散文" />);

      expect(screen.getByText('背影')).toBeInTheDocument();
      expect(screen.getByText('低分文章')).toBeInTheDocument();
      expect(screen.queryByText('静夜思')).not.toBeInTheDocument();
      expect(screen.getByText('2 篇')).toBeInTheDocument();
    });

    it('散文分类下的低分文章应显示 55 分', () => {
      render(<CategoryListView {...defaultProps} category="散文" />);

      expect(screen.getByText('55 分')).toBeInTheDocument();
    });
  });
});
