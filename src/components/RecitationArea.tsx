import { useState, useRef, useEffect, useCallback } from 'react';
import { Mic, MicOff, Send, RotateCcw, PlayCircle, Volume2, AlertCircle, CheckCircle, Sparkles, Clock, Globe } from 'lucide-react';
import { useRecitationStore } from '../store/recitationStore';
import { smartCorrectTranscript, phoneticCorrectEnglish, analyzeRecognitionResult, formatAnalysisResult } from '../utils/speechCorrection';
import { rhythmAnalyzer } from '../utils/smartRecitation';
import { SpeechRecognitionService, SpeechMode, getSpeechService, isWebSpeechSupported, getSpeechModeLabel, getDefaultSpeechMode, saveSpeechMode, isRemoteSpeechConfigured } from '../utils/speechRecognition';
import { SpeechApiConfigModal } from './SpeechApiConfigModal';

export function RecitationArea() {
  const {
    recitation,
    setRecitation,
    evaluate,
    reset,
    isEvaluating,
    error,
    original,
    isReciting,
    startReciting,
    stopReciting,
    attempts,
    retry,
  } = useRecitationStore();

  // 状态
  const [isRecording, setIsRecording] = useState(false);
  const [listeningError, setListeningError] = useState<string | null>(null);
  const [rhythmMetrics, setRhythmMetrics] = useState<any>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [speechMode, setSpeechMode] = useState<SpeechMode>(getDefaultSpeechMode());
  const [showModeMenu, setShowModeMenu] = useState(false);
  const [webSpeechSupported, setWebSpeechSupported] = useState(true);
  const [interimText, setInterimText] = useState('');  // 实时识别的中间文本
  const [showApiConfigModal, setShowApiConfigModal] = useState(false);
  const [remoteConfigured, setRemoteConfigured] = useState(() => isRemoteSpeechConfigured());

  // refs
  const speechServiceRef = useRef<SpeechRecognitionService | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef(0);
  const lastLevelRef = useRef(0);
  const silentSinceRef = useRef<number | null>(null);
  const recordStartRef = useRef<number>(0);
  const accumulatedRef = useRef('');  // 累积的已识别文本
  const modeMenuRef = useRef<HTMLDivElement>(null);

  // 检查浏览器支持
  useEffect(() => {
    setWebSpeechSupported(isWebSpeechSupported());
  }, []);

  // 点击外部关闭模式菜单
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (modeMenuRef.current && !modeMenuRef.current.contains(e.target as Node)) {
        setShowModeMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 音频可视化（音量条 + 静音检测）
  const startMicMonitor = useCallback(async () => {
    if (audioStreamRef.current) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioStreamRef.current = stream;
      const ctx = new AudioContext();
      audioContextRef.current = ctx;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      analyserRef.current = analyser;

      const data = new Uint8Array(analyser.frequencyBinCount);
      silentSinceRef.current = null;

      const tick = () => {
        const node = analyserRef.current;
        if (!node) return;
        node.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / data.length);
        const level = Math.round(Math.min(1, rms * 5) * 40) / 40;
        if (level !== lastLevelRef.current) {
          lastLevelRef.current = level;
          setMicLevel(level);
        }
        // 停顿检测
        if (rms < 0.02) {
          if (silentSinceRef.current === null) silentSinceRef.current = performance.now();
        } else {
          const pauseDur = silentSinceRef.current ? performance.now() - silentSinceRef.current : 0;
          if (pauseDur > 300) rhythmAnalyzer.recordAudioPause(pauseDur);
          silentSinceRef.current = null;
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      console.error('Mic monitor failed:', err);
    }
  }, []);

  const stopMicMonitor = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach(t => t.stop());
      audioStreamRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    lastLevelRef.current = 0;
    silentSinceRef.current = null;
    setMicLevel(0);
  }, []);

  useEffect(() => () => stopMicMonitor(), [stopMicMonitor]);

  // 切换语音识别模式
  const handleSwitchMode = useCallback((mode: SpeechMode) => {
    setSpeechMode(mode);
    saveSpeechMode(mode);
    setShowModeMenu(false);
    // 如果正在录音，提示用户
    if (isRecording) {
      setListeningError('已切换识别模式，请停止录音后重新开始');
    }
  }, [isRecording]);

  // 开始录音
  const handleStartRecording = useCallback(async () => {
    if (speechMode !== 'remote' && !webSpeechSupported) {
      setListeningError('当前浏览器不支持语音识别，请使用 Chrome、Edge 或 Safari 浏览器');
      return;
    }
    setListeningError(null);
    setInterimText('');
    accumulatedRef.current = recitation || '';
    rhythmAnalyzer.startSession();
    recordStartRef.current = Date.now();

    try {
      await startMicMonitor();

      // 初始化语音识别服务
      if (!speechServiceRef.current) {
        speechServiceRef.current = getSpeechService(speechMode);
      } else {
        speechServiceRef.current.setMode(speechMode);
      }

      speechServiceRef.current.start(
        (result) => {
          if (result.isFinal) {
            // 最终识别结果：先进行音译纠正，再智能纠错
            const afterPhonetic = phoneticCorrectEnglish(result.text, original);
            const { text: corrected } = smartCorrectTranscript(afterPhonetic, original, 0.40);

            // 追加到已有文本
            const newText = accumulatedRef.current
              ? accumulatedRef.current + (accumulatedRef.current.endsWith(' ') ? '' : ' ') + corrected
              : corrected;
            accumulatedRef.current = newText;
            setRecitation(newText);
            setInterimText('');
            rhythmAnalyzer.onResult();
          } else {
            // 中间结果：直接显示，不做复杂纠正
            setInterimText(result.text);
          }
        },
        (err) => {
          console.error('[Speech] 识别错误:', err);
          setListeningError(err);
          setIsRecording(false);
          stopMicMonitor();
        }
      );

      setIsRecording(true);
      console.log(`[Speech] 录音开始，模式: ${speechMode}`);
    } catch (err: any) {
      console.error('[Speech] 启动录音失败:', err);
      setListeningError('无法启动录音：' + (err.message || '麦克风权限被拒绝'));
      stopMicMonitor();
    }
  }, [speechMode, webSpeechSupported, original, recitation, setRecitation, startMicMonitor, stopMicMonitor]);

  // 停止录音
  const handleStopRecording = useCallback(() => {
    speechServiceRef.current?.stop();
    setIsRecording(false);
    stopMicMonitor();
    setInterimText('');
  }, [stopMicMonitor]);

  // 取消录音
  const handleCancelRecording = useCallback(() => {
    speechServiceRef.current?.stop();
    setIsRecording(false);
    stopMicMonitor();
    setInterimText('');
  }, [stopMicMonitor]);

  // 提交分析
  const handleSubmitWithAnalysis = () => {
    if (original.trim() && recitation.trim()) {
      const analysis = analyzeRecognitionResult(original, recitation);
      console.log('\n' + formatAnalysisResult(analysis));

      const metrics = rhythmAnalyzer.getMetrics(recitation.length);
      setRhythmMetrics(metrics);
      console.log('\n═══ 节奏分析 ═══');
      console.log(`总时长: ${metrics.totalDuration.toFixed(1)}秒`);
      console.log(`平均语速: ${metrics.averageSpeed}字/分钟`);
      console.log(`停顿次数: ${metrics.pauseCount}`);
      console.log(`节奏评分: ${metrics.rhythmScore}/100`);
    }
    evaluate();
  };

  const handleReset = () => {
    reset();
    accumulatedRef.current = '';
    setListeningError(null);
    setIsRecording(false);
    setInterimText('');
    setRhythmMetrics(null);
  };

  const handleStartReciting = () => {
    startReciting();
    accumulatedRef.current = recitation;
    setListeningError(null);
    setRhythmMetrics(null);
  };

  const handleStopReciting = () => {
    if (isRecording) handleCancelRecording();
    stopReciting();
  };

  const handleSpeakRecitation = () => {
    if (!recitation.trim()) return;
    const u = new SpeechSynthesisUtterance(recitation);
    u.lang = speechMode === 'english' ? 'en-US' : 'zh-CN';
    u.rate = 0.9;
    window.speechSynthesis.speak(u);
  };

  const canSubmit = original.trim().length > 0 && recitation.trim().length > 0 && !isEvaluating;

  // 显示文本 = 已确认文本 + 中间识别文本
  const displayText = isRecording && interimText
    ? (accumulatedRef.current ? accumulatedRef.current + ' ' + interimText : interimText)
    : recitation;

  return (
    <div className="card flex-1 flex flex-col">
      <div className="flex items-center justify-between mb-4 flex-shrink-0">
        <div className="flex items-center gap-2">
          <Mic className="w-5 h-5 text-success-600" />
          <h2 className="text-lg font-semibold text-gray-900">我的背诵</h2>
          {isReciting && (
            <span className="text-xs bg-success-100 text-success-700 px-2 py-0.5 rounded-full animate-pulse">
              背诵中
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-gray-500">{recitation.length} 字</span>

          {/* 语音识别模式切换 */}
          <div className="relative" ref={modeMenuRef}>
            <button
              onClick={() => setShowModeMenu(!showModeMenu)}
              className="flex items-center gap-1.5 text-[11px] px-2 py-1 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-lg transition-colors"
              title="切换语音识别模式"
            >
              <Globe className="w-3 h-3" />
              {getSpeechModeLabel(speechMode)}
              <span className="text-[9px]">▼</span>
            </button>
            {showModeMenu && (
              <div className="absolute right-0 top-full mt-1 w-36 bg-white border border-gray-200 rounded-lg shadow-lg z-50 py-1">
                <button
                  onClick={() => handleSwitchMode('chinese')}
                  className={`w-full text-left px-3 py-2 text-xs hover:bg-gray-50 flex items-center gap-2 ${speechMode === 'chinese' ? 'text-primary-600 font-medium bg-primary-50' : 'text-gray-700'}`}
                >
                  {speechMode === 'chinese' && <CheckCircle className="w-3 h-3" />}
                  中文识别
                  <span className="ml-auto text-[10px] text-gray-400">Web</span>
                </button>
                <button
                  onClick={() => handleSwitchMode('english')}
                  className={`w-full text-left px-3 py-2 text-xs hover:bg-gray-50 flex items-center gap-2 ${speechMode === 'english' ? 'text-primary-600 font-medium bg-primary-50' : 'text-gray-700'}`}
                >
                  {speechMode === 'english' && <CheckCircle className="w-3 h-3" />}
                  英文识别
                  <span className="ml-auto text-[10px] text-gray-400">Web</span>
                </button>
                <button
                  onClick={() => handleSwitchMode('remote')}
                  className={`w-full text-left px-3 py-2 text-xs hover:bg-gray-50 flex items-center gap-2 ${speechMode === 'remote' ? 'text-primary-600 font-medium bg-primary-50' : 'text-gray-700'}`}
                >
                  {speechMode === 'remote' && <CheckCircle className="w-3 h-3" />}
                  远端识别
                  <span className="ml-auto text-[10px] text-gray-400">API</span>
                </button>
              </div>
            )}
          </div>

          {recitation.length > 0 && !isReciting && (
            <button
              onClick={handleSpeakRecitation}
              className="p-2 bg-gray-100 text-gray-600 rounded-lg hover:bg-gray-200 transition-all"
              title="朗读"
            >
              <Volume2 className="w-4 h-4" />
            </button>
          )}
          {recitation.length > 0 && (
            <button
              onClick={handleReset}
              className="flex items-center gap-1 text-sm text-gray-500 hover:text-warning-500 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              重置
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 relative">
        <textarea
          value={displayText}
          onChange={(e) => {
            if (!isRecording) {
              setRecitation(e.target.value);
            }
          }}
          placeholder={isReciting ? '点击麦克风开始录音，说完后自动识别...' : '请输入你的背诵内容...'}
          className={`input-textarea absolute inset-0 w-full h-full ${isRecording ? 'border-success-300 bg-success-50' : ''}`}
          disabled={isRecording}
        />
        {/* 实时识别中提示 */}
        {isRecording && interimText && (
          <div className="absolute bottom-2 right-2 text-xs text-success-600 bg-success-50 px-2 py-1 rounded-full animate-pulse">
            识别中...
          </div>
        )}
      </div>

      {/* 节奏指标 */}
      {rhythmMetrics && !isReciting && (
        <div className="mt-3 p-4 bg-gradient-to-br from-gray-50 to-blue-50 border border-blue-100 rounded-xl shadow-sm">
          <div className="flex items-center gap-2 mb-3">
            <Clock className="w-5 h-5 text-primary-500" />
            <span className="text-sm font-semibold text-gray-700">本次背诵节奏</span>
            {rhythmMetrics.rhythmScore >= 70 && (
              <span className="ml-auto px-2 py-0.5 bg-success-100 text-success-700 text-xs rounded-full font-medium">表现优秀</span>
            )}
            {rhythmMetrics.rhythmScore >= 50 && rhythmMetrics.rhythmScore < 70 && (
              <span className="ml-auto px-2 py-0.5 bg-warning-100 text-warning-700 text-xs rounded-full font-medium">继续加油</span>
            )}
            {rhythmMetrics.rhythmScore > 0 && rhythmMetrics.rhythmScore < 50 && (
              <span className="ml-auto px-2 py-0.5 bg-info-100 text-info-700 text-xs rounded-full font-medium">多多练习</span>
            )}
          </div>
          <div className="grid grid-cols-4 gap-3 mb-3">
            <div className="text-center p-2 bg-white rounded-lg border border-gray-100 shadow-sm">
              <div className={`text-xl font-bold ${rhythmMetrics.averageSpeed >= 120 && rhythmMetrics.averageSpeed <= 200 ? 'text-success-600' : 'text-primary-600'}`}>
                {rhythmMetrics.averageSpeed}
              </div>
              <div className="text-xs text-gray-500 mt-1">字/分钟</div>
            </div>
            <div className="text-center p-2 bg-white rounded-lg border border-gray-100 shadow-sm">
              <div className="text-xl font-bold text-primary-600">{rhythmMetrics.pauseCount}</div>
              <div className="text-xs text-gray-500 mt-1">停顿次数</div>
            </div>
            <div className="col-span-2 text-center p-2 bg-white rounded-lg border border-gray-100 shadow-sm">
              <div className="flex items-center justify-center gap-1">
                <div className={`text-xl font-bold ${
                  rhythmMetrics.rhythmScore >= 85 ? 'text-success-600' :
                  rhythmMetrics.rhythmScore >= 70 ? 'text-primary-600' :
                  rhythmMetrics.rhythmScore >= 50 ? 'text-warning-500' : 'text-danger-500'
                }`}>
                  {rhythmMetrics.rhythmScore}
                </div>
                <span className="text-xs text-gray-400">/100</span>
              </div>
              <div className="text-xs text-gray-500 mt-1">节奏分</div>
              <div className="mt-1.5 w-full h-1.5 bg-gray-200 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    rhythmMetrics.rhythmScore >= 80 ? 'bg-gradient-to-r from-success-400 to-success-500' :
                    rhythmMetrics.rhythmScore >= 60 ? 'bg-gradient-to-r from-primary-400 to-primary-500' :
                    'bg-gradient-to-r from-warning-400 to-warning-500'
                  }`}
                  style={{ width: `${Math.min(rhythmMetrics.rhythmScore, 100)}%` }}
                />
              </div>
            </div>
          </div>
          <p className="mt-2 px-3 py-2 bg-white/60 rounded-md text-xs text-gray-600 leading-relaxed">
            {rhythmAnalyzer.getRhythmFeedback()}
          </p>
        </div>
      )}

      {/* 错误提示 */}
      {listeningError && (
        <div className="mt-4 p-3 bg-danger-50 border border-danger-200 rounded-lg">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-danger-600" />
            <span className="text-sm text-danger-700">{listeningError}</span>
          </div>
        </div>
      )}

      {/* 录音中提示 */}
      {isRecording && (
        <div className="mt-4 p-3 bg-success-50 border border-success-200 rounded-lg">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 bg-success-500 rounded-full animate-pulse"></div>
            <span className="text-sm text-success-700">正在录音... 点击"停止录音"结束</span>
          </div>
          <div className="mt-2 h-1.5 bg-success-100 rounded-full overflow-hidden">
            <div className="h-full bg-success-500 transition-all duration-100" style={{ width: `${Math.round(micLevel * 100)}%` }} />
          </div>
          <p className="mt-1 text-xs text-success-600">
            使用 {getSpeechModeLabel(speechMode)} 模式，{speechMode === 'chinese' ? '支持中文识别' : speechMode === 'english' ? '支持英文识别' : '调用远端 API'}
          </p>
        </div>
      )}

      {/* Web Speech 不支持提示 */}
      {speechMode !== 'remote' && !webSpeechSupported && !isReciting && (
        <div className="mt-4 p-3 bg-warning-50 border border-warning-200 rounded-lg">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-5 h-5 text-warning-600 mt-0.5" />
            <div>
              <span className="text-sm text-warning-700 font-medium">当前浏览器不支持语音识别</span>
              <p className="mt-1 text-xs text-warning-600">
                请使用 Chrome、Edge 或 Safari 浏览器以获得最佳体验。或切换到"远端"模式使用第三方 API。
              </p>
            </div>
          </div>
        </div>
      )}

      {error && !listeningError && (
        <div className="mt-4 p-3 bg-danger-50 border border-danger-200 rounded-lg">
          <p className="text-sm text-danger-700">{error}</p>
        </div>
      )}

      {/* 操作按钮 */}
      <div className="mt-4 flex gap-3 flex-shrink-0">
        {!isReciting ? (
          <>
            <button
              onClick={attempts.length > 0 ? retry : handleStartReciting}
              disabled={!original.trim()}
              className="btn-secondary flex items-center gap-2 flex-1 justify-center"
            >
              <PlayCircle className="w-5 h-5" />
              {attempts.length > 0 ? '再来一遍' : '开始背诵'}
            </button>
            <button
              onClick={handleSubmitWithAnalysis}
              disabled={!canSubmit}
              className="btn-primary flex items-center gap-2 flex-1 justify-center"
            >
              <Send className="w-5 h-5" />
              提交
            </button>
          </>
        ) : (
          <>
            {!isRecording ? (
              <button
                onClick={handleStartRecording}
                className="flex items-center gap-2 flex-1 justify-center py-3 rounded-lg font-medium bg-success-500 text-white hover:bg-success-600 transition-all"
              >
                <Mic className="w-5 h-5" />
                开始录音
              </button>
            ) : (
              <button
                onClick={handleStopRecording}
                className="flex items-center gap-2 flex-1 justify-center py-3 rounded-lg font-medium bg-danger-500 text-white hover:bg-danger-600 transition-all"
              >
                <MicOff className="w-5 h-5" />
                停止录音
              </button>
            )}
            <button
              onClick={() => { handleStopReciting(); handleSubmitWithAnalysis(); }}
              disabled={!recitation.trim()}
              className="btn-primary flex items-center gap-2 flex-1 justify-center disabled:opacity-50"
            >
              <Send className="w-5 h-5" />
              提交
            </button>
          </>
        )}
      </div>

      {/* 信息提示 */}
      {!isReciting && (
        <div className="mt-4 p-3 bg-info-50 border border-info-200 rounded-lg flex-shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-info-500" />
            {speechMode === 'remote' ? (
              remoteConfigured ? (
                <span className="text-sm text-info-700">
                  远端模式已配置
                  <button
                    onClick={() => setShowApiConfigModal(true)}
                    className="ml-1 text-primary-600 underline hover:text-primary-700"
                  >
                    修改配置
                  </button>
                </span>
              ) : (
                <span className="text-sm text-info-700">
                  远端模式：使用第三方 API 进行语音识别，需配置 API 密钥。
                  <button
                    onClick={() => setShowApiConfigModal(true)}
                    className="ml-1 text-primary-600 underline hover:text-primary-700 font-medium"
                  >
                    点击此处配置
                  </button>
                </span>
              )
            ) : (
              <span className="text-sm text-info-700">
                使用浏览器内置语音识别（{getSpeechModeLabel(speechMode)}），无需后端服务，支持实时识别。
              </span>
            )}
          </div>
        </div>
      )}

      {/* API 配置弹窗 */}
      <SpeechApiConfigModal
        isOpen={showApiConfigModal}
        onClose={() => setShowApiConfigModal(false)}
        onSaved={() => {
          setRemoteConfigured(true);
          setShowApiConfigModal(false);
        }}
      />
    </div>
  );
}
