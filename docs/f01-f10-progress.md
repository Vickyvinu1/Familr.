# F01–F10 progress

Started 23 December 2026 from `d911623`. Branch: `claude/project-thread-hb3hdh`, the one this workspace may push to, in place of `feature/familr-first-week`. Merged and live since 23 December 2026. A private staging site runs the same features.

**In short:** all ten are live, with every element of the earlier screens kept. Signed-out screens were checked against the live database. Joining a plan on a hosted version hasn’t been tried.

## Status

| Ticket | Implemented | Tested locally | Staging | Next action |
|---|---|---|---|---|
| F01 Sample inventory | Yes, behind a switch | Yes | Not verified | Decide whether to close made-up plans |
| F02 Location and fit | Yes | Yes | Checked signed out | None |
| F03 Hours | Yes | Yes | Checked signed out | Confirm hours with each venue |
| F04 Demand form | Yes | Yes | Not verified | None |
| F05 Onboarding | Yes | Yes | Checked signed out | Try it with newcomers |
| F06 Home | Yes | Yes | Checked signed out | None |
| F07 Plan details | Yes | Yes | Checked signed out | Ask hosts of older plans to fill gaps |
| F08 Sign-in and joining | Yes | Yes | New-member sign-up worked. **Joining not tried** | Join and cancel a plan on the live version |
| F09 Measuring | Yes, switched off | Yes | Inactive | Approve retention and consent wording, then switch on |
| F10 Food | Yes | Yes | Checked signed out | Record diets, and the missing cuisines, for the real places |

## Evidence by ticket

Unit tests are in `tests/unit`, browser tests in `tests/e2e`, live tests in `tests/live` and database checks in `supabase/tests`. Pictures are in [evidence](evidence/), named by screen size.

| Ticket | Main files | What proves it |
|---|---|---|
| F01 | `migrations/…100000_plan_origin.sql`, `reports/inventory.sql` | `first_week.sql`; live “made-up plans can’t be found or joined once they’re closed” |
| F02 | `lib/domain/fit.ts`, `components/explore.tsx` | `discovery.test.ts`; Rohan’s walkthrough; `rohan-explore-hsr`, `rohan-other-areas` |
| F03 | `lib/domain/opening.ts`, `migrations/…100010_opening_and_food.sql` | `opening.test.ts` with the UTC and India boundary; live “a closed day can’t be chosen…”; `closed-day` |
| F04 | `lib/domain/demand.ts`, `components/explore.tsx` | `preferences.test.ts`; “a chosen area stays…”; live “one request to hosts, however often it’s pressed” |
| F05 | `lib/domain/wants.ts`, `components/welcome-form.tsx`, `lib/preferences.ts` | `preferences.test.ts`; Meera’s walkthrough by keyboard; `welcome` |
| F06 | `lib/domain/next.ts`, `components/home.tsx` | `next.test.ts`, one case per row and for conflicts; `rohan-home-upcoming`, `kavya-home-returning`, `guest-home` |
| F07 | `lib/domain/details.ts`, `components/{create,plan-page,stage-choices}.tsx`, `migrations/…100020_plan_details.sql` | `details.test.ts`; ₹230 and ₹150 in Rohan’s walkthrough; details kept in the live test; `rohan-total-over-budget`, `host-published` |
| F08 | `lib/intent.ts`, `components/familr-provider.tsx`, `migrations/…100030_fresh_confirmation.sql` | `intent.test.ts`; live tests for the last place, a new tab, a changed price, an expired code and signing out |
| F09 | `lib/analytics/events.ts`, `lib/live/measure.ts`, `migrations/…100040_measurement.sql`, `reports/measures.sql` | `analytics.test.ts`; known totals in `first_week.sql`; “each step is noted once…” |
| F10 | `lib/domain/food.ts`, `components/food-fields.tsx` | `preferences.test.ts`; solo diner’s walkthrough; `diner-nothing-here`, `diner-rajasthani` |

## Walkthroughs

Demo data, fictional people, starting Thursday 7 January 2027. All five pass at 360, 768 and 1440 px in `tests/e2e/first-week.spec.ts`.

| Person | Expected | Actual |
|---|---|---|
| Kavya | Skips, finds a free walk alone, logs it, comes back | Two free solo walks and no group. Private in Journey. Home offers the same walk again |
| Rohan | HSR badminton within ₹200, optional chai, joins, repeats | One plan and one waitlist, both in HSR. ₹230 warned as ₹30 over, ₹150 without chai. Next session opens with nothing booked |
| Meera | Practical help, family option, duration | Goes to City Buddy without an account. The family plan shows 120 minutes and makes no claim about children coming |
| Local host | Beginner game from anonymous demand | Totals only. A flat number is refused as a meeting place. Details survive publish and reload |
| Solo diner | Switches to food, asks for a familiar cuisine | Request form follows. Jayanagar honestly has nothing. One Rajasthani match elsewhere, one unknown place kept apart |

## Results on 23 December 2026

| Check | Before | After |
|---|---|---|
| Unit | 123 passed | 208 passed |
| Types and build | Passed | Passed |
| Browser at three sizes, with accessibility checks | 51 passed | 84 passed |
| Database | Passed | Passed, with `first_week.sql` added |
| Live app on local servers, phone and desktop | 20 passed | 33 passed, 1 skipped on purpose |
| Version `d911623` on the new database | | 20 passed |

The skipped one changes a switch shared by the whole database, so it runs on phone only. The last-place live test failed once because one browser had already seen the other’s booking before it pressed. The test now holds both requests and releases them together. Live tests ran on local Postgres 16, supabase/auth 2.200.0 and PostgREST 13.0.7.

**Upgrade on a copy with the made-up data:** visitors saw 34 plans before and after, and a member 35. Closing made-up plans took a visitor to 0 and left the member the 19 they were part of. Opening it again restored all.

## Staging

Set up on 23 December 2026, on free plans, separate from the live version.

- **Site:** Vercel project `familr-staging`, deployed from `bef9b51`, at `familr-staging-tru-light.vercel.app`. Vercel sign-in is set to cover every address. It doesn’t update by itself.
- **Database:** Supabase project `familr-staging`. Vinayak ran `fill-staging.sql` (in the project files) on 23 December 2026: 13 updates, 18 made-up people and their plans.
- **Checked on staging, signed out, at 360 and 1440 wide:** every main screen opens with no errors. F02 HSR search, F03 closed Monday, F05 choices, F06 Home and its mood buttons, F07 ₹230 warning and F10 food choices behave as they do locally. Visitors read 17 plans and 8 places, and are refused profiles, bookings, demand, visits and saved items. Supabase’s security check found no errors.
- **Not checked on staging:** anything that needs an account, so joining, “Tell hosts” and publishing. New-member sign-up did work.
- **Email:** Vinayak set the site and redirect addresses, the sender and both templates on 23 December 2026. No email has been sent from there yet.

## Going live

Vinayak asked on 23 December 2026 to add the staging features to the live version, with its interface kept as it is and nothing lost.

- **Interface:** both versions ran on the same data, signed out and signed in, at 360 and 1440 wide. 17,094 elements on 296 screens were listed from the live version and looked for in the new one. None is gone, the styles are the same, and the order differs only in Explore with an area chosen, where matches now come before other areas. Some lines are longer (minutes, group size, open days).
- **Put back after the first staging version:** the four original choices and their words, the reasons on cards, all the idea cards on Home, “It’s been a while” in its place, “Bring” and “Open”, “Plan another one” and “Clear budget and company”.
- **What gave way:** plans in other areas are shown under their own heading straight away, and can be put away, where F02 asked for them only on request. Cards explain the fit in the earlier words rather than F02’s fact line.
- **Sign-up:** the first new-member email on the hosted service worked on staging on 23 December 2026: asked for, confirmed by code and registered. Joining a plan there hasn’t been tried.
- **Database:** `update-live.sql` in the project files holds the five migrations with a check that every existing record is unchanged. `undo-update-live.sql` takes them out again. Both were tested on a copy with the live version’s structure.
- **Released on 23 December 2026:** Vinayak ran `update-live.sql` once, and a second run was refused. Afterwards the live database had 19 people, 36 plans (all made up) and 132 bookings, with `demo_plans_open` on and `measurement` off. `familr-live` was then deployed from `c2f9acb` (`dpl_2uDH4tr4y9ZF5GmzRHtDPvGbsJsC`). To go back, use `dpl_ns952YwhY9EUcJ9UJFaZhGFdkpdy`.
- **Checked after release:** the start page on the site itself, and 13 screens of the same code against the live database, signed out, at 360 and 1440 wide, with no errors. Signed-in screens on the live site weren’t checked.

## Release steps, for next time

1. Back up the database. Run `supabase/reports/inventory.sql`, which only reads.
2. Apply the five migrations in order: `20261223100000`, `…010`, `…020`, `…030`, `…040`. **Database first, then the app.** The version this work started from, `d911623`, works on the new database. The build online, `478b245`, differs from it only in docs, made-up data and tests, so its app code is the one tested. The new app reads columns the old one doesn’t have, so it can’t go first.
3. Deploy to staging. Check sign-up, redirects, permissions and the confirmation email, with an authorised new address.
4. Deploy the app. Leave measuring off.
5. Decide on made-up plans. To close them: `update private.switches set is_on = false where name = 'demo_plans_open';`

**Going back:** return to the previous build and keep the new columns. Set `demo_plans_open` to true or `measurement` to false to undo either switch. No migration deletes a person’s data.

## Unresolved

- The live version is public and shows made-up people and plans without a label. Vinayak chose to leave them. The switch hides plans only. Communities, posts and buddies need `remove.sql`.
- Joining a plan hasn’t been tried on a hosted version.
- Real places have a recorded cuisine only for three, and no recorded diet, so a strict diet on the live version finds only places to check first.
- Hours come from listed sources and nobody has called the venues.
- Not tested: a real phone, a person using a screen reader, or many people at once.
- Measuring is inactive, so there is no baseline and no growth target.
- The demo online is older than this version.
