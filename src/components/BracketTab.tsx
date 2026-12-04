import { t } from "../i18n";
import { useEffect, useRef, type CSSProperties, type MouseEvent } from "react";
import type {
  RoundRobinStanding,
  RoundRobinTieBreakRule,
  SetSnapshot,
} from "../domain/bracketProgression";
import type { PhasePoolGroup } from "../domain/bracketDisplay";
import type { PhaseGroupExternalEditor } from "../domain/tournamentWorkspaceRepository";
import { EliminationBracket, type EliminationBracketSectionView } from "./EliminationBracket";
import { getBracketProgressionModel } from "../domain/bracketProgression";
import { RoundRobinBracket } from "./RoundRobinBracket";
import { FirstToNWinsBracket } from "./FirstToNWinsBracket";
import type { RoundRobinMatrixRowView } from "./RoundRobinMatrix";
import type { FeatureMessage } from "../domain/messages";
import { PlayerSeedSwapToggle, type PlayerSeedSwapControls } from "./PlayerSeedSwap";
import { BracketResult, type BracketResultProps } from "./BracketResult";

const RESULT_PHASE_VALUE = "__result__";

type RoundRobinDiagnostics = {
  candidateSetCount: number;
  twoSlotSetCount: number;
  resolvedSetCount: number;
  registeredSetCount: number;
  unresolvedSetIds: string[];
  unresolvedSetReasons: string[];
};

type RoundRobinView = {
  entrantNames: string[];
  rows: RoundRobinMatrixRowView[];
  standings: RoundRobinStanding[];
  tieBreakRules: RoundRobinTieBreakRule[];
  qualifyingCount: number;
  diagnostics: RoundRobinDiagnostics;
};

type BracketTabProps = {
  seedSwap?: PlayerSeedSwapControls;
  busy: boolean;
  draftPendingCount: number;
  confirmedReportableCount: number;
  hasUnreportedSeedShuffle: boolean;
  seedStatusLoading: boolean;
  seedSnapshotRefreshRequired: boolean;
  hasSnapshot: boolean;
  tournamentName: string;
  eventAlias: string;
  eventName: string;
  phaseNames: string[];
  selectedPhaseName: string;
  onPhaseNameChange: (phaseName: string) => void;
  result: Omit<BracketResultProps, "aliasNamesByEntrantId" | "useAliasName"> | null;
  resultSelected: boolean;
  onResultSelectedChange: (selected: boolean) => void;
  phaseScopedPoolGroups: PhasePoolGroup[];
  selectedPhasePoolGroup: PhasePoolGroup | null;
  selectedPoolScoreEditLocked: boolean;
  selectedPoolExternalScoreBroadcastEnabled: boolean;
  externalEditor: PhaseGroupExternalEditor | null;
  externalRequest: FeatureMessage | null;
  dqRequests: FeatureMessage[];
  pendingDqPoolIds: string[];
  onProcessDqRequest: (message: FeatureMessage) => void;
  onDiscardDqRequest: (message: FeatureMessage) => void;
  dqRequestBusy: boolean;
  pendingExternalRequestPoolIds: string[];
  canAcceptExternalRequest: boolean;
  canRespondExternalRequest: boolean;
  onAcceptExternalRequest: () => void;
  onRejectExternalRequest: () => void;
  canSyncExternalEditor: boolean;
  onSyncExternalEditor: () => void;
  canRequestExternalEditor: boolean;
  onRequestExternalEditor: () => void;
  onPhasePoolChange: (key: string) => void;
  onSelectedPoolScoreEditLockChange: (locked: boolean) => void;
  onSelectedPoolExternalScoreBroadcastChange: (enabled: boolean) => void;
  onClearSelectedPoolExternalEditor: () => void;
  bracketScaleStyle: CSSProperties;
  bracketZoomLevel: number;
  bracketZoomLevels: readonly number[];
  onBracketZoomChange: (value: string) => void;
  canOpenMobileInput: boolean;
  onOpenMobileInput: () => void;
  canRestore: boolean;
  onOpenRestore: () => void;
  canReport: boolean;
  onReport: () => void;
  roundRobin: RoundRobinView;
  firstToNWinsAllSets: SetSnapshot[];
  aliasNamesByEntrantId?: Record<string, string | undefined>;
  useAliasName?: boolean;
  activeOverlaySetId: string | null;
  onUpdateStreamStart: () => void;
  directWinSetIds: ReadonlySet<string>;
  getSetSlotSide: (setId: string, entrantId: string) => "1P" | "2P" | "";
  eliminationSections: EliminationBracketSectionView[];
  onRoundRobinMatchClick: (set: SetSnapshot, event: MouseEvent<HTMLButtonElement>) => void;
  onEliminationSetActivate: (set: SetSnapshot, event: MouseEvent<HTMLElement>) => void;
  onOpenSet: (set: SetSnapshot) => void;
};

export function BracketTab({
  busy,
  draftPendingCount,
  confirmedReportableCount,
  hasUnreportedSeedShuffle,
  seedStatusLoading,
  seedSnapshotRefreshRequired,
  hasSnapshot,
  tournamentName,
  eventAlias,
  eventName,
  phaseNames,
  selectedPhaseName,
  onPhaseNameChange,
  result,
  resultSelected,
  onResultSelectedChange,
  phaseScopedPoolGroups,
  selectedPhasePoolGroup,
  selectedPoolScoreEditLocked,
  selectedPoolExternalScoreBroadcastEnabled,
  externalEditor,
  externalRequest,
  dqRequests,
  pendingDqPoolIds,
  onProcessDqRequest,
  onDiscardDqRequest,
  dqRequestBusy,
  pendingExternalRequestPoolIds,
  canAcceptExternalRequest,
  canRespondExternalRequest,
  onAcceptExternalRequest,
  onRejectExternalRequest,
  canSyncExternalEditor,
  onSyncExternalEditor,
  canRequestExternalEditor,
  onRequestExternalEditor,
  onPhasePoolChange,
  onSelectedPoolScoreEditLockChange,
  onSelectedPoolExternalScoreBroadcastChange,
  onClearSelectedPoolExternalEditor,
  bracketScaleStyle,
  bracketZoomLevel,
  bracketZoomLevels,
  onBracketZoomChange,
  canOpenMobileInput,
  onOpenMobileInput,
  canRestore,
  onOpenRestore,
  canReport,
  onReport,
  roundRobin,
  firstToNWinsAllSets,
  aliasNamesByEntrantId,
  useAliasName,
  activeOverlaySetId,
  onUpdateStreamStart,
  directWinSetIds,
  getSetSlotSide,
  eliminationSections,
  onRoundRobinMatchClick,
  onEliminationSetActivate,
  onOpenSet,
  seedSwap,
}: BracketTabProps) {
  const bracketWheelRef = useRef<HTMLDivElement>(null);
  const selectedBracketModel = selectedPhasePoolGroup
    ? getBracketProgressionModel(selectedPhasePoolGroup.bracketType)
    : null;
  const showResult = resultSelected && result !== null;

  useEffect(() => {
    const phaseGroup = bracketWheelRef.current;
    if (!phaseGroup) return;

    const handleWheel = (event: WheelEvent) => {
      if (
        !event.ctrlKey
        || event.deltaY === 0
        || bracketZoomLevels.length === 0
        || !(event.target instanceof Element)
        || !event.target.closest(".bracket-board, .round-robin-board, .first-to-n-wins-board")
      ) return;
      event.preventDefault();

      const currentIndex = bracketZoomLevels.findIndex((level) => level === bracketZoomLevel);
      const nextIndex = Math.max(
        0,
        Math.min(
          bracketZoomLevels.length - 1,
          (currentIndex < 0 ? 0 : currentIndex) + (event.deltaY > 0 ? 1 : -1),
        ),
      );
      onBracketZoomChange(String(bracketZoomLevels[nextIndex]));
    };

    phaseGroup.addEventListener("wheel", handleWheel, { passive: false });
    return () => phaseGroup.removeEventListener("wheel", handleWheel);
  }, [bracketZoomLevel, bracketZoomLevels, onBracketZoomChange, selectedPhasePoolGroup?.key]);

  return (
    <>
      <section className="panel">
        <h2>{t("使用方法")}</h2>
        <p className="meta">{t("set(試合)をクリックすると詳細画面がオープン。setを Ctrl+クリックで配信画面のON/OFF、Alt+左クリックで配信を完全停止します。")}</p>
        <div className="panel-toolbar compact">
          <p className="meta">
            {t("下書き: {drafts} / 確定済み: {confirmed} / 未報告Seed変更: {seedChanges}", {
              drafts: draftPendingCount,
              confirmed: confirmedReportableCount,
              seedChanges: seedStatusLoading ? t("確認中") : hasUnreportedSeedShuffle ? t("あり") : t("なし"),
            })}
            {seedSnapshotRefreshRequired ? t(" / Seed反映後: スナップショット未更新") : ""}
            {"   "}
            {t("黄枠のsetは、現在のスナップショットから変更があります。")}
          </p>
        </div>
      </section>

      {hasSnapshot && (
        <section className="panel">
          <h2>{eventAlias.trim() !== "" ? eventAlias : t("未設定")}</h2>
          <p className="meta">{t("tournament名: {value1}, event名: {value2}", { value1: tournamentName, value2: eventName })}</p>
          <PlayerSeedSwapToggle controls={seedSwap} />
          <div className="event-toolbar">
            <div className="bracket-scope-controls" aria-label={t("ブラケット表示範囲")}>
              <label className="bracket-scope-field" htmlFor="phase-select">{t("対象フェーズ")}<select
                  id="phase-select"
                  value={showResult ? RESULT_PHASE_VALUE : selectedPhaseName}
                  onChange={(event) => {
                    const value = event.currentTarget.value;
                    onResultSelectedChange(value === RESULT_PHASE_VALUE);
                    if (value !== RESULT_PHASE_VALUE) {
                      onPhaseNameChange(value);
                    }
                  }}
                  disabled={phaseNames.length === 0}
                >
                  {phaseNames.length === 0 ? (
                    <option value="">{t("フェーズがありません")}</option>
                  ) : (
                    phaseNames.map((phaseName) => (
                      <option key={phaseName} value={phaseName}>
                        {phaseName === "Phase 未設定" ? t("Phase 未設定") : phaseName}
                      </option>
                    ))
                  )}
                  {result && <option value={RESULT_PHASE_VALUE}>Result</option>}
                </select>
              </label>

              <label className="bracket-scope-field" htmlFor="phase-pool-select">{t("対象プール")}<select
                  id="phase-pool-select"
                  value={selectedPhasePoolGroup?.key ?? ""}
                  onChange={(event) => onPhasePoolChange(event.currentTarget.value)}
                  disabled={showResult || phaseScopedPoolGroups.length === 0}
                >
                  {phaseScopedPoolGroups.length === 0 ? (
                    <option value="">{t("フェーズ/プールがありません")}</option>
                  ) : (
                    phaseScopedPoolGroups.map((group) => (
                      <option key={group.key} value={group.key}>
                        Pool {group.phaseGroupName === "Pool 未設定" ? t("Pool 未設定") : group.phaseGroupName}
                        {group.phaseGroupId && pendingExternalRequestPoolIds.includes(group.phaseGroupId)
                          ? t(" (外部報告申請あり)") : ""}
                        {group.phaseGroupId && pendingDqPoolIds.includes(group.phaseGroupId) ? t(" (DQ申請あり)") : ""}
                      </option>
                    ))
                  )}
                </select>
              </label>

              <div className="bracket-view-tools" style={bracketScaleStyle}>
                <label htmlFor="bracket-zoom-select">{t("表示倍率")}<select
                    id="bracket-zoom-select"
                    value={String(bracketZoomLevel)}
                    onChange={(event) => onBracketZoomChange(event.currentTarget.value)}
                  >
                    {bracketZoomLevels.map((level) => (
                      <option key={level} value={String(level)}>
                        {level.toFixed(2)}x
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            <div className="bracket-actions">
              <button type="button" className="ghost" disabled={!canOpenMobileInput} onClick={onOpenMobileInput}>{t("スマートフォンでアクセス")}</button>
              <button type="button" className="ghost" disabled={!canRestore} onClick={onOpenRestore}>{t("復元")}</button>
              <button
                type="button"
                disabled={!canReport}
                onClick={onReport}
              >
                {hasUnreportedSeedShuffle ? t("Seedをstart.ggへ反映") : t("確定済みを一括報告")}
              </button>
            </div>
          </div>

          <div className="phase-groups">
            {showResult ? (
              <BracketResult
                {...result}
                aliasNamesByEntrantId={aliasNamesByEntrantId}
                useAliasName={useAliasName}
              />
            ) : !selectedPhasePoolGroup ? (
              <p className="meta">{t("選択中イベントにフェーズ/プール情報がありません。")}</p>
            ) : (
              <section ref={bracketWheelRef} className="phase-group" key={selectedPhasePoolGroup.key}>
                <ExternalReportRequestPanel
                  request={externalRequest}
                  canAccept={canAcceptExternalRequest}
                  canRespond={canRespondExternalRequest}
                  onAccept={onAcceptExternalRequest}
                  onReject={onRejectExternalRequest}
                />
                <p className="meta">sets: {selectedPhasePoolGroup.sets.length}</p>
                <PlayerDqRequestPanel
                  requests={dqRequests}
                  busy={busy || dqRequestBusy}
                  onProcess={onProcessDqRequest}
                  onDiscard={onDiscardDqRequest}
                />
                <div style={{ display: "flex", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
                  <label className={`checkbox-row score-lock-toggle ${selectedPoolScoreEditLocked ? "is-locked" : ""}`}>
                    <input
                      type="checkbox"
                      checked={selectedPoolScoreEditLocked}
                      disabled={busy || !selectedPhasePoolGroup.phaseGroupId}
                      onChange={(event) => onSelectedPoolScoreEditLockChange(event.currentTarget.checked)}
                    />{t("スコア編集のロック")}</label>
                  {selectedPoolScoreEditLocked && externalEditor && (
                    <>
                      <span className="meta">{t("外部報告者: {value1} ({value2})", { value1: externalEditor.senderName, value2: externalEditor.senderUserId })}</span>
                      <button
                        type="button"
                        className="ghost"
                        disabled={!canSyncExternalEditor}
                        onClick={onSyncExternalEditor}
                      >{t("同期")}</button>
                      <button
                        type="button"
                        className="ghost"
                        disabled={busy}
                        onClick={onClearSelectedPoolExternalEditor}
                      >{t("外部報告者を解除")}</button>
                    </>
                  )}
                  {!selectedPoolScoreEditLocked && (
                    <>
                      <label className="checkbox-row">
                        <input
                          type="checkbox"
                          checked={selectedPoolExternalScoreBroadcastEnabled}
                          disabled={busy || !selectedPhasePoolGroup.phaseGroupId}
                          onChange={(event) => onSelectedPoolExternalScoreBroadcastChange(event.currentTarget.checked)}
                        />{t("スコア確定時に外部報告")}</label>
                      <button
                        type="button"
                        className="ghost"
                        disabled={busy || !canRequestExternalEditor}
                        onClick={onRequestExternalEditor}
                      >{t("外部報告申請")}</button>
                    </>
                  )}
                </div>
                {selectedPoolScoreEditLocked && (
                  <div className="score-lock-notice" role="status" aria-live="polite">
                    <strong>{t("このプールはスコア入力がロックされています")}</strong>
                    <span>{t("スコアを入力するには、上の「スコア編集のロック」を解除してください。")}</span>
                  </div>
                )}
                {selectedBracketModel === "round_robin" ? (
                  <RoundRobinBracket
                    interactionDisabled={seedSwap?.active}
                    scaleStyle={bracketScaleStyle}
                    setCount={selectedPhasePoolGroup.sets.length}
                    phaseGroupId={selectedPhasePoolGroup.phaseGroupId}
                    seeds={selectedPhasePoolGroup.seeds}
                    progressionsOut={selectedPhasePoolGroup.progressionsOut}
                    entrantNames={roundRobin.entrantNames}
                    rows={roundRobin.rows}
                    standings={roundRobin.standings}
                    tieBreakRules={roundRobin.tieBreakRules}
                    qualifyingCount={roundRobin.qualifyingCount}
                    diagnostics={roundRobin.diagnostics}
                    onMatchClick={onRoundRobinMatchClick}
                  />
                ) : selectedBracketModel === "first_to_n_wins" && selectedPhasePoolGroup.firstToNWins ? (
                  <FirstToNWinsBracket
                    settings={selectedPhasePoolGroup.firstToNWins}
                    sets={selectedPhasePoolGroup.sets}
                    allSets={firstToNWinsAllSets}
                    aliasNamesByEntrantId={aliasNamesByEntrantId}
                    useAliasName={useAliasName}
                    activeOverlaySetId={activeOverlaySetId}
                    directWinSetIds={directWinSetIds}
                    scaleStyle={bracketScaleStyle}
                    interactionDisabled={seedSwap?.active}
                    streamStartUpdateDisabled={busy}
                    onUpdateStreamStart={onUpdateStreamStart}
                    getSetSlotSide={getSetSlotSide}
                    onActivateSet={onEliminationSetActivate}
                  />
                ) : (
                  <>
                    {(selectedBracketModel === "single_elimination"
                      || selectedBracketModel === "double_elimination") && (
                      <h3>
                        {selectedBracketModel === "single_elimination"
                          ? "Single Elimination"
                          : "Double Elimination"}
                      </h3>
                    )}
                    <EliminationBracket
                      seedSwap={seedSwap}
                      scaleStyle={bracketScaleStyle}
                      phaseGroupKey={selectedPhasePoolGroup.key}
                      seeds={selectedPhasePoolGroup.seeds}
                      seedMap={selectedPhasePoolGroup.seedMap}
                      sections={eliminationSections}
                      onActivateSet={onEliminationSetActivate}
                      onOpenSet={onOpenSet}
                    />
                  </>
                )}
              </section>
            )}
          </div>
        </section>
      )}
    </>
  );
}

export function PlayerDqRequestPanel({
  requests, busy, onProcess, onDiscard,
}: {
  requests: FeatureMessage[];
  busy: boolean;
  onProcess: (request: FeatureMessage) => void;
  onDiscard: (request: FeatureMessage) => void;
}) {
  if (requests.length === 0) return null;
  return (
    <section className="panel" aria-label={t("受信したDQ申請")}>
      <h3>{t("DQ申請が届いています")}</h3>
      <p className="meta">{t("対象の試合を開き、DQ内容を確認して「確定」を押してください。開くだけでは申請は処理済みになりません。")}</p>
      <div className="dq-request-list">
        {requests.map((request) => (
          <div className="dq-request-row" key={request.messageId}>
            <p className="dq-request-row-body" title={request.body}>{request.body}</p>
            <p
              className="meta dq-request-row-meta"
              title={`${request.senderName} (${request.senderUserId}) / ${request.createdAt}`}
            >
              {request.senderName} ({request.senderUserId}) / {request.createdAt}
            </p>
            <button type="button" disabled={busy} onClick={() => onProcess(request)}>{t("DQ内容を確認")}</button>
            <button type="button" className="ghost" disabled={busy} onClick={() => onDiscard(request)}>{t("DQ申請を破棄")}</button>
          </div>
        ))}
      </div>
    </section>
  );
}

export function ExternalReportRequestPanel({
  request, canAccept, canRespond, onAccept, onReject,
}: {
  request: FeatureMessage | null;
  canAccept: boolean;
  canRespond: boolean;
  onAccept: () => void;
  onReject: () => void;
}) {
  if (!request) return null;
  return (
    <section className="panel" aria-label={t("受信した外部報告申請")}>
      <div className="external-report-request-row">
        <h3>{t("外部報告申請が届いています")}</h3>
        <p>{request.senderName} ({request.senderUserId})</p>
        <p className="meta">{t("このプールの最新の申請を表示しています。")}</p>
        <div className="external-report-request-actions">
          <button type="button" disabled={!canAccept} onClick={onAccept}>{t("受理")}</button>
          <button type="button" className="ghost" disabled={!canRespond} onClick={onReject}>{t("拒否")}</button>
        </div>
      </div>
    </section>
  );
}
