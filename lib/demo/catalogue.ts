import { addDays } from "@/lib/domain/time";
import type { Content, Outing, Plan, State } from "@/lib/domain/types";
import { PEOPLE } from "./people";
import { initialSocial } from "./social";

export const DEMO_START = "2027-01-07";
export const DEMO_END = "2027-02-01";
const WEEKS = 4;

const COURT_CANCELLATION =
  "Free to cancel until 8 pm the evening before. After that your court share still counts.";
const OPEN_CANCELLATION = "Cancel any time before it starts so someone else can have the place.";

/** One week of plans. The first week’s Saturday game is full on purpose. */
function week(index: number): Plan[] {
  const on = (iso: string) => addDays(iso, index * 7);
  const id = (base: string) => `${base}-${index + 1}`;
  return [
    {
      id: id("saturday-badminton"),
      title: "Saturday badminton for beginners",
      summary: "Easy doubles with people who are also getting back into it. Partners rotate every game.",
      interest: "badminton",
      locality: "hsr",
      format: "community",
      hostId: "meera",
      goodFor: "Beginners and anyone coming alone",
      bring: "Non-marking shoes. Spare rackets are there.",
      cancellation: COURT_CANCELLATION,
      attendeeIds: ["arjun", "nila", "farah", "dev"],
      stages: [
        {
          id: id("saturday-badminton-game"),
          title: "Badminton",
          date: on("2027-01-09"),
          start: "08:00",
          end: "09:00",
          venue: "Demo sports hall, HSR Layout",
          cost: { kind: "share", amount: 200 },
          capacity: 6,
          taken: index === 0 ? 6 : 4,
        },
        {
          id: id("saturday-badminton-breakfast"),
          title: "Breakfast",
          date: on("2027-01-09"),
          start: "09:15",
          end: "10:15",
          venue: "Demo café, a short walk away",
          cost: { kind: "venue", amount: 150 },
          capacity: 8,
          taken: 4,
        },
      ],
    },
    {
      id: id("sunday-dosa"),
      title: "A slow Sunday dosa",
      summary: "One table, good filter coffee and no agenda. Leave when you like.",
      interest: "food",
      locality: "jayanagar",
      format: "open-plan",
      hostId: "joseph",
      goodFor: "People who prefer a small table",
      bring: "Just an appetite.",
      cancellation: OPEN_CANCELLATION,
      attendeeIds: ["joseph", "tara"],
      stages: [
        {
          id: id("sunday-dosa-table"),
          title: "Breakfast",
          date: on("2027-01-10"),
          start: "09:00",
          end: "10:30",
          venue: "Demo breakfast room, Jayanagar",
          cost: { kind: "venue", amount: 180 },
          capacity: 5,
          taken: 2,
        },
      ],
    },
    {
      id: id("lake-walk"),
      title: "Lake loop before the traffic",
      summary: "A flat 3 km loop at talking pace. Some people chat, some just walk.",
      interest: "walks",
      locality: "hsr",
      format: "community",
      hostId: "imran",
      goodFor: "Quiet company, all fitness levels",
      bring: "Water and shoes that can get dusty.",
      cancellation: OPEN_CANCELLATION,
      attendeeIds: ["imran", "nila", "tara"],
      stages: [
        {
          id: id("lake-walk-loop"),
          title: "Walk",
          date: on("2027-01-10"),
          start: "06:30",
          end: "07:30",
          venue: "Demo lake gate, HSR Layout",
          cost: { kind: "free" },
          capacity: 10,
          taken: 5,
        },
      ],
    },
    {
      id: id("family-games"),
      title: "Board games with the kids",
      summary: "Short games on low tables. Parents play too, and leaving early is normal.",
      interest: "games",
      locality: "koramangala",
      format: "community",
      hostId: "kavya",
      goodFor: "Families with children over five",
      bring: "A favourite game, if you have one unpacked.",
      cancellation: OPEN_CANCELLATION,
      attendeeIds: ["kavya", "farah"],
      stages: [
        {
          id: id("family-games-table"),
          title: "Games",
          date: on("2027-01-10"),
          start: "16:00",
          end: "18:00",
          venue: "Demo community room, Koramangala",
          cost: { kind: "free" },
          capacity: 12,
          taken: 7,
        },
      ],
    },
    {
      id: id("block-printing"),
      title: "Block printing for a first try",
      summary: "Print your own tea towel with carved wooden blocks. Kavya has taught this for six years.",
      interest: "games",
      locality: "indiranagar",
      format: "paid",
      hostId: "kavya",
      goodFor: "Anyone who likes making things quietly",
      bring: "Clothes you don’t mind marking.",
      cancellation: OPEN_CANCELLATION,
      attendeeIds: ["tara"],
      freePlaces: 1,
      stages: [
        {
          id: id("block-printing-table"),
          title: "Workshop",
          date: on("2027-01-10"),
          start: "15:00",
          end: "17:00",
          venue: "Demo studio, Indiranagar",
          cost: { kind: "price", amount: 900 },
          capacity: 8,
          taken: 5,
        },
      ],
    },
    {
      id: id("weeknight-doubles"),
      title: "Weeknight doubles",
      summary: "Faster games for people who already play. One place left most weeks.",
      interest: "badminton",
      locality: "indiranagar",
      format: "community",
      hostId: "farah",
      goodFor: "Intermediate players",
      bring: "Your own racket and non-marking shoes.",
      cancellation: COURT_CANCELLATION,
      attendeeIds: ["farah", "dev", "arjun"],
      stages: [
        {
          id: id("weeknight-doubles-game"),
          title: "Badminton",
          date: on("2027-01-12"),
          start: "19:00",
          end: "20:00",
          venue: "Demo courts, Indiranagar",
          cost: { kind: "share", amount: 250 },
          capacity: 4,
          taken: 3,
        },
      ],
    },
  ];
}

export const PLANS: Plan[] = Array.from({ length: WEEKS }, (_, index) => week(index)).flat();

export const OUTINGS: Outing[] = [
  {
    id: "lake-lap",
    title: "One lap of the lake",
    summary: "A flat path with benches every few minutes. Easy to repeat on a weekday.",
    interest: "walks",
    locality: "hsr",
    bestFrom: "06:30",
    bestTo: "08:30",
    minutes: 45,
    cost: { kind: "free" },
    goodFor: "Clearing your head before work",
    tip: "Go at the same time twice and you will start to recognise people.",
  },
  {
    id: "standing-coffee",
    scene: "coffee",
    title: "Filter coffee at the counter",
    summary: "You stand, you sip, you leave. Nobody minds that you came alone.",
    interest: "food",
    locality: "jayanagar",
    bestFrom: "07:00",
    bestTo: "10:00",
    minutes: 20,
    cost: { kind: "venue", amount: 40 },
    goodFor: "A first regular place",
    tip: "Order the same thing on your second visit.",
  },
  {
    id: "home-thali",
    scene: "thali",
    title: "A thali close to home cooking",
    summary: "Refills are normal and single tables turn quickly.",
    interest: "food",
    locality: "koramangala",
    bestFrom: "12:30",
    bestTo: "14:30",
    minutes: 40,
    cost: { kind: "venue", amount: 180 },
    goodFor: "A proper meal on a slow Sunday",
    tip: "Ask for less rice at the start. You can always get more.",
  },
  {
    id: "wall-practice",
    scene: "wall",
    title: "Half an hour of wall practice",
    summary: "A racket, a wall and no partner needed.",
    interest: "badminton",
    locality: "indiranagar",
    bestFrom: "17:00",
    bestTo: "19:00",
    minutes: 30,
    cost: { kind: "venue", amount: 60 },
    goodFor: "Warming up before you join a game",
    tip: "The first slot after 5 pm is usually the calmest.",
  },
  {
    id: "tree-walk",
    title: "The shaded avenue walk",
    summary: "Two quiet streets under old rain trees, with a bakery at the far end.",
    interest: "walks",
    locality: "whitefield",
    bestFrom: "16:30",
    bestTo: "18:00",
    minutes: 35,
    cost: { kind: "free" },
    goodFor: "Getting to know your own neighbourhood",
    tip: "Take the second street back so it feels like a loop.",
  },
  {
    id: "puzzle-table",
    scene: "puzzle",
    title: "The shared puzzle table",
    summary: "Add ten pieces and go. The puzzle stays out all week.",
    interest: "games",
    locality: "indiranagar",
    bestFrom: "15:00",
    bestTo: "18:00",
    minutes: 30,
    cost: { kind: "venue", amount: 90 },
    goodFor: "Being around people without having to talk",
    tip: "Come back midweek to see how far it has got.",
  },
];

/** Interest already registered by other fictional members. */
const OTHERS_DEMAND: Content["requests"] = [
  { interest: "badminton", locality: "hsr", slot: "saturday-morning", count: 5 },
  { interest: "food", locality: "indiranagar", slot: "sunday-morning", count: 4 },
  { interest: "games", locality: "whitefield", slot: "weekday-evening", count: 2 },
];

export const DEMO_CONTENT: Content = { plans: PLANS, outings: OUTINGS, people: PEOPLE, requests: OTHERS_DEMAND, daysAhead: 7 };

export function initialState(): State {
  return {
    ...DEMO_CONTENT,
    version: 1,
    today: DEMO_START,
    time: "00:00",
    member: null,
    preferences: { interest: null, locality: null, company: "any", budget: "any" },
    saved: [],
    stages: {},
    released: {},
    demand: [],
    published: [],
    reconnections: {},
    social: initialSocial(),
    offerEnds: {},
    visits: {},
  };
}
