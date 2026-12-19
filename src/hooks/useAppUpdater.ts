import { useCallback, useEffect, useRef, useState } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { check } from "@tauri-apps/plugin-updater";
import { t } from "../i18n";

export function useAppUpdater(checkOnStartup: boolean) {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const checkInProgress = useRef(false);

  const checkForUpdates = useCallback(async (installIfAvailable: boolean) => {
    if (!isTauri()) {
      setError(t("アプリの更新はTauriアプリ内でのみ利用できます。"));
      return;
    }
    if (checkInProgress.current) {
      return;
    }

    checkInProgress.current = true;
    setIsChecking(true);
    setStatus("");
    setError("");

    try {
      const update = await check();
      setUpdateAvailable(update !== null);
      if (!update) {
        setStatus(t("アプリは最新です。"));
        return;
      }

      if (!installIfAvailable) {
        setStatus(t("アプリの更新があります。"));
        await update.close();
        return;
      }

      setStatus(t("更新をインストールしています..."));
      setIsInstalling(true);
      await update.downloadAndInstall();
      setUpdateAvailable(false);
      setStatus(t("更新をインストールしました。アプリを再起動しています。"));
    } catch (updateError) {
      setError(t("更新処理に失敗しました: {value1}", { value1: String(updateError) }));
    } finally {
      setIsChecking(false);
      setIsInstalling(false);
      checkInProgress.current = false;
    }
  }, []);

  useEffect(() => {
    if (checkOnStartup && isTauri()) {
      void checkForUpdates(false);
    }
  }, [checkOnStartup, checkForUpdates]);

  return {
    updateAvailable,
    isChecking,
    isInstalling,
    status,
    error,
    checkForUpdates,
  };
}
