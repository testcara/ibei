import { useMemo } from 'react';
import { ArrowLeft, BookOpen, RotateCcw, PlayCircle, Edit } from 'lucide-react';
import { useRecitationStore } from '../store/recitationStore';
import { OriginalItem } from '../utils/storageUtils';

interface CategoryListViewProps {
  category: string;
  onBack: () => void;
  onViewDetail: (item: OriginalItem) => void;
  onRecite: (item: OriginalItem) => void;
  onEdit: (item: OriginalItem) => void;
}

function getScoreColorClass(score: number): string {
  if (score >= 85) return 'text-green-600 bg-green-50';
  if (score >= 70) return 'text-yellow-600 bg-yellow-50';
  return 'text-red-600 bg-red-50';
}

function formatDate(timestamp: number) {
  return new Date(timestamp).toLocaleDateString('zh-CN', {
    month: 'short',
    day: 'numeric',
  });
}

export function CategoryListView({ category, onBack, onViewDetail, onRecite, onEdit }: CategoryListViewProps) {
  const originals = useRecitationStore((s) => s.originals);
  const items = useMemo(() => originals.filter((i) => i.category === category), [originals, category]);

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="flex items-center gap-3 mb-5">
        <button
          onClick={onBack}
          className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
          title="返回列表"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-semibold text-gray-900">{category}</h2>
          <span className="text-sm text-gray-400 ml-1">{items.length} 篇</span>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <BookOpen className="w-12 h-12 text-gray-300 mx-auto mb-3" />
            <p className="text-sm text-gray-500">该分组下暂无文章</p>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 transition-all duration-300 hover:shadow-md"
            >
              <div className="flex items-start justify-between">
                <div className="flex-1 min-w-0">
                  <h3
                    className="text-base font-semibold text-gray-900 line-clamp-1 cursor-pointer hover:text-primary-600 transition-colors mb-2"
                    onClick={() => onViewDetail(item)}
                    title="点击查看全文"
                  >
                    {item.title}
                  </h3>
                  <p className="text-sm text-gray-600 line-clamp-2">{item.content}</p>
                  <p className="text-xs text-gray-400 mt-2 flex items-center gap-3 flex-wrap">
                    <span>
                      更新于 {formatDate(item.updatedAt || item.createdAt)} · {item.content.length} 字
                    </span>
                    {item.attemptCount !== undefined && item.attemptCount > 0 && (
                      <span className="flex items-center gap-1">
                        <RotateCcw className="w-3 h-3" />
                        已背 {item.attemptCount} 次
                      </span>
                    )}
                    {item.lastScore !== undefined && item.lastScore > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-xs font-medium ${getScoreColorClass(item.lastScore)}`}
                      >
                        {item.lastScore} 分
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-2 ml-4">
                  <button
                    onClick={() => onRecite(item)}
                    className="p-2 text-gray-400 hover:text-primary-600 transition-colors"
                    title="开始背诵"
                  >
                    <PlayCircle className="w-5 h-5" />
                  </button>
                  <button
                    onClick={() => onEdit(item)}
                    className="p-2 text-gray-400 hover:text-primary-600 transition-colors"
                    title="编辑"
                  >
                    <Edit className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
