"""turtle for the browser IDE.

Python's own turtle needs Tk and a desktop. This module has the same API for
the parts a first course uses (movement, pen, colors, fills, circles, dots,
stamps, text, several turtles, Screen) and draws in the IDE's Turtle panel: each
command goes to the page as one JSON line over vsock, and the page animates it.
It is found before the standard library's turtle via PYTHONPATH.
"""
import json
import math
import os
import socket
import time

__all__ = [
    "Turtle", "Pen", "RawTurtle", "Screen", "done", "mainloop", "exitonclick", "bye", "Terminator", "Vec2D",
]

_PORT = int(os.environ.get("IDE_TURTLE_PORT", "7100"))
_sock = None


def _send(**msg):
    global _sock
    if _sock is None:
        try:
            _sock = socket.socket(socket.AF_VSOCK, socket.SOCK_STREAM)
            _sock.connect((2, _PORT))
        except OSError:
            raise RuntimeError("turtle: the IDE's Turtle panel isn't available") from None
    _sock.sendall((json.dumps(msg, separators=(",", ":")) + "\n").encode())


class Terminator(Exception):
    pass


class Vec2D(tuple):
    def __new__(cls, x, y):
        return tuple.__new__(cls, (x, y))

    def __add__(self, o): return Vec2D(self[0] + o[0], self[1] + o[1])
    def __sub__(self, o): return Vec2D(self[0] - o[0], self[1] - o[1])
    def __abs__(self): return math.hypot(self[0], self[1])
    def __repr__(self): return "(%.2f,%.2f)" % self


_colormode = 1.0


def _css(*args):
    """A color from turtle's forms: "red", "#ff0000", (r, g, b) or r, g, b."""
    if len(args) == 1:
        args = args[0]
        if isinstance(args, str):
            return args
    r, g, b = args
    if _colormode == 1.0:
        r, g, b = (round(v * 255) for v in (r, g, b))
    for v in (r, g, b):
        if not 0 <= v <= 255:
            raise ValueError(f"bad color value {v} (colormode is {_colormode})")
    return "#%02x%02x%02x" % (int(r), int(g), int(b))


class _Screen:
    _instance = None

    def __init__(self):
        self._turtles = []
        self._bg = "white"
        self._delay = 10

    def bgcolor(self, *args):
        if not args:
            return self._bg
        self._bg = _css(*args)
        _send(op="bg", color=self._bg)

    def setup(self, width=600, height=600, startx=None, starty=None):
        _send(op="size", w=int(width) if width > 1 else 600, h=int(height) if height > 1 else 600)

    def screensize(self, canvwidth=None, canvheight=None, bg=None):
        if canvwidth:
            self.setup(canvwidth, canvheight or canvwidth)
        if bg:
            self.bgcolor(bg)

    def title(self, text):
        _send(op="title", text=str(text))

    def tracer(self, n=None, delay=None):
        _send(op="tracer", n=1 if n is None else int(n))

    def update(self):
        _send(op="update")

    def delay(self, ms=None):
        if ms is None:
            return self._delay
        self._delay = ms

    def colormode(self, mode=None):
        global _colormode
        if mode is None:
            return _colormode
        _colormode = 255 if mode == 255 else 1.0

    def clear(self):
        _send(op="clear", all=True)

    clearscreen = clear

    def reset(self):
        for t in self._turtles:
            t.reset()

    def turtles(self):
        return list(self._turtles)

    def window_width(self): return 600
    def window_height(self): return 600
    def mainloop(self): mainloop()
    done = mainloop
    def exitonclick(self): mainloop()
    def bye(self): pass
    def listen(self, *a): pass

    def _unsupported(self, *a, **k):
        print("turtle: keyboard and mouse events aren't supported in this IDE yet")

    onkey = onkeypress = onkeyrelease = onclick = onscreenclick = ontimer = _unsupported


def Screen():
    if _Screen._instance is None:
        _Screen._instance = _Screen()
        _send(op="reset")
    return _Screen._instance


class Turtle:
    _next = 0

    def __init__(self, shape="classic", visible=True):
        screen = Screen()
        Turtle._next += 1
        self._id = Turtle._next
        screen._turtles.append(self)
        self._x = self._y = 0.0
        self._heading = 0.0
        self._down = True
        self._pencolor = "black"
        self._fillcolor = "black"
        self._width = 1
        self._visible = visible
        self._shape = shape
        self._speed = 3
        self._fill = None
        self._show()

    # -- state the page sees
    def _show(self):
        _send(op="turtle", id=self._id, x=self._x, y=self._y, h=self._heading, v=self._visible, shape=self._shape,
              pen=self._pencolor, fill=self._fillcolor, speed=self._speed)

    def _goto(self, x, y):
        if self._down:
            _send(op="line", id=self._id, x0=self._x, y0=self._y, x1=x, y1=y, color=self._pencolor, w=self._width, speed=self._speed)
        else:
            _send(op="move", id=self._id, x=x, y=y, speed=self._speed)
        self._x, self._y = float(x), float(y)
        if self._fill is not None:
            self._fill.append([self._x, self._y])

    # -- movement
    def forward(self, distance):
        a = math.radians(self._heading)
        self._goto(self._x + distance * math.cos(a), self._y + distance * math.sin(a))

    def back(self, distance):
        self.forward(-distance)

    def right(self, angle):
        self.left(-angle)

    def left(self, angle):
        self._heading = (self._heading + angle) % 360
        _send(op="turn", id=self._id, h=self._heading, speed=self._speed)

    def goto(self, x, y=None):
        if y is None:
            x, y = x
        self._goto(x, y)

    def setx(self, x): self._goto(x, self._y)
    def sety(self, y): self._goto(self._x, y)

    def setheading(self, to_angle):
        self._heading = to_angle % 360
        _send(op="turn", id=self._id, h=self._heading, speed=self._speed)

    def home(self):
        self._goto(0, 0)
        self.setheading(0)

    def circle(self, radius, extent=None, steps=None):
        extent = 360 if extent is None else extent
        if steps is None:
            steps = max(4, int(min(11 + abs(radius) / 6.0, 59.0) * abs(extent) / 360) + 1)
        w = extent / steps
        w2 = 0.5 * w
        length = 2.0 * radius * math.sin(math.radians(w2))
        if radius < 0:
            length, w, w2 = -length, -w, -w2
        self._heading = (self._heading + w2) % 360
        for _ in range(steps):
            self.forward(length)
            self._heading = (self._heading + w) % 360
        self._heading = (self._heading - w2) % 360
        _send(op="turn", id=self._id, h=self._heading, speed=0)

    def dot(self, size=None, *color):
        size = size or max(self._width + 4, self._width * 2)
        _send(op="dot", x=self._x, y=self._y, size=size, color=_css(*color) if color else self._pencolor)

    def stamp(self):
        _send(op="stamp", id=self._id, x=self._x, y=self._y, h=self._heading, shape=self._shape, pen=self._pencolor, fill=self._fillcolor)
        return 0

    def write(self, arg, move=False, align="left", font=("Arial", 8, "normal")):
        name, size, style = (list(font) + ["Arial", 8, "normal"])[:3] if isinstance(font, tuple) else ("Arial", 8, "normal")
        _send(op="write", x=self._x, y=self._y, text=str(arg), align=align, font=[name, size, style], color=self._pencolor)

    # -- pen
    def penup(self): self._down = False
    def pendown(self): self._down = True
    def isdown(self): return self._down

    def pensize(self, width=None):
        if width is None:
            return self._width
        self._width = width

    def pencolor(self, *args):
        if not args:
            return self._pencolor
        self._pencolor = _css(*args)
        self._show()

    def fillcolor(self, *args):
        if not args:
            return self._fillcolor
        self._fillcolor = _css(*args)
        self._show()

    def color(self, *args):
        if not args:
            return self._pencolor, self._fillcolor
        if len(args) == 2:
            self._pencolor, self._fillcolor = _css(args[0]), _css(args[1])
        else:
            self._pencolor = self._fillcolor = _css(*args)
        self._show()

    def begin_fill(self):
        self._fill = [[self._x, self._y]]
        _send(op="begin_fill", id=self._id)

    def end_fill(self):
        if self._fill is not None:
            _send(op="end_fill", id=self._id, points=self._fill, color=self._fillcolor)
        self._fill = None

    def filling(self): return self._fill is not None

    def speed(self, s=None):
        names = {"fastest": 0, "fast": 10, "normal": 6, "slow": 3, "slowest": 1}
        if s is None:
            return self._speed
        s = names.get(s, s)
        self._speed = int(s) if 0 <= int(s) <= 10 else 0
        self._show()

    # -- visibility, shape
    def hideturtle(self): self._visible = False; self._show()
    def showturtle(self): self._visible = True; self._show()
    def isvisible(self): return self._visible

    def shape(self, name=None):
        if name is None:
            return self._shape
        self._shape = name
        self._show()

    def shapesize(self, *a, **k): pass
    turtlesize = shapesize

    # -- reading state
    def position(self): return Vec2D(self._x, self._y)
    pos = position
    def xcor(self): return self._x
    def ycor(self): return self._y
    def heading(self): return self._heading

    def towards(self, x, y=None):
        if y is None:
            x, y = x
        return math.degrees(math.atan2(y - self._y, x - self._x)) % 360

    def distance(self, x, y=None):
        if y is None:
            x, y = x
        return math.hypot(x - self._x, y - self._y)

    def clear(self):
        _send(op="clear", id=self._id)

    def reset(self):
        self.clear()
        self._x = self._y = 0.0
        self._heading = 0.0
        self._down = True
        self._pencolor = self._fillcolor = "black"
        self._width = 1
        self._show()

    def getscreen(self): return Screen()

    # the short names
    fd, bk, backward, rt, lt = forward, back, back, right, left
    setpos = setposition = goto
    seth = setheading
    pu = up = penup
    pd = down = pendown
    width = pensize
    ht, st = hideturtle, showturtle


Pen = RawTurtle = Turtle
_default = None


def _t():
    global _default
    if _default is None:
        _default = Turtle()
    return _default


def mainloop():
    """Nothing to wait for: the drawing stays in the Turtle panel."""
    if _sock is not None:
        _send(op="done")


done = exitonclick = mainloop


def bye():
    pass


# Module-level functions act on one default turtle (and the screen), like the real turtle.
_TURTLE_METHODS = [n for n in dir(Turtle) if not n.startswith("_") and callable(getattr(Turtle, n))]
_SCREEN_METHODS = ["bgcolor", "setup", "screensize", "title", "tracer", "update", "delay", "colormode",
                   "clearscreen", "window_width", "window_height", "listen", "onkey", "onkeypress",
                   "onkeyrelease", "onclick", "onscreenclick", "ontimer", "turtles"]


def _make(name, screen):
    def f(*args, **kwargs):
        target = Screen() if screen else _t()
        return getattr(target, name)(*args, **kwargs)
    f.__name__ = name
    return f


for _n in _TURTLE_METHODS:
    if _n not in ("clear", "reset"):
        globals()[_n] = _make(_n, False)
for _n in _SCREEN_METHODS:
    globals()[_n] = _make(_n, True)
clear = _make("clear", False)
reset = _make("reset", False)
__all__ += _TURTLE_METHODS + _SCREEN_METHODS
