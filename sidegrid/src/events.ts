// Server-sent events with their names, read from pieces of text that can end anywhere.

export interface Said {
	event: string;
	data: string;
}

export class Events {
	private rest = "";
	private event = "";
	private data: string[] = [];

	/** The events that are whole with this piece. */
	take(piece: string): Said[] {
		const lines = (this.rest + piece).split("\n");
		this.rest = lines.pop() ?? "";
		return lines.flatMap((line) => this.line(line.endsWith("\r") ? line.slice(0, -1) : line));
	}

	private line(line: string): Said[] {
		if (line === "") {
			const said = { event: this.event, data: this.data.join("\n") };
			const isOne = this.data.length > 0;
			this.event = "";
			this.data = [];
			return isOne ? [said] : [];
		}
		const [, field, value = ""] = /^([^:]*)(?:: ?(.*))?$/.exec(line) ?? [];
		if (field === "event") this.event = value;
		else if (field === "data") this.data.push(value);
		return [];
	}
}
