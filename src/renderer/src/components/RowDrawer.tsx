import React from 'react';
import { useStore } from '../store/useStore';
import { useT } from '../i18n';
import { IconX, IconPencil, IconCopy, IconChevronLeft, IconChevronRight, IconRows } from './icons';
import { colLetters, copyToClipboard, tint, cx } from '../lib/utils';

const RowDrawer: React.FC = () => {
  const t = useT();
  const workbook = useStore((s) => s.workbook);
  const activeSheet = useStore((s) => s.activeSheet);
  const selectedRow = useStore((s) => s.selectedRow);
  const drawerOpen = useStore((s) => s.drawerOpen);
  const selectRow = useStore((s) => s.selectRow);
  const setDrawerOpen = useStore((s) => s.setDrawerOpen);
  const openEditDialog = useStore((s) => s.openEditDialog);
  const showFillColors = useStore((s) => s.settings.showFillColors);
  const pushToast = useStore((s) => s.pushToast);

  if (!workbook || !drawerOpen || selectedRow === null) return null;
  const sheet = workbook.sheets[activeSheet];
  if (!sheet || selectedRow >= sheet.rowCount) return null;

  const row = sheet.data[selectedRow];
  const excelRowNo = sheet.headerRow + selectedRow + 1;
  const rowLabel = row.find((v) => v !== null && v !== '') ?? String(selectedRow + 1);
  const accent = showFillColors ? sheet.rowAccents[selectedRow] : null;

  return (
    <div className="drawer" style={{ borderLeft: accent ? `3px solid ${accent}` : undefined }}>
      <div className="drawer-head">
        <div
          className="brand-mark"
          style={{ background: accent ?? undefined, color: accent ? '#201403' : undefined }}
        >
          <IconRows size={17} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="drawer-title">
            {t('drawer.title', { n: selectedRow + 1 })}
            <span className="drawer-sub" style={{ display: 'inline', marginLeft: 8 }}>
              {sheet.name}
            </span>
          </div>
          <div className="drawer-sub" title={rowLabel}>
            {rowLabel.length > 60 ? `${rowLabel.slice(0, 60)}…` : rowLabel}
          </div>
        </div>
        <button
          className="icon-btn"
          onClick={() => selectRow(Math.max(0, selectedRow - 1))}
          disabled={selectedRow === 0}
          title={t('drawer.prev')}
        >
          <IconChevronLeft size={16} />
        </button>
        <button
          className="icon-btn"
          onClick={() => selectRow(Math.min(sheet.rowCount - 1, selectedRow + 1))}
          disabled={selectedRow >= sheet.rowCount - 1}
          title={t('drawer.next')}
        >
          <IconChevronRight size={16} />
        </button>
        <button className="icon-btn" onClick={() => setDrawerOpen(false)} title={t('drawer.close')}>
          <IconX size={16} />
        </button>
      </div>

      <div className="drawer-body">
        {sheet.columns.map((col) => {
          const value = row[col.index] ?? '';
          const addrStr = `${colLetters(col.excelCol)}${excelRowNo}`;
          const cellFill = showFillColors ? sheet.cellFills[selectedRow]?.[col.index] : null;
          return (
            <div
              key={col.index}
              className="field-card"
              style={cellFill ? { background: tint(cellFill, 0.14), borderColor: tint(cellFill, 0.4) } : undefined}
            >
              <div className="field-head">
                <span className="field-colname" title={col.name}>
                  {col.name}
                </span>
                <span className="field-addr">{addrStr}</span>
              </div>
              <div className={cx('field-value', value === '' && 'is-empty')}>
                {value === '' ? '—' : value}
              </div>
              <div className="field-actions">
                <button
                  className="mini-btn"
                  onClick={() =>
                    openEditDialog({
                      sheetIndex: activeSheet,
                      rowIndex: selectedRow,
                      colIndex: col.index,
                      colName: col.name,
                      addr: addrStr,
                      rowLabel,
                      current: value,
                      hadFormula: false,
                    })
                  }
                >
                  <IconPencil size={11} />
                  {t('drawer.editField')}
                </button>
                <button
                  className="mini-btn"
                  onClick={() => {
                    void copyToClipboard(value);
                    pushToast('info', t('common.copied'));
                  }}
                >
                  <IconCopy size={11} />
                  {t('common.copy')}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ padding: '10px 18px 14px', borderTop: '1px solid var(--border-soft)' }}>
        <button
          className="mini-btn"
          onClick={() => {
            const json = JSON.stringify(
              Object.fromEntries(sheet.columns.map((c) => [c.name, row[c.index] ?? ''])),
              null,
              2
            );
            void copyToClipboard(json);
            pushToast('info', t('common.copied'));
          }}
        >
          <IconCopy size={11} />
          {t('drawer.copyRow')}
        </button>
      </div>
    </div>
  );
};

export default RowDrawer;
