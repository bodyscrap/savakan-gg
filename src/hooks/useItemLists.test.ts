import * as React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { useItemLists } from "./useItemLists";

vi.mock("react", { spy: true });
afterEach(() => vi.restoreAllMocks());

it("removes all selected lists and clears the editor only when its list is removed", () => {
  const setters = Array.from({ length: 7 }, () => vi.fn());
  const lists = [
    { id: "a", name: "A", categoryName: "Game", items: [] },
    { id: "b", name: "B", categoryName: "Game", items: [] },
    { id: "c", name: "C", categoryName: "Game", items: [] },
  ];
  const values = [lists, true, "c", "C", "Game", "item", ""];
  for (const [index, value] of values.entries()) {
    vi.mocked(React.useState).mockReturnValueOnce([value, setters[index]]);
  }
  vi.mocked(React.useMemo).mockImplementation((factory) => factory());
  vi.mocked(React.useEffect).mockImplementation(() => {});
  const result = useItemLists({ onError: vi.fn(), onMessage: vi.fn() });

  result.removeItemLists(["a", "c"]);
  expect(setters[0].mock.calls[0][0](lists)).toEqual([lists[1]]);
  expect(setters[2]).toHaveBeenCalledWith(null);
  expect(setters[3]).toHaveBeenCalledWith("");
  expect(setters[4]).toHaveBeenCalledWith("");
  expect(setters[5]).toHaveBeenCalledWith("");

  vi.clearAllMocks();
  result.removeItemLists(["a"]);
  expect(setters[0].mock.calls[0][0](lists)).toEqual([lists[1], lists[2]]);
  expect(setters[2]).not.toHaveBeenCalled();
});

it.each([
  { name: "", expected: false },
  { name: "Updated", expected: true },
])("reports whether an edited list was saved for name $name", ({ name, expected }) => {
  const setters = Array.from({ length: 7 }, () => vi.fn());
  const list = { id: "a", name: "A", categoryName: "Game", items: [] };
  const values = [[list], true, "a", name, "Game", "item", ""];
  for (const [index, value] of values.entries()) {
    vi.mocked(React.useState).mockReturnValueOnce([value, setters[index]]);
  }
  vi.mocked(React.useMemo).mockImplementation((factory) => factory());
  vi.mocked(React.useEffect).mockImplementation(() => {});
  const onError = vi.fn();
  const result = useItemLists({ onError, onMessage: vi.fn() });

  expect(result.saveItemList()).toBe(expected);
  if (expected) {
    expect(setters[0].mock.calls[0][0]([list])).toEqual([{ ...list, name: "Updated", items: ["item"] }]);
  } else {
    expect(onError).toHaveBeenCalled();
    expect(setters[0]).not.toHaveBeenCalled();
  }
});
