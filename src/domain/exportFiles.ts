import { open as pickDirectory, save as saveFile } from "@tauri-apps/plugin-dialog";
import { writeExportFileInDirectory, writeSnapshotExportFile } from "./tournamentWorkspaceRepository";

export type JsonExportEntry = {
  fileName: string;
  contents: () => string | Promise<string>;
};

export type JsonExportResult = {
  exportedCount: number;
  destination: string;
  error: string | null;
};

// 1件は保存ダイアログ、複数件は選択したフォルダへ1件1ファイルで書き出す。キャンセル時は null。
export async function exportJsonFiles(title: string, entries: JsonExportEntry[]): Promise<JsonExportResult | null> {
  if (entries.length === 0) {
    return null;
  }

  const single = entries.length === 1;
  const destination = single
    ? await saveFile({ title, defaultPath: entries[0].fileName, filters: [{ name: "JSON", extensions: ["json"] }] })
    : await pickDirectory({ title, directory: true });
  if (!destination) {
    return null;
  }

  let exportedCount = 0;
  try {
    for (const entry of entries) {
      const contents = await entry.contents();
      if (single) {
        await writeSnapshotExportFile(destination, contents);
      } else {
        await writeExportFileInDirectory(destination, entry.fileName, contents);
      }
      exportedCount += 1;
    }
  } catch (error) {
    return { exportedCount, destination, error: String(error) };
  }
  return { exportedCount, destination, error: null };
}
