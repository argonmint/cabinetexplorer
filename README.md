# Cabinet Explorer — SLMEC Edition

A modern, **safe-by-default desktop explorer for Excel workbooks**, designed and developed by **Abhishek Shah**.
Built for the SLMEC cabinet indexing workflow — and for any workbook where data integrity matters more than convenience.

```
Open any workbook → every sheet in the side panel → instant fault-tolerant search →
row detail view → permission-gated edits → timestamped backup → atomic save →
read-back verification → audit trail
```

---

## Highlights

| Area | What you get |
| --- | --- |
| **Explorer UI** | VS Code / MongoDB Compass-style welcome screen with recent-workbook history (pinnable), drag-and-drop open, dark + light themes |
| **Sheets** | Every sheet of the workbook listed in the side panel with row counts; switch with one click |
| **Smart structure detection** | Header row auto-detected (handles merged title rows like "Note: Indexing in Cabinet…"), ragged rows, trailing empty columns trimmed, empty cells rendered as subtle dashes |
| **Instant search** | Substring / word-start / subsequence / word-fuzzy scoring, live `<mark>` highlighting, suggestion dropdown, `column:value` scoping (`name:umesh`, `cabin:14`), quoted phrases, case / whole-cell / regex toggles |
| **Devanagari-native** | **Typing `2065` finds `२०६५/०४/१७`** (digit folding), Noto Sans Devanagari bundled, full नेपाली UI translation, English ↔ नेपाली one-click switch |
| **Row detail view** | Click any row → drawer with every field, cell address (`E57`), copy and edit buttons, prev/next navigation, copy-row-as-JSON |
| **Excel-level editing** | Cell edit · add/delete/restore rows · add/rename/delete/restore columns · find & replace-all with preview · column show/hide · multi-key sort · CSV export (UTF-8 BOM) |
| **Permission gate** | **Every** write opens a confirmation dialog: sheet, cell, column, old → new diff, target file path — nothing is ever written silently |
| **Safety pipeline** | Lock check (file open in Excel?) → external-change check → **timestamped backup** → atomic temp-write + fsync + rename → **read-back verification** → automatic restore from backup on failure → audit log |
| **Change log** | Session log with one-click revert of the latest change (full inverse ops for rows/columns too), plus a persistent on-disk audit trail per workbook |
| **Hardened shell** | `contextIsolation` + `sandbox` + CSP, no Node in renderer, no network access, formula-injection (`=…`) rejected, merged-cell edits rejected, 250 MB / 1.2M cell limits |

---

## Quick start

Prerequisites: **Node.js ≥ 18** and npm. Windows, macOS and Linux are supported.

```bash
# 1. install dependencies (downloads Electron the first time)
npm install

# 2. run the app in development mode (Vite HMR + Electron)
npm run dev

# 3. or build the renderer and run the packaged renderer
npm run build
npm start
```

> If `npm install` stalls or your network blocks the Electron binary, you can set
> `ELECTRON_SKIP_BINARY_DOWNLOAD=1` for typecheck/build work — but you need the
> binary to actually run the app (`npm run dev` / `npm start`).

### Build a Windows installer (optional)

```bash
npm run dist        # produces release/CabinetExplorer-Setup-1.0.0.exe
```

The NSIS installer is pre-configured; `build/icon.ico` is the app icon. Add code signing later if you need SmartScreen-free distribution.

---

## The safety model (why your register is never corrupted)

Every committed change — one cell, one row, or a 500-cell replace-all — goes through the same pipeline in the main process:

1. **Permission dialog** — the renderer must confirm; the dialog shows exactly what will change and where.
2. **Lock check** — if the file is open in Excel (`EBUSY`), you get a friendly error and *nothing* is written.
3. **External-change check** — if the file changed outside the app since it was opened, you choose: *Reload* or *Save anyway* (the outside version is backed up first).
4. **Timestamped backup** — a full copy goes to `<file dir>/_backups/<workbook>/<name>_<date>_<time>.xlsx` (retention configurable, default 20).
5. **Atomic write** — the workbook is written to a temp file, fsynced, then renamed over the original. No half-written files.
6. **Read-back verification** — the file is re-opened from disk and every changed cell is compared. On any mismatch the file is **automatically restored from the backup**.
7. **Audit trail** — an append-only JSONL log (per workbook) records what changed, when, with which backup.

Bonus guards: values starting with `=` are rejected (no accidental formulas / CSV-injection), merged-cell slaves are protected (edit the top-left cell), number cells keep number type, dates keep their Excel format, and `\*` placeholder-free empty cells stay empty.

---

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| `Ctrl+O` | Open workbook |
| `Ctrl+K` | Focus search |
| `Ctrl+F` | Find & replace |
| `Ctrl+E` | Export active sheet as CSV |
| `Ctrl+R` | Reload from disk |
| `Ctrl+Shift+H` | Change log |
| `Ctrl+,` | Settings |
| `F1` | About |
| `↑ / ↓` | Move row selection |
| `Enter` | Open row details |
| `Esc` | Close menu / drawer / dialog |

---

## Project structure

```
cabinet-explorer/
├── package.json              # scripts + electron-builder config
├── dev.js                    # dev orchestrator: Vite dev server → Electron
├── vite.config.ts            # renderer build
├── tsconfig.json
├── build/
│   ├── icon.png              # app icon (dev / Linux)
│   └── icon.ico              # app icon (Windows installer)
└── src/
    ├── main/                 # Electron main process (plain CommonJS, no build step)
    │   ├── main.js           # window, hardened menu, IPC surface
    │   ├── preload.js        # contextBridge API (the ONLY bridge)
    │   └── services/
    │       ├── workbook.js   # ★ ExcelJS engine: open / snapshot / mutations /
    │       │                 #   backup → atomic save → verify → audit
    │       ├── backup.js     # timestamped backups + retention pruning
    │       ├── audit.js      # JSONL audit trail per workbook
    │       ├── store.js      # settings + recent-workbook history (atomic JSON)
    │       ├── paths.js      # userData locations
    │       └── validate.js   # IPC error types + argument validation
    └── renderer/             # React + TypeScript UI
        ├── index.html        # CSP
        ├── public/icon.png
        └── src/
            ├── main.tsx      # fonts: Inter Variable + Noto Sans Devanagari
            ├── App.tsx       # layout, shortcuts, menu + external-change events
            ├── types.ts      # typed window.cabinet contract
            ├── i18n/         # en.ts · ne.ts · reactive t() hook
            ├── store/        # zustand store: permissions, writes, revert, toasts
            ├── lib/
            │   ├── search.ts # ★ instant search engine (folding, scoping, fuzzy)
            │   └── utils.ts
            ├── styles/global.css  # design system (dark/light tokens)
            └── components/
                ├── HeaderBar.tsx     # brand, live clock, EN/ने, theme, gear, ?
                ├── Welcome.tsx       # recents + drag-drop
                ├── Sidebar.tsx       # workbook card + sheets + actions
                ├── SearchBar.tsx     # instant search + suggestions + toggles
                ├── DataGrid.tsx      # virtualized grid, fills, highlights, sort
                ├── RowDrawer.tsx     # row detail view + per-field edit
                ├── DialogShell.tsx   # modal shell + permission gate + input dialog
                ├── EditValueDialog.tsx
                ├── FindReplaceDialog.tsx
                ├── AuditDialog.tsx   # session + on-disk change log, revert
                ├── SettingsDialog.tsx
                ├── AboutDialog.tsx   # "Developed by Abhishek Shah" + shortcuts
                ├── ColumnMenu.tsx    # header context menu + columns panel
                ├── StatusBar.tsx     # save state, external-change actions
                ├── Toasts.tsx
                └── icons.tsx         # hand-rolled SVG icon set (zero deps)
```

### Where does app data live?

- Settings → `%APPDATA%/cabinet-explorer/settings.json`
- Recent workbooks → `%APPDATA%/cabinet-explorer/history.json`
- Audit logs → `%APPDATA%/cabinet-explorer/audit/audit-<hash>.jsonl`
- Backups → `_backups/` next to each workbook (or a custom folder from Settings)

---

## How the search stays instant

The index is built once per sheet snapshot: every cell normalised (NFKC + Devanagari→ASCII digits + zero-width strip). Each keystroke is a single linear scan with early token exit — 214 rows × 16 columns resolves in well under a millisecond, and 100k-row sheets stay smooth because the grid is virtualized (only visible rows render).

Scoring ladder per token: whole-cell equality (120) > substring at word boundary (105) > substring (100) > subsequence (≤60) > word-level edit-distance ≤ 2 (45) > whole-cell edit-distance ≤ 2 (40). Rows must match **all** tokens; results are ranked by score.

---

## Tested against your real data

The engine was validated end-to-end on a copy of `SLMEC Files in Cabinet Indexing.xlsx` (33/33 checks):

- 3 sheets detected · header rows auto-found at row 2 · 16 / 8 columns (stray J–L trimmed) · 214 / 84 rows
- Green/yellow/blue status fills surfaced as row accents + cell tints (matching the Documentation legend)
- Date cells keep Excel display formats (`07-22-69` etc.)
- Cell edit → backup → atomic save → read-back verify → audit entry, all green
- Stale-value conflicts rejected · `=SUM(...)` rejected · number typing preserved (`1234.5` stays numeric)
- Row add/delete/restore with captured values · column add/rename/delete/restore
- Replace-all: 32 `Cabin-01` cells previewed, committed, verified on disk, and reverted
- CSV export with BOM (opens correctly in Excel with नेपाली text)

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| *"File is locked"* | The workbook is open in Excel — close it there, then retry. Your change stays in the app. |
| *"File changed outside the app"* | Reload (recommended) to see the external edit, or Save anyway to keep your change (external version is backed up first). |
| Fonts look wrong | The app bundles Inter + Noto Sans Devanagari; if you run from source, make sure `npm install` completed. |
| Installer flagged by SmartScreen | Expected for unsigned builds — "More info → Run anyway", or add code signing in `package.json → build.win`. |

---

© Abhishek Shah — Cabinet Explorer, SLMEC Edition. Made for careful record keeping.
