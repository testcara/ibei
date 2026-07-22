import { Clock, Trash2, Eye, ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import { useRecitationStore } from '../store/recitationStore';
import { SyncRecord } from '../utils/storageUtils';

const gradeColors = {
  excellent: 'bg-success-100 text-success-700',
  good: 'bg-primary-100 text-primary-700',
  pass: 'bg-warning-100 text-warning-700',
  improve: 'bg-danger-100 text-danger-700'
};

const gradeLabels = {
  excellent: '优秀',
  good: '良好',
  pass: '及格',
  improve: '需改进'
};

function formatTime(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const diff = now.getTime() - timestamp;
  
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`;
  
  return date.toLocaleDateString('zh-CN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

interface HistoryItemProps {
  record: SyncRecord;
  onLoad: (record: SyncRecord) => void;
  onDelete: (id: string) => void;
}

function HistoryItem({ record, onLoad, onDelete }: HistoryItemProps) {
  const [expanded, setExpanded] = useState(false);
  const { scores, grade } = record;

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden transition-all duration-300 hover:shadow-md">
      <div className="p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className={`score-badge ${gradeColors[grade]} text-lg`}>
              {scores.total}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className={`text-sm font-medium px-2 py-0.5 rounded-full ${gradeColors[grade]}`}>
                  {gradeLabels[grade]}
                </span>
                <span className="text-sm text-gray-500 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {formatTime(record.timestamp)}
                </span>
                {record.attemptIndex && record.attemptIndex > 1 && (
                  <span className="text-xs text-gray-400">第 {record.attemptIndex} 次</span>
                )}
              </div>
              <p className="text-sm text-gray-600 mt-1 line-clamp-2">
                {record.original.length > 50 ? record.original.substring(0, 50) + '...' : record.original}
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            <button
              onClick={() => setExpanded(!expanded)}
              className="p-2 text-gray-400 hover:text-gray-600 transition-colors"
            >
              {expanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
            </button>
            <button
              onClick={() => onLoad(record)}
              className="p-2 text-gray-400 hover:text-primary-600 transition-colors"
              title="查看详情"
            >
              <Eye className="w-5 h-5" />
            </button>
            <button
              onClick={() => onDelete(record.id)}
              className="p-2 text-gray-400 hover:text-danger-500 transition-colors"
              title="删除记录"
            >
              <Trash2 className="w-5 h-5" />
            </button>
          </div>
        </div>
        
        <div className="flex gap-4 mt-3">
          <div className="text-center">
            <div className="text-sm font-medium text-gray-900">{scores.coverage}</div>
            <div className="text-xs text-gray-500">覆盖</div>
          </div>
          <div className="text-center">
            <div className="text-sm font-medium text-gray-900">{scores.accuracy}</div>
            <div className="text-xs text-gray-500">准确</div>
          </div>
          <div className="text-center">
            <div className="text-sm font-medium text-gray-900">{scores.completeness}</div>
            <div className="text-xs text-gray-500">完整</div>
          </div>
          <div className="text-center">
            <div className="text-sm font-medium text-gray-900">{scores.total}</div>
            <div className="text-xs text-gray-500">总分</div>
          </div>
        </div>
      </div>
      
      {expanded && (
        <div className="px-4 pb-4 border-t border-gray-100 pt-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-gray-50 rounded-lg p-3">
              <div className="text-xs font-medium text-gray-500 mb-2">原文</div>
              <div className="text-sm text-gray-700 whitespace-pre-wrap max-h-32 overflow-y-auto scrollbar-thin">
                {record.original}
              </div>
            </div>
            <div className="bg-gray-50 rounded-lg p-3">
              <div className="text-xs font-medium text-gray-500 mb-2">背诵内容</div>
              <div className="text-sm text-gray-700 whitespace-pre-wrap max-h-32 overflow-y-auto scrollbar-thin">
                {record.recitation}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function HistoryList() {
  const { history, loadHistory, deleteRecord, clearHistory } = useRecitationStore();
  
  const handleLoadRecord = (record: SyncRecord) => {
    const store = useRecitationStore.getState();
    store.setOriginal(record.original);
    store.setRecitation(record.recitation);
  };
  
  if (history.length === 0) {
    return (
      <div className="card text-center py-12">
        <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <Clock className="w-8 h-8 text-gray-400" />
        </div>
        <h3 className="text-lg font-semibold text-gray-900 mb-2">暂无历史记录</h3>
        <p className="text-sm text-gray-500">完成第一次背诵评价后，记录会保存在这里</p>
      </div>
    );
  }
  
  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-gray-900">历史记录</h2>
        <button
          onClick={clearHistory}
          className="text-sm text-danger-500 hover:text-danger-600 transition-colors"
        >
          清空全部
        </button>
      </div>
      
      <div className="space-y-3">
        {history.map((record) => (
          <HistoryItem
            key={record.id}
            record={record}
            onLoad={handleLoadRecord}
            onDelete={deleteRecord}
          />
        ))}
      </div>
      
      <p className="text-xs text-gray-400 mt-4 text-center">
        最近 {history.length} 条记录，最多保存 20 条
      </p>
    </div>
  );
}
