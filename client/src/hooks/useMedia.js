import { useCallback, useSyncExternalStore } from "react";

/** Whether a media query matches now: useMedia("(max-width: 760px)"). */
export function useMedia(query) {
  const subscribe = useCallback(
    (listener) => {
      const media = window.matchMedia?.(query);
      media?.addEventListener("change", listener);
      return () => media?.removeEventListener("change", listener);
    },
    [query]
  );
  return useSyncExternalStore(subscribe, () => Boolean(window.matchMedia?.(query).matches));
}
