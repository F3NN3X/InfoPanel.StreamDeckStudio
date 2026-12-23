// Icons as pieces of a picture. All are from Lucide (ISC, and MIT for those from Feather: see ICONS-LICENSE.txt in the plugin's folder).

import type { Icon } from "../told";
import { FONT, escapeXml } from "../../../src/render/text";
import { OWN, PAGE } from "./icons-data";

const LINES = 'fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';

/** The icon of a page: one of Sidegrid's by its name, or a few letters. */
export type Drawn = keyof typeof OWN | { page: Icon };

export const has = (icon: Icon): boolean => typeof icon !== "string" || icon in PAGE;

function inside(icon: Drawn, color: string): string {
	if (typeof icon === "string") return OWN[icon];
	if (typeof icon.page === "string") return PAGE[icon.page] ?? "";
	const letters = [...icon.page.letters].slice(0, 3);
	const size = [0, 18, 15, 11][letters.length] ?? 11;
	return `<text x="12" y="${12 + size * 0.36}" font-family="${FONT}" font-size="${size}" font-weight="600" text-anchor="middle" fill="${color}" stroke="none">${escapeXml(letters.join(""))}</text>`;
}

/** At this place in another picture, so many px high and wide. */
export const iconAt = (icon: Drawn, x: number, y: number, size: number, color: string): string =>
	`<g transform="translate(${x} ${y}) scale(${size / 24})" ${LINES} stroke="${color}">${inside(icon, color)}</g>`;

export const iconAlone = (icon: Drawn, size: number, color: string): string =>
	`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" ${LINES} stroke="${color}">${inside(icon, color)}</svg>`;

export const asUrl = (svg: string): string => `data:image/svg+xml,${encodeURIComponent(svg)}`;
