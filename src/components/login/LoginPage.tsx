/**
 * LoginPage.tsx
 * ─────────────
 * Premium name-based login screen for ReelFilters.
 * Supports multiple users via localStorage (see src/db/userDb.ts).
 */

import { type FormEvent, useState, useEffect, useRef } from 'react';
import { useUser } from '../../context/UserContext';
import './LoginPage.css';

// ── Inline SVG icons (no extra dep) ───────────────────────────────────────────

const IconCamera = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
    <circle cx="12" cy="13" r="4"/>
  </svg>
);

const IconUser = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" width={16} height={16}>
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
    <circle cx="12" cy="7" r="4"/>
  </svg>
);

const IconArrow = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" width={16} height={16}>
    <line x1="5" y1="12" x2="19" y2="12"/>
    <polyline points="12 5 19 12 12 19"/>
  </svg>
);

const IconCheck = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" width={12} height={12}>
    <polyline points="20 6 9 17 4 12"/>
  </svg>
);

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Returns the first letter of a name, upper-cased */
function initial(name: string): string {
  return name.trim().charAt(0).toUpperCase();
}

/** Relative time label, e.g. "2 hours ago" */
function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60_000);
  const h = Math.floor(m / 60);
  const d = Math.floor(h / 24);
  if (d > 0) return `${d}d ago`;
  if (h > 0) return `${h}h ago`;
  if (m > 0) return `${m}m ago`;
  return 'just now';
}

// ── Component ─────────────────────────────────────────────────────────────────

interface LoginPageProps {
  onLogin: () => void;
}

export function LoginPage({ onLogin }: LoginPageProps) {
  const { login, allUsers } = useUser();

  const [name, setName]           = useState('');
  const [error, setError]         = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isReturning, setIsReturning] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);

  // Auto-focus input on mount
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Check if the typed name belongs to a returning user
  useEffect(() => {
    const trimmed = name.trim().toLowerCase();
    if (!trimmed) { setIsReturning(false); return; }
    const found = allUsers.some((u) => u.name.toLowerCase() === trimmed);
    setIsReturning(found);
  }, [name, allUsers]);

  function validate(value: string): string {
    if (!value.trim()) return 'Please enter your name to continue.';
    if (value.trim().length < 2) return 'Name must be at least 2 characters.';
    if (value.trim().length > 40) return 'Name must be 40 characters or less.';
    if (!/^[\p{L}\p{N} '_\-.]+$/u.test(value.trim()))
      return 'Name can contain letters, numbers, spaces, or - _ .';
    return '';
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    setName(e.target.value);
    if (error) setError('');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const validationError = validate(name);
    if (validationError) { setError(validationError); return; }

    setIsLoading(true);
    // Small artificial delay for UX feel
    await new Promise((r) => setTimeout(r, 400));
    login(name.trim());
    setIsLoading(false);
    onLogin();
  }

  function handleChipClick(chipName: string) {
    setName(chipName);
    setError('');
    inputRef.current?.focus();
  }

  return (
    <div className="lp-backdrop" role="main">
      {/* floating orbs */}
      <div className="lp-orb lp-orb-1" aria-hidden="true" />
      <div className="lp-orb lp-orb-2" aria-hidden="true" />
      <div className="lp-orb lp-orb-3" aria-hidden="true" />

      <div className="lp-card" role="dialog" aria-label="Login">

        {/* Logo */}
        <div className="lp-logo">
          <div className="lp-icon-wrap" aria-hidden="true">
            <IconCamera />
          </div>
          <span className="lp-app-name">ReelFilters</span>
          <span className="lp-tagline">Real-time AR hand-tracking filters</span>
        </div>

        {/* Greeting */}
        <div className="lp-greeting">
          <h2>Who's using ReelFilters?</h2>
          <p>Enter your name to start your AR session</p>
        </div>

        {/* Form */}
        <form className="lp-form" onSubmit={handleSubmit} noValidate>
          <div className="lp-field">
            <label className="lp-label" htmlFor="login-name-input">
              Your name
            </label>

            <div className="lp-input-wrap">
              <input
                ref={inputRef}
                id="login-name-input"
                className={`lp-input${error ? ' lp-input--error' : ''}`}
                type="text"
                placeholder="e.g. Alex, Jordan, Sam…"
                value={name}
                onChange={handleChange}
                autoComplete="name"
                maxLength={41}
                disabled={isLoading}
                aria-describedby={error ? 'login-error' : undefined}
              />
              <span className="lp-input-icon" aria-hidden="true">
                <IconUser />
              </span>
            </div>

            {error && (
              <span id="login-error" className="lp-error" role="alert">
                ⚠ {error}
              </span>
            )}

            {isReturning && !error && (
              <span className="lp-welcome-back" aria-live="polite">
                <IconCheck /> Welcome back!
              </span>
            )}
          </div>

          <button
            id="login-submit-btn"
            type="submit"
            className="lp-btn"
            disabled={isLoading}
            aria-label="Enter ReelFilters"
          >
            <span className="lp-btn-inner">
              {isLoading ? (
                <>
                  <span className="lp-btn-spinner" aria-hidden="true" />
                  <span>Entering…</span>
                </>
              ) : (
                <>
                  <span>Enter ReelFilters</span>
                  <IconArrow />
                </>
              )}
            </span>
          </button>
        </form>

        {/* Previous users */}
        {allUsers.length > 0 && (
          <>
            <div className="lp-divider">or pick a profile</div>
            <div className="lp-prev-users">
              <p className="lp-prev-title">Previous users</p>
              <div className="lp-chips" role="list">
                {allUsers.slice(0, 8).map((u, i) => (
                  <button
                    key={u.name}
                    className="lp-chip"
                    type="button"
                    title={`Last seen ${relativeTime(u.lastLogin)} · ${u.sessionCount} session${u.sessionCount !== 1 ? 's' : ''}`}
                    onClick={() => handleChipClick(u.name)}
                    style={{ animationDelay: `${i * 40}ms` }}
                    aria-label={`Log in as ${u.name}`}
                    role="listitem"
                  >
                    <span className="lp-chip-avatar" aria-hidden="true">
                      {initial(u.name)}
                    </span>
                    {u.name}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        <p className="lp-footer">
          🔒 Your name is stored locally — never sent to any server.
        </p>
      </div>
    </div>
  );
}
