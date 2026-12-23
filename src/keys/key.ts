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
import { throttle, type Throttle } from "../throttle";
import { faceOf, isAt, look, type Kind, type Settings } from "./faces";

/** A key is drawn at most this often: the Stream Deck app takes ten pictures a second. */
const DRAWS = 100;

interface Seen {
	action: KeyAction<Settings>;
	settings: Settings;
	gate: Throttle;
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
		const show = () => {
			for (const one of this.seen.values()) this.show(one);
		};
		link.onChange(show);
		if (kind.wants) link.values.onNow(show);
	}

	private show(one: Seen): void {
		one.gate.call(() => this.draw(one));
	}

	private want({ action, settings }: Seen): void {
		if (this.kind.wants) this.link.values.want(action.id, this.kind.wants(settings));
	}

	private draw(one: Seen): void {
		const { status, told, values } = this.link;
		const face = faceOf(this.kind, status, told, one.settings, values);
		if (!face) return;
		const drawn = draw(face);
		if (drawn === one.drawn) return;
		one.drawn = drawn;
		void one.action.setImage(asUrl(drawn));
	}

	override onWillAppear({ action, payload }: WillAppearEvent<Settings>): void {
		if (!action.isKey()) return;
		const one = { action, settings: payload.settings, gate: throttle(DRAWS) };
		this.seen.set(action.id, one);
		this.want(one);
		this.show(one);
	}

	override onWillDisappear({ action }: WillDisappearEvent<Settings>): void {
		this.seen.get(action.id)?.gate.cancel();
		this.seen.delete(action.id);
		this.link.values.leave(action.id);
	}

	override onDidReceiveSettings({ action, payload }: DidReceiveSettingsEvent<Settings>): void {
		const one = this.seen.get(action.id);
		if (!one) return;
		one.settings = payload.settings;
		this.want(one);
		this.show(one);
	}

	override async onKeyDown({ action, payload }: KeyDownEvent<Settings>): Promise<void> {
		const { status, told, values } = this.link;
		if (status !== "here" || !told) {
			this.link.hurry();
			return action.showAlert();
		}
		const at = look(this.kind, told, payload.settings, values);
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
