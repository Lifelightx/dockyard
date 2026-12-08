use bollard::Docker;
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};
use tokio::io::AsyncWriteExt;
use crate::state::AppState;
use crate::docker_types::*;

pub async fn get_docker_client() -> Result<Docker, String> {
    let mut host_url = String::new();
    if let Ok(inspect) = tokio::process::Command::new("docker").env_remove("DOCKER_HOST").arg("context").arg("inspect").output().await {
        let json = String::from_utf8_lossy(&inspect.stdout);
        if let Ok(val) = serde_json::from_str::<serde_json::Value>(&json) {
            if let Some(endpoints) = val.get(0).and_then(|v| v.get("Endpoints")) {
                if let Some(docker_ep) = endpoints.get("docker") {
                    if let Some(host) = docker_ep.get("Host") {
                        if let Some(h) = host.as_str() {
                            host_url = h.to_string();
                        }
                    }
                }
            }
        }
    }
    
    if host_url.starts_with("unix://") {
        let path = host_url.trim_start_matches("unix://");
        Docker::connect_with_socket(path, 120, bollard::API_DEFAULT_VERSION).map_err(|e| e.to_string())
    } else if host_url.starts_with("tcp://") || host_url.starts_with("http://") {
        Docker::connect_with_http(&host_url, 120, bollard::API_DEFAULT_VERSION).map_err(|e| e.to_string())
    } else if !host_url.is_empty() {
        std::env::set_var("DOCKER_HOST", &host_url);
        Docker::connect_with_local_defaults().map_err(|e| e.to_string())
    } else {
        Docker::connect_with_socket_defaults().map_err(|e| e.to_string())
    }
}

// ── Container info ─────────────────────────────────────────────────────────────

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct ContainerInfo {
    pub id: String,
    pub name: String,
    pub image: String,
    pub state: String,
    pub status: String,
    pub project_name: Option<String>,
}

#[tauri::command]
pub async fn list_containers() -> Result<Vec<ContainerInfo>, String> {
    let docker = get_docker_client().await?;
    use bollard::query_parameters::ListContainersOptionsBuilder;
    let options = ListContainersOptionsBuilder::default().all(true).build();
    let containers = docker.list_containers(Some(options)).await.map_err(|e| e.to_string())?;
    let mut result = Vec::new();
    for container in containers {
        let id: String = container.id.unwrap_or_default().chars().take(12).collect();
        let name = container.names.unwrap_or_default().join(", ").replace("/", "");
        let image = container.image.unwrap_or_default();
        let state = container.state.map(|s| format!("{:?}", s).to_lowercase()).unwrap_or_else(|| "unknown".to_string());
        let status = container.status.unwrap_or_default();
        let project_name = container.labels.as_ref().and_then(|l| l.get("com.docker.compose.project").cloned());
        result.push(ContainerInfo { id, name, image, state, status, project_name });
    }
    Ok(result)
}

#[tauri::command]
pub async fn list_images() -> Result<Vec<ImageInfo>, String> {
    let docker = get_docker_client().await?;
    use bollard::query_parameters::ListImagesOptionsBuilder;
    let options = ListImagesOptionsBuilder::default().all(true).build();
    let images = docker.list_images(Some(options)).await.map_err(|e| e.to_string())?;
    
    let mut result = Vec::new();
    for img in images {
        let repo_tags = img.repo_tags.clone();
        let (repo, tag) = if !repo_tags.is_empty() && repo_tags[0] != "<none>:<none>" {
            let parts: Vec<&str> = repo_tags[0].split(':').collect();
            if parts.len() == 2 {
                (parts[0].to_string(), parts[1].to_string())
            } else {
                (repo_tags[0].clone(), "latest".to_string())
            }
        } else {
            ("<none>".to_string(), "<none>".to_string())
        };
        
        result.push(ImageInfo {
            id: img.id.chars().take(20).collect(), // Just truncate sha256:...
            repository: repo,
            tag: tag,
            size: img.size,
            created: img.created,
        });
    }
    Ok(result)
}

#[tauri::command]
pub async fn list_networks() -> Result<Vec<NetworkInfo>, String> {
    let docker = get_docker_client().await?;
    use bollard::query_parameters::ListNetworksOptionsBuilder;
    let options = ListNetworksOptionsBuilder::default().build();
    let networks = docker.list_networks(Some(options)).await.map_err(|e| e.to_string())?;
    
    let mut result = Vec::new();
    for net in networks {
        result.push(NetworkInfo {
            id: net.id.unwrap_or_default().chars().take(12).collect(),
            name: net.name.unwrap_or_default(),
            driver: net.driver.unwrap_or_default(),
            scope: net.scope.unwrap_or_default(),
        });
    }
    Ok(result)
}

#[tauri::command]
pub async fn list_volumes() -> Result<Vec<VolumeInfo>, String> {
    let docker = get_docker_client().await?;
    use bollard::query_parameters::ListVolumesOptionsBuilder;
    let options = ListVolumesOptionsBuilder::default().build();
    let response = docker.list_volumes(Some(options)).await.map_err(|e| e.to_string())?;
    
    let mut result = Vec::new();
    if let Some(volumes) = response.volumes {
        for vol in volumes {
            result.push(VolumeInfo {
                name: vol.name,
                driver: vol.driver,
                mountpoint: vol.mountpoint,
            });
        }
    }
    Ok(result)
}

#[tauri::command]
pub async fn list_compose_projects() -> Result<Vec<ComposeProjectInfo>, String> {
    use std::collections::HashMap;
    let docker = get_docker_client().await?;
    use bollard::query_parameters::ListContainersOptionsBuilder;
    let options = ListContainersOptionsBuilder::default().all(true).build();
    let containers = docker.list_containers(Some(options)).await.map_err(|e| e.to_string())?;
    
    let mut projects: HashMap<String, ComposeProjectInfo> = HashMap::new();
    
    for c in containers {
        if let Some(labels) = c.labels {
            if let Some(proj_name) = labels.get("com.docker.compose.project") {
                let is_running = c.state.map(|s| format!("{:?}", s).to_lowercase()).unwrap_or_default() == "running";
                let entry = projects.entry(proj_name.clone()).or_insert_with(|| ComposeProjectInfo {
                    name: proj_name.clone(),
                    container_count: 0,
                    running_count: 0,
                    status: String::new(),
                    config_files: labels.get("com.docker.compose.project.config_files").cloned().unwrap_or_default(),
                    working_dir: labels.get("com.docker.compose.project.working_dir").cloned().unwrap_or_default(),
                });
                
                entry.container_count += 1;
                if is_running {
                    entry.running_count += 1;
                }
            }
        }
    }
    
    let mut result: Vec<ComposeProjectInfo> = projects.into_values().collect();
    for p in &mut result {
        if p.running_count == p.container_count {
            p.status = "Running".to_string();
        } else if p.running_count > 0 {
            p.status = format!("Partially Running ({}/{})", p.running_count, p.container_count);
        } else {
            p.status = "Stopped".to_string();
        }
    }
    result.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(result)
}

#[tauri::command]
pub async fn manage_compose_project(name: String, action: String, working_dir: String, config_files: String) -> Result<String, String> {
    let mut cmd = tokio::process::Command::new("docker");
    cmd.arg("compose");

    if !working_dir.is_empty() {
        cmd.current_dir(&working_dir);
        cmd.arg("--project-directory").arg(&working_dir);
    }
    if !config_files.is_empty() {
        for f in config_files.split(',') {
            if !f.trim().is_empty() {
                cmd.arg("-f").arg(f.trim());
            }
        }
    } else {
        cmd.arg("-p").arg(&name);
    }

    cmd.arg(&action);

    if action == "up" {
        cmd.arg("-d");
    }

    let output = cmd.output().await.map_err(|e| e.to_string())?;

    if output.status.success() {
        Ok(String::from_utf8_lossy(&output.stdout).to_string())
    } else {
        Err(String::from_utf8_lossy(&output.stderr).to_string())
    }
}

#[tauri::command]
pub async fn start_container(id: String) -> Result<(), String> {
    let docker = get_docker_client().await?;
    docker.start_container(&id, None::<bollard::query_parameters::StartContainerOptions>).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn stop_container(id: String) -> Result<(), String> {
    let docker = get_docker_client().await?;
    docker.stop_container(&id, None).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn restart_container(id: String) -> Result<(), String> {
    let docker = get_docker_client().await?;
    docker.restart_container(&id, None).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn delete_container(id: String) -> Result<(), String> {
    let docker = get_docker_client().await?;
    docker.remove_container(&id, Some(bollard::query_parameters::RemoveContainerOptions {
        force: true,
        ..Default::default()
    })).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_container_details(id: String) -> Result<serde_json::Value, String> {
    let docker = get_docker_client().await?;

    let inspect = docker.inspect_container(&id, None).await.map_err(|e| e.to_string())?;

    use bollard::query_parameters::StatsOptionsBuilder;
    let mut stats_stream = docker.stats(&id, Some(StatsOptionsBuilder::default().stream(false).build()));
    let stats = if let Some(Ok(s)) = stats_stream.next().await {
        Some(s)
    } else {
        None
    };

    Ok(serde_json::json!({
        "inspect": inspect,
        "stats": stats
    }))
}

#[tauri::command]
pub async fn get_image_history(id: String) -> Result<serde_json::Value, String> {
    let docker = get_docker_client().await?;
    let history = docker.image_history(&id).await.map_err(|e| e.to_string())?;
    Ok(serde_json::to_value(history).unwrap())
}

#[tauri::command]
pub async fn run_image(image: String) -> Result<String, String> {
    let docker = get_docker_client().await?;
    
    
    let config = bollard::models::ContainerCreateBody {
        image: Some(image),
        ..Default::default()
    };
    
    let container = docker.create_container(None::<bollard::query_parameters::CreateContainerOptions>, config).await.map_err(|e| e.to_string())?;
    
    docker.start_container(&container.id, None::<bollard::query_parameters::StartContainerOptions>).await.map_err(|e| e.to_string())?;
    
    Ok(container.id)
}

#[tauri::command]
pub async fn stream_logs(id: String, on_log: tauri::ipc::Channel<String>) -> Result<(), String> {
    use bollard::query_parameters::LogsOptionsBuilder;
    let docker = get_docker_client().await?;
    // We set follow(true) to stream live logs
    let options = LogsOptionsBuilder::default().stdout(true).stderr(true).tail("200").timestamps(true).follow(true).build();
    let mut stream = docker.logs(&id, Some(options));

    tauri::async_runtime::spawn(async move {
        while let Some(result) = stream.next().await {
            if let Ok(log_output) = result {
                let _ = on_log.send(log_output.to_string());
            }
        }
    });

    Ok(())
}

#[tauri::command]
pub async fn exec_start(
    id: String,
    on_output: tauri::ipc::Channel<String>,
    state: tauri::State<'_, AppState>,
) -> Result<(), String> {
    use bollard::exec::{CreateExecOptions, StartExecOptions, StartExecResults};

    let docker = get_docker_client().await?;

    // Create exec instance – interactive shell
    let exec = docker
        .create_exec(
            &id,
            CreateExecOptions {
                attach_stdin: Some(true),
                attach_stdout: Some(true),
                attach_stderr: Some(true),
                tty: Some(true),
                cmd: Some(vec!["/bin/sh"]),
                ..Default::default()
            },
        )
        .await
        .map_err(|e| e.to_string())?;

    // Start exec and get I/O handles
    let StartExecResults::Attached { mut output, mut input } = docker
        .start_exec(
            &exec.id,
            Some(StartExecOptions {
                detach: false,
                tty: true,
                ..Default::default()
            }),
        )
        .await
        .map_err(|e| e.to_string())?
    else {
        return Err("Exec returned detached mode unexpectedly".into());
    };

    // Set up an mpsc channel so `exec_input` can push bytes into stdin
    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel::<Vec<u8>>();
    {
        let mut exec_state = state.exec.lock().await;
        exec_state.stdin_tx = Some(tx);
    }

    // Pump stdin channel → Docker exec stdin
    tauri::async_runtime::spawn(async move {
        while let Some(bytes) = rx.recv().await {
            if input.write_all(&bytes).await.is_err() {
                break;
            }
        }
    });

    // Stream Docker exec output → frontend channel
    let exec_arc = state.exec.clone();
    tauri::async_runtime::spawn(async move {
        while let Some(result) = output.next().await {
            match result {
                Ok(log) => {
                    let _ = on_output.send(log.to_string());
                }
                Err(_) => break,
            }
        }
        // Session ended – clear stdin sender
        let mut s = exec_arc.lock().await;
        s.stdin_tx = None;
    });

    Ok(())
}

#[tauri::command]
pub async fn exec_input(data: String, state: tauri::State<'_, AppState>) -> Result<(), String> {
    let exec_state = state.exec.lock().await;
    if let Some(tx) = &exec_state.stdin_tx {
        tx.send(data.into_bytes()).map_err(|e| e.to_string())?;
        Ok(())
    } else {
        Err("No active exec session".into())
    }
}

// ── Docker event listener ──────────────────────────────────────────────────────

pub fn start_docker_event_listener(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        loop {
            let docker = match get_docker_client().await {
                Ok(d) => d,
                Err(e) => {
                    eprintln!("Docker connection error: {}", e);
                    tokio::time::sleep(tokio::time::Duration::from_secs(5)).await;
                    continue;
                }
            };
            let mut stream = docker.events(None);
            while let Some(event_result) = stream.next().await {
                match event_result {
                    Ok(event) => {
                        let event_type = event.typ.map(|t| format!("{:?}", t).to_lowercase()).unwrap_or_default();
                        if event_type == "container" {
                            let action = event.action.unwrap_or_default();
                            let meaningful = matches!(action.as_str(), "start" | "stop" | "die" | "kill" | "pause" | "unpause" | "create" | "destroy" | "rename" | "restart");
                            if meaningful {
                                let _ = app.emit("docker-event", action);
                            }
                        }
                    }
                    Err(e) => {
                        eprintln!("Docker event stream error: {}", e);
                        break;
                    }
                }
            }
            tokio::time::sleep(tokio::time::Duration::from_secs(2)).await;
        }
    });
}

