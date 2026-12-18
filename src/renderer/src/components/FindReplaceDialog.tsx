import React, { useState } from 'react';
import { useStore } from '../store/useStore';
import { useT } from '../i18n';
import { DialogShell } from './DialogShell';
import { IconSwap, IconSearch } from './icons';
import { ReplacePreviewItem } from '../types';
import { cx } from '../lib/utils';

const FindReplaceDialog: React.FC = () => {
  const t = useT();
  const open = useStore((s) => s.findReplaceOpen);
  const setOpen = useStore((s) => s.setFindReplace);
  const workbook = useStore((s) => s.workbook);
  const activeSheet = useStore((s) => s.activeSheet);
  const searchOpts = useStore((s) => s.searchOpts);
  const setSearchOpts = useStore((s) => s.setSearchOpts);
  const commitReplaceFlow = useStore((s) => s.commitReplaceFlow);
  const pushToast = useStore((s) => s.pushToast);
  const T = (k: string, p?: Record<string, string | number>) => t(k, p);

  const [find, setFind] = useState('');
  const [replace, setReplace] = useState('');
  const [allSheets, setAllSheets] = useState(false);
  const [preview, setPreview] = useState<{ total: number; changes: ReplacePreviewItem[]; truncated: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open || !workbook) return null;

  async function doPreview() {
    if (!find) return;
    setBusy(true);
    try {
      const res = await window.cabinet.previewReplace({
        sheetIndex: allSheets ? null : activeSheet,
        find,
        replace,
        matchCase: searchOpts.caseSensitive,
        wholeCell: searchOpts.wholeCell,
        regex: searchOpts.regex,
      });
      setPreview(res);
    } catch (e) {
      const shape = e as { code?: string; detail?: string };
      pushToast('err', T(`err.${shape.code ?? 'UNKNOWN'}`), shape.detail);
    } finally {
      setBusy(false);
    }
  }

  async function doReplace() {
    if (!preview || !preview.changes.length) return;
    await commitReplaceFlow(preview.changes, preview.total);
    setPreview(null);
  }

  return (
    <DialogShell
      title={t('findReplace.title')}
      icon="info"
      width="wide"
      onClose={() => setOpen(false)}
      footer={
        <>
          <button className="btn" onClick={() => setOpen(false)}>
            {t('common.close')}
          </button>
          <button className="btn" disabled={!find || busy} onClick={() => void doPreview()}>
            <IconSearch size={14} />
            {t('findReplace.preview')}
          </button>
          {preview && preview.total > 0 && (
            <button className="btn btn-primary" onClick={() => void doReplace()}>
              <IconSwap size={14} />
              {t('findReplace.replaceAllBtn', { n: preview.total })}
            </button>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
        <div>
          <label style={{ fontSize: 12, color: 'var(--muted)', display: 'block', marginBottom: 5 }}>
            {t('findReplace.find')}
          </label>
          <input className="text-input" value={find} onChange={(e) => { setFind(e.target.value); setPreview(null); }} spellCheck={false} />
        </div>
        <div>
          <label style={{ fontSize: 12, color: 'var(--muted)', display: 'block', marginBottom: 5 }}>
            {t('findReplace.replace')}
          </label>
          <input className="text-input" value={replace} onChange={(e) => { setReplace(e.target.value); setPreview(null); }} spellCheck={false} />
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
        <button className={cx('chip', searchOpts.caseSensitive && 'is-active')} onClick={() => setSearchOpts({ caseSensitive: !searchOpts.caseSensitive })}>
          {t('search.caseSensitive')}
        </button>
        <button className={cx('chip', searchOpts.wholeCell && 'is-active')} onClick={() => setSearchOpts({ wholeCell: !searchOpts.wholeCell })}>
          {t('search.wholeCell')}
        </button>
        <button className={cx('chip', searchOpts.regex && 'is-active')} onClick={() => setSearchOpts({ regex: !searchOpts.regex })}>
          {t('search.regex')}
        </button>
        <span className="grid-toolbar-divider" />
        <button className={cx('chip', !allSheets && 'is-active')} onClick={() => { setAllSheets(false); setPreview(null); }}>
          {t('findReplace.scopeSheet')}
        </button>
        <button className={cx('chip', allSheets && 'is-active')} onClick={() => { setAllSheets(true); setPreview(null); }}>
          {t('findReplace.scopeAll')}
        </button>
      </div>

      {preview === null && <div className="audit-empty">{busy ? '…' : t('findReplace.noMatches')}</div>}
      {preview && preview.total === 0 && <div className="audit-empty">{t('findReplace.noMatches')}</div>}
      {preview && preview.total > 0 && (
        <>
          <div style={{ fontSize: 12.5, fontWeight: 650, margin: '4px 0 8px' }}>
            {t('perm.listTitle', { n: preview.total })}
            {preview.truncated && (
              <span style={{ color: 'var(--muted)', fontWeight: 500, marginLeft: 8 }}>
                {t('findReplace.truncated', { n: preview.changes.length, total: preview.total })}
              </span>
            )}
          </div>
          <div className="perm-list" style={{ maxHeight: 260 }}>
            {preview.changes.slice(0, 300).map((c, i) => (
              <div className="perm-list-item" key={i}>
                <span className="suggest-item-col">{c.sheetName}</span>
                <span className="perm-list-addr">{c.addr}</span>
                <div className="perm-list-diff">
                  <span className="perm-list-old">{c.old}</span>
                  <span>→</span>
                  <span className="perm-list-new">{c.new}</span>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </DialogShell>
  );
};

export default FindReplaceDialog;
