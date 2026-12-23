import type { Invitation, PersonaId } from "@/lib/domain/practice-types";
import { NO_PREFERENCES, type Preferences } from "@/lib/domain/types";

export type Persona = {
  /** Fictional, like everyone they meet */
  name: string;
  title: string;
  about: string;
  preferences: Preferences;
};

/** The three kinds of newcomer in the case study brief */
export const PERSONAS: Record<PersonaId, Persona> = {
  student: {
    name: "Riya", title: "A student", about: "22, here for a master’s degree. Little to spend, and would like a small group.",
    preferences: { ...NO_PREFERENCES, interests: ["badminton", "food"], company: "small", budget: "200" },
  },
  worker: {
    name: "Karan", title: "Starting a new job", about: "29, living in HSR Layout. Free at weekends, and used to play every Saturday.",
    preferences: { ...NO_PREFERENCES, interests: ["badminton", "walks"], locality: "hsr", availability: "weekends" },
  },
  parent: {
    name: "Sana", title: "Moving with family", about: "36, living in Koramangala with a daughter of seven. Looks for things they can both enjoy.",
    preferences: { ...NO_PREFERENCES, interests: ["games", "walks"], locality: "koramangala", budget: "free" },
  },
};

/** “start” is there from the beginning, “answered” follows the first answer, “week-two” comes once they’ve been somewhere. */
export type Wave = "start" | "answered" | "week-two";
type Script = Pick<Invitation, "kind" | "personId" | "planId" | "note"> & { wave: Wave };

export const INVITATIONS: Record<PersonaId, Script[]> = {
  student: [
    { wave: "start", kind: "hello", personId: "arjun", planId: null, note: "Hi, I’m Arjun. I moved here two months ago and I’m still learning which bus goes where. Want to compare notes?" },
    { wave: "start", kind: "plan", personId: "nila", planId: "easy-badminton-1", note: "I host an easy hour of badminton, and there are rackets to borrow. Would you like to come?" },
    { wave: "answered", kind: "plan", personId: "tara", planId: "sunday-dosa-1", note: "I’m a student too. A few of us have a slow breakfast on Sunday. There’s room at the table." },
    { wave: "week-two", kind: "plan", personId: "nila", planId: "easy-badminton-2", note: "Same courts, same time this Saturday. Shall I look out for you?" },
  ],
  worker: [
    { wave: "start", kind: "hello", personId: "nila", planId: null, note: "Hi, I’m Nila. I’m getting back into badminton after years away. Are you playing again too?" },
    { wave: "start", kind: "plan", personId: "imran", planId: "lake-walk-1", note: "A few of us walk round the lake early on Sunday, before the traffic. Come along if you’re up." },
    { wave: "answered", kind: "plan", personId: "arjun", planId: "saturday-badminton-1", note: "This is the beginners’ game I go to. It’s full right now, but the waitlist does move." },
    { wave: "week-two", kind: "plan", personId: "imran", planId: "lake-walk-2", note: "We’re walking again this Sunday. Same gate, same bench." },
  ],
  parent: [
    { wave: "start", kind: "hello", personId: "farah", planId: null, note: "Hi, I’m Farah. I help at the family games on Sundays. Happy to tell you what it’s like with a seven-year-old." },
    { wave: "start", kind: "plan", personId: "kavya", planId: "family-games-1", note: "I bring my daughter to this one, and leaving early is completely normal. Would you two like to come?" },
    { wave: "answered", kind: "plan", personId: "tara", planId: "lake-walk-1", note: "It’s a flat, easy loop at talking pace, and it’s over before breakfast. Fancy it?" },
    { wave: "week-two", kind: "plan", personId: "kavya", planId: "family-games-2", note: "My daughter asked if yours is coming back this Sunday. We’ll save two chairs." },
  ],
};

/** How each AI member talks. Only the server and the ready-made replies use this. */
export const VOICES: Record<string, string> = {
  meera: "Hosts beginner badminton. Practical, warm, explains things in order.",
  arjun: "Moved here two months ago. Curious, a bit self-mocking, likes working out buses.",
  nila: "Hosts an easy badminton hour and is learning to play again. Calm and encouraging.",
  farah: "Plays most weekends and helps at family games. Direct and cheerful.",
  dev: "Came along with a colleague. Quiet, short answers, dry humour.",
  joseph: "Hosts slow Sunday breakfasts. Unhurried, talks about coffee.",
  kavya: "Brings her daughter along and teaches block printing. Organised and kind.",
  imran: "Hosts early walks. Gentle, notices birds and trees.",
  tara: "Started a master’s degree here. Lively, careful with money.",
};
