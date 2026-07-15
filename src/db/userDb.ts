/**
 * userDb.ts
 * ─────────
 * A lightweight, localStorage-backed user "database" for ReelFilters.
 * Stores an array of user records so multiple people can use the app
 * on the same device and their history is preserved between sessions.
 *
 * Storage keys:
 *   reel-op:users        → UserRecord[]   (all known users)
 *   reel-op:currentUser  → string | null  (active user name)
 */

export interface UserRecord {
  /** Display name entered at login */
  name: string;
  /** ISO timestamp of the very first login */
  firstSeen: string;
  /** ISO timestamp of the most recent login */
  lastLogin: string;
  /** Total number of sessions this user has started */
  sessionCount: number;
}

const USERS_KEY = 'reel-op:users';
const CURRENT_USER_KEY = 'reel-op:currentUser';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function readUsers(): UserRecord[] {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    return raw ? (JSON.parse(raw) as UserRecord[]) : [];
  } catch {
    return [];
  }
}

function writeUsers(users: UserRecord[]): void {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Returns all user records, sorted most-recently-seen first.
 */
export function getAllUsers(): UserRecord[] {
  return readUsers().sort(
    (a, b) => new Date(b.lastLogin).getTime() - new Date(a.lastLogin).getTime()
  );
}

/**
 * Finds a user by name (case-insensitive). Returns undefined if not found.
 */
export function findUser(name: string): UserRecord | undefined {
  const normalised = name.trim().toLowerCase();
  return readUsers().find((u) => u.name.toLowerCase() === normalised);
}

/**
 * Logs in a user: creates a new record on first visit, otherwise updates
 * `lastLogin` and increments `sessionCount`. Sets them as the current user.
 * Returns the (upserted) record.
 */
export function loginUser(name: string): UserRecord {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Name cannot be empty');

  const users = readUsers();
  const now = new Date().toISOString();
  const idx = users.findIndex(
    (u) => u.name.toLowerCase() === trimmed.toLowerCase()
  );

  let record: UserRecord;
  if (idx === -1) {
    // New user
    record = { name: trimmed, firstSeen: now, lastLogin: now, sessionCount: 1 };
    users.push(record);
  } else {
    // Returning user
    record = {
      ...users[idx],
      lastLogin: now,
      sessionCount: users[idx].sessionCount + 1,
    };
    users[idx] = record;
  }

  writeUsers(users);
  localStorage.setItem(CURRENT_USER_KEY, trimmed);
  return record;
}

/**
 * Returns the name of the currently logged-in user, or null.
 */
export function getCurrentUser(): string | null {
  return localStorage.getItem(CURRENT_USER_KEY);
}

/**
 * Clears the current session (logout). Does NOT delete the user record.
 */
export function logoutUser(): void {
  localStorage.removeItem(CURRENT_USER_KEY);
}
