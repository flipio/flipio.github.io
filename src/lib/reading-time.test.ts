import { describe, expect, it } from 'vitest';
import { readingMinutes } from './reading-time';

const words = (count: number): string => Array.from({ length: count }, (_, i) => `word${i}`).join(' ');

describe('readingMinutes', () => {
  it('is at least one minute', () => {
    expect(readingMinutes('')).toBe(1);
    expect(readingMinutes('   \n ')).toBe(1);
    expect(readingMinutes('hello')).toBe(1);
  });

  it('rounds up at 200 words a minute', () => {
    expect(readingMinutes(words(200))).toBe(1);
    expect(readingMinutes(words(201))).toBe(2);
    expect(readingMinutes(words(1400))).toBe(7);
  });

  it('splits on any whitespace and ignores runs of it', () => {
    expect(readingMinutes(`${words(150)}\n\n\t${words(51)}`)).toBe(2);
  });

  it('counts code as words', () => {
    const body = `${words(195)}\n\n\`\`\`js\nconst a = [1, 2];\n\`\`\``;
    // 195 words, then ```js, const, a, =, [1,, 2];, ``` is 202.
    expect(readingMinutes(body)).toBe(2);
  });
});
