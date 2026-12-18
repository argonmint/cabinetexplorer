import React from 'react';
import { useStore } from '../store/useStore';
import { useT } from '../i18n';
import { IconCheckCircle, IconAlert, IconRefresh, IconDatabase } from './icons';
import { clockTime } from '../lib/utils';

const StatusBar: React.FC = () => {
  const t = useT();
  const workbook = useStore((s) => s.workbook);
  const activeSheet = useStore((s) => s.activeSheet);
  const saving = useStore((s) => s.saving);
  const lastSavedAt = useStore((s) => s.lastSavedAt);
  const saveErrDetail = useStore((s) => s.saveErrDetail);
  const externalChange = useStore((s) => s.externalChange);
  const externalReload = useStore((s) => s.externalReload);
  const externalOverwrite = useStore((s) => s.externalOverwrite);
  const query = useStore((s) => s.query);

  if (!workbook) return null;
  const sheet = workbook.sheets[activeSheet];
  if (!sheet) return null;

  return (
    <footer className="statusbar">
      <span className="status-item" title={workbook.filePath}>
        <IconDatabase size={12} />
        {workbook.fileName} · {sheet.name}
      </span>
      <span className="status-item">{t('status.rows', { r: sheet.rowCount, c: sheet.columns.length })}</span>
      {query.trim() !== '' && (
        <span className="status-item" title={query}>
          ⌕ {t('status.filter', { x: '', y: sheet.rowCount })}
        </span>
      )}
      {externalChange && (
        <span className="status-item" style={{ color: 'var(--warn)' }}>
          <IconAlert size={12} />
          {t('status.external')}
          <button className="status-link" onClick={() => void externalReload()}>
            {t('status.externalReload')}
          </button>
          <button className="status-link" onClick={() => void externalOverwrite()}>
            {t('status.externalOverwrite')}
          </button>
        </span>
      )}
      <div className="status-right">
        {saving === 'saving' && (
          <span className="status-item status-saving">
            <IconRefresh size={12} />
            {t('status.saving')}
          </span>
        )}
        {saving === 'error' && (
          <span className="status-item status-error" title={saveErrDetail ?? ''}>
            <IconAlert size={12} />
            {t('status.saveFailed')}
          </span>
        )}
        {saving === 'saved' && lastSavedAt && (
          <span className="status-item status-saved">
            <IconCheckCircle size={12} />
            {t('status.saved', { time: clockTime(new Date(lastSavedAt)) })}
          </span>
        )}
      </div>
    </footer>
  );
};

export default StatusBar;
