# Markdown Viewer

Reads markdown from folders on your computer, or from the web, in the browser. Nothing is uploaded: files are read on your machine.

- Browse and search folders of `.md`, `.markdown` and `.mdown` files
- Pages update when you save a file in your editor
- Highlighted code, [Mermaid](https://mermaid.js.org) diagrams, tables and task lists
- [Marp](https://marp.app) slide decks, for files with `marp: true` in their front matter
- Open markdown by address, including links to files on GitHub and gists
- Light and dark themes

## Browser support

| | Chrome, Edge, Arc, Brave | Other browsers |
| --- | --- | --- |
| Local folders | Yes | No: they lack the [File System Access API](https://developer.mozilla.org/docs/Web/API/Window/showDirectoryPicker) |
| Opening URLs | Yes | Should work, but the tests only cover Chromium |

## Run it

You need Node 24 and pnpm 10. With [mise](https://mise.jdx.dev), `mise install` sets up both.

```sh
pnpm install
pnpm dev
```

Then open the address it prints. To build and try the production version, which is what the tests cover:

```sh
pnpm build
pnpm preview
```

`dist/` is a static site and can be hosted anywhere that serves it over https from the top of a domain. Folder access does not work over plain http, except on `localhost`.

## Keyboard shortcuts

Press `?` in the app for the full list. On Windows and Linux, use Ctrl for ⌘.

| Keys | Action |
| --- | --- |
| ⌘ K | Search |
| O | Open a URL |
| ⌘ B | Show or hide the sidebar |
| ⌘ \ | Show or hide the contents |
| ⌘ ⇧ E | Go to the files, then use the arrow keys |
| Shift F10 | Rename, remove or ignore the selected item |

## Folders

**Permission.** The app asks to read a folder, never to change it. The browser may ask again after a restart: choose **Reconnect**.

**Ignored files.** `node_modules` and `.git` are ignored at any depth. Right-click a file to ignore it, or a folder at the top of the tree to edit its rules. Rules are [glob patterns](https://github.com/micromatch/picomatch#globbing-features) such as `drafts/**` or `**/draft-*`.

**What is stored.** The list of folders, their rules, recent URLs and settings stay in this browser. Removing a folder from the app does not touch its files.

## Security

Markdown can contain HTML, and this app can read your folders, so documents are not trusted:

1. All rendered HTML goes through [DOMPurify](https://github.com/cure53/DOMPurify) in `src/composables/sanitize.ts`. New ways of showing content must use it too.
2. Production builds have a content security policy, set in `vite.config.ts`, that blocks scripts from documents.
3. Slides are drawn in a shadow root, so their styles cannot change the app.

Documents can still load images from other https sites, which tells those sites that you opened the page.

## Development

```sh
pnpm exec playwright install chromium   # once
pnpm test                               # unit tests, then browser tests
pnpm test:unit
pnpm test:e2e slides                    # one file of browser tests
```

Browser tests run against a production build. They use a folder in the browser's private storage in place of the system folder picker, and no test reaches the network. To check by hand: the real folder picker, and reconnecting after a browser restart.

| Where | What |
| --- | --- |
| `src/stores/viewerStore.ts` | The open document. The page address decides what is open. |
| `src/stores/fileTreeStore.ts` | Scanning folders |
| `src/stores/searchStore.ts` | The search index |
| `src/composables/useMarkdown.ts` | Rendering pages |
| `src/composables/useDeck.ts` | Rendering slides |
