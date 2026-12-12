import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BulkSelectionCheckbox, BulkSelectionToolbar } from "./BulkSelectionToolbar";
import { FreeTextImportDialog, ItemListEditor } from "./ItemListEditor";

vi.mock("react", { spy: true });
afterEach(() => vi.restoreAllMocks());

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
}>;

function collectElements(node: React.ReactNode, type: unknown): TestElement[] {
  if (Array.isArray(node)) return node.flatMap((child) => collectElements(child, type));
  if (!React.isValidElement(node)) return [];
  const element = node as TestElement;
  const children = collectElements(element.props.children, type);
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

  it("merges imported entries into the editor without saving a list", () => {
    vi.mocked(React.useState).mockImplementationOnce(() => [true, vi.fn()]);
    vi.mocked(React.useState).mockImplementationOnce(() => [[], vi.fn()]);
    vi.mocked(React.useRef).mockReturnValue({ current: null });
    const change = vi.fn();
    const save = vi.fn();
    const noop = vi.fn();
    const tree = ItemListEditor({
      itemListName: "", onItemListNameChange: noop, itemCategoryName: "", onItemCategoryNameChange: noop,
      itemListText: "Existing\nAlpha", onItemListTextChange: change, isEditing: false, onSave: save, onReset: noop,
      searchInput: "", onSearchInputChange: noop, filteredItemLists: [], onEditItemList: noop,
      onDeleteItemLists: noop, onImportItemList: noop, onExportItemLists: noop, busy: false, freeTextSources: sources,
    });
    tree.props.children[2].props.onImport(["Alpha", "Beta"]);
    expect(change).toHaveBeenCalledWith("Existing\nAlpha\nBeta");
    expect(save).not.toHaveBeenCalled();
  });
});

describe("item list bulk selection", () => {
  const lists = [
    { id: "a", name: "A", categoryName: "Game", items: ["One"] },
    { id: "b", name: "B", categoryName: "Game", items: ["Two"] },
  ];

  function editor(checkedIds: string[], busy = false) {
    const setChecked = vi.fn();
    const noop = vi.fn();
    const onEditItemList = vi.fn();
    const onDeleteItemLists = vi.fn();
    const onExportItemLists = vi.fn();
    vi.mocked(React.useRef).mockReturnValue({ current: null });
    vi.mocked(React.useState).mockImplementationOnce(() => [false, vi.fn()]);
    vi.mocked(React.useState).mockImplementationOnce(() => [checkedIds, setChecked]);
    const tree = ItemListEditor({
      itemListName: "", onItemListNameChange: noop, itemCategoryName: "", onItemCategoryNameChange: noop,
      itemListText: "", onItemListTextChange: noop, isEditing: false, onSave: noop, onReset: noop,
      searchInput: "", onSearchInputChange: noop, filteredItemLists: lists, onEditItemList,
      onDeleteItemLists, onImportItemList: noop, onExportItemLists, busy,
    });
    return {
      tree, html: renderToStaticMarkup(tree), buttons: collectElements(tree, "button"),
      setChecked, onEditItemList, onDeleteItemLists, onExportItemLists,
    };
  }

  it("keeps only the edit action on each card behind an unlabeled leading checkbox", () => {
    const { html, buttons, onEditItemList } = editor([]);
    const card = html.slice(html.indexOf("<article"), html.indexOf("</article>"));
    expect(card).toMatch(/<input type="checkbox" class="bulk-selection-checkbox" aria-label="A を一括処理の対象にする"\/><div><h3>A<\/h3>/);
    expect(card.match(/<button[^>]*>([^<]*)<\/button>/g)).toEqual(['<button type="button" class="ghost tiny">編集</button>']);
    expect(card).not.toContain("<label");

    buttons.filter((button) => button.props.children === "編集")[1].props.onClick?.();
    expect(onEditItemList).toHaveBeenCalledWith(lists[1]);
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

  it("disables bulk actions while nothing is checked", () => {
    const disabled = [...editor([]).html.matchAll(/<button[^>]*disabled=""[^>]*>([^<]*)<\/button>/g)].map((match) => match[1]);
    expect(disabled).toEqual(["全解除", "エクスポート", "削除"]);
  });
});
