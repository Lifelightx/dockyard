pub mod docker_types;
pub mod state;
pub mod system;
pub mod k8s;
pub mod docker;
pub mod context;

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
            k8s::list_k8s_deployments,
            k8s::scale_k8s_deployment,
            k8s::restart_k8s_deployment,
            k8s::delete_k8s_deployment,
            k8s::get_k8s_deployment_yaml,
            k8s::apply_k8s_deployment_yaml,
            k8s::list_k8s_services,
            k8s::delete_k8s_service,
            k8s::get_k8s_service_yaml,
            k8s::apply_k8s_service_yaml,
            k8s::list_k8s_nodes,
            k8s::get_k8s_node_yaml,
            context::list_contexts,
            context::use_context,
        ])
        .setup(|app| {
            docker::start_docker_event_listener(app.handle().clone());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
