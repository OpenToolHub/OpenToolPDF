import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy, PageViewport } from 'pdfjs-dist';
import type { PDFDocument } from '@cantoo/pdf-lib';
import { Check, ImageUp, TextCursorInput, Trash2, Undo2, X } from 'lucide-react';
import { useDialog } from '../lib/useDialog';
import { assetUrl, loadEngine } from '../pdf/engine';
import { usePageCanvas } from '../pdf/usePageCanvas';
import { loadPdf } from '../pdf/organize';
import {
  applyEdits,
  cssFont,
  groupLines,
  lineQuad,
  runsOf,
  scanPage,
  styleOf,
  unsupportedChars,
  type ImageHit,
  type Point,
  type TextLine,
  type TextStyle,
} from '../pdf/edit';
import { platform, type OpenedFile } from '../platform';

interface Props {
  file: OpenedFile & { password?: string };
  onApply(bytes: Uint8Array, message: string): void;
  onClose(): void;
}

type RGB = [number, number, number];

interface TextChange {
  kind: 'text';
  page: number;
  line: TextLine;
  style: TextStyle;
  text: string;
  cover: RGB;
}
interface ImageChange {
  kind: 'image';
  page: number;
  hit: ImageHit;
  /** A new picture; without one the picture is deleted. */
  file?: OpenedFile;
  url?: string;
  cover: RGB;
}
type Change = TextChange | ImageChange;
type Changes = Record<string, Change>;

const textKey = (page: number, i: number) => `t${page}:${i}`;
const imageKey = (page: number, index: number) => `i${page}:${index}`;
const css = (c: RGB) => `rgb(${c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255)).join(',')})`;

interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}
function rectOf(vp: PageViewport, quad: Point[]): Rect {
  const pts = quad.map(([x, y]) => vp.convertToViewportPoint(x, y));
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  return { left, top, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
}

/** The page colour around a box, read from the rendered page. */
function sampleCover(canvas: HTMLCanvasElement | null, r: Rect, cssWidth: number): RGB {
  const g = canvas?.getContext('2d', { willReadFrequently: true });
  if (!canvas || !g) return [1, 1, 1];
  const k = canvas.width / cssWidth;
  const spots: [number, number][] = [
    [r.left - 3, r.top - 3],
    [r.left + r.width + 3, r.top - 3],
    [r.left - 3, r.top + r.height + 3],
    [r.left + r.width + 3, r.top + r.height + 3],
    [r.left - 3, r.top + r.height / 2],
  ];
  let best: RGB = [1, 1, 1];
  let light = -1;
  for (const [x, y] of spots) {
    const px = Math.round(x * k);
    const py = Math.round(y * k);
    if (px < 0 || py < 0 || px >= canvas.width || py >= canvas.height) continue;
    const [R, G, B] = g.getImageData(px, py, 1, 1).data;
    const l = R + G + B;
    if (l > light) {
      light = l;
      best = [R / 255, G / 255, B / 255];
    }
  }
  return best;
}

/**
 * Edit text and pictures: click a line of text to change its words, or a
 * picture to replace or delete it. Changes show on the page straight away
 * and are written into the PDF when applied.
 */
export function Editor({ file, onApply, onClose }: Props) {
  const dialog = useDialog<HTMLDivElement>();
  const scroller = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [model, setModel] = useState<PDFDocument | null>(null);
  const [width, setWidth] = useState(0);
  const [changes, setChanges] = useState<Changes>({});
  const [history, setHistory] = useState<Changes[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>('Loading pages…');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    let destroy = () => {};
    (async () => {
      try {
        const { pdfjs } = await loadEngine();
        const task = pdfjs.getDocument({
          data: file.data.slice(),
          password: file.password,
          cMapUrl: assetUrl('cmaps'),
          cMapPacked: true,
          standardFontDataUrl: assetUrl('standard_fonts'),
          wasmUrl: assetUrl('wasm'),
        });
        destroy = () => void task.destroy();
        const [d, m] = await Promise.all([task.promise, loadPdf({ data: file.data, password: file.password })]);
        if (!live) return destroy();
        setDoc(d);
        setModel(m);
        setBusy(null);
      } catch (e) {
        if (live) setError(`Could not read the PDF: ${(e as Error).message}`);
        setBusy(null);
      }
    })();
    return () => {
      live = false;
      destroy();
    };
  }, [file]);

  // Pages fill the window, up to a comfortable reading width.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const fit = () => setWidth(Math.max(240, Math.min(920, el.clientWidth - 48)));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Picture previews are object URLs: free them when the editor closes.
  const urls = useRef(new Set<string>());
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const change = useCallback((fn: (c: Changes) => Changes) => {
    setChanges((cur) => {
      const next = fn(cur);
      if (next !== cur) setHistory((h) => [...h.slice(-99), cur]);
      return next;
    });
  }, []);
  const undo = useCallback(() => {
    setHistory((h) => {
      if (!h.length) return h;
      setChanges(h[h.length - 1]);
      return h.slice(0, -1);
    });
    setEditing(null);
  }, []);

  const count = Object.keys(changes).length;
  const close = useCallback(() => {
    if (count && !confirm('Discard your changes to the text and pictures?')) return;
    onClose();
  }, [count, onClose]);

  const replacePicture = useCallback(
    async (page: number, hit: ImageHit, cover: RGB) => {
      const [picked] = await platform.pickImages();
      if (!picked) return;
      const url = URL.createObjectURL(new Blob([picked.data as BlobPart]));
      urls.current.add(url);
      change((c) => ({ ...c, [imageKey(page, hit.index)]: { kind: 'image', page, hit, file: picked, url, cover } }));
    },
    [change],
  );
  const deletePicture = useCallback(
    (page: number, hit: ImageHit, cover: RGB) => change((c) => ({ ...c, [imageKey(page, hit.index)]: { kind: 'image', page, hit, cover } })),
    [change],
  );
  const restore = useCallback(
    (key: string) =>
      change((c) => {
        if (!(key in c)) return c;
        const { [key]: _gone, ...rest } = c;
        return rest;
      }),
    [change],
  );

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as Element | null)?.closest?.('input')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        return undo();
      }
      if (e.key === 'Escape' && !busy) {
        if (selected) return setSelected(null);
        return close();
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selected?.startsWith('i')) {
        e.preventDefault();
        document.querySelector<HTMLButtonElement>('.ed-img.selected .ed-delete')?.click();
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [undo, busy, selected, close]);

  const apply = async () => {
    setBusy('Saving your changes…');
    setError(null);
    try {
      const list = Object.values(changes);
      const texts = list.filter((c): c is TextChange => c.kind === 'text').map((c) => ({ page: c.page, line: c.line, text: c.text, cover: c.cover }));
      const images = list.filter((c): c is ImageChange => c.kind === 'image').map((c) => ({ page: c.page, index: c.hit.index, replace: c.file?.data }));
      const bytes = await applyEdits({ data: file.data, password: file.password }, texts, images);
      onApply(bytes, `${count} change${count === 1 ? '' : 's'} made. Save the file to keep ${count === 1 ? 'it' : 'them'}.`);
    } catch (e) {
      setError((e as Error).message || 'Something went wrong.');
      setBusy(null);
    }
  };

  const pages = useMemo(() => (doc ? Array.from({ length: doc.numPages }, (_, i) => i) : []), [doc]);

  return (
    <div ref={dialog} className="organizer editor" role="dialog" aria-modal="true" tabIndex={-1} aria-label="Edit text and pictures">
      <header className="org-head">
        <div className="org-title">
          <TextCursorInput size={18} />
          <b>Edit text &amp; pictures · {file.name}</b>
          <span className="org-count">{count ? `${count} change${count === 1 ? '' : 's'}` : 'No changes yet'}</span>
        </div>
        <div className="org-tools">
          <button className="icon-btn" onClick={undo} disabled={!history.length} aria-label="Undo" data-tip="Undo (Ctrl+Z)">
            <Undo2 size={18} />
          </button>
        </div>
        <div className="org-actions">
          <button className="btn ghost" onClick={close} disabled={!!busy && !!doc}>
            Cancel
          </button>
          <button className="btn primary" onClick={apply} disabled={!!busy || !count}>
            <Check size={16} /> Apply changes
          </button>
        </div>
      </header>

      {error && (
        <div className="org-error" role="alert">
          {error}
          <button className="icon-btn sm" onClick={() => setError(null)} aria-label="Dismiss">
            <X size={14} />
          </button>
        </div>
      )}

      <div
        className="ed-scroll"
        ref={scroller}
        onPointerDown={(e) => {
          if (!(e.target as Element).closest('.ed-img, .ed-line, .ed-input, .ed-bar')) setSelected(null);
        }}
      >
        {doc &&
          model &&
          width > 0 &&
          pages.map((i) => (
            <EditPage
              key={i}
              doc={doc}
              model={model}
              index={i}
              width={width}
              changes={changes}
              editing={editing}
              selected={selected}
              onEdit={(k) => {
                setSelected(null);
                setEditing(k);
              }}
              onSelect={(k) => {
                setEditing(null);
                setSelected(k);
              }}
              onCommit={(k, c) => {
                setEditing(null);
                if (!c) return restore(k);
                change((all) => {
                  const before = all[k];
                  if (before && before.kind === 'text' && before.text === c.text) return all;
                  return { ...all, [k]: c };
                });
              }}
              onCancel={() => setEditing(null)}
              onRestore={(k) => {
                setEditing(null);
                restore(k);
              }}
              onReplace={replacePicture}
              onDelete={deletePicture}
              onError={setError}
            />
          ))}
      </div>
      <p className="org-hint">Click a line of text to change it. Click a picture to replace or delete it.</p>

      {busy && (
        <div className="org-busy">
          <div className="spinner" />
          {busy}
        </div>
      )}
    </div>
  );
}

interface PageProps {
  doc: PDFDocumentProxy;
  model: PDFDocument;
  index: number;
  width: number;
  changes: Changes;
  editing: string | null;
  selected: string | null;
  onEdit(key: string): void;
  onSelect(key: string): void;
  /** null puts the original line back. */
  onCommit(key: string, change: TextChange | null): void;
  onCancel(): void;
  onRestore(key: string): void;
  onReplace(page: number, hit: ImageHit, cover: RGB): void;
  onDelete(page: number, hit: ImageHit, cover: RGB): void;
  onError(message: string): void;
}

interface Layer {
  vp: PageViewport;
  lines: { line: TextLine; rect: Rect; style: TextStyle; cover: RGB }[];
  images: { hit: ImageHit; rect: Rect; cover: RGB }[];
}

function EditPage(p: PageProps) {
  const { doc, model, index, width } = p;
  const { ref, canvasRef, done } = usePageCanvas<HTMLDivElement>(doc, index + 1, 0, width, '.ed-scroll');
  const [ratio, setRatio] = useState(1.294);
  const [layer, setLayer] = useState<Layer | null>(null);

  useEffect(() => {
    let live = true;
    doc.getPage(index + 1).then((pg) => {
      const vp = pg.getViewport({ scale: 1 });
      if (live) setRatio(vp.height / vp.width);
    });
    return () => {
      live = false;
    };
  }, [doc, index]);

  // Once the page is drawn, find its lines of text and its pictures.
  useEffect(() => {
    if (!done) return;
    let live = true;
    (async () => {
      const pg = await doc.getPage(index + 1);
      const base = pg.getViewport({ scale: 1 });
      const vp = pg.getViewport({ scale: width / base.width });
      const [content, scan] = await Promise.all([pg.getTextContent(), scanPage(model, index).catch(() => null)]);
      if (!live) return;
      const canvas = canvasRef.current;
      const lines = groupLines(content.items as never[], content.styles).map((line) => {
        const rect = rectOf(vp, lineQuad(line));
        return { line, rect, style: styleOf(line, scan ? runsOf(line, scan.runs) : []), cover: sampleCover(canvas, rect, width) };
      });
      const images = (scan?.images ?? [])
        .map((hit) => {
          const rect = rectOf(vp, hit.quad);
          return { hit, rect, cover: sampleCover(canvas, { left: rect.left + 3, top: rect.top + 3, width: rect.width - 6, height: rect.height - 6 }, width) };
        })
        // Skip specks and full-page backgrounds, which are rarely what people mean to edit.
        .filter((im) => im.rect.width > 6 && im.rect.height > 6 && !(im.rect.width > width * 0.97 && im.rect.height > width * ratio * 0.97));
      setLayer({ vp, lines, images });
    })().catch(() => {});
    return () => {
      live = false;
    };
  }, [done, doc, model, index, width, ratio, canvasRef]);

  const scale = layer ? layer.vp.scale : 1;

  return (
    <div className="ed-page" ref={ref} style={{ width, height: width * ratio }} aria-label={`Page ${index + 1}`}>
      <div className={`org-canvas ${done ? 'done' : ''}`}>
        <canvas ref={canvasRef} />
      </div>
      {layer && (
        <div className="ed-layer">
          {layer.images.map(({ hit, rect, cover }) => {
            const k = imageKey(index, hit.index);
            const c = p.changes[k] as ImageChange | undefined;
            const sel = p.selected === k;
            return (
              <div
                key={k}
                className={`ed-img ${sel ? 'selected' : ''} ${c ? (c.file ? 'replaced' : 'deleted') : ''}`}
                style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}
                onClick={() => p.onSelect(k)}
                role="button"
                tabIndex={0}
                aria-label={c ? (c.file ? 'Replaced picture' : 'Deleted picture') : 'Picture'}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), p.onSelect(k))}
              >
                {c && <div className="ed-cover" style={{ background: css(c.cover) }} />}
                {c?.url && <img src={c.url} alt="" />}
                {c && !c.file && <span className="ed-tag">Deleted</span>}
                {sel && (
                  <div className={`ed-bar ${rect.top < 44 ? 'below' : ''}`} onClick={(e) => e.stopPropagation()}>
                    <button className="btn sm" onClick={() => p.onReplace(index, hit, cover)}>
                      <ImageUp size={15} /> Replace…
                    </button>
                    {(!c || c.file) && (
                      <button className="btn sm ed-delete" onClick={() => p.onDelete(index, hit, cover)}>
                        <Trash2 size={15} /> Delete
                      </button>
                    )}
                    {c && (
                      <button className="btn sm" onClick={() => p.onRestore(k)}>
                        <Undo2 size={15} /> Restore
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {layer.lines.map(({ line, rect, style, cover }, i) => {
            const k = textKey(index, i);
            const c = p.changes[k] as TextChange | undefined;
            const font = cssFont(style.font);
            const fontPx = style.size * scale;
            const [bx, by] = layer.vp.convertToViewportPoint(line.x, line.y);
            const textStyle = { ...font, fontSize: fontPx, color: css(style.color), left: bx, top: by - fontPx * 0.86 };
            if (p.editing === k)
              return (
                <LineInput
                  key={k}
                  initial={c ? c.text : line.text}
                  changed={!!c}
                  rect={rect}
                  textStyle={textStyle}
                  cover={css(cover)}
                  onDone={(text) => {
                    if (text === null) return p.onCancel();
                    const bad = unsupportedChars(text);
                    if (bad.length) return p.onError(`These characters can't be written yet: ${bad.join(' ')}. Letters, numbers and common symbols work.`);
                    p.onCommit(k, text === line.text ? null : { kind: 'text', page: index, line, style, text, cover });
                  }}
                  onRestore={() => p.onRestore(k)}
                />
              );
            return (
              <div key={k} className="ed-line-wrap">
                {c && <div className="ed-cover" style={{ left: rect.left - 1, top: rect.top - 1, width: rect.width + 2, height: rect.height + 2, background: css(cover) }} />}
                {c && (
                  <span className="ed-newtext" style={textStyle}>
                    {c.text}
                  </span>
                )}
                <div
                  className={`ed-line ${c ? 'changed' : ''}`}
                  style={{ left: rect.left, top: rect.top, width: Math.max(rect.width, c ? measure(c.text, textStyle) : 0), height: rect.height }}
                  onClick={() => p.onEdit(k)}
                  role="button"
                  tabIndex={0}
                  aria-label={`Edit text: ${c ? c.text : line.text}`}
                  title={c ? undefined : 'Click to edit'}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), p.onEdit(k))}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

type TextCss = ReturnType<typeof cssFont> & { fontSize: number; color: string; left: number; top: number };

let measurer: CanvasRenderingContext2D | null = null;
function measure(text: string, s: TextCss) {
  measurer ??= document.createElement('canvas').getContext('2d');
  if (!measurer) return text.length * s.fontSize * 0.5;
  measurer.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize}px ${s.fontFamily}`;
  return measurer.measureText(text).width;
}

function LineInput(p: {
  initial: string;
  changed: boolean;
  rect: Rect;
  textStyle: TextCss;
  cover: string;
  onDone(text: string | null): void;
  onRestore(): void;
}) {
  const [value, setValue] = useState(p.initial);
  const input = useRef<HTMLInputElement>(null);
  const finished = useRef(false);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  const done = (text: string | null) => {
    if (finished.current) return;
    finished.current = true;
    p.onDone(text);
  };
  const w = Math.max(p.rect.width, measure(value, p.textStyle)) + p.textStyle.fontSize;
  return (
    <>
      <div className="ed-cover" style={{ left: p.rect.left - 1, top: p.rect.top - 1, width: p.rect.width + 2, height: p.rect.height + 2, background: p.cover }} />
      <input
        ref={input}
        className="ed-input"
        value={value}
        aria-label="Line text"
        spellCheck
        style={{ ...p.textStyle, top: p.rect.top, height: p.rect.height, width: w, lineHeight: `${p.rect.height}px`, left: p.textStyle.left - 3 }}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => done(value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') done(value);
          if (e.key === 'Escape') done(null);
        }}
      />
      <div className="ed-bar below" style={{ left: p.textStyle.left - 3, top: p.rect.top + p.rect.height + 6, bottom: 'auto' }} onMouseDown={(e) => e.preventDefault()}>
        <button className="btn sm" onClick={() => done(value)}>
          <Check size={15} /> Done
        </button>
        <button className="btn sm" onClick={() => done('')}>
          <Trash2 size={15} /> Delete line
        </button>
        {p.changed && (
          <button
            className="btn sm"
            onClick={() => {
              finished.current = true;
              p.onRestore();
            }}
          >
            <Undo2 size={15} /> Restore original
          </button>
        )}
      </div>
    </>
  );
}
