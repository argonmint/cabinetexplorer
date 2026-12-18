import React, { useEffect, useRef } from 'react';
import { useStore } from '../store/useStore';
import { useT } from '../i18n';
import { IconSortAsc, IconSortDesc, IconPencil, IconX, IconTrash, IconColumns, IconCheck } from './icons';
import { cx } from '../lib/utils';

export const ColumnMenu: React.FC = () => {
  const t = useT();
  const menu = useStore((s) => s.columnMenu);
  const setColumnMenu = useStore((s) => s.setColumnMenu);
  const toggleSort = useStore((s) => s.toggleSort);
  const toggleHideCol = useStore((s) => s.toggleHideCol);
  const renameColumnFlow = useStore((s) => s.renameColumnFlow);
  const deleteColumnFlow = useStore((s) => s.deleteColumnFlow);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setColumnMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setColumnMenu(null);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menu, setColumnMenu]);

  if (!menu) return null;

  return (
    <div
      className="ctx-menu"
      ref={ref}
      style={{
        left: Math.min(menu.x, window.innerWidth - 220),
        top: Math.min(menu.y, window.innerHeight - 230),
      }}
    >
      <button className="ctx-item" onClick={() => { toggleSort(menu.colIndex); setColumnMenu(null); }}>
        <IconSortAsc size={14} /> {t('grid.sortAsc')}
      </button>
      <button className="ctx-item" onClick={() => { const cur = useStore.getState().sort; if (cur?.col !== menu.colIndex) { toggleSort(menu.colIndex); toggleSort(menu.colIndex); } setColumnMenu(null); }}>
        <IconSortDesc size={14} /> {t('grid.sortDesc')}
      </button>
      <div className="ctx-sep" />
      <button className="ctx-item" onClick={() => { setColumnMenu(null); void renameColumnFlow(menu.colIndex); }}>
        <IconPencil size={14} /> {t('grid.rename')}
      </button>
      <button className="ctx-item" onClick={() => toggleHideCol(menu.colIndex)}>
        <IconX size={14} /> {t('grid.hide')}
      </button>
      <div className="ctx-sep" />
      <button className="ctx-item is-danger" onClick={() => { setColumnMenu(null); void deleteColumnFlow(menu.colIndex); }}>
        <IconTrash size={14} /> {t('grid.deleteCol')}
      </button>
    </div>
  );
};

export const ColumnsPanel: React.FC = () => {
  const t = useT();
  const open = useStore((s) => s.columnsPanelOpen);
  const setOpen = useStore((s) => s.setColumnsPanel);
  const workbook = useStore((s) => s.workbook);
  const activeSheet = useStore((s) => s.activeSheet);
  const hiddenCols = useStore((s) => s.hiddenCols);
  const toggleHideCol = useStore((s) => s.toggleHideCol);
  const showAllCols = useStore((s) => s.showAllCols);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open, setOpen]);

  if (!open || !workbook) return null;
  const sheet = workbook.sheets[activeSheet];
  if (!sheet) return null;

  return (
    <div className="columns-panel" ref={ref} style={{ top: 108, right: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '2px 6px 8px' }}>
        <IconColumns size={14} />
        <strong style={{ fontSize: 12.5, flex: 1 }}>{t('grid.columns')}</strong>
        {hiddenCols.length > 0 && (
          <button className="mini-btn" onClick={showAllCols}>
            <IconCheck size={11} />
            {t('grid.showAllCols')}
          </button>
        )}
      </div>
      <div className="columns-panel-list">
        {sheet.columns.map((col) => {
          const hidden = hiddenCols.includes(col.index);
          return (
            <button key={col.index} className={cx('col-check', hidden && 'is-hidden')} onClick={() => toggleHideCol(col.index)}>
              <span
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: 4,
                  border: '1.5px solid currentColor',
                  display: 'grid',
                  placeItems: 'center',
                  flex: '0 0 auto',
                }}
              >
                {!hidden && <IconCheck size={10} />}
              </span>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{col.name}</span>
            </button>
          );
        })}
      </div>
      {hiddenCols.length > 0 && (
        <div className="hidden-count" style={{ padding: '6px 8px 0' }}>
          {t('grid.hiddenCount', { n: hiddenCols.length })}
        </div>
      )}
    </div>
  );
};
