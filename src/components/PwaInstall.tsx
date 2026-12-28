"use client";

import { useEffect, useState } from "react";

const DISMISS_KEY = "spotpeek_install_dismissed";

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
    <button className={className} type="button" onClick={() => window.dispatchEvent(new Event("spotpeek-install"))}>
      התקן את SpotPeek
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
      window.dispatchEvent(new CustomEvent("spotpeek-install-start"));
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener("spotpeek-install", onInstallClick);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener("spotpeek-install", onInstallClick);
    };
  }, []);

  useEffect(() => {
    const onStart = () => {
      void startInstall();
    };
    window.addEventListener("spotpeek-install-start", onStart);
    return () => window.removeEventListener("spotpeek-install-start", onStart);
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
        <div className="install-banner" role="dialog" aria-label="התקן את SpotPeek">
          <div className="install-banner-copy">
            <strong>התקן את SpotPeek</strong>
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
            <strong>הוסף למסך הבית</strong>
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
