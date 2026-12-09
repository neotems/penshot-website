import type {SidebarsConfig} from '@docusaurus/plugin-content-docs';

const sidebars: SidebarsConfig = {
  mainSidebar: [
    'overview',
    {
      type: 'category',
      label: '开始使用',
      collapsible: true,
      collapsed: false,
      items: ['quick-start', 'docker', 'changelog'],
    },
    {
      type: 'category',
      label: '核心设计',
      collapsible: true,
      collapsed: false,
      items: [
        'architecture',
        'nodes',
        'consistency',
        'checkpoint',
        'core-implementation',
        'dev-guide',
      ],
    },
    {
      type: 'category',
      label: '进阶能力',
      collapsible: true,
      collapsed: false,
      items: ['asset-handoff', 'model-routing', 'first-frame'],
    },
    {
      type: 'category',
      label: '集成与接口',
      collapsible: true,
      collapsed: false,
      items: ['integration', 'mcp'],
    },
    {
      type: 'category',
      label: '检索与记忆',
      collapsible: true,
      collapsed: false,
      items: ['memory', 'rag-knowledge-base'],
    },
  ],
};

export default sidebars;
