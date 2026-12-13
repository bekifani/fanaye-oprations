'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Info, Loader2, X } from 'lucide-react';
import { initials, label } from '../lib/format';
import { projectLogoSrc } from './Logo';

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

/* ---------- Buttons ---------- */
type ButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'ghost' | 'danger';
export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  icon,
  className,
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: React.ReactNode;
}) {
  return (
    <button
      type={rest.type ?? 'button'}
      className={cx('btn', `btn-${variant}`, `btn-${size}`, className)}
      disabled={loading || rest.disabled}
      {...rest}
    >
      {loading ? <Loader2 size={16} className="spin" /> : icon}
      {children}
    </button>
  );
}

/* ---------- Status badges ---------- */
export type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'brand';

export const STATUS_TONE: Record<string, Tone> = {
  // generic
  ACTIVE: 'success', COMPLETED: 'success', DONE: 'success', APPROVED: 'success', PRESENT: 'success', PAID: 'success', ON_TRACK: 'success',
  CLOCKED_IN: 'success', ACHIEVED: 'success',
  PENDING: 'neutral', DRAFT: 'neutral', BACKLOG: 'neutral', TODO: 'neutral', NOT_STARTED: 'neutral', SKIPPED: 'neutral', INACTIVE: 'neutral', ARCHIVED: 'neutral',
  CANCELLED: 'neutral', RESIGNED: 'neutral', NOT_APPLICABLE: 'neutral', LOW: 'neutral',
  PLANNING: 'info', SUBMITTED: 'info', UNDER_REVIEW: 'info', IN_PROGRESS: 'info', ON_LEAVE: 'info', LEAD: 'info',
  PROSPECT: 'info', ONBOARDING: 'info', MEDIUM: 'info', WATCH: 'warning',
  ON_HOLD: 'warning', REVISION_REQUESTED: 'warning', LATE: 'warning', UNPAID: 'warning', PARTIAL: 'warning',
  HIGH: 'warning', DUE_TODAY: 'warning', IN_30_DAYS: 'info', IN_14_DAYS: 'warning', IN_7_DAYS: 'warning', IN_3_DAYS: 'danger',
  IN_0_DAYS: 'danger', PROJECT_AT_RISK: 'danger',
  AT_RISK: 'danger', REJECTED: 'danger', BLOCKED: 'danger', MISSED: 'danger', ABSENT: 'danger', OVERDUE: 'danger',
  CHURNED: 'danger', SUSPENDED: 'danger', TERMINATED: 'danger', EXPIRED: 'danger', URGENT: 'danger', EXPIRING: 'warning',
  SUPER_ADMIN: 'brand', ADMIN: 'brand', OPERATIONS_MANAGER: 'info', HR_MANAGER: 'info', MARKETING_MANAGER: 'info',
  TECH_LEAD: 'info', STRATEGY_CUSTOMER_RELATIONS: 'info', SOCIAL_MEDIA_MANAGER: 'info', EMPLOYEE: 'neutral',
};

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={cx('badge', `tone-${tone}`)}>{children}</span>;
}

export function StatusBadge({ status, text }: { status?: string | null; text?: string }) {
  if (!status) return <Badge>—</Badge>;
  return <Badge tone={STATUS_TONE[status] ?? 'neutral'}>{text ?? label(status)}</Badge>;
}

/* ---------- Layout primitives ---------- */
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="row wrap">{actions}</div>}
    </div>
  );
}

export function Card({ title, actions, children, flush, className }: { title?: string; actions?: React.ReactNode; children: React.ReactNode; flush?: boolean; className?: string }) {
  return (
    <section className={cx('card', flush && 'card-flush', className)}>
      {(title || actions) && (
        <div className="card-head">
          {title && <h4>{title}</h4>}
          {actions && <div className="row wrap">{actions}</div>}
        </div>
      )}
      <div className={flush ? '' : 'card-body'}>{children}</div>
    </section>
  );
}

export function Metric({ label: l, value, sub, icon }: { label: string; value: React.ReactNode; sub?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="card metric">
      <div className="metric-label">
        {l}
        {icon}
      </div>
      <div className="metric-value">{value}</div>
      {sub && <div className="metric-sub">{sub}</div>}
    </div>
  );
}

export function Progress({ value, tone = 'brand' }: { value: number | null | undefined; tone?: 'brand' | 'success' | 'warning' | 'danger' | 'info' }) {
  const v = Math.max(0, Math.min(100, value ?? 0));
  const cls = tone === 'brand' ? '' : tone;
  return (
    <div className={cx('progress', cls)} role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ width: `${v}%` }} />
    </div>
  );
}

export function achievementTone(pct?: number | null): 'success' | 'warning' | 'danger' | 'info' {
  if (pct === null || pct === undefined) return 'info';
  if (pct >= 90) return 'success';
  if (pct >= 60) return 'warning';
  return 'danger';
}

export function Tabs<T extends string>({ items, value, onChange }: { items: Array<{ value: T; label: string; count?: number }>; value: T; onChange: (v: T) => void }) {
  return (
    <div className="tabs" role="tablist">
      {items.map((it) => (
        <button key={it.value} role="tab" aria-selected={value === it.value} className="tab" onClick={() => onChange(it.value)}>
          {it.label}
          {typeof it.count === 'number' && <span className="faint small"> {it.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({ icon, title, body, action }: { icon?: React.ReactNode; title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="empty">
      <div style={{ display: 'grid', placeItems: 'center', marginBottom: 10, color: 'var(--text-3)' }}>{icon ?? <Info size={24} />}</div>
      <h4>{title}</h4>
      {body && <p className="small">{body}</p>}
      {action}
    </div>
  );
}

export function Alert({ tone = 'danger', children }: { tone?: 'danger' | 'info' | 'warning'; children: React.ReactNode }) {
  return (
    <div className={cx('alert', tone)} role={tone === 'danger' ? 'alert' : 'status'}>
      {tone === 'danger' ? <AlertTriangle size={16} /> : <Info size={16} />}
      <div>{children}</div>
    </div>
  );
}

export function Loading({
  rows = 4,
  label: text = 'Loading…',
  screen,
}: {
  rows?: number;
  label?: string;
  screen?: boolean;
}) {
  const compact = !screen && rows <= 3;
  return (
    <div
      className={cx('ripple-stage', compact && 'ripple-stage-compact', screen && 'ripple-stage-screen')}
      role="status"
      aria-busy="true"
      aria-label={text}
    >
      <div className="ripple-loader" aria-hidden>
        <div className="ripple-box ripple-box-core">
          <div className="ripple-logo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/fanaye.png" alt="" />
          </div>
        </div>
        <div className="ripple-box" />
        <div className="ripple-box" />
        <div className="ripple-box" />
        <div className="ripple-box" />
      </div>
    </div>
  );
}

const AVATAR_SIZES = { xs: 24, sm: 28, md: 36, lg: 48 } as const;

export function notionistAvatarUrl(seed: string): string {
  return `https://api.dicebear.com/9.x/notionists/svg?seed=${encodeURIComponent(seed)}&backgroundColor=dfe8df,f1e6cc,f6f2ea`;
}

export function Avatar({
  name,
  seed,
  size = 'md',
}: {
  name?: string | null;
  seed?: string | null;
  size?: keyof typeof AVATAR_SIZES;
}) {
  const [failed, setFailed] = useState(false);
  const px = AVATAR_SIZES[size];
  const resolvedSeed = (seed || name || 'user').trim();

  if (failed || !resolvedSeed) {
    return (
      <span className={cx('avatar', `avatar-${size}`)} style={{ width: px, height: px }} aria-hidden>
        {initials(name)}
      </span>
    );
  }

  return (
    <span className={cx('avatar', `avatar-${size}`)} style={{ width: px, height: px }} aria-hidden>
      <img
        src={notionistAvatarUrl(resolvedSeed)}
        alt={name ? `${name} avatar` : ''}
        width={px}
        height={px}
        loading="lazy"
        onError={() => setFailed(true)}
      />
    </span>
  );
}

export function UserCell({
  name,
  seed,
  subtitle,
  size = 'sm',
}: {
  name?: string | null;
  seed?: string | null;
  subtitle?: string | null;
  size?: keyof typeof AVATAR_SIZES;
}) {
  if (!name) return <span className="faint">—</span>;
  return (
    <span className="user-cell">
      <Avatar name={name} seed={seed} size={size} />
      <span>
        <span style={{ fontWeight: 550, display: 'block', lineHeight: 1.25 }}>{name}</span>
        {subtitle && <span className="caption">{subtitle}</span>}
      </span>
    </span>
  );
}

export function ProjectLogo({ name, color }: { name: string; color?: string }) {
  const src = projectLogoSrc(name);
  if (src) {
    return (
      <span className="logo logo-img" aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" />
      </span>
    );
  }
  return (
    <span className="logo" style={{ background: color || 'var(--brand)' }} aria-hidden>
      {initials(name)}
    </span>
  );
}

/* ---------- Forms ---------- */
export function Field({
  label: l,
  children,
  hint,
  error,
  required,
  className,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
  error?: string;
  required?: boolean;
  className?: string;
}) {
  return (
    <label className={cx('field', className)}>
      <span className="field-label">
        {l}
        {required && <em>*</em>}
      </span>
      {children}
      {error ? <span className="field-error">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

/* ---------- Modal ---------- */
export function Modal({
  open,
  title,
  onClose,
  children,
  footer,
  width = 560,
  persist,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  width?: number;
  persist?: boolean;
}) {
  useEffect(() => {
    if (!open || persist) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, persist]);
  if (!open) return null;
  // Portal to <body>: ancestors with transforms (the page's rise animation) would otherwise
  // become the containing block for the fixed backdrop and push the dialog off-screen.
  return createPortal(
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (!persist && e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} style={{ maxWidth: width }}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Close dialog">
            <X size={16} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/* ---------- Tables ---------- */
export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => React.ReactNode;
  align?: 'left' | 'right';
}

export function Table<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  empty,
  compact,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  empty: React.ReactNode;
  compact?: boolean;
}) {
  if (rows.length === 0) return <>{empty}</>;
  return (
    <div className="table-wrap">
      <table className={cx('table', compact && 'table-compact')}>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={c.align === 'right' ? 'right' : undefined}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={rowKey(r)}
              className={onRowClick ? 'clickable' : undefined}
              onClick={onRowClick ? () => onRowClick(r) : undefined}
            >
              {columns.map((c) => (
                <td key={c.key} className={c.align === 'right' ? 'right' : undefined}>
                  {c.render(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- Toasts ---------- */
interface ToastItem {
  id: number;
  message: string;
  tone: 'success' | 'error';
}
const ToastContext = createContext<{ success: (m: string) => void; error: (m: string) => void } | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((message: string, tone: 'success' | 'error') => {
    const id = Date.now() + Math.random();
    setItems((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), 4200);
  }, []);
  const value = { success: (m: string) => push(m, 'success'), error: (m: string) => push(m, 'error') };
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={cx('toast', t.tone === 'success' ? 'success' : 'error')}>
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}

/** Extracts a readable message from an unknown error. */
export function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : 'Something went wrong';
}
