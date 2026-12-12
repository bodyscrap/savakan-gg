import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BulkSelectionCheckbox, BulkSelectionToolbar } from "./BulkSelectionToolbar";
import { FreeTextImportDialog, ItemListEditor } from "./ItemListEditor";

vi.mock("react", { spy: true });
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const sources = [
  { id: "event:0", label: "Event / カテゴリ1", values: ["Alpha / Beta", "Alpha / Beta", "Gamma"] },
  { id: "event:2", label: "Event / カテゴリ3", values: ["Other"] },
];

type TestElement = React.ReactElement<{
  children?: React.ReactNode;
  onClick?: () => void;
  onCheckAll?: () => void;
  onClear?: () => void;
  onChange?: (checked: boolean) => void;
  trailing?: React.ReactNode;
}>;

function collectElements(node: React.ReactNode, type: unknown): TestElement[] {
  if (Array.isArray(node)) return node.flatMap((child) => collectElements(child, type));
  if (!React.isValidElement(node)) return [];
  const element = node as TestElement;
  const children = [
    ...collectElements(element.props.children, type),
    ...collectElements(element.props.trailing, type),
  ];
  return element.type === type ? [element, ...children] : children;
}

function dialog(selected: string, available = sources) {
  const setSelected = vi.fn();
  vi.mocked(React.useState)
    .mockImplementationOnce(() => [selected, setSelected]);
  vi.mocked(React.useRef).mockReturnValue({ current: null });
  vi.mocked(React.useEffect).mockImplementation(() => {});
  const onImport = vi.fn();
  const onClose = vi.fn();
  const tree = FreeTextImportDialog({ sources: available, onImport, onClose });
  return { tree, html: renderToStaticMarkup(tree), onImport, onClose, setSelected };
}

describe("free text import dialog", () => {
  it("imports only the selected category and removes duplicates without splitting entries", () => {
    const { tree, html, onImport } = dialog("event:0");
    expect(html).toContain("取り込みプレビュー (2 件)");
    expect(html).toContain("Alpha / Beta\nGamma");
    expect(html).not.toContain("区切り文字");
    tree.props.children.props.onSubmit({ preventDefault: vi.fn() });
    expect(onImport).toHaveBeenCalledWith(["Alpha / Beta", "Gamma"]);
  });

  it("uses one radio group and replaces the selected category", () => {
    const { tree, html, setSelected } = dialog("event:0");
    const radios = html.match(/<input[^>]*type="radio"[^>]*>/g) ?? [];
    expect(radios).toHaveLength(2);
    expect(radios.every((radio) => radio.includes('name="free-text-import-category"'))).toBe(true);
    expect(radios.filter((radio) => radio.includes('checked=""'))).toHaveLength(1);
    expect(html).not.toContain('type="checkbox"');
    const options = tree.props.children.props.children[1].props.children[0].props.children[2];
    options[1].props.children[0].props.onChange();
    expect(setSelected).toHaveBeenCalledWith("event:2");
  });

  it("does not mix in entries from the previously selected category", () => {
    const { tree, onImport } = dialog("event:2");
    tree.props.children.props.onSubmit({ preventDefault: vi.fn() });
    expect(onImport).toHaveBeenCalledWith(["Other"]);
  });

  it.each([{ available: [] }, { available: sources }])("does not import when no category is selected", ({ available }) => {
    const { tree, html, onImport } = dialog("", available);
    expect(html).toMatch(/type="submit" disabled=""/);
    tree.props.children.props.onSubmit({ preventDefault: vi.fn() });
    expect(onImport).not.toHaveBeenCalled();
  });

  it("cancels without modifying the editor", () => {
    const { tree, onImport, onClose } = dialog("event:0");
    tree.props.onCancel({ preventDefault: vi.fn() });
    expect(onClose).toHaveBeenCalledOnce();
    expect(onImport).not.toHaveBeenCalled();
  });

  it.each([true, false])("imports into a new draft only when discarding changes is %s", async (confirmed) => {
    const close = vi.fn();
    const setPreview = vi.fn();
    vi.stubGlobal("window", { confirm: vi.fn(() => confirmed) });
    vi.mocked(React.useState).mockImplementationOnce(() => [true, close]);
    vi.mocked(React.useState).mockImplementationOnce(() => [[], vi.fn()]);
    vi.mocked(React.useState).mockImplementationOnce(() => ["saved", setPreview]);
    vi.mocked(React.useRef).mockReturnValue({ current: null });
    const change = vi.fn();
    const save = vi.fn();
    const reset = vi.fn();
    const noop = vi.fn();
    const tree = ItemListEditor({
      itemListName: "Draft", onItemListNameChange: noop, itemCategoryName: "", onItemCategoryNameChange: noop,
      itemListText: "Existing", onItemListTextChange: change, editingItemListId: "saved", onSave: save, onReset: reset,
      searchInput: "", onSearchInputChange: noop, itemLists: [{ id: "saved", name: "Saved", categoryName: "Game", items: [] }], filteredItemLists: [], onEditItemList: noop,
      onDeleteItemLists: noop, onImportItemList: noop, onExportItemLists: noop, busy: false, freeTextSources: sources,
    });
    await tree.props.children[1].props.onImport(["Alpha", "Beta", "Alpha"]);
    if (confirmed) {
      expect(reset).toHaveBeenCalledOnce();
      expect(change).toHaveBeenCalledWith("Alpha\nBeta");
      expect(setPreview).toHaveBeenCalledWith(null);
      expect(close).toHaveBeenCalledWith(false);
    } else {
      expect(reset).not.toHaveBeenCalled();
      expect(change).not.toHaveBeenCalled();
      expect(setPreview).not.toHaveBeenCalled();
      expect(close).not.toHaveBeenCalled();
    }
    expect(save).not.toHaveBeenCalled();
  });

  it("starts a new draft from a preview without prompting when there are no changes", async () => {
    const confirm = vi.fn();
    vi.stubGlobal("window", { confirm });
    const setPreview = vi.fn();
    vi.mocked(React.useState).mockImplementationOnce(() => [true, vi.fn()]);
    vi.mocked(React.useState).mockImplementationOnce(() => [[], vi.fn()]);
    vi.mocked(React.useState).mockImplementationOnce(() => ["saved", setPreview]);
    vi.mocked(React.useRef).mockReturnValue({ current: null });
    const reset = vi.fn();
    const change = vi.fn();
    const noop = vi.fn();
    const tree = ItemListEditor({
      itemListName: "", onItemListNameChange: noop, itemCategoryName: "", onItemCategoryNameChange: noop,
      itemListText: "", onItemListTextChange: change, editingItemListId: null, onSave: () => true, onReset: reset,
      searchInput: "", onSearchInputChange: noop, itemLists: [{ id: "saved", name: "Saved", categoryName: "Game", items: ["Old"] }],
      filteredItemLists: [], onEditItemList: noop, onDeleteItemLists: noop, onImportItemList: noop, onExportItemLists: noop, busy: false,
    });
    await tree.props.children[1].props.onImport(["New"]);
    expect(confirm).not.toHaveBeenCalled();
    expect(reset).toHaveBeenCalledOnce();
    expect(change).toHaveBeenCalledWith("New");
    expect(setPreview).toHaveBeenCalledWith(null);
  });
});

describe("item list bulk selection", () => {
  const lists = [
    { id: "a", name: "A", categoryName: "Game", items: ["One"] },
    { id: "b", name: "B", categoryName: "Game", items: ["Two"] },
  ];

  function editor(checkedIds: string[], busy = false, previewId: string | null = null, overrides: Partial<Parameters<typeof ItemListEditor>[0]> = {}) {
    const setChecked = vi.fn();
    const setPreview = vi.fn();
    const noop = vi.fn();
    const onEditItemList = vi.fn();
    const onDeleteItemLists = vi.fn();
    const onExportItemLists = vi.fn();
    vi.mocked(React.useRef).mockReturnValue({ current: null });
    vi.mocked(React.useState).mockImplementationOnce(() => [false, vi.fn()]);
    vi.mocked(React.useState).mockImplementationOnce(() => [checkedIds, setChecked]);
    vi.mocked(React.useState).mockImplementationOnce(() => [previewId, setPreview]);
    const tree = ItemListEditor({
      itemListName: "", onItemListNameChange: noop, itemCategoryName: "", onItemCategoryNameChange: noop,
      itemListText: "", onItemListTextChange: noop, editingItemListId: null, onSave: () => true, onReset: noop,
      searchInput: "", onSearchInputChange: noop, itemLists: lists, filteredItemLists: lists, onEditItemList,
      onDeleteItemLists, onImportItemList: noop, onExportItemLists, busy,
      ...overrides,
    });
    return {
      tree, html: renderToStaticMarkup(tree), buttons: collectElements(tree, "button"),
      setChecked, setPreview, onEditItemList, onDeleteItemLists, onExportItemLists,
    };
  }

  it("previews a clicked list without entering edit mode", () => {
    const { html, buttons, setPreview, onEditItemList } = editor([]);
    const card = html.slice(html.indexOf("<article"), html.indexOf("</article>"));
    expect(card).toMatch(/<input type="checkbox" class="bulk-selection-checkbox" aria-label="A を一括処理の対象にする"\/><button type="button" class="snapshot-card-name item-list-card-name" aria-pressed="false">/);
    expect(card).not.toContain("<label");
    const cardButtons = buttons.filter((button) => Array.isArray(button.props.children) && button.props.children[0]?.props?.children === "B");
    cardButtons[0].props.onClick?.();
    expect(setPreview).toHaveBeenCalledWith("b");
    expect(onEditItemList).not.toHaveBeenCalled();
  });

  it("shows all selected list contents read-only and enters edit only on request", async () => {
    const { html, buttons, onEditItemList, setPreview } = editor([], false, "b");
    expect(html).toContain('class="event-list-item snapshot-card selected"');
    expect(html).toContain('class="item-list-editor item-list-editor--preview"');
    expect(html).toContain('readOnly="" aria-label="リスト名"');
    expect(html).toContain('readOnly="" aria-label="アイテム"');
    expect(html).toContain(">Two</textarea>");
    await buttons.find((button) => button.props.children === "編集")?.props.onClick?.();
    expect(onEditItemList).toHaveBeenCalledWith(lists[1]);
    expect(setPreview).toHaveBeenCalledWith(null);
  });

  it("discards a new-list draft when a saved list is previewed", () => {
    const onReset = vi.fn();
    const { buttons, setPreview } = editor([], false, null, {
      itemListName: "Draft",
      itemListText: "Unfinished",
      onReset,
    });
    buttons.find((button) => Array.isArray(button.props.children) && button.props.children[0]?.props?.children === "B")?.props.onClick?.();
    expect(onReset).toHaveBeenCalledOnce();
    expect(setPreview).toHaveBeenCalledWith("b");
  });

  it("keeps an existing list's edit draft when previewing another list", () => {
    const onReset = vi.fn();
    const { buttons, setPreview } = editor([], false, null, {
      editingItemListId: "a",
      itemListName: "Unsaved",
      onReset,
    });
    buttons.find((button) => Array.isArray(button.props.children) && button.props.children[0]?.props?.children === "B")?.props.onClick?.();
    expect(onReset).not.toHaveBeenCalled();
    expect(setPreview).toHaveBeenCalledWith("b");
  });

  it("confirms before replacing an existing list's edit draft", async () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal("window", { confirm });
    const onReset = vi.fn();
    const { html, buttons, setPreview, onEditItemList } = editor([], false, "b", {
      itemListName: "Draft",
      editingItemListId: "a",
      onReset,
    });
    expect(html).not.toContain("下書きに戻る");
    await buttons.find((button) => button.props.children === "編集")?.props.onClick?.();
    await buttons.find((button) => button.props.children === "新規作成")?.props.onClick?.();
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(onEditItemList).not.toHaveBeenCalled();
    expect(onReset).not.toHaveBeenCalled();
    expect(setPreview).not.toHaveBeenCalled();
  });

  it("resumes the selected list's existing draft without overwriting it", async () => {
    const { buttons, onEditItemList, setPreview } = editor([], false, "b", {
      editingItemListId: "b",
      itemListName: "Unsaved name",
    });
    await buttons.find((button) => button.props.children === "編集")?.props.onClick?.();
    expect(onEditItemList).not.toHaveBeenCalled();
    expect(setPreview).toHaveBeenCalledWith(null);
  });

  it("returns to the updated list preview only after a successful save", () => {
    const failed = editor([], false, null, { editingItemListId: "a", onSave: () => false });
    failed.buttons.find((button) => button.props.children === "保存")?.props.onClick?.();
    expect(failed.setPreview).not.toHaveBeenCalled();

    const saved = editor([], false, null, { editingItemListId: "a", onSave: () => true });
    saved.buttons.find((button) => button.props.children === "保存")?.props.onClick?.();
    expect(saved.setPreview).toHaveBeenCalledWith("a");
  });

  it.each([null, "a"])("uses the save button for editing state %s", (editingItemListId) => {
    const onSave = vi.fn(() => true);
    const { html, buttons } = editor([], false, null, { editingItemListId, onSave });
    expect(html).toContain('>保存</button>');
    buttons.find((button) => button.props.children === "保存")?.props.onClick?.();
    expect(onSave).toHaveBeenCalledOnce();
  });

  it("applies bulk actions outside the list to checked results only", () => {
    const { tree, html, buttons, setChecked, onDeleteItemLists, onExportItemLists } = editor(["a", "hidden"]);
    expect(html.indexOf("チェックした 1 件:")).toBeLessThan(html.indexOf('class="event-list '));
    buttons.find((button) => button.props.children === "エクスポート")?.props.onClick?.();
    expect(onExportItemLists).toHaveBeenCalledWith([lists[0]]);
    buttons.find((button) => button.props.children === "削除")?.props.onClick?.();
    expect(onDeleteItemLists).toHaveBeenCalledWith([lists[0]]);

    const [toolbar] = collectElements(tree, BulkSelectionToolbar);
    toolbar.props.onCheckAll?.();
    expect(setChecked).toHaveBeenCalledWith(["a", "b"]);
    toolbar.props.onClear?.();
    expect(setChecked).toHaveBeenCalledWith([]);

    collectElements(tree, BulkSelectionCheckbox)[0].props.onChange?.(false);
    const update = setChecked.mock.lastCall?.[0] as (current: string[]) => string[];
    expect(update(["a", "b"])).toEqual(["b"]);
  });

  it.each([null, "b"])("places all import and new-list actions at the end of the toolbar with preview %s", (previewId) => {
    const { html } = editor([], false, previewId);
    const toolbar = html.slice(html.indexOf('<div class="bulk-selection-toolbar"'), html.indexOf('<div class="snapshot-browser"'));
    expect(toolbar).toMatch(/削除<\/button><div class="bulk-selection-toolbar-trailing"><button[^>]*>インポート<\/button><input[^>]*\/><button[^>]*>自由記入を取り込み<\/button><button[^>]*>新規作成<\/button><\/div>/);
    expect(html.match(/>新規作成<\/button>/g)).toHaveLength(1);
    expect(html).not.toContain("<h3>アイテムリストエディタ</h3>");
  });

  it("disables bulk actions while nothing is checked", () => {
    const disabled = [...editor([]).html.matchAll(/<button[^>]*disabled=""[^>]*>([^<]*)<\/button>/g)].map((match) => match[1]);
    expect(disabled).toEqual(["全解除", "エクスポート", "削除"]);
  });
});
