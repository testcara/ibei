import { Trophy, AlertCircle, XCircle, ArrowRight, AlertTriangle, MinusCircle, TrendingUp } from 'lucide-react';
import { useRecitationStore } from '../store/recitationStore';
import { Problem } from '../utils/textAnalyzer';

const gradeConfig = {
  excellent: {
    label: '优秀',
    color: 'bg-success-500',
    textColor: 'text-success-600',
    bgColor: 'bg-success-50',
    description: '几乎完美的背诵，表达流畅自然',
    emoji: '🎉'
  },
  good: {
    label: '良好',
    color: 'bg-primary-500',
    textColor: 'text-primary-600',
    bgColor: 'bg-primary-50',
    description: '内容完整，表达较流畅，有少量问题',
    emoji: '👍'
  },
  pass: {
    label: '及格',
    color: 'bg-warning-500',
    textColor: 'text-warning-600',
    bgColor: 'bg-warning-50',
    description: '核心内容保留，但有明显遗漏或错误',
    emoji: '💪'
  },
  improve: {
    label: '需改进',
    color: 'bg-danger-500',
    textColor: 'text-danger-600',
    bgColor: 'bg-danger-50',
    description: '内容缺失严重，需要加强练习',
    emoji: '📚'
  }
};

const problemTypeConfig: Record<string, { icon: typeof MinusCircle; color: string; bg: string; label: string }> = {
  missing: { icon: MinusCircle, color: 'text-danger-500', bg: 'bg-danger-50', label: '遗漏' },
  error: { icon: XCircle, color: 'text-danger-600', bg: 'bg-danger-100', label: '错误' },
  order: { icon: ArrowRight, color: 'text-warning-500', bg: 'bg-warning-50', label: '顺序错误' },
  unclear: { icon: AlertCircle, color: 'text-warning-600', bg: 'bg-warning-100', label: '表达不清' },
  redundant: { icon: AlertTriangle, color: 'text-primary-500', bg: 'bg-primary-50', label: '冗余' },
  incomplete: { icon: AlertCircle, color: 'text-danger-500', bg: 'bg-danger-50', label: '不完整' },
};

const scoreItems = [
  { key: 'coverage', label: '内容覆盖', weight: '50%', color: 'bg-blue-500' },
  { key: 'accuracy', label: '表达准确', weight: '30%', color: 'bg-purple-500' },
  { key: 'completeness', label: '完整度', weight: '20%', color: 'bg-green-500' }
];

export function EvaluationResult() {
  const { evaluation, attempts } = useRecitationStore();
  
  if (!evaluation) return null;
  
  const { scores, grade } = evaluation;
  const gradeInfo = gradeConfig[grade];
  
  const renderProblem = (problem: Problem, index: number) => {
    const config = problemTypeConfig[problem.type] || problemTypeConfig.missing;
    const Icon = config.icon;
    
    return (
      <div
        key={index}
        className={`flex items-start gap-3 p-3 rounded-lg ${config.bg} animate-slide-up`}
        style={{ animationDelay: `${index * 0.1}s` }}
      >
        <Icon className={`w-5 h-5 ${config.color} flex-shrink-0 mt-0.5`} />
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${config.bg} ${config.color}`}>
              {config.label}
            </span>
            <span className="text-xs text-gray-500">{problem.location}</span>
          </div>
          <p className="text-sm text-gray-700 mt-1">{problem.description}</p>
        </div>
      </div>
    );
  };

  // 分数趋势 sparkline
  const renderAttemptTrend = () => {
    if (attempts.length < 2) return null;

    const maxScore = Math.max(...attempts.map(a => a.score), 100);
    const minScore = Math.min(...attempts.map(a => a.score), 0);
    const range = maxScore - minScore || 1;
    const width = 200;
    const height = 40;

    const points = attempts.map((a, i) => {
      const x = (i / Math.max(attempts.length - 1, 1)) * width;
      const y = height - ((a.score - minScore) / range) * height;
      return `${x},${y}`;
    }).join(' ');

    const isUpward = attempts[attempts.length - 1].score > attempts[0].score;

    return (
      <div className="flex items-center gap-2 mt-2">
        <TrendingUp className={`w-4 h-4 ${isUpward ? 'text-success-500' : 'text-gray-400'}`} />
        <span className="text-xs text-gray-500">练习趋势：</span>
        <div className="flex items-end gap-1">
          {attempts.map((a, i) => (
            <div key={i} className="flex flex-col items-center">
              <span className="text-xs font-medium text-gray-700">{a.score}</span>
              <div
                className="w-5 rounded-t bg-blue-400 transition-all"
                style={{ height: `${Math.max((a.score / 100) * 32, 4)}px` }}
              />
            </div>
          ))}
        </div>
        <svg className="w-[100px] h-[40px] hidden sm:block" viewBox={`0 0 ${width} ${height}`}>
          <polyline
            points={points}
            fill="none"
            stroke={isUpward ? '#22c55e' : '#94a3b8'}
            strokeWidth="2"
          />
          {attempts.map((a, i) => {
            const x = (i / Math.max(attempts.length - 1, 1)) * width;
            const y = height - ((a.score - minScore) / range) * height;
            return (
              <circle key={i} cx={x} cy={y} r="3" fill={isUpward ? '#22c55e' : '#94a3b8'} />
            );
          })}
        </svg>
      </div>
    );
  };
  
  return (
    <div className="animate-fade-in">
      {/* 评分卡片 */}
      <div className={`card ${gradeInfo.bgColor} border-transparent`}>
        <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className={`score-badge ${gradeInfo.color} text-white`}>
              {scores.total}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <Trophy className={`w-5 h-5 ${gradeInfo.textColor}`} />
                <span className={`text-2xl font-bold ${gradeInfo.textColor}`}>{gradeInfo.label}</span>
                <span className="text-xl">{gradeInfo.emoji}</span>
              </div>
              <p className="text-sm text-gray-600 mt-1">{gradeInfo.description}</p>
              {renderAttemptTrend()}
            </div>
          </div>
          
          <div className="grid grid-cols-3 gap-4 w-full sm:w-auto">
            {scoreItems.map((item) => (
              <div key={item.key} className="bg-white/80 backdrop-blur rounded-xl p-3 text-center">
                <div className="text-2xl font-bold text-gray-900">{scores[item.key as keyof typeof scores]}</div>
                <div className="text-xs text-gray-500 mt-1">{item.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 操作区 */}
      <div className="flex gap-3 mt-4">
        <button
          onClick={() => {
            useRecitationStore.getState().reset();
            window.dispatchEvent(new CustomEvent('navigateToOriginals'));
          }}
          className="btn-secondary px-4 py-2 text-sm"
        >
          换一篇
        </button>
      </div>
    </div>
  );
}
