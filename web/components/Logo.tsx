import React from 'react';

/**
 * The Fanaye mark: a refined "F" monogram with a thin gold arc above it, like a rising horizon.
 * Default: forest face over a teal shadow. Use variant "light" on forest backgrounds.
 */
export function LogoMark({ variant = 'default', className }: { variant?: 'default' | 'light'; className?: string }) {
  const face = variant === 'light' ? '#fbf9f4' : '#0d3a2b';
  const shadow = variant === 'light' ? '#5fb3b8' : '#318187';
  const arc = '#c9a45c';
  const letter = (
    <>
      <rect x="22" y="28" width="5.5" height="26" rx="1.5" />
      <rect x="22" y="28" width="22" height="5.5" rx="1.5" />
      <rect x="22" y="39" width="16" height="5" rx="1.5" />
    </>
  );
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path d="M10 22 Q32 2 54 22" fill="none" stroke={arc} strokeWidth="2.4" strokeLinecap="round" />
      <g transform="translate(2.5 2.5)" fill={shadow}>
        {letter}
      </g>
      <g fill={face}>{letter}</g>
    </svg>
  );
}

/** Full lockup: mark, Fanaye wordmark, and a product line. Use variant "light" on forest. */
export function Logo({
  product = 'Operations',
  variant = 'light',
  size = 'md',
}: {
  product?: string;
  variant?: 'default' | 'light';
  size?: 'sm' | 'md';
}) {
  const wordColor = variant === 'light' ? 'var(--paper)' : 'var(--forest)';
  const subColor = variant === 'light' ? 'rgba(251, 249, 244, 0.6)' : 'var(--muted)';
  const markH = size === 'sm' ? 28 : 36;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      <LogoMark variant={variant} className="brand-mark" />
      <div>
        <div
          style={{
            fontFamily: 'var(--font-fraunces), ui-serif, Georgia, serif',
            fontSize: markH * 0.6,
            lineHeight: 1,
            color: wordColor,
            letterSpacing: '0.01em',
          }}
        >
          Fanaye
        </div>
        <div
          style={{
            marginTop: 6,
            fontSize: 9.5,
            fontWeight: 600,
            letterSpacing: '0.24em',
            textTransform: 'uppercase',
            color: subColor,
            lineHeight: 1,
          }}
        >
          {product}
        </div>
      </div>
    </div>
  );
}
