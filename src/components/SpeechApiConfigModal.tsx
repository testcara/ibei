import { useState } from 'react';
import { X, Settings, Globe, Key, Cpu } from 'lucide-react';
import { getRemoteSpeechConfig, saveRemoteSpeechConfig } from '../utils/speechRecognition';

interface SpeechApiConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function SpeechApiConfigModal({ isOpen, onClose, onSaved }: SpeechApiConfigModalProps) {
  const current = getRemoteSpeechConfig();
  const [apiUrl, setApiUrl] = useState(current.apiUrl);
  const [apiKey, setApiKey] = useState(current.apiKey);
  const [model, setModel] = useState(current.model);
  const [saved, setSaved] = useState(false);

  if (!isOpen) return null;

  const handleSave = () => {
    if (!apiUrl.trim()) return;
    saveRemoteSpeechConfig(apiUrl, apiKey, model);
    setSaved(true);
    onSaved();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* 背景遮罩 */}
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={onClose}
      />
      {/* 弹窗主体 */}
      <div className="relative w-full max-w-md mx-4 bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden">
        {/* 头部 */}
        <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-primary-50 to-blue-50 border-b border-primary-100">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-primary-100 rounded-lg">
              <Settings className="w-5 h-5 text-primary-600" />
            </div>
            <h3 className="text-base font-semibold text-gray-900">远端语音识别配置</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/60 text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 内容 */}
        <div className="px-6 py-5 space-y-4">
          {/* .env 提示 */}
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
            <p className="text-xs text-amber-700">
              可以在项目根目录 <code className="px-1.5 py-0.5 bg-amber-100 rounded text-amber-800 font-mono text-[11px]">.env</code> 文件中配置
              <code className="px-1.5 py-0.5 bg-amber-100 rounded text-amber-800 font-mono text-[11px]">VITE_SPEECH_API_URL</code>、
              <code className="px-1.5 py-0.5 bg-amber-100 rounded text-amber-800 font-mono text-[11px]">VITE_SPEECH_API_KEY</code> 和
              <code className="px-1.5 py-0.5 bg-amber-100 rounded text-amber-800 font-mono text-[11px]">VITE_SPEECH_API_MODEL</code>，
              无需每次手动填写。
            </p>
          </div>

          {/* API URL */}
          <div>
            <label className="flex items-center gap-1.5 text-sm font-medium text-gray-700 mb-2">
              <Globe className="w-4 h-4 text-gray-400" />
              API 地址
            </label>
            <input
              type="url"
              value={apiUrl}
              onChange={(e) => setApiUrl(e.target.value)}
              placeholder="https://api.openai.com/v1/audio/transcriptions"
              className="w-full px-4 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-all bg-gray-50 hover:bg-white"
            />
            <p className="mt-1 text-xs text-gray-400">
              支持兼容 OpenAI Whisper API 格式的服务商
            </p>
          </div>

          {/* API Key */}
          <div>
            <label className="flex items-center gap-1.5 text-sm font-medium text-gray-700 mb-2">
              <Key className="w-4 h-4 text-gray-400" />
              API 密钥
            </label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="sk-..."
              className="w-full px-4 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-all bg-gray-50 hover:bg-white font-mono"
            />
            <p className="mt-1 text-xs text-gray-400">
              密钥将保存在浏览器本地存储中
            </p>
          </div>

          {/* 模型名称 */}
          <div>
            <label className="flex items-center gap-1.5 text-sm font-medium text-gray-700 mb-2">
              <Cpu className="w-4 h-4 text-gray-400" />
              模型名称
            </label>
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="whisper-1"
              className="w-full px-4 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-all bg-gray-50 hover:bg-white font-mono"
            />
            <p className="mt-1 text-xs text-gray-400">
              OpenAI 默认 <code className="px-1 py-0.5 bg-gray-100 rounded font-mono text-[11px]">whisper-1</code>，Groq 用 <code className="px-1 py-0.5 bg-gray-100 rounded font-mono text-[11px]">whisper-large-v3</code>
            </p>
          </div>
        </div>

        {/* 底部按钮 */}
        <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-600 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
          >
            取消
          </button>
          <button
            onClick={handleSave}
            disabled={!apiUrl.trim()}
            className="px-5 py-2 text-sm font-medium text-white bg-primary-500 rounded-lg hover:bg-primary-600 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
          >
            {saved ? '已保存' : '保存配置'}
          </button>
        </div>
      </div>
    </div>
  );
}
