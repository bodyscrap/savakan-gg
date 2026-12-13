import { useEffect, useRef, useState } from "react";
import { t } from "../i18n";
import { emptyCategorySelections, normalizeEventManagementSetting } from "../domain/eventManagement";
import { FREE_TEXT_LIST_ID, freeTextCategory, type ItemListConfig } from "../domain/itemList";
import {
  applyRegistrationSetting, canRegisterParticipant, isRegistrationComplete, registrationCategorySlots, validateRegisteredSelections,
  type LocalEventRegistration as Registration, type RegisteredLocalParticipant,
} from "../domain/localEventRegistration";
import { CategorySettingsFields, PlayerItemSelectionFields } from "./ItemSelectionFields";
import type { EventManagementMeta } from "../domain/tournamentWorkspaceRepository";
import { LocalRegistrationCsvImport } from "./LocalRegistrationCsvImport";
import { LocalRegistrationTwiplaImport } from "./LocalRegistrationTwiplaImport";
import { LocalRegistrationTonamelImport } from "./LocalRegistrationTonamelImport";
import { SideDecisionSelect } from "./EventSetting";

type Props = {
  itemLists: ItemListConfig[];
  registration: Registration;
  onChange: (registration: Registration) => void;
  busy: boolean;
  onPendingChange: (pending: boolean) => void;
  onImportEventName: (name: string) => void;
  firstToNWinsSelected?: boolean;
};

export function LocalEventRegistration({ itemLists, registration, onChange, busy, onPendingChange, onImportEventName, firstToNWinsSelected = false }: Props) {
  const [settingDraft, setSettingDraft] = useState(registration.setting);
  const [participantDraft, setDraft] = useState<RegisteredLocalParticipant | null>(null);
  const [skillTierDraft, setSkillTierDraft] = useState("");
  const [notice, setNotice] = useState("");
  const [importSourceDialogOpen, setImportSourceDialogOpen] = useState(false);
  const [csvPending, setCsvPending] = useState(false);
  const [twiplaPending, setTwiplaPending] = useState(false);
  const [tonamelPending, setTonamelPending] = useState(false);
  const importSourceDialogRef = useRef<HTMLDialogElement>(null);
  const openCsvImportRef = useRef<(() => void) | null>(null);
  const openTwiplaImportRef = useRef<(() => void) | null>(null);
  const openTonamelImportRef = useRef<(() => void) | null>(null);
  const importPending = csvPending || twiplaPending || tonamelPending;
  const settingsChanged = JSON.stringify(settingDraft) !== JSON.stringify(registration.setting);
  const savedParticipant = participantDraft
    ? registration.participants.find((player) => player.entrantId === participantDraft.entrantId) : undefined;
  // Selecting a participant only opens the editor; creation is blocked once there are unsaved edits.
  const editing = participantDraft !== null && (
    participantDraft.name !== (savedParticipant?.name ?? "")
    || skillTierDraft.trim() !== (savedParticipant?.skill == null ? "" : String(savedParticipant.skill))
    || JSON.stringify(participantDraft.categorySelections)
      !== JSON.stringify(savedParticipant?.categorySelections ?? emptyCategorySelections()));
  useEffect(() => onPendingChange(settingsChanged || editing || importPending), [settingsChanged, editing, importPending, onPendingChange]);
  const participantCount = registration.participants.length;
  useEffect(() => {
    // The owner clears the list after a successful creation; close the editor left open for a removed participant.
    if (participantCount === 0 && participantDraft !== null) setDraft(null);
  }, [participantCount]);
  useEffect(() => {
    const dialog = importSourceDialogRef.current;
    if (importSourceDialogOpen) dialog?.showModal();
    else dialog?.close();
    return () => dialog?.close();
  }, [importSourceDialogOpen]);
  const listSnapshots = settingDraft.itemListSnapshots;
  const hasCategorySettings = listSnapshots.some((list) => list.id.trim() !== "")
    || (settingDraft.categoryMinCounts ?? []).some((count) => count > 0)
    || (settingDraft.categoryMaxCounts ?? []).some((count) => count > 0)
    || (settingDraft.categoryAllowDuplicates ?? []).some(Boolean)
    || (settingDraft.totalMinCount ?? 0) > 0
    || (settingDraft.totalMaxCount ?? 3) !== 3;
  const updateSetting = (update: Partial<EventManagementMeta>) => setSettingDraft((current) => ({ ...current, ...update }));
  const updateCount = (key: "categoryMinCounts" | "categoryMaxCounts", index: number, raw: string) => {
    const values = [...settingDraft[key] ?? [0, 0, 0]];
    values[index] = Math.max(0, Math.trunc(Number(raw) || 0));
    updateSetting({ [key]: values });
  };
  const settingErrors: string[] = [];
  if ((settingDraft.totalMinCount ?? 0) > (settingDraft.totalMaxCount ?? 3)) {
    settingErrors.push(t("全体の上限は下限以上にしてください。"));
  }
  for (const [index, list] of listSnapshots.entries()) {
    if (!list.id) continue;
    if ((settingDraft.categoryMinCounts?.[index] ?? 0) > (settingDraft.categoryMaxCounts?.[index] ?? 0)) {
      settingErrors.push(t("カテゴリ{p0}: 上限は下限以上にしてください。", { p0: index + 1 }));
    }
    if (list.id !== FREE_TEXT_LIST_ID
      && listSnapshots.some((other, otherIndex) => otherIndex !== index && other.id === list.id)) {
      settingErrors.push(t("カテゴリは重複して設定できません。"));
    }
  }
  const normalized = normalizeEventManagementSetting({
    ...settingDraft, itemListIds: listSnapshots.map((list) => list.id),
  });
  const setting = { ...settingDraft,
    categoryMinCounts: normalized.categoryMinCounts, categoryMaxCounts: normalized.categoryMaxCounts,
    categoryAllowDuplicates: normalized.categoryAllowDuplicates,
  };
  const activeRegistration = settingsChanged && settingErrors.length === 0
    ? applyRegistrationSetting(registration, setting) : registration;
  const draft = participantDraft && settingsChanged && settingErrors.length === 0
    ? applyRegistrationSetting({ ...registration, participants: [participantDraft] }, setting).participants[0]
    : participantDraft;
  const slots = registrationCategorySlots(activeRegistration.setting);
  const errors = draft ? validateRegisteredSelections(draft, activeRegistration.setting).errors : [];
  const skillTier = skillTierDraft.trim() === "" ? null : Number(skillTierDraft);
  const skillTierError = skillTier !== null
    && (!Number.isSafeInteger(skillTier) || skillTier < 0);
  const applyPendingSetting = () => {
    if (settingsChanged) {
      onChange(activeRegistration);
      setSettingDraft(activeRegistration.setting);
    }
  };
  const saveParticipant = () => {
    if (!draft || !draft.name.trim()) return;
    const participant = {
      ...draft,
      name: draft.name.trim(),
      skill: skillTier,
      selectionsConfirmed: errors.length === 0,
    };
    const existing = registration.participants.some((player) => player.entrantId === participant.entrantId);
    onChange({ ...activeRegistration, participants: existing
      ? activeRegistration.participants.map((player) => player.entrantId === participant.entrantId ? participant : player)
      : [...activeRegistration.participants, participant] });
    setSettingDraft(activeRegistration.setting);
    setDraft(null);
  };
  return <section className="panel create-layout-full">
    <h2>{t("参加者リストとアイテム設定")}</h2>
    <fieldset disabled={busy} className="local-registration-fields" aria-label={t("参加者リストとアイテム設定")}>
      <div className="setting-row-fields side-decision">
        <label className="setting-row-title" htmlFor="local-side-method">{t("1P/2P決定方法")}</label>
        <SideDecisionSelect id="local-side-method" value={registration.setting.sideDecisionMethod}
          disabled={firstToNWinsSelected} onChange={(method) => {
            onChange({ ...registration, setting: { ...registration.setting, sideDecisionMethod: method } });
            setSettingDraft((current) => ({ ...current, sideDecisionMethod: method }));
          }} />
      </div>
      {firstToNWinsSelected && <p className="meta">{t("First to N wins の1Pはフェーズ設定で指定します。")}</p>}
      <details className="item-category-settings">
      <summary><h3>{t("アイテム選択の設定")}</h3></summary>
      <label className="setting-checkbox">
        <input type="checkbox" checked={registration.requireItemSelections}
          onChange={(event) => onChange({ ...registration, requireItemSelections: event.currentTarget.checked })} />
        {t("アイテム登録は必須")}
      </label>
      <div className="tournament-settings">
        <CategorySettingsFields rules={{
          itemLists: [...itemLists, ...listSnapshots.filter((list) => list.id && !itemLists.some((item) => item.id === list.id))],
          categorySlotListIds: listSnapshots.map((list) => list.id),
          categorySlotMinCounts: settingDraft.categoryMinCounts ?? [0, 0, 0],
          categorySlotMaxCounts: settingDraft.categoryMaxCounts ?? [0, 0, 0],
          categorySlotAllowDuplicates: settingDraft.categoryAllowDuplicates ?? [false, false, false],
          totalItemMinCount: settingDraft.totalMinCount ?? 0, totalItemMaxCount: settingDraft.totalMaxCount ?? 3,
        }} actions={{
          onCategoryListChange: (index, id) => {
            const snapshots = Array.from({ length: 3 }, (_, slot) =>
              listSnapshots[slot] ?? { id: "", name: "", categoryName: "", items: [] });
            snapshots[index] = id === FREE_TEXT_LIST_ID ? freeTextCategory(index) : itemLists.find((list) => list.id === id)
              ?? listSnapshots.find((list) => list.id === id)
              ?? { id: "", name: "", categoryName: "", items: [] };
            const maxCounts = [...settingDraft.categoryMaxCounts ?? [0, 0, 0]];
            maxCounts[index] = id ? Math.max(1, maxCounts[index]) : 0;
            const minCounts = [...settingDraft.categoryMinCounts ?? [0, 0, 0]];
            if (!id) minCounts[index] = 0;
            updateSetting({ itemListSnapshots: snapshots, categoryMaxCounts: maxCounts, categoryMinCounts: minCounts });
          },
          onCategoryMinChange: (index, value) => updateCount("categoryMinCounts", index, value),
          onCategoryMaxChange: (index, value) => updateCount("categoryMaxCounts", index, value),
          onCategoryAllowDuplicatesChange: (index, value) => {
            const values = [...settingDraft.categoryAllowDuplicates ?? [false, false, false]];
            values[index] = value;
            updateSetting({ categoryAllowDuplicates: values });
          },
          onTotalItemMinChange: (value) => updateSetting({ totalMinCount: Math.max(0, Math.trunc(Number(value) || 0)) }),
          onTotalItemMaxChange: (value) => updateSetting({ totalMaxCount: Math.max(0, Math.trunc(Number(value) || 0)) }),
        }} />
        {settingErrors.length > 0 && <p role="alert" className="error-text">{settingErrors.join(" ")}</p>}
        <div className="local-category-setting-actions">
          <button type="button" className="ghost" disabled={!settingsChanged || settingErrors.length > 0}
            onClick={() => {
              const next = applyRegistrationSetting(registration, setting);
              onChange(next);
              setSettingDraft(setting);
              setDraft((current) => current
                ? applyRegistrationSetting({ ...registration, participants: [current] }, setting).participants[0]
                : null);
              setNotice(t("カテゴリ設定を適用しました。対象リストにないアイテムは除去しました。選択条件を満たさない参加者は確認してください。"));
            }}>{t("設定の適用&保存")}</button>
          <button type="button" className="ghost" disabled={!hasCategorySettings}
            onClick={async () => {
              if (!await window.confirm(t("アイテム選択カテゴリの設定と参加者の選択をすべてクリアしますか？"))) return;
              const clearedSetting = {
                ...settingDraft,
                itemListSnapshots: [],
                categoryMinCounts: [0, 0, 0],
                categoryMaxCounts: [0, 0, 0],
                categoryAllowDuplicates: [false, false, false],
                totalMinCount: 0,
                totalMaxCount: 3,
              };
              const cleared = applyRegistrationSetting(registration, clearedSetting);
              const next = { ...cleared, participants: cleared.participants.map((participant) => ({
                ...participant, selectionsConfirmed: true,
              })) };
              onChange(next);
              setSettingDraft(clearedSetting);
              setDraft((current) => current ? {
                ...current, categorySelections: emptyCategorySelections(), selectionsConfirmed: true,
              } : null);
              setNotice(t("アイテム選択カテゴリの設定と参加者の選択をクリアしました。"));
            }}>{t("設定のクリア")}</button>
        </div>
        {settingsChanged && <p className="meta">{t("参加者の編集・追加時にもカテゴリ設定の変更を適用します。")}</p>}
        {notice && <p role="status" className="meta">{notice}</p>}
      </div>
      </details>
      <div className="tournament-manager-grid local-registration-grid">
        <section>
          <h3>{t("参加者一覧({count} 人)", { count: registration.participants.length })}</h3>
          <div className="local-registration-actions">
          <button type="button" disabled={settingErrors.length > 0 || registration.participants.length >= 512 || importPending}
            onClick={() => {
              applyPendingSetting();
              setDraft({ entrantId: crypto.randomUUID(), name: "", categorySelections: emptyCategorySelections(), skill: null, selectionsConfirmed: false });
              setSkillTierDraft("");
            }}>
            {t("参加登録")}
          </button>
          <button type="button" disabled={busy || importPending || settingErrors.length > 0}
            onClick={() => setImportSourceDialogOpen(true)}>{t("参加者一括取り込み")}</button>
          <LocalRegistrationCsvImport registration={{ ...registration, setting }} disabled={busy || twiplaPending || tonamelPending || settingErrors.length > 0}
            showTrigger={false} onOpenReady={(open) => { openCsvImportRef.current = open; }}
            onPendingChange={setCsvPending} onImport={(participants, eventName) => {
              onChange({ ...registration, setting, participants });
              setSettingDraft(setting);
              setDraft(null);
              onImportEventName(eventName);
            }} />
          <LocalRegistrationTwiplaImport registration={{ ...registration, setting }} disabled={busy || csvPending || tonamelPending || settingErrors.length > 0}
            showTrigger={false} onOpenReady={(open) => { openTwiplaImportRef.current = open; }}
            onPendingChange={setTwiplaPending} onImport={(participants, eventName) => {
              onChange({ ...registration, setting, participants });
              setSettingDraft(setting);
              setDraft(null);
              onImportEventName(eventName);
            }} />
          <LocalRegistrationTonamelImport registration={{ ...registration, setting }} disabled={busy || csvPending || twiplaPending || settingErrors.length > 0}
            showTrigger={false} onOpenReady={(open) => { openTonamelImportRef.current = open; }}
            onPendingChange={setTonamelPending} onImport={(participants, eventName) => {
              onChange({ ...registration, setting, participants });
              setSettingDraft(setting);
              setDraft(null);
              onImportEventName(eventName);
            }} />
          <button type="button" className="ghost" disabled={importPending || registration.participants.length === 0}
            onClick={async () => {
              if (!await window.confirm(t("登録済みの参加者を全員クリアしますか？"))) return;
              onChange({ ...registration, participants: [] });
              setDraft(null);
            }}>{t("参加者を全員クリア")}</button>
          </div>
          <p className="meta">{t("作成時にSeedをSkill Tier順（同Tier内はランダム）で決定します。作成後はスナップショット設定で再シャッフル・入替できます。")}</p>
          <div className={`event-list local-registration-list${activeRegistration.participants.length > 8 ? " scrollable" : ""}`}>
            {activeRegistration.participants.map((player) => {
              const complete = isRegistrationComplete(player, activeRegistration.setting);
              return <button type="button" key={player.entrantId} disabled={settingErrors.length > 0 || importPending}
                className={`event-list-item local-registration-player ${complete ? "" : "incomplete"} ${draft?.entrantId === player.entrantId ? "selected" : ""}`}
                onClick={() => {
                  applyPendingSetting();
                  setDraft({ ...player, categorySelections: player.categorySelections.map((items) => [...items]) });
                  setSkillTierDraft(player.skill == null ? "" : String(player.skill));
                }}>
                <strong>{player.name}</strong>
                <span className="meta local-registration-player-skill">{t("Skill Tier")}: {player.skill ?? t("未設定")}</span>
                <span className={complete ? "meta" : "error-text"}>{complete ? t("選択完了") : t("選択未完了")}</span>
              </button>;
            })}
          </div>
        </section>
        <section>
          <h3>{t("選択プレイヤー設定")}</h3>
          {!draft ? <p className="meta">{t("参加登録、または一覧のプレイヤーを選択してください。")}</p> : <div className="entrant-meta-editor">
            <div className="local-registration-name-skill-row">
              <label className="meta">{t("プレイヤー名")}<input value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.currentTarget.value })} /></label>
              <label className="meta">{t("Skill Tier")}
                <input className="local-registration-skill-tier-input" type="number" min="0" step="1" value={skillTierDraft}
                  onChange={(event) => setSkillTierDraft(event.currentTarget.value)}
                  placeholder={t("未設定")} />
              </label>
            </div>
            <p className="meta">{t("大きい値ほど高Skillとして扱い、未設定は0として扱います。")}</p>
            {skillTierError && <p role="alert" className="error-text">{t("Skill Tierは0以上の整数で入力してください。")}</p>}
            <PlayerItemSelectionFields key={draft.entrantId} slots={slots} selections={draft.categorySelections}
              onAdd={(slot, item) => {
                if (!item) return;
                setDraft({ ...draft, categorySelections: draft.categorySelections.map((items, index) =>
                  index === slot.slotIndex ? [...items, item] : items) });
              }}
              onRemove={(slotIndex, itemIndex) => setDraft({ ...draft, categorySelections: draft.categorySelections.map((items, index) =>
                index === slotIndex ? items.filter((_, selectedIndex) => selectedIndex !== itemIndex) : items) })} />
            {errors.length > 0 && <p className="error-text">{errors.join(" ")}</p>}
            <div className="entrant-meta-actions">
              <button type="button" disabled={settingErrors.length > 0 || skillTierError || !canRegisterParticipant({ ...draft, skill: skillTier, selectionsConfirmed: errors.length === 0 }, activeRegistration)} onClick={saveParticipant}>{t("参加者を保存")}</button>
              <button type="button" className="ghost" onClick={() => setDraft(null)}>{t("キャンセル")}</button>
              {registration.participants.some((player) => player.entrantId === draft.entrantId) &&
                <button type="button" className="ghost" onClick={() => {
                  onChange({ ...activeRegistration, participants: activeRegistration.participants.filter((player) => player.entrantId !== draft.entrantId) });
                  setSettingDraft(activeRegistration.setting);
                  setDraft(null);
                }}>{t("参加者を削除")}</button>}
            </div>
          </div>}
        </section>
      </div>
    </fieldset>
    <dialog ref={importSourceDialogRef} className="dialog-panel local-registration-import-dialog"
      aria-label={t("参加者一括取り込み")}
      onCancel={(event) => { event.preventDefault(); setImportSourceDialogOpen(false); }}>
      <div className="dialog-head"><h3>{t("参加者一括取り込み")}</h3></div>
      <div className="dialog-body">
        <p>{t("参加者一覧の取り込み元を選択してください。")}</p>
        <p className="meta">* {t("取り込みは参加者一覧のみでトーナメント表は取り込まれません")}</p>
        <div className="local-registration-import-sources">
          <button type="button" disabled={busy || importPending || settingErrors.length > 0} onClick={() => {
            openCsvImportRef.current?.();
            setImportSourceDialogOpen(false);
          }}>{t("CSV")}</button>
          <button type="button" disabled={busy || importPending || settingErrors.length > 0} onClick={() => {
            openTwiplaImportRef.current?.();
            setImportSourceDialogOpen(false);
          }}>{t("Twipla")}</button>
          <button type="button" disabled={busy || importPending || settingErrors.length > 0} onClick={() => {
            openTonamelImportRef.current?.();
            setImportSourceDialogOpen(false);
          }}>{t("Tonamel")}</button>
        </div>
      </div>
      <div className="dialog-actions">
        <button type="button" className="ghost" onClick={() => setImportSourceDialogOpen(false)}>{t("キャンセル")}</button>
      </div>
    </dialog>
  </section>;
}
