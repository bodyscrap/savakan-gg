import {
  grandFinalWinnerIsFromLosersSide,
  isCompletedSet,
  isGrandFinalResetSet,
  isGrandFinalText,
  isInactiveGrandFinalReset,
  isLosersBracketSet,
  type EventSnapshot,
  type PhasePoolGroup,
} from "./bracketDisplay";
import {
  compareRoundRobinTieBreakRule,
  getBracketProgressionModel,
  type SetSnapshot,
} from "./bracketProgression";
import { buildRoundRobinBoardData } from "./roundRobinBoardBuilder";
import { isConfirmedSetResult } from "./setResultDrafts";
import type { LocalSetResultMeta } from "./tournamentWorkspaceRepository";

export type EventResultPlacement = {
  rank: number;
  entrantId: string;
  entrantName: string;
};

export type EventResult = {
  phaseName: string;
  completed: boolean;
  placements: EventResultPlacement[];
};

type PendingResults = Map<string, LocalSetResultMeta>;
type Terminal = { side: number; round: number; won: number };

const PLACEMENT_MATCH_PATTERN = /\d+(st|nd|rd|th)\s+place|位決定/i;
const NO_TERMINAL: Terminal = { side: -1, round: 0, won: 0 };

function resolveWinnerId(set: SetSnapshot, pendingResultBySetId: PendingResults): string | null {
  if (set.winnerId) {
    return set.winnerId;
  }
  const pending = pendingResultBySetId.get(set.setId);
  return pending && isConfirmedSetResult(pending) && pending.winnerId.trim() !== ""
    ? pending.winnerId
    : null;
}

function resolveFinalPhasePoolGroup(
  phasePoolGroups: PhasePoolGroup[],
  phaseNames: string[],
): PhasePoolGroup | null {
  const finalPhaseName = phaseNames[phaseNames.length - 1];
  const groups = phasePoolGroups.filter((group) => group.phaseName === finalPhaseName);
  if (groups.length !== 1 || getBracketProgressionModel(groups[0].bracketType) === "first_to_n_wins") {
    return null;
  }
  return groups[0];
}

function rankRoundRobin(
  event: EventSnapshot,
  group: PhasePoolGroup,
  pendingResultBySetId: PendingResults,
): EventResultPlacement[] | null {
  if (group.sets.some((set) =>
    !set.isBye && !isCompletedSet(set) && resolveWinnerId(set, pendingResultBySetId) === null)) {
    return null;
  }

  const board = buildRoundRobinBoardData({
    event,
    phasePoolGroup: group,
    pendingResultBySetId,
    interimScoreDraftsBySetId: {},
  });
  const standings = board.standings.filter((standing) => !standing.isPlaceholder);
  let rank = 0;
  return standings.map((standing, index) => {
    const previous = standings[index - 1];
    if (!previous
      || board.tieBreakRules.some((rule) => compareRoundRobinTieBreakRule(previous, standing, rule) !== 0)) {
      rank = index + 1;
    }
    return { rank, entrantId: standing.entrantId, entrantName: standing.entrantName };
  });
}

function rankElimination(
  event: EventSnapshot,
  group: PhasePoolGroup,
  pendingResultBySetId: PendingResults,
): EventResultPlacement[] | null {
  const groupSetIds = new Set(group.sets.map((set) => set.setId));
  const poolSets = event.sets.filter((set) =>
    groupSetIds.has(set.setId)
    || (group.phaseGroupId !== null && set.phaseGroupId === group.phaseGroupId));
  const winnerIdBySetId = new Map(
    poolSets.map((set) => [set.setId, resolveWinnerId(set, pendingResultBySetId)]),
  );

  if (group.sets.some((set) =>
    !set.isBye && !winnerIdBySetId.get(set.setId) && !isInactiveGrandFinalReset(set, event))) {
    return null;
  }

  // A reset is still owed when the losers-side finalist won the grand final.
  const grandFinal = poolSets.find((set) =>
    isGrandFinalText(set.fullRoundText) && !isGrandFinalResetSet(set) && winnerIdBySetId.get(set.setId));
  const resetEnabled = event.phaseGroups
    ?.find((phaseGroup) => phaseGroup.phaseGroupId === group.phaseGroupId)?.grandFinalReset !== false;
  if (grandFinal
    && resetEnabled
    && grandFinalWinnerIsFromLosersSide(
      event,
      { ...grandFinal, winnerId: winnerIdBySetId.get(grandFinal.setId) ?? null },
    )
    && !poolSets.some((set) => isGrandFinalResetSet(set) && winnerIdBySetId.get(set.setId))) {
    return null;
  }

  const names = new Map<string, string>();
  const terminals = new Map<string, Terminal>();
  const placementMatches: Array<{ winnerId: string; loserId: string }> = [];
  for (const set of poolSets) {
    const entrantIds: string[] = [];
    for (const slot of set.slots) {
      if (slot.entrantId === null) {
        continue;
      }
      entrantIds.push(slot.entrantId);
      if (!names.has(slot.entrantId)) {
        names.set(slot.entrantId, slot.entrantName);
      }
    }

    const winnerId = winnerIdBySetId.get(set.setId);
    if (!winnerId || entrantIds.length < 2) {
      continue;
    }
    if (PLACEMENT_MATCH_PATTERN.test(set.fullRoundText)) {
      for (const entrantId of entrantIds) {
        if (entrantId !== winnerId) {
          placementMatches.push({ winnerId, loserId: entrantId });
        }
      }
      continue;
    }

    // Orders one entrant's own path: winners rounds, losers rounds, grand final, reset.
    const side = isGrandFinalText(set.fullRoundText)
      ? (isGrandFinalResetSet(set) ? 3 : 2)
      : isLosersBracketSet(set) ? 1 : 0;
    const round = Math.abs(set.round ?? 0);
    for (const entrantId of entrantIds) {
      const current = terminals.get(entrantId);
      if (!current || side > current.side || (side === current.side && round > current.round)) {
        terminals.set(entrantId, { side, round, won: entrantId === winnerId ? 1 : 0 });
      }
    }
  }

  const entrantIds = [...names.keys()];
  const terminalOf = (entrantId: string) => terminals.get(entrantId) ?? NO_TERMINAL;
  const isBetter = (left: Terminal, right: Terminal) =>
    (left.side - right.side || left.round - right.round || left.won - right.won) > 0;
  const rankByEntrantId = new Map(entrantIds.map((entrantId) => [
    entrantId,
    1 + entrantIds.filter((other) => isBetter(terminalOf(other), terminalOf(entrantId))).length,
  ]));
  for (const { winnerId, loserId } of placementMatches) {
    const loserRank = rankByEntrantId.get(loserId);
    if (loserRank !== undefined && loserRank === rankByEntrantId.get(winnerId)) {
      rankByEntrantId.set(loserId, loserRank + 1);
    }
  }

  return entrantIds
    .map((entrantId) => ({
      rank: rankByEntrantId.get(entrantId) ?? entrantIds.length,
      entrantId,
      entrantName: names.get(entrantId) ?? "",
    }))
    .sort((left, right) => left.rank - right.rank);
}

export function buildEventResult(input: {
  event: EventSnapshot | null;
  phasePoolGroups: PhasePoolGroup[];
  phaseNames: string[];
  pendingResultBySetId: PendingResults;
}): EventResult | null {
  const group = resolveFinalPhasePoolGroup(input.phasePoolGroups, input.phaseNames);
  if (!input.event || !group) {
    return null;
  }

  const placements = getBracketProgressionModel(group.bracketType) === "round_robin"
    ? rankRoundRobin(input.event, group, input.pendingResultBySetId)
    : rankElimination(input.event, group, input.pendingResultBySetId);
  return {
    phaseName: group.phaseName,
    completed: placements !== null,
    placements: placements ?? [],
  };
}
