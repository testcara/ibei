/**
 * 语音识别服务
 * 支持三种模式：
 * 1. 中文 (zh-CN) - 使用浏览器 Web Speech API
 * 2. 英文 (en-US) - 使用浏览器 Web Speech API
 * 3. 远端 - 使用第三方 API（如 OpenAI Whisper）
 *
 * 优先使用 Web Speech API，适用于中文/英文背诵场景
 * 远端模式作为备用，支持更复杂的识别需求
 */

export type SpeechMode = 'chinese' | 'english' | 'remote';

export interface SpeechRecognitionResult {
  text: string;
  isFinal: boolean;
  confidence: number;
}

export type SpeechRecognitionCallback = (result: SpeechRecognitionResult) => void;
export type SpeechErrorCallback = (error: string) => void;

// 浏览器 Web Speech API 类型定义
interface SpeechRecognitionEvent extends Event {
  results: SpeechRecognitionResultList;
  resultIndex: number;
}

interface SpeechRecognitionResultList {
  length: number;
  item(index: number): SpeechRecognitionResultItem;
  [index: number]: SpeechRecognitionResultItem;
}

interface SpeechRecognitionResultItem {
  isFinal: boolean;
  length: number;
  item(index: number): SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionErrorEvent extends Event {
  error: string;
  message: string;
}

interface SpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: ((event: Event) => void) | null;
  onstart: ((event: Event) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

interface SpeechRecognitionConstructor {
  new (): SpeechRecognition;
}

// 检查浏览器是否支持 Web Speech API
function getSpeechRecognition(): SpeechRecognitionConstructor | null {
  return (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null;
}

export function isWebSpeechSupported(): boolean {
  return getSpeechRecognition() !== null;
}

// ============ 本地 Web Speech API 实现 ============

class WebSpeechRecognitionService {
  private recognition: SpeechRecognition | null = null;
  private mode: SpeechMode = 'chinese';
  private onResult: SpeechRecognitionCallback | null = null;
  private onError: SpeechErrorCallback | null = null;
  private isListening = false;

  constructor(mode: SpeechMode) {
    this.mode = mode;
  }

  start(
    onResult: SpeechRecognitionCallback,
    onError: SpeechErrorCallback
  ): void {
    const SpeechRecognitionCtor = getSpeechRecognition();
    if (!SpeechRecognitionCtor) {
      onError('当前浏览器不支持语音识别，请使用 Chrome、Edge 或 Safari 浏览器');
      return;
    }

    this.onResult = onResult;
    this.onError = onError;
    this.isListening = true;

    this.recognition = new SpeechRecognitionCtor();
    this.recognition.continuous = true;
    this.recognition.interimResults = true;
    this.recognition.maxAlternatives = 1;

    // 根据模式设置语言
    this.recognition.lang = this.mode === 'english' ? 'en-US' : 'zh-CN';

    this.recognition.onstart = () => {
      console.log('[Speech] 语音识别已启动');
    };

    this.recognition.onresult = (event: SpeechRecognitionEvent) => {
      let finalTranscript = '';
      let interimTranscript = '';
      let confidence = 1;

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result[0].transcript;
        confidence = result[0].confidence || 1;

        if (result.isFinal) {
          finalTranscript += transcript;
        } else {
          interimTranscript += transcript;
        }
      }

      // 发送最终结果
      if (finalTranscript) {
        onResult({
          text: finalTranscript,
          isFinal: true,
          confidence,
        });
      }

      // 发送中间结果（用于实时显示）
      if (interimTranscript) {
        onResult({
          text: interimTranscript,
          isFinal: false,
          confidence,
        });
      }
    };

    this.recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      console.error('[Speech] 识别错误:', event.error);
      // 忽略 "no-speech" 和 "aborted" 错误（用户主动停止时正常触发）
      if (event.error === 'no-speech' || event.error === 'aborted') {
        return;
      }
      const errorMessages: Record<string, string> = {
        'not-allowed': '麦克风权限被拒绝，请检查浏览器权限设置',
        'audio-capture': '无法捕获音频，请检查麦克风是否正常',
        'network': '网络错误，请检查网络连接',
        'bad-grammar': '语法错误',
        'language-not-supported': '当前语言不支持',
      };
      onError(errorMessages[event.error] || `语音识别错误: ${event.error}`);
    };

    this.recognition.onend = () => {
      console.log('[Speech] 语音识别已结束');
      // 如果仍在监听状态（不是用户主动停止），则自动重启
      // 避免在 iOS Safari 中识别自动停止的问题
      if (this.isListening && this.recognition) {
        try {
          this.recognition.start();
        } catch (e) {
          // 可能已启动，忽略错误
        }
      }
    };

    try {
      this.recognition.start();
    } catch (e) {
      onError('启动语音识别失败，请重试');
    }
  }

  stop(): void {
    this.isListening = false;
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch (e) {
        // 忽略
      }
      this.recognition = null;
    }
  }
}

// ============ 远端 API 实现 ============

class RemoteSpeechRecognitionService {
  private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];
  private onResult: SpeechRecognitionCallback | null = null;
  private onError: SpeechErrorCallback | null = null;
  private apiUrl: string;
  private apiKey: string;
  private model: string;

  constructor() {
    const config = getRemoteSpeechConfig();
    this.apiUrl = config.apiUrl;
    this.apiKey = config.apiKey;
    this.model = config.model;
  }

  async start(
    onResult: SpeechRecognitionCallback,
    onError: SpeechErrorCallback
  ): Promise<void> {
    if (!this.apiUrl) {
      onError('远端语音识别 API 未配置，请在设置中配置 API URL');
      return;
    }

    this.onResult = onResult;
    this.onError = onError;
    this.audioChunks = [];

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.mediaRecorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });

      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          this.audioChunks.push(event.data);
        }
      };

      this.mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(this.audioChunks, { type: 'audio/webm' });
        await this.sendToRemote(audioBlob);
        // 停止所有轨道释放麦克风
        stream.getTracks().forEach((track) => track.stop());
      };

      this.mediaRecorder.onerror = () => {
        onError('录音设备出错');
        stream.getTracks().forEach((track) => track.stop());
      };

      this.mediaRecorder.start(1000); // 每秒收集一次数据
    } catch (e) {
      onError('无法访问麦克风，请检查权限设置');
    }
  }

  stop(): void {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    }
  }

  private async sendToRemote(audioBlob: Blob): Promise<void> {
    try {
      const formData = new FormData();
      formData.append('file', audioBlob, 'recording.webm');
      formData.append('model', this.model || 'whisper-1');

      const headers: Record<string, string> = {};
      if (this.apiKey) {
        headers['Authorization'] = `Bearer ${this.apiKey}`;
      }

      const response = await fetch(this.apiUrl, {
        method: 'POST',
        headers,
        body: formData,
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      const text = data.text || '';

      this.onResult?.({
        text,
        isFinal: true,
        confidence: 1,
      });
    } catch (e) {
      this.onError?.(e instanceof Error ? e.message : '远端识别失败');
    }
  }
}

// ============ 统一服务入口 ============

export class SpeechRecognitionService {
  private service: WebSpeechRecognitionService | RemoteSpeechRecognitionService | null = null;
  private mode: SpeechMode = 'chinese';

  constructor(mode: SpeechMode) {
    this.mode = mode;
  }

  setMode(mode: SpeechMode): void {
    this.mode = mode;
  }

  getMode(): SpeechMode {
    return this.mode;
  }

  start(
    onResult: SpeechRecognitionCallback,
    onError: SpeechErrorCallback
  ): void {
    // 停止之前的服务
    this.stop();

    if (this.mode === 'remote') {
      this.service = new RemoteSpeechRecognitionService();
      (this.service as RemoteSpeechRecognitionService).start(onResult, onError);
    } else {
      this.service = new WebSpeechRecognitionService(this.mode);
      (this.service as WebSpeechRecognitionService).start(onResult, onError);
    }
  }

  stop(): void {
    if (this.service) {
      this.service.stop();
      this.service = null;
    }
  }

  isRunning(): boolean {
    return this.service !== null;
  }
}

// 导出单例
let _speechService: SpeechRecognitionService | null = null;

export function getSpeechService(mode?: SpeechMode): SpeechRecognitionService {
  if (!_speechService) {
    _speechService = new SpeechRecognitionService(mode || 'chinese');
  } else if (mode) {
    _speechService.setMode(mode);
  }
  return _speechService;
}

export function getDefaultSpeechMode(): SpeechMode {
  const saved = localStorage.getItem('speech_mode') as SpeechMode | null;
  return saved || 'chinese';
}

export function saveSpeechMode(mode: SpeechMode): void {
  localStorage.setItem('speech_mode', mode);
}

export function getSpeechModeLabel(mode: SpeechMode): string {
  const labels: Record<SpeechMode, string> = {
    chinese: '中文',
    english: '英文',
    remote: '远端',
  };
  return labels[mode];
}

export interface RemoteSpeechConfig {
  apiUrl: string;
  apiKey: string;
  model: string;
}

const DEFAULT_REMOTE_MODEL = 'whisper-1';

/**
 * 获取远端语音识别配置
 * 优先级：.env 环境变量 > localStorage 手动配置 > 默认值
 */
export function getRemoteSpeechConfig(): RemoteSpeechConfig {
  const envUrl = import.meta.env.VITE_SPEECH_API_URL as string | undefined;
  const envKey = import.meta.env.VITE_SPEECH_API_KEY as string | undefined;
  const envModel = import.meta.env.VITE_SPEECH_API_MODEL as string | undefined;

  return {
    apiUrl: (envUrl && envUrl.trim()) || localStorage.getItem('remote_speech_api_url') || '',
    apiKey: (envKey && envKey.trim()) || localStorage.getItem('remote_speech_api_key') || '',
    model:
      (envModel && envModel.trim()) ||
      localStorage.getItem('remote_speech_api_model') ||
      DEFAULT_REMOTE_MODEL,
  };
}

/**
 * 检查远端语音识别是否已配置（至少需要 API URL）
 */
export function isRemoteSpeechConfigured(): boolean {
  const config = getRemoteSpeechConfig();
  return config.apiUrl.trim().length > 0;
}

/**
 * 保存远端语音识别配置到 localStorage（页面内弹窗使用）
 */
export function saveRemoteSpeechConfig(apiUrl: string, apiKey: string, model: string): void {
  localStorage.setItem('remote_speech_api_url', apiUrl.trim());
  if (apiKey.trim()) {
    localStorage.setItem('remote_speech_api_key', apiKey.trim());
  } else {
    localStorage.removeItem('remote_speech_api_key');
  }
  if (model.trim()) {
    localStorage.setItem('remote_speech_api_model', model.trim());
  } else {
    localStorage.removeItem('remote_speech_api_model');
  }
}
