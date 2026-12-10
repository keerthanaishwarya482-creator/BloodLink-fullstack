import { useEffect, useState, useCallback } from "react";

/** Reads browser-stored data after hydration and re-reads when the store changes. */
export function useStored<T>(read: () => T, fallback: T): [T, () => void] {
  const [value, setValue] = useState<T>(fallback);
  const reload = useCallback(() => setValue(read()), [read]);
  useEffect(() => {
    reload();
    const on = () => reload();
    window.addEventListener("bl-store", on);
    window.addEventListener("storage", on);
    return () => {
      window.removeEventListener("bl-store", on);
      window.removeEventListener("storage", on);
    };
  }, [reload]);
  return [value, reload];
}

export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}
