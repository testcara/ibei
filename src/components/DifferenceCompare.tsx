import { GitCompare, PlusCircle, MinusCircle, Edit3 } from 'lucide-react';
import { useRecitationStore } from '../store/recitationStore';

export function DifferenceCompare() {
  const { evaluation, original, recitation } = useRecitationStore();
  
  if (!evaluation || !original.trim() || !recitation.trim()) return null;
  
  const { differences } = evaluation.analysis;
  
  const renderHighlightedText = () => {
    const originalParts: JSX.Element[] = [];
    const recitationParts: JSX.Element[] = [];
    
    differences.forEach((diff, index) => {
      if (diff.type === 'delete') {
        originalParts.push(
          <span key={`o-${index}`} className="bg-danger-200 text-danger-800 px-0.5 rounded">
            {diff.original}
          </span>
        );
        recitationParts.push(
          <span key={`r-${index}`} className="bg-danger-100 text-danger-600 px-0.5 rounded line-through">
            {diff.original}
          </span>
        );
      } else if (diff.type === 'add') {
        originalParts.push(
          <span key={`o-${index}`} className="bg-success-100 text-success-600 px-0.5 rounded line-through">
            {diff.recitation}
          </span>
        );
        recitationParts.push(
          <span key={`r-${index}`} className="bg-success-200 text-success-800 px-0.5 rounded">
            {diff.recitation}
          </span>
        );
      } else if (diff.type === 'modify') {
        originalParts.push(
          <span key={`o-${index}`} className="bg-warning-200 text-warning-800 px-0.5 rounded">
            {diff.original}
          </span>
        );
        recitationParts.push(
          <span key={`r-${index}`} className="bg-primary-200 text-primary-800 px-0.5 rounded">
            {diff.recitation}
          </span>
        );
      }
    });
    
    return { originalParts, recitationParts };
  };
  
  const { originalParts, recitationParts } = renderHighlightedText();
  
  return (
    <div className="card mt-4 animate-slide-up">
      <div className="flex items-center gap-2 mb-4">
        <GitCompare className="w-5 h-5 text-primary-600" />
        <h3 className="text-lg font-semibold text-gray-900">原文与背诵差异对比</h3>
      </div>
      
      <div className="flex flex-wrap gap-4 mb-4">
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 bg-danger-200 rounded"></span>
          <span className="text-sm text-gray-600">原文删除</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 bg-success-200 rounded"></span>
          <span className="text-sm text-gray-600">背诵新增</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 bg-warning-200 rounded"></span>
          <span className="text-sm text-gray-600">原文内容</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 bg-primary-200 rounded"></span>
          <span className="text-sm text-gray-600">修改内容</span>
        </div>
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-gray-50 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-3">
            <MinusCircle className="w-4 h-4 text-danger-500" />
            <span className="text-sm font-medium text-gray-700">原文</span>
          </div>
          <div className="text-sm text-gray-800 whitespace-pre-wrap leading-relaxed scrollbar-thin max-h-64 overflow-y-auto">
            {differences.length > 0 ? originalParts : original}
          </div>
        </div>
        
        <div className="bg-gray-50 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-3">
            <Edit3 className="w-4 h-4 text-primary-500" />
            <span className="text-sm font-medium text-gray-700">我的背诵</span>
          </div>
          <div className="text-sm text-gray-800 whitespace-pre-wrap leading-relaxed scrollbar-thin max-h-64 overflow-y-auto">
            {differences.length > 0 ? recitationParts : recitation}
          </div>
        </div>
      </div>
      
      {differences.length > 0 && (
        <div className="mt-4 p-3 bg-primary-50 rounded-lg">
          <div className="flex items-center gap-2 mb-2">
            <GitCompare className="w-4 h-4 text-primary-600" />
            <span className="text-sm font-medium text-primary-700">差异统计</span>
          </div>
          <div className="flex flex-wrap gap-4 text-sm">
            <div className="flex items-center gap-1">
              <MinusCircle className="w-4 h-4 text-danger-500" />
              <span className="text-gray-600">
                删除: {differences.filter(d => d.type === 'delete').length} 处
              </span>
            </div>
            <div className="flex items-center gap-1">
              <PlusCircle className="w-4 h-4 text-success-500" />
              <span className="text-gray-600">
                新增: {differences.filter(d => d.type === 'add').length} 处
              </span>
            </div>
            <div className="flex items-center gap-1">
              <Edit3 className="w-4 h-4 text-warning-500" />
              <span className="text-gray-600">
                修改: {differences.filter(d => d.type === 'modify').length} 处
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}