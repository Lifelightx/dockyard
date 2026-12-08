import { useState, useEffect } from "react";
import { Search, RefreshCw, Image as ImageIcon, Trash2, ArrowLeft, Layers, Play } from "lucide-react";
import { ImageInfo } from "../types";
import { invoke } from "@tauri-apps/api/core";

interface ImagesViewProps {
  images: ImageInfo[];
  loading: boolean;
}

export default function ImagesView({ images, loading }: ImagesViewProps) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [detailImage, setDetailImage] = useState<ImageInfo | null>(null);
  const [imageHistory, setImageHistory] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [running, setRunning] = useState(false);

  const filtered = images.filter((i) =>
    (i.repository + ":" + i.tag).toLowerCase().includes(search.toLowerCase()) ||
    i.id.toLowerCase().includes(search.toLowerCase())
  );

  useEffect(() => {
    if (detailImage) {
      setLoadingHistory(true);
      invoke("get_image_history", { id: detailImage.id })
        .then((history: any) => setImageHistory(history || []))
        .catch(console.error)
        .finally(() => setLoadingHistory(false));
    } else {
      setImageHistory([]);
    }
  }, [detailImage]);

  const handleRunImage = async () => {
    if (!detailImage) return;
    setRunning(true);
    try {
      const fullImage = `${detailImage.repository}:${detailImage.tag}`;
      await invoke("run_image", { image: fullImage });
      // maybe trigger global refresh
    } catch (e) {
      console.error(e);
      alert(`Failed to run image: ${e}`);
    } finally {
      setRunning(false);
    }
  };

  return (
    <>
      {detailImage ? (
        <div className="detail-view">
          <div className="detail-header">
            <button
              className="btn-icon"
              onClick={() => setDetailImage(null)}
              title="Back to list"
            >
              <ArrowLeft size={14} />
            </button>
            <div className="detail-header-info">
              <div className="detail-header-name">{detailImage.repository}:{detailImage.tag}</div>
              <div className="detail-header-meta">
                <span style={{ fontFamily: "var(--font-mono)" }}>{detailImage.id}</span>
              </div>
            </div>
            <div className="detail-header-actions">
              <button
                className="btn"
                style={{ backgroundColor: "var(--bg-elevated)", border: "1px solid var(--border)", color: "var(--text-primary)" }}
                onClick={handleRunImage}
                disabled={running}
              >
                {running ? <RefreshCw size={12} className="spin" /> : <Play size={12} fill="currentColor" />}
                {running ? "Creating..." : "Create Container"}
              </button>
            </div>
          </div>
          <div className="detail-body" style={{ padding: 20, display: "flex", flexDirection: "column" }}>
            <div className="info-block" style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0, marginBottom: 0 }}>
              <div className="info-block-header" style={{ flexShrink: 0 }}>
                <Layers size={14} /> Image Layers (History)
              </div>
              <div className="info-block-body" style={{ padding: 0, overflow: "auto", flex: 1 }}>
                {loadingHistory ? (
                  <div style={{ padding: 20, textAlign: "center", color: "var(--text-muted)" }}>
                    <RefreshCw size={14} className="spin" style={{ marginRight: 8 }} />
                    Loading history...
                  </div>
                ) : (
                  <table className="data-table" style={{ border: "none", minWidth: 800 }}>
                    <thead>
                      <tr>
                        <th style={{ paddingLeft: 20, width: "15%" }}>Created</th>
                        <th style={{ width: "60%" }}>Created By</th>
                        <th style={{ width: "10%" }}>Size</th>
                        <th style={{ width: "15%" }}>Tags</th>
                      </tr>
                    </thead>
                    <tbody>
                      {imageHistory.map((layer, idx) => (
                        <tr key={idx}>
                          <td style={{ paddingLeft: 20, color: "var(--text-muted)", fontSize: 12, whiteSpace: "nowrap" }}>
                            {new Date(layer.Created * 1000).toLocaleString()}
                          </td>
                          <td className="td-mono" style={{ fontSize: 11, whiteSpace: "nowrap" }} title={layer.CreatedBy}>
                            {layer.CreatedBy || "—"}
                          </td>
                          <td className="td-muted" style={{ whiteSpace: "nowrap" }}>
                            {(layer.Size / 1024 / 1024).toFixed(2)} MB
                          </td>
                          <td className="td-muted" style={{ whiteSpace: "nowrap" }}>
                            {layer.Tags ? layer.Tags.join(", ") : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="page-header">
            <div>
              <div className="page-title">Images</div>
              <div className="page-subtitle">{images.length} images</div>
            </div>
          </div>

      <div className="toolbar">
        <div className="toolbar-search">
          <Search size={13} className="toolbar-search-icon" />
          <input
            placeholder="Filter by repository, tag, ID..."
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
              <th style={{ paddingLeft: 20, width: "30%" }}>Repository</th>
              <th style={{ width: "15%" }}>Tag</th>
              <th style={{ width: "20%" }}>Image ID</th>
              <th style={{ width: "15%" }}>Size</th>
              <th style={{ width: "15%" }}>Created</th>
              <th className="col-actions" style={{ width: "5%" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} style={{ textAlign: "center", padding: "32px", color: "var(--text-muted)" }}>
                  <RefreshCw size={14} className="spin" style={{ marginRight: 8 }} />
                  Loading images...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6}>
                  <div className="empty-state">
                    <ImageIcon size={24} color="var(--text-disabled)" />
                    <div className="empty-state-title">No images</div>
                    <div className="empty-state-desc">
                      {search ? `No images match "${search}"` : "No images found"}
                    </div>
                  </div>
                </td>
              </tr>
            ) : (
              filtered.slice((page - 1) * 8, page * 8).map((img) => (
                <tr key={img.id}>
                  <td 
                    style={{ 
                      paddingLeft: 20, 
                      fontWeight: 500, 
                      color: "var(--accent)", 
                      cursor: "pointer", 
                      textDecoration: "underline",
                      maxWidth: "200px",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap"
                    }}
                    onClick={() => setDetailImage(img)}
                    title={img.repository}
                  >
                    {img.repository}
                  </td>
                  <td className="td-mono">{img.tag}</td>
                  <td className="td-mono">{img.id}</td>
                  <td className="td-muted">{(img.size / 1024 / 1024).toFixed(2)} MB</td>
                  <td className="td-muted">{new Date(img.created * 1000).toLocaleDateString()}</td>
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
      )}
    </>
  );
}
