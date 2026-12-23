// What Sidegrid tells a remote (schemas/wire/control-state.schema.json of its repository), and what a key asks of it.

export type Icon = string | { letters: string };

export interface Page {
	id: string;
	title: string;
	icon?: Icon;
}

export interface Display {
	id: string;
	title: string;
	connected: boolean;
	screen?: string;
	/** Empty when there is no screen. */
	page: string;
	pages: Page[];
	locked: boolean;
	brightness: number;
	island: boolean;
}

export interface Told {
	displays: Display[];
	alerts: number;
	agents: number;
	screens: { name: string; title: string }[];
	tests: { id: string; title: string }[];
	/** Until when, in milliseconds since 1970. */
	muted?: number;
}

/** The body of POST /api/control. */
export interface Change {
	display?: string;
	screen?: string;
	own?: true;
	page?: string;
	turn?: "next" | "back";
	lock?: boolean;
	dim?: number;
	island?: boolean;
	mute?: boolean | number;
	seen?: true;
	test?: string;
	reload?: true;
}

export function toldOf(data: string): Told | undefined {
	const told = JSON.parse(data) as Partial<Told> | null;
	const isWhole = [told?.displays, told?.screens, told?.tests].every(Array.isArray) && told?.displays?.every((one) => Array.isArray(one.pages));
	return isWhole ? (told as Told) : undefined;
}

/** The displays that a key is for: the chosen one, or all. */
export const chosen = (told: Told, display: string | undefined): Display[] =>
	display ? told.displays.filter((one) => one.id === display) : told.displays;

/** Each page once, by its id. */
export function pagesOf(displays: readonly Display[]): Page[] {
	const all = new Map<string, Page>();
	for (const page of displays.flatMap((one) => one.pages)) if (!all.has(page.id)) all.set(page.id, page);
	return [...all.values()];
}

/** The page after the one that is shown, or before it, all the way round. */
export function turned({ page, pages }: Display, by: 1 | -1): Page | undefined {
	const at = pages.findIndex((one) => one.id === page);
	return at < 0 ? undefined : pages[(at + by + pages.length) % pages.length];
}

/** Sidegrid has no end for "until I say so" but one that is years away. */
const YEAR = 365 * 86_400_000;

/** Minutes until the alerts are heard again. Its own clock decides when that is, so the last one stays until it says so. */
export function mutedFor(told: Told, now = Date.now()): number | undefined {
	if (told.muted === undefined) return undefined;
	const left = told.muted - now;
	return left > YEAR ? Number.POSITIVE_INFINITY : Math.max(1, Math.ceil(left / 60_000));
}
