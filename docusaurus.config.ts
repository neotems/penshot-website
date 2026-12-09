import type {Config} from '@docusaurus/types';
import type {Options as SearchOptions} from '@easyops-cn/docusaurus-search-local';

const config: Config = {
  title: 'PenShot',
  tagline: '把剧本拆成连贯的 AI 视频分镜',
  favicon: 'img/favicon.svg',
  url: 'https://shot.helpenx.com',
  baseUrl: '/',
  organizationName: 'neopen',
  projectName: 'story-shot-agent',
  onBrokenLinks: 'warn',
  onBrokenAnchors: 'ignore',
  markdown: {
    format: 'md',
    hooks: {
      onBrokenMarkdownLinks: 'warn',
    },
  },
  i18n: {
    defaultLocale: 'zh-Hans',
    locales: ['zh-Hans', 'en'],
    localeConfigs: {
      'zh-Hans': {label: '简体中文', htmlLang: 'zh-CN'},
      en: {label: 'English', htmlLang: 'en'},
    },
  },
  clientModules: [require.resolve('./src/clientModules/mermaidInit.js')],
  presets: [
    [
      'classic',
      {
        docs: {
          routeBasePath: 'docs',
          sidebarPath: './sidebars.ts',
          breadcrumbs: true,
        },
        blog: false,
        theme: {
          customCss: ['./src/css/custom.css', './src/css/homepage.css'],
        },
        sitemap: {
          changefreq: 'weekly',
          priority: 0.6,
        },
      },
    ],
  ],
  themes: [
    [
      '@docusaurus/theme-mermaid',
      {
        mermaid: {
          theme: {light: 'neutral', dark: 'dark'},
          options: {
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
          },
        },
      },
    ],
  ],
  plugins: [
    [
      '@easyops-cn/docusaurus-search-local',
      {
        hashed: true,
        language: ['zh', 'en'],
        indexBlog: false,
        docsRouteBasePath: '/docs',
        highlightSearchTermsOnTargetPage: true,
        explicitSearchResultPath: true,
      } satisfies SearchOptions,
    ],
  ],
  themeConfig: {
    image: 'img/og-cover.png',
    metadata: [
      {
        name: 'keywords',
        content:
          'PenShot,剧本分镜,剧本分镜智能体,AI视频,AI分镜,分镜脚本生成,剧本转视频,剧本解析,镜头拆分,视频片段生成,AI视频提示词,中英双语提示词,LangGraph,多智能体,Sora,Veo,Runway,可灵,MCP,RAG,Python SDK,REST API,Docker',
      },
      {name: 'author', content: 'PenShot Team'},
      {name: 'theme-color', content: '#0a0c11'},
    ],
    navbar: {
      title: 'PenShot',
      logo: {alt: 'PenShot', src: 'img/logo-mark.svg', width: 30, height: 30},
      items: [
        {to: '/', label: '首页', position: 'left', activeBaseRegex: '^/$'},
        {to: '/#features', label: '功能', position: 'left'},
        {to: '/#workflow', label: '工作流程', position: 'left'},
        {to: '/#integrations', label: '集成', position: 'left'},
        {
          to: '/docs/getting-started/quick-start',
          label: '快速开始',
          position: 'left',
          className: 'navbar-cta',
        },
        {to: '/docs/getting-started/overview', label: '文档', position: 'left'},
        {
          type: 'dropdown',
          label: '生态',
          position: 'left',
          items: [
			{label: 'HelpenX Hub', href: 'https://helpenx.com/'},
            {label: '技术博客', href: 'https://pengline.cn'},
			{label: 'NeoTask', href: 'https://task.helpenx.com/'},
            {
              label: '社区',
              href: 'https://github.com/neopen/story-shot-agent/discussions',
            },
            {
              label: '更新日志',
              href: 'https://github.com/neopen/story-shot-agent/releases',
            },
            
            {label: 'PyPI', href: 'https://pypi.org/project/penshot/'},
            {label: 'Docker Hub', href: 'https://hub.docker.com/r/neotems/penshot'},
          ],
        },
        {type: 'docsVersionDropdown', position: 'right'},
        {type: 'localeDropdown', position: 'right'},
        {type: 'custom-themeSwitcher', position: 'right'},
        {
          href: 'https://github.com/neopen/story-shot-agent',
          position: 'right',
          className: 'header-github-link',
          'aria-label': 'GitHub repository',
        },
      ],
    },
    colorMode: {
      defaultMode: 'light',
      disableSwitch: true,
      respectPrefersColorScheme: true,
    },
    prism: {
      theme: require('prism-react-renderer').themes.github,
      darkTheme: require('prism-react-renderer').themes.dracula,
      additionalLanguages: ['bash', 'json', 'python', 'yaml', 'sql', 'http', 'ini'],
    },
    tableOfContents: {
      minHeadingLevel: 2,
      maxHeadingLevel: 3,
    },
    docs: {
      sidebar: {
        hideable: true,
        autoCollapseCategories: false,
      },
    },
  },
};

export default config;
