use bollard::Docker;
use serde::{Deserialize, Serialize};
use futures_util::StreamExt;

// ── System Info ─────────────────────────────────────────────────────────────

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct SystemInfoPayload {
    pub ncpu: i64,
    pub mem_total: i64,
    pub os_type: String,
    pub server_version: String,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct DockerUsagePayload {
    pub cpu_percent: f64,
    pub mem_usage_bytes: u64,
}


#[tauri::command]
pub async fn get_system_info() -> Result<SystemInfoPayload, String> {
    let docker = crate::docker::get_docker_client().await?;
    let info = docker.info().await.map_err(|e| e.to_string())?;
    
    Ok(SystemInfoPayload {
        ncpu: info.ncpu.unwrap_or(0) as i64,
        mem_total: info.mem_total.unwrap_or(0) as i64,
        os_type: info.os_type.unwrap_or_else(|| "Unknown".to_string()),
        server_version: info.server_version.unwrap_or_else(|| "Unknown".to_string()),
    })
}

#[tauri::command]
pub async fn get_docker_usage() -> Result<DockerUsagePayload, String> {
    let docker = crate::docker::get_docker_client().await?;
    
    use bollard::query_parameters::ListContainersOptionsBuilder;
    use std::collections::HashMap;
    let mut filters = HashMap::new();
    filters.insert("status", vec!["running"]);
    let options = ListContainersOptionsBuilder::default().all(true).filters(&filters).build();
    
    let containers = docker.list_containers(Some(options)).await.map_err(|e| e.to_string())?;
    
    let mut total_cpu = 0.0;
    let mut total_mem = 0;
    
    use bollard::query_parameters::StatsOptionsBuilder;
    
    for c in containers {
        if let Some(id) = c.id {
            let stats_options = StatsOptionsBuilder::default().stream(false).build();
            if let Some(Ok(stats)) = docker.stats(&id, Some(stats_options)).next().await {
                if let Some(mem_stats) = stats.memory_stats {
                    if let Some(mem) = mem_stats.usage {
                        total_mem += mem;
                    }
                }
                
                if let (Some(cpu_stats), Some(precpu_stats)) = (stats.cpu_stats, stats.precpu_stats) {
                    if let (Some(cpu_usage), Some(precpu_usage)) = (cpu_stats.cpu_usage, precpu_stats.cpu_usage) {
                        let cpu_delta = cpu_usage.total_usage.unwrap_or(0) as f64 - precpu_usage.total_usage.unwrap_or(0) as f64;
                        let system_delta = cpu_stats.system_cpu_usage.unwrap_or(0) as f64 - precpu_stats.system_cpu_usage.unwrap_or(0) as f64;
                        if system_delta > 0.0 && cpu_delta > 0.0 {
                            let online_cpus = cpu_stats.online_cpus.unwrap_or(1) as f64;
                            total_cpu += (cpu_delta / system_delta) * online_cpus * 100.0;
                        }
                    }
                }
            }
        }
    }
    
    Ok(DockerUsagePayload {
        cpu_percent: total_cpu,
        mem_usage_bytes: total_mem,
    })
}
