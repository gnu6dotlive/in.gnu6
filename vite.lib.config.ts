// The browser build of the engine.
//
// `npm run build:lib` writes `dist/in-gnu6.js`: one ES module, unminified, with
// a source map. It is the artifact a product page imports; the product records
// its source revision and sha256 so what runs in the browser is pinned, not
// "whatever was on disk".
//
// The core is dependency-free TypeScript (no three, no pixi); those live in the
// qualification consumer and stay out of this bundle.

import { defineConfig } from "vite";

export default defineConfig({
  build: {
    lib: {
      entry: new URL("src/index.ts", import.meta.url).pathname,
      formats: ["es"],
      fileName: () => "in-gnu6.js",
    },
    outDir: "dist",
    emptyOutDir: true,
    target: "es2022",
    minify: false,
    sourcemap: true,
    reportCompressedSize: true,
  },
});
