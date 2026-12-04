import { t } from "../i18n";
import { resolveEntrantDisplayName } from "../domain/bracketDisplay";
import type { CategoryUsage } from "../domain/eventManagement";
import type { EventResult } from "../domain/eventResult";
import { CategoryUsageBoard } from "./CategoryUsageBoard";

export type BracketResultProps = {
  result: EventResult;
  entrants: Array<{ entrantId: string; categorySelections?: string[][] | null }>;
  categorySlots: Array<{ slotIndex: number; list: { categoryName: string } }>;
  usageList: CategoryUsage[];
  aliasNamesByEntrantId?: Record<string, string | undefined>;
  useAliasName?: boolean;
};

export function BracketResult({
  result,
  entrants,
  categorySlots,
  usageList,
  aliasNamesByEntrantId,
  useAliasName,
}: BracketResultProps) {
  const selectionsByEntrantId = new Map(
    entrants.map((entrant) => [entrant.entrantId, entrant.categorySelections ?? []]),
  );

  return (
    <section className="phase-group bracket-result">
      <h3>Result</h3>
      <p className="meta">{t("最終フェーズ: {phase}", { phase: result.phaseName })}</p>
      {!result.completed ? (
        <p className="meta">{t("最終フェーズの全試合が終了すると順位が表示されます。")}</p>
      ) : (
        <div className="round-robin-standings bracket-result-standings">
          <table>
            <thead>
              <tr>
                <th>{t("順位")}</th>
                <th>{t("プレイヤー")}</th>
                {categorySlots.map((slot) => (
                  <th key={slot.slotIndex}>{slot.list.categoryName}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.placements.map((placement) => (
                <tr key={placement.entrantId}>
                  <th scope="row">{placement.rank}</th>
                  <td>
                    {resolveEntrantDisplayName(
                      placement.entrantName,
                      aliasNamesByEntrantId?.[placement.entrantId],
                      useAliasName ?? false,
                    )}
                  </td>
                  {categorySlots.map((slot) => (
                    <td key={slot.slotIndex}>
                      {(selectionsByEntrantId.get(placement.entrantId)?.[slot.slotIndex] ?? []).join(", ")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <h4>{t("使用率一覧")}</h4>
      <CategoryUsageBoard configured={categorySlots.length > 0} usageList={usageList} />
    </section>
  );
}
