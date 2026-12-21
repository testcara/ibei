import { create } from 'zustand';
import { EvaluationResult } from '../utils/textAnalyzer';
import { evaluateRecitation } from '../utils/textAnalyzer';
import { loadHistory, saveHistory, deleteHistory, clearAllHistory, SyncRecord, saveOriginal, deleteOriginal, loadFromLocal, clearLocal, OriginalItem, upsertOriginalByContent } from '../utils/storageUtils';

export interface AttemptRecord {
  score: number;
  grade: string;
  timestamp: number;
}

interface RecitationStore {
  // 基础状态
  original: string;
  recitation: string;
  isReciting: boolean;
  evaluation: EvaluationResult | null;
  isEvaluating: boolean;
  error: string | null;

  // 多次练习跟踪
  attempts: AttemptRecord[];
  currentOriginalHash: string;

  // 历史
  history: SyncRecord[];
  isLoadingHistory: boolean;

  // 操作
  setOriginal: (text: string) => void;
  setRecitation: (text: string) => void;
  toggleRecording: () => void;
  startReciting: () => void;
  stopReciting: () => void;
  evaluate: () => void;
  retry: () => void;
  reset: () => void;
  setEvaluationById: (id: string) => Promise<void>;
  loadHistory: () => Promise<void>;
  deleteRecord: (id: string) => Promise<void>;
  clearHistory: () => Promise<void>;

  // 原文库
  originals: OriginalItem[];
  addOriginal: (content: string, title: string) => void;
  removeOriginal: (id: string) => void;
  getOriginalById: (id: string) => OriginalItem | undefined;
  loadOriginals: () => void;
}

function hashText(text: string): string {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return String(hash);
}

export const useRecitationStore = create<RecitationStore>()((set, get) => ({
      original: '',
      recitation: '',
      isReciting: false,
      evaluation: null,
      isEvaluating: false,
      error: null,
      attempts: [],
      currentOriginalHash: '',
      history: [],
      isLoadingHistory: false,
      originals: [],

      setOriginal: (text: string) => {
        const newHash = hashText(text.trim());
        const currentHash = get().currentOriginalHash;

        if (currentHash && newHash !== currentHash) {
          set({
            original: text,
            currentOriginalHash: '',
            attempts: [],
            evaluation: null,
            recitation: '',
            isReciting: false,
          });
        } else {
          set({ original: text });
        }
      },

      setRecitation: (text: string) => set({ recitation: text }),

      toggleRecording: () => {
        const { isReciting } = get();
        if (isReciting) {
          set({ isReciting: false });
        } else {
          set({
            isReciting: true,
            evaluation: null,
            error: null,
          });
        }
      },

      startReciting: () => {
        set({
          isReciting: true,
          evaluation: null,
          error: null,
        });
      },

      stopReciting: () => {
        set({ isReciting: false });
      },

      evaluate: () => {
        const { original, recitation, isEvaluating } = get();
        if (isEvaluating) return;

        if (!original.trim() || !recitation.trim()) {
          set({ error: '请先输入原文和背诵内容' });
          return;
        }

        set({ isEvaluating: true, error: null });

        const result = evaluateRecitation(original, recitation);

        const now = Date.now();
        const hash = hashText(original.trim());
        const currentHash = get().currentOriginalHash;
        const isSameOriginal = hash === currentHash;

        const newAttempts = isSameOriginal
          ? [
              ...get().attempts,
              { score: result.scores.total, grade: result.grade, timestamp: now },
            ]
          : [{ score: result.scores.total, grade: result.grade, timestamp: now }];

        const record: Omit<SyncRecord, 'id'> = {
          original,
          recitation,
          scores: result.scores,
          grade: result.grade,
          timestamp: now,
          attemptIndex: get().attempts.length + 1,
        };

        const updatedOriginals = upsertOriginalByContent(original, result.scores.total);

        set({
          evaluation: result,
          isEvaluating: false,
          isReciting: false,
          currentOriginalHash: hash,
          attempts: newAttempts,
          originals: updatedOriginals,
        });

        saveHistory(record);
        get().loadHistory().catch(() => {});
      },

      retry: () => {
        set({
          recitation: '',
          isReciting: true,
          evaluation: null,
          error: null,
        });
      },

      reset: () => {
        set({
          original: '',
          recitation: '',
          isReciting: false,
          evaluation: null,
          error: null,
          attempts: [],
          currentOriginalHash: '',
        });
      },

      setEvaluationById: async (id: string) => {
        const history = get().history;
        const record = history.find((r) => r.id === id);
        if (record) {
          const evaluation = evaluateRecitation(record.original, record.recitation);
          set({ evaluation });
        }
      },

      loadHistory: async () => {
        const currentHistory = get().history;
        if (currentHistory.length > 0) return;

        set({ isLoadingHistory: true });
        try {
          const records = await loadHistory();
          set({ history: records, isLoadingHistory: false });
        } catch {
          set({ isLoadingHistory: false });
        }
      },

      deleteRecord: async (id: string) => {
        await deleteHistory(id);
        const newHistory = get().history.filter(r => r.id !== id);
        set({ history: newHistory });
      },

      clearHistory: async () => {
        await clearAllHistory();
        set({ history: [] });
      },

      addOriginal: (content: string, title: string) => {
        const newItem: OriginalItem = {
          id: crypto.randomUUID(),
          title,
          content,
          createdAt: Date.now(),
        };
        const updated = [...get().originals, newItem];
        set({ originals: updated });
        saveOriginal(newItem);
      },

      removeOriginal: (id: string) => {
        const updated = get().originals.filter(o => o.id !== id);
        set({ originals: updated });
        if (updated.length === 0) {
          clearLocal();
        } else {
          deleteOriginal(id);
        }
      },

      getOriginalById: (id: string) => {
        return get().originals.find(o => o.id === id);
      },

      loadOriginals: () => {
        set({ originals: loadFromLocal() });
      },
    }));
