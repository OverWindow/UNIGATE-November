"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

export function useBubbleTypingAvailability(available: boolean | null) {
  return useSyncExternalStore(
    subscribe,
    () => available ?? navigator.maxTouchPoints <= 1,
    () => available,
  );
}
