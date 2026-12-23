// A value as people read it. The units are Sidegrid's own (docs/formats/README.md of its repository, "Unit"): always the base unit, such
// as B/s, so what is large gets a K, M or G here. It rounds as Sidegrid does on a display.

/** What Sidegrid says about a value that can be read. */
export interface Listed {
	name: string;
	title: string;
	/** What people call where it comes from. */
	from: string;
	type: string;
	unit?: string;
}

export interface Written {
	text: string;
	unit?: string;
}

const UNKNOWN = "–";
const STEPS = ["", "K", "M", "G", "T", "P"];
const WHOLE = new Set(["%", "°C", "W", "rpm", "fps"]);

function fixed(value: number, decimals: number): string {
	const [whole = "", rest] = Math.abs(value).toFixed(decimals).split(".");
	const text = whole.replace(/\B(?=(\d{3})+$)/g, ",") + (rest ? `.${rest}` : "");
	// -0.3 is 0, and not -0.
	return value < 0 && /[1-9]/.test(text) ? `-${text}` : text;
}

/** Three digits are enough to read: 9.4, 94.1, 941. */
const short = (value: number): number => (Number.isInteger(value) || Math.abs(value) >= 99.95 ? 0 : 1);

/** With a K, M or G in front of its unit. `least` is the smallest there is any use for. */
function scaled(value: number, by: number, unit: string, least: number, decimals?: number): Written {
	let step = 0;
	let size = value;
	while ((Math.abs(size) >= 999.5 && step < STEPS.length - 1) || step < least) {
		size /= by;
		step++;
	}
	return { text: fixed(size, decimals ?? (value === 0 || Math.abs(size) >= 99.95 ? 0 : 1)), unit: `${STEPS[step]}${unit}` };
}

function hertz(value: number, decimals?: number): Written {
	const size = Math.abs(value);
	if (size >= 999.5e6) return { text: fixed(value / 1e9, decimals ?? 2), unit: "GHz" };
	if (size >= 999.5e3) return { text: fixed(value / 1e6, decimals ?? 0), unit: "MHz" };
	const [own, unit] = size >= 999.5 ? [value / 1000, "kHz"] : [value, "Hz"];
	return { text: fixed(own, decimals ?? short(own)), unit };
}

/** How long something lasts, in its two largest parts. */
function duration(value: number): string {
	const seconds = Math.max(0, Math.round(value));
	const [d, h, m] = [Math.floor(seconds / 86_400), Math.floor((seconds % 86_400) / 3600), Math.floor((seconds % 3600) / 60)];
	if (d > 0) return d < 10 ? `${d}d ${h}h` : `${d}d`;
	if (h > 0) return `${h}h ${m}m`;
	return m > 0 ? `${m}m` : `${seconds}s`;
}

function numberOf(value: number, unit: string | undefined, decimals: number | undefined): Written {
	switch (unit) {
		case "s":
			if (decimals === undefined) return { text: duration(value) };
			break;
		case "usd": {
			const text = fixed(value, decimals ?? (Math.abs(value) >= 1000 ? 0 : 2));
			return { text: text.startsWith("-") ? `-$${text.slice(1)}` : `$${text}` };
		}
		case "B":
			return scaled(value, 1000, "B", 2, decimals);
		case "iB":
			return scaled(value, 1024, "B", 2, decimals);
		case "B/s":
			return scaled(value, 1000, "B/s", 1, decimals);
		case "bit/s": {
			const { text, unit: own = "" } = scaled(value, 1000, "bps", 1, decimals);
			return { text, unit: own.replace("K", "k") };
		}
		case "Hz":
			return hertz(value, decimals);
	}
	return { text: fixed(value, decimals ?? (WHOLE.has(unit ?? "") ? 0 : short(value))), unit };
}

/** Whether it is a number that has a lowest and a highest, and not a moment. */
export const isNumber = (value: unknown, about: Listed | undefined): value is number => typeof value === "number" && about?.type !== "time";

export function written(value: unknown, about: Listed | undefined, decimals?: number): Written {
	if (isNumber(value, about)) return numberOf(value, about?.unit, decimals);
	if (typeof value === "number") {
		const at = new Date(value);
		return { text: Number.isNaN(at.getTime()) ? UNKNOWN : at.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) };
	}
	if (typeof value === "boolean") return { text: value ? "On" : "Off" };
	if (Array.isArray(value)) return { text: String(value.length) };
	return { text: (typeof value === "string" && value.trim()) || UNKNOWN };
}
