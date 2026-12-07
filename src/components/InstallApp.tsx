"use client";

import { useEffect, useState } from "react";
import { Dialog } from "./Dialog";

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/**
 * "Install app" in the sidebar. Chrome/Edge/Android: opens the browser's install prompt.
 * iPhone/iPad (no prompt API): shows the Share → Add to Home Screen steps. Hidden once installed.
 */
export function InstallApp() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [ios, setIos] = useState(false);
  const [installed, setInstalled] = useState(true); // assume installed until checked (no flash on the server)
  const [help, setHelp] = useState(false);

  useEffect(() => {
    setInstalled(isStandalone());
    setIos(isIOS());
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallPrompt);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed || (!prompt && !ios)) return null;

  return (
    <>
      <button
        type="button"
        className="nav-item install-item"
        onClick={async () => {
          if (prompt) {
            await prompt.prompt();
            const { outcome } = await prompt.userChoice;
            if (outcome === "accepted") setInstalled(true);
            setPrompt(null);
          } else setHelp(true);
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/pwa/mark.svg" alt="" width={18} height={18} />
        <span className="nav-label">Install app</span>
      </button>
      <Dialog title="Install Workspace EC4U" open={help} onClose={() => setHelp(false)}>
        <ol className="install-steps">
          <li>
            Open this page in <strong>Safari</strong>.
          </li>
          <li>
            Tap the <strong>Share</strong> button <span aria-hidden="true">(square with an arrow ↑)</span>.
          </li>
          <li>
            Choose <strong>Add to Home Screen</strong>, then <strong>Add</strong>.
          </li>
        </ol>
        <p className="muted small">The EC4U icon appears on your home screen and opens full screen, like an app.</p>
        <div className="dialog-foot">
          <button type="button" className="btn" onClick={() => setHelp(false)}>
            Got it
          </button>
        </div>
      </Dialog>
    </>
  );
}
