import type { DeskItem, OpenRequest, Post, Social } from "@/lib/domain/social-types";

/** Everyone and everything here is fictional. */
const POSTS: Post[] = [
  {
    id: "p-1", communityId: "new", kind: "question", authorId: "arjun", author: "Arjun", anonymous: false, mine: false, at: "2027-01-06",
    body: "Is it worth getting a metro card in my first week, or do people mostly use the app?",
    replies: [{ id: "r-1", authorId: "imran", author: "Imran", body: "The card. It works when your phone has no signal, and you can top it up at any station.", at: "2027-01-06", helpful: true }],
  },
  {
    id: "p-2", communityId: "new", kind: "question", authorId: "", author: "A member", anonymous: true, mine: false, at: "2027-01-05",
    body: "I’ve turned down two invitations because I was nervous about going alone. How did other people get past the first one?",
    replies: [{ id: "r-2", authorId: "nila", author: "Nila", body: "I joined for breakfast only. It was easier than a whole morning, and leaving early was fine.", at: "2027-01-05", helpful: false }],
  },
  {
    id: "p-3", communityId: "badminton", kind: "request", authorId: "farah", author: "Farah", anonymous: false, mine: false, at: "2027-01-06",
    body: "Does anyone know a court in HSR that takes bookings for a single hour on weekdays?", replies: [],
  },
  {
    id: "p-4", communityId: "food", kind: "recommendation", authorId: "joseph", author: "Joseph", anonymous: false, mine: false, at: "2027-01-04",
    body: "If you miss a proper fish curry, ask for the lunch special on Fridays at the demo canteen in Indiranagar.", replies: [],
  },
  {
    id: "p-5", communityId: "walks", kind: "appreciation", authorId: "tara", author: "Tara", anonymous: false, mine: false, at: "2027-01-03",
    body: "Thank you to Imran for slowing down for the last kilometre on Sunday. I’ll be back.", replies: [],
  },
];

const DESK: DeskItem[] = [
  { item: "report", id: "d-1", title: "Reported post, selling", text: "I can get anyone a flat with no deposit. Send me the first month today.", about: "Demo account", details: "Asked me for money in the first message.", history: 1, at: "2027-01-06" },
  { item: "creator", id: "d-2", title: "Creator application", text: "I’ve taught block printing for six years, for up to eight people at a time.", about: "Demo creator", details: "Block printing", history: 0, at: "2027-01-05" },
];

/** What an approved buddy in the demo can offer to take */
export const DEMO_REQUESTS: OpenRequest[] = [
  { id: "q-dev", topic: "transport", locality: "hsr", slot: "weekday-evening", details: "I start work on Monday and don’t know which bus to take.", at: "2027-01-06" },
  { id: "q-kavya", topic: "family", locality: "whitefield", slot: "saturday-morning", details: "Looking for a playground where parents talk to each other.", at: "2027-01-05" },
];
/** Who is behind each request, and who offers to help the visitor. Never shown before both agree. */
export const REQUEST_PEOPLE: Record<string, { id: string; name: string }> = {
  "q-dev": { id: "dev", name: "Dev" },
  "q-kavya": { id: "kavya", name: "Kavya" },
};
export const DEMO_BUDDY = { id: "imran", name: "Imran", about: "Here for eleven years. I walk everywhere and know the buses." };

export const initialSocial = (): Social => ({
  communities: [
    { id: "new", name: "New to Bengaluru", about: "Practical questions from people who moved recently, and answers from people who did it before.", interest: null, locality: null, members: 48, joined: false, thanks: 12 },
    { id: "badminton", name: "Badminton, any level", about: "Courts, partners and games across the city.", interest: "badminton", locality: null, members: 31, joined: false, thanks: 7 },
    { id: "food", name: "Food from home", about: "Where to find the food you grew up with, and local things worth trying.", interest: "food", locality: null, members: 26, joined: false, thanks: 9 },
    { id: "walks", name: "Walks and parks", about: "Green routes, early starts and quiet corners.", interest: "walks", locality: null, members: 19, joined: false, thanks: 4 },
    { id: "games", name: "Board games", about: "Regular tables, new games and people to play with.", interest: "games", locality: null, members: 14, joined: false, thanks: null },
  ],
  posts: POSTS,
  proposals: [],
  circles: [],
  circlesDeclined: [],
  messages: {},
  unread: {},
  blocked: [],
  buddy: null,
  requests: [],
  openRequests: [],
  awards: [],
  benefits: [
    { id: "b-1", partner: "Demo coffee bar", title: "A filter coffee", detail: "One cup, any weekday before noon.", credits: 20, left: 12 },
    { id: "b-2", partner: "Demo sports hall", title: "Racket hire for a game", detail: "Two rackets for one booking.", credits: 30, left: 8 },
    { id: "b-3", partner: "Demo bookshop", title: "A board game for the evening", detail: "Borrow one from the shelf, bring it back the next day.", credits: 40, left: 5 },
  ],
  redemptions: [],
  pool: 60,
  poolOpen: true,
  intentions: [],
  settings: { about: "", suggestions: true, motivation: "experiences", challenge: null, challengeOn: null },
  creator: null,
  paidOpen: true,
  notes: [],
  thanked: [],
  feedbackGiven: [],
  absences: [],
  markedAbsent: [],
  freeStages: [],
  standings: [],
  staff: false,
  desk: DESK,
});
