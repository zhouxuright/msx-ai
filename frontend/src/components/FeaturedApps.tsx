import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import type { AppItem } from "../lib/types";
import { tryOpenExternal } from "../lib/external";
import { ExternalLinkDialog, type ExternalTarget } from "./ExternalLinkDialog";
import { SectionHead } from "./SectionHead";

interface Props {
  apps: AppItem[];
  loading: boolean;
}

export function FeaturedApps({ apps, loading }: Props) {
  const [externalTarget, setExternalTarget] = useState<ExternalTarget | null>(null);

  const visitOfficial = (event: React.MouseEvent<HTMLAnchorElement>, app: AppItem) => {
    event.preventDefault();
    if (!tryOpenExternal(app.url)) {
      setExternalTarget({ url: app.url, name: app.name });
    }
  };

  return (
    <>
    <section id="apps" className="section section--band">
      <div className="container">
        <SectionHead
          index="02"
          label="编辑精选 · EDITOR'S PICKS"
          title="正在被认真使用的 AI"
          description="从全部收录的真实产品中挑选出的代表：每一款都指向官方入口，覆盖日常决策、创作、陪伴与经营。"
          aside={
            <Link to="/#categories" className="text-link">
              按分类浏览全部
              <ArrowRight size={16} />
            </Link>
          }
        />

        {loading && apps.length === 0 ? (
          <div className="app-grid">
            {Array.from({ length: 8 }).map((_, i) => (
              <div className="app-card app-card--skeleton" key={i}>
                <span className="sk sk--icon" />
                <span className="sk sk--lg" />
                <span className="sk sk--md" />
                <span className="sk sk--xl" />
              </div>
            ))}
          </div>
        ) : (
          <div className="app-grid">
            {apps.map((app) => (
              <article
                key={app.id}
                className="app-card"
                style={{
                  ["--brand" as string]: app.brand_color,
                  ["--cat-tint" as string]: app.category_tint || "#efe9dc",
                  ["--cat-color" as string]: app.category_color || "#14261f",
                }}
              >
                <div className="app-card__top">
                  <span className="app-card__mono" aria-hidden="true">
                    {app.monogram}
                  </span>
                  <Link to={`/category/${app.category}`} className="app-card__cat">
                    {app.category_name}
                  </Link>
                </div>
                <div className="app-card__title-row">
                  <h3>{app.name}</h3>
                  <span>{app.en_name}</span>
                </div>
                <p className="app-card__tagline">{app.tagline}</p>
                <p className="app-card__desc">{app.description}</p>
                <div className="app-card__tags">
                  {app.tags.slice(0, 3).map((tag) => (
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
        )}
      </div>
    </section>
    <ExternalLinkDialog target={externalTarget} onClose={() => setExternalTarget(null)} />
    </>
  );
}
