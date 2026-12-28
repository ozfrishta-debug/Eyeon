"use client";

import { useEffect, useState } from "react";

const DISMISS_KEY = "peekspot_install_dismissed";
const INSTALL_ICON = "/icons/icon-192.png";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function isStandalone() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(display-mode: standalone)").matches
    || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
}

function isIos() {
  if (typeof navigator === "undefined") return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export function registerServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  const register = () => {
    navigator.serviceWorker.register("/sw.js").then((registration) => {
      registration.addEventListener("updatefound", () => {
        const worker = registration.installing;
        worker?.addEventListener("statechange", () => {
          if (worker.state === "installed" && navigator.serviceWorker.controller) {
            worker.postMessage("SKIP_WAITING");
          }
        });
      });
    }).catch(() => undefined);
  };
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}

export function InstallAppButton({ className = "ghost" }: { className?: string }) {
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    setHidden(isStandalone());
  }, []);

  if (hidden) return null;

  return (
    <button className={className} type="button" onClick={() => window.dispatchEvent(new Event("peekspot-install"))}>
      התקן את PeekSpot
    </button>
  );
}

export default function PwaInstall({ blocked }: { blocked: boolean }) {
  const [standalone, setStandalone] = useState(true);
  const [dismissed, setDismissed] = useState(true);
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    registerServiceWorker();
    setStandalone(isStandalone());
    try {
      setDismissed(localStorage.getItem(DISMISS_KEY) === "1");
    } catch {
      setDismissed(false);
    }

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setStandalone(true);
      setPromptEvent(null);
      setShowHelp(false);
    };
    const onInstallClick = () => {
      window.dispatchEvent(new CustomEvent("peekspot-install-start"));
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener("peekspot-install", onInstallClick);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener("peekspot-install", onInstallClick);
    };
  }, []);

  useEffect(() => {
    const onStart = () => {
      void startInstall();
    };
    window.addEventListener("peekspot-install-start", onStart);
    return () => window.removeEventListener("peekspot-install-start", onStart);
  });

  async function startInstall() {
    if (isStandalone()) return;
    if (promptEvent) {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      setPromptEvent(null);
      if (choice.outcome === "accepted") setStandalone(true);
      return;
    }
    setShowHelp(true);
  }

  function dismiss() {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Keep the banner hidden for this session.
    }
  }

  if (standalone) return null;

  return (
    <>
      {!dismissed && !blocked && !showHelp && (
        <div className="install-banner" role="dialog" aria-label="התקן את PeekSpot">
          <img className="install-banner-icon" src={INSTALL_ICON} alt="" width={40} height={40} />
          <div className="install-banner-copy">
            <strong>התקן את PeekSpot</strong>
            <span>הוסף למסך הבית</span>
          </div>
          <button className="install-banner-action" type="button" onClick={() => void startInstall()}>
            התקן אפליקציה
          </button>
          <button className="install-banner-close" type="button" aria-label="סגור" onClick={dismiss}>×</button>
        </div>
      )}
      {showHelp && (
        <div className="install-sheet" role="dialog" aria-modal="true" aria-label="הוסף למסך הבית">
          <div className="install-sheet-card">
            <img className="install-sheet-icon" src={INSTALL_ICON} alt="PeekSpot" width={72} height={72} />
            <strong>הוסף את PeekSpot למסך הבית</strong>
            <ol>
              <li>לחצו על כפתור השיתוף{isIos() ? " בסרגל של Safari" : ""}.</li>
              <li>בחרו ״הוסף למסך הבית״.</li>
            </ol>
            <button className="primary" type="button" onClick={() => setShowHelp(false)}>הבנתי</button>
          </div>
        </div>
      )}
    </>
  );
}
