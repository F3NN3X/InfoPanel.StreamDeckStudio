// What each key shows and what a press sends, from what Sidegrid tells. Nothing here talks to anybody.

import type { Face } from "../draw/face";
import { has, type Drawn } from "../draw/icons";
import type { Status } from "../sidegrid/link";
import { chosen, mutedFor, pagesOf, turned, type Change, type Display, type Page, type Told } from "../sidegrid/told";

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
};

/** What a key is about, once there is a display. */
export interface At {
	told: Told;
	displays: Display[];
	settings: Settings;
}

export interface Kind {
	id: string;
	/** It is about displays, so one has to be there. */
	needsDisplay: boolean;
	face(at: At): Face;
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

const number = (value: string | number | undefined, usual: number): number => {
	const given = value === undefined || value === "" ? Number.NaN : Number(value);
	return Number.isFinite(given) ? Math.min(100, Math.max(0, given)) : usual;
};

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

export const KINDS: Kind[] = [page, turn("next"), turn("back"), screen, lock, alerts, test, mute, reload, dim, island, agents];

/** What a key with these settings is about now, or what it shows when that isn't there. */
export function look(kind: Kind, told: Told, settings: Settings): At | Face {
	const displays = chosen(told, settings.display);
	if (settings.display && displays.length === 0) return missing("screen", "Display is gone");
	if (kind.needsDisplay && displays.length === 0) return missing("screen", "No display");
	return { told, displays, settings };
}

export const isAt = (seen: At | Face): seen is At => "told" in seen;

/** The face of a key. Undefined: nothing is known yet, so it keeps its picture. */
export function faceOf(kind: Kind, status: Status, told: Told | undefined, settings: Settings): Face | undefined {
	if (status !== "here") return status === "starting" ? undefined : TROUBLES[status];
	if (!told) return undefined;
	const at = look(kind, told, settings);
	if (!isAt(at)) return at;
	const face = kind.face(at);
	// With several displays, it says which one it is for.
	const small = settings.display && told.displays.length > 1 ? at.displays[0]?.title : undefined;
	return { small, ...face };
}
