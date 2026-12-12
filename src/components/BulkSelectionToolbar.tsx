import type { ReactNode } from "react";
import { t } from "../i18n";

export function toggleCheckedKey(current: string[], key: string, checked: boolean): string[] {
  const rest = current.filter((item) => item !== key);
  return checked ? [...rest, key] : rest;
}

export function BulkSelectionCheckbox({ name, checked, disabled, onChange }: {
  name: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <input
      type="checkbox"
      className="bulk-selection-checkbox"
      checked={checked}
      disabled={disabled}
      aria-label={t("{name} を一括処理の対象にする", { name })}
      onChange={(event) => onChange(event.currentTarget.checked)}
    />
  );
}

export function BulkSelectionToolbar({ totalCount, checkedCount, disabled, onCheckAll, onClear, trailing, children }: {
  totalCount: number;
  checkedCount: number;
  disabled: boolean;
  onCheckAll: () => void;
  onClear: () => void;
  trailing?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="bulk-selection-toolbar" role="group" aria-label={t("チェックした項目の一括処理")}>
      <button type="button" className="ghost tiny" disabled={disabled || totalCount === 0} onClick={onCheckAll}>{t("検索結果を全選択")}</button>
      <button type="button" className="ghost tiny" disabled={disabled || checkedCount === 0} onClick={onClear}>{t("全解除")}</button>
      <span className="meta">{t("チェックした {count} 件:", { count: checkedCount })}</span>
      {children}
      {trailing && <div className="bulk-selection-toolbar-trailing">{trailing}</div>}
    </div>
  );
}
