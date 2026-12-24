import { init, isTMA, miniApp } from '@telegram-apps/sdk-react';

let initialized = false;

/**
 * Initializes the Telegram Mini Apps SDK once per page load.
 * Outside Telegram (for example, in a plain browser preview) this is a no-op.
 */
export function initializeTelegramSdk(): void {
  if (initialized || !isTMA()) {
    return;
  }

  initialized = true;
  init();

  if (miniApp.mountSync.isAvailable()) {
    miniApp.mountSync();
  }

  if (miniApp.ready.isAvailable()) {
    miniApp.ready();
  }
}
