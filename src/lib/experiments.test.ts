import { describe, expect, it } from 'vitest';
import { experimentUrl, hasPage, listedExperiments, visibleExperiments, type ExperimentLike } from './experiments';

const experiment = (id: string, order: number, extra: Partial<ExperimentLike['data']> = {}): ExperimentLike => ({
  id,
  data: { order, listed: true, draft: false, ...extra },
});

const entries = [
  experiment('d3', 2, { href: 'https://flipio.github.io/react-d3-examples/' }),
  experiment('wip', 3, { draft: true }),
  experiment('33traps', 1),
  experiment('hidden', 4, { listed: false }),
];

describe('visibleExperiments', () => {
  it('sorts by order and leaves drafts out', () => {
    expect(visibleExperiments(entries, false).map((e) => e.id)).toEqual(['33traps', 'd3', 'hidden']);
  });

  it('keeps drafts when asked to', () => {
    expect(visibleExperiments(entries, true).map((e) => e.id)).toEqual(['33traps', 'd3', 'wip', 'hidden']);
  });
});

describe('listedExperiments', () => {
  it('leaves out unlisted experiments', () => {
    expect(listedExperiments(visibleExperiments(entries, false)).map((e) => e.id)).toEqual(['33traps', 'd3']);
  });
});

describe('links', () => {
  it('links inline experiments to their page and linked ones out', () => {
    expect(experimentUrl(entries[2]!)).toBe('/experiments/33traps/');
    expect(experimentUrl(entries[0]!)).toBe('https://flipio.github.io/react-d3-examples/');
  });

  it('builds a page only for inline experiments', () => {
    expect(hasPage(entries[2]!)).toBe(true);
    expect(hasPage(entries[0]!)).toBe(false);
  });

  it('links a legacy bundle to its path on this site, with no page of its own', () => {
    const bundle = experiment('employee-sorter', 5, { href: '/employee-sorter/' });
    expect(experimentUrl(bundle)).toBe('/employee-sorter/');
    expect(hasPage(bundle)).toBe(false);
  });
});
