// A made-up Stream Deck app: the WebSocket that a plugin talks to, and what it remembers. The real one is never touched.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { WebSocketServer } from "ws";

const DEVICE = "deck";

export class Deck {
	/** What the app would keep on the disk for the plugin. */
	global = {};
	/** For each key by its name: the last picture, or what a strip shows, and what it was told since. */
	keys = new Map();
	/** What the plugin told the settings that are open, the last of each kind. */
	told = new Map();
	#id;
	#sockets = new Map();
	#server;
	#plugin;
	#folder;

	/** `folder` is the plugin that was built, or better a copy: it writes its log there. */
	static async start(folder, id) {
		const deck = new Deck();
		deck.#id = id;
		deck.#folder = folder;
		deck.#server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
		await once(deck.#server, "listening");
		deck.#server.on("connection", (socket) => {
			socket.on("message", (text) => deck.#hear(socket, JSON.parse(String(text))));
		});
		await deck.startPlugin();
		return deck;
	}

	get port() {
		return this.#server.address().port;
	}

	async startPlugin() {
		const info = {
			application: { font: "Segoe UI", language: "en", platform: "windows", platformVersion: "10.0", version: "7.1.0.0" },
			colors: {},
			devicePixelRatio: 1,
			devices: [{ id: DEVICE, name: "Made up", size: { columns: 5, rows: 3 }, type: 0 }],
			plugin: { uuid: this.#id, version: "1.0.0.0" },
		};
		const args = ["-port", this.port, "-pluginUUID", "plugin", "-registerEvent", "registerPlugin", "-info", JSON.stringify(info)];
		// What an earlier one drew says nothing about this one.
		for (const key of this.keys.values()) key.image = key.strip = undefined;
		this.#plugin = spawn(process.execPath, ["bin/plugin.js", ...args.map(String)], { cwd: this.#folder, stdio: ["ignore", "ignore", "inherit"] });
		const ended = once(this.#plugin, "exit").then(([code]) => Promise.reject(new Error(`the plugin ended with ${code}`)));
		ended.catch(() => {});
		await Promise.race([ended, this.until(() => this.#sockets.has("plugin"))]);
		for (const name of this.keys.keys()) this.#appear(name);
	}

	async stopPlugin() {
		const ended = once(this.#plugin, "exit");
		this.#plugin.kill();
		await ended;
		this.#sockets.delete("plugin");
	}

	async stop() {
		await this.stopPlugin();
		for (const socket of this.#server.clients) socket.terminate();
		await new Promise((done) => this.#server.close(done));
	}

	#send(event, name, more = {}) {
		const { kind } = this.keys.get(name);
		this.#say("plugin", { event, action: `${this.#id}.${kind}`, context: name, device: DEVICE, ...more });
	}

	#say(to, message) {
		this.#sockets.get(to)?.send(JSON.stringify(message));
	}

	#payload(name) {
		const { kind, settings } = this.keys.get(name);
		const controller = kind.endsWith("-dial") ? "Encoder" : "Keypad";
		return { settings, coordinates: { column: 0, row: 0 }, controller, isInMultiAction: false };
	}

	#appear(name) {
		this.#send("willAppear", name, { payload: this.#payload(name) });
	}

	#hear(socket, { event, context, payload, id, uuid, action }) {
		if (event === "registerPlugin" || event === "registerPropertyInspector") return this.#sockets.set(uuid, socket);
		const key = this.keys.get(context);
		const isPage = this.#sockets.get("page") === socket;
		if (event === "getGlobalSettings") this.#say("plugin", { event: "didReceiveGlobalSettings", id, payload: { settings: this.global } });
		else if (event === "setGlobalSettings") this.global = payload;
		else if (event === "getSettings") this.#send("didReceiveSettings", context, { id, payload: this.#payload(context) });
		else if (event === "setImage") {
			// Another key can be gone when its last picture comes.
			if (key) Object.assign(key, { image: decodeURIComponent(payload.image), draws: (key.draws ?? 0) + 1 });
		}
		else if (event === "setFeedback") key.strip = payload;
		else if (event === "showAlert" || event === "showOk") key[event] = (key[event] ?? 0) + 1;
		else if (event === "sendToPropertyInspector") {
			this.told.set(payload.event, payload);
			this.#say("page", { event, action, context, payload });
		} else if (event === "sendToPlugin" && isPage) this.ask(this.open, payload);
		else if (event === "setSettings" && isPage) this.set(this.open, payload);
		return undefined;
	}

	/** Puts a key on the deck. */
	put(name, kind, settings = {}) {
		this.keys.set(name, { kind, settings });
		this.#appear(name);
	}

	/** Takes it away again, as another page of the deck does. */
	take(name) {
		this.#send("willDisappear", name, { payload: this.#payload(name) });
		this.keys.delete(name);
	}

	/** Somebody chose this in the settings of the key. */
	set(name, settings) {
		this.keys.get(name).settings = settings;
		this.#send("didReceiveSettings", name, { payload: this.#payload(name) });
	}

	press(name) {
		this.#send("keyDown", name, { payload: this.#payload(name) });
	}

	turn(name, ticks) {
		this.#send("dialRotate", name, { payload: { ...this.#payload(name), ticks, pressed: false } });
	}

	push(name) {
		this.#send("dialDown", name, { payload: this.#payload(name) });
	}

	/** Opens the settings of a key. */
	openSettings(name) {
		if (this.open) this.#send("propertyInspectorDidDisappear", this.open);
		this.open = name;
		this.#send("propertyInspectorDidAppear", name);
	}

	/** The settings that are open ask the plugin. */
	ask(name, payload) {
		this.#send("sendToPlugin", name, { payload });
	}

	/** What is written on a key, or on the strip of a dial. */
	words(name) {
		const { image, strip } = this.keys.get(name);
		if (strip) return `${strip.title.value}, ${strip.value.value}`;
		return [...(image ?? "").matchAll(/<text[^>]*>([^<]*)</g)].map(([, text]) => text).join(" ");
	}

	async until(is, what = String(is), within = 8000) {
		const end = Date.now() + within;
		while (!is()) {
			if (Date.now() > end) throw new Error(`waited too long for: ${what}`);
			await new Promise((done) => setTimeout(done, 20));
		}
	}

	async shows(name, words, within) {
		try {
			await this.until(() => this.words(name) === words, "", within);
		} catch {
			throw new Error(`"${name}" shows "${this.words(name)}", and not "${words}"`);
		}
	}
}
