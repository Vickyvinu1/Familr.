import type { Budget } from "./types";

const UNIT = String.raw`(?!\s*(?:%|minutes?|mins?|hours?|hrs?|km|kms|kilomet|met(?:er|re)|people|persons?|friends|years?|days?|weeks?|am\b|pm\b|o.clock|[:.]\d))`;
const MONEY = String.raw`(?:₹|rs\.?|inr|rupees)?\s*(\d[\d,]*)(?![\d,])`;
const UNDER = new RegExp(String.raw`\b(?:under|below|less than|within|up ?to|max(?:imum)?(?: of)?|at most|(?:not|no) more than|budget (?:of|is))\s*${MONEY}${UNIT}`, "gi");
const AFTER = /(?:₹|rs\.?|inr)\s*(\d[\d,]*)\s*(?:or (?:less|under|below)|max(?:imum)?|at most)|(\d[\d,]*)\s*(?:rupees|rs|bucks)\s*(?:or (?:less|under|below)|max(?:imum)?|at most)/gi;
const NOTHING = /\b(?:for free|free of (?:charge|cost)|costs? nothing|no money|without (?:spending|paying)|free (?:things?|places?|plans?|activit\w+|stuff))\b/gi;

/** The most someone said they’d spend, in rupees. The last thing they said wins. Null when they gave no limit. */
export function spendLimit(text: string): number | null {
  const found = [
    ...[...text.matchAll(UNDER)].map((match) => ({ at: match.index, amount: match[1]! })),
    ...[...text.matchAll(AFTER)].map((match) => ({ at: match.index, amount: (match[1] ?? match[2])! })),
    ...[...text.matchAll(NOTHING)].map((match) => ({ at: match.index, amount: "0" })),
  ].sort((a, b) => a.at - b.at).at(-1);
  return found ? Number(found.amount.replaceAll(",", "")) : null;
}

/** The nearest budget choice that never allows more than someone said */
export const budgetFor = (limit: number): Budget => (limit >= 500 ? "500" : limit >= 200 ? "200" : "free");
