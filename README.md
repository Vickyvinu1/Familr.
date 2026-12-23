![familr](assets/primary.svg)

# familr · Find your familiar

A mobile-first web experience helping adults build a sense of belonging in a new city. The Bengaluru pilot focuses on the first 90 days, then on routines and relationships that keep people coming back.

**Status:** All eight modules of the product note work in both versions: a demo with fictional people, places and plans, and a live one with email sign-in on Supabase and real places. No payments. The live one is public, by Vinayak’s choice, and still shows made-up people and plans. The demo sits behind a Vercel login. The F01–F10 work on this branch isn’t deployed: see the [progress tracker](docs/f01-f10-progress.md).

## Run the prototype

Needs Node 22 or later.

```bash
npm install
npm run dev        # http://localhost:3000
```

That is the demo. It keeps everything in your browser. To run the live version, copy the two Supabase lines from [.env.example](.env.example) into `.env.local`. The database is set up by the files in `supabase/migrations`.

| Check | Command | Needs |
|---|---|---|
| Rules and AI safeguards | `npm test` | |
| Types | `npm run typecheck` | |
| Whole journey in a browser at 360, 768 and 1440 px, with accessibility checks | `npm run build && npm run test:e2e` | `npx playwright install chromium` once |
| Database rules, including a race for the last place | `npm run test:db` | Postgres 15 or later |
| Live version against real Supabase auth and data servers, all local | `npm run test:live` | Postgres, plus `AUTH_BIN` and `POSTGREST_BIN` (see `supabase/tests/stack.mjs`) |

**Walk through the demo:** choose badminton, open the Saturday game and join its waitlist. Then open the green bar at the top to free up a place, and later to skip to Monday. Progress stays in your browser. “Start over” clears it. The same bar opens the safety desk, where you can play the reviewer.

**Finding something that fits:** Explore shows only what matches the chosen activity, area, company, budget and free time. Other areas open when asked. Places carry opening days, so a closed day is never suggested. Food can be narrowed by cuisine and diet: those choices stay in the browser and out of web addresses, and unknown places are listed apart.

**Places on a map:** `/nearby` finds food, entertainment, sports, hobbies and outdoors in our own copy of OpenStreetMap, and `/places` keeps what someone saved, wants to do and has been to. It needs no key. `npm run places` makes a new copy in `public/osm/places.json`, which stays under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). OpenFreeMap serves the map’s background, and the browser tests replace it. Members can recommend a place to a circle, and the circle sees it first when they look for that kind of place.

**Learning the app:** `/start` shows the eight steps of the guide, answers questions about how familr works, and lets anyone practise as a student, a person starting a new job or a parent. In practice, labelled AI members send invitations and answer back. It stays in the browser, in both versions.

**Measuring** is off. Three things have to agree: `NEXT_PUBLIC_MEASURE=on` when building, the `measurement` row in `private.switches`, and the member’s own yes in their account settings. Events hold no names, text or areas, and are deleted after 180 days. `supabase/reports/measures.sql` gives the five totals. In the demo they stay in the page, at `window.familrEvents`.

**AI** comes from two places, both off until they have a key (see [.env.example](.env.example)). `ANTHROPIC_API_KEY` switches on explanations for the demo plans. `OpenAI`, an OpenAI API key, lets signed-in members of the live version talk through what they feel like, 20 messages a day at most. It asks up to three small questions, then suggests things on familr or words to look for on the map. The same key and the same limit cover planning a day, repeating something, getting back in touch, starting what people want, adapting a routine and explaining why something suits someone (`lib/domain/help.ts`, `lib/ai/help.ts`). Without a key, “Not sure? Talk it through” matches words and the rest follows rules.

**Where things are:** product rules in `lib/domain`, demo data in `lib/demo`, live data in `lib/live`, AI in `lib/ai`, screens in `app` and `components`, database in `supabase`. The [design](docs/superpowers/specs/2026-12-23-first-prototype-design.md) explains what is in and out, and why. Read-only operator reports are in `supabase/reports`. Agent skills live in `.claude/skills`, pinned by `skills-lock.json`.

## Brand

Open [the standalone brand preview](brand_preview.html) locally in a browser.

![Two friends on a Bengaluru walk](assets/welcome.png)

## Start here

1. [Product note](product_note.md) covers decisions from rounds 1–5, roles, communities, incentives and metrics.
2. [Development handoff](docs/handoff.md) gives the first journey, validation plan and open decisions.
3. [Interface guide](DESIGN.md) defines components, accessibility, tokens and screen states.
4. [Brand guidelines](brand_guidelines.md) document Concept C. Use [assets](assets/) directly or the [portable kit](familr_brand_kit.zip). The embedded guide may exceed GitHub preview limits.
5. [Original assignment](docs/case-study.pdf) and [research and prompt log](docs/research.md) track submission requirements.
6. [Contributor instructions](AGENTS.md) cover development conventions.

The proposed first demo follows a newcomer from a badminton waitlist to an optional breakfast, a mutual connection and a repeat plan. An independent outing is equally valid.
