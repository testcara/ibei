import { ArrowLeft, BookOpen, Clock, RotateCcw, PlayCircle, Pencil } from 'lucide-react';
import { OriginalItem } from '../utils/storageUtils';
import { MarkdownContent } from './MarkdownContent';

interface OriginalDetailViewProps {
  item: OriginalItem;
  onBack: () => void;
  onRecite: (item: OriginalItem) => void;
  onEdit?: () => void;
}

function getScoreColorClass(score: number): string {
  if (score >= 85) return 'text-green-600 bg-green-50';
  if (score >= 70) return 'text-yellow-600 bg-yellow-50';
  return 'text-red-600 bg-red-50';
}

export function OriginalDetailView({ item, onBack, onRecite, onEdit }: OriginalDetailViewProps) {
  const formatDate = (timestamp: number) => {
    return new Date(timestamp).toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* 顶部导航栏 */}
      <div className="flex items-center justify-between mb-6 flex-shrink-0">
        <button
          onClick={onBack}
          className="flex items-center gap-2 text-gray-600 hover:text-gray-900 transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
          <span className="text-sm font-medium">返回列表</span>
        </button>
        <div className="flex items-center gap-3">
          {onEdit && (
            <button
              onClick={onEdit}
              className="flex items-center gap-2 px-4 py-2 text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded-lg font-medium transition-colors text-sm"
            >
              <Pencil className="w-4 h-4" />
              编辑
            </button>
          )}
          <button
            onClick={() => onRecite(item)}
            className="btn-primary flex items-center gap-2 text-sm"
          >
            <PlayCircle className="w-4 h-4" />
            开始背诵
          </button>
        </div>
      </div>

      {/* 原文标题区 */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 mb-4 flex-shrink-0">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 bg-primary-100 rounded-lg flex items-center justify-center">
            <BookOpen className="w-5 h-5 text-primary-600" />
          </div>
          <div className="flex-1">
            <h1 className="text-xl font-bold text-gray-900">{item.title}</h1>
            <div className="flex items-center gap-3 mt-1 flex-wrap">
              {item.category && (
                <span className="text-xs bg-primary-100 text-primary-700 px-2 py-0.5 rounded-full">
                  {item.category}
                </span>
              )}
              <span className="text-xs text-gray-400">
                <Clock className="w-3 h-3 inline mr-1" />
                {formatDate(item.updatedAt)}
              </span>
              <span className="text-xs text-gray-400">
                {item.content.length} 字
              </span>
              {item.attemptCount !== undefined && item.attemptCount > 0 && (
                <span className="text-xs text-gray-400 flex items-center gap-1">
                  <RotateCcw className="w-3 h-3" />
                  已背 {item.attemptCount} 次
                </span>
              )}
              {item.lastScore !== undefined && item.lastScore > 0 && (
                <span className={`text-xs font-medium px-1.5 py-0.5 rounded ${getScoreColorClass(item.lastScore)}`}>
                  {item.lastScore} 分
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 全文内容 */}
      <div className="flex-1 overflow-y-auto">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-8">
          <MarkdownContent content={item.content} className="text-gray-800 leading-relaxed text-base" />
        </div>
      </div>
    </div>
  );
}
