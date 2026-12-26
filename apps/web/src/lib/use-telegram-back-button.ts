import { backButton } from '@telegram-apps/sdk-react';
import { useEffect, useRef } from 'react';

function safely(step: () => void): void {
  try {
    step();
  } catch {
    // The native Back Button is an enhancement; failures must not break navigation.
  }
}

/**
 * Wires the native Telegram Back Button to a handler while `visible` is true.
 * No-ops in a regular browser, where the visible in-page back button is used.
 */
export function useTelegramBackButton(visible: boolean, onBack: () => void): void {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (!visible) {
      return;
    }

    let off: (() => void) | undefined;

    safely(() => {
      if (backButton.mount.isAvailable()) {
        backButton.mount();
      }
    });
    safely(() => {
      if (backButton.show.isAvailable()) {
        backButton.show();
      }
    });
    safely(() => {
      if (backButton.onClick.isAvailable()) {
        off = backButton.onClick(() => {
          onBackRef.current();
        });
      }
    });

    return () => {
      safely(() => {
        off?.();
      });
      safely(() => {
        if (backButton.hide.isAvailable()) {
          backButton.hide();
        }
      });
    };
  }, [visible]);
}
