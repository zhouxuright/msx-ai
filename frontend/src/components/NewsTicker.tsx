import type { NewsItem } from "../lib/types";
import { formatRelative } from "../lib/format";

interface Props {
  items: NewsItem[];
}

export function NewsTicker({ items }: Props) {
  const duration = Math.max(36, items.length * 4.2);
  return (
    <section className="ticker-wrap container" aria-label="AI 新闻快讯">
      <div className="ticker">
        <div className="ticker__label">
          <span className="ticker__pulse" aria-hidden="true" />
          <span>AI 快讯</span>
          <span className="ticker__live">LIVE</span>
        </div>
        <div className="ticker__viewport">
          {items.length === 0 ? (
            <span className="ticker__placeholder">正在连接实时资讯源…</span>
          ) : (
            <div className="ticker__track" style={{ ["--ticker-duration" as string]: `${duration}s` }}>
              {[0, 1].map((groupIndex) => (
                <div className="ticker__group" key={groupIndex} aria-hidden={groupIndex === 1}>
                  {items.map((item, idx) => (
                    <a
                      key={`${groupIndex}-${item.id}`}
                      className="ticker__item"
                      href={item.link}
                      target="_blank"
                      rel="noreferrer noopener"
                      tabIndex={groupIndex === 1 ? -1 : 0}
                    >
                      <span className="ticker__source">{item.source}</span>
                      <span className="ticker__title">{item.title}</span>
                      <span className="ticker__time">{formatRelative(item.published_at)}</span>
                      <span className="ticker__diamond" aria-hidden="true">
                        ◆
                      </span>
                    </a>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
