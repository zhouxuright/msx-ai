import { ArrowDown, ArrowUpRight, RefreshCw } from "lucide-react";
import type { HeroConfig, NewsItem, Overview } from "../lib/types";
import { formatClock, formatNumber, formatRelative } from "../lib/format";

interface Props {
  hero: HeroConfig;
  overview: Overview | null;
  ticker: NewsItem[];
  tickerUpdatedAt: string;
  loading: boolean;
  refreshing: boolean;
  onRefresh: () => void;
}

export function Hero({ hero, overview, ticker, tickerUpdatedAt, loading, refreshing, onRefresh }: Props) {
  const top = ticker[0];
  const rest = ticker.slice(1, 4);
  const scrollTo = (event: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    event.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const stats = [
    { value: overview ? formatNumber(overview.categories) : "—", label: "应用分类" },
    { value: overview ? formatNumber(overview.apps) : "—", label: "精选应用" },
    { value: overview ? formatNumber(overview.news) : "—", label: "实时资讯" },
    { value: overview ? `${overview.sources_online}/${overview.sources_total}` : "—", label: "数据源在线" },
  ];

  return (
    <section className="hero container" aria-label="平台介绍">
      <div className="hero__decor" aria-hidden="true">
        <span className="hero__decor-ring" />
        <span className="hero__decor-grid" />
      </div>
      <div className="hero__grid">
        <div className="hero__copy">
          <div className="hero__eyebrow">
            <span className="eyebrow-line" />
            <span>{hero.eyebrow}</span>
            <span className="live-pill">
              <span className="live-pill__dot" />
              LIVE
            </span>
          </div>

          <h1 className="hero__title">
            {hero.title_lines.map((line, idx) => (
              <span key={line} className={`hero__title-line ${idx === hero.title_lines.length - 1 ? "is-last" : ""}`}>
                {line}
              </span>
            ))}
          </h1>

          <p className="hero__desc">{hero.description}</p>

          <div className="hero__actions">
            <a href="#categories" className="btn btn--ink btn--lg" onClick={(e) => scrollTo(e, "categories")}>
              {hero.primary_cta}
              <ArrowDown size={17} strokeWidth={2} />
            </a>
            <a href="#contact" className="btn btn--outline btn--lg" onClick={(e) => scrollTo(e, "contact")}>
              {hero.secondary_cta}
              <ArrowUpRight size={17} strokeWidth={2} />
            </a>
          </div>

          <div className="hero__stats" aria-label="平台实时数据">
            {stats.map((stat) => (
              <div className="hero-stat" key={stat.label}>
                <span className="hero-stat__value">{stat.value}</span>
                <span className="hero-stat__label">{stat.label}</span>
              </div>
            ))}
          </div>
        </div>

        <aside className="live-panel" aria-label="今日 AI 现场">
          <div className="live-panel__head">
            <span className="live-panel__title">
              <span className="live-dot" />
              今日 AI 现场
            </span>
            <span className="live-panel__date">{formatClock(tickerUpdatedAt)} 更新</span>
          </div>

          <div className="live-panel__body">
            {loading && !top ? (
              <div className="live-skeleton" aria-label="正在加载最新资讯">
                <span className="sk sk--sm" />
                <span className="sk sk--xl" />
                <span className="sk sk--lg" />
                <span className="sk sk--md" />
                <span className="sk sk--xl" />
                <span className="sk sk--lg" />
              </div>
            ) : top ? (
              <>
                <a className="live-lead" href={top.link} target="_blank" rel="noreferrer noopener">
                  <div className="live-lead__meta">
                    <span className="source-pill">{top.source}</span>
                    <span>{formatRelative(top.published_at)}</span>
                  </div>
                  <h2>{top.title}</h2>
                  <p>{top.summary || "点击查看报道原文与完整内容。"}</p>
                  <span className="live-lead__more">
                    阅读原文
                    <ArrowUpRight size={14} strokeWidth={2} />
                  </span>
                </a>

                {rest.length > 0 && (
                  <ul className="live-list">
                    {rest.map((item, idx) => (
                      <li key={item.id}>
                        <a href={item.link} target="_blank" rel="noreferrer noopener">
                          <span className="live-list__no">0{idx + 2}</span>
                          <span className="live-list__main">
                            <span className="live-list__meta">
                              {item.source} · {formatRelative(item.published_at)}
                            </span>
                            <span className="live-list__title">{item.title}</span>
                          </span>
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <div className="live-empty">
                <p>暂时没有获取到快讯。</p>
                <button type="button" className="btn btn--outline btn--sm" onClick={onRefresh} disabled={refreshing}>
                  重新获取
                </button>
              </div>
            )}
          </div>

          <div className="live-panel__foot">
            <span>
              来自 {overview ? `${overview.sources_online}/${overview.sources_total}` : "—"} 个实时数据源
            </span>
            <button type="button" className="live-refresh" onClick={onRefresh} disabled={refreshing}>
              <RefreshCw size={13} className={refreshing ? "spin" : ""} />
              {refreshing ? "刷新中…" : "刷新快讯"}
            </button>
          </div>
          <span className="live-panel__stamp" aria-hidden="true">
            实时
          </span>
        </aside>
      </div>
    </section>
  );
}
