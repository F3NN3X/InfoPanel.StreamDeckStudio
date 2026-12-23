// The values that Sidegrid lets a remote read: which there are, and what those are now that the keys show.

import type { Listed } from "./written";

/** `refused`: the user hasn't let this remote read values. `old`: this Sidegrid gives none to a remote. */
export type Trouble = "refused" | "old";

/** What is known of the values. */
export interface Readings {
	readonly trouble?: Trouble;
	readonly list: readonly Listed[];
	/** Null: there is none now. Not in here: it isn't told yet. */
	readonly now: ReadonlyMap<string, unknown>;
}

/** One live connection, for as long as it lasts. */
export interface Line {
	address: string;
	headers: Record<string, string>;
	/** What Sidegrid calls it. */
	connection: string;
	/** It is over. */
	ended: AbortSignal;
}

type Held = Line & {
	/** The names it was asked for last, written as JSON. */
	asked: string;
	/** The list is the one of now, as far as anybody knows. */
	isListed: boolean;
};

const MOST = 200;
const LONGEST = 200;
const ANSWERS = 5000;
/** The pause before it asks again, after an answer that wasn't good. */
const AGAIN = 5000;
const NONE = "[]";

/** Whether Sidegrid takes it as the name of a value. One that it doesn't take would spoil the request for all the others. */
export const isName = (text: string): boolean => text !== "" && [...text].length <= LONGEST && !/[\s\u0085*]/.test(text);

export class Values implements Readings {
	trouble: Trouble | undefined;
	list: Listed[] = [];
	readonly now = new Map<string, unknown>();

	private line: Held | undefined;
	/** Each key that is for a value and can be seen, and the value it is for. */
	private readonly wants = new Map<string, string>();
	private isBusy = false;
	private timer: ReturnType<typeof setTimeout> | undefined;
	private readonly listeners = new Set<() => void>();

	/** `changed`: the list or the trouble is another one. */
	constructor(private readonly changed: () => void) {}

	/** Hears it when a value is another one. That is often, so it is apart from the rest. */
	onNow(listener: () => void): void {
		this.listeners.add(listener);
	}

	/** This key is seen now, and is for the value of this name. An empty one: none is chosen yet. */
	want(key: string, name: string): void {
		if (this.wants.get(key) === name) return;
		this.wants.set(key, name);
		if (name && !this.list.some((one) => one.name === name)) this.lookAgain();
		else void this.update();
	}

	/** This key can't be seen any more. */
	leave(key: string): void {
		if (this.wants.delete(key)) void this.update();
	}

	/** There can be others in the list by now. */
	lookAgain(): void {
		if (this.line) this.line.isListed = false;
		void this.update();
	}

	/** A connection has begun. One that has no name is that of a Sidegrid which gives no values. */
	begin(line: Omit<Line, "connection"> & { connection?: string }): void {
		const { connection } = line;
		this.now.clear();
		this.trouble = connection ? undefined : "old";
		this.line = connection ? { ...line, connection, asked: NONE, isListed: false } : undefined;
		line.ended.addEventListener("abort", () => {
			if (this.line?.ended !== line.ended) return;
			this.line = undefined;
			this.now.clear();
			clearTimeout(this.timer);
		});
		void this.update();
	}

	/** What the connection tells. */
	hear(data: string): void {
		const { values } = JSON.parse(data) as { values?: Record<string, unknown> };
		let isNew = false;
		for (const [name, value] of Object.entries(values ?? {})) {
			// Sidegrid lists some only once it has read them. One that is never listed is looked for when it comes, and not each time.
			const comes = value !== null && (this.now.get(name) ?? null) === null;
			isNew ||= comes && !this.list.some((one) => one.name === name);
			this.now.set(name, value);
		}
		for (const listener of this.listeners) listener();
		// That is also how it looks when it may not read them any more, and the other way round when it may again.
		if (isNew || this.trouble || [...this.now.values()].every((value) => value === null)) this.lookAgain();
	}

	private get names(): string[] {
		return [...new Set(this.wants.values())].filter(isName).sort().slice(0, MOST);
	}

	/** Asks for what is missing, one request after the other, until nothing is. */
	private async update(): Promise<void> {
		if (this.isBusy) return;
		this.isBusy = true;
		clearTimeout(this.timer);
		let isGood = true;
		while (isGood && this.line) {
			const { line } = this;
			const names = this.names;
			if (this.wants.size > 0 && !line.isListed) isGood = await this.look(line);
			else if (JSON.stringify(names) !== line.asked) isGood = await this.ask(line, names);
			else break;
			// What went wrong on one that is over says nothing about the next one.
			if (line !== this.line) isGood = true;
		}
		this.isBusy = false;
		if (!isGood) this.timer = setTimeout(() => void this.update(), AGAIN);
	}

	private async look(line: Held): Promise<boolean> {
		// Before it is asked for: who wants another look meanwhile gets one.
		line.isListed = true;
		const answer = await this.send(line, "values");
		const said = answer?.ok ? ((await answer.json().catch(() => undefined)) as { values?: Listed[] } | undefined) : undefined;
		if (line !== this.line) return false;
		if (Array.isArray(said?.values)) {
			this.be(undefined, said.values);
			return true;
		}
		line.isListed = false;
		if (answer?.status === 404) this.be("old");
		return false;
	}

	private async ask(line: Held, names: string[]): Promise<boolean> {
		const body = JSON.stringify({ names });
		const answer = await this.send(line, `live/${encodeURIComponent(line.connection)}/values`, { method: "POST", body });
		if (!answer?.ok || line !== this.line) return false;
		line.asked = JSON.stringify(names);
		for (const name of this.now.keys()) if (!names.includes(name)) this.now.delete(name);
		return true;
	}

	/** Undefined when nobody answers. */
	private async send(line: Held, path: string, options: RequestInit = {}): Promise<Response | undefined> {
		try {
			const answer = await fetch(`${line.address}/api/control/${path}`, {
				...options,
				headers: { ...line.headers, "Content-Type": "application/json" },
				redirect: "error",
				signal: AbortSignal.any([line.ended, AbortSignal.timeout(ANSWERS)]),
			});
			if (answer.status === 403 && line === this.line) {
				const said = (await answer.json().catch(() => undefined)) as { error?: { code?: string } } | undefined;
				// It is asked for all of them again once it may.
				Object.assign(line, { asked: NONE, isListed: false });
				this.now.clear();
				this.be(said?.error?.code === "values" ? "refused" : "old");
			}
			return answer;
		} catch {
			return undefined;
		}
	}

	private be(trouble: Trouble | undefined, list = this.list): void {
		if (trouble === this.trouble && JSON.stringify(list) === JSON.stringify(this.list)) return;
		this.trouble = trouble;
		this.list = list;
		this.changed();
	}
}
