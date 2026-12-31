import type {
  AdminConfigResponse,
  AdConfig,
  AppItem,
  BlankSlot,
  Category,
  CategoryDetail,
  ContactResponse,
  NewsListResponse,
  Overview,
  RefreshResult,
  SiteConfig,
  TickerResponse,
  UploadResponse,
} from "./types";

declare global {
  interface Window {
    __MSX_CONFIG__?: { API_BASE?: string };
  }
}

/**
 * API base URL resolution order:
 *   1. runtime config  -> window.__MSX_CONFIG__.API_BASE (public/runtime-config.js, editable after build)
 *   2. build-time env  -> import.meta.env.VITE_API_BASE (.env.development / .env.production)
 *   3. same origin     -> "" (FastAPI hosting or Vite proxy)
 */
function resolveApiBase(): string {
  const runtimeBase = typeof window !== "undefined" ? window.__MSX_CONFIG__?.API_BASE : "";
  const buildBase = (import.meta.env.VITE_API_BASE as string | undefined) ?? "";
  const chosen = (runtimeBase || buildBase || "").trim();
  return chosen.replace(/\/+$/, "");
}

export const API_BASE = resolveApiBase();

/** Resolve backend-served media paths (/media/...) against API_BASE for cross-origin deployments. */
export function mediaUrl(path?: string | null): string {
  if (!path) return "";
  if (/^(https?:)?\/\//i.test(path) || path.startsWith("data:") || path.startsWith("blob:")) return path;
  if (path.startsWith("/") && API_BASE) return `${API_BASE}${path}`;
  return path;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function parseError(response: Response): Promise<string> {
  try {
    const data = await response.json();
    if (typeof data?.detail === "string") return data.detail;
    if (Array.isArray(data?.detail)) {
      return data.detail.map((d: { msg?: string }) => d.msg || "参数不正确").join("；");
    }
  } catch {
    /* ignore */
  }
  return `请求失败（HTTP ${response.status}）`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      // Never reuse browser-cached API payloads (directory/config edits take effect on next load).
      cache: "no-store",
      headers: {
        Accept: "application/json",
        ...(init?.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
        ...(init?.headers || {}),
      },
    });
  } catch {
    throw new ApiError("无法连接到服务，请确认后端已启动", 0);
  }
  if (!response.ok) {
    throw new ApiError(await parseError(response), response.status);
  }
  return (await response.json()) as T;
}

function adminHeaders(key: string): Record<string, string> {
  return { "X-Admin-Key": key };
}

export const api = {
  getSite: () => request<SiteConfig>("/api/site"),
  getAds: () => request<AdConfig>("/api/ads"),
  getOverview: () => request<Overview>("/api/overview"),
  getCategories: () => request<{ items: Category[]; total: number; generated_at: string }>("/api/categories"),
  getCategory: (slug: string) => request<CategoryDetail>(`/api/categories/${encodeURIComponent(slug)}`),
  refreshCategory: (slug: string) =>
    request<CategoryDetail>(`/api/categories/${encodeURIComponent(slug)}/refresh`, { method: "POST" }),
  getFeaturedApps: (limit = 8) =>
    request<{ items: AppItem[]; total: number; generated_at: string }>(`/api/apps/featured?limit=${limit}`),
  getNews: (params: { limit?: number; offset?: number; group?: string; category?: string } = {}) => {
    const search = new URLSearchParams();
    if (params.limit) search.set("limit", String(params.limit));
    if (params.offset) search.set("offset", String(params.offset));
    if (params.group) search.set("group", params.group);
    if (params.category) search.set("category", params.category);
    return request<NewsListResponse>(`/api/news?${search.toString()}`);
  },
  getTicker: (limit = 12) => request<TickerResponse>(`/api/news/ticker?limit=${limit}`),
  refreshNews: () => request<RefreshResult>("/api/news/refresh", { method: "POST" }),
  submitContact: (payload: {
    name: string;
    contact: string;
    project_type: string;
    budget: string;
    message: string;
  }) => request<ContactResponse>("/api/contact", { method: "POST", body: JSON.stringify(payload) }),
  adminGetConfig: (key: string) => request<AdminConfigResponse>("/api/admin/config", { headers: adminHeaders(key) }),
  adminSaveConfig: (key: string, payload: { ad: AdConfig; blank_slots: BlankSlot[] }) =>
    request<AdminConfigResponse>("/api/admin/config", {
      method: "PUT",
      headers: adminHeaders(key),
      body: JSON.stringify(payload),
    }),
  adminUpload: (key: string, file: File, kind: "video" | "image") => {
    const form = new FormData();
    form.append("file", file);
    form.append("kind", kind);
    return request<UploadResponse>("/api/admin/upload", {
      method: "POST",
      headers: adminHeaders(key),
      body: form,
    });
  },
};
