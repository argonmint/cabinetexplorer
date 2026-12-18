import React from 'react';
import { useStore } from '../store/useStore';
import { useT } from '../i18n';
import { DialogShell } from './DialogShell';
import { IconBrand, IconShield, IconCheck } from './icons';

const AboutDialog: React.FC = () => {
  const t = useT();
  const open = useStore((s) => s.aboutOpen);
  const setOpen = useStore((s) => s.setAbout);
  const versions = useStore((s) => s.versions);
  const applySettings = useStore((s) => s.applySettings);
  const lang = useStore((s) => s.settings.language);

  if (!open) return null;

  return (
    <DialogShell title={t('about.title')} icon="info" onClose={() => setOpen(false)}>
      <div className="about-hero">
        <div className="about-logo">
          <IconBrand size={34} />
        </div>
        <div className="about-name">Cabinet Explorer</div>
        <div className="about-version">{t('about.version', { v: versions?.app ?? '1.0.0' })} · {t('app.edition')}</div>
        <div className="about-dev">
          {t('about.developedBy')}
          <div className="about-dev-name">Abhishek Shah</div>
        </div>
        <div className="about-stack">{t('about.stack')}</div>
      </div>

      <div className="about-section">
        <div className="about-section-title">{t('about.safetyTitle')}</div>
        <div className="about-safety">
          <IconShield size={16} />
          <span>{t('about.safetyItems')}</span>
        </div>
      </div>

      <div className="about-section">
        <div className="about-section-title">{t('about.shortcutsTitle')}</div>
        <div className="shortcut-grid">
          <kbd>Ctrl O</kbd><span>{t('about.shortcutOpen')}</span>
          <kbd>Ctrl K</kbd><span>{t('about.shortcutSearch')}</span>
          <kbd>Ctrl F</kbd><span>{t('about.shortcutFind')}</span>
          <kbd>Ctrl E</kbd><span>{t('about.shortcutExport')}</span>
          <kbd>Ctrl R</kbd><span>{t('about.shortcutReload')}</span>
          <kbd>Ctrl ⇧ H</kbd><span>{t('about.shortcutAudit')}</span>
          <kbd>Ctrl ,</kbd><span>{t('about.shortcutSettings')}</span>
          <kbd>F1</kbd><span>{t('about.shortcutAbout')}</span>
        </div>
      </div>

      <div className="about-section" style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'center', paddingBottom: 6 }}>
        <button className="chip" onClick={() => applySettings({ language: lang === 'en' ? 'ne' : 'en' })}>
          <IconCheck size={12} />
          {lang === 'en' ? 'नेपाली मा हेर्नुहोस्' : 'View in English'}
        </button>
        <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>{t('about.madeFor')}</span>
      </div>
    </DialogShell>
  );
};

export default AboutDialog;
