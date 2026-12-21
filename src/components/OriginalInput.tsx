import { useState, useRef, useEffect } from 'react';
import { FileText, Trash2, Volume2, VolumeX, Eye, EyeOff, ChevronDown, ChevronUp } from 'lucide-react';
import { useRecitationStore } from '../store/recitationStore';

export function OriginalInput() {
  const { original, setOriginal, isReciting, evaluation } = useRecitationStore();
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMasked, setIsMasked] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  
  useEffect(() => {
    const handleEnd = () => {
      setIsPlaying(false);
    };
    
    if (utteranceRef.current) {
      utteranceRef.current.onend = handleEnd;
    }
    
    return () => {
      if (utteranceRef.current) {
        utteranceRef.current.onend = null;
      }
      window.speechSynthesis.cancel();
    };
  }, []);
  
  useEffect(() => {
    if (isReciting) {
      setIsMasked(true);
    }
  }, [isReciting]);
  
  const handleClear = () => {
    setOriginal('');
    window.speechSynthesis.cancel();
    setIsPlaying(false);
  };
  
  const handleSpeak = () => {
    if (!original.trim()) return;
    
    if (isPlaying) {
      window.speechSynthesis.cancel();
      setIsPlaying(false);
      return;
    }
    
    const utterance = new SpeechSynthesisUtterance(original);
    utterance.lang = 'zh-CN';
    utterance.rate = 0.9;
    utterance.pitch = 1;
    utterance.onend = () => setIsPlaying(false);
    utterance.onerror = () => setIsPlaying(false);
    utteranceRef.current = utterance;
    
    window.speechSynthesis.speak(utterance);
    setIsPlaying(true);
  };
  
  const maskText = (text: string) => {
    return text.replace(/[\u4e00-\u9fa5a-zA-Z0-9]/g, '*');
  };
  
  return (
    <div className="card flex-1 flex flex-col">
      <div className="flex items-center justify-between mb-4 flex-shrink-0">
        <div className="flex items-center gap-2">
          <FileText className="w-5 h-5 text-primary-600" />
          <h2 className="text-lg font-semibold text-gray-900">原文内容</h2>
          {isReciting && (
            <span className="text-xs bg-warning-100 text-warning-700 px-2 py-0.5 rounded-full">
              背诵中
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-500 mr-2">
            {original.length} 字
          </span>
          <button
            onClick={() => window.dispatchEvent(new CustomEvent('navigateToOriginals'))}
            className="p-2 bg-primary-100 text-primary-600 rounded-lg hover:bg-primary-200 transition-all duration-200"
            title="从原文库选择"
          >
            <FileText className="w-4 h-4" />
          </button>
          {original.length > 0 && (
            <>
              <button
                onClick={handleSpeak}
                className={`p-2 rounded-lg transition-all duration-200 ${
                  isPlaying
                    ? 'bg-success-100 text-success-600'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
                title={isPlaying ? '停止朗读' : '朗读原文'}
              >
                {isPlaying ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              
              {isReciting && (
                <button
                  onClick={() => setIsMasked(!isMasked)}
                  className={`p-2 rounded-lg transition-all duration-200 ${
                    isMasked
                      ? 'bg-warning-100 text-warning-600'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                  title={isMasked ? '显示原文' : '隐藏原文'}
                >
                  {isMasked ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                </button>
              )}
              
              <button
              onClick={() => setIsCollapsed(!isCollapsed)}
              className="p-2 bg-gray-100 text-gray-600 rounded-lg hover:bg-gray-200 transition-all duration-200"
              title={isCollapsed ? '展开' : '折叠'}
            >
              {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            </button>
              
              <button
                onClick={handleClear}
                className="p-2 bg-gray-100 text-gray-600 rounded-lg hover:bg-danger-100 hover:text-danger-500 transition-all duration-200"
                title="清空"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </div>
      
      {/* 内容区域：自适应高度 */}
      <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
        {!isCollapsed ? (
          evaluation?.characterMap && evaluation.characterMap.length > 0 ? (
            <div className="input-textarea !p-4 !h-auto flex-1 leading-relaxed text-base whitespace-pre-wrap break-words overflow-auto">
              {(() => {
                // 将连续英文单词（同状态）合并为单个 span
                const map = evaluation.characterMap;
                const elements: React.ReactNode[] = [];
                let i = 0;

                while (i < map.length) {
                  const item = map[i];
                  const isEnglish = /[a-zA-Z0-9]/.test(item.char);

                  if (isEnglish && i + 1 < map.length &&
                      map[i + 1].status === item.status &&
                      /[a-zA-Z0-9]/.test(map[i + 1].char)) {
                    // 英文单词：找到整个单词范围
                    let end = i + 1;
                    while (end < map.length &&
                           /[a-zA-Z0-9]/.test(map[end].char) &&
                           map[end].status === item.status) {
                      end++;
                    }
                    const wordChars = map.slice(i, end).map(m => m.char).join('');
                    const cls =
                      item.status === 'matched'
                        ? 'text-green-600 bg-green-50 rounded px-0.5'
                        : item.status === 'missing'
                        ? 'text-gray-300 bg-gray-50 rounded px-0.5'
                        : item.status === 'wrong'
                        ? 'text-red-500 bg-red-50 rounded px-0.5'
                        : 'text-gray-500';
                    elements.push(
                      <span key={i} className={cls}>{wordChars}</span>
                    );
                    i = end;
                  } else {
                    // 普通字符：逐字渲染
                    const cls =
                      item.status === 'matched'
                        ? 'text-green-600 bg-green-50 rounded px-0.5'
                        : item.status === 'missing'
                        ? 'text-gray-300 bg-gray-50 rounded px-0.5'
                        : item.status === 'wrong'
                        ? 'text-red-500 bg-red-50 rounded px-0.5'
                        : 'text-gray-500';
                    elements.push(
                      <span key={i} className={cls}>{item.char}</span>
                    );
                    i++;
                  }
                }
                return elements;
              })()}
            </div>
          ) : (
            <div className="flex-1 min-h-0 relative">
              <textarea
                value={isReciting && isMasked ? maskText(original) : original}
                onChange={(e) => setOriginal(e.target.value)}
                placeholder="请输入或粘贴要背诵的原文内容..."
                className="input-textarea absolute inset-0 w-full h-full"
                readOnly={isReciting}
              />
            </div>
          )
        ) : (
          <div className={`p-4 border border-gray-200 rounded-xl bg-gray-50 min-h-[120px] flex items-center justify-center ${
            isReciting ? 'cursor-not-allowed' : ''
          }`}>
            {isReciting ? (
              <div className="text-center">
                <p className="text-lg font-medium text-gray-900 mb-2">📖 原文已隐藏</p>
                <p className="text-sm text-gray-500">点击上方眼睛图标可临时查看</p>
              </div>
            ) : (
              <button
                onClick={() => setIsCollapsed(false)}
                className="text-primary-600 hover:text-primary-700 font-medium"
              >
                点击展开查看原文
              </button>
            )}
          </div>
        )}
      </div>
      
      {isReciting && !isCollapsed && (
        <div className="mt-4 p-3 bg-warning-50 border border-warning-200 rounded-lg flex-shrink-0">
          <div className="flex items-center gap-2 mb-2">
            <EyeOff className="w-4 h-4 text-warning-600" />
            <span className="text-sm font-medium text-warning-700">背诵模式</span>
          </div>
          <p className="text-sm text-warning-600">
            原文已隐藏，你可以点击眼睛图标临时查看。完成背诵后点击"结束背诵"按钮。
          </p>
        </div>
      )}
      
      <div className="mt-4 p-3 bg-primary-50 rounded-lg flex-shrink-0">
        <p className="text-sm text-primary-700">
          💡 提示：这里输入的原文仅在当前页面有效，需要长期保存请到「原文库」新增。<br />
          ⚠️ 语音识别不支持中英混合：请在右侧选择纯中文或纯英文模式，原文与背诵内容保持一致语言以获得准确评分。
        </p>
      </div>
    </div>
  );
}