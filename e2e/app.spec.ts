import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

/** A page photo made in the browser: a JPEG with large printed words, or noise like a photo. */
async function picture(page: Page, kind: 'text' | 'photo', words = ''): Promise<Buffer> {
  const base64 = await page.evaluate(
    ([kind, words]) => {
      const c = document.createElement('canvas');
      c.width = 1240;
      c.height = 1754;
      const g = c.getContext('2d')!;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, c.width, c.height);
      if (kind === 'text') {
        g.fillStyle = '#111';
        g.font = '64px Arial, sans-serif';
        words.split('\n').forEach((line, i) => g.fillText(line, 110, 260 + i * 120));
      } else {
        const img = g.createImageData(c.width, c.height);
        for (let i = 0; i < img.data.length; i += 4) {
          const p = i / 4;
          const x = p % c.width;
          const y = Math.floor(p / c.width);
          img.data[i] = (x * 255) / c.width;
          img.data[i + 1] = (y * 255) / c.height;
          img.data[i + 2] = Math.random() * 255;
          img.data[i + 3] = 255;
        }
        g.putImageData(img, 0, 0);
      }
      return c.toDataURL('image/jpeg', kind === 'text' ? 0.9 : 0.97).split(',')[1];
    },
    [kind, words] as const,
  );
  return Buffer.from(base64, 'base64');
}

/** Pictures to PDF from the welcome screen; the new PDF opens in a tab. */
async function pdfFromPicture(page: Page, image: Buffer) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Pictures to PDF' }).click();
  await (await chooser).setFiles({ name: 'page.jpg', mimeType: 'image/jpeg', buffer: image });
  await page.getByRole('button', { name: 'Create PDF' }).click();
  await expect(page.getByLabel('Page number')).toHaveValue('1');
}

async function openTools(page: Page) {
  await page.getByRole('button', { name: 'More' }).click();
  await page.getByText('Convert & optimise…').click();
  return page.getByRole('dialog', { name: 'Convert and optimise' });
}

async function find(page: Page, text: string) {
  // Ctrl+F does nothing until the document has loaded (it reloads after a tool runs).
  const box = page.getByLabel('Find in document');
  await expect(async () => {
    await page.keyboard.press('Control+f');
    await expect(box).toBeVisible({ timeout: 1000 });
  }).toPass();
  await box.fill(text);
  await expect(page.locator('.viewer-container:not(.inactive) .textLayer .highlight').first()).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('opens the sample and finds text', async ({ page }) => {
  await page.getByRole('button', { name: 'Try a sample' }).click();
  await expect(page.getByLabel('Page number')).toHaveValue('1');
  await find(page, 'keyboard');
});

test('makes a scanned page searchable', async ({ page }) => {
  await pdfFromPicture(page, await picture(page, 'text', 'Quarterly report\nThe harvest was plentiful'));
  await expect(page.getByText('This looks like a scanned document')).toBeVisible();
  await page.locator('.scan-hint').getByRole('button', { name: 'Recognise text' }).click();
  const tools = page.getByRole('dialog', { name: 'Convert and optimise' });
  await tools.getByRole('button', { name: 'Recognise text' }).click();
  await expect(page.getByRole('alert')).toContainText('Text found on 1 page', { timeout: 90_000 });
  await find(page, 'harvest');
});

test('compresses a large picture and protects the file with a password', async ({ page }) => {
  await pdfFromPicture(page, await picture(page, 'photo'));
  const tools = await openTools(page);

  await tools.getByRole('button', { name: 'Compress' }).first().click();
  await tools.locator('.modal-actions').getByRole('button', { name: 'Compress' }).click();
  await expect(tools.locator('.tool-result')).toContainText('% smaller');

  await tools.getByRole('button', { name: 'Add a password' }).click();
  const fields = tools.locator('input[type=password]');
  await fields.nth(0).fill('open sesame');
  await fields.nth(1).fill('open sesame');
  const download = page.waitForEvent('download');
  await tools.getByRole('button', { name: 'Save protected copy' }).click();
  const saved = await (await download).path();
  const bytes = await readFile(saved);
  expect(bytes.toString('latin1')).toContain('/Encrypt');

  // The protected copy asks for its password, and opens with it.
  await page.keyboard.press('Escape');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Open another PDF' }).click();
  await (await chooser).setFiles({ name: 'protected.pdf', mimeType: 'application/pdf', buffer: bytes });
  const ask = page.getByRole('dialog', { name: 'Password required' });
  await ask.getByLabel('Password').fill('open sesame');
  await ask.getByRole('button', { name: 'Unlock' }).click();
  await expect(ask).toBeHidden();
  await expect(page.getByRole('tab', { name: 'protected.pdf' })).toBeVisible();
});

/** All the text of a PDF, read with PDF.js. */
async function pdfText(bytes: Uint8Array): Promise<string> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  let out = '';
  for (let i = 1; i <= doc.numPages; i++) {
    const content = await (await doc.getPage(i)).getTextContent();
    out += content.items.map((it) => ('str' in it ? it.str : '')).join(' ') + '\n';
  }
  return out;
}

test('edits a line of text and replaces and deletes pictures', async ({ page, browser }) => {
  // A PDF made by Chromium: embedded fonts, and two pictures.
  const photo = (await picture(page, 'photo')).toString('base64');
  const maker = await browser.newPage();
  await maker.setContent(`
    <h1 style="font-family: Arial">Invoice 1042</h1>
    <p style="font-family: Georgia">Total due: 500 dollars</p>
    <p style="font-family: Arial">Thank you for your business.</p>
    <img id="a" src="data:image/jpeg;base64,${photo}" width="240" height="340">
    <img id="b" src="data:image/jpeg;base64,${photo}" width="120" height="170">`);
  const made = await maker.pdf({ format: 'A4' });
  await maker.close();

  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Open a PDF' }).click();
  await (await chooser).setFiles({ name: 'invoice.pdf', mimeType: 'application/pdf', buffer: made });
  await expect(page.getByLabel('Page number')).toHaveValue('1');

  await page.getByRole('button', { name: 'Edit text & pictures' }).click();
  const editor = page.getByRole('dialog', { name: 'Edit text and pictures' });
  await editor.getByRole('button', { name: 'Edit text: Total due: 500 dollars' }).click();
  await editor.getByLabel('Line text').fill('Total due: 750 dollars');
  await editor.getByLabel('Line text').press('Enter');
  await expect(editor.getByText('1 change')).toBeVisible();

  // Replace the first picture, delete the second.
  const pictures = editor.getByRole('button', { name: 'Picture', exact: true });
  await expect(pictures).toHaveCount(2);
  await pictures.first().click();
  const pick = page.waitForEvent('filechooser');
  await editor.getByRole('button', { name: 'Replace…' }).click();
  await (await pick).setFiles({ name: 'new.jpg', mimeType: 'image/jpeg', buffer: await picture(page, 'text', 'NEW') });
  await expect(editor.getByRole('button', { name: 'Replaced picture' })).toBeVisible();
  await pictures.last().click();
  await editor.getByRole('button', { name: 'Delete' }).click();
  await expect(editor.getByText('3 changes')).toBeVisible();

  await editor.getByRole('button', { name: 'Apply changes' }).click();
  await expect(editor).toBeHidden();
  await expect(page.getByRole('alert')).toContainText('3 changes made');
  await expect(page.locator('.viewer-container:not(.inactive) .textLayer')).toContainText('750 dollars');
  await find(page, '750');

  const download = page.waitForEvent('download');
  await page.keyboard.press('Control+s');
  const bytes = new Uint8Array(await readFile(await (await download).path()));
  const text = await pdfText(bytes);
  expect(text).toContain('Total due: 750 dollars');
  expect(text).not.toContain('500');
  expect(text).toContain('Invoice 1042');
  expect(text).toContain('Thank you for your business.');
  // One picture left, the new one: the old picture is no longer drawn.
  const { PDFDocument, PDFName, PDFArray, PDFRawStream, decodePDFRawStream } = await import('@cantoo/pdf-lib');
  const saved = await PDFDocument.load(bytes);
  const pg = saved.getPage(0);
  const contents = saved.context.lookup(pg.node.get(PDFName.of('Contents')));
  const streams = contents instanceof PDFArray ? contents.asArray().map((r) => saved.context.lookup(r)) : [contents];
  const drawn = streams
    .map((s) => (s instanceof PDFRawStream ? Buffer.from(decodePDFRawStream(s).decode()).toString('latin1') : ''))
    .join('\n')
    .match(/\/[^\s/]+ Do/g);
  expect(drawn).toHaveLength(1);
  expect(drawn![0]).toMatch(/OTPImage/);
});
