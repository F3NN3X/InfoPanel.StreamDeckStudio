// A Sidegrid server on a folder of its own, at a free port of this PC only. SIDEGRID_SERVER says where the program is: a debug build of
// sidegrid-server, which never opens the folder of the Sidegrid that is installed.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PROGRAM = process.env.SIDEGRID_SERVER;
if (!PROGRAM) throw new Error("Set SIDEGRID_SERVER to a debug build of sidegrid-server.exe.");

export const SCREEN = {
	format: 1,
	title: "Desk",
	size: { width: 1200, height: 480 },
	grid: { columns: 4, rows: 2 },
	theme: "sidegrid/classic",
	pages: [
		{ id: "pc", title: "PC", icon: "home", cards: [] },
		{ id: "game", title: "Game", icon: "game", cards: [] },
		{ id: "photos", title: "Photos", icon: { letters: "PH" }, cards: [] },
	],
	island: {},
};
const ALERTS = {
	format: 1,
	look: { seconds: 0 },
	alerts: [{ id: "disk-full", title: "The disk is nearly full", severity: "danger", when: { value: "clock.minute", above: 99 }, text: "It is full." }],
};

export class Server {
	port = 0;
	#scratch = mkdtempSync(join(tmpdir(), "sidegrid-deck-"));
	#folder = join(this.#scratch, "data");
	#temp = join(this.#scratch, "temp");
	#server;
	#token;
	/** The answer that goes on for as long as the display is connected. */
	#page;

	constructor() {
		mkdirSync(join(this.#folder, "state"), { recursive: true });
		mkdirSync(join(this.#folder, "screens"));
		mkdirSync(this.#temp);
		writeFileSync(join(this.#folder, "state/alerts.json"), JSON.stringify(ALERTS));
	}

	get address() {
		return `http://127.0.0.1:${this.port}`;
	}

	async start() {
		const env = { ...process.env, SIDEGRID_DATA_DIR: this.#folder, SIDEGRID_PORT: String(this.port), SIDEGRID_SOURCES: "clock" };
		delete env.SIDEGRID_TOUCH;
		this.#server = spawn(PROGRAM, { env: { ...env, TEMP: this.#temp, TMP: this.#temp }, stdio: ["ignore", "pipe", "ignore"] });
		const ended = once(this.#server, "exit").then(([code]) => Promise.reject(new Error(`the server ended with ${code}`)));
		ended.catch(() => {});
		const [line] = await Promise.race([ended, once(this.#server.stdout, "data")]);
		this.port = JSON.parse(String(line)).port;
		this.#token = JSON.parse(readFileSync(join(this.#folder, "state/run.json"), "utf8")).token;
	}

	async kill() {
		await this.#page?.body.cancel().catch(() => {});
		const ended = once(this.#server, "exit");
		this.#server.kill();
		await ended;
	}

	async remove() {
		if (this.#server?.exitCode === null && this.#server.signalCode === null) await this.kill();
		rmSync(this.#scratch, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
	}

	/** As the Sidegrid app asks. */
	async ask(method, path, body, key = this.#token) {
		const answer = await fetch(`${this.address}${path}`, {
			method,
			headers: { Authorization: `Bearer ${key}`, "If-None-Match": "*", "Content-Type": "application/json" },
			body: body && JSON.stringify(body),
		});
		const text = await answer.text();
		if (!answer.ok) throw new Error(`${method} ${path}: ${answer.status} ${text}`);
		return text ? JSON.parse(text) : undefined;
	}

	/** Lets a display in, as somebody does who types its code, and has it connected as its page would. */
	async addDisplay(title, screen) {
		const { code, secret } = await this.ask("POST", "/api/pair");
		const { id } = await this.ask("POST", "/api/displays/pair", { code, title, screen });
		const { key } = await this.ask("GET", "/api/pair", undefined, secret);
		this.#page = await fetch(`${this.address}/api/live`, { headers: { Authorization: `Bearer ${key}` } });
		if (!this.#page.ok) throw new Error(`/api/live: ${this.#page.status} ${await this.#page.text()}`);
		return id;
	}

	async display(id) {
		return (await this.ask("GET", "/api/control")).displays.find((one) => one.id === id);
	}
}
