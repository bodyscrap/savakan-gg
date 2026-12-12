import { useState } from "react";
import { t } from "../i18n";
import type { ItemListConfig } from "../domain/itemList";
import { YoutubeChapters } from "./YoutubeChapters";
import { CategorySettingsFields, PlayerItemSelectionFields } from "./ItemSelectionFields";
import { CategoryUsageBoard } from "./CategoryUsageBoard";
import { PlayerSeedSwapTarget, PlayerSeedSwapToggle, type PlayerSeedSwapControls } from "./PlayerSeedSwap";

export type EventSettingEntrant = {
  entrantId: string;
  entrantName: string;
  aliasName: string;
  skill?: number | null;
};

export type EventSettingCategorySlot = {
  slotIndex: number;
  list: ItemListConfig;
  minCount: number;
  maxCount: number;
  allowDuplicates: boolean;
};

export type EventSettingCategoryUsage = {
  slotIndex: number;
  categoryName: string;
  listName: string;
  entries: Array<{ itemName: string; count: number; rate: number }>;
};

export type SideDecisionMethod = "upper_1p" | "upper_2p" | "random";

export function SideDecisionSelect({ id, value, onChange, disabled = false }: {
  id: string;
  value: SideDecisionMethod;
  onChange: (method: SideDecisionMethod) => void;
  disabled?: boolean;
}) {
  return <select id={id} value={value} disabled={disabled}
    onChange={(event) => onChange(event.currentTarget.value as SideDecisionMethod)}>
    <option value="upper_1p">{t("上側を1P")}</option>
    <option value="upper_2p">{t("上側を2P")}</option>
    <option value="random">{t("ランダム")}</option>
  </select>;
}

export type EventSettingProps = {
  seedSwap?: PlayerSeedSwapControls;
  event: {
    slug: string;
    eventId: string;
    hasSelectedEvent: boolean;
    tournamentName: string;
    eventName: string;
    busy: boolean;
    playerDisplayReady: boolean;
    canUpdateSnapshot: boolean;
    eventAliasDraft: string;
    initialSeedPhaseName: string;
    initialSeedEntrantCount: number;
    canShuffleInitialSeeds: boolean;
    canRestoreInitialSeeds: boolean;
    isLocalEvent?: boolean;
  };
  rules: {
    sideDecisionMethod: SideDecisionMethod;
    itemLists: ItemListConfig[];
    categorySlotListIds: string[];
    categorySlotMinCounts: number[];
    categorySlotMaxCounts: number[];
    categorySlotAllowDuplicates: boolean[];
    totalItemMinCount: number;
    totalItemMaxCount: number;
    useAliasName: boolean;
  };
  playerMeta: {
    selectedEventEntrants: EventSettingEntrant[];
    selectedEventMetaEntrantCount: number;
    selectedEntrantId: string;
    selectedEntrantName: string;
    selectedEntrantAliasName: string;
    selectedEntrantSkillTier: string;
    skillTierErrors: string[];
    canRestoreSkillTier: boolean;
    configuredCategorySlots: EventSettingCategorySlot[];
    selectedCategoryUsageList: EventSettingCategoryUsage[];
    draftSelectionsBySlot: string[][];
    validationErrors: string[];
    canSavePlayerMeta: boolean;
  };
  actions: {
    onUpdateSnapshot: () => void;
    onShuffleInitialSeeds: () => void;
    onRestoreInitialSeeds: () => void;
    onEventAliasDraftChange: (value: string) => void;
    onSaveEventAlias: () => void;
    onSideDecisionMethodChange: (method: SideDecisionMethod) => void;
    onApplySideDecisionMethod: () => void;
    onCategoryListChange: (slotIndex: number, listId: string) => void;
    onCategoryMinChange: (slotIndex: number, value: string) => void;
    onCategoryMaxChange: (slotIndex: number, value: string) => void;
    onCategoryAllowDuplicatesChange: (slotIndex: number, allowed: boolean) => void;
    onTotalItemMinChange: (value: string) => void;
    onTotalItemMaxChange: (value: string) => void;
    onUseAliasNameChange: (enabled: boolean) => void;
    onRefreshPlayerDisplay: () => void;
    onSaveEventManagementSetting: () => void;
    onSelectEntrant: (entrantId: string) => void;
    onAddDraftSelection: (slot: EventSettingCategorySlot, itemName: string) => void;
    onRemoveDraftSelection: (slotIndex: number, selectionIndex: number) => void;
    onSavePlayerAliasName: () => void;
    onSavePlayerSkillTier: () => void;
    onRestorePlayerSkillTier: () => void;
    onSkillTierChange: (value: string) => void;
    onSavePlayerSelections: () => void;
    onEntrantAliasNameChange: (value: string) => void;
  };
};

export function EntrantList({ entrants, selectedEntrantId, onSelectEntrant, seedSwap }: {
  entrants: EventSettingEntrant[];
  selectedEntrantId: string;
  onSelectEntrant: (entrantId: string) => void;
  seedSwap?: PlayerSeedSwapControls;
}) {
  const [query, setQuery] = useState("");
  const search = query.trim().toLowerCase();
  const filteredEntrants = entrants.filter((entrant) =>
    entrant.entrantName.toLowerCase().includes(search) || entrant.aliasName.toLowerCase().includes(search));
  const displayedEntrants = seedSwap?.active
    ? filteredEntrants.sort((left, right) =>
      seedSwap.positions.findIndex((position) => position.entrantId === left.entrantId)
      - seedSwap.positions.findIndex((position) => position.entrantId === right.entrantId))
    : filteredEntrants;

  return <>
    <label className="entrant-list-search">
      <span className="meta">{t("参加者検索")}</span>
      <input type="search" value={query} onChange={(e) => setQuery(e.currentTarget.value)}
        placeholder={t("プレイヤー名 / エイリアス名で検索")} autoComplete="off" />
    </label>
    {displayedEntrants.length === 0 ? (
      <p className="meta">{t("検索条件に一致する参加者がいません。")}</p>
    ) : (
      <div className={`event-list player-list-scroll ${displayedEntrants.length > 8 ? "enabled" : ""}`}>
        {displayedEntrants.map((entrant) => {
          const isSelected = selectedEntrantId === entrant.entrantId;
          const positions = seedSwap?.positions.filter((position) => position.entrantId === entrant.entrantId) ?? [];
          return (
            <PlayerSeedSwapTarget key={entrant.entrantId} controls={seedSwap} entrantId={entrant.entrantId}>
              <article
                className={`event-list-item ${isSelected ? "selected" : ""}`}
                role="button"
                tabIndex={0}
                onClick={() => onSelectEntrant(entrant.entrantId)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectEntrant(entrant.entrantId);
                  }
                }}
              >
                <h4>{entrant.aliasName.trim() || entrant.entrantName}</h4>
                <div className="entrant-list-meta-row">
                  <span className="meta entrant-list-skill">{t("Skill Tier")}: {entrant.skill ?? "-"}</span>
                  {positions.map((position) => (
                    <span className="meta entrant-list-seed" key={position.phaseGroupId}
                      title={`Pool ${position.poolName} / Seed ${position.seedNum}`}>
                      Pool {position.poolName} / Seed {position.seedNum}
                    </span>
                  ))}
                </div>
                <div className="entrant-list-meta-row">
                  <span className="meta entrant-list-original-name">{t("プレイヤー名")}: {entrant.entrantName}</span>
                </div>
              </article>
            </PlayerSeedSwapTarget>
          );
        })}
      </div>
    )}
  </>;
}

export function EventSetting({ event, rules, playerMeta, actions, seedSwap }: EventSettingProps) {
  const {
    hasSelectedEvent,
    tournamentName,
    eventName,
    busy,
    playerDisplayReady,
    canUpdateSnapshot,
    eventAliasDraft,
    initialSeedPhaseName,
    initialSeedEntrantCount,
    canShuffleInitialSeeds,
    canRestoreInitialSeeds,
    isLocalEvent,
  } = event;
  const {
    sideDecisionMethod,
    useAliasName,
  } = rules;
  const {
    selectedEventEntrants,
    selectedEventMetaEntrantCount,
    selectedEntrantId,
    selectedEntrantName,
    selectedEntrantAliasName,
    selectedEntrantSkillTier,
    skillTierErrors,
    configuredCategorySlots,
    selectedCategoryUsageList,
    draftSelectionsBySlot,
    validationErrors,
    canSavePlayerMeta,
  } = playerMeta;
  const {
    onUpdateSnapshot,
    onShuffleInitialSeeds,
    onRestoreInitialSeeds,
    onEventAliasDraftChange,
    onSaveEventAlias,
    onSideDecisionMethodChange,
    onApplySideDecisionMethod,
    onUseAliasNameChange,
    onRefreshPlayerDisplay,
    onSaveEventManagementSetting,
    onSelectEntrant,
    onSavePlayerAliasName,
    onSavePlayerSkillTier,
    onSavePlayerSelections,
    onEntrantAliasNameChange,
  } = actions;
  return (
    <section className="panel">
      {!hasSelectedEvent ? (
        <p className="meta">{t("ホームの大会一覧からイベントを選択してください。")}</p>
      ) : (
        <>
          <div className="stats-grid">
            <article className="stat-card">
              <label
                className="meta"
                style={{ display: "grid", gap: "0.3rem" }}
              >{t("エイリアス名")}<input
                  id="event-alias-draft"
                  type="text"
                  value={eventAliasDraft}
                  onChange={(e) => onEventAliasDraftChange(e.currentTarget.value)}
                  placeholder={t("大会一覧に表示する表示名")}
                  autoComplete="off"
                />
              </label>
            </article>
            <article className="stat-card">
              <p className="meta">{t("tournament名 (start.gg)")}</p>
              <h3>{tournamentName || "-"}</h3>
            </article>
            <article className="stat-card">
              <p className="meta">{t("event名 (start.gg)")}</p>
              <h3>{eventName}</h3>
            </article>
          </div>

          <div className="panel-toolbar compact" style={{ justifyContent: "flex-start" }}>
            <button type="button" className="ghost" disabled={busy} onClick={onSaveEventAlias}>{t("エイリアス名を変更")}</button>
            <button type="button" className="ghost" disabled={busy || !canUpdateSnapshot} onClick={onUpdateSnapshot}>{t("スナップショットを更新")}</button>
          </div>

          <div className="tournament-settings" style={{ marginTop: "0.9rem" }}>
            <div className="setting-row">
              <div className="setting-row-fields side-decision">
                <p className="setting-row-title">{t("1P/2P決定方法")}</p>
                <SideDecisionSelect id="side-method" value={sideDecisionMethod} onChange={onSideDecisionMethodChange} />
                <button type="button" className="ghost" disabled={busy} onClick={onApplySideDecisionMethod}>{t("全未確定試合に適用")}</button>
              </div>
            </div>

            <details className="item-category-settings">
            <summary><h3>{t("アイテム選択の設定")}</h3></summary>
            <div className="tournament-settings">
            <CategorySettingsFields rules={rules} actions={actions} />

            </div>
          <p className="meta">{t("カテゴリは最大3つまで設定できます。カテゴリ重複は不可で、カテゴリごとの件数条件と全体件数条件を設定します。")}</p>
            </details>

            <div className="setting-row save">
              <button type="button" className="ghost" disabled={busy} onClick={onSaveEventManagementSetting}>{t("設定の適用&保存")}</button>
              <p className="meta">{t("1P/2P決定方法とアイテム選択カテゴリの設定を適用して保存します。")}</p>
            </div>
          </div>

          <section className="setting-row seed-settings" style={{ marginTop: "0.9rem" }}>
            <h3>{t("Seed設定")}</h3>
            <p className="meta">{t("対象: {value1} / {value2}人。入替モードONでドラッグによる入替か、Skill Tier順のシャッフル（同Tier内はランダム）ができます。スコア編集・復元はOFF時のみ。", { value1: initialSeedPhaseName || "-", value2: initialSeedEntrantCount })}</p>
            <p className="meta">{isLocalEvent
              ? t("試合開始前のみ操作できます（不戦勝を除く）。")
              : t("全試合が未開始・Reset済みで未報告結果がない場合のみ操作できます。変更はOFF後の結果報告でstart.ggへ反映します。")}</p>
            <div className="entrant-meta-actions">
              <PlayerSeedSwapToggle controls={seedSwap} showDescription={false} />
              <button
                type="button"
                className="ghost"
                disabled={busy || !seedSwap?.active || !seedSwap.available || seedSwap.busy || !canShuffleInitialSeeds}
                onClick={onShuffleInitialSeeds}
              >{t("Seedをシャッフル")}</button>
              <button
                type="button"
                className="ghost"
                disabled={busy || !canRestoreInitialSeeds}
                onClick={onRestoreInitialSeeds}
              >{t("スナップショット時に戻す")}</button>
            </div>
          </section>
          <div className="tournament-manager-grid" style={{ marginTop: "0.8rem" }}>
            {selectedEventEntrants.length === 0 ? (
              <p className="meta">{t("参加者が見つかりません。")}</p>
            ) : (
              <div className="tournament-manager-left-stack">
                <section className="panel" style={{ padding: "0.75rem" }}>
                  <h3>{t("参加者一覧({count} 人)", { count: selectedEventEntrants.length })}</h3>
                  <p className="meta">{t("メタ情報の保存数: {value1}", { value1: selectedEventMetaEntrantCount })}</p>
                  <EntrantList key={`${event.slug}:${event.eventId}`} entrants={selectedEventEntrants}
                    selectedEntrantId={selectedEntrantId} onSelectEntrant={onSelectEntrant} seedSwap={seedSwap} />
                </section>

                <section className="panel" style={{ padding: "0.75rem" }}>
                  <h3>{t("使用率一覧")}</h3>
                  <CategoryUsageBoard
                    configured={configuredCategorySlots.length > 0}
                    usageList={selectedCategoryUsageList}
                  />
                </section>
              </div>
            )}
            <div className="tournament-manager-right-stack">
              {selectedEventEntrants.length > 0 && (
              <section className="panel" style={{ padding: "0.75rem" }}>
                <h3>{t("プレイヤー情報の設定")}</h3>
                {selectedEntrantId === "" ? (
                  <p className="meta">{t("プレイヤーを選択してください。")}</p>
                ) : (
                  <>
                    <p className="meta">{selectedEntrantName}</p>
                    <div className="entrant-meta-editor">
                      <div className="entrant-meta-field-row">
                        <label className="meta">{t("エイリアス名")}<input
                            type="text"
                            value={selectedEntrantAliasName}
                            onChange={(e) => onEntrantAliasNameChange(e.currentTarget.value)}
                            placeholder={t("プレイヤーの表示名")}
                            autoComplete="off"
                          />
                        </label>
                        <button type="button" aria-label={t("エイリアス名を保存")} disabled={!canSavePlayerMeta} onClick={onSavePlayerAliasName}>
                          {t("保存")}
                        </button>
                      </div>
                      <div className="entrant-meta-field-row entrant-meta-skill-row">
                        <label className="meta">{t("Skill Tier")}
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={selectedEntrantSkillTier}
                            onChange={(e) => actions.onSkillTierChange(e.currentTarget.value)}
                            placeholder={t("未設定")}
                          />
                        </label>
                        {playerMeta.canRestoreSkillTier && (
                          <button type="button" disabled={!canSavePlayerMeta} onClick={actions.onRestorePlayerSkillTier}>
                            {t("スナップショットに同期")}
                          </button>
                        )}
                        <button type="button" aria-label={t("Skill Tierを保存")} disabled={!canSavePlayerMeta || skillTierErrors.length > 0} onClick={onSavePlayerSkillTier}>
                          {t("保存")}
                        </button>
                      </div>
                      <p className="meta">{t("大きい値ほど高Skillとして扱い、未設定は0として扱います。")}</p>
                      {playerMeta.canRestoreSkillTier && (
                        <p className="meta">{t("start.ggのSkill Tierは初期値として取り込みます。再取得時も編集値は維持し、復元先だけを最新の取り込み値に更新します。")}</p>
                      )}
                      {skillTierErrors.length > 0 && <p className="meta error-text">{skillTierErrors.join(" ")}</p>}
                      <h3>{t("アイテム選択")}</h3>
                      <PlayerItemSelectionFields key={selectedEntrantId} slots={configuredCategorySlots} selections={draftSelectionsBySlot}
                        onAdd={actions.onAddDraftSelection} onRemove={actions.onRemoveDraftSelection} />
                    </div>

                    {validationErrors.length > 0 && (
                      <p className="meta error-text" style={{ marginTop: "0.45rem" }}>
                        {validationErrors.join(" ")}
                      </p>
                    )}

                    <div className="entrant-meta-actions" style={{ marginTop: "0.6rem" }}>
                      <button type="button" aria-label={t("アイテムの選択状態を保存")} disabled={!canSavePlayerMeta || validationErrors.length > 0} onClick={onSavePlayerSelections}>
                        {t("保存")}
                      </button>
                    </div>
                  </>
                )}
              </section>
              )}
              <section className="panel" style={{ padding: "0.75rem" }}>
                <h3>{t("プレイヤー表示")}</h3>
                <div className="setting-row-fields player-display">
                  <label className="setting-checkbox" htmlFor="use-player-alias-name">
                    <input
                      id="use-player-alias-name"
                      type="checkbox"
                      checked={useAliasName}
                      disabled={busy || !playerDisplayReady}
                      onChange={(e) => onUseAliasNameChange(e.currentTarget.checked)}
                    />{t("エイリアス名を使う")}</label>
                  <button type="button" className="ghost" disabled={busy} onClick={onRefreshPlayerDisplay}>{t("プレイヤー表示を更新")}</button>
                </div>
              </section>
            </div>
          </div>
          <YoutubeChapters
            key={`${event.slug}:${event.eventId}`}
            slug={event.slug}
            eventId={event.eventId}
            useAliasName={useAliasName}
          />
        </>
      )}
    </section>
  );
}