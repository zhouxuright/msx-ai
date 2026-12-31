import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDown,
  ArrowUp,
  Check,
  CircleAlert,
  ExternalLink,
  Eye,
  Film,
  Image as ImageIcon,
  KeyRound,
  LoaderCircle,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { api, ApiError, mediaUrl } from "../lib/api";
import type { AdminConfigResponse, AdConfig, AdVideo, BlankSlot, MediaFile } from "../lib/types";
import { Toast } from "../components/Toast";
import { formatBytes, formatClock } from "../lib/format";

const DEFAULT_KEY = "msx-admin-2026";
const KEY_STORAGE = "msx_admin_key";

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

interface UploadTarget {
  videoId: string;
  kind: "video" | "image";
}

export function AdminPage() {
  const [key, setKey] = useState(() => window.sessionStorage.getItem(KEY_STORAGE) || DEFAULT_KEY);
  const [config, setConfig] = useState<AdminConfigResponse | null>(null);
  const [ad, setAd] = useState<AdConfig | null>(null);
  const [slots, setSlots] = useState<BlankSlot[]>([]);
  const [media, setMedia] = useState<MediaFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<string>("");
  const [accessError, setAccessError] = useState("");
  const [formError, setFormError] = useState("");
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" | "info" } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadTargetRef = useRef<UploadTarget | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((message: string, tone: "success" | "error" | "info" = "success") => {
    setToast({ message, tone });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const loadConfig = useCallback(async (useKey: string, silent = false) => {
    setLoading(true);
    setAccessError("");
    try {
      const data = await api.adminGetConfig(useKey);
      setConfig(data);
      setAd(clone(data.ad));
      setSlots(clone(data.blank_slots));
      setMedia(data.media);
      setFormError("");
      window.sessionStorage.setItem(KEY_STORAGE, useKey);
      if (!silent) showToast("维护配置已加载", "success");
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "加载失败，请稍后重试";
      setAccessError(error instanceof ApiError && error.status === 401 ? "维护密钥不正确，请检查后重试。" : message);
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadConfig(key, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dirty = useMemo(() => {
    if (!config || !ad) return false;
    return JSON.stringify(ad) !== JSON.stringify(config.ad) || JSON.stringify(slots) !== JSON.stringify(config.blank_slots);
  }, [ad, slots, config]);

  const patchAd = (patch: Partial<AdConfig>) => {
    setAd((prev) => (prev ? { ...prev, ...patch } : prev));
    if (formError) setFormError("");
  };

  const patchSlot = (field: keyof AdConfig["slot"], value: string) => {
    setAd((prev) => (prev ? { ...prev, slot: { ...prev.slot, [field]: value } } : prev));
  };

  const updateHighlight = (index: number, value: string) => {
    setAd((prev) => {
      if (!prev) return prev;
      const next = [...prev.highlights];
      next[index] = value;
      return { ...prev, highlights: next };
    });
  };

  const addHighlight = () => {
    setAd((prev) => (prev && prev.highlights.length < 6 ? { ...prev, highlights: [...prev.highlights, ""] } : prev));
  };

  const removeHighlight = (index: number) => {
    setAd((prev) => (prev ? { ...prev, highlights: prev.highlights.filter((_, i) => i !== index) } : prev));
  };

  const updateVideo = (id: string, patch: Partial<AdVideo>) => {
    setAd((prev) => {
      if (!prev) return prev;
      return { ...prev, videos: prev.videos.map((v) => (v.id === id ? { ...v, ...patch } : v)) };
    });
    if (formError) setFormError("");
  };

  const moveVideo = (index: number, dir: -1 | 1) => {
    setAd((prev) => {
      if (!prev) return prev;
      const target = index + dir;
      if (target < 0 || target >= prev.videos.length) return prev;
      const next = [...prev.videos];
      [next[index], next[target]] = [next[target], next[index]];
      return { ...prev, videos: next };
    });
  };

  const removeVideo = (id: string) => {
    setAd((prev) => {
      if (!prev) return prev;
      if (prev.videos.length <= 1) {
        showToast("广告栏至少需要保留 1 条视频素材", "info");
        return prev;
      }
      return { ...prev, videos: prev.videos.filter((v) => v.id !== id) };
    });
  };

  const addVideo = () => {
    setAd((prev) => {
      if (!prev) return prev;
      if (prev.videos.length >= 8) {
        showToast("最多支持 8 条视频素材", "info");
        return prev;
      }
      const id = `video-${Date.now().toString(36)}`;
      const next: AdVideo = {
        id,
        title: "新的宣传短片",
        caption: "AI 生成 · 动态概念片",
        src: "",
        poster: "",
        alt: "",
      };
      showToast("已添加一条空白视频素材，请上传视频文件或填写视频地址", "info");
      return { ...prev, videos: [...prev.videos, next] };
    });
  };

  const pickFile = (videoId: string, kind: "video" | "image") => {
    uploadTargetRef.current = { videoId, kind };
    if (fileInputRef.current) {
      fileInputRef.current.accept = kind === "video" ? ".mp4,.webm,video/mp4,video/webm" : ".jpg,.jpeg,.png,.webp,image/*";
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  };

  const handleFileSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    const target = uploadTargetRef.current;
    if (!file || !target) return;
    const isVideo = target.kind === "video";
    const limit = isVideo ? 80 * 1024 * 1024 : 8 * 1024 * 1024;
    if (file.size > limit) {
      showToast(`文件过大，单个${isVideo ? "视频" : "图片"}不能超过 ${isVideo ? "80MB" : "8MB"}`, "error");
      return;
    }
    setUploading(`${target.videoId}:${target.kind}`);
    try {
      const uploaded = await api.adminUpload(key, file, target.kind);
      if (target.kind === "video") {
        updateVideo(target.videoId, { src: uploaded.url, poster: "" });
        showToast("视频素材已上传，记得点击“保存并发布”", "success");
      } else {
        updateVideo(target.videoId, { poster: uploaded.url });
        showToast("封面图已上传，记得点击“保存并发布”", "success");
      }
      setMedia((prev) => [
        { name: uploaded.name, url: uploaded.url, size: uploaded.size, modified_at: uploaded.modified_at, kind: uploaded.kind },
        ...prev,
      ]);
    } catch (error) {
      showToast(error instanceof ApiError ? error.message : "上传失败，请稍后重试", "error");
    } finally {
      setUploading("");
      uploadTargetRef.current = null;
    }
  };

  const updateSlotField = (index: number, field: keyof BlankSlot, value: string) => {
    setSlots((prev) => prev.map((slot, i) => (i === index ? { ...slot, [field]: value } : slot)));
    if (formError) setFormError("");
  };

  const addSlot = () => {
    if (slots.length >= 8) {
      showToast("分类留白位最多 8 个", "info");
      return;
    }
    const nextNo = String(slots.length + 8).padStart(2, "0");
    setSlots((prev) => [
      ...prev,
      {
        id: `slot-${Date.now().toString(36)}`,
        label: `留白位 ${nextNo}`,
        title: "新的扩展位",
        description: "可配置留白位的标题、说明与入口链接。",
        cta: "联系我们",
        href: "#contact",
        project_type: "AI 应用定制",
      },
    ]);
  };

  const removeSlot = (index: number) => {
    setSlots((prev) => prev.filter((_, i) => i !== index));
  };

  const validateBeforeSave = (): string => {
    if (!ad) return "配置尚未加载";
    if (!ad.title.trim()) return "广告标题不能为空";
    if (!ad.subtitle.trim()) return "广告副标题不能为空";
    if (!ad.slot.label.trim()) return "按钮留白位文案不能为空";
    if (ad.videos.length === 0) return "至少保留 1 条广告视频素材";
    if (ad.videos.some((v) => !v.src.trim())) return "有视频素材尚未上传文件或填写视频地址";
    if (ad.videos.some((v) => !v.title.trim())) return "视频素材标题不能为空";
    if (slots.some((s) => !s.label.trim() || !s.title.trim() || !s.description.trim() || !s.cta.trim())) {
      return "请完整填写每个留白位的标签、标题、说明与按钮文案";
    }
    return "";
  };

  const handleSave = async () => {
    if (!ad || saving) return;
    const error = validateBeforeSave();
    if (error) {
      setFormError(error);
      showToast(error, "error");
      return;
    }
    setSaving(true);
    setFormError("");
    try {
      const data = await api.adminSaveConfig(key, { ad, blank_slots: slots });
      setConfig(data);
      setAd(clone(data.ad));
      setSlots(clone(data.blank_slots));
      setMedia(data.media);
      showToast("已保存并发布，首页广告栏与留白位立即生效", "success");
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "保存失败，请稍后重试";
      setFormError(message);
      showToast(message, "error");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    if (!config) return;
    setAd(clone(config.ad));
    setSlots(clone(config.blank_slots));
    setFormError("");
    showToast("已撤销未保存的修改", "info");
  };

  const uploadBusy = (videoId: string, kind: "video" | "image") => uploading === `${videoId}:${kind}`;

  return (
    <main className="admin-page">
      <div className="container">
        <section className="admin-hero">
          <div>
            <p className="mono-label">CONTENT STUDIO · 内容维护台</p>
            <h1>广告栏与留白位维护</h1>
            <p className="admin-hero__desc">
              首页顶部的「AI实操训练营」广告栏、按钮留白位与分类留白位，都可以在这里替换；修改保存后立即生效，无需重新部署。
            </p>
          </div>
          <div className="admin-hero__links">
            <Link to="/#ad" className="btn btn--outline btn--sm">
              <Eye size={15} />
              预览广告栏
            </Link>
            <Link to="/#categories" className="btn btn--outline btn--sm">
              <Eye size={15} />
              预览留白位
            </Link>
          </div>
        </section>

        <section className="admin-access">
          <div className="admin-access__field">
            <label htmlFor="admin-key">
              <KeyRound size={15} />
              维护密钥
            </label>
            <input
              id="admin-key"
              type="password"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="请输入 MSX_ADMIN_KEY"
              autoComplete="off"
            />
          </div>
          <button type="button" className="btn btn--ink btn--sm" onClick={() => void loadConfig(key)} disabled={loading}>
            {loading ? <LoaderCircle size={15} className="spin" /> : <KeyRound size={15} />}
            {loading ? "正在加载…" : "加载配置"}
          </button>
          <p className="admin-access__hint">
            本地默认密钥 <code>{DEFAULT_KEY}</code>；正式部署请在 <code>backend/.env</code> 中修改 <code>MSX_ADMIN_KEY</code>。
          </p>
        </section>

        {accessError && (
          <div className="admin-error" role="alert">
            <CircleAlert size={18} />
            <span>{accessError}</span>
          </div>
        )}

        {!ad && !loading && !accessError && (
          <div className="admin-empty">
            <p>还没有加载到配置，请确认维护密钥后点击“加载配置”。</p>
          </div>
        )}

        {ad && (
          <div className="admin-sections">
            {/* 1. 广告栏文案 */}
            <section className="admin-card">
              <div className="admin-card__head">
                <div>
                  <span className="admin-card__no">01</span>
                  <h2>广告栏文案</h2>
                  <p>展示在首页最顶部，建议保持标题简短、利益点清晰。</p>
                </div>
                <span className="admin-card__saved">
                  <Check size={13} />
                  上次保存：{formatClock(config?.ad.updated_at)}
                </span>
              </div>
              <div className="admin-form-grid">
                <label className="field">
                  <span className="field__label">广告标识</span>
                  <input value={ad.badge} maxLength={30} onChange={(e) => patchAd({ badge: e.target.value })} />
                </label>
                <label className="field">
                  <span className="field__label">眉题</span>
                  <input value={ad.eyebrow} maxLength={60} onChange={(e) => patchAd({ eyebrow: e.target.value })} />
                </label>
                <label className="field">
                  <span className="field__label">主标题</span>
                  <input value={ad.title} maxLength={40} onChange={(e) => patchAd({ title: e.target.value })} />
                </label>
                <label className="field">
                  <span className="field__label">副标题</span>
                  <input value={ad.subtitle} maxLength={80} onChange={(e) => patchAd({ subtitle: e.target.value })} />
                </label>
                <label className="field field--full">
                  <span className="field__label">广告描述</span>
                  <textarea rows={3} value={ad.description} maxLength={400} onChange={(e) => patchAd({ description: e.target.value })} />
                </label>
                <div className="field field--full">
                  <span className="field__label">课程亮点（最多 6 个）</span>
                  <div className="highlights-editor">
                    {ad.highlights.map((h, idx) => (
                      <div className="highlights-editor__row" key={idx}>
                        <input
                          value={h}
                          maxLength={20}
                          placeholder="例如：实操导向"
                          onChange={(e) => updateHighlight(idx, e.target.value)}
                        />
                        <button type="button" className="icon-btn" onClick={() => removeHighlight(idx)} aria-label="删除亮点">
                          <Trash2 size={15} />
                        </button>
                      </div>
                    ))}
                    {ad.highlights.length < 6 && (
                      <button type="button" className="btn btn--outline btn--sm" onClick={addHighlight}>
                        <Plus size={14} />
                        添加亮点
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="admin-subcard">
                <div className="admin-subcard__title">
                  <h3>按钮留白位</h3>
                  <span>广告栏中预留的按钮位置，文案、链接与关联需求类型均可替换。</span>
                </div>
                <div className="admin-form-grid">
                  <label className="field">
                    <span className="field__label">按钮文案</span>
                    <input value={ad.slot.label} maxLength={24} onChange={(e) => patchSlot("label", e.target.value)} />
                  </label>
                  <label className="field">
                    <span className="field__label">跳转链接</span>
                    <input value={ad.slot.href} maxLength={500} onChange={(e) => patchSlot("href", e.target.value)} placeholder="#contact 或 https://..." />
                  </label>
                  <label className="field">
                    <span className="field__label">留白位提示小字</span>
                    <input value={ad.slot.hint} maxLength={60} onChange={(e) => patchSlot("hint", e.target.value)} />
                  </label>
                  <label className="field">
                    <span className="field__label">点击后预选的需求类型</span>
                    <input value={ad.slot.project_type} maxLength={40} onChange={(e) => patchSlot("project_type", e.target.value)} />
                  </label>
                </div>
              </div>
            </section>

            {/* 2. 视频素材 */}
            <section className="admin-card">
              <div className="admin-card__head">
                <div>
                  <span className="admin-card__no">02</span>
                  <h2>AI 宣传短片素材</h2>
                  <p>支持 MP4 / WebM 视频，单个不超过 80MB；封面图支持 JPG / PNG / WebP，不超过 8MB。建议使用 16:9 横屏、6 秒左右的循环短片。</p>
                </div>
                <button type="button" className="btn btn--outline btn--sm" onClick={addVideo}>
                  <Plus size={15} />
                  添加视频素材
                </button>
              </div>

              <div className="admin-videos">
                {ad.videos.map((video, idx) => (
                  <article className="admin-video" key={video.id}>
                    <div className="admin-video__preview">
                      {video.src ? (
                        <video src={mediaUrl(video.src)} poster={video.poster ? mediaUrl(video.poster) : undefined} muted loop autoPlay playsInline preload="metadata" />
                      ) : (
                        <div className="admin-video__placeholder">
                          <Film size={26} />
                          <span>尚未上传视频</span>
                        </div>
                      )}
                      <span className="admin-video__badge">0{idx + 1}</span>
                    </div>
                    <div className="admin-video__body">
                      <div className="admin-form-grid admin-form-grid--tight">
                        <label className="field">
                          <span className="field__label">画面标题</span>
                          <input value={video.title} maxLength={30} onChange={(e) => updateVideo(video.id, { title: e.target.value })} />
                        </label>
                        <label className="field">
                          <span className="field__label">角标说明</span>
                          <input value={video.caption} maxLength={50} onChange={(e) => updateVideo(video.id, { caption: e.target.value })} />
                        </label>
                        <label className="field field--full">
                          <span className="field__label">视频地址（上传后自动填入，也可粘贴外部 MP4 / WebM 链接）</span>
                          <input
                            value={video.src}
                            onChange={(e) => updateVideo(video.id, { src: e.target.value })}
                            placeholder="/media/ads/xxx.mp4 或 https://.../video.mp4"
                          />
                        </label>
                        <label className="field field--full">
                          <span className="field__label">封面图地址（可选）</span>
                          <input
                            value={video.poster || ""}
                            onChange={(e) => updateVideo(video.id, { poster: e.target.value })}
                            placeholder="/media/ads/xxx.jpg（可选）"
                          />
                        </label>
                        <label className="field field--full">
                          <span className="field__label">无障碍描述（可选）</span>
                          <input value={video.alt || ""} maxLength={80} onChange={(e) => updateVideo(video.id, { alt: e.target.value })} />
                        </label>
                      </div>
                      <div className="admin-video__actions">
                        <button
                          type="button"
                          className="btn btn--ink btn--sm"
                          onClick={() => pickFile(video.id, "video")}
                          disabled={uploadBusy(video.id, "video")}
                        >
                          {uploadBusy(video.id, "video") ? <LoaderCircle size={14} className="spin" /> : <Upload size={14} />}
                          {uploadBusy(video.id, "video") ? "上传中…" : "上传 / 替换视频"}
                        </button>
                        <button
                          type="button"
                          className="btn btn--outline btn--sm"
                          onClick={() => pickFile(video.id, "image")}
                          disabled={uploadBusy(video.id, "image")}
                        >
                          {uploadBusy(video.id, "image") ? <LoaderCircle size={14} className="spin" /> : <ImageIcon size={14} />}
                          {uploadBusy(video.id, "image") ? "上传中…" : "上传封面"}
                        </button>
                        <div className="admin-video__tools">
                          <button type="button" className="icon-btn" onClick={() => moveVideo(idx, -1)} disabled={idx === 0} aria-label="上移">
                            <ArrowUp size={15} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => moveVideo(idx, 1)}
                            disabled={idx === ad.videos.length - 1}
                            aria-label="下移"
                          >
                            <ArrowDown size={15} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn icon-btn--danger"
                            onClick={() => removeVideo(video.id)}
                            disabled={ad.videos.length <= 1}
                            aria-label="移除视频"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>

              {media.length > 0 && (
                <div className="admin-media">
                  <div className="admin-media__head">
                    <h3>素材库</h3>
                    <span>{media.length} 个文件 · 保存在 backend/media/ads/</span>
                  </div>
                  <div className="admin-media__list">
                    {media.slice(0, 12).map((file) => (
                      <div className="admin-media__item" key={file.url}>
                        <span className="admin-media__icon">{file.kind === "video" ? <Film size={14} /> : <ImageIcon size={14} />}</span>
                        <span className="admin-media__name" title={file.name}>
                          {file.name}
                        </span>
                        <span className="admin-media__size">{formatBytes(file.size)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* 3. 分类留白位 */}
            <section className="admin-card">
              <div className="admin-card__head">
                <div>
                  <span className="admin-card__no">03</span>
                  <h2>分类留白位</h2>
                  <p>首页分类聚合区中的预留扩展位。第 1 个显示为标准卡片，其余显示为宽卡片；点击后跳转到所填链接，并预选对应需求类型。</p>
                </div>
                <button type="button" className="btn btn--outline btn--sm" onClick={addSlot} disabled={slots.length >= 8}>
                  <Plus size={15} />
                  添加留白位
                </button>
              </div>

              {slots.length === 0 ? (
                <div className="admin-empty">
                  <p>当前没有分类留白位。点击右上角“添加留白位”即可创建。</p>
                </div>
              ) : (
                <div className="admin-slots">
                  {slots.map((slot, idx) => (
                    <article className="admin-slot" key={slot.id}>
                      <div className="admin-slot__head">
                        <span className="admin-slot__no">{String(idx + 1).padStart(2, "0")}</span>
                        <span className="admin-slot__kind">{idx === 0 ? "标准卡片位" : "宽卡片位"}</span>
                        <button type="button" className="icon-btn icon-btn--danger" onClick={() => removeSlot(idx)} aria-label="删除留白位">
                          <Trash2 size={15} />
                        </button>
                      </div>
                      <div className="admin-form-grid admin-form-grid--tight">
                        <label className="field">
                          <span className="field__label">标签</span>
                          <input value={slot.label} maxLength={20} onChange={(e) => updateSlotField(idx, "label", e.target.value)} />
                        </label>
                        <label className="field">
                          <span className="field__label">标题</span>
                          <input value={slot.title} maxLength={30} onChange={(e) => updateSlotField(idx, "title", e.target.value)} />
                        </label>
                        <label className="field field--full">
                          <span className="field__label">说明</span>
                          <input value={slot.description} maxLength={80} onChange={(e) => updateSlotField(idx, "description", e.target.value)} />
                        </label>
                        <label className="field">
                          <span className="field__label">按钮文案</span>
                          <input value={slot.cta} maxLength={16} onChange={(e) => updateSlotField(idx, "cta", e.target.value)} />
                        </label>
                        <label className="field">
                          <span className="field__label">跳转链接</span>
                          <input value={slot.href} maxLength={500} onChange={(e) => updateSlotField(idx, "href", e.target.value)} />
                        </label>
                        <label className="field field--full">
                          <span className="field__label">预选需求类型（点击留白位后自动带入联系表单）</span>
                          <input value={slot.project_type} maxLength={40} onChange={(e) => updateSlotField(idx, "project_type", e.target.value)} />
                        </label>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {formError && (
              <div className="admin-error" role="alert">
                <CircleAlert size={18} />
                <span>{formError}</span>
              </div>
            )}

            <div className={`admin-savebar ${dirty ? "is-dirty" : ""}`}>
              <div className="admin-savebar__status">
                <span className={`admin-savebar__dot ${dirty ? "is-dirty" : ""}`} />
                {dirty ? "有尚未保存的修改" : "所有更改已保存并生效"}
              </div>
              <div className="admin-savebar__actions">
                <button type="button" className="btn btn--ghost-light btn--sm" onClick={handleReset} disabled={!dirty || saving}>
                  <RotateCcw size={14} />
                  撤销修改
                </button>
                <button type="button" className="btn btn--vermilion btn--sm" onClick={() => void handleSave()} disabled={!dirty || saving}>
                  {saving ? <LoaderCircle size={15} className="spin" /> : <Save size={15} />}
                  {saving ? "正在保存…" : "保存并发布"}
                </button>
              </div>
            </div>

            <div className="admin-footnote">
              <ExternalLink size={14} />
              <span>
                也可以直接编辑 <code>backend/content/ad_config.json</code> 与 <code>site_config.json</code>，并将视频素材放入{" "}
                <code>backend/media/ads/</code>。所有内容均为配置驱动，替换后无需修改前端代码。
              </span>
            </div>
          </div>
        )}
      </div>

      <input ref={fileInputRef} type="file" className="sr-only" onChange={handleFileSelected} tabIndex={-1} aria-hidden="true" />
      {toast && <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />}
    </main>
  );
}
