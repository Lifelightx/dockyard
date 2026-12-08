<div align="center">
  <img src="public/dockyard.png" alt="Dockyard Logo" width="100" />

  # Dockyard — Container Engine

  **A beautiful, cross-platform desktop GUI for Docker and Kubernetes.**  
  Built with [Tauri](https://tauri.app), [React](https://react.dev), and [Rust](https://www.rust-lang.org/).

  ![Version](https://img.shields.io/badge/version-1.0.0-green?style=flat-square)
  ![Platform](https://img.shields.io/badge/platform-Linux%20%7C%20macOS%20%7C%20Windows-lightgrey?style=flat-square)
  ![License](https://img.shields.io/badge/license-MIT-green?style=flat-square)
  ![Tauri](https://img.shields.io/badge/Tauri-v2-orange?style=flat-square)
</div>

---

## ✨ Features

- 🐳 **Docker Management** — List, start, stop, restart, and delete containers in real-time
- 🖼️ **Images** — Browse and manage Docker images
- 🌐 **Networks** — Inspect Docker networks
- 💾 **Volumes** — View and manage Docker volumes
- 🧩 **Compose** — Monitor Docker Compose projects and their services
- ☸️ **Kubernetes** — View and delete pods across namespaces with live status
- 📟 **Live Logs** — Stream container and pod logs in an embedded terminal
- 💻 **Exec Shell** — Open an interactive shell inside any running container
- 🔍 **Command Palette** — Quick-search containers with `Ctrl+K`
- 🎨 **Dark / Light Theme** — Beautiful, modern UI with theme toggle
- 🖥️ **Frameless Window** — Custom titlebar with drag, minimize, maximize, and close

---

## 📦 Installation

### Option 1 — Download a pre-built release (Recommended)

Go to the [**Releases**](../../releases) page and download the installer for your OS:

| OS | File | How to Install |
|---|---|---|
| **Linux (Debian/Ubuntu)** | `dockyard_x.x.x_amd64.deb` | `sudo dpkg -i dockyard_*.deb` |
| **Linux (Fedora/RHEL)** | `dockyard-x.x.x-1.x86_64.rpm` | `sudo rpm -i dockyard-*.rpm` |
| **Linux (Universal)** | `dockyard_x.x.x_amd64.AppImage` | `chmod +x dockyard_*.AppImage && ./dockyard_*.AppImage` |
| **macOS** | `dockyard_x.x.x_x64.dmg` | Open the `.dmg` and drag to Applications |
| **Windows** | `dockyard_x.x.x_x64-setup.exe` | Run the installer |

> **Note:** On Linux you must have Docker running (`systemctl start docker`) and optionally `kubectl` configured for Kubernetes features.

---

### Option 2 — Build from source

#### Prerequisites

Make sure you have the following installed:

- [Node.js](https://nodejs.org) v18+
- [Rust](https://rustup.rs) (stable toolchain)
- [Tauri CLI prerequisites](https://tauri.app/start/prerequisites/) for your OS

**Linux — additional system dependencies:**
```bash
sudo apt update
sudo apt install -y libwebkit2gtk-4.1-dev libssl-dev libgtk-3-dev \
  libayatana-appindicator3-dev librsvg2-dev
```

**macOS — Xcode Command Line Tools:**
```bash
xcode-select --install
```

**Windows:** Install [Microsoft C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) and [WebView2](https://developer.microsoft.com/en-us/microsoft-edge/webview2/).

---

#### Build Steps

```bash
# 1. Clone the repository
git clone https://github.com/your-username/dockyard.git
cd dockyard

# 2. Install Node dependencies
npm install

# 3. Run in development mode
npm run tauri dev

# 4. Build a production release
npm run tauri build
```

Built packages will be in:
```
src-tauri/target/release/bundle/
├── deb/        ← Linux .deb
├── rpm/        ← Linux .rpm
├── appimage/   ← Linux .AppImage
├── dmg/        ← macOS .dmg
└── msi/        ← Windows .msi
```

---

## 🚀 Usage

1. Make sure **Docker Desktop** (macOS/Windows) or the **Docker daemon** (Linux) is running
2. Launch **Dockyard**
3. For **Kubernetes** features, ensure `kubectl` is configured (`~/.kube/config` must exist)

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite |
| Backend | Rust, Tauri v2 |
| Docker API | [Bollard](https://github.com/fussybeaver/bollard) |
| Kubernetes API | [kube-rs](https://github.com/kube-rs/kube) |
| Terminal | [xterm.js](https://xtermjs.org) |
| Icons | [Lucide React](https://lucide.dev) |

---

## 🤝 Contributing

Pull requests are welcome! For major changes, please open an issue first.

```bash
# Fork the repo, then:
git checkout -b feature/my-feature
git commit -m "feat: add my feature"
git push origin feature/my-feature
# Open a Pull Request
```

---

## 📄 License

This project is licensed under the [MIT License](LICENSE).

---

<div align="center">
  Made with ❤️ using Tauri + Rust + React
</div>
