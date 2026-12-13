'use client';

import { useEffect, useState } from 'react';
import { ArrowUpRight, Download, X } from 'lucide-react';
import { LogoMark } from './Logo';

type BeforeInstall = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const DISMISS_KEY = 'ops_pwa_card';

function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function dismissedUntil(): number {
  try {
    return Number(window.localStorage.getItem(DISMISS_KEY) || 0);
  } catch {
    return 0;
  }
}

function dismissFor(days: number) {
  try {
    window.localStorage.setItem(DISMISS_KEY, String(Date.now() + days * 86400000));
  } catch {
    /* ignore */
  }
}

/** Registers the service worker in production. */
export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  }, []);
  return null;
}

function useInstallPrompt() {
  const [promptEvent, setPromptEvent] = useState<BeforeInstall | null>(null);
  const [standalone, setStandalone] = useState(false);

  useEffect(() => {
    setStandalone(isStandalone());
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPromptEvent(e as BeforeInstall);
    };
    const onInstalled = () => {
      setPromptEvent(null);
      setStandalone(true);
      dismissFor(365);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  async function install() {
    if (promptEvent) {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      setPromptEvent(null);
      if (choice.outcome === 'accepted') dismissFor(365);
      return choice.outcome === 'accepted';
    }
    return false;
  }

  return { promptEvent, standalone, install };
}

export function PwaInstallButton() {
  const { promptEvent, standalone, install } = useInstallPrompt();
  if (standalone || !promptEvent) return null;
  return (
    <button type="button" className="project-option small" role="menuitem" onClick={() => install()}>
      <Download size={16} /> Install app
    </button>
  );
}

/** Bottom-left install card. Stays until Install, Later, or the close control. */
export function PwaInstallCard() {
  const { promptEvent, standalone, install } = useInstallPrompt();
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (standalone) return;
    if (Date.now() < dismissedUntil()) return;
    const t = window.setTimeout(() => setVisible(true), 900);
    return () => window.clearTimeout(t);
  }, [standalone]);

  if (!visible || standalone) return null;

  async function onInstall() {
    setBusy(true);
    const ok = await install();
    setBusy(false);
    if (ok) setVisible(false);
    else if (!promptEvent) {
      window.open('https://support.google.com/chrome/answer/9658361', '_blank', 'noopener,noreferrer');
    }
  }

  function later() {
    dismissFor(7);
    setVisible(false);
  }

  return (
    <aside className="pwa-card" role="dialog" aria-label="Install Fanaye Operations">
      <div className="pwa-card-abstract" aria-hidden>
        <span />
        <span />
      </div>
      <button type="button" className="pwa-card-close" onClick={later} aria-label="Dismiss">
        <X size={14} />
      </button>
      <div className="pwa-card-mark">
        <LogoMark className="pwa-card-logo" />
      </div>
      <p className="pwa-card-kicker">Desktop app</p>
      <h2 className="pwa-card-title">Install Fanaye Ops</h2>
      <p className="pwa-card-copy">Open from the taskbar. Clock in without opening a browser.</p>
      <div className="pwa-card-actions">
        <button type="button" className="pwa-card-install" disabled={busy} onClick={onInstall}>
          {busy ? 'Opening…' : 'Install'}
          <ArrowUpRight size={14} strokeWidth={2.4} />
        </button>
        <button type="button" className="pwa-card-later" onClick={later}>
          Later
        </button>
      </div>
    </aside>
  );
}
