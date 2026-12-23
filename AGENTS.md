# Working on familr

Read README.md, product_note.md, DESIGN.md and docs/handoff.md before making product changes. Consult brand_guidelines.md for identity work. Preserve lowercase familr and the selected arch artwork. Use assets/primary.svg and assets/app-icon.svg. The exploration sheet is archival.

Keep AI, vendor and infrastructure choices open until agreed. Record new decisions with rationale and date in docs/handoff.md. Update setup and test commands when introducing a runtime. Run `npm test` and `npm run typecheck` after any code change, `npm run test:e2e` after a build when screens change, and `npm run test:db` when `supabase` changes, and `npm run test:live` when `lib/live` or a function the app calls changes. Keep the demo and the live version working from the same screens. Skills in `.claude/skills` come from other repositories: update them with `npx skills update -p`, not by hand. The optional brand/generate-logos.cjs script uses Node and sharp from the project root and overwrites logo exports. Run only for explicit regeneration.

Keep API secrets, participant data, raw interviews and credentials out of this public repository. Use fictional fixtures labelled demo. Check role permissions, mutual visibility, keyboard navigation, responsive layouts and empty/error cases in every affected flow. Record tests and unverified behaviour. Maintain a sanitised prompt log.
