import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store/useStore';
import { useT } from '../i18n';
import { buildIndex, parseQuery, buildSuggestions, SearchOptions } from '../lib/search';
import { IconSearch, IconX } from './icons';
import { cx } from '../lib/utils';

export function focusSearch() {
  window.dispatchEvent(new CustomEvent('cab:focus-search'));
}

const SearchBar: React.FC = () => {
  const t = useT();
  const workbook = useStore((s) => s.workbook);
  const activeSheet = useStore((s) => s.activeSheet);
  const query = useStore((s) => s.query);
  const setQuery = useStore((s) => s.setQuery);
  const searchOpts = useStore((s) => s.searchOpts);
  const setSearchOpts = useStore((s) => s.setSearchOpts);
  const selectRow = useStore((s) => s.selectRow);

  const inputRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  const [hoverIdx, setHoverIdx] = useState(0);

  const sheet = workbook?.sheets[activeSheet];
  const index = useMemo(
    () => (sheet ? buildIndex(sheet.data, sheet.columns) : null),
    [sheet]
  );

  useEffect(() => {
    const onFocus = () => inputRef.current?.focus();
    window.addEventListener('cab:focus-search', onFocus);
    return () => window.removeEventListener('cab:focus-search', onFocus);
  }, []);

  const parsed = useMemo(
    () => (index && query.trim() ? parseQuery(query, index.colNorms, searchOpts) : null),
    [index, query, searchOpts]
  );

  const suggestions = useMemo(() => {
    if (!index || !parsed || parsed.empty || parsed.invalidRegex) return [];
    return buildSuggestions(index, sheet?.columns ?? [], parsed, 8);
  }, [index, parsed, sheet]);

  const scopedCol =
    parsed && !parsed.empty && parsed.tokens.some((tk) => tk.col !== null)
      ? sheet?.columns[parsed.tokens.find((tk) => tk.col !== null)!.col ?? 0]?.name
      : null;

  function toggle(key: keyof SearchOptions) {
    setSearchOpts({ [key]: !searchOpts[key] } as Partial<SearchOptions>);
  }

  if (!sheet || !index) return null;
  const showError = parsed?.invalidRegex ?? false;

  return (
    <div className="searchbar">
      <div className={cx('searchbar-box', showError && 'has-error')}>
        <IconSearch size={15} style={{ color: 'var(--muted)', flex: '0 0 auto' }} />
        <input
          ref={inputRef}
          className="searchbar-input"
          value={query}
          placeholder={t('search.placeholder')}
          onChange={(e) => {
            setQuery(e.target.value);
            setHoverIdx(0);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => window.setTimeout(() => setFocused(false), 180)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setQuery('');
              inputRef.current?.blur();
            } else if (e.key === 'ArrowDown' && suggestions.length) {
              e.preventDefault();
              setHoverIdx((i) => Math.min(i + 1, suggestions.length - 1));
            } else if (e.key === 'ArrowUp' && suggestions.length) {
              e.preventDefault();
              setHoverIdx((i) => Math.max(0, i - 1));
            } else if (e.key === 'Enter') {
              if (focused && suggestions.length && suggestions[hoverIdx]) {
                setQuery(`"${suggestions[hoverIdx].value}"`);
              }
              const firstRow = document.querySelector('.grid-row') as HTMLElement | null;
              if (query.trim() && firstRow) selectRow(0);
            }
          }}
          spellCheck={false}
        />
        {scopedCol && <span className="searchbar-scope">{t('search.scopedTo', { col: scopedCol })}</span>}
        {query && (
          <button
            className="searchbar-clear"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            title={t('common.clear')}
          >
            <IconX size={13} />
          </button>
        )}
        <div className="searchbar-toggles">
          <button
            className={cx('chip', searchOpts.caseSensitive && 'is-active')}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => toggle('caseSensitive')}
            title={t('search.caseSensitive')}
          >
            Aa
          </button>
          <button
            className={cx('chip', searchOpts.wholeCell && 'is-active')}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => toggle('wholeCell')}
            title={t('search.wholeCell')}
          >
            ⬜
          </button>
          <button
            className={cx('chip', searchOpts.regex && 'is-active')}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => toggle('regex')}
            title={t('search.regex')}
          >
            .*
          </button>
          <kbd>Ctrl K</kbd>
        </div>
      </div>

      {focused && query.trim() !== '' && (
        <div className="search-suggest">
          {showError ? (
            <div className="search-hint" style={{ color: 'var(--danger)' }}>{t('search.invalidRegex')}</div>
          ) : suggestions.length === 0 ? (
            <div className="search-hint">{t('search.noResults')}</div>
          ) : (
            <>
              <div className="search-hint" style={{ padding: '7px 14px 3px' }}>{t('search.suggestions')}</div>
              {suggestions.map((s, i) => (
                <button
                  key={`${s.col}-${s.value}`}
                  className={cx('suggest-item', i === hoverIdx && 'is-hover')}
                  onMouseEnter={() => setHoverIdx(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setQuery(`"${s.value}"`);
                    inputRef.current?.focus();
                  }}
                >
                  <span className="suggest-item-col">{s.col}</span>
                  <span className="suggest-item-value">{s.value}</span>
                </button>
              ))}
            </>
          )}
          <div className="search-hint">{t('search.hint')}</div>
        </div>
      )}
    </div>
  );
};

export default SearchBar;
