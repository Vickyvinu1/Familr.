# DESIGN.md — A social life that feels like you

**Bengaluru · 18+ · Responsive web · Design direction v1**

Read this alongside [product_note.md](./product_note.md). The product note governs behaviour and permissions. This guide proposes visual defaults for designers and coding agents. AI implementation, memory, languages, commercial terms and release scope remain open. Never invent integrations, confirmed attendees, personal history or availability to fill a screen.

## 1. What the experience should feel like

Someone opens the app on their first Saturday in Bengaluru. They have a free morning, a modest budget and mixed feelings about meeting strangers. Within the first screen they should understand what they could do, whether they can go alone and what happens if they tap.

**Warm Earth & Soft Sage** combines a quiet editorial layout with candid local photography and occasional hand-drawn illustrations. Use space and clear decisions to create calm. Use honest descriptions of cost, group size and expectations to make joining easier.

- **Arrival:** help with one practical decision. Let visitors experience the product before registration.
- **Familiarity:** surface a place or activity worth repeating. Give existing commitments priority.
- **Belonging:** make another meeting easy after mutual interest. Keep solo participation equally rewarding.
- **Contribution:** offer a specific way to help. Never imply a member owes the community their time.

These are overlapping needs. Avoid a countdown, compulsory progression or a score for how settled someone is.

## 2. Reference library

Study these products for individual design decisions. Create original layouts, copy, characters and illustrations. Never import brand artwork or replicate a recognisable screen.

| Reference | Apply here | Takeaway |
|---|---|---|
| [Anthropic](https://www.anthropic.com/) and [Claude](https://claude.ai/) | Landing, Home, optional guidance | Warm paper, expressive serif titles, concise conversational prompts |
| [Headspace](https://www.headspace.com/) | Onboarding, buddy reassurance, empty states | One question per step, organic shapes, reassuring illustrations |
| [Airbnb](https://www.airbnb.com/) | Explore, plan detail, hosting | Photography first, comparable details, progressive forms |
| [Calm](https://www.calm.com/) and [AllTrails](https://www.alltrails.com/) | Solo discovery and outdoor plans | Atmosphere paired with clear difficulty, duration and preparation |
| [Day One](https://dayoneapp.com/) and [Finch](https://finchcare.com/) | My Journey and rewards | Personal memories, gentle recognition and optional goals |
| [Are.na](https://www.are.na/) and [Letterboxd](https://letterboxd.com/) | Communities and profiles | Organise around interests and useful contributions |

## 3. Design tokens

Keep one theme file. Map library variables to these semantic roles. Use ivory across the page, porcelain for elevated surfaces and sage for selection. Let images provide most colour. Reserve peach, butter and lavender for small illustrated moments.

```css
:root {
  --background: #F8F6F1; /* warm ivory */
  --surface: #FFFDF9;    /* porcelain */
  --subtle: #F0ECE3;     /* cream */
  --foreground: #292B27;
  --muted-foreground: #64665F;
  --primary: #315C4C;    /* forest */
  --primary-foreground: #FFFDF9;
  --primary-hover: #24483B;
  --selected: #DCE8D9;   /* sage */
  --terracotta: #B95335;
  --peach: #F5D8C7;
  --butter: #F5E6B8;
  --lavender: #E6E0F0;
  --divider: #DEDCD4;
  --control-border: #787B71;
  --error: #942E29;
  --focus: #315C4C;
  --font-heading: "Lora", Georgia, serif;
  --font-body: "DM Sans", system-ui, sans-serif;
  --radius-control: 12px;
  --radius-card: 18px;
  --radius-sheet: 24px;
  --shadow-float: 0 8px 32px rgb(41 43 39 / 9%);
}
```

- Use charcoal on pastels, porcelain on forest, and muted text only on light neutrals. Terracotta is decorative. Use the error colour plus explicit text for failures. Reserve faint dividers for decoration.
- Use Lora 500 for greetings, story headings and short reflective moments. Use DM Sans 400–600 for controls, plan titles, metadata, prices and longer text. If adding Indian scripts, choose a matching Noto Sans family and test real strings.
- Alternative pairings for an intentional redesign only: Fraunces / Manrope, Newsreader / Inter, Plus Jakarta Sans / DM Sans or Nunito Sans alone. Keep one pairing throughout a release.

| Text role | Mobile / desktop | Line height |
|---|---|---|
| Marketing headline | 36 / 56 px | 1.12 |
| Page greeting | 28 / 36 px | 1.2 |
| Section heading | 22 / 24 px | 1.3 |
| Plan title | 18 / 19 px | 1.35 |
| Body and form inputs | 16 / 16 px | 1.5 |
| Supporting details | 14 / 14 px | 1.45 |
| Optional captions | 13 / 13 px | 1.45 |

Implement in rem. Allow titles to wrap. Never truncate a fee, date, cancellation condition or location essential to a decision.

## 4. Layout and components

- Use a 4 px base with 8, 12, 16, 24, 32, 48 and 64 px steps. Give related elements tighter spacing than separate decisions.
- **Below 768 px:** one column, 16 px gutters. Bottom navigation has Home, Explore, Create, Circles and Community. Keep labels visible. Allow for the safe area and avoid obscuring the final action.
- **768–1023 px:** 24 px gutters and two discovery columns. Keep forms single-column.
- **1024 px and above:** top navigation, maximum content width 1160 px, 32 px minimum gutters. Use three discovery columns or a wide detail view with a narrow booking summary. Limit reading and onboarding to 640 px.
- Surface City Buddy through Home and Community. Put My Journey and Rewards under the profile. Avoid an administrative sidebar, KPI strip, infinite feed or a grid of identical boxed sections.
- **Buttons:** minimum 44 px touch area, 12 px radius, visible verb. One forest primary action per decision. Use outlined or text alternatives. Reserve pills for filters and small choices.
- **Selection:** pair sage fill with a checkmark and selected semantics. Distinguish a multi-select checkbox from an immediate action. Keep “Skip” available on optional steps.
- **Experience preview:** 4:3 photo, title, date and locality, cost basis, social format and one relevant reason to consider it. Use a separate labelled Save control. Put capacity and difficulty up front when relevant. Keep text off busy photographs.
- **Forms:** visible labels, examples, inline errors and preserved input after failure. Use sheets for short mobile choices and full pages for long forms. Return focus to the trigger on dismissal.
- **Icons:** Phosphor regular at 20–24 px, fill for active navigation, occasional duotone for appreciation. Suggested motifs include HouseLine, Compass, UsersThree, CirclesFour, HandHeart, PlusCircle, Path and Gift. Pair unfamiliar icons with text.

## 5. Screen specifications

| Surface | First decision and content order | Guardrail |
|---|---|---|
| Welcome | “What would make this city feel more like home?” Choose interests, locality and optional constraints. Preview useful results. | Offer guided conversation and simple controls. Register only to save, join or interact. Resume the intended action afterwards. |
| Home | Upcoming plan → current intent → a few relevant options → circle updates → optional ways to help | For first visits lead with intent. Use “What do you feel like doing today?” Keep this separate from mood history. |
| Explore | Sports, food and eateries, outdoors and entertainment. Filter by time, locality, budget and social format. | Offer independent discovery and activity-specific Open Plans. Avoid a searchable directory of people. |
| Plan details | Photo, host, who it suits, timing, venue, cost, capacity, stages, cancellation terms, confirmation | Distinguish interest, waitlist, request pending and confirmed attendance. Show a precise action for each. |
| Community | Interest first, local filters, questions, plans and offers to help | Pick public, anonymous or private routing before submission. Explain audience and moderator visibility. Require approval for new communities. |
| Circles | Upcoming shared plans, repeat a past activity, optional group invitations | Connections require mutual interest. No outside invitations. Keep messages within mutual connections and activity contexts. |
| City Buddy | State the practical need, time commitment and support preference. Explain volunteer scope and closure. | Keep volunteering free. Separate professional services. Surface help, report and exit controls. Avoid promising immediate availability. |
| Create & Host | Choose Open Plan, community activity or paid experience. Draft stages, audience, schedule, capacity and cost. Preview before publishing. | Only verified individuals host paid experiences. Ordinary members can share actual costs without profit. |
| My Journey | Recent memories, routines, contributions and appreciation | No public rankings, popularity scores or guilt for inactivity. Respect profile visibility and role-specific trust requirements. |
| Rewards | Show earned credits, expiry, eligible partner benefits and managed Pay It Forward | Keep permanent XP, credits, reputation and creator earnings distinct. Credits cannot be bought or assigned a fixed cash value. |

## 6. Reference journey for implementation

Use this fictional scenario for prototyping. Label demo content and replace it with verified details before launch.

1. A new visitor chooses “Keep playing badminton” and “Small groups”. Show a beginner-friendly Saturday game in HSR Layout. A guest can inspect the full plan.
2. The game is full. Show **Join waitlist** and **See other times**. Preserve the selection through registration. Explain that joining the waitlist does not reserve a place. Give hosts only aggregated demand.
3. A place opens. Present **Badminton · 8–9 am · ₹200 court share** and **Breakfast · 9:15 am · Optional · Pay at the café** as independent choices. Show what is owed now and what is paid separately. Require confirmation.
4. After attendance, privately ask “Who would you enjoy meeting again?” Reveal only mutual choices. Offer **Skip** and a separate route to report concerns. Joining an activity group is optional.
5. On return, offer **Plan another Saturday game**. A member can decline, change the time or explore alone. A circle forms only after opt-in.

If the neighbourhood has no games, preserve local utility with an independent suggestion, a demand registration option or an Open Plan draft. Do not publish on the user's behalf.

## 7. Voice, states and motion

Write like a helpful local who respects someone’s time. Avoid diagnosing loneliness, implying obligation or promising friendship. Use precise language when money, privacy or attendance is involved.

| Situation | Suggested copy | Action |
|---|---|---|
| No plans | “What would you enjoy doing next?” | Explore nearby |
| No suitable time | “No Saturday games match your filters yet.” | Suggest a time |
| Waitlisted | “You’re on the waitlist. Your place isn’t confirmed yet.” | Leave waitlist |
| Failed booking | “We couldn’t confirm your place. Check your plans before retrying.” | Check my plans |
| Returning member | “Welcome back. What feels right today?” | Update preferences |
| Contribution | “Your answer helped someone find their first game.” | View appreciation |
| No partner offer | “There are no eligible rewards here today.” | Check credit expiry |

Show contribution outcomes only when verified. Confirm destructive actions, preserve drafts on errors, and reserve space for images during loading. Use short skeletons for delays. Announce status changes to assistive technology.

Use 150–180 ms for selection and hover, 200–250 ms for page and sheet transitions, and up to 450 ms for optional appreciation. Prefer opacity and short translations. Honour reduced motion by removing nonessential movement. Avoid autoplay, looping mascots, confetti, urgency timers and streak penalties.

## 8. Photography and illustration brief

**Real experiences:** use permissioned, current venue and host photography first. Prefer natural light, recognisable Bengaluru streets, small candid gatherings and a range of ages, abilities and cultural backgrounds. Use landscape 3:2 detail photos and 4:3 previews. Preserve faces and activity context when cropping. Never imply stock subjects are actual attendees.

**Emotional moments:** commission or generate original editorial illustrations with irregular shapes, subtle paper grain, simplified expressive figures and a limited palette. Use one scene per screen. Start with arrival with luggage, coffee alone, a doubles game, shared breakfast, a buddy walk, a growing plant for progress and a flower exchange for Pay It Forward.

**Example illustration brief:** Two adults pause under a leafy Bengaluru street tree on a morning walk. Relaxed conversation, hand-drawn contours, forest and sage shapes, a small terracotta accent, warm ivory ground. Leave generous open space at the left for live copy. No embedded text, logos or borrowed characters.

**Asset management:** store approved photographs, illustrations and fonts in separate project directories. Record creator, source URL, licence, attribution, consent where relevant and local filename. Check each asset’s terms before shipping. Use informative alt text for meaningful images and empty alt text for decorative artwork.

## 9. Implementation resources

These are suggested tools, not mandatory dependencies. Keep the existing framework if one is present. Choose one icon family and a consistent set of controls. Review licences before importing code or assets.

| Purpose | Resource | Use |
|---|---|---|
| Design guidance | [Anthropic frontend-design skill](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md) | Review composition and avoid generic defaults. This product guide sets the visual direction. |
| Web foundation | [Next.js](https://github.com/vercel/next.js), [Tailwind CSS](https://github.com/tailwindlabs/tailwindcss) | Suggested React and TypeScript stack. Map utilities to the tokens above. |
| Components | [shadcn/ui](https://github.com/shadcn-ui/ui), [React Spectrum / React Aria](https://github.com/adobe/react-spectrum) | Customise primitives. Consult React Aria for complex accessible interactions. |
| Colours | [Radix Colors](https://github.com/radix-ui/colors) | Extend state scales when needed. Check each foreground/background pair. |
| Icons | [Phosphor React](https://github.com/phosphor-icons/react), [icon browser](https://phosphoricons.com/) | Primary set. Alternatives include [Lucide](https://lucide.dev/), [Tabler](https://tabler.io/icons) and [Heroicons](https://heroicons.com/). |
| Typography | [Fontsource](https://github.com/fontsource/fontsource), [Google Fonts](https://github.com/google/fonts) | Self-host only required weights and scripts. |
| Motion and images | [Motion](https://github.com/motiondivision/motion), [medium-zoom](https://github.com/francoischalifour/medium-zoom) | Optional for transitions and photo enlargement. Provide keyboard access and dismissal. |
| Photography | [Pexels India](https://www.pexels.com/search/india/), [Wikimedia Commons](https://commons.wikimedia.org/), [Unsplash](https://unsplash.com/) | Curate representative images. For [Unsplash JS](https://github.com/unsplash/unsplash-js) follow [API guidelines](https://help.unsplash.com/en/articles/2511245-unsplash-api-guidelines) on hotlinking and attribution. |
| Illustration references | [Open Peeps](https://www.openpeeps.com/), [Open Doodles](https://www.opendoodles.com/), [Humaaans](https://www.humaaans.com/), [unDraw](https://undraw.co/), [Storyset](https://storyset.com/), [Blush](https://blush.design/), [DrawKit](https://www.drawkit.com/) | Explore composition and character poses. Select one coherent original style. |
| Additional assets | [Fluent Emoji](https://github.com/microsoft/fluentui-emoji), [design resources](https://github.com/reinaldosimoes/design-resources) | Optional achievement references and asset discovery. |

## 10. Review before handing off a screen

- [ ] At 360, 768 and 1440 px, the primary action is clear. Text reflows at 200% zoom. Sticky navigation never covers actions or focus.
- [ ] Keyboard users can reach, operate and dismiss every control. Focus is obvious on light and dark surfaces. Labels and status announcements work without icons or colour.
- [ ] Check WCAG AA contrast in actual states. Aim for 4.5:1 for normal text and 3:1 for large text and essential control boundaries. Test reduced motion.
- [ ] Test guest, new member, returning member, no results, full capacity, loading, network failure, cancellation and success where relevant.
- [ ] A first-time visitor can tell if going alone is welcome, what it costs, who can see their information and whether a place is confirmed.
- [ ] Paid, sponsored, volunteer and cost-sharing content are clearly distinguished. Recommendations have a dismissal path. No unapproved AI actions or invented personalisation.
- [ ] Verify that credit amounts, partner inventory and reputation indicators come from approved data. Show milestone-based participation credits, equal treatment of contributions and no buddy multiplier. Paid hosts earn credits only for additional community value.
- [ ] Test the prototype with Bengaluru newcomers. Ask them to explain the next step, join only one stage and decline a social prompt. Record hesitation before refining the design.
