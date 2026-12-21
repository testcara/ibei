import { useState, useEffect, useRef } from 'react';
import { X, Save, ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { OriginalItem, saveOriginal, generateId, getAllCategories, addUserCategory, removeUserCategory, getUserCategories } from '../utils/storageUtils';
import { MarkdownContent } from './MarkdownContent';

interface OriginalEditorProps {
  isOpen: boolean;
  onClose: () => void;
  item: OriginalItem | null;
  onSave: () => void;
  mode?: 'modal' | 'page';
}

const DEFAULT_CATEGORIES = ['诗词', '散文'];

function getPlainTextLength(text: string): number {
  return text
    .replace(/<[^>]+>/g, '')
    .replace(/[#*>`\-_\[\]\(\)!]/g, '')
    .trim().length;
}

interface ToolbarBtnProps {
  label: string;
  title: string;
  onClick: () => void;
}

function ToolbarButton({ label, title, onClick }: ToolbarBtnProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className="px-2 py-1 text-xs font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded transition-colors"
    >
      {label}
    </button>
  );
}

function ColorButton({ color, onClick }: { color: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="文字颜色"
      className="w-5 h-5 rounded-full border border-gray-200 hover:scale-110 transition-transform"
      style={{ backgroundColor: color }}
    />
  );
}

export function OriginalEditor({ isOpen, onClose, item, onSave, mode = 'modal' }: OriginalEditorProps) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState('散文');
  const [allCategories, setAllCategories] = useState<string[]>(DEFAULT_CATEGORIES);
  const [showNewCategoryInput, setShowNewCategoryInput] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [isPreview, setIsPreview] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  
  useEffect(() => {
    setAllCategories(getAllCategories());
    if (item) {
      setTitle(item.title);
      setContent(item.content);
      setCategory(item.category || '散文');
    } else {
      setTitle('');
      setContent('');
      setCategory('散文');
    }
    setError('');
    setShowNewCategoryInput(false);
    setNewCategoryName('');
    setIsPreview(false);
  }, [item, isOpen]);

  const insertMarkdown = (before: string, after: string = '') => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = content.slice(start, end);
    const newContent = content.slice(0, start) + before + selected + after + content.slice(end);
    setContent(newContent);
    requestAnimationFrame(() => {
      const newCursor = start + before.length + selected.length;
      textarea.selectionStart = newCursor;
      textarea.selectionEnd = newCursor;
      textarea.focus();
    });
  };
  
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    if (!title.trim()) {
      setError('请输入标题');
      return;
    }
    
    if (!content.trim()) {
      setError('请输入原文内容');
      return;
    }
    
    setIsLoading(true);
    
    setTimeout(() => {
      const originalItem: OriginalItem = {
        id: item?.id || generateId(),
        title: title.trim(),
        content: content.trim(),
        category,
        createdAt: item?.createdAt || Date.now(),
        updatedAt: Date.now()
      };
      
      saveOriginal(originalItem);
      setIsLoading(false);
      onSave();
    }, 300);
  };
  
  const handleCategorySelect = (value: string) => {
    setCategory(value);
    setShowNewCategoryInput(false);
  };

  const handleAddNewCategory = () => {
    if (newCategoryName.trim()) {
      addUserCategory(newCategoryName.trim());
      setAllCategories(getAllCategories());
      setCategory(newCategoryName.trim());
      setShowNewCategoryInput(false);
      setNewCategoryName('');
    }
  };

  const handleDeleteCategory = (cat: string) => {
    if (DEFAULT_CATEGORIES.includes(cat)) return; // 不能删除默认分类
    removeUserCategory(cat);
    setAllCategories(getAllCategories());
    if (category === cat) setCategory('散文');
  };
  
  if (!isOpen) return null;

  // 页面模式
  if (mode === 'page') {
    return (
      <div className="flex-1 flex flex-col min-h-0">
        {/* 顶部导航栏 */}
        <div className="flex items-center justify-between mb-4 flex-shrink-0">
          <button
            onClick={onClose}
            className="flex items-center gap-2 text-gray-600 hover:text-gray-900 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            <span className="text-sm font-medium">返回列表</span>
          </button>
          <div className="flex items-center gap-2">
            <Save className="w-5 h-5 text-primary-600" />
            <h2 className="text-lg font-bold text-gray-900">
              {item ? '编辑原文' : '添加原文'}
            </h2>
          </div>
        </div>

        {/* 编辑表单 */}
        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0 bg-white rounded-xl shadow-sm border border-gray-100 p-6 space-y-4">
          <div className="flex-shrink-0">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              标题 <span className="text-danger-500">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="给这段原文起个标题"
              className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all"
            />
          </div>

          <div className="flex-shrink-0">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              分类
            </label>
            <div className="flex flex-wrap gap-2 mb-2">
              {allCategories.map(cat => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleCategorySelect(cat)}
                  className={`group px-3 py-1.5 rounded-full text-sm font-medium transition-all relative ${
                    category === cat
                      ? 'bg-primary-600 text-white'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {cat}
                  {!DEFAULT_CATEGORIES.includes(cat) && (
                    <span
                      onClick={(e) => { e.stopPropagation(); handleDeleteCategory(cat); }}
                      className={`ml-1 opacity-0 group-hover:opacity-100 transition-opacity ${
                        category === cat ? 'text-primary-200 hover:text-white' : 'text-gray-400 hover:text-danger-500'
                      }`}
                      title="删除此分组"
                    >
                      <Trash2 className="w-3 h-3 inline" />
                    </span>
                  )}
                </button>
              ))}
              {showNewCategoryInput ? (
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddNewCategory(); } }}
                    placeholder="新分组名称"
                    className="px-3 py-1.5 border border-primary-300 rounded-full text-sm w-28 focus:ring-1 focus:ring-primary-500 outline-none"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={handleAddNewCategory}
                    disabled={!newCategoryName.trim()}
                    className="text-primary-600 hover:text-primary-700 disabled:opacity-30"
                  >
                    <Save className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => { setShowNewCategoryInput(false); setNewCategoryName(''); }}
                    className="text-gray-400 hover:text-gray-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowNewCategoryInput(true)}
                  className="px-3 py-1.5 rounded-full text-sm font-medium bg-gray-50 border border-dashed border-gray-300 text-gray-500 hover:border-primary-400 hover:text-primary-600 transition-all flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  新建分组
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex items-center justify-between mb-1">
              <label className="block text-sm font-medium text-gray-700">
                原文内容 <span className="text-danger-500">*</span>
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setIsPreview(false)}
                  className={`px-2 py-0.5 text-xs rounded ${!isPreview ? 'bg-primary-100 text-primary-700' : 'text-gray-500 hover:text-gray-700'}`}
                >
                  编辑
                </button>
                <button
                  type="button"
                  onClick={() => setIsPreview(true)}
                  className={`px-2 py-0.5 text-xs rounded ${isPreview ? 'bg-primary-100 text-primary-700' : 'text-gray-500 hover:text-gray-700'}`}
                >
                  预览
                </button>
              </div>
            </div>
            {!isPreview && (
              <div className="flex items-center gap-1 mb-1 flex-wrap">
                <ToolbarButton label="B" title="加粗" onClick={() => insertMarkdown('**', '**')} />
                <ToolbarButton label="I" title="斜体" onClick={() => insertMarkdown('*', '*')} />
                <ToolbarButton label="H" title="标题" onClick={() => insertMarkdown('## ', '')} />
                <ToolbarButton label="&quot;" title="引用" onClick={() => insertMarkdown('> ', '')} />
                <ToolbarButton label="•" title="无序列表" onClick={() => insertMarkdown('- ', '')} />
                <ToolbarButton label="1." title="有序列表" onClick={() => insertMarkdown('1. ', '')} />
                <div className="w-px h-4 bg-gray-200 mx-1" />
                <ColorButton color="#ef4444" onClick={() => insertMarkdown('<span style="color:#ef4444">', '</span>')} />
                <ColorButton color="#3b82f6" onClick={() => insertMarkdown('<span style="color:#3b82f6">', '</span>')} />
                <ColorButton color="#22c55e" onClick={() => insertMarkdown('<span style="color:#22c55e">', '</span>')} />
              </div>
            )}
            <div className="flex-1 min-h-0 relative border border-gray-200 rounded-lg overflow-hidden">
              {!isPreview ? (
                <textarea
                  ref={textareaRef}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="输入或粘贴要背诵的原文内容，支持 Markdown 语法..."
                  className="absolute inset-0 w-full h-full px-4 py-2.5 focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all resize-none"
                />
              ) : (
                <div className="absolute inset-0 w-full h-full px-4 py-2.5 overflow-y-auto bg-gray-50">
                  <MarkdownContent content={content} />
                </div>
              )}
            </div>
            <p className="text-xs text-gray-400 mt-1 text-right">
              {getPlainTextLength(content)} 字
            </p>
          </div>

          {error && (
            <div className="p-3 bg-danger-50 border border-danger-200 rounded-lg flex-shrink-0">
              <p className="text-sm text-danger-700">{error}</p>
            </div>
          )}

          <div className="flex gap-3 pt-2 flex-shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 border border-gray-200 text-gray-700 font-medium rounded-lg hover:bg-gray-50 transition-colors"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={isLoading}
              className="flex-1 py-2.5 bg-gradient-to-r from-primary-600 to-blue-500 text-white font-medium rounded-lg hover:from-primary-700 hover:to-blue-600 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <span className="flex items-center justify-center gap-2">
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                  保存中...
                </span>
              ) : (
                '保存'
              )}
            </button>
          </div>
        </form>
      </div>
    );
  }

  // 模态模式
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="bg-gradient-to-r from-primary-600 to-blue-500 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Save className="w-5 h-5 text-white" />
            <h2 className="text-xl font-bold text-white">
              {item ? '编辑原文' : '添加原文'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 hover:bg-white/20 rounded-full transition-colors"
          >
            <X className="w-5 h-5 text-white" />
          </button>
        </div>
        
        <div className="p-6 overflow-y-auto flex-1">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                标题 <span className="text-danger-500">*</span>
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="给这段原文起个标题"
                className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all"
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                分类
              </label>
              <div className="flex flex-wrap gap-2 mb-2">
                {allCategories.map(cat => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => handleCategorySelect(cat)}
                    className={`group px-3 py-1.5 rounded-full text-sm font-medium transition-all relative ${
                      category === cat
                        ? 'bg-primary-600 text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {cat}
                    {!DEFAULT_CATEGORIES.includes(cat) && (
                      <span
                        onClick={(e) => { e.stopPropagation(); handleDeleteCategory(cat); }}
                        className={`ml-1 opacity-0 group-hover:opacity-100 transition-opacity ${
                          category === cat ? 'text-primary-200 hover:text-white' : 'text-gray-400 hover:text-danger-500'
                        }`}
                        title="删除此分组"
                      >
                        <Trash2 className="w-3 h-3 inline" />
                      </span>
                    )}
                  </button>
                ))}
                {showNewCategoryInput ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddNewCategory(); } }}
                      placeholder="新分组名称"
                      className="px-3 py-1.5 border border-primary-300 rounded-full text-sm w-28 focus:ring-1 focus:ring-primary-500 outline-none"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={handleAddNewCategory}
                      disabled={!newCategoryName.trim()}
                      className="text-primary-600 hover:text-primary-700 disabled:opacity-30"
                    >
                      <Save className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => { setShowNewCategoryInput(false); setNewCategoryName(''); }}
                      className="text-gray-400 hover:text-gray-600"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowNewCategoryInput(true)}
                    className="px-3 py-1.5 rounded-full text-sm font-medium bg-gray-50 border border-dashed border-gray-300 text-gray-500 hover:border-primary-400 hover:text-primary-600 transition-all flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    新建分组
                  </button>
                )}
              </div>
            </div>
            
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-sm font-medium text-gray-700">
                  原文内容 <span className="text-danger-500">*</span>
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setIsPreview(false)}
                    className={`px-2 py-0.5 text-xs rounded ${!isPreview ? 'bg-primary-100 text-primary-700' : 'text-gray-500 hover:text-gray-700'}`}
                  >
                    编辑
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPreview(true)}
                    className={`px-2 py-0.5 text-xs rounded ${isPreview ? 'bg-primary-100 text-primary-700' : 'text-gray-500 hover:text-gray-700'}`}
                  >
                    预览
                  </button>
                </div>
              </div>
              {!isPreview && (
                <div className="flex items-center gap-1 mb-1 flex-wrap">
                  <ToolbarButton label="B" title="加粗" onClick={() => insertMarkdown('**', '**')} />
                  <ToolbarButton label="I" title="斜体" onClick={() => insertMarkdown('*', '*')} />
                  <ToolbarButton label="H" title="标题" onClick={() => insertMarkdown('## ', '')} />
                  <ToolbarButton label="&quot;" title="引用" onClick={() => insertMarkdown('> ', '')} />
                  <ToolbarButton label="•" title="无序列表" onClick={() => insertMarkdown('- ', '')} />
                  <ToolbarButton label="1." title="有序列表" onClick={() => insertMarkdown('1. ', '')} />
                  <div className="w-px h-4 bg-gray-200 mx-1" />
                  <ColorButton color="#ef4444" onClick={() => insertMarkdown('<span style="color:#ef4444">', '</span>')} />
                  <ColorButton color="#3b82f6" onClick={() => insertMarkdown('<span style="color:#3b82f6">', '</span>')} />
                  <ColorButton color="#22c55e" onClick={() => insertMarkdown('<span style="color:#22c55e">', '</span>')} />
                </div>
              )}
              <div className="border border-gray-200 rounded-lg overflow-hidden">
                {!isPreview ? (
                  <textarea
                    ref={textareaRef}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="输入或粘贴要背诵的原文内容，支持 Markdown 语法..."
                    rows={8}
                    className="w-full px-4 py-2.5 focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all resize-none"
                  />
                ) : (
                  <div className="w-full px-4 py-2.5 min-h-[12rem] max-h-64 overflow-y-auto bg-gray-50">
                    <MarkdownContent content={content} />
                  </div>
                )}
              </div>
              <p className="text-xs text-gray-400 mt-1 text-right">
                {getPlainTextLength(content)} 字
              </p>
            </div>
            
            {error && (
              <div className="p-3 bg-danger-50 border border-danger-200 rounded-lg">
                <p className="text-sm text-danger-700">{error}</p>
              </div>
            )}
            
            <div className="flex gap-3">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 border border-gray-200 text-gray-700 font-medium rounded-lg hover:bg-gray-50 transition-colors"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={isLoading}
                className="flex-1 py-2.5 bg-gradient-to-r from-primary-600 to-blue-500 text-white font-medium rounded-lg hover:from-primary-700 hover:to-blue-600 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoading ? (
                  <span className="flex items-center justify-center gap-2">
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                    保存中...
                  </span>
                ) : (
                  '保存'
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}