import { ArrowUpRight, RefreshCw } from "lucide-react";
import type { NewsItem } from "../lib/types";
import { formatClock, formatRelative, groupLabel } from "../lib/format";
import { SectionHead } from "./SectionHead";

interface Props {
  items: NewsItem[];
  group: string;
  counts: Record<string, number>;
  total: number;
  updatedAt: string;
  loading: boolean;
  refreshing: boolean;
  onGroupChange: (group: string) => void;
  onRefresh: () => void;
}

const GROUPS = [
  { key: "all", label: "全部" },
  { key: "cn", label: "国内媒体" },
  { key: "global", label: "海外媒体" },
  { key: "official", label: "官方博客" },
];

const CATEGORY_NAMES: Record<string, string> = {
  finance: "财经",
  love: "恋爱",
  pet: "宠物",
  house: "房子",
  psychology: "心理",
  design: "设计",
  ads: "广告",
};

function sourceClass(group: string): string {
  if (group === "cn") return "is-cn";
  if (group === "global") return "is-global";
  if (group === "official") return "is-official";
  return "";
}

export function NewsSection({
  items,
  group,
  counts,
  total,
  updatedAt,
  loading,
  refreshing,
  onGroupChange,
  onRefresh,
}: Props) {
  const feature = items[0];
  const rest = items.slice(1, 7);

  return (
    <section id="news" className="section container">
      <SectionHead
        index="03"
        label="AI 新闻 · LIVE WIRE"
        title="AI 正在发生"
        description="实时聚合国内外科技媒体与 AI 官方博客，只保留真实、可追溯的原文链接；每 10 分钟自动更新，也可以手动刷新。"
        aside={
          <div className="news-tools">
            <span className="news-tools__updated">
              <span className="live-dot" />
              {formatClock(updatedAt)} 更新 · 共 {total} 条
            </span>
            <button type="button" className="btn btn--outline btn--sm" onClick={onRefresh} disabled={refreshing || loading}>
              <RefreshCw size={14} className={refreshing ? "spin" : ""} />
              {refreshing ? "正在抓取…" : "刷新资讯"}
            </button>
          </div>
        }
      />

      <div className="news-tabs" role="tablist" aria-label="资讯来源筛选">
        {GROUPS.map((g) => (
          <button
            key={g.key}
            type="button"
            role="tab"
            aria-selected={group === g.key}
            className={`news-tab ${group === g.key ? "is-active" : ""}`}
            onClick={() => onGroupChange(g.key)}
            disabled={loading && group === g.key}
          >
            {g.label}
            <span>{counts[g.key] ?? 0}</span>
          </button>
        ))}
        <span className="news-tabs__hint">按发布时间倒序</span>
      </div>

      {loading && items.length === 0 ? (
        <div className="news-layout">
          <div className="news-feature news-feature--skeleton">
            <span className="sk sk--sm" />
            <span className="sk sk--xl" />
            <span className="sk sk--lg" />
            <span className="sk sk--md" />
          </div>
          <div className="news-rest">
            {Array.from({ length: 4 }).map((_, i) => (
              <div className="news-card news-card--skeleton" key={i}>
                <span className="sk sk--sm" />
                <span className="sk sk--lg" />
                <span className="sk sk--md" />
              </div>
            ))}
          </div>
        </div>
      ) : items.length === 0 ? (
        <div className="news-empty">
          <p>当前筛选条件下暂时没有资讯。可以切换来源，或点击“刷新资讯”重新抓取。</p>
          <button type="button" className="btn btn--ink btn--sm" onClick={onRefresh} disabled={refreshing}>
            重新抓取
          </button>
        </div>
      ) : (
        <div className={`news-layout ${loading ? "is-loading" : ""}`}>
          {feature && (
            <a className="news-feature" href={feature.link} target="_blank" rel="noreferrer noopener">
              <div className="news-feature__top">
                <span className="news-feature__label">TOP STORY · 头条</span>
                <span className="news-feature__index">01</span>
              </div>
              <div className="news-feature__meta">
                <span className="news-feature__source">{feature.source}</span>
                <span>{formatRelative(feature.published_at)}</span>
                <span>{groupLabel(feature.source_group)}</span>
              </div>
              <h3>{feature.title}</h3>
              <p>{feature.summary || "点击查看报道原文与完整内容。"}</p>
              <div className="news-feature__foot">
                <span className="news-feature__more">
                  阅读原文
                  <ArrowUpRight size={17} strokeWidth={2} />
                </span>
                {feature.categories.length > 0 && (
                  <span className="news-feature__cats">
                    {feature.categories
                      .slice(0, 3)
                      .map((c) => CATEGORY_NAMES[c] || c)
                      .join(" · ")}
                  </span>
                )}
              </div>
              <span className="news-feature__watermark" aria-hidden="true">
                AI
              </span>
            </a>
          )}

          <div className="news-rest">
            {rest.map((item, idx) => (
              <a
                key={item.id}
                className="news-card"
                href={item.link}
                target="_blank"
                rel="noreferrer noopener"
              >
                <div className="news-card__top">
                  <span className="news-card__no">0{idx + 2}</span>
                  <span className={`news-card__source ${sourceClass(item.source_group)}`}>{item.source}</span>
                  <span className="news-card__time">{formatRelative(item.published_at)}</span>
                </div>
                <h3>{item.title}</h3>
                <p>{item.summary || "点击查看报道原文与完整内容。"}</p>
                <div className="news-card__foot">
                  <span>{groupLabel(item.source_group)}</span>
                  <span className="news-card__arrow">
                    <ArrowUpRight size={15} strokeWidth={2} />
                  </span>
                </div>
              </a>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
