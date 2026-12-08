use std::sync::Arc;
use tokio::sync::Mutex;

// ── Managed state for exec stdin ──────────────────────────────────────────────

pub struct ExecState {
    /// Channel to forward keystrokes into the running exec session's stdin.
    pub stdin_tx: Option<tokio::sync::mpsc::UnboundedSender<Vec<u8>>>,
}

pub struct AppState {
    pub exec: Arc<Mutex<ExecState>>,
}

impl Default for AppState {
    fn default() -> Self {
        Self {
            exec: Arc::new(Mutex::new(ExecState { stdin_tx: None })),
        }
    }
}
