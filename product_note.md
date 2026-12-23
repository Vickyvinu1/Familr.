# Product note | Building a social life in Bengaluru

**Status:** Discovery rounds 1–5 consolidated. AI design remains open.  
**Launch:** Bengaluru, India · Adults 18+ · Mobile-responsive web app first

## 1. Product vision

Help people build a better social life through interests they already enjoy. In the first 90 days after a move, help newcomers find a familiar place, establish a routine and meet people they would like to see again. Over time, give residents reasons to return through recurring plans, relationships and opportunities to help others.

**Working promise:** A new city. A social life that feels like you.

A newcomer may arrive looking for a badminton game, a familiar meal or an answer to a local question. The experience should be useful even if they choose to go alone. Every social step is optional.

### Audience and roles

All adult newcomers have equal acquisition priority, including students, professionals and people moving with family. Existing residents can join from launch. Organise communities by interest. Use locality, travel time, budget, availability, skill and social preferences to help people find a good fit.

People can explore, participate, answer questions, volunteer as a City Buddy, organise activities and become verified creators using the same account. Additional responsibilities require appropriate checks.

### Behavioural hypotheses to validate

| User need | First useful outcome | Reason to return |
|---|---|---|
| Explore independently | Find a suitable local spot | Discover another relevant place |
| Meet people gradually | Join a comfortable small activity | See familiar faces again |
| Rebuild a routine | Find a compatible game or hobby | Reserve the next session |
| Expand a social circle | Join a shared outing | Organise a follow-up plan |
| Get practical support | Resolve a specific local question | Get help again or offer it to others |
| Settle as a family | Find an activity that fits household constraints | Build a regular family outing |
| Contribute | Help another member | See the impact and earn recognition |
| Earn through expertise | Fill a first paid experience | Build repeat attendance |

These needs can overlap. They are hypotheses for interviews with real newcomers and residents.

## 2. First visit and ongoing experience

1. **Preview before registration.** Visitors can explore curated places, activities and communities, answer discovery questions and preview personalised suggestions. Registration is required to save, participate or interact.
2. **Start with one question.** “What would make this city feel more like home?” Offer choices such as continuing a hobby, finding familiar food, meeting people, exploring independently or getting help.
3. **Build the profile progressively.** Support conversational onboarding. Ask about relevant constraints as needed. Let members choose the balance between familiar culture and local experiences. Introduce helping, hosting and volunteering when relevant.
4. **Prioritise the next useful action.** Home combines upcoming commitments, personal recommendations, community updates and limited social activity. Ask “What do you feel like doing today?” Avoid persistent mood scoring and endless scrolling.
5. **Support weekly planning.** Members can approve or modify proposed plans. Permission-based suggestions can highlight an upcoming repeat activity. After inactivity, offer a previously enjoyed experience or ask whether preferences have changed.

## 3. Functional blueprint

| Module | Core responsibilities |
|---|---|
| Home | Surface relevant next actions, upcoming plans, weekly planning, community updates and opportunities to help. |
| Explore | Offer curated solo discovery, shared experiences, activity-specific invitations, demand registration and waitlists. |
| Communities | Support interest-based discussion, requests, appreciation, recommendations and member-led activities. |
| My Circles | Maintain mutual connections, optional activity groups, private circles and recurring plans. |
| City Buddy | Connect newcomers with volunteers for agreed support based on need and availability. |
| Create & Host | Enable informal invitations, structured events and verified individual creators’ paid experiences. |
| My Journey | Show past activities, routines, connections, hosted events, contributions, achievements and preferences. |
| Rewards & Growth | Manage XP, earned credits, redemption, Pay It Forward, privileges and creator earnings. |

### Explore and organise

Launch themes cover **sports**, **food and eateries**, and **outdoors and entertainment**. Food discovery can include familiar regional cuisines, local specialities and hidden gems. Keep independent recommendations selective. Avoid generic city listings, classifieds, housing, unrestricted social feeds and discount-led discovery.

| Format | Who creates it | Commercial boundary |
|---|---|---|
| Open Plan | Registered member seeking company for a specific activity | Individual payment or transparent actual-cost sharing |
| Community activity | Member organising a structured or recurring event | Actual costs only, with no organiser profit |
| Paid experience | Verified individual creator | Clearly stated commercial price |

An experience can span multiple themes. Each stage has its own participation choice. Someone can join breakfast without playing badminton or attend the game without committing to breakfast.

When no suitable activity exists, capture interest, preferred schedules and waitlist entries. Aggregate demand for eligible hosts. A host proposes the activity and interested members decide whether to confirm. A waitlist entry carries no booking commitment.

### Community and relationships

- Members can ask publicly, anonymously within a relevant community or privately through a routed request. Anonymous posts should remain accountable to moderators.
- Eligible members can create communities after contribution and moderation-readiness checks. Sufficient unmet demand can trigger a proposal for approval.
- Members seeking company publish an activity-specific invitation. They can keep their general preference for company private. The invitation is the agreed companion-discovery mechanism.
- General messaging is limited to mutual connections and activity conversations. External invitations are disabled, including invitations into private circles.
- After attendance, privately ask “Who would you enjoy meeting again?” Reveal mutual interest only. Offer an optional activity group independently of individual connections.
- Members can create private circles. Repeated interactions may prompt a circle suggestion. Each member chooses whether to join.
- Separate appreciation, private constructive feedback, confidential safety reporting and reconnection choices. Members control most profile visibility. Essential role-specific trust information remains visible.

### City Buddy

Volunteer support is free and flexible. Agree the need, availability, commitment and closure with both parties. Newcomers may later volunteer. Separately offered professional services must be clearly distinguished from volunteering.

The operating model still needs decisions on eligibility, request routing, communication permissions, rematching, escalation and closure. Private support requests do not automatically grant unrestricted messaging access.

## 4. Illustrative first 90 days

| Stage | Example member journey | Product learning |
|---|---|---|
| Days 1–7 | A newcomer finds familiar food near home and explores independently. | Did the suggestion fit the member’s budget, travel and preferences? |
| Days 8–30 | They join a beginner badminton waitlist. A host creates a game. They opt into the game and an optional breakfast. | Did expressed interest turn into attendance across one or both themes? |
| Days 31–60 | Mutual interest leads to a connection. The group agrees to play weekly and forms a private circle. | Did the first experience lead to repeat participation with familiar people? |
| Days 61–90 | The member organises an Open Plan or answers a newcomer’s question. | Did participation lead to useful voluntary contribution? |

This illustrates one possible path. A member can continue enjoying solo experiences or recurring activities without ever hosting.

## 5. Incentives, reputation and earnings

| Mechanism | Agreed rules |
|---|---|
| Experience points (XP) | Permanent personal progress and achievements. No public rankings. |
| Community credits | Earned only. Participation earns credits at milestones. Contributions earn equal rewards across roles, including City Buddies. Credits expire under a transparent policy. |
| Reputation | Role-specific credibility and reliability. Contribution volume alone cannot confer trust or hosting privileges. |
| Creator earnings | Income from verified individual creators’ paid experiences. A paid activity earns credits only for distinct additional community value, such as sponsoring a free place. |

Members choose whether experiences, recognition or community impact motivate them. Offer optional individual and collaborative circle challenges, personal milestones and monthly community appreciation without leaderboards.

**Redemption.** Commercial partners fund the benefits catalogue. Credits have no fixed monetary equivalent and cannot be purchased. Members can redeem eligible benefits or donate credits through a managed Pay It Forward programme. Commercial partners cannot host paid experiences under the agreed individual-creator model.

**Privileges and conduct.** Experienced contributors may unlock advanced hosting, community management, early access, premium capabilities and eligibility for mentoring, moderation or creator programmes. Apply role-specific checks. Repeated verified reliability problems can trigger warnings. Substantiated misconduct can restrict relevant privileges through graduated consequences, investigation and appeal.

**Open design decisions.** Define what counts as one verified contribution while preserving equal treatment across roles. Confirm milestones, credit values, expiry duration, partner inventory, redemption fulfilment, anti-abuse controls and donation allocation. No illustrative rates or thresholds have been approved.

## 6. Commercial model

The model is freemium with premium capabilities and paid experiences. Members can split actual costs transparently without profit. Verified individual creators may earn from paid experiences. City Buddy support remains free.

Proposed revenue tests include premium group planning, advanced host tools and a platform fee on paid experiences. Prices, commissions, payment handling and refund rules remain open. Partner-funded rewards need a fulfilment plan before credits are issued at scale. Keep sponsored benefits clearly identified and independent of organic recommendations.

## 7. AI scope remains open

The agreed direction is an empathetic companion that helps members choose, plan and contribute while keeping decisions with them. Earlier rounds identified opportunities in conversational onboarding, weekly planning, complementary activities, aggregated demand, community proposals and recurring-circle suggestions.

These are product intentions. Round 6 remains undecided. No model, vendor, agent architecture, scoring weights, memory policy, integrations, languages or automation permissions have been selected.

## 8. Success measures and validation

**Primary outcome:** the number of members building recurring activities and relationships.

A proposed monthly measure counts unique members attending on at least two separate days within 30 days and meeting at least one prior participant again. Track repeat solo routines separately. Validate the time window and relationship proxy against members’ own reports of familiarity and belonging.

| Stage | Candidate indicators |
|---|---|
| Acquisition and activation | Preview-to-registration conversion, time to first useful result, first confirmed attendance |
| Participation | Waitlist-to-confirmation rate, attendance, optional second-stage participation |
| Relationships | Mutual reconnection, repeat attendance with familiar members, active circles |
| Support and supply | Resolved requests, buddy completion, first-time hosts, unmet demand fulfilled |
| Retention and impact | 30- and 90-day return rates, recurring routines, self-reported belonging |
| Sustainability | Reward availability and redemption, repeat paid bookings, creator earnings, platform margin |
| Guardrails | Unresolved reports, no-shows, unwanted contact, notification opt-outs |

### Proposed prototype and next decisions

Demonstrate one connected journey from a guest preview through onboarding, an activity waitlist, host creation, separate game and breakfast sign-ups, mutual reconnection and a recurring plan. Include an independent discovery path. Label simulated data clearly.

Before committing to the release scope, interview Bengaluru newcomers across life stages and social preferences, alongside residents, volunteer buddies and potential hosts. Test what motivates a second visit, what makes attending alone comfortable, and whether people will host or volunteer. Validate partner willingness to fund rewards.

Outstanding decisions include pilot localities, initial activity supply, a word-of-mouth mechanism compatible with the ban on external invitations, City Buddy operations, moderation, unit economics, AI scope and the final MVP backlog. This note records product decisions and hypotheses. It does not represent completed field research.
