import { useState } from 'react';
import { FolderOpen, HardDrive, AlertCircle, CheckCircle2 } from 'lucide-react';
import { getStorageInfo, useFileStorage, useBrowserStorage } from '../utils/storageUtils';
import { isFileSystemAccessSupported } from '../utils/fileStorageUtils';

export function StorageSettings() {
  const [isOpen, setIsOpen] = useState(false);
  const [storageInfo, setStorageInfo] = useState(getStorageInfo);
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');

  const handlePickDirectory = async () => {
    setStatus('loading');
    try {
      const dirName = await useFileStorage();
      setStorageInfo({ mode: 'file', dirName });
      setStatus('success');
      setMessage(`已切换到目录: ${dirName}`);
      setTimeout(() => setStatus('idle'), 2000);
    } catch (e) {
      setStatus('error');
      setMessage('选择目录失败，请重试');
      setTimeout(() => setStatus('idle'), 2000);
    }
  };

  const handleResetToBrowser = async () => {
    setStatus('loading');
    try {
      await useBrowserStorage();
      setStorageInfo({ mode: 'browser' });
      setStatus('success');
      setMessage('已切换回浏览器默认存储');
      setTimeout(() => setStatus('idle'), 2000);
    } catch {
      setStatus('error');
      setMessage('切换失败');
      setTimeout(() => setStatus('idle'), 2000);
    }
  };

  return (
    <div className="relative">
      <button
        onClick={() => {
          setStorageInfo(getStorageInfo());
          setIsOpen(!isOpen);
        }}
        className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm text-gray-500 hover:text-gray-700 hover:bg-gray-100 transition-colors"
        title="存储设置"
      >
        {storageInfo.mode === 'file' ? (
          <FolderOpen className="w-4 h-4 text-green-500" />
        ) : (
          <HardDrive className="w-4 h-4" />
        )}
        <span className="hidden sm:inline text-xs">
          {storageInfo.mode === 'file' ? storageInfo.dirName : '浏览器'}
        </span>
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
          <div className="absolute right-0 top-full mt-2 w-72 bg-white rounded-xl shadow-lg border border-gray-100 z-50 p-4">
            <h3 className="text-sm font-semibold text-gray-900 mb-3">存储设置</h3>

            <div className="flex items-center gap-2 mb-3 px-3 py-2 bg-gray-50 rounded-lg">
              {storageInfo.mode === 'file' ? (
                <>
                  <FolderOpen className="w-4 h-4 text-green-500" />
                  <div>
                    <p className="text-sm text-gray-700">本地目录: <strong>{storageInfo.dirName}</strong></p>
                    <p className="text-xs text-gray-400">数据存储为 JSON 文件</p>
                  </div>
                </>
              ) : (
                <>
                  <HardDrive className="w-4 h-4 text-gray-400" />
                  <div>
                    <p className="text-sm text-gray-700">浏览器默认存储</p>
                    <p className="text-xs text-gray-400">数据存储在 IndexedDB 中</p>
                  </div>
                </>
              )}
            </div>

            {!isFileSystemAccessSupported() && (
              <div className="flex items-start gap-2 mb-3 p-2 bg-amber-50 rounded-lg">
                <AlertCircle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
                <p className="text-xs text-amber-700">
                  当前浏览器不支持本地目录存储。请使用 Chrome 或 Edge 浏览器。
                </p>
              </div>
            )}

            <div className="space-y-2">
              {isFileSystemAccessSupported() && storageInfo.mode === 'browser' && (
                <button
                  onClick={handlePickDirectory}
                  disabled={status === 'loading'}
                  className="w-full flex items-center gap-2 px-3 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors text-sm font-medium disabled:opacity-50"
                >
                  <FolderOpen className="w-4 h-4" />
                  选择本地目录
                </button>
              )}

              {isFileSystemAccessSupported() && storageInfo.mode === 'file' && (
                <>
                  <button
                    onClick={handlePickDirectory}
                    disabled={status === 'loading'}
                    className="w-full flex items-center gap-2 px-3 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors text-sm font-medium disabled:opacity-50"
                  >
                    <FolderOpen className="w-4 h-4" />
                    更换目录
                  </button>
                  <button
                    onClick={handleResetToBrowser}
                    disabled={status === 'loading'}
                    className="w-full flex items-center gap-2 px-3 py-2 text-gray-500 rounded-lg hover:bg-gray-100 transition-colors text-sm disabled:opacity-50"
                  >
                    <HardDrive className="w-4 h-4" />
                    恢复浏览器存储
                  </button>
                </>
              )}
            </div>

            {status !== 'idle' && (
              <div className={`mt-3 flex items-center gap-2 p-2 rounded-lg text-xs ${
                status === 'success' ? 'bg-green-50 text-green-700' :
                status === 'error' ? 'bg-red-50 text-red-700' :
                'bg-gray-50 text-gray-500'
              }`}>
                {status === 'success' && <CheckCircle2 className="w-3 h-3" />}
                {status === 'error' && <AlertCircle className="w-3 h-3" />}
                {message}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
