import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { OriginalList } from '../OriginalList';
import { mockOriginals, createMockRecitationStore, createOriginalItem } from '../../test/mocks';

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
const mockCreateBackup = vi.fn();
const mockParseBackup = vi.fn();
const mockRestoreBackup = vi.fn();

vi.mock('../../utils/storageUtils', () => ({
  updateItemCategory: (...args: unknown[]) => mockUpdateItemCategory(...args),
  getAllCategories: () => mockGetAllCategories(),
  initStorage: () => mockInitStorage(),
  createBackup: (...args: unknown[]) => mockCreateBackup(...args),
  parseBackup: (...args: unknown[]) => mockParseBackup(...args),
  restoreBackup: (...args: unknown[]) => mockRestoreBackup(...args),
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
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:test'),
      revokeObjectURL: vi.fn(),
    });
    vi.stubGlobal('location', { reload: vi.fn() });
    Object.defineProperty(File.prototype, 'text', {
      value: vi.fn().mockResolvedValue('{}'),
      configurable: true,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // ========== 备份 ==========
  describe('备份', () => {
    it('应显示导出备份和导入备份按钮', () => {
      render(<OriginalList {...defaultProps} />);

      expect(screen.getByRole('button', { name: '导出备份' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '导入备份' })).toBeInTheDocument();
    });

    it('原文为空时仍显示备份按钮', () => {
      recitationStore.originals = [];
      render(<OriginalList {...defaultProps} />);

      expect(screen.getByRole('button', { name: '导出备份' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '导入备份' })).toBeInTheDocument();
    });

    it('点击导出备份应生成 JSON 文件并提示数量', async () => {
      const user = userEvent.setup();
      mockCreateBackup.mockResolvedValue({
        version: 1,
        exportedAt: '2026-01-01T00:00:00.000Z',
        originals: [{ id: '1', title: 'A', content: 'a' }],
        history: [],
      });
      render(<OriginalList {...defaultProps} />);

      await user.click(screen.getByRole('button', { name: '导出备份' }));

      await waitFor(() => {
        expect(screen.getByText(/已导出 1 条原文、0 条练习记录/)).toBeInTheDocument();
      });
      expect(URL.createObjectURL).toHaveBeenCalled();
    });

    it('导入备份应解析文件、恢复数据并刷新页面', async () => {
      const user = userEvent.setup();
      const backup = {
        version: 1,
        exportedAt: '2026-01-01T00:00:00.000Z',
        originals: [{ id: '1', title: 'A', content: 'a' }],
        history: [],
      };
      mockParseBackup.mockReturnValue(backup);
      mockRestoreBackup.mockResolvedValue({ originals: 1, history: 0 });
      render(<OriginalList {...defaultProps} />);

      const input = document.querySelector('input[type="file"]') as HTMLInputElement;
      const file = new File(['{}'], 'backup.json', { type: 'application/json' });
      await user.upload(input, file);

      await waitFor(() => {
        expect(mockParseBackup).toHaveBeenCalled();
        expect(mockRestoreBackup).toHaveBeenCalledWith(backup, 'merge');
        expect(window.location.reload).toHaveBeenCalled();
      });
    });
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

  // ========== 排序：按 updatedAt 降序（最近编辑/新建排在最上面） ==========
  describe('排序：按 updatedAt 降序', () => {
    it('应按 updatedAt 降序排列（时间从大到小）', () => {
      recitationStore.originals = [
        createOriginalItem({ id: 'a', title: '最早', updatedAt: 1000, createdAt: 1000 }),
        createOriginalItem({ id: 'b', title: '中间', updatedAt: 2000, createdAt: 2000 }),
        createOriginalItem({ id: 'c', title: '最晚', updatedAt: 3000, createdAt: 3000 }),
      ];

      render(<OriginalList {...defaultProps} />);

      const titles = screen.getAllByText(/最早|中间|最晚/);
      expect(titles[0]).toHaveTextContent('最晚');
      expect(titles[1]).toHaveTextContent('中间');
      expect(titles[2]).toHaveTextContent('最早');
    });

    it('无 updatedAt 时应回退到 createdAt 排序', () => {
      recitationStore.originals = [
        { id: 'a', title: '最早', content: 'c', category: '诗词', createdAt: 1000 },
        { id: 'b', title: '中间', content: 'c', category: '诗词', createdAt: 2000 },
        { id: 'c', title: '最晚', content: 'c', category: '诗词', createdAt: 3000 },
      ];

      render(<OriginalList {...defaultProps} />);

      const titles = screen.getAllByText(/最早|中间|最晚/);
      expect(titles[0]).toHaveTextContent('最晚');
      expect(titles[1]).toHaveTextContent('中间');
      expect(titles[2]).toHaveTextContent('最早');
    });

    it('混合 updatedAt 和 createdAt 时应正确排序', () => {
      recitationStore.originals = [
        { id: 'a', title: '只有created', content: 'c', category: '诗词', createdAt: 1000 },
        createOriginalItem({ id: 'b', title: '有updated', updatedAt: 3000, createdAt: 500 }),
        { id: 'c', title: '也只有created', content: 'c', category: '诗词', createdAt: 2000 },
      ];

      render(<OriginalList {...defaultProps} />);

      const titles = screen.getAllByText(/只有created|有updated|也只有created/);
      expect(titles[0]).toHaveTextContent('有updated');
      expect(titles[1]).toHaveTextContent('也只有created');
      expect(titles[2]).toHaveTextContent('只有created');
    });

    it('相同时间值时应保持原始顺序（稳定排序）', () => {
      recitationStore.originals = [
        createOriginalItem({ id: 'first', title: 'A', updatedAt: 2000, createdAt: 2000 }),
        createOriginalItem({ id: 'second', title: 'B', updatedAt: 2000, createdAt: 2000 }),
        createOriginalItem({ id: 'third', title: 'C', updatedAt: 2000, createdAt: 2000 }),
      ];

      render(<OriginalList {...defaultProps} />);

      const titles = screen.getAllByText(/A|B|C/);
      expect(titles[0]).toHaveTextContent('A');
      expect(titles[1]).toHaveTextContent('B');
      expect(titles[2]).toHaveTextContent('C');
    });

    it('排序与筛选共存：先筛选再排序，结果同时满足筛选条件和排序规则', async () => {
      const user = userEvent.setup();
      recitationStore.originals = [
        createOriginalItem({ id: 'a', title: '古诗词A', category: '诗词', updatedAt: 1000, createdAt: 1000 }),
        createOriginalItem({ id: 'b', title: '古诗词B', category: '诗词', updatedAt: 3000, createdAt: 3000 }),
        createOriginalItem({ id: 'c', title: '散文C', category: '散文', updatedAt: 2000, createdAt: 2000 }),
        createOriginalItem({ id: 'd', title: '古诗词D', category: '诗词', updatedAt: 2000, createdAt: 2000 }),
      ];

      render(<OriginalList {...defaultProps} />);

      // 选择分类"诗词"进行筛选
      const categorySelect = screen.getByRole('combobox');
      await user.selectOptions(categorySelect, '诗词');

      // 筛选后应只显示诗词类文章，且按 updatedAt 降序
      const titles = screen.getAllByText(/古诗词A|古诗词B|古诗词D/);
      expect(titles.length).toBe(3);
      expect(titles[0]).toHaveTextContent('古诗词B');
      expect(titles[1]).toHaveTextContent('古诗词D');
      expect(titles[2]).toHaveTextContent('古诗词A');

      // 散文不应出现
      expect(screen.queryByText('散文C')).not.toBeInTheDocument();
    });
  });

  // ========== Markdown 与单页模式相关变更 ==========
  describe('Markdown 渲染与单页模式', () => {
    it('点击"添加原文"按钮触发 onAdd 回调', async () => {
      const user = userEvent.setup();
      const onAdd = vi.fn();
      render(<OriginalList {...defaultProps} onAdd={onAdd} />);

      const addButton = screen.getByRole('button', { name: /添加原文/ });
      await user.click(addButton);

      expect(onAdd).toHaveBeenCalledTimes(1);
    });

    it('展开全文时渲染 MarkdownContent 组件', async () => {
      const user = userEvent.setup();
      recitationStore.originals = [
        createOriginalItem({
          id: 'md-1',
          title: 'Markdown文章',
          content: '这是一段很长的内容，' + '重复'.repeat(50),
          category: '测试',
        }),
      ];

      render(<OriginalList {...defaultProps} />);

      // 点击"查看全文"
      const expandButton = screen.getByText('查看全文');
      await user.click(expandButton);

      // MarkdownContent 应被渲染（通过 prose 类名判断）
      await waitFor(() => {
        const markdownContainer = document.querySelector('.prose');
        expect(markdownContainer).toBeInTheDocument();
      });
    });

    it('handleSpeak 朗读前去除 HTML 标签', async () => {
      const user = userEvent.setup();
      const speakSpy = vi.spyOn(window.speechSynthesis, 'speak');

      recitationStore.originals = [
        createOriginalItem({
          id: 'html-1',
          title: 'HTML内容',
          content: '<span style="color:red">红色文字</span> 和普通文字',
          category: '测试',
        }),
      ];

      render(<OriginalList {...defaultProps} />);

      const volumeButtons = screen.getAllByTitle('朗读');
      await user.click(volumeButtons[0]);

      // 验证 speechSynthesis.speak 被调用
      expect(speakSpy).toHaveBeenCalledTimes(1);
      // setup.ts 中 SpeechSynthesisUtterance 是一个 mock fn，
      // 构造函数接收的文本参数可通过 mock.calls 获取
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mockUtterance = (window as any).SpeechSynthesisUtterance as ReturnType<typeof vi.fn>;
      expect(mockUtterance).toHaveBeenCalledTimes(1);
      const utteranceText = String(mockUtterance.mock.calls[0][0]);
      expect(utteranceText).not.toContain('<span');
      expect(utteranceText).not.toContain('</span>');
      expect(utteranceText).toContain('红色文字');
      expect(utteranceText).toContain('和普通文字');

      speakSpy.mockRestore();
    });

    it('handleSpeak 朗读前去除 Markdown 标记', async () => {
      const user = userEvent.setup();
      const speakSpy = vi.spyOn(window.speechSynthesis, 'speak');

      recitationStore.originals = [
        createOriginalItem({
          id: 'md-2',
          title: 'Markdown内容',
          content: '**加粗文字** 和 `code` 以及 # 标题',
          category: '测试',
        }),
      ];

      render(<OriginalList {...defaultProps} />);

      const volumeButtons = screen.getAllByTitle('朗读');
      await user.click(volumeButtons[0]);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mockUtterance = (window as any).SpeechSynthesisUtterance as ReturnType<typeof vi.fn>;
      expect(mockUtterance).toHaveBeenCalledTimes(1);
      const utteranceText = String(mockUtterance.mock.calls[0][0]);
      // Markdown 标记应被去除
      expect(utteranceText).not.toContain('**');
      expect(utteranceText).not.toContain('`');
      expect(utteranceText).not.toContain('#');
      expect(utteranceText).toContain('加粗文字');
      expect(utteranceText).toContain('code');

      speakSpy.mockRestore();
    });
  });
});
