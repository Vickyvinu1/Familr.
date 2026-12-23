/** Words the assistant suggested, on their way to the page where someone can change them. Kept in memory only, never in a link. */
const drafts = new Map<string, string>();
export const keepDraft = (key: string, text: string) => void drafts.set(key, text);
export const readDraft = (key: string) => drafts.get(key) ?? "";
export const dropDraft = (key: string) => void drafts.delete(key);
