import { Link } from "react-router-dom";
import { ArrowUpRight, Plus } from "lucide-react";
import type { BlankSlot, Category } from "../lib/types";
import { CategoryIcon } from "./Icons";
import { SectionHead } from "./SectionHead";

interface Props {
  categories: Category[];
  slots: BlankSlot[];
  loading: boolean;
  onSlotClick: (slot: BlankSlot) => void;
}

export function CategoryGrid({ categories, slots, loading, onSlotClick }: Props) {
  return (
    <section id="categories" className="section container">
      <SectionHead
        index="01"
        label="应用分类 · CATEGORIES"
        title="七个入口，一站直达"
        description="按生活与业务场景整理 AI 应用：每个分类都有精选产品、实时资讯与开源项目，也预留了继续生长的留白位。"
        aside={
          <div className="section-note">
            <span className="section-note__dot" />
            点击分类进入详情
            <span className="section-note__sub">预留 {slots.length} 个扩展位</span>
          </div>
        }
      />

      {loading && categories.length === 0 ? (
        <div className="cat-grid">
          {Array.from({ length: 8 }).map((_, i) => (
            <div className="cat-card cat-card--skeleton" key={i}>
              <span className="sk sk--sm" />
              <span className="sk sk--icon" />
              <span className="sk sk--lg" />
              <span className="sk sk--md" />
            </div>
          ))}
        </div>
      ) : (
        <div className="cat-grid">
          {categories.map((cat) => (
            <Link
              key={cat.slug}
              to={`/category/${cat.slug}`}
              className="cat-card"
              style={{ ["--accent" as string]: cat.color, ["--tint" as string]: cat.tint }}
              aria-label={`进入${cat.name}分类`}
            >
              <div className="cat-card__top">
                <span className="cat-card__index">{cat.index}</span>
                <span className="cat-card__arrow">
                  <ArrowUpRight size={18} strokeWidth={1.9} />
                </span>
              </div>
              <div className="cat-card__icon">
                <CategoryIcon name={cat.icon} size={25} />
              </div>
              <div className="cat-card__body">
                <div className="cat-card__names">
                  <h3>{cat.name}</h3>
                  <span>{cat.en}</span>
                </div>
                <p>{cat.description}</p>
              </div>
              <div className="cat-card__meta">
                <span>
                  <b>{cat.app_count}</b> 款应用
                </span>
                <i aria-hidden="true" />
                <span>
                  <b>{cat.repo_count || cat.news_count}</b> {cat.repo_count ? "个开源项目" : "条资讯"}
                </span>
              </div>
              <span className="cat-card__watermark" aria-hidden="true">
                {cat.index}
              </span>
            </Link>
          ))}

          {slots.map((slot, idx) => {
            const wide = idx > 0;
            if (wide) {
              return (
                <button
                  type="button"
                  key={slot.id}
                  className="slot-card slot-card--wide"
                  onClick={() => onSlotClick(slot)}
                  aria-label={`${slot.label}：${slot.title}，${slot.cta}`}
                >
                  <span className="slot-card__plus slot-card__plus--big" aria-hidden="true">
                    <Plus size={22} strokeWidth={1.6} />
                  </span>
                  <span className="slot-card__wide-body">
                    <span className="slot-card__label">{slot.label}</span>
                    <span className="slot-card__title">{slot.title}</span>
                    <span className="slot-card__desc">{slot.description}</span>
                  </span>
                  <span className="slot-card__cta">
                    {slot.cta}
                    <ArrowUpRight size={15} strokeWidth={1.9} />
                  </span>
                </button>
              );
            }
            return (
              <button
                type="button"
                key={slot.id}
                className="slot-card"
                onClick={() => onSlotClick(slot)}
                aria-label={`${slot.label}：${slot.title}，${slot.cta}`}
              >
                <span className="slot-card__top">
                  <span className="slot-card__label">{slot.label}</span>
                  <span className="slot-card__plus" aria-hidden="true">
                    <Plus size={17} strokeWidth={1.7} />
                  </span>
                </span>
                <span className="slot-card__title">{slot.title}</span>
                <span className="slot-card__desc">{slot.description}</span>
                <span className="slot-card__cta">
                  {slot.cta}
                  <ArrowUpRight size={14} strokeWidth={1.9} />
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
