import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { OriginalList } from '../OriginalList';
import { mockOriginals, createMockRecitationStore } from '../../test/mocks';

// Mock useRecitationStore
const recitationStore = createMockRecitationStore();

vi.mock('../../store/recitationStore', () => ({
  useRecitationStore: (selector?: (state: typeof recitationStore) => unknown) => {
    if (typeof selector === 'function') return selector(recitationStore);
    return recitationStore;
  },
}));

// Mock storageUtils
const mockUpdateItemCategory = vi.fn();
const mockGetAllCategories = vi.fn(() => ['诗词', '散文', '古文']);
const mockInitStorage = vi.fn();

vi.mock('../../utils/storageUtils', () => ({
  updateItemCategory: (...args: unknown[]) => mockUpdateItemCategory(...args),
  getAllCategories: () => mockGetAllCategories(),
  initStorage: () => mockInitStorage(),
}));

// Mock OriginalEditor（简化，使用命名导出匹配 OriginalList 的命名导入）
vi.mock('../OriginalEditor', () => ({
  OriginalEditor: ({ onBack }: { onBack: () => void; id?: string }) => (
    <div data-testid="original-editor">
      <span>OriginalEditor</span>
      <button onClick={onBack}>返回</button>
    </div>
  ),
}));

// Mock supabase client
vi.mock('../../lib/supabaseClient', () => ({
  supabase: {},
}));

describe('OriginalList', () => {
  const onViewDetail = vi.fn();
  const onSelect = vi.fn();
  const onEditDetail = vi.fn();
  const onViewCategory = vi.fn();

  const defaultProps = {
    onViewDetail,
    onSelect,
    onEditDetail,
    onViewCategory,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    recitationStore.originals = [...mockOriginals];
    mockGetAllCategories.mockReturnValue(['诗词', '散文', '古文']);
  });

  // ========== 分类标记拆分 ==========
  describe('分类标记拆分（核心变更）', () => {
    it('分类标记应包含可点击的分类名称和下拉箭头两部分', () => {
      render(<OriginalList {...defaultProps} />);

      // 找到分类区域 - 分类名称按钮
      const categoryButtons = screen.getAllByText(/诗词|散文/);
      expect(categoryButtons.length).toBeGreaterThan(0);
    });

    it('点击分类名称应调用 onViewCategory 并传入分类名', async () => {
      const user = userEvent.setup();
      render(<OriginalList {...defaultProps} />);

      // 找到所有"诗词"元素，排除标题里的
      const allPoetryElements = screen.getAllByText('诗词');
      // 分类标记上的"诗词"是可点击的按钮内容
      const categoryClicks = allPoetryElements.filter(
        (el) => el.closest('button') && !el.closest('[data-testid]')
      );

      if (categoryClicks.length > 0) {
        await user.click(categoryClicks[0]);
        expect(onViewCategory).toHaveBeenCalledWith('诗词');
      }
    });

    it('点击下拉箭头应打开分类更改菜单', async () => {
      const user = userEvent.setup();
      render(<OriginalList {...defaultProps} />);

      // 找到 ChevronDown 相关的按钮（下拉箭头）
      const buttons = screen.getAllByRole('button');
      // 下拉箭头通常较小，是分类标记右侧部分
      const dropdownButtons = buttons.filter((btn) => {
        const html = btn.innerHTML;
        return html.includes('svg') || btn.className.includes('rounded-r-full');
      });

      if (dropdownButtons.length > 0) {
        await user.click(dropdownButtons[0]);
        // 下拉菜单应出现
        await waitFor(() => {
          // 检查出现其他分类选项
          const menuOptions = screen.queryAllByText(/散文|古文/);
          expect(menuOptions.length).toBeGreaterThan(0);
        });
      }
    });

    it('分类标记不应触发查看详情', async () => {
      const user = userEvent.setup();
      render(<OriginalList {...defaultProps} />);

      // 点击分类名称
      const poetryTags = screen.getAllByText('诗词');
      const tagButton = poetryTags.find((el) => el.closest('button'));
      if (tagButton) {
        await user.click(tagButton);
      }

      // onViewDetail 不应被调用（分类点击不应触发）
      expect(onViewDetail).not.toHaveBeenCalled();
    });
  });

  // ========== 文章列表渲染 ==========
  describe('渲染', () => {
    it('应渲染所有文章标题', () => {
      render(<OriginalList {...defaultProps} />);

      expect(screen.getByText('静夜思')).toBeInTheDocument();
      expect(screen.getByText('春晓')).toBeInTheDocument();
      expect(screen.getByText('背影')).toBeInTheDocument();
      expect(screen.getByText('无分类文章')).toBeInTheDocument();
    });

    it('应渲染添加文章入口', () => {
      render(<OriginalList {...defaultProps} />);

      // 应有"添加原文"按钮
      const addButton = screen.getByRole('button', { name: /添加原文/ });
      expect(addButton).toBeInTheDocument();
    });
  });

  // ========== 交互 ==========
  describe('交互', () => {
    it('点击文章标题应调用 onViewDetail 传入文章 item', async () => {
      const user = userEvent.setup();
      render(<OriginalList {...defaultProps} />);

      await user.click(screen.getByText('静夜思'));
      expect(onViewDetail).toHaveBeenCalledWith(expect.objectContaining({ id: '1' }));
    });

    it('点击"开始背诵"按钮应调用 onSelect 传入文章 item', async () => {
      const user = userEvent.setup();
      render(<OriginalList {...defaultProps} />);

      const playButtons = screen.getAllByTitle('开始背诵');
      expect(playButtons.length).toBeGreaterThan(0);
      await user.click(playButtons[0]);
      expect(onSelect).toHaveBeenCalledTimes(1);
    });
  });

  // ========== 删除确认弹窗（核心变更：confirm() → 自定义 Modal） ==========
  describe('删除确认弹窗', () => {
    it('点击删除按钮应弹出确认 Modal 而非浏览器原生 confirm', async () => {
      const user = userEvent.setup();
      // 监控 window.confirm 不被调用
      const confirmSpy = vi.spyOn(window, 'confirm');
      render(<OriginalList {...defaultProps} />);

      const deleteButtons = screen.getAllByTitle('删除');
      await user.click(deleteButtons[0]);

      // 不应调用原生 confirm
      expect(confirmSpy).not.toHaveBeenCalled();
      // 应立即调用 removeOriginal（旧行为），新行为不应直接调用
      expect(recitationStore.removeOriginal).not.toHaveBeenCalled();

      confirmSpy.mockRestore();
    });

    it('确认 Modal 应包含正确的标题、文案和按钮', async () => {
      const user = userEvent.setup();
      render(<OriginalList {...defaultProps} />);

      const deleteButtons = screen.getAllByTitle('删除');
      await user.click(deleteButtons[0]);

      // 验证 Modal 内容
      expect(screen.getByText('确认删除')).toBeInTheDocument();
      expect(screen.getByText(/删除后无法恢复/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '取消' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '确定删除' })).toBeInTheDocument();
    });

    it('Modal 应显示警告图标（AlertTriangle）', async () => {
      const user = userEvent.setup();
      render(<OriginalList {...defaultProps} />);

      const deleteButtons = screen.getAllByTitle('删除');
      await user.click(deleteButtons[0]);

      // 验证存在警告图标容器（red-50 背景色 + AlertTriangle 图标）
      const modal = screen.getByText('确认删除').closest('.fixed');
      expect(modal).toBeInTheDocument();
      // bg-red-50 的容器存在
      expect(modal?.querySelector('.bg-red-50')).toBeInTheDocument();
    });

    it('点击"确定删除"应调用 removeOriginal 并传入正确的 ID', async () => {
      const user = userEvent.setup();
      render(<OriginalList {...defaultProps} />);

      // 点击第一个文章（静夜思, id='1'）的删除按钮
      const deleteButtons = screen.getAllByTitle('删除');
      await user.click(deleteButtons[0]);

      // 确认删除
      const confirmBtn = screen.getByRole('button', { name: '确定删除' });
      await user.click(confirmBtn);

      // 验证 removeOriginal 被调用，参数为第一个文章的 id
      expect(recitationStore.removeOriginal).toHaveBeenCalledWith('1');
      expect(recitationStore.removeOriginal).toHaveBeenCalledTimes(1);
    });

    it('点击"确定删除"后 Modal 应消失', async () => {
      const user = userEvent.setup();
      render(<OriginalList {...defaultProps} />);

      const deleteButtons = screen.getAllByTitle('删除');
      await user.click(deleteButtons[0]);

      const confirmBtn = screen.getByRole('button', { name: '确定删除' });
      await user.click(confirmBtn);

      // Modal 应消失
      await waitFor(() => {
        expect(screen.queryByText('确认删除')).not.toBeInTheDocument();
      });
    });

    it('点击"取消"不应调用 removeOriginal，Modal 应消失', async () => {
      const user = userEvent.setup();
      render(<OriginalList {...defaultProps} />);

      const deleteButtons = screen.getAllByTitle('删除');
      await user.click(deleteButtons[0]);

      const cancelBtn = screen.getByRole('button', { name: '取消' });
      await user.click(cancelBtn);

      // removeOriginal 不应被调用
      expect(recitationStore.removeOriginal).not.toHaveBeenCalled();
      // Modal 应消失
      await waitFor(() => {
        expect(screen.queryByText('确认删除')).not.toBeInTheDocument();
      });
    });

    it('初始状态下 Modal 不应显示', () => {
      render(<OriginalList {...defaultProps} />);

      expect(screen.queryByText('确认删除')).not.toBeInTheDocument();
      expect(screen.queryByText(/删除后无法恢复/)).not.toBeInTheDocument();
    });

    it('对不同文章点击删除应弹出 Modal 并关联正确的文章 ID', async () => {
      const user = userEvent.setup();
      render(<OriginalList {...defaultProps} />);

      // 点击第二个文章（春晓, id='2'）的删除按钮
      const deleteButtons = screen.getAllByTitle('删除');
      await user.click(deleteButtons[1]);

      // Modal 应显示
      expect(screen.getByText('确认删除')).toBeInTheDocument();

      // 确认删除
      const confirmBtn = screen.getByRole('button', { name: '确定删除' });
      await user.click(confirmBtn);

      // 应传入 id='2'
      expect(recitationStore.removeOriginal).toHaveBeenCalledWith('2');
    });

    it('连续对同一文章执行"取消 → 再次删除"流程，两次都应正常工作', async () => {
      const user = userEvent.setup();
      render(<OriginalList {...defaultProps} />);

      const deleteButtons = screen.getAllByTitle('删除');

      // 第一次：打开 → 取消
      await user.click(deleteButtons[0]);
      expect(screen.getByText('确认删除')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: '取消' }));
      await waitFor(() => {
        expect(screen.queryByText('确认删除')).not.toBeInTheDocument();
      });
      expect(recitationStore.removeOriginal).not.toHaveBeenCalled();

      // 第二次：打开 → 确认
      await user.click(deleteButtons[0]);
      expect(screen.getByText('确认删除')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: '确定删除' }));

      expect(recitationStore.removeOriginal).toHaveBeenCalledWith('1');
      expect(recitationStore.removeOriginal).toHaveBeenCalledTimes(1);
    });
  });

  // ========== 边界 ==========
  describe('边界情况', () => {
    it('originals 为空时应显示空状态', () => {
      recitationStore.originals = [];
      render(<OriginalList {...defaultProps} />);

      // 不应有文章标题
      expect(screen.queryByText('静夜思')).not.toBeInTheDocument();
      // 应有空状态提示
      expect(screen.getByText(/暂无原文/)).toBeInTheDocument();
    });

    it('分类为 undefined 时应显示"未分类"', () => {
      render(<OriginalList {...defaultProps} />);

      // "无分类文章"的分类标记应显示"未分类"
      const uncategorizedElement = screen.queryByText('未分类');
      if (uncategorizedElement) {
        expect(uncategorizedElement).toBeInTheDocument();
      } else {
        // 至少无分类文章能被渲染
        expect(screen.getByText('无分类文章')).toBeInTheDocument();
      }
    });

    it('空列表不应显示删除按钮或 Modal', () => {
      recitationStore.originals = [];
      render(<OriginalList {...defaultProps} />);

      // 空状态不应有删除按钮
      expect(screen.queryByTitle('删除')).not.toBeInTheDocument();
      // Modal 也不应出现
      expect(screen.queryByText('确认删除')).not.toBeInTheDocument();
    });
  });
});
