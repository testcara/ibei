/**
 * 语音识别服务
 * 仅使用浏览器内置 Web Speech API，支持中文 (zh-CN) 和英文 (en-US)。
 * 无需后端服务或第三方 API。
 */

export type SpeechMode = 'chinese' | 'english';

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
  processLocally?: boolean;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: ((event: Event) => void) | null;
  onstart: ((event: Event) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechLanguageAvailability = 'available' | 'downloading' | 'downloadable' | 'unavailable';

interface SpeechLanguageOptions {
  langs: string[];
  processLocally?: boolean;
  quality?: 'command' | 'dictation' | 'conversation';
}

interface SpeechRecognitionConstructor {
  new (): SpeechRecognition;
  available?: (options: SpeechLanguageOptions) => Promise<SpeechLanguageAvailability>;
  install?: (options: SpeechLanguageOptions) => Promise<boolean>;
}

type SpeechRecognitionWindow = Window & {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
};

function getSpeechRecognition(): SpeechRecognitionConstructor | null {
  const w = window as SpeechRecognitionWindow;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isWebSpeechSupported(): boolean {
  return getSpeechRecognition() !== null;
}

/**
 *  Firefox 等浏览器只提供本地识别，需要先下载语言包。
 *  先检查在线/本地是否可用；都不可用时尝试安装本地语言包。
 */
export async function ensureSpeechLanguage(
  lang: string,
  onProgress?: (message: string) => void
): Promise<{ ok: boolean; message?: string }> {
  const Ctor = getSpeechRecognition();
  if (!Ctor?.available || !Ctor.install) return { ok: true };

  const options: SpeechLanguageOptions = {
    langs: [lang],
    processLocally: true,
    quality: 'dictation',
  };

  try {
    const remoteOrLocal = await Ctor.available({ ...options, processLocally: false });
    if (remoteOrLocal === 'available') return { ok: true };

    const local = await Ctor.available(options);
    if (local === 'unavailable') {
      return { ok: false, message: `当前浏览器不支持 ${lang} 的语音识别语言包，请手动输入背诵内容` };
    }

    if (local === 'downloadable' || local === 'downloading') {
      onProgress?.(`正在下载 ${lang} 语音识别语言包，请稍候…`);
      const installed = await Ctor.install(options);
      if (!installed) {
        return { ok: false, message: `${lang} 语音包下载失败，请检查网络或稍后重试；也可以手动输入` };
      }
    }

    return { ok: true };
  } catch {
    return { ok: false, message: '检查语音识别语言包失败，请手动输入或稍后重试' };
  }
}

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
    this.recognition.lang = this.mode === 'english' ? 'en-US' : 'zh-CN';
    if (/Firefox\//i.test(navigator.userAgent) && 'processLocally' in this.recognition) {
      this.recognition.processLocally = true;
    }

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

      if (finalTranscript) {
        onResult({
          text: finalTranscript,
          isFinal: true,
          confidence,
        });
      }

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
      if (event.error === 'no-speech' || event.error === 'aborted') {
        return;
      }
      const errorMessages: Record<string, string> = {
        'not-allowed': '麦克风权限被拒绝，请检查浏览器权限设置',
        'audio-capture': '无法捕获音频，请检查麦克风是否正常',
        'network': '网络错误，请检查网络连接',
        'service-not-allowed': '语音识别语言包未安装或不可用，请手动输入或稍后重试',
        'bad-grammar': '语法错误',
        'language-not-supported': '当前语言不支持',
      };
      onError(errorMessages[event.error] || `语音识别错误: ${event.error}`);
    };

    this.recognition.onend = () => {
      console.log('[Speech] 语音识别已结束');
      // iOS Safari 等环境会自动停止识别，仍在监听时自动重启
      if (this.isListening && this.recognition) {
        try {
          this.recognition.start();
        } catch {
          // 可能已启动，忽略错误
        }
      }
    };

    try {
      this.recognition.start();
    } catch {
      onError('启动语音识别失败，请重试');
    }
  }

  stop(): void {
    this.isListening = false;
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // 忽略
      }
      this.recognition = null;
    }
  }
}

export class SpeechRecognitionService {
  private service: WebSpeechRecognitionService | null = null;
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
    this.stop();
    this.service = new WebSpeechRecognitionService(this.mode);
    this.service.start(onResult, onError);
  }

  stop(): void {
    this.service?.stop();
    this.service = null;
  }

  isRunning(): boolean {
    return this.service !== null;
  }
}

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
  return saved === 'chinese' || saved === 'english' ? saved : 'chinese';
}

export function saveSpeechMode(mode: SpeechMode): void {
  localStorage.setItem('speech_mode', mode);
}

export function getSpeechModeLabel(mode: SpeechMode): string {
  return mode === 'english' ? '英文' : '中文';
}
