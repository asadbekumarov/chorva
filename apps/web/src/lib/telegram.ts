import {
  backButton,
  hapticFeedback,
  init,
  isTMA,
  miniApp,
  retrieveRawInitData,
  themeParams,
  viewport,
} from '@telegram-apps/sdk-react';

let initialized = false;

function isInsideTelegram(): boolean {
  try {
    return isTMA();
  } catch {
    return false;
  }
}

/**
 * Runs one SDK step in isolation. Each capability is optional: if Telegram does not
 * expose it (older client, preview window with launch params, mocked environment),
 * the remaining steps still run and the UI keeps its CSS fallbacks.
 */
function safely(step: () => void): void {
  try {
    step();
  } catch {
    // Intentionally ignored — Telegram integration must never break the UI.
  }
}

function bindThemeMode(): void {
  safely(() => {
    const dark = themeParams.isDark();
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  });
  safely(() => {
    themeParams.isDark.sub(bindThemeMode);
  });
}

/**
 * Initializes the Telegram Mini Apps SDK once per page load and binds its theme,
 * viewport and safe-area CSS variables to the document.
 *
 * Outside Telegram (for example, in a plain browser preview) this is a no-op
 * and the UI falls back to its built-in light/dark palette.
 */
export function initializeTelegramSdk(): boolean {
  if (initialized) {
    return true;
  }
  initialized = true;

  if (!isInsideTelegram()) {
    return false;
  }

  safely(() => {
    init();
  });

  safely(() => {
    if (miniApp.mountSync.isAvailable()) {
      miniApp.mountSync();
    }
  });
  safely(() => {
    if (themeParams.mountSync.isAvailable()) {
      themeParams.mountSync();
    }
  });
  safely(() => {
    if (backButton.mount.isAvailable()) {
      backButton.mount();
    }
  });

  safely(() => {
    if (miniApp.bindCssVars.isAvailable()) {
      miniApp.bindCssVars();
    }
  });
  safely(() => {
    if (themeParams.bindCssVars.isAvailable()) {
      themeParams.bindCssVars();
    }
  });

  bindThemeMode();

  safely(() => {
    if (!viewport.mount.isAvailable()) {
      return;
    }
    void viewport
      .mount()
      .then(() => {
        safely(() => {
          if (viewport.bindCssVars.isAvailable()) {
            viewport.bindCssVars();
          }
        });
        safely(() => {
          if (viewport.expand.isAvailable()) {
            viewport.expand();
          }
        });
      })
      .catch(() => undefined);
  });

  safely(() => {
    if (miniApp.ready.isAvailable()) {
      miniApp.ready();
    }
  });

  return true;
}

/** Returns raw `Telegram.WebApp.initData`, or `null` outside Telegram / when unavailable. */
export function readTelegramInitData(): string | null {
  if (!isInsideTelegram()) {
    return null;
  }

  try {
    const raw = retrieveRawInitData();
    return typeof raw === 'string' && raw.trim() !== '' ? raw : null;
  } catch {
    return null;
  }
}

export function hapticImpact(
  style: 'light' | 'medium' | 'rigid' | 'soft' | 'heavy' = 'light',
): void {
  safely(() => {
    if (hapticFeedback.impactOccurred.isAvailable()) {
      hapticFeedback.impactOccurred(style);
    }
  });
}

export function hapticNotify(type: 'error' | 'success' | 'warning'): void {
  safely(() => {
    if (hapticFeedback.notificationOccurred.isAvailable()) {
      hapticFeedback.notificationOccurred(type);
    }
  });
}

export function hapticSelection(): void {
  safely(() => {
    if (hapticFeedback.selectionChanged.isAvailable()) {
      hapticFeedback.selectionChanged();
    }
  });
}
