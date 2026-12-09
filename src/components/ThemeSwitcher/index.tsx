import React from 'react';
import {useColorMode} from '@docusaurus/theme-common';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';

type Choice = 'system' | 'light' | 'dark';

const labels = {
  'zh-Hans': {system: '跟随系统', light: '亮色', dark: '暗色'},
  en: {system: 'System theme', light: 'Light theme', dark: 'Dark theme'},
};

function Icon({children}: {children: React.ReactNode}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true">
      {children}
    </svg>
  );
}

export default function ThemeSwitcher(): JSX.Element {
  const {colorModeChoice, setColorMode} = useColorMode();
  const {i18n} = useDocusaurusContext();
  const t = labels[i18n.currentLocale === 'en' ? 'en' : 'zh-Hans'];
  const current: Choice = colorModeChoice ?? 'system';

  const options: {value: Choice; label: string; icon: React.ReactNode}[] = [
    {
      value: 'system',
      label: t.system,
      icon: (
        <Icon>
          <rect x="3" y="4" width="18" height="12" rx="2" />
          <path d="M8 20h8M12 16v4" />
        </Icon>
      ),
    },
    {
      value: 'light',
      label: t.light,
      icon: (
        <Icon>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4" />
        </Icon>
      ),
    },
    {
      value: 'dark',
      label: t.dark,
      icon: (
        <Icon>
          <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />
        </Icon>
      ),
    },
  ];

  const select = (value: Choice) => {
    setColorMode(value === 'system' ? null : value);
  };

  return (
    <div className="ps-theme-switcher" role="group" aria-label={t.system}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          title={option.label}
          aria-label={option.label}
          aria-pressed={current === option.value}
          onClick={() => select(option.value)}>
          {option.icon}
        </button>
      ))}
    </div>
  );
}
