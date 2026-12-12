import { t } from "../i18n";
import { useEffect, useRef, useState } from "react";
import { collectFreeTextItems, parseLinesToUniqueList, type ItemListConfig } from "../domain/itemList";
import { BulkSelectionCheckbox, BulkSelectionToolbar, toggleCheckedKey } from "./BulkSelectionToolbar";

export type FreeTextImportSource = { id: string; label: string; values: string[] };

type ItemListEditorProps = {
  itemListName: string;
  onItemListNameChange: (value: string) => void;
  itemCategoryName: string;
  onItemCategoryNameChange: (value: string) => void;
  itemListText: string;
  onItemListTextChange: (value: string) => void;
  editingItemListId: string | null;
  onSave: () => boolean;
  onReset: () => void;
  searchInput: string;
  onSearchInputChange: (value: string) => void;
  itemLists: ItemListConfig[];
  filteredItemLists: ItemListConfig[];
  onEditItemList: (itemList: ItemListConfig) => void;
  onDeleteItemLists: (itemLists: ItemListConfig[]) => void;
  onImportItemList: (file: File) => void;
  onExportItemLists: (itemLists: ItemListConfig[]) => void;
  busy: boolean;
  freeTextSources?: FreeTextImportSource[];
};

export function ItemListEditor({
  itemListName,
  onItemListNameChange,
  itemCategoryName,
  onItemCategoryNameChange,
  itemListText,
  onItemListTextChange,
  editingItemListId,
  onSave,
  onReset,
  searchInput,
  onSearchInputChange,
  itemLists,
  filteredItemLists,
  onEditItemList,
  onDeleteItemLists,
  onImportItemList,
  onExportItemLists,
  busy,
  freeTextSources = [],
}: ItemListEditorProps) {
  const importFileInputRef = useRef<HTMLInputElement>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const checkedLists = filteredItemLists.filter((itemList) => checkedIds.includes(itemList.id));
  const preview = itemLists.find((itemList) => itemList.id === previewId) ?? null;
  const editingList = itemLists.find((itemList) => itemList.id === editingItemListId);
  const hasChanges = editingList
    ? itemListName !== editingList.name || itemCategoryName !== editingList.categoryName || itemListText !== editingList.items.join("\n")
    : itemListName !== "" || itemCategoryName !== "" || itemListText !== "";

  async function startEditing(itemList: ItemListConfig) {
    if (itemList.id !== editingItemListId) {
      if (hasChanges && !await window.confirm(t("未保存の変更を破棄しますか？"))) return;
      onEditItemList(itemList);
    }
    setPreviewId(null);
  }

  async function startCreating() {
    if (hasChanges && !await window.confirm(t("未保存の変更を破棄しますか？"))) return;
    onReset();
    setPreviewId(null);
  }

  return (
    <>
      <section className="panel">
        <h2>{t("登録済みリスト ({value1})", { value1: filteredItemLists.length })}</h2>
        <div className="form" style={{ marginBottom: "0.75rem" }}>
          <input
            type="search"
            value={searchInput}
            onChange={(e) => {
              setCheckedIds([]);
              onSearchInputChange(e.currentTarget.value);
            }}
            placeholder={t("リスト名 / カテゴリ名 / アイテム名で検索")}
            autoComplete="off"
          />
        </div>

        <BulkSelectionToolbar
          totalCount={filteredItemLists.length}
          checkedCount={checkedLists.length}
          disabled={busy}
          onCheckAll={() => setCheckedIds(filteredItemLists.map((list) => list.id))}
          onClear={() => setCheckedIds([])}
          trailing={(
            <>
              <button type="button" className="ghost tiny" disabled={busy} onClick={() => importFileInputRef.current?.click()}>{t("インポート")}</button>
              <input
                ref={importFileInputRef}
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  if (file) {
                    onImportItemList(file);
                  }
                  event.currentTarget.value = "";
                }}
              />
              <button type="button" className="ghost tiny" disabled={busy}
                onClick={() => setImportOpen(true)}>{t("自由記入を取り込み")}</button>
              <button type="button" className="ghost tiny" disabled={busy} onClick={() => void startCreating()}>{t("新規作成")}</button>
            </>
          )}
        >
          <button type="button" className="ghost tiny" disabled={busy || checkedLists.length === 0}
            onClick={() => onExportItemLists(checkedLists)}>{t("エクスポート")}</button>
          <button type="button" className="ghost tiny" disabled={busy || checkedLists.length === 0}
            onClick={() => onDeleteItemLists(checkedLists)}>{t("削除")}</button>
        </BulkSelectionToolbar>

        <div className="snapshot-browser">
          <div>
            {filteredItemLists.length === 0 ? (
              <p className="meta">{t("一致するリストがありません。")}</p>
            ) : (
              <div className="event-list item-list-compact-list snapshot-card-list">
                {filteredItemLists.map((itemList) => (
                  <article className={`event-list-item snapshot-card${preview?.id === itemList.id ? " selected" : ""}`} key={itemList.id}>
                    <BulkSelectionCheckbox
                      name={itemList.name}
                      checked={checkedIds.includes(itemList.id)}
                      disabled={busy}
                      onChange={(checked) => setCheckedIds((current) => toggleCheckedKey(current, itemList.id, checked))}
                    />
                    <button type="button" className="snapshot-card-name item-list-card-name" aria-pressed={preview?.id === itemList.id}
                      onClick={() => {
                        if (editingItemListId === null) onReset();
                        setPreviewId(itemList.id);
                      }}>
                      <span>{itemList.name}</span>
                      <span className="meta">{t("{value1} / {value2} 件", { value1: itemList.categoryName, value2: itemList.items.length })}</span>
                    </button>
                  </article>
                ))}
              </div>
            )}
          </div>
          <section className={`item-list-editor${preview ? " item-list-editor--preview" : ""}`} aria-label={t("アイテムリストエディタ")}>
            {preview && <div className="snapshot-preview-head item-list-editor-head">
              <button type="button" disabled={busy} onClick={() => void startEditing(preview)}>{t("編集")}</button>
            </div>}
            <div className="form">
              <input
                value={preview ? preview.name : itemListName}
                onChange={(e) => onItemListNameChange(e.currentTarget.value)}
                readOnly={!!preview}
                aria-label={t("リスト名")}
                placeholder={t("リスト名 (例: S4公式)")}
              />
              <input
                value={preview ? preview.categoryName : itemCategoryName}
                onChange={(e) => onItemCategoryNameChange(e.currentTarget.value)}
                readOnly={!!preview}
                aria-label={t("カテゴリ名")}
                placeholder={t("カテゴリ名 (例:キャラ)")}
              />
            </div>
            <div style={{ marginTop: "0.6rem" }}>
              <textarea
                value={preview ? preview.items.join("\n") : itemListText}
                onChange={(e) => onItemListTextChange(e.currentTarget.value)}
                readOnly={!!preview}
                aria-label={t("アイテム")}
                rows={12}
                placeholder={t("1行に1アイテム名")}
                style={{ width: "100%", borderRadius: "10px", border: "1px solid var(--line)", padding: "0.62rem 0.75rem", fontFamily: "inherit", fontSize: "0.92rem" }}
              />
            </div>
            {!preview && <div className="panel-toolbar compact">
              <p className="meta">{t("重複・空行は保存時に自動整理されます。")}</p>
              <div style={{ display: "flex", gap: "0.5rem" }}>
                <button type="button" onClick={() => {
                  if (onSave() && editingItemListId) setPreviewId(editingItemListId);
                }}>{t("保存")}</button>
                <button type="button" className="ghost" onClick={onReset}>{t("クリア")}</button>
              </div>
            </div>}
          </section>
        </div>
      </section>
      {importOpen && <FreeTextImportDialog sources={freeTextSources}
        onClose={() => setImportOpen(false)} onImport={async (items) => {
          if (hasChanges && !await window.confirm(t("未保存の変更を破棄しますか？"))) return;
          onReset();
          onItemListTextChange(parseLinesToUniqueList(items.join("\n")).join("\n"));
          setPreviewId(null);
          setImportOpen(false);
        }} />}
    </>
  );
}

export function FreeTextImportDialog({ sources, onImport, onClose }: {
  sources: FreeTextImportSource[];
  onImport: (items: string[]) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [selectedId, setSelectedId] = useState("");
  const items = collectFreeTextItems(sources.find((source) => source.id === selectedId)?.values ?? []);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => { dialog?.close(); };
  }, []);

  return <dialog ref={dialogRef} className="dialog-panel" aria-label={t("自由記入を取り込み")}
    onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <form onSubmit={(event) => { event.preventDefault(); if (items.length) onImport(items); }}>
      <div className="dialog-head"><h3>{t("自由記入を取り込み")}</h3></div>
      <div className="dialog-body free-text-import-fields">
        <fieldset>
          <legend>{t("取り込むカテゴリ")}</legend>
          {sources.length === 0 && <p className="meta">{t("保存済みの自由記入カテゴリがありません。")}</p>}
          {sources.map((source) => <label key={source.id} className="setting-checkbox">
            <input type="radio" name="free-text-import-category" value={source.id}
              checked={selectedId === source.id} onChange={() => setSelectedId(source.id)} />
            {source.label}
          </label>)}
        </fieldset>
        <label>{t("取り込みプレビュー ({count} 件)", { count: items.length })}
          <textarea readOnly rows={8} value={items.join("\n")} /></label>
      </div>
      <div className="dialog-actions dialog-actions-split">
        <button type="button" className="ghost" onClick={onClose}>{t("キャンセル")}</button>
        <button type="submit" disabled={items.length === 0}>{t("取り込み")}</button>
      </div>
    </form>
  </dialog>;
}