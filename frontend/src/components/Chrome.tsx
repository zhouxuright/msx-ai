import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowUp, ArrowUpRight, Menu, Radio, Settings2, X } from "lucide-react";
import { useSite } from "../lib/SiteContext";
import { BrandSeal } from "./Icons";
import { formatToday } from "../lib/format";

const NAV_ITEMS = [
  { label: "应用分类", to: "/#categories" },
  { label: "编辑精选", to: "/#apps" },
  { label: "AI 新闻", to: "/#news" },
  { label: "联系我们", to: "/#contact" },
];

function useSectionNav(closeMenu?: () => void) {
  const location = useLocation();
  return (event: React.MouseEvent<HTMLAnchorElement>, to: string) => {
    closeMenu?.();
    if (to.startsWith("/#") && location.pathname === "/") {
      event.preventDefault();
      const id = to.slice(2);
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
      window.history.replaceState(null, "", to);
    }
  };
}

export function TopBar() {
  const { overview } = useSite();
  const online = overview?.sources_online;
  const total = overview?.sources_total;
  return (
    <div className="topbar">
      <div className="container topbar__inner">
        <div className="topbar__left">
          <span className="topbar__dot" />
          <span>美善祥 AI · MSX AI 应用聚合平台</span>
        </div>
        <div className="topbar__right">
          <span className="topbar__live">
            <Radio size={12} strokeWidth={2} />
            {online !== undefined && total !== undefined ? `实时数据源 ${online}/${total} 在线` : "正在连接实时数据源"}
          </span>
          <span className="topbar__sep" />
          <span className="topbar__date">{formatToday()}</span>
        </div>
      </div>
    </div>
  );
}

export function Header() {
  const { site } = useSite();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const handleNav = useSectionNav(() => setOpen(false));
  const brand = site?.brand ?? { name: "美善祥 AI", en: "MSX AI", seal: "祥", tagline: "AI 应用聚合与定制平台" };

  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const handleBrand = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (location.pathname === "/") {
      event.preventDefault();
      window.scrollTo({ top: 0, behavior: "smooth" });
      window.history.replaceState(null, "", "/");
    }
  };

  return (
    <>
      <header className={`site-header ${scrolled ? "is-scrolled" : ""}`}>
      <div className="container site-header__inner">
        <Link to="/" className="brand" onClick={handleBrand} aria-label={`${brand.name} 首页`}>
          <BrandSeal seal={brand.seal} />
          <span className="brand__text">
            <span className="brand__name">{brand.name}</span>
            <span className="brand__en">{brand.en} · {brand.tagline}</span>
          </span>
        </Link>

        <nav className="main-nav" aria-label="主导航">
          {NAV_ITEMS.map((item) => (
            <Link key={item.to} to={item.to} className="main-nav__link" onClick={(e) => handleNav(e, item.to)}>
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="site-header__actions">
          <Link to="/admin" className="icon-link" aria-label="内容维护" title="内容维护">
            <Settings2 size={17} strokeWidth={1.8} />
          </Link>
          <Link to="/#contact" className="btn btn--ink btn--sm header-cta" onClick={(e) => handleNav(e, "/#contact")}>
            定制 AI 应用
            <ArrowUpRight size={15} strokeWidth={2} />
          </Link>
          <button
            type="button"
            className="menu-toggle"
            aria-label={open ? "关闭菜单" : "打开菜单"}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>
      </header>

      {open && (
        <div className="mobile-menu" role="dialog" aria-modal="true" aria-label="站点导航">
          <nav className="mobile-menu__nav">
            {NAV_ITEMS.map((item, idx) => (
              <Link key={item.to} to={item.to} className="mobile-menu__link" onClick={(e) => handleNav(e, item.to)}>
                <span className="mono-index">0{idx + 1}</span>
                {item.label}
                <ArrowUpRight size={18} />
              </Link>
            ))}
            <Link to="/admin" className="mobile-menu__link" onClick={() => setOpen(false)}>
              <span className="mono-index">05</span>
              内容维护
              <Settings2 size={18} />
            </Link>
          </nav>
          <Link to="/#contact" className="btn btn--vermilion mobile-menu__cta" onClick={(e) => handleNav(e, "/#contact")}>
            定制 AI 应用
            <ArrowUpRight size={16} />
          </Link>
          <p className="mobile-menu__note">美善祥 AI · 把好用的 AI 带到日常里</p>
        </div>
      )}
    </>
  );
}

export function Footer() {
  const { site } = useSite();
  const footer = site?.footer;
  const brand = site?.brand;
  const sources = footer?.sources ?? [];
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="site-footer__top">
          <div className="site-footer__brand">
            <div className="brand brand--footer">
              <BrandSeal seal={brand?.seal ?? "祥"} />
              <span className="brand__text">
                <span className="brand__name">{brand?.name ?? "美善祥 AI"}</span>
                <span className="brand__en">{brand?.en ?? "MSX AI"} · {brand?.tagline ?? "AI 应用聚合与定制平台"}</span>
              </span>
            </div>
            <p>{footer?.note ?? "聚合真实 AI 应用与实时资讯。"}</p>
          </div>
          <div className="site-footer__cols">
            <div>
              <h4>快速导航</h4>
              <Link to="/#categories">应用分类</Link>
              <Link to="/#apps">编辑精选</Link>
              <Link to="/#news">AI 新闻</Link>
              <Link to="/#contact">联系我们</Link>
            </div>
            <div>
              <h4>定制服务</h4>
              <Link to="/#contact">AI 应用定制</Link>
              <Link to="/#contact">企业效率工具</Link>
              <Link to="/#contact">行业解决方案</Link>
              <Link to="/#contact">广告与内容合作</Link>
            </div>
            <div>
              <h4>数据与维护</h4>
              <Link to="/admin">内容维护台</Link>
              <Link to="/#ad">广告栏素材</Link>
              <a href="https://github.com/" target="_blank" rel="noreferrer noopener">GitHub 开源项目</a>
              <Link to="/#contact">数据源反馈</Link>
            </div>
          </div>
        </div>

        {sources.length > 0 && (
          <div className="site-footer__sources">
            <span className="site-footer__sources-label">实时数据源</span>
            <div className="site-footer__source-list">
              {sources.map((s) => (
                <span key={s}>{s}</span>
              ))}
            </div>
          </div>
        )}

        <div className="site-footer__bottom">
          <span>© {new Date().getFullYear()} 美善祥 AI · MSX AI. 保留所有权利。</span>
          <span className="site-footer__meta">真实数据驱动 · 应用链接均指向官方入口</span>
          <button type="button" className="to-top" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
            回到顶部
            <ArrowUp size={14} />
          </button>
        </div>
      </div>
    </footer>
  );
}
