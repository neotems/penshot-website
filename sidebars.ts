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
        'core-design/nodes',
        'core-design/consistency',
        'core-design/checkpoint',
        'core-design/core-implementation',
        'core-design/dev-guide',
      ],
    },
    {
      type: 'category',
      label: '进阶能力',
      collapsible: true,
      collapsed: false,
      items: ['advanced/asset-handoff', 'advanced/model-routing', 'advanced/first-frame'],
    },
    {
      type: 'category',
      label: '集成与接口',
      collapsible: true,
      collapsed: false,
      items: ['integrations/integration', 'integrations/mcp'],
    },
    {
      type: 'category',
      label: '检索与记忆',
      collapsible: true,
      collapsed: false,
      items: ['knowledge/memory', 'knowledge/rag-knowledge-base'],
    },
  ],
};

export default sidebars;
