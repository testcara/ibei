import { BookOpen, Brain, FileText } from 'lucide-react';
import { StorageSettings } from './StorageSettings';

interface HeaderProps {
  activeTab: 'practice' | 'originals';
  onTabChange: (tab: 'practice' | 'originals') => void;
}

export function Header({ activeTab, onTabChange }: HeaderProps) {
  return (
    <header className="bg-white shadow-sm border-b border-gray-100 sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-primary-600 to-blue-500 rounded-xl flex items-center justify-center">
              <Brain className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900">背诵训练助手</h1>
              <p className="text-xs text-gray-500">提升表达能力，打造完美记忆</p>
            </div>
          </div>

          <nav className="flex items-center gap-1 bg-gray-100 rounded-lg p-1">
            <button
              onClick={() => onTabChange('practice')}
              className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 ${
                activeTab === 'practice'
                  ? 'bg-white text-primary-600 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span className="hidden sm:inline">训练</span>
            </button>
            <button
              onClick={() => onTabChange('originals')}
              className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 ${
                activeTab === 'originals'
                  ? 'bg-white text-primary-600 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <FileText className="w-4 h-4" />
              <span className="hidden sm:inline">原文库</span>
            </button>
          </nav>

          <div className="flex items-center gap-3">
            <StorageSettings />
          </div>
        </div>
      </div>
    </header>
  );
}
