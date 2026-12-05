import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { localSnapshotItemKey, type LocalSnapshotEventListItem } from "./EventSelector";
import { EventSelector } from "./EventSelector";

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

function collectButtons(node: React.ReactNode): React.ReactElement<{
  children?: React.ReactNode;
  onClick?: () => void;
}>[] {
  if (Array.isArray(node)) {
    return node.flatMap(collectButtons);
  }
  if (!React.isValidElement(node)) {
    return [];
  }

  const element = node as React.ReactElement<{
    children?: React.ReactNode;
    onClick?: () => void;
  }>;
  const children = collectButtons(element.props.children);
  return element.type === "button" ? [element, ...children] : children;
}

describe("EventSelector", () => {
  it("renders snapshots as compact selectable cards with per-item actions", () => {
    vi.mocked(React.useRef).mockReturnValue({ current: null });
    const onSelectedKeyChange = vi.fn();
    const onSelectEvent = vi.fn();
    const onDeleteEvent = vi.fn();
    const onExportShareFile = vi.fn();
    const tree = EventSelector({
      items: [item],
      filteredItems: [item],
      loading: false,
      searchInput: "",
      onSearchInputChange: vi.fn(),
      selectedItem: item,
      onSelectedKeyChange,
      deletingKey: "",
      busy: false,
      onRefresh: vi.fn(),
      onSelectEvent,
      onDeleteEvent,
      onImportShareFile: vi.fn(),
      onExportShareFile,
    });

    const html = renderToStaticMarkup(tree);
    expect(html).toContain('class="event-list item-list-compact-list snapshot-card-list"');
    expect(html).toContain('class="event-list-item item-list-compact-card selected"');
    expect(html).toContain("Main Event");
    expect(html).toContain("Tournament");
    expect(html).not.toContain("<select");

    const buttons = collectButtons(tree);
    buttons.find((button) => button.props.children === "スナップショットを選択")?.props.onClick?.();
    buttons.find((button) => button.props.children === "削除")?.props.onClick?.();
    buttons.find((button) => button.props.children === "エクスポート")?.props.onClick?.();

    const itemKey = localSnapshotItemKey(item);
    expect(onSelectedKeyChange).toHaveBeenCalledWith(itemKey);
    expect(onSelectEvent).toHaveBeenCalledWith(item);
    expect(onDeleteEvent).toHaveBeenCalledWith(item);
    expect(onExportShareFile).toHaveBeenCalledWith(item);
  });

  it("shows a no-match message when filtering hides every snapshot", () => {
    vi.mocked(React.useRef).mockReturnValue({ current: null });
    const tree = EventSelector({
      items: [item],
      filteredItems: [],
      loading: false,
      searchInput: "missing",
      onSearchInputChange: vi.fn(),
      selectedItem: null,
      onSelectedKeyChange: vi.fn(),
      deletingKey: "",
      busy: false,
      onRefresh: vi.fn(),
      onSelectEvent: vi.fn(),
      onDeleteEvent: vi.fn(),
      onImportShareFile: vi.fn(),
      onExportShareFile: vi.fn(),
    });

    expect(renderToStaticMarkup(tree)).toContain("一致するスナップショットがありません");
  });
});
