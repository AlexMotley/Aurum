import { describe, expect, it } from "vitest";
import { categoryIdsForTag, reconcileTagSelection, tagsForCategory } from "@/lib/tagCategoryFilter";
import type { TagCategoryLink } from "@/types";

// "Trip" spans two categories (the case the whole module exists for),
// "Gift" shares one of them, "Salary" sits on its own.
const GROCERIES = 1;
const TRANSPORT = 2;
const SALARY = 3;
const TRIP = 10;
const GIFT = 11;
const PAYDAY = 12;

const links: TagCategoryLink[] = [
  { tag_id: GIFT, tag_name: "Gift", category_ids: [GROCERIES] },
  { tag_id: PAYDAY, tag_name: "Payday", category_ids: [SALARY] },
  { tag_id: TRIP, tag_name: "Trip", category_ids: [GROCERIES, TRANSPORT] },
];

describe("tagsForCategory", () => {
  it("offers every tag when no category narrows them", () => {
    expect(tagsForCategory(links, null).map((tag) => tag.name)).toEqual(["Gift", "Payday", "Trip"]);
  });

  it("offers only the tags that category was used with", () => {
    expect(tagsForCategory(links, GROCERIES).map((tag) => tag.name)).toEqual(["Gift", "Trip"]);
    expect(tagsForCategory(links, TRANSPORT).map((tag) => tag.name)).toEqual(["Trip"]);
  });

  it("offers nothing for a category no tag was ever used on", () => {
    expect(tagsForCategory(links, 999)).toEqual([]);
  });

  it("keeps the backend's name order as the list narrows", () => {
    // The dropdown must not reshuffle when it switches between the full
    // list and a subset.
    const all = tagsForCategory(links, null).map((tag) => tag.name);
    const narrowed = tagsForCategory(links, GROCERIES).map((tag) => tag.name);
    expect(narrowed).toEqual(all.filter((name) => narrowed.includes(name)));
  });
});

describe("categoryIdsForTag", () => {
  it("returns null — no restriction — when no tag is selected", () => {
    // Distinct from an empty set: null means "show every category".
    expect(categoryIdsForTag(links, null)).toBeNull();
  });

  it("returns every category the tag spans", () => {
    expect(categoryIdsForTag(links, TRIP)).toEqual(new Set([GROCERIES, TRANSPORT]));
    expect(categoryIdsForTag(links, PAYDAY)).toEqual(new Set([SALARY]));
  });

  it("restricts to nothing for a tag that is not in the map", () => {
    expect(categoryIdsForTag(links, 999)).toEqual(new Set());
  });
});

describe("reconcileTagSelection", () => {
  it("keeps a pair that really exists", () => {
    expect(reconcileTagSelection(links, GROCERIES, TRIP)).toBe(TRIP);
    expect(reconcileTagSelection(links, TRANSPORT, TRIP)).toBe(TRIP);
  });

  it("drops a tag the selected category was never used with", () => {
    // Reachable by changing the period, not by clicking: the pickers never
    // offer this pair in the first place.
    expect(reconcileTagSelection(links, SALARY, TRIP)).toBeNull();
  });

  it("drops a tag that has nothing in the period at all", () => {
    expect(reconcileTagSelection(links, GROCERIES, 999)).toBeNull();
    expect(reconcileTagSelection([], GROCERIES, TRIP)).toBeNull();
  });

  it("keeps the tag while no category is selected yet", () => {
    // The category picker seeds itself one render after mount; the tag
    // must survive that frame.
    expect(reconcileTagSelection(links, null, TRIP)).toBe(TRIP);
  });

  it("passes through 'no tag' untouched", () => {
    expect(reconcileTagSelection(links, GROCERIES, null)).toBeNull();
    expect(reconcileTagSelection([], null, null)).toBeNull();
  });
});

describe("the two filters together", () => {
  it("never let a listed option invalidate the other picker", () => {
    // The symmetry the whole design rests on: C is offered for T exactly
    // when T is offered for C, so every pair reachable by clicking is a
    // pair reconcile() keeps. Checked over the entire map.
    for (const link of links) {
      for (const categoryId of link.category_ids) {
        expect(tagsForCategory(links, categoryId).map((tag) => tag.id)).toContain(link.tag_id);
        expect(categoryIdsForTag(links, link.tag_id)!.has(categoryId)).toBe(true);
        expect(reconcileTagSelection(links, categoryId, link.tag_id)).toBe(link.tag_id);
      }
    }
  });

  it("lets clearing the tag widen the categories back out", () => {
    // The escape hatch from a narrow pair: with TRIP selected only two
    // categories are offered, and clearing it restores every category.
    expect(categoryIdsForTag(links, TRIP)!.has(SALARY)).toBe(false);
    expect(categoryIdsForTag(links, null)).toBeNull();
  });
});
