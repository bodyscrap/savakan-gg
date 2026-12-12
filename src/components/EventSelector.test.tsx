import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { localSnapshotItemKey, type LocalSnapshotEventListItem } from "./EventSelector";
import { EventSelector, SnapshotPreview } from "./EventSelector";
import { BulkSelectionCheckbox, BulkSelectionToolbar } from "./BulkSelectionToolbar";

vi.mock("react", { spy: true });
afterEach(() => vi.restoreAllMocks());

const item: LocalSnapshotEventListItem = {
  tournamentId: "tournament",
  slug: "tournament",
  tournamentName: "Tournament",
  updatedAt: "2026-01-02T03:04:05.000Z",
  eventId: "event",
  eventName: "Event",
  origin: "startgg",
  eventAlias: "Main Event",
  lastSelectedPhaseName: "Pools",
  lastSelectedPhaseGroupName: "A",
  setCount: 12,
};

type TestElement = React.ReactElement<{
  children?: React.ReactNode;
  onClick?: () => void;
  onCheckAll?: () => void;
  onClear?: () => void;
  onChange?: (checked: boolean) => void;
  trailing?: React.ReactNode;
  className?: string;
  "aria-pressed"?: boolean;
  item?: LocalSnapshotEventListItem | null;
  busy?: boolean;
  onSelect?: (item: LocalSnapshotEventListItem) => void;
}>;

function collectElements(node: React.ReactNode, type: unknown): TestElement[] {
  if (Array.isArray(node)) {
    return node.flatMap((child) => collectElements(child, type));
  }
  if (!React.isValidElement(node)) {
    return [];
  }

  const element = node as TestElement;
  const children = collectElements(element.props.children, type);
  return element.type === type ? [element, ...children] : children;
}

function render(overrides: Partial<Parameters<typeof EventSelector>[0]> = {}, checkedKeys: string[] = []) {
  const setChecked = vi.fn();
  vi.mocked(React.useRef).mockReturnValue({ current: null });
  vi.mocked(React.useState).mockReturnValue([checkedKeys, setChecked]);
  const props: Parameters<typeof EventSelector>[0] = {
    items: [item],
    filteredItems: [item],
    loading: false,
    searchInput: "",
    onSearchInputChange: vi.fn(),
    originFilter: "all",
    onOriginFilterChange: vi.fn(),
    selectedItem: null,
    onSelectedKeyChange: vi.fn(),
    deletingKey: "",
    busy: false,
    onRefresh: vi.fn(),
    onSelectEvent: vi.fn(),
    onDeleteEvents: vi.fn(),
    onImportShareFile: vi.fn(),
    onExportShareFiles: vi.fn(),
    ...overrides,
  };
  const tree = EventSelector(props);
  return { tree, props, setChecked, html: renderToStaticMarkup(tree), buttons: collectElements(tree, "button") };
}

function disabledButtons(html: string): string[] {
  return [...html.matchAll(/<button[^>]*disabled=""[^>]*>([^<]*)<\/button>/g)].map((match) => match[1]);
}

describe("EventSelector", () => {
  it("shows only an origin badge and the alias on each card", () => {
    const local = { ...item, eventId: "local", eventAlias: "Local Event", origin: "local" as const };
    const { html } = render({ items: [item, local], filteredItems: [item, local], selectedItem: item });
    expect(html).toContain('class="event-list item-list-compact-list snapshot-card-list"');
    expect(html).not.toContain("<select");

    const cards = html.match(/<article[\s\S]*?<\/article>/g);
    expect(cards).toEqual([
      '<article class="event-list-item snapshot-card selected">'
        + '<input type="checkbox" class="bulk-selection-checkbox" aria-label="Main Event を一括処理の対象にする"/>'
        + '<button type="button" class="snapshot-card-name" aria-pressed="true">'
        + '<span class="snapshot-origin-badge startgg">start.gg</span><span>Main Event</span></button></article>',
      '<article class="event-list-item snapshot-card">'
        + '<input type="checkbox" class="bulk-selection-checkbox" aria-label="Local Event を一括処理の対象にする"/>'
        + '<button type="button" class="snapshot-card-name" aria-pressed="false">'
        + '<span class="snapshot-origin-badge local">ローカル</span><span>Local Event</span></button></article>',
    ]);
  });

  it("previews a clicked snapshot in the right pane without loading it", () => {
    const other = { ...item, eventId: "other", eventName: "Other", eventAlias: null, origin: "local" as const, lastSelectedPhaseName: null };
    const { tree, html, props } = render({ items: [item, other], filteredItems: [item, other], selectedItem: other });

    collectElements(tree, "button").filter((button) => button.props.className === "snapshot-card-name")[0].props.onClick?.();
    expect(props.onSelectedKeyChange).toHaveBeenCalledWith(localSnapshotItemKey(item));
    expect(props.onSelectEvent).not.toHaveBeenCalled();

    expect(html.match(/class="snapshot-card-name" aria-pressed="true"/g)).toHaveLength(1);
    const preview = html.slice(html.indexOf('<section class="snapshot-preview"'));
    expect(html.indexOf("</article></div>")).toBeLessThan(html.indexOf('<section class="snapshot-preview"'));
    expect(preview).toContain("<h3>Tournament / Other</h3>");
    expect(preview).toContain("<dt>種別</dt><dd>ローカルイベント</dd>");
    expect(preview).toContain(`<dt>更新日時</dt><dd>${new Date(other.updatedAt).toLocaleString()}</dd>`);
    expect(preview).toContain("<dt>tournament名</dt><dd>Tournament</dd>");
    expect(preview).toContain("<dt>event名</dt><dd>Other</dd>");
    expect(preview).toContain("<dt>前回選択Phase/Pool</dt><dd>-</dd>");
  });

  it("loads the previewed snapshot from the select button in the preview pane", () => {
    const other = { ...item, eventId: "other", eventAlias: "Other" };
    const { tree, html, props } = render({ items: [item, other], filteredItems: [item, other], selectedItem: other });
    expect(html.match(/スナップショットを選択/g)).toHaveLength(1);
    expect(html).toContain('<div class="snapshot-preview-head"><h3>Other</h3><button type="button">スナップショットを選択</button></div>');

    const [preview] = collectElements(tree, SnapshotPreview);
    expect(preview.props.item).toBe(other);
    preview.props.onSelect?.(other);
    expect(props.onSelectEvent).toHaveBeenCalledWith(other);

    const onSelect = vi.fn();
    collectElements(SnapshotPreview({ item: other, busy: false, onSelect }), "button")[0].props.onClick?.();
    expect(onSelect).toHaveBeenCalledWith(other);
    expect(renderToStaticMarkup(SnapshotPreview({ item: other, busy: true, onSelect })))
      .toContain('<button type="button" disabled="">スナップショットを選択</button>');
  });

  it("shows the last selected phase and pool, or a hint without a select button while nothing is previewed", () => {
    expect(render({ selectedItem: item }).html).toContain("<dt>前回選択Phase/Pool</dt><dd>Pools / Pool A</dd>");
    const { html } = render();
    expect(html).toContain("スナップショットをクリックするとプレビューを表示します。");
    expect(html).not.toContain("<dl");
    expect(html).not.toContain("スナップショットを選択");
    expect(html).not.toContain('class="snapshot-card-name" aria-pressed="true"');
  });

  it("filters by origin from a toggle group next to the search box and clears the checks", () => {
    const { tree, html, props, setChecked } = render({ originFilter: "local" }, [localSnapshotItemKey(item)]);
    const group = html.slice(html.indexOf('<div class="snapshot-origin-filter"'), html.indexOf('<div class="bulk-selection-toolbar"'));
    expect(group).toContain('role="group" aria-label="種別で絞り込み"');
    expect([...group.matchAll(/aria-pressed="(true|false)">([^<]*)</g)].map((match) => [match[2], match[1]]))
      .toEqual([["すべて", "false"], ["start.gg", "false"], ["ローカル", "true"]]);

    const filters = collectElements(tree, "button").filter((button) => button.props.className === "ghost" && button.props["aria-pressed"] !== undefined);
    filters[1].props.onClick?.();
    expect(props.onOriginFilterChange).toHaveBeenCalledWith("startgg");
    expect(setChecked).toHaveBeenCalledWith([]);
    filters[0].props.onClick?.();
    expect(props.onOriginFilterChange).toHaveBeenLastCalledWith("all");
  });

  it("shows a no-match message and keeps the filters when filtering hides every snapshot", () => {
    const { html } = render({ filteredItems: [], originFilter: "local" });
    expect(html).toContain("一致するスナップショットがありません");
    expect(html).toContain("snapshot-origin-filter");
    expect(html).not.toContain("snapshot-preview");
  });

  it("applies bulk actions outside the list to checked search results only", () => {
    const other = { ...item, eventId: "other", eventName: "Other", eventAlias: null };
    const hidden = { ...item, eventId: "hidden" };
    const { tree, html, props, setChecked, buttons } = render(
      { items: [item, other, hidden], filteredItems: [item, other], selectedItem: other },
      [localSnapshotItemKey(item), localSnapshotItemKey(hidden)],
    );

    expect(html.indexOf("チェックした 1 件:")).toBeLessThan(html.indexOf('class="event-list '));
    buttons.find((button) => button.props.children === "削除")?.props.onClick?.();
    expect(props.onDeleteEvents).toHaveBeenCalledWith([item]);
    buttons.find((button) => button.props.children === "エクスポート")?.props.onClick?.();
    expect(props.onExportShareFiles).toHaveBeenCalledWith([item]);
    expect(props.onSelectEvent).not.toHaveBeenCalled();

    const [toolbar] = collectElements(tree, BulkSelectionToolbar);
    toolbar.props.onCheckAll?.();
    expect(setChecked).toHaveBeenCalledWith([localSnapshotItemKey(item), localSnapshotItemKey(other)]);
    toolbar.props.onClear?.();
    expect(setChecked).toHaveBeenCalledWith([]);

    collectElements(tree, BulkSelectionCheckbox)[1].props.onChange?.(true);
    const update = setChecked.mock.lastCall?.[0] as (current: string[]) => string[];
    expect(update([localSnapshotItemKey(item)])).toEqual([localSnapshotItemKey(item), localSnapshotItemKey(other)]);
  });

  it("places import and refresh at the right end of the bulk action row", () => {
    const { tree, html, props } = render();
    const row = html.slice(html.indexOf('<div class="bulk-selection-toolbar"'), html.indexOf('<div class="snapshot-browser"'));
    expect(row.match(/<button[^>]*>([^<]*)<\/button>/g)?.map((button) => button.replace(/<[^>]+>/g, "")))
      .toEqual(["検索結果を全選択", "全解除", "エクスポート", "削除", "インポート", "一覧を更新"]);
    expect(row.indexOf("削除")).toBeLessThan(row.indexOf('<div class="bulk-selection-toolbar-trailing">'));
    expect(html).not.toContain("スナップショットをインポート");
    expect(html.match(/一覧を更新/g)).toHaveLength(1);

    const [toolbar] = collectElements(tree, BulkSelectionToolbar);
    collectElements(toolbar.props.trailing, "button").find((button) => button.props.children === "一覧を更新")?.props.onClick?.();
    expect(props.onRefresh).toHaveBeenCalledOnce();
  });

  it.each([
    [{ loading: true }, "ローカルevent一覧を読み込んでいます...", ["検索結果を全選択", "全解除", "エクスポート", "削除", "更新中..."]],
    [{ items: [], filteredItems: [] }, "保存済みイベントがありません。", ["検索結果を全選択", "全解除", "エクスポート", "削除"]],
  ])("keeps import and refresh available without a list (%o)", (overrides, message, disabled) => {
    const { html } = render(overrides, [localSnapshotItemKey(item)]);
    expect(html).toContain(message);
    expect(html).toContain("インポート");
    expect(html).not.toContain("<article");
    expect(html).not.toContain("home-snapshot-search-input");
    expect(html).not.toContain("snapshot-origin-filter");
    expect(disabledButtons(html)).toEqual(disabled);
  });

  it("disables bulk actions while nothing is checked or the app is busy", () => {
    expect(disabledButtons(render().html)).toEqual(["全解除", "エクスポート", "削除"]);
    expect(disabledButtons(render({ busy: true, deletingKey: "deleting", selectedItem: item }, [localSnapshotItemKey(item)]).html))
      .toEqual(["検索結果を全選択", "全解除", "エクスポート", "削除中...", "インポート", "スナップショットを選択"]);
  });
});
