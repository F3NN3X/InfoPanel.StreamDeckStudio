// What the settings of a key are told and what they ask: the lists to choose from, the address, and the code.

import streamDeck from "@elgato/streamdeck";
import { addressOf, isOpenOnNetwork } from "./sidegrid/address";
import type { Settings } from "./keys/faces";
import type { Link } from "./sidegrid/link";
import { chosen, pagesOf, type Told } from "./sidegrid/told";
import type { Readings } from "./sidegrid/values";
import type { Listed } from "./sidegrid/written";

type Item = { label: string; value: string };
type Group = { label: string; children: Item[] };

const MINUTES: Item[] = [
	{ label: "5 minutes", value: "5" },
	{ label: "15 minutes", value: "15" },
	{ label: "30 minutes", value: "30" },
	{ label: "1 hour", value: "60" },
	{ label: "2 hours", value: "120" },
	{ label: "4 hours", value: "240" },
	{ label: "8 hours", value: "480" },
	{ label: "1 day", value: "1440" },
	{ label: "Until I press again", value: "always" },
];

/** Those that a key can say nothing about. */
const UNREAD = new Set(["series", "meter"]);

/** Every value, below what it comes from. Of two with one title, each has its name behind it. */
function valuesOf({ list }: Readings): Group[] {
	const groups = new Map<string, Item[]>();
	const titles = new Map<string, number>();
	const both = (one: Listed) => `${one.from}\n${one.title}`;
	for (const one of list) titles.set(both(one), (titles.get(both(one)) ?? 0) + 1);
	for (const one of list) {
		const { name, title, from, unit, type } = one;
		if (UNREAD.has(type)) continue;
		const isTwice = titles.get(both(one)) !== 1;
		const label = `${title}${unit ? ` (${unit})` : ""}${isTwice ? `, ${name}` : ""}`;
		groups.set(from, [...(groups.get(from) ?? []), { label, value: name }]);
	}
	return [...groups].map(([label, children]) => ({ label, children: children.sort((a, b) => a.label.localeCompare(b.label)) }));
}

const LISTS: Record<string, (told: Told | undefined, settings: Settings, values: Readings) => (Item | Group)[]> = {
	displays: (told, { display }) => [
		{ label: "All displays", value: "" },
		...(told?.displays ?? []).map(({ id, title }) => ({ label: title, value: id })),
		...(told && display && chosen(told, display).length === 0 ? [{ label: "A display that is gone", value: display }] : []),
	],
	pages: (told, { display }) => (told ? pagesOf(chosen(told, display)) : []).map(({ id, title }) => ({ label: title, value: id })),
	// What a press opens, on every display that has this page.
	opens: (told) => [
		{ label: "Nothing", value: "" },
		...(told ? pagesOf(told.displays) : []).map(({ id, title }) => ({ label: title, value: id })),
	],
	values: (_told, _settings, values) => valuesOf(values),
	screens: (told) => [
		{ label: "The display's own screen", value: "own" },
		...(told?.screens ?? []).map(({ name, title }) => ({ label: title, value: name })),
	],
	minutes: () => MINUTES,
	tests: (told) => (told?.tests ?? []).map(({ id, title }) => ({ label: title, value: id })),
};

type Asked = { event?: string; address?: string };

/** Keeps the settings that are open right. */
export function serveSettings(link: Link): void {
	const send = (payload: object) => streamDeck.ui.sendToPropertyInspector(JSON.parse(JSON.stringify(payload)));
	const connection = (wrong?: string) => {
		const { address, status, why, waiting, trouble } = link;
		const values = link.values.trouble;
		return send({ event: "connection", address, status, why, waiting, trouble, wrong, values, isOpen: isOpenOnNetwork(address) });
	};
	const lists = async (names: string[]) => {
		const settings = ((await streamDeck.ui.action?.getSettings()) ?? {}) as Settings;
		for (const event of names) await send({ event, items: LISTS[event]?.(link.told, settings, link.values) });
	};

	let last = "";
	link.onChange(() => {
		void connection();
		const told = JSON.stringify(Object.values(LISTS).map((list) => list(link.told, {}, link.values)));
		if (told === last) return;
		last = told;
		void lists(Object.keys(LISTS));
	});
	// Which pages there are is a matter of the display.
	streamDeck.settings.onDidReceiveSettings(() => void lists(["pages"]));
	streamDeck.ui.onSendToPlugin(({ payload }) => {
		const { event = "", address: typed = "" } = (payload ?? {}) as Asked;
		if (event === "values") link.values.lookAgain();
		if (event in LISTS) void lists([event]);
		else if (event === "connection") void connection();
		else if (event === "let-in") void link.letIn();
		else if (event === "address") {
			const address = addressOf(typed);
			if (address) link.moveTo(address);
			void connection(address ? undefined : "This is no address. It looks like http://127.0.0.1:3922.");
		}
	});
}
