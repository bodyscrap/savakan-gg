import { describe, expect, it } from "vitest";
import {
  buildBracketSections,
  buildBracketSectionsForView,
  buildRoundColumns,
  buildSetDisplayCodeById,
  getBracketVerticalLayoutScale,
  scaleBracketSectionsForZoom,
  buildTbdSourceLabelBySlotKey,
  formatAlphabetSequence,
  formatScoreValue,
  getDisplaySlotsForSet,
  normalizeSourceText,
  pickPairSourceIds,
  resolveSelectedPhasePoolGroup,
  resolveEntrantDisplayName,
  resolveTbdSourceLabel,
  selectPhaseScopedPoolGroups,
} from "./bracketDisplay";
import { buildPositionedRoundColumns } from "./bracketLayout";
import type { BracketSectionForView, PhasePoolGroup } from "./bracketDisplay";
import type { SetSnapshot } from "./bracketProgression";

describe("bracket source labels", () => {
  it.each([false, true])("only reserves a GF Reset column when enabled=%s", (enabled) => {
    const grandFinal: SetSnapshot = {
      setId: "gf", fullRoundText: "Grand Final", phaseGroupId: "pool",
      round: 3, phaseName: "Phase 1", phaseGroupName: "Pool 1",
      phaseOrder: 1, phaseGroupDisplayIdentifier: "1",
      state: 1, winnerId: null, entrant1Source: null, entrant2Source: null, slots: [],
    };
    const sections = buildBracketSectionsForView({
      sections: [{
        key: "winners", title: "Winners", setCount: 1,
        columns: [{ key: "gf", title: "Grand Final", round: 3, seq: 0, sets: [grandFinal] }],
      }],
      phaseGroupSets: [grandFinal], pendingResetSetIds: new Set(),
      event: {
        eventId: "event", name: "Event", sets: [grandFinal],
        phaseGroups: [{
          phaseGroupId: "pool", grandFinalReset: enabled, phaseName: null, phaseOrder: null,
          displayIdentifier: null, bracketType: "DOUBLE_ELIMINATION",
        }],
      },
    });
    expect(sections[0].columns.some((column) => column.title === "Grand Final Reset")).toBe(enabled);
  });

  it("aligns a Grand Final Reset set with its Grand Final set", () => {
    const makeSet = (
      setId: string,
      fullRoundText: string,
      round: number,
      sources: string[] = [],
    ): SetSnapshot => ({
      setId,
      fullRoundText,
      round,
      phaseName: "Phase 1",
      phaseGroupName: "Pool 1",
      phaseOrder: 1,
      phaseGroupDisplayIdentifier: "1",
      state: 1,
      winnerId: null,
      entrant1Source: sources[0]
        ? { sourceType: "set", typeId: sources[0], condition: "winner", conditionString: null }
        : null,
      entrant2Source: sources[1]
        ? { sourceType: "set", typeId: sources[1], condition: "loser", conditionString: null }
        : null,
      slots: [],
    });
    const columns = buildPositionedRoundColumns(buildRoundColumns([
      makeSet("w1-a", "Winners Round 1", 1),
      makeSet("w1-b", "Winners Round 1", 1),
      makeSet("gf", "Grand Final", 2, ["w1-a", "missing-loser-source"]),
      makeSet("gf-reset", "Grand Final Reset", 3, ["gf", "w1-b"]),
    ]), "winners");
    const positionBySetId = new Map(
      columns.flatMap((column) => column.positionedSets.map(({ set, y }) => [set.setId, y] as const)),
    );

    expect(positionBySetId.get("gf-reset")).toBe(positionBySetId.get("gf"));
  });

  it("uses a non-empty alias only when alias display is enabled", () => {
    expect(resolveEntrantDisplayName("Player", "Alias", true)).toBe("Alias");
    expect(resolveEntrantDisplayName("Player", "Alias", false)).toBe("Player");
    expect(resolveEntrantDisplayName("Player", "", true)).toBe("Player");
    expect(resolveEntrantDisplayName("Player", "  ", true)).toBe("Player");
    expect(resolveEntrantDisplayName("Player", " Alias ", true)).toBe("Alias");
  });

  it("formats bracket scores without unnecessary decimal places", () => {
    expect(formatScoreValue(2)).toBe("2");
    expect(formatScoreValue(1.5)).toBe("1.5");
  });

  it("formats alphabetic set labels beyond Z", () => {
    expect(formatAlphabetSequence(0)).toBe("A");
    expect(formatAlphabetSequence(25)).toBe("Z");
    expect(formatAlphabetSequence(26)).toBe("AA");
  });

  it("assigns display codes in bracket order and reserves a GF Reset code", () => {
    const set = (setId: string, fullRoundText: string, identifier?: string) => ({
      setId,
      fullRoundText,
      identifier,
    } as unknown as SetSnapshot);
    const sections = [{
      key: "winners",
      title: "Winners",
      setCount: 2,
      columns: [{
        key: "winners-final",
        title: "Final",
        positionedSets: [
          { set: set("gf", "Grand Final"), y: 10 },
          { set: set("w1", "Round 1"), y: 30 },
        ],
        height: 100,
        hidden: false,
      }],
    }, {
      key: "losers",
      title: "Losers",
      setCount: 1,
      columns: [{
        key: "losers-final",
        title: "Round 1",
        positionedSets: [{ set: set("l1", "Losers Round 1"), y: 10 }],
        height: 100,
        hidden: false,
      }],
    }] as unknown as BracketSectionForView[];

    expect([...buildSetDisplayCodeById(sections)]).toEqual([
      ["gf", "A"],
      ["w1", "B"],
      ["l1", "D"],
    ]);
  });

  it("selects source sets for paired rounds", () => {
    expect(pickPairSourceIds(["a", "b", "c", "d"], 2, 1)).toEqual(["c", "d"]);
    expect(pickPairSourceIds(["only"], 4, 3)).toEqual(["only"]);
    expect(pickPairSourceIds([], 2, 0)).toEqual([]);
  });

  it("formats winner and loser source text", () => {
    expect(normalizeSourceText("winners", "A")).toBe("winner of A");
    expect(normalizeSourceText("losers", "B")).toBe("loser of B");
  });

  it("builds winner and loser source labels from adjacent bracket columns", () => {
    const set = (setId: string, fullRoundText = "Round 1") => ({
      setId,
      fullRoundText,
    } as unknown as SetSnapshot);
    const labels = buildTbdSourceLabelBySlotKey([
      {
        key: "winners",
        title: "Winners",
        setCount: 3,
        columns: [
          { key: "winners-1", title: "Round 1", round: 1, seq: 1, sets: [set("w1"), set("w2")] },
          { key: "winners-2", title: "Final", round: 2, seq: 2, sets: [set("w3", "Winners Final")] },
        ],
      },
      {
        key: "losers",
        title: "Losers",
        setCount: 1,
        columns: [
          { key: "losers-1", title: "Round 1", round: -1, seq: 1, sets: [set("l1")] },
        ],
      },
    ], new Map([["w1", "A"], ["w2", "B"], ["w3", "C"]]));

    expect(labels.get("w3:0")).toBe("winner of A");
    expect(labels.get("w3:1")).toBe("winner of B");
    expect(labels.get("l1:0")).toBe("loser of A");
    expect(labels.get("l1:1")).toBe("loser of B");
  });

  it("resolves a TBD slot to the named winner of its source set", () => {
    const sourceSet = {
      setId: "source",
      winnerId: "entrant-a",
      slots: [
        { entrantId: "entrant-a", entrantName: "Alpha" },
        { entrantId: "entrant-b", entrantName: "Bravo" },
      ],
    } as unknown as SetSnapshot;
    const targetSet = {
      setId: "target",
      entrant1Source: { typeId: "source", resolvedSetId: "source", condition: "winner" },
      slots: [{ entrantId: null, entrantName: "TBD" }],
    } as unknown as SetSnapshot;

    expect(resolveTbdSourceLabel(
      targetSet,
      0,
      targetSet.slots[0],
      { eventId: "event", name: "Event", sets: [sourceSet, targetSet] },
      new Map([ ["source", "A"] ]),
      new Map(),
    )).toBe("Alpha");
  });

  it("sorts display slots by draft side before saved side", () => {
    const set = {
      setId: "set-1",
      slots: [
        { entrantId: "player-a", entrantName: "Player A" },
        { entrantId: "player-b", entrantName: "Player B" },
      ],
    } as unknown as SetSnapshot;
    const savedSides = new Map([
      ["player-a", "1P"],
      ["player-b", "1P"],
    ]);

    const result = getDisplaySlotsForSet(set, {
      displayBySide: true,
      sideDrafts: { "player-a": "2P" },
      getSideLabel: (_setId, entrantId) => savedSides.get(entrantId ?? "") ?? "-",
    });

    expect(result.map(({ slot }) => slot.entrantId)).toEqual(["player-b", "player-a"]);
  });
});

describe("double-elimination bracket lane order", () => {
  it("positions a 64-player bracket in alphabetic set sequence beyond Z", () => {
    const makeSet = (index: number, round: number, sourceIds: string[] = []): SetSnapshot => ({
      setId: `set-${index}`,
      identifier: formatAlphabetSequence(index),
      fullRoundText: `Winners Round ${round}`,
      round,
      phaseName: "Bracket",
      phaseGroupName: "A",
      phaseOrder: 1,
      phaseGroupDisplayIdentifier: "A",
      state: 1,
      winnerId: null,
      entrant1Source: sourceIds[0] ? { sourceType: "set", typeId: sourceIds[0], condition: "winner", conditionString: null } : null,
      entrant2Source: sourceIds[1] ? { sourceType: "set", typeId: sourceIds[1], condition: "winner", conditionString: null } : null,
      slots: [],
    });
    const first = Array.from({ length: 32 }, (_, index) => makeSet(index, 1));
    const second = Array.from({ length: 16 }, (_, index) => makeSet(
      32 + index, 2, [first[index * 2].setId, first[index * 2 + 1].setId],
    ));
    const third = Array.from({ length: 8 }, (_, index) => makeSet(
      48 + index, 3, [second[index * 2].setId, second[index * 2 + 1].setId],
    ));
    const columns = buildPositionedRoundColumns(buildRoundColumns([...third, ...second, ...first].reverse()), "winners");
    const positions = columns.map((column) => column.positionedSets.map(({ y }) => y));

    expect(columns[0].positionedSets.map(({ set }) => set.identifier))
      .toEqual(Array.from({ length: 32 }, (_, index) => formatAlphabetSequence(index)));
    expect(positions[0]).toEqual(Array.from({ length: 32 }, (_, index) => 10 + index * 106));
    expect(positions[1]).toEqual(Array.from({ length: 16 }, (_, index) => 63 + index * 212));
    expect(positions[2]).toEqual(Array.from({ length: 8 }, (_, index) => 169 + index * 424));
  });

  it("preserves natural sorting for mixed-format identifiers", () => {
    const sets: SetSnapshot[] = ["B1", "AA", "A2", "A10"].map((identifier) => ({
      setId: identifier, identifier, round: 1, fullRoundText: "Round 1", slots: [],
      phaseName: null, phaseGroupName: null, phaseOrder: null, phaseGroupDisplayIdentifier: null,
      state: 1, winnerId: null, entrant1Source: null, entrant2Source: null,
    }));
    expect(buildRoundColumns(sets)[0].sets.map((set) => set.identifier)).toEqual(["A2", "A10", "AA", "B1"]);
  });

  it("reverse-positions a local first round from its Winners Round 2 sources", () => {
    const firstRoundSeedPairs = [[16, 17], [13, 20], [12, 21], [15, 18], [14, 19], [11, 22]];
    const firstRoundSetIds = ["2", "6", "8", "10", "14", "16"];
    const firstRound = firstRoundSeedPairs.map(([leftSeed, rightSeed], index) => ({
      setId: firstRoundSetIds[index],
      fullRoundText: "Winners Round 1",
      round: 1,
      entrant1Source: { sourceType: "seed", typeId: String(leftSeed), condition: null },
      entrant2Source: { sourceType: "seed", typeId: String(rightSeed), condition: null },
      slots: [
        { entrantId: `entrant-${leftSeed}`, entrantName: `Player ${leftSeed}`, seedId: null, seedNum: leftSeed, score: null },
        { entrantId: `entrant-${rightSeed}`, entrantName: `Player ${rightSeed}`, seedId: null, seedNum: rightSeed, score: null },
      ],
    } as unknown as SetSnapshot));
    const predecessorByRoundTwoIndex = new Map([[0, "2"], [2, "6"], [3, "8"], [4, "10"], [6, "14"], [7, "16"]]);
    const secondRound = Array.from({ length: 8 }, (_, index) => ({
      setId: String(17 + index),
      fullRoundText: "Winners Round 2",
      round: 2,
      entrant1Source: predecessorByRoundTwoIndex.has(index)
        ? { sourceType: "set", typeId: predecessorByRoundTwoIndex.get(index)!, condition: "winner" }
        : null,
      entrant2Source: null,
      slots: [
        { entrantId: null, entrantName: "Winner", seedId: null, seedNum: null, score: null },
        { entrantId: null, entrantName: "Winner", seedId: null, seedNum: null, score: null },
      ],
    } as unknown as SetSnapshot));
    const columns = buildPositionedRoundColumns([
      { key: "winners-1", title: "Winners Round 1", round: 1, seq: 0, sets: firstRound },
      { key: "winners-2", title: "Winners Round 2", round: 2, seq: 1, sets: secondRound },
    ], "winners");

    expect(columns[0]?.positionedSets.map(({ y }) => y)).toEqual([10, 222, 328, 434, 646, 752]);
  });

  it("keeps a 31-player bracket's 16 first-round sets in numeric ID order", () => {
    const firstRoundSets = Array.from({ length: 16 }, (_, index) => ({
      setId: String(index + 1),
      fullRoundText: "Winners Round 1",
      round: 1,
      slots: [],
    } as unknown as SetSnapshot));
    const columns = buildPositionedRoundColumns(
      buildRoundColumns(firstRoundSets),
      "winners",
    );

    expect(columns[0]?.positionedSets.map(({ set }) => set.setId)).toEqual(
      Array.from({ length: 16 }, (_, index) => String(index + 1)),
    );
    expect(columns[0]?.positionedSets.map(({ y }) => y)).toEqual(
      Array.from({ length: 16 }, (_, index) => 10 + index * 106),
    );
  });

  it("hides BYE sets and positions the fullest visible round in each bracket", () => {
    const createSet = (
      setId: string,
      round: number,
      isBye = false,
    ): SetSnapshot => ({
      setId,
      fullRoundText: round < 0 ? `Losers Round ${Math.abs(round)}` : `Winners Round ${round}`,
      round,
      phaseName: "Bracket",
      phaseGroupName: "A",
      phaseOrder: 1,
      phaseGroupDisplayIdentifier: "A",
      isBye,
      state: 1,
      winnerId: null,
      entrant1Source: null,
      entrant2Source: null,
      slots: [],
    });
    const sets = [
      ...Array.from({ length: 16 }, (_, index) => createSet(`w1-${index}`, 1, index !== 0)),
      ...Array.from({ length: 8 }, (_, index) => createSet(`w2-${index}`, 2)),
      ...Array.from({ length: 8 }, (_, index) => createSet(`l1-${index}`, -1, index === 0)),
      ...Array.from({ length: 8 }, (_, index) => createSet(`l2-${index}`, -2)),
    ];
    const group: PhasePoolGroup = {
      key: "bracket-a",
      phaseGroupId: "phase-group-a",
      phaseName: "Bracket",
      phaseGroupName: "A",
      bracketType: "DOUBLE_ELIMINATION",
      phaseOrder: 1,
      phaseGroupDisplayIdentifier: "A",
      progressionsOut: [],
      seedMap: null,
      seedOrder: [],
      seeds: [],
      sets,
      columns: [],
    };

    const sections = buildBracketSections(group);
    const winners = sections.find((section) => section.key === "winners");
    const losers = sections.find((section) => section.key === "losers");
    expect(winners?.columns.map((column) => column.sets.length)).toEqual([1, 8]);
    expect(losers?.columns.map((column) => column.sets.length)).toEqual([8, 7]);

    for (const section of [winners, losers]) {
      const columns = buildPositionedRoundColumns(section!.columns, section!.key);
      const fullestColumn = columns.reduce((fullest, column) => (
        column.positionedSets.length > fullest.positionedSets.length ? column : fullest
      ));
      expect(fullestColumn.round).toBe(section!.key === "winners" ? 2 : -2);
      expect(fullestColumn.positionedSets.map(({ y }) => y)).toEqual(
        Array.from({ length: fullestColumn.positionedSets.length }, (_, index) => 10 + index * 106),
      );
      for (const column of columns) {
        const positions = column.positionedSets.map(({ y }) => y).sort((left, right) => left - right);
        expect(positions.every(
          (position, index) => index === 0 || position - positions[index - 1] >= 106,
        )).toBe(true);
      }
      expect(columns.flatMap((column) => column.positionedSets).some(
        ({ set }) => set.isBye,
      )).toBe(false);
    }
  });

  it("uses Losers Round 2 as the anchor when it ties for the maximum set count", () => {
    const sets = [
      ...Array.from({ length: 8 }, (_, index) => ({
        setId: `l1-${index}`,
        fullRoundText: "Losers Round 1",
        round: -1,
        isBye: false,
        slots: [],
      } as unknown as SetSnapshot)),
      ...Array.from({ length: 8 }, (_, index) => ({
        setId: `l2-${index}`,
        fullRoundText: "Losers Round 2",
        round: -2,
        isBye: false,
        slots: [],
      } as unknown as SetSnapshot)),
    ];

    const columns = buildPositionedRoundColumns(buildRoundColumns(sets), "losers");
    const roundTwo = columns.find((column) => column.round === -2);

    expect(roundTwo?.positionedSets.map(({ y }) => y)).toEqual(
      Array.from({ length: 8 }, (_, index) => 10 + index * 106),
    );
  });

  it.each([false, true])("centers losers merges and aligns single-source rounds in either display order (reversed=%s)", (reversed) => {
    const makeSet = (setId: string, round: number, sources: string[] = []): SetSnapshot => ({
      setId,
      fullRoundText: `Losers Round ${Math.abs(round)}`,
      phaseName: "Bracket",
      phaseGroupName: "A",
      phaseOrder: 1,
      phaseGroupDisplayIdentifier: "A",
      state: 1,
      winnerId: null,
      slots: [],
      round,
      entrant1Source: sources[0] ? { typeId: sources[0], condition: "winner", conditionString: null } : null,
      entrant2Source: sources[1] ? { typeId: sources[1], condition: "winner", conditionString: null } : null,
    });
    const sets = [
      ...Array.from({ length: 4 }, (_, index) => makeSet(`l2-${index}`, -2)),
      makeSet("l3-0", -3, ["l2-0", "l2-1"]),
      makeSet("l3-1", -3, ["l2-2", "l2-3"]),
      makeSet("l4-0", -4, ["l3-0", "w3-0"]),
      makeSet("l4-1", -4, ["l3-1", "w3-1"]),
      makeSet("l5-0", -5, ["l4-0", "l4-1"]),
    ];
    const input = buildRoundColumns(sets);
    if (reversed) input.reverse();
    const columns = buildPositionedRoundColumns(input, "losers");
    const y = (id: string) => columns.flatMap((column) => column.positionedSets)
      .find((item) => item.set.setId === id)!.y;
    expect(columns.map((column) => column.key)).toEqual(input.map((column) => column.key));
    expect(y("l3-0")).toBe((y("l2-0") + y("l2-1")) / 2);
    expect(y("l3-1")).toBe((y("l2-2") + y("l2-3")) / 2);
    expect(y("l4-0")).toBe(y("l3-0"));
    expect(y("l4-1")).toBe(y("l3-1"));
    expect(y("l5-0")).toBe((y("l4-0") + y("l4-1")) / 2);
  });

  it("uses explicit set sources instead of inferring extra links from repeated entrants", () => {
    const makeSet = (
      setId: string,
      round: number,
      sources: string[] = [],
      entrantIds: string[] = [],
    ): SetSnapshot => ({
      setId,
      fullRoundText: `Losers Round ${Math.abs(round)}`,
      round,
      phaseName: "Bracket",
      phaseGroupName: "Pool 1",
      phaseOrder: 1,
      phaseGroupDisplayIdentifier: "1",
      state: 1,
      winnerId: null,
      entrant1Source: sources[0]
        ? { sourceType: "set", typeId: sources[0], condition: "winner", conditionString: null }
        : null,
      entrant2Source: sources[1]
        ? { sourceType: "set", typeId: sources[1], condition: "loser", conditionString: null }
        : null,
      slots: entrantIds.map((entrantId) => ({
        entrantId,
        entrantName: entrantId,
        seedId: null,
        seedNum: null,
        score: null,
      })),
    });
    const columns = buildPositionedRoundColumns(buildRoundColumns([
      makeSet("n", -1, [], ["n-player"]),
      makeSet("o", -1, [], ["o-player", "q-player"]),
      makeSet("m", -1, [], ["m-player"]),
      makeSet("q", -2, ["n", "w-q"], ["n-player", "q-player"]),
      makeSet("p", -2, ["m", "w-p"], ["m-player"]),
      makeSet("s", -3, ["q", "w-s"], ["q-player", "historic-player"]),
      makeSet("r", -3, ["p", "w-r"]),
      makeSet("t", -4, ["r", "w-t"], ["t-player"]),
      makeSet("u", -5, ["t", "w-u"], ["t-player", "historic-player"]),
    ]), "losers");
    const yBySetId = new Map(
      columns.flatMap((column) => column.positionedSets.map(({ set, y }) => [set.setId, y] as const)),
    );

    expect(yBySetId.get("q")).toBe(yBySetId.get("n"));
    expect(yBySetId.get("u")).toBe(yBySetId.get("t"));
  });

  it("alternates the Winners-side merge order in successive Losers rounds", () => {
    const makeSet = (
      setId: string,
      round: number,
      sources: Array<{ setId: string; condition: string }> = [],
      identifier = setId,
    ): SetSnapshot => ({
      setId,
      identifier,
      fullRoundText: `Losers Round ${Math.abs(round)}`,
      phaseName: "Bracket",
      phaseGroupName: "A",
      phaseOrder: 1,
      phaseGroupDisplayIdentifier: "A",
      state: 1,
      winnerId: null,
      slots: [],
      round,
      entrant1Source: sources[0]
        ? { typeId: sources[0].setId, condition: sources[0].condition, conditionString: null }
        : null,
      entrant2Source: sources[1]
        ? { typeId: sources[1].setId, condition: sources[1].condition, conditionString: null }
        : null,
    });
    const sets = [
      ...Array.from({ length: 4 }, (_, index) => makeSet(`l1-${index}`, -1, [
        { setId: `winner-r1-${index}`, condition: "loser" },
      ])),
      ...[
        ["H", "winner-H"],
        ["I", "winner-I"],
        ["J", "winner-J"],
        ["K", "winner-K"],
      ].map(([label, sourceId]) => makeSet(`l2-${label}`, -2, [
        { setId: sourceId!, condition: "loser" },
      ])),
      makeSet("l3-0", -3, [{ setId: "l2-H", condition: "winner" }]),
      makeSet("l3-1", -3, [{ setId: "l2-I", condition: "winner" }]),
      makeSet("l4-L", -4, [
        { setId: "l3-0", condition: "winner" },
        { setId: "winner-L", condition: "loser" },
      ], "B"),
      makeSet("l4-M", -4, [
        { setId: "l3-1", condition: "winner" },
        { setId: "winner-M", condition: "loser" },
      ], "A"),
    ];
    const columns = buildPositionedRoundColumns(buildRoundColumns(sets), "losers", new Map([
      ["winner-r1-0", 10],
      ["winner-r1-1", 116],
      ["winner-r1-2", 222],
      ["winner-r1-3", 328],
      ["winner-H", 10],
      ["winner-I", 116],
      ["winner-J", 222],
      ["winner-K", 328],
      ["winner-L", 10],
      ["winner-M", 116],
    ]));
    const y = (setId: string) => columns.flatMap((column) => column.positionedSets)
      .find((item) => item.set.setId === setId)!.y;

    expect(y("l1-0")).toBeLessThan(y("l1-1"));
    expect(y("l1-1")).toBeLessThan(y("l1-2"));
    expect(y("l1-2")).toBeLessThan(y("l1-3"));
    expect(y("l2-H")).toBeLessThan(y("l2-I"));
    expect(y("l2-I")).toBeLessThan(y("l2-J"));
    expect(y("l2-J")).toBeLessThan(y("l2-K"));
    expect(y("l4-L")).toBeLessThan(y("l4-M"));
  });

  it("keeps Losers merge cards aligned with their previous Losers set", () => {
    const makeSet = (
      setId: string,
      round: number,
      sources: Array<{ setId: string; condition: string }> = [],
    ): SetSnapshot => ({
      setId,
      fullRoundText: `Losers Round ${Math.abs(round)}`,
      phaseName: "Bracket",
      phaseGroupName: "A",
      phaseOrder: 1,
      phaseGroupDisplayIdentifier: "A",
      state: 1,
      winnerId: null,
      slots: [],
      round,
      entrant1Source: sources[0]
        ? { typeId: sources[0].setId, condition: sources[0].condition, conditionString: null }
        : null,
      entrant2Source: sources[1]
        ? { typeId: sources[1].setId, condition: sources[1].condition, conditionString: null }
        : null,
    });
    const sets = [
      ...Array.from({ length: 4 }, (_, index) => makeSet(`l2-${index}`, -2)),
      makeSet("l3-0", -3, [
        { setId: "l2-0", condition: "winner" },
        { setId: "l2-1", condition: "winner" },
      ]),
      makeSet("l3-1", -3, [
        { setId: "l2-2", condition: "winner" },
        { setId: "l2-3", condition: "winner" },
      ]),
      makeSet("l4-0", -4, [
        { setId: "l3-0", condition: "winner" },
        { setId: "winner-y", condition: "loser" },
      ]),
      makeSet("l4-1", -4, [
        { setId: "l3-1", condition: "winner" },
        { setId: "winner-x", condition: "loser" },
      ]),
    ];
    const columns = buildPositionedRoundColumns(buildRoundColumns(sets), "losers", new Map([
      ["winner-x", 10],
      ["winner-y", 116],
    ]));
    const y = (setId: string) => columns.flatMap((column) => column.positionedSets)
      .find((item) => item.set.setId === setId)!.y;

    expect(y("l4-0")).toBe(y("l3-0"));
    expect(y("l4-1")).toBe(y("l3-1"));
  });

  it("keeps Losers Round 2 in identifier order and aligns sets with their Losers Round 1 sources", () => {
      const makeSet = (setId: string, round: number, identifier: string, sources: Array<{ setId: string; condition: string }> = []): SetSnapshot => ({
        setId,
        identifier,
        fullRoundText: `Losers Round ${Math.abs(round)}`,
        phaseName: "Bracket",
        phaseGroupName: "A",
        phaseOrder: 1,
        phaseGroupDisplayIdentifier: "A",
        state: 1,
        winnerId: null,
        slots: [],
        round,
        entrant1Source: sources[0] ? { typeId: sources[0].setId, condition: sources[0].condition, conditionString: null } : null,
        entrant2Source: sources[1] ? { typeId: sources[1].setId, condition: sources[1].condition, conditionString: null } : null,
      });
      const sets = [
        ...Array.from({ length: 4 }, (_, index) => makeSet(`l1-${index}`, -1, `L${index}`)),
        makeSet("l2-set-4", -2, "R", [
          { setId: "winner-r1-a", condition: "loser" },
          { setId: "winner-r1-b", condition: "loser" },
        ]),
        makeSet("l2-set-3", -2, "S", [
          { setId: "l1-0", condition: "winner" },
          { setId: "winner-s", condition: "loser" },
        ]),
        makeSet("l2-set-1", -2, "T", [
          { setId: "l1-1", condition: "winner" },
          { setId: "winner-t", condition: "loser" },
        ]),
        makeSet("l2-set-2", -2, "U", [
          { setId: "l1-2", condition: "winner" },
          { setId: "winner-u", condition: "loser" },
        ]),
      ];
      const columns = buildPositionedRoundColumns(buildRoundColumns(sets), "losers", new Map([
        ["winner-r1-a", 328],
        ["winner-r1-b", 222],
        ["winner-s", 10],
        ["winner-t", 222],
        ["winner-u", 116],
      ]));
      const roundTwo = columns.find((column) => column.round === -2)!;
      const identifiersTopToBottom = [...roundTwo.positionedSets]
        .sort((left, right) => left.y - right.y)
        .map(({ set }) => set.identifier);
      const roundOneBySetId = new Map(
        columns.find((column) => column.round === -1)!.positionedSets.map(({ set, y }) => [set.setId, y]),
      );
      const roundTwoYByIdentifier = new Map(
        roundTwo.positionedSets.map(({ set, y }) => [set.identifier, y]),
      );

    expect(identifiersTopToBottom).toEqual(["S", "T", "U", "R"]);
    expect(roundTwoYByIdentifier.get("S")).toBe(roundOneBySetId.get("l1-0"));
    expect(roundTwoYByIdentifier.get("T")).toBe(roundOneBySetId.get("l1-1"));
    expect(roundTwoYByIdentifier.get("U")).toBe(roundOneBySetId.get("l1-2"));
  });

  it("aligns a Losers set to its source even when an intermediate round is skipped", () => {
    const makeSet = (setId: string, round: number, sources: string[] = []): SetSnapshot => ({
      setId,
      fullRoundText: `Losers Round ${Math.abs(round)}`,
      round,
      entrant1Source: sources[0]
        ? { sourceType: "set", typeId: sources[0], condition: "winner" }
        : null,
      entrant2Source: sources[1]
        ? { sourceType: "set", typeId: sources[1], condition: "winner" }
        : null,
      slots: [],
    } as unknown as SetSnapshot);
    const columns = buildPositionedRoundColumns(buildRoundColumns([
      ...Array.from({ length: 4 }, (_, index) => makeSet(`l1-${index}`, -1)),
      makeSet("l2-0", -2, ["l1-0", "l1-1"]),
      makeSet("l2-1", -2, ["l1-2", "l1-3"]),
      makeSet("l3-0", -3, ["l2-0", "l2-1"]),
      makeSet("l4-skipped-source", -4, ["l2-0"]),
      makeSet("l4-adjacent-source", -4, ["l3-0"]),
    ]), "losers");
    const yBySetId = new Map(columns.flatMap((column) => column.positionedSets.map(({ set, y }) => [set.setId, y] as const)));

    expect(yBySetId.get("l4-skipped-source")).toBe(yBySetId.get("l2-0"));
    expect(yBySetId.get("l4-adjacent-source")).toBe(yBySetId.get("l3-0"));
  });

  it("promotes an older Losers source beside a source from the immediately preceding round", () => {
    const setIds = new Map([
      ["O", "16"], ["P", "17"], ["Q", "18"], ["R", "19"],
      ["S", "21"], ["T", "22"], ["U", "23"], ["V", "24"], ["W", "25"],
      ["A", "winner-a"], ["H", "winner-h"], ["I", "winner-i"],
      ["J", "winner-j"], ["K", "winner-k"],
    ]);
    const makeSet = (
      identifier: string,
      round: number,
      sources: Array<{ identifier: string; condition?: string }> = [],
    ): SetSnapshot => ({
      setId: setIds.get(identifier)!,
      identifier,
      fullRoundText: `Losers Round ${Math.abs(round)}`,
      round,
      entrant1Source: sources[0]
        ? { sourceType: "set", typeId: setIds.get(sources[0].identifier)!, condition: sources[0].condition ?? "winner" }
        : null,
      entrant2Source: sources[1]
        ? { sourceType: "set", typeId: setIds.get(sources[1].identifier)!, condition: sources[1].condition ?? "winner" }
        : null,
      slots: [],
    } as unknown as SetSnapshot);
    const columns = buildRoundColumns([
      makeSet("O", -1, [{ identifier: "A", condition: "loser" }, { identifier: "H", condition: "loser" }]),
      makeSet("P", -1),
      makeSet("Q", -1),
      makeSet("R", -1),
      makeSet("S", -2, [{ identifier: "P" }, { identifier: "I", condition: "loser" }]),
      makeSet("T", -2, [{ identifier: "Q" }, { identifier: "J", condition: "loser" }]),
      makeSet("U", -2, [{ identifier: "R" }, { identifier: "K", condition: "loser" }]),
      makeSet("V", -3, [{ identifier: "O" }, { identifier: "S" }]),
      makeSet("W", -3),
    ]);

    expect(columns.find((column) => column.sets.some((set) => set.identifier === "O"))).toMatchObject({
      title: "Losers Round 2",
      round: -2,
    });
    expect(columns.find((column) => column.round === -1)?.sets.map((set) => set.identifier)).toEqual(["P", "Q", "R"]);
    expect(columns.find((column) => column.round === -2)?.sets.map((set) => set.identifier)).toEqual(["O", "S", "T", "U"]);
    expect(columns.find((column) => column.round === -2)?.sets).toHaveLength(4);
    expect(columns.find((column) => column.round === -3)?.sets[0]?.entrant1Source?.typeId).toBe("16");

    const positioned = buildPositionedRoundColumns(columns, "losers", new Map([
      ["winner-a", 10], ["winner-h", 328], ["winner-i", 434],
      ["winner-j", 540], ["winner-k", 646],
    ]));
    const roundOneSetY = positioned.find((column) => column.round === -1)?.positionedSets
      .find(({ set }) => set.identifier === "R")?.y;
    const roundTwoSetY = positioned.find((column) => column.round === -2)?.positionedSets
      .find(({ set }) => set.identifier === "U")?.y;
    expect(roundTwoSetY).toBe(roundOneSetY);
  });

  it("anchors on the fullest Losers round without reversing source progression", () => {
    const createSet = (
      setId: string,
      round: number,
      sourceSetIds: string[] = [],
    ): SetSnapshot => ({
      setId,
      fullRoundText: `Losers Round ${Math.abs(round)}`,
      round,
      phaseName: "Bracket",
      phaseGroupName: "A",
      phaseOrder: 1,
      phaseGroupDisplayIdentifier: "A",
      state: 1,
      winnerId: null,
      entrant1Source: sourceSetIds[0]
        ? {
          typeId: sourceSetIds[0],
          resolvedSetId: sourceSetIds[0],
          condition: "winner",
          conditionString: null,
        }
        : null,
      entrant2Source: sourceSetIds[1]
        ? {
          typeId: sourceSetIds[1],
          resolvedSetId: sourceSetIds[1],
          condition: "winner",
          conditionString: null,
        }
        : null,
      slots: [],
    });
    const columns = buildPositionedRoundColumns(
      buildRoundColumns([
        createSet("AV-source-1", -1),
        createSet("AV-source-2", -1),
        createSet("round-two-1", -2, ["AV-source-1"]),
        createSet("round-two-2", -2),
        createSet("round-two-3", -2, ["AV-source-2"]),
        createSet("round-three-final", -3, ["round-two-1", "round-two-3"]),
      ]),
      "losers",
    );
    const roundOne = columns.find((column) => column.round === -1);
    const roundTwo = columns.find((column) => column.round === -2);
    const roundThree = columns.find((column) => column.round === -3);
    const yFor = (column: typeof columns[number] | undefined, setId: string) => (
      column?.positionedSets.find(({ set }) => set.setId === setId)?.y
    );

    expect(columns.map((column) => column.round)).toEqual([-3, -2, -1]);
    expect(roundTwo?.positionedSets.map(({ y }) => y)).toEqual([10, 116, 222]);
    expect(yFor(roundOne, "AV-source-1")).toBe(yFor(roundTwo, "round-two-1"));
    expect(yFor(roundOne, "AV-source-2")).toBe(yFor(roundTwo, "round-two-3"));
    expect(yFor(roundThree, "round-three-final")).toBe(116);
  });
});

describe("phase and pool selection", () => {
  const groups = [
    { key: "phase-a-pool-1", phaseName: "Phase A" },
    { key: "phase-b-pool-1", phaseName: "Phase B" },
    { key: "phase-a-pool-2", phaseName: "Phase A" },
  ] as PhasePoolGroup[];

  it("uses the first group phase when no phase is selected and returns no groups for an unknown phase", () => {
    expect(selectPhaseScopedPoolGroups(groups, "").map((group) => group.key)).toEqual([
      "phase-a-pool-1",
      "phase-a-pool-2",
    ]);
    expect(selectPhaseScopedPoolGroups(groups, "Unknown")).toEqual([]);
    expect(selectPhaseScopedPoolGroups([], "")).toEqual([]);
  });

  it("uses the first phase group when the selected pool key is empty or stale", () => {
    const phaseGroups = selectPhaseScopedPoolGroups(groups, "Phase A");
    expect(resolveSelectedPhasePoolGroup(phaseGroups, "")).toBe(phaseGroups[0]);
    expect(resolveSelectedPhasePoolGroup(phaseGroups, "stale-key")).toBe(phaseGroups[0]);
    expect(resolveSelectedPhasePoolGroup(phaseGroups, "phase-a-pool-2")).toBe(phaseGroups[1]);
    expect(resolveSelectedPhasePoolGroup([], "phase-a-pool-1")).toBeNull();
  });
});

describe("bracket zoom layout", () => {
  it("uses the existing vertical scale thresholds", () => {
    expect(getBracketVerticalLayoutScale(0.9)).toBe(1);
    expect(getBracketVerticalLayoutScale(0.89)).toBe(0.72);
    expect(getBracketVerticalLayoutScale(0.6)).toBe(0.72);
    expect(getBracketVerticalLayoutScale(0.59)).toBe(0.58);
  });

  it("scales column height and set positions without mutating sections", () => {
    const sections: BracketSectionForView[] = [{
      key: "winners",
      title: "Winners",
      setCount: 1,
      columns: [{
        key: "round-1",
        title: "Round 1",
        round: 1,
        positionedSets: [{ set: { setId: "set-1" } as SetSnapshot, y: 20 }],
        height: 100,
        hidden: false,
      }],
    }];

    const scaled = scaleBracketSectionsForZoom(sections, 0.5);

    expect(scaled[0].columns[0]).toMatchObject({
      height: 50,
      positionedSets: [{ y: 10 }],
    });
    expect(sections[0].columns[0]).toMatchObject({
      height: 100,
      positionedSets: [{ y: 20 }],
    });
  });
});