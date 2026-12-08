import { useState, useEffect, useRef, useCallback } from "react";
import { invoke, Channel } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { listen } from "@tauri-apps/api/event";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import {
  LayoutDashboard,
  Box,
  Image,
  Network,
  Database,
  Layers,
  Compass,
  Settings,
  Search,
  RefreshCw,
  Play,
  Square,
  Trash2,
  ArrowLeft,
  RotateCw,
  Copy,
  Check,
  Terminal as TerminalIcon,
  Info,
  Activity,
  FileText,
  X,
  Minus,
  Square as MaximizeSquare,
} from "lucide-react";
import "@xterm/xterm/css/xterm.css";
import "./App.css";

import { Container, ImageInfo, NetworkInfo, VolumeInfo, ComposeProjectInfo, SystemInfoPayload, DockerUsagePayload } from "./types";
import ImagesView from "./views/ImagesView";
import NetworksView from "./views/NetworksView";
import VolumesView from "./views/VolumesView";
import ComposeView from "./views/ComposeView";
import SettingsView from "./views/SettingsView";
import KubernetesView from "./views/KubernetesView";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

type NavSection =
  | "overview"
  | "containers"
  | "images"
  | "networks"
  | "volumes"
  | "compose"
  | "kubernetes"
  | "settings";

type DetailTab = "overview" | "logs" | "exec" | "inspect";

function getStatusClass(state: string): string {
  if (state.includes("running")) return "running";
  if (state.includes("paused")) return "paused";
  if (state.includes("restarting")) return "restarting";
  if (state.includes("exited") || state.includes("stopped")) return "stopped";
  return "stopped";
}

function App() {
  // ── Global Initial Theme ─────────────────────────────────────
  useEffect(() => {
    const theme = localStorage.getItem("theme") || "light";
    document.documentElement.setAttribute("data-theme", theme);
  }, []);

  // ── Global State ───────────────────────────────────────────
  const [navSection, setNavSection] = useState<NavSection>("containers");
  const [containers, setContainers] = useState<Container[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [onlyRunning, setOnlyRunning] = useState(false);
  const [containerPage, setContainerPage] = useState(1);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
  const [engineUp, setEngineUp] = useState(true);
  const [pendingActions, setPendingActions] = useState<Record<string, boolean>>({});

  // ── Global Background State ──────────────────────────────────
  const [images, setImages] = useState<ImageInfo[]>([]);
  const [networks, setNetworks] = useState<NetworkInfo[]>([]);
  const [volumes, setVolumes] = useState<VolumeInfo[]>([]);
  const [composeProjects, setComposeProjects] = useState<ComposeProjectInfo[]>([]);
  const [loadingImages, setLoadingImages] = useState(true);
  const [loadingNetworks, setLoadingNetworks] = useState(true);
  const [loadingVolumes, setLoadingVolumes] = useState(true);
  const [loadingCompose, setLoadingCompose] = useState(true);
  const [systemInfo, setSystemInfo] = useState<SystemInfoPayload | null>(null);
  const [dockerUsage, setDockerUsage] = useState<DockerUsagePayload | null>(null);
  const [usageHistory, setUsageHistory] = useState<{ time: string; cpu: number; mem: number }[]>([]);

  // ── Container Detail State ──────────────────────────────────
  const [detailContainer, setDetailContainer] = useState<Container | null>(null);
  const [detailTab, setDetailTab] = useState<DetailTab>("logs");
  const [containerDetails, setContainerDetails] = useState<any>(null);
  const [isCopied, setIsCopied] = useState(false);

  // ── Terminal Refs ───────────────────────────────────────────
  const logsTermRef    = useRef<HTMLDivElement>(null);
  const logsXtermRef   = useRef<Terminal | null>(null);
  const logsFitRef     = useRef<FitAddon | null>(null);
  const execTermRef    = useRef<HTMLDivElement>(null);
  const execXtermRef   = useRef<Terminal | null>(null);
  const execFitRef     = useRef<FitAddon | null>(null);
  const cmdInputRef    = useRef<HTMLInputElement>(null);

  // ── Fetch Containers ────────────────────────────────────────
  const fetchContainers = useCallback(async () => {
    try {
      const data = await invoke<Container[]>("list_containers");
      setContainers(data);
      setDetailContainer((prev) => {
        if (!prev) return prev;
        const updated = data.find((c) => c.id === prev.id);
        return updated || null;
      });
      setEngineUp(true);
      setError("");
    } catch (e: any) {
      setError(e.toString());
      setEngineUp(false);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchBackgroundData = useCallback(async () => {
    invoke<ImageInfo[]>("list_images").then(setImages).finally(() => setLoadingImages(false)).catch(console.error);
    invoke<NetworkInfo[]>("list_networks").then(setNetworks).finally(() => setLoadingNetworks(false)).catch(console.error);
    invoke<VolumeInfo[]>("list_volumes").then(setVolumes).finally(() => setLoadingVolumes(false)).catch(console.error);
    invoke<ComposeProjectInfo[]>("list_compose_projects").then(setComposeProjects).finally(() => setLoadingCompose(false)).catch(console.error);
    invoke<SystemInfoPayload>("get_system_info").then(setSystemInfo).catch(console.error);
    invoke<DockerUsagePayload>("get_docker_usage").then(setDockerUsage).catch(console.error);
  }, []);

  useEffect(() => {
    fetchContainers();
    fetchBackgroundData();
    
    let unlisten: (() => void) | undefined;
    listen<string>("docker-event", () => {
      fetchContainers();
      fetchBackgroundData();
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      unlisten?.();
    };
  }, [fetchContainers, fetchBackgroundData]);

  // ── Realtime System Usage Polling ────────────────────────
  useEffect(() => {
    let interval: number;
    if (navSection === "overview") {
      interval = window.setInterval(async () => {
        try {
          const usage = await invoke<DockerUsagePayload>("get_docker_usage");
          setDockerUsage(usage);
          setUsageHistory((prev) => {
            const now = new Date();
            const timeStr = now.toLocaleTimeString([], { hour12: false, hour: '2-digit', minute:'2-digit', second:'2-digit' });
            
            let cpuCores = usage.cpu_percent / 100;
            const newEntry = { time: timeStr, cpu: Number(cpuCores.toFixed(2)), mem: Number((usage.mem_usage_bytes / 1024 / 1024 / 1024).toFixed(2)) };
            const next = [...prev, newEntry];
            return next.length > 30 ? next.slice(next.length - 30) : next;
          });
        } catch (e) {
          console.error("Failed to poll usage:", e);
        }
      }, 2000);
    }
    return () => clearInterval(interval);
  }, [navSection]);

  // ── Keyboard Shortcuts ──────────────────────────────────────
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
        setCmdQuery("");
      }
      if (e.key === "Escape") setCmdOpen(false);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  useEffect(() => {
    if (cmdOpen) setTimeout(() => cmdInputRef.current?.focus(), 30);
  }, [cmdOpen]);

  // ── Clear detail on container change ───────────────────────
  useEffect(() => {
    setContainerDetails(null);
  }, [detailContainer]);

  // ── Fetch inspect/stats when Info tab ──────────────────────
  useEffect(() => {
    if (detailContainer && detailTab === "inspect" && !containerDetails) {
      invoke("get_container_details", { id: detailContainer.id })
        .then((res) => setContainerDetails(res))
        .catch(console.error);
    }
  }, [detailContainer, detailTab, containerDetails]);

  // ── Logs Terminal ───────────────────────────────────────────
  useEffect(() => {
    if (!detailContainer || detailTab !== "logs" || !logsTermRef.current) return;

    logsXtermRef.current?.dispose();
    logsXtermRef.current = null;

    const computed = getComputedStyle(document.documentElement);
    const bg = computed.getPropertyValue('--bg-terminal').trim() || "#0D0F11";
    const fg = computed.getPropertyValue('--text-primary').trim() || "#C9D1D9";
    const cursor = computed.getPropertyValue('--accent').trim() || "#4C9AFF";
    
    const t = new Terminal({
      theme: {
        background: bg,
        foreground: fg,
        cursor: cursor,
        selectionBackground: "rgba(76,154,255,0.2)",
      },
      fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
      fontSize: 13,
      lineHeight: 1.5,
      cursorBlink: false,
      disableStdin: true,
      convertEol: true,
      scrollback: 5000,
    });
    const fit = new FitAddon();
    t.loadAddon(fit);
    t.open(logsTermRef.current);
    fit.fit();
    logsXtermRef.current = t;
    logsFitRef.current = fit;

    const ro = new ResizeObserver(() => fit.fit());
    ro.observe(logsTermRef.current);

    t.writeln(`\x1b[90m─── Logs for ${detailContainer.name} (${detailContainer.id}) ───\x1b[0m`);

    const onLog = new Channel<string>();
    onLog.onmessage = (msg) => t.write(msg.replace(/\n/g, "\r\n"));

    invoke("stream_logs", { id: detailContainer.id, onLog }).catch((e) => {
      t.writeln(`\x1b[31mError: ${e}\x1b[0m`);
    });

    return () => {
      ro.disconnect();
      t.dispose();
      logsXtermRef.current = null;
    };
  }, [detailContainer, detailTab]);

  // ── Exec Terminal ───────────────────────────────────────────
  useEffect(() => {
    if (!detailContainer || detailTab !== "exec" || !execTermRef.current) return;

    execXtermRef.current?.dispose();
    execXtermRef.current = null;

    const computed = getComputedStyle(document.documentElement);
    const bg = computed.getPropertyValue('--bg-terminal').trim() || "#0D0F11";
    const fg = computed.getPropertyValue('--text-primary').trim() || "#C9D1D9";
    const cursor = computed.getPropertyValue('--accent').trim() || "#4C9AFF";

    const t = new Terminal({
      theme: {
        background: bg,
        foreground: fg,
        cursor: cursor,
        selectionBackground: "rgba(76,154,255,0.2)",
      },
      fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
      fontSize: 13,
      lineHeight: 1.5,
      cursorBlink: true,
      convertEol: true,
      scrollback: 2000,
    });
    const fit = new FitAddon();
    t.loadAddon(fit);
    t.open(execTermRef.current);
    fit.fit();
    t.focus();
    execXtermRef.current = t;
    execFitRef.current = fit;

    const ro = new ResizeObserver(() => fit.fit());
    ro.observe(execTermRef.current);

    if (!detailContainer.state.includes("running")) {
      t.writeln("\x1b[31mContainer is not running. Start it first.\x1b[0m");
      return;
    }

    
    const keyListener = t.onData((data) => {
      invoke("exec_input", { data }).catch(console.error);
    });

    const onOutput = new Channel<string>();
    onOutput.onmessage = (msg) => t.write(msg.replace(/\n/g, "\r\n"));

    invoke("exec_start", { id: detailContainer.id, onOutput }).catch((e) => {
      t.writeln(`\x1b[31mExec failed: ${e}\x1b[0m`);
    });

    return () => {
      keyListener.dispose();
      ro.disconnect();
      t.dispose();
      execXtermRef.current = null;
    };
  }, [detailContainer, detailTab]);

  // ── Actions ─────────────────────────────────────────────────
  const handleAction = async (
    action: "start" | "stop" | "restart" | "delete",
    id: string
  ) => {
    setPendingActions((prev) => ({ ...prev, [id]: true }));
    try {
      if (action === "start") await invoke("start_container", { id });
      else if (action === "stop") await invoke("stop_container", { id });
      else if (action === "restart") await invoke("restart_container", { id });
      else if (action === "delete") {
        await invoke("delete_container", { id });
        // Optimistically remove it to prevent race conditions with Docker API
        setContainers((prev) => prev.filter((c) => c.id !== id));
        if (detailContainer?.id === id) setDetailContainer(null);
      }
      
      await fetchContainers();
      // Follow up fetch to ensure Docker's delayed state changes are caught
      setTimeout(fetchContainers, 500);
      setTimeout(fetchContainers, 2000);
    } catch (e: any) {
      setError(e.toString());
    } finally {
      setPendingActions((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
  };

  const handleCopyLogs = () => {
    const t = logsXtermRef.current;
    if (!t) return;
    const sel = t.getSelection();
    let text = sel;
    if (!text) {
      const buf = t.buffer.active;
      let raw = "";
      for (let i = 0; i < buf.length; i++) {
        raw += (buf.getLine(i)?.translateToString(true) ?? "") + "\n";
      }
      text = raw.trim();
    }
    navigator.clipboard.writeText(text).then(() => {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    });
  };

  const handleCopyExec = () => {
    const t = execXtermRef.current;
    if (!t) return;
    const sel = t.getSelection();
    let text = sel;
    if (!text) {
      const buf = t.buffer.active;
      let raw = "";
      for (let i = 0; i < buf.length; i++) {
        raw += (buf.getLine(i)?.translateToString(true) ?? "") + "\n";
      }
      text = raw.trim();
    }
    navigator.clipboard.writeText(text).then(() => {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    });
  };

  // ── Filtered ────────────────────────────────────────────────
  const filtered = containers.filter((c) => {
    const q = search.toLowerCase();
    const matchSearch =
      c.name.toLowerCase().includes(q) ||
      c.image.toLowerCase().includes(q) ||
      c.id.includes(q);
    const matchRunning = !onlyRunning || c.state.includes("running");
    return matchSearch && matchRunning;
  });

  const runningCount = containers.filter((c) => c.state.includes("running")).length;
  const stoppedCount = containers.filter((c) => !c.state.includes("running")).length;

  // ── Command Palette results ─────────────────────────────────
  const cmdContainers = containers.filter(
    (c) =>
      !cmdQuery ||
      c.name.toLowerCase().includes(cmdQuery.toLowerCase()) ||
      c.image.toLowerCase().includes(cmdQuery.toLowerCase())
  );

  // ────────────────────────────────────────────────────────────
  // RENDER
  // ────────────────────────────────────────────────────────────
  return (
    <div className="app-shell">
      {/* ── Command Palette ─────────────────────────────────── */}
      {cmdOpen && (
        <div className="cmd-overlay" onClick={() => setCmdOpen(false)}>
          <div className="cmd-palette" onClick={(e) => e.stopPropagation()}>
            <div className="cmd-input-wrap">
              <Search size={15} color="var(--text-muted)" />
              <input
                ref={cmdInputRef}
                className="cmd-input"
                placeholder="Search containers, images, commands..."
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
              />
              <button className="btn-icon" onClick={() => setCmdOpen(false)} style={{ border: 'none', background: 'none', width: 'auto', height: 'auto' }}>
                <X size={14} color="var(--text-muted)" />
              </button>
            </div>
            <div className="cmd-results">
              {cmdContainers.length > 0 && (
                <>
                  <div className="cmd-section-label">Containers</div>
                  {cmdContainers.slice(0, 5).map((c) => (
                    <div
                      key={c.id}
                      className="cmd-item"
                      onClick={() => {
                        setDetailContainer(c);
                        setDetailTab("logs");
                        setNavSection("containers");
                        setCmdOpen(false);
                      }}
                    >
                      <Box size={14} className="cmd-item-icon" />
                      <span className="cmd-item-label">{c.name}</span>
                      <span className="cmd-item-meta">{c.image}</span>
                      <span
                        className={`status-dot ${getStatusClass(c.state)}`}
                        style={{ marginLeft: 4 }}
                      />
                    </div>
                  ))}
                </>
              )}
              {!cmdContainers.length && (
                <div className="cmd-empty">No results for "{cmdQuery}"</div>
              )}
            </div>
          </div>
        </div>
      )}

      <header 
        className="topbar" 
        data-tauri-drag-region
        onPointerDown={(e) => {
          if (e.target !== e.currentTarget && !(e.target as HTMLElement).hasAttribute('data-tauri-drag-region')) return;
          if (e.buttons === 1) {
            getCurrentWindow().startDragging().catch(console.error);
          }
        }}
        onDoubleClick={async (e) => {
          if (e.target !== e.currentTarget && !(e.target as HTMLElement).hasAttribute('data-tauri-drag-region')) return;
          try { await getCurrentWindow().toggleMaximize(); } 
          catch(err) { console.error(err); }
        }}
      >
        <div className="topbar-brand" data-tauri-drag-region>
          <img src="/dockyard.png" alt="Dockyard Logo" className="topbar-logo" data-tauri-drag-region />
          <span className="dockyard-brand" data-tauri-drag-region>
            <span className="light" data-tauri-drag-region>dock</span><span className="bold" data-tauri-drag-region>yard</span> <span className="slash" data-tauri-drag-region>/</span> <span className="engine" data-tauri-drag-region>CONTAINER ENGINE</span>
          </span>
        </div>

        <div className="topbar-spacer" data-tauri-drag-region />
        
        <div className="window-controls" data-tauri-drag-region="false" onDoubleClick={(e) => e.stopPropagation()}>
          <button className="win-btn" data-tauri-drag-region="false" onClick={async () => {
            try { await getCurrentWindow().minimize(); } 
            catch(e) { alert("Min Error: " + e); }
          }} title="Minimize">
            <Minus size={14} />
          </button>
          <button className="win-btn" data-tauri-drag-region="false" onClick={async () => {
            try { await getCurrentWindow().toggleMaximize(); } 
            catch(e) { alert("Max Error: " + e); }
          }} title="Maximize">
            <MaximizeSquare size={12} />
          </button>
          <button className="win-btn close" data-tauri-drag-region="false" onClick={async () => {
            try { await getCurrentWindow().close(); } 
            catch(e) { alert("Close Error: " + e); }
          }} title="Close">
            <X size={14} />
          </button>
        </div>

      </header>

      {/* ── Sidebar ─────────────────────────────────────────── */}
      <aside className="sidebar">
        <div className="sidebar-section">
          <div className="sidebar-section-label">General</div>
          {[
            { id: "overview" as NavSection, Icon: LayoutDashboard, label: "Overview" },
          ].map(({ id, Icon, label }) => (
            <button
              key={id}
              className={`nav-item ${navSection === id ? "active" : ""}`}
              onClick={() => { setNavSection(id); setDetailContainer(null); }}
            >
              <Icon size={15} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="sidebar-divider" />

        <div className="sidebar-section">
          <div className="sidebar-section-label">Resources</div>
          {[
            { id: "containers" as NavSection, Icon: Box,      label: "Containers", badge: String(containers.length) },
            { id: "images"     as NavSection, Icon: Image,    label: "Images" },
            { id: "networks"   as NavSection, Icon: Network,  label: "Networks" },
            { id: "volumes"    as NavSection, Icon: Database,  label: "Volumes" },
          ].map(({ id, Icon, label, badge }) => (
            <button
              key={id}
              className={`nav-item ${navSection === id ? "active" : ""}`}
              onClick={() => { setNavSection(id); setDetailContainer(null); }}
            >
              <Icon size={15} />
              <span>{label}</span>
              {badge && <span className="nav-badge">{badge}</span>}
            </button>
          ))}
        </div>

        <div className="sidebar-divider" />

        <div className="sidebar-section">
          <div className="sidebar-section-label">Projects</div>
          {[
            { id: "compose"    as NavSection, Icon: Layers,   label: "Compose" },
            { id: "kubernetes" as NavSection, Icon: Compass,  label: "Kubernetes" },
          ].map(({ id, Icon, label }) => (
            <button
              key={id}
              className={`nav-item ${navSection === id ? "active" : ""}`}
              onClick={() => { setNavSection(id); setDetailContainer(null); }}
            >
              <Icon size={15} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="sidebar-divider" />

        <div className="sidebar-section">
          <button
            className={`nav-item ${navSection === "settings" ? "active" : ""}`}
            onClick={() => { setNavSection("settings"); setDetailContainer(null); }}
          >
            <Settings size={15} />
            <span>Settings</span>
          </button>
        </div>

      </aside>

      {/* ── Main Content ─────────────────────────────────────── */}
      <main className="main">
        {/* ── Error Banner ──────────────────────────────────── */}
        {error && !detailContainer && (
          <div className="alert-banner">
            <X size={14} color="var(--error)" style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        {/* ── Container Detail ──────────────────────────────── */}
        {detailContainer ? (
          <div className="detail-view">
            {/* Header */}
            <div className="detail-header">
              <button
                className="detail-header-back"
                onClick={() => setDetailContainer(null)}
                title="Back to list"
              >
                <ArrowLeft size={14} />
              </button>
              <div className="detail-header-info">
                <div className="detail-header-name">{detailContainer.name}</div>
                <div className="detail-header-meta">
                  <span className={`status-dot ${getStatusClass(detailContainer.state)}`}
                    style={{ display: "inline-block", marginRight: 5, verticalAlign: "middle" }}
                  />
                  {detailContainer.status} · {detailContainer.image} · <span style={{ fontFamily: "var(--font-mono)" }}>{detailContainer.id}</span>
                </div>
              </div>
              <div className="detail-header-actions">
                {pendingActions[detailContainer.id] ? (
                  <div style={{ display: "flex", gap: "8px", alignItems: "center", marginRight: "12px" }}>
                    <RefreshCw size={14} className="spin" color="var(--text-muted)" />
                    <span style={{ fontSize: 13, color: "var(--text-muted)" }}>Processing...</span>
                  </div>
                ) : (
                  <>
                    <button
                      className={`btn btn-secondary`}
                      style={{ height: 26, fontSize: 12 }}
                      title={detailContainer.state.includes("running") ? "Stop" : "Start"}
                      onClick={() =>
                        handleAction(
                          detailContainer.state.includes("running") ? "stop" : "start",
                          detailContainer.id
                        )
                      }
                    >
                      {detailContainer.state.includes("running")
                        ? <><Square size={12} /> Stop</>
                        : <><Play size={12} /> Start</>}
                    </button>
                    <button
                      className="btn-icon"
                      title="Restart"
                      onClick={() => handleAction("restart", detailContainer.id)}
                    >
                      <RotateCw size={13} />
                    </button>
                    <button
                      className="btn-icon danger"
                      title="Remove"
                      onClick={() => {
                        handleAction("delete", detailContainer.id);
                        setDetailContainer(null);
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Tabs */}
            <div className="detail-tabs">
              {(["overview", "logs", "exec", "inspect"] as DetailTab[]).map((tab) => (
                <button
                  key={tab}
                  className={`detail-tab ${detailTab === tab ? "active" : ""}`}
                  onClick={() => setDetailTab(tab)}
                >
                  {tab.charAt(0).toUpperCase() + tab.slice(1)}
                </button>
              ))}
            </div>

            {/* Body */}
            <div className="detail-body">
              {/* Overview Tab */}
              {detailTab === "overview" && (
                <div className="info-panel">
                  <div className="info-grid">
                    <div className="info-block">
                      <div className="info-block-header">Container</div>
                      <div className="info-block-body">
                        <div className="info-row">
                          <span className="info-key">Name</span>
                          <span className="info-val">{detailContainer.name}</span>
                        </div>
                        <div className="info-row">
                          <span className="info-key">ID</span>
                          <span className="info-val mono">{detailContainer.id}</span>
                        </div>
                        <div className="info-row">
                          <span className="info-key">Image</span>
                          <span className="info-val mono">{detailContainer.image}</span>
                        </div>
                        <div className="info-row">
                          <span className="info-key">Status</span>
                          <span className="info-val">
                            <span className={`status-indicator`}>
                              <span className={`status-dot ${getStatusClass(detailContainer.state)}`} />
                              {detailContainer.status}
                            </span>
                          </span>
                        </div>
                        <div className="info-row">
                          <span className="info-key">State</span>
                          <span className={`status-pill pill-${getStatusClass(detailContainer.state)}`}>
                            {detailContainer.state}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="info-block">
                      <div className="info-block-header">Quick Actions</div>
                      <div className="info-block-body" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        <button className="btn btn-secondary" style={{ justifyContent: "flex-start", gap: 8 }}
                          onClick={() => setDetailTab("logs")}>
                          <FileText size={13} /> View Logs
                        </button>
                        <button className="btn btn-secondary" style={{ justifyContent: "flex-start", gap: 8 }}
                          onClick={() => setDetailTab("exec")}>
                          <TerminalIcon size={13} /> Open Terminal
                        </button>
                        <button className="btn btn-secondary" style={{ justifyContent: "flex-start", gap: 8 }}
                          onClick={() => setDetailTab("inspect")}>
                          <Info size={13} /> Inspect
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Logs Tab */}
              {detailTab === "logs" && (
                <div className="terminal-panel">
                  <div className="terminal-toolbar">
                    <FileText size={13} color="var(--text-muted)" />
                    <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                      {detailContainer.name} — stdout / stderr
                    </span>
                    <div className="terminal-toolbar-spacer" />
                    <button
                      className={`btn-copy ${isCopied ? "copied" : ""}`}
                      onClick={handleCopyLogs}
                      title="Copy selected or all logs"
                    >
                      {isCopied ? <><Check size={11} /> Copied</> : <><Copy size={11} /> Copy</>}
                    </button>
                  </div>
                  <div className="terminal-body" ref={logsTermRef} />
                </div>
              )}

              {/* Exec Tab */}
              {detailTab === "exec" && (
                <div className="terminal-panel">
                  <div className="terminal-toolbar">
                    <TerminalIcon size={13} color="var(--text-muted)" />
                    <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                      {detailContainer.name} — /bin/sh
                    </span>
                    <div className="terminal-toolbar-spacer" />
                    {!detailContainer.state.includes("running") ? (
                      <span style={{ fontSize: 12, color: "var(--error)" }}>Container not running</span>
                    ) : (
                      <button
                        className={`btn-copy ${isCopied ? "copied" : ""}`}
                        onClick={handleCopyExec}
                        title="Copy selected or all terminal output"
                      >
                        {isCopied ? <><Check size={11} /> Copied</> : <><Copy size={11} /> Copy</>}
                      </button>
                    )}
                  </div>
                  <div className="terminal-body" ref={execTermRef} />
                </div>
              )}

              {/* Inspect Tab */}
              {detailTab === "inspect" && (
                <div className="info-panel">
                  <div className="info-grid">
                    {/* Basic always shown */}
                    <div className="info-block">
                      <div className="info-block-header">Identity</div>
                      <div className="info-block-body">
                        <div className="info-row">
                          <span className="info-key">Name</span>
                          <span className="info-val">{detailContainer.name}</span>
                        </div>
                        <div className="info-row">
                          <span className="info-key">ID</span>
                          <span className="info-val mono">{detailContainer.id}</span>
                        </div>
                        <div className="info-row">
                          <span className="info-key">Image</span>
                          <span className="info-val mono">{detailContainer.image}</span>
                        </div>
                        <div className="info-row">
                          <span className="info-key">Status</span>
                          <span className="info-val">{detailContainer.status}</span>
                        </div>
                      </div>
                    </div>

                    {!containerDetails ? (
                      <div className="info-block">
                        <div className="info-block-header">Network & Resources</div>
                        <div className="info-block-body">
                          <div className="info-loading">
                            <RefreshCw size={14} className="spin" />
                            Fetching inspect data...
                          </div>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="info-block">
                          <div className="info-block-header">Network</div>
                          <div className="info-block-body">
                            <div className="info-row">
                              <span className="info-key">IP Address</span>
                              <span className="info-val mono">
                                {containerDetails.inspect?.NetworkSettings?.IPAddress || "—"}
                              </span>
                            </div>
                            <div className="info-row" style={{ alignItems: "flex-start" }}>
                              <span className="info-key">Ports</span>
                              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                                {Object.entries(
                                  containerDetails.inspect?.NetworkSettings?.Ports || {}
                                ).length === 0 ? (
                                  <span className="info-val text-muted">None</span>
                                ) : (
                                  Object.entries(
                                    containerDetails.inspect?.NetworkSettings?.Ports || {}
                                  ).map(([key, val]: any) => (
                                    <span key={key} className="info-val mono" style={{ fontSize: 12 }}>
                                      {key}
                                      {val
                                        ? ` → ${val.map((v: any) => `${v.HostIp}:${v.HostPort}`).join(", ")}`
                                        : ""}
                                    </span>
                                  ))
                                )}
                              </div>
                            </div>
                            <div className="info-row" style={{ alignItems: "flex-start" }}>
                              <span className="info-key">Networks</span>
                              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                                {Object.keys(
                                  containerDetails.inspect?.NetworkSettings?.Networks || {}
                                ).map((net) => (
                                  <span key={net} className="info-val mono" style={{ fontSize: 12 }}>
                                    {net}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="info-block">
                          <div className="info-block-header">Resource Usage</div>
                          <div className="info-block-body">
                            {containerDetails.stats?.memory_stats?.usage ? (
                              <>
                                <div className="info-row">
                                  <span className="info-key">Memory</span>
                                  <span className="info-val mono">
                                    {(containerDetails.stats.memory_stats.usage / 1024 / 1024).toFixed(1)} MB
                                    {" / "}
                                    {(containerDetails.stats.memory_stats.limit / 1024 / 1024 / 1024).toFixed(1)} GB
                                  </span>
                                </div>
                                <div className="info-row">
                                  <span className="info-key">CPU</span>
                                  <span className="info-val mono">
                                    {containerDetails.stats.cpu_stats?.online_cpus ?? "—"} vCPUs
                                  </span>
                                </div>
                              </>
                            ) : (
                              <div className="info-row">
                                <span className="info-val text-muted">
                                  {detailContainer.state.includes("running")
                                    ? "Stats unavailable"
                                    : "Container is not running"}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Mounts */}
                        {containerDetails.inspect?.Mounts?.length > 0 && (
                          <div className="info-block" style={{ gridColumn: "1 / -1" }}>
                            <div className="info-block-header">Mounts</div>
                            <div className="info-block-body">
                              {containerDetails.inspect.Mounts.map((m: any, i: number) => (
                                <div key={i} className="info-row">
                                  <span className="info-key">{m.Type}</span>
                                  <span className="info-val mono" style={{ fontSize: 12 }}>
                                    {m.Source || m.Name} → {m.Destination}
                                    <span style={{ color: "var(--text-muted)" }}> ({m.Mode || "rw"})</span>
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Env */}
                        {containerDetails.inspect?.Config?.Env?.length > 0 && (
                          <div className="info-block" style={{ gridColumn: "1 / -1" }}>
                            <div className="info-block-header">Environment Variables</div>
                            <div className="info-block-body" style={{ maxHeight: 180, overflowY: "auto" }}>
                              {containerDetails.inspect.Config.Env.map((env: string, i: number) => (
                                <div key={i} className="info-row" style={{ fontFamily: "var(--font-mono)", fontSize: 12 }}>
                                  {env}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* ── Section Views ──────────────────────────────── */
          <>
            {navSection === "overview" && (
              <>
                <div className="page-header">
                  <div>
                    <div className="page-title">Overview</div>
                    <div className="page-subtitle">Docker engine status and resource summary</div>
                  </div>
                </div>
                <div className="overview-page">
                  <div className="overview-section-title" style={{ marginBottom: 12 }}>
                    Docker Engine
                  </div>
                  <div className="overview-engine-block">
                    <div className="overview-engine-logo">
                      <Activity size={18} />
                    </div>
                    <div>
                      <div className="overview-engine-name">
                        <span className={`status-dot ${engineUp ? "running" : "stopped"}`}
                          style={{ display: "inline-block", marginRight: 7, verticalAlign: "middle" }}
                        />
                        {engineUp ? "Docker Engine Running" : "Docker Engine Offline"}
                      </div>
                      <div className="overview-engine-meta">
                        {systemInfo ? `${systemInfo.os_type} · Docker v${systemInfo.server_version}` : "Linux · unix:///var/run/docker.sock"}
                      </div>
                    </div>
                  </div>

                  <div className="overview-stats-grid" style={{ marginBottom: "20px" }}>
                    <div className="overview-stat-block" style={{ gridColumn: "span 3", display: "flex", gap: "20px" }}>
                      <div style={{ flex: 1 }}>
                        <div className="overview-stat-label">CPU Cores Used (Containers)</div>
                        <div style={{ fontSize: "24px", fontWeight: "600", marginTop: "4px" }}>
                          {dockerUsage ? `${(dockerUsage.cpu_percent / 100).toFixed(2)}` : "—"}
                          <span style={{ fontSize: "12px", color: "var(--text-muted)", marginLeft: "8px", fontWeight: 400 }}>
                            / {systemInfo ? systemInfo.ncpu : "—"} Cores
                          </span>
                        </div>
                        <div style={{ height: 120, marginTop: 16 }}>
                          <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={usageHistory}>
                              <defs>
                                <linearGradient id="colorCpu" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="5%" stopColor="#4C9AFF" stopOpacity={0.3}/>
                                  <stop offset="95%" stopColor="#4C9AFF" stopOpacity={0}/>
                                </linearGradient>
                              </defs>
                              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                              <XAxis dataKey="time" hide />
                              <YAxis hide domain={[0, systemInfo ? systemInfo.ncpu : 'auto']} />
                              <Tooltip 
                                contentStyle={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)', borderRadius: 8, fontSize: 12, color: 'var(--text-primary)' }}
                                itemStyle={{ color: '#4C9AFF' }}
                              />
                              <Area type="monotone" dataKey="cpu" name="CPU Cores" stroke="#4C9AFF" strokeWidth={2} fillOpacity={1} fill="url(#colorCpu)" isAnimationActive={false} />
                            </AreaChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                      <div style={{ flex: 1 }}>
                        <div className="overview-stat-label">Total Memory Used (Containers)</div>
                        <div style={{ fontSize: "24px", fontWeight: "600", marginTop: "4px" }}>
                          {dockerUsage ? `${(dockerUsage.mem_usage_bytes / 1024 / 1024 / 1024).toFixed(2)} GB` : "—"}
                          <span style={{ fontSize: "12px", color: "var(--text-muted)", marginLeft: "8px", fontWeight: 400 }}>
                            / {systemInfo ? `${(systemInfo.mem_total / 1024 / 1024 / 1024).toFixed(2)} GB` : "—"}
                          </span>
                        </div>
                        <div style={{ height: 120, marginTop: 16 }}>
                          <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={usageHistory}>
                              <defs>
                                <linearGradient id="colorMem" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                                  <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                                </linearGradient>
                              </defs>
                              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                              <XAxis dataKey="time" hide />
                              <YAxis hide domain={[0, systemInfo ? systemInfo.mem_total / 1024 / 1024 / 1024 : 'auto']} />
                              <Tooltip 
                                contentStyle={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)', borderRadius: 8, fontSize: 12, color: 'var(--text-primary)' }}
                                itemStyle={{ color: '#10b981' }}
                              />
                              <Area type="monotone" dataKey="mem" name="Memory (GB)" stroke="#10b981" strokeWidth={2} fillOpacity={1} fill="url(#colorMem)" isAnimationActive={false} />
                            </AreaChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="overview-section-title" style={{ marginBottom: 12 }}>
                    Resources
                  </div>
                  <div className="overview-stats-grid">
                    <div className="overview-stat-block">
                      <div className="overview-stat-label">Containers</div>
                      <div className="overview-stat-rows">
                        <div className="overview-stat-row">
                          <span className="overview-stat-row-label">
                            <span className="status-dot running" style={{ display: "inline-block", marginRight: 5, verticalAlign: "middle" }} />
                            Running
                          </span>
                          <span className="overview-stat-row-val accent">{runningCount}</span>
                        </div>
                        <div className="overview-stat-row">
                          <span className="overview-stat-row-label">
                            <span className="status-dot stopped" style={{ display: "inline-block", marginRight: 5, verticalAlign: "middle" }} />
                            Stopped
                          </span>
                          <span className="overview-stat-row-val">{stoppedCount}</span>
                        </div>
                        <div className="overview-stat-row">
                          <span className="overview-stat-row-label" style={{ color: "var(--text-muted)" }}>Total</span>
                          <span className="overview-stat-row-val">{containers.length}</span>
                        </div>
                      </div>
                    </div>
                    <div className="overview-stat-block">
                      <div className="overview-stat-label">Images</div>
                      <div className="overview-stat-rows">
                        <div className="overview-stat-row">
                          <span className="overview-stat-row-label" style={{ color: "var(--text-muted)" }}>Total</span>
                          <span className="overview-stat-row-val">{images.length}</span>
                        </div>
                      </div>
                    </div>
                    <div className="overview-stat-block">
                      <div className="overview-stat-label">Volumes</div>
                      <div className="overview-stat-rows">
                        <div className="overview-stat-row">
                          <span className="overview-stat-row-label" style={{ color: "var(--text-muted)" }}>Total</span>
                          <span className="overview-stat-row-val">{volumes.length}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}

            {navSection === "containers" && (
              <>
                <div className="page-header">
                  <div>
                    <div className="page-title">Containers</div>
                    <div className="page-subtitle">
                      {containers.length} total · {runningCount} running
                    </div>
                  </div>
                </div>
                <div className="toolbar">
                  <div className="toolbar-search">
                    <Search size={13} className="toolbar-search-icon" />
                    <input
                      placeholder="Filter by name, image, ID..."
                      value={search}
                      onChange={(e) => {
                        setSearch(e.target.value);
                        setContainerPage(1);
                      }}
                    />
                  </div>
                  <label className="toolbar-filter-label">
                    <input
                      type="checkbox"
                      checked={onlyRunning}
                      onChange={(e) => {
                        setOnlyRunning(e.target.checked);
                        setContainerPage(1);
                      }}
                    />
                      Running only
                  </label>
                  <div className="toolbar-spacer" />
                </div>

                <div className="table-wrapper">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th style={{ paddingLeft: 20, width: "25%" }}>Name</th>
                        <th style={{ width: "30%" }}>Image</th>
                        <th style={{ width: "20%" }}>Status</th>
                        <th style={{ width: "10%" }}>State</th>
                        <th className="col-actions" style={{ width: "15%" }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loading ? (
                        <tr>
                          <td colSpan={6} style={{ textAlign: "center", padding: "32px", color: "var(--text-muted)" }}>
                            <RefreshCw size={14} className="spin" style={{ marginRight: 8 }} />
                            Loading containers...
                          </td>
                        </tr>
                      ) : filtered.length === 0 ? (
                        <tr>
                          <td colSpan={6}>
                            <div className="empty-state">
                              <Box size={24} color="var(--text-disabled)" />
                              <div className="empty-state-title">No containers</div>
                              <div className="empty-state-desc">
                                {search ? `No containers match "${search}"` : "No containers found"}
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        filtered.slice((containerPage - 1) * 8, containerPage * 8).map((c) => {
                          const statusClass = getStatusClass(c.state);
                          return (
                            <tr
                              key={c.id}
                            >
                              <td
                                style={{ cursor: "pointer", paddingLeft: 20 }}
                                onClick={() => {
                                  setDetailContainer(c);
                                  setDetailTab("logs");
                                }}
                              >
                                <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                                  <span className={`status-dot ${statusClass}`} />
                                  <span style={{ fontWeight: 500, color: "var(--accent)", textDecoration: "underline" }}>
                                    {c.name}
                                  </span>
                                </div>
                                <div style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--text-muted)", marginTop: 1 }}>
                                  {c.id}
                                </div>
                              </td>
                              <td 
                                className="td-mono"
                                style={{
                                  maxWidth: "200px",
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  whiteSpace: "nowrap"
                                }}
                                title={c.image}
                              >
                                {c.image}
                              </td>
                              <td>
                                <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                                  {c.status}
                                </span>
                              </td>
                              <td>
                                <span className={`status-pill pill-${statusClass}`}>
                                  {c.state}
                                </span>
                              </td>
                              <td className="col-actions">
                                <div className="row-actions">
                                  {pendingActions[c.id] ? (
                                    <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                                      <RefreshCw size={12} className="spin" color="var(--text-muted)" />
                                      <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Processing...</span>
                                    </div>
                                  ) : (
                                    <>
                                      <button
                                        className={`btn-icon ${c.state.includes("running") ? "danger" : "success"}`}
                                        title={c.state.includes("running") ? "Stop" : "Start"}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleAction(c.state.includes("running") ? "stop" : "start", c.id);
                                        }}
                                      >
                                        {c.state.includes("running") ? <Square size={12} /> : <Play size={12} />}
                                      </button>
                                      <button
                                        className="btn-icon"
                                        title="Restart"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleAction("restart", c.id);
                                        }}
                                      >
                                        <RotateCw size={12} />
                                      </button>
                                      <button
                                        className="btn-icon danger"
                                        title="Remove"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleAction("delete", c.id);
                                        }}
                                      >
                                        <Trash2 size={12} />
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                  
                  {filtered.length > 8 && (
                    <div className="pagination" style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", padding: "12px 20px", borderTop: "1px solid var(--border)", gap: 12 }}>
                      <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                        Showing {(containerPage - 1) * 8 + 1} to {Math.min(containerPage * 8, filtered.length)} of {filtered.length}
                      </span>
                      <div style={{ display: "flex", gap: 4 }}>
                        <button 
                          className="btn btn-secondary" 
                          style={{ padding: "4px 8px" }}
                          disabled={containerPage === 1}
                          onClick={() => setContainerPage(p => p - 1)}
                        >
                          Prev
                        </button>
                        <button 
                          className="btn btn-secondary" 
                          style={{ padding: "4px 8px" }}
                          disabled={containerPage * 8 >= filtered.length}
                          onClick={() => setContainerPage(p => p + 1)}
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            {navSection === "images" && <ImagesView images={images} loading={loadingImages} />}
            {navSection === "networks" && <NetworksView networks={networks} loading={loadingNetworks} onRefresh={fetchBackgroundData} />}
            {navSection === "volumes" && <VolumesView volumes={volumes} loading={loadingVolumes} onRefresh={fetchBackgroundData} />}
            {navSection === "compose" && <ComposeView projects={composeProjects} loading={loadingCompose} containers={containers} />}

            {navSection === "settings" && <SettingsView />}

            {navSection === "kubernetes" && <KubernetesView />}
          </>
        )}
      </main>

      {/* ── Status Bar ──────────────────────────────────────── */}
      <footer className="statusbar">
        <div className="statusbar-left">
          <span>Dockyard v0.1.0</span>
          <span style={{ opacity: 0.5 }}>·</span>
          <span>{engineUp ? "Connected" : "Disconnected"}</span>
        </div>
        <div className="statusbar-right">
          <span style={{ fontFamily: "var(--font-mono)", fontSize: 11 }}>
            {runningCount} running · {containers.length} total
          </span>
        </div>
      </footer>
    </div>
  );
}

export default App;
