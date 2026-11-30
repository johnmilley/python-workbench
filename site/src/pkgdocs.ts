// Short guides for popular packages, shown in the Packages window once the
// package is installed: what it's for, the few things to know, and examples
// that open as ready-to-run files (examples/<package>/<file>). Every example
// is run by test/pkgdocs.test.ts.

export interface Example { file: string; title: string; code: string; net?: boolean; gui?: boolean }
export interface PkgDoc { name: string; import: string; what: string; how: string[]; examples: Example[]; link: string }

/** PyPI's name normalization (PEP 503). */
export const norm = (name: string) => name.toLowerCase().replace(/[-_.]+/g, "-");

const NET = "# Needs Internet (the button at the top of the workbench).\n";

export const DOCS: PkgDoc[] = [
	{
		name: "requests", import: "requests", link: "https://requests.readthedocs.io",
		what: "Talks to websites and web APIs: ask for a page or for data, and get the answer back as text or JSON.",
		how: [
			"<code>requests.get(url)</code> sends a request and returns a response.",
			"<code>response.status_code</code> is 200 when it worked; <code>response.json()</code> turns JSON into dictionaries and lists; <code>response.text</code> is the raw text.",
			"<code>params={...}</code> adds <code>?key=value</code> to the address for you.",
		],
		examples: [
			{ file: "github_repo.py", title: "Get JSON from an API", net: true, code: `# Ask GitHub's API about a project and read the JSON it sends back.
${NET}import requests

response = requests.get("https://api.github.com/repos/python/cpython", timeout=20)
print("Status:", response.status_code)  # 200 means OK

data = response.json()  # JSON -> a dictionary
print("Project:", data["full_name"])
print("Stars:", data["stargazers_count"])
print("About:", data["description"])
` },
			{ file: "weather.py", title: "Query parameters: the weather now", net: true, code: `# Today's weather from Open-Meteo (a free API, no sign-up).
${NET}import requests

params = {
    "latitude": 48.85,  # Paris: try your own city
    "longitude": 2.35,
    "current": "temperature_2m,wind_speed_10m",
}
response = requests.get("https://api.open-meteo.com/v1/forecast", params=params, timeout=20)
response.raise_for_status()  # stop with an error if it didn't work

now = response.json()["current"]
print("Temperature:", now["temperature_2m"], "°C")
print("Wind:", now["wind_speed_10m"], "km/h")
` },
		],
	},
	{
		name: "numpy", import: "numpy", link: "https://numpy.org/doc/stable/user/absolute_beginners.html",
		what: "Fast arrays of numbers: do math on a whole list (or grid) of numbers at once, without writing loops.",
		how: [
			"<code>import numpy as np</code>, then <code>np.array([...])</code> makes an array.",
			"Arithmetic works on every item: <code>a + 5</code>, <code>a * 2</code>, <code>a ** 2</code>.",
			"<code>a.mean()</code>, <code>a.max()</code>, <code>a.sum()</code>; <code>a[a > 80]</code> picks items by a condition.",
		],
		examples: [
			{ file: "arrays.py", title: "Math on a whole array", code: `import numpy as np

scores = np.array([72, 85, 90, 64, 98])
print("Scores:  ", scores)
print("Plus 5:  ", scores + 5)  # every item at once, no loop
print("Average: ", scores.mean())
print("Highest: ", scores.max(), "at index", scores.argmax())
print("Over 80: ", scores[scores > 80])  # keep the items that pass a test
` },
			{ file: "grid.py", title: "Grids (2-D arrays)", code: `import numpy as np

grid = np.arange(1, 13).reshape(3, 4)  # the numbers 1-12 in 3 rows of 4
print(grid)
print("Shape:", grid.shape)
print("Row 0:", grid[0])
print("Column 2:", grid[:, 2])
print("Column sums:", grid.sum(axis=0))

table = np.outer(np.arange(1, 6), np.arange(1, 6))
print("Times table:")
print(table)
` },
		],
	},
	{
		name: "pandas", import: "pandas", link: "https://pandas.pydata.org/docs/user_guide/10min.html",
		what: "Tables of data (like a spreadsheet) in Python: load CSV files, filter rows, add columns, and summarize.",
		how: [
			"<code>import pandas as pd</code>; a table is a <code>DataFrame</code>, made from a dictionary of columns or <code>pd.read_csv(\"file.csv\")</code>.",
			"<code>df[\"col\"]</code> is a column; <code>df[df[\"score\"] &gt; 80]</code> keeps matching rows.",
			"<code>df.groupby(\"col\")</code> summarizes by group; <code>df.to_csv(...)</code> saves.",
		],
		examples: [
			{ file: "table.py", title: "A table, filtered and grouped", code: `import pandas as pd

df = pd.DataFrame({
    "name": ["Ada", "Grace", "Alan", "Linus"],
    "language": ["Python", "COBOL", "Python", "C"],
    "score": [91, 78, 85, 88],
})
print(df)
print()
print("Average score:", df["score"].mean())
print()
print("Scores over 80:")
print(df[df["score"] > 80])
print()
print("Average by language:")
print(df.groupby("language")["score"].mean())
` },
			{ file: "csv_files.py", title: "Read and write CSV files", code: `import pandas as pd

# Write a small CSV file (it shows up in Files), then read it back.
with open("weather.csv", "w") as f:
    f.write("day,high,low\\nMon,21,12\\nTue,24,14\\nWed,19,11\\nThu,26,15\\n")

df = pd.read_csv("weather.csv")
df["range"] = df["high"] - df["low"]  # a new column, computed from others
print(df)
print()
print("Warmest day:", df.loc[df["high"].idxmax(), "day"])

df.to_csv("weather_with_range.csv", index=False)
print("Saved weather_with_range.csv")
` },
		],
	},
	{
		name: "matplotlib", import: "matplotlib", link: "https://matplotlib.org/stable/tutorials/pyplot.html",
		what: "Charts and graphs: line, bar, scatter, pie and more. They open in a window here, and can be saved as images.",
		how: [
			"<code>import matplotlib.pyplot as plt</code>, draw with <code>plt.plot(x, y)</code>, <code>plt.bar(...)</code>, <code>plt.scatter(...)</code>.",
			"Label it: <code>plt.title</code>, <code>plt.xlabel</code>, <code>plt.ylabel</code>.",
			"<code>plt.savefig(\"chart.png\")</code> saves it; <code>plt.show()</code> opens the window (close it to end the program).",
			"The first run takes a while: matplotlib sets itself up. (It comes from Alpine Linux: PyPI has no build of it for this system.)",
		],
		examples: [
			{ file: "line_chart.py", title: "A line chart", gui: true, code: `import matplotlib.pyplot as plt

years = [2019, 2020, 2021, 2022, 2023]
students = [120, 135, 160, 158, 190]

plt.plot(years, students, marker="o")
plt.title("Students per year")
plt.xlabel("Year")
plt.ylabel("Students")
plt.grid(True)

plt.savefig("students.png")  # saved next to this file
plt.show()  # opens a window
` },
			{ file: "bar_chart.py", title: "A bar chart", gui: true, code: `import matplotlib.pyplot as plt

fruit = ["apples", "bananas", "cherries", "dates"]
sold = [23, 17, 35, 9]

plt.bar(fruit, sold, color=["tomato", "gold", "crimson", "peru"])
plt.title("Fruit sold today")
plt.ylabel("Boxes")
plt.show()
` },
		],
	},
	{
		name: "pygame", import: "pygame", link: "https://www.pygame.org/docs/tut/newbieguide.html",
		what: "Games and animations: a window you draw into many times a second, with the keyboard and mouse as input.",
		how: [
			"<code>pygame.display.set_mode((w, h))</code> opens the window.",
			"A game is a loop: handle events (<code>pygame.event.get()</code>), move things, draw (<code>screen.fill</code>, <code>pygame.draw.circle</code>…), then <code>pygame.display.flip()</code> to show the frame.",
			"<code>clock.tick(60)</code> keeps it at 60 frames a second. Click the window to give it the keyboard. No sound here.",
		],
		examples: [
			{ file: "bounce.py", title: "A bouncing ball", gui: true, code: `# A ball bounces around the window. Close the window to stop.
import pygame

pygame.init()
screen = pygame.display.set_mode((480, 320))
pygame.display.set_caption("Bouncing ball")
clock = pygame.time.Clock()

x, y = 240, 160  # where the ball is
dx, dy = 4, 3  # how far it moves each frame

running = True
while running:
    for event in pygame.event.get():
        if event.type == pygame.QUIT:  # the window's close button
            running = False

    x += dx
    y += dy
    if x < 20 or x > 460:
        dx = -dx  # bounce off the sides
    if y < 20 or y > 300:
        dy = -dy  # bounce off the top and bottom

    screen.fill("navy")
    pygame.draw.circle(screen, "gold", (x, y), 20)
    pygame.display.flip()  # show what was drawn
    clock.tick(60)  # 60 frames a second

pygame.quit()
` },
			{ file: "arrow_keys.py", title: "Move with the arrow keys", gui: true, code: `# Move the square with the arrow keys (click the window first).
import pygame

pygame.init()
screen = pygame.display.set_mode((480, 320))
pygame.display.set_caption("Arrow keys")
clock = pygame.time.Clock()
font = pygame.font.Font(None, 28)
player = pygame.Rect(220, 140, 40, 40)

running = True
while running:
    for event in pygame.event.get():
        if event.type == pygame.QUIT:
            running = False

    keys = pygame.key.get_pressed()
    if keys[pygame.K_LEFT]:
        player.x -= 5
    if keys[pygame.K_RIGHT]:
        player.x += 5
    if keys[pygame.K_UP]:
        player.y -= 5
    if keys[pygame.K_DOWN]:
        player.y += 5
    player.clamp_ip(screen.get_rect())  # stay inside the window

    screen.fill("darkgreen")
    pygame.draw.rect(screen, "white", player)
    label = font.render(f"x={player.x}  y={player.y}", True, "white")
    screen.blit(label, (10, 10))
    pygame.display.flip()
    clock.tick(60)

pygame.quit()
` },
		],
	},
	{
		name: "pillow", import: "PIL", link: "https://pillow.readthedocs.io/en/stable/handbook/tutorial.html",
		what: "Makes and edits images: draw shapes and text, resize, rotate, change colors, and save PNG or JPEG files.",
		how: [
			"Installed as <code>pillow</code>, imported as <code>PIL</code>: <code>from PIL import Image</code>.",
			"<code>Image.new(\"RGB\", (w, h), color)</code> makes one; <code>Image.open(\"file.png\")</code> opens one.",
			"<code>ImageDraw.Draw(img)</code> draws on it; <code>img.save(\"out.png\")</code> saves.",
			"To see it, show it in a tkinter window (second example).",
		],
		examples: [
			{ file: "draw.py", title: "Draw a picture and save it", code: `from PIL import Image, ImageDraw

img = Image.new("RGB", (300, 200), "skyblue")
draw = ImageDraw.Draw(img)
draw.ellipse((210, 20, 270, 80), fill="yellow")  # the sun: (left, top, right, bottom)
draw.rectangle((0, 150, 300, 200), fill="forestgreen")  # grass
draw.text((10, 10), "Hello, Pillow!", fill="black")

img.save("picture.png")  # it shows up in Files
print("Saved picture.png, size", img.size)

small = img.resize((150, 100)).rotate(15, expand=True)
small.convert("L").save("picture_small_gray.png")  # "L" = shades of gray
print("Saved picture_small_gray.png")
` },
			{ file: "show.py", title: "Show an image in a window", gui: true, code: `import tkinter as tk
from PIL import Image, ImageDraw, ImageTk

img = Image.new("RGB", (320, 220), "white")
draw = ImageDraw.Draw(img)
for i in range(10):
    draw.ellipse((i * 25, i * 15, i * 25 + 80, i * 15 + 80), outline=(25 * i, 80, 255 - 25 * i), width=3)

root = tk.Tk()
root.title("My picture")
photo = ImageTk.PhotoImage(img)  # Pillow image -> something tkinter can show
tk.Label(root, image=photo).pack()
root.mainloop()
` },
		],
	},
	{
		name: "rich", import: "rich", link: "https://rich.readthedocs.io/en/latest/introduction.html",
		what: "Beautiful terminal output: colors and styles, tables, progress bars, and nicely printed data.",
		how: [
			"<code>from rich import print</code>, then mark up text: <code>print(\"[bold red]Hi[/]\")</code>.",
			"<code>Table</code> makes tables; <code>track(...)</code> wraps a loop with a progress bar.",
			"It also pretty-prints lists and dictionaries in color.",
		],
		examples: [
			{ file: "colors_and_tables.py", title: "Colors and a table", code: `from rich import print
from rich.table import Table

print("[bold magenta]Hello[/] from [green]rich[/]! :snake:")
print({"name": "Ada", "languages": ["Python", "C"], "year": 1843})

table = Table(title="Planets")
table.add_column("Planet", style="cyan")
table.add_column("Moons", justify="right")
table.add_row("Earth", "1")
table.add_row("Mars", "2")
table.add_row("Jupiter", "95")
print(table)
` },
			{ file: "progress.py", title: "A progress bar", code: `import time

from rich import print
from rich.progress import track

for step in track(range(30), description="Working..."):
    time.sleep(0.05)  # pretend to work

print("[green]Done![/]")
` },
		],
	},
	{
		name: "colorama", import: "colorama", link: "https://github.com/tartley/colorama#usage",
		what: "Colored text in the terminal, with names instead of escape codes.",
		how: [
			"<code>Fore</code> is the text color, <code>Back</code> the background, <code>Style</code> brightness.",
			"Add them to strings; <code>Style.RESET_ALL</code> goes back to normal.",
		],
		examples: [
			{ file: "colors.py", title: "Colored text", code: `from colorama import Back, Fore, Style

print(Fore.RED + "This is red." + Style.RESET_ALL)
print(Fore.GREEN + "This is green." + Style.RESET_ALL)
print(Back.YELLOW + Fore.BLACK + "Black on yellow." + Style.RESET_ALL)
print(Style.BRIGHT + Fore.BLUE + "Bright blue." + Style.RESET_ALL)

for color in ["RED", "YELLOW", "GREEN", "CYAN", "BLUE", "MAGENTA"]:
    print(getattr(Fore, color) + color, end=" ")
print(Style.RESET_ALL)
` },
		],
	},
	{
		name: "termcolor", import: "termcolor", link: "https://github.com/termcolor/termcolor#example",
		what: "Colored and bold text in the terminal, one function call at a time.",
		how: ["<code>colored(text, color)</code> returns colored text; <code>cprint(...)</code> prints it.", "Add <code>on_color=\"on_yellow\"</code> for a background, <code>attrs=[\"bold\"]</code> for styles."],
		examples: [
			{ file: "colors.py", title: "Colored text", code: `from termcolor import colored, cprint

print(colored("Hello", "red"), colored("World", "green"))
cprint("Warning!", "yellow", attrs=["bold"])
cprint("Black on cyan", "black", on_color="on_cyan")
` },
		],
	},
	{
		name: "tabulate", import: "tabulate", link: "https://github.com/astanin/python-tabulate#usage",
		what: "Prints lists of rows as neat tables.",
		how: ["<code>tabulate(rows, headers=[...])</code> returns the table as text.", "<code>tablefmt=</code> picks a style: <code>\"grid\"</code>, <code>\"rounded_outline\"</code>, <code>\"github\"</code>…"],
		examples: [
			{ file: "table.py", title: "A table", code: `from tabulate import tabulate

rows = [
    ["Ada", "Python", 91],
    ["Grace", "COBOL", 78],
    ["Alan", "Python", 85],
]
print(tabulate(rows, headers=["Name", "Language", "Score"], tablefmt="rounded_outline"))
print()
print(tabulate(rows, headers=["Name", "Language", "Score"], tablefmt="github"))
` },
		],
	},
	{
		name: "pyfiglet", import: "pyfiglet", link: "https://github.com/pwaller/pyfiglet",
		what: "Big letters made of text characters (ASCII art banners).",
		how: ["<code>pyfiglet.figlet_format(\"Hi\")</code> returns the banner; <code>font=\"slant\"</code> picks a font.", "<code>pyfiglet.FigletFont.getFonts()</code> lists the fonts."],
		examples: [
			{ file: "banner.py", title: "Banners", code: `import pyfiglet

print(pyfiglet.figlet_format("Hello!"))
print(pyfiglet.figlet_format("Python", font="slant"))

fonts = pyfiglet.FigletFont.getFonts()
print(len(fonts), "fonts, for example:", sorted(fonts)[:8])
` },
		],
	},
	{
		name: "art", import: "art", link: "https://www.ascii-art.site",
		what: "ASCII art: text in big letters, and small pictures made of characters.",
		how: ["<code>text2art(\"Hi\")</code> makes big text (<code>font=</code> to change it).", "<code>art(\"coffee\")</code> is a one-line picture; <code>tprint</code> prints right away."],
		examples: [
			{ file: "ascii_art.py", title: "Big text and small pictures", code: `from art import art, text2art, tprint

print(text2art("Python"))
tprint("art", font="block")
print(art("coffee"), art("happy"), art("butterfly"))
` },
		],
	},
	{
		name: "emoji", import: "emoji", link: "https://carpedm20.github.io/emoji/docs/",
		what: "Emoji by name: turn :names: into emoji and back.",
		how: ["<code>emoji.emojize(\"I :red_heart: Python\")</code> puts emoji in.", "<code>emoji.demojize(text)</code> turns them back into names."],
		examples: [
			{ file: "emoji_names.py", title: "Names to emoji and back", code: `import emoji

text = emoji.emojize("Python is :thumbs_up: and :fire:")
print(text)
print(emoji.demojize(text))
print("Emoji in it:", emoji.emoji_count(text))
` },
		],
	},
	{
		name: "faker", import: "faker", link: "https://faker.readthedocs.io",
		what: "Makes up realistic fake data: names, addresses, emails, dates, text. Handy for testing programs.",
		how: ["<code>fake = Faker()</code>, then <code>fake.name()</code>, <code>fake.email()</code>, <code>fake.city()</code>…", "<code>Faker.seed(1)</code> gives the same data every run."],
		examples: [
			{ file: "fake_people.py", title: "Fake people", code: `from faker import Faker

Faker.seed(1)  # the same "random" people every time
fake = Faker()

for _ in range(5):
    print(f"{fake.name():22} {fake.email():30} {fake.city()}")
print()
print(fake.sentence())
` },
		],
	},
	{
		name: "tqdm", import: "tqdm", link: "https://tqdm.github.io",
		what: "A progress bar for any loop, by wrapping what it loops over.",
		how: ["<code>for x in tqdm(things):</code> instead of <code>for x in things:</code>.", "<code>desc=\"...\"</code> labels the bar."],
		examples: [
			{ file: "progress.py", title: "A progress bar", code: `import time

from tqdm import tqdm

total = 0
for n in tqdm(range(1, 101), desc="Adding"):
    total += n
    time.sleep(0.02)
print("Total:", total)
` },
		],
	},
	{
		name: "beautifulsoup4", import: "bs4", link: "https://www.crummy.com/software/BeautifulSoup/bs4/doc/",
		what: "Reads HTML (web pages) and finds things in it: headings, links, tables, text.",
		how: [
			"Installed as <code>beautifulsoup4</code>, imported as <code>bs4</code>: <code>from bs4 import BeautifulSoup</code>.",
			"<code>soup = BeautifulSoup(html, \"html.parser\")</code>, then <code>soup.find(\"h1\")</code>, <code>soup.find_all(\"a\")</code>, <code>.text</code>, <code>[\"href\"]</code>.",
			"Get pages with <code>requests</code> (second example).",
		],
		examples: [
			{ file: "parse_html.py", title: "Find things in HTML", code: `from bs4 import BeautifulSoup

html = """
<html><body>
  <h1>My Reading List</h1>
  <ul>
    <li><a href="https://docs.python.org">Python docs</a></li>
    <li><a href="https://pypi.org">PyPI</a></li>
  </ul>
  <p class="note">Updated weekly.</p>
</body></html>
"""
soup = BeautifulSoup(html, "html.parser")
print("Title:", soup.find("h1").text)
for link in soup.find_all("a"):
    print("-", link.text, "->", link["href"])
print("Note:", soup.find("p", class_="note").text)
` },
			{ file: "web_page.py", title: "Read a real web page", net: true, code: `# Fetch a page with requests, then pick it apart with Beautiful Soup.
${NET}import requests
from bs4 import BeautifulSoup

page = requests.get("https://example.com", timeout=20)
soup = BeautifulSoup(page.text, "html.parser")
print("Title:", soup.title.text)
print("Text:", soup.find("p").text.strip())
for link in soup.find_all("a"):
    print("Link:", link["href"])
` },
		],
	},
	{
		name: "sympy", import: "sympy", link: "https://docs.sympy.org/latest/tutorials/intro-tutorial/index.html",
		what: "Algebra with symbols, like on paper: solve equations, expand and factor, derivatives and integrals.",
		how: ["<code>x = symbols(\"x\")</code> makes a symbol; build expressions with it.", "<code>solve</code>, <code>expand</code>, <code>factor</code>, <code>diff</code>, <code>integrate</code>, <code>simplify</code>."],
		examples: [
			{ file: "algebra.py", title: "Solve, expand, differentiate", code: `from sympy import diff, expand, factor, integrate, solve, symbols

x = symbols("x")
print("Solve x**2 - 5x + 6 = 0:", solve(x**2 - 5 * x + 6, x))
print("Expand (x + 2)**3:", expand((x + 2) ** 3))
print("Factor x**2 - 9:", factor(x**2 - 9))
print("d/dx of x**3:", diff(x**3, x))
print("Integral of 2x:", integrate(2 * x, x))
` },
		],
	},
	{
		name: "pytest", import: "pytest", link: "https://docs.pytest.org/en/stable/getting-started.html",
		what: "Tests your code: write small test_ functions with assert, and pytest runs them all and reports what failed.",
		how: [
			"A test is a function named <code>test_...</code> that uses <code>assert</code>.",
			"In the Shell: <code>pytest</code> runs every <code>test_*.py</code> file; or end a file with <code>pytest.main([__file__])</code> and press Run.",
		],
		examples: [
			{ file: "test_shapes.py", title: "Tests for a function", code: `import pytest


def area(width, height):
    if width < 0 or height < 0:
        raise ValueError("sizes can't be negative")
    return width * height


def test_area():
    assert area(3, 4) == 12


def test_zero():
    assert area(0, 5) == 0


def test_negative():
    with pytest.raises(ValueError):
        area(-1, 2)


if __name__ == "__main__":
    pytest.main([__file__, "-v"])  # Run this file to run its tests
` },
		],
	},
	{
		name: "qrcode", import: "qrcode", link: "https://github.com/lincolnloop/python-qrcode",
		what: "Makes QR codes: printed in the terminal, or saved as an image (with pillow installed).",
		how: ["<code>qr = qrcode.QRCode(); qr.add_data(\"...\")</code>.", "<code>qr.print_ascii()</code> prints it; <code>qrcode.make(\"...\").save(\"qr.png\")</code> needs pillow."],
		examples: [
			{ file: "qr.py", title: "A QR code in the terminal", code: `import qrcode

qr = qrcode.QRCode(border=1)
qr.add_data("https://www.python.org")
qr.print_ascii(invert=True)  # scan it from the screen

try:
    qrcode.make("https://www.python.org").save("qr.png")
    print("Saved qr.png")
except ImportError:
    print("(Install pillow to save it as an image.)")
` },
		],
	},
	{
		name: "cowsay", import: "cowsay", link: "https://github.com/VaasuDevanS/cowsay-python",
		what: "A cow (or another character) says your message, in ASCII art.",
		how: ["<code>cowsay.cow(\"Hi\")</code> prints it; <code>cowsay.get_output_string(\"tux\", \"Hi\")</code> returns it.", "<code>cowsay.char_names</code> lists the characters."],
		examples: [
			{ file: "moo.py", title: "Talking animals", code: `import cowsay

cowsay.cow("Hello from Python!")
cowsay.tux("Linux says hi too.")
print("Characters:", ", ".join(cowsay.char_names))
` },
		],
	},
	{
		name: "pyyaml", import: "yaml", link: "https://pyyaml.org/wiki/PyYAMLDocumentation",
		what: "Reads and writes YAML, a friendly format for settings and data files.",
		how: ["Installed as <code>pyyaml</code>, imported as <code>yaml</code>.", "<code>yaml.safe_load(text)</code> gives dictionaries and lists; <code>yaml.safe_dump(data)</code> writes YAML."],
		examples: [
			{ file: "settings.py", title: "Read and write YAML", code: `import yaml

text = """
name: My Game
players: 2
levels:
  - forest
  - cave
  - castle
sound: true
"""
settings = yaml.safe_load(text)
print(settings)
print("Second level:", settings["levels"][1])

settings["players"] = 4
with open("settings.yaml", "w") as f:
    yaml.safe_dump(settings, f)
print(open("settings.yaml").read())
` },
		],
	},
];

const BY_NAME = new Map(DOCS.map((d) => [norm(d.name), d]));
export const docFor = (name: string) => BY_NAME.get(norm(name));
