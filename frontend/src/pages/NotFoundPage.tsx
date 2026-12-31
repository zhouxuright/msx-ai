import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";

export function NotFoundPage() {
  return (
    <main className="page-state">
      <p className="page-state__eyebrow">404 · PAGE NOT FOUND</p>
      <h1>这一页，还在留白里</h1>
      <p>你访问的页面不存在，或者已经被移动。回到首页，继续探索七个 AI 应用分类。</p>
      <Link to="/" className="btn btn--ink">
        回到首页
        <ArrowUpRight size={16} />
      </Link>
    </main>
  );
}
