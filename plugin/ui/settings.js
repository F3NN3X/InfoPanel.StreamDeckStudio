// The settings of every key: the parts that this key has, and the connection, which is the same for all.
const { streamDeckClient } = window.SDPIComponents;
const at = (id) => document.getElementById(id);

const TITLES = {
	starting: "Looking for Sidegrid",
	here: "Connected",
	"not-let-in": "Not let in yet",
	away: "Sent away",
	gone: "Sidegrid isn't there",
};
const SAYS = {
	starting: "",
	here: "To end this, send the remote away in Sidegrid, under Screens.",
	"not-let-in": "Sidegrid has to let this Stream Deck in once. Get a code here, and type it in Sidegrid.",
	away: "Sidegrid doesn't know this Stream Deck any more. To use the keys again, get a new code and type it in Sidegrid.",
};

/** The address as it was last told. One that is being typed is only written over when this is another one. */
let known;

function show({ address, status, why, waiting, trouble, wrong, values, isOpen }) {
	at("connection").dataset.status = status;
	at("title").textContent = waiting ? `Type this code in Sidegrid on ${waiting.pc}` : TITLES[status];
	const gone = `${why} Start Sidegrid, or correct the address below. The keys look for it again and again by themselves.`;
	at("say").textContent = trouble ?? (waiting ? "" : (SAYS[status] ?? gone));
	at("say").className = trouble ? "bad" : "";
	at("code").textContent = waiting?.code ?? "";
	at("code").hidden = !waiting;
	at("how").hidden = !waiting;
	at("let-in").hidden = Boolean(waiting) || !["not-let-in", "away"].includes(status);
	at("let-in").disabled = false;
	at("wrong").textContent = wrong ?? "";
	at("wrong").hidden = !wrong;
	at("open").hidden = !isOpen;
	for (const id of ["refused", "old"]) at(id).hidden = status !== "here" || values !== id;
	if (address !== known) at("address").value = address;
	known = address;
}

const ask = (event, more) => streamDeckClient.send("sendToPlugin", { event, ...more });

streamDeckClient.sendToPropertyInspector.subscribe(({ payload }) => {
	if (payload?.event === "connection") show(payload);
});
at("let-in").addEventListener("click", () => {
	at("let-in").disabled = true;
	void ask("let-in");
});
at("address").addEventListener("change", () => void ask("address", { address: at("address").value }));

// A value is chosen from the list or typed: one setting with two parts, and the library doesn't tell the one of the other.
const parts = document.querySelectorAll('[setting="value"]');
for (const part of parts) {
	part.addEventListener("valuechange", () => {
		for (const other of parts) other.value = part.value;
	});
}

void streamDeckClient.getConnectionInfo().then(({ actionInfo }) => {
	const kind = actionInfo.action.split(".").at(-1);
	for (const part of document.querySelectorAll("[data-for]")) part.hidden = !part.dataset.for.split(" ").includes(kind);
	void ask("connection");
});
