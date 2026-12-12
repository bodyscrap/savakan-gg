import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  resolveCommittedEventManagementSetting,
  shouldHydrateEventManagementSettings,
  useEventManagementSettings,
} from "./useEventManagementSettings";
import type { EventManagementMeta } from "./useTournamentWorkspace";

vi.mock("react", { spy: true });
afterEach(() => vi.restoreAllMocks());

describe("event management settings hydration", () => {
  it("hydrates when settings become ready for a new event", () => {
    expect(shouldHydrateEventManagementSettings(true, "tournament::event-2", "tournament::event-1")).toBe(true);
  });

  describe("player display setting persistence", () => {
    function setup(setting: EventManagementMeta | null, saveEventManagementMeta = vi.fn().mockResolvedValue(undefined)) {
      const setters = Array.from({ length: 11 }, () => vi.fn());
      const values = [{}, {}, true, "random", ["draft", "", ""], [2, 0, 0], [3, 0, 0], [true, false, false], 2, 3, false];
      for (const [index, value] of values.entries()) {
        vi.mocked(React.useState).mockReturnValueOnce([value, setters[index]]);
      }
      vi.mocked(React.useRef).mockReturnValue({ current: null });
      vi.mocked(React.useMemo).mockImplementation((factory) => factory());
      vi.mocked(React.useEffect).mockImplementation(() => {});
      const setBusy = vi.fn();
      const setError = vi.fn();
      const setMessage = vi.fn();
      const settings = useEventManagementSettings({
        selectedEventSettingKey: "test::event",
        selectedEvent: { eventId: "event", name: "Event", sets: [] },
        selectedEventMeta: { eventId: "event", eventName: "Event", eventAlias: null, entrants: [], eventManagement: setting },
        slug: "test", itemLists: [], saveEventManagementMeta, setBusy, setError, setMessage,
      });
      return { settings, setters, saveEventManagementMeta, setBusy, setError, setMessage };
    }

    it("saves only the display choice against committed settings, not unsaved drafts", async () => {
      const committed: EventManagementMeta = {
        sideDecisionMethod: "upper_2p",
        itemListSnapshots: [{ id: "saved", name: "Saved", categoryName: "Game", items: ["A"] }],
        categoryMinCounts: [1], categoryMaxCounts: [2], totalMinCount: 1, totalMaxCount: 2,
        useAliasName: false,
      };
      const test = setup(committed);
      await test.settings.savePlayerDisplaySetting(true);
      expect(test.saveEventManagementMeta).toHaveBeenCalledWith({
        slug: "tournament/test", eventId: "event", eventName: "Event",
        setting: { ...committed, useAliasName: true },
      });
      expect(test.setters[10]).toHaveBeenCalledWith(true);
      expect(test.setters[1]).not.toHaveBeenCalled();
      expect(test.setBusy.mock.calls).toEqual([[true], [false]]);
    });

    it("does not commit drafts when no management settings have been saved", async () => {
      const test = setup(null);
      await test.settings.savePlayerDisplaySetting(true);
      expect(test.saveEventManagementMeta).toHaveBeenCalledWith(expect.objectContaining({
        setting: { sideDecisionMethod: "upper_1p", itemListSnapshots: [], totalMinCount: 0, totalMaxCount: 3, useAliasName: true },
      }));
    });

    it("keeps the previous checkbox state and reports a failed save", async () => {
      const test = setup(null, vi.fn().mockRejectedValue(new Error("save failed")));
      await test.settings.savePlayerDisplaySetting(true);
      expect(test.setters[10]).not.toHaveBeenCalled();
      expect(test.setError).toHaveBeenLastCalledWith("Error: save failed");
      expect(test.setMessage).not.toHaveBeenCalledWith("プレイヤー表示の設定を保存しました。");
      expect(test.setBusy).toHaveBeenLastCalledWith(false);
    });
  });

  it("clears every deleted list from event settings and the active category draft", () => {
    const setters = Array.from({ length: 11 }, () => vi.fn());
    const values = [{}, {}, true, "upper_1p", ["a", "b", "c"], [1, 2, 3], [2, 3, 4], [true, true, true], 0, 3, false];
    for (const [index, value] of values.entries()) {
      vi.mocked(React.useState).mockReturnValueOnce([value, setters[index]]);
    }
    vi.mocked(React.useRef).mockReturnValue({ current: null });
    vi.mocked(React.useMemo).mockImplementation((factory) => factory());
    vi.mocked(React.useEffect).mockImplementation(() => {});
    const settings = useEventManagementSettings({
      selectedEventSettingKey: "", selectedEventMeta: null, selectedEvent: null, slug: "", itemLists: [],
      saveEventManagementMeta: vi.fn(), setBusy: vi.fn(), setError: vi.fn(), setMessage: vi.fn(),
    });
    settings.removeItemListSettings(["a", "c"]);

    expect(setters[4]).toHaveBeenCalledWith(["", "b", ""]);
    expect(setters[5].mock.calls[0][0]([1, 2, 3])).toEqual([0, 2, 0]);
    expect(setters[6].mock.calls[0][0]([2, 3, 4])).toEqual([0, 3, 0]);
    expect(setters[7].mock.calls[0][0]([true, true, true])).toEqual([false, true, false]);
    const existing = { event: {
      sideDecisionMethod: "upper_1p", itemListIds: ["a", "b", "c"],
      categoryMinCounts: [1, 2, 3], categoryMaxCounts: [2, 3, 4], categoryAllowDuplicates: [true, true, true],
    } };
    for (const setter of [setters[0], setters[1]]) {
      expect(setter.mock.calls[0][0](existing).event).toMatchObject({
        itemListIds: ["", "b", ""], categoryMinCounts: [0, 2, 0],
        categoryMaxCounts: [0, 3, 0], categoryAllowDuplicates: [false, true, false],
      });
    }
  });

  it("does not rehydrate the same event after a workspace update", () => {
    expect(shouldHydrateEventManagementSettings(true, "tournament::event-1", "tournament::event-1")).toBe(false);
  });

  it("waits until settings are loaded and ignores an empty selection", () => {
    expect(shouldHydrateEventManagementSettings(false, "tournament::event-1", "")).toBe(false);
    expect(shouldHydrateEventManagementSettings(true, "", "")).toBe(false);
  });

  it("does not treat locally restored draft settings as committed settings", () => {
    expect(resolveCommittedEventManagementSetting(null)).toBeNull();
  });

  it("normalizes category limits from the workspace-saved setting", () => {
    expect(resolveCommittedEventManagementSetting({
      sideDecisionMethod: "upper_1p",
      itemListSnapshots: [{ id: "characters", name: "Characters", categoryName: "Game", items: ["A"] }],
      categoryMinCounts: [1],
      categoryMaxCounts: [2],
      categoryAllowDuplicates: [true],
      totalMinCount: 1,
      totalMaxCount: 2,
    })).toMatchObject({
      itemListIds: ["characters", "", ""],
      categoryMinCounts: [1, 0, 0],
      categoryMaxCounts: [2, 1, 1],
      categoryAllowDuplicates: [true, false, false],
    });
  });
});