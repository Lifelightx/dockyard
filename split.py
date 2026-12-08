import re

with open("src-tauri/src/lib.rs", "r") as f:
    content = f.read()

def extract_block(text, start_marker, end_marker=None):
    if end_marker:
        start_idx = text.find(start_marker)
        if start_idx == -1: return "", text
        end_idx = text.find(end_marker, start_idx)
        if end_idx == -1: end_idx = len(text)
        block = text[start_idx:end_idx]
        text = text[:start_idx] + text[end_idx:]
        return block, text
    else:
        # Extract from start_marker to next start_marker (// ──)
        start_idx = text.find(start_marker)
        if start_idx == -1: return "", text
        end_idx = text.find("// ──", start_idx + len(start_marker))
        if end_idx == -1: end_idx = text.find("#[cfg_attr", start_idx)
        if end_idx == -1: end_idx = len(text)
        block = text[start_idx:end_idx]
        text = text[:start_idx] + text[end_idx:]
        return block, text

# Extract state
state_block, content = extract_block(content, "// ── Managed state for exec stdin")
system_info, content = extract_block(content, "// ── System Info")
container_info, content = extract_block(content, "// ── Container info")
k8s_info, content = extract_block(content, "// ── Kubernetes Info")

# Extract commands
# Commands are all under "// ── Commands" until "// ── Docker event listener"
cmds_block, content = extract_block(content, "// ── Commands", "// ── Docker event listener")

# Split commands into docker, k8s, system
docker_cmds = []
k8s_cmds = []
system_cmds = []

# Regex to find all #[tauri::command] blocks
cmd_pattern = re.compile(r'#\[tauri::command\]\nasync fn ([a-z0-9_]+)[^{]*\{.*?\n}\n', re.DOTALL)
for m in cmd_pattern.finditer(cmds_block):
    fn_name = m.group(1)
    func_code = m.group(0)
    
    # Make the function public
    func_code = func_code.replace("async fn " + fn_name, "pub async fn " + fn_name)

    if fn_name in ["get_system_info", "get_docker_usage"]:
        system_cmds.append(func_code)
    elif fn_name in ["list_k8s_pods", "delete_k8s_pod", "stream_k8s_logs"]:
        k8s_cmds.append(func_code)
    else:
        docker_cmds.append(func_code)

# Extract event listener
event_block, content = extract_block(content, "// ── Docker event listener", "// ── Entry point")
event_block = event_block.replace("fn start_docker_event_listener", "pub fn start_docker_event_listener")

# Construct files
state_rs = """use std::sync::Arc;
use tokio::sync::Mutex;

""" + state_block.replace("struct ExecState", "pub struct ExecState") \
               .replace("stdin_tx:", "pub stdin_tx:") \
               .replace("struct AppState", "pub struct AppState") \
               .replace("exec:", "pub exec:")

system_rs = """use bollard::Docker;
use serde::{Deserialize, Serialize};
use futures_util::StreamExt;

""" + system_info + "\n" + "\n".join(system_cmds)

k8s_rs = """use kube::{Client, api::{Api, ListParams, DeleteParams, LogParams}};
use k8s_openapi::api::core::v1::Pod;
use serde::{Deserialize, Serialize};

""" + k8s_info + "\n" + "\n".join(k8s_cmds)

docker_rs = """use bollard::Docker;
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};
use tokio::io::AsyncWriteExt;
use crate::state::AppState;
use crate::docker_types::*;

""" + container_info + "\n" + "\n".join(docker_cmds) + "\n" + event_block

lib_rs = """pub mod docker_types;
pub mod state;
pub mod system;
pub mod k8s;
pub mod docker;

use state::AppState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            system::get_system_info,
            system::get_docker_usage,
            docker::list_containers,
            docker::start_container,
            docker::stop_container,
            docker::restart_container,
            docker::delete_container,
            docker::stream_logs,
            docker::get_container_details,
            docker::list_images,
            docker::get_image_history,
            docker::run_image,
            docker::list_networks,
            docker::list_volumes,
            docker::list_compose_projects,
            docker::manage_compose_project,
            docker::exec_start,
            docker::exec_input,
            k8s::list_k8s_pods,
            k8s::delete_k8s_pod,
            k8s::stream_k8s_logs,
        ])
        .setup(|app| {
            docker::start_docker_event_listener(app.handle().clone());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
"""

with open("src-tauri/src/state.rs", "w") as f: f.write(state_rs)
with open("src-tauri/src/system.rs", "w") as f: f.write(system_rs)
with open("src-tauri/src/k8s.rs", "w") as f: f.write(k8s_rs)
with open("src-tauri/src/docker.rs", "w") as f: f.write(docker_rs)
with open("src-tauri/src/lib.rs", "w") as f: f.write(lib_rs)

print("Done refactoring!")
