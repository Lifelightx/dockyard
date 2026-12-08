import { useState, useEffect } from "react";
import { Info, X } from "lucide-react";

interface PromptModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  initialValue?: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm: (value: string) => void;
  onCancel: () => void;
  inputType?: "text" | "number";
}

export default function PromptModal({
  isOpen,
  title,
  message,
  initialValue = "",
  confirmText = "Confirm",
  cancelText = "Cancel",
  onConfirm,
  onCancel,
  inputType = "text"
}: PromptModalProps) {
  const [value, setValue] = useState(initialValue);

  useEffect(() => {
    if (isOpen) {
      setValue(initialValue);
    }
  }, [isOpen, initialValue]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm(value);
  };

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
            <Info size={18} color="var(--accent)" />
            {title}
          </div>
          <button type="button" className="btn-icon" onClick={onCancel} style={{ padding: 4, margin: -4 }}><X size={16} /></button>
        </div>
        
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ padding: "24px 20px" }}>
            <div style={{ color: "var(--text-secondary)", fontSize: 13, lineHeight: 1.5, marginBottom: 12 }}>
              {message}
            </div>
            <input
              type={inputType}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              autoFocus
              style={{
                width: "100%", padding: "8px 12px", borderRadius: "var(--radius)",
                border: "1px solid var(--border)", backgroundColor: "var(--bg-primary)",
                color: "var(--text-primary)", fontSize: 13, outline: "none"
              }}
            />
          </div>
          
          <div style={{
            padding: "16px 20px", borderTop: "1px solid var(--border)",
            display: "flex", justifyContent: "flex-end", gap: 10,
            backgroundColor: "var(--bg-tertiary)"
          }}>
            <button type="button" className="btn btn-secondary" onClick={onCancel}>{cancelText}</button>
            <button type="submit" className="btn btn-primary">{confirmText}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
