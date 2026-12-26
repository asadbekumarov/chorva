import { UserRole } from '@chorvabozor/shared';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { ApiError, getErrorMessage, loginWithTelegram, type UserDto } from '../lib/api';
import { readTelegramInitData } from '../lib/telegram';
import {
  AuthContext,
  type AuthContextValue,
  type AuthStatus,
  type LoginAttemptResult,
} from './auth-context';

interface AuthState {
  status: AuthStatus;
  user: UserDto | null;
  token: string | null;
  error: string | null;
  isGuest: boolean;
}

function loginErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'SERVICE_UNAVAILABLE') {
      return "Serverda Telegram orqali kirish sozlanmagan. Birozdan so'ng qayta urinib ko'ring.";
    }
    if (error.code === 'UNAUTHORIZED') {
      return "Telegram ma'lumotlarini tasdiqlab bo'lmadi. Ilovani Telegram orqali qayta ochib ko'ring.";
    }
  }
  return getErrorMessage(error);
}

/**
 * Owns the Telegram sign-in lifecycle: verifies initData automatically on load,
 * keeps the Bearer session token and current user (with role) in React state,
 * and supports a guest browsing fallback when opened in a regular browser.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(() => ({
    status: readTelegramInitData() === null ? 'unauthenticated' : 'checking',
    user: null,
    token: null,
    error: null,
    isGuest: false,
  }));

  const mountedRef = useRef(true);
  const autoLoginStartedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const attemptLogin = useCallback(async (): Promise<LoginAttemptResult> => {
    const initData = readTelegramInitData();
    if (initData === null) {
      const message = "Telegram ma'lumotlari topilmadi. Ilovani Telegram orqali oching.";
      setState((previous) => ({ ...previous, status: 'unauthenticated', error: message }));
      return { ok: false, message, telegramAvailable: false };
    }

    setState((previous) => ({ ...previous, status: 'checking', error: null }));

    try {
      const result = await loginWithTelegram(initData);
      if (mountedRef.current) {
        setState({
          status: 'authenticated',
          user: result.user,
          token: result.token,
          error: null,
          isGuest: false,
        });
      }
      return { ok: true };
    } catch (error) {
      const message = loginErrorMessage(error);
      if (mountedRef.current) {
        setState((previous) => ({
          ...previous,
          status: 'unauthenticated',
          user: null,
          token: null,
          error: message,
        }));
      }
      return { ok: false, message, telegramAvailable: true };
    }
  }, []);

  // Automatic login when launched from Telegram with initData.
  useEffect(() => {
    if (autoLoginStartedRef.current) {
      return;
    }
    autoLoginStartedRef.current = true;
    if (readTelegramInitData() !== null) {
      void attemptLogin();
    }
  }, [attemptLogin]);

  const continueAsGuest = useCallback(() => {
    setState((previous) => ({ ...previous, isGuest: true, error: null }));
  }, []);

  const value = useMemo<AuthContextValue>(() => {
    const role = state.user?.role ?? null;
    return {
      status: state.status,
      user: state.user,
      token: state.token,
      error: state.error,
      isGuest: state.isGuest,
      isAuthenticated: state.status === 'authenticated' && state.user !== null,
      isStaff: role === UserRole.MODERATOR || role === UserRole.ADMIN,
      role,
      attemptLogin,
      continueAsGuest,
    };
  }, [state, attemptLogin, continueAsGuest]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
