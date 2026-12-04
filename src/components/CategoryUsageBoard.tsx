import { t } from "../i18n";
import type { CategoryUsage } from "../domain/eventManagement";

type CategoryUsageBoardProps = {
  configured: boolean;
  usageList: CategoryUsage[];
};

export function CategoryUsageBoard({ configured, usageList }: CategoryUsageBoardProps) {
  return (
    <div className="usage-board">
      {!configured ? (
        <p className="meta">{t("カテゴリ設定後に表示されます。")}</p>
      ) : (
        <div className="usage-category-list">
          {usageList.map((categoryUsage) => (
            <article className="usage-category" key={`usage-${categoryUsage.slotIndex}`}>
              <p className="usage-category-title">
                {categoryUsage.categoryName} ({categoryUsage.listName})
              </p>

              {categoryUsage.entries.length === 0 ? (
                <p className="meta">{t("このカテゴリの選択データはまだありません。")}</p>
              ) : (
                <ul className="usage-item-list">
                  {categoryUsage.entries.map((entry) => {
                    const rate = Math.max(0, Math.min(100, entry.rate));
                    const rateText = `${rate.toFixed(1)}%`;
                    const palette = categoryUsage.slotIndex % 3;
                    const fillColor = palette === 0 ? "#2563eb" : palette === 1 ? "#16a34a" : "#d97706";
                    const complementColor = palette === 0 ? "#f59e0b" : palette === 1 ? "#a855f7" : "#2563eb";

                    return (
                      <li className="usage-item-row" key={`usage-item-${categoryUsage.slotIndex}-${entry.itemName}`}>
                        <span className="usage-item-name">{entry.itemName}</span>
                        <div className="usage-bar-track">
                          <div className="usage-bar-fill" style={{ width: `${rate}%`, backgroundColor: fillColor }}>
                            {rate >= 50 && (
                              <span className="usage-rate-text in-bar" style={{ color: complementColor }}>
                                {rateText}
                              </span>
                            )}
                          </div>
                          {rate < 50 && (
                            <span className="usage-rate-text out-bar" style={{ left: `calc(${rate}% + 0.35rem)`, color: fillColor }}>
                              {rateText}
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
