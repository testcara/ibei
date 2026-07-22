import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SpeechApiConfigModal } from '../SpeechApiConfigModal';

// ============================================================
// Mock speechRecognition 模块
// ============================================================
const mockGetRemoteSpeechConfig = vi.fn();
const mockSaveRemoteSpeechConfig = vi.fn();

vi.mock('../../utils/speechRecognition', () => ({
  getRemoteSpeechConfig: () => mockGetRemoteSpeechConfig(),
  saveRemoteSpeechConfig: (url: string, key: string, model: string) => mockSaveRemoteSpeechConfig(url, key, model),
}));

describe('SpeechApiConfigModal', () => {
  const onClose = vi.fn();
  const onSaved = vi.fn();

  const defaultProps = {
    isOpen: true,
    onClose,
    onSaved,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    // 默认返回空配置
    mockGetRemoteSpeechConfig.mockReturnValue({ apiUrl: '', apiKey: '', model: 'whisper-1' });
  });

  // ============================================================
  // 渲染控制
  // ============================================================
  describe('渲染控制', () => {
    it('isOpen=false 时组件不渲染任何内容', () => {
      const { container } = render(
        <SpeechApiConfigModal {...defaultProps} isOpen={false} />
      );

      expect(container.innerHTML).toBe('');
    });

    it('isOpen=true 时显示弹窗标题', () => {
      render(<SpeechApiConfigModal {...defaultProps} />);

      expect(screen.getByText('远端语音识别配置')).toBeInTheDocument();
    });

    it('isOpen=true 时显示 API 地址输入框', () => {
      render(<SpeechApiConfigModal {...defaultProps} />);

      // type="url" 的输入框
      const urlInput = screen.getByPlaceholderText('https://api.openai.com/v1/audio/transcriptions');
      expect(urlInput).toBeInTheDocument();
      expect(urlInput).toHaveAttribute('type', 'url');
    });

    it('isOpen=true 时显示 API 密钥输入框', () => {
      render(<SpeechApiConfigModal {...defaultProps} />);

      const keyInput = screen.getByPlaceholderText('sk-...');
      expect(keyInput).toBeInTheDocument();
      expect(keyInput).toHaveAttribute('type', 'password');
    });

    it('isOpen=true 时显示"保存配置"按钮', () => {
      render(<SpeechApiConfigModal {...defaultProps} />);

      expect(screen.getByRole('button', { name: '保存配置' })).toBeInTheDocument();
    });

    it('isOpen=true 时显示"取消"按钮', () => {
      render(<SpeechApiConfigModal {...defaultProps} />);

      expect(screen.getByRole('button', { name: '取消' })).toBeInTheDocument();
    });

    it('isOpen=true 时显示 .env 提示文案', () => {
      render(<SpeechApiConfigModal {...defaultProps} />);

      expect(screen.getByText(/可以在项目根目录/)).toBeInTheDocument();
      expect(screen.getByText(/VITE_SPEECH_API_URL/)).toBeInTheDocument();
      expect(screen.getByText(/VITE_SPEECH_API_KEY/)).toBeInTheDocument();
    });
  });

  // ============================================================
  // 保存按钮 disabled 逻辑
  // ============================================================
  describe('保存按钮 disabled 状态', () => {
    it('API URL 为空时"保存配置"按钮 disabled', () => {
      mockGetRemoteSpeechConfig.mockReturnValue({ apiUrl: '', apiKey: '', model: 'whisper-1' });
      render(<SpeechApiConfigModal {...defaultProps} />);

      const saveButton = screen.getByRole('button', { name: '保存配置' });
      expect(saveButton).toBeDisabled();
    });

    it('API URL 有值时"保存配置"按钮可点击', () => {
      mockGetRemoteSpeechConfig.mockReturnValue({
        apiUrl: 'https://api.example.com',
        apiKey: '',
        model: 'whisper-1',
      });
      render(<SpeechApiConfigModal {...defaultProps} />);

      const saveButton = screen.getByRole('button', { name: '保存配置' });
      expect(saveButton).not.toBeDisabled();
    });

    it('用户手动输入 API URL 后按钮变为可点击', async () => {
      const user = userEvent.setup();
      render(<SpeechApiConfigModal {...defaultProps} />);

      const saveButton = screen.getByRole('button', { name: '保存配置' });
      expect(saveButton).toBeDisabled();

      const urlInput = screen.getByPlaceholderText('https://api.openai.com/v1/audio/transcriptions');
      await user.type(urlInput, 'https://my-api.example.com');

      // 输入后按钮应变为可点击
      expect(saveButton).not.toBeDisabled();
    });
  });

  // ============================================================
  // 保存交互
  // ============================================================
  describe('保存交互', () => {
    it('点击"保存配置"后调用 saveRemoteSpeechConfig 并触发 onSaved', async () => {
      const user = userEvent.setup();
      render(<SpeechApiConfigModal {...defaultProps} />);

      const urlInput = screen.getByPlaceholderText('https://api.openai.com/v1/audio/transcriptions');
      const keyInput = screen.getByPlaceholderText('sk-...');

      await user.type(urlInput, 'https://my-api.example.com');
      await user.type(keyInput, 'my-secret-key');

      const saveButton = screen.getByRole('button', { name: '保存配置' });
      await user.click(saveButton);

      expect(mockSaveRemoteSpeechConfig).toHaveBeenCalledWith(
        'https://my-api.example.com',
        'my-secret-key',
        'whisper-1'
      );
      expect(onSaved).toHaveBeenCalledTimes(1);
    });

    it('保存成功后按钮文字变为"已保存"', async () => {
      const user = userEvent.setup();
      render(<SpeechApiConfigModal {...defaultProps} />);

      const urlInput = screen.getByPlaceholderText('https://api.openai.com/v1/audio/transcriptions');
      await user.type(urlInput, 'https://my-api.example.com');

      const saveButton = screen.getByRole('button', { name: '保存配置' });
      await user.click(saveButton);

      // 按钮文字应变为"已保存"
      expect(screen.getByRole('button', { name: '已保存' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: '保存配置' })).not.toBeInTheDocument();
    });

    it('API URL 为空时点击按钮不触发保存', async () => {
      const user = userEvent.setup();
      render(<SpeechApiConfigModal {...defaultProps} />);

      const saveButton = screen.getByRole('button', { name: '保存配置' });
      expect(saveButton).toBeDisabled();

      // 即使尝试点击，disabled 按钮不应触发
      await user.click(saveButton);

      expect(mockSaveRemoteSpeechConfig).not.toHaveBeenCalled();
      expect(onSaved).not.toHaveBeenCalled();
    });

    it('保存时传入自定义模型名称', async () => {
      const user = userEvent.setup();
      render(<SpeechApiConfigModal {...defaultProps} />);

      const urlInput = screen.getByPlaceholderText('https://api.openai.com/v1/audio/transcriptions');
      const keyInput = screen.getByPlaceholderText('sk-...');
      const modelInput = screen.getByPlaceholderText('whisper-1');

      await user.type(urlInput, 'https://groq.example.com');
      await user.type(keyInput, 'groq-key');
      await user.clear(modelInput);
      await user.type(modelInput, 'whisper-large-v3');

      const saveButton = screen.getByRole('button', { name: '保存配置' });
      await user.click(saveButton);

      expect(mockSaveRemoteSpeechConfig).toHaveBeenCalledWith(
        'https://groq.example.com',
        'groq-key',
        'whisper-large-v3'
      );
      expect(onSaved).toHaveBeenCalledTimes(1);
    });
  });

  // ============================================================
  // 取消交互
  // ============================================================
  describe('取消交互', () => {
    it('点击"取消"按钮调用 onClose', async () => {
      const user = userEvent.setup();
      render(<SpeechApiConfigModal {...defaultProps} />);

      const cancelButton = screen.getByRole('button', { name: '取消' });
      await user.click(cancelButton);

      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('点击背景遮罩调用 onClose', async () => {
      const user = userEvent.setup();
      render(<SpeechApiConfigModal {...defaultProps} />);

      // 背景遮罩是第一个绝对定位的 div（在弹窗主体外）
      // 它是带有 backdrop-blur-sm 类的元素
      const overlay = document.querySelector('.backdrop-blur-sm');
      expect(overlay).toBeInTheDocument();
      await user.click(overlay!);

      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('点击关闭按钮（X 图标）调用 onClose', async () => {
      const user = userEvent.setup();
      render(<SpeechApiConfigModal {...defaultProps} />);

      // 找到 X 按钮（header 中的关闭按钮）
      const buttons = screen.getAllByRole('button');
      // 第一个 button 是 X 关闭按钮（在 header 中）
      const closeButton = buttons[0];
      await user.click(closeButton);

      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  // ============================================================
  // 输入框初始值
  // ============================================================
  describe('输入框初始值', () => {
    it('从 getRemoteSpeechConfig 读取已有值初始化输入框', () => {
      mockGetRemoteSpeechConfig.mockReturnValue({
        apiUrl: 'https://existing-api.example.com',
        apiKey: 'existing-key',
        model: 'existing-model',
      });

      render(<SpeechApiConfigModal {...defaultProps} />);

      const urlInput = screen.getByPlaceholderText(
        'https://api.openai.com/v1/audio/transcriptions'
      ) as HTMLInputElement;
      const keyInput = screen.getByPlaceholderText('sk-...') as HTMLInputElement;

      expect(urlInput.value).toBe('https://existing-api.example.com');
      expect(keyInput.value).toBe('existing-key');

      const modelInput = screen.getByPlaceholderText('whisper-1') as HTMLInputElement;
      expect(modelInput.value).toBe('existing-model');
    });

    it('配置为空时输入框初始值为空字符串', () => {
      mockGetRemoteSpeechConfig.mockReturnValue({ apiUrl: '', apiKey: '', model: 'whisper-1' });

      render(<SpeechApiConfigModal {...defaultProps} />);

      const urlInput = screen.getByPlaceholderText(
        'https://api.openai.com/v1/audio/transcriptions'
      ) as HTMLInputElement;
      const keyInput = screen.getByPlaceholderText('sk-...') as HTMLInputElement;

      expect(urlInput.value).toBe('');
      expect(keyInput.value).toBe('');
    });

    it('仅 apiUrl 有值时正确初始化', () => {
      mockGetRemoteSpeechConfig.mockReturnValue({
        apiUrl: 'https://partial.example.com',
        apiKey: '',
        model: 'whisper-1',
      });

      render(<SpeechApiConfigModal {...defaultProps} />);

      const urlInput = screen.getByPlaceholderText(
        'https://api.openai.com/v1/audio/transcriptions'
      ) as HTMLInputElement;
      const keyInput = screen.getByPlaceholderText('sk-...') as HTMLInputElement;

      expect(urlInput.value).toBe('https://partial.example.com');
      expect(keyInput.value).toBe('');
    });
  });

  // ============================================================
  // 输入框用户交互
  // ============================================================
  describe('输入框用户交互', () => {
    it('用户可修改 API URL 输入框内容', async () => {
      const user = userEvent.setup();
      render(<SpeechApiConfigModal {...defaultProps} />);

      const urlInput = screen.getByPlaceholderText(
        'https://api.openai.com/v1/audio/transcriptions'
      ) as HTMLInputElement;

      await user.clear(urlInput);
      await user.type(urlInput, 'https://new-api.example.com');

      expect(urlInput.value).toBe('https://new-api.example.com');
    });

    it('用户可修改 API Key 输入框内容', async () => {
      const user = userEvent.setup();
      render(<SpeechApiConfigModal {...defaultProps} />);

      const keyInput = screen.getByPlaceholderText('sk-...') as HTMLInputElement;

      await user.clear(keyInput);
      await user.type(keyInput, 'sk-new-key');

      expect(keyInput.value).toBe('sk-new-key');
    });

    it('用户可修改模型名称输入框内容', async () => {
      const user = userEvent.setup();
      render(<SpeechApiConfigModal {...defaultProps} />);

      const modelInput = screen.getByPlaceholderText('whisper-1') as HTMLInputElement;

      await user.clear(modelInput);
      await user.type(modelInput, 'whisper-large-v3');

      expect(modelInput.value).toBe('whisper-large-v3');
    });
  });

  // ============================================================
  // 边界情况
  // ============================================================
  describe('边界情况', () => {
    it('快速切换 isOpen 不崩溃', () => {
      const { rerender, container } = render(
        <SpeechApiConfigModal {...defaultProps} isOpen={false} />
      );
      expect(container.innerHTML).toBe('');

      rerender(<SpeechApiConfigModal {...defaultProps} isOpen={true} />);
      expect(screen.getByText('远端语音识别配置')).toBeInTheDocument();

      rerender(<SpeechApiConfigModal {...defaultProps} isOpen={false} />);
      expect(container.innerHTML).toBe('');
    });

    it('保存成功后按钮文字变为"已保存"并可再次点击保存', async () => {
      const user = userEvent.setup();
      render(<SpeechApiConfigModal {...defaultProps} />);

      const urlInput = screen.getByPlaceholderText('https://api.openai.com/v1/audio/transcriptions');
      await user.type(urlInput, 'https://api.example.com');

      const saveButton = screen.getByRole('button', { name: '保存配置' });
      await user.click(saveButton);

      // 保存后按钮变为"已保存"
      expect(screen.getByRole('button', { name: '已保存' })).toBeInTheDocument();
      expect(mockSaveRemoteSpeechConfig).toHaveBeenCalledTimes(1);
      expect(onSaved).toHaveBeenCalledTimes(1);

      // 再次点击"已保存"按钮仍可触发保存（handleSave 不阻止重复保存）
      const savedButton = screen.getByRole('button', { name: '已保存' });
      await user.click(savedButton);

      expect(mockSaveRemoteSpeechConfig).toHaveBeenCalledTimes(2);
      expect(onSaved).toHaveBeenCalledTimes(2);
    });
  });
});
