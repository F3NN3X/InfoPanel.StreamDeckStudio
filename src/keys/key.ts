// A key on the deck: draws its face when that is another one, and sends what a press asks for.

import streamDeck, {
	SingletonAction,
	type DidReceiveSettingsEvent,
	type KeyAction,
	type KeyDownEvent,
	type WillAppearEvent,
	type WillDisappearEvent,
} from "@elgato/streamdeck";
import { draw } from "../draw/face";
import { asUrl } from "../draw/icons";
import { ID } from "../id";
import type { Link } from "../sidegrid/link";
import { faceOf, isAt, look, type Kind, type Settings } from "./faces";

interface Seen {
	action: KeyAction<Settings>;
	settings: Settings;
	drawn?: string;
}

export class Key extends SingletonAction<Settings> {
	override readonly manifestId: string;
	private readonly seen = new Map<string, Seen>();

	constructor(
		private readonly kind: Kind,
		private readonly link: Link,
	) {
		super();
		this.manifestId = `${ID}.${kind.id}`;
		link.onChange(() => {
			for (const one of this.seen.values()) this.show(one);
		});
	}

	private show(one: Seen): void {
		const face = faceOf(this.kind, this.link.status, this.link.told, one.settings);
		if (!face) return;
		const drawn = draw(face);
		if (drawn === one.drawn) return;
		one.drawn = drawn;
		void one.action.setImage(asUrl(drawn));
	}

	override onWillAppear({ action, payload }: WillAppearEvent<Settings>): void {
		if (!action.isKey()) return;
		const one = { action, settings: payload.settings };
		this.seen.set(action.id, one);
		this.show(one);
	}

	override onWillDisappear({ action }: WillDisappearEvent<Settings>): void {
		this.seen.delete(action.id);
	}

	override onDidReceiveSettings({ action, payload }: DidReceiveSettingsEvent<Settings>): void {
		const one = this.seen.get(action.id);
		if (!one) return;
		one.settings = payload.settings;
		this.show(one);
	}

	override async onKeyDown({ action, payload }: KeyDownEvent<Settings>): Promise<void> {
		const { status, told } = this.link;
		if (status !== "here" || !told) {
			this.link.hurry();
			return action.showAlert();
		}
		const at = look(this.kind, told, payload.settings);
		const change = isAt(at) ? this.kind.press(at) : undefined;
		if (change === "nothing") return;
		if (!change) return action.showAlert();
		const { display } = payload.settings;
		const why = await this.link.change(display ? { display, ...change } : change);
		if (why) {
			streamDeck.logger.info(`${this.kind.id}: ${why}`);
			return action.showAlert();
		}
		if (this.kind.saysDone) await action.showOk();
	}
}
