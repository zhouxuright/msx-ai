import {
  CandlestickChart,
  Flower2,
  Heart,
  House,
  Megaphone,
  PawPrint,
  PenTool,
  Sparkles,
  type LucideIcon,
} from "lucide-react";

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  candlestick: CandlestickChart,
  heart: Heart,
  paw: PawPrint,
  home: House,
  lotus: Flower2,
  pen: PenTool,
  megaphone: Megaphone,
};

export function CategoryIcon({ name, size = 24, strokeWidth = 1.7 }: { name: string; size?: number; strokeWidth?: number }) {
  const Icon = CATEGORY_ICONS[name] ?? Sparkles;
  return <Icon size={size} strokeWidth={strokeWidth} aria-hidden="true" />;
}

export function BrandSeal({ seal, size = "md" }: { seal: string; size?: "sm" | "md" | "lg" }) {
  return (
    <span className={`brand-seal brand-seal--${size}`} aria-hidden="true">
      <span className="brand-seal__inner">{seal}</span>
    </span>
  );
}

export function SparkMark({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 2.5c.6 5.2 3.8 8.4 9 9-5.2.6-8.4 3.8-9 9-.6-5.2-3.8-8.4-9-9 5.2-.6 8.4-3.8 9-9Z" fill="currentColor" />
    </svg>
  );
}

export function ArrowGlyph({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M4 10h12M11 5l5 5-5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
