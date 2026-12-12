import { beforeEach, describe, expect, it, vi } from "vitest";
import { open, save } from "@tauri-apps/plugin-dialog";
import { exportJsonFiles } from "./exportFiles";
import { writeExportFileInDirectory, writeSnapshotExportFile } from "./tournamentWorkspaceRepository";

vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(), save: vi.fn() }));
vi.mock("./tournamentWorkspaceRepository", () => ({
  writeExportFileInDirectory: vi.fn().mockResolvedValue(undefined),
  writeSnapshotExportFile: vi.fn().mockResolvedValue(undefined),
}));

beforeEach(() => vi.clearAllMocks());

const entries = [
  { fileName: "a.json", contents: () => "A" },
  { fileName: "b.json", contents: async () => "B" },
  { fileName: "c.json", contents: () => "C" },
];

describe("exportJsonFiles", () => {
  it("asks for a file path when exporting a single entry", async () => {
    vi.mocked(save).mockResolvedValue("D:\\out\\renamed.json");

    expect(await exportJsonFiles("Title", [entries[0]])).toEqual({
      exportedCount: 1, destination: "D:\\out\\renamed.json", error: null,
    });
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ title: "Title", defaultPath: "a.json" }));
    expect(writeSnapshotExportFile).toHaveBeenCalledWith("D:\\out\\renamed.json", "A");
    expect(open).not.toHaveBeenCalled();
    expect(writeExportFileInDirectory).not.toHaveBeenCalled();
  });

  it("writes one file per entry into a chosen folder when exporting several entries", async () => {
    vi.mocked(open).mockResolvedValue("D:\\out");

    expect(await exportJsonFiles("Title", entries)).toEqual({ exportedCount: 3, destination: "D:\\out", error: null });
    expect(open).toHaveBeenCalledWith({ title: "Title", directory: true });
    expect(vi.mocked(writeExportFileInDirectory).mock.calls).toEqual([
      ["D:\\out", "a.json", "A"], ["D:\\out", "b.json", "B"], ["D:\\out", "c.json", "C"],
    ]);
    expect(save).not.toHaveBeenCalled();
  });

  it.each([[[entries[0]]], [entries], [[]]])("writes nothing when the destination dialog is cancelled or nothing is checked", async (target) => {
    vi.mocked(save).mockResolvedValue(null);
    vi.mocked(open).mockResolvedValue(null);

    expect(await exportJsonFiles("Title", target)).toBeNull();
    expect(writeSnapshotExportFile).not.toHaveBeenCalled();
    expect(writeExportFileInDirectory).not.toHaveBeenCalled();
  });

  it("stops at the first failure and reports how many files were already written", async () => {
    vi.mocked(open).mockResolvedValue("D:\\out");
    vi.mocked(writeExportFileInDirectory).mockResolvedValueOnce(undefined).mockRejectedValueOnce("disk full");

    expect(await exportJsonFiles("Title", entries)).toEqual({ exportedCount: 1, destination: "D:\\out", error: "disk full" });
    expect(writeExportFileInDirectory).toHaveBeenCalledTimes(2);
  });
});
