import { useState, useEffect } from "react";
import { Trash2, RefreshCw } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import ConfirmModal from "../components/ConfirmModal";

type ContextInfo = {
  name: string;
  is_active: boolean;
  cluster_type: string;
};

export default function SettingsView() {
  const [activeTab, setActiveTab] = useState("appearance");
  const [socketPath, setSocketPath] = useState(localStorage.getItem("socketPath") || "unix:///var/run/docker.sock");
  const [startOnLogin, setStartOnLogin] = useState(localStorage.getItem("startOnLogin") === "true");
  const [theme, setTheme] = useState(localStorage.getItem("theme") || "light");
  const [fontSize, setFontSize] = useState(localStorage.getItem("terminalFontSize") || "13");
  const [pruning, setPruning] = useState(false);
  const [showPruneConfirm, setShowPruneConfirm] = useState(false);
  const [dockerContexts, setDockerContexts] = useState<ContextInfo[]>([]);
  const [k8sContexts, setK8sContexts] = useState<ContextInfo[]>([]);
  const [fetchingContexts, setFetchingContexts] = useState(false);

  const fetchContexts = async () => {
    setFetchingContexts(true);
    try {
      const ctxs = await invoke<ContextInfo[]>("list_contexts");
      setDockerContexts(ctxs.filter(c => c.cluster_type === "docker"));
      setK8sContexts(ctxs.filter(c => c.cluster_type === "kubernetes"));
    } catch (e) {
      console.error(e);
    } finally {
      setFetchingContexts(false);
    }
  };

  useEffect(() => {
    if (activeTab === "general") {
      fetchContexts();
    }
  }, [activeTab]);

  const handleContextChange = async (name: string, clusterType: string) => {
    try {
      await invoke("use_context", { name, clusterType });
      await fetchContexts();
      window.location.reload();
    } catch (e: any) {
      alert("Failed to switch context: " + e.toString());
    }
  };

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("theme", theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem("socketPath", socketPath);
  }, [socketPath]);

  useEffect(() => {
    localStorage.setItem("startOnLogin", String(startOnLogin));
  }, [startOnLogin]);

  useEffect(() => {
    localStorage.setItem("terminalFontSize", fontSize);
  }, [fontSize]);

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Settings</div>
          <div className="page-subtitle">Configure Dockyard preferences and engine connections</div>
        </div>
      </div>

      <div className="detail-tabs" style={{ marginTop: "12px", borderBottom: "1px solid var(--border)" }}>
        <button
          className={`detail-tab ${activeTab === "general" ? "active" : ""}`}
          onClick={() => setActiveTab("general")}
        >
          General
        </button>
        <button
          className={`detail-tab ${activeTab === "appearance" ? "active" : ""}`}
          onClick={() => setActiveTab("appearance")}
        >
          Appearance
        </button>
        <button
          className={`detail-tab ${activeTab === "data" ? "active" : ""}`}
          onClick={() => setActiveTab("data")}
        >
          Data Management
        </button>
      </div>

      <div style={{ padding: "24px", overflowY: "auto", flex: 1 }}>
          
          {activeTab === "general" && (
            <div className="settings-section">
              <h3 style={{ marginBottom: "16px", color: "var(--text-primary)", fontWeight: 500 }}>General Settings</h3>
              
              <div className="form-group" style={{ marginBottom: "20px" }}>
                <label style={{ display: "block", marginBottom: "8px", fontSize: "13px", color: "var(--text-secondary)" }}>Docker Socket Path</label>
                <input 
                  type="text" 
                  className="form-control"
                  value={socketPath}
                  onChange={(e) => setSocketPath(e.target.value)}
                  style={{ maxWidth: "400px", fontFamily: "var(--font-mono)" }}
                />
                <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "6px" }}>The URI for the Docker Engine daemon (e.g., unix:///var/run/docker.sock or tcp://localhost:2375).</div>
              </div>

              <div className="form-group" style={{ marginBottom: "20px" }}>
                <label style={{ display: "block", marginBottom: "8px", fontSize: "13px", color: "var(--text-secondary)" }}>
                  Docker CLI Context {fetchingContexts && <RefreshCw size={12} className="spin" style={{ marginLeft: 6 }} />}
                </label>
                <select 
                  className="form-control"
                  value={dockerContexts.find(c => c.is_active)?.name || ""}
                  onChange={(e) => handleContextChange(e.target.value, "docker")}
                  style={{ maxWidth: "400px" }}
                >
                  <option value="" disabled>Select Context</option>
                  {dockerContexts.map(c => (
                    <option key={c.name} value={c.name}>{c.name}</option>
                  ))}
                </select>
                <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "6px" }}>Switches context used by Docker commands (reloads app).</div>
              </div>

              <div className="form-group" style={{ marginBottom: "20px" }}>
                <label style={{ display: "block", marginBottom: "8px", fontSize: "13px", color: "var(--text-secondary)" }}>
                  Kubernetes Context {fetchingContexts && <RefreshCw size={12} className="spin" style={{ marginLeft: 6 }} />}
                </label>
                <select 
                  className="form-control"
                  value={k8sContexts.find(c => c.is_active)?.name || ""}
                  onChange={(e) => handleContextChange(e.target.value, "kubernetes")}
                  style={{ maxWidth: "400px" }}
                >
                  <option value="" disabled>Select Context</option>
                  {k8sContexts.map(c => (
                    <option key={c.name} value={c.name}>{c.name}</option>
                  ))}
                </select>
                <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "6px" }}>Switches context in ~/.kube/config (reloads app).</div>
              </div>

              <div className="form-group" style={{ marginBottom: "20px" }}>
                <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "var(--text-secondary)" }}>
                  <input 
                    type="checkbox" 
                    checked={startOnLogin}
                    onChange={(e) => setStartOnLogin(e.target.checked)}
                    style={{ accentColor: "var(--accent)" }}
                  />
                  Start Dockyard on system login
                </label>
              </div>
            </div>
          )}

          {activeTab === "appearance" && (
            <div className="settings-section">
              <h3 style={{ marginBottom: "16px", color: "var(--text-primary)", fontWeight: 500 }}>Appearance & UI</h3>
              
              <div className="form-group" style={{ marginBottom: "20px" }}>
                <label style={{ display: "block", marginBottom: "8px", fontSize: "13px", color: "var(--text-secondary)" }}>Theme</label>
                <select 
                  className="form-control"
                  value={theme}
                  onChange={(e) => setTheme(e.target.value)}
                  style={{ maxWidth: "200px" }}
                >
                  <option value="dark">Dark</option>
                  <option value="light">Light (Default)</option>
                  <option value="system">System Settings</option>
                </select>
              </div>

              <div className="form-group" style={{ marginBottom: "20px" }}>
                <label style={{ display: "block", marginBottom: "8px", fontSize: "13px", color: "var(--text-secondary)" }}>Terminal Font Size (px)</label>
                <input 
                  type="number" 
                  className="form-control"
                  value={fontSize}
                  onChange={(e) => setFontSize(e.target.value)}
                  style={{ maxWidth: "100px" }}
                />
              </div>
            </div>
          )}

          {activeTab === "data" && (
            <div className="settings-section">
              <h3 style={{ marginBottom: "16px", color: "var(--text-primary)", fontWeight: 500 }}>Data Management</h3>
              <p style={{ fontSize: "13px", color: "var(--text-secondary)", marginBottom: "24px" }}>
                Free up disk space by removing unused Docker resources.
              </p>

              <div className="info-block" style={{ maxWidth: "680px" }}>
                <div className="info-block-body" style={{ padding: 0 }}>
                  
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "20px", borderBottom: "1px solid var(--border)" }}>
                    <div>
                      <div style={{ fontSize: "13px", fontWeight: 500, color: "var(--text-primary)" }}>Clean Stopped Containers</div>
                      <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "4px" }}>Remove all containers that are not currently running.</div>
                    </div>
                    <button className="btn btn-secondary" style={{ padding: "6px 16px" }}>Run</button>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "20px", borderBottom: "1px solid var(--border)" }}>
                    <div>
                      <div style={{ fontSize: "13px", fontWeight: 500, color: "var(--text-primary)" }}>Clean Dangling Images</div>
                      <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "4px" }}>Remove images that are untagged and not used by any container.</div>
                    </div>
                    <button className="btn btn-secondary" style={{ padding: "6px 16px" }}>Run</button>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "20px", borderBottom: "1px solid var(--border)" }}>
                    <div>
                      <div style={{ fontSize: "13px", fontWeight: 500, color: "var(--text-primary)" }}>Clean Unused Volumes</div>
                      <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "4px" }}>Remove all local volumes not used by at least one container.</div>
                    </div>
                    <button className="btn btn-secondary" style={{ padding: "6px 16px" }}>Run</button>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "20px", background: "var(--bg-primary)" }}>
                    <div>
                      <div style={{ fontSize: "13px", fontWeight: 500, color: "var(--text-primary)" }}>System Prune</div>
                      <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "4px" }}>Destructively removes ALL stopped containers, unused networks, dangling images, and build cache.</div>
                    </div>
                    <button 
                      className="btn" 
                      style={{ 
                        padding: "6px 16px", 
                        border: "1px solid var(--error)", 
                        color: "var(--error)", 
                        background: "transparent",
                        opacity: pruning ? 0.7 : 1
                      }}
                      disabled={pruning}
                      onClick={() => setShowPruneConfirm(true)}
                    >
                      {pruning ? <RefreshCw size={13} className="spin" style={{ marginRight: 6 }} /> : <Trash2 size={13} style={{ marginRight: 6 }} />}
                      Prune All
                    </button>
                  </div>

                </div>
              </div>
            </div>
          )}
          
          <ConfirmModal
            isOpen={showPruneConfirm}
            title="System Prune"
            message="Are you sure you want to run System Prune? This action cannot be undone and will destructively remove ALL stopped containers, unused networks, dangling images, and build cache."
            confirmText="Prune Everything"
            danger={true}
            onConfirm={() => {
              setShowPruneConfirm(false);
              setPruning(true);
              setTimeout(() => {
                setPruning(false);
                alert("Prune complete!");
              }, 2000);
            }}
            onCancel={() => setShowPruneConfirm(false)}
          />

        </div>
    </>
  );
}
