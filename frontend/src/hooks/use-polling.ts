import { useCallback, useRef } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";

/** Auto-refresh: runs `fn` immediately when the screen gains focus, then
 *  every `ms` while the screen stays focused and the app is foregrounded.
 *  `fn` is kept in a ref so re-renders never re-subscribe (loop-safe on web). */
export function usePolling(fn: () => void, ms = 12000) {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  useFocusEffect(
    useCallback(() => {
      fnRef.current();
      const t = setInterval(() => {
        if (AppState.currentState === "active") fnRef.current();
      }, ms);
      return () => clearInterval(t);
    }, [ms]),
  );
}
