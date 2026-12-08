import { useState } from "react";
import { Search, RefreshCw, Network as NetworkIcon, Trash2 } from "lucide-react";
import { NetworkInfo } from "../types";

interface NetworksViewProps {
  networks: NetworkInfo[];
  loading: boolean;
  onRefresh: () => void;
}

export default function NetworksView({ networks, loading, onRefresh }: NetworksViewProps) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const filtered = networks.filter((n) =>
    n.name.toLowerCase().includes(search.toLowerCase()) ||
    n.id.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Networks</div>
          <div className="page-subtitle">{networks.length} networks</div>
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
            placeholder="Filter by name, ID..."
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
              <th>Network ID</th>
              <th>Driver</th>
              <th>Scope</th>
              <th className="col-actions">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} style={{ textAlign: "center", padding: "32px", color: "var(--text-muted)" }}>
                  <RefreshCw size={14} className="spin" style={{ marginRight: 8 }} />
                  Loading networks...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={5}>
                  <div className="empty-state">
                    <NetworkIcon size={24} color="var(--text-disabled)" />
                    <div className="empty-state-title">No networks</div>
                    <div className="empty-state-desc">
                      {search ? `No networks match "${search}"` : "No networks found"}
                    </div>
                  </div>
                </td>
              </tr>
            ) : (
              filtered.slice((page - 1) * 8, page * 8).map((net) => (
                <tr key={net.id}>
                  <td style={{ paddingLeft: 20, fontWeight: 500, color: "var(--text-primary)" }}>
                    {net.name}
                  </td>
                  <td className="td-mono">{net.id}</td>
                  <td className="td-muted">{net.driver}</td>
                  <td className="td-muted">{net.scope}</td>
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
