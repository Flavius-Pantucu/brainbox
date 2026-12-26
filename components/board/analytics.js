"use client";

// Google Analytics, loaded only after the visitor accepts: it sets cookies, and
// people in the EU have to opt in first. The choice lives in localStorage.
//
// NEXT_PUBLIC_GA_ID is baked in at build time and set for production only.
// Unset means no GA, no banner and no switch.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

const GA_ID = process.env.NEXT_PUBLIC_GA_ID;
const KEY = "brainbox.analytics";

const listeners = new Set();
// stands in when storage is blocked, so the banner can still be dismissed
let fallback = null;

function read() {
  try {
    return window.localStorage.getItem(KEY) || fallback;
  } catch {
    return fallback;
  }
}

function choose(next) {
  fallback = next;
  try {
    window.localStorage.setItem(KEY, next);
  } catch {
    /* the choice holds until the page is closed */
  }
  listeners.forEach((fn) => fn());
}

function subscribe(fn) {
  listeners.add(fn);
  window.addEventListener("storage", fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", fn);
  };
}

// undefined on the server, where the choice is not known yet
const useConsent = () => useSyncExternalStore(subscribe, read, () => undefined);

// The page's address can carry a room code, which is all it takes to walk into a
// room, or the name a player typed. Neither goes to Google: its script lives in
// a hidden frame that is only ever told the cleaned path.
const cleanPath = () => location.pathname.replace(/^\/room\/.*/, "/room");

let frame = null;

function pageView() {
  const send = () => frame.contentWindow.view(GA_ID, cleanPath(), document.title);
  if (frame) {
    // still loading: its onload sends whatever page is showing by then
    if (frame.contentWindow?.view) send();
    return;
  }
  frame = document.createElement("iframe");
  frame.src = "/analytics.html";
  frame.referrerPolicy = "no-referrer"; // or it would read our address there
  frame.hidden = true;
  frame.title = "Analytics";
  frame.onload = send;
  document.body.appendChild(frame);
}

function withdraw() {
  // first, or the script could write its cookies again before the reload
  frame?.remove();
  // GA sets them on the parent domain, and a cookie is only removed by naming
  // the domain it was set on, so try each one
  const parent = location.hostname.split(".").slice(-2).join(".");
  for (const name of ["_ga", `_ga_${GA_ID.replace(/^G-/, "")}`]) {
    for (const domain of ["", `; domain=${location.hostname}`, `; domain=${parent}`]) {
      document.cookie = `${name}=; Max-Age=0; path=/${domain}`;
    }
  }
  choose("denied");
  location.reload();
}

export function Analytics() {
  const consent = useConsent();
  const pathname = usePathname();
  // that page has a live password-reset token in its address
  const off = !GA_ID || pathname === "/reset-password";

  useEffect(() => {
    if (off || consent !== "granted") return undefined;
    // a beat late, so the new page has set its title
    const timer = setTimeout(pageView, 300);
    return () => clearTimeout(timer);
  }, [off, consent, pathname]);

  if (off || consent !== null) return null;

  return (
    <section className="consent" aria-label="Analytics cookies">
      <p className="consent__text">
        May we use Google Analytics cookies to see which games get played? Nothing loads unless
        you accept, and you can change your mind at the foot of any page.{" "}
        <Link href="/privacy">Privacy</Link>
      </p>
      {/* the same weight on both: refusing has to be as easy as accepting */}
      <div className="consent__keys">
        <button type="button" className="key key--quiet" onClick={() => choose("denied")}>
          Decline
        </button>
        <button type="button" className="key key--quiet" onClick={() => choose("granted")}>
          Accept
        </button>
      </div>
    </section>
  );
}

// Taking consent back has to be as easy as giving it.
export function AnalyticsSwitch() {
  const consent = useConsent();
  if (!GA_ID || consent === undefined) return null;
  const on = consent === "granted";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className="foot__link"
      onClick={() => (on ? withdraw() : choose("granted"))}>
      Analytics cookies: {on ? "on" : "off"}
    </button>
  );
}
