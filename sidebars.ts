import type {SidebarsConfig} from '@docusaurus/plugin-content-docs';

const sidebars: SidebarsConfig = {
  mainSidebar: [
    'index',
    {
      type: 'category',
      label: '开始使用',
      collapsible: true,
      collapsed: false,
      items: [
        'getting-started/overview',
        'getting-started/quick-start',
        'getting-started/end-to-end',
        'getting-started/entry-guide',
        'getting-started/glossary',
        'getting-started/docker',
        'getting-started/changelog',
      ],
    },
    {
      type: 'category',
      label: '核心设计',
      collapsible: true,
      collapsed: false,
      items: [
        'core-design/architecture',
        'core-design/contracts',
        'core-design/domain',
        'core-design/capabilities',
        'core-design/runtime',
        'core-design/engine',
        'core-design/agents',
        'core-design/providers',
        'core-design/harness',
        'core-design/plugin-runtime',
        'core-design/adapters',
        'core-design/utilities',
        'core-design/nodes',
        'core-design/consistency',
        'core-design/checkpoint',
        'core-design/dev-guide',
      ],
    },
    {
      type: 'category',
      label: '进阶能力',
      collapsible: true,
      collapsed: false,
      items: [
        'advanced/window-planning',
        'advanced/asset-handoff',
        'advanced/model-routing',
        'advanced/first-frame',
        'advanced/human-in-the-loop',
      ],
    },
    {
      type: 'category',
      label: '集成与接口',
      collapsible: true,
      collapsed: false,
      items: [
        'integrations/integration',
        'integrations/cli',
        'integrations/neotask',
        'integrations/mcp',
        'integrations/plugins',
      ],
    },
    {
      type: 'category',
      label: '检索与记忆',
      collapsible: true,
      collapsed: false,
      items: ['knowledge/context-retrieval'],
    },
  ],
};

export default sidebars;
