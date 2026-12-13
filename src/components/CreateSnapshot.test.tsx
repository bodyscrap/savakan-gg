import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CreateLocalEventSnapshotInput, LocalEventPhaseConfig } from "../domain/tournamentWorkspaceRepository";
import { setLanguage } from "../i18n";
import { CreateSnapshot } from "./CreateSnapshot";
import { defaultLocalEventRegistration } from "../domain/localEventRegistration";

vi.mock("react", { spy: true });
let registration = defaultLocalEventRegistration();

afterEach(() => {
  registration = defaultLocalEventRegistration();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
  setLanguage("ja");
});

function renderLocalPhases(
  phaseCount: number,
  bracketType: LocalEventPhaseConfig["bracketType"],
  playersPerPool: number,
  poolCount = 1,
): string {
  mockLocalPhaseState(phaseCount, bracketType, playersPerPool, poolCount);
  return renderToStaticMarkup(snapshotElement());
}

function mockLocalPhaseState(
  phaseCount: number,
  bracketType: LocalEventPhaseConfig["bracketType"],
  playersPerPool: number,
  poolCount = 1,
  checked = true,
  requireItemSelections = true,
  selectionsConfirmed = true,
  grandFinalReset = true,
  winsRequired = 10,
  registrationPending = false,
) {
  const phases: LocalEventPhaseConfig[] = Array.from({ length: 3 }, (_, index) => ({
    name: `Custom phase ${index + 1}`,
    poolCount: index + 1 === phaseCount ? poolCount : 1,
    bracketType,
    qualifiersPerPool: playersPerPool * poolCount,
    tiebreakOrder: ["TOTAL_SETS_WON", "GAME_RATIO", "HEAD_TO_HEAD"],
    enabledTiebreakRules: ["TOTAL_SETS_WON", "GAME_RATIO", "HEAD_TO_HEAD"],
    thirdPlaceMatch: checked,
    fifthPlaceMatch: checked,
    grandFinalReset,
    firstToNWins: bracketType === "FIRST_TO_N_WINS"
      ? {
        phaseSetCount: winsRequired * 2 - 1,
        winsRequired,
        playerOneEntrantId: "player-0",
        playAllMatches: false,
        drawCountsAsWin: false,
        suddenDeath: false,
      }
      : undefined,
  }));
  registration = {
      ...defaultLocalEventRegistration(),
      requireItemSelections,
      participants: Array.from({ length: phaseCount === 1 ? playersPerPool * poolCount : 32 }, (_, index) => ({
        entrantId: `player-${index}`, name: `Player ${index}`, categorySelections: [[], [], []], selectionsConfirmed,
      })),
    };
  const states: unknown[] = [
    "local", "Tournament", "Event", "Alias", false,
    phaseCount, null, phases, registrationPending,
  ];
  for (const state of states) {
    vi.mocked(React.useState).mockImplementationOnce(() => [state, vi.fn()]);
  }
}

function snapshotElement() {
  return <CreateSnapshot
    registration={registration} onRegistrationChange={vi.fn()}
    itemLists={[]}
    token="" onTokenChange={vi.fn()}
    createTournamentSlug="" onCreateTournamentSlugChange={vi.fn()}
    createBusy={false} canLoadPreview={false}
    onSaveToken={vi.fn()} onLoadPreview={vi.fn()}
    createPreview={null} createPreviewLoadFailed={false}
    createEventSearchInput="" onEventSearchInputChange={vi.fn()}
    createFilteredEvents={[]} createSelectedEventId="" onEventDropdownChange={vi.fn()}
    createEventAlias="" onEventAliasChange={vi.fn()}
    canCreateSnapshot={false} onCreateSnapshot={vi.fn()}
    senderUserId="sender" canCreateLocalSnapshot onCreateLocalSnapshot={vi.fn()}
    savedEventSelector={<section className="panel">saved event selector</section>}
  />;
}

function clickLocalEventCreateButton(form: React.ReactElement) {
  const findClick = (node: React.ReactNode): (() => void) | null => {
    if (Array.isArray(node)) {
      for (const child of node) {
        const click = findClick(child);
        if (click) return click;
      }
      return null;
    }
    if (!React.isValidElement(node)) return null;
    const props = node.props as {
      type?: string;
      children?: React.ReactNode;
      onClick?: () => void;
    };
    if (props.type === "button" && props.children === "ローカルeventを作成" && props.onClick) {
      return props.onClick;
    }
    return findClick(props.children);
  };
  const click = findClick(form);
  expect(click).toBeTypeOf("function");
  click?.();
}

describe("snapshot creation defaults", () => {
  const storageKey = "savakan-gg.snapshot-source.v1";

  it("uses the same parent-owned participants after source changes and form remounts", () => {
    registration = {
      ...defaultLocalEventRegistration(),
      participants: [{ entrantId: "retained", name: "Retained Player", skill: 7, categorySelections: [[], [], []], selectionsConfirmed: true }],
    };
    const onRegistrationChange = vi.fn();
    for (const source of ["local", "startgg", "local"] as const) {
      vi.mocked(React.useState).mockImplementationOnce(() => [source, vi.fn()]);
      const tree = CreateSnapshot({ ...snapshotElement().props, onRegistrationChange });
      const localForm = tree.props.children[2];
      expect(localForm.props.registration).toBe(registration);
      expect(localForm.props.onRegistrationChange).toBe(onRegistrationChange);
      expect(localForm.props.visible).toBe(source === "local");
    }
    vi.stubGlobal("window", { localStorage: { getItem: () => "local" } });
    const html = renderToStaticMarkup(snapshotElement());
    expect(html).toContain("Retained Player");
    expect(html).toContain("参加者一覧(1 人)");
  });

  it("places the phase count at the start of phase settings after the local event name fields", () => {
    const html = renderLocalPhases(1, "DOUBLE_ELIMINATION", 8);
    expect(html).toContain("<h2>ローカルevent名の設定</h2>");
    expect(html).toMatch(/class="local-event-name-fields">[\s\S]*tournament名[\s\S]*event名[\s\S]*エイリアス名[\s\S]*?<\/div>/);
    expect(html).toMatch(/<h2>フェーズ設定<\/h2><label class="local-event-phase-count-field">フェーズ数<select[\s\S]*?<\/label><div class="local-event-phase-scroll">/);
    expect(html).not.toContain("local-event-size-fields");
    expect(html).not.toContain("参加人数:");
    expect(html).toContain("参加者一覧(8 人)");
  });

  it.each([
    ["startgg", "start.gg eventの取り込み"],
    ["local", "ローカル eventの作成"],
    ["saved", "作成済みeventの選択"],
  ] as const)("restores the saved %s mode", (source, label) => {
    const getItem = vi.fn(() => source);
    vi.stubGlobal("window", { localStorage: { getItem } });
    const html = renderToStaticMarkup(snapshotElement());
    expect(getItem).toHaveBeenCalledWith(storageKey);
    expect(html).toContain(`<input type="radio" checked=""/> ${label}`);
  });

  it("shows the mode heading followed by the mode options in both languages", () => {
    const japanese = renderToStaticMarkup(snapshotElement());
    expect(japanese).toContain('<h2>モード選択</h2><div class="snapshot-source-options" role="group" aria-label="モード選択"><label><input type="radio" checked=""/> start.gg eventの取り込み</label><label><input type="radio"/> ローカル eventの作成</label><label><input type="radio"/> 作成済みeventの選択</label></div>');

    setLanguage("en");
    const english = renderToStaticMarkup(snapshotElement());
    expect(english).toContain('<h2>Mode</h2><div class="snapshot-source-options" role="group" aria-label="Mode"><label><input type="radio" checked=""/> Import start.gg event</label><label><input type="radio"/> Create local event</label><label><input type="radio"/> Select existing event</label></div>');
  });

  it("shows the saved event selector only in its own mode", () => {
    for (const source of ["startgg", "local", "saved"] as const) {
      vi.mocked(React.useState).mockImplementationOnce(() => [source, vi.fn()]);
      const html = renderToStaticMarkup(snapshotElement());
      expect(html.includes("saved event selector")).toBe(source === "saved");
      expect(html.includes("<h2>APIトークンの設定</h2>")).toBe(source === "startgg");
      expect(html.includes("<h2>ローカルevent名の設定</h2>")).toBe(source === "local");
    }
  });

  it("labels the start.gg snapshot import section and button in both languages", () => {
    const japanese = renderToStaticMarkup(snapshotElement());
    expect(japanese).toContain("<h2>スナップショットの取り込み</h2>");
    expect(japanese).toContain('<button type="button" disabled="">取り込み</button>');

    setLanguage("en");
    const english = renderToStaticMarkup(snapshotElement());
    expect(english).toContain("<h2>Import snapshot</h2>");
    expect(english).toContain('<button type="button" disabled="">Import</button>');
  });

  it("defaults to start.gg when no preference has been saved", () => {
    vi.stubGlobal("window", { localStorage: { getItem: () => null } });
    expect(renderToStaticMarkup(snapshotElement())).toContain(
      '<input type="radio" checked=""/> start.gg eventの取り込み',
    );
  });

  it("restores and saves the local tournament name preference", () => {
    const storageKey = "savakan-gg.local-tournament-name.v1";
    const setItem = vi.fn();
    const getItem = vi.fn((key: string) => key === storageKey ? "Saved Tournament" : "local");
    vi.stubGlobal("window", { localStorage: { getItem, setItem } });
    vi.mocked(React.useState).mockImplementation((...args: unknown[]) => {
      const initialState = args[0];
      const state = typeof initialState === "function" ? (initialState as () => unknown)() : initialState;
      return [state, vi.fn()] as [unknown, React.Dispatch<unknown>];
    });
    vi.mocked(React.useEffect).mockImplementation(() => {});

    const tree = CreateSnapshot(snapshotElement().props);
    const localFormElement = tree.props.children[2];
    const localForm = localFormElement.type(localFormElement.props);
    const tournamentInput = localForm.props.children[0].props.children[1].props.children.props.children[0].props.children[1];

    expect(tournamentInput.props.value).toBe("Saved Tournament");
    tournamentInput.props.onChange({ currentTarget: { value: "Updated Tournament" } });
    expect(setItem).toHaveBeenCalledWith(storageKey, "Updated Tournament");
  });

  it.each(["invalid", "unavailable"])("reports %s storage and keeps the default usable", (mode) => {
    const error = new Error("Storage unavailable");
    const report = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("window", { localStorage: {
      getItem: () => {
        if (mode === "unavailable") throw error;
        return "invalid";
      },
    } });
    expect(renderToStaticMarkup(snapshotElement())).toContain(
      '<input type="radio" checked=""/> start.gg eventの取り込み',
    );
    expect(report).toHaveBeenCalledWith(
      mode === "invalid" ? "Invalid stored snapshot source preference." : "Unable to read the snapshot source preference.",
      mode === "invalid" ? "invalid" : error,
    );
  });

  it.each(["startgg", "local", "saved"] as const)("saves %s immediately when selected", (source) => {
    const setItem = vi.fn();
    const setSource = vi.fn();
    vi.stubGlobal("window", { localStorage: { setItem } });
    vi.mocked(React.useState).mockImplementationOnce(() => ["startgg", setSource]);
    const tree = CreateSnapshot(snapshotElement().props);
    const radios = tree.props.children[0].props.children[1].props.children;
    radios[["startgg", "local", "saved"].indexOf(source)].props.children[0].props.onChange();
    expect(setSource).toHaveBeenCalledWith(source);
    expect(setItem).toHaveBeenCalledWith(storageKey, source);
  });

  it("reports saving failures while still updating the current selection", () => {
    const error = new Error("Storage unavailable");
    const setSource = vi.fn();
    const report = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("window", { localStorage: { setItem: () => { throw error; } } });
    vi.mocked(React.useState).mockImplementationOnce(() => ["startgg", setSource]);
    const tree = CreateSnapshot(snapshotElement().props);
    tree.props.children[0].props.children[1].props.children[1].props.children[0].props.onChange();
    expect(setSource).toHaveBeenCalledWith("local");
    expect(report).toHaveBeenCalledWith("Unable to save the snapshot source preference.", error);
  });

  it("prefixes the default event name and alias with the local date", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 2, 23, 45));
    vi.stubGlobal("window", { localStorage: {
      getItem: (key: string) => key === storageKey ? "local" : null,
    } });
    const html = renderToStaticMarkup(snapshotElement());
    expect(html).toContain('value="2026-01-02 Local Event"');
    expect(html).toContain('value="Local Tournament / 2026-01-02 Local Event"');
    expect(html).not.toContain("Local Event 2026-01-02");
    expect(html).toContain('<input type="checkbox" checked=""/>GF Reset');
  });
});

describe("local event phase settings", () => {
  it.each([false, true])("submits GF Reset=%s for all double-elimination phases", (enabled) => {
    vi.mocked(React.useEffect).mockImplementation(() => {});
    mockLocalPhaseState(3, "DOUBLE_ELIMINATION", 8, 1, false, true, true, enabled);
    const onCreate = vi.fn<(input: CreateLocalEventSnapshotInput) => void>();
    const tree = CreateSnapshot({ ...snapshotElement().props, onCreateLocalSnapshot: onCreate });
    const localForm = tree.props.children[2];
    const form = localForm.type(localForm.props);
    const html = renderToStaticMarkup(form);
    expect(html.match(new RegExp(`<input type="checkbox"${enabled ? ' checked=""' : ""}/>GF Reset`, "g")))
      .toHaveLength(3);
    clickLocalEventCreateButton(form);
    expect(onCreate.mock.calls[0][0].phases.map((phase) => phase.grandFinalReset)).toEqual([enabled, enabled, enabled]);
  });

  it.each(["SINGLE_ELIMINATION", "ROUND_ROBIN"] as const)("does not show GF Reset for %s", (type) => {
    expect(renderLocalPhases(1, type, 8)).not.toContain("GF Reset");
  });

  it("shows First to N wins controls for a two-player local event", () => {
    const html = renderLocalPhases(1, "FIRST_TO_N_WINS", 2);
    expect(html).toMatch(/<option value="FIRST_TO_N_WINS"[^>]*>First to N wins<\/option>/);
    expect(html).toContain("目標勝利数");
    expect(html).not.toContain("先にこのSet数勝利したプレイヤーが勝ちとなります。");
    expect(html).toContain("総試合数: 19試合 (2N-1)");
    expect(html).toContain("初期1Pプレイヤー");
    expect(html).toContain("全試合の実施");
    expect(html).toContain("ドローを勝利にカウント");
    expect(html).toContain("サドンデス");
    expect(html).toContain("Player 0");
    expect(html).toContain("Player 1");
  });

  it("derives the total scheduled matches as 2N-1 from the target wins", () => {
    vi.mocked(React.useEffect).mockImplementation(() => {});
    mockLocalPhaseState(1, "FIRST_TO_N_WINS", 2, 1, true, true, true, true, 3);
    const onCreate = vi.fn<(input: CreateLocalEventSnapshotInput) => void>();
    const tree = CreateSnapshot({ ...snapshotElement().props, onCreateLocalSnapshot: onCreate });
    const localForm = tree.props.children[2];
    const form = localForm.type(localForm.props);

    expect(renderToStaticMarkup(form)).toContain("総試合数: 5試合 (2N-1)");
    clickLocalEventCreateButton(form);
    expect(onCreate.mock.calls[0][0].phases[0].firstToNWins).toMatchObject({
      winsRequired: 3,
      phaseSetCount: 5,
    });
  });

  it("does not allow First to N wins to span multiple phases", () => {
    const html = renderLocalPhases(2, "FIRST_TO_N_WINS", 2);
    expect(html).toMatch(/<option value="2"[^>]*disabled/);
    expect(html).toContain("First to N wins は1フェーズのみ指定できます。");
    expect(html).toContain('<button type="button" disabled="">ローカルeventを作成</button>');
  });

  it.each([false, true])("gates creation of incomplete registrations when required=%s", (required) => {
    mockLocalPhaseState(1, "DOUBLE_ELIMINATION", 8, 1, false, required, false);
    const html = renderToStaticMarkup(snapshotElement());
    expect(html).toContain(required
      ? '<button type="button" disabled="">ローカルeventを作成</button>'
      : '<button type="button">ローカルeventを作成</button>');
    expect(html).toContain("選択未完了");
  });

  it("explains why creation is unavailable while registration changes are pending", () => {
    const reason = "参加者の編集・取り込み、またはアイテム選択の設定が完了していません。";
    mockLocalPhaseState(1, "DOUBLE_ELIMINATION", 8);
    expect(renderToStaticMarkup(snapshotElement())).not.toContain(reason);
    mockLocalPhaseState(1, "DOUBLE_ELIMINATION", 8, 1, false, true, true, true, 10, true);
    const html = renderToStaticMarkup(snapshotElement());
    expect(html).toContain('<button type="button" disabled="">ローカルeventを作成</button>');
    expect(html).toContain(reason);
  });

  describe.each([1, 2, 3])("creation with %i phase(s)", (phaseCount) => {
    it.each([
      ["SINGLE_ELIMINATION", 4, "thirdPlaceMatch"],
      ["DOUBLE_ELIMINATION", 8, "fifthPlaceMatch"],
    ] as const)("applies the %s option only when enabled and each phase meets its per-pool minimum", (bracketType, minimum, field) => {
      vi.mocked(React.useEffect).mockImplementation(() => {});
      for (const checked of [false, true]) {
        for (const players of [minimum - 1, minimum, minimum + 1]) {
          mockLocalPhaseState(phaseCount, bracketType, players, 2, checked);
          const onCreate = vi.fn<(input: CreateLocalEventSnapshotInput) => void>();
          const tree = CreateSnapshot({ ...snapshotElement().props, onCreateLocalSnapshot: onCreate });
          const localForm = tree.props.children[2];
          const form = localForm.type(localForm.props);
          clickLocalEventCreateButton(form);
          expect(onCreate).toHaveBeenCalledOnce();
          const submitted = onCreate.mock.calls[0][0];
          expect(submitted.participants).toHaveLength(phaseCount === 1 ? players * 2 : 32);
          expect(submitted.participants[0].name).toBe("Player 0");
          expect(submitted).not.toHaveProperty("participantCount");
          expect(submitted.eventManagement).toEqual(defaultLocalEventRegistration().setting);
          expect(submitted.requireItemSelections).toBe(true);
          expect(submitted.phases).toHaveLength(phaseCount);
          let phasePlayerCount = submitted.participants.length;
          for (const phase of submitted.phases) {
            const playersPerPool = Math.floor(phasePlayerCount / phase.poolCount);
            const expected = checked && playersPerPool >= minimum;
            expect(phase[field]).toBe(expected);
            expect(phase[field === "thirdPlaceMatch" ? "fifthPlaceMatch" : "thirdPlaceMatch"]).toBe(false);
            phasePlayerCount = phase.poolCount * phase.qualifiersPerPool;
          }
        }
      }
    });
  });

  it("places each phase number immediately before the name input without a fieldset", () => {
    const html = renderLocalPhases(3, "DOUBLE_ELIMINATION", 8);
    expect(html).not.toContain('<fieldset class="local-event-phase"');
    expect(html).not.toContain("<legend");
    for (let phase = 1; phase <= 3; phase += 1) {
      expect(html).toContain(`role="group" aria-label="Phase ${phase}"`);
      expect(html).toContain(`class="local-event-phase-number">Phase ${phase} (${phase === 1 ? 32 : 8})</strong><input aria-label="フェーズ名" value="Custom phase ${phase}"`);
    }
  });

  it("shows column headings only once above all phase inputs", () => {
    const html = renderLocalPhases(3, "DOUBLE_ELIMINATION", 8);
    expect(html.match(/local-event-phase-header/g)).toHaveLength(1);
    const headings = ["フェーズ名", "プール数", "進出人数", "形式"];
    for (const heading of headings) {
      expect(html.match(new RegExp(`<span>${heading}</span>`, "g"))).toHaveLength(1);
      expect(html).not.toContain(`<label>${heading}`);
    }
    expect(headings.map((heading) => html.indexOf(`<span>${heading}</span>`))).toEqual(
      [...headings].map((heading) => html.indexOf(`<span>${heading}</span>`)).sort((a, b) => a - b),
    );
  });

  it("shows the total participants rather than the per-pool count beside each phase", () => {
    const html = renderLocalPhases(3, "DOUBLE_ELIMINATION", 8, 2);
    expect(html).toContain('class="local-event-phase-number">Phase 1 (32)</strong>');
    expect(html).toContain('class="local-event-phase-number">Phase 2 (16)</strong>');
    expect(html).toContain('class="local-event-phase-number">Phase 3 (16)</strong>');
  });

  describe.each([1, 2, 3])("%i phase(s)", (phaseCount) => {
    it.each([
      ["SINGLE_ELIMINATION", 4, "3位決定戦"],
      ["DOUBLE_ELIMINATION", 8, "5位決定戦"],
    ] as const)("shows %s placement match settings on every phase", (bracketType, minimum, label) => {
      const html = renderLocalPhases(phaseCount, bracketType, minimum);
      expect(html.match(/class="local-event-phase-option-field"/g)).toHaveLength(
        phaseCount * (bracketType === "DOUBLE_ELIMINATION" ? 2 : 1),
      );
      for (let index = 1; index <= phaseCount; index += 1) {
        const phaseStart = html.indexOf(`role="group" aria-label="Phase ${index}"`);
        const nextPhaseStart = html.indexOf(`role="group" aria-label="Phase ${index + 1}"`);
        const phaseMarkup = html.slice(phaseStart, nextPhaseStart < 0 ? undefined : nextPhaseStart);
        expect(phaseMarkup).toContain(`>${label}</label>`);
      }
    });

    it.each([
      ["SINGLE_ELIMINATION", 4, "3位決定戦"],
      ["DOUBLE_ELIMINATION", 8, "5位決定戦"],
    ] as const)("disables %s options when the final phase is below the per-pool minimum", (bracketType, minimum, label) => {
      const html = renderLocalPhases(phaseCount, bracketType, minimum - 1, 2);
      const finalPhaseStart = html.indexOf(`role="group" aria-label="Phase ${phaseCount}"`);
      const finalPhaseMarkup = html.slice(finalPhaseStart);
      expect(finalPhaseMarkup).toContain(`<input type="checkbox" disabled=""/>${label}`);
      expect(finalPhaseMarkup).toContain(`title="各プールに${minimum}人以上必要です。"`);
      expect(finalPhaseMarkup).not.toMatch(new RegExp(`type="checkbox"[^>]*checked=""[^>]*\\/>${label}`));
      if (phaseCount > 1) {
        const firstPhaseMarkup = html.slice(
          html.indexOf('role="group" aria-label="Phase 1"'),
          html.indexOf('role="group" aria-label="Phase 2"'),
        );
        expect(firstPhaseMarkup).toContain(`>${label}</label>`);
        expect(firstPhaseMarkup).not.toContain('type="checkbox" disabled=""/>');
      }
    });

    it("does not offer placement matches for a round-robin final", () => {
      const html = renderLocalPhases(phaseCount, "ROUND_ROBIN", 8);
      expect(html).not.toContain('class="local-event-phase-option-field"');
      expect(html).not.toContain("3位決定戦");
      expect(html).not.toContain("5位決定戦");
      expect(html.match(/class="local-event-tiebreak"/g)).toHaveLength(phaseCount);
    });
  });

  it("translates the disabled option explanation", () => {
    setLanguage("en");
    const html = renderLocalPhases(3, "DOUBLE_ELIMINATION", 7);
    expect(html).toContain('title="Each pool requires at least 8 participants."');
    expect(html).toContain('<input type="checkbox" disabled=""/>Fifth-place match');
  });
});
