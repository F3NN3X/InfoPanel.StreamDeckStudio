// Every key in every state on one sheet, build/keys.html, to look at: npm run pictures
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import typescript from "@rollup/plugin-typescript";
import { rollup } from "rollup";

const here = path.join(import.meta.dirname, "..");
const build = path.join(here, "build");
mkdirSync(build, { recursive: true });

async function load(file) {
	const bundle = await rollup({
		input: path.join(here, "src", file),
		plugins: [typescript({ tsconfig: path.join(here, "tsconfig.json"), noEmit: false, allowImportingTsExtensions: false, exclude: ["**/manifest.ts"] }), resolves()],
		onwarn: () => {},
	});
	const out = path.join(build, `sheet-${path.basename(file, ".ts")}.mjs`);
	await bundle.write({ file: out });
	const loaded = await import(pathToFileURL(out).href);
	rmSync(out);
	return loaded;
}
/** Other packages stay outside: only the drawing is needed. */
function resolves() {
	return { name: "outside", resolveId: (id) => (/^[./]|^[A-Z]:/i.test(id) ? null : { id, external: true }) };
}

const { KINDS, faceOf } = await load("keys/faces.ts");
const { draw } = await load("draw/face.ts");

const PAGES = [
	{ id: "pc", title: "PC", icon: "home" },
	{ id: "game", title: "Game", icon: "game" },
	{ id: "photos", title: "Holiday photos", icon: { letters: "PH" } },
	{ id: "plain", title: "Verkehrsinformationen" },
];
const desk = { id: "desk", title: "Desk", connected: true, screen: "mine/desk", page: "pc", pages: PAGES, locked: false, brightness: 80, island: true };
const told = {
	displays: [desk],
	alerts: 0,
	agents: 0,
	screens: [{ name: "mine/desk", title: "Desk" }, { name: "mine/other", title: "Evening in the living room" }],
	tests: [{ id: "disk-full", title: "The disk is nearly full" }],
};
const on = (more) => ({ ...told, displays: [{ ...desk, ...more }] });
const two = { ...told, displays: [desk, { ...desk, id: "tablet", title: "Kitchen tablet", brightness: 40 }] };
const muted = (minutes) => ({ ...told, muted: Date.now() + minutes * 60_000 - 500 });

const of = (name, title, now, more) => ({ list: [{ name, title, from: "This PC", type: "number", ...more }], now: new Map([[name, now]]) });
const temp = (now) => of("cpu.temp", "Processor temperature", now, { unit: "°C" });
const NONE = { list: [], now: new Map() };

/** The key, what the state is called, its settings, what is told, and the values. */
const STATES = [
	["page", "shown now", { page: "pc" }],
	["page", "not shown", { page: "game" }],
	["page", "letters", { page: "photos" }],
	["page", "no icon", { page: "plain" }],
	["page", "locked", { page: "game" }, on({ locked: true })],
	["page", "of one display", { page: "photos", display: "tablet" }, two],
	["page", "another screen", { page: "gone" }],
	["page", "nothing chosen", {}],
	["next", "one display", {}],
	["next", "all displays", {}, two],
	["next", "locked", {}, on({ locked: true })],
	["next", "no screen", {}, on({ pages: [], page: "" })],
	["back", "one display", {}],
	["back", "of one display", { display: "tablet" }, two],
	["back", "all displays", {}, two],
	["screen", "shown now", { screen: "mine/desk" }],
	["screen", "not shown", { screen: "mine/other" }],
	["screen", "its own", { screen: "own", display: "tablet" }, two],
	["screen", "deleted", { screen: "mine/gone" }],
	["screen", "nothing chosen", {}],
	["lock", "not locked", {}],
	["lock", "locked", {}, on({ locked: true })],
	["lock", "of one display", { display: "tablet" }, two],
	["alerts", "none", {}],
	["alerts", "one", {}, { ...told, alerts: 1 }],
	["alerts", "many", {}, { ...told, alerts: 128 }],
	["alerts", "muted", {}, muted(5)],
	["test", "chosen", { test: "disk-full" }],
	["test", "nothing chosen", {}],
	["test", "deleted", { test: "gone" }],
	["mute", "not muted", { minutes: "90" }],
	["mute", "not muted, no end", { minutes: "always" }],
	["mute", "muted", {}, muted(12)],
	["mute", "muted, days", {}, muted(1500)],
	["mute", "muted, no end", {}, muted(5_256_000)],
	["reload", "all displays", {}],
	["reload", "of one display", { display: "tablet" }, two],
	["dim", "bright", {}],
	["dim", "dark", {}, on({ brightness: 30 })],
	["dim", "different", {}, two],
	["dim", "of one display", { display: "tablet" }, two],
	["island", "shown", {}],
	["island", "hidden, or none", {}, on({ island: false })],
	["agents", "none", {}],
	["agents", "one", {}, { ...told, agents: 1 }],
	["agents", "many", {}, { ...told, agents: 12 }],
	["value", "a number", { value: "cpu.temp" }, told, temp(61.5)],
	["value", "own title, decimals, bar", { value: "cpu.temp", title: "CPU", decimals: "1", high: "100" }, told, temp(61.5)],
	["value", "with a bar", { value: "cpu.temp", low: "20", high: "90" }, told, temp(38)],
	["value", "per cent", { value: "cpu.load", high: "100" }, told, of("cpu.load", "CPU load", 100, { unit: "%" })],
	["value", "large", { value: "net.down" }, told, of("net.down", "Download", 12_345_678, { unit: "B/s" })],
	["value", "no unit", { value: "steps" }, told, of("steps", "Steps", 12_345)],
	["value", "on", { value: "obs.recording" }, told, of("obs.recording", "Recording", true, { type: "bool" })],
	["value", "off", { value: "obs.recording" }, told, of("obs.recording", "Recording", false, { type: "bool" })],
	["value", "a word", { value: "washer" }, told, of("washer", "Washing machine", "rinsing", { type: "word" })],
	["value", "a text", { value: "song" }, told, of("song", "Song", "The long and winding road", { type: "text" })],
	["value", "a list", { value: "services" }, told, of("services", "Services", [1, 2, 3, 4], { type: "list" })],
	["value", "not in the list", { value: "ping.nas.ms" }, told, { list: [], now: new Map([["ping.nas.ms", 4.2]]) }],
	["value", "nothing chosen", {}],
	["value", "null", { value: "cpu.temp" }, told, temp(null)],
	["value", "no name", { value: "cpu temp" }],
	["value", "refused", { value: "cpu.temp" }, told, { ...NONE, trouble: "refused" }],
	["value", "old Sidegrid", { value: "cpu.temp" }, told, { ...NONE, trouble: "old" }],
	["lock", "display deleted", { display: "gone" }],
	["lock", "no display at all", {}, { ...told, displays: [] }],
];
const kind = (id) => KINDS.find((one) => one.id === id);
const cell = (face, name, state) => `<figure>${draw(face)}<figcaption><b>${name}</b><br>${state}</figcaption></figure>`;
const cells = [
	...["not-let-in", "away", "gone"].map((status) => cell(faceOf(kind("page"), status, told, {}, NONE), "any key", status)),
	...STATES.map(([id, state, settings, now = told, values = NONE]) => cell(faceOf(kind(id), "here", now, settings, values), id, state)),
];
const style =
	"body{margin:16px;background:#2b2b2b;color:#ddd;font:12px/1.35 Segoe UI;display:grid;grid-template-columns:repeat(9,144px);gap:14px}figure{margin:0}svg{display:block;border-radius:16px}figcaption{margin-top:5px}";
writeFileSync(path.join(build, "keys.html"), `<!doctype html><meta charset="utf-8"><title>Keys</title><style>${style}</style>${cells.join("\n")}\n`);
console.log(`${cells.length} keys in build/keys.html`);
