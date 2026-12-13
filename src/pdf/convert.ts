/**
 * Convert and optimise: images to PDF, pages to images, compression,
 * watermarks, page numbers, headers and footers, and passwords. Everything
 * runs on the device; pdf-lib is loaded only when one of these tools is used.
 */
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { OpenedFile } from '../platform';
import type { PDFDict, PDFDocument, PDFRawStream as RawStream, PDFRef } from '@cantoo/pdf-lib';
import { lib, loadPdf, type Source } from './organize';

const PT_PER_IN = 72;
const A4: [number, number] = [595.28, 841.89];
const LETTER: [number, number] = [612, 792];

const baseName = (n: string) => n.replace(/\.[a-z0-9]+$/i, '');

function canvasBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? b.arrayBuffer().then((a) => resolve(new Uint8Array(a))) : reject(new Error('Could not encode the picture.'))),
      type,
      quality,
    ),
  );
}

/* ------------------------------------------------------------ images → PDF */

export type ImagePageSize = 'image' | 'a4' | 'letter';

export interface ImagesToPdfOptions {
  size: ImagePageSize;
  /** Space around each picture, in points. */
  margin: number;
}

const isPng = (b: Uint8Array) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
const isJpeg = (b: Uint8Array) => b[0] === 0xff && b[1] === 0xd8;

/** EXIF orientation of a JPEG (1 = upright). Phone photos are often stored sideways. */
export function jpegOrientation(b: Uint8Array): number {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let p = 2;
  while (p + 4 < b.length) {
    if (b[p] !== 0xff) return 1;
    const marker = b[p + 1];
    const len = v.getUint16(p + 2);
    if (marker === 0xe1 && v.getUint32(p + 4) === 0x45786966) {
      const t = p + 10;
      const little = v.getUint16(t) === 0x4949;
      const ifd = t + v.getUint32(t + 4, little);
      const n = v.getUint16(ifd, little);
      for (let i = 0; i < n; i++) {
        const e = ifd + 2 + i * 12;
        if (e + 10 > b.length) break;
        if (v.getUint16(e, little) === 0x0112) return v.getUint16(e + 8, little);
      }
      return 1;
    }
    if (marker === 0xda) return 1;
    p += 2 + len;
  }
  return 1;
}

/** Re-encodes a picture the browser can read (WebP, GIF, BMP, rotated JPEG) as PNG or JPEG. */
async function normalise(data: Uint8Array, asJpeg: boolean): Promise<Uint8Array> {
  const bmp = await createImageBitmap(new Blob([data as BlobPart]), { imageOrientation: 'from-image' });
  const c = document.createElement('canvas');
  c.width = bmp.width;
  c.height = bmp.height;
  const g = c.getContext('2d')!;
  if (asJpeg) {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
  }
  g.drawImage(bmp, 0, 0);
  bmp.close();
  return canvasBlob(c, asJpeg ? 'image/jpeg' : 'image/png', 0.92);
}

/** Adds a picture (PNG, JPEG, or anything the browser can read) to a PDF. */
export async function embedPicture(doc: PDFDocument, data: Uint8Array, label = 'The picture') {
  try {
    if (isJpeg(data) && jpegOrientation(data) === 1) return await doc.embedJpg(data);
    if (isPng(data)) return await doc.embedPng(data);
    if (isJpeg(data)) return await doc.embedJpg(await normalise(data, true));
    return await doc.embedPng(await normalise(data, false));
  } catch {
    throw new Error(`${label} could not be read as a picture.`);
  }
}

/** One page per picture, in the order given. */
export async function imagesToPdf(images: OpenedFile[], opts: ImagesToPdfOptions): Promise<Uint8Array> {
  const { PDFDocument } = await lib();
  const out = await PDFDocument.create();
  for (const img of images) {
    const embedded = await embedPicture(out, img.data, `"${img.name}"`);
    const { width: iw, height: ih } = embedded;
    const landscape = iw > ih;
    let pw: number, ph: number;
    if (opts.size === 'image') {
      // The page takes the picture's shape, sized so the long side is A4 long.
      const k = Math.min(1, A4[1] / Math.max(iw, ih)) || 1;
      pw = iw * k + opts.margin * 2;
      ph = ih * k + opts.margin * 2;
    } else {
      const [a, b] = opts.size === 'a4' ? A4 : LETTER;
      [pw, ph] = landscape ? [b, a] : [a, b];
    }
    const page = out.addPage([pw, ph]);
    const k = Math.min((pw - opts.margin * 2) / iw, (ph - opts.margin * 2) / ih);
    const w = iw * k;
    const h = ih * k;
    page.drawImage(embedded, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
  }
  out.setTitle(images.length === 1 ? baseName(images[0].name) : 'Pictures');
  return out.save();
}

/* ------------------------------------------------------------ PDF → images */

export type ImageFormat = 'png' | 'jpg';

/** Renders pages (1-based numbers) to pictures, annotations included. */
export async function pagesToImages(
  doc: PDFDocumentProxy,
  pages: number[],
  opts: { format: ImageFormat; dpi: number; name: string; onProgress?(done: number): void },
): Promise<OpenedFile[]> {
  const out: OpenedFile[] = [];
  const base = baseName(opts.name);
  const pad = String(doc.numPages).length;
  for (const [i, n] of pages.entries()) {
    const page = await doc.getPage(n);
    const vp = page.getViewport({ scale: opts.dpi / PT_PER_IN });
    const c = document.createElement('canvas');
    c.width = Math.floor(vp.width);
    c.height = Math.floor(vp.height);
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    await page.render({ canvas: c, canvasContext: g, viewport: vp, annotationMode: 3 }).promise;
    const data = await canvasBlob(c, opts.format === 'png' ? 'image/png' : 'image/jpeg', 0.9);
    out.push({ name: `${base} page ${String(n).padStart(pad, '0')}.${opts.format}`, data });
    c.width = c.height = 0;
    opts.onProgress?.(i + 1);
  }
  return out;
}

/* ---------------------------------------------------------------- compress */

export type CompressLevel = 'lossless' | 'balanced' | 'strong';

const LEVELS: Record<Exclude<CompressLevel, 'lossless'>, { maxPx: number; quality: number }> = {
  balanced: { maxPx: 2000, quality: 0.72 },
  strong: { maxPx: 1300, quality: 0.55 },
};

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/**
 * Makes the file smaller. "Lossless" only rewrites the file structure;
 * the other levels also shrink and re-encode large pictures. Text and
 * vector graphics are never touched, so text stays sharp and selectable.
 */
export async function compress(source: Source, level: CompressLevel, onProgress?: (done: number, total: number) => void) {
  const pdf = await lib();
  const { PDFName, PDFRawStream, PDFNumber, PDFArray } = pdf;
  const doc = await loadPdf(source);
  if (level !== 'lossless') {
    const { maxPx, quality } = LEVELS[level];
    const ctx = doc.context;
    const images = ctx
      .enumerateIndirectObjects()
      .filter(([, o]) => o instanceof PDFRawStream && o.dict.get(PDFName.of('Subtype')) === PDFName.of('Image')) as [PDFRef, RawStream][];
    const num = (d: PDFDict, k: string) => {
      const v = d.lookup(PDFName.of(k));
      return v instanceof PDFNumber ? v.asNumber() : NaN;
    };
    // Only colour spaces the browser can decode and redraw faithfully.
    const channels = (d: PDFDict) => {
      const cs = d.lookup(PDFName.of('ColorSpace'));
      if (cs === PDFName.of('DeviceRGB')) return 3;
      if (cs === PDFName.of('DeviceGray')) return 1;
      if (cs instanceof PDFArray && cs.lookup(0) === PDFName.of('ICCBased')) {
        const icc = cs.lookup(1);
        const n = icc instanceof PDFRawStream ? icc.dict.lookup(PDFName.of('N')) : undefined;
        return n instanceof PDFNumber && (n.asNumber() === 3 || n.asNumber() === 1) ? n.asNumber() : 0;
      }
      return 0;
    };
    let done = 0;
    for (const [ref, img] of images) {
      onProgress?.(done++, images.length);
      const d = img.dict;
      const w = num(d, 'Width');
      const h = num(d, 'Height');
      const filter = d.lookup(PDFName.of('Filter'));
      const f = filter instanceof PDFArray && filter.size() === 1 ? filter.lookup(0) : filter;
      const n = channels(d);
      if (!n || !(w * h > 200 * 200) || w * h > 50e6) continue;
      if (d.has(PDFName.of('ImageMask')) || d.has(PDFName.of('Decode')) || d.has(PDFName.of('Mask'))) continue;
      try {
        let bmp: ImageBitmap;
        if (f === PDFName.of('DCTDecode')) {
          if (d.has(PDFName.of('DecodeParms'))) continue;
          bmp = await createImageBitmap(new Blob([img.contents as BlobPart], { type: 'image/jpeg' }));
        } else if (f === PDFName.of('FlateDecode')) {
          if (d.has(PDFName.of('DecodeParms')) || num(d, 'BitsPerComponent') !== 8) continue;
          const raw = await inflate(img.contents);
          if (raw.length < w * h * n) continue;
          const rgba = new Uint8ClampedArray(w * h * 4);
          for (let i = 0, j = 0; i < w * h; i++, j += n) {
            rgba[i * 4] = raw[j];
            rgba[i * 4 + 1] = raw[n === 3 ? j + 1 : j];
            rgba[i * 4 + 2] = raw[n === 3 ? j + 2 : j];
            rgba[i * 4 + 3] = 255;
          }
          bmp = await createImageBitmap(new ImageData(rgba, w, h));
        } else continue;
        const k = Math.min(1, maxPx / Math.max(w, h));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(w * k));
        c.height = Math.max(1, Math.round(h * k));
        const g = c.getContext('2d')!;
        g.imageSmoothingQuality = 'high';
        g.drawImage(bmp, 0, 0, c.width, c.height);
        bmp.close();
        const jpeg = await canvasBlob(c, 'image/jpeg', quality);
        c.width = c.height = 0;
        // Keep the original unless the new picture is clearly smaller.
        if (jpeg.length > img.contents.length * 0.85) continue;
        const nd = d.clone(ctx);
        nd.set(PDFName.of('Filter'), PDFName.of('DCTDecode'));
        nd.set(PDFName.of('Width'), PDFNumber.of(Math.round(w * k)));
        nd.set(PDFName.of('Height'), PDFNumber.of(Math.round(h * k)));
        nd.set(PDFName.of('BitsPerComponent'), PDFNumber.of(8));
        nd.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'));
        nd.set(PDFName.of('Length'), PDFNumber.of(jpeg.length));
        nd.delete(PDFName.of('DecodeParms'));
        ctx.assign(ref, PDFRawStream.of(nd, jpeg));
      } catch {
        // A picture the browser can't decode stays as it was.
      }
    }
    onProgress?.(images.length, images.length);
  }
  return doc.save({ useObjectStreams: true });
}

/* ------------------------------------------------- watermark, numbers, text */

export type Corner = 'tl' | 'tc' | 'tr' | 'bl' | 'bc' | 'br';

export interface StampText {
  text: string;
  at: Corner;
  size: number;
}

export interface Watermark {
  text: string;
  size: number;
  opacity: number;
  angle: number;
  color: string;
}

export interface StampOptions {
  watermark?: Watermark;
  /** Text at the edges. {page}, {pages}, {date} and {file} are filled in. */
  lines?: StampText[];
  /** Number given to the first page, for {page}. */
  startAt?: number;
  skipFirst?: boolean;
  fileName?: string;
}

const hex = (c: string): [number, number, number] => {
  const n = parseInt(c.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/**
 * Adds a watermark and text at the page edges. Positions are worked out on
 * the page as it is shown, so rotated pages come out the right way up.
 */
export async function stamp(source: Source, opts: StampOptions): Promise<Uint8Array> {
  const { StandardFonts, rgb, degrees } = await lib();
  const doc = await loadPdf(source);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const pages = doc.getPages();
  const total = pages.length;
  const date = new Date().toLocaleDateString();
  const margin = 28;

  // The built-in PDF fonts only cover Western European letters.
  const known = new Set(font.getCharacterSet());
  const check = (text: string) => {
    for (const ch of text) {
      if (!known.has(ch.codePointAt(0)!) && !/\s/.test(ch)) throw new Error(`"${ch}" can't be added yet: only Latin letters, numbers and common symbols are supported.`);
    }
  };
  if (opts.watermark) check(opts.watermark.text);
  opts.lines?.forEach((l) => check(l.text));

  pages.forEach((page, i) => {
    if (opts.skipFirst && i === 0) return;
    const box = page.getCropBox();
    const r = ((page.getRotation().angle % 360) + 360) % 360;
    const [vw, vh] = r === 90 || r === 270 ? [box.height, box.width] : [box.width, box.height];
    // From the page as shown (origin bottom left) to PDF space.
    const toPdf = (x: number, y: number): [number, number] => {
      if (r === 90) return [box.x + box.width - y, box.y + x];
      if (r === 180) return [box.x + box.width - x, box.y + box.height - y];
      if (r === 270) return [box.x + y, box.y + box.height - x];
      return [box.x + x, box.y + y];
    };
    const draw = (text: string, x: number, y: number, size: number, f: typeof font, angle: number, color: [number, number, number], opacity: number) => {
      const [px, py] = toPdf(x, y);
      page.drawText(text, { x: px, y: py, size, font: f, color: rgb(...color), opacity, rotate: degrees(angle + r) });
    };

    if (opts.watermark?.text.trim()) {
      const { text, size, opacity, angle, color } = opts.watermark;
      const tw = bold.widthOfTextAtSize(text, size);
      const cap = bold.heightAtSize(size, { descender: false });
      const a = (angle * Math.PI) / 180;
      const x = vw / 2 - (tw / 2) * Math.cos(a) + (cap / 2) * Math.sin(a);
      const y = vh / 2 - (tw / 2) * Math.sin(a) - (cap / 2) * Math.cos(a);
      draw(text, x, y, size, bold, angle, hex(color), opacity);
    }

    for (const line of opts.lines ?? []) {
      const n = (opts.startAt ?? 1) + i - (opts.skipFirst ? 1 : 0);
      const text = line.text
        .replaceAll('{page}', String(n))
        .replaceAll('{pages}', String(total - (opts.skipFirst ? 1 : 0) + (opts.startAt ?? 1) - 1))
        .replaceAll('{date}', date)
        .replaceAll('{file}', opts.fileName ?? '');
      if (!text.trim()) continue;
      const tw = font.widthOfTextAtSize(text, line.size);
      const x = line.at[1] === 'l' ? margin : line.at[1] === 'r' ? vw - margin - tw : (vw - tw) / 2;
      const y = line.at[0] === 'b' ? margin - line.size * 0.25 : vh - margin - line.size * 0.75;
      draw(text, x, y, line.size, font, 0, [0.25, 0.25, 0.28], 1);
    }
  });
  return doc.save({ useObjectStreams: true });
}

/* --------------------------------------------------------------- passwords */

export interface ProtectOptions {
  password: string;
  allowPrinting: boolean;
  allowCopying: boolean;
  allowEditing: boolean;
}

/** Locks the document with a password (AES-256). */
export async function protect(source: Source, opts: ProtectOptions): Promise<Uint8Array> {
  const doc = await loadPdf(source);
  // A separate random owner password, so the limits below can't be lifted
  // just by knowing the open password.
  const owner = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, '0')).join('');
  doc.encrypt({
    userPassword: opts.password,
    ownerPassword: owner,
    permissions: {
      printing: opts.allowPrinting ? 'highResolution' : false,
      copying: opts.allowCopying,
      contentAccessibility: true,
      modifying: opts.allowEditing,
      annotating: opts.allowEditing,
      fillingForms: true,
      documentAssembly: opts.allowEditing,
    },
  });
  return doc.save({ useObjectStreams: false });
}

/** Saves the document without its password (the password is needed to do this). */
export async function unlock(source: Source): Promise<Uint8Array> {
  const doc = await loadPdf(source);
  return doc.save({ useObjectStreams: true });
}
