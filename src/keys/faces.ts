// What each key shows and what a press sends, from what Sidegrid tells. Nothing here talks to anybody.

import type { Face, Reading } from "../draw/face";
import { has, type Drawn } from "../draw/icons";
import type { Status } from "../sidegrid/link";
import { chosen, mutedFor, pagesOf, turned, type Change, type Display, type Page, type Told } from "../sidegrid/told";
import { isName, type Readings, type Trouble } from "../sidegrid/values";
import { isNumber, written } from "../sidegrid/written";

/** The settings of a key. Each kind uses some of them. */
export type Settings = {
	/** Left out or empty: all displays. */
	display?: string;
	page?: string;
	/** A screen's name, or `own`. */
	screen?: string;
	test?: string;
	/** `always`, or a number. */
	minutes?: string | number;
	level?: string | number;
	back?: string | number;
	/** The name of a value. */
	value?: string;
	/** The user's own title for it. */
	title?: string;
	decimals?: string | number;
	/** Where the bar of a value begins and ends. Without an end there is none. */
	low?: string | number;
	high?: string | number;
};

/** What a key is about, once there is a display. */
export interface At {
	told: Told;
	displays: Display[];
	settings: Settings;
	values: Readings;
}

export interface Kind {
	id: string;
	/** It is about displays, so one has to be there. */
	needsDisplay: boolean;
	/** Undefined: it isn't known yet, so the key keeps its picture. */
	face(at: At): Face | Reading | undefined;
	/** The name of the value it is for, or nothing when none is chosen. */
	wants?(settings: Settings): string;
	/** What a press sends. Undefined: it can't do anything now. `nothing`: a press never does anything. */
	press(at: At): Change | "nothing" | undefined;
	/** Its face doesn't show that it was done, so the key says so. */
	saysDone?: true;
}

const SEE = "See settings";

export const TROUBLES: Record<Exclude<Status, "starting" | "here">, Face> = {
	"not-let-in": { icon: "key", text: "Not let in", small: SEE },
	away: { icon: "away", text: "Sent away", small: SEE, tone: "bad" },
	gone: { icon: "gone", text: "No Sidegrid", small: SEE, tone: "off" },
};

const choose = (icon: Drawn, what: string): Face => ({ icon, text: `Choose ${what}`, small: SEE, tone: "off" });
const missing = (icon: Drawn, what: string): Face => ({ icon, text: what, tone: "off" });

const typed = (value: string | number | undefined): number | undefined => {
	const text = String(value ?? "").trim().replace(",", ".");
	return text !== "" && Number.isFinite(Number(text)) ? Number(text) : undefined;
};

const number = (value: string | number | undefined, usual: number): number => Math.min(100, Math.max(0, typed(value) ?? usual));

export const levels = ({ level, back }: Settings) => {
	const dark = Math.min(99, number(level, 30));
	const bright = number(back, 100);
	return { dark, bright: bright > dark ? bright : 100 };
};

/** How bright these displays are, or undefined when they differ. */
export function brightnessOf(displays: readonly Display[]): number | undefined {
	const all = new Set(displays.map((one) => Math.round(one.brightness)));
	return all.size === 1 ? [...all][0] : undefined;
}

export const isDark = (displays: readonly Display[], settings: Settings): boolean =>
	displays.every((one) => Math.round(one.brightness) <= levels(settings).dark);

/** How long, in words that fit on a key. */
export function long(minutes: number): string {
	if (!Number.isFinite(minutes)) return "Until a press";
	const [days, hours, rest] = [Math.floor(minutes / 1440), Math.floor((minutes % 1440) / 60), minutes % 60];
	if (days > 0) return hours > 0 ? `${days} d ${hours} h` : `${days} d`;
	if (hours > 0) return rest > 0 ? `${hours} h ${rest} min` : `${hours} h`;
	return `${rest} min`;
}

const muteFor = ({ minutes }: Settings): number => {
	if (minutes === "always") return Number.POSITIVE_INFINITY;
	const given = Number(minutes || 30);
	return Number.isFinite(given) ? Math.min(10_080, Math.max(1, Math.round(given))) : 30;
};

const pageIcon = (page: Page): Drawn => (page.icon !== undefined && has(page.icon) ? { page: page.icon } : "page");
const areLocked = (displays: readonly Display[]): boolean => displays.every((one) => one.locked);

const turn = (id: "next" | "back"): Kind => ({
	id,
	needsDisplay: true,
	face({ displays }) {
		const icon = id === "next" ? "right" : "left";
		const locked = areLocked(displays);
		const [one] = displays;
		if (displays.length > 1 || !one) return { icon, text: id === "next" ? "Next page" : "Page before", locked };
		const page = turned(one, id === "next" ? 1 : -1);
		return page ? { icon, text: page.title, locked } : missing(icon, "No page");
	},
	press: () => ({ turn: id }),
});

const page: Kind = {
	id: "page",
	needsDisplay: true,
	face({ displays, settings }) {
		if (!settings.page) return choose("page", "a page");
		const own = displays.filter((one) => one.pages.some(({ id }) => id === settings.page));
		const found = pagesOf(own).find(({ id }) => id === settings.page);
		if (!found) return missing("page", "Not on this screen");
		const isOn = own.every((one) => one.page === found.id);
		return { icon: pageIcon(found), text: found.title, tone: isOn ? "on" : "plain", locked: areLocked(own) };
	},
	press: ({ settings }) => (settings.page ? { page: settings.page } : undefined),
};

const screen: Kind = {
	id: "screen",
	needsDisplay: true,
	face({ told, displays, settings }) {
		if (!settings.screen) return choose("screen", "a screen");
		if (settings.screen === "own") return { icon: "own", text: "Own screen" };
		const found = told.screens.find(({ name }) => name === settings.screen);
		if (!found) return missing("screen", "Screen is gone");
		return { icon: "screen", text: found.title, tone: displays.every((one) => one.screen === found.name) ? "on" : "plain" };
	},
	press({ settings }) {
		if (!settings.screen) return undefined;
		return settings.screen === "own" ? { own: true } : { screen: settings.screen };
	},
};

const lock: Kind = {
	id: "lock",
	needsDisplay: true,
	face: ({ displays }) => (areLocked(displays) ? { icon: "lock", text: "Locked", tone: "on" } : { icon: "unlock", text: "Not locked" }),
	press: ({ displays }) => ({ lock: !areLocked(displays) }),
};

const alerts: Kind = {
	id: "alerts",
	needsDisplay: false,
	face({ told }) {
		if (told.alerts > 0) return { icon: "alerts", text: told.alerts === 1 ? "Alert" : "Alerts", tone: "bad", count: told.alerts };
		return mutedFor(told) === undefined ? { icon: "alerts", text: "Nothing new", tone: "off" } : { icon: "muted", text: "Muted", tone: "off" };
	},
	press: () => ({ seen: true }),
};

const test: Kind = {
	id: "test",
	needsDisplay: false,
	saysDone: true,
	face({ told, settings }) {
		if (!settings.test) return choose("test", "an alert");
		const found = told.tests.find(({ id }) => id === settings.test);
		return found ? { icon: "test", text: found.title } : missing("test", "Alert is gone");
	},
	press: ({ settings }) => (settings.test ? { test: settings.test } : undefined),
};

const mute: Kind = {
	id: "mute",
	needsDisplay: false,
	face({ told, settings }) {
		const left = mutedFor(told);
		if (left !== undefined) return { icon: "muted", text: "Muted", small: long(left), tone: "on" };
		return { icon: "alerts", text: "Mute", small: long(muteFor(settings)) };
	},
	press({ told, settings }) {
		if (mutedFor(told) !== undefined) return { mute: false };
		const minutes = muteFor(settings);
		return { mute: Number.isFinite(minutes) ? minutes : true };
	},
};

const reload: Kind = {
	id: "reload",
	needsDisplay: true,
	saysDone: true,
	face: () => ({ icon: "reload", text: "Load again" }),
	press: ({ displays }) => (displays.some((one) => one.connected) ? { reload: true } : undefined),
};

const dim: Kind = {
	id: "dim",
	needsDisplay: true,
	face({ displays, settings }) {
		const now = brightnessOf(displays);
		const text = now === undefined ? "Dim" : `${now} %`;
		return isDark(displays, settings) ? { icon: "dark", text, tone: "on" } : { icon: "bright", text };
	},
	press({ displays, settings }) {
		const { dark, bright } = levels(settings);
		return { dim: isDark(displays, settings) ? bright : dark };
	},
};

const island: Kind = {
	id: "island",
	needsDisplay: true,
	face: ({ displays }) =>
		displays.some((one) => one.island) ? { icon: "island", text: "Island shown", tone: "on" } : { icon: "island", text: "No island now" },
	press: ({ displays }) => ({ island: !displays.some((one) => one.island) }),
};

const agents: Kind = {
	id: "agents",
	needsDisplay: false,
	face: ({ told }) =>
		told.agents > 0
			? { icon: "agents", text: told.agents === 1 ? "Agent waits" : "Agents wait", tone: "asks", count: told.agents }
			: { icon: "agents", text: "No agent waits", tone: "off" },
	press: () => "nothing",
};

const NO_VALUES: Record<Trouble, Face> = {
	refused: { icon: "key", text: "May not read values", small: SEE },
	old: { icon: "gone", text: "Sidegrid is too old", small: SEE, tone: "off" },
};

const wanted = ({ value: name }: Settings): string => name?.trim() ?? "";

/** How full the bar is, from 0 to 1. */
function filled(now: number, { low, high }: Settings): number | undefined {
	const [from, to] = [typed(low) ?? 0, typed(high)];
	return to === undefined || to <= from ? undefined : Math.min(1, Math.max(0, (now - from) / (to - from)));
}

const value: Kind = {
	id: "value",
	needsDisplay: false,
	wants: wanted,
	face({ settings, values }) {
		const name = wanted(settings);
		if (!name) return choose("value", "a value");
		if (values.trouble) return NO_VALUES[values.trouble];
		if (!isName(name)) return { icon: "value", text: "Not a name", small: SEE, tone: "off" };
		const now = values.now.get(name);
		if (now === undefined) return undefined;
		const about = values.list.find((one) => one.name === name);
		const title = settings.title?.trim() || about?.title || name;
		if (now === null) return { icon: "value", text: "No value now", small: title, tone: "off" };
		const decimals = typed(settings.decimals);
		const { text, unit } = written(now, about, decimals === undefined ? undefined : Math.min(6, Math.max(0, Math.round(decimals))));
		return { title, value: text, unit, bar: isNumber(now, about) ? filled(now, settings) : undefined };
	},
	press: ({ settings }) => (settings.page ? { page: settings.page } : "nothing"),
};

export const KINDS: Kind[] = [page, turn("next"), turn("back"), screen, lock, alerts, test, mute, reload, dim, island, agents, value];

/** What a key with these settings is about now, or what it shows when that isn't there. */
export function look(kind: Kind, told: Told, settings: Settings, values: Readings): At | Face {
	const displays = chosen(told, settings.display);
	if (settings.display && displays.length === 0) return missing("screen", "Display is gone");
	if (kind.needsDisplay && displays.length === 0) return missing("screen", "No display");
	return { told, displays, settings, values };
}

export const isAt = (seen: At | Face): seen is At => "told" in seen;

/** The face of a key. Undefined: nothing is known yet, so it keeps its picture. */
export function faceOf(
	kind: Kind,
	status: Status,
	told: Told | undefined,
	settings: Settings,
	values: Readings,
): Face | Reading | undefined {
	if (status !== "here") return status === "starting" ? undefined : TROUBLES[status];
	if (!told) return undefined;
	const at = look(kind, told, settings, values);
	if (!isAt(at)) return at;
	const face = kind.face(at);
	if (!face || "value" in face) return face;
	// With several displays, it says which one it is for.
	const small = settings.display && told.displays.length > 1 ? at.displays[0]?.title : undefined;
	return { small, ...face };
}
