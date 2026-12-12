import * as React from "react";
import { Children, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setLanguage } from "../i18n";
import { EntrantList, EventSetting, type EventSettingProps } from "./EventSetting";

vi.mock("react", { spy: true });

function setup(): EventSettingProps {
  return {
    event: {
      slug: "test", eventId: "event", hasSelectedEvent: true,
      tournamentName: "Tournament", eventName: "Event", busy: false, playerDisplayReady: true,
      canUpdateSnapshot: false, eventAliasDraft: "", initialSeedPhaseName: "",
      initialSeedEntrantCount: 0, canShuffleInitialSeeds: false, canRestoreInitialSeeds: false,
    },
    rules: {
      sideDecisionMethod: "upper_1p", itemLists: [], categorySlotListIds: ["", "", ""],
      categorySlotMinCounts: [0, 0, 0], categorySlotMaxCounts: [1, 1, 1],
      categorySlotAllowDuplicates: [false, false, false], totalItemMinCount: 0,
      totalItemMaxCount: 3, useAliasName: false,
    },
    playerMeta: {
      selectedEventEntrants: [{ entrantId: "player", entrantName: "Player", aliasName: "日本語の名前" }],
      selectedEventMetaEntrantCount: 1, selectedEntrantId: "player", selectedEntrantName: "Player",
      selectedEntrantAliasName: "日本語の名前", selectedEntrantSkillTier: "", skillTierErrors: [],
      canRestoreSkillTier: false,
      configuredCategorySlots: [],
      selectedCategoryUsageList: [], draftSelectionsBySlot: [], validationErrors: [],
      canSavePlayerMeta: true,
    },
    actions: {
      onUpdateSnapshot: vi.fn(), onShuffleInitialSeeds: vi.fn(), onRestoreInitialSeeds: vi.fn(),
      onEventAliasDraftChange: vi.fn(), onSaveEventAlias: vi.fn(), onSideDecisionMethodChange: vi.fn(),
      onApplySideDecisionMethod: vi.fn(), onCategoryListChange: vi.fn(), onCategoryMinChange: vi.fn(),
      onCategoryMaxChange: vi.fn(), onCategoryAllowDuplicatesChange: vi.fn(), onTotalItemMinChange: vi.fn(),
      onTotalItemMaxChange: vi.fn(), onUseAliasNameChange: vi.fn(), onRefreshPlayerDisplay: vi.fn(),
      onSaveEventManagementSetting: vi.fn(), onSelectEntrant: vi.fn(), onAddDraftSelection: vi.fn(),
      onRemoveDraftSelection: vi.fn(), onSavePlayerAliasName: vi.fn(), onSavePlayerSkillTier: vi.fn(),
      onSkillTierChange: vi.fn(), onSavePlayerSelections: vi.fn(),
      onRestorePlayerSkillTier: vi.fn(),
      onEntrantAliasNameChange: vi.fn(),
    },
  };
}

function buttons(node: ReactNode): Array<{ label: string; disabled?: boolean; click?: () => void }> {
  return Children.toArray(node).flatMap((child) => {
    if (!isValidElement<{ children?: ReactNode; disabled?: boolean; onClick?: () => void }>(child)) return [];
    return child.type === "button"
      ? [{
        label: Children.toArray(child.props.children).join(""),
        disabled: child.props.disabled, click: child.props.onClick,
      }]
      : buttons(child.props.children);
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  setLanguage("ja");
});

describe("player metadata save controls", () => {
  it.each([
    ["  ALI  ", ["Alice"]],
    ["second", ["Bob"]],
    ["  ", ["Alice", "Bob"]],
    ["missing", []],
  ])("filters participants by name or alias for %s", (query, expected) => {
    const entrants = [
      { entrantId: "a", entrantName: "Alice", aliasName: "First" },
      { entrantId: "b", entrantName: "Bob", aliasName: "Second" },
    ];
    vi.mocked(React.useState).mockImplementationOnce(() => [query, vi.fn()]);
    const tree = EntrantList({ entrants, selectedEntrantId: "a", onSelectEntrant: vi.fn() });
    const html = renderToStaticMarkup(tree);
    for (const entrant of entrants) {
      expect(html.includes(`<h4>${entrant.aliasName}</h4>`)).toBe(expected.includes(entrant.entrantName));
    }
    expect(html.includes("検索条件に一致する参加者がいません。")).toBe(expected.length === 0);
  });

  it("updates the search query from the search input", () => {
    const setQuery = vi.fn();
    vi.mocked(React.useState).mockImplementationOnce(() => ["", setQuery]);
    const tree = EntrantList({ entrants: [], selectedEntrantId: "", onSelectEntrant: vi.fn() });
    const label = Children.toArray(tree.props.children)[0];
    expect(isValidElement<{ children: ReactNode }>(label)).toBe(true);
    if (!isValidElement<{ children: ReactNode }>(label)) throw new Error("Missing search label");
    const input = Children.toArray(label.props.children)[1];
    expect(isValidElement<{ onChange: (event: { currentTarget: { value: string } }) => void }>(input)).toBe(true);
    if (!isValidElement<{ onChange: (event: { currentTarget: { value: string } }) => void }>(input)) throw new Error("Missing search input");
    input.props.onChange({ currentTarget: { value: "Alice" } });
    expect(setQuery).toHaveBeenCalledWith("Alice");
  });

  it.each([7, 0, null])("shows the alias first and the original name below for skill %s", (skill) => {
    const props = setup();
    props.playerMeta.selectedEventEntrants[0] = {
      ...props.playerMeta.selectedEventEntrants[0], aliasName: "Alias", skill,
    };
    props.seedSwap = {
      active: false, available: true, busy: false, eventId: "event",
      positions: [
        { entrantId: "player", phaseGroupId: "pool-1", poolName: "1", seedNum: 2 },
        { entrantId: "other", phaseGroupId: "pool-2", poolName: "2", seedNum: 3 },
      ],
      onToggle: vi.fn(), onSwap: vi.fn(),
    };
    const html = renderToStaticMarkup(<EventSetting {...props} />);
    const skillHtml = `<span class="meta entrant-list-skill">Skill Tier: ${skill ?? "-"}</span>`;
    expect(html).toContain("<h4>Alias</h4>");
    expect(html).toContain(`<div class="entrant-list-meta-row">${skillHtml}<span class="meta entrant-list-seed" title="Pool 1 / Seed 2">Pool 1 / Seed 2</span></div>`);
    expect(html).toContain('<div class="entrant-list-meta-row"><span class="meta entrant-list-original-name">プレイヤー名: Player</span></div>');
    expect(html).not.toContain("Pool 2 / Seed 3");
  });

  it.each([false, true])("displays the alias as the participant name when useAliasName is %s", (useAliasName) => {
    const props = setup();
    props.rules.useAliasName = useAliasName;
    props.playerMeta.selectedEventEntrants[0].aliasName = "Alias";
    const html = renderToStaticMarkup(<EventSetting {...props} />);
    expect(html).toContain("<h4>Alias</h4>");
    expect(html).toContain('<span class="meta entrant-list-original-name">プレイヤー名: Player</span>');
  });

  it("shows skill even when no seed is assigned", () => {
    const props = setup();
    props.playerMeta.selectedEventEntrants[0].skill = 7;
    expect(renderToStaticMarkup(<EventSetting {...props} />))
      .toContain('<div class="entrant-list-meta-row"><span class="meta entrant-list-skill">Skill Tier: 7</span></div>');
  });

  it("shows a dash for an unset skill even without an alias or seed", () => {
    const props = setup();
    props.playerMeta.selectedEventEntrants[0].aliasName = "";
    const html = renderToStaticMarkup(<EventSetting {...props} />);
    expect(html).toContain('<div class="entrant-list-meta-row"><span class="meta entrant-list-skill">Skill Tier: -</span></div>');
    expect(html).toContain("<h4>Player</h4>");
    expect(html).toContain('<span class="meta entrant-list-original-name">プレイヤー名: Player</span>');
  });

  it("offers skill restoration only when an imported value exists, independently of validation", () => {
    const props = setup();
    const label = "スナップショットに同期";
    expect(buttons(EventSetting(props)).find((button) => button.label === label)).toBeUndefined();
    props.playerMeta.canRestoreSkillTier = true;
    props.playerMeta.skillTierErrors = ["invalid"];
    props.playerMeta.validationErrors = ["invalid selections"];
    const restore = buttons(EventSetting(props)).find((button) => button.label === label);
    expect(restore?.disabled).toBe(false);
    restore?.click?.();
    expect(props.actions.onRestorePlayerSkillTier).toHaveBeenCalledOnce();
    props.playerMeta.canSavePlayerMeta = false;
    expect(buttons(EventSetting(props)).find((button) => button.label === label)?.disabled).toBe(true);
    setLanguage("en");
    expect(renderToStaticMarkup(<EventSetting {...props} />)).toContain("Sync with snapshot");
  });

  it("collapses item category settings by default and combines the participant heading and count", () => {
    const html = renderToStaticMarkup(<EventSetting {...setup()} />);
    expect(html).toMatch(/<details class="item-category-settings"><summary><h3>アイテム選択の設定<\/h3><\/summary>[\s\S]*カテゴリは最大3つまで設定できます。[\s\S]*<\/details>/);
    const itemSettings = html.match(/<details class="item-category-settings">[\s\S]*?<\/details>/)?.[0] ?? "";
    expect(itemSettings).not.toContain("プレイヤー表示");
    expect(itemSettings).not.toContain("設定の適用&amp;保存");
    expect(html).toMatch(/<details class="item-category-settings">[\s\S]*?<\/details>[\s\S]*設定の適用&amp;保存[\s\S]*<h3>プレイヤー情報の設定<\/h3>[\s\S]*<\/section><section class="panel"[^>]*><h3>プレイヤー表示<\/h3>/);
    expect(html).toMatch(/class="setting-row-fields side-decision"><p class="setting-row-title">1P\/2P決定方法<\/p><select/);
    expect(html).toMatch(/class="setting-row save"><button[^>]*>設定の適用&amp;保存<\/button><p class="meta">1P\/2P決定方法とアイテム選択カテゴリの設定を適用して保存します。<\/p>/);
    expect(html).toContain("1P/2P決定方法とアイテム選択カテゴリの設定を適用して保存します。");
    expect(html).not.toMatch(/<details[^>]*\bopen\b/);
    expect(html).toContain("<h3>参加者一覧(1 人)</h3>");
    expect(html).not.toContain("参加人数:");
    expect(html).not.toContain("プレイヤー一覧 (seed順)");
  });

  it("saves the player display checkbox independently and disables it while busy", () => {
    const props = setup();
    const findCheckbox = (node: ReactNode): React.ReactElement<{
      id?: string;
      onChange?: (event: { currentTarget: { checked: boolean } }) => void;
    }> | undefined => {
      for (const child of Children.toArray(node)) {
        if (!isValidElement<{ id?: string; children?: ReactNode; onChange?: (event: { currentTarget: { checked: boolean } }) => void }>(child)) continue;
        if (child.type === "input" && child.props.id === "use-player-alias-name") return child;
        const found = findCheckbox(child.props.children);
        if (found) return found;
      }
      return undefined;
    };
    findCheckbox(EventSetting(props))?.props.onChange?.({ currentTarget: { checked: true } });
    expect(props.actions.onUseAliasNameChange).toHaveBeenCalledWith(true);
    expect(props.actions.onSaveEventManagementSetting).not.toHaveBeenCalled();
    props.event.busy = true;
    expect(renderToStaticMarkup(<EventSetting {...props} />))
      .toMatch(/id="use-player-alias-name" type="checkbox" disabled=""/);
    expect(buttons(EventSetting(props)).find((button) => button.label === "設定の適用&保存")?.disabled).toBe(true);
    props.event.busy = false;
    props.event.playerDisplayReady = false;
    expect(renderToStaticMarkup(<EventSetting {...props} />))
      .toMatch(/id="use-player-alias-name" type="checkbox" disabled=""/);
  });

  it("keeps player display controls available with no participants", () => {
    const props = setup();
    props.playerMeta.selectedEventEntrants = [];
    const html = renderToStaticMarkup(<EventSetting {...props} />);
    expect(html).toContain("参加者が見つかりません。");
    expect(html).toContain('id="use-player-alias-name"');
  });

  it("describes local seed shuffle without promising start.gg reporting", () => {
    const props = setup();
    props.event.isLocalEvent = true;
    props.event.canShuffleInitialSeeds = true;
    props.seedSwap = {
      active: true, available: true, busy: false, eventId: "event",
      positions: [], onToggle: vi.fn(), onSwap: vi.fn(),
    };
    const html = renderToStaticMarkup(<EventSetting {...props} />);
    expect(html).toContain("試合開始前のみ操作できます（不戦勝を除く）。");
    expect(html).not.toContain("変更はOFF後の結果報告でstart.ggへ反映します。");
    expect(html).toMatch(/<h3>Seed設定<\/h3><p class="meta">対象:[\s\S]*?同Tier内はランダム[\s\S]*?<\/p><p class="meta">試合開始前のみ操作できます（不戦勝を除く）。<\/p><div class="entrant-meta-actions"><div class="seed-swap-toolbar"><button[^>]*>プレイヤー入替モード: ON<\/button><\/div><button[^>]*>Seedをシャッフル<\/button><button[^>]*>スナップショット時に戻す<\/button><\/div>/);
    expect(buttons(EventSetting(props)).find((button) => button.label === "Seedをシャッフル")?.disabled).toBe(false);
  });

  it("summarizes start.gg seed requirements before the controls even with swap mode off", () => {
    const props = setup();
    props.seedSwap = {
      active: false, available: true, busy: false, eventId: "event", requiresSeedReport: true,
      positions: [], onToggle: vi.fn(), onSwap: vi.fn(),
    };
    const html = renderToStaticMarkup(<EventSetting {...props} />);
    expect(html).toMatch(/<h3>Seed設定<\/h3>[\s\S]*?未報告結果がない場合[\s\S]*?OFF後の結果報告でstart.ggへ反映[\s\S]*?<div class="seed-swap-toolbar"><button[^>]*>プレイヤー入替モード: OFF<\/button><\/div>/);
    expect(html).not.toContain("入替後は入替モードをOFFにし、結果報告でSeed変更をstart.ggへ反映してください。");
  });

  it.each([
    [false, true, false, true, true],
    [true, true, false, true, false],
    [true, false, false, true, true],
    [true, true, true, true, true],
    [true, true, false, false, true],
  ])("enables shuffle only in available, idle swap mode (active=%s, available=%s, busy=%s, eligible=%s)",
    (active, available, busy, eligible, disabled) => {
      const props = setup();
      props.event.canShuffleInitialSeeds = eligible;
      props.seedSwap = { active, available, busy, eventId: "event", positions: [], onToggle: vi.fn(), onSwap: vi.fn() };
      expect(buttons(EventSetting(props)).find((button) => button.label === "Seedをシャッフル")?.disabled).toBe(disabled);
    });

  it("keeps the alias save enabled while invalid selections cannot be saved", () => {
    const props = setup();
    props.playerMeta.validationErrors = ["選択数が不足しています。"];
    const controls = buttons(EventSetting(props));
    expect(controls.filter((button) => button.label === "保存")[0]?.disabled).toBe(false);
    expect(controls.filter((button) => button.label === "保存")[2]?.disabled).toBe(true);
    expect(controls.filter((button) => button.label === "保存")[1]?.disabled).toBe(false);
    expect(renderToStaticMarkup(<EventSetting {...props} />)).not.toContain("このプレイヤーを保存");
  });

  it("binds each button to its own save action", () => {
    const props = setup();
    const controls = buttons(EventSetting(props));
    controls.filter((button) => button.label === "保存")[0]?.click?.();
    expect(props.actions.onSavePlayerAliasName).toHaveBeenCalledOnce();
    expect(props.actions.onSavePlayerSelections).not.toHaveBeenCalled();
    controls.filter((button) => button.label === "保存")[1]?.click?.();
    expect(props.actions.onSavePlayerSkillTier).toHaveBeenCalledOnce();
    controls.filter((button) => button.label === "保存")[2]?.click?.();
    expect(props.actions.onSavePlayerAliasName).toHaveBeenCalledOnce();
    expect(props.actions.onSavePlayerSelections).toHaveBeenCalledOnce();
  });

  it("places each metadata save button beside its input", () => {
    const props = setup();
    props.playerMeta.canRestoreSkillTier = true;
    const html = renderToStaticMarkup(<EventSetting {...props} />);
    expect(html).toMatch(/entrant-meta-field-row"><label[^>]*>エイリアス名<input[\s\S]*?<\/label><button[^>]*aria-label="エイリアス名を保存"[^>]*>保存<\/button><\/div>/);
    expect(html).toMatch(/entrant-meta-field-row entrant-meta-skill-row"><label[^>]*>Skill Tier<input[\s\S]*?<\/label><button[^>]*>スナップショットに同期<\/button><button[^>]*aria-label="Skill Tierを保存"[^>]*>保存<\/button><\/div>/);
    expect(html).toMatch(/<h3>プレイヤー情報の設定<\/h3>[\s\S]*<h3>アイテム選択<\/h3>[\s\S]*<button[^>]*aria-label="アイテムの選択状態を保存"[^>]*>保存<\/button>/);
  });

  it("disables both saves when saving is unavailable", () => {
    const props = setup();
    props.playerMeta.canSavePlayerMeta = false;
    const controls = buttons(EventSetting(props));
    expect(controls.filter((button) => button.label === "保存")[0]?.disabled).toBe(true);
    expect(controls.filter((button) => button.label === "保存")[2]?.disabled).toBe(true);
    expect(controls.filter((button) => button.label === "保存")[1]?.disabled).toBe(true);
  });

  it("provides English labels without translating the player's input", () => {
    setLanguage("en");
    const html = renderToStaticMarkup(<EventSetting {...setup()} />);
    expect(html).toContain('aria-label="Save alias">Save</button>');
    expect(html).toContain('aria-label="Save item selections">Save</button>');
    expect(html).toContain("<h3>Player information settings</h3>");
    expect(html).toContain("<h3>Item selection</h3>");
    expect(html).toContain("Skill tier");
    expect(html).toContain('aria-label="Save skill tier">Save</button>');
    expect(html).toContain("Item selection settings");
    expect(html).toContain("Participants (1)");
    expect(html).toContain("Search participants");
    expect(html).toContain("Search by player name or alias");
    expect(html).toContain('value="日本語の名前"');
  });
});
