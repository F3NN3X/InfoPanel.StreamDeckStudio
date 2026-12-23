// Where Sidegrid is, as the user typed it.

export const USUAL = "http://127.0.0.1:3922";
const USUAL_PORT = "3922";

/** The address with nothing after its port, or undefined when it isn't one. Without a port it is Sidegrid's usual one. */
export function addressOf(typed: string): string | undefined {
	const text = typed.trim() || USUAL;
	const [, scheme, rest] = /^(https?:\/\/)?(.+)$/i.exec(text) ?? [];
	try {
		const url = new URL(`${scheme ?? "http://"}${rest}`);
		if (!url.hostname || url.username || url.password) return undefined;
		if (!url.port && url.protocol === "http:" && !/:\d+\/?$/.test(text)) url.port = USUAL_PORT;
		return url.origin;
	} catch {
		return undefined;
	}
}

/** The same PC and way there, whatever the port. A key is only sent where it came from. */
export const placeOf = (address: string): string => {
	const { protocol, hostname } = new URL(address);
	return `${protocol}//${hostname}`;
};

export const atPort = (address: string, port: number): string => {
	const url = new URL(address);
	url.port = String(port);
	return url.origin;
};

/** What is sent there leaves this PC, and nobody encrypts it. */
export function isOpenOnNetwork(address: string): boolean {
	const { protocol, hostname } = new URL(address);
	return protocol === "http:" && !(hostname === "localhost" || hostname.endsWith(".localhost") || hostname === "[::1]" || /^127\./.test(hostname));
}
