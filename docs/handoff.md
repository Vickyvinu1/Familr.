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
| Communities, City Buddy, rewards and paid experiences left out | Claude, open to change | Each needs an operating decision first. |
| Private preview on Vercel before anything public | Vinayak | See it online first. Vercel sign-in covers every address. Vercel has no access to the repository yet, so commit `dbe0bc4` was deployed directly and later commits do not go online by themselves. |
| A general “copy a link to familr”, no event or circle invitations | Claude, open to change | Supports word of mouth within the ban on external invitations. |

**AI limits:** it sees only a demo plan’s details and fixed choices, never a name or typed text. Answers with a number that isn’t in those details are thrown away. If it fails, the rule-based notes stay. It cannot join, publish, pay or message.

**Not verified:** a live AI answer (no key was available), the schema on a real Supabase project, and Supabase’s current changelog (the site was unreachable from the build environment). The screens are not connected to the database. No newcomer has tried this.

**Before real users:** sign-in, connecting the screens to Supabase, offer expiry, reporting and moderation, age checks beyond a tick box, data retention, and a limit on AI requests per visitor.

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

Validate pilot localities, supply and scope with newcomers. Decide buddy eligibility, private routing, escalation and appeals before real matching. Confirm credit fulfilment, expiry, creator verification, refunds and commissions before commercial launch. Decide hosting and data retention separately.

Track first useful action, waitlist conversion, repeat attendance with familiar people, voluntary reconnection, solo repeat routines and self-reported belonging. Confirm definitions and targets through research.
