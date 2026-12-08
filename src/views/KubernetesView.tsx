import { useState, useEffect, useRef } from "react";
import { Search, RefreshCw, Box, Server, Trash2, ArrowLeft, Terminal as TerminalIcon, LayoutGrid, Network, Edit, Play } from "lucide-react";
import { invoke, Channel } from "@tauri-apps/api/core";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import ConfirmModal from "../components/ConfirmModal";
import PromptModal from "../components/PromptModal";
import AlertModal from "../components/AlertModal";
import { KubeDeploymentInfo, KubeServiceInfo, KubeNodeInfo } from "../types";
import _Editor from 'react-simple-code-editor';
import Prism from 'prismjs';
import 'prismjs/components/prism-yaml';
import 'prismjs/themes/prism.css';
import React from 'react';

const Editor = (_Editor as any).default || _Editor;

class ErrorBoundary extends React.Component<{children: React.ReactNode}, {hasError: boolean, error: Error | null}> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }
  render() {
    if (this.state.hasError) {
      return <div style={{padding: 20, color: "red", whiteSpace: "pre-wrap"}}>{this.state.error?.toString()}</div>;
    }
    return this.props.children;
  }
}

export interface KubePodInfo {
  name: string;
  namespace: string;
  status: string;
  node: string;
}

export default function KubernetesView() {
  const [activeTab, setActiveTab] = useState<"Pods" | "Deployments" | "Services" | "Nodes">("Pods");

  const [pods, setPods] = useState<KubePodInfo[]>([]);
  const [deployments, setDeployments] = useState<KubeDeploymentInfo[]>([]);
  const [services, setServices] = useState<KubeServiceInfo[]>([]);
  const [nodes, setNodes] = useState<KubeNodeInfo[]>([]);

  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  
  // Detail views
  const [detailPod, setDetailPod] = useState<KubePodInfo | null>(null);
  const [detailDeployment, setDetailDeployment] = useState<KubeDeploymentInfo | null>(null);
  const [detailService, setDetailService] = useState<KubeServiceInfo | null>(null);
  const [detailNode, setDetailNode] = useState<KubeNodeInfo | null>(null);
  
  const [deploymentActiveTab, setDeploymentActiveTab] = useState<"Pods" | "YAML">("Pods");
  
  const [deploymentYaml, setDeploymentYaml] = useState("");
  const [serviceYaml, setServiceYaml] = useState("");
  const [nodeYaml, setNodeYaml] = useState("");
  
  const [yamlLoading, setYamlLoading] = useState(false);

  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [podToDelete, setPodToDelete] = useState<KubePodInfo | null>(null);
  const [deploymentToDelete, setDeploymentToDelete] = useState<KubeDeploymentInfo | null>(null);
  const [serviceToDelete, setServiceToDelete] = useState<KubeServiceInfo | null>(null);
  const [deploymentToScale, setDeploymentToScale] = useState<KubeDeploymentInfo | null>(null);
  const [pollCount, setPollCount] = useState(0);
  
  const [alertInfo, setAlertInfo] = useState<{title: string, message: string, danger?: boolean} | null>(null);

  const logsTermRef = useRef<HTMLDivElement>(null);
  const logsXtermRef = useRef<Terminal | null>(null);
  const logsFitRef = useRef<FitAddon | null>(null);

  const isAnyDetailOpen = detailPod || detailDeployment || detailService || detailNode;

  const fetchData = async (showSpinner = true) => {
    if (showSpinner && !isAnyDetailOpen) setLoading(true);
    setError("");
    try {
      if (activeTab === "Pods" || detailDeployment) {
        const pds = await invoke<KubePodInfo[]>("list_k8s_pods");
        setPods(pds);
        setDetailPod(prev => {
          if (!prev) return prev;
          const updated = pds.find(p => p.name === prev.name && p.namespace === prev.namespace);
          return updated ? updated : prev;
        });
      } 
      if (activeTab === "Deployments" || detailDeployment) {
        const deps = await invoke<KubeDeploymentInfo[]>("list_k8s_deployments");
        setDeployments(deps);
        setDetailDeployment(prev => {
          if (!prev) return prev;
          const updated = deps.find(d => d.name === prev.name && d.namespace === prev.namespace);
          return updated ? updated : prev;
        });
      }
      if (activeTab === "Services" || detailService) {
        const svcs = await invoke<KubeServiceInfo[]>("list_k8s_services");
        setServices(svcs);
        setDetailService(prev => {
          if (!prev) return prev;
          const updated = svcs.find(s => s.name === prev.name && s.namespace === prev.namespace);
          return updated ? updated : prev;
        });
      } 
      if (activeTab === "Nodes" || detailNode) {
        const nds = await invoke<KubeNodeInfo[]>("list_k8s_nodes");
        setNodes(nds);
        setDetailNode(prev => {
          if (!prev) return prev;
          const updated = nds.find(n => n.name === prev.name);
          return updated ? updated : prev;
        });
      }
    } catch (e: any) {
      console.error(e);
      if (showSpinner) setError(e.toString());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    if (!isAnyDetailOpen) setSearch("");
  }, [activeTab, detailDeployment?.name, detailService?.name, detailNode?.name]);

  useEffect(() => {
    let active = true;
    let timeout: ReturnType<typeof setTimeout>;

    const poll = async () => {
      if (!active) return;
      await fetchData(false);
      if (active) {
        setPollCount((prev) => (prev > 1 ? prev - 1 : 0));
      }
    };

    if (pollCount > 0) {
      timeout = setTimeout(poll, 3000);
    }

    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [pollCount, activeTab]);

  const handleDeletePod = async (pod: KubePodInfo) => {
    setActionLoading(pod.name);
    setPollCount(10);
    try {
      await invoke("delete_k8s_pod", { name: pod.name, namespace: pod.namespace });
      setTimeout(() => fetchData(), 500);
    } catch (e: any) {
      setAlertInfo({ title: "Error", message: `Error deleting pod: ${e}`, danger: true });
    } finally {
      setActionLoading(null);
      setPodToDelete(null);
    }
  };

  const handleScaleClick = (dep: KubeDeploymentInfo) => {
    setDeploymentToScale(dep);
  };

  const handleScaleSubmit = async (value: string) => {
    if (!deploymentToScale) return;
    const dep = deploymentToScale;
    const count = parseInt(value, 10);
    if (isNaN(count) || count < 0) {
      setAlertInfo({ title: "Invalid Input", message: "Please enter a valid non-negative number.", danger: true });
      return;
    }
    setDeploymentToScale(null);
    setActionLoading(dep.name + "-scale");
    setPollCount(10);
    try {
      await invoke("scale_k8s_deployment", { name: dep.name, namespace: dep.namespace, replicas: count });
      setTimeout(() => fetchData(), 500);
    } catch (e: any) {
      setAlertInfo({ title: "Error", message: `Error scaling deployment: ${e}`, danger: true });
    } finally {
      setActionLoading(null);
    }
  };

  const handleRestartDeployment = async (dep: KubeDeploymentInfo) => {
    setActionLoading(dep.name + "-restart");
    setPollCount(10);
    try {
      await invoke("restart_k8s_deployment", { name: dep.name, namespace: dep.namespace });
      setTimeout(() => fetchData(), 500);
    } catch (e: any) {
      setAlertInfo({ title: "Error", message: `Error restarting deployment: ${e}`, danger: true });
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteDeployment = async (dep: KubeDeploymentInfo) => {
    setActionLoading(dep.name + "-delete");
    try {
      await invoke("delete_k8s_deployment", { name: dep.name, namespace: dep.namespace });
      setDetailDeployment(null);
      setTimeout(() => fetchData(), 500);
    } catch (e: any) {
      setAlertInfo({ title: "Error", message: `Error deleting deployment: ${e}`, danger: true });
    } finally {
      setActionLoading(null);
      setDeploymentToDelete(null);
    }
  };
  
  const handleDeleteService = async (svc: KubeServiceInfo) => {
    setActionLoading(svc.name + "-delete");
    try {
      await invoke("delete_k8s_service", { name: svc.name, namespace: svc.namespace });
      setDetailService(null);
      setTimeout(() => fetchData(), 500);
    } catch (e: any) {
      setAlertInfo({ title: "Error", message: `Error deleting service: ${e}`, danger: true });
    } finally {
      setActionLoading(null);
      setServiceToDelete(null);
    }
  };

  const fetchYaml = async (type: "deployment" | "service" | "node", name: string, namespace: string) => {
    setYamlLoading(true);
    try {
      if (type === "deployment") {
        setDeploymentYaml(await invoke("get_k8s_deployment_yaml", { name, namespace }));
      } else if (type === "service") {
        setServiceYaml(await invoke("get_k8s_service_yaml", { name, namespace }));
      } else if (type === "node") {
        setNodeYaml(await invoke("get_k8s_node_yaml", { name }));
      }
    } catch (e: any) {
      setAlertInfo({ title: "Error", message: `Error fetching YAML: ${e}`, danger: true });
    } finally {
      setYamlLoading(false);
    }
  };

  const saveYaml = async (type: "deployment" | "service", name: string, namespace: string) => {
    setActionLoading(name + "-yaml");
    setPollCount(10);
    try {
      if (type === "deployment") {
        await invoke("apply_k8s_deployment_yaml", { namespace, yamlStr: deploymentYaml });
      } else if (type === "service") {
        await invoke("apply_k8s_service_yaml", { namespace, yamlStr: serviceYaml });
      }
      setAlertInfo({ title: "Success", message: "YAML applied successfully!" });
    } catch (e: any) {
      setAlertInfo({ title: "Error", message: `Error applying YAML: ${e}`, danger: true });
    } finally {
      setActionLoading(null);
    }
  };

  useEffect(() => {
    if (detailDeployment && deploymentActiveTab === "YAML") {
      fetchYaml("deployment", detailDeployment.name, detailDeployment.namespace);
    }
  }, [detailDeployment?.name, deploymentActiveTab]);
  
  useEffect(() => {
    if (detailService) {
      fetchYaml("service", detailService.name, detailService.namespace);
    }
  }, [detailService?.name]);
  
  useEffect(() => {
    if (detailNode) {
      fetchYaml("node", detailNode.name, "");
    }
  }, [detailNode?.name]);

  // Logs Terminal
  useEffect(() => {
    if (!detailPod || !logsTermRef.current) return;

    logsXtermRef.current?.dispose();
    logsXtermRef.current = null;

    const computed = getComputedStyle(document.documentElement);
    const bg = computed.getPropertyValue('--bg-terminal').trim() || "#0D0F11";
    const fg = computed.getPropertyValue('--text-primary').trim() || "#C9D1D9";
    const cursor = computed.getPropertyValue('--accent').trim() || "#4C9AFF";

    const t = new Terminal({
      theme: { background: bg, foreground: fg, cursor: cursor, selectionBackground: "rgba(76,154,255,0.2)" },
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

    t.writeln(`\x1b[90m─── Logs for pod ${detailPod.name} ───\x1b[0m`);

    const onLog = new Channel<string>();
    onLog.onmessage = (msg) => t.write(msg.replace(/\n/g, "\r\n"));

    invoke("stream_k8s_logs", { name: detailPod.name, namespace: detailPod.namespace, onLog }).catch((e) => {
      t.writeln(`\x1b[31mError: ${e}\x1b[0m`);
    });

    return () => {
      ro.disconnect();
      t.dispose();
      logsXtermRef.current = null;
    };
  }, [detailPod]);

  if (detailPod) {
    return (
      <div className="detail-view">
        <div className="detail-header">
          <button className="btn-icon" onClick={() => setDetailPod(null)} title="Back to list">
            <ArrowLeft size={16} />
          </button>
          <div style={{ flex: 1 }}>
            <div className="detail-header-name">{detailPod.name}</div>
            <div className="detail-header-meta">
              Namespace: <span style={{ fontFamily: "var(--font-mono)" }}>{detailPod.namespace}</span>
            </div>
          </div>
          <div className="detail-header-actions">
            <button 
              className="btn btn-secondary danger" 
              disabled={actionLoading === detailPod.name || detailPod.status === "Terminating" || detailPod.status === "Pending"} 
              onClick={() => setPodToDelete(detailPod)}
            >
              {actionLoading === detailPod.name ? <RefreshCw size={12} className="spin" /> : <Trash2 size={12} />} Delete
            </button>
          </div>
        </div>
        <div className="detail-tabs">
          <button className="detail-tab active"><TerminalIcon size={14} /> Logs</button>
        </div>
        <div className="detail-body terminal-container" ref={logsTermRef} />

        <ConfirmModal
          isOpen={podToDelete !== null}
          title="Delete Pod"
          message={`Delete pod ${podToDelete?.name}? Kubernetes will likely recreate it immediately if it's managed by a Deployment.`}
          confirmText="Delete"
          danger={true}
          onConfirm={() => podToDelete && handleDeletePod(podToDelete)}
          onCancel={() => setPodToDelete(null)}
        />
        <AlertModal
          isOpen={alertInfo !== null}
          title={alertInfo?.title || ""}
          message={alertInfo?.message || ""}
          danger={alertInfo?.danger}
          onConfirm={() => setAlertInfo(null)}
        />
      </div>
    );
  }

  if (detailDeployment) {
    const relatedPods = pods.filter(p => p.name.startsWith(detailDeployment.name + "-") && p.namespace === detailDeployment.namespace);
    return (
      <div className="detail-view" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        <div className="detail-header">
          <button className="btn-icon" onClick={() => setDetailDeployment(null)} title="Back to list">
            <ArrowLeft size={16} />
          </button>
          <div style={{ flex: 1 }}>
            <div className="detail-header-name">{detailDeployment.name}</div>
            <div className="detail-header-meta">
              Namespace: <span style={{ fontFamily: "var(--font-mono)" }}>{detailDeployment.namespace}</span>
              <span style={{ marginLeft: 16 }}>Replicas: {detailDeployment.ready_replicas} / {detailDeployment.replicas}</span>
            </div>
          </div>
          <div className="detail-header-actions" style={{ gap: 8 }}>
            <button className="btn btn-secondary" onClick={() => handleScaleClick(detailDeployment)} disabled={actionLoading === detailDeployment.name + "-scale"}>
              {actionLoading === detailDeployment.name + "-scale" ? <RefreshCw size={12} className="spin" /> : <Box size={12} />} Scale
            </button>
            <button className="btn btn-secondary" onClick={() => handleRestartDeployment(detailDeployment)} disabled={actionLoading === detailDeployment.name + "-restart"}>
              {actionLoading === detailDeployment.name + "-restart" ? <RefreshCw size={12} className="spin" /> : <Play size={12} />} Restart
            </button>
            <button className="btn btn-secondary danger" onClick={() => setDeploymentToDelete(detailDeployment)}>
              <Trash2 size={12} /> Delete
            </button>
          </div>
        </div>
        
        <div className="detail-tabs">
          <button className={`detail-tab ${deploymentActiveTab === "Pods" ? "active" : ""}`} onClick={() => setDeploymentActiveTab("Pods")}><Box size={14} style={{marginRight: 6}} /> Related Pods</button>
          <button className={`detail-tab ${deploymentActiveTab === "YAML" ? "active" : ""}`} onClick={() => setDeploymentActiveTab("YAML")}><Edit size={14} style={{marginRight: 6}} /> Edit YAML</button>
        </div>

        <div className="detail-body" style={{ flex: 1, padding: deploymentActiveTab === "YAML" ? 0 : 24, overflowY: "auto", display: 'flex', flexDirection: 'column' }}>
          {deploymentActiveTab === "Pods" ? (
             <div className="table-wrapper" style={{ margin: 0 }}>
               <table className="data-table">
                 <thead>
                   <tr>
                     <th style={{ paddingLeft: 20, width: "30%" }}>Pod Name</th>
                     <th style={{ width: "20%" }}>Status</th>
                     <th style={{ width: "20%" }}>Node</th>
                     <th className="col-actions" style={{ width: "10%" }}>Actions</th>
                   </tr>
                 </thead>
                 <tbody>
                   {relatedPods.length === 0 ? (
                      <tr><td colSpan={4} style={{ textAlign: "center", padding: "32px", color: "var(--text-muted)" }}>No pods found</td></tr>
                   ) : (
                      relatedPods.map(pod => (
                        <tr key={pod.name}>
                          <td style={{ paddingLeft: 20, fontWeight: 500, color: "var(--accent)", cursor: "pointer", textDecoration: "underline" }} onClick={() => setDetailPod(pod)}>{pod.name}</td>
                          <td>{pod.status}</td>
                          <td style={{ color: "var(--text-muted)", fontSize: 12 }}>{pod.node || "<unassigned>"}</td>
                          <td className="col-actions">
                            <div className="row-actions">
                              <button className="btn-icon danger" disabled={actionLoading === pod.name} onClick={(e) => { e.stopPropagation(); setPodToDelete(pod); }}>
                                {actionLoading === pod.name ? <RefreshCw size={12} className="spin" /> : <Trash2 size={12} />}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                   )}
                 </tbody>
               </table>
             </div>
          ) : (
             <div style={{ display: 'flex', flexDirection: 'column', height: '100%', position: 'relative' }}>
               {yamlLoading && <div style={{ position: 'absolute', top: 20, right: 20, color: 'var(--text-muted)' }}><RefreshCw size={16} className="spin" /> Loading YAML...</div>}
             <div style={{ flex: 1, overflow: "auto", background: "var(--bg-terminal)" }}>
               <ErrorBoundary>
                 <Editor
                   value={deploymentYaml}
                   onValueChange={(code: string) => setDeploymentYaml(code)}
                   highlight={(code: string) => {
                     try {
                       return Prism.highlight(code, Prism.languages.yaml || Prism.languages.javascript || {}, 'yaml');
                     } catch (e) {
                       return code;
                     }
                   }}
                   padding={24}
                   style={{
                     fontFamily: '"Fira Code", "JetBrains Mono", monospace',
                     fontSize: 13,
                     minHeight: "100%",
                     color: "var(--text-primary)"
                   }}
                 />
               </ErrorBoundary>
             </div>
             <div style={{ padding: 16, borderTop: "1px solid var(--border)", display: 'flex', justifyContent: 'flex-end', background: "var(--bg-primary)" }}>
               <button 
                 className="btn" 
                 style={{ backgroundColor: "transparent", color: "#2563eb", border: "1px solid #2563eb", borderRadius: "4px", padding: "8px 16px", fontWeight: 500, display: "flex", alignItems: "center" }}
                 onClick={() => saveYaml("deployment", detailDeployment.name, detailDeployment.namespace)} 
                 disabled={actionLoading === detailDeployment.name + "-yaml" || yamlLoading}
               >
                 {actionLoading === detailDeployment.name + "-yaml" ? <RefreshCw size={14} className="spin" style={{marginRight: 8}} /> : null}
                 Save & Apply YAML
               </button>
             </div>
             </div>
          )}
        </div>
        
        <ConfirmModal
          isOpen={deploymentToDelete !== null}
          title="Delete Deployment"
          message={`Delete deployment ${deploymentToDelete?.name}? This will permanently remove it and all its pods.`}
          confirmText="Delete"
          danger={true}
          onConfirm={() => deploymentToDelete && handleDeleteDeployment(deploymentToDelete)}
          onCancel={() => setDeploymentToDelete(null)}
        />
        
        <PromptModal
          isOpen={deploymentToScale !== null}
          title="Scale Deployment"
          message={`Scale deployment ${deploymentToScale?.name}? Enter new replica count:`}
          initialValue={deploymentToScale?.replicas.toString()}
          confirmText="Scale"
          inputType="number"
          onConfirm={handleScaleSubmit}
          onCancel={() => setDeploymentToScale(null)}
        />
        <AlertModal
          isOpen={alertInfo !== null}
          title={alertInfo?.title || ""}
          message={alertInfo?.message || ""}
          danger={alertInfo?.danger}
          onConfirm={() => setAlertInfo(null)}
        />
      </div>
    );
  }
  
  if (detailService) {
    return (
      <div className="detail-view" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        <div className="detail-header">
          <button className="btn-icon" onClick={() => setDetailService(null)} title="Back to list">
            <ArrowLeft size={16} />
          </button>
          <div style={{ flex: 1 }}>
            <div className="detail-header-name">{detailService.name}</div>
            <div className="detail-header-meta">
              Namespace: <span style={{ fontFamily: "var(--font-mono)" }}>{detailService.namespace}</span>
              <span style={{ marginLeft: 16 }}>Type: {detailService.type_}</span>
            </div>
          </div>
          <div className="detail-header-actions" style={{ gap: 8 }}>
            <button className="btn btn-secondary danger" onClick={() => setServiceToDelete(detailService)}>
              <Trash2 size={12} /> Delete
            </button>
          </div>
        </div>
        
        <div className="detail-tabs">
          <button className="detail-tab active"><Edit size={14} style={{marginRight: 6}} /> Edit YAML</button>
        </div>

        <div className="detail-body" style={{ flex: 1, padding: 0, overflowY: "auto", display: 'flex', flexDirection: 'column' }}>
           <div style={{ display: 'flex', flexDirection: 'column', height: '100%', position: 'relative' }}>
             {yamlLoading && <div style={{ position: 'absolute', top: 20, right: 20, color: 'var(--text-muted)' }}><RefreshCw size={16} className="spin" /> Loading YAML...</div>}
             <div style={{ flex: 1, overflow: "auto", background: "var(--bg-terminal)" }}>
               <ErrorBoundary>
                 <Editor
                   value={serviceYaml}
                   onValueChange={(code: string) => setServiceYaml(code)}
                   highlight={(code: string) => {
                     try {
                       return Prism.highlight(code, Prism.languages.yaml || Prism.languages.javascript || {}, 'yaml');
                     } catch (e) {
                       return code;
                     }
                   }}
                   padding={24}
                   style={{
                     fontFamily: '"Fira Code", "JetBrains Mono", monospace',
                     fontSize: 13,
                     minHeight: "100%",
                     color: "var(--text-primary)"
                   }}
                 />
               </ErrorBoundary>
             </div>
             <div style={{ padding: 16, borderTop: "1px solid var(--border)", display: 'flex', justifyContent: 'flex-end', background: "var(--bg-primary)" }}>
               <button 
                 className="btn" 
                 style={{ backgroundColor: "transparent", color: "#2563eb", border: "1px solid #2563eb", borderRadius: "4px", padding: "8px 16px", fontWeight: 500, display: "flex", alignItems: "center" }}
                 onClick={() => saveYaml("service", detailService.name, detailService.namespace)} 
                 disabled={actionLoading === detailService.name + "-yaml" || yamlLoading}
               >
                 {actionLoading === detailService.name + "-yaml" ? <RefreshCw size={14} className="spin" style={{marginRight: 8}} /> : null}
                 Save & Apply YAML
               </button>
             </div>
           </div>
        </div>
        
        <ConfirmModal
          isOpen={serviceToDelete !== null}
          title="Delete Service"
          message={`Delete service ${serviceToDelete?.name}? Internal cluster networking to this service will break.`}
          confirmText="Delete"
          danger={true}
          onConfirm={() => serviceToDelete && handleDeleteService(serviceToDelete)}
          onCancel={() => setServiceToDelete(null)}
        />
        <AlertModal
          isOpen={alertInfo !== null}
          title={alertInfo?.title || ""}
          message={alertInfo?.message || ""}
          danger={alertInfo?.danger}
          onConfirm={() => setAlertInfo(null)}
        />
      </div>
    );
  }

  if (detailNode) {
    return (
      <div className="detail-view" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        <div className="detail-header">
          <button className="btn-icon" onClick={() => setDetailNode(null)} title="Back to list">
            <ArrowLeft size={16} />
          </button>
          <div style={{ flex: 1 }}>
            <div className="detail-header-name">{detailNode.name}</div>
            <div className="detail-header-meta">
              Status: <span style={{ fontFamily: "var(--font-mono)", color: detailNode.status === "Ready" ? "var(--success)" : "var(--error)" }}>{detailNode.status}</span>
              <span style={{ marginLeft: 16 }}>Roles: {detailNode.roles}</span>
            </div>
          </div>
        </div>
        
        <div className="detail-tabs">
          <button className="detail-tab active"><Server size={14} style={{marginRight: 6}} /> Node YAML (Read-only)</button>
        </div>

        <div className="detail-body" style={{ flex: 1, padding: 0, overflowY: "auto", display: 'flex', flexDirection: 'column' }}>
           <div style={{ display: 'flex', flexDirection: 'column', height: '100%', position: 'relative' }}>
             {yamlLoading && <div style={{ position: 'absolute', top: 20, right: 20, color: 'var(--text-muted)' }}><RefreshCw size={16} className="spin" /> Loading YAML...</div>}
             <div style={{ flex: 1, overflow: "auto", background: "var(--bg-terminal)" }}>
               <ErrorBoundary>
                 <Editor
                   value={nodeYaml}
                   onValueChange={() => {}}
                   highlight={(code: string) => {
                     try {
                       return Prism.highlight(code, Prism.languages.yaml || Prism.languages.javascript || {}, 'yaml');
                     } catch (e) {
                       return code;
                     }
                   }}
                   padding={24}
                   style={{
                     fontFamily: '"Fira Code", "JetBrains Mono", monospace',
                     fontSize: 13,
                     minHeight: "100%",
                     color: "var(--text-primary)"
                   }}
                 />
               </ErrorBoundary>
             </div>
           </div>
        </div>
        <AlertModal
          isOpen={alertInfo !== null}
          title={alertInfo?.title || ""}
          message={alertInfo?.message || ""}
          danger={alertInfo?.danger}
          onConfirm={() => setAlertInfo(null)}
        />
      </div>
    );
  }

  const renderTable = () => {
    if (loading) {
      return (
        <tr>
          <td colSpan={6} style={{ textAlign: "center", padding: "32px", color: "var(--text-muted)" }}>
            <RefreshCw size={14} className="spin" style={{ marginRight: 8 }} />
            Loading {activeTab.toLowerCase()}...
          </td>
        </tr>
      );
    }

    if (activeTab === "Pods") {
      const filtered = pods.filter(p => p.name.toLowerCase().includes(search.toLowerCase()) || p.namespace.toLowerCase().includes(search.toLowerCase()));
      if (filtered.length === 0) return <tr><td colSpan={5}><div className="empty-state"><Box size={24} color="var(--text-disabled)" /><div className="empty-state-title">No pods found</div></div></td></tr>;
      return filtered.map((pod) => {
        const statusColor = pod.status.toLowerCase() === "running" ? "var(--success)" : pod.status.toLowerCase() === "pending" ? "var(--warning)" : "var(--text-muted)";
        return (
          <tr key={`${pod.namespace}-${pod.name}`}>
            <td style={{ paddingLeft: 20, fontWeight: 500, color: "var(--accent)", cursor: "pointer", textDecoration: "underline" }} onClick={() => setDetailPod(pod)}>{pod.name}</td>
            <td style={{ color: "var(--text-secondary)" }}>{pod.namespace}</td>
            <td>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: statusColor }} />
                <span style={{ fontSize: 12 }}>{pod.status}</span>
              </div>
            </td>
            <td style={{ color: "var(--text-muted)", fontSize: 12 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Server size={12} />
                {pod.node || "<unassigned>"}
              </div>
            </td>
            <td className="col-actions">
              <div className="row-actions">
                <button className="btn-icon danger" disabled={actionLoading === pod.name || pod.status === "Terminating"} onClick={(e) => { e.stopPropagation(); setPodToDelete(pod); }}>
                  {actionLoading === pod.name ? <RefreshCw size={12} className="spin" /> : <Trash2 size={12} />}
                </button>
              </div>
            </td>
          </tr>
        );
      });
    } else if (activeTab === "Deployments") {
      const filtered = deployments.filter(p => p.name.toLowerCase().includes(search.toLowerCase()) || p.namespace.toLowerCase().includes(search.toLowerCase()));
      if (filtered.length === 0) return <tr><td colSpan={5}><div className="empty-state"><LayoutGrid size={24} color="var(--text-disabled)" /><div className="empty-state-title">No deployments found</div></div></td></tr>;
      return filtered.map(dep => {
        const statusColor = dep.ready_replicas === dep.replicas && dep.replicas > 0 ? "var(--success)" : "var(--warning)";
        return (
          <tr key={`${dep.namespace}-${dep.name}`} style={{ cursor: "pointer" }} onClick={() => setDetailDeployment(dep)}>
            <td style={{ paddingLeft: 20, fontWeight: 500, color: "var(--accent)", textDecoration: "underline" }}>{dep.name}</td>
            <td style={{ color: "var(--text-secondary)" }}>{dep.namespace}</td>
            <td>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: statusColor }} />
                <span style={{ fontSize: 12 }}>{dep.ready_replicas} / {dep.replicas}</span>
              </div>
            </td>
            <td style={{ color: "var(--text-muted)", fontSize: 12 }}>{dep.age}</td>
            <td className="col-actions"></td>
          </tr>
        );
      });
    } else if (activeTab === "Services") {
      const filtered = services.filter(p => p.name.toLowerCase().includes(search.toLowerCase()) || p.namespace.toLowerCase().includes(search.toLowerCase()));
      if (filtered.length === 0) return <tr><td colSpan={5}><div className="empty-state"><Network size={24} color="var(--text-disabled)" /><div className="empty-state-title">No services found</div></div></td></tr>;
      return filtered.map(svc => (
        <tr key={`${svc.namespace}-${svc.name}`} style={{ cursor: "pointer" }} onClick={() => setDetailService(svc)}>
          <td style={{ paddingLeft: 20, fontWeight: 500, color: "var(--accent)", textDecoration: "underline" }}>{svc.name}</td>
          <td style={{ color: "var(--text-secondary)" }}>{svc.namespace}</td>
          <td><span className="badge">{svc.type_}</span></td>
          <td style={{ color: "var(--text-muted)", fontSize: 12 }}>{svc.cluster_ip}<br/><span style={{opacity: 0.6}}>{svc.ports}</span></td>
          <td style={{ color: "var(--text-muted)", fontSize: 12 }}>{svc.age}</td>
        </tr>
      ));
    } else if (activeTab === "Nodes") {
      const filtered = nodes.filter(p => p.name.toLowerCase().includes(search.toLowerCase()));
      if (filtered.length === 0) return <tr><td colSpan={5}><div className="empty-state"><Server size={24} color="var(--text-disabled)" /><div className="empty-state-title">No nodes found</div></div></td></tr>;
      return filtered.map(node => {
        const statusColor = node.status === "Ready" ? "var(--success)" : "var(--error)";
        return (
          <tr key={node.name} style={{ cursor: "pointer" }} onClick={() => setDetailNode(node)}>
            <td style={{ paddingLeft: 20, fontWeight: 500, color: "var(--accent)", textDecoration: "underline" }}>{node.name}</td>
            <td>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: statusColor }} />
                <span style={{ fontSize: 12 }}>{node.status}</span>
              </div>
            </td>
            <td style={{ color: "var(--text-muted)", fontSize: 12 }}>{node.roles}</td>
            <td style={{ color: "var(--text-muted)", fontSize: 12 }}>{node.version}</td>
            <td style={{ color: "var(--text-muted)", fontSize: 12 }}>{node.age}</td>
          </tr>
        );
      });
    }
    return null;
  };

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Kubernetes Cluster</div>
          <div className="page-subtitle">Manage cluster resources</div>
        </div>
      </div>

      <div style={{ padding: "0 24px", marginTop: 12 }}>
        <div style={{ display: "flex", borderBottom: "1px solid var(--border)", marginBottom: 16 }}>
          {["Pods", "Deployments", "Services", "Nodes"].map(tab => (
            <button
              key={tab}
              className={`detail-tab ${activeTab === tab ? "active" : ""}`}
              onClick={() => setActiveTab(tab as any)}
              style={{ background: "transparent", borderBottom: activeTab === tab ? "2px solid var(--accent)" : "2px solid transparent", borderRadius: 0 }}
            >
              {tab === "Pods" && <Box size={14} style={{marginRight: 6}}/>}
              {tab === "Deployments" && <LayoutGrid size={14} style={{marginRight: 6}}/>}
              {tab === "Services" && <Network size={14} style={{marginRight: 6}}/>}
              {tab === "Nodes" && <Server size={14} style={{marginRight: 6}}/>}
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="toolbar" style={{ marginTop: 0 }}>
        <div className="toolbar-search">
          <Search size={13} className="toolbar-search-icon" />
          <input
            placeholder={`Filter ${activeTab.toLowerCase()}...`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="toolbar-spacer" />
        <button className="btn btn-secondary" onClick={() => fetchData()}>
          <RefreshCw size={12} className={loading ? "spin" : ""} /> Refresh
        </button>
      </div>

      <div style={{ padding: "0 24px 24px 24px", overflowY: "auto", flex: 1, display: "flex", flexDirection: "column" }}>
        {error && (
          <div style={{ padding: 16, background: "var(--error-dim)", color: "var(--error)", border: "1px solid var(--error)", borderRadius: "var(--radius)", marginBottom: 16, fontSize: 13 }}>
            <strong>Connection Error:</strong> {error}
          </div>
        )}
        <div className="table-wrapper" style={{ margin: 0 }}>
          <table className="data-table">
            <thead>
              {activeTab === "Pods" && (
                <tr>
                  <th style={{ paddingLeft: 20, width: "30%" }}>Pod Name</th>
                  <th style={{ width: "20%" }}>Namespace</th>
                  <th style={{ width: "20%" }}>Status</th>
                  <th style={{ width: "20%" }}>Node</th>
                  <th className="col-actions" style={{ width: "10%" }}>Actions</th>
                </tr>
              )}
              {activeTab === "Deployments" && (
                <tr>
                  <th style={{ paddingLeft: 20, width: "35%" }}>Name</th>
                  <th style={{ width: "20%" }}>Namespace</th>
                  <th style={{ width: "20%" }}>Ready</th>
                  <th style={{ width: "15%" }}>Age</th>
                  <th className="col-actions" style={{ width: "10%" }}></th>
                </tr>
              )}
              {activeTab === "Services" && (
                <tr>
                  <th style={{ paddingLeft: 20, width: "25%" }}>Name</th>
                  <th style={{ width: "15%" }}>Namespace</th>
                  <th style={{ width: "15%" }}>Type</th>
                  <th style={{ width: "25%" }}>Cluster IP & Ports</th>
                  <th style={{ width: "20%" }}>Age</th>
                </tr>
              )}
              {activeTab === "Nodes" && (
                <tr>
                  <th style={{ paddingLeft: 20, width: "30%" }}>Name</th>
                  <th style={{ width: "20%" }}>Status</th>
                  <th style={{ width: "20%" }}>Roles</th>
                  <th style={{ width: "15%" }}>Version</th>
                  <th style={{ width: "15%" }}>Age</th>
                </tr>
              )}
            </thead>
            <tbody>
              {renderTable()}
            </tbody>
          </table>
        </div>
      </div>
      
      <AlertModal
        isOpen={alertInfo !== null}
        title={alertInfo?.title || ""}
        message={alertInfo?.message || ""}
        danger={alertInfo?.danger}
        onConfirm={() => setAlertInfo(null)}
      />
    </>
  );
}
