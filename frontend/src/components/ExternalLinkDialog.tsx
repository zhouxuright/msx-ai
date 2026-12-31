import { useEffect, useState } from "react";
import { ArrowUpRight, Check, Copy, ExternalLink, X } from "lucide-react";

export interface ExternalTarget {
  url: string;
  name: string;
}

interface Props {
  target: ExternalTarget | null;
  onClose: () => void;
}

export function ExternalLinkDialog({ target, onClose }: Props) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!target) return;
    setCopied(false);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [target, onClose]);

  if (!target) return null;

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(target.url);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = target.url;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  };

  return (
    <div
      className="ext-dialog"
      role="dialog"
      aria-modal="true"
      aria-label="打开外部官网"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="ext-dialog__card">
        <button type="button" className="ext-dialog__close" onClick={onClose} aria-label="关闭">
          <X size={18} />
        </button>
        <span className="ext-dialog__icon">
          <ExternalLink size={22} strokeWidth={1.8} />
        </span>
        <p className="ext-dialog__eyebrow">EXTERNAL LINK · 外部官网</p>
        <h3>即将打开「{target.name}」官网</h3>
        <p className="ext-dialog__desc">
          浏览器拦截了新标签页，或当前预览环境不允许直接弹窗。你可以复制链接到 Edge / Chrome 地址栏打开，或再次尝试在新标签页打开。
        </p>
        <div className="ext-dialog__url">
          <span>{target.url}</span>
        </div>
        <div className="ext-dialog__actions">
          <a className="btn btn--ink btn--sm" href={target.url} target="_blank" rel="noopener noreferrer" onClick={onClose}>
            在新标签页打开
            <ArrowUpRight size={15} strokeWidth={2} />
          </a>
          <button type="button" className="btn btn--outline btn--sm" onClick={() => void copyUrl()}>
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied ? "已复制链接" : "复制链接"}
          </button>
          <button type="button" className="btn btn--outline btn--sm" onClick={onClose}>
            关闭
          </button>
        </div>
      </div>
    </div>
  );
}
