// Draws every scene to public/scenes. Run from the project root: node brand/scenes/render.mjs [name…]
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { reseed } from "./parts.mjs";
import { SCENES } from "./scenes.mjs";

const sharp = createRequire(import.meta.url)("sharp");
const { chromium } = createRequire(import.meta.url)("playwright");
mkdirSync("public/scenes", { recursive: true });
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SCENES);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
for (const name of names) {
  reseed(1 + [...name].reduce((sum, letter) => sum * 31 + letter.charCodeAt(0), 7) % 99991);
  const grain = `<filter id="grain" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="3" seed="4"/><feColorMatrix values="0 0 0 0 .3  0 0 0 0 .24  0 0 0 0 .16  0 0 0 1.5 -.62"/></filter><filter id="paper" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".012 .02" numOctaves="3" seed="9"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 .97  0 0 0 0 .88  0 0 0 1.2 -.5"/></filter>`;
  await page.setContent(`<style>*{margin:0}svg{display:block}</style><svg width="1200" height="800" viewBox="0 0 1200 800">${grain}${SCENES[name]()}<rect width="1200" height="800" filter="url(#paper)" opacity=".12"/><rect width="1200" height="800" filter="url(#grain)" opacity=".28" style="mix-blend-mode:multiply"/></svg>`);
  const { size } = await sharp(await page.screenshot()).webp({ quality: 74 }).toFile(`public/scenes/${name}.webp`);
  console.log(name, Math.round(size / 1024), "KB");
}
await browser.close();
