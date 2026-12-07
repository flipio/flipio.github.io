import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import type { Element, Root } from 'hast';
import { describe, expect, it } from 'vitest';
import rehypeFj, { codeLabel, countLines, lineCountLabel } from './rehype-fj';

/** Renders Markdown through Astro's own pipeline: Prism first, then this plugin, as in the site build. */
async function render(markdown: string, syntaxHighlight: 'prism' | false = 'prism'): Promise<string> {
  const processor = await createMarkdownProcessor({ syntaxHighlight, rehypePlugins: [rehypeFj] });
  return (await processor.render(markdown)).code;
}

const fence = (lang: string, code: string): string => `\`\`\`${lang}\n${code}\n\`\`\``;

describe('codeLabel', () => {
  it('names the common languages', () => {
    expect(codeLabel('js')).toBe('Javascript');
    expect(codeLabel('javascript')).toBe('Javascript');
    expect(codeLabel('ts')).toBe('Typescript');
    expect(codeLabel('typescript')).toBe('Typescript');
    expect(codeLabel('json')).toBe('JSON');
    expect(codeLabel('bash')).toBe('Shell');
    expect(codeLabel('sh')).toBe('Shell');
    expect(codeLabel('shell')).toBe('Shell');
    expect(codeLabel('html')).toBe('HTML');
    expect(codeLabel('css')).toBe('CSS');
  });

  it('capitalises any other language id', () => {
    expect(codeLabel('python')).toBe('Python');
    expect(codeLabel('yaml')).toBe('Yaml');
  });

  it('says Code when there is no language', () => {
    expect(codeLabel(undefined)).toBe('Code');
    expect(codeLabel('')).toBe('Code');
  });
});

describe('line counts', () => {
  it('ignores one trailing newline', () => {
    expect(countLines('a\nb\n')).toBe(2);
    expect(countLines('a\nb')).toBe(2);
    expect(countLines('a\n\nb')).toBe(3);
  });

  it('uses the singular for one line', () => {
    expect(lineCountLabel('const a = 1;')).toBe('1 line');
    expect(lineCountLabel('a\nb\nc\n')).toBe('3 lines');
  });
});

describe('rehypeFj', () => {
  it('wraps a highlighted block in the design’s figure with a bar', async () => {
    const html = await render(fence('ts', 'class Dog {\n  breed: string;\n}'));
    expect(html).toContain(
      '<figure class="fj-code"><div class="fj-code__bar"><span>Typescript</span><span>3 lines</span></div><pre tabindex="0"><code>',
    );
    expect(html).toContain('<span class="token keyword">class</span>');
    // The trailing newline Markdown leaves in the block is dropped.
    expect(html).toContain('<span class="token punctuation">}</span></code></pre></figure>');
  });

  it('keeps Prism class names and writes no inline colours', async () => {
    const html = await render(fence('js', '// note\nconst a = "b" + 1;'));
    expect(html).toContain('class="token comment"');
    expect(html).toContain('class="token string"');
    expect(html).toContain('class="token number"');
    expect(html).not.toContain('style=');
  });

  it('labels each language and a block without one', async () => {
    const html = await render(
      [fence('javascript', 'a'), fence('json', '{}'), fence('sh', 'ls'), fence('python', 'x = 1'), fence('', 'plain')].join(
        '\n\n',
      ),
    );
    const labels = [...html.matchAll(/<div class="fj-code__bar"><span>([^<]*)<\/span><span>([^<]*)<\/span>/g)].map(
      (match) => `${match[1]} / ${match[2]}`,
    );
    expect(labels).toEqual(['Javascript / 1 line', 'JSON / 1 line', 'Shell / 1 line', 'Python / 1 line', 'Code / 1 line']);
  });

  it('also wraps blocks when highlighting is off', async () => {
    const html = await render(fence('css', 'a {\n  color: red;\n}'), false);
    expect(html).toContain('<div class="fj-code__bar"><span>CSS</span><span>3 lines</span></div>');
    expect(html).toContain('<pre tabindex="0"><code>a {');
  });

  it('marks inline code and links, but not code inside a block', async () => {
    const html = await render('Use `@log` and read [the handbook](https://example.com).\n\n' + fence('js', 'a()'));
    expect(html).toContain('<code class="fj-inline-code">@log</code>');
    expect(html).toContain('<a href="https://example.com" class="fj-link">the handbook</a>');
    expect(html.match(/fj-inline-code/g)).toHaveLength(1);
  });

  it('keeps a link’s existing classes and does not add one twice', () => {
    const link: Element = {
      type: 'element',
      tagName: 'a',
      properties: { href: '/x', className: ['quiet', 'fj-link'] },
      children: [{ type: 'text', value: 'x' }],
    };
    const other: Element = { ...link, properties: { href: '/y', className: ['quiet'] } };
    const tree: Root = { type: 'root', children: [link, other] };
    rehypeFj()(tree);
    expect(link.properties.className).toEqual(['quiet', 'fj-link']);
    expect(other.properties.className).toEqual(['quiet', 'fj-link']);
  });
});
