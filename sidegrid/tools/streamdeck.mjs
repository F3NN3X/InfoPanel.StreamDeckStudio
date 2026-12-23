// Runs "validate" or "pack" of Elgato's tool on the plugin that was built. Neither needs the Stream Deck app, or changes it.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { ID } from "../src/id.ts";

const build = path.join(import.meta.dirname, "../build");
const folder = path.join(build, `${ID}.sdPlugin`);
const cli = path.join(import.meta.dirname, "../../node_modules/@elgato/cli/bin/streamdeck.mjs");
const asked = {
	validate: ["validate", folder, "--no-update-check"],
	pack: ["pack", folder, "--output", build, "--force", "--no-update-check"],
}[process.argv[2]];
if (!asked) throw new Error('Say "validate" or "pack".');
process.exitCode = spawnSync(process.execPath, [cli, ...asked], { stdio: "inherit" }).status ?? 1;
