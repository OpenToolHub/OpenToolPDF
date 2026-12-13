<p align="center">
  <img src="public/icon.svg" width="96" alt="OpenToolPDF logo" />
</p>

<h1 align="center">OpenToolPDF</h1>

<p align="center">
  A fast, private and good looking PDF viewer for the web, Windows, macOS and Linux.<br/>
  Free and open source.
</p>

<p align="center">
  <img src="docs/guide/sidebar.png" alt="OpenToolPDF viewing a document" width="900" />
</p>

OpenToolPDF is the first tool in the **OpenTools** family: open source
replacements for the closed, per seat tools organisations pay for every day.
Everything runs on your device. Files are never uploaded anywhere.

## Contents

- [Features at a glance](#features-at-a-glance)
- [Install](#install)
  - [Windows](#windows)
  - [macOS](#macos)
  - [Linux](#linux)
  - [Web app and phones](#web-app-and-phones)
- [User guide](#user-guide)
  - [Open documents](#open-documents)
  - [Move around a document](#move-around-a-document)
  - [Zoom and page layouts](#zoom-and-page-layouts)
  - [Find text](#find-text)
  - [Read comfortably](#read-comfortably)
  - [Annotate](#annotate)
  - [Edit text and pictures](#edit-text-and-pictures)
  - [Organise pages](#organise-pages)
  - [Merge PDFs](#merge-pdfs)
  - [Convert and optimise](#convert-and-optimise)
  - [Make scanned PDFs searchable](#make-scanned-pdfs-searchable)
  - [Pictures to PDF](#pictures-to-pdf)
  - [Save, print and document properties](#save-print-and-document-properties)
  - [On phones and tablets](#on-phones-and-tablets)
  - [Keyboard shortcuts](#keyboard-shortcuts)
  - [Updates](#updates)
- [For developers](#getting-started)

## Features at a glance

| Area | What you can do |
| --- | --- |
| **Reading** | Tabs, thumbnails and outline, find with highlights, zoom from 10% to 2500%, four page layouts, presentation mode, light and dark themes, night pages |
| **Annotate** | Highlight text, add text, draw freehand, place images, in any colour, saved into the PDF |
| **Edit** | Change the words of any line, delete a line, replace or delete pictures, right in the PDF |
| **Pages** | Reorder, rotate, delete, insert blank pages or pages from other PDFs, extract, split, merge |
| **Convert & optimise** | Compress, watermark, page numbers, header and footer, save pages as pictures, add or remove a password |
| **Scans** | Text recognition (OCR) makes scanned pages searchable and copyable, offline |
| **Pictures to PDF** | Turn photos, scans and screenshots into one PDF |
| **Everywhere** | Apps for Windows, macOS and Linux, an installable web app for phones and desktops, works offline, keyboard first |

## Install

### Windows

Download **OpenToolPDF-Setup-x.y.z.exe** from the [latest release](https://github.com/bhavkushwaha/OpenToolPDF/releases/latest) and run it.
It installs for your Windows account only, so it never needs admin rights, and it updates itself quietly whenever a new version is released.

> The installer isn't code signed yet, so Windows may show "Windows protected your PC". Click **More info → Run anyway**.

> Installed 0.2.2 or earlier "for all users" (in Program Files)? Uninstall it once from Windows Settings, then install the latest version. Updates stop asking for permission after that.

### macOS

1. Download the file for your Mac from the [latest release](https://github.com/bhavkushwaha/OpenToolPDF/releases/latest):
   - **OpenToolPDF-x.y.z-mac-arm64.dmg** for Apple silicon (M1 and newer).
   - **OpenToolPDF-x.y.z-mac-x64.dmg** for Intel Macs.

   Not sure which you have? Apple menu → **About This Mac**: "Chip: Apple M…" means Apple silicon, "Processor: Intel" means Intel.
2. Open the .dmg and drag **OpenToolPDF** into **Applications**.
3. The first time only: the app isn't signed with an Apple developer certificate yet, so macOS blocks it.
   - Open OpenToolPDF from Applications. When macOS says it can't verify the developer, click **Done** (or **Cancel**).
   - Open **System Settings → Privacy & Security**, scroll down to the message about OpenToolPDF, and click **Open Anyway**. Confirm with your password or Touch ID.
   - From then on it opens normally.

   On macOS 14 and older you can instead right-click (or Control-click) the app in Applications, choose **Open**, then **Open** again.
4. To make it your PDF app: right-click any PDF in Finder → **Get Info** → **Open with: OpenToolPDF** → **Change All…**.

The Mac app checks for new versions and shows a **Download** button when one is out. Download the new .dmg and drag it into Applications again to replace the old version.

### Linux

Two packages are on the [latest release](https://github.com/bhavkushwaha/OpenToolPDF/releases/latest), both for 64-bit Intel and AMD PCs (x86_64):

**Ubuntu, Debian, Linux Mint, Pop!_OS and other Debian-based systems: the .deb**

1. Download **OpenToolPDF-x.y.z-linux-amd64.deb**.
2. Double-click it to install with your software centre, or in a terminal:

   ```bash
   sudo apt install ./OpenToolPDF-*-linux-amd64.deb
   ```
3. Start **OpenToolPDF** from your apps menu, or run `opentoolpdf`. It is registered as a PDF viewer, so it appears under **Open With** for PDF files.

The .deb checks for new versions and shows a **Download** button when one is out; install the new .deb the same way. To uninstall: `sudo apt remove opentoolpdf`.

**Any other distribution: the AppImage**

1. Download **OpenToolPDF-x.y.z-linux-x86_64.AppImage**.
2. Make it executable: right-click → **Properties → Permissions → Allow executing file as program**, or in a terminal:

   ```bash
   chmod +x OpenToolPDF-*-linux-x86_64.AppImage
   ```
3. Double-click it, or run `./OpenToolPDF-*-linux-x86_64.AppImage`. No installation needed.

The AppImage updates itself like the Windows app. If it doesn't start, install FUSE 2 (`sudo apt install libfuse2` on Ubuntu 22.04, `libfuse2t64` on 24.04), which AppImages need.

### Web app and phones

Open the web app in your browser and install it:

- **Android (Chrome)**: menu ⋮ → **Install app** (or **Add to Home screen**). Afterwards you can share a PDF from any app to OpenToolPDF.
- **iPhone / iPad (Safari)**: Share button → **Add to Home Screen**.
- **Desktop (Chrome / Edge)**: the install icon at the right of the address bar.

The installed web app works offline and updates itself when a new version is deployed.

## User guide

Everything below works the same in the desktop apps (Windows, macOS, Linux) and the web app, unless a section says otherwise. Most actions are in the **More** menu (⋯, top right), and almost all of them have a keyboard shortcut.

<img src="docs/guide/menu.png" alt="The More menu" width="800" />

### Open documents

<img src="docs/guide/welcome.png" alt="Welcome screen" width="800" />

1. Click **Open a PDF**, press <kbd>Ctrl</kbd> + <kbd>O</kbd>, or drag one or more PDFs anywhere onto the window.
2. Not sure where to start? Click **Try a sample** for a short tour document.
3. Files you opened before are listed under **Recent** on the welcome screen. Each one reopens at the page and zoom where you left it.
4. In Windows you can also right-click a PDF → **Open with → OpenToolPDF**, or make it your default PDF app.
5. A password protected PDF asks for its password before it opens.

**Tabs.** Every document opens in its own tab. Click **+** in the tab bar to open another, click a tab to switch, and click its **×** to close it. Each tab keeps its own page, zoom and search.

<img src="docs/guide/tabs.png" alt="Two documents open in tabs" width="800" />

### Move around a document

<img src="docs/guide/sidebar.png" alt="Sidebar with page thumbnails" width="800" />

- **Scroll** with the mouse wheel or trackpad, or use <kbd>→</kbd> / <kbd>←</kbd>, <kbd>Page Down</kbd> / <kbd>Page Up</kbd>, <kbd>Home</kbd> and <kbd>End</kbd>.
- **Jump to a page**: type a number in the page box at the top and press <kbd>Enter</kbd>, or use the arrows beside it.
- **Sidebar**: the sidebar button (top left) or <kbd>Ctrl</kbd> + <kbd>B</kbd> shows it. **Pages** shows a thumbnail of every page; click one to go there.
- **Outline**: if the document has a table of contents, the **Outline** tab lists its chapters. Click a heading to jump to it, and use the arrows to expand or collapse sections.
- **Links** inside the PDF work: links to other pages jump there, and web links open in your browser.

<img src="docs/guide/outline.png" alt="Outline tab" width="800" />

### Zoom and page layouts

<img src="docs/guide/zoom.png" alt="Zoom menu" width="800" />

- Use **−** and **+** at the top, or <kbd>Ctrl</kbd> + <kbd>+</kbd> / <kbd>Ctrl</kbd> + <kbd>−</kbd>.
- Hold <kbd>Ctrl</kbd> and turn the mouse wheel (or pinch on a trackpad) to zoom around the pointer.
- Click the zoom level (for example **100%**) for **Fit to width**, **Fit to page**, **Automatic** or a fixed size. <kbd>Ctrl</kbd> + <kbd>0</kbd> fits the width.
- On a phone or tablet, pinch with two fingers to zoom around them.

**Page layouts.** In **More → Page layout** choose:

- **Continuous scroll**: pages one after another (the default).
- **Single page**: one page at a time; the wheel turns pages when the page fits on screen.
- **Two pages**: pages side by side, like a spread.
- **Book (cover on its own)**: the first page alone, then pairs, like a printed book.

<img src="docs/guide/layout.png" alt="Two pages layout" width="800" />

**Rotate** the view with the rotate button or <kbd>R</kbd>. This only changes how you see the pages; to rotate pages in the file itself, use [Organise pages](#organise-pages).

### Find text

<img src="docs/guide/search.png" alt="Find in document" width="800" />

1. Click the magnifier or press <kbd>Ctrl</kbd> + <kbd>F</kbd>.
2. Type what you're looking for. Every match is highlighted as you type, and the count shows which match you're on.
3. Press <kbd>Enter</kbd> for the next match and <kbd>Shift</kbd> + <kbd>Enter</kbd> for the previous one, or use the arrows.
4. **Aa** matches upper and lower case exactly. **ab** matches whole words only.
5. Press <kbd>Esc</kbd> to close the search bar.

Scanned documents have no text to find until you [make them searchable](#make-scanned-pdfs-searchable).

### Read comfortably

- **Light and dark theme**: the moon or sun button at the top switches the app between light and dark. It follows your system the first time.
- **Night pages**: the half-filled circle button (or **More → Night pages**) softens the page colours for reading in the dark.
- **Presentation mode**: **More → Presentation mode** or <kbd>F5</kbd> shows one page at a time on a black screen. Click, press <kbd>→</kbd> or <kbd>Space</kbd> to advance, <kbd>←</kbd> to go back, and <kbd>Esc</kbd> to stop.
- **Full screen**: **More → Full screen** or <kbd>F11</kbd>.

| Night pages | Presentation mode |
| --- | --- |
| <img src="docs/guide/night.png" alt="Night pages" width="400" /> | <img src="docs/guide/presentation.png" alt="Presentation mode" width="400" /> |

### Annotate

<img src="docs/guide/annotate.png" alt="Annotation toolbar with a highlight and a drawing" width="800" />

1. Click the pen button at the top, press <kbd>E</kbd>, or choose **More → Annotate**. The annotation toolbar appears over the page.
2. Pick a tool:
   - **Select and move** (arrow): click an annotation to select it, drag to move it, or drag its corners to resize it.
   - **Highlight text**: drag across text to highlight it.
   - **Add text**: click on the page and type.
   - **Draw**: draw freehand with the mouse, pen or finger. The slider sets the line thickness.
   - **Add an image**: pick a picture and place it on the page. Press the button again to add another.
3. Choose a colour from the swatches. Highlights have their own soft colours.
4. **Undo** (<kbd>Ctrl</kbd> + <kbd>Z</kbd>), **Redo** (<kbd>Ctrl</kbd> + <kbd>Y</kbd>), or **Delete** the selected annotation with the bin.
5. Click **×** (or press <kbd>E</kbd> or <kbd>Esc</kbd>) when you're done.
6. Annotations become part of the PDF when you **Save a copy** (<kbd>Ctrl</kbd> + <kbd>S</kbd>). OpenToolPDF warns you before closing a document with unsaved annotations.

### Edit text and pictures

Change what a PDF says, not just add notes on top of it.

1. Click the text cursor button at the top, or choose **More → Edit text & pictures**. The pages open in the editor.
2. **Change a line**: click a line of text, type the new words and press <kbd>Enter</kbd> (or click **Done**). <kbd>Esc</kbd> cancels. **Delete line** removes the line.
3. **Replace a picture**: click it, then **Replace…** and choose a PNG, JPEG, WebP, GIF or BMP. The new picture fits inside the old one's box and keeps its shape.
4. **Delete a picture**: click it, then **Delete** (or press <kbd>Delete</kbd>).
5. **Restore** puts back an original line or picture, and **Undo** (<kbd>Ctrl</kbd> + <kbd>Z</kbd>) steps back through your changes.
6. Click **Apply changes**, then **Save a copy** (<kbd>Ctrl</kbd> + <kbd>S</kbd>) to keep them.

The old words are taken out of the page, so they no longer show up in searches or when text is copied. New words use the closest standard font (Helvetica, Times or Courier) in the original size, weight and colour. Letters, numbers and common symbols of Western European languages are supported. Text and pictures inside reusable page templates (form XObjects) can't be edited yet; when a line's words can't be taken out, it is covered with the page colour instead.

### Organise pages

<img src="docs/guide/organise.png" alt="Organise pages with two pages selected" width="800" />

Open **More → Organise pages**. Every page is shown as a card.

1. **Select** pages by clicking them. <kbd>Ctrl</kbd> + click adds or removes one page, <kbd>Shift</kbd> + click selects a range, and <kbd>Ctrl</kbd> + <kbd>A</kbd> selects all.
2. **Reorder** by dragging pages, or with **Move earlier** / **Move later**.
3. **Rotate** the selected pages left or right.
4. **Delete** the selected pages with the bin.
5. **Insert** a blank page, or **add pages from another PDF**.
6. **Extract** the selected pages into a new PDF, or **Split** the document into several PDFs every N pages.
7. Click **Apply changes** to update the open document, or **Cancel** to leave it as it was. Then **Save a copy** to keep the result.

### Merge PDFs

<img src="docs/guide/merge.png" alt="Merge PDFs" width="800" />

1. Click **Merge PDFs** on the welcome screen, or **More → Merge PDFs…**.
2. Choose two or more PDFs. Their pages appear together, labelled with the file they came from.
3. Drag pages into the order you want, and remove any you don't need, exactly as in Organise pages.
4. Click **Merge**. The combined document opens in a new tab, ready to save.

### Convert and optimise

Open a document, then choose **More → Convert & optimise…**. The tools are listed on the left. Each one changes the open document; nothing is saved to disk until you choose **Save a copy**. The protected and picture copies are saved straight away.

#### Compress

<img src="docs/guide/compress.png" alt="Compress" width="800" />

1. Choose **Lossless** (tidies the file, nothing on the pages changes), **Balanced** (also shrinks large pictures, good for most documents) or **Smallest** (shrinks pictures further, photos may look softer).
2. Click **Compress**. You'll see the size before and after.
3. Click **Use the smaller file**, or **Save a copy** to save it directly. Text always stays sharp and selectable.

#### Watermark

<img src="docs/guide/watermark.png" alt="Watermark settings" width="800" />

1. Type the text, for example CONFIDENTIAL or DRAFT.
2. Set its size, opacity, angle and colour. The preview shows how it will look.
3. Click **Add watermark**. It's added across every page.

<img src="docs/guide/watermark-result.png" alt="A page with a watermark" width="800" />

#### Page numbers

<img src="docs/guide/page-numbers.png" alt="Page numbers" width="800" />

1. Pick a style: **1**, **Page 1** or **Page 1 of 9**.
2. Pick the position: top or bottom, on the left, centre or right.
3. Optionally set the first number, and skip the cover page.
4. Click **Add page numbers**.

#### Header and footer

<img src="docs/guide/header-footer.png" alt="Header and footer" width="800" />

1. Type a header, a footer, or both, and choose where each sits (left, centre or right).
2. Use these placeholders, which are filled in for every page: `{page}` page number, `{pages}` total pages, `{date}` today's date, `{file}` the file name.
3. Optionally skip the cover page, then click **Add header & footer**.

Watermarks, page numbers, headers and footers use a standard font that covers Latin letters. Other scripts show a clear message instead of wrong characters.

#### Save as pictures

<img src="docs/guide/save-as-pictures.png" alt="Save as pictures" width="800" />

1. Choose **PNG** (sharp, larger) or **JPEG** (smaller).
2. Choose **All pages** or only the current page.
3. Choose the quality: **Screen**, **Standard** or **Print**.
4. Click **Save pictures**. In the desktop app you choose a folder; in the browser each picture downloads.

#### Add or remove a password

<img src="docs/guide/password.png" alt="Add a password" width="800" />

1. Choose **Add a password**, type the password twice, and choose whether people may print, copy text or make changes.
2. Click **Save protected copy**. The copy is locked with AES-256 encryption; your open document stays as it is.
3. To remove a password, open the protected PDF with its password, then choose **Remove password** in the same window and save the unlocked copy.

Keep passwords safe: a forgotten password can't be recovered.

### Make scanned PDFs searchable

A scanned page is a picture of text, so it can't be searched, selected or copied. Text recognition (OCR) reads the words and lays them invisibly over the page. The page looks exactly the same.

<img src="docs/guide/scan-hint.png" alt="Banner offering to recognise text in a scan" width="800" />

1. Open a scanned PDF. OpenToolPDF notices it has no text and offers **Recognise text**. You can also open **More → Convert & optimise… → Make searchable** at any time.
2. Choose **Pages without text** (recommended) or **All pages**. The language is English for now.
3. Click **Recognise text**. A progress bar shows each page; it takes a few seconds per page and you can cancel at any time.
4. When it finishes you can search, select and copy the text. **Save a copy** to keep the searchable file.

<img src="docs/guide/ocr.png" alt="Make searchable" width="800" />

<img src="docs/guide/ocr-search.png" alt="Searching a recognised scan" width="800" />

Everything runs on your device. The desktop app includes the recognition engine. The web app downloads it once (about 6 MB) the first time you use it and then works offline.

### Pictures to PDF

<img src="docs/guide/pictures-to-pdf.png" alt="Pictures to PDF" width="800" />

1. Click **Pictures to PDF** on the welcome screen, or **More → Pictures to PDF…**.
2. Choose one or more pictures (PNG, JPEG, WebP, GIF or BMP). Photos keep their correct orientation.
3. Reorder them with the arrows, remove any with the bin, or **Add more pictures**.
4. Choose the page size: **A4**, **Letter**, or **Fit picture** (each page the size of its picture), and a margin.
5. Click **Create PDF**. It opens in a new tab, ready to save. Scanned pages can then be [made searchable](#make-scanned-pdfs-searchable).

### Save, print and document properties

- **Save a copy**: **More → Save a copy** or <kbd>Ctrl</kbd> + <kbd>S</kbd>. Annotations and page changes are included. The original file is never overwritten.
- **Print**: **More → Print** or <kbd>Ctrl</kbd> + <kbd>P</kbd>. The desktop app shows a preview where you choose the pages; the web app uses your browser's print window.
- **Document properties**: **More → Document properties** shows the title, author, dates, PDF version, page count and page size.

<img src="docs/guide/properties.png" alt="Document properties" width="800" />

### On phones and tablets

<img src="docs/guide/phone.png" alt="OpenToolPDF on a phone" width="300" />

- Install the web app as described in [Install](#web-app-and-phones). It works offline afterwards.
- Pinch with two fingers to zoom the document, and swipe to scroll.
- On Android, share a PDF from any app (mail, chat, files) to OpenToolPDF to open it.
- The toolbar adapts to small screens. Less common actions move into the **More** menu.

### Keyboard shortcuts

Press <kbd>?</kbd> at any time to see this list in the app. On a Mac, use <kbd>⌘ Command</kbd> wherever this list says <kbd>Ctrl</kbd>.

| Action | Shortcut |
| --- | --- |
| Open a file | <kbd>Ctrl</kbd> + <kbd>O</kbd> |
| Save a copy | <kbd>Ctrl</kbd> + <kbd>S</kbd> |
| Print | <kbd>Ctrl</kbd> + <kbd>P</kbd> |
| Find in document | <kbd>Ctrl</kbd> + <kbd>F</kbd> |
| Next / previous match | <kbd>Enter</kbd> / <kbd>Shift</kbd> + <kbd>Enter</kbd> |
| Zoom in / out | <kbd>Ctrl</kbd> + <kbd>+</kbd> / <kbd>Ctrl</kbd> + <kbd>−</kbd> |
| Zoom around the pointer | <kbd>Ctrl</kbd> + mouse wheel |
| Fit to width | <kbd>Ctrl</kbd> + <kbd>0</kbd> |
| Next / previous page | <kbd>→</kbd> / <kbd>←</kbd> |
| First / last page | <kbd>Home</kbd> / <kbd>End</kbd> |
| Toggle sidebar | <kbd>Ctrl</kbd> + <kbd>B</kbd> |
| Rotate view | <kbd>R</kbd> |
| Annotate | <kbd>E</kbd> |
| Undo / redo an annotation | <kbd>Ctrl</kbd> + <kbd>Z</kbd> / <kbd>Ctrl</kbd> + <kbd>Y</kbd> |
| Presentation mode | <kbd>F5</kbd> |
| Full screen | <kbd>F11</kbd> |
| Next / previous tab (desktop app) | <kbd>Ctrl</kbd> + <kbd>Tab</kbd> / <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Tab</kbd> |
| Close tab (desktop app) | <kbd>Ctrl</kbd> + <kbd>W</kbd> |
| Show shortcuts | <kbd>?</kbd> |

<img src="docs/guide/shortcuts.png" alt="Keyboard shortcuts window" width="800" />

### Updates

- **Windows app and Linux AppImage**: check for a new version when they start and every few hours, download it in the background, and install it the next time you restart the app. A small card offers **Restart now** when an update is ready. You can also choose **More → Check for updates**.
- **macOS app and Linux .deb**: check the same way and show a card with a **Download** button that opens the new release. Install it over the old version; your recent files and settings stay.
- **macOS and Linux get new versions with each major release** (1.0, 2.0, ...). Releases in between are for Windows and the web, so the macOS and Linux apps don't offer them.
- **Web app**: updates itself the next time you open it after a new version is published.

## Getting started

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
npm install          # installs dependencies and copies the PDF.js assets
npm run dev          # web app at http://localhost:5173
npm run desktop:dev  # desktop app with live reload
```

### Build

```bash
npm run build        # production web build in dist/ (host it on any static server)
npm run preview      # serve that build at http://localhost:4173 (offline mode and install work here)
npm run desktop      # build and launch the desktop app
npm run dist         # Windows installer in release/ (not published)
npm run dist:mac     # macOS .dmg files (run on a Mac)
npm run dist:linux   # Linux AppImage and .deb (run on Linux or WSL)
```

### Test

End-to-end tests open the production build in a browser and check the main flows: opening and searching, text recognition, compressing and passwords. They run on every pull request.

```bash
npm run build
npx playwright install chromium   # once
npm test
```

On Windows you can use the installed Edge instead of downloading a browser: `$env:PW_CHANNEL="msedge"; npm test`.

### User guide screenshots

The pictures in this README are taken automatically from the web build, so they can be refreshed after a UI change:

```bash
npm run build
npx vite preview --port 4173      # in a second terminal
node scripts/guide-shots.mjs      # writes docs/guide/*.png
```

## How it is built

One web code base, many shells:

```
src/                  React + TypeScript UI (shared by every platform)
  pdf/                PDF.js engine, viewer hook, printing, page tools and conversions
  platform/           the only place that knows which platform we run on
  components/         toolbar, sidebar, search, dialogs, welcome screen
electron/             desktop shell: window, native open/save dialogs, "Open with"
pwa/                  service worker for the installable web app (offline, updates, share target)
public/               icon, sample PDF, PDF.js and text recognition runtime assets
e2e/                  end-to-end tests (Playwright)
scripts/              asset copy, sample PDF generator, screenshot helpers
docs/                 user guide screenshots, release process and the Android plan
```

- **Rendering**: [Mozilla PDF.js](https://mozilla.github.io/pdf.js/), the engine inside Firefox.
- **Text recognition**: [Tesseract](https://github.com/tesseract-ocr/tesseract) through [tesseract.js](https://github.com/naptha/tesseract.js) (WebAssembly). The engine and English data ship with the desktop app; the web app downloads them the first time they're used, then keeps them for offline use.
- **Editing and conversions**: [pdf-lib](https://github.com/cantoo-scribe/pdf-lib) (the maintained fork with encryption support), loaded only when a page tool is used.
- **UI**: React 19, Vite, TypeScript, [Lucide](https://lucide.dev) icons. No UI framework, just one stylesheet with design tokens in `src/styles.css`.
- **Desktop**: Electron, packaged with electron-builder for Windows (NSIS installer), macOS (.dmg) and Linux (AppImage and .deb). The UI is served from a private `app://` scheme so it behaves exactly like the web build.
- **Android**: planned with Capacitor, reusing the same `dist/` build. See [docs/ANDROID.md](docs/ANDROID.md).

The UI never calls Electron or Capacitor directly. It talks to `src/platform/index.ts`,
so adding a platform means implementing one small interface.

## Roadmap

- [x] Web and desktop viewer
- [x] Windows installer with automatic updates
- [x] Tabs for several documents
- [x] Installable web app (PWA) for phones and desktops
- [x] Recent files, reopen at the last page, page layouts, presentation mode
- [x] Highlights, text notes, drawing and images saved into the PDF
- [x] Merge, split and reorder pages
- [x] Convert and optimise: compress, watermark, page numbers, headers and footers, pictures to and from PDF, passwords
- [x] Scanned PDFs made searchable with offline text recognition (OCR)
- [x] Polish: pinch to zoom on phones, keyboard-friendly dialogs, automatic tests
- [x] 1.0: stable release, with apps for Windows, macOS and Linux
- [x] Edit text and pictures in a PDF
- [ ] Later: form filling and signatures, editable text from scans, Android app

## Hosting the web app

Run `npm run build` and serve the `dist/` folder from any static host. It must be served over HTTPS, which installing and offline mode need.

## Releases

See [docs/RELEASING.md](docs/RELEASING.md) for how versions, branches, pull requests and releases work.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). PDF.js is licensed under Apache 2.0.
