import React, { useEffect, useState } from 'react';
import { useStore } from '../store/useStore';
import { useT, localeOf } from '../i18n';
import { IconBrand, IconSun, IconMoon, IconGear, IconHelp } from './icons';
import { cx } from '../lib/utils';

function Clock() {
  const lang = useStore((s) => s.settings.language);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const locale = localeOf(lang);
  const date = new Intl.DateTimeFormat(locale, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }).format(now);
  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(now);
  return (
    <div className="clock" title={now.toISOString()}>
      <span className="clock-time">{time}</span>
      <span className="clock-date">{date}</span>
    </div>
  );
}

const HeaderBar: React.FC = () => {
  const t = useT();
  const theme = useStore((s) => s.settings.theme);
  const lang = useStore((s) => s.settings.language);
  const applySettings = useStore((s) => s.applySettings);
  const setSettingsOpen = useStore((s) => s.setSettingsOpen);
  const setAbout = useStore((s) => s.setAbout);

  return (
    <header className="headerbar">
      <div className="brand">
        <div className="brand-mark">
          <IconBrand size={19} />
        </div>
        <span className="brand-name">Cabinet Explorer</span>
        <span className="brand-edition">{t('app.edition')}</span>
      </div>
      <div className="header-spacer" />
      <Clock />
      <div className="lang-toggle" role="group" aria-label="Language">
        <button
          className={cx(lang === 'en' && 'is-active')}
          onClick={() => applySettings({ language: 'en' })}
          title="English"
        >
          EN
        </button>
        <button
          className={cx(lang === 'ne' && 'is-active')}
          onClick={() => applySettings({ language: 'ne' })}
          title="नेपाली"
        >
          ने
        </button>
      </div>
      <button
        className="icon-btn"
        onClick={() => applySettings({ theme: theme === 'dark' ? 'light' : 'dark' })}
        title={t('header.theme')}
        aria-label={t('header.theme')}
      >
        {theme === 'dark' ? <IconSun size={17} /> : <IconMoon size={17} />}
      </button>
      <button className="icon-btn" onClick={() => setSettingsOpen(true)} title={t('header.settings')} aria-label={t('header.settings')}>
        <IconGear size={17} />
      </button>
      <button className="icon-btn" onClick={() => setAbout(true)} title={t('header.about')} aria-label={t('header.about')}>
        <IconHelp size={17} />
      </button>
    </header>
  );
};

export default HeaderBar;
