import { t } from "../i18n";
import { useRef, useState } from "react";
import type { LocalSnapshotEventListItem } from "../domain/tournamentWorkspaceRepository";
import { localSnapshotAliasLabel, localSnapshotItemKey, localSnapshotOrigin, type SnapshotOriginFilter } from "../domain/snapshotDisplay";
import { BulkSelectionCheckbox, BulkSelectionToolbar, toggleCheckedKey } from "./BulkSelectionToolbar";

export type { LocalSnapshotEventListItem } from "../domain/tournamentWorkspaceRepository";
export { localSnapshotAliasLabel, localSnapshotItemKey } from "../domain/snapshotDisplay";

type EventSelectorProps = {
  items: LocalSnapshotEventListItem[];
  filteredItems: LocalSnapshotEventListItem[];
  loading: boolean;
  searchInput: string;
  onSearchInputChange: (value: string) => void;
  originFilter: SnapshotOriginFilter;
  onOriginFilterChange: (value: SnapshotOriginFilter) => void;
  selectedItem: LocalSnapshotEventListItem | null;
  onSelectedKeyChange: (key: string) => void;
  deletingKey: string;
  busy: boolean;
  onRefresh: () => void;
  onSelectEvent: (item: LocalSnapshotEventListItem) => void;
  onDeleteEvents: (items: LocalSnapshotEventListItem[]) => void;
  onImportShareFile: (file: File) => void;
  onExportShareFiles: (items: LocalSnapshotEventListItem[]) => void;
};

export function EventSelector({
  items,
  filteredItems,
  loading,
  searchInput,
  onSearchInputChange,
  originFilter,
  onOriginFilterChange,
  selectedItem,
  onSelectedKeyChange,
  deletingKey,
  busy,
  onRefresh,
  onSelectEvent,
  onDeleteEvents,
  onImportShareFile,
  onExportShareFiles,
}: EventSelectorProps) {
  const shareFileInputRef = useRef<HTMLInputElement>(null);
  const [checkedKeys, setCheckedKeys] = useState<string[]>([]);
  const listed = !loading && items.length > 0;
  const checkedItems = listed ? filteredItems.filter((item) => checkedKeys.includes(localSnapshotItemKey(item))) : [];
  const selectedItemKey = selectedItem ? localSnapshotItemKey(selectedItem) : "";
  const originFilters: Array<{ value: SnapshotOriginFilter; label: string }> = [
    { value: "all", label: t("すべて") },
    { value: "startgg", label: t("start.gg") },
    { value: "local", label: t("ローカル") },
  ];

  return (
    <section className="panel">
      <h2>{t("スナップショットの選択")}</h2>
      {listed && (
        <div className="home-selector-grid">
          <label htmlFor="home-snapshot-search-input" style={{ display: "grid", gap: "0.3rem" }}>
            <span className="meta">{t("スナップショット検索")}</span>
            <input
              id="home-snapshot-search-input"
              type="search"
              value={searchInput}
              onChange={(e) => {
                setCheckedKeys([]);
                onSearchInputChange(e.currentTarget.value);
              }}
              placeholder={t("エイリアス名 / tournament名 / event名 で検索")}
              autoComplete="off"
            />
          </label>
          <div className="snapshot-origin-filter" role="group" aria-label={t("種別で絞り込み")}>
            {originFilters.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                className="ghost"
                aria-pressed={originFilter === value}
                onClick={() => {
                  setCheckedKeys([]);
                  onOriginFilterChange(value);
                }}
              >{label}</button>
            ))}
          </div>
        </div>
      )}

      <BulkSelectionToolbar
        totalCount={listed ? filteredItems.length : 0}
        checkedCount={checkedItems.length}
        disabled={busy}
        onCheckAll={() => setCheckedKeys(filteredItems.map(localSnapshotItemKey))}
        onClear={() => setCheckedKeys([])}
        trailing={(
          <>
            <button type="button" className="ghost tiny" disabled={busy}
              onClick={() => shareFileInputRef.current?.click()}>{t("インポート")}</button>
            <input
              ref={shareFileInputRef}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (file) {
                  onImportShareFile(file);
                }
                event.currentTarget.value = "";
              }}
            />
            <button type="button" className="ghost tiny" disabled={loading} onClick={onRefresh}>
              {loading ? t("更新中...") : t("一覧を更新")}
            </button>
          </>
        )}
      >
        <button type="button" className="ghost tiny" disabled={busy || checkedItems.length === 0}
          onClick={() => onExportShareFiles(checkedItems)}>{t("エクスポート")}</button>
        <button type="button" className="ghost tiny" disabled={busy || checkedItems.length === 0}
          onClick={() => onDeleteEvents(checkedItems)}>{deletingKey !== "" ? t("削除中...") : t("削除")}</button>
      </BulkSelectionToolbar>

      {loading ? (
        <p className="meta">{t("ローカルevent一覧を読み込んでいます...")}</p>
      ) : items.length === 0 ? (
        <p className="meta">{t("保存済みイベントがありません。スナップショット作成タブからstart.ggイベントを取り込むか、ローカルイベントを作成してください。")}</p>
      ) : filteredItems.length === 0 ? (
        <p className="meta">{t("一致するスナップショットがありません")}</p>
      ) : (
        <div className="snapshot-browser">
          <div className="event-list item-list-compact-list snapshot-card-list">
            {filteredItems.map((item) => {
              const itemKey = localSnapshotItemKey(item);
              const isSelected = selectedItemKey === itemKey;
              const name = localSnapshotAliasLabel(item);

              return (
                <article className={`event-list-item snapshot-card${isSelected ? " selected" : ""}`} key={itemKey}>
                  <BulkSelectionCheckbox
                    name={name}
                    checked={checkedKeys.includes(itemKey)}
                    disabled={busy}
                    onChange={(checked) => setCheckedKeys((current) => toggleCheckedKey(current, itemKey, checked))}
                  />
                  <button type="button" className="snapshot-card-name" aria-pressed={isSelected}
                    onClick={() => onSelectedKeyChange(itemKey)}>
                    <SnapshotOriginBadge item={item} />
                    <span>{name}</span>
                  </button>
                </article>
              );
            })}
          </div>
          <SnapshotPreview item={selectedItem} busy={busy} onSelect={onSelectEvent} />
        </div>
      )}
    </section>
  );
}

function SnapshotOriginBadge({ item }: { item: LocalSnapshotEventListItem }) {
  const origin = localSnapshotOrigin(item);
  return <span className={`snapshot-origin-badge ${origin}`}>{origin === "local" ? t("ローカル") : t("start.gg")}</span>;
}

export function SnapshotPreview({ item, busy, onSelect }: {
  item: LocalSnapshotEventListItem | null;
  busy: boolean;
  onSelect: (item: LocalSnapshotEventListItem) => void;
}) {
  if (!item) {
    return (
      <section className="snapshot-preview" aria-label={t("スナップショットのプレビュー")}>
        <p className="meta">{t("スナップショットをクリックするとプレビューを表示します。")}</p>
      </section>
    );
  }

  const phaseName = typeof item.lastSelectedPhaseName === "string" ? item.lastSelectedPhaseName.trim() : "";
  const phaseGroupName = typeof item.lastSelectedPhaseGroupName === "string" ? item.lastSelectedPhaseGroupName.trim() : "";
  const phasePoolLabel = phaseName !== "" && phaseGroupName !== ""
    ? `${phaseName === "Phase 未設定" ? t("Phase 未設定") : phaseName} / Pool ${phaseGroupName === "Pool 未設定" ? t("Pool 未設定") : phaseGroupName}`
    : "-";

  return (
    <section className="snapshot-preview" aria-label={t("スナップショットのプレビュー")}>
      <div className="snapshot-preview-head">
        <h3>{localSnapshotAliasLabel(item)}</h3>
        <button type="button" disabled={busy} onClick={() => onSelect(item)}>{t("スナップショットを選択")}</button>
      </div>
      <dl className="snapshot-preview-details">
        <dt>{t("種別")}</dt>
        <dd>{localSnapshotOrigin(item) === "local" ? t("ローカルイベント") : t("start.ggイベント")}</dd>
        <dt>{t("更新日時")}</dt>
        <dd>{new Date(item.updatedAt).toLocaleString()}</dd>
        <dt>{t("tournament名")}</dt>
        <dd>{item.tournamentName}</dd>
        <dt>{t("event名")}</dt>
        <dd>{item.eventName}</dd>
        <dt>{t("前回選択Phase/Pool")}</dt>
        <dd>{phasePoolLabel}</dd>
      </dl>
    </section>
  );
}
