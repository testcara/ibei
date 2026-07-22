import { useState, useEffect, useMemo, useRef } from 'react';
import { BookOpen, Plus, Edit, Trash2, PlayCircle, Volume2, ChevronDown, ChevronUp, Filter, Search, RotateCcw, Tag, AlertTriangle } from 'lucide-react';
import { useRecitationStore } from '../store/recitationStore';
import { OriginalItem, updateItemCategory, getAllCategories } from '../utils/storageUtils';
import { OriginalEditor } from './OriginalEditor';

interface OriginalListProps {
  onSelect: (item: OriginalItem) => void;
  onViewDetail: (item: OriginalItem) => void;
  onEditDetail: (item: OriginalItem) => void;
  onViewCategory: (category: string) => void;
}

function getScoreColorClass(score: number): string {
  if (score >= 85) return 'text-green-600 bg-green-50';
  if (score >= 70) return 'text-yellow-600 bg-yellow-50';
  return 'text-red-600 bg-red-50';
}

export function OriginalList({ onSelect, onViewDetail, onEditDetail, onViewCategory }: OriginalListProps) {
  const originals = useRecitationStore((s) => s.originals);
  const loadOriginals = useRecitationStore((s) => s.loadOriginals);
  const removeOriginal = useRecitationStore((s) => s.removeOriginal);
  const [selectedCategory, setSelectedCategory] = useState('全部');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<OriginalItem | null>(null);
  const [categoryDropdownId, setCategoryDropdownId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // 点击外部关闭分类下拉菜单
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setCategoryDropdownId(null);
      }
    };
    if (categoryDropdownId) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [categoryDropdownId]);

  useEffect(() => {
    loadOriginals();
  }, [loadOriginals]);

  const categories = useMemo(() => {
    const cats = new Set<string>();
    originals.forEach((item) => {
      if (item.category) cats.add(item.category);
    });
    return ['全部', ...Array.from(cats).sort()];
  }, [originals]);

  const handleAdd = () => {
    setEditingItem(null);
    setIsEditorOpen(true);
  };
  
  const handleEdit = (item: OriginalItem) => {
    onEditDetail(item);
  };

  const handleCategoryChange = (itemId: string, newCategory: string) => {
    updateItemCategory(itemId, newCategory);
    loadOriginals();
    setCategoryDropdownId(null);
  };
  
  const handleDelete = (id: string) => {
    setDeleteConfirmId(id);
  };

  const confirmDelete = () => {
    if (deleteConfirmId) {
      removeOriginal(deleteConfirmId);
    }
    setDeleteConfirmId(null);
  };

  const cancelDelete = () => {
    setDeleteConfirmId(null);
  };
  
  const handleSelect = (item: OriginalItem) => {
    onSelect(item);
  };
  
  const handleSpeak = (content: string) => {
    const utterance = new SpeechSynthesisUtterance(content);
    utterance.lang = 'zh-CN';
    utterance.rate = 0.9;
    window.speechSynthesis.speak(utterance);
  };
  
  const filteredOriginals = originals.filter(item => {
    const matchesCategory = selectedCategory === '全部' || item.category === selectedCategory;
    const matchesSearch = !searchQuery || 
                          item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          item.content.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });
  
  const formatDate = (timestamp: number) => {
    return new Date(timestamp).toLocaleDateString('zh-CN', {
      month: 'short',
      day: 'numeric'
    });
  };
  
  return (
    <div>
      {originals.length === 0 ? (
        <div className="card text-center py-12">
          <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <BookOpen className="w-8 h-8 text-gray-400" />
          </div>
          <h3 className="text-lg font-semibold text-gray-900 mb-2">暂无原文</h3>
          <p className="text-sm text-gray-500 mb-4">点击下方按钮添加需要背诵的原文</p>
          <button
            onClick={handleAdd}
            className="btn-primary flex items-center gap-2 mx-auto"
          >
            <Plus className="w-5 h-5" />
            添加原文
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900">原文列表</h2>
            <button
              onClick={handleAdd}
              className="btn-primary flex items-center gap-2"
            >
              <Plus className="w-5 h-5" />
              添加原文
            </button>
          </div>
          
          <div className="flex flex-col sm:flex-row gap-3 mb-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索标题或内容..."
                className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
              />
            </div>
            <div className="relative">
              <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="pl-10 pr-8 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none appearance-none bg-white"
              >
                {categories.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
          </div>
          
          <div className="space-y-3">
            {filteredOriginals.map((item) => (
              <div
                key={item.id}
                className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden transition-all duration-300 hover:shadow-md"
              >
                <div className="p-4">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <h3
                          className="text-base font-semibold text-gray-900 line-clamp-1 cursor-pointer hover:text-primary-600 transition-colors"
                          onClick={() => onViewDetail(item)}
                          title="点击查看全文"
                        >
                          {item.title}
                        </h3>
                        <div className="relative flex items-center gap-0.5" ref={categoryDropdownId === item.id ? dropdownRef : undefined}>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onViewCategory(item.category || '未分类');
                            }}
                            className="text-xs bg-primary-100 text-primary-700 pl-2 pr-1 py-0.5 rounded-l-full hover:bg-primary-200 transition-colors cursor-pointer flex items-center gap-1"
                            title={`查看所有「${item.category || '未分类'}」的文章`}
                          >
                            <Tag className="w-2.5 h-2.5" />
                            {item.category || '未分类'}
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setCategoryDropdownId(categoryDropdownId === item.id ? null : item.id);
                            }}
                            className="text-xs bg-primary-100 text-primary-600 pr-2 py-0.5 rounded-r-full hover:bg-primary-200 transition-colors cursor-pointer border-l border-primary-200"
                            title="修改分组"
                          >
                            <ChevronDown className="w-2.5 h-2.5" />
                          </button>
                          {categoryDropdownId === item.id && (
                            <div className="absolute top-full left-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg z-50 py-1 min-w-[100px]">
                              {getAllCategories().map(cat => (
                                <button
                                  key={cat}
                                  onClick={() => handleCategoryChange(item.id, cat)}
                                  className={`w-full text-left px-3 py-1.5 text-xs hover:bg-gray-50 transition-colors ${
                                    item.category === cat ? 'text-primary-600 font-medium bg-primary-50' : 'text-gray-700'
                                  }`}
                                >
                                  {cat}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                      <p className="text-sm text-gray-600 line-clamp-2">
                        {item.content}
                      </p>
                      <p className="text-xs text-gray-400 mt-2 flex items-center gap-3 flex-wrap">
                        <span>更新于 {formatDate(item.updatedAt)} · {item.content.length} 字</span>
                        {item.attemptCount !== undefined && item.attemptCount > 0 && (
                          <span className="flex items-center gap-1">
                            <RotateCcw className="w-3 h-3" />
                            已背 {item.attemptCount} 次
                          </span>
                        )}
                        {item.lastScore !== undefined && item.lastScore > 0 && (
                          <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${getScoreColorClass(item.lastScore)}`}>
                            {item.lastScore} 分
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 ml-4">
                      <button
                        onClick={() => handleSelect(item)}
                        className="p-2 text-gray-400 hover:text-primary-600 transition-colors"
                        title="开始背诵"
                      >
                        <PlayCircle className="w-5 h-5" />
                      </button>
                      <button
                        onClick={() => handleSpeak(item.content)}
                        className="p-2 text-gray-400 hover:text-success-600 transition-colors"
                        title="朗读"
                      >
                        <Volume2 className="w-5 h-5" />
                      </button>
                      <button
                        onClick={() => handleEdit(item)}
                        className="p-2 text-gray-400 hover:text-primary-600 transition-colors"
                        title="编辑"
                      >
                        <Edit className="w-5 h-5" />
                      </button>
                      <button
                        onClick={() => handleDelete(item.id)}
                        className="p-2 text-gray-400 hover:text-danger-500 transition-colors"
                        title="删除"
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                  
                  {item.content.length > 90 && (
                    <button
                    onClick={() => setExpandedId(expandedId === item.id ? null : item.id)}
                    className="flex items-center gap-1 mt-3 text-sm text-gray-500 hover:text-gray-700 transition-colors"
                  >
                    {expandedId === item.id ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                    {expandedId === item.id ? '收起内容' : '查看全文'}
                  </button>
                  )}
                  
                  {expandedId === item.id && (
                    <div className="mt-3 p-3 bg-gray-50 rounded-lg">
                      <p className="text-sm text-gray-700 whitespace-pre-wrap">
                        {item.content}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
          
          <p className="text-xs text-gray-400 mt-4 text-center">
            共 {filteredOriginals.length} 条原文
          </p>
        </>
      )}
      
      <OriginalEditor
        isOpen={isEditorOpen}
        onClose={() => {
          setIsEditorOpen(false);
          setEditingItem(null);
        }}
        item={editingItem}
        onSave={() => {
          loadOriginals();
          setIsEditorOpen(false);
          setEditingItem(null);
        }}
      />

      {deleteConfirmId && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-sm w-full p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center flex-shrink-0">
                <AlertTriangle className="w-5 h-5 text-red-500" />
              </div>
              <h3 className="text-lg font-semibold text-gray-900">确认删除</h3>
            </div>
            <p className="text-sm text-gray-600 mb-6">
              删除后无法恢复，确定要删除这个原文吗？
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={cancelDelete}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
              >
                取消
              </button>
              <button
                onClick={confirmDelete}
                className="px-4 py-2 text-sm font-medium text-white bg-red-500 rounded-lg hover:bg-red-600 transition-colors"
              >
                确定删除
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}