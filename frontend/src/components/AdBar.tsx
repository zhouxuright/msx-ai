import { useEffect, useRef } from "react";
import { ArrowUpRight, Sparkles } from "lucide-react";
import { mediaUrl } from "../lib/api";
import type { AdConfig, AdSlot } from "../lib/types";

interface Props {
  ad: AdConfig;
  onSlotClick: (slot: AdSlot) => void;
}

export function AdBar({ ad, onSlotClick }: Props) {
  const slot = ad.slot;
  const videosRef = useRef<HTMLDivElement>(null);

  // Browsers may skip autoplay for the duplicated off-screen marquee group; explicitly
  // kick off every muted video so cards keep playing as they scroll into view.
  useEffect(() => {
    const nodes = videosRef.current?.querySelectorAll("video");
    nodes?.forEach((video) => {
      video.muted = true;
      const attempt = video.play();
      if (attempt) attempt.catch(() => undefined);
    });
  }, [ad.videos]);

  const handleSlot = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (slot.href.startsWith("#")) {
      event.preventDefault();
      onSlotClick(slot);
    } else if (slot.href.startsWith("/")) {
      event.preventDefault();
      window.location.assign(slot.href);
    }
  };

  return (
    <section className="adbar-wrap container" id="ad" aria-label="品牌广告栏">
      <div className="adbar">
        <div className="adbar__texture" aria-hidden="true" />
        <div className="adbar__copy">
          <div className="adbar__top">
            <span className="adbar__badge">
              <span className="adbar__badge-dot" />
              {ad.badge}
            </span>
            <span className="adbar__note">广告栏内容可替换</span>
          </div>

          <p className="adbar__eyebrow">{ad.eyebrow}</p>
          <h2 className="adbar__title">{ad.title}</h2>
          <p className="adbar__subtitle">{ad.subtitle}</p>
          <p className="adbar__desc">{ad.description}</p>

          {ad.highlights.length > 0 && (
            <ul className="adbar__highlights" aria-label="课程亮点">
              {ad.highlights.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}

          <div className="adbar__slot-row">
            <a className="ad-slot" href={slot.href} onClick={handleSlot} aria-label={`${slot.label}（${slot.hint}）`}>
              <span className="ad-slot__corner ad-slot__corner--tl" aria-hidden="true" />
              <span className="ad-slot__corner ad-slot__corner--tr" aria-hidden="true" />
              <span className="ad-slot__corner ad-slot__corner--bl" aria-hidden="true" />
              <span className="ad-slot__corner ad-slot__corner--br" aria-hidden="true" />
              <span className="ad-slot__text">
                <span className="ad-slot__label">{slot.label}</span>
                <span className="ad-slot__hint">{slot.hint}</span>
              </span>
              <span className="ad-slot__arrow">
                <ArrowUpRight size={20} strokeWidth={2} />
              </span>
            </a>
          </div>

          <p className="adbar__micro">AI 生成动态素材自动循环播放 · 支持 MP4 / WebM 上传替换</p>
        </div>

        <div className="adbar__media">
          <div className="ad-videos" ref={videosRef} aria-label="AI 生成宣传短片滚动播放">
            {[0, 1].map((groupIndex) => (
              <div className="ad-video-group" key={groupIndex} aria-hidden={groupIndex === 1}>
                {ad.videos.map((video, idx) => (
                  <article className="ad-video-card" key={`${groupIndex}-${video.id}`}>
                    <video
                      src={mediaUrl(video.src)}
                      poster={video.poster ? mediaUrl(video.poster) : undefined}
                      muted
                      loop
                      autoPlay
                      playsInline
                      preload="metadata"
                      tabIndex={-1}
                      aria-label={video.alt || video.title}
                    />
                    <div className="ad-video-card__shade" aria-hidden="true" />
                    <div className="ad-video-card__top">
                      <span className="ad-video-card__ai">
                        <Sparkles size={11} />
                        AI GENERATED
                      </span>
                      <span className="ad-video-card__no">0{idx + 1}</span>
                    </div>
                    <div className="ad-video-card__bottom">
                      <span className="ad-video-card__caption">{video.caption}</span>
                      <h3>{video.title}</h3>
                    </div>
                    <span className="ad-video-card__progress" aria-hidden="true" />
                  </article>
                ))}
              </div>
            ))}
          </div>
          <div className="adbar__fade adbar__fade--left" aria-hidden="true" />
          <div className="adbar__fade adbar__fade--right" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}
