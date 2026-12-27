interface Identified {
  id: number;
}

/** Puts `items` in the order given by `ids`.
 *
 * The two can disagree for a moment: a widget may be added or removed in
 * another tab while an order is being arranged here. Ids with no item are
 * skipped, and items the order doesn't mention keep their relative order at
 * the end, which is also where the backend puts a new widget. So the result
 * always holds exactly the items passed in. */
export function applyWidgetOrder<T extends Identified>(items: T[], ids: number[]): T[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  const listed = ids.flatMap((id) => byId.get(id) ?? []);
  const mentioned = new Set(ids);
  return [...listed, ...items.filter((item) => !mentioned.has(item.id))];
}

/** Whether two id lists are the same sequence, i.e. nothing to save. */
export function isSameOrder(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}
