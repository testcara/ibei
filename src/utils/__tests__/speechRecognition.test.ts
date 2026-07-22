import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// ============================================================
// speechRecognition 工具函数测试
// ============================================================

// 因为模块顶层引用了 import.meta.env，需要在 import 之前 mock
// 使用 vi.stubEnv 在 beforeEach 中设置，模块会在 import 时读取

// 为了测试灵活性，我们在每个测试中通过动态导入 + vi.resetModules 来隔离
// 先声明导入变量
let getRemoteSpeechConfig: typeof import('../speechRecognition').getRemoteSpeechConfig;
let isRemoteSpeechConfigured: typeof import('../speechRecognition').isRemoteSpeechConfigured;
let saveRemoteSpeechConfig: typeof import('../speechRecognition').saveRemoteSpeechConfig;
let isWebSpeechSupported: typeof import('../speechRecognition').isWebSpeechSupported;
let getDefaultSpeechMode: typeof import('../speechRecognition').getDefaultSpeechMode;
let saveSpeechMode: typeof import('../speechRecognition').saveSpeechMode;
let getSpeechModeLabel: typeof import('../speechRecognition').getSpeechModeLabel;
let getSpeechService: typeof import('../speechRecognition').getSpeechService;
let SpeechRecognitionService: typeof import('../speechRecognition').SpeechRecognitionService;
let RemoteSpeechConfig: typeof import('../speechRecognition').RemoteSpeechConfig;

async function loadModule() {
  // 清除模块缓存，确保 env stub 生效
  vi.resetModules();
  const mod = await import('../speechRecognition');
  getRemoteSpeechConfig = mod.getRemoteSpeechConfig;
  isRemoteSpeechConfigured = mod.isRemoteSpeechConfigured;
  saveRemoteSpeechConfig = mod.saveRemoteSpeechConfig;
  isWebSpeechSupported = mod.isWebSpeechSupported;
  getDefaultSpeechMode = mod.getDefaultSpeechMode;
  saveSpeechMode = mod.saveSpeechMode;
  getSpeechModeLabel = mod.getSpeechModeLabel;
  getSpeechService = mod.getSpeechService;
  SpeechRecognitionService = mod.SpeechRecognitionService;
}

describe('speechRecognition', () => {
  beforeEach(() => {
    // 清理 localStorage（setup.ts 中的 beforeEach 会清理，但这里显式确认）
    localStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    // 清除 env stub
    vi.unstubAllEnvs();
  });

  // ============================================================
  // getRemoteSpeechConfig
  // ============================================================
  describe('getRemoteSpeechConfig', () => {
    it('环境变量有值时优先返回 env 值', async () => {
      vi.stubEnv('VITE_SPEECH_API_URL', 'https://env-api.example.com');
      vi.stubEnv('VITE_SPEECH_API_KEY', 'env-key-123');
      vi.stubEnv('VITE_SPEECH_API_MODEL', 'whisper-large-v3');
      // localStorage 也设值，确保 env 优先
      localStorage.setItem('remote_speech_api_url', 'https://local-api.example.com');
      localStorage.setItem('remote_speech_api_key', 'local-key-456');
      localStorage.setItem('remote_speech_api_model', 'whisper-local');

      await loadModule();

      const config = getRemoteSpeechConfig();
      expect(config.apiUrl).toBe('https://env-api.example.com');
      expect(config.apiKey).toBe('env-key-123');
      expect(config.model).toBe('whisper-large-v3');
    });

    it('环境变量为空时回退到 localStorage', async () => {
      // env 不设置（或为空字符串）
      vi.stubEnv('VITE_SPEECH_API_URL', '');
      vi.stubEnv('VITE_SPEECH_API_KEY', '');
      vi.stubEnv('VITE_SPEECH_API_MODEL', '');
      localStorage.setItem('remote_speech_api_url', 'https://local-api.example.com');
      localStorage.setItem('remote_speech_api_key', 'local-key-456');
      localStorage.setItem('remote_speech_api_model', 'whisper-local');

      await loadModule();

      const config = getRemoteSpeechConfig();
      expect(config.apiUrl).toBe('https://local-api.example.com');
      expect(config.apiKey).toBe('local-key-456');
      expect(config.model).toBe('whisper-local');
    });

    it('env 有 url 但无 key，key 回退到 localStorage', async () => {
      vi.stubEnv('VITE_SPEECH_API_URL', 'https://env-api.example.com');
      vi.stubEnv('VITE_SPEECH_API_KEY', '');
      localStorage.setItem('remote_speech_api_key', 'local-key-456');

      await loadModule();

      const config = getRemoteSpeechConfig();
      expect(config.apiUrl).toBe('https://env-api.example.com');
      expect(config.apiKey).toBe('local-key-456');
    });

    it('env 有 key 但无 url，url 回退到 localStorage', async () => {
      vi.stubEnv('VITE_SPEECH_API_URL', '');
      vi.stubEnv('VITE_SPEECH_API_KEY', 'env-key-123');
      localStorage.setItem('remote_speech_api_url', 'https://local-api.example.com');

      await loadModule();

      const config = getRemoteSpeechConfig();
      expect(config.apiUrl).toBe('https://local-api.example.com');
      expect(config.apiKey).toBe('env-key-123');
    });

    it('两者都未设置时返回空字符串', async () => {
      vi.stubEnv('VITE_SPEECH_API_URL', '');
      vi.stubEnv('VITE_SPEECH_API_KEY', '');

      await loadModule();

      const config = getRemoteSpeechConfig();
      expect(config.apiUrl).toBe('');
      expect(config.apiKey).toBe('');
    });

    it('env 值为仅空格时应视为空并回退到 localStorage', async () => {
      vi.stubEnv('VITE_SPEECH_API_URL', '   ');
      vi.stubEnv('VITE_SPEECH_API_KEY', '   ');
      localStorage.setItem('remote_speech_api_url', 'https://local-api.example.com');
      localStorage.setItem('remote_speech_api_key', 'local-key-456');

      await loadModule();

      const config = getRemoteSpeechConfig();
      // trim() 后为空，应回退
      expect(config.apiUrl).toBe('https://local-api.example.com');
      expect(config.apiKey).toBe('local-key-456');
    });

    it('model 默认值为 whisper-1', async () => {
      vi.stubEnv('VITE_SPEECH_API_URL', '');
      vi.stubEnv('VITE_SPEECH_API_KEY', '');
      vi.stubEnv('VITE_SPEECH_API_MODEL', '');
      localStorage.removeItem('remote_speech_api_model');

      await loadModule();

      const config = getRemoteSpeechConfig();
      expect(config.model).toBe('whisper-1');
    });

    it('model 的 env > localStorage > 默认值优先级', async () => {
      vi.stubEnv('VITE_SPEECH_API_MODEL', 'env-model');
      localStorage.setItem('remote_speech_api_model', 'local-model');

      await loadModule();
      const config = getRemoteSpeechConfig();
      expect(config.model).toBe('env-model');

      vi.stubEnv('VITE_SPEECH_API_MODEL', '');
      await loadModule();
      const config2 = getRemoteSpeechConfig();
      expect(config2.model).toBe('local-model');

      localStorage.removeItem('remote_speech_api_model');
      await loadModule();
      const config3 = getRemoteSpeechConfig();
      expect(config3.model).toBe('whisper-1');
    });
  });

  // ============================================================
  // isRemoteSpeechConfigured
  // ============================================================
  describe('isRemoteSpeechConfigured', () => {
    it('apiUrl 非空时返回 true', async () => {
      vi.stubEnv('VITE_SPEECH_API_URL', 'https://api.example.com');
      vi.stubEnv('VITE_SPEECH_API_KEY', '');

      await loadModule();

      expect(isRemoteSpeechConfigured()).toBe(true);
    });

    it('apiUrl 为空时返回 false', async () => {
      vi.stubEnv('VITE_SPEECH_API_URL', '');
      vi.stubEnv('VITE_SPEECH_API_KEY', '');

      await loadModule();

      expect(isRemoteSpeechConfigured()).toBe(false);
    });

    it('localStorage 中 apiUrl 为空字符串时返回 false', async () => {
      vi.stubEnv('VITE_SPEECH_API_URL', '');
      vi.stubEnv('VITE_SPEECH_API_KEY', '');
      localStorage.setItem('remote_speech_api_url', '');
      localStorage.setItem('remote_speech_api_key', 'some-key');

      await loadModule();

      expect(isRemoteSpeechConfigured()).toBe(false);
    });

    it('localStorage 中 apiUrl 有值时返回 true', async () => {
      vi.stubEnv('VITE_SPEECH_API_URL', '');
      vi.stubEnv('VITE_SPEECH_API_KEY', '');
      localStorage.setItem('remote_speech_api_url', 'https://api.example.com');

      await loadModule();

      expect(isRemoteSpeechConfigured()).toBe(true);
    });
  });

  // ============================================================
  // saveRemoteSpeechConfig
  // ============================================================
  describe('saveRemoteSpeechConfig', () => {
    it('正确写入 apiUrl 和 apiKey 到 localStorage', async () => {
      vi.stubEnv('VITE_SPEECH_API_URL', '');
      vi.stubEnv('VITE_SPEECH_API_KEY', '');

      await loadModule();

      saveRemoteSpeechConfig('https://my-api.example.com', 'my-secret-key', 'whisper-1');

      expect(localStorage.getItem('remote_speech_api_url')).toBe('https://my-api.example.com');
      expect(localStorage.getItem('remote_speech_api_key')).toBe('my-secret-key');
      expect(localStorage.getItem('remote_speech_api_model')).toBe('whisper-1');
    });

    it('传空 key 时删除 remote_speech_api_key', async () => {
      vi.stubEnv('VITE_SPEECH_API_URL', '');
      vi.stubEnv('VITE_SPEECH_API_KEY', '');
      // 先写入一个 key
      localStorage.setItem('remote_speech_api_key', 'old-key');

      await loadModule();

      saveRemoteSpeechConfig('https://my-api.example.com', '', 'whisper-1');

      expect(localStorage.getItem('remote_speech_api_url')).toBe('https://my-api.example.com');
      expect(localStorage.getItem('remote_speech_api_key')).toBeNull();
    });

    it('传仅空格 key 时删除 remote_speech_api_key', async () => {
      vi.stubEnv('VITE_SPEECH_API_URL', '');
      vi.stubEnv('VITE_SPEECH_API_KEY', '');
      localStorage.setItem('remote_speech_api_key', 'old-key');

      await loadModule();

      saveRemoteSpeechConfig('https://my-api.example.com', '   ', 'whisper-1');

      expect(localStorage.getItem('remote_speech_api_url')).toBe('https://my-api.example.com');
      expect(localStorage.getItem('remote_speech_api_key')).toBeNull();
    });

    it('写入后 getRemoteSpeechConfig 能正确读取全部字段', async () => {
      vi.stubEnv('VITE_SPEECH_API_URL', '');
      vi.stubEnv('VITE_SPEECH_API_KEY', '');
      vi.stubEnv('VITE_SPEECH_API_MODEL', '');

      await loadModule();

      saveRemoteSpeechConfig('https://saved-api.example.com', 'saved-key', 'whisper-large-v3');

      const config = getRemoteSpeechConfig();
      expect(config.apiUrl).toBe('https://saved-api.example.com');
      expect(config.apiKey).toBe('saved-key');
      expect(config.model).toBe('whisper-large-v3');
    });

    it('apiUrl 前后空格被 trim', async () => {
      vi.stubEnv('VITE_SPEECH_API_URL', '');
      vi.stubEnv('VITE_SPEECH_API_KEY', '');

      await loadModule();

      saveRemoteSpeechConfig('  https://api.example.com  ', '  my-key  ', 'whisper-1');

      expect(localStorage.getItem('remote_speech_api_url')).toBe('https://api.example.com');
      expect(localStorage.getItem('remote_speech_api_key')).toBe('my-key');
    });

    it('正确写入 model 到 localStorage', async () => {
      vi.stubEnv('VITE_SPEECH_API_URL', '');
      vi.stubEnv('VITE_SPEECH_API_KEY', '');

      await loadModule();

      saveRemoteSpeechConfig('https://my-api.com', 'key', 'whisper-large-v3');
      expect(localStorage.getItem('remote_speech_api_model')).toBe('whisper-large-v3');
    });

    it('传空 model 时删除 remote_speech_api_model', async () => {
      vi.stubEnv('VITE_SPEECH_API_URL', '');
      vi.stubEnv('VITE_SPEECH_API_KEY', '');
      localStorage.setItem('remote_speech_api_model', 'old-model');

      await loadModule();

      saveRemoteSpeechConfig('https://my-api.com', 'key', '');
      expect(localStorage.getItem('remote_speech_api_model')).toBeNull();
    });

    it('传仅空格 model 时删除 remote_speech_api_model', async () => {
      vi.stubEnv('VITE_SPEECH_API_URL', '');
      vi.stubEnv('VITE_SPEECH_API_KEY', '');
      localStorage.setItem('remote_speech_api_model', 'old-model');

      await loadModule();

      saveRemoteSpeechConfig('https://my-api.com', 'key', '   ');
      expect(localStorage.getItem('remote_speech_api_model')).toBeNull();
    });
  });

  // ============================================================
  // RemoteSpeechRecognitionService 构造函数使用配置值
  // ============================================================
  describe('RemoteSpeechRecognitionService 构造函数', () => {
    it('构造函数使用 getRemoteSpeechConfig 返回的值', async () => {
      vi.stubEnv('VITE_SPEECH_API_URL', 'https://env-api.example.com');
      vi.stubEnv('VITE_SPEECH_API_KEY', 'env-key');

      await loadModule();

      // 通过 SpeechRecognitionService 间接验证：
      // 创建 remote 模式的服务，调用 start 时如果 apiUrl 为空会触发 onError
      // 这里验证 env 配置被正确读取
      const service = new SpeechRecognitionService('remote');
      // 服务模式应为 remote
      expect(service.getMode()).toBe('remote');

      // 启动服务：如果 apiUrl 有值，应该不会立即报 "未配置" 错误
      const onError = vi.fn();
      const onResult = vi.fn();

      // 注意：实际启动会尝试 getUserMedia，在 jsdom 中会失败
      // 但构造函数中已通过 getRemoteSpeechConfig() 读取了配置
      // 这里我们验证 onError 不是因为 "未配置" 触发的
      // （在 jsdom 中 navigator.mediaDevices 不存在，所以会触发 getUserMedia 错误）
      try {
        service.start(onResult, onError);
      } catch {
        // jsdom 可能不支持 mediaDevices
      }

      // 如果 apiUrl 为空，RemoteSpeechRecognitionService.start 会同步调用 onError
      // 如果 apiUrl 有值，onError 不会被同步调用（异步的 getUserMedia 才会失败）
      // 在 jsdom 中 getUserMedia 不存在，所以 onError 应该已经被调用
      // 但错误信息不应该是 "未配置"
      const notConfiguredCall = onError.mock.calls.find(
        (call: string[]) => call[0] && call[0].includes('未配置')
      );
      expect(notConfiguredCall).toBeUndefined();
    });

    it('当 env 和 localStorage 都无配置时，start 报未配置错误', async () => {
      vi.stubEnv('VITE_SPEECH_API_URL', '');
      vi.stubEnv('VITE_SPEECH_API_KEY', '');

      await loadModule();

      const service = new SpeechRecognitionService('remote');
      const onError = vi.fn();
      const onResult = vi.fn();

      try {
        service.start(onResult, onError);
      } catch {
        // 忽略可能的异常
      }

      // 应该因为 apiUrl 为空而触发 onError
      expect(onError).toHaveBeenCalledWith(
        '远端语音识别 API 未配置，请在设置中配置 API URL'
      );
    });
  });

  // ============================================================
  // getDefaultSpeechMode / saveSpeechMode
  // ============================================================
  describe('getDefaultSpeechMode / saveSpeechMode', () => {
    it('getDefaultSpeechMode 默认返回 chinese', async () => {
      vi.stubEnv('VITE_SPEECH_API_URL', '');
      vi.stubEnv('VITE_SPEECH_API_KEY', '');

      await loadModule();

      expect(getDefaultSpeechMode()).toBe('chinese');
    });

    it('saveSpeechMode 写入后 getDefaultSpeechMode 能读取', async () => {
      vi.stubEnv('VITE_SPEECH_API_URL', '');
      vi.stubEnv('VITE_SPEECH_API_KEY', '');

      await loadModule();

      saveSpeechMode('english');
      expect(getDefaultSpeechMode()).toBe('english');

      saveSpeechMode('remote');
      expect(getDefaultSpeechMode()).toBe('remote');
    });
  });

  // ============================================================
  // getSpeechModeLabel
  // ============================================================
  describe('getSpeechModeLabel', () => {
    it('返回中文标签', async () => {
      vi.stubEnv('VITE_SPEECH_API_URL', '');
      vi.stubEnv('VITE_SPEECH_API_KEY', '');

      await loadModule();

      expect(getSpeechModeLabel('chinese')).toBe('中文');
      expect(getSpeechModeLabel('english')).toBe('英文');
      expect(getSpeechModeLabel('remote')).toBe('远端');
    });
  });

  // ============================================================
  // isWebSpeechSupported
  // ============================================================
  describe('isWebSpeechSupported', () => {
    it('在 jsdom 环境中默认不支持', async () => {
      vi.stubEnv('VITE_SPEECH_API_URL', '');
      vi.stubEnv('VITE_SPEECH_API_KEY', '');

      await loadModule();

      // jsdom 没有 SpeechRecognition
      expect(isWebSpeechSupported()).toBe(false);
    });
  });

  // ============================================================
  // SpeechRecognitionService 基础
  // ============================================================
  describe('SpeechRecognitionService', () => {
    it('构造函数默认模式为 chinese', async () => {
      vi.stubEnv('VITE_SPEECH_API_URL', '');
      vi.stubEnv('VITE_SPEECH_API_KEY', '');

      await loadModule();

      const service = new SpeechRecognitionService('chinese');
      expect(service.getMode()).toBe('chinese');
    });

    it('setMode 可切换模式', async () => {
      vi.stubEnv('VITE_SPEECH_API_URL', '');
      vi.stubEnv('VITE_SPEECH_API_KEY', '');

      await loadModule();

      const service = new SpeechRecognitionService('chinese');
      service.setMode('english');
      expect(service.getMode()).toBe('english');
    });

    it('isRunning 初始为 false', async () => {
      vi.stubEnv('VITE_SPEECH_API_URL', '');
      vi.stubEnv('VITE_SPEECH_API_KEY', '');

      await loadModule();

      const service = new SpeechRecognitionService('chinese');
      expect(service.isRunning()).toBe(false);
    });

    it('getSpeechService 返回单例', async () => {
      vi.stubEnv('VITE_SPEECH_API_URL', '');
      vi.stubEnv('VITE_SPEECH_API_KEY', '');

      await loadModule();

      const s1 = getSpeechService('chinese');
      const s2 = getSpeechService();
      expect(s1).toBe(s2);
    });
  });
});
