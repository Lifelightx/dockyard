import { useState } from "react";
import { Search, RefreshCw, Database, Trash2 } from "lucide-react";
import { VolumeInfo } from "../types";

interface VolumesViewProps {
  volumes: VolumeInfo[];
  loading: boolean;
  onRefresh: () => void;
}

export default function VolumesView({ volumes, loading, onRefresh }: VolumesViewProps) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const filtered = volumes.filter((v) =>
    v.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Volumes</div>
          <div className="page-subtitle">{volumes.length} volumes</div>
        </div>
        <div className="page-actions">
          <button className="btn btn-secondary" onClick={onRefresh} title="Refresh">
            <RefreshCw size={13} className={loading ? "spin" : ""} />
            Refresh
          </button>
        </div>
      </div>

      <div className="toolbar">
        <div className="toolbar-search">
          <Search size={13} className="toolbar-search-icon" />
          <input
            placeholder="Filter by name..."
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
              <th style={{ paddingLeft: 20 }}>Name</th>
              <th>Driver</th>
              <th>Mountpoint</th>
              <th className="col-actions">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={4} style={{ textAlign: "center", padding: "32px", color: "var(--text-muted)" }}>
                  <RefreshCw size={14} className="spin" style={{ marginRight: 8 }} />
                  Loading volumes...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={4}>
                  <div className="empty-state">
                    <Database size={24} color="var(--text-disabled)" />
                    <div className="empty-state-title">No volumes</div>
                    <div className="empty-state-desc">
                      {search ? `No volumes match "${search}"` : "No volumes found"}
                    </div>
                  </div>
                </td>
              </tr>
            ) : (
              filtered.slice((page - 1) * 8, page * 8).map((vol) => (
                <tr key={vol.name}>
                  <td style={{ paddingLeft: 20, fontWeight: 500, color: "var(--text-primary)" }} className="td-mono">
                    {vol.name}
                  </td>
                  <td className="td-muted">{vol.driver}</td>
                  <td className="td-muted td-mono">{vol.mountpoint}</td>
                  <td className="col-actions">
                    <div className="row-actions">
                      <button className="btn-icon danger" title="Remove">
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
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
