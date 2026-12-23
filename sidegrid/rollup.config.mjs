// The plugin of Sidegrid 2.0: its whole folder is made in sidegrid/build, and nothing in there is in the repository.
import commonjs from "@rollup/plugin-commonjs";
import nodeResolve from "@rollup/plugin-node-resolve";
import terser from "@rollup/plugin-terser";
import typescript from "@rollup/plugin-typescript";
import { cpSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ID } from "./src/id.ts";
import { MANIFEST } from "./src/manifest.ts";

const here = import.meta.dirname;
const out = path.join(here, "build", `${ID}.sdPlugin`);

/** @type {import('rollup').RollupOptions} */
export default {
	input: path.join(here, "src/plugin.ts"),
	output: { file: path.join(out, "bin/plugin.js") },
	plugins: [
		typescript({ tsconfig: path.join(here, "tsconfig.json"), noEmit: false, allowImportingTsExtensions: false, exclude: ["**/manifest.ts"] }),
		nodeResolve({ browser: false, exportConditions: ["node"], preferBuiltins: true }),
		commonjs(),
		terser(),
		{
			name: "the-rest-of-the-folder",
			buildStart() {
				rmSync(out, { recursive: true, force: true });
				cpSync(path.join(here, "plugin"), out, { recursive: true });
				// The library of Elgato for the settings of a key. It lies with the other plugin.
				cpSync(path.join(here, "../com.f3nn3x.infopanel-studio.sdPlugin/ui/sdpi-components.js"), path.join(out, "ui/sdpi-components.js"));
				writeFileSync(path.join(out, "manifest.json"), `${JSON.stringify(MANIFEST, null, "\t")}\n`);
			},
			generateBundle() {
				this.emitFile({ fileName: "package.json", source: '{ "type": "module" }\n', type: "asset" });
			},
		},
	],
};
