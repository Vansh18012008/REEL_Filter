/**
 * UserContext.tsx
 * ───────────────
 * React context that exposes the current user and auth actions
 * to the entire component tree.
 *
 * Usage:
 *   const { currentUser, login, logout, allUsers } = useUser();
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  loginUser,
  logoutUser,
  getCurrentUser,
  getAllUsers,
  type UserRecord,
} from '../db/userDb';

// ─── Types ────────────────────────────────────────────────────────────────────

interface UserContextValue {
  /** Name of the currently logged-in user, or null if not logged in */
  currentUser: string | null;
  /** All known users, most-recently-seen first */
  allUsers: UserRecord[];
  /** Returns the upserted user record */
  login: (name: string) => UserRecord;
  /** Clears the current session */
  logout: () => void;
}

// ─── Context ──────────────────────────────────────────────────────────────────

const UserContext = createContext<UserContextValue | null>(null);

// ─── Provider ─────────────────────────────────────────────────────────────────

export function UserProvider({ children }: { children: ReactNode }) {
  const [currentUser, setCurrentUser] = useState<string | null>(() =>
    getCurrentUser()
  );
  const [allUsers, setAllUsers] = useState<UserRecord[]>(() => getAllUsers());

  // Keep allUsers fresh whenever currentUser changes
  useEffect(() => {
    setAllUsers(getAllUsers());
  }, [currentUser]);

  const login = useCallback((name: string): UserRecord => {
    const record = loginUser(name);
    setCurrentUser(record.name);
    return record;
  }, []);

  const logout = useCallback(() => {
    logoutUser();
    setCurrentUser(null);
  }, []);

  return (
    <UserContext.Provider value={{ currentUser, allUsers, login, logout }}>
      {children}
    </UserContext.Provider>
  );
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useUser(): UserContextValue {
  const ctx = useContext(UserContext);
  if (!ctx) {
    throw new Error('useUser must be used inside <UserProvider>');
  }
  return ctx;
}
