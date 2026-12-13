/**
 * Content editing: change lines of text, delete pictures or swap them for
 * other pictures, all on the device with pdf-lib.
 *
 * Text is found twice. PDF.js reads it as Unicode lines for the editor (see
 * groupLines). The page's own drawing commands are read here (scanPage) so
 * the original words can be taken out of the page when a line is changed,
 * rather than hidden under a white box. The new words are then drawn in the
 * closest of the fonts every PDF reader has (Helvetica, Times, Courier), in
 * the original size and colour.
 */
import type { PDFDict, PDFDocument, PDFObject, PDFPage } from '@cantoo/pdf-lib';
import { lib, loadPdf, type Source } from './organize';
import { embedPicture } from './convert';

/* ---------------------------------------------------------------- geometry */

/** A PDF matrix [a b c d e f]; points are row vectors, so A then B is mul(A, B). */
type M = [number, number, number, number, number, number];
const ID: M = [1, 0, 0, 1, 0, 0];
const mul = (m: M, n: M): M => [
  m[0] * n[0] + m[1] * n[2],
  m[0] * n[1] + m[1] * n[3],
  m[2] * n[0] + m[3] * n[2],
  m[2] * n[1] + m[3] * n[3],
  m[4] * n[0] + m[5] * n[2] + n[4],
  m[4] * n[1] + m[5] * n[3] + n[5],
];
const at = (m: M, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
export type Point = [number, number];

/* -------------------------------------------------------- content streams */

type Operand = number | boolean | null | { s: Uint8Array } | { n: string } | { d: Record<string, Operand> } | Operand[];

/** One drawing command, with where it sits in the page's content bytes. */
export interface Op {
  op: string;
  args: Operand[];
  start: number;
  end: number;
}

const isWs = (c: number) => c === 0 || c === 9 || c === 10 || c === 12 || c === 13 || c === 32;
const isDelim = (c: number) => c === 40 || c === 41 || c === 60 || c === 62 || c === 91 || c === 93 || c === 123 || c === 125 || c === 47 || c === 37;
const NUM = /^[+-]?(\d+\.?\d*|\.\d+)$/;

/** Splits a content stream into commands. Unknown bytes are skipped, never rewritten. */
export function parseContent(b: Uint8Array): Op[] {
  const n = b.length;
  let p = 0;
  const ops: Op[] = [];
  const text = (s: number, e: number) => String.fromCharCode(...b.subarray(s, e));

  const skip = () => {
    while (p < n) {
      const c = b[p];
      if (isWs(c)) p++;
      else if (c === 37) while (p < n && b[p] !== 10 && b[p] !== 13) p++;
      else break;
    }
  };
  const regular = () => {
    const s = p;
    while (p < n && !isWs(b[p]) && !isDelim(b[p])) p++;
    return text(s, p);
  };

  const literal = (): Uint8Array => {
    p++;
    const out: number[] = [];
    let depth = 1;
    while (p < n) {
      const c = b[p++];
      if (c === 92) {
        const e = b[p++];
        if (e === 110) out.push(10);
        else if (e === 114) out.push(13);
        else if (e === 116) out.push(9);
        else if (e === 98) out.push(8);
        else if (e === 102) out.push(12);
        else if (e === 13) {
          if (b[p] === 10) p++;
        } else if (e === 10) {
          /* line continuation */
        } else if (e >= 48 && e <= 55) {
          let v = e - 48;
          for (let k = 0; k < 2 && b[p] >= 48 && b[p] <= 55; k++) v = v * 8 + (b[p++] - 48);
          out.push(v & 255);
        } else out.push(e);
      } else if (c === 40) {
        depth++;
        out.push(c);
      } else if (c === 41) {
        if (--depth === 0) break;
        out.push(c);
      } else out.push(c);
    }
    return Uint8Array.from(out);
  };

  const hex = (): Uint8Array => {
    p++;
    let digits = '';
    while (p < n && b[p] !== 62) {
      const c = b[p++];
      if (!isWs(c)) digits += String.fromCharCode(c);
    }
    p++;
    if (digits.length % 2) digits += '0';
    const out = new Uint8Array(digits.length / 2);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(digits.slice(i * 2, i * 2 + 2), 16) || 0;
    return out;
  };

  /** Reads one object, or returns { kw } for an operator. */
  const read = (): Operand | { kw: string } | undefined => {
    skip();
    if (p >= n) return undefined;
    const c = b[p];
    if (c === 40) return { s: literal() };
    if (c === 60) {
      if (b[p + 1] !== 60) return { s: hex() };
      p += 2;
      const d: Record<string, Operand> = {};
      for (;;) {
        skip();
        if (p >= n) break;
        if (b[p] === 62 && b[p + 1] === 62) {
          p += 2;
          break;
        }
        const k = read();
        const v = read();
        if (k && typeof k === 'object' && 'n' in k && v !== undefined && !(v && typeof v === 'object' && 'kw' in v)) d[k.n] = v as Operand;
        else if (k === undefined) break;
      }
      return { d };
    }
    if (c === 91) {
      p++;
      const arr: Operand[] = [];
      for (;;) {
        skip();
        if (p >= n) break;
        if (b[p] === 93) {
          p++;
          break;
        }
        const v = read();
        if (v === undefined) break;
        if (v && typeof v === 'object' && 'kw' in v) continue;
        arr.push(v);
      }
      return arr;
    }
    if (c === 47) {
      p++;
      return { n: regular().replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))) };
    }
    if (isDelim(c)) {
      p++; // stray ) > ] { }
      return read();
    }
    const tok = regular();
    if (NUM.test(tok)) return parseFloat(tok);
    if (tok === 'true') return true;
    if (tok === 'false') return false;
    if (tok === 'null') return null;
    return { kw: tok };
  };

  let args: Operand[] = [];
  let start = 0;
  while (p < n) {
    skip();
    if (p >= n) break;
    if (!args.length) start = p;
    const before = p;
    const v = read();
    if (v === undefined) break;
    if (p === before) p++; // never stall on odd bytes
    if (v && typeof v === 'object' && 'kw' in v) {
      if (v.kw === 'BI') {
        // Inline picture: parameters up to ID, then raw bytes up to EI.
        const d: Record<string, Operand> = {};
        for (;;) {
          const k = read();
          if (k === undefined) break;
          if (k && typeof k === 'object' && 'kw' in k) break; // ID
          const val = read();
          if (k && typeof k === 'object' && 'n' in k && val !== undefined && !(val && typeof val === 'object' && 'kw' in val)) d[k.n] = val as Operand;
        }
        p++; // the single white-space byte after ID
        let i = p;
        while (i < n - 1 && !(b[i] === 69 && b[i + 1] === 73 && (i === 0 || isWs(b[i - 1])) && (i + 2 >= n || isWs(b[i + 2]) || isDelim(b[i + 2])))) i++;
        p = Math.min(n, i + 2);
        ops.push({ op: 'BI', args: [{ d }], start, end: p });
      } else {
        ops.push({ op: v.kw, args, start, end: p });
      }
      args = [];
    } else {
      args.push(v);
    }
  }
  return ops;
}

/* --------------------------------------------------------------- the page */

/** A piece of text drawn by one command (Tj, TJ, ' or "). */
export interface TextRun {
  index: number;
  start: Point;
  end: Point;
  size: number;
  angle: number;
  font: string;
  color: [number, number, number];
  /** Values needed to replace the command with an invisible move of the same width. */
  advance: number;
  fontSize: number;
  hScale: number;
}

/** A picture on the page: an image XObject or an inline image. */
export interface ImageHit {
  index: number;
  /** Corners of the picture in PDF user space: bottom-left, bottom-right, top-right, top-left. */
  quad: [Point, Point, Point, Point];
  ctm: M;
}

export interface PageScan {
  bytes: Uint8Array;
  ops: Op[];
  runs: TextRun[];
  images: ImageHit[];
}

interface FontInfo {
  base: string;
  twoByte: boolean;
  width(code: number): number;
}

type Lib = Awaited<ReturnType<typeof lib>>;

function num(o: PDFObject | undefined, L: Lib): number | undefined {
  return o instanceof L.PDFNumber ? o.asNumber() : undefined;
}

function look(dict: PDFDict | undefined, key: string, L: Lib): PDFObject | undefined {
  if (!dict) return undefined;
  const v = dict.get(L.PDFName.of(key));
  return v ? dict.context.lookup(v) : undefined;
}

const STANDARD = new Set([
  'Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique',
  'Times-Roman', 'Times-Bold', 'Times-Italic', 'Times-BoldItalic',
  'Courier', 'Courier-Bold', 'Courier-Oblique', 'Courier-BoldOblique',
  'Symbol', 'ZapfDingbats',
]);

function fontInfo(dict: PDFObject | undefined, L: Lib): FontInfo {
  const d = dict instanceof L.PDFDict ? dict : undefined;
  const baseObj = look(d, 'BaseFont', L);
  const base = baseObj instanceof L.PDFName ? baseObj.decodeText() : '';
  const subtype = look(d, 'Subtype', L);
  if (subtype instanceof L.PDFName && subtype.decodeText() === 'Type0') {
    const desc = look(d, 'DescendantFonts', L);
    const cid = desc instanceof L.PDFArray ? desc.lookup(0) : undefined;
    const cd = cid instanceof L.PDFDict ? cid : undefined;
    const dw = num(look(cd, 'DW', L), L) ?? 1000;
    const widths = new Map<number, number>();
    const w = look(cd, 'W', L);
    if (w instanceof L.PDFArray) {
      const a = w.asArray().map((x) => cd!.context.lookup(x));
      for (let i = 0; i < a.length; ) {
        const first = num(a[i], L) ?? 0;
        const next = a[i + 1];
        if (next instanceof L.PDFArray) {
          next.asArray().forEach((x, k) => widths.set(first + k, num(cd!.context.lookup(x), L) ?? dw));
          i += 2;
        } else {
          const last = num(next, L) ?? first;
          const v = num(a[i + 2], L) ?? dw;
          for (let c = first; c <= last && c - first < 65536; c++) widths.set(c, v);
          i += 3;
        }
      }
    }
    return { base, twoByte: true, width: (c) => (widths.get(c) ?? dw) / 1000 };
  }

  const first = num(look(d, 'FirstChar', L), L) ?? 0;
  const ws = look(d, 'Widths', L);
  const list = ws instanceof L.PDFArray ? ws.asArray().map((x) => num(d!.context.lookup(x), L) ?? 0) : null;
  const fd = look(d, 'FontDescriptor', L);
  const missing = num(look(fd instanceof L.PDFDict ? fd : undefined, 'MissingWidth', L), L) ?? 0;
  // Type 3 fonts measure glyphs in their own units.
  const fm = look(d, 'FontMatrix', L);
  const unit = fm instanceof L.PDFArray ? num(fm.lookup(0), L) ?? 0.001 : 0.001;
  if (list) return { base, twoByte: false, width: (c) => (list[c - first] ?? missing) * unit };
  const std = base.replace(/^[A-Z]{6}\+/, '');
  if (STANDARD.has(std)) {
    const emb = L.StandardFontEmbedder.for(std as never);
    const cache = new Map<number, number>();
    return {
      base,
      twoByte: false,
      width(c) {
        if (!cache.has(c)) {
          let v = 0.5;
          try {
            v = emb.widthOfTextAtSize(String.fromCharCode(c), 1);
          } catch {
            /* not in the font's encoding */
          }
          cache.set(c, v);
        }
        return cache.get(c)!;
      },
    };
  }
  return { base, twoByte: false, width: () => 0.5 };
}

function streamBytes(obj: PDFObject | undefined, L: Lib): Uint8Array {
  if (obj instanceof L.PDFRawStream) return L.decodePDFRawStream(obj).decode();
  if (obj instanceof L.PDFContentStream) return obj.getUnencodedContents();
  if (obj instanceof L.PDFStream) return obj.getContents();
  return new Uint8Array();
}

/** The page's drawing commands joined into one stream. */
function pageBytes(page: PDFPage, L: Lib): Uint8Array {
  const c = page.node.get(L.PDFName.of('Contents'));
  const obj = c ? page.node.context.lookup(c) : undefined;
  const parts = obj instanceof L.PDFArray ? obj.asArray().map((x) => streamBytes(page.node.context.lookup(x), L)) : [streamBytes(obj, L)];
  const total = parts.reduce((s, x) => s + x.length + 1, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const part of parts) {
    out.set(part, o);
    o += part.length;
    out[o++] = 10;
  }
  return out;
}

const toRgb = (args: Operand[]): [number, number, number] | null => {
  const v = args.filter((a): a is number => typeof a === 'number');
  if (v.length === 1) return [v[0], v[0], v[0]];
  if (v.length === 3) return [v[0], v[1], v[2]];
  if (v.length === 4) {
    const [c, m, y, k] = v;
    return [(1 - c) * (1 - k), (1 - m) * (1 - k), (1 - y) * (1 - k)];
  }
  return null;
};

/** Reads a page's drawing commands: where each piece of text and each picture is. */
export async function scanPage(doc: PDFDocument, index: number): Promise<PageScan> {
  const L = await lib();
  const page = doc.getPage(index);
  const bytes = pageBytes(page, L);
  const ops = parseContent(bytes);
  const res = page.node.Resources();
  const fontDict = look(res, 'Font', L);
  const xDict = look(res, 'XObject', L);
  const fonts = new Map<string, FontInfo>();
  const getFont = (key: string) => {
    if (!fonts.has(key)) fonts.set(key, fontInfo(look(fontDict instanceof L.PDFDict ? fontDict : undefined, key, L), L));
    return fonts.get(key)!;
  };

  interface GS {
    ctm: M;
    fill: [number, number, number];
    font: string;
    tfs: number;
    tc: number;
    tw: number;
    th: number;
    tl: number;
    rise: number;
  }
  let g: GS = { ctm: ID, fill: [0, 0, 0], font: '', tfs: 0, tc: 0, tw: 0, th: 1, tl: 0, rise: 0 };
  const stack: GS[] = [];
  let tm: M = ID;
  let tlm: M = ID;
  const runs: TextRun[] = [];
  const images: ImageHit[] = [];

  const nextLine = (tx: number, ty: number) => {
    tlm = mul([1, 0, 0, 1, tx, ty], tlm);
    tm = tlm;
  };
  const show = (index: number, parts: Operand[]) => {
    const f = getFont(g.font);
    const trm = mul(mul([g.tfs * g.th, 0, 0, g.tfs, 0, g.rise], tm), g.ctm);
    const m = mul(tm, g.ctm);
    const start = at(m, 0, g.rise);
    let tx = 0;
    for (const part of parts) {
      if (typeof part === 'number') tx += (-part / 1000) * g.tfs * g.th;
      else if (part && typeof part === 'object' && 's' in part) {
        const s = part.s;
        const step = f.twoByte ? 2 : 1;
        for (let i = 0; i + step <= s.length; i += step) {
          const code = f.twoByte ? (s[i] << 8) | s[i + 1] : s[i];
          tx += (f.width(code) * g.tfs + g.tc + (!f.twoByte && code === 32 ? g.tw : 0)) * g.th;
        }
      }
    }
    const end = at(m, tx, g.rise);
    runs.push({
      index,
      start,
      end,
      size: Math.hypot(trm[2], trm[3]),
      angle: Math.atan2(trm[1], trm[0]),
      font: f.base.replace(/^[A-Z]{6}\+/, ''),
      color: g.fill,
      advance: tx,
      fontSize: g.tfs,
      hScale: g.th,
    });
    tm = mul([1, 0, 0, 1, tx, 0], tm);
  };
  const unitQuad = (ctm: M): ImageHit['quad'] => [at(ctm, 0, 0), at(ctm, 1, 0), at(ctm, 1, 1), at(ctm, 0, 1)];

  ops.forEach((o, i) => {
    const a = o.args;
    const n = (k: number) => (typeof a[k] === 'number' ? (a[k] as number) : 0);
    switch (o.op) {
      case 'q':
        stack.push({ ...g });
        break;
      case 'Q':
        g = stack.pop() ?? g;
        break;
      case 'cm':
        g.ctm = mul([n(0), n(1), n(2), n(3), n(4), n(5)], g.ctm);
        break;
      case 'BT':
        tm = tlm = ID;
        break;
      case 'Td':
        nextLine(n(0), n(1));
        break;
      case 'TD':
        g.tl = -n(1);
        nextLine(n(0), n(1));
        break;
      case 'Tm':
        tm = tlm = [n(0), n(1), n(2), n(3), n(4), n(5)];
        break;
      case 'T*':
        nextLine(0, -g.tl);
        break;
      case 'Tf':
        g.font = a[0] && typeof a[0] === 'object' && 'n' in a[0] ? a[0].n : g.font;
        g.tfs = n(1);
        break;
      case 'Tc':
        g.tc = n(0);
        break;
      case 'Tw':
        g.tw = n(0);
        break;
      case 'Tz':
        g.th = n(0) / 100;
        break;
      case 'TL':
        g.tl = n(0);
        break;
      case 'Ts':
        g.rise = n(0);
        break;
      case 'Tj':
        show(i, [a[0]]);
        break;
      case "'":
        nextLine(0, -g.tl);
        show(i, [a[0]]);
        break;
      case '"':
        g.tw = n(0);
        g.tc = n(1);
        nextLine(0, -g.tl);
        show(i, [a[2]]);
        break;
      case 'TJ':
        show(i, Array.isArray(a[0]) ? a[0] : []);
        break;
      case 'g':
      case 'rg':
      case 'k':
      case 'sc':
      case 'scn':
        g.fill = toRgb(a) ?? g.fill;
        break;
      case 'Do': {
        const name = a[0] && typeof a[0] === 'object' && 'n' in a[0] ? a[0].n : '';
        const x = look(xDict instanceof L.PDFDict ? xDict : undefined, name, L);
        const sub = x instanceof L.PDFStream ? x.dict.get(L.PDFName.of('Subtype')) : undefined;
        if (sub instanceof L.PDFName && sub.decodeText() === 'Image') images.push({ index: i, quad: unitQuad(g.ctm), ctm: g.ctm });
        break;
      }
      case 'BI':
        images.push({ index: i, quad: unitQuad(g.ctm), ctm: g.ctm });
        break;
    }
  });

  return { bytes, ops, runs, images };
}

/* -------------------------------------------------------------- text lines */

/** One line of text as the editor shows it, in PDF user space. */
export interface TextLine {
  text: string;
  /** Start of the baseline. */
  x: number;
  y: number;
  /** Direction of the baseline, in radians. */
  angle: number;
  /** Length along the baseline. */
  length: number;
  size: number;
  family: string;
}

interface Item {
  str?: string;
  transform?: number[];
  width?: number;
  fontName?: string;
  hasEOL?: boolean;
}

/** Joins PDF.js text items into lines: same baseline, close together. */
export function groupLines(items: Item[], styles: Record<string, { fontFamily?: string }>): TextLine[] {
  const lines: TextLine[] = [];
  let cur: TextLine | null = null;
  for (const it of items) {
    if (typeof it.str !== 'string' || !it.transform) continue;
    const [a, b, c, d, e, f] = it.transform;
    const size = Math.hypot(c, d) || Math.hypot(a, b);
    const angle = Math.atan2(b, a);
    const w = it.width ?? 0;
    let joined = false;
    if (cur && Math.abs(angle - cur.angle) < 0.02 && size > 0) {
      const cos = Math.cos(cur.angle);
      const sin = Math.sin(cur.angle);
      const dx = e - cur.x;
      const dy = f - cur.y;
      const u = dx * cos + dy * sin;
      const v = -dx * sin + dy * cos;
      const gap = u - cur.length;
      const s = Math.max(size, cur.size);
      if (Math.abs(v) < s * 0.35 && gap > -s * 0.5 && gap < s * 2.5 && size / cur.size < 2 && cur.size / size < 2) {
        if (it.str && gap > s * 0.12 && !/\s$/.test(cur.text) && !/^\s/.test(it.str)) cur.text += ' ';
        cur.text += it.str;
        cur.length = Math.max(cur.length, u + w);
        cur.size = Math.max(cur.size, size);
        joined = true;
      }
    }
    if (!joined && it.str.trim()) {
      cur = { text: it.str, x: e, y: f, angle, length: w, size, family: styles[it.fontName ?? '']?.fontFamily ?? 'sans-serif' };
      lines.push(cur);
    }
    if (it.hasEOL) cur = null;
  }
  for (const l of lines) l.text = l.text.replace(/\s+/g, ' ').trim();
  return lines.filter((l) => l.text && l.length > 0);
}

/** Corners of a line's box in user space, from a little below the baseline to the top of the letters. */
export function lineQuad(l: TextLine): [Point, Point, Point, Point] {
  const cos = Math.cos(l.angle);
  const sin = Math.sin(l.angle);
  const p = (u: number, v: number): Point => [l.x + u * cos - v * sin, l.y + u * sin + v * cos];
  const lo = -0.25 * l.size;
  const hi = 0.95 * l.size;
  return [p(0, lo), p(l.length, lo), p(l.length, hi), p(0, hi)];
}

/** The drawing commands that draw a line's text. */
export function runsOf(l: TextLine, runs: TextRun[]): TextRun[] {
  const cos = Math.cos(l.angle);
  const sin = Math.sin(l.angle);
  return runs.filter((r) => {
    if (r.advance === 0 && r.start[0] === r.end[0] && r.start[1] === r.end[1]) return false;
    if (Math.abs(r.angle - l.angle) > 0.05) return false;
    const mx = (r.start[0] + r.end[0]) / 2 - l.x;
    const my = (r.start[1] + r.end[1]) / 2 - l.y;
    const u = mx * cos + my * sin;
    const v = -mx * sin + my * cos;
    return Math.abs(v) < l.size * 0.45 && u > -l.size * 0.3 && u < l.length + l.size * 0.3;
  });
}

/* ------------------------------------------------------------------ fonts */

export type StandardFont =
  | 'Helvetica' | 'Helvetica-Bold' | 'Helvetica-Oblique' | 'Helvetica-BoldOblique'
  | 'Times-Roman' | 'Times-Bold' | 'Times-Italic' | 'Times-BoldItalic'
  | 'Courier' | 'Courier-Bold' | 'Courier-Oblique' | 'Courier-BoldOblique';

export interface TextStyle {
  font: StandardFont;
  color: [number, number, number];
  size: number;
}

/** The closest built-in font, size and colour for a line. */
export function styleOf(l: TextLine, runs: TextRun[]): TextStyle {
  const base = runs[0]?.font ?? '';
  const bold = /bold|black|heavy|semibold|demi/i.test(base);
  const italic = /italic|oblique/i.test(base);
  const mono = /courier|mono|consol/i.test(base) || (!base && l.family === 'monospace');
  const serif = !mono && ((/times|serif|georgia|cambria|garamond|minion|palatino|roman|baskerville|cmr\d/i.test(base) && !/sans/i.test(base)) || (!base && l.family === 'serif'));
  const family = mono ? 'Courier' : serif ? 'Times' : 'Helvetica';
  let font: string;
  if (family === 'Times') font = bold && italic ? 'Times-BoldItalic' : bold ? 'Times-Bold' : italic ? 'Times-Italic' : 'Times-Roman';
  else font = `${family}${bold || italic ? '-' : ''}${bold ? 'Bold' : ''}${italic ? 'Oblique' : ''}`;
  const size = runs[0]?.size || l.size;
  return { font: font as StandardFont, color: runs[0]?.color ?? [0, 0, 0], size };
}

/** CSS for showing a built-in font in the editor. */
export function cssFont(f: StandardFont): { fontFamily: string; fontWeight: number; fontStyle: string } {
  const family = f.startsWith('Times') ? '"Times New Roman", Times, serif' : f.startsWith('Courier') ? '"Courier New", Courier, monospace' : 'Helvetica, Arial, sans-serif';
  return { fontFamily: family, fontWeight: /Bold/.test(f) ? 700 : 400, fontStyle: /Italic|Oblique/.test(f) ? 'italic' : 'normal' };
}

// Characters the built-in fonts can show (Windows-1252).
const WIN_ANSI = /[^\x20-\x7e\xa0-\xff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/gu;

/** Characters in the text that the built-in fonts cannot show. */
export function unsupportedChars(text: string): string[] {
  return [...new Set(text.match(WIN_ANSI) ?? [])];
}

/* ------------------------------------------------------------------ saving */

export interface TextEdit {
  page: number;
  line: TextLine;
  /** The new words; empty removes the line. */
  text: string;
  /** Page colour behind the line, used when its words cannot be taken out. */
  cover: [number, number, number];
}

export interface ImageEdit {
  page: number;
  /** ImageHit.index */
  index: number;
  /** New picture; without one the picture is deleted. */
  replace?: Uint8Array;
}

const fmt = (v: number) => (Math.abs(v) < 1e-9 ? '0' : String(Math.round(v * 10000) / 10000));
const enc = (s: string) => new TextEncoder().encode(s);

/** Applies the changes and returns the new PDF. */
export async function applyEdits(source: Source, texts: TextEdit[], images: ImageEdit[]): Promise<Uint8Array> {
  const L = await lib();
  const doc = await loadPdf(source);
  const pages = new Set([...texts.map((t) => t.page), ...images.map((i) => i.page)]);
  const fonts = new Map<string, Awaited<ReturnType<PDFDocument['embedFont']>>>();
  const font = async (name: StandardFont) => {
    if (!fonts.has(name)) fonts.set(name, await doc.embedFont(name));
    return fonts.get(name)!;
  };

  for (const index of pages) {
    const page = doc.getPage(index);
    const scan = await scanPage(doc, index);
    page.node.normalize(); // after reading: it adds wrapper streams to the content
    const replace = new Map<number, string>();
    const draws: { edit: TextEdit; style: TextStyle; cover: boolean }[] = [];

    for (const edit of texts.filter((t) => t.page === index)) {
      const runs = runsOf(edit.line, scan.runs);
      const style = styleOf(edit.line, runs);
      for (const r of runs) {
        // Keep the text position moving exactly as before, without drawing.
        const op = scan.ops[r.index];
        const k = r.fontSize * r.hScale;
        const move = k ? `[${fmt((-r.advance * 1000) / k)}] TJ` : '';
        if (op.op === 'Tj' || op.op === 'TJ') replace.set(r.index, move);
        else if (op.op === "'") replace.set(r.index, `T* ${move}`);
        else if (op.op === '"') replace.set(r.index, `${fmt(Number(op.args[0]) || 0)} Tw ${fmt(Number(op.args[1]) || 0)} Tc T* ${move}`);
      }
      draws.push({ edit, style, cover: !runs.length });
    }

    for (const edit of images.filter((i) => i.page === index)) {
      const hit = scan.images.find((h) => h.index === edit.index);
      if (!hit) continue;
      if (!edit.replace) {
        replace.set(hit.index, '');
        continue;
      }
      const img = await embedPicture(doc, edit.replace, 'The new picture');
      const name = page.node.newXObject('OTPImage', img.ref);
      // Fit the new picture inside the old one's box, keeping its shape.
      const [p0, p1, , p3] = hit.quad;
      const w = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      const h = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]);
      const r = img.width / img.height;
      let sx = 1;
      let sy = 1;
      if (w && h) {
        if (r > w / h) sy = w / r / h;
        else sx = (h * r) / w;
      }
      let fit: M = [sx, 0, 0, sy, (1 - sx) / 2, (1 - sy) / 2];
      const c = hit.ctm;
      if (c[0] * c[3] - c[1] * c[2] < 0) fit = mul([1, 0, 0, -1, 0, 1], fit); // mirrored box: keep the picture upright
      replace.set(hit.index, `q ${fit.map(fmt).join(' ')} cm ${name.toString()} Do Q`);
    }

    // Rebuild the page's content with the replaced commands.
    const parts: Uint8Array[] = [enc('q\n')];
    let last = 0;
    const order = [...replace.keys()].sort((a, b) => a - b);
    for (const i of order) {
      const o = scan.ops[i];
      parts.push(scan.bytes.subarray(last, o.start), enc(` ${replace.get(i)} `));
      last = o.end;
    }
    parts.push(scan.bytes.subarray(last), enc('\nQ\n'));
    const size = parts.reduce((s, x) => s + x.length, 0);
    const out = new Uint8Array(size);
    let o = 0;
    for (const part of parts) {
      out.set(part, o);
      o += part.length;
    }
    page.node.set(L.PDFName.of('Contents'), doc.context.obj([doc.context.register(doc.context.flateStream(out))]));

    // Draw the new words.
    for (const { edit, style, cover } of draws) {
      const { line } = edit;
      if (cover) {
        const q = lineQuad(line);
        page.drawRectangle({
          x: q[0][0],
          y: q[0][1],
          width: line.length,
          height: 1.2 * line.size,
          rotate: L.degrees((line.angle * 180) / Math.PI),
          color: L.rgb(...edit.cover),
        });
      }
      const text = edit.text.trim();
      if (!text) continue;
      const bad = unsupportedChars(text);
      if (bad.length) throw new Error(`These characters can't be written yet: ${bad.join(' ')}`);
      page.drawText(text, {
        x: line.x,
        y: line.y,
        size: style.size,
        font: await font(style.font),
        color: L.rgb(...style.color.map((v) => Math.min(1, Math.max(0, v))) as [number, number, number]),
        rotate: L.degrees((line.angle * 180) / Math.PI),
      });
    }
  }
  return doc.save();
}
