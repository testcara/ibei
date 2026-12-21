# 背诵训练助手（ibei）

一个基于 React + TypeScript + Vite 的背诵训练 Web 应用：输入或选择一段原文，通过浏览器语音识别（或手动输入）完成背诵，然后从内容覆盖度、表达准确度和完整度三个维度自动评分，并逐句、逐字标出遗漏和错误，帮助定位需要巩固的部分。

## 功能

- **训练模式**：左侧原文、右侧背诵区，中间分隔条可拖拽调整宽度。
- **语音识别**：使用浏览器内置 Web Speech API，支持中文 / 英文识别，识别结果会结合原文做智能纠错；无需后端服务或第三方 API。
- **背诵辅助**：开始背诵后自动隐藏原文，可朗读原文、临时查看原文、朗读自己的背诵内容；记录语速、停顿次数和节奏评分。
- **自动评分**：总分 = 内容覆盖度 50% + 表达准确度 30% + 完整度 20%；≥90 为优秀、≥75 为良好、≥60 为及格。评分后原文按字高亮：绿色匹配、灰色遗漏、红色错误。
- **原文库**：按分类管理原文，支持新增、编辑、查看详情和一键带入训练。
- **练习记录**：每次提交都会保存分数、等级和次数，可查看同一原文多轮练习的进步。
- **数据存储**：数据统一存入浏览器 IndexedDB，并通过原文库页的导出/导入备份 JSON 文件进行跨浏览器保存与恢复。

## 技术栈

React 18、TypeScript 5.8、Vite 6、Tailwind CSS 3、Zustand 4、Vitest。

## 快速开始

需要 Node.js 18 或更高版本。项目不需要配置任何环境变量。

```bash
# 安装依赖
npm install

# 启动开发服务器
npm run dev
```

打开终端输出的本地地址即可使用。项目根目录中历史遗留的 `.env` 已不再被使用，可以删除。

## 使用流程

1. 在顶部切换到**训练**页，在左侧粘贴或输入原文；也可以点左侧的“从原文库选择”，或到**原文库**页新增原文后一键带入。
2. 点击“开始背诵”：原文自动隐藏，点“开始录音”后朗读，识别文本实时出现在右侧；也可以用键盘直接输入。
3. 说完后点“停止录音”，再点“提交”。系统会给出总分、分项分数、逐句差异、改进建议和逐字高亮结果。
4. 点“再来一遍”清空背诵内容重新练习，同一原文的多轮成绩会累积显示；点“重置”清空整个训练区。
5. 需要切换识别语言时，使用右侧的语音模式菜单（中文 / 英文）。

**浏览器说明**：

- Chrome / Edge：内置识别依赖 Google 服务，某些网络环境下不可用，可能识别不出文字。
- Firefox：使用设备端本地识别，首次使用某种语言时应用会自动检查并下载对应语言包（体积较大），下载完成后才能识别；也可以直接在右侧文本框手动输入背诵内容。
- Safari：对内置识别支持较好。
- 麦克风权限需在浏览器弹窗中允许。

如果识别失败导致文本框为空，提交按钮会保持禁用；手动输入文字后即可提交。

## 数据备份

进入**原文库**页后，页面顶部提供两个备份按钮：

- **导出备份**：把当前原文库、练习记录和上次原文导出为 JSON 文件，建议定期保存到浏览器之外。
- **导入备份**：选择一个之前导出的 JSON 文件，按 id 合并到现有数据（保留更新更晚的版本）；历史记录最多保留最近 20 条。导入成功后页面会自动刷新。

应用启动时还会向浏览器申请持久化存储，降低站点数据被自动清理的概率。但浏览器本地数据始终存在被用户手动清除的风险，重要内容请定期导出备份。

## 常用命令

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 启动开发服务器（HMR） |
| `npm run build` | TypeScript 检查并构建生产版本到 `dist/` |
| `npm run preview` | 本地预览构建结果 |
| `npm run check` | 仅运行 TypeScript 类型检查 |
| `npm run lint` | 运行 ESLint |
| `npm test` | 运行 Vitest 测试 |
| `npm run test:watch` | 监听模式运行测试 |
| `npm run test:coverage` | 运行测试并生成覆盖率报告 |

## 目录结构

```text
src/
├── App.tsx                 # 页面布局、训练/原文库切换
├── components/             # 原文输入、背诵区、评分结果、原文库等 UI
├── hooks/                  # 主题等通用 Hook
├── lib/                    # 通用工具
├── pages/                  # 页面组件
├── store/                  # Zustand 状态：背诵练习
├── utils/                  # 语音识别、评分算法、文本分析、存储
└── test/                   # 测试基础设施
```

## 项目架构

应用是纯前端单页应用，无后端、无登录、无远端 API。整体分为四层：

```text
┌─────────────────────────────────────────────────────────────┐
│ 入口层    main.tsx → App.tsx                                  │
│           React 挂载、页面布局、训练 / 原文库 tab 切换、      │
│           左右分栏拖拽、存储初始化                            │
├─────────────────────────────────────────────────────────────┤
│ 视图层    components/                                         │
│   OriginalInput    原文输入 / 朗读 / 逐字高亮                  │
│   RecitationArea   录音、实时识别、纠错、提交入口              │
│   EvaluationResult 分数卡片、分项分数、练习趋势                │
│   OriginalList / OriginalEditor / OriginalDetailView /        │
│   CategoryListView 原文库的列表、编辑、详情、分类              │
│   Header           顶部导航（训练 / 原文库）                   │
├─────────────────────────────────────────────────────────────┤
│ 状态层    store/recitationStore.ts（Zustand 单一 store）      │
│   原文、背诵文本、评分结果、练习轮次、历史、原文库列表         │
│   所有写操作经此汇聚，再调用存储 / 评分工具                   │
├─────────────────────────────────────────────────────────────┤
│ 能力层    utils/                                              │
│   speechRecognition  浏览器 Web Speech API 封装、语言包检查    │
│   speechCorrection   音译纠正、智能纠错、识别结果分析          │
│   smartRecitation    智能标点、节奏分析、自适应纠错            │
│   textAnalyzer       逐字差异比对、三维评分、等级判定          │
│   storageUtils       IndexedDB 读写、缓存、备份导出 / 导入     │
└─────────────────────────────────────────────────────────────┘
```

各层职责与关键文件：

- **入口层**：`src/main.tsx` 挂载 React；`src/App.tsx` 负责布局与 tab 切换，并在启动时等待 `initStorage()` 完成后才渲染页面，同时申请持久化存储。
- **视图层**：只负责展示与交互，不直接操作 IndexedDB；用户输入与按钮操作统一转为调用 store 的 action。
- **状态层**：`src/store/recitationStore.ts` 是唯一的全局状态源（Zustand），承载训练态与原文库态，是视图层与能力层之间的中介。
- **能力层**：纯函数 / 服务模块，被 store 或视图按需调用，彼此之间基本无环依赖。评分算法见 `src/utils/textAnalyzer.ts`，语音识别见 `src/utils/speechRecognition.ts`，存储逻辑见 `src/utils/storageUtils.ts`。

> 仓库中还有若干历史遗留、当前未被主流程引用的文件：`components/Empty.tsx`、`components/HistoryList.tsx`、`components/DifferenceCompare.tsx`、`pages/Home.tsx`、`hooks/useTheme.ts`、`utils/similarityCalculator.ts`。它们不参与运行，仅作保留。

## 数据流

### 1. 启动加载

```text
App 挂载
  └─ initStorage()                       storageUtils
       ├─ 打开 IndexedDB，必要时从 localStorage 迁移旧数据
       ├─ 读取 originals / history / lastOriginal 到内存缓存
       └─ 完成后 loadHistory() + loadOriginals() 灌入 Zustand
  └─ requestPersistentStorage()          向浏览器申请持久化存储
  └─ storageReady = true → 渲染页面
```

### 2. 背诵训练（核心链路）

```text
① 原文来源
   手动输入 / 从原文库带入 → setOriginal(text) → store.original

② 录音与识别
   点“开始录音” → ensureSpeechLanguage() 检查并下载语言包
                → getSpeechService(mode).start()（中文 zh-CN / 英文 en-US，二选一）
   Web Speech 回调
     ├─ 中间结果 → setInterimText()（仅临时显示）
     └─ 最终结果 → phoneticCorrectEnglish() 音译纠正
                 → smartCorrectTranscript() 智能纠错
                 → setRecitation() 写入 store.recitation
                 → rhythmAnalyzer.onResult() 记录节奏

③ 提交评分
   点“提交” → evaluate()
     ├─ evaluateRecitation(original, recitation)  → scores / grade / characterMap
     ├─ 按原文 hash 累计 attempts 练习轮次
     ├─ upsertOriginalByContent() 更新原文库分数
     ├─ saveHistory() 写入练习历史
     └─ set({ evaluation }) → EvaluationResult 渲染分数与逐字高亮
```

### 3. 原文库与持久化

```text
新增 / 编辑原文 → saveOriginal() ─┐
删除原文        → deleteOriginal() ├─→ IndexedDB（原文字典）
按内容更新分数   → upsertOriginalByContent() ┘
提交练习        → saveHistory() ────────────→ IndexedDB（历史表）

导出备份 → createBackup()  从 IndexedDB 读出全部数据 → JSON 文件
导入备份 → parseBackup() + restoreBackup() 按 id 合并 → 回写 IndexedDB → 刷新页面
```

所有数据库写入都采用单条增量操作（避免整表覆盖），并在 `storageUtils` 内维护内存缓存，写库与读缓存并行，保证界面响应与数据一致。训练页输入的原文只存在于内存、不落库；需要长期保存的内容请通过原文库新增。
