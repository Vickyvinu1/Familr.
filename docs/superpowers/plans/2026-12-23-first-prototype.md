# First prototype implementation plan

**Goal:** the connected journey in the spec, tested, on phone and desktop.
**Architecture:** pure rules in `lib/domain`, fictional data in `lib/demo`, one browser store in `lib/store`, screens in `app` and `components`. The database design lives in `supabase`.
**Stack:** Next.js, React, TypeScript, plain CSS with the DESIGN.md tokens, Vitest, Playwright, Postgres.
**Spec:** [design](../specs/2026-12-23-first-prototype-design.md)
**Execution:** inline, in one session.

## Constraints

- familr is always lowercase. Copy is sentence case.
- Lora for headings and DM Sans for everything else, self-hosted.
- Every demo surface says the people and places are fictional.
- WCAG AA contrast, 44 px touch targets, reduced motion honoured. Check 360, 768 and 1440 px.

## Review focus

1. Two people confirm the last place at once: one succeeds, one gets a clear message.
2. A double tap on Join or Publish: one result.
3. Unreadable or blocked browser storage: the app still opens.
4. Filters with no match: a useful next step, never a blank page.
5. A link to a plan that is over or does not exist: a clear page with a way back.

## Tasks

- [x] 1. Rules: registration, stages, waitlist, offer, confirm, cancel, clock (`lib/domain/transition.ts`)
- [x] 2. Reconnection, circle, repeat plan, hosting, demand (`lib/domain/transition.ts`, `demand.ts`)
- [x] 3. Fit explanations and search (`lib/domain/fit.ts`)
- [x] 4. Store with versioned persistence (`lib/store`)
- [x] 5. Screens
- [x] 6. Browser tests for the full journey, plus sizes and accessibility
- [x] 7. Database schema, policies and tests, including a real last-seat race
- [x] 8. README, handoff decisions, prompt log
