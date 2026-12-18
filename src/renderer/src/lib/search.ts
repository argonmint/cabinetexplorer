/**
 * Instant, fault-tolerant search engine for sheet snapshots.
 *
 * Features:
 *  - Unicode NFKC normalisation + Devanagari→ASCII digit folding, so typing
 *    "2065" matches "२०६५/०४/१७" and vice-versa.
 *  - Column scoping syntax  name:term  (column names matched fuzzily).
 *  - Quoted phrases, case sensitivity, whole-cell and regex modes.
 *  - Scoring: exact substring > word-start > subsequence > bounded fuzzy.
 *  - Highlight ranges returned for rendering <mark> spans.
 */

export interface NormCell {
  raw: string | null;
  norm: string;
}

export interface IndexedRow {
  i: number;
  cells: NormCell[];
}

export interface SheetIndex {
  rows: IndexedRow[];
  colNorms: string[];
}

export interface SearchOptions {
  caseSensitive: boolean;
  wholeCell: boolean;
  regex: boolean;
}

interface Token {
  text: string;
  norm: string;
  col: number | null;
  re: RegExp | null;
  invalidRegex: boolean;
}

export interface Mark {
  start: number;
  end: number;
}

export interface Hit {
  row: number;
  score: number;
  marks: Map<number, Mark[]>;
}

const NE_DIGITS = '०१२३४५६७८९';
const NE_DIGIT_RE = /[०-९]/g;

export function normalize(input: string): string {
  let t = input.normalize('NFKC').toLowerCase();
  t = t.replace(NE_DIGIT_RE, (d) => String(NE_DIGITS.indexOf(d)));
  // strip zero-width joiners commonly used in Devanagari text
  t = t.replace(/[\u200B-\u200D\uFEFF]/g, '');
  t = t.replace(/\s+/g, ' ').trim();
  return t;
}

/** Build a per-sheet index of normalised cells (O(cells), once per snapshot). */
export function buildIndex(data: (string | null)[][], columns: { name: string }[]): SheetIndex {
  const rows: IndexedRow[] = [];
  for (let i = 0; i < data.length; i++) {
    const row = data[i];
    const cells: NormCell[] = new Array(row.length);
    for (let c = 0; c < row.length; c++) {
      const raw = row[c];
      cells[c] = { raw, norm: raw ? normalize(raw) : '' };
    }
    rows.push({ i, cells });
  }
  return { rows, colNorms: columns.map((c) => normalize(c.name)) };
}

function tokenize(q: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQ = false;
  for (const ch of q) {
    if (ch === '"') {
      inQ = !inQ;
      continue;
    }
    if (!inQ && /\s/.test(ch)) {
      if (cur) {
        out.push(cur);
        cur = '';
      }
      continue;
    }
    cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

export interface ParsedQuery {
  tokens: Token[];
  invalidRegex: boolean;
  empty: boolean;
}

export function parseQuery(q: string, colNorms: string[], opts: SearchOptions): ParsedQuery {
  const parts = tokenize(q);
  const tokens: Token[] = [];
  let invalidRegex = false;
  for (const part of parts) {
    let col: number | null = null;
    let text = part;
    const scoped = /^([^:]+):(.*)$/.exec(part);
    if (scoped && scoped[2] !== '') {
      const colNorm = normalize(scoped[1]);
      const idx = colNorms.findIndex((cn) => cn.includes(colNorm));
      if (idx >= 0) {
        col = idx;
        text = scoped[2];
      }
    }
    if (!text) continue;
    let re: RegExp | null = null;
    let bad = false;
    if (opts.regex) {
      try {
        re = new RegExp(text, opts.caseSensitive ? '' : 'i');
      } catch {
        bad = true;
        invalidRegex = true;
      }
    }
    tokens.push({ text, norm: normalize(text), col, re, invalidRegex: bad });
  }
  return { tokens, invalidRegex, empty: tokens.length === 0 };
}

function subsequenceRanges(hay: string, needle: string): Mark[] | null {
  let start = -1;
  const marks: Mark[] = [];
  let pos = 0;
  for (const ch of needle) {
    const idx = hay.indexOf(ch, pos);
    if (idx === -1) return null;
    if (start === -1) start = idx;
    if (marks.length && marks[marks.length - 1].end === idx) {
      marks[marks.length - 1].end = idx + 1;
    } else {
      marks.push({ start: idx, end: idx + 1 });
    }
    pos = idx + 1;
  }
  return marks;
}

/** Bounded edit distance check (returns true when distance <= max). */
function withinDistance(hay: string, needle: string, max: number): boolean {
  if (Math.abs(hay.length - needle.length) > max) return false;
  const prev = new Array<number>(needle.length + 1);
  const cur = new Array<number>(needle.length + 1);
  for (let j = 0; j <= needle.length; j++) prev[j] = j;
  for (let i = 1; i <= hay.length; i++) {
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= needle.length; j++) {
      const cost = hay.charCodeAt(i - 1) === needle.charCodeAt(j - 1) ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (cur[j] < rowMin) rowMin = cur[j];
    }
    if (rowMin > max) return false;
    for (let j = 0; j <= needle.length; j++) prev[j] = cur[j];
  }
  return prev[needle.length] <= max;
}

interface CellHit {
  score: number;
  marks: Mark[];
}

function matchCell(cell: NormCell, tok: Token, opts: SearchOptions): CellHit | null {
  const source = opts.caseSensitive ? cell.raw ?? '' : cell.norm;
  const needle = opts.caseSensitive ? tok.text : tok.norm;
  if (!needle) return null;

  if (tok.re) {
    const m = tok.re.exec(source);
    if (!m) return null;
    return { score: 100, marks: [{ start: m.index, end: m.index + (m[0].length || 1) }] };
  }

  if (opts.wholeCell) {
    if (source !== needle) return null;
    return { score: 120, marks: [{ start: 0, end: source.length }] };
  }

  const idx = source.indexOf(needle);
  if (idx !== -1) {
    let score = 100;
    const boundary = idx === 0 || /[\s/\-.:|(,;]/.test(source[idx - 1] ?? ' ');
    if (boundary) score += 5;
    if (source === needle) score += 20; // whole equality
    return { score, marks: [{ start: idx, end: idx + needle.length }] };
  }

  // fuzzy ladder (only for length >= 3 needles)
  if (needle.length >= 3) {
    const sub = subsequenceRanges(source, needle);
    if (sub) {
      const spread = sub[sub.length - 1].end - sub[0].start;
      const gapPenalty = Math.min(30, Math.max(0, spread - needle.length) * 2);
      return { score: Math.max(10, 60 - gapPenalty), marks: sub };
    }
  }
  if (needle.length >= 5) {
    if (source.length >= needle.length && source.length <= 80 && withinDistance(source, needle, 2)) {
      return { score: 40, marks: [] };
    }
    // word-level fuzzy: catches typos like "umesg" ≈ "umesh"
    for (const w of source.split(' ')) {
      if (w.length >= 4 && withinDistance(w, needle, 2)) {
        return { score: 45, marks: [] };
      }
    }
  }
  return null;
}

/** Run the query over the index; returns hits sorted by score desc. */
export function runSearch(
  index: SheetIndex,
  parsed: ParsedQuery,
  opts: SearchOptions
): { hits: Hit[]; invalidRegex: boolean } {
  if (parsed.empty) return { hits: [], invalidRegex: parsed.invalidRegex };
  const hits: Hit[] = [];
  for (const row of index.rows) {
    let total = 0;
    let allMatched = true;
    const marks = new Map<number, Mark[]>();
    for (const tok of parsed.tokens) {
      let best: CellHit | null = null;
      let bestCol = -1;
      if (tok.col !== null) {
        const cell = row.cells[tok.col];
        if (cell) {
          const h = matchCell(cell, tok, opts);
          if (h) {
            best = h;
            bestCol = tok.col;
          }
        }
      } else {
        for (let c = 0; c < row.cells.length; c++) {
          const h = matchCell(row.cells[c], tok, opts);
          if (h && (!best || h.score > best.score)) {
            best = h;
            bestCol = c;
          }
        }
      }
      if (!best) {
        allMatched = false;
        break;
      }
      total += best.score;
      if (bestCol >= 0 && best.marks.length) {
        const prev = marks.get(bestCol) || [];
        marks.set(bestCol, [...prev, ...best.marks]);
      }
    }
    if (allMatched) hits.push({ row: row.i, score: total, marks });
  }
  hits.sort((a, b) => b.score - a.score || a.row - b.row);
  return { hits, invalidRegex: parsed.invalidRegex };
}

export interface Suggestion {
  value: string;
  col: string;
}

/** Distinct-value suggestions for the last token of the query. */
export function buildSuggestions(index: SheetIndex, columns: { name: string }[], parsed: ParsedQuery, limit = 8): Suggestion[] {
  if (parsed.empty) return [];
  const last = parsed.tokens[parsed.tokens.length - 1];
  const needle = last.norm;
  if (needle.length < 1) return [];
  const seen = new Set<string>();
  const out: Suggestion[] = [];
  for (const row of index.rows) {
    const maxCol = last.col !== null ? last.col + 1 : row.cells.length;
    const startCol = last.col !== null ? last.col : 0;
    for (let c = startCol; c < maxCol && c < row.cells.length; c++) {
      const raw = row.cells[c].raw;
      if (!raw) continue;
      if (row.cells[c].norm.includes(needle) && !seen.has(raw)) {
        seen.add(raw);
        out.push({ value: raw, col: columns[c]?.name ?? '' });
        if (out.length >= limit * 6) break;
      }
    }
    if (out.length >= limit * 6) break;
  }
  // prefer shorter, more "complete" values
  out.sort((a, b) => a.value.length - b.value.length);
  return out.slice(0, limit);
}
