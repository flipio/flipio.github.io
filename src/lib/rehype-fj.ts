import type { Element, ElementContent, Root } from 'hast';
import { SKIP, visit } from 'unist-util-visit';

/**
 * Rehype plugin that gives Markdown output the design system's markup:
 *
 * - each fenced code block becomes `figure.fj-code` with a bar (language, line count)
 *   around the highlighted `pre > code`,
 * - inline `code` gets `fj-inline-code`,
 * - links get `fj-link`.
 *
 * It runs after Astro's built-in Prism highlighter, so the `code` it wraps already
 * holds Prism's `.token.*` spans.
 */

const LANGUAGE_LABELS: Record<string, string> = {
  js: 'Javascript',
  javascript: 'Javascript',
  ts: 'Typescript',
  typescript: 'Typescript',
  json: 'JSON',
  bash: 'Shell',
  sh: 'Shell',
  shell: 'Shell',
  html: 'HTML',
  css: 'CSS',
};

/** The language shown in a code block's bar. */
export function codeLabel(lang?: string | null): string {
  const id = lang?.trim();
  if (!id) return 'Code';
  return LANGUAGE_LABELS[id.toLowerCase()] ?? id.charAt(0).toUpperCase() + id.slice(1);
}

/** Number of lines of a code block's text, ignoring one trailing newline. */
export function countLines(code: string): number {
  return code.replace(/\n$/, '').split('\n').length;
}

export function lineCountLabel(code: string): string {
  const lines = countLines(code);
  return lines === 1 ? '1 line' : `${lines} lines`;
}

function classList(node: Element): string[] {
  // Typed as an array, but hand-built trees can hold a plain string.
  const value: unknown = node.properties.className;
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === 'string') return value.split(/\s+/).filter(Boolean);
  return [];
}

function addClass(node: Element, name: string): void {
  const classes = classList(node);
  if (!classes.includes(name)) node.properties.className = [...classes, name];
}

function textOf(node: ElementContent): string {
  if (node.type === 'text') return node.value;
  if (node.type === 'element') return node.children.map(textOf).join('');
  return '';
}

function languageOf(pre: Element, code: Element): string | undefined {
  // Astro's Prism output carries the language on `pre[data-language]`. Without
  // highlighting, it is only on the `code` element's `language-*` class.
  const fromData = pre.properties.dataLanguage;
  const fromClass = classList(code)
    .find((name) => name.startsWith('language-'))
    ?.slice('language-'.length);
  const lang = typeof fromData === 'string' ? fromData : fromClass;
  // Astro's highlighter names a block without a language `plaintext`.
  return lang === 'plaintext' ? undefined : lang;
}

function span(text: string): Element {
  return { type: 'element', tagName: 'span', properties: {}, children: [{ type: 'text', value: text }] };
}

/** Drops the newline Markdown leaves at the end of a code block's text. */
function withoutTrailingNewline(children: ElementContent[]): ElementContent[] {
  const last = children.at(-1);
  if (last?.type !== 'text' || !last.value.endsWith('\n')) return children;
  const value = last.value.slice(0, -1);
  return value ? [...children.slice(0, -1), { ...last, value }] : children.slice(0, -1);
}

function codeFigure(pre: Element, code: Element): Element {
  const label = codeLabel(languageOf(pre, code));
  const lines = lineCountLabel(textOf(code));
  const cleanPre: Element = {
    type: 'element',
    tagName: 'pre',
    // The block scrolls sideways, so it has to be reachable with the keyboard.
    properties: { tabIndex: 0 },
    children: [{ ...code, properties: {}, children: withoutTrailingNewline(code.children) }],
  };
  return {
    type: 'element',
    tagName: 'figure',
    properties: { className: ['fj-code'] },
    children: [
      {
        type: 'element',
        tagName: 'div',
        properties: { className: ['fj-code__bar'] },
        children: [span(label), span(lines)],
      },
      cleanPre,
    ],
  };
}

export default function rehypeFj() {
  return (tree: Root): void => {
    visit(tree, 'element', (node, index, parent) => {
      if (node.tagName === 'pre') {
        const code = node.children.find(
          (child): child is Element => child.type === 'element' && child.tagName === 'code',
        );
        if (code && parent && typeof index === 'number') {
          parent.children[index] = codeFigure(node, code);
        }
        // Never treat the block's own `code` as inline code.
        return SKIP;
      }
      if (node.tagName === 'code') addClass(node, 'fj-inline-code');
      if (node.tagName === 'a') addClass(node, 'fj-link');
      return undefined;
    });
  };
}
