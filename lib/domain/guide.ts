import { isBlank } from "@/lib/preferences";
import { openInvitations } from "./practice";
import { attendedPlans, findStage } from "./selectors";
import type { State } from "./types";

export type StepId = "want" | "look" | "ask" | "invite" | "join" | "talk" | "went" | "again" | "circle" | "host";
export type Step = {
  id: StepId;
  part: "Find your way" | "Join in" | "Meet again" | "Give something back";
  title: string;
  why: string;
  how: string;
  href: string;
  link: string;
  done: boolean;
};

const mine = (state: State, ...statuses: string[]) => Object.values(state.stages).some((status) => statuses.includes(status));

/** Each step is ticked by what someone has really done, never by pressing “next”. */
export function steps(state: State): Step[] {
  const { social } = state;
  const practice = Boolean(state.practice);
  const been = attendedPlans(state);
  const last = been[0];
  const alone = Object.values(state.visits).some((dates) => dates.length > 0);
  const answered = Object.keys(state.reconnections).length > 0;
  const said = Object.values(social.messages).flat().some(({ authorId }) => authorId === "you");
  const invited = openInvitations(state).find(({ kind }) => kind === "plan") ?? (state.invitations ?? []).find(({ kind, status }) => kind === "plan" && status === "accepted");
  const all: Array<Step & { only?: "practice" | "real" }> = [
    { id: "want", part: "Find your way", title: "Say what you’d like back in your week", why: "Everything you’re shown starts from this.", how: "Pick one thing or a few. Add your area and budget if they matter.", href: "/", link: "Choose", done: !isBlank(state.preferences) },
    { id: "look", only: "real", part: "Find your way", title: "Keep one thing you like", why: "You can go alone or with others, and keeping something books nothing.", how: "Open anything on Explore and press Save. Places on the map work too.", href: "/explore", link: "Look around", done: state.saved.length + state.myPlaces.length + social.intentions.length + Object.keys(state.stages).length > 0 || alone },
    { id: "ask", only: "real", part: "Find your way", title: "Know where to ask", why: "A quick question often saves a wasted trip.", how: "Join one community. You can ask there without your name.", href: "/community", link: "See communities", done: social.communities.some(({ joined }) => joined) || social.requests.some(({ role }) => role === "asker") },
    { id: "invite", only: "practice", part: "Find your way", title: "Answer an invitation", why: "AI members have written to you, so you can try saying yes or no.", how: "Read who it’s from and what it’s for. Saying no is fine, and nobody is upset.", href: "/circles", link: "See invitations", done: (state.invitations ?? []).some(({ status }) => status !== "new") },
    { id: "join", part: "Join in", title: "Take a place in something", why: "This is what turns an idea into a day in your week.", how: "Open a plan, read the cost and the time, and choose which parts you want. If it’s full, join the waitlist and confirm when a place opens.", href: practice && invited?.planId ? `/plans/${invited.planId}` : "/explore", link: practice && invited?.planId ? "Open the plan" : "Find something", done: mine(state, "confirmed", "attended") || alone || social.intentions.length > 0 },
    { id: "talk", only: "practice", part: "Join in", title: "Say something in a conversation", why: "One question beforehand makes arriving easier.", how: "Open a conversation and ask about the time, the cost or what to bring. An AI member answers.", href: "/circles", link: "See conversations", done: said },
    { id: "went", part: "Join in", title: "Go along", why: "Nothing online replaces turning up once.", how: practice ? "In practice you don’t have to wait. Skip ahead to the day after." : "Go to what you joined. If you went somewhere alone, mark it on that place’s page.", href: "/home", link: "See what’s coming up", done: been.length > 0 || alone },
    { id: "again", part: "Meet again", title: "Say who you’d meet again", why: "It’s private. People only find out if they chose you too.", how: "Open the plan you went to and tick anyone you liked. You can also skip.", href: last ? `/plans/${last.id}` : "/journey", link: last ? "Answer privately" : "See where you’ve been", done: answered },
    { id: "circle", part: "Meet again", title: "Join a small circle", why: "A circle keeps the same people together for next time.", how: "Once you and someone else both said yes, familr offers you a private circle.", href: "/circles", link: "See your circles", done: social.circles.some(({ status }) => status === "joined") },
    { id: "host", part: "Give something back", title: "Start a plan of your own", why: "Repeating something small is where a routine begins.", how: "Choose a public place and a time. You see a preview before anyone else sees it.", href: last ? `/create?repeat=${last.id}` : "/create", link: "Plan something", done: state.published.length > 0 },
  ];
  return all.filter(({ only }) => !only || (only === "practice") === practice).map(({ only: _only, ...step }) => step);
}

/** The first step that is neither done nor skipped */
export const nextStep = (state: State): Step | undefined => steps(state).find((step) => !step.done && !state.guide?.skipped.includes(step.id));

export type Shortcut = { command: { type: "demo-advance" } | { type: "demo-release-place"; stageId: string }; label: string; success: string };

/** In practice, waiting is the one thing nobody can do for real, so a button does it. */
export function shortcut(state: State, step: Step): Shortcut | null {
  if (!state.practice) return null;
  const waiting = Object.keys(state.stages).find((id) => state.stages[id] === "waitlisted");
  if (step.id === "join" && waiting) return { command: { type: "demo-release-place", stageId: waiting }, label: "Let a place open", success: `A place opened in ${findStage(state, waiting)?.stage.title.toLowerCase()}. Confirm it to take it.` };
  if (step.id === "went" && mine(state, "confirmed")) return { command: { type: "demo-advance" }, label: "Skip to the day after", success: "Time has moved on. How was it?" };
  return null;
}

export type Topic = { id: string; title: string; answer: string; href: string; link: string; words: RegExp };

/** Everything the assistant may say about how familr works. Change it whenever a rule changes. */
export const TOPICS: Topic[] = [
  { id: "join", title: "Joining a plan", answer: "Open a plan on Explore, choose the parts you want and confirm. You see the time and cost first, and each part is separate, so you can come for the game and skip breakfast.", href: "/explore", link: "Open Explore", words: /join|book|take part|sign up for|part of|confirm/i },
  { id: "waitlist", title: "When a plan is full", answer: "Join its waitlist. That doesn’t book anything. When a place opens it’s offered to whoever has waited longest, and you still have to confirm it. On the live version an offer lasts 12 hours, or until the plan starts.", href: "/explore", link: "Find a plan", words: /full|wait ?list|no places|queue|offered/i },
  { id: "cancel", title: "Cancelling your place", answer: "Open the plan and give up your place there. The plan’s page says how late you can cancel and whether a shared cost still counts.", href: "/home", link: "See your plans", words: /cancel|can.t (come|make|go)|give up|change my mind|drop out/i },
  { id: "cost", title: "What things cost", answer: "Every plan shows its cost before you confirm. Members can only share actual costs, and food is usually paid at the venue. familr doesn’t take payments.", href: "/explore", link: "Filter by budget", words: /cost|pay|price|money|free|expensive|budget|refund/i },
  { id: "alone", title: "Going on your own", answer: "Explore lists places to go alone beside plans with people. Add one to your week, then mark it when you’ve been. It counts as much as going with others.", href: "/explore", link: "See places to go alone", words: /alone|solo|by myself|on my own|without people|introvert/i },
  { id: "names", title: "Who can see you", answer: "People with a place in the same plan see your first name. If you host or post, all members can. Nobody sees your email, and your search choices stay on your device.", href: "/privacy", link: "Read about your data", words: /privacy|private|who (can )?see|my (name|email|data)|visible|profile/i },
  { id: "again", title: "Meeting someone again", answer: "After a plan, familr asks privately who you’d enjoy meeting again. If you both choose each other, you’re connected and can message. If only one of you does, nobody is told.", href: "/journey", link: "See where you’ve been", words: /meet .*again|connect|friend|see .* again|mutual|like(d)? someone/i },
  { id: "message", title: "Messaging people", answer: "You can write to people you’re connected with, your circles, your City Buddy and everyone in a plan you’ve joined. Nobody else can write to you. In practice, AI members can say hello first.", href: "/circles", link: "See conversations", words: /messag|chat|talk to|write to|contact|dm\b|text (him|her|them|someone)/i },
  { id: "circle", title: "Circles", answer: "A circle is a small private group. It starts with people you’re connected with, and each person decides whether to join. You can plan things only the circle sees and recommend places to it.", href: "/circles", link: "See your circles", words: /circle|group/i },
  { id: "buddy", title: "Asking for a City Buddy", answer: "A City Buddy is a volunteer who helps with one practical thing, for free. Say what you need and when. Someone offers, and it only starts once you accept.", href: "/buddy", link: "Ask for a buddy", words: /buddy|volunteer|help me|someone to help|practical|find my way/i },
  { id: "community", title: "Asking a question", answer: "Join a community and post there. You can post without your name, and other members won’t see who asked. The safety team still can.", href: "/community", link: "See communities", words: /communit|question|post|anonym|ask people|advice/i },
  { id: "host", title: "Starting your own plan", answer: "Use Create. Give it a title, a public place, a time and how many people can come. You see a preview before you publish, and you can cancel it until it starts.", href: "/create", link: "Create a plan", words: /host|create|start (a|my)|organi[sz]e|my own plan|publish/i },
  { id: "map", title: "Places on the map", answer: "The map lists food, sports, hobbies and outdoors around an area you choose. You can save a place, put it on your to-do list or mark that you’ve been. Only you see that, unless you recommend a place to a circle.", href: "/nearby", link: "Open the map", words: /map|near ?by|place|restaurant|café|cafe|save|to-?do|around me/i },
  { id: "credits", title: "Points and credits", answer: "Points show how far you’ve come, and they stay. Credits come from taking part and helping, and can be used for benefits from partners. They run out after 180 days and can’t be bought.", href: "/rewards", link: "See rewards", words: /credit|point|reward|xp|earn|benefit/i },
  { id: "safety", title: "If something feels wrong", answer: "You can report or block someone from a message, a plan or the Circles page. They aren’t told it was you. If you’re in danger, call 112 first.", href: "/circles", link: "Open Circles", words: /report|block|unsafe|safe|uncomfortable|harass|rude|creep|scam/i },
  { id: "change", title: "Changing what you’re shown", answer: "Go back to the first page and change your choices. Changing a filter on Explore only affects that search.", href: "/", link: "Change your choices", words: /preference|change what|filter|suggestion|interests?|wrong area|settings/i },
  { id: "practice", title: "Practising first", answer: "Practice lets you play a newcomer among AI members, from the first invitation to hosting your own plan. Nothing you do there is real or reaches anyone.", href: "/start", link: "Choose who to be", words: /practi[cs]e|try it|demo|ai member|simulat|fake|pretend/i },
];

export type Help = { answer: string; topics: Topic[] };

/** Works without AI: matches words to the topics above. */
export function lookUp(question: string): Help {
  const hits = TOPICS.map((topic) => ({ topic, score: question.match(new RegExp(topic.words.source, "gi"))?.length ?? 0 })).filter(({ score }) => score > 0).sort((a, b) => b.score - a.score);
  const [first, second] = hits;
  if (!first) return { answer: "I don’t have an answer for that. People in a community might, and you can ask without your name.", topics: TOPICS.filter(({ id }) => id === "community") };
  return { answer: first.topic.answer, topics: [first.topic, ...(second ? [second.topic] : [])] };
}
