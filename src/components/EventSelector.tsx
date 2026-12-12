import { t } from "../i18n";
import { useRef, useState } from "react";
import type { LocalSnapshotEventListItem } from "../domain/tournamentWorkspaceRepository";
import { localSnapshotAliasLabel, localSnapshotItemKey } from "../domain/snapshotDisplay";
import { BulkSelectionCheckbox, BulkSelectionToolbar, toggleCheckedKey } from "./BulkSelectionToolbar";

export type { LocalSnapshotEventListItem } from "../domain/tournamentWorkspaceRepository";
export { localSnapshotAliasLabel, localSnapshotItemKey } from "../domain/snapshotDisplay";

type EventSelectorProps = {
  items: LocalSnapshotEventListItem[];
  filteredItems: LocalSnapshotEventListItem[];
  loading: boolean;
  searchInput: string;
  onSearchInputChange: (value: string) => void;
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
  const checkedItems = filteredItems.filter((item) => checkedKeys.includes(localSnapshotItemKey(item)));
  const selectedItemKey = selectedItem ? localSnapshotItemKey(selectedItem) : "";
  const refreshButton = (
    <button type="button" className="ghost" disabled={loading} onClick={onRefresh}>
      {loading ? t("更新中...") : t("一覧を更新")}
    </button>
  );

  return (
    <section className="panel">
      <h2>{t("スナップショットの選択")}</h2>
      <div className="panel-toolbar compact">
        <button
          type="button"
          className="ghost"
          disabled={busy}
          onClick={() => shareFileInputRef.current?.click()}
        >{t("スナップショットをインポート")}</button>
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
      </div>
      {(loading || items.length === 0) && <div className="panel-toolbar compact">{refreshButton}</div>}

      {loading ? (
        <p className="meta">{t("ローカルevent一覧を読み込んでいます...")}</p>
      ) : items.length === 0 ? (
        <p className="meta">{t("保存済みイベントがありません。スナップショット作成タブからstart.ggイベントを取り込むか、ローカルイベントを作成してください。")}</p>
      ) : (
        <>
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
            {refreshButton}
          </div>

          <BulkSelectionToolbar
            totalCount={filteredItems.length}
            checkedCount={checkedItems.length}
            disabled={busy}
            onCheckAll={() => setCheckedKeys(filteredItems.map(localSnapshotItemKey))}
            onClear={() => setCheckedKeys([])}
          >
            <button type="button" className="ghost tiny" disabled={busy || checkedItems.length === 0}
              onClick={() => onExportShareFiles(checkedItems)}>{t("エクスポート")}</button>
            <button type="button" className="ghost tiny" disabled={busy || checkedItems.length === 0}
              onClick={() => onDeleteEvents(checkedItems)}>{deletingKey !== "" ? t("削除中...") : t("削除")}</button>
          </BulkSelectionToolbar>

          {filteredItems.length === 0 ? (
            <p className="meta">{t("一致するスナップショットがありません")}</p>
          ) : (
            <div className="event-list item-list-compact-list snapshot-card-list">
              {filteredItems.map((item) => {
                const itemKey = localSnapshotItemKey(item);
                const isSelected = selectedItemKey === itemKey;
                const selectedPhaseName = typeof item.lastSelectedPhaseName === "string"
                  ? item.lastSelectedPhaseName.trim()
                  : "";
                const selectedPhaseGroupName = typeof item.lastSelectedPhaseGroupName === "string"
                  ? item.lastSelectedPhaseGroupName.trim()
                  : "";
                const selectedPhasePoolLabel = selectedPhaseName !== "" && selectedPhaseGroupName !== ""
                  ? `${selectedPhaseName === "Phase 未設定" ? t("Phase 未設定") : selectedPhaseName} / Pool ${selectedPhaseGroupName === "Pool 未設定" ? t("Pool 未設定") : selectedPhaseGroupName}`
                  : "-";

                return (
                  <article className={`event-list-item item-list-compact-card${isSelected ? " selected" : ""}`} key={itemKey}>
                    <div className="event-list-head">
                      <div className="bulk-selection-title">
                        <BulkSelectionCheckbox
                          name={localSnapshotAliasLabel(item)}
                          checked={checkedKeys.includes(itemKey)}
                          disabled={busy}
                          onChange={(checked) => setCheckedKeys((current) => toggleCheckedKey(current, itemKey, checked))}
                        />
                        <div>
                          <h3>{localSnapshotAliasLabel(item)}</h3>
                          <p className="meta">{item.origin === "local" ? t("ローカルイベント") : t("start.ggイベント")} / {new Date(item.updatedAt).toLocaleString()}</p>
                        </div>
                      </div>
                      <div className="snapshot-card-actions">
                        <button
                          type="button"
                          className="ghost tiny"
                          disabled={busy}
                          onClick={() => {
                            onSelectedKeyChange(itemKey);
                            onSelectEvent(item);
                          }}
                        >{t("スナップショットを選択")}</button>
                      </div>
                    </div>
                    <p className="meta">{t("tournament名: {value1}, event名: {value2}, 前回選択Phase/Pool: {value3}", { value1: item.tournamentName, value2: item.eventName, value3: selectedPhasePoolLabel })}</p>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}