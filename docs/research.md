# Research, marketing and submission

The brief requires a 10-slide PDF, working prototype link and actual prompts grouped by use case. Primary research is required. No interviews or performance results are claimed here.

Interview Bengaluru newcomers across life stages and levels of social comfort. Include hosts and potential volunteers. Ask about the last weekend they planned, how they found a familiar place, what stopped them joining and what prompted a second visit. Record consent, anonymised observations, contradictory evidence and resulting decisions. Store identifiable notes privately.

Test practical messages at campus orientation, employer onboarding and first-weekend search. Compare first meaningful actions per channel and 90-day repeat participation. Test word of mouth through general product recommendations without external event or circle invitations. Keep paid placements distinguishable.

Suggested slide sequence: problem, evidence and alternatives, behavioural segments and market size, MVP priorities, system flow, 90-day journey, metrics and risks, messaging, acquisition and referrals, economics. Validate market figures before use.

## Prompt record

Preserved user requests from discovery follow. This is a partial record. Capture future prompts verbatim after removing sensitive data.

| Use case | User prompt |
|---|---|
| Product documentation | AI details can remain open. Convert this product note into a product_note.md file |
| Interface | Create a design MD file with these resources, themes and context of how to design this app |
| Naming | How about Familr |
| Visual identity | Let's try some logos |
| Selection | I like C |
| Brand system | Create brand theme around it. store all logos images, color schemes, design and texture details in brand_guidelines.md file |
| Building the prototype | I want to straightaway get into building this product. I want you to use below skills repos for building this: obra/superpowers, anthropics/skills, vercel-labs/agent-skills, vercel-labs/skills, Anthropic Frontend Design, Vercel Agent Skills, Web Design Guidelines, supabase/agent-skills, Supabase PostgreSQL Best Practices |
| AI scope | Chose “Explain fit and trade-offs” over “Full chat companion” and “No AI yet” |
| Building the backend | Let's build the backend. Use Supabase for this |
| Building every module | Build everything |
| Fixing sign-in | on the platform it is asking for authentication code received on email, however on email I receive signin confirmation link which redirects me to vercel app and then authenticates |
| Email sender | you can use trulight email to send these authentication emails |
| First-week improvements | Read docs/Familr_Claude_Code_F01-F10.md carefully. Execute the complete development plan covering F01–F10, without deploying or changing production data |
| Places and AI | Now let's create AI Elements - To start with, I would like to give user the ability to search places nearby - food, entertainment, sports, hobby etc. […] Let's plan before building this |

**Building the prototype, 23 December 2026.** Tool: Claude Code, Claude Opus 5.6. Result: the app, rules, database design and tests in this repository. Human edits: none yet. Verification: automated tests, screenshots reviewed by Claude. The prompt the product itself sends is `SYSTEM` in `lib/ai/explain.ts`.

**Building the backend, 23 December 2026.** Tool: Claude Code, Claude Opus 5.6. Result: sign-in, the live data layer and the second database migration. Human edits: none yet. Verification: database rules, unit, demo browser and live browser tests, plus Supabase’s own security check.

**Building every module, 23 December 2026.** Tool: Claude Code, Claude Opus 5.6. Result: communities, conversations, circles, City Buddy, rewards, paid experiences, safety desk, My Journey and the companion, with real places in the live version. Human edits: none yet. Verification: database rules, unit, demo browser and live browser tests with several accounts, screenshots reviewed by Claude. The companion’s prompt is in `lib/ai/companion.ts`.

**First-week improvements F01–F10, 23 December 2026.** Tool: Claude Code, Claude Opus 5.6. Result: the changes and evidence in [the tracker](f01-f10-progress.md). Human edits: none yet. Decisions by Vinayak: keep the branch on GitHub, keep the live version public, leave the made-up people in place. Verification: database rules, unit, demo browser and live browser tests, an upgrade tried on a copy, screenshots reviewed by Claude. The product’s own AI prompts are unchanged, though `lib/ai/explain.ts` now sends several interests and free time, and never food choices.

**Places on a map, 23 December 2026.** Tool: Claude Code, Claude Opus 5.6. Result: a plan, then nearby search, saved, to-do and been lists, and terms and privacy pages. Human edits: none yet. Decision by Vinayak: free Gemini for testing, paid before launch. Verification: database rules, unit and demo browser tests with a stand-in for Google, screenshots reviewed by Claude. No product AI prompt changed.

**Google Maps replaced with OpenStreetMap, 23 December 2026.** Tool: Claude Code, Claude Opus 5.6. Result: our own list of Bengaluru places, search on the device, and an OpenFreeMap background. Human edits: none yet. Decision by Vinayak: OpenStreetMap, to go live without a card. Verification: unit tests over the real list, demo browser tests with a stand-in for the map, screenshots reviewed by Claude. No product AI prompt changed.

**Recommendations from circles, 23 December 2026.** Tool: Claude Code, Claude Opus 5.6. Result: members recommend a place to a circle, and the circle sees it first when they search for that category. Human edits: none yet. Idea by Vinayak. Verification: database rules, unit and demo browser tests, screenshots reviewed by Claude. No product AI prompt changed.

**The assistant, 23 December 2026.** Tool: Claude Code, Claude Opus 5.6. Result: “Talk it through” on Gemini 3.5 Flash-Lite, with questions, directions and approved notes. The prompt the product sends is `SYSTEM` in `lib/ai/companion.ts`, rewritten for this. Human edits: none yet.

**The assistant moved to OpenAI, with asking and inviting, 23 December 2026.** Tool: Claude Code, Claude Opus 5.6. Result: “Talk it through” on `gpt-6-luna`, and messages that ask or invite a circle or connection. Human edits: none yet. Decision by Vinayak: “instead of gemini key use Open AI key”. The product’s prompt is unchanged.

**The onboarding assistant and AI members, 23 December 2026.** Tool: Claude Code, Claude Opus 5.6. Prompt: “the second AI assistant that i need is the onboarding assistant. […] Other users can also be AI users that send new requests to the new comer and invite them for activities.” Result: a guide, answers about how familr works, and practice as one of three newcomers. The prompts the product sends are `SYSTEM` in `lib/ai/guide.ts` and `lib/ai/member.ts`. Human edits: none yet. Verification: unit and demo browser tests, a live build against a stand-in database, screenshots reviewed by Claude.

**Seven levels of help, 23 December 2026.** Tool: Claude Code, Claude Opus 5.6. Prompt: “add these agents as well - all AI enabled”, with a table of seven levels from conversational search to lifestyle companionship. Result: one assistant with seven abilities. The prompts the product sends are `SYSTEM` and `JOBS` in `lib/ai/help.ts`. Human edits: none yet. Verification: unit and demo browser tests, a signed-in run with a stand-in for the database and for OpenAI, screenshots reviewed by Claude. Real answers from OpenAI still need checking on the live site.

For each new entry include tool, purpose, prompt, result, human edits and verification.
