import { useCallback, useEffect, useMemo, useState } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import { api, ApiError } from "./lib/api";
import { SiteContext } from "./lib/SiteContext";
import type { Overview, SiteConfig } from "./lib/types";
import { Footer, Header, TopBar } from "./components/Chrome";
import { BrandSeal } from "./components/Icons";
import { HomePage } from "./pages/HomePage";
import { CategoryPage } from "./pages/CategoryPage";
import { AdminPage } from "./pages/AdminPage";
import { NotFoundPage } from "./pages/NotFoundPage";

function ScrollManager() {
  const location = useLocation();
  useEffect(() => {
    if (location.hash) {
      const id = location.hash.slice(1);
      const timer = window.setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 180);
      return () => window.clearTimeout(timer);
    }
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [location.pathname, location.hash, location.key]);
  return null;
}

function BootScreen({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <div className="boot-screen">
      <div className="boot-screen__card">
        <BrandSeal seal="祥" size="lg" />
        <p className="mono-label">MSX AI · 美善祥</p>
        {error ? (
          <>
            <h1>暂时无法连接服务</h1>
            <p>{error}</p>
            <button type="button" className="btn btn--ink" onClick={onRetry}>
              <RefreshCw size={15} />
              重新连接
            </button>
          </>
        ) : (
          <>
            <h1>正在准备今日的 AI 现场</h1>
            <p>连接真实数据源，加载应用分类与实时资讯…</p>
            <span className="boot-screen__loader" aria-hidden="true" />
          </>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const [site, setSite] = useState<SiteConfig | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const bootstrap = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [siteData, overviewData] = await Promise.all([api.getSite(), api.getOverview()]);
      setSite(siteData);
      setOverview(overviewData);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "加载失败，请稍后重试");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const refreshOverview = useCallback(async () => {
    try {
      const data = await api.getOverview();
      setOverview(data);
    } catch {
      /* keep previous overview; the next refresh will update it */
    }
  }, []);

  const contextValue = useMemo(
    () => ({
      site,
      overview,
      refreshOverview,
      bootstrapError: error || null,
      retryBootstrap: () => void bootstrap(),
    }),
    [site, overview, refreshOverview, error, bootstrap],
  );

  if (loading) return <BootScreen error="" onRetry={() => void bootstrap()} />;
  if (error || !site) return <BootScreen error={error || "站点配置为空"} onRetry={() => void bootstrap()} />;

  return (
    <SiteContext.Provider value={contextValue}>
      <ScrollManager />
      <TopBar />
      <Header />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/category/:slug" element={<CategoryPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      <Footer />
    </SiteContext.Provider>
  );
}
