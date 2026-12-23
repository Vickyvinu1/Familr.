# Development handoff

## Decisions from discovery

1. Lifelong local community with equal newcomer acquisition priority. Bengaluru, 18+, responsive web first. Success means repeat routines and meaningful relationships.
2. Organise around interests. Allow solo activity, cultural preference controls and opt-in social steps. Users can change roles.
3. Preview before registration. Resume the action after login. Prioritise existing commitments. Use current intent, avoid persistent mood scoring.
4. Use activity-specific Open Plans for companionship. No external invitations. Only mutual contacts and activity contexts allow ordinary messaging. Restrict commercial hosting to verified individuals.
5. Keep XP, credits, trust and earnings independent. Reward contributions equally across roles. Partners fund redemption. No paid credibility or public leaderboards.
6. AI remains open. The earlier companion, calendar, translation and matching ideas are proposals. Do not infer permission to publish, contact, pay or store memory.

The chosen name and archway artwork supersede early naming and design explorations. Brand clearance has not been established.

## Decisions, 23 December 2026

| Decision | Made by | Why |
|---|---|---|
| Build before interviews | Vinayak | Something clickable now. The segment and priorities stay hypotheses until newcomers confirm them. |
| AI explains fit and trade-offs only | Vinayak | Meets “a local friend, not a decision-maker” with the least risk of invented advice. |
| Supabase for the database | Vinayak, by choosing its skills | Row-level security fits the consent rules. |
| Next.js, React, TypeScript, plain CSS | Claude, open to change | Follows DESIGN.md and the Vercel skills. |
| Claude Opus 5.6 for explanations | Claude, open to change | One short call, only when someone asks. It needs 30-day data retention at Anthropic. |
| Communities, City Buddy, rewards and paid experiences left out | Claude, replaced the same day | Each needed an operating decision first. Vinayak then asked for everything to be built. |
| Private preview on Vercel before anything public | Vinayak | See it online first. Vercel sign-in covers every address. Vercel has no access to the repository yet, so commit `dbe0bc4` was deployed directly and later commits do not go online by themselves. |
| Build the live backend on Supabase | Vinayak | Real accounts, places and waitlists. The demo stays as it was for the case study. |
| Email sign-in without passwords | Claude, open to change | Nothing to remember or leak. The app accepts the emailed link or a code. |
| Unanswered offers move on after 12 hours, or when the activity starts | Claude, open to change | One silent person can’t block a waitlist. Expiry runs when any signed-in member opens the app, so it needs no scheduled job. |
| Only signed-in members see a host’s first name | Claude, open to change | Visitors can judge a plan without seeing who is where. |
| Free Supabase plan, hosted in Mumbai | Claude, open to change | Closest region to Bengaluru, at no cost. Free projects pause when unused. |
| A general “copy a link to familr”, no event or circle invitations | Claude, open to change | Supports word of mouth within the ban on external invitations. |

| Build all eight modules, in the demo and the live version | Vinayak | Everything in the product note can be tried. Operating rules are marked assumptions, below. |
| Paid experiences stay closed in the live version | Claude, open to change | Real money needs an answer on payments, refunds and commission. Creators can apply. The switch is `private.switches`. |
| Real places with a source and a date on each | Claude, open to change | Nobody should go looking for somewhere made up. Facts come from public pages, and nobody has visited for familr. |
| The companion suggests from a list and decides nothing | Claude, open to change | Keeps to “explain fit and trade-offs”. It can only point to plans, places and communities that exist. Without a key it matches words, and says so. |
| Send sign-in emails from a TruLight address | Vinayak | The built-in sender allows a few emails an hour and has no code. Done on 23 December 2026 through Resend, from a subdomain, described below. |

### Assumptions until Vinayak confirms them

The demo’s copy is `RULES` in `lib/domain/social-types.ts`. The live copy is in `supabase/migrations/2026122306*_product_*.sql`. Change both together.

| Area | Working rule |
|---|---|
| Contributions | Hosting, a helpful answer, buddy help and giving away a paid place each earn 10 credits and 20 experience points. Up to 3 a week earn credits. |
| Taking part | 10 points for a plan, 5 for going alone. 10 credits after the 1st, 5th, 10th, 25th and 50th shared activity. |
| Credits | Expire after 180 days, oldest first. Pay It Forward is for a member’s first 90 days, once every 30 days. |
| City Buddy | The team approves each volunteer. The buddy offers without seeing a name, then the newcomer accepts. Two open requests at a time. A request lasts 14 days, and help 30. |
| Conversations | Mutual connections, circles, buddy matches and people with a place. A plan’s conversation closes 7 days after it. |
| New communities | After 3 contributions, or when 5 people ask for the same thing. The team approves each one. |
| Safety | Three reports hide something until a person reviews it. Three absences in 90 days give a reminder. A pause lasts 30 days. One appeal, which goes back to the safety team. |
| Paid experiences | Verified individuals only, up to ₹5,000 a place. |

**AI limits:** for explanations it sees only a demo plan’s details and fixed choices, never a name or typed text. Answers with a number that isn’t in those details are thrown away. If it fails, the rule-based notes stay. It cannot join, publish, pay or message. The companion is described under “The assistant” below.

**Verified on the hosted site:** on 23 December 2026 a returning member asked for a code, typed it in, got in and set up a profile. Sign-in and the whole journey were also tested against the real auth and data servers on a local machine, and the hosted database matches that one.

**Not verified:** joining a plan on a hosted version, and a live AI answer (no key was available). AI explanations are off in the live version. No newcomer has tried either version.

**Hosted sign-in setup (23 December 2026):** sign-in emails go through Resend from `no-reply@familr.trulight.ae`, with a code and a link. A subdomain keeps them apart from TruLight’s own email, which stays on Microsoft 365. The domain’s records are at Hostinger, and the Resend key is only in Supabase. The live project has `NEXT_PUBLIC_SIGN_IN_CODE=1`, and both Supabase templates (Magic Link and Confirm signup) use `supabase/templates/sign-in.html`. Supabase allows 30 of these emails an hour, and Resend’s free plan 100 a day. The site’s address must stay listed under Authentication, URL Configuration. For another Supabase project, repeat this setup first: its built-in sender only writes to organisation members, a few times an hour, with a link and no code.

**Live preview:** the Vercel project `familr-live`, behind Vercel sign-in like the demo. It is deployed from a chosen commit and does not update by itself. As a signed-out visitor, the hosted database returns the places to go alone and refuses profiles, places, saved items and visits.

**Sample data (23 December 2026):** Vinayak asked for fictional people and activity, because the live version is still a test environment. `supabase/samples/add.sql` adds 18 made-up people, with plans, City Buddies, circles, posts, rewards and safety cases. They use `.example` addresses and are banned from signing in, so no email is sent and nobody can use those accounts. Members who already exist also get a place in one finished sample plan and a buddy offer, so they can try what comes next. Dates count from the day it runs: when the plans have passed, run `remove.sql` and then `add.sql` again. **Run `supabase/samples/remove.sql` before any real newcomer joins.** It also clears the points, credits and rewards that came from samples.

**A history for the first member (23 December 2026):** Vinayak asked for past and upcoming plans, people, circles and communities on their own account, so the screens that depend on history have something to show. `add.sql` now gives that history to the first member who isn’t a sample. Their name, sign-in and settings aren’t changed, and they aren’t given safety desk access. Records that belong to them are listed in `samples.added`, a table the app can’t reach, so `remove.sql` removes exactly those and keeps what they’ve done themselves. Things done inside a sample, such as a message in a sample circle or a post in a sample community, go with it. Tested on a copy by adding, using and removing. Removal hasn’t been run on the hosted database.

**No labels on samples (23 December 2026):** Vinayak asked for the word “sample” to go from every screen, so the test version reads like the real thing. Nothing visible now tells a made-up person from a real one. Because of that, the live version stays private until they’re removed. `remove.sql` still finds everything: the people carry a mark in `auth.users` that the app can’t read, and `samples.added` lists the rest, now including the buddy offers and rewards. Reward details still say the code can’t be used anywhere. The hosted data was relabelled in place, with nothing added or deleted.

**A richer look (23 December 2026):** Vinayak found Home plain and the pictures too alike, and asked for a dashboard, picture cards for past and upcoming plans, better images and an infographic wherever one fits. Home now opens with the next plan and what’s waiting, then a private dashboard: two weeks ahead, connections, milestones and times out. This replaces the earlier choice to keep Home free of counts. What stays out is anything that compares people, any streak or timer, and any zero for someone new. `lib/domain/progress.ts` works it all out from the member’s own records.

**Pictures:** `brand/scenes/scenes.mjs` draws 33 original scenes in code, so there’s no licence or outside source. `node brand/scenes/render.mjs [name…]` writes them to `public/scenes`. `lib/scenes.ts` picks one from a plan’s title, then its activity and time of day. A plan always keeps its picture. They stand in until there are real photographs, and aren’t portraits of real venues. A design review ran before and after the change, and its findings are fixed.

**Before real users:** a custom email sender, at least one person on the safety team (added by hand to `private.staff`), a way to check buddies and creators, partners for the benefits list, a visit to each place, age checks beyond a tick box, and data retention. Nobody is emailed about an offer or a cancelled plan yet, so people only see it when they open the app. If a host deletes their account, their plans disappear without telling the people going.

## F01–F10 decisions, 23 December 2026

Status, evidence and release steps are in [the tracker](f01-f10-progress.md).

- **Made-up plans stay on the live version.** Vinayak was asked and chose to leave them as they are. The switch `demo_plans_open` keeps that when the database is updated. It covers plans and joining. Made-up communities, posts and buddies are only cleared by `remove.sql`.
- **Origin is recorded, never guessed.** A plan is a member’s, a demo or waiting for review. Existing rows are marked from the sample ledger and the mark on made-up accounts, not from words such as “Sample”.
- **The live version is public**, also by Vinayak’s choice. This replaces the earlier note that it stays private until samples are removed.
- **Explore never loosens a choice on its own.** Other areas, other company and higher budgets are buttons that say what they change. Repeated reasons became one line of facts.
- **Opening days and best times are separate.** Unknown hours say “Check hours before going”. A plan that lands on a closed day is flagged and never moved.
- **The current search isn’t the profile.** Changing one filter on Explore keeps what someone said when they started.
- **Food choices never leave the browser**, not in links, the AI request or measuring. A diet is strict. A place we know too little about is listed under “Check these first”.
- **The live screens keep every element.** Vinayak asked for this on 23 December 2026 before the release. New parts go inside or after what’s there, never in place of it. Home’s order is unchanged: anything new to do joins the “Waiting for you” list, below what someone is already waiting on unless it runs out. Compare with the live version, on the same data, before each release.
- **Host details are optional**, and gaps read as “The host hasn’t said yet”. Text that looks like a home address is refused.
- **Joining is checked against what the person saw.** If the price or time has changed, nothing is booked until they press again.
- **What someone was doing survives sign-in in a new tab**, for an hour, and is used once.
- **Measuring needs two switches and the member’s yes.** All are off. No outside tracker.

## Places on a map, 23 December 2026

Vinayak asked for a way to explore places nearby, save them, plan them, ask connections and invite them, with an AI that helps people find what they’d love. The agreed order is map and lists, then the assistant, then people. This section covers the first.

- **OpenStreetMap, not Google.** Vinayak chose it on 23 December 2026. Google’s free key is for testing only and its live key needs a card. OpenStreetMap needs neither, and lets us show and keep names. What we give up: ratings, photos, opening hours, and part of the entertainment and hobby places.
- **familr holds its own list.** `npm run places` reads named places in Bengaluru from OpenFreeMap’s tiles into `public/osm/places.json`. Run it every month or so, then deploy. A place that vanishes stays in the file marked as gone, so nobody’s saved place loses its name.
- **Searching happens on the device.** Search words and positions go to nobody. Only the map’s background comes from outside, from OpenFreeMap, once someone has looked for something. It is free without a key but promises no uptime, so the list works without the map.
- **The licence has duties.** The list is under the Open Database License. Keep the credit beside every list and on the map, and keep the file open to download. Members’ notes and lists are separate and stay private.
- **The database keeps only a place’s ID**, with the member’s stage, day, visits and note. Names come from the list.
- **Places are private.** Only the member can read theirs.
- **Links to Google Maps** are ordinary links, for hours and photos. They need no key and send nothing until followed.
- **Terms and privacy pages** describe what the app does today and haven’t had a legal review. `CONTACT_EMAIL` adds an address for questions.
- **Release order:** the database file `20261223120000_my_places.sql` first, then the app. The new app can’t load a member’s data without it.
- **Not verified:** `npm run test:live`, whose two server programs weren’t available.

## Recommendations from circles, 23 December 2026

Vinayak asked that when someone in a circle searches for something, they see everything their circle recommends for that category.

- **Recommending is its own step.** Saving a place stays private. “Recommend to a circle” names the circle and says who will see it.
- **They come first, and from anywhere in the covered city.** The usual search stops at 7 km, but a friend’s recommendation is shown however far away it is. A place’s category comes from the place list, so nobody has to tag it.
- **Only the circle sees them, only while both people are in it.** Leaving a circle deletes what someone recommended to it. A block hides both people’s recommendations from each other. A paused account can’t recommend.
- **A bad note** is handled by reporting or blocking the person on the Circles page. The team can’t yet remove a single note.
- **Release order:** the database file `20261223160000_circle_tips.sql` first, then the app.

### Asking and inviting people

- **It’s a message, not a new system.** An invitation, a tip or a question goes into the conversation someone already has with a circle or a connection (`lib/domain/share.ts`), so blocking, reporting and unread counts already work and there’s no database change.
- **Only circles and connections.** Nobody outside familr can be invited, and people from one-off plans and City Buddies aren’t offered.
- **The last line is a link to our map.** A conversation turns it into “See it on the map”. Any other address stays as plain text.
- **Location stays private.** A question names the area someone chose. If they searched by their location, it names neither.
- **No yes or no button yet.** People answer in the conversation.

## The assistant, 23 December 2026

The second step of the same request. “Talk it through” uses OpenAI’s `gpt-6-luna`. Vinayak chose OpenAI over Gemini on 23 December 2026.

- **It helps people discover, not only search.** It asks up to three small questions, then offers two or three directions that differ in kind, each with a reason and something to weigh up.
- **It can’t invent a place.** A direction is either something on familr, by its ID, or a few words to look for on the map. The model is told which kinds of place the map knows, and never what’s on it. The page then counts matches on the device and leaves out a direction with none. Unknown IDs, new numbers and links are dropped. If nothing usable is left, the page falls back to matching words.
- **It remembers only what someone agrees to.** Up to 12 short notes such as “Likes making things by hand”, each with its own yes and its own way to forget it. Notes about mood, health, religion, diet, money, relationships or politics are never offered. The conversation isn’t stored.
- **Danger comes first.** Words that suggest harm are caught on the device, before anything is sent, and get 112 and Tele-MANAS 14416 with no suggestions. If the model notices it first, the answer is the same.
- **The key is called `OpenAI` in Vercel**, and it alone switches the assistant on. OpenAI doesn’t train on what the API receives unless the account opts in, so leave data sharing off there. It can keep a copy for up to 30 days to check for misuse, and the privacy page says so. The free account doesn’t include this model, so the account needs credit.
- **What is sent:** what the member typed, with emails and phone numbers removed, the list of what’s on familr, and the notes they agreed to. No name, location, saved places, recommendations, food choices or connections. A circle’s own plans are left out of the list.
- **Release order:** `20261223140000_tastes.sql` before the app, for the same reason as above.

## The onboarding assistant and practice, 23 December 2026

Vinayak asked for a second assistant that helps people learn the app faster, and for AI users who write to a newcomer and invite them along, so anyone can run through a complete persona.

- **The guide ticks what someone has really done.** `lib/domain/guide.ts` holds eight steps in four parts: find your way, join in, meet again, give something back. The next one stays at the top of every page. Any step can be skipped, and going alone counts.
- **It answers from a fixed list.** `TOPICS` in the same file is everything the assistant may say about how familr works. **Change it whenever a rule changes.** With AI on, signed-in members get an answer worded from that list, checked for invented numbers and links. Everyone else gets matching words, and the page says so.
- **AI members exist only in practice.** Someone plays a student, a person starting a new job or a parent. AI members say hello, invite them to plans, answer back and choose to meet again. Each one is labelled “AI member”.
- **Practice never touches the live database.** In the live version it runs on the demo’s store, under its own key, in one tab. So there are no made-up accounts to remove, and no real place, count or credit is affected. “Leave practice” deletes it.
- **Signed-out visitors are told what signing in adds.** Only members can use the AI, because each has a daily allowance. Until now a visitor on `/start` got ready-made answers with no word about why. The page now offers sign-in beside the question box and before practice, and switches to the AI as soon as they’re in.
- **An unasked hello is for practice only.** The product rule still stands: real members can write only to people they’ve met or share a plan, circle or buddy request with. The invitations say this, so nobody learns something that isn’t true.
- **AI use shares the daily allowance** of 20 requests a member, through `use_companion`. Past it, or while the AI is off, replies are ready-made from the plan’s own details.
- **No database change.**
- **Not verified:** answers from the real model. The checks around them are tested with a stand-in.

## Seven levels of help, 23 December 2026

Vinayak asked for seven levels of AI help, “all AI enabled”. They are one assistant with seven abilities, not seven bots, so people don’t have to know which one to ask.

| Level | Where it is | What the device works out first |
|---|---|---|
| Conversational search | “What do you feel like doing?” | What’s open, and a spending limit such as “under ₹300” |
| Personalised reasoning | “Why would this suit me?” on a plan | Choices, history and the notes they agreed to |
| Contextual planning | “Plan a day with me” on Home | What’s booked, free gaps, travel time and opening hours |
| Routine intelligence | “Your routine” in My journey | What they went to, how often and on which day |
| Relationship intelligence | “Who could I catch up with?” in Circles | People who both said they’d meet again |
| Community demand intelligence | “Help me choose what to start” in Create | Totals of what people asked for, against what’s planned |
| Lifestyle companionship | “My week has changed” | Which plans and habits no longer fit |

- **Rules find the facts and AI chooses.** The device lists the only things the AI may pick. An answer with an unknown ID, a new number, a link or a time of day is dropped, and the page shows what the rules found.
- **Nothing happens without a tap.** The AI can’t join, message, publish or cancel. A draft message or title opens in the usual page, ready to change.
- **What is sent:** the facts for that one question and what the member typed. Other people are “person-1”. No names, emails, location or food choices. Words that suggest harm are caught on the device and nothing is sent.
- **Limit and cost:** all levels share the 20 messages a day. No database change.
- **Assumptions to confirm:** the demand level helps members who could host, because the request didn’t say who it is for. “Mutual contacts” means people who both said they’d meet again. A day plan leaves 30 minutes between things in one area and an hour between areas. “Money is tight” is read as ₹200.

## One address for the live site, 23 December 2026

- **The live site's address is `familr-live-tru-light.vercel.app`.** `familr-live.vercel.app` served the same site, but a browser keeps a separate sign-in for each address. Vinayak was signed in at the first, followed links to the second and saw the signed-out Home, which looked as if the layout had been removed.
- **The second address now redirects to the first**, keeping the page and its search. The rule is in `next.config.ts`. Every sign-in so far was made at the first address.
- **Before moving to another address**, such as a custom domain, add it in Supabase under Authentication, URL Configuration, then change the rule. Everyone has to sign in again there.

## Suggested first build and acceptance tests

| Increment | Test |
|---|---|
| Guest discovery | Choose a locality and hobby. Inspect a plan without login. Saving requires registration and resumes the same plan. |
| Demand and hosting | Join a full game's waitlist. The host sees aggregated demand only. Joining never creates a booking. |
| Two stages | A host publishes badminton and breakfast. Test either stage alone, both and neither. Show shared court costs separately from breakfast. |
| Consent | Only attendees can offer private reconnection. Unilateral selections remain private. Declining a circle preserves access to activities. |
| Repeat | Propose another Saturday and allow edits or dismissal. Show useful solo options if there is no local supply. |

Use deterministic demo data until backend decisions are approved. Distinguish waitlisted, confirmed, attended and cancelled. Test simultaneous last-seat requests and duplicate submissions before live booking.

## Unresolved work

Validate pilot localities, supply and scope with newcomers. Confirm the assumptions above. Decide how buddies and creators are checked and who answers reports before real matching. Confirm credit fulfilment, refunds and commissions before commercial launch. Decide hosting and data retention separately.

Track first useful action, waitlist conversion, repeat attendance with familiar people, voluntary reconnection, solo repeat routines and self-reported belonging. Confirm definitions and targets through research.
