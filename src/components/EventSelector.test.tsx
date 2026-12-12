import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { localSnapshotItemKey, type LocalSnapshotEventListItem } from "./EventSelector";
import { EventSelector } from "./EventSelector";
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

describe("EventSelector", () => {
  it("renders snapshots as compact cards that keep only the single-target select action", () => {
    const { html, props, buttons } = render({ selectedItem: item });
    expect(html).toContain('class="event-list item-list-compact-list snapshot-card-list"');
    expect(html).toContain('class="event-list-item item-list-compact-card selected"');
    expect(html).toContain("Main Event");
    expect(html).toContain("Tournament");
    expect(html).not.toContain("<select");

    const card = html.slice(html.indexOf("<article"), html.indexOf("</article>"));
    expect(card).toMatch(/<input type="checkbox" class="bulk-selection-checkbox" aria-label="Main Event を一括処理の対象にする"\/><div><h3>Main Event<\/h3>/);
    expect(card.match(/<button/g)).toHaveLength(1);
    expect(card).not.toContain("<label");

    buttons.find((button) => button.props.children === "スナップショットを選択")?.props.onClick?.();
    expect(props.onSelectedKeyChange).toHaveBeenCalledWith(localSnapshotItemKey(item));
    expect(props.onSelectEvent).toHaveBeenCalledWith(item);
  });

  it("shows a no-match message when filtering hides every snapshot", () => {
    const { html } = render({ filteredItems: [], searchInput: "missing" });
    expect(html).toContain("一致するスナップショットがありません");
  });

  it("applies bulk actions outside the list to checked search results only", () => {
    const other = { ...item, eventId: "other", eventName: "Other", eventAlias: null };
    const hidden = { ...item, eventId: "hidden" };
    const { tree, html, props, setChecked, buttons } = render(
      { items: [item, other, hidden], filteredItems: [item, other] },
      [localSnapshotItemKey(item), localSnapshotItemKey(hidden)],
    );

    expect(html.indexOf("チェックした 1 件:")).toBeLessThan(html.indexOf('class="event-list '));
    buttons.find((button) => button.props.children === "削除")?.props.onClick?.();
    expect(props.onDeleteEvents).toHaveBeenCalledWith([item]);
    buttons.find((button) => button.props.children === "エクスポート")?.props.onClick?.();
    expect(props.onExportShareFiles).toHaveBeenCalledWith([item]);

    const [toolbar] = collectElements(tree, BulkSelectionToolbar);
    toolbar.props.onCheckAll?.();
    expect(setChecked).toHaveBeenCalledWith([localSnapshotItemKey(item), localSnapshotItemKey(other)]);
    toolbar.props.onClear?.();
    expect(setChecked).toHaveBeenCalledWith([]);

    collectElements(tree, BulkSelectionCheckbox)[1].props.onChange?.(true);
    const update = setChecked.mock.lastCall?.[0] as (current: string[]) => string[];
    expect(update([localSnapshotItemKey(item)])).toEqual([localSnapshotItemKey(item), localSnapshotItemKey(other)]);
  });

  it("disables bulk actions while nothing is checked or the app is busy", () => {
    const disabledButtons = (html: string) => [...html.matchAll(/<button[^>]*disabled=""[^>]*>([^<]*)<\/button>/g)].map((match) => match[1]);
    expect(disabledButtons(render().html)).toEqual(["全解除", "エクスポート", "削除"]);
    expect(disabledButtons(render({ busy: true, deletingKey: "deleting" }, [localSnapshotItemKey(item)]).html))
      .toEqual(["スナップショットをインポート", "検索結果を全選択", "全解除", "エクスポート", "削除中...", "スナップショットを選択"]);
  });
});
