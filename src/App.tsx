import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FileUp, ScanText, X } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { looksScanned } from './pdf/ocr';
import { emptyViewerState, type Layout, type Restore, type ViewerApi, type ViewerState } from './pdf/useViewer';
import { clearRecent, docKey, forgetFile, lastPosition, onRecentChange, openRecent, recentFiles, rememberFile, type RecentFile } from './lib/library';
import { PropertiesDialog } from './components/Properties';
import { printDocument } from './pdf/print';
import { platform, type OpenedFile } from './platform';
import { Toolbar } from './components/Toolbar';
import { PrintPreview } from './components/PrintPreview';
import { UpdateBanner, useUpdates } from './components/UpdateBanner';
import { Sidebar } from './components/Sidebar';
import { DocumentView, type TabReport } from './components/DocumentView';
import { TabBar } from './components/TabBar';
import { AnnotateBar } from './components/AnnotateBar';
import { Organizer } from './components/Organizer';
import { Editor } from './components/Editor';
import { ImagesToPdfDialog, ToolsDialog, type ToolId } from './components/Convert';
import { EmptyState, PasswordDialog, SearchBar, ShortcutsDialog, Toast } from './components/Panels';

type Theme = 'light' | 'dark';

interface Tab {
  id: string;
  file: OpenedFile;
  restore?: Restore;
  /** Pages were rearranged or merged and the result is not saved yet. */
  edited?: boolean;
}

interface OrganizerJob {
  kind: 'edit' | 'merge';
  files: (OpenedFile & { password?: string })[];
  tabId?: string;
}

const LAYOUTS: Layout[] = ['continuous', 'single', 'two', 'book'];
function initialLayout(): Layout {
  const saved = localStorage.getItem('otp.layout') as Layout;
  return LAYOUTS.includes(saved) ? saved : 'continuous';
}

function initialTheme(): Theme {
  const saved = localStorage.getItem('otp.theme');
  if (saved === 'light' || saved === 'dark') return saved;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

// Stand-in API for when no document is open: every call does nothing.
const noApi = new Proxy({}, { get: () => () => undefined }) as ViewerApi;

let nextId = 1;

export default function App() {
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [states, setStates] = useState<Record<string, ViewerState>>({});
  const handles = useRef<Record<string, { api: ViewerApi; container: HTMLDivElement | null }>>({});
  const statesRef = useRef(states);
  statesRef.current = states;
  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;

  const state = (activeId && states[activeId]) || emptyViewerState;
  const api = (activeId && handles.current[activeId]?.api) || noApi;

  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [night, setNight] = useState(() => localStorage.getItem('otp.night') === '1');
  const [sidebar, setSidebar] = useState(() => window.innerWidth > 900 && localStorage.getItem('otp.sidebar') !== '0');
  const [search, setSearch] = useState(false);
  const [shortcuts, setShortcuts] = useState(false);
  const [drag, setDrag] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const has = !!state.doc;
  const updates = useUpdates();
  const [layout, setLayout] = useState<Layout>(initialLayout);
  const [recent, setRecent] = useState<RecentFile[]>(recentFiles);
  const [properties, setProperties] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const [annotating, setAnnotating] = useState(false);
  const [organizer, setOrganizer] = useState<OrganizerJob | null>(null);
  const [tools, setTools] = useState<ToolId | null>(null);
  const [pictures, setPictures] = useState<OpenedFile[] | null>(null);
  const [editing, setEditing] = useState<(OpenedFile & { password?: string }) | null>(null);
  const activeFile = tabs.find((t) => t.id === activeId)?.file;

  useEffect(() => {
    const off = onRecentChange(() => setRecent(recentFiles()));
    return () => void off();
  }, []);
  useEffect(() => localStorage.setItem('otp.layout', layout), [layout]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('otp.theme', theme);
    // Colours the phone's status bar and the installed app's title bar.
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#16191f' : '#ffffff');
  }, [theme]);
  useEffect(() => localStorage.setItem('otp.night', night ? '1' : '0'), [night]);
  useEffect(() => localStorage.setItem('otp.sidebar', sidebar ? '1' : '0'), [sidebar]);
  useEffect(() => {
    document.title = state.fileName ? `${state.fileName} · OpenToolPDF` : 'OpenToolPDF';
  }, [state.fileName]);

  /** Opens a file in a new tab, or switches to it if it is already open. */
  const openFile = useCallback((file: OpenedFile) => {
    const id = `t${nextId++}`;
    setTabs((list) => {
      const same = list.find((t) => t.file.name === file.name && t.file.data.byteLength === file.data.byteLength);
      if (same) {
        setActiveId(same.id);
        return list;
      }
      setActiveId(id);
      return [...list, { id, file, restore: lastPosition(docKey(file)) }];
    });
    rememberFile(file);
  }, []);

  const openFromRecent = useCallback(
    async (r: RecentFile) => {
      try {
        openFile(await openRecent(r));
      } catch (e) {
        setNotice((e as Error).message || `Could not open "${r.name}".`);
        forgetFile(r.key);
      }
    },
    [openFile],
  );

  const closeTab = useCallback((id: string, force = false) => {
    const unsaved = statesRef.current[id]?.modified || tabsRef.current.find((t) => t.id === id)?.edited;
    if (!force && unsaved && !confirm('This document has unsaved annotations. Close it anyway?')) return;
    setTabs((list) => {
      const i = list.findIndex((t) => t.id === id);
      if (i < 0) return list;
      const rest = list.filter((t) => t.id !== id);
      setActiveId((cur) => (cur === id ? (rest[Math.min(i, rest.length - 1)]?.id ?? null) : cur));
      return rest;
    });
    setStates(({ [id]: _gone, ...rest }) => rest);
    delete handles.current[id];
  }, []);

  const onReport = useCallback((id: string, r: TabReport) => {
    handles.current[id] = { api: r.api, container: r.container };
    setStates((s) => (s[id] === r.state ? s : { ...s, [id]: r.state }));
  }, []);

  const onFail = useCallback(
    (id: string, error: string | null) => {
      const file = tabsRef.current.find((t) => t.id === id)?.file;
      closeTab(id, true);
      if (error) {
        setNotice(error);
        if (file) forgetFile(docKey(file));
      }
    },
    [closeTab],
  );

  // Presentation mode: full screen, one page at a time, fitted to the screen.
  const savedScale = useRef('auto');
  const present = useCallback(() => {
    if (!state.doc) return;
    savedScale.current = state.scaleValue;
    setSearch(false);
    if (annotating) api.setTool(0);
    setAnnotating(false);
    setPresenting(true);
    document.documentElement.requestFullscreen?.().catch(() => {});
  }, [state.doc, state.scaleValue, annotating, api]);
  const stopPresenting = useCallback(() => {
    setPresenting(false);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }, []);
  useEffect(() => {
    const t = setTimeout(() => api.setScale(presenting ? 'page-fit' : savedScale.current), 60);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presenting]);
  useEffect(() => {
    if (!presenting) return;
    const onFs = () => !document.fullscreenElement && setPresenting(false);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, [presenting]);
  useEffect(() => {
    if (presenting && !has) setPresenting(false);
    if (annotating && !has) setAnnotating(false);
  }, [presenting, annotating, has]);

  const switchTab = useCallback(
    (id: string) => {
      if (id === activeId) return;
      if (search) api.closeFind();
      setSearch(false);
      if (annotating) api.setTool(0);
      setAnnotating(false);
      setActiveId(id);
    },
    [activeId, search, annotating, api],
  );

  const toggleAnnotate = useCallback(() => {
    setAnnotating((on) => {
      if (on) api.setTool(0);
      else setSearch(false);
      return !on;
    });
  }, [api]);

  // Warn before closing the window with unsaved annotations.
  const anyModified = Object.values(states).some((s) => s.modified) || tabs.some((t) => t.edited);
  useEffect(() => {
    if (!anyModified) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [anyModified]);

  const cycleTab = useCallback(
    (dir: 1 | -1) => {
      if (tabs.length < 2) return;
      const i = tabs.findIndex((t) => t.id === activeId);
      switchTab(tabs[(i + dir + tabs.length) % tabs.length].id);
    },
    [tabs, activeId, switchTab],
  );

  const openPicker = useCallback(async () => {
    (await platform.pickFiles()).forEach(openFile);
  }, [openFile]);

  const openSample = useCallback(async () => {
    const res = await fetch(new URL('./sample.pdf', document.baseURI));
    openFile({ name: 'Welcome to OpenToolPDF.pdf', data: new Uint8Array(await res.arrayBuffer()) });
  }, [openFile]);

  const save = useCallback(async () => {
    try {
      const b = await api.fileBytes();
      if (b && (await platform.saveFile(state.fileName || 'document.pdf', b))) {
        api.markSaved();
        setTabs((list) => list.map((t) => (t.id === activeId ? { ...t, edited: false } : t)));
      }
    } catch (e) {
      setNotice(`Could not save: ${(e as Error).message}`);
    }
  }, [api, state.fileName, activeId]);

  // Page organiser: rearrange the open document, or merge several files.
  const organize = useCallback(async () => {
    if (!state.doc || !activeId) return;
    try {
      const data = await api.fileBytes();
      if (!data) return;
      if (annotating) api.setTool(0);
      setAnnotating(false);
      setSearch(false);
      setOrganizer({ kind: 'edit', files: [{ name: state.fileName, data, password: api.password() }], tabId: activeId });
    } catch (e) {
      setNotice(`Could not prepare the pages: ${(e as Error).message}`);
    }
  }, [state.doc, state.fileName, activeId, api, annotating]);

  const merge = useCallback(async () => {
    const picked = await platform.pickFiles();
    if (picked.length) setOrganizer({ kind: 'merge', files: picked });
  }, []);

  // Convert & optimise: the result replaces the open document until saved.
  const openTools = useCallback(
    (tool: ToolId = 'compress') => {
      if (!state.doc) return;
      if (annotating) api.setTool(0);
      setAnnotating(false);
      setSearch(false);
      setTools(tool);
    },
    [state.doc, annotating, api],
  );
  const toolsBytes = useCallback(() => api.fileBytes(), [api]);
  const applyTool = useCallback(
    (bytes: Uint8Array, message: string) => {
      const id = activeId;
      setTools(null);
      if (!id) return;
      setTabs((list) => list.map((t) => (t.id === id ? { ...t, file: { name: t.file.name, data: bytes }, edited: true, restore: { page: state.page, scale: state.scaleValue } } : t)));
      setNotice(message);
    },
    [activeId, state.page, state.scaleValue],
  );
  // Edit text and pictures: works on a copy, which replaces the open document until saved.
  const editContent = useCallback(async () => {
    if (!state.doc) return;
    try {
      const data = await api.fileBytes();
      if (!data) return;
      if (annotating) api.setTool(0);
      setAnnotating(false);
      setSearch(false);
      setEditing({ name: state.fileName, data, password: api.password() });
    } catch (e) {
      setNotice(`Could not prepare the document: ${(e as Error).message}`);
    }
  }, [state.doc, state.fileName, api, annotating]);
  const applyEdit = useCallback(
    (bytes: Uint8Array, message: string) => {
      setEditing(null);
      applyTool(bytes, message);
    },
    [applyTool],
  );

  // Suggest text recognition when a document looks like a scan.
  const [scanDoc, setScanDoc] = useState<PDFDocumentProxy | null>(null);
  const dismissedScans = useRef(new WeakSet<PDFDocumentProxy>());
  useEffect(() => {
    const doc = state.doc;
    setScanDoc(null);
    if (!doc || dismissedScans.current.has(doc)) return;
    let live = true;
    looksScanned(doc).then((yes) => live && yes && setScanDoc(doc), () => {});
    return () => {
      live = false;
    };
  }, [state.doc]);
  const dismissScan = useCallback(() => {
    if (scanDoc) dismissedScans.current.add(scanDoc);
    setScanDoc(null);
  }, [scanDoc]);

  const picturesToPdf = useCallback(async () => {
    const picked = await platform.pickImages();
    if (picked.length) setPictures(picked);
  }, []);
  const createFromPictures = useCallback((bytes: Uint8Array, name: string) => {
    setPictures(null);
    const id = `t${nextId++}`;
    setTabs((list) => [...list, { id, file: { name, data: bytes }, edited: true }]);
    setActiveId(id);
  }, []);

  const applyOrganizer = useCallback(
    (bytes: Uint8Array) => {
      const job = organizer;
      setOrganizer(null);
      if (!job) return;
      if (job.kind === 'edit' && job.tabId) {
        const name = job.files[0].name;
        setTabs((list) => list.map((t) => (t.id === job.tabId ? { ...t, file: { name, data: bytes }, edited: true, restore: undefined } : t)));
        return;
      }
      const id = `t${nextId++}`;
      setTabs((list) => [...list, { id, file: { name: 'Merged.pdf', data: bytes }, edited: true }]);
      setActiveId(id);
    },
    [organizer],
  );

  // Desktop: the OS print dialog can't preview Electron windows, so show our
  // own preview first. Browsers already have a print preview of their own.
  const [printing, setPrinting] = useState(false);
  const print = useCallback(async () => {
    if (!state.doc) return;
    if (platform.kind !== 'web') return setPrinting(true);
    setNotice('Preparing pages for printing…');
    try {
      await printDocument(state.doc, state.rotation);
    } finally {
      setNotice(null);
    }
  }, [state.doc, state.rotation]);

  const closeDoc = useCallback(() => {
    setSearch(false);
    if (activeId) closeTab(activeId);
  }, [activeId, closeTab]);

  // Files handed over by the OS ("Open with", double click, share sheet).
  useEffect(() => platform.onExternalFile(openFile), [openFile]);

  // Drag and drop anywhere. Several PDFs open in several tabs.
  useEffect(() => {
    let depth = 0;
    const isFile = (e: DragEvent) => e.dataTransfer?.types.includes('Files');
    const enter = (e: DragEvent) => {
      if (!isFile(e)) return;
      e.preventDefault();
      depth++;
      setDrag(true);
    };
    const over = (e: DragEvent) => isFile(e) && e.preventDefault();
    const leave = () => {
      depth = Math.max(0, depth - 1);
      if (!depth) setDrag(false);
    };
    const drop = async (e: DragEvent) => {
      e.preventDefault();
      depth = 0;
      setDrag(false);
      const all = [...(e.dataTransfer?.files ?? [])];
      const pdfs = all.filter((x) => x.type === 'application/pdf' || /\.pdf$/i.test(x.name));
      for (const f of pdfs) openFile({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) });
      if (!pdfs.length && all.length) setNotice('That does not look like a PDF file.');
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, [openFile]);

  // Keyboard shortcuts.
  useEffect(() => {
    const desktop = platform.kind === 'desktop';
    const onKey = (e: KeyboardEvent) => {
      if (organizer || tools || pictures || editing) return; // these windows handle their own keys
      const mod = e.ctrlKey || e.metaKey;
      const typing = (e.target as Element | null)?.closest?.('input, textarea, [contenteditable]');
      const k = e.key.toLowerCase();
      if (presenting) {
        if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) return e.preventDefault(), api.next();
        if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) return e.preventDefault(), api.prev();
        if (e.key === 'Home') return e.preventDefault(), api.goTo(1);
        if (e.key === 'End') return e.preventDefault(), api.goTo(state.pages);
        if (e.key === 'Escape' || e.key === 'F5') return e.preventDefault(), stopPresenting();
        return;
      }
      if (e.key === 'F5' && has) return e.preventDefault(), present();
      if (mod && k === 'o') return e.preventDefault(), openPicker();
      if (e.key === 'F11') return e.preventDefault(), platform.toggleFullscreen();
      // Browsers keep Ctrl+Tab and Ctrl+W for their own tabs.
      if (desktop && mod && e.key === 'Tab') return e.preventDefault(), cycleTab(e.shiftKey ? -1 : 1);
      if (desktop && mod && k === 'w') return e.preventDefault(), closeDoc();
      if (!has) return;
      if (mod && k === 'f') return e.preventDefault(), setAnnotating(false), api.setTool(0), setSearch(true);
      if (mod && k === 's') return e.preventDefault(), save();
      if (mod && k === 'p') return e.preventDefault(), print();
      if (mod && k === 'b') return e.preventDefault(), setSidebar((s) => !s);
      if (mod && (k === '=' || k === '+')) return e.preventDefault(), api.zoomIn();
      if (mod && k === '-') return e.preventDefault(), api.zoomOut();
      if (mod && k === '0') return e.preventDefault(), api.setScale('page-width');
      if (typing || mod || e.altKey) return;
      if (e.key === '?') return setShortcuts(true);
      if (k === 'e') return toggleAnnotate();
      if (e.key === 'Escape' && annotating) return toggleAnnotate();
      // While annotating, keys belong to the editor (arrows move, Delete removes).
      if (annotating && state.hasSelection) return;
      if (k === 'r') return api.rotate(e.shiftKey ? -90 : 90);
      if (e.key === 'Home') return e.preventDefault(), api.goTo(1);
      if (e.key === 'End') return e.preventDefault(), api.goTo(state.pages);
      // Arrow keys page only when the page fits horizontally.
      const c = activeId ? handles.current[activeId]?.container : null;
      const noHScroll = c ? c.scrollWidth <= c.clientWidth : true;
      if (noHScroll && e.key === 'ArrowRight') return e.preventDefault(), api.next();
      if (noHScroll && e.key === 'ArrowLeft') return e.preventDefault(), api.prev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [has, api, openPicker, save, print, state.pages, state.hasSelection, activeId, cycleTab, closeDoc, presenting, present, stopPresenting, annotating, toggleAnnotate, organizer, tools, pictures, editing]);

  // '?' should also work on the welcome screen.
  useEffect(() => {
    if (has) return;
    const k = (e: KeyboardEvent) => e.key === '?' && setShortcuts(true);
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [has]);

  const tabInfo = useMemo(
    () => tabs.map((t) => ({ id: t.id, name: t.file.name, loading: !states[t.id]?.doc, modified: !!states[t.id]?.modified || !!t.edited })),
    [tabs, states],
  );

  return (
    <div className={`app ${has ? 'has-doc' : ''} ${tabs.length ? 'has-tabs' : ''} ${night ? 'night' : ''} ${presenting ? 'presenting' : ''}`}>
      <Toolbar
        state={state}
        api={api}
        sidebarOpen={sidebar}
        onToggleSidebar={() => setSidebar((s) => !s)}
        onSearch={() => setSearch((s) => !s)}
        searchOpen={search}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        nightPages={night}
        onToggleNight={() => setNight((n) => !n)}
        onOpen={openPicker}
        onSave={save}
        onPrint={print}
        onFullscreen={() => platform.toggleFullscreen()}
        onShortcuts={() => setShortcuts(true)}
        onClose={closeDoc}
        onCheckUpdates={updates.supported ? updates.check : undefined}
        layout={layout}
        onLayout={setLayout}
        onProperties={() => setProperties(true)}
        onPresent={present}
        recent={recent}
        onOpenRecent={openFromRecent}
        annotating={annotating}
        onAnnotate={toggleAnnotate}
        onOrganize={organize}
        onMerge={merge}
        onTools={openTools}
        onEdit={editContent}
        onPictures={picturesToPdf}
      />
      {tabs.length > 0 && (
        <TabBar tabs={tabInfo} activeId={activeId} onSelect={switchTab} onClose={closeTab} onOpen={openPicker} />
      )}
      <div className="body">
        {has && <Sidebar key={activeId} doc={state.doc!} page={state.page} rotation={state.rotation} api={api} open={sidebar} />}
        {has && sidebar && <div className="sidebar-scrim" onClick={() => setSidebar(false)} />}
        <main
          className="stage"
          onClick={(e) => presenting && !(e.target as Element).closest('a, button') && api.next()}
        >
          {scanDoc && scanDoc === state.doc && !presenting && !annotating && !search && !tools && (
            <div className="scan-hint" role="status">
              <ScanText size={18} />
              <span>This looks like a scanned document. Make its text searchable?</span>
              <button
                className="btn primary sm"
                onClick={() => {
                  dismissScan();
                  openTools('ocr');
                }}
              >
                Recognise text
              </button>
              <button className="icon-btn sm" onClick={dismissScan} aria-label="Dismiss">
                <X size={15} />
              </button>
            </div>
          )}
          {annotating && has && <AnnotateBar key={activeId} api={api} state={state} onClose={toggleAnnotate} />}
          {search && has && (
            <SearchBar
              key={activeId}
              api={api}
              state={state}
              onClose={() => {
                setSearch(false);
                api.closeFind();
              }}
            />
          )}
          {tabs.map((t) => (
            <DocumentView
              key={t.id}
              id={t.id}
              file={t.file}
              restore={t.restore}
              active={t.id === activeId}
              layout={presenting ? 'single' : layout}
              trackPosition={!presenting}
              onReport={onReport}
              onFail={onFail}
            />
          ))}
          {!tabs.length && (
            <EmptyState
              onOpen={openPicker}
              onSample={openSample}
              recent={recent}
              onOpenRecent={openFromRecent}
              onForget={forgetFile}
              onClearRecent={clearRecent}
              onMerge={merge}
              onPictures={picturesToPdf}
            />
          )}
          {has && (
            <div className="page-pill" aria-live="polite">
              Page {state.page} of {state.pages}
            </div>
          )}
        </main>
      </div>
      {drag && (
        <div className="drop-overlay">
          <div className="drop-box">
            <FileUp size={40} strokeWidth={1.5} />
            <b>Drop to open</b>
            <span>Release one or more PDFs anywhere</span>
          </div>
        </div>
      )}
      {state.password && <PasswordDialog key={`${activeId}-${state.password.incorrect}`} req={state.password} />}
      {printing && state.doc && (
        <PrintPreview doc={state.doc} fileName={state.fileName} page={state.page} rotation={state.rotation} onClose={() => setPrinting(false)} />
      )}
      {organizer && (
        <Organizer
          files={organizer.files}
          title={organizer.kind === 'merge' ? 'Merge PDFs' : `Organise pages · ${organizer.files[0].name}`}
          applyLabel={organizer.kind === 'merge' ? 'Merge' : 'Apply changes'}
          onApply={applyOrganizer}
          onClose={() => setOrganizer(null)}
        />
      )}
      {tools && state.doc && (
        <ToolsDialog
          key={activeId}
          doc={state.doc}
          fileName={state.fileName}
          page={state.page}
          getBytes={toolsBytes}
          password={api.password()}
          initial={tools}
          onApply={applyTool}
          onClose={() => setTools(null)}
        />
      )}
      {editing && <Editor key={activeId} file={editing} onApply={applyEdit} onClose={() => setEditing(null)} />}
      {pictures && <ImagesToPdfDialog images={pictures} onCreate={createFromPictures} onClose={() => setPictures(null)} />}
      {shortcuts && <ShortcutsDialog onClose={() => setShortcuts(false)} />}
      {properties && state.doc && (
        <PropertiesDialog doc={state.doc} fileName={state.fileName} fileSize={activeFile?.data.byteLength ?? 0} onClose={() => setProperties(false)} />
      )}
      {presenting && (
        <button className="present-exit" onClick={stopPresenting} aria-label="Exit presentation">
          Esc to exit
        </button>
      )}
      {(state.error || notice) && (
        <Toast
          message={state.error ?? notice!}
          onClose={() => {
            api.dismissError();
            setNotice(null);
          }}
        />
      )}
      <UpdateBanner u={updates} />
      <div id="print-root" />
    </div>
  );
}
