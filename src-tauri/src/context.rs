use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct ContextInfo {
    pub name: String,
    pub is_active: bool,
    pub cluster_type: String, // "docker" or "kubernetes"
}

#[tauri::command]
pub async fn list_contexts() -> Result<Vec<ContextInfo>, String> {
    let mut results = Vec::new();

    // Kubernetes Contexts
    if let Ok(output) = tokio::process::Command::new("kubectl").arg("config").arg("get-contexts").arg("-o").arg("name").output().await {
        if let Ok(current_output) = tokio::process::Command::new("kubectl").arg("config").arg("current-context").output().await {
            let current = String::from_utf8_lossy(&current_output.stdout).trim().to_string();
            let all = String::from_utf8_lossy(&output.stdout);
            for line in all.lines() {
                let name = line.trim();
                if !name.is_empty() {
                    results.push(ContextInfo {
                        name: name.to_string(),
                        is_active: name == current,
                        cluster_type: "kubernetes".to_string(),
                    });
                }
            }
        }
    }

    // Docker Contexts
    if let Ok(output) = tokio::process::Command::new("docker").env_remove("DOCKER_HOST").arg("context").arg("ls").arg("--format").arg("{{.Name}}|{{.Current}}").output().await {
        let all = String::from_utf8_lossy(&output.stdout);
        for line in all.lines() {
            let parts: Vec<&str> = line.split('|').collect();
            if parts.len() >= 2 {
                let name = parts[0].trim();
                let is_active = parts[1].trim() == "true" || parts[1].trim() == "true*";
                if !name.is_empty() {
                    results.push(ContextInfo {
                        name: name.to_string(),
                        is_active,
                        cluster_type: "docker".to_string(),
                    });
                }
            }
        }
    }

    Ok(results)
}

#[tauri::command]
pub async fn use_context(name: String, cluster_type: String) -> Result<(), String> {
    if cluster_type == "kubernetes" {
        let output = tokio::process::Command::new("kubectl")
            .arg("config")
            .arg("use-context")
            .arg(&name)
            .output()
            .await
            .map_err(|e| e.to_string())?;
            
        if !output.status.success() {
            return Err(String::from_utf8_lossy(&output.stderr).to_string());
        }
    } else if cluster_type == "docker" {
        let output = tokio::process::Command::new("docker")
            .env_remove("DOCKER_HOST")
            .arg("context")
            .arg("use")
            .arg(&name)
            .output()
            .await
            .map_err(|e| e.to_string())?;
            
        if !output.status.success() {
            return Err(String::from_utf8_lossy(&output.stderr).to_string());
        }
    } else {
        return Err("Unknown cluster type".into());
    }
    
    Ok(())
}
