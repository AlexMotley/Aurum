import { describe, expect, it } from "vitest";
import { applyWidgetOrder, isSameOrder } from "@/lib/widgetOrder";

const items = [{ id: 1 }, { id: 2 }, { id: 3 }];
const idsOf = (list: Array<{ id: number }>) => list.map((item) => item.id);

describe("applyWidgetOrder", () => {
  it("follows the given order", () => {
    expect(idsOf(applyWidgetOrder(items, [3, 1, 2]))).toEqual([3, 1, 2]);
  });

  it("puts widgets the order doesn't know about at the end", () => {
    expect(idsOf(applyWidgetOrder(items, [3]))).toEqual([3, 1, 2]);
  });

  it("skips ids whose widget is gone", () => {
    expect(idsOf(applyWidgetOrder(items, [9, 2, 1, 3]))).toEqual([2, 1, 3]);
  });

  it("does not mutate the input", () => {
    applyWidgetOrder(items, [3, 2, 1]);
    expect(idsOf(items)).toEqual([1, 2, 3]);
  });
});

describe("isSameOrder", () => {
  it("compares sequence, not just contents", () => {
    expect(isSameOrder([1, 2], [1, 2])).toBe(true);
    expect(isSameOrder([1, 2], [2, 1])).toBe(false);
    expect(isSameOrder([1, 2], [1])).toBe(false);
  });
});
