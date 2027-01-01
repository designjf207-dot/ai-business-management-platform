"use client";

import { useEffect, useState } from "react";
import { WifiOff, Wifi } from "lucide-react";

export function PwaRuntime() {
  const [offline, setOffline] = useState(false);
  const [reconnected, setReconnected] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator && window.location.protocol === "https:") {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    const onOffline = () => {
      setOffline(true);
      setReconnected(false);
    };
    const onOnline = () => {
      setOffline(false);
      setReconnected(true);
      window.setTimeout(() => setReconnected(false), 3000);
    };

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      Promise.resolve().then(() => setOffline(true));
    }

    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  if (!offline && !reconnected) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-4 left-1/2 z-[100] flex -translate-x-1/2 items-center gap-2 rounded-full px-4 py-2 text-xs font-bold shadow-lg ${
        offline
          ? "bg-[#9f3128] text-white"
          : "bg-[#103C35] text-[#C8F169]"
      }`}
    >
      {offline ? (
        <>
          <WifiOff size={14} />
          أنت غير متصل بالإنترنت — ستُزامن التغييرات عند عودة الاتصال
        </>
      ) : (
        <>
          <Wifi size={14} />
          عاد الاتصال بالإنترنت بنجاح
        </>
      )}
    </div>
  );
}
