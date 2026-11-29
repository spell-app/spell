import { defineConfig } from "vite"

import { appConfig } from "./vite.shared.ts"

/**
 * The list benchmark's plain Solid half (`bench/list-bench-solid.html`, epic `solid-2-final` P39):  built as the
 * editor is built (`appConfig()`:  Solid's compiler, standard decorators), into the folder it's given.
 * - Only `spell perf run --steps bench` builds it (`PerfBuilds`, `bench`), into a temporary folder.
 */
export default defineConfig({
  ...appConfig(),
  build: {
    outDir: "dist-bench",
    sourcemap: false,
    rollupOptions: { input: { "list-bench-solid": "bench/list-bench-solid.html" } }
  }
})
