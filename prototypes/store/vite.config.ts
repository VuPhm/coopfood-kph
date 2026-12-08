import { realpathSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const root = dirname(fileURLToPath(import.meta.url));
const repository = resolve(root, "../..");
const rules = realpathSync(resolve(repository, "packages/kph-rules/src"));
const fixtures = realpathSync(resolve(repository, "contracts/fixtures"));
const dependencies = realpathSync(resolve(repository, "node_modules"));
const workbookSources = new Set(
  ["excel-export.ts", "business-date.ts", "store-profile.ts", "record-store.ts"]
    .map(file => realpathSync(resolve(repository, "apps/store-pwa/src", file))),
);
const within = (path: string, directory: string) => path.startsWith(directory + sep);

export default defineConfig({
  root,
  base: "./",
  plugins: [
    {
      name: "store05-source-boundary",
      buildEnd(error) {
        if (error) return;
        let inspected = 0;
        for (const id of this.getModuleIds()) {
          if (id.startsWith("\0")) continue;
          const file = id.split("?")[0]!;
          const path = realpathSync(file);
          if (within(path, dependencies)) continue;
          if (!within(path, root) && !within(path, rules) && !within(path, fixtures) && !workbookSources.has(path)) {
            this.error("Module ngoài ranh giới STORE05: " + id);
          }
          inspected++;
        }
        this.info("Đã kiểm " + inspected + " module nội bộ, kể cả import động.");
      },
    },
  ],
  resolve: { alias: { "@coopfood-kph/kph-rules": resolve(rules, "index.ts") } },
});
