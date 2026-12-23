# familr | Claude Code implementation plan

**Bengaluru web pilot · F01–F09 and F10 · Proposed development scope**

[Repository](https://github.com/Vickyvinu1/Familr.) · [Public app](https://familr-live-tru-light.vercel.app/)

**Release outcome** — A newcomer can find a credible plan that fits their area, budget and comfort level, sign in without losing the choice, attend and find a reason to return. A solo visit is an equally valid outcome.

## 1. Start here

Save this document under `docs/Familr_Claude_Code_F01-F10.md` in the repository. Open Claude Code at the repository root and paste the following instruction. If attaching the file directly, refer to the attachment instead of the path.

```text
Act as the senior product engineer for familr. Read docs/Familr_Claude_Code_F01-F10.md and follow its execution order, acceptance tests and release boundaries. Implement the ten tickets in this document. Do not stop after drafting a plan.

First read AGENTS.md, README.md, product_note.md, DESIGN.md, brand_guidelines.md and docs/handoff.md. Inspect the working tree, current branch, current tests, any applicable local instructions and the actual data paths for demo and live. Preserve uncommitted work. Create a local feature branch feature/familr-first-week if safe, or reuse it if this work is already there. Record the starting commit and baseline test failures.

Create docs/f01-f10-progress.md with one row per ticket, status, changed files, tests, evidence, unresolved issues and next action. Compare the current code against each acceptance criterion. Prove existing behaviours with tests rather than rewriting them. Reproduce failures with fictional fixtures, implement the smallest complete vertical change, run the applicable checks and update the tracker after each batch. Continue through all batches without waiting for routine approvals. If blocked on a dependency, isolate it, continue independent work and state the exact remaining action.

Work locally against demo and isolated test services. Prepare additive migrations and rollback instructions where necessary. Do not edit production data, send real emails, publish events, push, merge or deploy. Do not add a third-party tracker or AI provider. Keep credentials and identifying data out of code, screenshots, prompts and logs.

Finish with a PR-ready summary, evidence against F01 through F10, exact test results, mobile and desktop screenshots with fictional data, migration order, rollback instructions, and any unverified hosted behaviour. Distinguish implemented, tested locally and verified on staging.
```

## 2. Delivery sequence

F01–F09 are the original P0 backlog. F10 is the first P1 item included by request. The order below reflects dependencies. Batch boundaries are review points, not mandatory pauses.

| Batch | Tickets | Deliverable | Exit test |
|---|---|---|---|
| A. Establish baseline | F08 and F09 foundations | Reproducible account journey, isolated fixtures and event contract | A baseline run records each success once and documents failures |
| B. Restore trust | F01, F02, F03, F04 | Live-safe inventory, accurate discovery, consistent availability and demand | HSR search, Monday closure and filter-switch tests pass |
| C. Improve decisions | F07, F05, F10 | Useful activity details and flexible preferences, including food | A player can judge a game and a solo diner can find a suitable meal |
| D. Bring users back | F06, complete F08 and F09 | Contextual Home, sign-in continuity and measurable repeat behaviour | Guest, new member, returning member and solo flows pass |
| E. Release review | All ten | Evidence, rollback and outstanding staging checks | Each criterion has a result. No unresolved P0 defect is marked ready |

**Keep scope tight.** Preserve the shared demo/live UI, lowercase familr, arch artwork, Lora and DM Sans, existing tokens and warm, restrained copy. Keep the 18+ account rule, anonymous preview, optional company, mutual-only contact, cost sharing and internal invitations. Preserve current navigation. Defer new tabs, payments, new AI models, automated introductions, expanded rewards and unrelated refactors.

## 3. Where to begin in the code

These are starting points from the main branch reviewed for this plan. Verify the active checkout before editing. The hosted revision may differ.

| Concern | Inspect first |
|---|---|
| Welcome and preference state | `app/page.tsx`, `components/welcome-form.tsx`, `lib/preferences.ts`, `lib/domain/types.ts` |
| Search, explanations and demand | `components/explore.tsx` including SuggestTime, `lib/domain/fit.ts`, `lib/domain/demand.ts` |
| Home, weekly plans and return prompts | `components/home.tsx`, `lib/domain/week.ts`, `lib/domain/selectors.ts`, `lib/domain/time.ts` |
| Creation and details | `components/create.tsx`, follow the existing links to plan and place detail components |
| Authentication, data and persistence | `components/familr-provider.tsx`, `lib/live`, `lib/demo`, `supabase/migrations`, `supabase/tests` |
| Journey and community | `components/journey.tsx`, `components/communities.tsx`, `components/buddy.tsx` |

## 4. Ticket specifications

### F01 · Keep sample inventory out of real participation

**Observed** — A public plan showed Sample Court and Sample Café with available places and costs. Confirm provenance before changing any record.

- Trace fixtures, seed scripts, imports and live queries. Reuse provenance fields or add explicit demo/live classification. Keep source verification separate from whether a plan is member-hosted.
- Keep fictional listings visibly labelled in demo. Exclude known demo inventory from live discovery, direct participation, recommendations, counts and analytics. Enforce the participation check server-side too.
- Prepare a read-only inventory report and a reversible quarantine proposal for ambiguous legacy rows. Preserve existing bookings and notify the operator of conflicts. Never delete or bulk-reclassify by matching words alone.
- When no live plan qualifies, offer a verified solo place, a demand request or a new plan. Do not fabricate seats or members.

**Pass when** a known demo item is visible in demo, cannot be joined through a live direct link or write path, and a legitimate member plan still works. An empty neighbourhood has a useful next action.

### F02 · Make location and fit trustworthy

**Observed** — Badminton + HSR Layout + small group + up to ₹200 yielded six suggestions, including Whitefield and Indiranagar.

- Split exact matches from alternatives in shared search logic. Apply selected area, activity, budget and company constraints to the main list. Use existing small-group and cost definitions. Treat unknown values as unconfirmed.
- Offer “See other areas” separately, preserving the remaining constraints. Label the difference. Never silently relax a solo preference or budget. Separate counts and label waitlisted results.
- Replace repeated explanations with supported facts such as “HSR Layout · ₹150 · two places left”. Use the same rules on Home, Explore and details. Do not invent distance or travel time.

**Pass when** the test above shows only HSR matches in the primary count. With no exact result, the user sees an explanation and can explicitly broaden the area. “Anywhere” restores eligible results. Back navigation preserves selections.

### F03 · Reconcile hours and scheduling

**Observed** — Breakfast at MTR in HSR was offered “Any day” while details said closed Mondays.

- Use one structured availability rule for cards, details, date pickers and weekly suggestions. Evaluate local dates in Asia/Kolkata. Support closures, exceptions, unknown hours and last-checked information.
- Distinguish recommended time from opening hours. Avoid implying real-time verification. For unknown hours, show “Check hours before going”. If a saved plan becomes invalid, flag it and suggest another date without moving it automatically.

**Pass when** a fictional Tuesday–Sunday venue never suggests Monday, including at the UTC/India date boundary. A one-off closure overrides normal hours. Unknown hours never produce “Open now”.

### F04 · Keep demand requests in sync

**Observed** — Changing Explore from badminton to food left badminton in “Tell hosts”. SuggestTime currently initialises separate local values.

- Derive untouched fields from current filters. Retain deliberate form overrides across unrelated changes. If a related filter changes, show the override and offer “Use current filters”. When no area or activity is known, request one explicitly.
- Preserve the time slot, validate the final combination and show a plain-language summary before submission. Keep requests non-binding, aggregate-only for hosts and idempotent across retries and sign-in.

**Pass when** switching badminton to food and HSR to Jayanagar updates untouched fields immediately. A manually chosen slot survives. A double click creates one request. Signed-out users resume with the intended values.

### F05 · Broaden onboarding without increasing friction

- Keep “What would make Bengaluru feel more like home?” and the guest skip. Offer multiple intentions covering sport, familiar food, outdoors, hobbies, meeting people, exploring locally, practical help and trying something new.
- Separate broad intentions from supported activity categories. Map help to City Buddy or community questions, hobbies to relevant available communities, and exploration to curated outings. Do not create empty categories or pretend one sport represents every sport.
- Retain area, company and budget as optional. Add availability progressively. Treat selected interests as alternatives within the interest group and apply hard constraints across all results. Let the user edit or clear preferences.
- Preserve legacy single-interest profiles and deep links. A single-filter edit in Explore must not silently overwrite the entire onboarding profile.

**Pass when** a guest can skip, choose two interests or choose only help and reach a relevant destination without registering. Old profiles load. Keyboard and screen-reader users can select and deselect independently.

### F06 · Make Home answer “What should I do next?”

Build on existing weekly suggestions, pending items and quiet-return logic. Use an explicit, tested priority order. Show one primary action and up to two secondary suggestions before longer lists.

| State | Lead action |
|---|---|
| Time-sensitive change, cancellation or expiring seat | Review the change or offer, showing its deadline |
| Confirmed upcoming plan | Show next commitment, venue status and selected stages |
| Recently attended | Offer optional private feedback or “Do this again” |
| Guest or new member | Offer one credible match with a concrete reason and a route to help |
| Returning after a gap | Offer a previous favourite or change preferences |
| No relevant supply | Ask a local, express demand or explore a solo alternative |

- Resolve ties by nearest relevant deadline. Keep all commitments accessible. Avoid duplicate recommendations and show private information only to eligible users.
- Add an optional “What feels right today?” control for quiet time, company, activity or help. Use session-only intent. No persistent mood history.
- Connect related opportunities such as breakfast after badminton. Show incremental cost and timing and require explicit selection. Respect solo choices and dismissed prompts.

**Pass when** deterministic fixtures cover every row, including an expired offer, an empty week, a returning solo member and conflicting actions. No guest sees private attendance. A repeat prompt opens a valid next step without auto-enrolling anyone.

### F07 · Give first-timers enough information to decide

**Observed** — The plan described suitability as “Anyone who’d enjoy it” and equipment as “Agree the details with your group.”

- Extend creation, preview and detail views together. Capture activity-specific skill or pace, what to bring, public meeting landmark, duration, group size, first-timer welcome, accessibility notes and whether a venue is confirmed. Use short optional prompts and explicit unknowns for older plans.
- Keep a concise decision summary above the action. Show each stage’s capacity, waitlist, payment method, cancellation terms and running estimated total. Preserve independent selection where allowed.
- Show only permitted host trust details. Never invent verification, reveal attendees to guests or publish a private meeting address. Distinguish an unconfirmed venue from a booking.

**Pass when** ₹150 badminton plus approximately ₹80 chai shows approximately ₹230 and a ₹200 budget warning. Removing chai restores ₹150. A full stage does not block another available stage. Host-entered details survive preview, save and reload.

### F08 · Verify authentication and participation end to end

- Start with baseline tests. Exercise new account and returning sign-in using isolated auth services, link and code paths where supported, the adult requirement, cancellation, expired credentials and recovery. Never use real customer accounts.
- Preserve pending intent through authentication, including selections and stage IDs. Recheck price, capacity, eligibility and time before committing. Require fresh confirmation after material changes. Restrict return destinations to known internal routes.
- Cover joining, cancellation, waitlist advancement, offer expiry, duplicate submits, last-seat concurrency, attendance, private feedback, mutual reconnection and repeating a plan. Verify solo save, visit and Journey separately.
- Verify the former member’s private data disappears after sign-out. Keep test setup out of production.

**Pass when** two test members competing for the last seat produce one confirmed booking, no duplicate charge or participation record, and a clear result for the other. One-sided interest stays private. Record hosted email delivery as unverified until exercised with authorised staging accounts.

### F09 · Measure outcomes from the first release

Use the existing approved event mechanism if present. Otherwise implement a small typed adapter and test collector. For live measurement, prefer existing first-party records and aggregate queries. If durable collection is missing, prepare a minimal opt-in first-party implementation behind a disabled switch. Document what remains inactive. Do not count console logs as production analytics.

| Events | Trigger |
|---|---|
| onboarding_completed, onboarding_skipped | Accepted onboarding outcome |
| search_completed, no_exact_match, alternative_opened | Settled search or explicit broadening |
| detail_viewed, join_started, auth_completed | User reaches the corresponding step |
| join_confirmed, waitlist_joined, offer_accepted, plan_cancelled | Successful state transition |
| attendance_confirmed, solo_visit_logged, repeat_plan_created | Recorded outcome, not a recommendation impression |
| demand_registered, buddy_requested, feedback_completed | Successful action, without content or identities |

- Use stable event IDs and deduplicate retries, hydration and rerenders. Separate demo, test and live. Collect only necessary attributes such as entry surface, broad category and result-count bucket. Avoid contact details, text, precise locations, auth tokens, cultural preferences and connection choices.
- Calculate repeat contact inside the authorised data layer from existing attendance. Return aggregates only. Do not export social graphs to analytics. Record retention, access controls and deletion behaviour.
- Deliver reproducible aggregate queries or a local report with a fictional dataset and expected totals. Distinguish anonymous sessions from unique members.

**Pass when** replaying a confirmation twice counts once, a failed join counts zero confirmations, demo data is excluded, and the following measures can be reproduced.

| Measure | Definition |
|---|---|
| Search quality | Searches with zero exact matches divided by completed searches |
| Join conversion | Distinct member-plan pairs confirmed divided by distinct member-plan pairs starting a join in the same eligible cohort |
| Activation | New members attending within 14 days of signup divided by signups with 14 days of observation |
| Repeat connection | Distinct members attending on two local dates with at least one common co-attendee in a rolling 30 days. Count each member once |
| Solo routine | Members logging a solo visit to the same place on two local dates in 30 days, reported separately |

### F10 · Personalise food and cultural discovery

- Ask only when relevant. Offer “A taste of home”, “Something local” or “A mix”. Let users choose cuisines and optional dietary requirements, edit them later, or skip.
- Use explicit preferences only. Never infer origin, religion or diet from identity. Keep preferences private. Tag places from documented evidence and separate unknown, self-reported and checked attributes.
- Treat dietary exclusions as strict. Unknown suitability must not appear as a confirmed match. Never promise allergy safety. Offer a venue-check reminder. Keep cuisine preferences separate from mandatory dietary constraints.
- Apply F02 location and budget rules and F03 availability. For no matches, offer to broaden cuisine or area explicitly, ask the food community or register demand. Provide a path to a solo visit or an optional dining plan.
- Use fictional fixtures for regional, local, mixed and unknown cases. Do not invent live restaurants or cuisine tags.

**Pass when** a solo diner requesting familiar Rajasthani food under ₹200 sees supported matches or an honest empty state. A local dosa suggestion appears only as an appropriate choice or labelled alternative. Switching modes updates results without removing budget or dietary limits.

## 5. Acceptance walkthroughs

Run these against deterministic test data. Capture expected versus actual behaviour, fixture date and screenshot for each key state.

| Persona | Task | Evidence required |
|---|---|---|
| Kavya, cautious student | Skip onboarding, find a free solo walk, log it and return | No forced group, no surprise cost, private Journey entry |
| Rohan, regular player | HSR, small-group badminton, ₹200, optional chai, sign in, attend and repeat | Correct area, total and budget warning, preserved selection, next session |
| Meera, relocating parent | Select practical help, find family support and check duration | Buddy route, privacy guidance, no unverified claims about child attendance |
| Returning local host | Publish a fictional beginner game in test, review anonymous demand | Accurate detail, no requester identity, stage-level capacity |
| Solo diner | Change from badminton to food and request a familiar cuisine | Fresh demand form, closure handling, honest empty state |

## 6. Verification and release checklist

Use Node 22 or later and the repository lockfile. Verify prerequisites before running the suites. Use an isolated database. Never point reset or seed scripts at a hosted production project.

```bash
git status --short --branch
git rev-parse HEAD
node --version
npm ci
npm test
npm run typecheck
npm run build
npm run test:e2e
npm run test:db
npm run test:live
```

- Run unit tests and type checks after code changes. Build before browser tests. Run database checks for Supabase changes and live integration checks for changes to live functions or adapters. Follow current AGENTS.md if commands evolve.
- Browser suite requires Chromium. Database checks require PostgreSQL 15+. Check README and supabase/tests/stack.mjs for local AUTH_BIN and POSTGREST_BIN requirements. Report missing dependencies and blocked checks separately.
- Review 360, 768 and 1440 px layouts, keyboard focus, accessible labels, contrast, loading, offline/error recovery, empty results and browser history. Test demo and live-mode fixtures using the same screens.
- Use additive migrations with backwards-compatible reads. Apply schema before dependent code, deploy to staging only when authorised, verify sign-up, redirects, permissions and analytics, then enable features incrementally. Roll back through switches or the previous compatible build. Preserve user data and retain additive columns until separately reviewed.
- Update docs/handoff.md with dated decisions and rationale. Maintain a sanitised prompt log and note any difference between repository documentation and the public deployment. Archive fictional screenshots separately from real user data.

**Release decision** — Require evidence for all ten tickets before describing the full scope as delivered. Block public rollout for sample bookings, broken sign-in, incorrect confirmed availability, leaked data, duplicate participation or unresolved P0 failures. Report uncertain results explicitly. Set numerical growth targets only after collecting a baseline.

## 7. Resume and independent review prompts

**If the session ends mid-build**

```text
Read docs/Familr_Claude_Code_F01-F10.md and docs/f01-f10-progress.md. Inspect git status and the latest diff. Reconcile the tracker with actual tests, then resume the first incomplete dependency. Preserve completed work and continue through the remaining batches. Report exact blockers and evidence.
```

**Before accepting the changes**

```text
Review the current diff against all ten tickets without changing files. Trace each user journey across UI, domain rules, persistence and permissions. Identify regressions, differences between demo and live, unsupported claims, missing tests and analytics double counting. Report findings by severity with file and line, reproduction steps and proposed fix. Give each ticket Pass, Partial, Fail or Unverified. Finish with a release recommendation and the smallest remaining set of changes.
```
