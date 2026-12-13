'use client';

import React from 'react';

/** The official Fanaye mark (image). `variant` is kept for API compatibility. */
export function LogoMark({ className }: { variant?: 'default' | 'light'; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/fanaye.png" alt="" className={className} aria-hidden="true" style={{ objectFit: 'contain' }} />
  );
}

/** Project logos, matched by name. Anything unmatched falls back to initials. */
const PROJECT_LOGOS: Array<{ match: RegExp; src: string }> = [
  { match: /fanaye/i, src: '/fanaye.png' },
  { match: /restorch/i, src: '/Restorch.png' },
  { match: /teftef/i, src: '/teftef.png' },
  { match: /tena|meaza/i, src: '/tena-meaza.jpg' },
];

export function projectLogoSrc(name?: string): string | null {
  if (!name) return null;
  return PROJECT_LOGOS.find((l) => l.match.test(name))?.src ?? null;
}

/** A short emoji that describes what each project does. */
const PROJECT_EMOJI: Array<{ match: RegExp; emoji: string }> = [
  { match: /restorch/i, emoji: '🍽️' }, // restaurant management
  { match: /teftef/i, emoji: '💼' }, // job board
  { match: /tena|meaza/i, emoji: '🥬' }, // raw material supply for restaurants
  { match: /fanaye/i, emoji: '🏢' },
];

export function projectEmoji(name?: string): string | null {
  if (!name) return null;
  return PROJECT_EMOJI.find((e) => e.match.test(name))?.emoji ?? null;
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
            fontFamily: 'var(--font-display), ui-sans-serif, system-ui, sans-serif',
            fontWeight: 500,
            fontSize: markH * 0.6,
            lineHeight: 1,
            color: wordColor,
            letterSpacing: 'normal',
          }}
        >
          Fanaye
        </div>
        <div
          style={{
            marginTop: 5,
            fontSize: 11,
            fontWeight: 400,
            letterSpacing: 'normal',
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
