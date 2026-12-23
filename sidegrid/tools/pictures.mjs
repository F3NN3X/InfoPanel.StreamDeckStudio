// Every key in every state on one sheet, sidegrid/build/keys.html, to look at: npm run sidegrid:pictures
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

/** The key, what the state is called, its settings, and what is told. */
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
	["lock", "display deleted", { display: "gone" }],
	["lock", "no display at all", {}, { ...told, displays: [] }],
];
const kind = (id) => KINDS.find((one) => one.id === id);
const cell = (face, name, state) => `<figure>${draw(face)}<figcaption><b>${name}</b><br>${state}</figcaption></figure>`;
const cells = [
	...["not-let-in", "away", "gone"].map((status) => cell(faceOf(kind("page"), status, told, {}), "any key", status)),
	...STATES.map(([id, state, settings, now = told]) => cell(faceOf(kind(id), "here", now, settings), id, state)),
];
const style =
	"body{margin:16px;background:#2b2b2b;color:#ddd;font:12px/1.35 Segoe UI;display:grid;grid-template-columns:repeat(9,144px);gap:14px}figure{margin:0}svg{display:block;border-radius:16px}figcaption{margin-top:5px}";
writeFileSync(path.join(build, "keys.html"), `<!doctype html><meta charset="utf-8"><title>Keys</title><style>${style}</style>${cells.join("\n")}\n`);
console.log(`${cells.length} keys in sidegrid/build/keys.html`);
