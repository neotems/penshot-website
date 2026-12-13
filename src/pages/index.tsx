import React, {useEffect, useState} from 'react';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import versions from '../../versions.json';

const DOCS = `/docs/v${versions[0]}`;

type IconProps = {size?: number; sw?: number; children: React.ReactNode};

function Icon({size = 16, sw = 1.8, children}: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={sw}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true">
      {children}
    </svg>
  );
}

const icons = {
  check: (
    <Icon>
      <path d="m20 6-11 11-5-5" />
    </Icon>
  ),
  arrowRight: (
    <Icon sw={2}>
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </Icon>
  ),
  github: (
    <Icon>
      <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5a5.4 5.4 0 0 0-1.5-3.8 5 5 0 0 0-.1-3.7s-1.2-.4-4 1.5a13.4 13.4 0 0 0-7 0C4.6 1.6 3.4 2 3.4 2a5 5 0 0 0-.1 3.7A5.4 5.4 0 0 0 2 9.5c0 3.5 3 5.5 6 5.5a4.8 4.8 0 0 0-1 3.5v4" />
      <path d="M9 18c-3 1-3-1.5-4-2" />
    </Icon>
  ),
  star: (
    <Icon>
      <path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.3L5.8 21 7 14.2 2 9.3l6.9-1L12 2Z" />
    </Icon>
  ),
  memory: (
    <Icon size={18}>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M9 9h6v6H9z" />
      <path d="M9 2v2M15 2v2M9 20v2M15 20v2M2 9h2M2 15h2M20 9h2M20 15h2" />
    </Icon>
  ),
  split: (
    <Icon size={18}>
      <path d="M12 3v18" />
      <path d="m8 7-4 5 4 5" />
      <path d="m16 7 4 5-4 5" />
    </Icon>
  ),
  prompt: (
    <Icon size={18}>
      <path d="M4 5h16v12H8l-4 4V5Z" />
      <path d="M8 9h8M8 13h5" />
    </Icon>
  ),
  route: (
    <Icon size={18}>
      <circle cx="6" cy="6" r="2.5" />
      <circle cx="18" cy="18" r="2.5" />
      <path d="M8.5 6H15a3 3 0 0 1 3 3v2a3 3 0 0 1-3 3H9a3 3 0 0 0-3 3v.5" />
    </Icon>
  ),
  plug: (
    <Icon size={18}>
      <path d="M12 22v-5" />
      <path d="M9 8V2" />
      <path d="M15 8V2" />
      <path d="M18 8v5a6 6 0 0 1-12 0V8Z" />
    </Icon>
  ),
};

const docPaths: Record<string, string> = {
  'quick-start': 'getting-started/quick-start',
  overview: 'getting-started/overview',
  architecture: 'core-design/architecture',
  contracts: 'core-design/contracts',
  domain: 'core-design/domain',
  runtime: 'core-design/runtime',
  engine: 'core-design/engine',
  agents: 'core-design/agents',
  providers: 'core-design/providers',
  harness: 'core-design/harness',
  'plugin-runtime': 'core-design/plugin-runtime',
  adapters: 'core-design/adapters',
  consistency: 'core-design/consistency',
  checkpoint: 'core-design/checkpoint',
  nodes: 'core-design/nodes',
  'dev-guide': 'core-design/dev-guide',
  'window-planning': 'advanced/window-planning',
  'asset-handoff': 'advanced/asset-handoff',
  'model-routing': 'advanced/model-routing',
  'first-frame': 'advanced/first-frame',
  'human-in-the-loop': 'advanced/human-in-the-loop',
  integration: 'integrations/integration',
  mcp: 'integrations/mcp',
  plugins: 'integrations/plugins',
  'context-retrieval': 'knowledge/context-retrieval',
  changelog: 'getting-started/changelog',
  docker: 'getting-started/docker',
};

const docIcons: Record<string, React.ReactNode> = {
  'quick-start': (
    <Icon size={17}>
      <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09Z" />
      <path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2Z" />
      <path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0" />
      <path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" />
    </Icon>
  ),
  architecture: (
    <Icon size={17}>
      <path d="m12 2 9 5-9 5-9-5 9-5Z" />
      <path d="m3 12 9 5 9-5" />
      <path d="m3 17 9 5 9-5" />
    </Icon>
  ),
  consistency: (
    <Icon size={17}>
      <path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3Z" />
      <path d="m9 12 2 2 4-4" />
    </Icon>
  ),
  'asset-handoff': (
    <Icon size={17}>
      <path d="m12 2 9 5v10l-9 5-9-5V7Z" />
      <path d="m3.3 7 8.7 5 8.7-5" />
      <path d="M12 22V12" />
    </Icon>
  ),
  'model-routing': (
    <Icon size={17}>
      <circle cx="6" cy="6" r="2.5" />
      <circle cx="18" cy="18" r="2.5" />
      <path d="M8.5 6H15a3 3 0 0 1 3 3v2a3 3 0 0 1-3 3H9a3 3 0 0 0-3 3v.5" />
    </Icon>
  ),
  'first-frame': (
    <Icon size={17}>
      <path d="M12 3v18" />
      <path d="m8 7-4 5 4 5" />
      <path d="m16 7 4 5-4 5" />
    </Icon>
  ),
  integration: (
    <Icon size={17}>
      <path d="M12 22v-5" />
      <path d="M9 8V2" />
      <path d="M15 8V2" />
      <path d="M18 8v5a6 6 0 0 1-12 0V8Z" />
    </Icon>
  ),
  mcp: (
    <Icon size={17}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="m7 9 3 3-3 3M13 15h4" />
    </Icon>
  ),
  'rag-knowledge-base': (
    <Icon size={17}>
      <ellipse cx="12" cy="5" rx="8" ry="3" />
      <path d="M4 5v6c0 1.66 3.58 3 8 3s8-1.34 8-3V5" />
      <path d="M4 11v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6" />
    </Icon>
  ),
  contracts: (
    <Icon size={17}>
      <path d="M6 2h9l4 4v16H6Z" />
      <path d="M14 2v5h5" />
      <path d="M9 13h7M9 17h7" />
    </Icon>
  ),
  nodes: (
    <Icon size={17}>
      <circle cx="6" cy="6" r="2.5" />
      <circle cx="18" cy="6" r="2.5" />
      <circle cx="12" cy="18" r="2.5" />
      <path d="M8.5 6h7M7.2 8.2l3.6 7.6M16.8 8.2l-3.6 7.6" />
    </Icon>
  ),
  'window-planning': (
    <Icon size={17}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 9h18M9 4v16" />
    </Icon>
  ),
  'human-in-the-loop': (
    <Icon size={17}>
      <circle cx="10" cy="8" r="3" />
      <path d="M4 20a6 6 0 0 1 12 0" />
      <path d="m16 13 2 2 4-4" />
    </Icon>
  ),
  plugins: (
    <Icon size={17}>
      <path d="M9 3h6v4a2 2 0 0 0 4 0h2v6h-4a2 2 0 0 0 0 4v4H9v-4a2 2 0 0 0-4 0H3V9h4a2 2 0 0 0 0-4H3V3h6Z" />
    </Icon>
  ),
  'context-retrieval': (
    <Icon size={17}>
      <ellipse cx="12" cy="5" rx="8" ry="3" />
      <path d="M4 5v6c0 1.66 3.58 3 8 3s8-1.34 8-3V5" />
      <path d="M4 11v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6" />
    </Icon>
  ),
  engine: (
    <Icon size={17}>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1" />
    </Icon>
  ),
  harness: (
    <Icon size={17}>
      <path d="M12 3 4 7v5c0 5 3.4 8 8 9 4.6-1 8-4 8-9V7Z" />
      <path d="m9 12 2 2 4-4" />
    </Icon>
  ),
};

const copy = {
  'zh-Hans': {
    metaTitle: '把剧本拆成连贯的 AI 视频分镜',
    metaDescription:
      'PenShot 是一个基于 LangGraph 的开源剧本分镜智能体。自动解析剧本、拆分镜头、切割片段并生成中英双语视频提示词，附带资产计划与模型路由，输出可直接投喂 Sora、Veo、Runway、可灵的 5 秒级分镜脚本。',
    hero: {
      eyebrow: 'Open source · LangGraph multi-agent',
      titleA: '把剧本，拆成',
      titleB: '连贯的 AI 视频片段',
      sub: 'PenShot 是一个开源的剧本分镜智能体。自动完成剧本解析、镜头拆分、片段切割、提示词生成与模型路由，输出可直接投喂 Sora、Veo、Runway、可灵 的 5 秒级分镜脚本与资产清单。',
      primary: '快速开始',
      secondary: '浏览文档',
      github: 'GitHub',
      meta: ['Apache-2.0 License', 'Python 3.10+', 'pip install penshot'],
      stats: [
        {num: '12', unit: ' 个', label: 'LangGraph 节点，条件边回滚'},
        {num: '5', unit: ' 秒', label: '片段粒度，适配主流模型'},
        {num: '1.0', unit: '', label: 'FilmPlan 契约，双重校验'},
        {num: '4', unit: ' 种', label: 'SDK / CLI / REST / MCP 接入'},
      ],
    },
    why: {
      eyebrow: 'Why PenShot',
      title: '分镜的体力活，交给智能体',
      text: 'AI 视频模型一次只能生成 5–10 秒。要把两分钟的剧本变成成片，中间隔着几十次拆分、提示词编写与一致性校对。PenShot 把这一段自动化。',
      items: [
        {
          index: '01 / 时长限制',
          title: '剧本太长，模型吃不下',
          body: '两分钟的剧本需要拆成几十个片段。切在哪里、每段多长，直接决定成片是否流畅。',
          bold: '智能分段与时长规划',
          rest: '，输出模型友好的 5 秒级片段。',
        },
        {
          index: '02 / 视觉漂移',
          title: '角色换装、场景跳变',
          body: '每个片段独立生成，角色长相、服装、场景光线很容易前后不一致，拼接后立刻穿帮。',
          bold: '一致性契约 + 连续性守护 + 修复回路',
          rest: '，把一致性交给系统。',
        },
        {
          index: '03 / 提示词工程',
          title: '手写 Prompt 费时费力',
          body: '每个镜头都要写画面、风格、负面词，还要兼顾不同模型的格式与时长偏好。',
          bold: '中英双语提示词包',
          rest: '，正向、负面与音频提示词一次生成。',
        },
      ],
    },
    workflow: {
      eyebrow: 'Pipeline',
      title: '八段式分镜流水线',
      text: '从原始剧本到可执行的分镜提示词包与资产清单，每一步都有明确的输入、输出与失败降级。',
      steps: [
        {n: '01', title: '剧本解析', body: '识别场景、角色、对话与动作，建立一致性契约。', tag: 'parse_script'},
        {n: '02', title: '资产计划', body: '生成角色设定、道具与场景的资产计划，可选图片生成。', tag: 'generate_assets'},
        {n: '03', title: '镜头拆分', body: '按叙事与动作变化划分镜头，估算景别与时长。', tag: 'segment_shot'},
        {n: '04', title: '片段切割', body: '规则或 LLM 双模式切分，让单段适配 5 秒限制。', tag: 'split_video'},
        {n: '05', title: '提示词转换', body: '生成中英双语正向词、负面词与音频提示词。', tag: 'convert_prompt'},
        {n: '06', title: '模型路由', body: '按能力注册表选择模型与生成方式，支持首帧图生视频。', tag: 'route_model'},
        {n: '07', title: '质量审计', body: '11 项规则检查，把问题转成修复参数回流到转换节点。', tag: 'audit_quality'},
        {n: '08', title: '连续性守护', body: '跨片段校验角色、场景、道具与动作，并路由到对应阶段修复。', tag: 'continuity_check'},
      ],
      note: '八个业务节点之外，还有循环检查、错误处理与人工干预等控制节点。',
      link: '查看十二节点状态机',
    },
    capabilities: {
      eyebrow: 'Capabilities',
      title: '为分镜而生的工程能力',
      text: '不只是一个提示词模板：上下文、检索、资产、路由、审查与多协议接入，都在同一条链路里。',
      consistency: {
        title: '一致性契约，守住跨片段连贯',
        body: '解析阶段建立一致性契约，资产计划固定角色、道具与场景外观；转换阶段把契约与连续性注释注入每个片段，审查与守护阶段再按规则校验并回流修复。',
        rows: [
          ['一致性契约 · 全局元数据', 'contract'],
          ['资产计划 · 角色 / 道具 / 场景', 'assets'],
          ['短期上下文 · 本地词法检索', 'lexical'],
          ['连续性守护 · 修复路由', 'guardian'],
        ],
      },
      split: {
        title: '规则 + LLM 双模式切割',
        body: '短镜头按 2.5 秒均分，省成本且输出确定；超过阈值的镜头交给 LLM，在动作停顿、对话句末与情绪转折处切分。',
        track: ['2.5s', '2.5s', 'LLM 语义切分'],
        legend: ['规则均分', 'LLM 切分'],
      },
      prompts: {
        title: '中英双语提示词',
        body: '每个片段同时包含正向、负面与音频提示词，既能直接投喂模型，也方便人工审查。',
        chips: ['positive', 'negative', 'audio', 'style'],
        amberChip: 'positive',
      },
      routing: {
        title: '资产计划与模型路由',
        body: '按剧本自动生成角色设定、道具与场景资产，再依据能力注册表为每个片段选择模型与生成方式，支持首帧图生视频。',
        chips: ['asset_plan', 'runway_gen4', 'kling_3', 'sora_2'],
      },
      protocols: {
        title: '多协议接入',
        body: 'Python SDK、REST API、MCP Server 与 LangGraph 节点，按你的工程形态选择。',
        chips: ['SDK', 'REST', 'MCP', 'LangGraph'],
      },
    },
    output: {
      eyebrow: 'Output',
      title: '不是一段描述，',
      title2: '是一份可执行的分镜包',
      body: '每个片段都包含正向提示词、负面提示词、时长、目标模型、视觉风格与音频提示词。中英双语，模型与人都能读。',
      list: [
        '片段级提示词，可直接投喂 Runway、Sora、Veo、可灵',
        '负面词排除卡通、畸变手部、多余肢体与水印',
        '音频提示词包含环境音、角色台词、情绪与语速',
        '附带 asset_plan 与 route_plan，资产与模型选择可直接交给下游',
        '保留 task_id、一致性契约与质量门禁结果，分镜可双向追溯',
      ],
      link: '查看完整输出示例',
      board: {
        title: '深夜来电.json',
        meta: '13 片段 · 48.0s',
        shots: [
          ['全景：雨夜公寓客厅', 'cinematic wide shot · 冷色低照度', '4.0s', 'runway'],
          ['中景：林然蜷在沙发', 'medium shot · 米色毛毯与旧台灯', '3.0s', 'runway'],
          ['特写：手机屏幕亮起', 'close-up · 冷光映在脸上', '5.2s', 'runway'],
        ],
      },
    },
    integrations: {
      eyebrow: 'Integrations',
      title: '从 SDK 到容器，接进你的工作流',
      text: '可以嵌入自有服务，作为独立服务运行，或挂给支持 MCP 的 IDE 与 Agent 客户端。',
      note: '还提供同步 SDK、异步任务与插件扩展，详见',
      link: '集成指南',
      tabs: [
        {id: 'sdk', icon: 'SDK', title: 'Python SDK', body: '嵌入自有服务，一次调用拿到 FilmPlan'},
        {id: 'rest', icon: 'API', title: 'REST API', body: '/api/v1 下的 20+ 个端点，开箱即用'},
        {id: 'mcp', icon: 'MCP', title: 'MCP Server', body: '7 个工具，接入 Claude Desktop / Cursor'},
        {id: 'docker', icon: 'Docker', title: 'Docker 部署', body: '官方镜像启动 REST 服务，内置健康检查'},
      ],
      copy: '复制',
      copied: '已复制',
      panels: [
        {
          id: 'sdk',
          file: 'python · sdk',
          foot: [
            {label: '快速开始', to: `${DOCS}/getting-started/quick-start`},
            {label: '完整示例', href: 'https://github.com/neopen/story-shot-agent/tree/main/examples'},
          ],
        },
        {
          id: 'rest',
          file: 'bash · rest api',
          foot: [
            {label: 'REST 接口参考', to: `${DOCS}/integrations/integration`},
            {label: '源码仓库', href: 'https://github.com/neopen/story-shot-agent'},
          ],
        },
        {
          id: 'mcp',
          file: 'bash · mcp server',
          foot: [
            {label: 'MCP 服务文档', to: `${DOCS}/integrations/mcp`},
            {label: '7 个工具契约', to: `${DOCS}/integrations/mcp`},
          ],
        },
        {
          id: 'docker',
          file: 'bash · docker',
          foot: [
            {label: 'Docker 部署文档', to: `${DOCS}/getting-started/docker`},
            {label: 'Compose、Redis 与持久化', to: `${DOCS}/getting-started/docker`},
          ],
        },
      ],
    },
    usecases: {
      eyebrow: 'Use cases',
      title: '为这些创作场景准备',
      text: '共同点只有一个：已经有一个文字剧本，想低成本、高连贯地变成视频素材。',
      items: [
        {tag: '短视频创作', title: '把故事脚本变成日更素材', body: '编剧或自媒体作者输入故事，直接得到可逐段生成的分镜提示词，缩短从文字到成片的距离。'},
        {tag: '影视预可视化', title: '低成本完成分镜预演', body: '独立电影人与学生剧组在正式拍摄前，用 AI 片段验证镜头节奏、场景与角色设定。'},
        {tag: '游戏剧情', title: '快速原型过场动画', body: '独立游戏开发者把剧情文本转成过场分镜，先验证叙事，再投入正式美术资源。'},
        {tag: '教育培训', title: '把课程文字可视化', body: '在线教育与知识付费团队将讲稿拆成镜头脚本，批量生成课程视频的画面素材。'},
      ],
    },
    docs: {
      eyebrow: 'Documentation',
      title: '从快速开始到源码细节',
      text: '文档按使用路径组织：先跑通，再理解双编排与契约，然后掌握窗口、资产、路由与首帧，最后接入异步任务、插件与多端接口。',
      all: '浏览全部 32 篇文档',
      changelog: '查看更新日志',
      items: [
        {slug: 'quick-start', cat: '开始使用', title: '快速开始', body: '安装、配置 LLM，用 SDK 跑通第一次 FilmPlan 规划。'},
        {slug: 'architecture', cat: '核心设计', title: '整体架构', body: '分层、端口、依赖方向，以及 LangGraph 与 Native 双编排。'},
        {slug: 'contracts', cat: '核心设计', title: '共享契约', body: 'FilmPlan 1.0 的字段、时间轴语义与两级校验。'},
        {slug: 'engine', cat: '核心设计', title: '引擎层', body: '端口目录、执行器、Native 流水线与 LangGraph 内部组件。'},
        {slug: 'harness', cat: '核心设计', title: '执行治理层', body: '上下文、人工决策、配置清洗与 SSRF 防护。'},
        {slug: 'nodes', cat: '核心设计', title: '工作流节点', body: '十二个图节点、八态决策路由与三级循环防护。'},
        {slug: 'window-planning', cat: '进阶能力', title: '窗口规划', body: '按场景索引处理长剧本，用连续性上下文衔接窗口。'},
        {slug: 'asset-handoff', cat: '进阶能力', title: '资产计划与交接', body: 'asset_plan 与 asset_manifest：让下游生成资产再安全接回。'},
        {slug: 'model-routing', cat: '进阶能力', title: '模型路由', body: '能力注册表、规则优先级与可解释的 route_plan。'},
        {slug: 'human-in-the-loop', cat: '进阶能力', title: '人工介入与审批', body: '暂停、七种决策与 REST 审批接口的完整闭环。'},
        {slug: 'integration', cat: '集成与接口', title: '集成指南', body: 'SDK、CLI、REST 三条路径的接口、返回结构与错误码。'},
        {slug: 'plugins', cat: '集成与接口', title: '插件开发', body: '清单、能力、权限、FilmPlan 增强与端口提供者。'},
      ],
    },
    cta: {
      title: '给 PenShot 一个 Star，',
      title2: '把故事拍出来。',
      body: 'Apache-2.0 协议，支持本地部署与二次开发。欢迎提交 Issue、补充示例，或参与文档共建。',
      primary: '在 GitHub 查看',
      secondary: '阅读快速开始',
      note: 'pip install penshot · docker pull neotems/penshot',
    },
  },
  en: {
    metaTitle: 'Turn scripts into coherent AI video storyboards',
    metaDescription:
      'PenShot is an open-source screenplay-to-storyboard agent built on LangGraph. It parses scripts, splits shots, cuts fragments and writes bilingual prompts, with an asset plan and model routing, producing 5-second storyboards for Sora, Veo, Runway and Kling.',
    hero: {
      eyebrow: 'Open source · LangGraph multi-agent',
      titleA: 'Turn scripts into',
      titleB: 'coherent AI video shots',
      sub: 'PenShot is an open-source screenplay-to-storyboard agent. It parses scripts, splits shots, cuts fragments, writes prompts and routes models automatically — delivering 5-second storyboard scripts and asset lists you can feed straight into Sora, Veo, Runway and Kling.',
      primary: 'Get started',
      secondary: 'Browse docs',
      github: 'GitHub',
      meta: ['Apache-2.0 License', 'Python 3.10+', 'pip install penshot'],
      stats: [
        {num: '12', unit: '', label: 'LangGraph nodes with conditional rollback'},
        {num: '5', unit: 's', label: 'fragment granularity for mainstream models'},
        {num: '1.0', unit: '', label: 'FilmPlan contract with dual validation'},
        {num: '4', unit: '', label: 'integration paths: SDK, CLI, REST and MCP'},
      ],
    },
    why: {
      eyebrow: 'Why PenShot',
      title: 'Leave the storyboard grunt work to the agent',
      text: 'AI video models generate only 5–10 seconds at a time. Turning a two-minute script into footage takes dozens of splits, prompt drafts and consistency checks. PenShot automates that stretch.',
      items: [
        {
          index: '01 / Duration limits',
          title: 'Scripts are longer than models can take',
          body: 'A two-minute script becomes dozens of fragments. Where to cut and how long each runs decides whether the final cut flows.',
          bold: 'Smart segmentation and duration planning',
          rest: ' output model-friendly 5-second fragments.',
        },
        {
          index: '02 / Visual drift',
          title: 'Characters change clothes, scenes jump',
          body: 'Each fragment is generated independently, so faces, costumes and lighting drift; stitching exposes it instantly.',
          bold: 'Consistency contract + continuity guardian + repair loop',
          rest: ' hand coherence to the system.',
        },
        {
          index: '03 / Prompt engineering',
          title: 'Hand-written prompts are slow',
          body: "Every shot needs visuals, style and negative terms, plus each model's format and duration quirks.",
          bold: 'Bilingual prompt packages',
          rest: ' generate positive, negative and audio prompts in one pass.',
        },
      ],
    },
    workflow: {
      eyebrow: 'Pipeline',
      title: 'An eight-stage storyboard pipeline',
      text: 'From raw script to executable prompt packages and asset lists, every step has explicit inputs, outputs and failure degradation.',
      steps: [
        {n: '01', title: 'Script parsing', body: 'Identify scenes, characters, dialogue and action; build the consistency contract.', tag: 'parse_script'},
        {n: '02', title: 'Asset plan', body: 'Draft character sheets, props and scene assets; optional image generation.', tag: 'generate_assets'},
        {n: '03', title: 'Shot segmentation', body: 'Split by narrative and action beats; estimate framing and duration.', tag: 'segment_shot'},
        {n: '04', title: 'Fragment cutting', body: 'Rule-based or LLM splitting to fit the 5-second limit.', tag: 'split_video'},
        {n: '05', title: 'Prompt conversion', body: 'Generate bilingual positive, negative and audio prompts.', tag: 'convert_prompt'},
        {n: '06', title: 'Model routing', body: 'Pick models and modes from the capability registry; support first-frame image-to-video.', tag: 'route_model'},
        {n: '07', title: 'Quality audit', body: '11 rule checks feed repair parameters back to conversion.', tag: 'audit_quality'},
        {n: '08', title: 'Continuity guard', body: 'Cross-fragment checks for character, scene, prop and action, routed to the right repair stage.', tag: 'continuity_check'},
      ],
      note: 'Beyond the eight business nodes, control nodes handle loop checks, error handling and human intervention.',
      link: 'View the twelve-node state machine',
    },
    capabilities: {
      eyebrow: 'Capabilities',
      title: 'Engineering built for storyboards',
      text: 'Not a prompt template: context, retrieval, assets, routing, auditing and multi-protocol access all live in one pipeline.',
      consistency: {
        title: 'A consistency contract keeps fragments coherent',
        body: 'Parsing builds the contract; the asset plan fixes character, prop and scene looks; conversion injects the contract into every fragment; audit and guard validate and route repairs.',
        rows: [
          ['Consistency contract · global metadata', 'contract'],
          ['Asset plan · character / prop / scene', 'assets'],
          ['Short-term context · local lexical retrieval', 'lexical'],
          ['Continuity guard · repair routing', 'guardian'],
        ],
      },
      split: {
        title: 'Rule + LLM hybrid cutting',
        body: 'Short shots split evenly at 2.5 seconds for cost and determinism; longer shots go to the LLM, cutting at action pauses, sentence ends and emotional beats.',
        track: ['2.5s', '2.5s', 'LLM semantic split'],
        legend: ['Rule-based', 'LLM split'],
      },
      prompts: {
        title: 'Bilingual prompts',
        body: 'Every fragment carries positive, negative and audio prompts — ready for models and human review.',
        chips: ['positive', 'negative', 'audio', 'style'],
        amberChip: 'positive',
      },
      routing: {
        title: 'Asset plan and model routing',
        body: 'Generate character, prop and scene assets from the script, then pick a model and mode per fragment; first-frame image-to-video supported.',
        chips: ['asset_plan', 'runway_gen4', 'kling_3', 'sora_2'],
      },
      protocols: {
        title: 'Multi-protocol access',
        body: 'Python SDK, REST API, MCP Server and LangGraph nodes — choose what fits your stack.',
        chips: ['SDK', 'REST', 'MCP', 'LangGraph'],
      },
    },
    output: {
      eyebrow: 'Output',
      title: 'Not a description —',
      title2: 'an executable storyboard package',
      body: 'Each fragment includes positive and negative prompts, duration, target model, visual style and audio prompt. Chinese and English, readable by models and people.',
      list: [
        'Fragment-level prompts ready for Runway, Sora, Veo and Kling',
        'Negative prompts exclude cartoon, deformed hands, extra limbs and watermarks',
        'Audio prompts cover ambience, dialogue, emotion and pacing',
        'asset_plan and route_plan pass assets and model choices downstream',
        'task_id, contract and quality-gate results keep storyboards traceable',
      ],
      link: 'View a full output example',
      board: {
        title: 'midnight-call.json',
        meta: '13 fragments · 48.0s',
        shots: [
          ['Wide: rainy apartment at night', 'cinematic wide shot · cool low light', '4.0s', 'runway'],
          ['Medium: Lin Ran curled on the sofa', 'medium shot · beige blanket, old lamp', '3.0s', 'runway'],
          ['Close-up: the phone lights up', 'close-up · cool light on the face', '5.2s', 'runway'],
        ],
      },
    },
    integrations: {
      eyebrow: 'Integrations',
      title: 'From SDK to container, fit your workflow',
      text: 'Embed it in your service, run it standalone, or attach it to any MCP-capable IDE and agent client.',
      note: 'LangGraph nodes and A2A examples are also included — see the',
      link: 'integration guide',
      tabs: [
        {id: 'sdk', icon: 'SDK', title: 'Python SDK', body: 'Embed in your service; submit a task in 3 lines'},
        {id: 'rest', icon: 'API', title: 'REST API', body: '20+ endpoints under /api/v1, ready to use'},
        {id: 'mcp', icon: 'MCP', title: 'MCP Server', body: '7 tools for Claude Desktop / Cursor'},
        {id: 'docker', icon: 'Docker', title: 'Docker deployment', body: 'Official image with built-in health checks'},
      ],
      copy: 'Copy',
      copied: 'Copied',
      panels: [
        {
          id: 'sdk',
          file: 'python · sdk',
          foot: [
            {label: 'Quick start', to: `${DOCS}/getting-started/quick-start`},
            {label: 'Full example', href: 'https://github.com/neopen/story-shot-agent/tree/main/examples'},
          ],
        },
        {
          id: 'rest',
          file: 'bash · rest api',
          foot: [
            {label: 'REST reference', to: `${DOCS}/integrations/integration`},
            {label: 'Source repo', href: 'https://github.com/neopen/story-shot-agent'},
          ],
        },
        {
          id: 'mcp',
          file: 'bash · mcp server',
          foot: [
            {label: 'MCP docs', to: `${DOCS}/integrations/mcp`},
            {label: '7 tool contracts', to: `${DOCS}/integrations/mcp`},
          ],
        },
        {
          id: 'docker',
          file: 'bash · docker',
          foot: [
            {label: 'Docker docs', to: `${DOCS}/getting-started/docker`},
            {label: 'Compose, Redis and persistence', to: `${DOCS}/getting-started/docker`},
          ],
        },
      ],
    },
    usecases: {
      eyebrow: 'Use cases',
      title: 'Built for these creative workflows',
      text: 'They share one trait: a finished script that needs low-cost, coherent video footage.',
      items: [
        {tag: 'Short video', title: 'Turn story scripts into daily content', body: 'Writers and creators input a story and get fragment-level prompts, shortening the path from text to footage.'},
        {tag: 'Previsualization', title: 'Low-cost storyboard previz', body: 'Indie filmmakers and student crews validate pacing, scenes and characters with AI fragments before shooting.'},
        {tag: 'Game narrative', title: 'Rapid cutscene prototypes', body: 'Indie game developers turn narrative text into cutscene storyboards before committing art resources.'},
        {tag: 'Education', title: 'Visualize course scripts', body: 'Online education teams split lecture scripts into shots and batch-generate visual assets.'},
      ],
    },
    docs: {
      eyebrow: 'Documentation',
      title: 'From quick start to source details',
      text: 'Organized by usage path: get running, understand the dual orchestration and contract, then master windows, assets, routing and first frames, and finally async tasks, plugins and integrations.',
      all: 'Browse all 32 docs',
      changelog: 'View changelog',
      items: [
        {slug: 'quick-start', cat: 'Getting started', title: 'Quick start', body: 'Install, configure an LLM and produce your first FilmPlan with the SDK.'},
        {slug: 'architecture', cat: 'Core design', title: 'Architecture', body: 'Layers, ports, dependency direction and the LangGraph / Native dual orchestration.'},
        {slug: 'contracts', cat: 'Core design', title: 'Shared contract', body: 'FilmPlan 1.0 fields, timeline semantics and two-stage validation.'},
        {slug: 'engine', cat: 'Core design', title: 'Engine layer', body: 'Port catalog, executors, Native pipeline and LangGraph internals.'},
        {slug: 'harness', cat: 'Core design', title: 'Execution harness', body: 'Context, human decisions, request sanitization and SSRF protection.'},
        {slug: 'nodes', cat: 'Core design', title: 'Workflow nodes', body: 'Twelve graph nodes, eight decision states and three-level loop protection.'},
        {slug: 'window-planning', cat: 'Advanced', title: 'Window planning', body: 'Process long scripts by scene index and bridge windows with continuity context.'},
        {slug: 'asset-handoff', cat: 'Advanced', title: 'Asset plan and handoff', body: 'asset_plan and asset_manifest: generate assets downstream and bind them back safely.'},
        {slug: 'model-routing', cat: 'Advanced', title: 'Model routing', body: 'Capability registry, rule priority and an explainable route_plan.'},
        {slug: 'human-in-the-loop', cat: 'Advanced', title: 'Human review', body: 'Pause, seven decisions and the REST approval protocol end to end.'},
        {slug: 'integration', cat: 'Integration', title: 'Integration guide', body: 'SDK, CLI and REST interfaces, response shapes and error codes.'},
        {slug: 'plugins', cat: 'Integration', title: 'Plugin development', body: 'Manifests, capabilities, permissions, FilmPlan enhancers and port providers.'},
      ],
    },
    cta: {
      title: 'Star PenShot,',
      title2: 'and shoot your story.',
      body: 'Apache-2.0 licensed, local deployment and customization. Issues, examples and doc contributions are welcome.',
      primary: 'View on GitHub',
      secondary: 'Read quick start',
      note: 'pip install penshot · docker pull neotems/penshot',
    },
  },
};

const codePanels = {
  'zh-Hans': {
    sdk: (
      <>
        <span className="c-key">import</span> penshot{'\n\n'}
        script = <span className="c-str">&quot;早晨，一个女孩在咖啡馆读书，阳光透过窗户…&quot;</span>
        {'\n'}film_plan = penshot.plan(script){'\n\n'}
        <span className="c-fn">print</span>(film_plan.model_dump_json(by_alias=<span className="c-key">True</span>, indent=<span className="c-num">2</span>))
      </>
    ),
    rest: (
      <>
        <span className="c-com"># 启动服务</span>
        {'\n'}penshot serve-rest --port <span className="c-num">8000</span>
        {'\n\n'}
        <span className="c-com"># 提交分镜任务</span>
        {'\n'}curl -X POST http://localhost:<span className="c-num">8000</span>/api/v1/storyboard \{'\n'}
        {'  '}-H <span className="c-str">&quot;Content-Type: application/json&quot;</span> \{'\n'}
        {'  '}-d <span className="c-str">&#39;&#123;&quot;script&quot;: &quot;你的剧本内容…&quot;&#125;&#39;</span>
        {'\n\n'}
        <span className="c-com"># 查询任务状态</span>
        {'\n'}curl http://localhost:<span className="c-num">8000</span>/api/v1/status/<span className="c-str">&#123;task_id&#125;</span>
      </>
    ),
    mcp: (
      <>
        <span className="c-com"># 启动 MCP Server</span>
        {'\n'}python -m penshot.mcp_server --max-concurrent <span className="c-num">5</span>
        {'\n\n'}
        <span className="c-com"># 在 Claude Desktop / Cursor 中配置后直接调用</span>
        {'\n'}breakdown_script(script=<span className="c-str">&quot;你的剧本内容…&quot;</span>){'\n'}
        get_task_result(task_id=<span className="c-str">&quot;...&quot;</span>)
      </>
    ),
    docker: (
      <>
        docker pull neotems/penshot:latest{'\n\n'}docker run -d --name penshot \{'\n'}
        {'  '}-p <span className="c-num">8000</span>:<span className="c-num">8000</span> \{'\n'}
        {'  '}--env-file .env \{'\n'}
        {'  '}neotems/penshot:latest{'\n\n'}
        curl http://localhost:<span className="c-num">8000</span>/api/v1/health
      </>
    ),
  },
  en: {
    sdk: (
      <>
        <span className="c-key">import</span> penshot{'\n\n'}
        script = <span className="c-str">&quot;Morning. A girl reads in a cafe as sunlight falls through the window…&quot;</span>
        {'\n'}film_plan = penshot.plan(script){'\n\n'}
        <span className="c-fn">print</span>(film_plan.model_dump_json(by_alias=<span className="c-key">True</span>, indent=<span className="c-num">2</span>))
      </>
    ),
    rest: (
      <>
        <span className="c-com"># Start the service</span>
        {'\n'}penshot serve-rest --port <span className="c-num">8000</span>
        {'\n\n'}
        <span className="c-com"># Submit a storyboard task</span>
        {'\n'}curl -X POST http://localhost:<span className="c-num">8000</span>/api/v1/storyboard \{'\n'}
        {'  '}-H <span className="c-str">&quot;Content-Type: application/json&quot;</span> \{'\n'}
        {'  '}-d <span className="c-str">&#39;&#123;&quot;script&quot;: &quot;your script here…&quot;&#125;&#39;</span>
        {'\n\n'}
        <span className="c-com"># Check task status</span>
        {'\n'}curl http://localhost:<span className="c-num">8000</span>/api/v1/status/<span className="c-str">&#123;task_id&#125;</span>
      </>
    ),
    mcp: (
      <>
        <span className="c-com"># Start the MCP server</span>
        {'\n'}python -m penshot.mcp_server --max-concurrent <span className="c-num">5</span>
        {'\n\n'}
        <span className="c-com"># Configure Claude Desktop / Cursor, then call directly</span>
        {'\n'}breakdown_script(script=<span className="c-str">&quot;your script here…&quot;</span>){'\n'}
        get_task_result(task_id=<span className="c-str">&quot;...&quot;</span>)
      </>
    ),
    docker: (
      <>
        docker pull neotems/penshot:latest{'\n\n'}docker run -d --name penshot \{'\n'}
        {'  '}-p <span className="c-num">8000</span>:<span className="c-num">8000</span> \{'\n'}
        {'  '}--env-file .env \{'\n'}
        {'  '}neotems/penshot:latest{'\n\n'}
        curl http://localhost:<span className="c-num">8000</span>/api/v1/health
      </>
    ),
  },
};

function useReveal() {
  useEffect(() => {
    const elements = Array.from(document.querySelectorAll('.penshot-home [data-reveal]'));
    if (!elements.length) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      elements.forEach((el) => el.classList.add('is-visible'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      {rootMargin: '0px 0px -8% 0px', threshold: 0.08},
    );
    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);
}

export default function Home(): JSX.Element {
  const {i18n} = useDocusaurusContext();
  const locale = i18n.currentLocale === 'en' ? 'en' : 'zh-Hans';
  const t = copy[locale];
  const code = codePanels[locale];
  const [tab, setTab] = useState('sdk');
  const [copied, setCopied] = useState('');

  useReveal();

  const copyCode = async () => {
    const el = document.getElementById(`ps-code-${tab}`);
    if (!el) return;
    try {
      await navigator.clipboard.writeText(el.textContent || '');
      setCopied(tab);
      window.setTimeout(() => setCopied(''), 1600);
    } catch {
      setCopied('');
    }
  };

  const activePanel = t.integrations.panels.find((panel) => panel.id === tab) ?? t.integrations.panels[0];

  return (
    <Layout title={t.metaTitle} description={t.metaDescription}>
      <div className="penshot-home">
        <main>
          <section className="hero">
            <div className="container">
              <div className="hero-grid">
                <div className="hero-copy">
                  <span className="eyebrow">{t.hero.eyebrow}</span>
                  <h1>
                    {t.hero.titleA}
                    <br />
                    <em>{t.hero.titleB}</em>
                  </h1>
                  <p className="hero-sub">{t.hero.sub}</p>
                  <div className="hero-actions">
                    <Link className="btn btn--accent btn--lg" to={`${DOCS}/getting-started/quick-start`}>
                      {t.hero.primary} {icons.arrowRight}
                    </Link>
                    <Link className="btn btn--on-dark btn--lg" to={`${DOCS}/getting-started/overview`}>
                      {t.hero.secondary}
                    </Link>
                    <a
                      className="btn btn--on-dark btn--lg"
                      href="https://github.com/neopen/story-shot-agent"
                      target="_blank"
                      rel="noopener noreferrer">
                      {icons.github}
                      {t.hero.github}
                    </a>
                  </div>
                  <div className="hero-meta">
                    {t.hero.meta.map((item) => (
                      <span key={item}>
                        {icons.check}
                        {item}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="hero-visual" aria-hidden="true">
                  <div className="film-card">
                    <div className="film-bar">
                      <i />
                      <i />
                      <i />
                      <span>
                        storyboard / <b>frag_001–003</b>
                      </span>
                    </div>
                    <div className="film-frames">
                      <figure className="frame frame--rain">
                        <figcaption>
                          <span>SHOT 01</span>
                          <b>4.0s</b>
                        </figcaption>
                      </figure>
                      <figure className="frame frame--close">
                        <figcaption>
                          <span>SHOT 02</span>
                          <b>3.0s</b>
                        </figcaption>
                      </figure>
                      <figure className="frame frame--dawn">
                        <figcaption>
                          <span>SHOT 03</span>
                          <b>5.2s</b>
                        </figcaption>
                      </figure>
                    </div>
                    <div className="film-code">
                      <span className="c-com">{'// 中英双语提示词 · 片段级输出'}</span>
                      <br />
                      {'{'}
                      <br />
                      &nbsp;&nbsp;<span className="c-key">&quot;fragment_id&quot;</span>: <span className="c-str">&quot;frag_002&quot;</span>,
                      <br />
                      &nbsp;&nbsp;<span className="c-key">&quot;duration&quot;</span>: <span className="c-num">3.0</span>,
                      <br />
                      &nbsp;&nbsp;<span className="c-key">&quot;model&quot;</span>: <span className="c-str">&quot;runway_gen2&quot;</span>,
                      <br />
                      &nbsp;&nbsp;<span className="c-key">&quot;prompt&quot;</span>: <span className="c-str">&quot;中景：林小雨蹲在长椅旁…&quot;</span>,
                      <br />
                      &nbsp;&nbsp;<span className="c-key">&quot;negative_prompt&quot;</span>: <span className="c-str">&quot;blurry, deformed hands…&quot;</span>,
                      <br />
                      &nbsp;&nbsp;<span className="c-key">&quot;audio_prompt&quot;</span>: {'{'} <span className="c-key">&quot;voice_type&quot;</span>: <span className="c-str">&quot;character_dialogue&quot;</span> {'}'}
                      <span className="c-caret" />
                      <br />
                      {'}'}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="hero-stats">
              <div className="container">
                {t.hero.stats.map((stat) => (
                  <div className="hero-stat" key={stat.label}>
                    <strong>
                      <span>{stat.num}</span>
                      {stat.unit}
                    </strong>
                    <small>{stat.label}</small>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <div className="tech-strip" aria-label="Technology stack">
            <span>LangGraph</span>
            <span>Pydantic</span>
            <span>NeoTask</span>
            <span>Redis</span>
            <span>FastAPI</span>
            <span>OpenAI · Qwen · DeepSeek · Ollama</span>
            <span>Runway · Kling · Luma · Sora · Pika</span>
          </div>

          <section className="section" id="features">
            <div className="container">
              <div className="section-head" data-reveal>
                <span className="eyebrow">{t.why.eyebrow}</span>
                <h2>{t.why.title}</h2>
                <p>{t.why.text}</p>
              </div>
              <div className="problem-grid">
                {t.why.items.map((item) => (
                  <article className="problem-card" data-reveal key={item.title}>
                    <span className="p-index">{item.index}</span>
                    <h3>{item.title}</h3>
                    <p>{item.body}</p>
                    <div className="solution">
                      {icons.check}
                      <span>
                        <b>{item.bold}</b>
                        {item.rest}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>

          <section className="section section--paper" id="workflow">
            <div className="container">
              <div className="section-head" data-reveal>
                <span className="eyebrow">{t.workflow.eyebrow}</span>
                <h2>{t.workflow.title}</h2>
                <p>{t.workflow.text}</p>
              </div>
              <div className="workflow" data-reveal>
                {t.workflow.steps.map((step) => (
                  <article className="workflow-step" key={step.tag}>
                    <span className="w-num">{step.n}</span>
                    <h3>{step.title}</h3>
                    <p>{step.body}</p>
                    <span className="w-tag">{step.tag}</span>
                  </article>
                ))}
              </div>
              <p className="doc-deck" style={{marginTop: 20, fontSize: 13, color: 'var(--muted)'}}>
                {t.workflow.note}{' '}
                <Link className="text-link" to={`${DOCS}/core-design/architecture`}>
                  {t.workflow.link} {icons.arrowRight}
                </Link>
              </p>
            </div>
          </section>

          <section className="section">
            <div className="container">
              <div className="section-head" data-reveal>
                <span className="eyebrow">{t.capabilities.eyebrow}</span>
                <h2>{t.capabilities.title}</h2>
                <p>{t.capabilities.text}</p>
              </div>
              <div className="bento">
                <article className="bento-card bento-card--dark bento-card--wide" data-reveal>
                  <span className="bento-icon">{icons.memory}</span>
                  <h3>{t.capabilities.consistency.title}</h3>
                  <p>{t.capabilities.consistency.body}</p>
                  <div className="memory-visual" aria-hidden="true">
                    {t.capabilities.consistency.rows.map(([label, badge]) => (
                      <div className="memory-row" key={badge}>
                        <i />
                        {label}
                        <b>{badge}</b>
                      </div>
                    ))}
                  </div>
                </article>

                <article className="bento-card bento-card--half" data-reveal>
                  <span className="bento-icon">{icons.split}</span>
                  <h3>{t.capabilities.split.title}</h3>
                  <p>{t.capabilities.split.body}</p>
                  <div className="split-visual" aria-hidden="true">
                    <div className="split-track">
                      {t.capabilities.split.track.map((item) => (
                        <span key={item}>{item}</span>
                      ))}
                    </div>
                    <div className="split-legend">
                      {t.capabilities.split.legend.map((item) => (
                        <span key={item}>
                          <i />
                          {item}
                        </span>
                      ))}
                    </div>
                  </div>
                </article>

                <article className="bento-card bento-card--third" data-reveal>
                  <span className="bento-icon">{icons.prompt}</span>
                  <h3>{t.capabilities.prompts.title}</h3>
                  <p>{t.capabilities.prompts.body}</p>
                  <div className="chip-row">
                    {t.capabilities.prompts.chips.map((chip) => (
                      <span
                        className={`chip ${chip === t.capabilities.prompts.amberChip ? 'chip--amber' : ''}`}
                        key={chip}>
                        {chip}
                      </span>
                    ))}
                  </div>
                </article>

                <article className="bento-card bento-card--third" data-reveal>
                  <span className="bento-icon">{icons.route}</span>
                  <h3>{t.capabilities.routing.title}</h3>
                  <p>{t.capabilities.routing.body}</p>
                  <div className="chip-row">
                    {t.capabilities.routing.chips.map((chip) => (
                      <span className="chip" key={chip}>
                        {chip}
                      </span>
                    ))}
                  </div>
                </article>

                <article className="bento-card bento-card--third" data-reveal>
                  <span className="bento-icon">{icons.plug}</span>
                  <h3>{t.capabilities.protocols.title}</h3>
                  <p>{t.capabilities.protocols.body}</p>
                  <div className="chip-row">
                    {t.capabilities.protocols.chips.map((chip) => (
                      <span className="chip" key={chip}>
                        {chip}
                      </span>
                    ))}
                  </div>
                </article>
              </div>
            </div>
          </section>

          <section className="section section--paper">
            <div className="container">
              <div className="output-grid">
                <div className="output-copy" data-reveal>
                  <span className="eyebrow">{t.output.eyebrow}</span>
                  <h2>
                    {t.output.title}
                    <br />
                    {t.output.title2}
                  </h2>
                  <p>{t.output.body}</p>
                  <ul className="output-list">
                    {t.output.list.map((item) => (
                      <li key={item}>
                        {icons.check}
                        {item}
                      </li>
                    ))}
                  </ul>
                  <p style={{marginTop: 24}}>
                    <Link className="text-link" to={`${DOCS}/getting-started/quick-start`}>
                      {t.output.link} {icons.arrowRight}
                    </Link>
                  </p>
                </div>

                <div className="shot-board" data-reveal aria-label="Storyboard output example">
                  <div className="shot-board__head">
                    <span>
                      storyboard / <b>{t.output.board.title}</b>
                    </span>
                    <span>{t.output.board.meta}</span>
                  </div>
                  <ul className="shot-list">
                    {t.output.board.shots.map(([title, sub, duration, model]) => (
                      <li className="shot" key={title}>
                        <span className="shot__thumb" aria-hidden="true" />
                        <span className="shot__body">
                          <strong>{title}</strong>
                          <small>{sub}</small>
                        </span>
                        <span className="shot__meta">
                          <b>{duration}</b>
                          {model}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <div className="shot-board__code">
                    <span className="k">&quot;prompt&quot;</span>: <span className="s">&quot;Cinematic wide shot: midnight apartment, heavy rain outside, Lin Ran curled on the sofa under an old wool blanket…&quot;</span>,
                    {'\n'}
                    <span className="k">&quot;negative_prompt&quot;</span>: <span className="s">&quot;cartoon, anime, 3D render, deformed hands, extra limbs, watermark&quot;</span>,
                    {'\n'}
                    <span className="k">&quot;audio_prompt&quot;</span>: {'{'} <span className="k">&quot;model_type&quot;</span>: <span className="s">&quot;AudioLDM_3&quot;</span>, <span className="k">&quot;emotion&quot;</span>: <span className="s">&quot;tense&quot;</span> {'}'}
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="section" id="integrations">
            <div className="container">
              <div className="section-head" data-reveal>
                <span className="eyebrow">{t.integrations.eyebrow}</span>
                <h2>{t.integrations.title}</h2>
                <p>{t.integrations.text}</p>
              </div>

              <div className="integration-grid">
                <div data-reveal>
                  <div className="integration-nav" role="tablist" aria-label="Integration methods">
                    {t.integrations.tabs.map((item) => (
                      <button
                        className="integration-tab"
                        type="button"
                        role="tab"
                        key={item.id}
                        id={`tab-${item.id}`}
                        aria-controls={`panel-${item.id}`}
                        aria-selected={tab === item.id}
                        tabIndex={tab === item.id ? 0 : -1}
                        onClick={() => setTab(item.id)}>
                        <span className="it-icon">{item.icon}</span>
                        <span>
                          <strong>{item.title}</strong>
                          <small>{item.body}</small>
                        </span>
                      </button>
                    ))}
                  </div>
                  <p className="doc-deck" style={{marginTop: 22, fontSize: 13, color: 'var(--muted)'}}>
                    {t.integrations.note}{' '}
                    <Link className="text-link" to={`${DOCS}/integrations/integration`}>
                      {t.integrations.link} {icons.arrowRight}
                    </Link>
                  </p>
                </div>

                <div data-reveal>
                  <div
                    className="code-panel"
                    id={`panel-${activePanel.id}`}
                    role="tabpanel"
                    aria-labelledby={`tab-${activePanel.id}`}>
                    <div className="code-panel__bar">
                      <i />
                      <i />
                      <i />
                      <span>{activePanel.file}</span>
                      <button className="bar-copy" type="button" onClick={copyCode}>
                        {copied === activePanel.id ? t.integrations.copied : t.integrations.copy}
                      </button>
                    </div>
                    <pre id={`ps-code-${activePanel.id}`}>
                      <code>{code[activePanel.id as keyof typeof code]}</code>
                    </pre>
                    <div className="code-panel__foot">
                      {activePanel.foot.map((link, index) => (
                        <span key={link.label}>
                          {'to' in link ? (
                            <Link to={link.to}>{link.label}</Link>
                          ) : (
                            <a href={link.href} target="_blank" rel="noopener noreferrer">
                              {link.label}
                            </a>
                          )}
                          {index < activePanel.foot.length - 1 ? ' · ' : ''}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="section section--tight section--paper">
            <div className="container">
              <div className="section-head" data-reveal>
                <span className="eyebrow">{t.usecases.eyebrow}</span>
                <h2>{t.usecases.title}</h2>
                <p>{t.usecases.text}</p>
              </div>
              <div className="problem-grid problem-grid--four" data-reveal>
                {t.usecases.items.map((item) => (
                  <article className="problem-card" key={item.title}>
                    <span className="p-index">{item.tag}</span>
                    <h3>{item.title}</h3>
                    <p>{item.body}</p>
                  </article>
                ))}
              </div>
            </div>
          </section>

          <section className="section" id="docs">
            <div className="container">
              <div className="section-head" data-reveal>
                <span className="eyebrow">{t.docs.eyebrow}</span>
                <h2>{t.docs.title}</h2>
                <p>{t.docs.text}</p>
              </div>
              <div className="docs-grid">
                {t.docs.items.map((item) => (
                  <Link
                    className="doc-card"
                    to={`${DOCS}/${docPaths[item.slug] ?? item.slug}`}
                    key={item.slug}
                    data-reveal>
                    <div className="doc-card__top">
                      <span className="doc-card__icon">{docIcons[item.slug]}</span>
                      <span className="doc-card__cat">{item.cat}</span>
                    </div>
                    <h3>{item.title}</h3>
                    <p>{item.body}</p>
                    <span className="doc-card__more">
                      {locale === 'en' ? 'Read docs' : '阅读文档'} {icons.arrowRight}
                    </span>
                  </Link>
                ))}
              </div>
              <p style={{marginTop: 28}}>
                <Link className="text-link" to={`${DOCS}/getting-started/overview`}>
                  {t.docs.all} {icons.arrowRight}
                </Link>{' '}
                <Link className="text-link" to={`${DOCS}/getting-started/changelog`} style={{marginLeft: 20}}>
                  {t.docs.changelog} {icons.arrowRight}
                </Link>
              </p>
            </div>
          </section>

          <section className="section" style={{paddingTop: 0}}>
            <div className="container">
              <div className="cta-panel" data-reveal>
                <h2>
                  {t.cta.title}
                  <br />
                  {t.cta.title2}
                </h2>
                <p>{t.cta.body}</p>
                <div className="cta-actions">
                  <a
                    className="btn btn--accent btn--lg"
                    href="https://github.com/neopen/story-shot-agent"
                    target="_blank"
                    rel="noopener noreferrer">
                    {icons.star}
                    {t.cta.primary}
                  </a>
                  <Link className="btn btn--on-dark btn--lg" to={`${DOCS}/getting-started/quick-start`}>
                    {t.cta.secondary}
                  </Link>
                </div>
                <p className="cta-note">{t.cta.note}</p>
              </div>
            </div>
          </section>
        </main>
      </div>
    </Layout>
  );
}
