import React, { useMemo, useState } from 'react';
import { useStore } from '../store/useStore';
import { useT } from '../i18n';
import { IconBrand, IconFolderOpen, IconFile, IconStar, IconX, IconPlus } from './icons';
import { formatBytes, relTime, cx } from '../lib/utils';
import { HistoryEntry } from '../types';

const Welcome: React.FC = () => {
  const t = useT();
  const lang = useStore((s) => s.settings.language);
  const history = useStore((s) => s.history);
  const openWorkbookDialog = useStore((s) => s.openWorkbookDialog);
  const openWorkbook = useStore((s) => s.openWorkbook);
  const confirmOpenReplace = useStore((s) => s.confirmOpenReplace);
  const clearHistoryFlow = useStore((s) => s.clearHistoryFlow);
  const pinToggle = useStore((s) => s.pinToggle);
  const removeHistoryEntry = useStore((s) => s.removeHistoryEntry);
  const hasWorkbook = useStore((s) => s.workbook !== null);
  const [dragActive, setDragActive] = useState(false);

  const sorted = useMemo(
    () =>
      [...history].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.lastOpened - a.lastOpened),
    [history]
  );

  async function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const path = window.cabinet.pathForFile(file);
    if (!path) return;
    if (hasWorkbook) await confirmOpenReplace(path);
    else await openWorkbook(path);
  }

  function openRecent(entry: HistoryEntry) {
    if (hasWorkbook) void confirmOpenReplace(entry.path);
    else void openWorkbook(entry.path);
  }

  return (
    <div
      className="welcome"
      onDragOver={(e) => {
        e.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragActive(false);
      }}
      onDrop={handleDrop}
    >
      <div className="welcome-hero">
        <div className="welcome-logo">
          <IconBrand size={38} />
        </div>
        <h1 className="welcome-title">{t('welcome.title')}</h1>
        <p className="welcome-sub">{t('welcome.subtitle')}</p>
        <div className="welcome-actions">
          <button className="btn btn-primary" onClick={() => void openWorkbookDialog()}>
            <IconFolderOpen size={16} />
            {t('welcome.open')}
          </button>
        </div>
      </div>

      <div className={cx('dropzone', dragActive && 'is-active')}>
        <IconFile size={20} style={{ verticalAlign: '-4px', marginRight: 8 }} />
        {dragActive ? t('welcome.dropActive') : t('welcome.dropHere')}
      </div>

      <div className="recents">
        <div className="recents-head">
          <span className="recents-title">{t('welcome.recents')}</span>
          {sorted.length > 0 && (
            <button className="btn btn-ghost btn-sm" onClick={() => void clearHistoryFlow()}>
              {t('welcome.clearHistory')}
            </button>
          )}
        </div>
        {sorted.length === 0 ? (
          <div className="welcome-empty">{t('welcome.noRecents')}</div>
        ) : (
          <div className="recents-grid">
            {sorted.map((entry) => (
              <div key={entry.path} className="recent-card" onClick={() => openRecent(entry)} title={entry.path}>
                <div className="recent-name">{entry.name}</div>
                <div className="recent-path">{entry.path}</div>
                <div className="recent-meta">
                  <span>{t('welcome.sheetsLabel', { n: entry.sheets })}</span>
                  <span>{t('welcome.rowsLabel', { n: entry.rows })}</span>
                  <span>{formatBytes(entry.sizeBytes)}</span>
                </div>
                <div className="recent-meta" style={{ color: 'var(--muted)' }}>
                  {t('welcome.lastOpened', { time: relTime(entry.lastOpened, lang, t) })}
                </div>
                <button
                  className={cx('recent-pin', entry.pinned && 'is-pinned')}
                  title={t('welcome.pinned')}
                  onClick={(e) => {
                    e.stopPropagation();
                    void pinToggle(entry.path, !entry.pinned);
                  }}
                >
                  <IconStar size={15} filled={entry.pinned} />
                </button>
                <button
                  className="recent-remove"
                  title={t('common.delete')}
                  onClick={(e) => {
                    e.stopPropagation();
                    void removeHistoryEntry(entry.path);
                  }}
                >
                  <IconX size={13} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="welcome-foot">
        {t('welcome.tip')}
        <br />
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 8 }}>
          <IconPlus size={12} /> {t('welcome.footer')}
        </span>
      </div>
    </div>
  );
};

export default Welcome;
