import type { TagCategoryLink } from "@/types";

/** Cross-filtering rules for the Reports page's category and tag pickers.
 *
 * Neither side owns the other: a transaction carries a category (or several,
 * when it is split) *and* any number of tags, so "the tags of a category" is
 * only ever "the tags its transactions happen to carry". One tag therefore
 * spans many categories and one category many tags — the pairs come from the
 * backend as a list of links (see fetchTagCategoryLinks).
 *
 * Both pickers are filtered by the *other* selection, never by themselves:
 *
 *   | category | tag  | category options         | tag options            |
 *   |----------|------|--------------------------|------------------------|
 *   | —        | —    | all                      | all tags in the period |
 *   | C        | —    | all                      | tags used on C         |
 *   | —        | T    | categories T was used in | all                    |
 *   | C        | T    | categories T was used in | tags used on C         |
 *
 * That cannot deadlock, because the relation is symmetric: C appears under T
 * exactly when T appears under C, so picking a listed option can never
 * invalidate the other picker. To reach a pair that shares neither side with
 * the current one, the always-present "all tags" option widens the category
 * list again — hence it must never be filtered out.
 *
 * The one thing that *can* invalidate a pair is the period changing
 * underneath it (or another tab editing a transaction's tags), since the
 * links only describe the selected range. reconcileTagSelection below is
 * what settles that case.
 */

export interface TagOption {
  id: number;
  name: string;
}

/** The tags offered for a category, in the order the backend sorted them
 * (by name, matching GET /tags, so the list doesn't reshuffle as it narrows).
 * A null category means nothing restricts the tags yet, so all of them. */
export function tagsForCategory(links: TagCategoryLink[], categoryId: number | null): TagOption[] {
  return links
    .filter((link) => categoryId === null || link.category_ids.includes(categoryId))
    .map((link) => ({ id: link.tag_id, name: link.tag_name }));
}

/** The categories a tag may be combined with, or `null` for "no restriction"
 * — which is what no tag selected means, and is deliberately different from
 * an empty set (a tag with no categories at all, where nothing should be
 * offered). */
export function categoryIdsForTag(links: TagCategoryLink[], tagId: number | null): Set<number> | null {
  if (tagId === null) return null;
  const link = links.find((candidate) => candidate.tag_id === tagId);
  return new Set(link?.category_ids ?? []);
}

/** The tag to actually filter by, given the category the page is showing.
 *
 * Returns the tag unchanged while the pair is still real, and `null` when it
 * is not. Dropping the *tag* rather than moving the category is deliberate:
 * the category drives the chart, the ranking highlight and the page's whole
 * story, so a period change that strands a tag should widen the report, not
 * silently jump the user to another category. The alternative — keeping a
 * tag that matches nothing — would leave an empty chart next to a filter the
 * dropdown no longer even lists. */
export function reconcileTagSelection(
  links: TagCategoryLink[],
  categoryId: number | null,
  tagId: number | null
): number | null {
  if (tagId === null) return null;
  const link = links.find((candidate) => candidate.tag_id === tagId);
  // The tag has nothing at all in this period.
  if (link === undefined) return null;
  // Nothing to contradict yet — the category picker seeds itself a render later.
  if (categoryId === null) return tagId;
  return link.category_ids.includes(categoryId) ? tagId : null;
}
