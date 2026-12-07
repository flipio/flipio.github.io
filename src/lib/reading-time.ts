const WORDS_PER_MINUTE = 200;

/** Reading time in whole minutes, at least 1. Counts whitespace-separated words, code included. */
export function readingMinutes(text: string): number {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
}
