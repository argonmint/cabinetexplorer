import React from 'react';
import { useStore } from '../store/useStore';
import { useT } from '../i18n';
import { DialogShell } from './DialogShell';

const SettingsDialog: React.FC = () => {
  const t = useT();
  const open = useStore((s) => s.settingsOpen);
  const setOpen = useStore((s) => s.setSettingsOpen);
  const settings = useStore((s) => s.settings);
  const applySettings = useStore((s) => s.applySettings);

  if (!open) return null;

  return (
    <DialogShell title={t('settings.title')} icon="info" onClose={() => setOpen(false)}>
      <div className="setting-row">
        <div className="setting-label">{t('settings.language')}</div>
        <select
          className="text-input setting-control"
          value={settings.language}
          onChange={(e) => applySettings({ language: e.target.value as 'en' | 'ne' })}
        >
          <option value="en">English</option>
          <option value="ne">नेपाली</option>
        </select>
      </div>

      <div className="setting-row">
        <div className="setting-label">{t('settings.theme')}</div>
        <select
          className="text-input setting-control"
          value={settings.theme}
          onChange={(e) => applySettings({ theme: e.target.value as 'dark' | 'light' })}
        >
          <option value="dark">{t('settings.themeDark')}</option>
          <option value="light">{t('settings.themeLight')}</option>
        </select>
      </div>

      <div className="setting-row">
        <div className="setting-label">
          {t('settings.fontSize')}
          <small>{settings.gridFontSize}px</small>
        </div>
        <div className="setting-control" style={{ width: 150 }}>
          <input
            type="range"
            min={11}
            max={18}
            step={1}
            value={settings.gridFontSize}
            onChange={(e) => applySettings({ gridFontSize: Number(e.target.value) })}
          />
        </div>
      </div>

      <div className="setting-row">
        <div className="setting-label">
          {t('settings.backupsOn')}
          <small>{t('settings.retention')}: {settings.backupRetention}</small>
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <input
            type="number"
            min={1}
            max={100}
            className="text-input"
            style={{ width: 80 }}
            value={settings.backupRetention}
            onChange={(e) => applySettings({ backupRetention: Math.max(1, Math.min(100, Number(e.target.value) || 20)) })}
          />
          <button
            className={`switch${settings.backupsEnabled ? ' is-on' : ''}`}
            onClick={() => applySettings({ backupsEnabled: !settings.backupsEnabled })}
            aria-label={t('settings.backups')}
          />
        </div>
      </div>

      <div className="setting-row">
        <div className="setting-label">
          {t('settings.backupDir')}
          <small>{t('settings.backupDirHint')}</small>
        </div>
        <input
          className="text-input setting-control"
          style={{ width: 260 }}
          value={settings.backupDir}
          onChange={(e) => applySettings({ backupDir: e.target.value })}
          placeholder="…"
        />
      </div>

      <div className="setting-row">
        <div className="setting-label">{t('settings.showFills')}</div>
        <button
          className={`switch${settings.showFillColors ? ' is-on' : ''}`}
          onClick={() => applySettings({ showFillColors: !settings.showFillColors })}
          aria-label={t('settings.showFills')}
        />
      </div>
    </DialogShell>
  );
};

export default SettingsDialog;
