import * as path from "path";
import { defineConfig } from "tsup";

export default defineConfig({
  entry: [path.join(__dirname, "src/cli.ts")],
  format: ["cjs"],
  outDir: path.join(__dirname, "dist"),
  clean: true,
  splitting: false,
  noExternal: ["typescript"],
  sourcemap: false,
  banner: {
    js: "#!/usr/bin/env node",
  },
});
