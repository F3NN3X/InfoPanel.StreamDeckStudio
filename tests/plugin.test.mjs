// The plugin as it is built, between a made-up Stream Deck app and a real server on a folder of its own.
import assert from "node:assert/strict";
import { once } from "node:events";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { ID } from "../src/id.ts";
import { Deck } from "./made-up-deck.mjs";
import { SCREEN, Server } from "./scratch-server.mjs";

const scratch = mkdtempSync(join(tmpdir(), "sidegrid-plugin-"));
const folder = join(scratch, `${ID}.sdPlugin`);
const server = new Server();
let deck;
let desk;

/** The plugin asks for a code, and somebody types it. */
async function letIn(as = "remotes") {
	deck.openSettings("page");
	deck.ask("page", { event: "let-in" });
	await deck.until(() => deck.told.get("connection")?.waiting, "a code");
	const { code } = deck.told.get("connection").waiting;
	return server.ask("POST", `/api/${as}/pair`, { code, title: "Stream Deck" });
}

const is = async (what, want) => {
	const end = Date.now() + 10_000;
	while ((await server.display(desk))[what] !== want) {
		if (Date.now() > end) assert.equal((await server.display(desk))[what], want, what);
		await new Promise((done) => setTimeout(done, 30));
	}
};

before(async () => {
	await server.start();
	await server.ask("PUT", "/api/files/screens/desk", SCREEN);
	await server.ask("PUT", "/api/files/screens/other", { ...SCREEN, title: "Other", pages: SCREEN.pages.slice(0, 1) });
	desk = await server.addDisplay("Desk", "mine/desk");
	cpSync(join(import.meta.dirname, "../build", `${ID}.sdPlugin`), folder, { recursive: true });
	deck = await Deck.start(folder, ID);
	const display = desk;
	deck.put("page", "page", { display, page: "game" });
	deck.put("next", "next", { display });
	deck.put("back", "back");
	deck.put("screen", "screen", { display, screen: "mine/other" });
	deck.put("own", "screen", { screen: "own" });
	deck.put("lock", "lock", { display });
	deck.put("alerts", "alerts");
	deck.put("test", "test", { test: "disk-full" });
	deck.put("mute", "mute", { minutes: "90" });
	deck.put("always", "mute", { minutes: "always" });
	deck.put("reload", "reload", { display });
	deck.put("dim", "dim", { level: "20", back: "90" });
	deck.put("dial", "dim-dial", { display });
	deck.put("island", "island", { display });
	deck.put("agents", "agents");
	deck.put("value", "value", { value: "cpu.load" });
});

after(async () => {
	await deck?.stop();
	await server.remove();
	rmSync(scratch, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

test("it is let in with a code, and never as a display", { timeout: 60_000 }, async () => {
	await deck.shows("page", "Not let in See settings");
	await deck.shows("dial", "See settings, Not let in");
	deck.press("page");
	await deck.until(() => deck.keys.get("page").showAlert === 1, "the sign that it can't");
	deck.openSettings("page");
	deck.ask("page", { event: "address", address: "not an address" });
	await deck.until(() => deck.told.get("connection")?.wrong, "that it is no address");
	deck.ask("page", { event: "address", address: server.address.slice("http://".length) });
	await deck.until(() => deck.global.address === server.address, "the address");

	await letIn("displays");
	await deck.until(() => deck.told.get("connection").trouble, "that a display is no remote");
	assert.equal(deck.global.key, undefined);

	// That display is still there, so each key says which one it is for.
	await letIn();
	await deck.shows("page", "Game Desk");
	assert.match(deck.global.key, /^\w+/);
	assert.ok(!JSON.stringify([...deck.told.values()]).includes(deck.global.key), "the settings of a key aren't told the key");
	deck.ask("page", { event: "pages" });
	await deck.until(() => deck.told.get("pages")?.items.length === 3, "the pages to choose from");
});

test("each key does what it says, and shows it", { timeout: 60_000 }, async () => {
	await deck.shows("next", "Game Desk");
	deck.press("page");
	await is("page", "game");
	await deck.shows("next", "Photos Desk");
	assert.match(deck.keys.get("page").image, /fill="#5aa9ff"/, "it is lit");
	deck.press("next");
	await is("page", "photos");
	deck.press("back");
	await is("page", "game");

	deck.press("lock");
	await is("locked", true);
	await deck.shows("lock", "Locked Desk");
	const before = deck.keys.get("next").showAlert ?? 0;
	deck.press("next");
	await deck.until(() => deck.keys.get("next").showAlert === before + 1, "that a locked page stays");
	deck.press("lock");
	await is("locked", false);
	await deck.shows("lock", "Not locked Desk");

	deck.press("screen");
	await is("screen", "mine/other");
	await deck.shows("page", "Not on this screen Desk");
	deck.press("own");
	await is("screen", "mine/desk");
	await deck.shows("page", "Game Desk");

	await deck.shows("alerts", "Nothing new");
	deck.press("test");
	await deck.until(() => deck.keys.get("test").showOk === 1, "that the test was sent");
	await deck.shows("alerts", "1 Alert");
	deck.press("alerts");
	await deck.shows("alerts", "Nothing new");

	await deck.shows("mute", "Mute 1 h 30 min");
	deck.press("mute");
	await deck.shows("mute", "Muted 1 h 30 min");
	await deck.shows("alerts", "Muted");
	deck.press("mute");
	await deck.shows("alerts", "Nothing new");
	deck.press("always");
	await deck.shows("mute", "Muted Until a press");
	deck.press("always");
	await deck.shows("always", "Mute Until a press");

	deck.press("reload");
	await deck.until(() => deck.keys.get("reload").showOk === 1, "that it loads again");

	deck.press("dim");
	await is("brightness", 20);
	await deck.shows("dim", "20 %");
	deck.press("dim");
	await deck.shows("dial", "Desk, 90 %");
	deck.turn("dial", -2);
	deck.turn("dial", -1);
	await is("brightness", 75);
	await deck.shows("dial", "Desk, 75 %");
	deck.push("dial");
	await is("brightness", 30);

	const { island } = await server.display(desk);
	assert.equal(island, true);
	deck.press("island");
	await is("island", false);
	await deck.shows("island", "No island now Desk");
	deck.press("island");
	await is("island", true);

	await deck.shows("agents", "No agent waits");
	deck.press("agents");
});

const mayRead = async (reads) => {
	const { remotes } = await server.ask("GET", "/api/remotes");
	await server.ask("PUT", `/api/remotes/${remotes[0].id}`, { reads });
};

test("a value is shown once it may be read, and follows it", { timeout: 60_000 }, async () => {
	await deck.shows("value", "May not read values See settings");
	deck.openSettings("value");
	deck.ask("value", { event: "connection" });
	await deck.until(() => deck.told.get("connection").values === "refused", "that the settings say so");
	await mayRead(true);
	await deck.shows("value", "Processor load 41 %");
	await deck.until(() => deck.told.get("connection").values === undefined, "that the settings say so no more");
	await deck.until(() => deck.told.get("values")?.items.some(({ children }) => children.some(({ value }) => value === "cpu.load")), "the list");
	server.load = 64.4;
	await deck.shows("value", "Processor load 64 %");
	deck.set("value", { value: " cpu.load ", title: "Busy", decimals: "1", high: "100", page: "photos" });
	await deck.shows("value", "Busy 64.4 %");
	assert.match(deck.keys.get("value").image, /width="72" fill="#5aa9ff"/, "the bar is as full");
	deck.press("value");
	await is("page", "photos");
	deck.press("back");
	await is("page", "game");
	deck.set("value", { value: "no.such.value" });
	await deck.shows("value", "No value now no.such.value");
	deck.set("value", { value: "cpu.load" });
	await deck.shows("value", "Processor load 64 %");
	await mayRead(false);
	await deck.shows("value", "May not read values See settings");
	await mayRead(true);
	await deck.shows("value", "Processor load 64 %");
	deck.openSettings("page");
});

test("it comes back when the server does, and after a start of its own", { timeout: 90_000 }, async () => {
	await server.kill();
	await deck.shows("page", "No Sidegrid See settings");
	deck.press("page");
	await server.start();
	await deck.shows("page", "Game Desk", 40_000);
	server.load = 12;
	await deck.shows("value", "Processor load 12 %");
	await deck.stopPlugin();
	await deck.startPlugin();
	await deck.shows("page", "Game Desk");
	const { remotes } = await server.ask("GET", "/api/remotes");
	assert.equal(remotes.length, 1);
});

test("who was sent away is told so, and has no key any more", { timeout: 60_000 }, async () => {
	const { key } = deck.global;
	const { remotes } = await server.ask("GET", "/api/remotes");
	await server.ask("DELETE", `/api/remotes/${remotes[0].id}`);
	await deck.shows("page", "Sent away See settings");
	assert.deepEqual(deck.global, { address: server.address, away: true });
	await deck.stopPlugin();
	await deck.startPlugin();
	await deck.until(() => deck.words("next") === "Sent away See settings", "that it still knows");
	await letIn();
	await deck.shows("page", "Game Desk");
	const logs = readdirSync(join(folder, "logs")).map((file) => readFileSync(join(folder, "logs", file), "utf8"));
	assert.ok(logs.join("").includes("locked"), "the log says why a press did nothing");
	for (const secret of [key, deck.global.key]) assert.ok(!logs.join("").includes(secret), "no key is in the log");
});

/** A made-up server that says this on the live connection, and then nothing more. */
async function says(...events) {
	const made = createServer((_request, answer) => {
		made.asked = (made.asked ?? 0) + 1;
		answer.writeHead(200, { "content-type": "text/event-stream" });
		for (const [event, data] of events) answer.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
	});
	made.listen(0, "127.0.0.1");
	await once(made, "listening");
	return made;
}

test("it follows to another port, and doesn't believe a dead connection", { timeout: 60_000 }, async () => {
	const told = { ...(await server.ask("GET", "/api/control")), muted: undefined };
	const silent = await says(["open", { version: 1, every: 200 }], ["state", told]);
	const { port } = silent.address();
	const left = await says(["open", { version: 1, every: 10_000 }], ["moved", { from: 1, to: port }]);
	try {
		deck.ask("page", { event: "address", address: `http://127.0.0.1:${left.address().port}` });
		await deck.until(() => deck.global.address === `http://127.0.0.1:${port}`, "the other port");
		await deck.until(() => silent.asked === 2, "another connection after the silence");
		assert.equal(left.asked, 1);
		// The key only goes where it came from.
		const { asked } = silent;
		deck.ask("page", { event: "address", address: `http://localhost:${port}` });
		await deck.until(() => deck.words("next") === "Not let in See settings", "that it has no key for there");
		assert.equal(silent.asked, asked);
		deck.ask("page", { event: "address", address: server.address });
		await deck.shows("page", "Game Desk");
	} finally {
		for (const made of [silent, left]) made.close().closeAllConnections();
	}
});

test("it goes on asking where its key is not known for a while", { timeout: 60_000 }, async () => {
	const told = { ...(await server.ask("GET", "/api/control")), muted: undefined };
	const { key } = deck.global;
	let asked = 0;
	const other = createServer((_request, answer) => {
		if (++asked === 1) {
			answer.writeHead(401, { "content-type": "application/json" });
			answer.end(JSON.stringify({ error: { code: "paired", say: "It isn't known here." } }));
			return;
		}
		answer.writeHead(200, { "content-type": "text/event-stream" });
		answer.write(`event: open\ndata: {"version":1,"every":10000}\n\nevent: state\ndata: ${JSON.stringify(told)}\n\n`);
	});
	other.listen(0, "127.0.0.1");
	await once(other, "listening");
	try {
		deck.ask("page", { event: "address", address: `http://127.0.0.1:${other.address().port}` });
		await deck.shows("page", "Sent away See settings");
		assert.equal(deck.global.key, key);
		await deck.shows("page", "Game Desk", 20_000);
	} finally {
		other.close().closeAllConnections();
	}
});

/** A made-up server that gives values, and writes down what it is asked. `gives`: whether it is new enough for them. */
async function givesValues(told, gives = true) {
	const made = { asked: [], looks: 0, most: 0, lines: 0, now: {}, list: [] };
	let waiting = 0;
	let live;
	const say = (event, data) => live.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
	made.tell = (values) => {
		Object.assign(made.now, values);
		say("values", { values });
	};
	made.end = () => live.end();
	const http = createServer(async (request, answer) => {
		const no = (status, code) => answer.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify({ error: { code, say: "No." } }));
		if (request.url === "/api/control/live") {
			live = answer.writeHead(200, { "content-type": "text/event-stream" });
			made.lines++;
			say("open", { version: 1, every: 10_000, ...(gives && { connection: `line-${made.lines}` }) });
			return say("state", told);
		}
		if (!gives) return no(404, "missing");
		if (request.url === "/api/control/values") made.looks++;
		if (request.url === "/api/control/values") return answer.writeHead(200).end(JSON.stringify({ values: made.list }));
		let body = "";
		for await (const piece of request) body += piece;
		made.most = Math.max(made.most, ++waiting);
		await new Promise((done) => setTimeout(done, 60));
		waiting--;
		const { names } = JSON.parse(body);
		made.asked.push([request.url.split("/").at(-2), names]);
		answer.writeHead(204).end();
		if (names.length > 0) say("values", { values: Object.fromEntries(names.map((name) => [name, made.now[name] ?? null])) });
	});
	http.listen(0, "127.0.0.1");
	await once(http, "listening");
	made.address = `http://127.0.0.1:${http.address().port}`;
	made.close = () => http.close().closeAllConnections();
	return made;
}

test("only the values of keys that are seen are asked for, all at once, and again on a new connection", { timeout: 60_000 }, async () => {
	const told = { ...(await server.ask("GET", "/api/control")), muted: undefined };
	const made = await givesValues(told);
	const old = await givesValues(told, false);
	const last = () => JSON.stringify(made.asked.at(-1));
	const asks = (line, names) => deck.until(() => last() === JSON.stringify([line, names]), `${line} ${names}, and not ${last()}`);
	made.list = [{ name: "net.down", title: "Download", from: "This PC", type: "number", unit: "B/s" }];
	made.now = { "net.down": 12_345_678, "obs.recording": true, services: [1, 2, 3], washer: "rinsing" };
	try {
		deck.put("down", "value", { value: "net.down" });
		deck.put("same", "value", { value: "net.down", title: "Same" });
		deck.put("recording", "value", { value: "obs.recording" });
		deck.put("list", "value", { value: "services" });
		deck.put("wrong", "value", { value: "two words" });
		deck.put("empty", "value");
		deck.ask("page", { event: "address", address: made.address });
		await asks("line-1", ["cpu.load", "net.down", "obs.recording", "services"]);
		await deck.shows("down", "Download 12.3 MB/s");
		await deck.shows("same", "Same 12.3 MB/s");
		await deck.shows("recording", "obs.recording On");
		await deck.shows("list", "services 3");
		await deck.shows("wrong", "Not a name See settings");
		await deck.shows("empty", "Choose a value See settings");
		await deck.shows("value", "No value now cpu.load");

		// What reads the same isn't drawn again, and what changes often isn't drawn each time.
		const { draws } = deck.keys.get("down");
		made.tell({ "net.down": 12_345_999, "obs.recording": false });
		await deck.shows("recording", "obs.recording Off");
		assert.equal(deck.keys.get("down").draws, draws);
		for (let i = 1; i <= 50; i++) made.tell({ "net.down": i * 1e6 });
		await deck.shows("down", "Download 50.0 MB/s");
		assert.ok(deck.keys.get("down").draws - draws < 10, "it isn't drawn fifty times");

		deck.take("recording");
		deck.take("list");
		deck.put("washer", "value", { value: "washer" });
		await asks("line-1", ["cpu.load", "net.down", "washer"]);
		await deck.shows("washer", "washer rinsing");
		assert.equal(made.most, 1, "one request at a time");

		// Sidegrid lists some only once it has read them.
		deck.put("disk", "value", { value: "disk.read" });
		await deck.shows("disk", "No value now disk.read");
		made.list.push({ name: "disk.read", title: "Disk", from: "This PC", type: "number", unit: "B/s" });
		made.tell({ "disk.read": 4_500_000 });
		await deck.shows("disk", "Disk 4.5 MB/s");
		// One that is never listed doesn't have the list read each time, and a sign that no picture can hold is left out.
		const { looks } = made;
		for (const word of ["spin", "dry", "do\u0001ne"]) made.tell({ washer: word });
		await deck.shows("washer", "washer done");
		assert.equal(made.looks, looks);
		deck.take("disk");
		await asks("line-1", ["cpu.load", "net.down", "washer"]);

		made.end();
		await asks("line-2", ["cpu.load", "net.down", "washer"]);

		deck.ask("page", { event: "address", address: old.address });
		await deck.shows("down", "Sidegrid is too old See settings");
		deck.ask("page", { event: "address", address: server.address });
		// It was let in anew meanwhile, and nobody has let it read values since.
		await deck.shows("value", "May not read values See settings");
	} finally {
		for (const one of [made, old]) one.close();
	}
});
