import type { UserRole } from '@chorvabozor/shared';
import { createContext, useContext } from 'react';

import type { UserDto } from '../lib/api';

export type AuthStatus = 'checking' | 'authenticated' | 'unauthenticated';

export type LoginAttemptResult =
  { ok: true } | { ok: false; message: string; telegramAvailable: boolean };

export interface AuthContextValue {
  status: AuthStatus;
  user: UserDto | null;
  token: string | null;
  error: string | null;
  /** True when a visitor without Telegram login chose to browse as a guest. */
  isGuest: boolean;
  isAuthenticated: boolean;
  isStaff: boolean;
  role: UserRole | null;
  /** Re-reads Telegram initData and signs in; safe to call from welcome/guest states. */
  attemptLogin: () => Promise<LoginAttemptResult>;
  continueAsGuest: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (context === null) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return context;
}
