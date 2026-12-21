import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  getDefaultSpeechMode,
  saveSpeechMode,
  getSpeechModeLabel,
  getSpeechService,
  isWebSpeechSupported,
  ensureSpeechLanguage,
  SpeechRecognitionService,
} from '../speechRecognition';

function stubSpeechRecognition(
  available: ReturnType<typeof vi.fn>,
  install: ReturnType<typeof vi.fn>
) {
  const Ctor = Object.assign(vi.fn(), { available, install });
  Object.defineProperty(window, 'SpeechRecognition', {
    value: Ctor,
    writable: true,
    configurable: true,
  });
}

describe('speechRecognition', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    delete (window as { SpeechRecognition?: unknown }).SpeechRecognition;
  });

  describe('getDefaultSpeechMode / saveSpeechMode', () => {
    it('默认返回 chinese', () => {
      expect(getDefaultSpeechMode()).toBe('chinese');
    });

    it('saveSpeechMode 写入后 getDefaultSpeechMode 能读取', () => {
      saveSpeechMode('english');
      expect(getDefaultSpeechMode()).toBe('english');

      saveSpeechMode('chinese');
      expect(getDefaultSpeechMode()).toBe('chinese');
    });

    it('localStorage 中无效的旧值回退到 chinese', () => {
      localStorage.setItem('speech_mode', 'invalid');
      expect(getDefaultSpeechMode()).toBe('chinese');
    });
  });

  describe('getSpeechModeLabel', () => {
    it('只返回中文和英文标签', () => {
      expect(getSpeechModeLabel('chinese')).toBe('中文');
      expect(getSpeechModeLabel('english')).toBe('英文');
    });
  });

  describe('isWebSpeechSupported', () => {
    it('在 jsdom 环境中默认不支持', () => {
      expect(isWebSpeechSupported()).toBe(false);
    });
  });

  describe('SpeechRecognitionService', () => {
    it('构造函数默认模式为 chinese', () => {
      const service = new SpeechRecognitionService('chinese');
      expect(service.getMode()).toBe('chinese');
    });

    it('setMode 可切换中英文模式', () => {
      const service = new SpeechRecognitionService('chinese');
      service.setMode('english');
      expect(service.getMode()).toBe('english');
    });

    it('isRunning 初始为 false', () => {
      const service = new SpeechRecognitionService('chinese');
      expect(service.isRunning()).toBe(false);
    });

    it('getSpeechService 返回单例', () => {
      const s1 = getSpeechService('chinese');
      const s2 = getSpeechService();
      expect(s1).toBe(s2);
    });
  });

  describe('ensureSpeechLanguage', () => {
    it('语言已可用时直接通过，不安装语言包', async () => {
      const available = vi.fn().mockResolvedValue('available');
      const install = vi.fn();
      stubSpeechRecognition(available, install);

      const result = await ensureSpeechLanguage('zh-CN');

      expect(result.ok).toBe(true);
      expect(install).not.toHaveBeenCalled();
    });

    it('语言包可下载时安装并通过', async () => {
      const available = vi.fn().mockResolvedValue('downloadable');
      const install = vi.fn().mockResolvedValue(true);
      const onProgress = vi.fn();
      stubSpeechRecognition(available, install);

      const result = await ensureSpeechLanguage('zh-CN', onProgress);

      expect(result.ok).toBe(true);
      expect(install).toHaveBeenCalledWith(
        expect.objectContaining({ langs: ['zh-CN'], processLocally: true })
      );
      expect(onProgress).toHaveBeenCalledWith(expect.stringContaining('正在下载'));
    });

    it('语言不支持时返回带手动输入提示的错误', async () => {
      const available = vi.fn().mockResolvedValue('unavailable');
      const install = vi.fn();
      stubSpeechRecognition(available, install);

      const result = await ensureSpeechLanguage('zh-CN');

      expect(result.ok).toBe(false);
      expect(result.message).toContain('手动输入');
      expect(install).not.toHaveBeenCalled();
    });

    it('安装失败时返回错误提示', async () => {
      const available = vi.fn().mockResolvedValue('downloadable');
      const install = vi.fn().mockResolvedValue(false);
      stubSpeechRecognition(available, install);

      const result = await ensureSpeechLanguage('zh-CN');

      expect(result.ok).toBe(false);
      expect(result.message).toContain('下载失败');
    });
  });
});
