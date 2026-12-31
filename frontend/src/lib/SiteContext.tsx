import { createContext, useContext } from "react";
import type { Overview, SiteConfig } from "./types";

export interface SiteContextValue {
  site: SiteConfig | null;
  overview: Overview | null;
  refreshOverview: () => Promise<void>;
  bootstrapError: string | null;
  retryBootstrap: () => void;
}

export const SiteContext = createContext<SiteContextValue>({
  site: null,
  overview: null,
  refreshOverview: async () => {},
  bootstrapError: null,
  retryBootstrap: () => {},
});

export function useSite(): SiteContextValue {
  return useContext(SiteContext);
}
