import { getCollection, type CollectionEntry } from 'astro:content';

export type Experiment = CollectionEntry<'experiments'>;

/** The parts of an experiment these helpers read, so they can be tested without Astro. */
export interface ExperimentLike {
  id: string;
  data: { order: number; href?: string | undefined; listed: boolean; draft: boolean };
}

/** Experiments in this build, by `order`. Drafts are kept only when `includeDrafts` is set. */
export function visibleExperiments<T extends ExperimentLike>(entries: readonly T[], includeDrafts: boolean): T[] {
  return entries
    .filter((entry) => includeDrafts || !entry.data.draft)
    .sort((a, b) => a.data.order - b.data.order || a.id.localeCompare(b.id));
}

/** Experiments shown in lists. Unlisted ones still get their page. */
export function listedExperiments<T extends ExperimentLike>(entries: readonly T[]): T[] {
  return entries.filter((entry) => entry.data.listed);
}

/** Inline experiments get a page here. Linked ones (`href`) live elsewhere. */
export const hasPage = (entry: ExperimentLike): boolean => !entry.data.href;

export const experimentUrl = (entry: ExperimentLike): string => entry.data.href ?? `/experiments/${entry.id}/`;

/** All experiments for the current build, by `order`. Drafts show in dev only. */
export async function getExperiments(): Promise<Experiment[]> {
  return visibleExperiments(await getCollection('experiments'), import.meta.env.DEV);
}
