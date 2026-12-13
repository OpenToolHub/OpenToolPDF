import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Ellipsis,
  FolderOpen,
  Keyboard,
  Maximize,
  Minus,
  Moon,
  PanelLeft,
  Plus,
  Printer,
  RotateCw,
  Search,
  Sun,
  X,
  Contrast,
  RefreshCw,
  Info,
  Presentation,
  Clock,
  PenLine,
  LayoutGrid,
  Combine,
  Wand2,
  Images,
  TextCursorInput,
} from 'lucide-react';
import type { Layout, ViewerApi, ViewerState } from '../pdf/useViewer';
import type { RecentFile } from '../lib/library';
import { Logo } from './Logo';

interface Props {
  state: ViewerState;
  api: ViewerApi;
  sidebarOpen: boolean;
  onToggleSidebar(): void;
  onSearch(): void;
  searchOpen: boolean;
  theme: 'light' | 'dark';
  onToggleTheme(): void;
  nightPages: boolean;
  onToggleNight(): void;
  onOpen(): void;
  onSave(): void;
  onPrint(): void;
  onFullscreen(): void;
  onShortcuts(): void;
  onClose(): void;
  onCheckUpdates?(): void;
  layout: Layout;
  onLayout(layout: Layout): void;
  onProperties(): void;
  onPresent(): void;
  recent: RecentFile[];
  onOpenRecent(r: RecentFile): void;
  annotating: boolean;
  onAnnotate(): void;
  onOrganize(): void;
  onMerge(): void;
  onTools(): void;
  onEdit(): void;
  onPictures(): void;
}

const LAYOUT_NAMES: [Layout, string][] = [
  ['continuous', 'Continuous scroll'],
  ['single', 'Single page'],
  ['two', 'Two pages'],
  ['book', 'Book (cover on its own)'],
];

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

export function Toolbar(p: Props) {
  const { state, api } = p;
  const has = !!state.doc;
  const [pageText, setPageText] = useState(String(state.page));
  useEffect(() => setPageText(String(state.page)), [state.page]);

  const commitPage = () => {
    const n = parseInt(pageText, 10);
    if (Number.isFinite(n)) api.goTo(n);
    else setPageText(String(state.page));
  };

  return (
    <header className="toolbar">
      <div className="tb-left">
        {has && (
          <IconBtn label="Toggle sidebar (Ctrl+B)" onClick={p.onToggleSidebar} active={p.sidebarOpen}>
            <PanelLeft size={18} />
          </IconBtn>
        )}
        <div className="brand" title={state.fileName || 'OpenToolPDF'}>
          <Logo size={26} />
          {has ? (
            <span className="file-name">{state.fileName}</span>
          ) : (
            <span className="wordmark">
              OpenTool<b>PDF</b>
            </span>
          )}
        </div>
        {has && (
          <IconBtn label="Close document" onClick={p.onClose} className="hide-sm">
            <X size={16} />
          </IconBtn>
        )}
      </div>

      {!has && <div />}
      {has && (
        <div className="tb-center">
          <div className="group">
            <IconBtn label="Previous page" onClick={api.prev} disabled={state.page <= 1}>
              <ChevronLeft size={18} />
            </IconBtn>
            <label className="page-box">
              <input
                aria-label="Page number"
                value={pageText}
                inputMode="numeric"
                onChange={(e) => setPageText(e.target.value.replace(/\D/g, ''))}
                onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget.blur(), commitPage())}
                onBlur={commitPage}
                onFocus={(e) => e.currentTarget.select()}
                style={{ width: `${Math.max(2, String(state.pages).length) + 0.5}ch` }}
              />
              <span className="of">/ {state.pages}</span>
            </label>
            <IconBtn label="Next page" onClick={api.next} disabled={state.page >= state.pages}>
              <ChevronRight size={18} />
            </IconBtn>
          </div>

          <div className="group hide-xs">
            <IconBtn label="Zoom out (Ctrl+-)" onClick={() => api.zoomOut()}>
              <Minus size={16} />
            </IconBtn>
            <Menu
              trigger={(toggle) => (
                <button className="zoom-btn" onClick={toggle} aria-label="Zoom level">
                  {Math.round(state.scale * 100)}%<ChevronDown size={14} />
                </button>
              )}
            >
              {(close) => (
                <>
                  <MenuItem onClick={() => (api.setScale('page-width'), close())} checked={state.scaleValue === 'page-width'}>
                    Fit to width
                  </MenuItem>
                  <MenuItem onClick={() => (api.setScale('page-fit'), close())} checked={state.scaleValue === 'page-fit'}>
                    Fit to page
                  </MenuItem>
                  <MenuItem onClick={() => (api.setScale('auto'), close())} checked={state.scaleValue === 'auto'}>
                    Automatic
                  </MenuItem>
                  <div className="menu-sep" />
                  {ZOOMS.map((z) => (
                    <MenuItem key={z} onClick={() => (api.setScale(String(z)), close())} checked={state.scaleValue === String(z)}>
                      {z * 100}%
                    </MenuItem>
                  ))}
                </>
              )}
            </Menu>
            <IconBtn label="Zoom in (Ctrl++)" onClick={() => api.zoomIn()}>
              <Plus size={16} />
            </IconBtn>
          </div>
        </div>
      )}

      <div className="tb-right">
        {has && (
          <>
            <IconBtn label="Find (Ctrl+F)" onClick={p.onSearch} active={p.searchOpen}>
              <Search size={18} />
            </IconBtn>
            <IconBtn label="Annotate (E)" onClick={p.onAnnotate} active={p.annotating}>
              <PenLine size={18} />
            </IconBtn>
            <IconBtn label="Edit text & pictures" onClick={p.onEdit}>
              <TextCursorInput size={18} />
            </IconBtn>
            <IconBtn label="Rotate (R)" onClick={() => api.rotate(90)} className="hide-sm">
              <RotateCw size={18} />
            </IconBtn>
            <IconBtn label={p.nightPages ? 'Normal pages' : 'Night pages'} onClick={p.onToggleNight} active={p.nightPages} className="hide-sm">
              <Contrast size={18} />
            </IconBtn>
          </>
        )}
        <IconBtn label={p.theme === 'dark' ? 'Light theme' : 'Dark theme'} onClick={p.onToggleTheme}>
          {p.theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </IconBtn>
        {has && (
          <button className="btn primary hide-sm" onClick={p.onOpen}>
            <FolderOpen size={16} /> Open
          </button>
        )}
        <Menu
          align="right"
          trigger={(toggle) => (
            <IconBtn label="More" onClick={toggle}>
              <Ellipsis size={18} />
            </IconBtn>
          )}
        >
          {(close) => (
            <>
              <MenuItem icon={<FolderOpen size={16} />} hint="Ctrl+O" onClick={() => (close(), p.onOpen())}>
                Open file…
              </MenuItem>
              {has && (
                <>
                  <MenuItem icon={<Download size={16} />} hint="Ctrl+S" onClick={() => (close(), p.onSave())}>
                    {state.modified ? 'Save a copy with changes' : 'Save a copy'}
                  </MenuItem>
                  <MenuItem icon={<PenLine size={16} />} hint="E" onClick={() => (close(), p.onAnnotate())} checked={p.annotating}>
                    Annotate
                  </MenuItem>
                  <MenuItem icon={<TextCursorInput size={16} />} onClick={() => (close(), p.onEdit())}>
                    Edit text &amp; pictures
                  </MenuItem>
                  <MenuItem icon={<LayoutGrid size={16} />} onClick={() => (close(), p.onOrganize())}>
                    Organise pages
                  </MenuItem>
                  <MenuItem icon={<Wand2 size={16} />} onClick={() => (close(), p.onTools())}>
                    Convert &amp; optimise…
                  </MenuItem>
                  <MenuItem icon={<Printer size={16} />} hint="Ctrl+P" onClick={() => (close(), p.onPrint())}>
                    Print
                  </MenuItem>
                  <div className="menu-sep" />
                  <MenuItem icon={<RotateCw size={16} />} hint="R" onClick={() => (close(), api.rotate(90))}>
                    Rotate clockwise
                  </MenuItem>
                  <MenuItem icon={<Contrast size={16} />} onClick={() => (close(), p.onToggleNight())} checked={p.nightPages}>
                    Night pages
                  </MenuItem>
                  <MenuItem icon={<Presentation size={16} />} hint="F5" onClick={() => (close(), p.onPresent())}>
                    Presentation mode
                  </MenuItem>
                  <MenuItem icon={<Info size={16} />} onClick={() => (close(), p.onProperties())}>
                    Document properties
                  </MenuItem>
                  <div className="menu-sep" />
                  <div className="menu-label">Page layout</div>
                  {LAYOUT_NAMES.map(([l, name]) => (
                    <MenuItem key={l} onClick={() => (close(), p.onLayout(l))} checked={p.layout === l}>
                      {name}
                    </MenuItem>
                  ))}
                </>
              )}
              {has && p.recent.length > 0 && (
                <>
                  <div className="menu-sep" />
                  <div className="menu-label">Recent files</div>
                  {p.recent.slice(0, 5).map((r) => (
                    <MenuItem key={r.key} icon={<Clock size={16} />} onClick={() => (close(), p.onOpenRecent(r))}>
                      <span className="mi-ellipsis">{r.name}</span>
                    </MenuItem>
                  ))}
                  <div className="menu-sep" />
                </>
              )}
              <MenuItem icon={<Combine size={16} />} onClick={() => (close(), p.onMerge())}>
                Merge PDFs…
              </MenuItem>
              <MenuItem icon={<Images size={16} />} onClick={() => (close(), p.onPictures())}>
                Pictures to PDF…
              </MenuItem>
              <MenuItem icon={<Maximize size={16} />} hint="F11" onClick={() => (close(), p.onFullscreen())}>
                Full screen
              </MenuItem>
              <div className="menu-sep" />
              <MenuItem icon={<Keyboard size={16} />} hint="?" onClick={() => (close(), p.onShortcuts())}>
                Keyboard shortcuts
              </MenuItem>
              {p.onCheckUpdates && (
                <MenuItem icon={<RefreshCw size={16} />} onClick={() => (close(), p.onCheckUpdates!())}>
                  Check for updates
                </MenuItem>
              )}
              {has && (
                <MenuItem icon={<X size={16} />} onClick={() => (close(), p.onClose())}>
                  Close document
                </MenuItem>
              )}
              <div className="menu-version">OpenToolPDF {__APP_VERSION__}</div>
            </>
          )}
        </Menu>
      </div>
      {state.loading && <div className="load-bar" style={{ ['--p' as string]: state.progress || 0.15 }} />}
    </header>
  );
}

export function IconBtn({
  label,
  children,
  onClick,
  active,
  disabled,
  className = '',
}: {
  label: string;
  children: ReactNode;
  onClick?(): void;
  active?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button className={`icon-btn ${active ? 'active' : ''} ${className}`} onClick={onClick} disabled={disabled} aria-label={label} data-tip={label}>
      {children}
    </button>
  );
}

function Menu({
  trigger,
  children,
  align = 'center',
}: {
  trigger(toggle: () => void): ReactNode;
  children(close: () => void): ReactNode;
  align?: 'center' | 'right';
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: Event) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', off);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', off);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <div className="menu-wrap" ref={ref}>
      {trigger(() => setOpen((o) => !o))}
      {open && <div className={`menu ${align}`}>{children(() => setOpen(false))}</div>}
    </div>
  );
}

function MenuItem({ children, onClick, icon, hint, checked }: { children: ReactNode; onClick(): void; icon?: ReactNode; hint?: string; checked?: boolean }) {
  return (
    <button className={`menu-item ${checked ? 'checked' : ''}`} onClick={onClick} role="menuitem">
      <span className="mi-icon">{icon ?? (checked ? <span className="dot" /> : null)}</span>
      <span className="mi-label">{children}</span>
      {hint && <kbd>{hint}</kbd>}
    </button>
  );
}
