"use client";

import { useSyncExternalStore } from "react";

function subscribe(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

export function WorkforceOfflineNotice() {
  const offline = useSyncExternalStore(
    subscribe,
    () => !navigator.onLine,
    () => false,
  );
  return offline ? (
    <p role="status" className="bg-sun-soft mt-4 rounded-xl p-4 text-sm">
      You&apos;re offline. Reconnect to load or save changes.
    </p>
  ) : null;
}
