// The way to Sidegrid: one live connection for all keys, what they change, and being let in with a code.

import { atPort, placeOf, USUAL } from "./address";
import { Events, type Said } from "./events";
import { mutedFor, toldOf, type Change, type Told } from "./told";
import { Values } from "./values";

/** What the Stream Deck app keeps for the plugin. The key is never told to anything but the place it came from, and never logged. */
export type Kept = {
	address?: string;
	key?: string;
	/** Where the key came from. */
	from?: string;
	/** It was let in once, and then sent away. */
	away?: boolean;
};

/** `starting`: nothing is known yet. The other ones but `here` are what the user has to know. */
export type Status = "starting" | "here" | "not-let-in" | "away" | "gone";

export interface Waiting {
	code: string;
	pc: string;
}

/** How a connection ended. `unknown`: the key is no good there. That can be another Sidegrid, so the key is kept. */
type End = "away" | "unknown" | { port: number } | { why: string };

const ANSWERS = 10_000;
const CHANGES = 5000;
const LOOKS = 1500;
const MINUTE = 60_000;
const FIRST_PAUSE = 1000;
const LONGEST_PAUSE = 30_000;
/** What can stand in a header, so no error ever has the key in it. */
const KEY = /^[\w.~+/=-]{8,512}$/;

const NO_ANSWER = "Sidegrid doesn't answer.";
const STRANGE = "Something answers there, but not as Sidegrid 2 does.";
const AS_DISPLAY = 'It was let in as a display. Remove that display in Sidegrid, get another code, and press "Connect a Stream Deck or another remote".';

const bearer = (key: string) => ({ Authorization: `Bearer ${key}` });

/** The pause before the next look: twice as long each time, and never quite the same. */
const backoffDelay = (tries: number): number =>
	Math.round(Math.min(LONGEST_PAUSE, FIRST_PAUSE * 2 ** Math.min(tries, 5) * (1 + 0.2 * Math.random())));

/** The reason in an answer that isn't good. */
async function whyNot(answer: Response): Promise<{ code?: string; say: string }> {
	const said = (await answer.json().catch(() => undefined)) as { error?: { code?: string; say?: string } } | undefined;
	return { code: said?.error?.code, say: said?.error?.say ?? STRANGE };
}

/** The port that the server says it is at now. */
function movedTo(answer: Response): number | undefined {
	const to = answer.status === 421 ? answer.headers.get("location") : null;
	return to && URL.canParse(to) ? Number(new URL(to).port) || undefined : undefined;
}

export class Link {
	status: Status = "starting";
	/** The last that was told. It stays when Sidegrid is gone, for the lists in the settings. */
	told: Told | undefined;
	readonly values = new Values(() => this.changed());
	/** More about `gone`, in a sentence. */
	why = NO_ANSWER;
	waiting: Waiting | undefined;
	/** Why there is no code. */
	trouble: string | undefined;

	private kept: Kept = {};
	private stop = new AbortController();
	private pairs: AbortController | undefined;
	private wake: (() => void) | undefined;
	private minute: ReturnType<typeof setTimeout> | undefined;
	private readonly listeners = new Set<() => void>();

	constructor(private readonly keep: (kept: Kept) => void) {}

	get address(): string {
		return this.kept.address ?? USUAL;
	}

	onChange(listener: () => void): void {
		this.listeners.add(listener);
	}

	start(kept: Kept): void {
		this.kept = kept;
		this.again();
	}

	/** Another address. The key stays with the one it came from, and is used again when that is back. */
	moveTo(address: string): void {
		if (address === this.address) return;
		this.save({ ...this.kept, address, away: undefined });
		this.pairs?.abort();
		this.waiting = undefined;
		this.trouble = undefined;
		this.told = undefined;
		this.values.list = [];
		this.again();
	}

	/** Somebody wants something now, so the pause before the next look ends. */
	hurry(): void {
		this.wake?.();
	}

	/** Changes something. Gives the reason when it couldn't. */
	async change(change: Change): Promise<string | undefined> {
		const key = this.key;
		if (this.status !== "here" || !key) {
			this.hurry();
			return `Nothing was sent: ${this.status}.`;
		}
		try {
			const answer = await fetch(`${this.address}/api/control`, {
				method: "POST",
				headers: { ...bearer(key), "Content-Type": "application/json" },
				body: JSON.stringify(change),
				redirect: "error",
				signal: AbortSignal.timeout(CHANGES),
			});
			return answer.ok ? undefined : (await whyNot(answer)).say;
		} catch {
			return NO_ANSWER;
		}
	}

	/** Asks for a code to show, and waits until somebody has typed it in Sidegrid. */
	async letIn(): Promise<void> {
		if (this.waiting || this.status === "here") return;
		this.pairs?.abort();
		const pairs = new AbortController();
		this.pairs = pairs;
		this.trouble = undefined;
		const trouble = await this.pair(pairs.signal).catch(() => NO_ANSWER);
		if (pairs.signal.aborted) return;
		this.waiting = undefined;
		this.trouble = trouble;
		this.changed();
	}

	private get key(): string | undefined {
		const { key, from } = this.kept;
		return key && KEY.test(key) && from === placeOf(this.address) ? key : undefined;
	}

	private save(kept: Kept): void {
		this.kept = kept;
		this.keep(kept);
	}

	private changed(): void {
		clearTimeout(this.minute);
		const muted = this.told?.muted;
		const left = this.told && mutedFor(this.told);
		if (this.status === "here" && muted !== undefined && left !== undefined && left > 1 && Number.isFinite(left)) {
			this.minute = setTimeout(() => this.changed(), muted - Date.now() - (left - 1) * MINUTE);
		}
		for (const listener of this.listeners) listener();
	}

	private be(status: Status, why = NO_ANSWER): void {
		this.why = why;
		this.status = status;
		this.changed();
	}

	private again(): void {
		this.stop.abort();
		this.stop = new AbortController();
		if (this.key) {
			this.be("starting");
			void this.follow(this.stop.signal);
		} else this.be(this.kept.away ? "away" : "not-let-in");
	}

	private pause(ms: number, stop: AbortSignal): Promise<void> {
		return new Promise((resolve) => {
			const done = () => {
				clearTimeout(timer);
				stop.removeEventListener("abort", done);
				this.wake = undefined;
				resolve();
			};
			const timer = setTimeout(done, ms);
			stop.addEventListener("abort", done);
			this.wake = done;
		});
	}

	/** Holds the connection, and looks for Sidegrid again and again when it is gone, each time after a longer pause. */
	private async follow(stop: AbortSignal): Promise<void> {
		let tries = 0;
		while (!stop.aborted) {
			const end = await this.listen(stop, () => {
				tries = 0;
			}).catch((): End => ({ why: NO_ANSWER }));
			if (stop.aborted) return;
			if (end === "away") {
				this.save({ address: this.kept.address, away: true });
				this.be("away");
				return;
			}
			if (end === "unknown") {
				// Another Sidegrid may be at this port for a while, and the one that gave the key comes back.
				this.be("away");
				await this.pause(backoffDelay(tries++), stop);
				continue;
			}
			if ("port" in end) {
				this.save({ ...this.kept, address: atPort(this.address, end.port) });
				// Only the first time: two ports that name each other would go on for ever.
				if (tries++ === 0) continue;
			}
			this.be("gone", "why" in end ? end.why : NO_ANSWER);
			await this.pause(backoffDelay(tries++), stop);
		}
	}

	/** One connection, until it ends. */
	private async listen(stop: AbortSignal, isGood: () => void): Promise<End> {
		const dead = new AbortController();
		let timer: ReturnType<typeof setTimeout> | undefined;
		const within = (ms: number) => {
			clearTimeout(timer);
			timer = setTimeout(() => dead.abort(), ms);
		};
		try {
			within(ANSWERS);
			const { address } = this;
			const headers = bearer(this.key ?? "");
			const ended = AbortSignal.any([stop, dead.signal]);
			const answer = await fetch(`${address}/api/control/live`, { headers, redirect: "error", signal: ended });
			const port = movedTo(answer);
			if (port) return { port };
			if (!answer.ok) {
				const { code, say } = await whyNot(answer);
				return answer.status === 401 && code === "paired" ? "unknown" : { why: say };
			}
			if (!answer.body || !answer.headers.get("content-type")?.startsWith("text/event-stream")) return { why: STRANGE };
			const events = new Events();
			let every = ANSWERS;
			for await (const piece of answer.body.pipeThrough(new TextDecoderStream())) {
				for (const said of events.take(piece)) {
					if (said.event === "open") {
						const open = JSON.parse(said.data) as { every?: number; connection?: string };
						every = Number(open.every) || every;
						this.values.begin({ address, headers, ended, connection: open.connection });
					}
					const end = this.hear(said, isGood);
					if (end) return end;
				}
				within(3 * every);
			}
			return { why: NO_ANSWER };
		} finally {
			clearTimeout(timer);
			dead.abort();
		}
	}

	private hear({ event, data }: Said, isGood: () => void): End | undefined {
		if (event === "pair") return "away";
		if (event === "moved") return { port: Number(JSON.parse(data).to) };
		if (event === "values") this.values.hear(data);
		const told = event === "state" ? toldOf(data) : undefined;
		if (told) {
			isGood();
			this.told = told;
			this.be("here");
		}
		return undefined;
	}

	/** Undefined when it was let in, else why not. */
	private async pair(stop: AbortSignal): Promise<string | undefined> {
		const ask = (options: RequestInit) =>
			fetch(`${this.address}/api/pair`, { ...options, redirect: "error", signal: AbortSignal.any([stop, AbortSignal.timeout(CHANGES)]) });
		let answer = await ask({ method: "POST" });
		const port = movedTo(answer);
		if (port) {
			this.save({ ...this.kept, address: atPort(this.address, port) });
			answer = await ask({ method: "POST" });
		}
		if (!answer.ok) return (await whyNot(answer)).say;
		const { code, secret, seconds, pc } = (await answer.json()) as Waiting & { secret: string; seconds: number };
		if (!code || !KEY.test(secret)) return STRANGE;
		this.waiting = { code, pc };
		this.changed();
		const until = Date.now() + seconds * 1000;
		while (Date.now() < until) {
			await new Promise((done) => setTimeout(done, LOOKS));
			if (stop.aborted) return undefined;
			// One look that gets nowhere is no reason to give the code up.
			const look = await ask({ headers: bearer(secret) }).catch(() => undefined);
			if (stop.aborted) return undefined;
			if (look?.status === 200) {
				const { as, key } = (await look.json()) as { as: string; key: string };
				if (as !== "remote") return AS_DISPLAY;
				if (!KEY.test(key)) return STRANGE;
				this.save({ address: this.address, key, from: placeOf(this.address) });
				this.waiting = undefined;
				this.again();
				return undefined;
			}
			if (look && look.status !== 202 && look.status < 500 && look.status !== 429) break;
		}
		return "This code is no good any more. Ask for another one.";
	}
}
