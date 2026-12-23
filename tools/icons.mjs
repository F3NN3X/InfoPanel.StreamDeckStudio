// Makes src/draw/icons-data.ts and the plugin's pictures again: node tools/icons.mjs <the folder builtin/icons of Sidegrid>
// Both are in the repository, so this is only for when Sidegrid has other icons, or a key gets another one.
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const from = process.argv[2];
if (!from) throw new Error("Say where Sidegrid's builtin/icons is.");
const here = path.join(import.meta.dirname, "..");
const lucide = path.join(path.dirname(createRequire(import.meta.url).resolve("lucide-static/package.json")), "icons");

/** What is inside the picture. */
const inside = (file) =>
	readFileSync(file, "utf8")
		.replace(/<!--[^]*?-->/g, "")
		.replace(/^[^]*?<svg[^>]*>|<\/svg>[^]*$/g, "")
		.replace(/\s+/g, " ")
		.replace(/> </g, "><")
		.trim();

const PAGE = Object.fromEntries(
	readdirSync(from)
		.filter((file) => file.endsWith(".svg"))
		.sort()
		.map((file) => [file.slice(0, -4), inside(path.join(from, file))]),
);

/** The plugin's own, by the names they have at Lucide. */
const NAMES = {
	key: "key-round",
	away: "user-x",
	gone: "unplug",
	page: "app-window",
	screen: "monitor",
	own: "monitor-check",
	left: "chevron-left",
	right: "chevron-right",
	lock: "lock",
	unlock: "lock-open",
	alerts: "bell",
	muted: "bell-off",
	test: "flask-conical",
	reload: "refresh-cw",
	dark: "moon",
	bright: "sun",
	island: "rectangle-ellipsis",
	agents: "bot",
	value: "gauge",
};
const OWN = Object.fromEntries(Object.entries(NAMES).map(([own, name]) => [own, inside(path.join(lucide, `${name}.svg`))]));

const written = (name, icons, type) => `export const ${name}${type} = ${JSON.stringify(icons, null, "\t")};\n`;
writeFileSync(
	path.join(here, "src/draw/icons-data.ts"),
	`// Made by tools/icons.mjs. From Lucide (ISC, and MIT for those from Feather): plugin/ICONS-LICENSE.txt.\n\n/** The icons that a page can have, by their names in Sidegrid. */\n${written("PAGE", PAGE, ": Record<string, string>")}\n/** The plugin's own. */\n${written("OWN", OWN, "")}`,
);
copyFileSync(path.join(from, "LICENSE.txt"), path.join(here, "plugin/ICONS-LICENSE.txt"));

/** Which icon each action has in the list of the Stream Deck app, and on a key before anything is known. */
const ACTIONS = {
	page: "page",
	next: "right",
	back: "left",
	screen: "screen",
	lock: "lock",
	alerts: "alerts",
	test: "test",
	mute: "muted",
	reload: "reload",
	dim: "bright",
	"dim-dial": "bright",
	island: "island",
	agents: "agents",
	value: "value",
};
const LINES = 'fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
const imgs = path.join(here, "plugin/imgs/actions");
rmSync(imgs, { recursive: true, force: true });
for (const [action, icon] of Object.entries(ACTIONS)) {
	const dir = path.join(imgs, action);
	mkdirSync(dir, { recursive: true });
	writeFileSync(
		path.join(dir, "icon.svg"),
		`<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" ${LINES} stroke="#ffffff">${OWN[icon]}</svg>\n`,
	);
	writeFileSync(
		path.join(dir, "key.svg"),
		`<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72"><rect width="72" height="72" fill="#181b21"/><g transform="translate(18 18) scale(1.5)" ${LINES} stroke="#5aa9ff">${OWN[icon]}</g></svg>\n`,
	);
}
console.log(`${Object.keys(PAGE).length} icons for pages, ${Object.keys(OWN).length} of the plugin's own`);
