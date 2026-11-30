# Python Workbench

A Python workbench for a first programming course, in the browser. Real Python 3 runs on
real Linux on the student's own device ([unkernel](https://github.com/pithings/unkernel)),
with the tools a beginner needs around it. It's tool-based: no lessons, just a good place
to write, run, understand and debug programs.

| Tool | What it does |
| --- | --- |
| Files | Create, rename, delete, upload; download one file or everything as a .zip. Saved in the browser as you type, and, in Chrome and Edge, **also in a folder on the computer** (Documents, OneDrive…) kept in sync both ways. Files a program writes (or the Shell makes) show up here. |
| Editor | Python highlighting, autocomplete, auto-indent (4 spaces), bracket matching, comment toggling, find and replace, one tab per file. Split side by side or top and bottom, with a second file (or the same one). |
| Run | **F5**: runs the file in a real terminal, so `input()` just works. **Shift+F5** stops it. |
| Error helper | When a program crashes, its line turns red and a card explains the error in plain English with things to try (about 40 common errors and messages). The traceback starts at the student's code. |
| Checker | ruff checks as you type: undefined names, unused imports and variables, syntax errors, `== None`. Messages are reworded for beginners. |
| Format | **Shift+Alt+F**: ruff format (the standard Python style). |
| Step | **F6**: runs the program with a recorder, then steps through it forward and back: the current line, the call stack with each function's variables (changes highlighted, lists drawn as cells), return values, and the output so far. |
| Turtle | `import turtle` works and draws in the Turtle panel, animated (or Instant), and can be saved as an image. Same API as Python's turtle for what a first course uses. Programs that use tkinter, or keys, clicks and timers (`onkey`, `onclick`, `ontimer`, `RawTurtle` on a canvas…) get Python's own turtle in a real window instead. |
| Program windows | `import tkinter` works: a program's windows float over the workbench with the whole screen to use, with real mouse and keyboard input, and a taskbar button each. |
| Packages | Install from PyPI (or `pip install` in the Shell), in a few seconds: install and uninstall go through [uv](https://github.com/astral-sh/uv). Installed packages are remembered in the browser and put back on the next visit. matplotlib and pygame, which PyPI has no build of for this system, come from Alpine Linux instead (served by the site itself). The list groups packages by type and shows what each one needed underneath it, instead of mixing dependencies in; **Remove** takes those along when nothing else needs them. |
| Package guides | 31 popular packages in 9 groups (internet, numbers & data, charts & pictures, games & apps, terminal, fun with text, files, dates, testing & debugging), each with a short guide once installed: what it does, how it works, and 76 examples in all, built around real uses (an API call, a game, a spreadsheet, a certificate PDF, a quiz…), that open as ready-to-run files in `examples/<package>/`. `npm run test:docs` runs every one. |
| Shell | A Linux terminal in the files' folder, with GNU coreutils, grep, sed and find, and their man pages (`man ls`). |
| Python | The interactive interpreter. |

Every tool is a window: move it by its title bar, resize it by its edges, double-click the title (or drag it to the top
edge) to fill the screen, drag it to the left or right edge to fill that half. The taskbar shows and hides them, and
**Arrange** puts them back. The arrangement is kept in the browser. On a phone each window fills the screen and the
taskbar switches between them.

Also: light and dark themes, separate text sizes for the editor and the terminals.

## How it works

- The page boots Alpine Linux from a prebuilt disk (55 MB download) with Python 3, ruff, pip, uv and Tk,
  fresh on each visit, so updates never break a student's saved state.
- Student files live in the page (IndexedDB) and are mirrored into the guest's `~/work` both
  ways (`guest/sync.py`): edits go in as you type; files programs or the shell change come back.
- Run spawns `python3 guest/run.py FILE` on its own pty; Step uses `guest/pytrace.py`
  (`sys.settrace`, up to 2000 steps, `input()` still interactive).
- `guest/turtle.py` replaces the standard library's turtle (which needs Tk) and sends drawing
  commands over vsock to the page's canvas (`site/src/turtle.ts`).
- ruff runs in the guest on the editor's text for the checker and Format.
- tkinter: Tk draws to Xwayland (through xwayland-satellite) in the guest; [wland](https://github.com/pithings/wland)'s relay
  (`guest/ide-desktop.sh`) sends the windows to the page over vsock, and the page composites them in the
  layer over the whole desk, reading pixels from guest memory. `guest/idechoose.py` decides per Run whether turtle
  draws in the panel or uses Python's own on Tk. Mesa's libgallium is replaced by a symbol stub (Tk draws
  in software), which keeps LLVM off the disk.
- pip: `/etc/pip.conf` points at `http://pypi.lab/simple/`; the page answers by fetching from pypi.org
  (which allows cross-origin requests) and rewrites file links to `http://files.lab/`, served from
  files.pythonhosted.org and kept in the browser's Cache Storage (`site/src/net.ts`).

## Keeping students' files safe

Files live in the browser (IndexedDB; the page asks the browser to keep them even when space runs low). Browser
storage can still go: a cleared browser, a roaming profile reset at logout, another computer. So in Chrome and Edge,
**Also save to a folder…** at the bottom of Files links the workspace to a folder on the computer, both ways
(`site/src/folder.ts`): edits here are written there within a second; files changed, added or deleted in the folder
(another editor, a file copied in) come back within a few seconds; when a file differs on both sides at the start,
the newer one wins. On a school Windows machine, a folder in Documents or OneDrive follows the student to any
computer and gets backed up. The browser remembers the folder and asks once per visit to use it again
(**Reconnect**). Firefox and Safari don't have folder access: there, **Download everything** (.zip) is the copy.

## Internet (a relay)

A web page can't open network connections, so on its own Linux reaches only PyPI (through the page). For the rest
(`requests` to any site, `curl`, `apk add`, `git clone`), run a [Wisp](https://github.com/MercuryWorkshop/wisp-protocol)
relay and press **Internet** in the top bar:

```sh
npx -p @mercuryworkshop/wisp-js wisp-js-server     # listens on ws://localhost:5001/
```

unkernel then sends the VM's TCP connections to the relay over a WebSocket (`site/src/internet.ts`). It can be
switched on and off without restarting Linux, and the page reconnects on the next visit if it was on. The relay
reaches public addresses only (not the computer it runs on or its network, by default). It sees host names; HTTPS
stays end to end. Chrome may ask to let the page reach devices on the local network (the relay on localhost).
A school can run one relay for a class on a server, behind TLS (`wss://…`).

### In a Windows classroom

Each student, after logging in:

1. Opens a terminal (Windows Terminal or Command Prompt) and runs the relay, leaving it open:
   `npx -p @mercuryworkshop/wisp-js wisp-js-server` (needs [Node.js](https://nodejs.org); the first run downloads it).
2. Opens the workbench in Chrome or Edge, presses **Internet** → **Connect**, and allows the local network access
   prompt the first time.
3. Links **Also save to a folder…** to a folder in Documents or OneDrive the first time; afterwards it's one
   **Reconnect** click per visit.

Nothing else is installed: Python, the editor and Linux all run in the browser tab. Without step 1, everything but
internet access works.

## Building

Needs Node 22+ and Deno 2.

```sh
npm install
npm run build:all     # Alpine image, the disk (~1 min), the page → dist/
npm test              # headless checks of the guest side (sync, run, errors, step, turtle, ruff)
npm run serve         # http://localhost:8080
```

`.github/workflows/pages.yml` does the same and publishes to GitHub Pages.

## Limits

- The only internet inside is PyPI, for pip. Packages that need compiling install only if PyPI has a
  musllinux aarch64 wheel (pure-Python packages always work).
- Installed packages are put back after each page load (a few seconds; files come from the browser cache).
- Without a relay, the only internet is PyPI (see below).
- Desktop browsers with JSPI: Chrome/Edge 137+, Firefox 153+, Safari 27+. Phones get a
  single-column layout but are not the target.
