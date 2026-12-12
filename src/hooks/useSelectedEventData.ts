import { useEffect, useMemo, useState } from "react";
import { isDisplayableSet } from "../domain/bracketDisplay";
import { createSetEntrantResolver, type SetSnapshot } from "../domain/bracketProgression";
import { isConfirmedSetResult, resolveSetSlotSideLabel } from "../domain/setResultDrafts";
import type {
  LocalGrandFinalResetResultMeta,
  LocalSetResultMeta,
  PlaySide,
  TournamentWorkspace,
} from "../domain/tournamentWorkspaceRepository";

// Stable references keep dependent memos from recomputing on every render.
const NO_PENDING_SET_RESULTS: LocalSetResultMeta[] = [];
const NO_PENDING_GRAND_FINAL_RESET_RESULTS: LocalGrandFinalResetResultMeta[] = [];

export function useSelectedEventData(
  workspace: TournamentWorkspace | null,
  selectedEventId: string,
) {
  const [eventAliasDraft, setEventAliasDraft] = useState("");
  const snapshot = workspace?.snapshot ?? null;
  const localMeta = workspace?.localMeta ?? null;
  const pendingSetResults = localMeta?.pendingSetResults ?? NO_PENDING_SET_RESULTS;
  const pendingGrandFinalResetResults = localMeta?.pendingGrandFinalResetResults
    ?? NO_PENDING_GRAND_FINAL_RESET_RESULTS;
  const confirmedSetResults = pendingSetResults.filter((result) => isConfirmedSetResult(result));
  const draftSetResults = pendingSetResults.filter((result) => !isConfirmedSetResult(result));
  const confirmedGrandFinalResetResults = pendingGrandFinalResetResults.filter((result) => isConfirmedSetResult(result));
  const draftGrandFinalResetResults = pendingGrandFinalResetResults.filter((result) => !isConfirmedSetResult(result));
  const confirmedReportableCount = confirmedSetResults.length + confirmedGrandFinalResetResults.length;
  const draftPendingCount = draftSetResults.length + draftGrandFinalResetResults.length;

  const setPlaySideMap = useMemo(() => {
    const map = new Map<string, PlaySide>();
    for (const item of localMeta?.setPlaySides ?? []) {
      map.set(`${item.setId}:${item.entrantId}`, item.playSide);
    }
    return map;
  }, [localMeta?.setPlaySides]);

  function getSetSlotSide(setId: string, entrantId: string | null): PlaySide | "" {
    if (!entrantId) {
      return "";
    }

    return setPlaySideMap.get(`${setId}:${entrantId}`) ?? "";
  }

  function getSetSlotSideLabel(
    setId: string,
    entrantId: string | null,
    options?: { fallbackBySlotIndex?: number; finishedSet?: boolean; matchupReady?: boolean },
  ): string {
    return resolveSetSlotSideLabel(entrantId, getSetSlotSide(setId, entrantId), options);
  }

  const allSets = useMemo<Array<{ eventName: string; set: SetSnapshot }>>(() => {
    if (!snapshot) {
      return [];
    }

    return snapshot.events.flatMap((event) =>
      event.sets
        .filter((set) => isDisplayableSet(set, event))
        .map((set) => ({ eventName: event.name, set })),
    );
  }, [snapshot]);

  const selectedEvent = useMemo(() => {
    if (!snapshot || snapshot.events.length === 0 || selectedEventId === "") {
      return null;
    }

    return snapshot.events.find((event) => event.eventId === selectedEventId) ?? null;
  }, [snapshot, selectedEventId]);

  const resolvedEventSetsById = useMemo(() => {
    if (!selectedEvent) {
      return new Map<string, SetSnapshot>();
    }

    const resolveSetEntrants = createSetEntrantResolver(
      selectedEvent.sets,
      selectedEvent.phaseGroups ?? [],
    );
    return new Map(selectedEvent.sets.map((set) => [set.setId, resolveSetEntrants(set)]));
  }, [selectedEvent]);

  const selectedEventMeta = useMemo(() => {
    if (!localMeta || !selectedEvent) {
      return null;
    }

    return localMeta.events.find((event) => event.eventId === selectedEvent.eventId) ?? null;
  }, [localMeta, selectedEvent]);

  useEffect(() => {
    setEventAliasDraft(selectedEventMeta?.eventAlias?.trim() ?? "");
  }, [selectedEventMeta]);

  return {
    snapshot,
    pendingSetResults,
    pendingGrandFinalResetResults,
    confirmedReportableCount,
    draftPendingCount,
    setPlaySideMap,
    getSetSlotSide,
    getSetSlotSideLabel,
    allSets,
    selectedEvent,
    resolvedEventSetsById,
    selectedEventMeta,
    eventAliasDraft,
    setEventAliasDraft,
  };
}