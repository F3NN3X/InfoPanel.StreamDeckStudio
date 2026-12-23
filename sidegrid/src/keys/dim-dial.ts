// The dial for the brightness: turning changes it, a press or a touch goes between dark and bright.

import streamDeck, {
	SingletonAction,
	type DialAction,
	type DialDownEvent,
	type DialRotateEvent,
	type DidReceiveSettingsEvent,
	type FeedbackPayload,
	type TouchTapEvent,
	type WillAppearEvent,
	type WillDisappearEvent,
} from "@elgato/streamdeck";
import { truncate } from "../../../src/render/text";
import { throttle, type Throttle } from "../../../src/throttle";
import { COLORS } from "../draw/face";
import { asUrl, iconAlone, type Drawn } from "../draw/icons";
import { ID } from "../id";
import type { Link, Status } from "../link";
import { chosen, type Display, type Told } from "../told";
import { brightnessOf, isDark, levels, TROUBLES, type Settings } from "./faces";

const STEP = 5;
/** What is turned within this time is sent at once. */
const GATHER = 120;
/** So long after the last turn it shows what was asked for, and not what the display is on its way through. */
const SETTLES = 1000;

interface Seen {
	action: DialAction<Settings>;
	settings: Settings;
	gate: Throttle;
	/** What was asked for just now. */
	asked?: number;
	timer?: ReturnType<typeof setTimeout>;
	drawn?: string;
}

function strip(icon: Drawn, title: string, value: string, level: number, color: string): FeedbackPayload {
	return {
		icon: asUrl(iconAlone(icon, 40, color)),
		title: { value: truncate(title, 18), color: COLORS.label },
		value: { value, color: COLORS.text },
		bar: { value: level, bar_fill_c: color, bar_bg_c: COLORS.track },
	};
}

/** What the touch strip shows. `asked` goes before what is told. */
export function dimStrip(status: Status, told: Told | undefined, settings: Settings, asked?: number): FeedbackPayload | undefined {
	if (status !== "here") {
		if (status === "starting") return undefined;
		const { icon, text, small = "" } = TROUBLES[status];
		return strip(icon, small, text, 0, status === "away" ? COLORS.danger : COLORS.label);
	}
	if (!told) return undefined;
	const displays = chosen(told, settings.display);
	if (displays.length === 0) return strip("screen", "See settings", settings.display ? "Display is gone" : "No display", 0, COLORS.label);
	const now = asked ?? brightnessOf(displays);
	const [one] = displays;
	const title = displays.length === 1 && one ? one.title : "All displays";
	const icon = (now === undefined ? isDark(displays, settings) : now <= levels(settings).dark) ? "dark" : "bright";
	return strip(icon, title, now === undefined ? "Different" : `${now} %`, now ?? 0, COLORS.accent);
}

export class DimDial extends SingletonAction<Settings> {
	override readonly manifestId = `${ID}.dim-dial`;
	private readonly seen = new Map<string, Seen>();

	constructor(private readonly link: Link) {
		super();
		link.onChange(() => {
			for (const one of this.seen.values()) this.show(one);
		});
	}

	private displays(one: Seen): Display[] {
		const { status, told } = this.link;
		return status === "here" && told ? chosen(told, one.settings.display) : [];
	}

	private show(one: Seen): void {
		const feedback = dimStrip(this.link.status, this.link.told, one.settings, one.asked);
		const drawn = JSON.stringify(feedback);
		if (!feedback || drawn === one.drawn) return;
		one.drawn = drawn;
		void one.action.setFeedback(feedback);
	}

	override onWillAppear({ action, payload }: WillAppearEvent<Settings>): void {
		if (!action.isDial()) return;
		const one = { action, settings: payload.settings, gate: throttle(GATHER) };
		this.seen.set(action.id, one);
		this.show(one);
	}

	override onWillDisappear({ action }: WillDisappearEvent<Settings>): void {
		const one = this.seen.get(action.id);
		clearTimeout(one?.timer);
		this.seen.delete(action.id);
	}

	override onDidReceiveSettings({ action, payload }: DidReceiveSettingsEvent<Settings>): void {
		const one = this.seen.get(action.id);
		if (!one) return;
		one.settings = payload.settings;
		this.show(one);
	}

	override async onDialRotate({ action, payload }: DialRotateEvent<Settings>): Promise<void> {
		const one = this.seen.get(action.id);
		const from = one && (one.asked ?? this.displays(one)[0]?.brightness);
		if (!one || from === undefined) return this.cannot(action);
		this.ask(one, Math.round(from) + payload.ticks * STEP);
	}

	override onDialDown({ action }: DialDownEvent<Settings>): Promise<void> {
		return this.toggle(action);
	}

	override onTouchTap({ action }: TouchTapEvent<Settings>): Promise<void> {
		return this.toggle(action);
	}

	private async toggle(action: DialAction<Settings>): Promise<void> {
		const one = this.seen.get(action.id);
		const displays = one ? this.displays(one) : [];
		if (!one || displays.length === 0) return this.cannot(action);
		const { dark, bright } = levels(one.settings);
		this.ask(one, isDark(displays, one.settings) ? bright : dark);
	}

	private cannot(action: DialAction<Settings>): Promise<void> {
		this.link.hurry();
		return action.showAlert();
	}

	private ask(one: Seen, level: number): void {
		one.asked = Math.min(100, Math.max(0, level));
		this.show(one);
		one.gate.call(() => void this.send(one));
		clearTimeout(one.timer);
		one.timer = setTimeout(() => {
			one.asked = undefined;
			this.show(one);
		}, SETTLES);
	}

	private async send(one: Seen): Promise<void> {
		const { display } = one.settings;
		const why = await this.link.change({ ...(display ? { display } : {}), dim: one.asked });
		if (!why) return;
		streamDeck.logger.info(`dim-dial: ${why}`);
		await one.action.showAlert();
	}
}
