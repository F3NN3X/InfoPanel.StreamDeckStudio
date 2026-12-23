// The plugin's manifest.json, made when it is built.

import { ID, NAME, VERSION } from "./id.ts";

const key = (id: string, name: string, tooltip: string) => ({
	Name: name,
	UUID: `${ID}.${id}`,
	Icon: `imgs/actions/${id}/icon`,
	Tooltip: tooltip,
	PropertyInspectorPath: "ui/settings.html",
	UserTitleEnabled: false,
	Controllers: ["Keypad"],
	States: [{ Image: `imgs/actions/${id}/key`, TitleAlignment: "middle" }],
});

export const MANIFEST = {
	$schema: "https://schemas.elgato.com/streamdeck/plugins/manifest.json",
	Name: NAME,
	Version: `${VERSION}.0`,
	Author: "Themely",
	Description: "Controls what your Sidegrid displays show: pages, screens, brightness and alerts. Works with Sidegrid 2.0 or later.",
	Category: NAME,
	CategoryIcon: "imgs/plugin/category",
	Icon: "imgs/plugin/plugin",
	UUID: ID,
	CodePath: "bin/plugin.js",
	SDKVersion: 3,
	Software: { MinimumVersion: "7.1" },
	OS: [{ Platform: "windows", MinimumVersion: "10" }],
	Nodejs: { Version: "24" },
	Actions: [
		key("page", "Page", "Opens a page. The key is lit while the page is shown."),
		key("next", "Next page", "Opens the page after this one. The key says which one that is."),
		key("back", "Page before", "Opens the page before this one. The key says which one that is."),
		key("screen", "Screen", "Shows another screen on a display, or the display's own screen again."),
		key("lock", "Lock the page", "Locks the page that is shown, so nothing turns it, or unlocks it."),
		key("alerts", "Alerts", "How many alerts nobody has seen yet. A press says that you have seen them."),
		key("test", "Test an alert", "Tries an alert out."),
		key("mute", "Mute the alerts", "Mutes all alerts for a while. While they are muted, a press ends that."),
		key("reload", "Load again", "Has the page of a display load again."),
		key("dim", "Dim", "Goes between dark and bright. The key says how bright the display is."),
		key("island", "Island", "Shows or hides the island."),
		key("agents", "Agents", "How many requests of coding agents wait for an answer. A press does nothing."),
		key("value", "Value", "Shows one value, such as the temperature of the processor, and follows it."),
		{
			...key("dim-dial", "Brightness", "Turn the dial to change how bright a display is."),
			Controllers: ["Encoder"],
			Encoder: {
				layout: "layouts/dim.json",
				Icon: "imgs/actions/dim-dial/icon",
				StackColor: "#181b21",
				TriggerDescription: { Rotate: "Brightness", Push: "Dark or bright", Touch: "Dark or bright" },
			},
		},
	],
};
