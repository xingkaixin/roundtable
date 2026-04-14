import { useEffect } from "react";
import type { RuntimeEvent } from "@roundtable/shared";

export function useRuntimeEvents(listener: (event: RuntimeEvent) => void) {
  useEffect(() => {
    return window.roundtable.events.subscribe(listener);
  }, [listener]);
}
