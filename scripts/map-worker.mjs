// MapLibre draws in a worker that loads a second file by name, which bundling would rename. So both are served as they are.
import { copyFileSync, mkdirSync } from "node:fs";
mkdirSync("public/maplibre", { recursive: true });
for (const name of ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"]) copyFileSync(`node_modules/maplibre-gl/dist/${name}`, `public/maplibre/${name}`);
