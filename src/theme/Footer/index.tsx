import React from 'react';
import Link from '@docusaurus/Link';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import useBaseUrl from '@docusaurus/useBaseUrl';
import versions from '../../../versions.json';

const DOCS = `/docs/v${versions[0]}`;

const copy = {
  'zh-Hans': {
    description:
      '开源的剧本分镜智能体。把任意长度的剧本拆成 5 秒级、视觉连贯的 AI 视频片段脚本，并交付资产计划与模型路由。',
    badges: ['Apache-2.0 License', 'Python 3.10+', 'LangGraph'],
    columns: [
      {
        title: '产品',
        links: [
          {label: '功能特性', to: '/#features'},
          {label: '工作流程', to: '/#workflow'},
          {label: '集成方式', to: '/#integrations'},
          {label: '输出示例', to: `${DOCS}/getting-started/quick-start`},
        ],
      },
      {
        title: '文档',
        links: [
          {label: '快速开始', to: `${DOCS}/getting-started/quick-start`},
          {label: '技术架构', to: `${DOCS}/core-design/architecture`},
          {label: '工作流节点', to: `${DOCS}/core-design/nodes`},
          {label: '集成指南', to: `${DOCS}/integrations/integration`},
          {label: 'MCP 服务', to: `${DOCS}/integrations/mcp`},
        ],
      },
      {
        title: '资源',
        links: [
          {label: 'GitHub', href: 'https://github.com/neopen/story-shot-agent'},
          {label: 'PyPI', href: 'https://pypi.org/project/penshot/'},
          {label: 'Docker Hub', href: 'https://hub.docker.com/r/neotems/penshot'},
          {label: '问题反馈', href: 'https://github.com/neopen/story-shot-agent/issues'},
          {label: '技术博客', href: 'https://pengline.cn'},
          {label: '联系邮箱', href: 'mailto:neopen.dev@gmail.com'},
        ],
      },
    ],
    copyright:
      '由 <a href="https://pengline.cn" target="_blank" rel="noopener noreferrer">NeoPen 作者</a> 维护 · 基于 Apache-2.0 许可证开源',
    status: 'Open source · 持续迭代中',
  },
  en: {
    description:
      'An open-source screenplay-to-storyboard agent. Turn scripts of any length into coherent 5-second AI video fragments, with an asset plan and model routing included.',
    badges: ['Apache-2.0 License', 'Python 3.10+', 'LangGraph'],
    columns: [
      {
        title: 'Product',
        links: [
          {label: 'Features', to: '/#features'},
          {label: 'Workflow', to: '/#workflow'},
          {label: 'Integrations', to: '/#integrations'},
          {label: 'Output example', to: `${DOCS}/getting-started/quick-start`},
        ],
      },
      {
        title: 'Docs',
        links: [
          {label: 'Quick start', to: `${DOCS}/getting-started/quick-start`},
          {label: 'Architecture', to: `${DOCS}/core-design/architecture`},
          {label: 'Workflow nodes', to: `${DOCS}/core-design/nodes`},
          {label: 'Integration guide', to: `${DOCS}/integrations/integration`},
          {label: 'MCP server', to: `${DOCS}/integrations/mcp`},
        ],
      },
      {
        title: 'Resources',
        links: [
          {label: 'GitHub', href: 'https://github.com/neopen/story-shot-agent'},
          {label: 'PyPI', href: 'https://pypi.org/project/penshot/'},
          {label: 'Docker Hub', href: 'https://hub.docker.com/r/neotems/penshot'},
          {label: 'Issues', href: 'https://github.com/neopen/story-shot-agent/issues'},
          {label: 'Blog', href: 'https://pengline.cn'},
          {label: 'Contact email', href: 'mailto:neopen.dev@gmail.com'},
        ],
      },
    ],
    copyright:
      'Maintained by the <a href="https://pengline.cn" target="_blank" rel="noopener noreferrer">NeoPen author</a> · Open source under the Apache-2.0 License',
    status: 'Open source · Actively developed',
  },
};

export default function Footer(): JSX.Element {
  const {i18n} = useDocusaurusContext();
  const t = copy[i18n.currentLocale === 'en' ? 'en' : 'zh-Hans'];
  const logo = useBaseUrl('img/logo-mark.svg');
  const year = new Date().getFullYear();

  return (
    <footer className="ps-footer">
      <div className="ps-footer__inner">
        <div className="ps-footer__grid">
          <div className="ps-footer__brand">
            <Link to="/">
              <img src={logo} alt="" width={30} height={30} />
              <span>
                PenShot
                <small>Storyboard Agent</small>
              </span>
            </Link>
            <p>{t.description}</p>
            <div className="ps-footer__badges">
              {t.badges.map((badge) => (
                <span key={badge}>{badge}</span>
              ))}
            </div>
          </div>

          {t.columns.map((column) => (
            <div className="ps-footer__col" key={column.title}>
              <h4>{column.title}</h4>
              <ul>
                {column.links.map((link) =>
                  'to' in link ? (
                    <li key={link.label}>
                      <Link to={link.to}>{link.label}</Link>
                    </li>
                  ) : (
                    <li key={link.label}>
                      <a
                        href={link.href}
                        target={link.href.startsWith('http') ? '_blank' : undefined}
                        rel={link.href.startsWith('http') ? 'noopener noreferrer' : undefined}>
                        {link.label}
                      </a>
                    </li>
                  ),
                )}
              </ul>
            </div>
          ))}
        </div>

        <div className="ps-footer__bottom">
          <span>
            © {year} PenShot · <span dangerouslySetInnerHTML={{__html: t.copyright}} />
          </span>
          <span>
            <i className="ps-footer__dot" />
            {t.status}
          </span>
        </div>
      </div>
    </footer>
  );
}
