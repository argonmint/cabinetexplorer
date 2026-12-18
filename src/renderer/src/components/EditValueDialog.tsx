import React, { useEffect, useRef, useState } from 'react';
import { useStore } from '../store/useStore';
import { useT } from '../i18n';
import { DialogShell } from './DialogShell';
import { IconAlert } from './icons';

const EditValueDialog: React.FC = () => {
  const t = useT();
  const editDialog = useStore((s) => s.editDialog);
  const closeEditDialog = useStore((s) => s.closeEditDialog);
  const commitEditValue = useStore((s) => s.commitEditValue);
  const [value, setValue] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (editDialog) {
      setValue(editDialog.current);
      window.setTimeout(() => {
        ref.current?.focus();
        ref.current?.setSelectionRange(editDialog.current.length, editDialog.current.length);
      }, 30);
    }
  }, [editDialog]);

  if (!editDialog) return null;

  const changed = value !== editDialog.current;

  return (
    <DialogShell
      title={t('edit.title')}
      icon="info"
      onClose={closeEditDialog}
      footer={
        <>
          <button className="btn" onClick={closeEditDialog}>
            {t('common.cancel')}
          </button>
          <button
            className="btn btn-primary"
            disabled={!changed}
            onClick={() => void commitEditValue(value)}
          >
            {t('common.edit')} → {t('perm.title')}
          </button>
        </>
      }
    >
      <div className="perm-lines" style={{ marginBottom: 12 }}>
        <span className="perm-line-label">{t('edit.column')}</span>
        <span className="perm-line-value">{editDialog.colName}</span>
        <span className="perm-line-label">{t('edit.cell')}</span>
        <span className="perm-line-value is-mono">{editDialog.addr}</span>
        <span className="perm-line-label">{t('edit.current')}</span>
        <span className="perm-line-value" style={{ whiteSpace: 'pre-wrap' }}>
          {editDialog.current === '' ? <em>{t('common.empty')}</em> : editDialog.current}
        </span>
      </div>
      {editDialog.hadFormula && (
        <div className="perm-backup-note" style={{ marginBottom: 12 }}>
          <IconAlert size={15} />
          <span>{t('edit.formulaWarning')}</span>
        </div>
      )}
      <textarea
        ref={ref}
        className="text-input"
        value={value}
        placeholder={t('edit.placeholder')}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && changed) {
            void commitEditValue(value);
          }
        }}
        spellCheck={false}
      />
      <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 8 }}>
        Ctrl + Enter → {t('common.confirm')}
      </div>
    </DialogShell>
  );
};

export default EditValueDialog;
