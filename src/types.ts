export interface Container {
  id: string;
  name: string;
  image: string;
  state: string;
  status: string;
  project_name?: string;
}

export interface ImageInfo {
  id: string;
  repository: string;
  tag: string;
  size: number;
  created: number;
}

export interface NetworkInfo {
  id: string;
  name: string;
  driver: string;
  scope: string;
}

export interface VolumeInfo {
  name: string;
  driver: string;
  mountpoint: string;
}

export interface ComposeProjectInfo {
  name: string;
  container_count: number;
  running_count: number;
  status: string;
  config_files: string;
  working_dir: string;
}

export interface SystemInfoPayload {
  ncpu: number;
  mem_total: number;
  os_type: string;
  server_version: string;
}

export interface DockerUsagePayload {
  cpu_percent: number;
  mem_usage_bytes: number;
}

export interface KubeDeploymentInfo {
  name: string;
  namespace: string;
  ready_replicas: number;
  replicas: number;
  age: string;
}

export interface KubeServiceInfo {
  name: string;
  namespace: string;
  type_: string;
  cluster_ip: string;
  ports: string;
  age: string;
}

export interface KubeNodeInfo {
  name: string;
  status: string;
  roles: string;
  version: string;
  age: string;
}
