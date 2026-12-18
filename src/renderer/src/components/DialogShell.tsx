import React, { useEffect, useRef } from 'react';
import { useStore } from '../store/useStore';
import { useT } from '../i18n';
import { IconX, IconShield, IconPencil, IconAlert, IconInfo } from './icons';

export interface DialogShellProps {
  title: string;
  icon: 'perm' | 'danger' | 'info';
  width?: 'normal' | 'wide';
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  dismissable?: boolean;
}

export const DialogShell: React.FC<DialogShellProps> = ({
  title,
  icon,
  width = 'normal',
  onClose,
  children,
  footer,
  dismissable = true,
}) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissable) {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose, dismissable]);

  const Icon = icon === 'perm' ? IconShield : icon === 'danger' ? IconAlert : IconInfo;

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && dismissable) onClose();
      }}
    >
      <div ref={ref} className={`modal${width === 'wide' ? ' modal-wide' : ''}`} role="dialog" aria-modal="true">
        <div className="modal-head">
          <div className={`modal-icon is-${icon}`}>
            <Icon size={19} />
          </div>
          <div className="modal-title">{title}</div>
          {dismissable && (
            <button className="icon-btn" onClick={onClose} aria-label="close">
              <IconX size={15} />
            </button>
          )}
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
};

/** Generic small input dialog (rename column, add column). */
export const InputDialog: React.FC = () => {
  const t = useT();
  const inputDialog = useStore((s) => s.inputDialog);
  const resolveInput = useStore((s) => s.resolveInput);
  const [value, setValue] = React.useState('');
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (inputDialog) {
      setValue(inputDialog.initial);
      window.setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 30);
    }
  }, [inputDialog]);

  if (!inputDialog) return null;

  return (
    <DialogShell
      title={inputDialog.title}
      icon="info"
      onClose={() => resolveInput(null)}
      footer={
        <>
          <button className="btn" onClick={() => resolveInput(null)}>
            {t('common.cancel')}
          </button>
          <button className="btn btn-primary" onClick={() => resolveInput(value.trim())}>
            {t('common.confirm')}
          </button>
        </>
      }
    >
      <label style={{ fontSize: 12, color: 'var(--muted)', display: 'block', marginBottom: 6 }}>
        {inputDialog.label}
      </label>
      <input
        ref={inputRef}
        className="text-input"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') resolveInput(value.trim());
        }}
      />
    </DialogShell>
  );
};

/** The permission gate: shown before any write to the Excel file. */
export const PermissionDialog: React.FC = () => {
  const t = useT();
  const permission = useStore((s) => s.permission);
  const confirmPermission = useStore((s) => s.confirmPermission);
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (permission) {
      window.setTimeout(() => confirmRef.current?.focus(), 30);
    }
  }, [permission]);

  if (!permission) return null;

  return (
    <DialogShell
      title={permission.title}
      icon={permission.danger ? 'danger' : 'perm'}
      width={permission.list && permission.list.length ? 'wide' : 'normal'}
      dismissable={false}
      onClose={() => confirmPermission(false)}
      footer={
        <>
          <button className="btn" onClick={() => confirmPermission(false)}>
            {t('common.cancel')}
          </button>
          <button
            ref={confirmRef}
            className={`btn ${permission.danger ? 'btn-danger' : 'btn-primary'}`}
            onClick={() => confirmPermission(true)}
          >
            <IconPencil size={14} />
            {permission.confirmLabel}
          </button>
        </>
      }
    >
      {permission.lines.length > 0 && (
        <div className="perm-lines">
          {permission.lines.map((line, i) => (
            <React.Fragment key={i}>
              <span className="perm-line-label">{line.label}</span>
              <span className={`perm-line-value${line.mono ? ' is-mono' : ''}`}>{line.value}</span>
            </React.Fragment>
          ))}
        </div>
      )}

      {(permission.old !== undefined || permission.new !== undefined) && (
        <div className="perm-diff">
          {permission.old !== undefined && (
            <div className="perm-diff-block is-old">
              <div className="perm-diff-label">{t('perm.old')}</div>
              <div className="perm-diff-value">{permission.old}</div>
            </div>
          )}
          {permission.new !== undefined && (
            <div className="perm-diff-block is-new">
              <div className="perm-diff-label">{t('perm.new')}</div>
              <div className="perm-diff-value">{permission.new}</div>
            </div>
          )}
        </div>
      )}

      {permission.list && permission.list.length > 0 && (
        <>
          <div className="perm-list">
            {permission.list.map((item, i) => (
              <div className="perm-list-item" key={i}>
                <span className="perm-list-addr">{item.addr}</span>
                <div className="perm-list-diff">
                  <span className="perm-list-old">{item.old || '—'}</span>
                  <span>→</span>
                  <span className="perm-list-new">{item.new || '—'}</span>
                </div>
              </div>
            ))}
          </div>
          {permission.listTotal !== undefined && permission.listTotal > permission.list.length && (
            <div className="perm-list-more">{t('perm.listMore', { n: permission.listTotal - permission.list.length })}</div>
          )}
        </>
      )}

      <div className="perm-backup-note">
        <IconShield size={15} />
        <span>
          <strong>{t('perm.backupNote')}</strong>
          {permission.filePath && (
            <span style={{ display: 'block', marginTop: 4, fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--muted)' }}>
              {t('perm.writeTo')}: {permission.filePath}
            </span>
          )}
        </span>
      </div>
    </DialogShell>
  );
};

export default DialogShell;
