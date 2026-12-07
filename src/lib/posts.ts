import { getCollection, type CollectionEntry } from 'astro:content';

export type Post = CollectionEntry<'blog'>;

/** The parts of a post these helpers read, so they can be tested without Astro. */
export interface PostLike {
  id: string;
  data: { date: Date; draft: boolean; tags: string[] };
}

export interface YearGroup<T> {
  year: number;
  posts: T[];
}

/** Published posts, newest first. Drafts are kept only when `includeDrafts` is set. */
export function publishedPosts<T extends PostLike>(posts: readonly T[], includeDrafts: boolean): T[] {
  return posts
    .filter((post) => includeDrafts || !post.data.draft)
    .sort((a, b) => b.data.date.getTime() - a.data.date.getTime() || a.id.localeCompare(b.id));
}

/** All blog posts for the current build, newest first. Drafts show in dev only. */
export async function getPosts(): Promise<Post[]> {
  return publishedPosts(await getCollection('blog'), import.meta.env.DEV);
}

/** Groups posts by their UTC year, keeping the order they come in. */
export function groupByYear<T extends PostLike>(posts: readonly T[]): YearGroup<T>[] {
  const groups: YearGroup<T>[] = [];
  for (const post of posts) {
    const year = post.data.date.getUTCFullYear();
    const group = groups.find((candidate) => candidate.year === year);
    if (group) group.posts.push(post);
    else groups.push({ year, posts: [post] });
  }
  return groups;
}

/** The next older post, for the pager. `posts` is newest first. */
export function nextPost<T extends PostLike>(posts: readonly T[], current: T): T | undefined {
  const index = posts.findIndex((post) => post.id === current.id);
  return index === -1 ? undefined : posts[index + 1];
}

/** Every tag in use, sorted. */
export function allTags(posts: readonly PostLike[]): string[] {
  return [...new Set(posts.flatMap((post) => post.data.tags))].sort((a, b) => a.localeCompare(b));
}

export function postsWithTag<T extends PostLike>(posts: readonly T[], tag: string): T[] {
  return posts.filter((post) => post.data.tags.includes(tag));
}

export const postUrl = (post: Pick<PostLike, 'id'>): string => `/blog/${post.id}/`;

export const tagUrl = (tag: string): string => `/blog/tags/${encodeURIComponent(tag)}/`;

/** "1 post", "3 posts". */
export const postCount = (count: number): string => (count === 1 ? '1 post' : `${count} posts`);
