import { useState, useEffect, useRef } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { Header } from './components/Header';
import { OriginalInput } from './components/OriginalInput';
import { RecitationArea } from './components/RecitationArea';
import { EvaluationResult } from './components/EvaluationResult';
import { OriginalList } from './components/OriginalList';
import { OriginalDetailView } from './components/OriginalDetailView';
import { OriginalEditor } from './components/OriginalEditor';
import { CategoryListView } from './components/CategoryListView';
import { useRecitationStore } from './store/recitationStore';
import { OriginalItem, initStorage, getOriginalById, requestPersistentStorage } from './utils/storageUtils';

// HistoryList is no longer used after removing the history tab

function detectBrowser(): string {
  const ua = navigator.userAgent;
  if (ua.includes('Edg/')) return 'Edge';
  if (ua.includes('Chrome/')) return 'Chrome';
  if (ua.includes('Safari/') && !ua.includes('Chrome/')) return 'Safari';
  if (ua.includes('Firefox/')) return 'Firefox';
  return 'Unknown';
}

function App() {
  const [activeTab, setActiveTab] = useState<'practice' | 'originals'>('practice');
  const [storageReady, setStorageReady] = useState(false);
  const [showChromeWarning, setShowChromeWarning] = useState(false);
  const [leftWidth, setLeftWidth] = useState(50); // 左侧宽度百分比
  // 全局拖拽状态通过 ref 存储，避免 useEffect 闭包问题
  const isDraggingRef = useRef(false);
  const { loadHistory, loadOriginals, setOriginal, reset } = useRecitationStore();

  const [isDragging, setIsDragging] = useState(false);
  const [viewingOriginal, setViewingOriginal] = useState<OriginalItem | null>(null);
  const [editingOriginal, setEditingOriginal] = useState<OriginalItem | null>(null);
  const [isAddingOriginal, setIsAddingOriginal] = useState(false);
  const [viewingCategory, setViewingCategory] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const dismissChromeWarning = () => {
    setShowChromeWarning(false);
    localStorage.setItem('chrome_warning_dismissed', '1');
  };

  const handleSelectOriginal = (item: OriginalItem) => {
    reset();
    setOriginal(item.content);
    setActiveTab('practice');
  };
  
  useEffect(() => {
    let cancelled = false;
    initStorage()
      .catch(() => {})
      .finally(() => {
        if (cancelled) return;
        loadHistory();
        loadOriginals();
        setStorageReady(true);
      });
    requestPersistentStorage().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [loadHistory, loadOriginals]);

  useEffect(() => {
    const browser = detectBrowser();
    const dismissed = localStorage.getItem('chrome_warning_dismissed');
    if ((browser === 'Chrome' || browser === 'Edge') && !dismissed) {
      setShowChromeWarning(true);
    }
  }, []);

  useEffect(() => {
    const handler = () => setActiveTab('originals');
    window.addEventListener('navigateToOriginals', handler);
    return () => window.removeEventListener('navigateToOriginals', handler);
  }, []);

  if (!storageReady) {
    return (
      <div className="h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-primary-600 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-slate-100 flex flex-col">
      <Header activeTab={activeTab} onTabChange={setActiveTab} />

      {showChromeWarning && (
        <div className="bg-amber-50 border-b border-amber-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0" />
              <p className="text-sm text-amber-800">
                Chrome/Edge 浏览器的语音识别依赖 Google 服务，当前网络环境下不可用。语音功能请使用 <strong>Safari</strong> 浏览器。
              </p>
            </div>
            <button
              onClick={dismissChromeWarning}
              className="flex-shrink-0 p-1 text-amber-500 hover:text-amber-700 hover:bg-amber-100 rounded transition-colors"
              title="不再提示"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
      
      <main className="flex-1 flex flex-col px-4 sm:px-6 lg:px-8 overflow-hidden">
        {activeTab === 'practice' && (
          <div
            ref={containerRef}
            className="flex-1 flex flex-col min-h-0"
            style={{ userSelect: isDragging ? 'none' : undefined }}
          >
            <div className="flex-1 flex overflow-hidden">
              <div style={{ width: `${leftWidth}%`, minWidth: 0 }} className="min-h-0 flex flex-col">
                <OriginalInput />
              </div>

              {/* 左右拖拽分隔条 */}
              <div
                className="w-3 flex-shrink-0 flex items-center justify-center group cursor-col-resize"
                onMouseDown={(e) => {
                  e.preventDefault();
                  if (!containerRef.current) return;
                  const rect = containerRef.current.getBoundingClientRect();
                  const startX = e.clientX;
                  const startWidth = leftWidth;
                  const rectWidth = rect.width;
                  isDraggingRef.current = true;
                  setIsDragging(true);

                  const handleMove = (ev: MouseEvent) => {
                    const deltaX = ev.clientX - startX;
                    const deltaPct = (deltaX / rectWidth) * 100;
                    setLeftWidth(Math.max(20, Math.min(80, startWidth + deltaPct)));
                  };
                  const handleUp = () => {
                    isDraggingRef.current = false;
                    setIsDragging(false);
                    document.removeEventListener('mousemove', handleMove);
                    document.removeEventListener('mouseup', handleUp);
                  };
                  document.addEventListener('mousemove', handleMove);
                  document.addEventListener('mouseup', handleUp);
                }}
                title="拖拽调整宽度"
              >
                <div className={`w-1 h-12 rounded-full transition-colors ${isDragging ? 'bg-primary-500' : 'bg-gray-300 group-hover:bg-primary-400'}`} />
              </div>

              <div style={{ width: `${100 - leftWidth}%`, minWidth: 0 }} className="min-h-0 flex flex-col">
                <RecitationArea />
              </div>
            </div>

            {/* 评分结果 */}
            <div className="flex-shrink-0">
              <EvaluationResult />
            </div>
          </div>
        )}
        
        {activeTab === 'originals' && (
          <>
              {isAddingOriginal || editingOriginal !== null ? (
                <div className="flex-1 flex flex-col overflow-hidden">
                  <OriginalEditor
                    isOpen={true}
                    onClose={() => {
                      setIsAddingOriginal(false);
                      setEditingOriginal(null);
                    }}
                    item={editingOriginal}
                    onSave={() => {
                      setIsAddingOriginal(false);
                      setEditingOriginal(null);
                      loadOriginals();
                      // 如果编辑的是当前查看的 item，刷新详情页数据
                      if (viewingOriginal) {
                        const updated = getOriginalById(viewingOriginal.id);
                        if (updated) {
                          setViewingOriginal(updated);
                        }
                      }
                    }}
                    mode="page"
                  />
                </div>
              ) : viewingOriginal ? (
              <div className="flex-1 flex flex-col overflow-hidden">
                <OriginalDetailView
                  item={viewingOriginal}
                  onBack={() => setViewingOriginal(null)}
                  onRecite={handleSelectOriginal}
                  onEdit={() => setEditingOriginal(viewingOriginal)}
                />
              </div>
            ) : viewingCategory ? (
              <CategoryListView
                category={viewingCategory}
                onBack={() => setViewingCategory(null)}
                onViewDetail={setViewingOriginal}
                onRecite={handleSelectOriginal}
                onEdit={setEditingOriginal}
              />
            ) : (
              <div className="flex-1 overflow-y-auto">
                <OriginalList
                  onSelect={handleSelectOriginal}
                  onViewDetail={setViewingOriginal}
                  onEditDetail={setEditingOriginal}
                  onViewCategory={setViewingCategory}
                  onAdd={() => setIsAddingOriginal(true)}
                />
              </div>
            )}
          </>
        )}
      </main>
      
      <footer className="bg-white border-t border-gray-100 flex-shrink-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <p className="text-sm text-gray-500">
              背诵训练助手 - 提升表达能力，打造完美记忆
            </p>
            <p className="text-xs text-gray-400">
              数据保存在浏览器本地，可在原文库页导出备份
            </p>
          </div>
        </div>
      </footer>
      
    </div>
  );
}

export default App;