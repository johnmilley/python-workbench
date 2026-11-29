# Python Workbench

A Python workbench for a first programming course, in the browser. Real Python 3 runs on
real Linux on the student's own device ([unkernel](https://github.com/pithings/unkernel)),
with the tools a beginner needs around it. It's tool-based: no lessons, just a good place
to write, run, understand and debug programs.

| Tool | What it does |
| --- | --- |
| Files | Create, rename, delete, upload; download one file or everything as a .zip. Saved in the browser as you type. Files a program writes (or the Shell makes) show up here. |
| Editor | Python highlighting, autocomplete, auto-indent (4 spaces), bracket matching, comment toggling, find and replace, one tab per file. |
| Run | **F5**: runs the file in a real terminal, so `input()` just works. **Shift+F5** stops it. |
| Error helper | When a program crashes, its line turns red and a card explains the error in plain English with things to try (about 40 common errors and messages). The traceback starts at the student's code. |
| Checker | ruff checks as you type: undefined names, unused imports and variables, syntax errors, `== None`. Messages are reworded for beginners. |
| Format | **Shift+Alt+F**: ruff format (the standard Python style). |
| Step | **F6**: runs the program with a recorder, then steps through it forward and back: the current line, the call stack with each function's variables (changes highlighted, lists drawn as cells), return values, and the output so far. |
| Turtle | `import turtle` works and draws in the Turtle panel, animated (or Instant), and can be saved as an image. Same API as Python's turtle for what a first course uses. |
| Shell | A Linux terminal in the files' folder. |
| Python | The interactive interpreter. |

Also: light and dark themes, text size, resizable panels.

## How it works

- The page boots Alpine Linux from a prebuilt disk (23 MB download) with Python 3 and ruff,
  fresh on each visit, so updates never break a student's saved state.
- Student files live in the page (IndexedDB) and are mirrored into the guest's `~/work` both
  ways (`guest/sync.py`): edits go in as you type; files programs or the shell change come back.
- Run spawns `python3 guest/run.py FILE` on its own pty; Step uses `guest/pytrace.py`
  (`sys.settrace`, up to 2000 steps, `input()` still interactive).
- `guest/turtle.py` replaces the standard library's turtle (which needs Tk) and sends drawing
  commands over vsock to the page's canvas (`site/src/turtle.ts`).
- ruff runs in the guest on the editor's text for the checker and Format.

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

- Standard library only, and no internet inside (no `pip install`).
- Turtle: no keyboard or mouse events (`onkey`, `onclick`) yet.
- Desktop browsers with JSPI: Chrome/Edge 137+, Firefox 153+, Safari 27+. Phones get a
  single-column layout but are not the target.
