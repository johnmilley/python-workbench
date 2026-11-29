// Plain-English help for the errors a first course runs into. explain() takes
// Python's error type and message and gives a title, what it means, and what
// to try. Specific messages first, then the error type.

export interface PyError { type: string; message: string; file: string | null; line: number | null; col?: number | null }
export interface Help { title: string; what: string; tips: string[] }

const quoted = (m: string, i = 1) => (m.match(/'([^']+)'/g) ?? [])[i - 1]?.slice(1, -1) ?? "";

type Rule = [RegExp, (m: RegExpMatchArray, e: PyError) => Help];

const BY_MESSAGE: Rule[] = [
	[/^name '(.+)' is not defined(?:\. Did you mean: '(.+)'\?)?/, (m) => ({
		title: `Python doesn't know the name "${m[1]}"`,
		what: `You used ${m[1]}, but at that point nothing called ${m[1]} exists yet.`,
		tips: [
			...(m[2] ? [`Did you mean ${m[2]}? Python spotted a similar name.`] : []),
			"Check the spelling and capital letters: Total and total are different names.",
			"Make sure the variable gets a value (total = 0) on a line that runs before this one.",
			`If ${m[1]} is meant to be text, put it in quotes: "${m[1]}".`,
		],
	})],
	[/can only concatenate str \(not "(\w+)"\) to str/, (m) => ({
		title: `Can't join text and a ${m[1] === "int" ? "number" : m[1]} with +`,
		what: `+ can join two pieces of text, or add two numbers, but not one of each.`,
		tips: [`Turn the number into text with str(): "Age: " + str(age)`, `Or use an f-string: f"Age: {age}"`, "Or give print() several things: print(\"Age:\", age)"],
	})],
	[/unsupported operand type\(s\) for ([^:]+): '(\w+)' and '(\w+)'/, (m) => ({
		title: `Can't use ${m[1].trim()} between a ${m[2]} and a ${m[3]}`,
		what: `The values on each side of ${m[1].trim()} are different kinds of thing (${m[2]} and ${m[3]}), and Python won't mix them.`,
		tips: [
			...(m[2] === "str" || m[3] === "str" ? ["input() always gives you text (str). Use int(...) or float(...) to turn it into a number first."] : []),
			...(m[2] === "NoneType" || m[3] === "NoneType" ? ["One side is None: often a function that forgot to return a value."] : []),
			"print(type(x)) shows what kind of value x really is.",
		],
	})],
	[/invalid literal for int\(\) with base 10: '(.*)'/, (m) => ({
		title: `"${m[1]}" isn't a whole number`,
		what: `int() can only turn text that looks like a whole number (like "42") into a number.`,
		tips: [m[1].includes(".") ? `It has a decimal point: use float() instead of int().` : "Check what was actually typed or read.", m[1] === "" ? "The text was empty: maybe Enter was pressed without typing anything." : "Spaces and letters don't count as digits."],
	})],
	[/could not convert string to float: '(.*)'/, (m) => ({
		title: `"${m[1]}" isn't a number`,
		what: "float() can only turn text that looks like a number into one.",
		tips: ["Check what was actually typed or read.", "Use a dot for decimals: 3.5, not 3,5."],
	})],
	[/'(\w+)' object is not callable/, (m) => ({
		title: `A ${m[1]} isn't a function`,
		what: `There are round brackets ( ) after something that is a ${m[1]}, so Python tried to call it like a function.`,
		tips: ["Did you name a variable the same as a function, like print = 5 or list = [...]? Pick a different name.", "Multiplying? Write 2 * (x + 1), not 2(x + 1)."],
	})],
	[/'(\w+)' object is not subscriptable/, (m) => ({
		title: `Can't use [ ] on a ${m[1]}`,
		what: `Square brackets pick items out of lists, text and dictionaries, but this value is a ${m[1]}.`,
		tips: [m[1] === "NoneType" ? "The value is None: a function probably didn't return anything." : "Check that the variable holds the list or text you think it does.", "Calling a function? Use round brackets: f(x), not f[x]."],
	})],
	[/'(\w+)' object has no attribute '(\w+)'/, (m) => ({
		title: `A ${m[1]} has no ${m[2]}`,
		what: `You wrote .${m[2]} after a value of type ${m[1]}, and that kind of value has nothing called ${m[2]}.`,
		tips: ["Check the spelling (and capitals).", m[1] === "NoneType" ? "The value is None: maybe a function returned nothing, or a method like .sort() that changes a list in place." : `print(dir(x)) lists what a ${m[1]} does have.`],
	})],
	[/(\w+)\(\) missing (\d+) required positional arguments?: (.+)/, (m) => ({
		title: `${m[1]}() needs more values`,
		what: `${m[1]}() expects values for ${m[3]}, but the call didn't give them.`,
		tips: [`Look at the def ${m[1]}(...) line to see what it needs, and pass that many values in the call.`],
	})],
	[/(\w+)\(\) takes (\d+) positional arguments? but (\d+) (?:was|were) given/, (m) => ({
		title: `${m[1]}() got too many values`,
		what: `${m[1]}() takes ${m[2]}, but the call passed ${m[3]}.`,
		tips: [`Compare the call with the def ${m[1]}(...) line.`, "In a class, the first parameter of a method should be self."],
	})],
	[/list index out of range/, () => ({
		title: "That position isn't in the list",
		what: "You asked for an item past the end of the list (or the list is empty).",
		tips: ["Positions start at 0: a list of 3 items has positions 0, 1 and 2.", "len(my_list) tells you how many items there are.", "In a loop, range(len(my_list)) stays inside the list."],
	})],
	[/string index out of range/, () => ({
		title: "That position isn't in the text",
		what: "You asked for a character past the end of the string.",
		tips: ["Positions start at 0, and the last one is len(text) - 1."],
	})],
	[/division by zero|integer modulo by zero/, () => ({
		title: "Dividing by zero",
		what: "Something was divided by 0 (or used % with 0), which has no answer.",
		tips: ["Find which value is 0 on that line.", "Check for zero first: if count != 0: ..."],
	})],
	[/^expected ':'/, () => ({
		title: "Missing colon",
		what: "Lines that start a block (if, elif, else, for, while, def, class) end with a colon :",
		tips: ["Add : at the end of the line, then indent the lines that belong to it."],
	})],
	[/unterminated string literal|unterminated triple-quoted string/, () => ({
		title: "Text without its closing quote",
		what: "A piece of text starts with a quote mark but doesn't end with a matching one on that line.",
		tips: ["Add the closing quote. Both ends must match: \"...\" or '...'.", "Text with an apostrophe? Wrap it in double quotes: \"It's\"."],
	})],
	[/'([(\[{])' was never closed/, (m) => ({
		title: `An opening ${m[1]} is never closed`,
		what: `Every ${m[1]} needs its partner, and this one has none (often the problem is on the line above the one Python points at).`,
		tips: ["Count the brackets on that line: each ( needs a ), each [ needs a ]."],
	})],
	[/unmatched '([)\]}])'/, (m) => ({
		title: `An extra ${m[1]}`,
		what: `There's a closing ${m[1]} without an opening one before it.`,
		tips: ["Count the brackets on that line."],
	})],
	[/Perhaps you forgot a comma\?/, () => ({
		title: "Missing comma?",
		what: "Python found two values next to each other with nothing between them.",
		tips: ["Separate items with commas: print(\"a\", b), [1, 2, 3]."],
	})],
	[/invalid syntax\. Maybe you meant '==' or ':=' instead of '='\?|cannot assign to/, () => ({
		title: "= where Python expected something else",
		what: "One = stores a value in a variable. To compare two values, use two: ==",
		tips: ["if x == 5:  (compare)", "x = 5  (store)"],
	})],
	[/expected an indented block/, () => ({
		title: "This block is empty",
		what: "After a line ending in : (if, for, def, …) the next line must be indented, to show it belongs to it.",
		tips: ["Indent the next line by 4 spaces (Tab does it here).", "Nothing to put there yet? Write pass."],
	})],
	[/unexpected indent/, () => ({
		title: "Unexpected indent",
		what: "This line starts further right than Python expected. Indentation means something in Python: it shows which block a line belongs to.",
		tips: ["Line it up with the lines around it."],
	})],
	[/unindent does not match any outer indentation level|inconsistent use of tabs and spaces/, () => ({
		title: "Indentation doesn't line up",
		what: "This line's indentation doesn't match any of the blocks it could belong to.",
		tips: ["Use 4 spaces per level, everywhere. Format (Shift+Alt+F) can tidy a file that has no other errors."],
	})],
	[/No module named '([\w.]+)'/, (m) => ({
		title: `There's no module called "${m[1]}" here`,
		what: `import ${m[1]} didn't find it.`,
		tips: ["Check the spelling.", `If it's one of your files, it must be named ${m[1]}.py and sit in the same folder.`, "This machine has Python's standard library but no extra packages from the internet."],
	})],
	[/No such file or directory: '(.+)'/, (m) => ({
		title: `No file called "${m[1]}"`,
		what: "The program tried to open a file that isn't there.",
		tips: ["Check the name and the folder: paths are relative to the folder the program is in.", "Create the file in the Files panel, or use mode \"w\" to create it when writing."],
	})],
	[/cannot access local variable '(\w+)'|local variable '(\w+)' referenced before assignment/, (m) => ({
		title: `${m[1] || m[2]} is used before it has a value here`,
		what: `Inside this function, ${m[1] || m[2]} is given a value somewhere, so Python treats it as the function's own variable, but this line uses it before that happens.`,
		tips: ["Give it a value at the start of the function.", "Or pass the value in as a parameter, and return the new one."],
	})],
	[/maximum recursion depth exceeded/, () => ({
		title: "A function called itself too many times",
		what: "A function kept calling itself and never stopped.",
		tips: ["A recursive function needs a base case: an if that returns without calling itself again.", "Check that each call moves closer to that base case."],
	})],
	[/EOF when reading a line/, () => ({
		title: "input() got nothing to read",
		what: "The program asked for input, but no more input was coming.",
		tips: ["Click in the Output panel and type the answer, then press Enter."],
	})],
];

const BY_TYPE: Record<string, Help> = {
	SyntaxError: { title: "Python can't read this line", what: "The code doesn't follow Python's grammar, so nothing ran. The problem is on this line or just before it.", tips: ["Look for a missing : ( ) or quote mark.", "Check the line above too."] },
	IndentationError: { title: "Indentation problem", what: "Python uses indentation to know which lines belong together.", tips: ["Use 4 spaces per level."] },
	NameError: { title: "Unknown name", what: "You used a name Python doesn't know (yet).", tips: ["Check spelling and capitals."] },
	TypeError: { title: "Wrong kind of value", what: "An operation got a kind of value it can't work with.", tips: ["print(type(x)) shows what a value is."] },
	ValueError: { title: "Right kind, wrong value", what: "A function got the right type of value, but not one it can use.", tips: ["Print the value just before this line to see what it was."] },
	IndexError: { title: "Position out of range", what: "You asked for a position that isn't there.", tips: ["Positions start at 0."] },
	KeyError: { title: "That key isn't in the dictionary", what: "You looked up a key the dictionary doesn't have.", tips: ["Check the spelling, and that the key was added first.", "d.get(key) gives None instead of an error."] },
	ZeroDivisionError: { title: "Dividing by zero", what: "Something was divided by 0.", tips: [] },
	AttributeError: { title: "No such attribute", what: "That value has nothing by that name after the dot.", tips: [] },
	ModuleNotFoundError: { title: "Module not found", what: "import couldn't find it.", tips: [] },
	FileNotFoundError: { title: "File not found", what: "The file isn't there.", tips: [] },
	RecursionError: { title: "Too much recursion", what: "A function called itself too many times.", tips: [] },
	UnboundLocalError: { title: "Variable used before it has a value", what: "Inside a function, a variable was used before it was given a value.", tips: [] },
	KeyboardInterrupt: { title: "Stopped", what: "The program was stopped (Stop button or Ctrl+C).", tips: [] },
	EOFError: { title: "No more input", what: "input() was waiting, but the input ended.", tips: [] },
	AssertionError: { title: "An assert failed", what: "An assert statement checked something that turned out to be False.", tips: ["Print the values it checks to see why."] },
	RuntimeError: { title: "Runtime error", what: "Something went wrong while running.", tips: [] },
};

export function explain(e: PyError): Help {
	for (const [re, f] of BY_MESSAGE) {
		const m = e.message.match(re);
		if (m) return f(m, e);
	}
	if (e.type === "KeyError") {
		const k = e.message;
		return { title: `The key ${k} isn't in the dictionary`, what: `You looked up ${k}, but the dictionary has no such key.`, tips: ["Check spelling and capitals: keys must match exactly.", "Is it added before this line runs?", "d.get(key) gives None instead of an error, and `key in d` checks first."] };
	}
	return BY_TYPE[e.type] ?? { title: e.type, what: "The program stopped with this error.", tips: ["Read the last line of the error in the Output panel, and look at the line it points to."] };
}

void quoted;
