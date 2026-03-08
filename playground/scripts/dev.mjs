/**
 * 开发环境启动脚本
 *
 * 同时启动 image-server（Rust/Cargo）和 Vite 开发服务器，
 * 并在就绪后自动打开浏览器。退出时会优雅地清理所有子进程。
 */

import { spawn, execSync } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { platform } from "node:os";

// 模拟 CommonJS 的 __dirname（ESM 中不可直接使用）
const __dirname = dirname(fileURLToPath(import.meta.url));
// playground 根目录
const playgroundDir = resolve(__dirname, "..");
// image-server（Rust 项目）所在目录
const imageServerDir = resolve(playgroundDir, "image-server");

/** image-server 监听端口 */
const IMAGE_SERVER_PORT = 3456;
/** Vite 开发服务器地址 */
const VITE_URL = "http://localhost:5173";

/**
 * 根据当前操作系统调用对应命令打开浏览器
 * @param {string} url - 要打开的地址
 */
function openBrowser(url) {
  const os = platform();
  const cmd = os === "win32" ? "start" : os === "darwin" ? "open" : "xdg-open";
  spawn(cmd, [url], { stdio: "ignore", shell: os === "win32" });
}

/**
 * 终止占用指定端口的进程（通过 lsof 查找 PID）
 * @param {number} port - 目标端口号
 */
function killPort(port) {
  try {
    const pids = execSync(`lsof -ti :${port}`, { encoding: "utf-8" }).trim();
    if (pids) {
      execSync(`kill ${pids}`);
      console.log(`[dev] Killed existing process on port ${port}`);
    }
  } catch {
    // 该端口无进程占用，忽略
  }
}

/**
 * 查找当前 playground 目录下正在运行的 Vite 进程 PID
 * @returns {string|null} 匹配到的 PID 字符串，未找到则返回 null
 */
function findVitePids() {
  try {
    // 通过 ps + grep 匹配 playground 目录下的 vite 进程
    const output = execSync(
      `ps aux | grep '[v]ite' | grep '${playgroundDir}' | awk '{print $2}'`,
      { encoding: "utf-8" }
    ).trim();
    return output || null;
  } catch {
    return null;
  }
}

/** 终止已有的 Vite 开发服务器进程 */
function killVite() {
  const pids = findVitePids();
  if (pids) {
    execSync(`kill ${pids}`);
    console.log(`[dev] Killed existing Vite process`);
  }
}

// ========== 启动流程 ==========

// 第一步：清理残留进程，避免端口冲突
console.log("[dev] Cleaning up existing processes...");
killPort(IMAGE_SERVER_PORT);
killVite();

// 第二步：启动 image-server（通过 cargo run 编译并运行 Rust 服务）
console.log("[dev] Starting image-server...");
const imageServer = spawn("cargo", ["run"], {
  cwd: imageServerDir,
  stdio: "pipe", // 捕获输出以添加前缀标识
});

// 将 image-server 的标准输出/错误输出加上前缀后转发到主进程
imageServer.stdout.on("data", data => {
  process.stdout.write(`[image-server] ${data}`);
});

imageServer.stderr.on("data", data => {
  process.stderr.write(`[image-server] ${data}`);
});

imageServer.on("close", code => {
  if (code !== null && code !== 0) {
    console.error(`[image-server] Exited with code ${code}`);
  }
});

// 第三步：等待 image-server 就绪后再启动 Vite 开发服务器
setTimeout(() => {
  console.log("[dev] Starting Vite dev server...");
  const vite = spawn("npx", ["vite"], {
    cwd: playgroundDir,
    stdio: "inherit", // 直接继承主进程的 stdio
  });

  // 延迟 2 秒等待 Vite 绑定端口后自动打开浏览器
  setTimeout(() => {
    console.log(`[dev] Opening browser at ${VITE_URL}`);
    openBrowser(VITE_URL);
  }, 2000);

  // Vite 退出时同步终止 image-server 并退出主进程
  vite.on("close", code => {
    imageServer.kill();
    process.exit(code ?? 0);
  });
}, 2000);

// 捕获 Ctrl+C（SIGINT）和 SIGTERM 信号，确保子进程被正确清理
process.on("SIGINT", () => {
  console.log("\n[dev] Shutting down...");
  imageServer.kill();
  process.exit(0);
});

process.on("SIGTERM", () => {
  imageServer.kill();
  process.exit(0);
});
