// The whole folder of the plugin is made in build, and nothing in there is in the repository.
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
				writeFileSync(path.join(out, "manifest.json"), `${JSON.stringify(MANIFEST, null, "\t")}\n`);
			},
			generateBundle() {
				this.emitFile({ fileName: "package.json", source: '{ "type": "module" }\n', type: "asset" });
			},
		},
	],
};
