import { describe, expect, it } from "vitest";
import type { LocalSnapshotEventListItem } from "./tournamentWorkspaceRepository";
import { filterLocalSnapshotEvents, formatDefaultSnapshotName, localSnapshotAliasLabel, resolveSelectedSnapshotName } from "./snapshotDisplay";

const snapshotItem: LocalSnapshotEventListItem = {
  tournamentId: "tournament-1",
  slug: "tournament/example",
  tournamentName: "Example Tournament",
  updatedAt: "2026-10-03T00:00:00Z",
  eventId: "event-1",
  eventName: "Singles",
  eventAlias: null,
  setCount: 0,
};

describe("snapshot display names", () => {
  it("formats a default name from the tournament and event names", () => {
    expect(formatDefaultSnapshotName(" Example Tournament ", " Singles "))
      .toBe("Example Tournament / Singles");
  });

  it("uses the formatted default name when the alias is empty", () => {
    expect(localSnapshotAliasLabel(snapshotItem)).toBe("Example Tournament / Singles");
    expect(resolveSelectedSnapshotName([snapshotItem], {
      eventAlias: "",
      tournamentName: "Example Tournament",
      eventName: "Singles",
      slug: snapshotItem.slug,
      eventId: snapshotItem.eventId,
      fallbackName: "Fallback",
    })).toBe("Example Tournament / Singles");
  });

  it("prefers a non-empty alias", () => {
    expect(localSnapshotAliasLabel({ ...snapshotItem, eventAlias: "Weekly Finals" }))
      .toBe("Weekly Finals");
  });
});

describe("snapshot list filtering", () => {
  const startgg = { ...snapshotItem, eventId: "startgg", eventAlias: "Weekly", origin: "startgg" as const };
  const legacy = { ...snapshotItem, eventId: "legacy", eventAlias: "Legacy" };
  const local = { ...snapshotItem, eventId: "local", eventAlias: "Weekly Local", origin: "local" as const };
  const items = [startgg, legacy, local];

  it("narrows the list by origin and treats snapshots without an origin as start.gg events", () => {
    expect(filterLocalSnapshotEvents(items, "")).toEqual(items);
    expect(filterLocalSnapshotEvents(items, "", "all")).toEqual(items);
    expect(filterLocalSnapshotEvents(items, "", "startgg")).toEqual([startgg, legacy]);
    expect(filterLocalSnapshotEvents(items, "", "local")).toEqual([local]);
  });

  it("combines the origin filter with the text search", () => {
    expect(filterLocalSnapshotEvents(items, " weekly ", "all")).toEqual([startgg, local]);
    expect(filterLocalSnapshotEvents(items, "weekly", "startgg")).toEqual([startgg]);
    expect(filterLocalSnapshotEvents(items, "legacy", "local")).toEqual([]);
  });
});
