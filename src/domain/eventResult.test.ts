import { describe, expect, it } from "vitest";
import { buildPhaseNames, buildPhasePoolGroups, type EventSnapshot } from "./bracketDisplay";
import type { SetSnapshot } from "./bracketProgression";
import { buildEventResult } from "./eventResult";
import type { LocalSetResultMeta } from "./tournamentWorkspaceRepository";

function makeSet(
  setId: string,
  fullRoundText: string,
  round: number,
  players: [string, string],
  winnerId: string | null,
  phaseGroupId = "pool",
): SetSnapshot {
  return {
    setId, phaseGroupId, fullRoundText, round,
    phaseName: "Final", phaseGroupName: phaseGroupId, phaseOrder: 1, phaseGroupDisplayIdentifier: phaseGroupId,
    state: winnerId ? 3 : 1, winnerId, entrant1Source: null, entrant2Source: null,
    slots: players.map((entrantId) => ({
      entrantId, entrantName: entrantId.toUpperCase(), seedId: null, seedNum: null,
      score: winnerId === null ? null : entrantId === winnerId ? 2 : 0,
    })),
  };
}

function build(
  bracketType: string,
  sets: SetSnapshot[],
  pendingResultBySetId = new Map<string, LocalSetResultMeta>(),
) {
  const event: EventSnapshot = {
    eventId: "event", name: "Event", sets,
    phaseGroups: [...new Set(sets.map((set) => set.phaseGroupId ?? ""))].map((phaseGroupId) => ({
      phaseGroupId, phaseName: "Final", phaseOrder: 1, displayIdentifier: phaseGroupId, bracketType,
    })),
  };
  const phasePoolGroups = buildPhasePoolGroups(event);
  return buildEventResult({
    event, phasePoolGroups, pendingResultBySetId,
    phaseNames: buildPhaseNames(phasePoolGroups, event.phases),
  });
}

function ranks(result: ReturnType<typeof build>) {
  return result?.placements.map((placement) => [placement.entrantId, placement.rank]);
}

const singleElimination = [
  makeSet("sf1", "Winners Round 1", 1, ["a", "d"], "a"),
  makeSet("sf2", "Winners Round 1", 1, ["b", "c"], "b"),
  makeSet("final", "Winners Final", 2, ["a", "b"], "a"),
];

const doubleElimination = [
  makeSet("w1", "Winners Round 1", 1, ["a", "d"], "a"),
  makeSet("w2", "Winners Round 1", 1, ["b", "c"], "b"),
  makeSet("wf", "Winners Final", 2, ["a", "b"], "a"),
  makeSet("l1", "Losers Round 1", -1, ["c", "d"], "c"),
  makeSet("lf", "Losers Final", -2, ["b", "c"], "b"),
];

describe("event result", () => {
  it("is only available for a single non-first-to-N pool in the final phase", () => {
    expect(build("SINGLE_ELIMINATION", [
      makeSet("one", "Winners Final", 1, ["a", "b"], "a", "pool-1"),
      makeSet("two", "Winners Final", 1, ["c", "d"], "c", "pool-2"),
    ])).toBeNull();
    expect(build("FIRST_TO_N_WINS", [makeSet("one", "Match 1", 1, ["a", "b"], "a")])).toBeNull();
  });

  it("waits for the final phase to finish", () => {
    const result = build("SINGLE_ELIMINATION", [
      ...singleElimination.slice(0, 2),
      makeSet("final", "Winners Final", 2, ["a", "b"], null),
    ]);
    expect(result).toEqual({ phaseName: "Final", completed: false, placements: [] });
  });

  it("ties entrants eliminated in the same round and splits them by a placement match", () => {
    expect(ranks(build("SINGLE_ELIMINATION", singleElimination)))
      .toEqual([["a", 1], ["b", 2], ["d", 3], ["c", 3]]);
    expect(ranks(build("SINGLE_ELIMINATION", [
      ...singleElimination,
      makeSet("third", "3rd Place Match", 3, ["d", "c"], "c"),
    ]))).toEqual([["a", 1], ["b", 2], ["c", 3], ["d", 4]]);
  });

  it("ranks double elimination by the grand final and losers rounds", () => {
    expect(ranks(build("DOUBLE_ELIMINATION", [
      ...doubleElimination,
      makeSet("gf", "Grand Final", 3, ["a", "b"], "a"),
    ]))).toEqual([["a", 1], ["b", 2], ["c", 3], ["d", 4]]);
  });

  it("requires the grand final reset when the losers side wins the grand final", () => {
    const sets = [
      ...doubleElimination,
      makeSet("gf", "Grand Final", 3, ["a", "b"], "b"),
    ];
    expect(build("DOUBLE_ELIMINATION", sets)?.completed).toBe(false);

    const reset = makeSet("virtual_gf_reset_gf", "Grand Final Reset", 4, ["a", "b"], null);
    expect(build("DOUBLE_ELIMINATION", [...sets, reset])?.completed).toBe(false);
    expect(ranks(build("DOUBLE_ELIMINATION", [...sets, reset], new Map([[reset.setId, {
      eventId: "event", eventName: "Event", setId: reset.setId, winnerId: "a", scoreCsv: "2,0",
      recordedAt: "2026-11-26T00:00:00Z",
    }]])))).toEqual([["a", 1], ["b", 2], ["c", 3], ["d", 4]]);
  });

  it("gives tied round-robin entrants the same rank", () => {
    expect(ranks(build("ROUND_ROBIN", [
      makeSet("ab", "Round 1", 1, ["a", "b"], "a"),
      makeSet("bc", "Round 2", 2, ["b", "c"], "b"),
      makeSet("ca", "Round 3", 3, ["c", "a"], "c"),
    ]))?.map(([, rank]) => rank)).toEqual([1, 1, 1]);
    expect(ranks(build("ROUND_ROBIN", [
      makeSet("ab", "Round 1", 1, ["a", "b"], "a"),
      makeSet("bc", "Round 2", 2, ["b", "c"], "b"),
      makeSet("ca", "Round 3", 3, ["c", "a"], "a"),
    ]))).toEqual([["a", 1], ["b", 2], ["c", 3]]);
  });
});
