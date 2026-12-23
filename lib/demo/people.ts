import type { Person } from "@/lib/domain/types";

/** Everyone here is fictional. */
export const PEOPLE: Record<string, Person> = {
  meera: { id: "meera", name: "Meera", note: "Hosts beginner games" },
  arjun: { id: "arjun", name: "Arjun", note: "Moved here two months ago" },
  nila: { id: "nila", name: "Nila", note: "Learning to play again" },
  farah: { id: "farah", name: "Farah", note: "Plays most weekends" },
  dev: { id: "dev", name: "Dev", note: "Came with a colleague" },
  joseph: { id: "joseph", name: "Joseph", note: "Hosts slow Sunday breakfasts" },
  kavya: { id: "kavya", name: "Kavya", note: "Brings her daughter along" },
  imran: { id: "imran", name: "Imran", note: "Hosts early walks" },
  tara: { id: "tara", name: "Tara", note: "Started a master’s degree here" },
};

/**
 * Who would pick the demo member after a shared plan. Kept away from every screen:
 * only `mutualChoices` reads it, and it returns matches alone.
 */
const PRIVATE_CHOICES = new Set(["arjun", "nila", "joseph", "tara", "imran"]);

export function mutualChoices(personIds: string[]): string[] {
  return personIds.filter((id) => PRIVATE_CHOICES.has(id));
}
