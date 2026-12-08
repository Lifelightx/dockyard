import { useState } from "react";
import { Search, RefreshCw, Layers, Play, Square, RotateCw, Trash2, ArrowLeft, Box } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { ComposeProjectInfo, Container } from "../types";
import ConfirmModal from "../components/ConfirmModal";

interface ComposeViewProps {
  projects: ComposeProjectInfo[];
  containers: Container[];
  loading: boolean;
}

export default function ComposeView({ projects, containers, loading }: ComposeViewProps) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [detailProject, setDetailProject] = useState<ComposeProjectInfo | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [projectToDestroy, setProjectToDestroy] = useState<ComposeProjectInfo | null>(null);

  const getStatusClass = (state: string) => {
    state = state.toLowerCase();
    if (state.includes("running") || state.includes("up")) return "running";
    if (state.includes("exited") || state.includes("stopped")) return "exited";
    return "warning";
  };

  const handleAction = async (proj: ComposeProjectInfo, action: string, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
    }
    
    setActionLoading(`${proj.name}-${action}`);
    
    try {
      await invoke("manage_compose_project", { 
        name: proj.name, 
        action: action, 
        workingDir: proj.working_dir, 
        configFiles: proj.config_files 
      });
    } catch (err) {
      console.error(`Failed to ${action} project ${proj.name}:`, err);
      alert(`Failed to ${action} project ${proj.name}: ${err}`);
    } finally {
      setActionLoading(null);
    }
  };

  if (detailProject) {
    const projectContainers = containers.filter(c => c.project_name === detailProject.name);

    return (
      <div className="detail-view">
        <div className="detail-header">
          <button
            className="btn-icon"
            onClick={() => setDetailProject(null)}
            title="Back to list"
          >
            <ArrowLeft size={16} />
          </button>
          <div style={{ flex: 1 }}>
            <div className="detail-header-name">{detailProject.name}</div>
            <div className="detail-header-meta">
              <span style={{ fontFamily: "var(--font-mono)" }}>
                {detailProject.working_dir || detailProject.config_files}
              </span>
            </div>
          </div>
          <div className="detail-header-actions">
            <button className="btn btn-secondary" title="Start Project" disabled={actionLoading === `${detailProject.name}-start`} onClick={() => handleAction(detailProject, "start")}>
              {actionLoading === `${detailProject.name}-start` ? <RefreshCw size={12} className="spin" /> : <Play size={12} fill="currentColor" />} Start
            </button>
            <button className="btn btn-secondary" title="Stop Project" disabled={actionLoading === `${detailProject.name}-stop`} onClick={() => handleAction(detailProject, "stop")}>
              {actionLoading === `${detailProject.name}-stop` ? <RefreshCw size={12} className="spin" /> : <Square size={12} fill="currentColor" />} Stop
            </button>
            <button className="btn btn-secondary" title="Restart Project" disabled={actionLoading === `${detailProject.name}-restart`} onClick={() => handleAction(detailProject, "restart")}>
              {actionLoading === `${detailProject.name}-restart` ? <RefreshCw size={12} className="spin" /> : <RotateCw size={12} />} Restart
            </button>
            <button className="btn btn-secondary danger" title="Down (Destroy)" disabled={actionLoading === `${detailProject.name}-down`} onClick={() => {
              setProjectToDestroy(detailProject);
            }}>
              {actionLoading === `${detailProject.name}-down` ? <RefreshCw size={12} className="spin" /> : <Trash2 size={12} />} Down
            </button>
          </div>
        </div>
        <div className="detail-body" style={{ padding: 20, display: "flex", flexDirection: "column" }}>
          <div className="info-block" style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0, marginBottom: 0 }}>
            <div className="info-block-header" style={{ flexShrink: 0 }}>
              <Box size={14} /> Project Containers
            </div>
            <div className="info-block-body" style={{ padding: 0, overflow: "auto", flex: 1 }}>
              <table className="data-table" style={{ border: "none" }}>
                <thead>
                  <tr>
                    <th style={{ paddingLeft: 20 }}>Name</th>
                    <th>Image</th>
                    <th>Status</th>
                    <th>State</th>
                  </tr>
                </thead>
                <tbody>
                  {projectContainers.length === 0 ? (
                    <tr>
                      <td colSpan={4}>
                        <div className="empty-state" style={{ padding: "40px 0" }}>
                          <div className="empty-state-title">No containers running</div>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    projectContainers.map((c) => (
                      <tr key={c.id}>
                        <td style={{ paddingLeft: 20 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                            <span className={`status-dot ${getStatusClass(c.state)}`} />
                            <span style={{ fontWeight: 500, color: "var(--accent)" }}>
                              {c.name}
                            </span>
                          </div>
                          <div style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--text-muted)", marginTop: 1 }}>
                            {c.id}
                          </div>
                        </td>
                        <td className="td-mono">{c.image}</td>
                        <td>
                          <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                            {c.status}
                          </span>
                        </td>
                        <td>
                          <span className={`status-pill pill-${getStatusClass(c.state)}`}>
                            {c.state}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        
        <ConfirmModal
          isOpen={projectToDestroy !== null}
          title="Destroy Compose Project"
          message={`Are you sure you want to completely destroy the ${projectToDestroy?.name} project? This will remove all containers, default networks, and potentially volumes.`}
          confirmText="Destroy"
          danger={true}
          onConfirm={() => {
            if (projectToDestroy) handleAction(projectToDestroy, "down");
            setProjectToDestroy(null);
          }}
          onCancel={() => setProjectToDestroy(null)}
        />
      </div>
    );
  }

  const filtered = projects.filter((p) =>
    p.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Compose Projects</div>
          <div className="page-subtitle">{projects.length} projects</div>
        </div>
      </div>

      <div className="toolbar">
        <div className="toolbar-search">
          <Search size={13} className="toolbar-search-icon" />
          <input
            placeholder="Filter by project name..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <div className="toolbar-spacer" />
      </div>

      <div className="table-wrapper">
        <table className="data-table">
          <thead>
            <tr>
              <th style={{ paddingLeft: 20 }}>Project Name</th>
              <th>Status</th>
              <th>Containers</th>
              <th>Working Directory</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} style={{ textAlign: "center", padding: "32px", color: "var(--text-muted)" }}>
                  <RefreshCw size={14} className="spin" style={{ marginRight: 8 }} />
                  Loading compose projects...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={5}>
                  <div className="empty-state">
                    <Layers size={24} color="var(--text-disabled)" />
                    <div className="empty-state-title">No Compose Projects</div>
                    <div className="empty-state-desc">
                      {search ? `No projects match "${search}"` : "No running docker-compose projects found"}
                    </div>
                  </div>
                </td>
              </tr>
            ) : (
              filtered.slice((page - 1) * 8, page * 8).map((proj) => {
                const statusClass = getStatusClass(proj.status);
                  
                return (
                  <tr 
                    key={proj.name}
                    onClick={() => setDetailProject(proj)}
                    style={{ cursor: "pointer" }}
                  >
                    <td style={{ paddingLeft: 20, fontWeight: 500, color: "var(--accent)" }}>
                      {proj.name}
                    </td>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                        <span className={`status-dot ${statusClass}`} />
                        <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                          {proj.status}
                        </span>
                      </div>
                    </td>
                    <td className="td-mono">{proj.container_count}</td>
                    <td className="td-muted td-mono">{proj.working_dir || proj.config_files}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>

        {filtered.length > 8 && (
          <div className="pagination" style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", padding: "12px 20px", borderTop: "1px solid var(--border)", gap: 12 }}>
            <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
              Showing {(page - 1) * 8 + 1} to {Math.min(page * 8, filtered.length)} of {filtered.length}
            </span>
            <div style={{ display: "flex", gap: 4 }}>
              <button 
                className="btn btn-secondary" 
                style={{ padding: "4px 8px" }}
                disabled={page === 1}
                onClick={() => setPage(p => p - 1)}
              >
                Prev
              </button>
              <button 
                className="btn btn-secondary" 
                style={{ padding: "4px 8px" }}
                disabled={page * 8 >= filtered.length}
                onClick={() => setPage(p => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
