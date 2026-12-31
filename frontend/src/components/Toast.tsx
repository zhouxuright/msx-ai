import { CheckCircle2, CircleAlert, X } from "lucide-react";

interface Props {
  message: string;
  tone?: "success" | "error" | "info";
  onClose: () => void;
}

export function Toast({ message, tone = "success", onClose }: Props) {
  return (
    <div className={`toast toast--${tone}`} role="status" aria-live="polite">
      {tone === "error" ? <CircleAlert size={17} /> : <CheckCircle2 size={17} />}
      <span>{message}</span>
      <button type="button" onClick={onClose} aria-label="关闭提示">
        <X size={14} />
      </button>
    </div>
  );
}
