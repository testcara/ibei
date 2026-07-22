import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RecitationArea } from '../RecitationArea';
import { createMockRecitationStore } from '../../test/mocks';

// ============================================================
// Mock store
// ============================================================
const recitationStore = createMockRecitationStore();

vi.mock('../../store/recitationStore', () => ({
  useRecitationStore: (selector?: (state: typeof recitationStore) => unknown) => {
    if (typeof selector === 'function') return selector(recitationStore);
    return recitationStore;
  },
}));

// ============================================================
// Mock speechRecognition 模块
// ============================================================
const mockIsRemoteSpeechConfigured = vi.fn();
const mockGetRemoteSpeechConfig = vi.fn();
const mockSaveRemoteSpeechConfig = vi.fn();

vi.mock('../../utils/speechRecognition', async () => {
  const actual = await vi.importActual('../../utils/speechRecognition');
  return {
    ...(actual as object),
    isRemoteSpeechConfigured: () => mockIsRemoteSpeechConfigured(),
    getRemoteSpeechConfig: () => mockGetRemoteSpeechConfig(),
    saveRemoteSpeechConfig: (url: string, key: string) => mockSaveRemoteSpeechConfig(url, key),
  };
});

// ============================================================
// Mock SpeechApiConfigModal
// ============================================================
vi.mock('../SpeechApiConfigModal', () => ({
  SpeechApiConfigModal: ({ isOpen, onClose, onSaved }: {
    isOpen: boolean;
    onClose: () => void;
    onSaved: () => void;
  }) => {
    if (!isOpen) return null;
    return (
      <div data-testid="api-config-modal">
        <button data-testid="modal-close" onClick={onClose}>关闭</button>
        <button data-testid="modal-save" onClick={onSaved}>保存</button>
      </div>
    );
  },
}));

// ============================================================
// Mock 其他依赖
// ============================================================
vi.mock('../../utils/speechCorrection', () => ({
  smartCorrectTranscript: vi.fn((text: string) => ({ text, corrections: [] })),
  phoneticCorrectEnglish: vi.fn((text: string) => text),
  analyzeRecognitionResult: vi.fn(() => ({ scores: { total: 80 }, grade: 'B' })),
  formatAnalysisResult: vi.fn(() => '分析结果'),
}));

vi.mock('../../utils/smartRecitation', () => ({
  rhythmAnalyzer: {
    startSession: vi.fn(),
    onResult: vi.fn(),
    recordAudioPause: vi.fn(),
    getMetrics: vi.fn(() => ({
      totalDuration: 10,
      averageSpeed: 150,
      pauseCount: 3,
      rhythmScore: 75,
    })),
    getRhythmFeedback: vi.fn(() => '节奏不错！'),
  },
}));

describe('RecitationArea', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    recitationStore.original = '';
    recitationStore.recitation = '';
    recitationStore.isReciting = false;
    recitationStore.isEvaluating = false;
    recitationStore.error = null;
    recitationStore.evaluation = null;
    recitationStore.attempts = [];

    // 确保 startReciting 默认行为是更新 isReciting
    recitationStore.startReciting.mockImplementation(() => {
      recitationStore.isReciting = true;
    });

    // 默认：远端未配置
    mockIsRemoteSpeechConfigured.mockReturnValue(false);
    mockGetRemoteSpeechConfig.mockReturnValue({ apiUrl: '', apiKey: '' });
  });

  // ============================================================
  // 基础渲染
  // ============================================================
  describe('基础渲染', () => {
    it('渲染"我的背诵"标题', () => {
      render(<RecitationArea />);
      expect(screen.getByText('我的背诵')).toBeInTheDocument();
    });

    it('渲染语音识别模式切换按钮', () => {
      render(<RecitationArea />);
      // 默认模式是 chinese，显示"中文"
      expect(screen.getByText('中文')).toBeInTheDocument();
    });

    it('渲染 textarea 输入框', () => {
      render(<RecitationArea />);
      expect(screen.getByPlaceholderText('请输入你的背诵内容...')).toBeInTheDocument();
    });

    it('非背诵状态下显示"开始背诵"按钮', () => {
      recitationStore.original = '床前明月光';
      render(<RecitationArea />);
      expect(screen.getByRole('button', { name: /开始背诵/ })).toBeInTheDocument();
    });
  });

  // ============================================================
  // 远端模式 - 信息提示区域
  // ============================================================
  describe('远端模式信息提示', () => {
    it('非远端模式下显示"使用浏览器内置语音识别"', () => {
      render(<RecitationArea />);

      // 默认 speechMode 是 chinese，不是 remote
      // 文本为 "使用浏览器内置语音识别（中文），无需后端服务，支持实时识别。"
      expect(screen.getByText(/使用浏览器内置语音识别/)).toBeInTheDocument();
    });

    it('切换到远端模式且未配置时显示"点击此处配置"按钮', async () => {
      const user = userEvent.setup();
      mockIsRemoteSpeechConfigured.mockReturnValue(false);

      render(<RecitationArea />);

      // 打开模式菜单
      const modeButton = screen.getByText('中文').closest('button');
      expect(modeButton).toBeInTheDocument();
      await user.click(modeButton!);

      // 点击"远端识别"
      const remoteOption = screen.getByText('远端识别');
      await user.click(remoteOption);

      // 现在 speechMode 变为 remote
      // 应显示"点击此处配置"
      await waitFor(() => {
        expect(screen.getByText('点击此处配置')).toBeInTheDocument();
      });
    });

    it('切换到远端模式且已配置时显示"修改配置"按钮', async () => {
      const user = userEvent.setup();
      mockIsRemoteSpeechConfigured.mockReturnValue(true);

      render(<RecitationArea />);

      // 打开模式菜单并切换到远端
      const modeButton = screen.getByText('中文').closest('button');
      await user.click(modeButton!);

      const remoteOption = screen.getByText('远端识别');
      await user.click(remoteOption);

      await waitFor(() => {
        expect(screen.getByText('远端模式已配置')).toBeInTheDocument();
        expect(screen.getByText('修改配置')).toBeInTheDocument();
      });
    });

    it('远端模式下提示文案包含"第三方 API"', async () => {
      const user = userEvent.setup();
      mockIsRemoteSpeechConfigured.mockReturnValue(false);

      render(<RecitationArea />);

      const modeButton = screen.getByText('中文').closest('button');
      await user.click(modeButton!);
      await user.click(screen.getByText('远端识别'));

      await waitFor(() => {
        expect(screen.getByText(/使用第三方 API 进行语音识别/)).toBeInTheDocument();
      });
    });
  });

  // ============================================================
  // 远端模式 - 弹窗交互
  // ============================================================
  describe('SpeechApiConfigModal 弹窗交互', () => {
    it('点击"点击此处配置"打开 SpeechApiConfigModal', async () => {
      const user = userEvent.setup();
      mockIsRemoteSpeechConfigured.mockReturnValue(false);

      render(<RecitationArea />);

      // 切换到远端模式
      const modeButton = screen.getByText('中文').closest('button');
      await user.click(modeButton!);
      await user.click(screen.getByText('远端识别'));

      // 点击"点击此处配置"
      await waitFor(() => {
        expect(screen.getByText('点击此处配置')).toBeInTheDocument();
      });
      await user.click(screen.getByText('点击此处配置'));

      // 弹窗应出现
      expect(screen.getByTestId('api-config-modal')).toBeInTheDocument();
    });

    it('点击"修改配置"打开 SpeechApiConfigModal', async () => {
      const user = userEvent.setup();
      mockIsRemoteSpeechConfigured.mockReturnValue(true);

      render(<RecitationArea />);

      // 切换到远端模式
      const modeButton = screen.getByText('中文').closest('button');
      await user.click(modeButton!);
      await user.click(screen.getByText('远端识别'));

      await waitFor(() => {
        expect(screen.getByText('修改配置')).toBeInTheDocument();
      });
      await user.click(screen.getByText('修改配置'));

      expect(screen.getByTestId('api-config-modal')).toBeInTheDocument();
    });

    it('弹窗 onClose 时关闭弹窗', async () => {
      const user = userEvent.setup();
      mockIsRemoteSpeechConfigured.mockReturnValue(false);

      render(<RecitationArea />);

      // 切换到远端模式
      const modeButton = screen.getByText('中文').closest('button');
      await user.click(modeButton!);
      await user.click(screen.getByText('远端识别'));

      await waitFor(() => {
        expect(screen.getByText('点击此处配置')).toBeInTheDocument();
      });
      await user.click(screen.getByText('点击此处配置'));

      expect(screen.getByTestId('api-config-modal')).toBeInTheDocument();

      // 关闭弹窗
      await user.click(screen.getByTestId('modal-close'));

      // 弹窗应消失
      expect(screen.queryByTestId('api-config-modal')).not.toBeInTheDocument();
    });

    it('弹窗 onSaved 后关闭弹窗', async () => {
      const user = userEvent.setup();
      mockIsRemoteSpeechConfigured.mockReturnValue(false);

      render(<RecitationArea />);

      // 切换到远端模式
      const modeButton = screen.getByText('中文').closest('button');
      await user.click(modeButton!);
      await user.click(screen.getByText('远端识别'));

      await waitFor(() => {
        expect(screen.getByText('点击此处配置')).toBeInTheDocument();
      });
      await user.click(screen.getByText('点击此处配置'));

      expect(screen.getByTestId('api-config-modal')).toBeInTheDocument();

      // 模拟保存
      await user.click(screen.getByTestId('modal-save'));

      // 弹窗应消失
      expect(screen.queryByTestId('api-config-modal')).not.toBeInTheDocument();
    });

    it('保存配置后提示文案切换为"远端模式已配置"', async () => {
      const user = userEvent.setup();
      mockIsRemoteSpeechConfigured.mockReturnValue(false);

      render(<RecitationArea />);

      // 切换到远端模式
      const modeButton = screen.getByText('中文').closest('button');
      await user.click(modeButton!);
      await user.click(screen.getByText('远端识别'));

      await waitFor(() => {
        expect(screen.getByText('点击此处配置')).toBeInTheDocument();
      });

      // 打开弹窗并保存
      await user.click(screen.getByText('点击此处配置'));
      await user.click(screen.getByTestId('modal-save'));

      // 保存后 remoteConfigured 变为 true，提示文案应切换
      await waitFor(() => {
        expect(screen.getByText('远端模式已配置')).toBeInTheDocument();
        expect(screen.getByText('修改配置')).toBeInTheDocument();
      });
    });
  });

  // ============================================================
  // 模式切换菜单
  // ============================================================
  describe('模式切换菜单', () => {
    it('点击模式按钮显示下拉菜单', async () => {
      const user = userEvent.setup();
      render(<RecitationArea />);

      const modeButton = screen.getByText('中文').closest('button');
      await user.click(modeButton!);

      expect(screen.getByText('中文识别')).toBeInTheDocument();
      expect(screen.getByText('英文识别')).toBeInTheDocument();
      expect(screen.getByText('远端识别')).toBeInTheDocument();
    });

    it('切换到英文模式后显示对应标签', async () => {
      const user = userEvent.setup();
      render(<RecitationArea />);

      const modeButton = screen.getByText('中文').closest('button');
      await user.click(modeButton!);
      await user.click(screen.getByText('英文识别'));

      await waitFor(() => {
        expect(screen.getByText('英文')).toBeInTheDocument();
      });
    });
  });

  // ============================================================
  // 背诵状态
  // ============================================================
  describe('背诵状态', () => {
    it('背诵状态下显示录音按钮和背诵中标签', () => {
      recitationStore.isReciting = true;
      recitationStore.original = '床前明月光';

      render(<RecitationArea />);

      expect(screen.getByRole('button', { name: /开始录音/ })).toBeInTheDocument();
      expect(screen.getByText('背诵中')).toBeInTheDocument();
    });

    it('点击"开始背诵"调用 startReciting', async () => {
      const user = userEvent.setup();
      recitationStore.original = '床前明月光';

      render(<RecitationArea />);

      await user.click(screen.getByRole('button', { name: /开始背诵/ }));

      expect(recitationStore.startReciting).toHaveBeenCalledTimes(1);
    });

    it('背诵状态下 textarea placeholder 提示使用麦克风', () => {
      recitationStore.isReciting = true;
      render(<RecitationArea />);

      expect(
        screen.getByPlaceholderText('点击麦克风开始录音，说完后自动识别...')
      ).toBeInTheDocument();
    });
  });

  // ============================================================
  // 边界情况
  // ============================================================
  describe('边界情况', () => {
    it('original 为空时"开始背诵"按钮 disabled', () => {
      recitationStore.original = '';
      render(<RecitationArea />);

      expect(screen.getByRole('button', { name: /开始背诵/ })).toBeDisabled();
    });

    it('original 有值时"开始背诵"按钮可点击', () => {
      recitationStore.original = '床前明月光';
      render(<RecitationArea />);

      expect(screen.getByRole('button', { name: /开始背诵/ })).not.toBeDisabled();
    });

    it('组件挂载时调用 isRemoteSpeechConfigured 初始化 remoteConfigured', () => {
      mockIsRemoteSpeechConfigured.mockReturnValue(true);

      render(<RecitationArea />);

      expect(mockIsRemoteSpeechConfigured).toHaveBeenCalled();
    });
  });
});
