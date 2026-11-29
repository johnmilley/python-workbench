"""Which turtle a Run gets.

Plain turtle programs draw in the IDE's Turtle panel (/opt/ide/lite/turtle.py,
found before the standard library's). Programs that need the real thing get
Python's own turtle on Tk, in a window: any that use tkinter, put a turtle on
their own canvas (RawTurtle, TurtleScreen, getcanvas), or react to keys, clicks
or timers. The program and the local modules it imports are checked.
"""
import ast
import os
import sys

LITE = "/opt/ide/lite"
NEEDS_TK = {
    "RawTurtle", "RawPen", "TurtleScreen", "ScrolledCanvas", "getcanvas", "getshapes",
    "onkey", "onkeypress", "onkeyrelease", "onclick", "onscreenclick", "onrelease", "ondrag", "ontimer", "listen",
    "textinput", "numinput", "register_shape", "addshape",
}


def _needs_tk(path, workdir, seen):
    if path in seen or len(seen) > 50:
        return False
    seen.add(path)
    try:
        with open(path, encoding="utf-8", errors="replace") as f:
            tree = ast.parse(f.read(), path)
    except (OSError, SyntaxError, ValueError):
        return False
    local = []
    star = any(isinstance(n, ast.ImportFrom) and n.module == "turtle" and any(a.name == "*" for a in n.names) for n in ast.walk(tree))
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            names = [a.name for a in node.names]
        elif isinstance(node, ast.ImportFrom) and node.module and not node.level:
            names = [node.module] + [f"{node.module}.{a.name}" for a in node.names]
            if node.module == "turtle" and any(a.name in NEEDS_TK for a in node.names):
                return True
        elif isinstance(node, ast.Attribute) and node.attr in NEEDS_TK:
            return True
        elif star and isinstance(node, ast.Name) and node.id in NEEDS_TK:
            return True
        else:
            continue
        for n in names:
            top = n.split(".")[0]
            if top in ("tkinter", "_tkinter", "Tkinter"):
                return True
            for cand in (os.path.join(workdir, top + ".py"), os.path.join(workdir, top, "__init__.py")):
                if os.path.isfile(cand):
                    local.append(cand)
    return any(_needs_tk(p, workdir, seen) for p in local)


def choose(prog, workdir):
    """Call once sys.path[0] is the program's folder. Returns "tk" or "panel"."""
    if os.environ.get("IDE_TURTLE") == "tk" or _needs_tk(prog, workdir, set()):
        return "tk"
    sys.path.insert(1, LITE)
    return "panel"
