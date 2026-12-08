use bollard::Docker;
use bollard::container::StatsOptions;
use futures_util::StreamExt;

#[tokio::main]
async fn main() {
    let docker = Docker::connect_with_socket_defaults().unwrap();
    let options = Some(StatsOptions { stream: false, ..Default::default() });
    
    // get list of containers
    let containers = docker.list_containers::<String>(None).await.unwrap();
    let mut total_mem = 0;
    
    for c in containers {
        if let Some(id) = c.id {
            if let Some(Ok(stats)) = docker.stats(&id, options).next().await {
                if let Some(mem) = stats.memory_stats.usage {
                    total_mem += mem;
                }
            }
        }
    }
    println!("Total mem: {}", total_mem);
}
