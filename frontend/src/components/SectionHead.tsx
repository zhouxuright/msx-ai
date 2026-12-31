import type { ReactNode } from "react";

interface Props {
  index: string;
  label: string;
  title: string;
  description?: string;
  aside?: ReactNode;
  light?: boolean;
}

export function SectionHead({ index, label, title, description, aside, light = false }: Props) {
  return (
    <div className={`section-head ${light ? "section-head--light" : ""}`}>
      <div className="section-head__main">
        <div className="section-head__kicker">
          <span className="section-head__index">{index}</span>
          <span className="section-head__line" />
          <span>{label}</span>
        </div>
        <h2 className="section-head__title">{title}</h2>
        {description && <p className="section-head__desc">{description}</p>}
      </div>
      {aside && <div className="section-head__aside">{aside}</div>}
    </div>
  );
}
