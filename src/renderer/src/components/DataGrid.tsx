import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store/useStore';
import { useT } from '../i18n';
import { buildIndex, parseQuery, runSearch, Mark } from '../lib/search';
import { naturalCompare, tint, cx } from '../lib/utils';
import { IconSortAsc, IconSortDesc, IconSortNeutral } from './icons';

const ROW_H = 36;
const OVERSCAN = 8;

interface HighlightedTextProps {
  text: string;
  marks: Mark[] | undefined;
}

const HighlightedText: React.FC<HighlightedTextProps> = ({ text, marks }) => {
  if (!marks || marks.length === 0) return <>{text}</>;
  const valid = marks
    .filter((m) => m.start < m.end && m.start < text.length)
    .sort((a, b) => a.start - b.start);
  const parts: React.ReactNode[] = [];
  let pos = 0;
  valid.forEach((m, i) => {
    const start = Math.max(m.start, pos);
    if (start > pos) parts.push(<span key={`t${i}`}>{text.slice(pos, start)}</span>);
    const end = Math.min(m.end, text.length);
    if (end > start) parts.push(<mark key={`m${i}`}>{text.slice(start, end)}</mark>);
    pos = Math.max(pos, end);
  });
  if (pos < text.length) parts.push(<span key="tail">{text.slice(pos)}</span>);
  return <>{parts}</>;
};

const DataGrid: React.FC = () => {
  const t = useT();
  const workbook = useStore((s) => s.workbook);
  const activeSheet = useStore((s) => s.activeSheet);
  const query = useStore((s) => s.query);
  const searchOpts = useStore((s) => s.searchOpts);
  const sort = useStore((s) => s.sort);
  const hiddenCols = useStore((s) => s.hiddenCols);
  const selectedRow = useStore((s) => s.selectedRow);
  const showFillColors = useStore((s) => s.settings.showFillColors);
  const gridFont = useStore((s) => s.settings.gridFontSize);
  const toggleSort = useStore((s) => s.toggleSort);
  const selectRow = useStore((s) => s.selectRow);
  const setColumnMenu = useStore((s) => s.setColumnMenu);

  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewH, setViewH] = useState(600);

  const sheet = workbook?.sheets[activeSheet];

  const index = useMemo(
    () => (sheet ? buildIndex(sheet.data, sheet.columns) : null),
    [sheet]
  );

  const parsed = useMemo(
    () => (index && query.trim() ? parseQuery(query, index.colNorms, searchOpts) : null),
    [index, query, searchOpts]
  );

  const search = useMemo(
    () => (index && parsed ? runSearch(index, parsed, searchOpts) : { hits: [], invalidRegex: false }),
    [index, parsed, searchOpts]
  );

  const visibleCols = useMemo(
    () => (sheet ? sheet.columns.filter((c) => !hiddenCols.includes(c.index)) : []),
    [sheet, hiddenCols]
  );

  const colWidths = useMemo(() => {
    if (!sheet) return [];
    return visibleCols.map((col) => {
      let maxLen = Math.min(col.name.length, 40);
      const cap = Math.min(sheet.data.length, 400);
      for (let i = 0; i < cap; i++) {
        const v = sheet.data[i][col.index];
        if (v) maxLen = Math.max(maxLen, Math.min(v.length, 60));
      }
      const dev = sheet.data.slice(0, cap).some((r) => /[\u0900-\u097F]/.test(r[col.index] ?? ''));
      const px = maxLen * (dev ? 8.6 : 7.1) + 34;
      return Math.max(110, Math.min(340, px));
    });
  }, [sheet, visibleCols]);

  const order = useMemo(() => {
    if (!sheet) return [];
    if (query.trim() && search.hits.length) return search.hits.map((h) => h.row);
    const all = sheet.data.map((_, i) => i);
    if (sort) {
      const col = sort.col;
      all.sort((a, b) => {
        const cmp = naturalCompare(sheet.data[a][col], sheet.data[b][col]);
        return sort.dir === 'asc' ? cmp : -cmp;
      });
    }
    return all;
  }, [sheet, query, search.hits, sort]);

  const markMap = useMemo(() => {
    const map = new Map<number, Map<number, Mark[]>>();
    if (query.trim()) {
      for (const hit of search.hits) {
        map.set(hit.row, hit.marks);
      }
    }
    return map;
  }, [query, search.hits]);

  /* virtualization measurements */
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () => setViewH(el.clientHeight);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const onScroll = useRef<number | null>(null);
  function handleScroll() {
    if (onScroll.current !== null) return;
    onScroll.current = window.requestAnimationFrame(() => {
      onScroll.current = null;
      if (scrollRef.current) setScrollTop(scrollRef.current.scrollTop);
    });
  }

  /* keep selected row in view */
  useEffect(() => {
    if (selectedRow === null || !scrollRef.current) return;
    const el = scrollRef.current;
    const top = selectedRow * ROW_H;
    const headerH = 40;
    if (top < el.scrollTop) el.scrollTop = top;
    else if (top + ROW_H > el.scrollTop + el.clientHeight - headerH) {
      el.scrollTop = top + ROW_H - el.clientHeight + headerH;
    }
  }, [selectedRow]);

  /* reset scroll on sheet change */
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    setScrollTop(0);
  }, [activeSheet]);

  if (!sheet || !index) return null;

  const start = Math.max(0, Math.floor(scrollTop / ROW_H) - OVERSCAN);
  const end = Math.min(order.length, Math.ceil((scrollTop + viewH) / ROW_H) + OVERSCAN);
  const slice = order.slice(start, end);

  const template = `52px ${colWidths.map((w) => `${w}px`).join(' ')}`;
  const totalH = order.length * ROW_H;

  function cellText(rowIndex: number, colIndex: number): string {
    return sheet!.data[rowIndex][colIndex] ?? '';
  }

  return (
    <div className="grid-wrap" style={{ fontSize: gridFont }}>
      <div className="grid-scroll" ref={scrollRef} onScroll={handleScroll}>
        <div className="grid-inner" style={{ height: totalH + 40, minWidth: 'fit-content' }}>
          <div className="grid-header" style={{ gridTemplateColumns: template, minWidth: 'fit-content' }}>
            <div className="grid-header-cell grid-rownum">#</div>
            {visibleCols.map((col) => {
              const sorted = sort?.col === col.index;
              return (
                <div
                  key={col.index}
                  className={cx('grid-header-cell', sorted && 'is-sorted')}
                  onClick={() => toggleSort(col.index)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setColumnMenu({ x: e.clientX, y: e.clientY, colIndex: col.index });
                  }}
                  title={`${col.name} — ${t('grid.sortAsc')} / ${t('grid.sortDesc')}`}
                >
                  <span className="grid-header-name">{col.name}</span>
                  {sorted ? (
                    sort!.dir === 'asc' ? <IconSortAsc size={12} /> : <IconSortDesc size={12} />
                  ) : (
                    <IconSortNeutral size={11} />
                  )}
                </div>
              );
            })}
          </div>

          {slice.map((rowIdx) => {
            const selected = selectedRow === rowIdx;
            const accent = showFillColors ? sheet.rowAccents[rowIdx] : null;
            const rowFill = showFillColors ? sheet.cellFills[rowIdx] : null;
            const rowMarks = markMap.get(rowIdx);
            return (
              <div
                key={rowIdx}
                className={cx('grid-row', selected && 'is-selected')}
                style={{
                  top: start * ROW_H + 40,
                  gridTemplateColumns: template,
                  minWidth: 'fit-content',
                  background: accent ? tint(accent, 0.07) : undefined,
                }}
                onClick={() => selectRow(rowIdx)}
              >
                {accent && <div className="grid-row-accent" style={{ background: accent }} />}
                <div className="grid-rownum-cell">{rowIdx + 1}</div>
                {visibleCols.map((col) => {
                  const text = cellText(rowIdx, col.index);
                  const marks = rowMarks?.get(col.index);
                  const cellFill = rowFill?.[col.index];
                  return (
                    <div
                      key={col.index}
                      className="grid-cell"
                      title={text}
                      style={{ background: cellFill ? tint(cellFill, 0.38) : undefined }}
                    >
                      <span className={cx('grid-cell-text', text === '' && 'grid-cell-empty')}>
                        {text === '' ? (
                          '—'
                        ) : (
                          <HighlightedText text={text} marks={marks} />
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            );
          })}

          {order.length === 0 && (
            <div className="empty-state">
              {query.trim() ? t('search.noResults') : sheet.rowCount === 0 ? t('grid.emptySheet') : ''}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default DataGrid;
