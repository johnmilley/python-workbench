// Short guides for popular packages, shown in the Packages window once the
// package is installed: what it's for, the few things to know, and examples
// that open as ready-to-run files (examples/<package>/<file>). Every example
// is run by test/pkgdocs.test.ts.

/** keys: what the test types into an interactive example (questionary). */
export interface Example { file: string; title: string; code: string; net?: boolean; gui?: boolean; keys?: string[] }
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

// ---- more examples for the guides above -------------------------------------------------------------
const MORE: Record<string, Example[]> = {
	requests: [
		{ file: "joke_api.py", title: "Send headers: ask for JSON", net: true, code: `# Some APIs answer in several formats: a header says which one we want.
${NET}import requests

response = requests.get(
    "https://icanhazdadjoke.com/",
    headers={"Accept": "application/json"},
    timeout=20,
)
print(response.json()["joke"])
` },
		{ file: "post_data.py", title: "Send data to a server (POST)", net: true, code: `# POST sends data to a server, as a form or an app does.
# JSONPlaceholder is a practice API: it answers like a real one (nothing is saved).
${NET}import requests

new_post = {"title": "My first post", "body": "Hello, world!", "userId": 1}
response = requests.post("https://jsonplaceholder.typicode.com/posts", json=new_post, timeout=20)

print("Status:", response.status_code)  # 201 means "created"
print("The server answered:", response.json())
` },
		{ file: "when_it_fails.py", title: "When things go wrong", net: true, code: `# Networks fail and pages go missing: check the status, and catch errors.
${NET}import requests

urls = [
    "https://api.github.com/repos/python/cpython",
    "https://api.github.com/repos/python/this-does-not-exist",
    "https://no-such-website.invalid/",
]
for url in urls:
    try:
        response = requests.get(url, timeout=10)
        if response.ok:
            print("OK      ", url)
        else:
            print("HTTP", response.status_code, url)  # 404 = not found
    except requests.exceptions.RequestException as error:
        print("FAILED  ", url, "-", type(error).__name__)
` },
	],
	beautifulsoup4: [
		{ file: "html_table.py", title: "Turn an HTML table into rows", code: `from bs4 import BeautifulSoup

html = """
<table id="scores">
  <tr><th>Name</th><th>Score</th></tr>
  <tr><td>Ada</td><td>91</td></tr>
  <tr><td>Grace</td><td>78</td></tr>
  <tr><td>Alan</td><td>85</td></tr>
</table>
"""
soup = BeautifulSoup(html, "html.parser")
rows = []
for tr in soup.find("table", id="scores").find_all("tr")[1:]:  # skip the header row
    name, score = [td.text for td in tr.find_all("td")]
    rows.append((name, int(score)))

print(rows)
best = max(rows, key=lambda row: row[1])
print("Best:", best[0], "with", best[1])
` },
	],
	numpy: [
		{ file: "dice.py", title: "Simulate 10,000 dice rolls", code: `import numpy as np

rng = np.random.default_rng(seed=1)  # the same "random" numbers each run
rolls = rng.integers(1, 7, size=10_000)  # 10,000 rolls of a die (1-6)

counts = np.bincount(rolls)[1:]  # how many 1s, 2s, ... 6s
for face, count in enumerate(counts, start=1):
    print(face, "#" * (count // 50), count)

two_dice = rng.integers(1, 7, size=10_000) + rng.integers(1, 7, size=10_000)
print("Most common total of two dice:", np.bincount(two_dice).argmax())
` },
		{ file: "temperatures.py", title: "Convert and summarize a week of data", code: `import numpy as np

celsius = np.array([12.5, 15.0, 17.2, 21.8, 19.4, 14.1, 11.0])
fahrenheit = celsius * 9 / 5 + 32  # the whole week at once

print("Fahrenheit:", np.round(fahrenheit, 1))
print("Average:   ", round(celsius.mean(), 1), "C")
print("Spread:    ", round(celsius.std(), 1), "C (standard deviation)")
print("Warm days: ", np.count_nonzero(celsius > 15))
print("Day-to-day changes:", np.round(np.diff(celsius), 1))
` },
	],
	pandas: [
		{ file: "sort_and_count.py", title: "Sort, count and describe", code: `import pandas as pd

df = pd.DataFrame({
    "student": ["Ada", "Grace", "Alan", "Linus", "Guido", "Ada"],
    "subject": ["math", "math", "science", "math", "science", "science"],
    "mark": [91, 78, 85, 88, 95, 82],
})
print(df.sort_values("mark", ascending=False))  # best marks first
print()
print(df["subject"].value_counts())  # how many of each
print()
print(df["mark"].describe())  # count, mean, min, max...
print()
print(df.groupby("student")["mark"].mean().round(1))  # each student's average
` },
		{ file: "missing_data.py", title: "Clean up missing and messy data", code: `import pandas as pd

# Real data has gaps: None and empty strings here.
df = pd.DataFrame({
    "name": ["Ada", "Grace", None, "Linus"],
    "age": ["36", "", "41", "28"],
    "city": ["London", "New York", "Paris", None],
})
print(df)
print()
print("Missing values per column:")
print(df.isna().sum())

clean = df.dropna(subset=["name"]).copy()  # drop rows with no name
clean["age"] = pd.to_numeric(clean["age"], errors="coerce")  # "" -> NaN, text -> numbers
clean["city"] = clean["city"].fillna("unknown")
print()
print(clean)
print("Average age:", clean["age"].mean())
` },
	],
	sympy: [
		{ file: "systems.py", title: "Solve two equations, and pretty printing", code: `from sympy import Eq, pprint, simplify, solve, sqrt, symbols

x, y = symbols("x y")
# Two equations at once: x + y = 10 and x - y = 2
print(solve([Eq(x + y, 10), Eq(x - y, 2)], [x, y]))

expr = (x**2 - 1) / (x - 1)
print("Simplified:", simplify(expr))

pprint(sqrt(x**2 + y**2) / 2)  # drawn like on paper
` },
	],
	matplotlib: [
		{ file: "scatter_trend.py", title: "Scatter plot with a trend line", gui: true, code: `import matplotlib.pyplot as plt
import numpy as np

hours = np.array([1, 2, 2.5, 3, 4, 4.5, 5, 6, 6.5, 7])
marks = np.array([52, 55, 61, 60, 68, 70, 74, 78, 83, 85])

slope, intercept = np.polyfit(hours, marks, 1)  # the best straight line
plt.scatter(hours, marks, label="students")
plt.plot(hours, slope * hours + intercept, color="red", label=f"trend: {slope:.1f} marks per hour")
plt.title("Study time and marks")
plt.xlabel("Hours studied")
plt.ylabel("Mark")
plt.legend()
plt.show()
` },
		{ file: "two_charts.py", title: "Two charts in one window", gui: true, code: `import matplotlib.pyplot as plt
import numpy as np

fig, (left, right) = plt.subplots(1, 2, figsize=(9, 4))

left.pie([45, 30, 15, 10], labels=["Python", "Java", "C", "Other"], autopct="%1.0f%%")
left.set_title("Favourite language")

heights = np.random.default_rng(2).normal(170, 8, 300)  # 300 made-up heights
right.hist(heights, bins=20, color="seagreen")
right.set_title("Heights (cm)")

fig.tight_layout()
plt.show()
` },
	],
	pillow: [
		{ file: "filters.py", title: "Filters and effects", code: `from PIL import Image, ImageDraw, ImageFilter, ImageOps

img = Image.new("RGB", (240, 160), "white")
draw = ImageDraw.Draw(img)
for i in range(0, 240, 20):
    draw.line((i, 0, 240 - i, 160), fill=(i, 100, 255 - i), width=4)
img.save("lines.png")

img.filter(ImageFilter.BLUR).save("lines_blur.png")
ImageOps.invert(img).save("lines_inverted.png")
ImageOps.mirror(img).save("lines_mirror.png")
img.convert("L").point(lambda v: 255 if v > 160 else 0).save("lines_black_white.png")
print("Saved 5 pictures: look in Files.")
` },
		{ file: "pixels.py", title: "Work with single pixels", code: `from PIL import Image

img = Image.new("RGB", (256, 256))
for x in range(256):
    for y in range(256):
        img.putpixel((x, y), (x, y, 128))  # red grows to the right, green downwards
img.save("gradient.png")

r, g, b = img.getpixel((200, 50))
print("The pixel at (200, 50) is red", r, "green", g, "blue", b)
print("Saved gradient.png")
` },
	],
	qrcode: [
		{ file: "wifi_qr.py", title: "A QR code that joins Wi-Fi", code: `# Phones understand this format: scanning it offers to join the network.
import qrcode

network, password = "SchoolGuest", "learn-python"
data = f"WIFI:T:WPA;S:{network};P:{password};;"

qr = qrcode.QRCode(border=1)
qr.add_data(data)
qr.print_ascii(invert=True)
` },
	],
	pygame: [
		{ file: "catch_game.py", title: "A small game: catch the falling blocks", gui: true, code: `# Move the basket with the arrow keys and catch the blocks. Click the window first.
import random

import pygame

pygame.init()
screen = pygame.display.set_mode((480, 360))
pygame.display.set_caption("Catch!")
clock = pygame.time.Clock()
font = pygame.font.Font(None, 32)

basket = pygame.Rect(200, 330, 80, 16)
block = pygame.Rect(random.randint(0, 460), 0, 20, 20)
score, missed = 0, 0

running = True
while running:
    for event in pygame.event.get():
        if event.type == pygame.QUIT:
            running = False

    keys = pygame.key.get_pressed()
    if keys[pygame.K_LEFT]:
        basket.x -= 7
    if keys[pygame.K_RIGHT]:
        basket.x += 7
    basket.clamp_ip(screen.get_rect())

    block.y += 4 + score // 5  # faster as the score goes up
    if block.colliderect(basket):
        score += 1
        block.topleft = (random.randint(0, 460), 0)
    elif block.top > 360:
        missed += 1
        block.topleft = (random.randint(0, 460), 0)

    screen.fill("black")
    pygame.draw.rect(screen, "orange", basket)
    pygame.draw.rect(screen, "deepskyblue", block)
    screen.blit(font.render(f"Score {score}   Missed {missed}", True, "white"), (10, 10))
    pygame.display.flip()
    clock.tick(60)

pygame.quit()
` },
		{ file: "paint.py", title: "Paint with the mouse", gui: true, code: `# Hold the mouse button to paint; press C to clear, 1-3 to change color.
import pygame

pygame.init()
screen = pygame.display.set_mode((480, 360))
pygame.display.set_caption("Paint")
screen.fill("white")
colors = {pygame.K_1: "black", pygame.K_2: "red", pygame.K_3: "blue"}
color = "black"

running = True
while running:
    for event in pygame.event.get():
        if event.type == pygame.QUIT:
            running = False
        elif event.type == pygame.KEYDOWN:
            if event.key == pygame.K_c:
                screen.fill("white")
            color = colors.get(event.key, color)

    if pygame.mouse.get_pressed()[0]:  # the left button is held down
        pygame.draw.circle(screen, color, pygame.mouse.get_pos(), 6)
    pygame.display.flip()

pygame.quit()
` },
	],
	rich: [
		{ file: "markdown_and_code.py", title: "Markdown and highlighted code", code: `from rich.console import Console
from rich.markdown import Markdown
from rich.syntax import Syntax

console = Console()
console.print(Markdown("""
# Notes
Python has **lists** and *dictionaries*:

- lists keep things in order
- dictionaries look things up by key
"""))

code = 'def greet(name):\\n    return f"Hello, {name}!"\\n\\nprint(greet("Ada"))\\n'
console.print(Syntax(code, "python", line_numbers=True))
` },
		{ file: "tree_and_panel.py", title: "Trees and panels", code: `from rich import print
from rich.panel import Panel
from rich.tree import Tree

tree = Tree("📁 project")
src = tree.add("📁 src")
src.add("🐍 main.py")
src.add("🐍 helpers.py")
tree.add("📄 README.md")
print(tree)

print(Panel("Saved 3 files.\\nNo errors.", title="Done", border_style="green", expand=False))
` },
	],
	colorama: [
		{ file: "status_messages.py", title: "OK / warning / error messages", code: `from colorama import Fore, Style


def ok(message):
    print(Fore.GREEN + "✔ " + message + Style.RESET_ALL)


def warn(message):
    print(Fore.YELLOW + "! " + message + Style.RESET_ALL)


def error(message):
    print(Fore.RED + Style.BRIGHT + "✘ " + message + Style.RESET_ALL)


ok("Loaded 12 students")
warn("2 students have no mark yet")
error("marks.csv: line 7 is not a number")
` },
	],
	termcolor: [
		{ file: "highlight_words.py", title: "Highlight words in a sentence", code: `from termcolor import colored

sentence = "the quick brown fox jumps over the lazy dog"
find = {"fox", "dog"}

words = [colored(word, "black", "on_yellow") if word in find else word for word in sentence.split()]
print(" ".join(words))
` },
	],
	tabulate: [
		{ file: "from_dicts.py", title: "Tables from dictionaries, with number formats", code: `from tabulate import tabulate

planets = [
    {"name": "Mercury", "distance (AU)": 0.387, "moons": 0},
    {"name": "Earth", "distance (AU)": 1.0, "moons": 1},
    {"name": "Jupiter", "distance (AU)": 5.2044, "moons": 95},
]
print(tabulate(planets, headers="keys", floatfmt=".2f", showindex=range(1, 4)))
` },
	],
	tqdm: [
		{ file: "manual_updates.py", title: "Update the bar yourself", code: `import time

from tqdm import tqdm

files = ["a.txt", "b.txt", "c.txt", "d.txt"]
with tqdm(total=len(files), desc="Copying", unit="file") as bar:
    for name in files:
        time.sleep(0.3)  # pretend to copy
        bar.set_postfix(file=name)
        bar.update(1)
print("All copied.")
` },
	],
	pyfiglet: [
		{ file: "font_gallery.py", title: "The same word in five fonts", code: `import pyfiglet

for font in ["standard", "slant", "banner3", "bubble", "digital"]:
    print(font + ":")
    print(pyfiglet.figlet_format("Hi!", font=font))
` },
	],
	art: [
		{ file: "random_font.py", title: "A random font each run", code: `from art import text2art

print(text2art("Python", font="random"))  # run it again for another one
` },
	],
	emoji: [
		{ file: "find_emoji.py", title: "Find and replace emoji", code: `import emoji

message = "Great job 👍 on the project 🎉! See you tomorrow 😀"
for found in emoji.emoji_list(message):
    print(found["emoji"], "at position", found["match_start"])

print(emoji.replace_emoji(message, replace="*"))
print(emoji.is_emoji("🐍"), emoji.is_emoji("x"))
` },
	],
	cowsay: [
		{ file: "everyone_talks.py", title: "Every character", code: `import cowsay

for name in cowsay.char_names:
    print(cowsay.get_output_string(name, f"I'm {name}!"))
` },
	],
	faker: [
		{ file: "class_list_csv.py", title: "Make a practice data file", code: `# A made-up class list with marks, to practise reading CSV files.
import csv
import random

from faker import Faker

Faker.seed(7)
random.seed(7)
fake = Faker()

with open("class_list.csv", "w", newline="") as f:
    writer = csv.writer(f)
    writer.writerow(["name", "email", "birthday", "mark"])
    for _ in range(20):
        writer.writerow([fake.name(), fake.email(), fake.date_of_birth(minimum_age=15, maximum_age=18), random.randint(40, 100)])

print(open("class_list.csv").read())
` },
		{ file: "other_countries.py", title: "Data from other countries", code: `from faker import Faker

Faker.seed(3)
for locale in ["fr_FR", "ja_JP", "es_MX", "de_DE"]:
    fake = Faker(locale)
    print(f"{locale}: {fake.name()}, {fake.city()}")
` },
	],
	pyyaml: [
		{ file: "game_save.py", title: "Save and load a game", code: `import yaml

game = {"player": "Ada", "level": 3, "lives": 2, "inventory": ["key", "map", "torch"]}
with open("savegame.yaml", "w") as f:
    yaml.safe_dump(game, f)
print("Saved:")
print(open("savegame.yaml").read())

with open("savegame.yaml") as f:
    loaded = yaml.safe_load(f)
print("Loaded:", loaded["player"], "on level", loaded["level"], "with", len(loaded["inventory"]), "items")
` },
	],
	pytest: [
		{ file: "test_many_cases.py", title: "Many cases, one test (parametrize)", code: `import pytest


def grade(mark):
    if mark >= 80:
        return "A"
    if mark >= 65:
        return "B"
    if mark >= 50:
        return "C"
    return "F"


@pytest.mark.parametrize("mark, expected", [(95, "A"), (80, "A"), (79, "B"), (65, "B"), (50, "C"), (49, "F"), (0, "F")])
def test_grade(mark, expected):
    assert grade(mark) == expected


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
` },
	],
};

// ---- more guides --------------------------------------------------------------------------------------
DOCS.push(
	{
		name: "scipy", import: "scipy", link: "https://docs.scipy.org/doc/scipy/tutorial/index.html",
		what: "Science and engineering math on top of numpy: statistics, finding the best value, integrals, and more.",
		how: [
			"Import the part you need: <code>from scipy import stats</code>, <code>optimize</code>, <code>integrate</code>.",
			"<code>stats.linregress(x, y)</code> fits a line; <code>stats.describe(data)</code> summarizes.",
			"<code>optimize.minimize_scalar(f)</code> finds where a function is smallest.",
		],
		examples: [
			{ file: "line_fit.py", title: "Fit a line and predict", code: `from scipy import stats

hours = [1, 2, 3, 4, 5, 6]
marks = [55, 61, 64, 70, 74, 81]

fit = stats.linregress(hours, marks)
print(f"mark = {fit.slope:.1f} x hours + {fit.intercept:.1f}")
print(f"How well it fits (r squared): {fit.rvalue**2:.3f}")
print("Predicted mark for 8 hours:", round(fit.slope * 8 + fit.intercept))
` },
			{ file: "best_value.py", title: "Find the best value", code: `from scipy import integrate, optimize


# A fence of 100 m makes a rectangle against a wall: which width gives the most area?
def minus_area(width):
    length = 100 - 2 * width
    return -(width * length)  # minimize the negative = maximize the area


best = optimize.minimize_scalar(minus_area, bounds=(0, 50), method="bounded")
print(f"Best width: {best.x:.1f} m, area: {-best.fun:.0f} m²")

area, _ = integrate.quad(lambda x: x**2, 0, 3)  # the area under x² from 0 to 3
print("Integral of x² from 0 to 3:", round(area, 3))
` },
		],
	},
	{
		name: "networkx", import: "networkx", link: "https://networkx.org/documentation/stable/tutorial.html",
		what: "Networks (graphs): things and the links between them, like friends, maps and routes, with ready-made algorithms.",
		how: [
			"<code>G = nx.Graph()</code>, then <code>G.add_edge(\"a\", \"b\")</code>; add <code>weight=</code> for distances.",
			"<code>nx.shortest_path(G, a, b)</code>, <code>G.degree</code>, <code>nx.connected_components(G)</code>…",
			"<code>nx.draw(G, with_labels=True)</code> draws it with matplotlib (install that too).",
		],
		examples: [
			{ file: "friends.py", title: "Who knows whom", code: `import networkx as nx

G = nx.Graph()
G.add_edges_from([
    ("Ada", "Grace"), ("Grace", "Alan"), ("Alan", "Linus"),
    ("Ada", "Guido"), ("Guido", "Linus"), ("Margaret", "Katherine"),
])
print("Ada's friends:", list(G.neighbors("Ada")))
print("Most friends:", max(G.degree, key=lambda pair: pair[1]))
print("From Ada to Linus:", " -> ".join(nx.shortest_path(G, "Ada", "Linus")))
print("Groups:", [sorted(group) for group in nx.connected_components(G)])
` },
			{ file: "routes.py", title: "Shortest route on a map, drawn", gui: true, code: `import networkx as nx

roads = [("Home", "School", 4), ("Home", "Park", 2), ("Park", "School", 1), ("School", "Library", 3), ("Park", "Library", 6)]
G = nx.Graph()
G.add_weighted_edges_from(roads)  # (from, to, km)

route = nx.shortest_path(G, "Home", "Library", weight="weight")
km = nx.shortest_path_length(G, "Home", "Library", weight="weight")
print("Shortest route:", " -> ".join(route), f"({km} km)")

try:
    import matplotlib.pyplot as plt

    pos = nx.spring_layout(G, seed=1)
    nx.draw(G, pos, with_labels=True, node_color="lightblue", node_size=1600)
    nx.draw_networkx_edge_labels(G, pos, edge_labels=nx.get_edge_attributes(G, "weight"))
    plt.show()
except ImportError:
    print("(Install matplotlib to see it drawn.)")
` },
		],
	},
	{
		name: "openpyxl", import: "openpyxl", link: "https://openpyxl.readthedocs.io/en/stable/tutorial.html",
		what: "Reads and writes Excel spreadsheets (.xlsx), formulas and formatting included.",
		how: [
			"<code>wb = Workbook()</code>, <code>ws = wb.active</code>, then <code>ws.append([...])</code> adds a row; <code>wb.save(\"file.xlsx\")</code>.",
			"<code>load_workbook(\"file.xlsx\")</code> opens one; <code>ws[\"B2\"].value</code> or <code>ws.iter_rows(values_only=True)</code> reads it.",
			"Download the .xlsx from Files to open it in Excel or Google Sheets.",
		],
		examples: [
			{ file: "make_spreadsheet.py", title: "Make a spreadsheet with a formula", code: `from openpyxl import Workbook
from openpyxl.styles import Font

wb = Workbook()
ws = wb.active
ws.title = "Marks"
ws.append(["Name", "Test 1", "Test 2", "Average"])
for cell in ws[1]:
    cell.font = Font(bold=True)

students = [("Ada", 91, 88), ("Grace", 78, 84), ("Alan", 85, 90)]
for row, (name, t1, t2) in enumerate(students, start=2):
    ws.append([name, t1, t2, f"=AVERAGE(B{row}:C{row})"])  # Excel works it out

wb.save("marks.xlsx")
print("Saved marks.xlsx: download it from Files to open it in Excel.")
` },
			{ file: "read_spreadsheet.py", title: "Read a spreadsheet", code: `from openpyxl import Workbook, load_workbook

# Make one to read (or upload your own .xlsx in Files).
wb = Workbook()
wb.active.append(["Item", "Price", "Qty"])
for item in [("Pencil", 0.5, 10), ("Notebook", 2.25, 3), ("Ruler", 1.1, 2)]:
    wb.active.append(item)
wb.save("shopping.xlsx")

ws = load_workbook("shopping.xlsx").active
total = 0
for item, price, qty in ws.iter_rows(min_row=2, values_only=True):
    print(f"{item:10} {qty} x {price:.2f} = {price * qty:.2f}")
    total += price * qty
print("Total:", round(total, 2))
` },
		],
	},
	{
		name: "fpdf2", import: "fpdf", link: "https://py-pdf.github.io/fpdf2/Tutorial.html",
		what: "Makes PDF files: text, shapes, tables and images, page by page.",
		how: [
			"Installed as <code>fpdf2</code>, imported as <code>fpdf</code>: <code>from fpdf import FPDF</code>.",
			"<code>pdf.add_page()</code>, <code>pdf.set_font(\"Helvetica\", size=12)</code>, <code>pdf.cell(...)</code> / <code>pdf.multi_cell(...)</code> write text; <code>pdf.output(\"file.pdf\")</code> saves.",
			"Download the PDF from Files to open it.",
		],
		examples: [
			{ file: "certificate.py", title: "A certificate", code: `from fpdf import FPDF

name = "Ada Lovelace"

pdf = FPDF(orientation="landscape")
pdf.add_page()
pdf.set_line_width(2)
pdf.rect(10, 10, 277, 190)  # a border
pdf.set_font("Helvetica", "B", 36)
pdf.cell(0, 50, "Certificate of Achievement", align="C", new_x="LMARGIN", new_y="NEXT")
pdf.set_font("Helvetica", "", 18)
pdf.cell(0, 12, "This certifies that", align="C", new_x="LMARGIN", new_y="NEXT")
pdf.set_font("Helvetica", "B", 30)
pdf.cell(0, 25, name, align="C", new_x="LMARGIN", new_y="NEXT")
pdf.set_font("Helvetica", "", 18)
pdf.cell(0, 12, "finished the Python course.", align="C")
pdf.output("certificate.pdf")
print("Saved certificate.pdf: download it from Files.")
` },
			{ file: "report_table.py", title: "A report with a table", code: `from fpdf import FPDF

rows = [("Name", "Mark", "Grade"), ("Ada", "91", "A"), ("Grace", "78", "B"), ("Alan", "85", "A")]

pdf = FPDF()
pdf.add_page()
pdf.set_font("Helvetica", "B", 20)
pdf.cell(0, 14, "Class report", new_x="LMARGIN", new_y="NEXT")
pdf.set_font("Helvetica", size=12)
with pdf.table() as table:
    for data_row in rows:
        row = table.row()
        for value in data_row:
            row.cell(value)
pdf.output("report.pdf")
print("Saved report.pdf")
` },
		],
	},
	{
		name: "markdown", import: "markdown", link: "https://python-markdown.github.io/",
		what: "Turns Markdown (the simple text format with # headings and **bold**) into HTML for web pages.",
		how: ["<code>markdown.markdown(text)</code> returns HTML.", "Extensions add more: <code>extensions=[\"tables\"]</code>."],
		examples: [
			{ file: "to_html.py", title: "Markdown to a web page", code: `import markdown

notes = """
# My Python notes

**Lists** keep things in order: \`[1, 2, 3]\`

| Type | Example |
|------|---------|
| int  | 42      |
| str  | "hi"    |
"""
html = markdown.markdown(notes, extensions=["tables"])
print(html)

with open("notes.html", "w") as f:
    f.write("<!doctype html><meta charset=utf-8><title>Notes</title>" + html)
print("Saved notes.html: download it from Files and open it in a browser.")
` },
		],
	},
	{
		name: "arrow", import: "arrow", link: "https://arrow.readthedocs.io/en/latest/guide.html",
		what: "Dates and times made friendly: now, time zones, adding days, and \"in 3 days\" wording.",
		how: [
			"<code>arrow.now()</code>, <code>arrow.get(\"2025-06-30\")</code>; <code>.shift(days=+7)</code> moves it.",
			"<code>.format(\"dddd D MMMM YYYY\")</code> writes it out; <code>.humanize()</code> says \"in 2 weeks\".",
			"<code>.to(\"Asia/Tokyo\")</code> changes the time zone.",
		],
		examples: [
			{ file: "dates.py", title: "Now, later, and in words", code: `import arrow

now = arrow.now()
print("Now:", now.format("dddd D MMMM YYYY, HH:mm"))

due = now.shift(days=+10)
print("Due:", due.format("ddd D MMM"), "-", due.humanize())

print("In Tokyo it is", now.to("Asia/Tokyo").format("HH:mm"))
print("In New York it is", now.to("America/New_York").format("HH:mm"))
` },
			{ file: "countdown.py", title: "Countdown to a date", code: `import arrow

today = arrow.now().floor("day")
year = today.year
event = arrow.get(f"{year}-12-25").replace(tzinfo=today.tzinfo)
if event < today:
    event = event.shift(years=1)

days = (event - today).days
print(f"{days} days until {event.format('D MMMM YYYY')} ({event.humanize(today)})")
print("That's", days // 7, "weeks and", days % 7, "days.")
` },
		],
	},
	{
		name: "questionary", import: "questionary", link: "https://questionary.readthedocs.io/en/stable/pages/quickstart.html",
		what: "Nice questions in the terminal: menus you choose from with the arrow keys, yes/no, checkboxes and text.",
		how: [
			"<code>questionary.select(\"Pick one\", choices=[...]).ask()</code> returns the choice.",
			"Also <code>text</code>, <code>confirm</code>, <code>checkbox</code>, <code>password</code>.",
			"Run it, then answer in the Output tab: arrow keys and Enter.",
		],
		examples: [
			{ file: "menu.py", title: "A menu, a question, a yes/no", keys: ["\u001b[B", "\r", "Ada\r", "y"], code: `import questionary

size = questionary.select("What size pizza?", choices=["Small", "Medium", "Large"]).ask()
name = questionary.text("Name for the order?").ask()
extra = questionary.confirm("Extra cheese?").ask()

print(f"{name}: a {size.lower()} pizza{' with extra cheese' if extra else ''}.")
` },
			{ file: "quiz.py", title: "A multiple-choice quiz", keys: ["\u001b[B", "\r", "\u001b[B", "\u001b[B", "\r"], code: `import questionary

questions = [
    ("What does len([1, 2, 3]) give?", ["2", "3", "4"], "3"),
    ("Which keyword starts a loop?", ["if", "def", "for"], "for"),
]
score = 0
for question, choices, answer in questions:
    choice = questionary.select(question, choices=choices).ask()
    if choice == answer:
        score += 1
        print("Right!")
    else:
        print("Not quite: it's", answer)
print(f"Score: {score}/{len(questions)}")
` },
		],
	},
	{
		name: "customtkinter", import: "customtkinter", link: "https://customtkinter.tomschimansky.com/documentation/",
		what: "Modern-looking tkinter: the same way of building windows, with nicer buttons, entries and sliders, and dark mode.",
		how: [
			"<code>app = ctk.CTk()</code> instead of <code>tk.Tk()</code>; widgets are <code>ctk.CTkButton</code>, <code>CTkEntry</code>, <code>CTkLabel</code>, <code>CTkSlider</code>…",
			"Place them with <code>.pack()</code> or <code>.grid()</code>, as in tkinter; <code>command=</code> runs a function.",
			"<code>ctk.set_appearance_mode(\"dark\")</code> or <code>\"light\"</code>.",
		],
		examples: [
			{ file: "greeter.py", title: "A small app: type, click, answer", gui: true, code: `import customtkinter as ctk

ctk.set_appearance_mode("dark")
app = ctk.CTk()
app.title("Greeter")
app.geometry("320x200")


def greet():
    answer.configure(text=f"Hello, {entry.get() or 'stranger'}!")


entry = ctk.CTkEntry(app, placeholder_text="Your name")
entry.pack(pady=(24, 8))
ctk.CTkButton(app, text="Say hello", command=greet).pack(pady=8)
answer = ctk.CTkLabel(app, text="", font=("DejaVu Sans", 18))
answer.pack(pady=8)
app.mainloop()
` },
			{ file: "converter.py", title: "A converter with a slider", gui: true, code: `import customtkinter as ctk

app = ctk.CTk()
app.title("Temperature")
app.geometry("360x180")

label = ctk.CTkLabel(app, text="", font=("DejaVu Sans", 20))
label.pack(pady=20)


def changed(celsius):
    label.configure(text=f"{celsius:.0f} °C = {celsius * 9 / 5 + 32:.0f} °F")


slider = ctk.CTkSlider(app, from_=-30, to=50, command=changed)
slider.pack(fill="x", padx=30)
slider.set(20)
changed(20)
app.mainloop()
` },
		],
	},
	{
		name: "pyjokes", import: "pyjokes", link: "https://pyjok.es/",
		what: "One-line programmer jokes, for programs that need a bit of fun.",
		how: ["<code>pyjokes.get_joke()</code> returns one; <code>get_jokes()</code> returns them all.", "<code>category=\"neutral\"</code> or <code>\"chuck\"</code>."],
		examples: [
			{ file: "jokes.py", title: "Jokes, one or many", code: `import random

import pyjokes

print(pyjokes.get_joke())
print()
jokes = pyjokes.get_jokes(category="neutral")
print("There are", len(jokes), "jokes. Three of them:")
for joke in random.sample(jokes, 3):
    print("-", joke)
` },
		],
	},
	{
		name: "icecream", import: "icecream", link: "https://github.com/gruns/icecream",
		what: "Better debugging prints: ic(x) prints the expression and its value, so you see what's going on.",
		how: ["<code>from icecream import ic</code>, then <code>ic(variable)</code> or <code>ic(function(x))</code>.", "<code>ic()</code> alone prints the line it's on; <code>ic.disable()</code> turns them off."],
		examples: [
			{ file: "debug_prints.py", title: "See values while the program runs", code: `from icecream import ic


def average(numbers):
    ic(numbers)
    total = sum(numbers)
    ic(total, len(numbers))
    return total / len(numbers)


marks = [72, 85, 90]
ic(average(marks))
ic(marks[0] > 80)

ic()  # which line ran
` },
		],
	},
);

for (const d of DOCS) d.examples.push(...(MORE[d.name] ?? []));

/** The guides, grouped. */
export const GROUPS: Array<{ title: string; names: string[] }> = [
	{ title: "Internet", names: ["requests", "beautifulsoup4"] },
	{ title: "Numbers & data", names: ["numpy", "pandas", "scipy", "sympy", "networkx"] },
	{ title: "Charts & pictures", names: ["matplotlib", "pillow", "qrcode"] },
	{ title: "Games & apps", names: ["pygame", "customtkinter"] },
	{ title: "Terminal", names: ["rich", "colorama", "termcolor", "tabulate", "tqdm", "questionary"] },
	{ title: "Fun with text", names: ["pyfiglet", "art", "emoji", "cowsay", "faker", "pyjokes"] },
	{ title: "Files", names: ["pyyaml", "openpyxl", "fpdf2", "markdown"] },
	{ title: "Dates", names: ["arrow"] },
	{ title: "Testing & debugging", names: ["pytest", "icecream"] },
];
export const groupOf = (name: string) => GROUPS.find((g) => g.names.includes(norm(name)))?.title;

const BY_NAME = new Map(DOCS.map((d) => [norm(d.name), d]));
export const docFor = (name: string) => BY_NAME.get(norm(name));
