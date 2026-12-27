import { defineConfig } from "vite";
import { appendFile, readFile } from "node:fs/promises";
import { join } from "node:path";

const fileName = "third-party-licenses.txt";
export default defineConfig({
  build: { license: { fileName } },
  plugins: [
    {
      name: "include-worker-and-font-licenses",
      // Vite's JS dependency list omits the separate worker and font assets.
      async writeBundle({ dir }) {
        const extras = [
          ["@cfworker/json-schema", "docs/licenses/cfworker.txt"],
          ["Inter", "node_modules/@fontsource-variable/inter/LICENSE"],
          ["IBM Plex Mono", "node_modules/@fontsource/ibm-plex-mono/LICENSE"],
        ];
        for (const [name, path] of extras)
          await appendFile(
            join(dir!, fileName),
            "\n## " + name + "\n\n" + (await readFile(path, "utf8")) + "\n",
          );
      },
    },
  ],
});
