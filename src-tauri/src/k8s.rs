use kube::{Client, api::{Api, ListParams, DeleteParams, LogParams, Patch, PatchParams}};
use serde::{Deserialize, Serialize};
use k8s_openapi::api::apps::v1::Deployment;
use k8s_openapi::api::core::v1::{Pod, Service, Node};

// ── Kubernetes Info ─────────────────────────────────────────────────────────────

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct KubePodInfo {
    pub name: String,
    pub namespace: String,
    pub status: String,
    pub node: String,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct KubeDeploymentInfo {
    pub name: String,
    pub namespace: String,
    pub ready_replicas: i32,
    pub replicas: i32,
    pub age: String,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct KubeServiceInfo {
    pub name: String,
    pub namespace: String,
    pub type_: String,
    pub cluster_ip: String,
    pub ports: String,
    pub age: String,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct KubeNodeInfo {
    pub name: String,
    pub status: String,
    pub roles: String,
    pub version: String,
    pub age: String,
}


#[tauri::command]
pub async fn list_k8s_pods() -> Result<Vec<KubePodInfo>, String> {
    let client = Client::try_default().await.map_err(|e| e.to_string())?;
    let pods: Api<Pod> = Api::all(client);
    let lp = ListParams::default();
    let pod_list = pods.list(&lp).await.map_err(|e| e.to_string())?;
    
    let mut result = Vec::new();
    for p in pod_list {
        let name = p.metadata.name.clone().unwrap_or_default();
        let namespace = p.metadata.namespace.clone().unwrap_or_default();
        let mut status = if let Some(st) = p.status {
            st.phase.unwrap_or_default()
        } else {
            "Unknown".to_string()
        };
        
        if p.metadata.deletion_timestamp.is_some() {
            status = "Terminating".to_string();
        }
        
        let node = p.spec.and_then(|s| s.node_name).unwrap_or_default();
        result.push(KubePodInfo {
            name, namespace, status, node
        });
    }
    Ok(result)
}

#[tauri::command]
pub async fn delete_k8s_pod(name: String, namespace: String) -> Result<(), String> {
    let client = Client::try_default().await.map_err(|e| e.to_string())?;
    let pods: Api<Pod> = Api::namespaced(client, &namespace);
    let dp = DeleteParams::default();
    pods.delete(&name, &dp).await.map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn stream_k8s_logs(name: String, namespace: String, on_log: tauri::ipc::Channel<String>) -> Result<(), String> {
    let client = Client::try_default().await.map_err(|e| e.to_string())?;
    let pods: Api<Pod> = Api::namespaced(client, &namespace);
    let mut lp = LogParams::default();
    lp.follow = true;
    lp.tail_lines = Some(500);
    
    let mut logs = pods.log_stream(&name, &lp).await.map_err(|e| e.to_string())?;
    
    tauri::async_runtime::spawn(async move {
        use futures_util::AsyncBufReadExt;
        use futures_util::StreamExt;
        let mut lines = logs.lines();
        while let Some(line) = lines.next().await {
            if let Ok(l) = line {
                let _ = on_log.send(l + "\r\n");
            }
        }
    });
    
    Ok(())
}

fn calculate_age(creation_timestamp: Option<k8s_openapi::apimachinery::pkg::apis::meta::v1::Time>) -> String {
    if let Some(t) = creation_timestamp {
        let created_secs = t.0.as_second();
        if created_secs >= 0 {
            let created_secs = created_secs as u64;
            let now_secs = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap_or_default()
                .as_secs();
            
            if now_secs >= created_secs {
                let diff = now_secs - created_secs;
                let days = diff / 86400;
                let hours = (diff % 86400) / 3600;
                let mins = (diff % 3600) / 60;
                let secs = diff % 60;
                
                if days > 0 {
                    return format!("{}d", days);
                } else if hours > 0 {
                    return format!("{}h", hours);
                } else if mins > 0 {
                    return format!("{}m", mins);
                } else {
                    return format!("{}s", secs);
                }
            }
        }
    }
    "Unknown".to_string()
}

#[tauri::command]
pub async fn list_k8s_deployments() -> Result<Vec<KubeDeploymentInfo>, String> {
    let client = Client::try_default().await.map_err(|e| e.to_string())?;
    let deployments: Api<Deployment> = Api::all(client);
    let lp = ListParams::default();
    let dep_list = deployments.list(&lp).await.map_err(|e| e.to_string())?;
    
    let mut result = Vec::new();
    for d in dep_list {
        let name = d.metadata.name.clone().unwrap_or_default();
        let namespace = d.metadata.namespace.clone().unwrap_or_default();
        let age = calculate_age(d.metadata.creation_timestamp);
        
        let mut ready_replicas = 0;
        let mut replicas = 0;
        if let Some(status) = d.status {
            ready_replicas = status.ready_replicas.unwrap_or(0);
            replicas = status.replicas.unwrap_or(0);
        }
        
        result.push(KubeDeploymentInfo {
            name, namespace, ready_replicas, replicas, age
        });
    }
    Ok(result)
}

#[tauri::command]
pub async fn list_k8s_services() -> Result<Vec<KubeServiceInfo>, String> {
    let client = Client::try_default().await.map_err(|e| e.to_string())?;
    let services: Api<Service> = Api::all(client);
    let lp = ListParams::default();
    let svc_list = services.list(&lp).await.map_err(|e| e.to_string())?;
    
    let mut result = Vec::new();
    for s in svc_list {
        let name = s.metadata.name.clone().unwrap_or_default();
        let namespace = s.metadata.namespace.clone().unwrap_or_default();
        let age = calculate_age(s.metadata.creation_timestamp);
        
        let mut type_ = "Unknown".to_string();
        let mut cluster_ip = "None".to_string();
        let mut ports_str = String::new();
        
        if let Some(spec) = s.spec {
            type_ = spec.type_.unwrap_or_else(|| "ClusterIP".to_string());
            cluster_ip = spec.cluster_ip.unwrap_or_else(|| "None".to_string());
            if let Some(ports) = spec.ports {
                let port_strings: Vec<String> = ports.into_iter().map(|p| {
                    if let Some(node_port) = p.node_port {
                        format!("{}:{}/{}", p.port, node_port, p.protocol.unwrap_or_else(|| "TCP".to_string()))
                    } else {
                        format!("{}/{}", p.port, p.protocol.unwrap_or_else(|| "TCP".to_string()))
                    }
                }).collect();
                ports_str = port_strings.join(", ");
            }
        }
        
        result.push(KubeServiceInfo {
            name, namespace, type_, cluster_ip, ports: ports_str, age
        });
    }
    Ok(result)
}

#[tauri::command]
pub async fn list_k8s_nodes() -> Result<Vec<KubeNodeInfo>, String> {
    let client = Client::try_default().await.map_err(|e| e.to_string())?;
    let nodes: Api<Node> = Api::all(client);
    let lp = ListParams::default();
    let node_list = nodes.list(&lp).await.map_err(|e| e.to_string())?;
    
    let mut result = Vec::new();
    for n in node_list {
        let name = n.metadata.name.clone().unwrap_or_default();
        let age = calculate_age(n.metadata.creation_timestamp);
        
        let mut status = "Unknown".to_string();
        if let Some(node_status) = &n.status {
            if let Some(conditions) = &node_status.conditions {
                for c in conditions {
                    if c.type_ == "Ready" {
                        status = if c.status == "True" { "Ready".to_string() } else { "NotReady".to_string() };
                        break;
                    }
                }
            }
        }
        
        let mut roles_vec = Vec::new();
        if let Some(labels) = &n.metadata.labels {
            for k in labels.keys() {
                if k.starts_with("node-role.kubernetes.io/") {
                    let role = k.trim_start_matches("node-role.kubernetes.io/");
                    roles_vec.push(role.to_string());
                }
            }
        }
        let roles = if roles_vec.is_empty() { "<none>".to_string() } else { roles_vec.join(",") };
        
        let version = if let Some(node_status) = &n.status {
            if let Some(node_info) = &node_status.node_info {
                node_info.kubelet_version.clone()
            } else {
                "Unknown".to_string()
            }
        } else {
            "Unknown".to_string()
        };
        
        result.push(KubeNodeInfo {
            name, status, roles, version, age
        });
    }
    Ok(result)
}

#[tauri::command]
pub async fn scale_k8s_deployment(name: String, namespace: String, replicas: i32) -> Result<(), String> {
    let client = Client::try_default().await.map_err(|e| e.to_string())?;
    let deployments: Api<Deployment> = Api::namespaced(client, &namespace);
    
    let patch = serde_json::json!({
        "spec": {
            "replicas": replicas
        }
    });
    let pp = PatchParams::default();
    deployments.patch(&name, &pp, &Patch::Merge(&patch)).await.map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn restart_k8s_deployment(name: String, namespace: String) -> Result<(), String> {
    let client = Client::try_default().await.map_err(|e| e.to_string())?;
    let deployments: Api<Deployment> = Api::namespaced(client, &namespace);
    
    // We can't easily use chrono because we disabled it to fix compilation.
    // Instead, we can use std::time::SystemTime.
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_secs()
        .to_string();
        
    let patch = serde_json::json!({
        "spec": {
            "template": {
                "metadata": {
                    "annotations": {
                        "kubectl.kubernetes.io/restartedAt": now
                    }
                }
            }
        }
    });
    
    let pp = PatchParams::default();
    deployments.patch(&name, &pp, &Patch::Merge(&patch)).await.map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn delete_k8s_deployment(name: String, namespace: String) -> Result<(), String> {
    let client = Client::try_default().await.map_err(|e| e.to_string())?;
    let deployments: Api<Deployment> = Api::namespaced(client, &namespace);
    let dp = DeleteParams::default();
    deployments.delete(&name, &dp).await.map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn get_k8s_deployment_yaml(name: String, namespace: String) -> Result<String, String> {
    let client = Client::try_default().await.map_err(|e| e.to_string())?;
    let deployments: Api<Deployment> = Api::namespaced(client, &namespace);
    let mut dep = deployments.get(&name).await.map_err(|e| e.to_string())?;
    
    // Clean up managed fields to make it editable
    dep.metadata.managed_fields = None;
    dep.metadata.resource_version = None;
    dep.metadata.uid = None;
    dep.metadata.creation_timestamp = None;
    dep.metadata.generation = None;
    if let Some(annotations) = &mut dep.metadata.annotations {
        annotations.remove("kubectl.kubernetes.io/last-applied-configuration");
    }
    dep.status = None;
    
    serde_yaml::to_string(&dep).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn apply_k8s_deployment_yaml(namespace: String, yaml_str: String) -> Result<(), String> {
    let client = Client::try_default().await.map_err(|e| e.to_string())?;
    let deployments: Api<Deployment> = Api::namespaced(client, &namespace);
    
    let dep: Deployment = serde_yaml::from_str(&yaml_str).map_err(|e| format!("Invalid YAML: {}", e))?;
    let name = dep.metadata.name.clone().ok_or_else(|| "Deployment must have a name".to_string())?;
    
    use kube::api::PostParams;
    let pp = PostParams::default();
    deployments.replace(&name, &pp, &dep).await.map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn delete_k8s_service(name: String, namespace: String) -> Result<(), String> {
    let client = Client::try_default().await.map_err(|e| e.to_string())?;
    let services: Api<Service> = Api::namespaced(client, &namespace);
    let dp = DeleteParams::default();
    services.delete(&name, &dp).await.map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn get_k8s_service_yaml(name: String, namespace: String) -> Result<String, String> {
    let client = Client::try_default().await.map_err(|e| e.to_string())?;
    let services: Api<Service> = Api::namespaced(client, &namespace);
    let mut svc = services.get(&name).await.map_err(|e| e.to_string())?;
    
    svc.metadata.managed_fields = None;
    svc.metadata.resource_version = None;
    svc.metadata.uid = None;
    svc.metadata.creation_timestamp = None;
    svc.metadata.generation = None;
    if let Some(annotations) = &mut svc.metadata.annotations {
        annotations.remove("kubectl.kubernetes.io/last-applied-configuration");
    }
    svc.status = None;
    
    serde_yaml::to_string(&svc).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn apply_k8s_service_yaml(namespace: String, yaml_str: String) -> Result<(), String> {
    let client = Client::try_default().await.map_err(|e| e.to_string())?;
    let services: Api<Service> = Api::namespaced(client, &namespace);
    
    let svc: Service = serde_yaml::from_str(&yaml_str).map_err(|e| format!("Invalid YAML: {}", e))?;
    let name = svc.metadata.name.clone().ok_or_else(|| "Service must have a name".to_string())?;
    
    use kube::api::PostParams;
    let pp = PostParams::default();
    services.replace(&name, &pp, &svc).await.map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn get_k8s_node_yaml(name: String) -> Result<String, String> {
    let client = Client::try_default().await.map_err(|e| e.to_string())?;
    let nodes: Api<Node> = Api::all(client);
    let mut node = nodes.get(&name).await.map_err(|e| e.to_string())?;
    
    node.metadata.managed_fields = None;
    node.metadata.resource_version = None;
    node.metadata.uid = None;
    node.metadata.creation_timestamp = None;
    node.metadata.generation = None;
    if let Some(annotations) = &mut node.metadata.annotations {
        annotations.remove("kubectl.kubernetes.io/last-applied-configuration");
    }
    
    serde_yaml::to_string(&node).map_err(|e| e.to_string())
}
