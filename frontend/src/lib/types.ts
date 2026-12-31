export interface BrandConfig {
  name: string;
  en: string;
  seal: string;
  tagline: string;
}

export interface HeroConfig {
  eyebrow: string;
  title_lines: string[];
  description: string;
  primary_cta: string;
  secondary_cta: string;
}

export interface BlankSlot {
  id: string;
  label: string;
  title: string;
  description: string;
  cta: string;
  href: string;
  project_type: string;
}

export interface ContactStep {
  no: string;
  title: string;
  desc: string;
}

export interface ContactConfig {
  eyebrow: string;
  title: string;
  description: string;
  steps: ContactStep[];
  response_time: string;
  service_mode: string;
  project_types: string[];
}

export interface FooterConfig {
  note: string;
  sources: string[];
}

export interface SiteConfig {
  brand: BrandConfig;
  hero: HeroConfig;
  blank_slots: BlankSlot[];
  contact: ContactConfig;
  footer: FooterConfig;
}

export interface AdVideo {
  id: string;
  title: string;
  caption: string;
  src: string;
  poster?: string;
  alt?: string;
}

export interface AdSlot {
  label: string;
  href: string;
  hint: string;
  project_type: string;
}

export interface AdConfig {
  badge: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  description: string;
  highlights: string[];
  slot: AdSlot;
  videos: AdVideo[];
  updated_at: string;
  media_library_count?: number;
}

export interface Overview {
  categories: number;
  apps: number;
  featured_apps: number;
  news: number;
  repos: number;
  sources_total: number;
  sources_online: number;
  last_news_update: string | null;
  last_repo_update: string | null;
  blank_slots: number;
  contacts_received: number;
  generated_at: string;
}

export interface Category {
  slug: string;
  name: string;
  en: string;
  index: string;
  icon: string;
  color: string;
  tint: string;
  description: string;
  keywords?: string[];
  github_query?: string;
  market?: boolean;
  app_count: number;
  news_count: number;
  repo_count: number;
}

export interface AppItem {
  id: string;
  category: string;
  name: string;
  en_name: string;
  monogram: string;
  brand_color: string;
  tagline: string;
  description: string;
  tags: string[];
  pricing: string;
  url: string;
  featured?: boolean;
  category_name?: string;
  category_color?: string;
  category_tint?: string;
}

export interface NewsItem {
  id: number;
  title: string;
  link: string;
  summary: string;
  source: string;
  source_key: string;
  source_group: "cn" | "global" | "official" | string;
  language: string;
  published_at: string;
  fetched_at: string;
  categories: string[];
  matched?: boolean;
}

export interface SourceStatus {
  source: string;
  source_name: string;
  status: "ok" | "error" | string;
  items: number;
  message: string;
  duration_ms: number;
  finished_at: string;
}

export interface NewsListResponse {
  items: NewsItem[];
  total: number;
  limit: number;
  offset: number;
  group: string;
  group_counts: Record<string, number>;
  updated_at: string;
  sources?: SourceStatus[];
}

export interface TickerResponse {
  items: NewsItem[];
  updated_at: string;
}

export interface RepoItem {
  id: number;
  full_name: string;
  html_url: string;
  description: string;
  stars: number;
  forks: number;
  language: string;
  topics: string[];
  pushed_at: string;
  fetched_at: string;
}

export interface MarketIndex {
  symbol: string;
  code: string;
  name: string;
  price: number;
  change: number;
  change_pct: number;
  market: string;
  currency: string;
}

export interface MarketResponse {
  items: MarketIndex[];
  updated_at: string | null;
  source: string;
  source_url: string;
  stale: boolean;
  cached: boolean;
  error?: string;
}

export interface CategoryDetail {
  category: Category;
  apps: AppItem[];
  news: NewsItem[];
  news_total: number;
  news_feed_total: number;
  news_updated_at: string;
  repos: RepoItem[];
  repos_updated_at: string | null;
  market?: MarketResponse;
  refresh?: {
    repos: { fetched: number; updated: boolean; error?: string | null };
    news: {
      fetched: number;
      inserted: number;
      updated: number;
      sources_ok: number;
      sources_failed: { key: string; name: string; error: string }[];
      duration_ms: number;
    };
  };
  generated_at: string;
}

export interface ContactResponse {
  ticket_no: string;
  status: string;
  status_label: string;
  created_at: string;
  name: string;
  project_type: string;
  response_time: string;
}

export interface MediaFile {
  name: string;
  url: string;
  size: number;
  modified_at: string;
  kind: "video" | "image";
}

export interface AdminConfigResponse {
  ad: AdConfig;
  blank_slots: BlankSlot[];
  media: MediaFile[];
  site: SiteConfig;
}

export interface UploadResponse {
  url: string;
  name: string;
  original_name: string;
  size: number;
  kind: "video" | "image";
  modified_at: string;
}

export interface RefreshResult {
  fetched: number;
  inserted: number;
  updated: number;
  sources_ok: number;
  sources_failed: { key: string; name: string; error: string }[];
  duration_ms: number;
  updated_at: string;
  skipped: boolean;
  news_total: number;
  sources?: SourceStatus[];
}
