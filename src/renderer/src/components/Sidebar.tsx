import React from 'react';
import { useStore } from '../store/useStore';
import { useT } from '../i18n';
import { IconTable, IconDownload, IconRefresh, IconEye, IconHistory, IconX, IconFile } from './icons';
import { formatBytes, relTime } from '../lib/utils';

const Sidebar: React.FC = () => {
  const t = useT();
  const lang = useStore((s) => s.settings.language);
  const workbook = useStore((s) => s.workbook);
  const activeSheet = useStore((s) => s.activeSheet);
  const selectSheet = useStore((s) => s.selectSheet);
  const exportCsv = useStore((s) => s.exportCsv);
  const reload = useStore((s) => s.reload);
  const closeWorkbook = useStore((s) => s.closeWorkbook);
  const setAuditOpen = useStore((s) => s.setAuditOpen);

  if (!workbook) return null;

  return (
    <aside className="sidebar">
      <div className="sidebar-section">
        <p className="sidebar-label">{t('sidebar.workbook')}</p>
        <div className="wb-card">
          <div className="wb-card-name" title={workbook.fileName}>
            {workbook.fileName}
          </div>
          <div className="wb-card-path" title={workbook.filePath}>
            {workbook.filePath}
          </div>
          <div className="wb-card-meta">
            <span>{formatBytes(workbook.sizeBytes)}</span>
            <span>{t('sidebar.modified', { time: relTime(workbook.mtimeMs, lang, t) })}</span>
          </div>
        </div>
      </div>

      <div className="sidebar-section" style={{ paddingBottom: 4 }}>
        <p className="sidebar-label">{t('sidebar.sheets')}</p>
      </div>
      <div className="sheet-list">
        {workbook.sheets.length === 0 && <div className="welcome-empty" style={{ padding: 16 }}>{t('sidebar.noSheets')}</div>}
        {workbook.sheets.map((sheet, i) => (
          <button
            key={`${sheet.name}-${i}`}
            className={`sheet-item${i === activeSheet ? ' is-active' : ''}`}
            onClick={() => selectSheet(i)}
            title={sheet.name}
          >
            <IconTable size={15} className="sheet-icon" />
            <span className="sheet-name">{sheet.name}</span>
            <span className="sheet-rows">{sheet.rowCount}</span>
          </button>
        ))}
      </div>

      <div className="sidebar-actions">
        <button className="sidebar-action" onClick={() => void exportCsv(activeSheet)}>
          <IconDownload size={15} />
          {t('sidebar.export')}
        </button>
        <button className="sidebar-action" onClick={() => void reload()}>
          <IconRefresh size={15} />
          {t('sidebar.reload')}
        </button>
        <button className="sidebar-action" onClick={() => void window.cabinet.revealWorkbook()}>
          <IconEye size={15} />
          {t('sidebar.reveal')}
        </button>
        <button className="sidebar-action" onClick={() => setAuditOpen(true)}>
          <IconHistory size={15} />
          {t('sidebar.audit')}
        </button>
        <button
          className="sidebar-action is-danger"
          onClick={() => void closeWorkbook()}
          title={workbook.filePath}
        >
          <IconX size={15} />
          {t('sidebar.closeWorkbook')}
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px 2px', color: 'var(--muted)', fontSize: 11 }}>
          <IconFile size={12} />
          {workbook.sheets.length} × {t('sidebar.sheets')}
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
