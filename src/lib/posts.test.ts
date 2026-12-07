import { describe, expect, it } from 'vitest';
import {
  allTags,
  groupByYear,
  nextPost,
  postCount,
  postsWithTag,
  postUrl,
  publishedPosts,
  tagUrl,
  type PostLike,
} from './posts';

const post = (id: string, date: string, extra: Partial<PostLike['data']> = {}): PostLike => ({
  id,
  data: { date: new Date(date), draft: false, tags: [], ...extra },
});

const posts = [
  post('comparing', '2014-01-30', { tags: ['javascript'] }),
  post('decorators', '2016-05-23', { tags: ['javascript', 'typescript'] }),
  post('draft', '2017-01-01', { draft: true, tags: ['wip'] }),
  post('logging', '2015-01-28', { tags: ['nodejs', 'javascript'] }),
  post('sorting', '2015-11-18', { tags: ['javascript'] }),
];

describe('publishedPosts', () => {
  it('sorts newest first and leaves drafts out', () => {
    expect(publishedPosts(posts, false).map((p) => p.id)).toEqual(['decorators', 'sorting', 'logging', 'comparing']);
  });

  it('keeps drafts when asked to', () => {
    expect(publishedPosts(posts, true).map((p) => p.id)).toEqual([
      'draft',
      'decorators',
      'sorting',
      'logging',
      'comparing',
    ]);
  });

  it('orders posts from the same day by id, and does not mutate its input', () => {
    const input = [post('b', '2016-05-23'), post('a', '2016-05-23')];
    expect(publishedPosts(input, false).map((p) => p.id)).toEqual(['a', 'b']);
    expect(input.map((p) => p.id)).toEqual(['b', 'a']);
  });
});

describe('groupByYear', () => {
  it('groups by year in the order given', () => {
    const groups = groupByYear(publishedPosts(posts, false));
    expect(groups.map((g) => [g.year, g.posts.map((p) => p.id)])).toEqual([
      [2016, ['decorators']],
      [2015, ['sorting', 'logging']],
      [2014, ['comparing']],
    ]);
  });

  it('returns nothing for no posts', () => {
    expect(groupByYear([])).toEqual([]);
  });
});

describe('nextPost', () => {
  const sorted = publishedPosts(posts, false);

  it('is the next older post', () => {
    expect(nextPost(sorted, sorted[0]!)?.id).toBe('sorting');
    expect(nextPost(sorted, sorted[2]!)?.id).toBe('comparing');
  });

  it('is undefined for the oldest post and for posts not in the list', () => {
    expect(nextPost(sorted, sorted[3]!)).toBeUndefined();
    expect(nextPost(sorted, post('elsewhere', '2020-01-01'))).toBeUndefined();
  });
});

describe('tags', () => {
  const sorted = publishedPosts(posts, false);

  it('lists every tag once, sorted', () => {
    expect(allTags(sorted)).toEqual(['javascript', 'nodejs', 'typescript']);
  });

  it('filters posts by tag, keeping their order', () => {
    expect(postsWithTag(sorted, 'javascript').map((p) => p.id)).toEqual(['decorators', 'sorting', 'logging', 'comparing']);
    expect(postsWithTag(sorted, 'typescript').map((p) => p.id)).toEqual(['decorators']);
  });
});

describe('urls and labels', () => {
  it('builds post and tag URLs with a trailing slash', () => {
    expect(postUrl({ id: 'comparing-arrays-in-js' })).toBe('/blog/comparing-arrays-in-js/');
    expect(tagUrl('javascript')).toBe('/blog/tags/javascript/');
    expect(tagUrl('c++')).toBe('/blog/tags/c%2B%2B/');
  });

  it('counts posts in the singular and plural', () => {
    expect(postCount(1)).toBe('1 post');
    expect(postCount(3)).toBe('3 posts');
  });
});
