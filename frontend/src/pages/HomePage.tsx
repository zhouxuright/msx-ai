import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import { api, ApiError } from "../lib/api";
import { useSite } from "../lib/SiteContext";
import type {
  AdConfig,
  AdSlot,
  AppItem,
  BlankSlot,
  Category,
  NewsListResponse,
  NewsItem,
} from "../lib/types";
import { AdBar } from "../components/AdBar";
import { NewsTicker } from "../components/NewsTicker";
import { Hero } from "../components/Hero";
import { CategoryGrid } from "../components/CategoryGrid";
import { FeaturedApps } from "../components/FeaturedApps";
import { NewsSection } from "../components/NewsSection";
import { ContactSection } from "../components/ContactSection";
import { Toast } from "../components/Toast";

export function HomePage() {
  const { site, overview, refreshOverview } = useSite();
  const location = useLocation();
  const [ad, setAd] = useState<AdConfig | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [featured, setFeatured] = useState<AppItem[]>([]);
  const [ticker, setTicker] = useState<NewsItem[]>([]);
  const [tickerUpdatedAt, setTickerUpdatedAt] = useState<string>("");
  const [news, setNews] = useState<NewsListResponse | null>(null);
  const [group, setGroup] = useState("all");
  const [initialLoading, setInitialLoading] = useState(true);
  const [initialError, setInitialError] = useState("");
  const [newsLoading, setNewsLoading] = useState(false);
  const [refreshingNews, setRefreshingNews] = useState(false);
  const [refreshingTicker, setRefreshingTicker] = useState(false);
  const [preset, setPreset] = useState<{ type: string; nonce: number } | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" | "info" } | null>(null);
  const toastTimer = useRef<number | null>(null);
  const newsRequestId = useRef(0);

  const showToast = useCallback((message: string, tone: "success" | "error" | "info" = "success") => {
    setToast({ message, tone });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const loadInitial = useCallback(async () => {
    setInitialLoading(true);
    setInitialError("");
    try {
      const [adData, catData, featuredData, tickerData, newsData] = await Promise.all([
        api.getAds(),
        api.getCategories(),
        api.getFeaturedApps(8),
        api.getTicker(12),
        api.getNews({ limit: 7, group: "all" }),
      ]);
      setAd(adData);
      setCategories(catData.items);
      setFeatured(featuredData.items);
      setTicker(tickerData.items);
      setTickerUpdatedAt(tickerData.updated_at);
      setNews(newsData);
    } catch (error) {
      setInitialError(error instanceof ApiError ? error.message : "加载失败，请稍后重试");
    } finally {
      setInitialLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  // Apply a preset request type passed from a category page, and scroll to the hash
  // once the home content has actually mounted (data loading delays rendering).
  useEffect(() => {
    if (initialLoading) return;
    const presetType = window.sessionStorage.getItem("msx_preset_type");
    if (presetType) {
      window.sessionStorage.removeItem("msx_preset_type");
      setPreset({ type: presetType, nonce: Date.now() });
    }
    if (location.hash) {
      const id = location.hash.slice(1);
      const timer = window.setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 160);
      return () => window.clearTimeout(timer);
    }
  }, [initialLoading, location.hash, location.key]);

  const handleGroupChange = async (nextGroup: string) => {
    if (nextGroup === group && !newsLoading) return;
    const requestId = ++newsRequestId.current;
    setGroup(nextGroup);
    setNewsLoading(true);
    try {
      const data = await api.getNews({ limit: 7, group: nextGroup });
      if (requestId === newsRequestId.current) setNews(data);
    } catch (error) {
      showToast(error instanceof ApiError ? error.message : "资讯加载失败", "error");
    } finally {
      if (requestId === newsRequestId.current) setNewsLoading(false);
    }
  };

  const refreshNews = async () => {
    if (refreshingNews) return;
    setRefreshingNews(true);
    try {
      const result = await api.refreshNews();
      const [newsData, tickerData] = await Promise.all([
        api.getNews({ limit: 7, group }),
        api.getTicker(12),
        refreshOverview(),
      ]);
      setNews(newsData);
      setTicker(tickerData.items);
      setTickerUpdatedAt(tickerData.updated_at);
      const failed = result.sources_failed?.length ?? 0;
      if (result.skipped) {
        showToast("刚刚已刷新，当前已是最新资讯", "info");
      } else {
        showToast(
          `已更新 ${result.fetched} 条实时资讯${failed ? `，${failed} 个数据源暂时不可用` : ""}`,
          failed ? "info" : "success",
        );
      }
    } catch (error) {
      showToast(error instanceof ApiError ? error.message : "刷新失败，请稍后再试", "error");
    } finally {
      setRefreshingNews(false);
    }
  };

  const refreshTicker = async () => {
    if (refreshingTicker) return;
    setRefreshingTicker(true);
    try {
      const result = await api.refreshNews();
      const [tickerData, newsData] = await Promise.all([
        api.getTicker(12),
        api.getNews({ limit: 7, group }),
        refreshOverview(),
      ]);
      setTicker(tickerData.items);
      setTickerUpdatedAt(tickerData.updated_at);
      setNews(newsData);
      showToast(result.skipped ? "快讯刚刚已更新" : `快讯已刷新，共 ${result.fetched} 条`, "success");
    } catch (error) {
      showToast(error instanceof ApiError ? error.message : "刷新失败，请稍后再试", "error");
    } finally {
      setRefreshingTicker(false);
    }
  };

  const goToContact = (type?: string) => {
    if (type) setPreset({ type, nonce: Date.now() });
    window.setTimeout(() => {
      document.getElementById("contact")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 30);
  };

  const handleAdSlot = (slot: AdSlot) => {
    goToContact(slot.project_type || undefined);
  };

  const handleBlankSlot = (slot: BlankSlot) => {
    if (slot.href && !slot.href.startsWith("#")) {
      if (slot.href.startsWith("/")) {
        window.location.assign(slot.href);
      } else {
        window.open(slot.href, "_blank", "noopener,noreferrer");
      }
      return;
    }
    goToContact(slot.project_type || undefined);
  };

  if (initialLoading && !ad) {
    return (
      <main className="page-state">
        <div className="page-state__spinner" />
        <p className="page-state__eyebrow">MSX AI · LOADING</p>
        <h1>正在连接实时数据</h1>
        <p>正在获取广告素材、应用分类与最新 AI 资讯…</p>
      </main>
    );
  }

  if (initialError && !ad) {
    return (
      <main className="page-state">
        <p className="page-state__eyebrow">CONNECTION ERROR</p>
        <h1>暂时无法连接数据服务</h1>
        <p>{initialError}</p>
        <button type="button" className="btn btn--ink" onClick={() => void loadInitial()}>
          <RefreshCw size={15} />
          重新加载
        </button>
      </main>
    );
  }

  if (!site || !ad) return null;

  return (
    <>
      <main>
        <AdBar ad={ad} onSlotClick={handleAdSlot} />
        <NewsTicker items={ticker} />
        <Hero
          hero={site.hero}
          overview={overview}
          ticker={ticker}
          tickerUpdatedAt={tickerUpdatedAt}
          loading={initialLoading}
          refreshing={refreshingTicker}
          onRefresh={() => void refreshTicker()}
        />
        <CategoryGrid
          categories={categories}
          slots={site.blank_slots}
          loading={initialLoading}
          onSlotClick={handleBlankSlot}
        />
        <FeaturedApps apps={featured} loading={initialLoading} />
        <NewsSection
          items={news?.items ?? []}
          group={group}
          counts={news?.group_counts ?? {}}
          total={news?.total ?? 0}
          updatedAt={news?.updated_at ?? ""}
          loading={newsLoading}
          refreshing={refreshingNews}
          onGroupChange={(g) => void handleGroupChange(g)}
          onRefresh={() => void refreshNews()}
        />
        <ContactSection contact={site.contact} preset={preset} />
      </main>

      {toast && <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />}
    </>
  );
}
