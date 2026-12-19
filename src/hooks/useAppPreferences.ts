import { useEffect, useState } from "react";

export const MOBILE_INPUT_POLLING_MS_MIN = 500;
export const MOBILE_INPUT_POLLING_MS_MAX = 10000;
export const MOBILE_INPUT_POLLING_MS_DEFAULT = 1500;
export const BRACKET_ZOOM_LEVELS = [1, 0.7, 0.5] as const;

const BRACKET_SIDE_ORDER_DISPLAY_STORAGE_KEY = "savakan-gg.bracket-side-order-display.v1";
const BRACKET_ZOOM_LEVEL_STORAGE_KEY = "savakan-gg.bracket-zoom-level.v1";
const MOBILE_INPUT_POLLING_MS_STORAGE_KEY = "savakan-gg.mobile-input-polling-ms.v1";
const LOCAL_COMMUNICATION_DISABLED_STORAGE_KEY = "savakan-gg.local-communication-disabled.v1";
const CALL_LIST_OWN_ACTIONS_DISABLED_STORAGE_KEY = "savakan-gg.call-list-own-actions-disabled.v1";
const CALL_LIST_OTHER_ACTIONS_DISABLED_STORAGE_KEY = "savakan-gg.call-list-other-actions-disabled.v1";
const CHECK_UPDATES_ON_STARTUP_STORAGE_KEY = "savakan-gg.check-updates-on-startup.v1";

export function readStoredBooleanPreference(key: string, fallback = false): boolean {
  try {
    if (typeof window === "undefined") {
      return fallback;
    }
    const rawValue = window.localStorage.getItem(key);
    return rawValue === null ? fallback : rawValue === "true";
  } catch {
    return fallback;
  }
}

export function writeStoredBooleanPreference(key: string, value: boolean): void {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(key, value ? "true" : "false");
    }
  } catch {
  }
}

export function normalizeMobileInputPollingMs(
  rawValue: unknown,
  fallback = MOBILE_INPUT_POLLING_MS_DEFAULT,
): number {
  const numeric = Number(rawValue);
  if (!Number.isFinite(numeric)) {
    return fallback;
  }

  const rounded = Math.trunc(numeric);
  if (rounded < MOBILE_INPUT_POLLING_MS_MIN) {
    return MOBILE_INPUT_POLLING_MS_MIN;
  }
  if (rounded > MOBILE_INPUT_POLLING_MS_MAX) {
    return MOBILE_INPUT_POLLING_MS_MAX;
  }

  return rounded;
}

export function normalizeBracketZoomLevel(value: unknown): number {
  if (typeof value === "string" || typeof value === "number") {
    const parsed = typeof value === "string" ? Number.parseFloat(value) : Number(value);
    if (Number.isFinite(parsed)) {
      let nearest: number = Number(BRACKET_ZOOM_LEVELS[0]);
      for (const candidate of BRACKET_ZOOM_LEVELS) {
        if (Math.abs(Number(candidate) - parsed) < Math.abs(nearest - parsed)) {
          nearest = Number(candidate);
        }
      }
      return nearest;
    }
  }

  return Number(BRACKET_ZOOM_LEVELS[0]);
}

export function useAppPreferences() {
  const [displayBracketPlayersBySide, setDisplayBracketPlayersBySide] = useState(true);
  const [bracketZoomLevel, setBracketZoomLevel] = useState<number>(Number(BRACKET_ZOOM_LEVELS[0]));
  const [mobileInputPollingMs, setMobileInputPollingMs] = useState(MOBILE_INPUT_POLLING_MS_DEFAULT);
  const [disableLocalCommunication, setDisableLocalCommunication] = useState(false);
  const [disableOwnCallActions, setDisableOwnCallActions] = useState(
    () => readStoredBooleanPreference(CALL_LIST_OWN_ACTIONS_DISABLED_STORAGE_KEY),
  );
  const [disableOtherCallActions, setDisableOtherCallActions] = useState(
    () => readStoredBooleanPreference(CALL_LIST_OTHER_ACTIONS_DISABLED_STORAGE_KEY),
  );
  const [checkUpdatesOnStartup, setCheckUpdatesOnStartup] = useState(
    () => readStoredBooleanPreference(CHECK_UPDATES_ON_STARTUP_STORAGE_KEY, true),
  );

  function updateDisableOwnCallActions(value: boolean) {
    setDisableOwnCallActions(value);
    writeStoredBooleanPreference(CALL_LIST_OWN_ACTIONS_DISABLED_STORAGE_KEY, value);
  }

  function updateDisableOtherCallActions(value: boolean) {
    setDisableOtherCallActions(value);
    writeStoredBooleanPreference(CALL_LIST_OTHER_ACTIONS_DISABLED_STORAGE_KEY, value);
  }

  function updateCheckUpdatesOnStartup(value: boolean) {
    setCheckUpdatesOnStartup(value);
    writeStoredBooleanPreference(CHECK_UPDATES_ON_STARTUP_STORAGE_KEY, value);
  }

  function changeMobileInputPollingMs(value: unknown) {
    setMobileInputPollingMs((current) => normalizeMobileInputPollingMs(value, current));
  }

  function commitMobileInputPollingMs(value: unknown) {
    const normalized = normalizeMobileInputPollingMs(value);
    setMobileInputPollingMs((current) => current === normalized ? current : normalized);
  }

  useEffect(() => {
    try {
      const rawValue = window.localStorage.getItem(BRACKET_SIDE_ORDER_DISPLAY_STORAGE_KEY);
      setDisplayBracketPlayersBySide(rawValue === null ? true : rawValue === "true");
    } catch {
    }

    try {
      const rawValue = window.localStorage.getItem(BRACKET_ZOOM_LEVEL_STORAGE_KEY);
      if (rawValue !== null) {
        setBracketZoomLevel(normalizeBracketZoomLevel(rawValue));
      }
    } catch {
    }

    try {
      const rawValue = window.localStorage.getItem(LOCAL_COMMUNICATION_DISABLED_STORAGE_KEY);
      if (rawValue !== null) {
        setDisableLocalCommunication(rawValue === "true");
      }
    } catch {
    }

    try {
      const rawValue = window.localStorage.getItem(MOBILE_INPUT_POLLING_MS_STORAGE_KEY);
      if (rawValue !== null) {
        setMobileInputPollingMs(normalizeMobileInputPollingMs(rawValue));
      }
    } catch {
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        BRACKET_SIDE_ORDER_DISPLAY_STORAGE_KEY,
        displayBracketPlayersBySide ? "true" : "false",
      );
    } catch {
    }
  }, [displayBracketPlayersBySide]);

  useEffect(() => {
    try {
      window.localStorage.setItem(BRACKET_ZOOM_LEVEL_STORAGE_KEY, String(bracketZoomLevel));
    } catch {
    }
  }, [bracketZoomLevel]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        LOCAL_COMMUNICATION_DISABLED_STORAGE_KEY,
        disableLocalCommunication ? "true" : "false",
      );
    } catch {
    }
  }, [disableLocalCommunication]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        MOBILE_INPUT_POLLING_MS_STORAGE_KEY,
        String(normalizeMobileInputPollingMs(mobileInputPollingMs)),
      );
    } catch {
    }
  }, [mobileInputPollingMs]);

  return {
    displayBracketPlayersBySide,
    setDisplayBracketPlayersBySide,
    bracketZoomLevel,
    setBracketZoomLevel,
    mobileInputPollingMs,
    setMobileInputPollingMs,
    changeMobileInputPollingMs,
    commitMobileInputPollingMs,
    disableLocalCommunication,
    setDisableLocalCommunication,
    disableOwnCallActions,
    setDisableOwnCallActions: updateDisableOwnCallActions,
    disableOtherCallActions,
    setDisableOtherCallActions: updateDisableOtherCallActions,
    checkUpdatesOnStartup,
    setCheckUpdatesOnStartup: updateCheckUpdatesOnStartup,
  };
}
