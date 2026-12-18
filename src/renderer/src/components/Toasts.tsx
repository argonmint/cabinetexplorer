import React from 'react';
import { useStore } from '../store/useStore';
import { useT } from '../i18n';
import { IconCheckCircle, IconAlert, IconInfo, IconX } from './icons';
import { cx } from '../lib/utils';

const Toasts: React.FC = () => {
  const t = useT();
  const toasts = useStore((s) => s.toasts);
  const dismissToast = useStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div className="toasts">
      {toasts.map((toast) => (
        <div key={toast.id} className={cx('toast', `is-${toast.kind}`)}>
          <span className="toast-icon">
            {toast.kind === 'ok' ? <IconCheckCircle size={16} /> : toast.kind === 'err' ? <IconAlert size={16} /> : <IconInfo size={16} />}
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="toast-msg">{toast.msg}</div>
            {toast.detail && <div className="toast-detail">{toast.detail}</div>}
          </div>
          <button className="toast-close" onClick={() => dismissToast(toast.id)} aria-label={t('common.close')}>
            <IconX size={13} />
          </button>
        </div>
      ))}
    </div>
  );
};

export default Toasts;
