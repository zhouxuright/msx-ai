import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowUpRight,
  ChevronRight,
  RefreshCw,
  Star,
} from "lucide-react";
import { api, ApiError } from "../lib/api";
import { useSite } from "../lib/SiteContext";
import { tryOpenExternal } from "../lib/external";
import type { AppItem, Category, CategoryDetail, MarketResponse, NewsItem, RepoItem } from "../lib/types";
import { CategoryIcon } from "../components/Icons";
import { ExternalLinkDialog, type ExternalTarget } from "../components/ExternalLinkDialog";
import { SectionHead } from "../components/SectionHead";
import { Toast } from "../components/Toast";
import { formatClock, formatPct, formatPrice, formatRelative, formatStars, groupLabel } from "../lib/format";

const CATEGORY_NAMES: Record<string, string> = {
  finance: "财经",
  love: "恋爱",
  pet: "宠物",
  house: "房子",
  psychology: "心理",
  design: "设计",
  ads: "广告",
};

function MarketStrip({ market }: { market: MarketResponse }) {
  if (!market.items.length) return null;
  return (
    <section className="market-strip" aria-label="实时行情">
      <div className="market-strip__head">
        <span className="market-strip__title">
          <span className="live-dot" />
          实时行情
        </span>
        <span className="market-strip__meta">
          {market.source} · {formatClock(market.updated_at)} 更新{market.stale ? " · 缓存数据" : ""}
        </span>
      </div>
      <div className="market-strip__items">
        {market.items.map((idx) => {
          const tone = idx.change_pct > 0 ? "is-up" : idx.change_pct < 0 ? "is-down" : "is-flat";
          return (
            <div className={`market-tile ${tone}`} key={idx.symbol}>
              <div className="market-tile__name">
                <strong>{idx.name}</strong>
                <span>{idx.market}</span>
              </div>
              <div className="market-tile__price">{formatPrice(idx.price)}</div>
              <div className="market-tile__change">
                <span>{formatPct(idx.change_pct)}</span>
                <span>
                  {idx.change > 0 ? "+" : ""}
                  {idx.change.toFixed(2)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function NewsRow({ item, accent, tint }: { item: NewsItem; accent: string; tint: string }) {
  const matched = Boolean(item.matched);
  return (
    <a className="cat-news-item" href={item.link} target="_blank" rel="noreferrer noopener">
      <div className="cat-news-item__top">
        <span className={`news-card__source ${item.source_group === "cn" ? "is-cn" : item.source_group === "official" ? "is-official" : "is-global"}`}>
          {item.source}
        </span>
        <span
          className={`match-pill ${matched ? "is-matched" : ""}`}
          style={matched ? { ["--accent" as string]: accent, ["--tint" as string]: tint } : undefined}
        >
          {matched ? "分类相关" : "最新快讯"}
        </span>
        <span className="cat-news-item__time">{formatRelative(item.published_at)}</span>
      </div>
      <h3>{item.title}</h3>
      <p>{item.summary || "点击查看报道原文与完整内容。"}</p>
      <div className="cat-news-item__foot">
        <span>
          {groupLabel(item.source_group)}
          {item.categories.length > 0 && ` · ${item.categories.slice(0, 3).map((c) => CATEGORY_NAMES[c] || c).join(" / ")}`}
        </span>
        <span className="cat-news-item__arrow">
          阅读原文
          <ArrowUpRight size={14} strokeWidth={2} />
        </span>
      </div>
    </a>
  );
}

function RepoRow({ repo, index }: { repo: RepoItem; index: number }) {
  const [owner, name] = repo.full_name.includes("/") ? repo.full_name.split("/") : ["", repo.full_name];
  return (
    <a className="repo-row" href={repo.html_url} target="_blank" rel="noreferrer noopener">
      <span className="repo-row__no">{String(index + 1).padStart(2, "0")}</span>
      <div className="repo-row__main">
        <div className="repo-row__name">
          <span>{owner ? `${owner} /` : ""}</span>
          <strong>{name}</strong>
        </div>
        <p>{repo.description}</p>
        <div className="repo-row__meta">
          <span className="repo-row__stars">
            <Star size={13} />
            {formatStars(repo.stars)}
          </span>
          {repo.language && (
            <span className="repo-row__lang">
              <i aria-hidden="true" />
              {repo.language}
            </span>
          )}
          <span>更新于 {formatRelative(repo.pushed_at)}</span>
        </div>
      </div>
      <ArrowUpRight size={17} className="repo-row__arrow" />
    </a>
  );
}

export function CategoryPage() {
  const { slug = "" } = useParams();
  const navigate = useNavigate();
  const { refreshOverview } = useSite();
  const [detail, setDetail] = useState<CategoryDetail | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notFound, setNotFound] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" | "info" } | null>(null);
  const [externalTarget, setExternalTarget] = useState<ExternalTarget | null>(null);
  const toastTimer = useRef<number | null>(null);

  const visitOfficial = (event: React.MouseEvent<HTMLAnchorElement>, app: AppItem) => {
    event.preventDefault();
    if (!tryOpenExternal(app.url)) {
      setExternalTarget({ url: app.url, name: app.name });
    }
  };

  const showToast = useCallback((message: string, tone: "success" | "error" | "info" = "success") => {
    setToast({ message, tone });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    setNotFound(false);
    try {
      const [detailData, catData] = await Promise.all([api.getCategory(slug), api.getCategories()]);
      setDetail(detailData);
      setCategories(catData.items);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setNotFound(true);
      } else {
        setError(err instanceof ApiError ? err.message : "加载失败，请稍后重试");
      }
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRefresh = async () => {
    if (refreshing || !detail) return;
    setRefreshing(true);
    try {
      const data = await api.refreshCategory(slug);
      setDetail(data);
      await refreshOverview();
      const info = data.refresh;
      if (info) {
        const repoFailed = Boolean(info.repos.error);
        showToast(
          `已刷新：${info.news.fetched} 条资讯，${info.repos.fetched} 个开源项目${repoFailed ? "（GitHub 暂时受限，已保留缓存）" : ""}`,
          repoFailed ? "info" : "success",
        );
      } else {
        showToast("已更新本页数据", "success");
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "刷新失败，请稍后再试", "error");
    } finally {
      setRefreshing(false);
    }
  };

  const goCustomize = () => {
    sessionStorage.setItem("msx_preset_type", "AI 应用定制");
    navigate("/#contact");
  };

  if (notFound) {
    return (
      <main className="page-state">
        <p className="page-state__eyebrow">404 · CATEGORY NOT FOUND</p>
        <h1>这个分类还不存在</h1>
        <p>它可能还在留白位里，等待被定义。返回首页看看现有的七个分类吧。</p>
        <Link to="/#categories" className="btn btn--ink">
          返回应用分类
          <ArrowUpRight size={16} />
        </Link>
      </main>
    );
  }

  if (loading && !detail) {
    return (
      <main className="category-page">
        <div className="container">
          <div className="crumbs">
            <span className="sk sk--sm" />
          </div>
          <div className="cat-hero cat-hero--skeleton">
            <span className="sk sk--sm" />
            <span className="sk sk--xl" />
            <span className="sk sk--lg" />
            <span className="sk sk--md" />
          </div>
        </div>
      </main>
    );
  }

  if (error && !detail) {
    return (
      <main className="page-state">
        <p className="page-state__eyebrow">CONNECTION ERROR</p>
        <h1>分类数据加载失败</h1>
        <p>{error}</p>
        <button type="button" className="btn btn--ink" onClick={() => void load()}>
          <RefreshCw size={15} />
          重新加载
        </button>
      </main>
    );
  }

  if (!detail) return null;
  const cat = detail.category;
  const others = categories.filter((c) => c.slug !== cat.slug);

  return (
    <>
      <main className="category-page">
        <div className="container">
          <nav className="crumbs" aria-label="面包屑导航">
            <Link to="/">首页</Link>
            <ChevronRight size={13} />
            <Link to="/#categories">应用分类</Link>
            <ChevronRight size={13} />
            <span>{cat.name}</span>
          </nav>

          <section
            className="cat-hero"
            style={{ ["--accent" as string]: cat.color, ["--tint" as string]: cat.tint }}
          >
            <span className="cat-hero__watermark" aria-hidden="true">
              {cat.index}
            </span>
            <div className="cat-hero__main">
              <div className="cat-hero__eyebrow">
                <span className="cat-hero__index">{cat.index}</span>
                <span>{cat.en}</span>
              </div>
              <div className="cat-hero__title-row">
                <span className="cat-hero__icon">
                  <CategoryIcon name={cat.icon} size={34} strokeWidth={1.6} />
                </span>
                <h1>{cat.name}</h1>
              </div>
              <p className="cat-hero__desc">{cat.description}</p>
              <div className="cat-hero__actions">
                <button type="button" className="btn btn--ink" onClick={() => void handleRefresh()} disabled={refreshing}>
                  <RefreshCw size={15} className={refreshing ? "spin" : ""} />
                  {refreshing ? "正在抓取最新数据…" : "刷新本页数据"}
                </button>
                <button type="button" className="btn btn--outline" onClick={goCustomize}>
                  定制同类应用
                  <ArrowUpRight size={16} />
                </button>
              </div>
            </div>

            <aside className="cat-hero__stats" aria-label="分类数据概览">
              <div>
                <strong>{cat.app_count}</strong>
                <span>精选应用</span>
              </div>
              <div>
                <strong>{detail.news_total}</strong>
                <span>分类相关资讯</span>
              </div>
              <div>
                <strong>{detail.repos.length}</strong>
                <span>开源项目</span>
              </div>
              <div>
                <strong>{formatClock(detail.generated_at)}</strong>
                <span>本页更新</span>
              </div>
            </aside>
          </section>

          {cat.market && detail.market && <MarketStrip market={detail.market} />}

          <section className="section section--cat">
            <SectionHead
              index="01"
              label="精选应用 · APPS"
              title={`${cat.name}领域，值得先试的 AI`}
              description={`编辑整理的 ${detail.apps.length} 款真实产品，覆盖不同使用场景，均指向官方入口。`}
            />
            <div className="app-grid app-grid--category">
              {detail.apps.map((app) => (
                <article
                  key={app.id}
                  className="app-card app-card--rich"
                  style={{
                    ["--brand" as string]: app.brand_color,
                    ["--cat-tint" as string]: cat.tint,
                    ["--cat-color" as string]: cat.color,
                  }}
                >
                  <div className="app-card__top">
                    <span className="app-card__mono" aria-hidden="true">
                      {app.monogram}
                    </span>
                    <span className="app-card__cat">{app.tags[0] || cat.name}</span>
                  </div>
                  <div className="app-card__title-row">
                    <h3>{app.name}</h3>
                    <span>{app.en_name}</span>
                  </div>
                  <p className="app-card__tagline">{app.tagline}</p>
                  <p className="app-card__desc">{app.description}</p>
                  <div className="app-card__tags">
                    {app.tags.map((tag) => (
                      <span key={tag}>{tag}</span>
                    ))}
                  </div>
                  <div className="app-card__foot">
                    <span className="app-card__pricing">{app.pricing}</span>
                    <a
                      href={app.url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="app-card__link"
                      onClick={(event) => visitOfficial(event, app)}
                    >
                      访问官网
                      <ArrowUpRight size={15} strokeWidth={2} />
                    </a>
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section className="section section--cat">
            <div className="cat-live-grid">
              <div className="cat-news">
                <SectionHead
                  index="02"
                  label="实时资讯 · LIVE NEWS"
                  title="领域资讯与最新快讯"
                  description={
                    detail.news_total > 0
                      ? `优先展示与「${cat.name}」相关的资讯；不足 4 条时，自动补充最新 AI 快讯。`
                      : `当前没有直接匹配「${cat.name}」的资讯，以下为最新 AI 快讯；点击“刷新本页数据”可重新抓取。`
                  }
                />
                <div className="cat-news__list">
                  {detail.news.length === 0 ? (
                    <div className="cat-empty">
                      <p>暂时没有可展示的资讯，点击上方“刷新本页数据”重新抓取。</p>
                    </div>
                  ) : (
                    detail.news.map((item) => (
                      <NewsRow key={item.id} item={item} accent={cat.color} tint={cat.tint} />
                    ))
                  )}
                </div>
              </div>

              <aside className="cat-repos">
                <SectionHead
                  index="03"
                  label="开源项目 · OPEN SOURCE"
                  title="GitHub 实时检索"
                  description="按 Star 排序，只保留与分类相关的活跃项目，数据来自 GitHub Search API。"
                />
                <div className="cat-repos__list">
                  {detail.repos.length === 0 ? (
                    <div className="cat-empty">
                      <p>暂未检索到合适的开源项目，可以点击“刷新本页数据”再试一次。</p>
                    </div>
                  ) : (
                    detail.repos.map((repo, idx) => <RepoRow key={repo.id} repo={repo} index={idx} />)
                  )}
                </div>
                <p className="cat-repos__note">
                  最近更新：{detail.repos_updated_at ? formatClock(detail.repos_updated_at) : "等待抓取"}
                </p>
              </aside>
            </div>
          </section>

          <section className="related">
            <div className="related__head">
              <span className="mono-label">继续探索 · KEEP EXPLORING</span>
              <h2>其他应用分类</h2>
            </div>
            <div className="related__grid">
              {others.map((c) => (
                <Link
                  key={c.slug}
                  to={`/category/${c.slug}`}
                  className="related-card"
                  style={{ ["--accent" as string]: c.color, ["--tint" as string]: c.tint }}
                >
                  <span className="related-card__icon">
                    <CategoryIcon name={c.icon} size={20} />
                  </span>
                  <span className="related-card__text">
                    <b>{c.name}</b>
                    <small>{c.en}</small>
                  </span>
                  <ArrowUpRight size={17} className="related-card__arrow" />
                </Link>
              ))}
            </div>
          </section>
        </div>
      </main>
      <ExternalLinkDialog target={externalTarget} onClose={() => setExternalTarget(null)} />
      {toast && <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />}
    </>
  );
}
