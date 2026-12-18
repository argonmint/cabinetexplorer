import React, { useEffect, useState } from 'react';
import { useStore } from '../store/useStore';
import { useT } from '../i18n';
import { DialogShell } from './DialogShell';
import { AuditEntry } from '../types';
import { cx } from '../lib/utils';

const AuditDialog: React.FC = () => {
  const t = useT();
  const open = useStore((s) => s.auditOpen);
  const setOpen = useStore((s) => s.setAuditOpen);
  const sessionChanges = useStore((s) => s.sessionChanges);
  const revertTopChange = useStore((s) => s.revertTopChange);
  const [tab, setTab] = useState<'session' | 'disk'>('session');
  const [disk, setDisk] = useState<AuditEntry[]>([]);

  useEffect(() => {
    if (open && tab === 'disk') {
      void window.cabinet.listAudit(200).then((res) => setDisk(res.entries)).catch(() => setDisk([]));
    }
  }, [open, tab]);

  if (!open) return null;

  return (
    <DialogShell
      title={t('audit.title')}
      icon="info"
      width="wide"
      onClose={() => setOpen(false)}
      footer={
        <>
          <button className="btn" onClick={() => void window.cabinet.revealAuditFile()}>
            {t('audit.openFolder')}
          </button>
          <button className="btn btn-primary" onClick={() => setOpen(false)}>
            {t('common.close')}
          </button>
        </>
      }
    >
      <div className="audit-tabs">
        <button className={cx('chip', tab === 'session' && 'is-active')} onClick={() => setTab('session')}>
          {t('audit.session')} ({sessionChanges.length})
        </button>
        <button className={cx('chip', tab === 'disk' && 'is-active')} onClick={() => setTab('disk')}>
          {t('audit.onDisk')}
        </button>
      </div>

      {tab === 'session' ? (
        sessionChanges.length === 0 ? (
          <div className="audit-empty">{t('audit.noChanges')}</div>
        ) : (
          <table className="audit-table">
            <thead>
              <tr>
                <th>{t('audit.time')}</th>
                <th>{t('audit.sheet')}</th>
                <th>{t('audit.cell')}</th>
                <th>{t('audit.old')}</th>
                <th>{t('audit.new')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {sessionChanges.map((ch, i) => {
                const rec = ch.rec;
                return (
                  <tr key={ch.id}>
                    <td>{new Date(ch.ts).toLocaleTimeString()}</td>
                    <td>{rec.sheetName}</td>
                    <td className="mono">{rec.addr ?? '—'}</td>
                    <td>
                      <span className={rec.kind === 'cell' ? 'audit-old' : undefined}>
                        {rec.oldText !== undefined ? rec.oldText : describeKind(rec.kind, rec.name)}
                      </span>
                    </td>
                    <td>
                      <span className={rec.kind === 'cell' ? 'audit-new' : undefined}>
                        {rec.newText !== undefined ? rec.newText : describeKind(rec.kind, rec.name)}
                      </span>
                    </td>
                    <td>
                      {i === 0 && (
                        <button className="mini-btn" title={t('audit.revertHint')} onClick={() => void revertTopChange()}>
                          ↩ {t('audit.revert')}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )
      ) : disk.length === 0 ? (
        <div className="audit-empty">{t('audit.noChanges')}</div>
      ) : (
        <table className="audit-table">
          <thead>
            <tr>
              <th>{t('audit.time')}</th>
              <th>{t('audit.action')}</th>
              <th>{t('audit.sheet')}</th>
              <th>{t('audit.cell')}</th>
              <th>{t('audit.old')} → {t('audit.new')}</th>
              <th>{t('audit.backup')}</th>
            </tr>
          </thead>
          <tbody>
            {disk.map((e, i) => (
              <tr key={i}>
                <td>{e.ts ? new Date(e.ts).toLocaleString() : '—'}</td>
                <td>{e.action ?? '—'}{e.count ? ` ×${e.count}` : ''}</td>
                <td>{e.changes?.[0]?.sheet ?? '—'}</td>
                <td className="mono">{e.changes?.[0]?.addr ?? '—'}</td>
                <td>
                  {e.changes?.slice(0, 3).map((c, j) => (
                    <div key={j} style={{ fontSize: 11 }}>
                      <span className="audit-old">{c.old ?? ''}</span> → <span className="audit-new">{c.new ?? ''}</span>
                    </div>
                  ))}
                </td>
                <td className="mono" style={{ fontSize: 10.5 }}>
                  {e.backup ? e.backup.split(/[\\/]/).pop() : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </DialogShell>
  );
};

function describeKind(kind: string, name?: string): string {
  switch (kind) {
    case 'rowAdd':
      return '+row';
    case 'rowDelete':
      return '-row';
    case 'rowRestore':
      return '↩row';
    case 'colAdd':
      return `+col ${name ?? ''}`;
    case 'colRename':
      return `col→ ${name ?? ''}`;
    case 'colDelete':
      return `-col ${name ?? ''}`;
    case 'colRestore':
      return '↩col';
    default:
      return kind;
  }
}

export default AuditDialog;
