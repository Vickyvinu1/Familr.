// Shapes shared by the scenes. Everything is drawn on a 1200 × 800 sheet.
export const C = {
  ink: "#292B27", canopy: "#203F2B", forest: "#315C4C", leaf: "#4C7549", moss: "#6E8F63", sage: "#A9BF9B", mist: "#DCE8D9",
  ivory: "#F8F6F1", cream: "#F0ECE3", sand: "#E9D9B8", butter: "#F5E6B8", sun: "#F2B85E", amber: "#D9903D",
  terracotta: "#BF5029", brick: "#9C3F20", peach: "#F5D8C7", clay: "#D98663", bark: "#5B4030", cocoa: "#6B4226",
  lavender: "#C9BEDF", plum: "#5A4668", sky: "#CFE0DC", steel: "#C9CEC8", white: "#FFFDF9", night: "#1F3440", dusk: "#38566A",
};
export const SKIN = ["#8A5638", "#A66B45", "#6F4229", "#BC8158"];

let seed = 7;
export const reseed = (value) => { seed = value; };
export const random = (from = 0, to = 1) => { seed = (seed * 16807) % 2147483647; return from + (seed / 2147483647) * (to - from); };
const n = (value) => Math.round(value * 10) / 10;
export const many = (count, draw) => Array.from({ length: count }, (_, i) => draw(i)).join("");
export const g = (x, y, inner, { s = 1, sx = s, sy = s, r = 0, o } = {}) => `<g transform="translate(${n(x)} ${n(y)}) rotate(${r}) scale(${sx} ${sy})"${o ? ` opacity="${o}"` : ""}>${inner}</g>`;
export const rect = (x, y, w, h, fill, r = 0, more = "") => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${r}" fill="${fill}" ${more}/>`;
export const circle = (x, y, r, fill, more = "") => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}" ${more}/>`;
export const oval = (x, y, rx, ry, fill, more = "") => `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${fill}" ${more}/>`;
export const path = (d, fill, more = "") => `<path d="${d}" fill="${fill}" ${more}/>`;
export const line = (d, stroke, width = 4, more = "") => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
/** Soft darker or lighter shape on top of another, so flat areas feel printed */
export const shade = (inner, o = 0.14) => `<g style="mix-blend-mode:multiply" opacity="${o}">${inner}</g>`;

export const sky = (top, bottom) => `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient><rect width="1200" height="800" fill="url(#sky)"/>`;
export const sun = (x, y, r = 62, fill = C.sun) => circle(x, y, r * 1.9, fill, 'opacity=".16"') + circle(x, y, r * 1.4, fill, 'opacity=".2"') + circle(x, y, r, fill);
export const cloud = (x, y, s = 1, fill = C.white, o = 0.75) => g(x, y, path("M0 0c4-26 40-34 58-16 14-34 72-34 84 2 28-12 60 2 58 26 0 6-200 6-210 0-4-6 2-12 10-12Z", fill), { s, o });
export const birds = (x, y, s = 1, color = C.ink) => g(x, y, line("M0 0q12-14 24 0q12-14 24 0M60 26q9-10 18 0q9-10 18 0M84-22q8-9 16 0q8-9 16 0", color, 4), { s });

/** A rolling band of ground */
export const hill = (y, fill, lift = 30, shift = 0) => path(`M-20 ${y + lift}C${200 + shift} ${y - lift} ${380 + shift} ${y - lift} ${600 + shift} ${y}S${1000 + shift} ${y + lift} 1220 ${y - lift * 0.6}V820H-20Z`, fill);

/** A leafy clump made of overlapping circles */
export function clump(x, y, w, h, fill, count = 14) {
  return many(count, (i) => { const a = (i / count) * Math.PI * 2; return circle(x + Math.cos(a) * w * 0.36, y + Math.sin(a) * h * 0.3, random(0.24, 0.34) * h + w * 0.06, fill); }) + oval(x, y, w * 0.42, h * 0.38, fill);
}
export const hedge = (y, fill, size = 46) => many(24, (i) => circle(i * 54 - 20, y + random(-12, 12), random(size * 0.7, size * 1.2), fill)) + rect(-20, y, 1240, 60, fill);

/** Bengaluru’s rain tree: a wide, flat umbrella on spreading limbs */
export function rainTree(x, y, s = 1, { dark = C.forest, mid = C.leaf, light = C.moss, trunk = C.bark } = {}) {
  const puff = (cx, cy, w, h, fill) => path(`M${cx - w} ${cy + h * 0.5}c${-w * 0.2}-${h * 0.6} ${w * 0.2}-${h} ${w * 0.45}-${h * 0.85}c${w * 0.1}-${h * 0.5} ${w * 0.6}-${h * 0.6} ${w * 0.75}-${h * 0.2}c${w * 0.3}-${h * 0.3} ${w * 0.75}-0 ${w * 0.7} ${h * 0.55}c${w * 0.25} ${h * 0.05} ${w * 0.25} ${h * 0.5} 0 ${h * 0.5}Z`, fill);
  return g(x, y,
    line("M0 0c-6-70-4-120-14-170M-12-160c-40-50-110-60-170-70M-14-170c-10-50-60-80-90-110M-10-165c30-60 100-70 180-84M-8-150c40-30 120-26 190-40M-12-170c0-50 20-80 40-120", trunk, 18) +
    path("M-26 6c14-40 12-110 4-170h26c-4 60 2 130 22 170Z", trunk) +
    puff(-150, -250, 130, 70, dark) + puff(140, -255, 140, 74, dark) + puff(-10, -300, 160, 86, dark) +
    puff(-170, -272, 90, 46, mid) + puff(20, -328, 120, 56, mid) + puff(170, -282, 90, 44, mid) +
    puff(-40, -352, 70, 28, light) + puff(-190, -292, 46, 22, light) + puff(160, -304, 52, 24, light), { s });
}
export const tree = (x, y, s = 1, fill = C.leaf, light = C.moss) => g(x, y, line("M0 0v-110M0-50l-26-30M0-64l24-28", C.bark, 11) + clump(0, -150, 150, 150, fill) + clump(-22, -172, 80, 70, light, 9), { s });
export const palm = (x, y, s = 1, fill = C.forest, bend = 20) => g(x, y,
  line(`M0 0q${bend * -0.6}-120 ${bend}-240`, C.bark, 14) +
  many(9, (i) => g(bend, -240, path("M0 0c40-26 90-20 120 26c-40-14-80-14-120-26Z", i % 2 ? fill : C.leaf), { r: i * 42 - 170 + (i % 3) * 6, s: i % 2 ? 1 : 0.86 })), { s });
/** Big foreground leaves that frame a corner */
export const leaves = (x, y, s = 1, flip = 1, tones = [C.leaf, C.forest, C.moss]) => g(x, y,
  [[-58, 1.1, 0], [-20, 1.3, 1], [14, 1.15, 0], [44, 0.95, 2], [70, 0.7, 1]].map(([r, k, t]) => g(0, 0, path("M0 0C-46-70-40-160 0-220C40-160 46-70 0 0Z", tones[t]) + line("M0-10V-190", C.mist, 2.5, 'opacity=".5"'), { r, s: k })).join(""), { sx: s * flip, sy: s });
export const flower = (x, y, s = 1, petals = C.white, heart = C.amber) => g(x, y, many(5, (i) => g(0, 0, path("M0 0C-16-10-16-34 0-40C16-34 16-10 0 0Z", petals), { r: i * 72 })) + circle(0, 0, 7, heart), { s });
export const grass = (x, y, s = 1, color = C.forest) => g(x, y, line("M0 0q-4-22-16-34M4 0q0-30 2-46M8 0q6-22 18-32", color, 4), { s });

/** Distant city: the Vidhana Soudha’s dome among towers */
export function skyline(y, fill, o = 0.6) {
  return `<g opacity="${o}">${[[40, 60, 70], [120, 44, 110], [190, 70, 60], [820, 60, 90], [900, 40, 150], [960, 80, 70], [1070, 50, 120], [1130, 80, 60]].map(([x, w, h]) => rect(x, y - h, w, h + 40, fill)).join("")}
  ${rect(430, y - 60, 300, 100, fill)}${rect(540, y - 90, 80, 60, fill)}${path(`M548 ${y - 88}a32 36 0 0 1 64 0Z`, fill)}${rect(577, y - 146, 6, 30, fill)}${path(`M440 ${y - 60}a16 18 0 0 1 32 0ZM688 ${y - 60}a16 18 0 0 1 32 0Z`, fill)}</g>`;
}
export const shadow = (x, y, w, h = w * 0.16, o = 0.2) => oval(x, y, w, h, C.canopy, `opacity="${o}"`);

const HAIR = {
  bun: '<circle cx="-15" cy="-206" r="13"/><path d="M-22-184c-4-34 44-36 44-2c0 6-2 8-4 8c-4-12-26-10-34-14c0 8 0 18-2 24c-3-4-4-10-4-16Z"/>',
  long: '<path d="M-23-186c-4-38 48-38 46 0c4 26 4 50-2 62c-12 4-32 4-42 0c-6-14-4-40-2-62Z"/>',
  short: '<path d="M-22-184c-4-36 46-36 44 0c-2 4-4 4-5 0c-6-10-26-10-32-6c-1 8-2 14-4 16c-2-2-3-6-3-10Z"/>',
  curls: '<circle cx="-16" cy="-190" r="13"/><circle cx="0" cy="-202" r="15"/><circle cx="16" cy="-192" r="13"/><circle cx="-20" cy="-176" r="10"/><circle cx="20" cy="-178" r="9"/>',
  braid: '<path d="M-23-184c-4-36 48-36 46 0c-6-10-20-14-32-8c-4 4-6 12-6 20c-4 0-8-4-8-12Z"/><path d="M-20-180c-16 20-12 52-14 80c8 0 12-4 12-10c2-24 6-46 10-58Z"/>',
  cap: '<path d="M-23-186c0-32 46-32 46 0Z"/><path d="M10-190h30c0 6-14 8-30 8Z"/>',
  scarf: '<path d="M-26-176c-6-48 58-48 52 0c2 18 6 26 4 34c-20 8-40 8-60 0c-2-8 2-16 4-34Z"/>',
  grey: '<path d="M-22-182c-6-36 48-38 44 2c-4 2-5-6-8-10c-10 2-24 0-30-2c0 6-2 14-4 16Z"/>',
};
const HAIR_TONE = { grey: "#B9B5AB" };
/** Someone simple and faceless, about 220 tall with feet at 0,0. Arms are drawn from the shoulder to a hand. */
export function person(x, y, { s = 1, skin = 0, hair = "short", hairTone, top = C.terracotta, bottom = C.ink, wear = "trousers", left = [-34, -84], right = [34, -84], step = 0, flip = 1, bag, held = "" } = {}) {
  const tone = SKIN[skin % SKIN.length];
  const arm = ([hx, hy], side) => {
    const sx = side * 21; const mx = (sx + hx) / 2 + side * 9; const my = (-136 + hy) / 2 + 6;
    return line(`M${sx}-136Q${mx} ${my} ${hx} ${hy}`, top, 15) + line(`M${(mx + hx) / 2} ${(my + hy) / 2}L${hx} ${hy}`, tone, 10) + circle(hx, hy, 7, tone);
  };
  const legs = wear === "skirt"
    ? line(`M-9-20v14M9-20v14`, tone, 9) + path("M-19-92h38c8 26 14 52 16 78c-20 6-50 6-70 0c2-26 8-52 16-78Z", bottom)
    : wear === "shorts" ? line(`M-10-50L${-10 - step} -6M10-50L${10 + step} -6`, tone, 11) + line(`M-10-86L${-10 - step / 2} -48M10-86L${10 + step / 2} -48`, bottom, 19)
    : line(`M-9-86L${-10 - step} -8M9-86L${10 + step} -8`, bottom, 18);
  const body = wear === "kurta" ? path("M-24-140c8-10 40-10 48 0c4 34 6 66 8 92c-20 6-44 6-64 0c2-26 4-58 8-92Z", top) : path("M-24-140c8-10 40-10 48 0c2 22 0 42-3 58h-42c-3-16-5-36-3-58Z", top);
  return g(x, y,
    shadow(14, 0, 44, 8, 0.18) + legs + oval(-13 - step, -3, 13, 6, C.bark) + oval(13 + step, -3, 13, 6, C.bark) +
    arm(left, -1) + body + (bag ? line("M-18-138L22-88", C.bark, 4) + rect(14, -92, 26, 28, bag, 5) : "") +
    rect(-7, -156, 14, 18, tone, 6) + oval(0, -176, 19, 22, tone) + `<g fill="${hairTone ?? HAIR_TONE[hair] ?? "#2B2320"}">${HAIR[hair]}</g>` + (hair === "scarf" ? oval(0, -174, 13, 17, tone) : "") + arm(right, 1) + held, { sx: s * flip, sy: s });
}
/** The upper half of someone sitting behind a table */
export function seated(x, y, { s = 1, skin = 0, hair = "short", hairTone, top = C.forest, left = [-50, -6], right = [50, -6], flip = 1 } = {}) {
  const tone = SKIN[skin % SKIN.length];
  const arm = ([hx, hy], side) => line(`M${side * 25}-66Q${side * 52}-34 ${hx} ${hy}`, top, 19) + circle(hx, hy, 9, tone);
  return g(x, y, path("M-32 10c-4-30-6-60 2-80c10-12 50-12 60 0c8 20 6 50 2 80Z", top) + rect(-8, -92, 16, 24, tone, 7) + g(0, 0, oval(0, -176, 19, 22, tone) + `<g fill="${hairTone ?? HAIR_TONE[hair] ?? "#2B2320"}">${HAIR[hair]}</g>` + (hair === "scarf" ? oval(0, -174, 13, 17, tone) : ""), { s: 1.12 }).replace("translate(0 0)", "translate(0 84)") + arm(left, -1) + arm(right, 1), { sx: s * flip, sy: s });
}
export const racket = (x, y, r = 0, s = 1, frame = C.terracotta) => g(x, y, line("M0 0V-52", C.ink, 6) + line("M0 0v-22", C.bark, 9) + oval(0, -84, 25, 33, C.white, `fill-opacity=".55" stroke="${frame}" stroke-width="6"`) + line("M-16-104v40M-5-112v56M6-112v56M16-104v40M-22-96h44M-24-84h48M-22-72h44", C.ink, 1.2, 'opacity=".5"'), { r, s });
export const shuttle = (x, y, r = 0, s = 1) => g(x, y, path("M-22-46L-8 0H8L22-46L11-40L0-48L-11-40Z", C.white, `stroke="${C.ink}" stroke-width="2.5" stroke-linejoin="round"`) + line("M-7-4L-12-38M0-4V-42M7-4L12-38M-15-24h30", C.steel, 2) + path("M-9 0a9 11 0 0 0 18 0Z", C.terracotta), { r, s });
/** A steel filter-coffee tumbler in its davara */
export const tumbler = (x, y, s = 1) => g(x, y, oval(0, 8, 78, 20, "#9FA7A0") + oval(0, 2, 78, 20, "#E3E7E2") + oval(0, 2, 62, 14, "#B9C0BA") + path("M-34-96L-25 0c0 12 50 12 50 0L34-96Z", "#D5DAD4") + path("M4-96L6 8c10-1 19-3 19-8L34-96Z", "#A8B0A9") + line("M-20-84L-14-8", C.white, 5, 'opacity=".7"') + oval(0, -96, 40, 11, "#EDF0EC") + oval(0, -95, 33, 8, C.cocoa) + oval(-6, -96, 18, 4, "#C99663"), { s });
export const steam = (x, y, s = 1, color = C.white) => g(x, y, line("M-16 0c-14-20 12-30 0-54s8-30 2-46M14 0c-14-20 12-30 0-54s8-30 2-46", color, 7, 'opacity=".65"'), { s });
export const meeple = (x, y, fill, s = 1, r = 0) => g(x, y, oval(4, 2, 30, 6, C.ink, 'opacity=".18"') + path("M0-66a15 15 0 0 1 13 22c14 4 24 10 24 18c0 6-14 6-20 6c2 8 8 14 8 20c-8 2-16 2-18 0c-2-6-4-10-7-10s-5 4-7 10c-2 2-10 2-18 0c0-6 6-12 8-20c-6 0-20 0-20-6c0-8 10-14 24-18a15 15 0 0 1 13-22Z", fill), { s, r });
export const die = (x, y, s = 1, r = 0, fill = C.white, pips = 5) => g(x, y, rect(-24, -20, 52, 52, C.ink, 11, 'opacity=".16"') + rect(-26, -26, 52, 52, fill, 11) + [[-12, -12], [12, 12], [0, 0], [12, -12], [-12, 12]].slice(0, pips).map(([a, b]) => circle(a, b, 5, C.ink)).join(""), { s, r });
export const bulbs = (points, color = C.sun) => points.map(([x, y]) => circle(x, y, 26, color, 'opacity=".22"') + circle(x, y, 9, "#FFE9B0")).join("");
export const arch = (x, y, w, h, fill, inner = "", id = "a") => { const r = w / 2; const t = w * 0.13; const d = (i) => `M${x + i} ${y}V${y - h + r}a${r - i} ${r - i} 0 0 1 ${w - 2 * i} 0V${y}Z`; return path(d(0), fill) + `<clipPath id="${id}"><path d="${d(t)}"/></clipPath><g clip-path="url(#${id})">${inner}</g>`; };
