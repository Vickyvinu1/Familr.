# First prototype: design

**Date:** 23 December 2026. **Status:** built without a separate approval round, because Vinayak asked to go straight to building.

## Intent

A clickable prototype of one connected journey: a newcomer previews familr, finds something that suits them, joins on their own terms, meets the same people twice and starts a routine. It must be usable in newcomer interviews and as the working prototype link in the case study.

**Behavioural segment for the MVP:** newcomers who had a routine before they moved and want it back, but hesitate to join strangers. This cuts across students, professionals and families. It is a hypothesis until interviews confirm it.

## In and out

| Product note module | This version | Why |
|---|---|---|
| Explore | In | First useful result, without an account |
| Home | In | Holds commitments and prompts the second visit |
| Create and host | In, free formats only | Supply is what turns a waitlist into a plan |
| My Circles | In, one circle | Repeat meetings are the primary outcome |
| My Journey | A short list on Home | Enough to show progress without scores |
| Communities, City Buddy | Out | Need moderation and an operating model first |
| Rewards, paid experiences | Out | Need partners, verification and refund rules first |

Anti-goals: city guide, directory of people, listings, scores for how settled someone is, invented AI.

## Approaches considered

1. **Browser prototype with a separately tested database design (chosen).** Works today with no accounts or keys. Costs a later step to connect the two.
2. **Supabase from the first screen.** Real accounts sooner, but it needs a project, moderation and data-retention decisions before anyone can click.
3. **Static mock-ups.** Fastest, but cannot test waitlist, consent or repeat behaviour.

## Behaviour rules

1. Guests can read everything. Saving, joining, hosting and registering interest ask for a first name and 18+ confirmation, then finish the action the person started.
2. Every stage of a plan is joined separately. Joining one never joins another.
3. Stage states: waitlisted, offered, confirmed, attended, cancelled. A waitlist entry is not a booking. An offer needs confirmation. A place cannot be confirmed when none is left. Repeating an action changes nothing.
4. Only confirmed people become attendees after the date. Waitlisted and offered entries lapse.
5. Only an attendee can answer “Who would you enjoy meeting again?” Only mutual choices are revealed. Skipping is always possible.
6. A circle needs at least one mutual connection and an explicit yes. Declining changes nothing else.
7. Hosts see demand as totals. Totals under three show as “fewer than 3”.
8. Suggestions state why something may suit and what to weigh up, using only what the person told us.
9. No external event or circle invitations. A general link to familr can be shared.

## Data

Fictional and deterministic. The demo clock starts on Thursday 7 January 2027 and moves a week at a time to Monday 1 February. State stays in the visitor's browser, versioned, and unreadable data falls back to a fresh start.

The Supabase schema enforces rules 2, 3, 5 and 7 in the database, with row-level security. It is tested against Postgres but not connected to the screens.

## Look

DESIGN.md and brand_guidelines.md are followed. The one memorable element is the doorway: each outing is seen through the logo's arch, and the height of the sun shows the time of day. No stock photos are used, since there are no permissioned ones yet.
