---
Author: "@xingkaixin"
Updated: 2026-04-12
Status: Draft
---

# klip-0-roundtable-product-prd

## 背景

- 现有 AI 编程工具（Claude Code、Codex、Cursor）均以单一模型与用户一对一对话为主，缺乏多模型并行视角
- 多模型讨论场景目前只能靠用户手动在不同工具间切换，结果无法聚合，过程无法追溯
- 不同厂商模型在训练数据、推理风格上存在真实差异，这种差异在设计决策、架构评审等场景下具有信息价值
- 现有 agent 编排工具（如 LangGraph、CrewAI）偏向自动化流水线，用户是旁观者，无法介入过程
- 没有产品将「多模型圆桌讨论」与「主持人动态控场」结合为一个可交互的 UI 产品

## 目标

1. 提供一个 Electron 桌面客户端，用户可在其中创建多 agent 圆桌会议，指定各 agent 使用的 coding agent 工具与身份
2. 实现「发言轮 + 评审轮」两阶段循环机制，支持主持人在任意时机介入、批注、更新资源
3. 每轮讨论产出可追溯的发言记录、投票结果、共识列表
4. **通过 ACP（Agent Client Protocol）接入各家 coding agent 工具**（Claude Code、Codex、Gemini CLI、Kimi CLI 等），用户使用自己的订阅额度而非额外支付 API 费用
5. 直连 LLM API 作为 fallback，供未安装对应 agent CLI 的用户使用
6. 用户可为每场会议挂载资源（代码库目录、文件、网页链接），agent 发言时可引用这些资源

## 非目标

- 本文不涉及 agent 之间的实时流式通信（第一版发言为非流式批量输出）
- 不实现云端同步或多用户协作，第一版为单机自部署
- 不自动执行代码或写入文件，会议产物仅为文本记录
- 不提供模型微调或 fine-tune 功能
- 不自行实现 ACP JSON-RPC 层，依赖 `acpx` 作为底层 ACP client

## 前置依赖

- 用户本机已安装对应 agent CLI 工具（如 `claude`、`codex`、`gemini` 等），Roundtable 通过 ACP 驱动这些工具
- `acpx` 作为 npm 全局依赖，在 Electron app 首次启动时自动检测并提示安装（`npm i -g acpx`）
- fallback 路径：若用户未安装对应 CLI，可配置直连 API Key 使用

## 术语表

- `圆桌（Roundtable）`：一场多 agent 讨论会议的容器，包含参与者、资源、议题、轮次记录
- `议事上下文（SessionContext）`：调度层维护的结构化状态，包含共识列表、分歧点、资源引用、轮次历史
- `发言轮（SpeakRound）`：所有 agent 隔离独立输出，互相看不到彼此内容的阶段
- `评审轮（ReviewRound）`：共享上一发言轮全部内容后，各 agent 对每条发言投票（同意/异议/存疑）的阶段
- `主持人（Host）`：用户自己在圆桌中的身份，拥有批注、废弃资源、添加材料、终止讨论的权限
- `共识（Consensus）`：评审轮投票后被多数 agent 标记为同意、无实质异议的结论，沉淀后不再重复讨论
- `分歧点（Divergence）`：评审轮中存在异议的条目，自动成为下一发言轮的重点议题
- `ACP 适配器（ACPAdapter）`：通过 `acpx` CLI 驱动本地 coding agent 的适配器实现，实现 `AgentAdapter` 接口
- `API 适配器（APIAdapter）`：直连 LLM REST API 的 fallback 适配器实现，实现 `AgentAdapter` 接口

## 设计概览

1. **圆桌空间（UI）**：主视图为圆形座位布局，每个 agent 占一个座位，主持人固定在某一位置，座位状态随发言/评审进展实时更新
2. **两阶段循环（Core）**：发言轮 → 评审轮 → 主持人确认 → 下一轮，循环 N 次后结束并输出总结
3. **议事上下文对象（Core）**：调度层在每次 agent 调用前构建注入上下文，包含当前共识、分歧点、剩余轮数、资源摘要，序列化为文本通过 stdin 传入 agent
4. **资源管理（UI + Core）**：用户可在会议开始前或过程中添加/废弃资源，废弃资源对后续 agent 不可见
5. **ACP 接入层（Core）**：优先通过 `acpx` 驱动本地 coding agent，利用用户已有订阅额度；直连 API 作为 fallback
6. **本地持久化（Server）**：会议记录存入 SQLite，支持历史查阅和中途恢复
7. **内嵌 Server（Desktop）**：后端以 `utilityProcess` 方式随 Electron 启动，用户无感知，端口本地绑定

## 核心数据结构

```typescript
interface Roundtable {
  id: string
  title: string
  topic: string
  totalRounds: number
  currentRound: number
  status: 'idle' | 'speaking' | 'reviewing' | 'done'
  agents: Agent[]
  resources: Resource[]
  rounds: Round[]
  consensus: ConsensusItem[]
  divergences: DivergenceItem[]
  createdAt: string
}

interface Agent {
  id: string
  name: string
  role: string
  avatarColor: string
  adapter: 'openai' | 'anthropic' | 'acp'
  model: string
  apiKey?: string       // 若未填则读全局配置
  baseURL?: string
  systemPrompt?: string
}

interface Resource {
  id: string
  type: 'file' | 'directory' | 'url' | 'text'
  label: string
  path?: string
  url?: string
  content?: string
  note?: string
  deprecated: boolean   // 被主持人废弃后为 true，后续 agent 不可见
}

interface Round {
  index: number
  phase: 'speak' | 'review'
  speeches: Speech[]
  votes: Vote[]
  hostAnnotations: Annotation[]
  resourcePatches: ResourcePatch[]  // 本轮资源变更记录
}

interface Speech {
  agentId: string
  content: string
  createdAt: string
}

interface Vote {
  agentId: string
  targetSpeechId: string
  value: 'agree' | 'dissent' | 'abstain'
  comment?: string
}

interface Annotation {
  id: string
  content: string
  targetSpeechId?: string  // 若为空则为广播批注
  createdAt: string
}

interface ConsensusItem {
  id: string
  content: string
  derivedFromRound: number
}

interface DivergenceItem {
  id: string
  content: string
  derivedFromRound: number
  resolved: boolean
}
```

## ACP 接入层设计

### AgentAdapter 接口

```typescript
interface AgentAdapter {
  type: 'acp' | 'api'
  agentId: string
  prompt(context: SessionContext, instruction: string): Promise<string>
  dispose(): Promise<void>
}
```

### ACP 适配器（优先路径）

通过 `acpx` CLI 驱动本地 coding agent，每个 agent 对应一个 named session。

```typescript
class ACPAdapter implements AgentAdapter {
  type = 'acp' as const
  agentId: string
  private sessionName: string   // e.g. "roundtable-{roundtableId}-{agentId}"
  private agentCommand: string  // e.g. "claude", "codex", "gemini"
  private cwd: string           // 圆桌挂载的工作目录
}
```

调用流程：

```
SessionOrchestrator
  └── ACPAdapter.prompt(context, instruction)
        1. 序列化 SessionContext 为 Markdown 文本（议事上下文 + 本次发言指令）
        2. 写入临时文件 /tmp/roundtable-{uuid}.md
        3. 执行：acpx --cwd {cwd} --format json --approve-reads
                     {agentCommand} -s {sessionName}
                     --file /tmp/roundtable-{uuid}.md
        4. 解析 NDJSON 事件流，提取最终 assistant 文本
        5. 清理临时文件，返回文本结果
```

支持的 agent 映射（基于 acpx 内置注册表 + 自定义）：

| agent 工具 | acpx 命令 | 订阅来源 |
|---|---|---|
| Claude Code | `claude` | Claude Pro / Max |
| Codex CLI | `codex` | ChatGPT Plus |
| Gemini CLI | `gemini` | Google One AI Premium |
| Kimi CLI | `kimi` | Kimi 订阅 |
| 自定义 | `--agent <command>` | 用户自行配置 |

session 生命周期：

- 圆桌开始时为每个 ACP agent 创建 named session：`acpx {agent} sessions new --name {sessionName}`
- 发言轮和评审轮复用同一 session，保持上下文连续性
- 圆桌结束时关闭所有 session：`acpx {agent} sessions close {sessionName}`

### API 适配器（fallback 路径）

用户未安装对应 CLI 时使用，直连 LLM REST API。

```typescript
class APIAdapter implements AgentAdapter {
  type = 'api' as const
  agentId: string
  private provider: 'openai' | 'anthropic' | 'openai-compatible'
  private model: string
  private apiKey: string
  private baseURL?: string
}
```

### 议事上下文序列化格式

注入给 agent 的文本结构（Markdown）：

```markdown
# 圆桌会议议事上下文

**议题**：{topic}
**当前轮次**：第 {currentRound} 轮 / 共 {totalRounds} 轮（剩余 {remainingRounds} 轮）
**当前阶段**：{发言轮 | 评审轮}
**你的角色**：{agent.role}

## 已达成共识
{consensus.map(c => `- ${c}`).join('\n') || '（暂无）'}

## 当前分歧点
{divergences.map(d => `- ${d}`).join('\n') || '（暂无）'}

## 可用资源
{resources.map(r => `- [${r.type}] ${r.label}${r.note ? '：' + r.note : ''}`).join('\n')}

## 主持人批注（本轮）
{hostAnnotations.join('\n') || '（无）'}

{/* 仅评审轮注入 */}
## 上一轮发言内容
{previousSpeeches.map(s => `### ${agentName(s.agentId)}\n${s.content}`).join('\n\n')}

---

# 本次任务

{instruction}
```

## 议事上下文注入格式

每次调用 agent 前，调度层构建以下结构注入 system prompt：

```typescript
interface SessionContext {
  topic: string
  currentRound: number
  totalRounds: number
  remainingRounds: number
  phase: 'speak' | 'review'
  consensus: string[]           // 已达成共识的结论列表
  divergences: string[]         // 当前未解决的分歧点
  resources: ResourceSummary[]  // 仅包含未废弃的资源摘要
  previousSpeeches?: Speech[]   // 评审轮时注入，发言轮时为空（隔离）
  hostAnnotations?: string[]    // 主持人本轮批注，广播给所有 agent
}
```

## 组件设计

```
desktop/src/
├── pages/
│   ├── Home.tsx              # 会议列表 + 新建入口
│   ├── Setup.tsx             # 圆桌配置（参与者、资源、议题）
│   └── Session.tsx           # 会议主界面
├── components/
│   ├── RoundtableCanvas.tsx  # 圆形座位布局，SVG/Canvas 渲染
│   ├── SeatNode.tsx          # 单个座位（头像、状态指示、投票徽章）
│   ├── SpeechFeed.tsx        # 发言流，支持批注覆层
│   ├── ResourcePanel.tsx     # 资源侧边栏，支持添加/废弃
│   ├── ConsensusPanel.tsx    # 共识列表展示
│   └── HostControls.tsx      # 底部主持人操作栏
```

## 数据存储

SQLite 表结构（通过 `better-sqlite3`）：

```sql
CREATE TABLE roundtables (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  topic TEXT NOT NULL,
  config JSON NOT NULL,   -- agents, resources, totalRounds
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE rounds (
  id TEXT PRIMARY KEY,
  roundtable_id TEXT NOT NULL REFERENCES roundtables(id),
  round_index INTEGER NOT NULL,
  phase TEXT NOT NULL,
  speeches JSON NOT NULL DEFAULT '[]',
  votes JSON NOT NULL DEFAULT '[]',
  annotations JSON NOT NULL DEFAULT '[]',
  resource_patches JSON NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE TABLE consensus (
  id TEXT PRIMARY KEY,
  roundtable_id TEXT NOT NULL REFERENCES roundtables(id),
  content TEXT NOT NULL,
  derived_from_round INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
```

## 实施阶段建议

### Phase 1：MVP（可跑通一次完整会议）

- [ ] monorepo 骨架（pnpm + electron-vite + packages/core、server、desktop、shared）
- [ ] `core`：`AgentAdapter` 接口定义
- [ ] `core`：`ACPAdapter` 实现（基于 `acpx` CLI，JSON 输出解析，named session 管理）
- [ ] `core`：`APIAdapter` 实现（OpenAI-compatible + Anthropic，作为 fallback）
- [ ] `core`：`SessionOrchestrator` 状态机，驱动发言轮 → 评审轮循环
- [ ] `core`：`SessionContext` 序列化为 Markdown 文本
- [ ] `server`：SQLite 持久化，REST API（创建会议、推进轮次、查询记录）
- [ ] `desktop`：启动时检测 `acpx` 是否已全局安装，未安装时引导用户
- [ ] `desktop`：Setup 页（配置参与者、选择 agent 工具/model、资源、议题）
- [ ] `desktop`：Session 页基础版（圆桌布局、发言流、底部操作栏）
- [ ] `desktop`：Electron `utilityProcess` 内嵌 server 启动

### Phase 2：主持人控场能力

- [ ] 批注功能（针对单条发言或广播）
- [ ] 资源动态添加/废弃
- [ ] 主持人跳过自己的发言
- [ ] 中途补充轮数
- [ ] 共识自动识别（评审轮投票聚合逻辑）

### Phase 3：体验与分发

- [ ] 会议历史列表与回放
- [ ] agent 全局 API Key 配置页
- [ ] 会议总结导出（Markdown）
- [ ] ACP 适配器（可选插件，挂载到 `AgentAdapter` 抽象层）
- [ ] landing 落地页（packages/landing）
- [ ] macOS/Windows 安装包打包与分发

## 待讨论事项

- **发言顺序与锚定效应**：发言轮内各 agent 是严格依序还是可配置为并发？依序时先发言者影响力偏大，是否需要第一轮强制并发隔离作为选项？（acpx `--no-wait` 支持并发派发，技术上可行）
- **共识判定阈值**：多少比例的「同意」票算共识？当前方案为多数同意且无异议，但 5 agent 中 3 同意 2 存疑是否达标待定
- **资源内容注入粒度**：代码库类资源是全量注入到议事上下文文本，还是交给 agent 自行通过 ACP 文件访问能力读取？后者更自然（agent 本来就有读文件的能力），但需要确认 `--cwd` 指向代码库时 agent 能否自主检索
- **acpx session 隔离策略**：发言轮要求各 agent 互相隔离，named session 本身已隔离，但需要确认同一 agent（如两个 Claude Code 实例）在同一 cwd 下用不同 session name 是否能完全独立运行

## 验收标准

- [ ] 用户可创建一场含 3 个以上 agent 的圆桌，指定各自模型和角色
- [ ] 发言轮内各 agent 独立调用，互相无法看到对方内容
- [ ] 评审轮内各 agent 可收到上一发言轮全部内容并输出投票
- [ ] 主持人批注在下一轮开始时广播给所有 agent
- [ ] 废弃资源在废弃后不再出现在 agent 的上下文中
- [ ] 会议记录在退出 app 后可从历史列表恢复查阅
- [ ] 单次会议（5 agent × 5 轮）平均耗时不超过 10 分钟（不含 API 响应时间）

## 关键参考位置

- `packages/core/src/adapters/` — AgentAdapter 接口与各模型实现
- `packages/core/src/orchestrator/` — SessionOrchestrator 状态机
- `packages/server/src/db/` — SQLite schema 与查询层
- `packages/desktop/src/pages/Session.tsx` — 会议主界面
- `packages/desktop/src/components/RoundtableCanvas.tsx` — 圆桌视图核心组件
