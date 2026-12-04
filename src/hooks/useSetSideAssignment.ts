import { t } from "../i18n";
import { useEffect, useRef } from "react";
import {
  isCompletedSet,
  isMatchupReady,
  type FirstToNWinsPhaseSnapshot,
  type EventSnapshot,
} from "../domain/bracketDisplay";
import {
  oppositePlaySide,
  resolveSideDecisionMethod,
  resolveSidesByDecisionMethod,
  type EventManagementSetting,
} from "../domain/eventManagement";
import type { SetSlot, SetSnapshot } from "../domain/bracketProgression";
import { toApiSlug } from "../domain/slugUtils";
import type { PlaySide } from "./useTournamentWorkspace";
import type { MatchSideDraftSavePlan } from "../domain/matchSideDrafts";

type SaveSetPlaySideOptions = {
  silent?: boolean;
  manageBusy?: boolean;
};

type SideAssignmentUpdate = {
  setSnapshot: SetSnapshot;
  upperEntrantId: string;
  upperSide: PlaySide | "";
};

type UseSetSideAssignmentOptions = {
  slug: string;
  selectedEvent: EventSnapshot | null;
  resolvedEventSetsById: Map<string, SetSnapshot>;
  setPlaySideMap: Map<string, PlaySide>;
  selectedEventSettingKey: string;
  sideDecisionMethod: EventManagementSetting["sideDecisionMethod"];
  eventMgmtSettings: Record<string, EventManagementSetting>;
  saveLocalSetPlaySide: (input: {
    slug: string;
    eventId: string;
    setId: string;
    entrantId: string;
    opponentEntrantId: string | null;
    playSide: PlaySide | null;
  }) => Promise<unknown>;
  resolveMatchSideDraftSavePlan: (
    set: SetSnapshot,
    sideDrafts: Record<string, PlaySide | "">,
  ) => MatchSideDraftSavePlan | null;
  syncOverlayScores: (
    set: SetSnapshot,
    slotScores: Array<{ entrantId: string; score: number }>,
    sideOverrides?: Record<string, PlaySide | "">,
  ) => Promise<void>;
  setBusy: (busy: boolean) => void;
  setError: (error: string) => void;
  setMessage: (message: string) => void;
};

function orderedPhaseGroupSets(
  event: EventSnapshot,
  phaseGroupId: string,
  resolvedEventSetsById: Map<string, SetSnapshot>,
): SetSnapshot[] {
  return event.sets
    .filter((set) => set.phaseGroupId === phaseGroupId)
    .map((set) => resolvedEventSetsById.get(set.setId) ?? set)
    .sort((left, right) => {
      const leftOrder = Number(left.identifier);
      const rightOrder = Number(right.identifier);
      const safeLeft = Number.isSafeInteger(leftOrder) && leftOrder > 0 ? leftOrder : Number.MAX_SAFE_INTEGER;
      const safeRight = Number.isSafeInteger(rightOrder) && rightOrder > 0 ? rightOrder : Number.MAX_SAFE_INTEGER;
      return safeLeft - safeRight || left.setId.localeCompare(right.setId);
    });
}

function resolvePlayableFirstToNSet(
  sets: SetSnapshot[],
  settings: FirstToNWinsPhaseSnapshot,
): { set: SetSnapshot; previousSet: SetSnapshot | null } | null {
  const nextIndex = sets.findIndex((set) => !isCompletedSet(set));
  if (nextIndex < 0) {
    return null;
  }

  let playerOneWins = 0;
  let playerTwoWins = 0;
  for (const set of sets.slice(0, nextIndex)) {
    if (set.winnerId === settings.playerOneEntrantId) {
      playerOneWins += 1;
    } else if (set.winnerId) {
      playerTwoWins += 1;
    } else if (settings.drawCountsAsWin && isCompletedSet(set)) {
      playerOneWins += 1;
      playerTwoWins += 1;
    }

    const winnerDecided = (playerOneWins >= settings.winsRequired && playerOneWins > playerTwoWins)
      || (playerTwoWins >= settings.winsRequired && playerTwoWins > playerOneWins);
    if (winnerDecided && !settings.playAllMatches) {
      return null;
    }
  }

  return {
    set: sets[nextIndex],
    previousSet: nextIndex > 0 ? sets[nextIndex - 1] : null,
  };
}

function resolveFirstToNUpperSide(
  set: SetSnapshot,
  previousSet: SetSnapshot | null,
  settings: FirstToNWinsPhaseSnapshot,
  setPlaySideMap: Map<string, PlaySide>,
): PlaySide {
  const players = set.slots.filter((slot) => slot.entrantId !== null);
  const upperEntrantId = players[0]?.entrantId;
  if (!upperEntrantId) {
    return "1P";
  }

  let playerOneSide: PlaySide = "1P";
  if (previousSet) {
    const storedPlayerOneSide = setPlaySideMap.get(
      `${previousSet.setId}:${settings.playerOneEntrantId}`,
    );
    const previousPlayerTwoId = previousSet.slots
      .map((slot) => slot.entrantId)
      .find((entrantId) => entrantId && entrantId !== settings.playerOneEntrantId);
    const storedPlayerTwoSide = previousPlayerTwoId
      ? setPlaySideMap.get(`${previousSet.setId}:${previousPlayerTwoId}`)
      : undefined;
    playerOneSide = storedPlayerOneSide
      ?? (storedPlayerTwoSide ? oppositePlaySide(storedPlayerTwoSide) : "1P");
  }

  return upperEntrantId === settings.playerOneEntrantId
    ? playerOneSide
    : oppositePlaySide(playerOneSide);
}

export function useSetSideAssignment({
  slug,
  selectedEvent,
  resolvedEventSetsById,
  setPlaySideMap,
  selectedEventSettingKey,
  sideDecisionMethod,
  eventMgmtSettings,
  saveLocalSetPlaySide,
  resolveMatchSideDraftSavePlan,
  syncOverlayScores,
  setBusy,
  setError,
  setMessage,
}: UseSetSideAssignmentOptions) {
  const autoAssigningSidesRef = useRef(false);
  const standbyReadinessRef = useRef<Record<string, string>>({});

  async function saveSetPlaySide(
    eventSnapshot: EventSnapshot,
    setSnapshot: SetSnapshot,
    entrantId: string,
    playSide: PlaySide | "",
    options?: SaveSetPlaySideOptions,
  ) {
    const silent = options?.silent ?? true;
    const manageBusy = options?.manageBusy ?? true;

    if (manageBusy) {
      setBusy(true);
    }
    setError("");
    if (!silent) {
      setMessage("");
    }

    try {
      await saveLocalSetPlaySide({
        slug: toApiSlug(slug),
        eventId: eventSnapshot.eventId,
        setId: setSnapshot.setId,
        entrantId,
        opponentEntrantId: setSnapshot.slots
          .map((slot) => slot.entrantId)
          .find((candidate) => candidate && candidate !== entrantId) ?? null,
        playSide: playSide === "" ? null : playSide,
      });

      if (!silent) {
        setMessage(t("setサイドを保存しました。"));
      }
    } catch (err) {
      const errorMessage = String(err);
      const isTransientSideAssignmentError = errorMessage.includes("対戦カードが確定していないsetはサイド設定できません");
      if (!silent || !isTransientSideAssignmentError) {
        setError(errorMessage);
        throw err;
      }
    } finally {
      if (manageBusy) {
        setBusy(false);
      }
    }
  }

  async function saveMatchSideDraftsForResult(
    eventSnapshot: EventSnapshot,
    set: SetSnapshot,
    sideDrafts: Record<string, PlaySide | "">,
  ) {
    const savePlan = resolveMatchSideDraftSavePlan(set, sideDrafts);
    if (!savePlan) {
      return;
    }

    if (savePlan.sidesChanged) {
      await saveSetPlaySide(
        eventSnapshot,
        set,
        savePlan.upperEntrantId,
        savePlan.sideOverrides[savePlan.upperEntrantId],
        { silent: true, manageBusy: false },
      );

      const currentScores = set.slots
        .filter((slot): slot is SetSlot & { entrantId: string } => slot.entrantId !== null)
        .map((slot) => ({ entrantId: slot.entrantId, score: slot.score ?? 0 }));
      await syncOverlayScores(set, currentScores, savePlan.sideOverrides);
    }

    return savePlan.sideOverrides;
  }

  const saveSetPlaySideRef = useRef(saveSetPlaySide);
  saveSetPlaySideRef.current = saveSetPlaySide;

  async function saveSideAssignmentUpdates(
    eventSnapshot: EventSnapshot,
    updates: SideAssignmentUpdate[],
  ) {
    for (const update of updates) {
      await saveSetPlaySideRef.current(
        eventSnapshot,
        update.setSnapshot,
        update.upperEntrantId,
        update.upperSide,
        { silent: true, manageBusy: false },
      );
    }
  }

  function getConfiguredSideDecisionMethod(): EventManagementSetting["sideDecisionMethod"] {
    if (selectedEventSettingKey === "") {
      return "upper_1p";
    }

    return resolveSideDecisionMethod(eventMgmtSettings[selectedEventSettingKey]?.sideDecisionMethod);
  }

  useEffect(() => {
    if (!selectedEvent) {
      standbyReadinessRef.current = {};
      return;
    }

    if (autoAssigningSidesRef.current) {
      return;
    }

    const previousReadiness = standbyReadinessRef.current;
    const nextReadiness: Record<string, string> = {};
    const updates: Array<{ setSnapshot: SetSnapshot; upperEntrantId: string; upperSide: PlaySide | "" }> = [];
    const firstToNGroups = new Map<string, FirstToNWinsPhaseSnapshot>();
    for (const group of selectedEvent.phaseGroups ?? []) {
      if (group.phaseGroupId && group.firstToNWins) {
        firstToNGroups.set(group.phaseGroupId, group.firstToNWins);
      }
    }
    const playableFirstToNSets = new Map(
      [...firstToNGroups].map(([phaseGroupId, settings]) => [
        phaseGroupId,
        resolvePlayableFirstToNSet(
          orderedPhaseGroupSets(selectedEvent, phaseGroupId, resolvedEventSetsById),
          settings,
        ),
      ]),
    );

    for (const set of selectedEvent.sets.map((candidate) =>
      resolvedEventSetsById.get(candidate.setId) ?? candidate,
    )) {
      const isReadyForAutoAssign = !isCompletedSet(set) && isMatchupReady(set);
      const slots = set.slots.filter((slot) => slot.entrantId !== null);
      const upperId = slots[0]?.entrantId ?? "";
      const lowerId = slots[1]?.entrantId ?? "";
      const phaseGroupId = set.phaseGroupId ?? "";
      const firstToNSettings = firstToNGroups.get(phaseGroupId);
      const playableFirstToN = playableFirstToNSets.get(phaseGroupId) ?? null;
      if (firstToNSettings) {
        const upperCurrent = upperId
          ? setPlaySideMap.get(`${set.setId}:${upperId}`) ?? ""
          : "";
        const lowerCurrent = lowerId
          ? setPlaySideMap.get(`${set.setId}:${lowerId}`) ?? ""
          : "";
        if (playableFirstToN?.set.setId !== set.setId) {
          nextReadiness[set.setId] = "";
          if (isReadyForAutoAssign && upperId && lowerId && (upperCurrent !== "" || lowerCurrent !== "")) {
            updates.push({ setSnapshot: set, upperEntrantId: upperId, upperSide: "" });
          }
          continue;
        }

        const readinessKey = isReadyForAutoAssign && upperId && lowerId
          ? `${upperId}:${lowerId}`
          : "";
        nextReadiness[set.setId] = readinessKey;
        if (!isReadyForAutoAssign || !upperId || !lowerId) {
          continue;
        }

        const expectedUpperSide = resolveFirstToNUpperSide(
          set,
          playableFirstToN.previousSet,
          firstToNSettings,
          setPlaySideMap,
        );
        const expectedLowerSide = oppositePlaySide(expectedUpperSide);
        if (upperCurrent !== expectedUpperSide || lowerCurrent !== expectedLowerSide) {
          updates.push({ setSnapshot: set, upperEntrantId: upperId, upperSide: expectedUpperSide });
        }
        continue;
      }

      const readinessKey = isReadyForAutoAssign && upperId !== "" && lowerId !== ""
        ? `${upperId}:${lowerId}`
        : "";
      nextReadiness[set.setId] = readinessKey;

      const previousReadinessKey = previousReadiness[set.setId] ?? "";
      if (!isReadyForAutoAssign || readinessKey === "") {
        continue;
      }

      if (slots.length < 2 || !upperId || !lowerId) {
        continue;
      }

      const upperCurrent: PlaySide | "" = setPlaySideMap.get(`${set.setId}:${upperId}`) ?? "";
      const lowerCurrent: PlaySide | "" = setPlaySideMap.get(`${set.setId}:${lowerId}`) ?? "";
      const hasInvalidPair = (upperCurrent === "") !== (lowerCurrent === "")
        || (upperCurrent !== "" && lowerCurrent !== "" && upperCurrent === lowerCurrent);
      if (previousReadinessKey === readinessKey && !hasInvalidPair) {
        continue;
      }

      let upperSide: PlaySide | "" = upperCurrent;
      let lowerSide: PlaySide | "" = lowerCurrent;

      if (upperSide !== "" && lowerSide !== "") {
        if (upperSide !== lowerSide) {
          continue;
        }

        const decided = resolveSidesByDecisionMethod(set.setId, getConfiguredSideDecisionMethod());
        upperSide = decided.upperSide;
        lowerSide = decided.lowerSide;
      }

      if (upperSide !== "" && lowerSide === "") {
        lowerSide = oppositePlaySide(upperSide);
      } else if (lowerSide !== "" && upperSide === "") {
        upperSide = oppositePlaySide(lowerSide);
      } else {
        const decided = resolveSidesByDecisionMethod(set.setId, getConfiguredSideDecisionMethod());
        upperSide = decided.upperSide;
        lowerSide = decided.lowerSide;
      }

      if (upperCurrent !== upperSide || lowerCurrent !== lowerSide) {
        updates.push({ setSnapshot: set, upperEntrantId: upperId, upperSide });
      }
    }

    standbyReadinessRef.current = nextReadiness;

    if (updates.length === 0) {
      return;
    }

    autoAssigningSidesRef.current = true;
    void (async () => {
      try {
        await saveSideAssignmentUpdates(selectedEvent, updates);
      } finally {
        autoAssigningSidesRef.current = false;
      }
    })();
  }, [selectedEvent, resolvedEventSetsById, setPlaySideMap, sideDecisionMethod, eventMgmtSettings, selectedEventSettingKey]);

  async function applySideDecisionMethodToAllUnconfirmedSets() {
    if (!selectedEvent) {
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");

    try {
      const method = getConfiguredSideDecisionMethod();
      const updates: Array<{ setSnapshot: SetSnapshot; upperEntrantId: string; upperSide: PlaySide }> = [];

      for (const set of selectedEvent.sets.map((candidate) =>
        resolvedEventSetsById.get(candidate.setId) ?? candidate,
      )) {
        if (isCompletedSet(set) || !isMatchupReady(set)) {
          continue;
        }

        const slots = set.slots.filter((slot) => slot.entrantId !== null);
        if (slots.length < 2) {
          continue;
        }

        const upperId = slots[0].entrantId;
        const lowerId = slots[1].entrantId;
        if (!upperId || !lowerId) {
          continue;
        }

        const firstToNSettings = selectedEvent.phaseGroups?.find(
          (group) => group.phaseGroupId === set.phaseGroupId,
        )?.firstToNWins;
        let upperSide: PlaySide;
        if (firstToNSettings && set.phaseGroupId) {
          const playableSet = resolvePlayableFirstToNSet(
            orderedPhaseGroupSets(selectedEvent, set.phaseGroupId, resolvedEventSetsById),
            firstToNSettings,
          );
          if (!playableSet || playableSet.set.setId !== set.setId) {
            continue;
          }
          upperSide = resolveFirstToNUpperSide(
            set,
            playableSet.previousSet,
            firstToNSettings,
            setPlaySideMap,
          );
        } else {
          upperSide = resolveSidesByDecisionMethod(set.setId, method).upperSide;
        }
        const upperCurrent = setPlaySideMap.get(`${set.setId}:${upperId}`) ?? "";
        const lowerCurrent = setPlaySideMap.get(`${set.setId}:${lowerId}`) ?? "";

        if (upperCurrent !== upperSide || lowerCurrent !== oppositePlaySide(upperSide)) {
          updates.push({ setSnapshot: set, upperEntrantId: upperId, upperSide });
        }
      }

      if (updates.length === 0) {
        setMessage(t("適用対象の未確定試合はありませんでした。"));
        return;
      }

      autoAssigningSidesRef.current = true;
      try {
        await saveSideAssignmentUpdates(selectedEvent, updates);
      } finally {
        autoAssigningSidesRef.current = false;
      }

      const affectedSetCount = new Set(updates.map((update) => update.setSnapshot.setId)).size;
      setMessage(t("未確定試合 {p0} 件に 1P/2P 決定方法を適用しました。", { p0: affectedSetCount }));
    } catch (err) {
      setError(String(err));
    } finally {
      autoAssigningSidesRef.current = false;
      setBusy(false);
    }
  }

  return {
    applySideDecisionMethodToAllUnconfirmedSets,
    saveSetPlaySide,
    saveMatchSideDraftsForResult,
  };
}