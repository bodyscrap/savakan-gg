import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listLocalSnapshotEvents, persistLocalEventSnapshot, type CreateLocalEventSnapshotInput,
  type LocalSnapshotEventListItem } from "../domain/tournamentWorkspaceRepository";
import { defaultLocalEventRegistration } from "../domain/localEventRegistration";
import { useTournamentCreation } from "./useTournamentCreation";

vi.mock("react", () => ({
  useState: (value: unknown) => [value, vi.fn()],
  useRef: (value: unknown) => ({ current: value }),
  useEffect: vi.fn(),
  useMemo: (factory: () => unknown) => factory(),
}));
vi.mock("../i18n", async (importOriginal) => ({
  ...await importOriginal<typeof import("../i18n")>(), useLanguage: () => "ja",
}));
vi.mock("../domain/tournamentWorkspaceRepository", () => ({
  listLocalSnapshotEvents: vi.fn(), persistLocalEventSnapshot: vi.fn(),
  persistEventSnapshot: vi.fn(), loadStartggCreateSlug: vi.fn(), saveStartggCreateSlug: vi.fn(),
}));

const createdWorkspace = {
  snapshot: {
    slug: "local-12345678-1",
    events: [{ eventId: "local-12345678-1-event" }],
  },
} as Awaited<ReturnType<typeof persistLocalEventSnapshot>>;
const input: CreateLocalEventSnapshotInput = {
  tournamentName: " Tournament ", eventName: " Event ", eventAlias: null, participants: [],
  requireItemSelections: false, eventManagement: defaultLocalEventRegistration().setting, phases: [],
};
const existing: LocalSnapshotEventListItem = {
  tournamentId: "local-12345678-1", slug: "local-12345678-1", eventId: "local-12345678-1-event",
  tournamentName: "Tournament", eventName: "Event", origin: "local", eventAlias: null,
  updatedAt: "2026-10-28T00:00:00Z", setCount: 1,
};

function setup() {
  const options = { perPage: 100, setCreateBusy: vi.fn(), setBusy: vi.fn(),
    setError: vi.fn(), setMessage: vi.fn(), onSnapshotCreated: vi.fn().mockResolvedValue(undefined) };
  return { ...useTournamentCreation(options), ...options };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("window", { confirm: vi.fn().mockReturnValue(false), localStorage: { getItem: () => null } });
  vi.mocked(listLocalSnapshotEvents).mockResolvedValue([]);
  vi.mocked(persistLocalEventSnapshot).mockResolvedValue(createdWorkspace);
});
afterEach(() => vi.unstubAllGlobals());

describe("local event overwrite confirmation", () => {
  it.each([false, true])("waits for an asynchronous overwrite answer (%s)", async (confirmed) => {
    vi.mocked(listLocalSnapshotEvents).mockResolvedValue([existing]);
    let answer!: (value: boolean) => void;
    const opened = new Promise<void>((resolveOpened) => {
      vi.stubGlobal("window", { confirm: vi.fn(() => {
        resolveOpened();
        return new Promise<boolean>((resolve) => { answer = resolve; });
      }) });
    });
    const creation = setup();
    const operation = creation.createLocalEventSnapshot(input);
    await opened;
    expect(persistLocalEventSnapshot).not.toHaveBeenCalled();
    expect(creation.onSnapshotCreated).not.toHaveBeenCalled();
    answer(confirmed);
    await operation;
    expect(persistLocalEventSnapshot).toHaveBeenCalledTimes(confirmed ? 1 : 0);
    expect(creation.onSnapshotCreated).toHaveBeenCalledTimes(confirmed ? 1 : 0);
  });

  it("shuffles participants within each skill tier before creating the bracket", async () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    const participant = (entrantId: string, skill: number | null) =>
      ({ entrantId, name: entrantId, categorySelections: [[], [], []], skill });
    const participants = [participant("a", 2), participant("unset", null), participant("b", 2), participant("c", 2)];
    try {
      await setup().createLocalEventSnapshot({ ...input, participants });
    } finally {
      random.mockRestore();
    }
    const submitted = vi.mocked(persistLocalEventSnapshot).mock.calls[0][0].participants;
    expect(submitted.map((entry) => entry.entrantId)).toEqual(["b", "c", "a", "unset"]);
    expect(participants.map((entry) => entry.entrantId)).toEqual(["a", "unset", "b", "c"]);
  });

  it("creates a new event without confirmation when the name pair is unused", async () => {
    const creation = setup();
    await creation.createLocalEventSnapshot(input);
    expect(window.confirm).not.toHaveBeenCalled();
    expect(persistLocalEventSnapshot).toHaveBeenCalledWith({ ...input, overwriteEventId: undefined });
    expect(creation.onSnapshotCreated).toHaveBeenCalledOnce();
    expect(creation.onSnapshotCreated).toHaveBeenCalledWith({
      slug: createdWorkspace.snapshot.slug,
      eventId: createdWorkspace.snapshot.events[0].eventId,
    });
  });

  it("does not write or refresh when the overwrite warning is cancelled", async () => {
    vi.mocked(listLocalSnapshotEvents).mockResolvedValue([existing]);
    const creation = setup();
    await creation.createLocalEventSnapshot(input);
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("元に戻せません"));
    expect(persistLocalEventSnapshot).not.toHaveBeenCalled();
    expect(creation.onSnapshotCreated).not.toHaveBeenCalled();
    expect(creation.setCreateBusy).toHaveBeenLastCalledWith(false);
  });

  it("sends only the confirmed existing event ID for overwrite", async () => {
    vi.mocked(listLocalSnapshotEvents).mockResolvedValue([existing]);
    vi.mocked(window.confirm).mockReturnValue(true);
    await setup().createLocalEventSnapshot(input);
    expect(persistLocalEventSnapshot).toHaveBeenCalledWith({ ...input, overwriteEventId: existing.eventId });
  });

  it.each(["startgg", undefined] as const)("ignores non-local events with the same names (%s)", async (origin) => {
    vi.mocked(listLocalSnapshotEvents).mockResolvedValue([{ ...existing, origin }]);
    await setup().createLocalEventSnapshot(input);
    expect(window.confirm).not.toHaveBeenCalled();
    expect(persistLocalEventSnapshot).toHaveBeenCalledWith({ ...input, overwriteEventId: undefined });
  });

  it("blocks ambiguous existing duplicates without choosing an overwrite target", async () => {
    vi.mocked(listLocalSnapshotEvents).mockResolvedValue([existing, { ...existing, eventId: "other" }]);
    const creation = setup();
    await creation.createLocalEventSnapshot(input);
    expect(window.confirm).not.toHaveBeenCalled();
    expect(persistLocalEventSnapshot).not.toHaveBeenCalled();
    expect(creation.setError).toHaveBeenCalledWith(expect.stringContaining("複数あります"));
  });

  it("does not create an unchecked event when listing existing events fails", async () => {
    vi.mocked(listLocalSnapshotEvents).mockRejectedValueOnce(new Error("List failed"));
    const creation = setup();
    await creation.createLocalEventSnapshot(input);
    expect(persistLocalEventSnapshot).not.toHaveBeenCalled();
    expect(creation.setError).toHaveBeenCalledWith("Error: List failed");
    expect(creation.setCreateBusy).toHaveBeenLastCalledWith(false);
  });
});