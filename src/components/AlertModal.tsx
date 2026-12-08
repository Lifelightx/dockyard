import { Info, X, AlertTriangle } from "lucide-react";

interface AlertModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText?: string;
  onConfirm: () => void;
  danger?: boolean;
}

export default function AlertModal({
  isOpen,
  title,
  message,
  confirmText = "OK",
  onConfirm,
  danger = false
}: AlertModalProps) {
  if (!isOpen) return null;

  return (
    <div style={{
      position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: "rgba(0, 0, 0, 0.6)",
      display: "flex", alignItems: "center", justifyContent: "center",
      zIndex: 9999,
      backdropFilter: "blur(2px)",
      animation: "fade-in 0.15s ease-out"
    }}>
      <div style={{
        backgroundColor: "var(--bg-secondary)",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius)",
        width: "400px",
        boxShadow: "0 10px 25px rgba(0,0,0,0.5)",
        display: "flex", flexDirection: "column",
        overflow: "hidden"
      }}>
        <div style={{
          padding: "16px 20px", borderBottom: "1px solid var(--border)",
          display: "flex", alignItems: "center", justifyContent: "space-between",
          backgroundColor: "var(--bg-tertiary)"
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, fontWeight: 600 }}>
            {danger ? <AlertTriangle size={18} color="var(--error)" /> : <Info size={18} color="var(--accent)" />}
            {title}
          </div>
          <button className="btn-icon" onClick={onConfirm} style={{ padding: 4, margin: -4 }}><X size={16} /></button>
        </div>
        
        <div style={{ padding: "24px 20px", color: "var(--text-secondary)", fontSize: 13, lineHeight: 1.5, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
          {message}
        </div>
        
        <div style={{
          padding: "16px 20px", borderTop: "1px solid var(--border)",
          display: "flex", justifyContent: "flex-end", gap: 10,
          backgroundColor: "var(--bg-tertiary)"
        }}>
          <button className={`btn ${danger ? "btn-secondary danger" : "btn-primary"}`} onClick={onConfirm}>{confirmText}</button>
        </div>
      </div>
    </div>
  );
}
