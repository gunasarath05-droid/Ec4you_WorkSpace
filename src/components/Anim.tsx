"use client";

import { useEffect, useState } from "react";

/*
 * Small decorative GIFs (public/anim). All are aria-hidden: the text next to them says what happened.
 * They're hidden for people who turned on "reduce motion" in their OS (see .anim-gif in globals.css).
 */

/**
 * Plays a GIF once, then removes it. Change `play` (e.g. a counter) to play it again.
 * The GIFs loop forever on their own, so we unmount after `durationMs`.
 */
export function PlayOnce({ src, play, durationMs, width, height, className = "" }: { src: string; play: number; durationMs: number; width: number; height: number; className?: string }) {
  const [shown, setShown] = useState(play > 0);
  useEffect(() => {
    if (play <= 0) return;
    setShown(true);
    const t = setTimeout(() => setShown(false), durationMs);
    return () => clearTimeout(t);
  }, [play, durationMs]);
  if (!shown) return null;
  // A fresh URL per play makes the browser start the animation from frame 1.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`${src}?play=${play}`} width={width} height={height} alt="" aria-hidden="true" className={`anim-gif ${className}`} />;
}

/** Orange dots shown inside a button while it waits for the server. */
export function ButtonLoader() {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/anim/loader.gif" width={44} height={16} alt="" aria-hidden="true" className="anim-gif btn-loader" />;
}
