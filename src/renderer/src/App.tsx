import React, { useEffect } from 'react';
import { useStore } from './store/useStore';
import { useT } from './i18n';
import HeaderBar from './components/HeaderBar';
import Welcome from './components/Welcome';
import Sidebar from './components/Sidebar';
import SearchBar, { focusSearch } from './components/SearchBar';
import DataGrid from './components/DataGrid';
import RowDrawer from './components/RowDrawer';
import StatusBar from './components/StatusBar';
import Toasts from './components/Toasts';
import { PermissionDialog, InputDialog } from './components/DialogShell';
import EditValueDialog from './components/EditValueDialog';
import FindReplaceDialog from './components/FindReplaceDialog';
import AboutDialog from './components/AboutDialog';
import SettingsDialog from './components/SettingsDialog';
import AuditDialog from './components/AuditDialog';
import { ColumnMenu, ColumnsPanel } from './components/ColumnMenu';
import { IconPlus, IconTrash, IconColumns, IconSwap, IconDownload, IconRefresh } from './components/icons';

function isTypingTarget(e: KeyboardEvent): boolean {
  const el = e.target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

const App: React.FC = () => {
  const t = useT();
  const boot = useStore((s) => s.boot);
  const theme = useStore((s) => s.settings.theme);
  const lang = useStore((s) => s.settings.language);
  const workbook = useStore((s) => s.workbook);
  const opening = useStore((s) => s.opening);
  const activeSheet = useStore((s) => s.activeSheet);
  const selectedRow = useStore((s) => s.selectedRow);
  const permission = useStore((s) => s.permission);
  const inputDialog = useStore((s) => s.inputDialog);
  const editDialog = useStore((s) => s.editDialog);

  /* boot + theme + language */
  useEffect(() => {
    void boot();
    void useStore.getState().loadVersions();
  }, [boot]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang === 'ne' ? 'ne' : 'en';
  }, [lang]);

  /* menu events + external change events */
  useEffect(() => {
    const offMenu = window.cabinet.onMenu(({ action }) => {
      const st = useStore.getState();
      switch (action) {
        case 'open':
          void st.openWorkbookDialog();
          break;
        case 'reload':
          void st.reload();
          break;
        case 'export':
          if (st.workbook) void st.exportCsv(st.activeSheet);
          break;
        case 'settings':
          st.setSettingsOpen(true);
          break;
        case 'find-replace':
          if (st.workbook) st.setFindReplace(true);
          break;
        case 'audit':
          if (st.workbook) st.setAuditOpen(true);
          break;
        case 'about':
          st.setAbout(true);
          break;
      }
    });
    const offExt = window.cabinet.onExternalChange(() => {
      useStore.setState({ externalChange: true });
    });
    return () => {
      offMenu();
      offExt();
    };
  }, []);

  /* global keyboard shortcuts */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const st = useStore.getState();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        void st.openWorkbookDialog();
      } else if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        focusSearch();
      } else if (mod && e.key.toLowerCase() === 'f') {
        if (st.workbook) {
          e.preventDefault();
          st.setFindReplace(true);
        }
      } else if (mod && e.key.toLowerCase() === 'e') {
        if (st.workbook) {
          e.preventDefault();
          void st.exportCsv(st.activeSheet);
        }
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 'h') {
        if (st.workbook) {
          e.preventDefault();
          st.setAuditOpen(true);
        }
      } else if (mod && e.key === ',') {
        e.preventDefault();
        st.setSettingsOpen(true);
      } else if (e.key === 'F1') {
        e.preventDefault();
        st.setAbout(true);
      } else if (e.key === 'Escape') {
        if (st.columnMenu) {
          st.setColumnMenu(null);
        } else if (st.columnsPanelOpen) {
          st.setColumnsPanel(false);
        } else if (st.drawerOpen && !st.permission && !st.editDialog) {
          st.setDrawerOpen(false);
        }
      } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && st.workbook && !isTypingTarget(e) && !st.permission && !st.inputDialog && !st.editDialog && !st.findReplaceOpen) {
        e.preventDefault();
        const sheet = st.workbook.sheets[st.activeSheet];
        if (!sheet || sheet.rowCount === 0) return;
        const cur = st.selectedRow ?? -1;
        const next = e.key === 'ArrowDown' ? Math.min(sheet.rowCount - 1, cur + 1) : Math.max(0, cur <= 0 ? 0 : cur - 1);
        st.selectRow(next);
      } else if (e.key === 'Enter' && st.workbook && !isTypingTarget(e) && st.selectedRow !== null && !st.permission && !st.editDialog && !st.findReplaceOpen) {
        st.setDrawerOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const sheet = workbook?.sheets[activeSheet];
  const anyBlocking = permission !== null || inputDialog !== null || editDialog !== null;

  return (
    <div className="app-shell">
      <HeaderBar />
      <div className="app-body">
        {workbook ? (
          <>
            <Sidebar />
            <div className="main-col">
              <div className="toolbar">
                <SearchBar />
                <div className="toolbar-actions">
                  <button className="btn btn-sm" onClick={() => void useStore.getState().addRowFlow()} title={t('grid.addRow')} disabled={anyBlocking}>
                    <IconPlus size={13} />
                    {t('grid.addRow')}
                  </button>
                  <button
                    className="btn btn-sm"
                    onClick={() => void useStore.getState().deleteRowFlow()}
                    disabled={selectedRow === null || anyBlocking}
                    title={t('grid.deleteRow')}
                  >
                    <IconTrash size={13} />
                    {t('grid.deleteRow')}
                  </button>
                  <span className="grid-toolbar-divider" />
                  <button className="btn btn-sm" onClick={() => void useStore.getState().addColumnFlow()} title={t('grid.addCol')} disabled={anyBlocking}>
                    <IconPlus size={13} />
                    {t('grid.addCol')}
                  </button>
                  <button className="btn btn-sm" onClick={() => useStore.getState().setColumnsPanel(true)} title={t('grid.columns')}>
                    <IconColumns size={13} />
                    {t('grid.columns')}
                  </button>
                  <span className="grid-toolbar-divider" />
                  <button className="btn btn-sm" onClick={() => useStore.getState().setFindReplace(true)} title={t('grid.findReplace')}>
                    <IconSwap size={13} />
                    {t('grid.findReplace')}
                  </button>
                  <button className="btn btn-sm" onClick={() => void useStore.getState().exportCsv(activeSheet)} title={t('grid.export')}>
                    <IconDownload size={13} />
                    {t('grid.export')}
                  </button>
                  <button className="btn btn-sm btn-ghost" onClick={() => void useStore.getState().reload()} title={t('sidebar.reload')}>
                    <IconRefresh size={13} />
                  </button>
                </div>
              </div>

              <div style={{ flex: 1, position: 'relative', minHeight: 0, display: 'flex' }}>
                {sheet && (sheet.columns.length === 0 ? (
                  <div className="empty-state">{t('grid.noColumns')}</div>
                ) : (
                  <DataGrid />
                ))}
                <RowDrawer />
              </div>
              <StatusBar />
            </div>
          </>
        ) : (
          <Welcome />
        )}
      </div>

      {opening && (
        <div className="loading-overlay">
          <div className="loading-card">
            <div className="spinner" />
            <span>…</span>
          </div>
        </div>
      )}

      <PermissionDialog />
      <InputDialog />
      <EditValueDialog />
      <FindReplaceDialog />
      <AboutDialog />
      <SettingsDialog />
      <AuditDialog />
      <ColumnMenu />
      <ColumnsPanel />
      <Toasts />
    </div>
  );
};

export default App;
