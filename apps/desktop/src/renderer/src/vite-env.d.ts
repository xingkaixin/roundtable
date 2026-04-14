/// <reference types="vite/client" />

import type { WindowRoundtableApi } from "@roundtable/shared";

declare global {
  interface Window {
    roundtable: WindowRoundtableApi;
  }
}
