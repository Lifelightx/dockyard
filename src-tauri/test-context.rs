use bollard::Docker;
#[tokio::main]
async fn main() {
    let docker = Docker::connect_with_local_defaults().unwrap();
    match docker.version().await {
        Ok(v) => println!("Connected! Version: {:?}", v.version),
        Err(e) => println!("Error: {:?}", e),
    }
}
