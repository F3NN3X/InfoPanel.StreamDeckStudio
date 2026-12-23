// What a key shows, and the picture of it: 144 by 144 px, in the colours of Sidegrid's own theme.

import { fit, textEl, wrap } from "../../../src/render/text";
import { iconAt, type Drawn } from "./icons";

export const COLORS = {
	card: "#181b21",
	off: "#0f1115",
	text: "#f2f4f7",
	label: "#b1b3b7",
	accent: "#5aa9ff",
	warning: "#ffc53d",
	danger: "#ff6b5e",
	ink: "#111111",
	track: "#373a40",
};

/**
 * `on`: it is so now, such as the page that is shown. `off`: there is nothing to see or to do. `asks`, `bad`: somebody has to look.
 */
export type Tone = "plain" | "on" | "off" | "asks" | "bad";

export interface Face {
	icon: Drawn;
	text: string;
	tone?: Tone;
	/** A number beside the icon. */
	count?: number;
	/** A smaller line below. */
	small?: string;
	/** A small lock in the corner: the page of the display is locked. */
	locked?: boolean;
}

const SIZE = 144;
const WIDE = 130;

const TONES: Record<Tone, { back: string; icon: string; text: string; small: string }> = {
	plain: { back: COLORS.card, icon: COLORS.accent, text: COLORS.text, small: COLORS.label },
	off: { back: COLORS.off, icon: COLORS.label, text: COLORS.label, small: COLORS.label },
	on: { back: COLORS.accent, icon: COLORS.ink, text: COLORS.ink, small: COLORS.ink },
	asks: { back: COLORS.warning, icon: COLORS.ink, text: COLORS.ink, small: COLORS.ink },
	bad: { back: COLORS.danger, icon: COLORS.ink, text: COLORS.ink, small: COLORS.ink },
};

/** One line when it fits, else two. */
function linesOf(text: string): { lines: string[]; size: number } {
	const one = fit(text, WIDE, 24, 19);
	const isWhole = one.text === text.trim();
	if (isWhole || !/\s/.test(text.trim())) {
		const line = isWhole ? one : fit(text, WIDE, 19, 14);
		return { lines: [line.text], size: line.size };
	}
	return { lines: wrap(text, 12, 2), size: 19 };
}

/** The icon's size and top, and where the lines stand, for so many lines. */
const PLACES = [
	{ size: 60, top: 18, lines: [118] },
	{ size: 50, top: 16, lines: [98, 124] },
	{ size: 38, top: 12, lines: [78, 101, 128] },
];

export function draw(face: Face): string {
	const tone = TONES[face.tone ?? "plain"];
	const { lines, size } = linesOf(face.text);
	const place = PLACES[lines.length - 1 + (face.small ? 1 : 0)] ?? PLACES[0]!;
	const parts = [`<rect width="${SIZE}" height="${SIZE}" fill="${tone.back}"/>`];
	const left = face.count === undefined ? (SIZE - place.size) / 2 : 66 - place.size;
	parts.push(iconAt(face.icon, left, place.top, place.size, tone.icon));
	if (face.count !== undefined) {
		const number = fit(String(face.count), 56, 52, 24);
		const y = place.top + place.size / 2 + number.size * 0.36;
		parts.push(textEl(number.text, { x: 102, y, size: number.size, fill: tone.text, weight: 700 }));
	}
	if (face.locked) parts.push(iconAt("lock", 114, 8, 22, tone.icon));
	lines.forEach((line, i) => {
		parts.push(textEl(line, { x: SIZE / 2, y: place.lines[i]!, size, fill: tone.text }));
	});
	if (face.small) {
		const small = fit(face.small, WIDE, 18, 14);
		parts.push(textEl(small.text, { x: SIZE / 2, y: place.lines[lines.length]!, size: small.size, fill: tone.small, weight: 500 }));
	}
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">${parts.join("")}</svg>`;
}
