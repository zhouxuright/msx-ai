import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, Clock, Copy, Globe2, Send, ShieldCheck } from "lucide-react";
import type { ContactConfig, ContactResponse } from "../lib/types";
import { api, ApiError } from "../lib/api";
import { formatClock } from "../lib/format";

interface Props {
  contact: ContactConfig;
  preset: { type: string; nonce: number } | null;
}

interface FormState {
  name: string;
  contact: string;
  project_type: string;
  budget: string;
  message: string;
}

type FieldKey = "name" | "contact" | "project_type" | "message";

const BUDGETS = ["尚未确定", "1 万元以内", "1–5 万元", "5–15 万元", "15 万元以上"];

const EMPTY_FORM: FormState = {
  name: "",
  contact: "",
  project_type: "",
  budget: "",
  message: "",
};

export function ContactSection({ contact, preset }: Props) {
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [result, setResult] = useState<ContactResponse | null>(null);
  const [copied, setCopied] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (preset?.type) {
      setForm((prev) => ({ ...prev, project_type: preset.type }));
      setErrors((prev) => ({ ...prev, project_type: undefined }));
      setResult(null);
      setSubmitError("");
    }
  }, [preset]);

  const typeOptions = Array.from(
    new Set([...contact.project_types, ...(form.project_type ? [form.project_type] : [])]),
  );

  const update = (key: keyof FormState, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (key in errors) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
    if (submitError) setSubmitError("");
  };

  const validate = (): boolean => {
    const next: Partial<Record<FieldKey, string>> = {};
    if (form.name.trim().length < 2) next.name = "请填写至少 2 个字符的称呼";
    if (form.contact.trim().length < 5) next.contact = "请填写有效的邮箱、手机或微信号";
    if (!form.project_type) next.project_type = "请选择需求类型";
    if (form.message.trim().length < 10) next.message = "请至少用 10 个字描述你的需求";
    setErrors(next);
    if (Object.keys(next).length > 0) {
      const first = Object.keys(next)[0];
      const el = formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`);
      el?.focus();
      return false;
    }
    return true;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    if (!validate()) return;
    setSubmitting(true);
    setSubmitError("");
    try {
      const response = await api.submitContact({
        name: form.name.trim(),
        contact: form.contact.trim(),
        project_type: form.project_type,
        budget: form.budget,
        message: form.message.trim(),
      });
      setResult(response);
      setCopied(false);
    } catch (error) {
      setSubmitError(error instanceof ApiError ? error.message : "提交失败，请稍后再试");
    } finally {
      setSubmitting(false);
    }
  };

  const copyTicket = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.ticket_no);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = result.ticket_no;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  };

  const resetForm = () => {
    setResult(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setSubmitError("");
  };

  return (
    <section id="contact" className="contact">
      <div className="contact__texture" aria-hidden="true" />
      <div className="container contact__grid">
        <div className="contact__copy">
          <div className="section-head__kicker section-head__kicker--light">
            <span className="section-head__index">04</span>
            <span className="section-head__line" />
            <span>{contact.eyebrow}</span>
          </div>
          <h2 className="contact__title">{contact.title}</h2>
          <p className="contact__desc">{contact.description}</p>

          <ol className="contact-steps">
            {contact.steps.map((step) => (
              <li key={step.no}>
                <span className="contact-steps__no">{step.no}</span>
                <div>
                  <h4>{step.title}</h4>
                  <p>{step.desc}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="contact__badges">
            <span>
              <Clock size={15} />
              响应时效 · {contact.response_time}
            </span>
            <span>
              <Globe2 size={15} />
              {contact.service_mode}
            </span>
          </div>
        </div>

        <div className="contact-card">
          {result ? (
            <div className="contact-success">
              <span className="contact-success__icon">
                <Check size={26} strokeWidth={2.2} />
              </span>
              <p className="contact-success__eyebrow">需求已受理 · RECEIVED</p>
              <h3>谢谢你，{result.name}。</h3>
              <p className="contact-success__text">
                我们会在 <strong>{result.response_time}</strong> 通过你留下的联系方式与你沟通，请留意消息。
              </p>
              <div className="ticket">
                <div>
                  <span>需求编号</span>
                  <strong>{result.ticket_no}</strong>
                </div>
                <button type="button" onClick={copyTicket} className="ticket__copy">
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? "已复制" : "复制"}
                </button>
              </div>
              <dl className="contact-success__meta">
                <div>
                  <dt>需求类型</dt>
                  <dd>{result.project_type}</dd>
                </div>
                <div>
                  <dt>提交时间</dt>
                  <dd>{formatClock(result.created_at)}</dd>
                </div>
              </dl>
              <div className="contact-success__actions">
                <button type="button" className="btn btn--ink" onClick={resetForm}>
                  再提交一条需求
                  <ArrowUpRight size={16} />
                </button>
                <a href="#categories" className="btn btn--outline">
                  先去看看应用
                </a>
              </div>
            </div>
          ) : (
            <form className="contact-form" ref={formRef} onSubmit={handleSubmit} noValidate>
              <div className="contact-form__head">
                <div>
                  <p className="contact-form__eyebrow">START A PROJECT</p>
                  <h3>告诉我们你的想法</h3>
                </div>
                <span className="contact-form__hint">
                  <ShieldCheck size={14} />
                  信息仅用于需求沟通
                </span>
              </div>

              <div className="form-row">
                <label className={`field ${errors.name ? "has-error" : ""}`}>
                  <span className="field__label">
                    怎么称呼你 <em>*</em>
                  </span>
                  <input
                    name="name"
                    type="text"
                    value={form.name}
                    onChange={(e) => update("name", e.target.value)}
                    placeholder="姓名或昵称"
                    maxLength={40}
                    autoComplete="name"
                    aria-invalid={Boolean(errors.name)}
                  />
                  {errors.name && <span className="field__error">{errors.name}</span>}
                </label>
                <label className={`field ${errors.contact ? "has-error" : ""}`}>
                  <span className="field__label">
                    联系方式 <em>*</em>
                  </span>
                  <input
                    name="contact"
                    type="text"
                    value={form.contact}
                    onChange={(e) => update("contact", e.target.value)}
                    placeholder="邮箱 / 手机 / 微信号"
                    maxLength={100}
                    aria-invalid={Boolean(errors.contact)}
                  />
                  {errors.contact && <span className="field__error">{errors.contact}</span>}
                </label>
              </div>

              <div className="form-row">
                <label className={`field ${errors.project_type ? "has-error" : ""}`}>
                  <span className="field__label">
                    需求类型 <em>*</em>
                  </span>
                  <select
                    name="project_type"
                    value={form.project_type}
                    onChange={(e) => update("project_type", e.target.value)}
                    aria-invalid={Boolean(errors.project_type)}
                  >
                    <option value="">请选择需求类型</option>
                    {typeOptions.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                  {errors.project_type && <span className="field__error">{errors.project_type}</span>}
                </label>
                <label className="field">
                  <span className="field__label">预算范围</span>
                  <select name="budget" value={form.budget} onChange={(e) => update("budget", e.target.value)}>
                    <option value="">请选择（可选）</option>
                    {BUDGETS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className={`field ${errors.message ? "has-error" : ""}`}>
                <span className="field__label">
                  需求描述 <em>*</em>
                </span>
                <textarea
                  name="message"
                  value={form.message}
                  onChange={(e) => update("message", e.target.value)}
                  placeholder="例如：我们想为门店做一个能自动回复咨询、整理客户需求的 AI 助手，希望 6 周内上线……"
                  rows={5}
                  maxLength={1200}
                  aria-invalid={Boolean(errors.message)}
                />
                <span className="field__counter">{form.message.trim().length} / 1200</span>
                {errors.message && <span className="field__error">{errors.message}</span>}
              </label>

              {submitError && (
                <div className="form-alert" role="alert">
                  {submitError}
                </div>
              )}

              <button type="submit" className="btn btn--ink btn--block contact-form__submit" disabled={submitting}>
                {submitting ? (
                  <>
                    <span className="btn-spinner" />
                    正在提交…
                  </>
                ) : (
                  <>
                    提交需求，开始对话
                    <Send size={16} strokeWidth={2} />
                  </>
                )}
              </button>
              <p className="contact-form__foot">
                提交即表示你同意我们仅将以上信息用于本次需求沟通，不会用于其他用途。
              </p>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
