import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, act, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { OriginalEditor } from '../OriginalEditor';

// ============================================================
// Mock lucide-react 图标
// ============================================================
vi.mock('lucide-react', () => ({
  X: () => <span data-testid="icon-x">×</span>,
  Save: () => <span data-testid="icon-save">💾</span>,
  ArrowLeft: () => <span data-testid="icon-arrow-left">←</span>,
  Plus: () => <span data-testid="icon-plus">+</span>,
  Trash2: () => <span data-testid="icon-trash">🗑</span>,
}));

// ============================================================
// Mock storageUtils
// ============================================================
const mockSaveOriginal = vi.fn();
const mockGenerateId = vi.fn(() => 'generated-id-123');
const mockGetAllCategories = vi.fn(() => ['诗词', '散文']);
const mockAddUserCategory = vi.fn();
const mockRemoveUserCategory = vi.fn();
const mockGetUserCategories = vi.fn(() => []);

vi.mock('../../utils/storageUtils', () => ({
  saveOriginal: (item: unknown) => mockSaveOriginal(item),
  generateId: () => mockGenerateId(),
  getAllCategories: () => mockGetAllCategories(),
  addUserCategory: (name: string) => mockAddUserCategory(name),
  removeUserCategory: (name: string) => mockRemoveUserCategory(name),
  getUserCategories: () => mockGetUserCategories(),
}));

// ============================================================
// Mock MarkdownContent
// ============================================================
vi.mock('../MarkdownContent', () => ({
  MarkdownContent: ({ content, className }: { content: string; className?: string }) => (
    <div data-testid="markdown-content" className={className}>
      {content}
    </div>
  ),
}));

describe('OriginalEditor', () => {
  const onClose = vi.fn();
  const onSave = vi.fn();

  const defaultProps = {
    isOpen: true,
    onClose,
    item: null,
    onSave,
    mode: 'page' as const,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetAllCategories.mockReturnValue(['诗词', '散文']);
  });

  // ========== 正常渲染 ==========
  describe('正常渲染', () => {
    it('显示标题输入框、分类选择、内容编辑区、保存/取消按钮', () => {
      render(<OriginalEditor {...defaultProps} />);

      expect(screen.getByPlaceholderText('给这段原文起个标题')).toBeInTheDocument();
      expect(screen.getByText('诗词')).toBeInTheDocument();
      expect(screen.getByText('散文')).toBeInTheDocument();
      expect(screen.getByPlaceholderText(/输入或粘贴要背诵的原文内容/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '保存' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '取消' })).toBeInTheDocument();
    });

    it('页面模式下显示返回列表按钮', () => {
      render(<OriginalEditor {...defaultProps} mode="page" />);
      expect(screen.getByText('返回列表')).toBeInTheDocument();
    });

    it('弹窗模式下不显示返回列表按钮', () => {
      render(<OriginalEditor {...defaultProps} mode="modal" />);
      expect(screen.queryByText('返回列表')).not.toBeInTheDocument();
    });
  });

  // ========== 工具栏按钮 ==========
  describe('工具栏按钮', () => {
    it('点击"加粗"在内容中插入 ** **', async () => {
      const user = userEvent.setup();
      render(<OriginalEditor {...defaultProps} />);

      const textarea = screen.getByPlaceholderText(/输入或粘贴要背诵的原文内容/);
      await user.type(textarea, 'test');

      const boldBtn = screen.getByTitle('加粗');
      await user.click(boldBtn);

      // 插入后内容应包含前后 **（因为 selectionStart === selectionEnd，before + after）
      expect(textarea).toHaveValue('test****');
    });

    it('点击"斜体"在内容中插入 * *', async () => {
      const user = userEvent.setup();
      render(<OriginalEditor {...defaultProps} />);

      const textarea = screen.getByPlaceholderText(/输入或粘贴要背诵的原文内容/);
      await user.type(textarea, 'test');

      const italicBtn = screen.getByTitle('斜体');
      await user.click(italicBtn);

      // 插入后内容应为 test**（因为 before='*' after='*'，空选区）
      expect(textarea).toHaveValue('test**');
    });

    it('点击"标题"在内容中插入 ## ', async () => {
      const user = userEvent.setup();
      render(<OriginalEditor {...defaultProps} />);

      const textarea = screen.getByPlaceholderText(/输入或粘贴要背诵的原文内容/);

      const headingBtn = screen.getByTitle('标题');
      await user.click(headingBtn);

      expect(textarea).toHaveValue('## ');
    });

    it('点击颜色按钮插入 <span style="color:...">...</span>', async () => {
      const user = userEvent.setup();
      render(<OriginalEditor {...defaultProps} />);

      const textarea = screen.getByPlaceholderText(/输入或粘贴要背诵的原文内容/);
      await user.type(textarea, 'test');

      // 颜色按钮通过 title="文字颜色" 和 style 定位
      const colorButtons = screen.getAllByTitle('文字颜色');
      expect(colorButtons.length).toBeGreaterThan(0);

      await user.click(colorButtons[0]);

      // 因为 after='</span>'，空选区会同时插入 before 和 after
      expect(textarea).toHaveValue('test<span style="color:#ef4444"></span>');
    });
  });

  // ========== 编辑/预览切换 ==========
  describe('编辑/预览切换', () => {
    it('点击"预览"显示 Markdown 渲染结果', async () => {
      const user = userEvent.setup();
      render(<OriginalEditor {...defaultProps} />);

      const textarea = screen.getByPlaceholderText(/输入或粘贴要背诵的原文内容/);
      await user.type(textarea, '**bold** text');

      const previewBtn = screen.getByRole('button', { name: '预览' });
      await user.click(previewBtn);

      // MarkdownContent 应被渲染
      await waitFor(() => {
        expect(screen.getByTestId('markdown-content')).toBeInTheDocument();
      });
      expect(screen.getByTestId('markdown-content')).toHaveTextContent('**bold** text');
    });

    it('点击"编辑"回到 textarea', async () => {
      const user = userEvent.setup();
      render(<OriginalEditor {...defaultProps} />);

      const textarea = screen.getByPlaceholderText(/输入或粘贴要背诵的原文内容/);
      await user.type(textarea, 'some content');

      // 先切换到预览
      const previewBtn = screen.getByRole('button', { name: '预览' });
      await user.click(previewBtn);

      await waitFor(() => {
        expect(screen.queryByPlaceholderText(/输入或粘贴要背诵的原文内容/)).not.toBeInTheDocument();
      });

      // 再切换回编辑 - label 区域内有两个"编辑"按钮（一个在 label 里，一个在工具栏上方）
      // 在预览模式下，工具栏被隐藏，只有一个"编辑"切换按钮
      const editBtn = screen.getByRole('button', { name: '编辑' });
      await user.click(editBtn);

      await waitFor(() => {
        expect(screen.getByPlaceholderText(/输入或粘贴要背诵的原文内容/)).toBeInTheDocument();
      });
    });
  });

  // ========== 字数统计 ==========
  describe('字数统计', () => {
    it('显示纯文本字数（去除 Markdown 标记和 HTML 标签）', async () => {
      const user = userEvent.setup();
      render(<OriginalEditor {...defaultProps} />);

      const textarea = screen.getByPlaceholderText(/输入或粘贴要背诵的原文内容/);
      // 直接设置值，避免 user.type 的逐字符输入导致中间状态字数变化
      await user.clear(textarea);
      await user.type(textarea, '**加粗** 和 <span>html</span>');

      // 等待输入完成
      await waitFor(() => {
        expect(textarea).toHaveValue('**加粗** 和 <span>html</span>');
      });

      // 纯文本应为：加粗 和 html（去除 ** 和 <span></span>，含空格）= 9 字
      const wordCount = screen.getByText(/\d+ 字/);
      expect(wordCount).toHaveTextContent('9 字');
    });

    it('空内容时字数显示 0', () => {
      render(<OriginalEditor {...defaultProps} />);
      const wordCount = screen.getByText(/\d+ 字/);
      expect(wordCount).toHaveTextContent('0 字');
    });
  });

  // ========== 保存 ==========
  describe('保存', () => {
    it('调用 saveOriginal 并触发 onSave', async () => {
      const user = userEvent.setup();
      render(<OriginalEditor {...defaultProps} />);

      const titleInput = screen.getByPlaceholderText('给这段原文起个标题');
      const textarea = screen.getByPlaceholderText(/输入或粘贴要背诵的原文内容/);

      await user.type(titleInput, '测试标题');
      await user.type(textarea, '测试内容');

      const saveBtn = screen.getByRole('button', { name: '保存' });
      await user.click(saveBtn);

      // 验证 setIsLoading(true) 被执行
      await waitFor(() => {
        expect(screen.getByText('保存中...')).toBeInTheDocument();
      }, { timeout: 1000 });

      // 等待 setTimeout 300ms 后执行
      await new Promise(r => setTimeout(r, 1000));

      expect(mockSaveOriginal).toHaveBeenCalledTimes(1);
      const savedItem = mockSaveOriginal.mock.calls[0][0];
      expect(savedItem.title).toBe('测试标题');
      expect(savedItem.content).toBe('测试内容');
      expect(savedItem.category).toBe('散文');
      expect(onSave).toHaveBeenCalledTimes(1);
    });

    it('空标题时显示错误提示', async () => {
      const user = userEvent.setup();
      render(<OriginalEditor {...defaultProps} />);

      const textarea = screen.getByPlaceholderText(/输入或粘贴要背诵的原文内容/);
      await user.type(textarea, '测试内容');

      await act(async () => {
        const saveBtn = screen.getByRole('button', { name: '保存' });
        await user.click(saveBtn);
      });

      expect(screen.getByText('请输入标题')).toBeInTheDocument();
      expect(mockSaveOriginal).not.toHaveBeenCalled();
    });

    it('空内容时显示错误提示', async () => {
      const user = userEvent.setup();
      render(<OriginalEditor {...defaultProps} />);

      const titleInput = screen.getByPlaceholderText('给这段原文起个标题');
      await user.type(titleInput, '测试标题');

      await act(async () => {
        const saveBtn = screen.getByRole('button', { name: '保存' });
        await user.click(saveBtn);
      });

      expect(screen.getByText('请输入原文内容')).toBeInTheDocument();
      expect(mockSaveOriginal).not.toHaveBeenCalled();
    });

    it('编辑现有 item 时保留原 id', async () => {
      const user = userEvent.setup();
      const existingItem = {
        id: 'existing-id',
        title: '原标题',
        content: '原内容',
        category: '诗词',
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
      };

      render(<OriginalEditor {...defaultProps} item={existingItem} />);

      const titleInput = screen.getByPlaceholderText('给这段原文起个标题');
      await user.clear(titleInput);
      await user.type(titleInput, '新标题');

      const form = titleInput.closest('form');
      expect(form).toBeTruthy();
      fireEvent.submit(form!);

      await waitFor(() => {
        expect(mockSaveOriginal).toHaveBeenCalledTimes(1);
      }, { timeout: 2000 });

      const savedItem = mockSaveOriginal.mock.calls[0][0];
      expect(savedItem.id).toBe('existing-id');
      expect(savedItem.title).toBe('新标题');
    });
  });

  // ========== 取消 ==========
  describe('取消', () => {
    it('点击取消触发 onClose', async () => {
      const user = userEvent.setup();
      render(<OriginalEditor {...defaultProps} />);

      const cancelBtn = screen.getByRole('button', { name: '取消' });
      await user.click(cancelBtn);

      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('页面模式下点击返回列表触发 onClose', async () => {
      const user = userEvent.setup();
      render(<OriginalEditor {...defaultProps} mode="page" />);

      const backBtn = screen.getByText('返回列表');
      await user.click(backBtn);

      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  // ========== isOpen 控制 ==========
  describe('isOpen 控制', () => {
    it('isOpen=false 时不渲染任何内容', () => {
      const { container } = render(<OriginalEditor {...defaultProps} isOpen={false} />);
      expect(container.firstChild).toBeNull();
    });
  });
});
