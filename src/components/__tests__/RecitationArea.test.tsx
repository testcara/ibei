import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RecitationArea } from '../RecitationArea';
import { createMockRecitationStore } from '../../test/mocks';

const recitationStore = createMockRecitationStore();

vi.mock('../../store/recitationStore', () => ({
  useRecitationStore: (selector?: (state: typeof recitationStore) => unknown) => {
    if (typeof selector === 'function') return selector(recitationStore);
    return recitationStore;
  },
}));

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
    localStorage.clear();
    recitationStore.original = '';
    recitationStore.recitation = '';
    recitationStore.isReciting = false;
    recitationStore.isEvaluating = false;
    recitationStore.error = null;
    recitationStore.evaluation = null;
    recitationStore.attempts = [];

    recitationStore.startReciting.mockImplementation(() => {
      recitationStore.isReciting = true;
    });
  });

  describe('基础渲染', () => {
    it('渲染"我的背诵"标题', () => {
      render(<RecitationArea />);
      expect(screen.getByText('我的背诵')).toBeInTheDocument();
    });

    it('渲染语音识别模式切换按钮', () => {
      render(<RecitationArea />);
      expect(screen.getByText('中文')).toBeInTheDocument();
    });

    it('渲染 textarea 输入框', () => {
      render(<RecitationArea />);
      expect(screen.getByPlaceholderText('请输入你的背诵内容...')).toBeInTheDocument();
    });

    it('显示浏览器内置语音识别提示', () => {
      render(<RecitationArea />);
      expect(screen.getByText(/使用浏览器内置语音识别/)).toBeInTheDocument();
    });

    it('非背诵状态下显示"开始背诵"按钮', () => {
      recitationStore.original = '床前明月光';
      render(<RecitationArea />);
      expect(screen.getByRole('button', { name: /开始背诵/ })).toBeInTheDocument();
    });
  });

  describe('模式切换菜单', () => {
    it('点击模式按钮只显示中文和英文识别', async () => {
      const user = userEvent.setup();
      render(<RecitationArea />);

      const modeButton = screen.getByText('中文').closest('button');
      await user.click(modeButton!);

      expect(screen.getByText('中文识别')).toBeInTheDocument();
      expect(screen.getByText('英文识别')).toBeInTheDocument();
      expect(screen.queryByText('远端识别')).not.toBeInTheDocument();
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
  });
});
