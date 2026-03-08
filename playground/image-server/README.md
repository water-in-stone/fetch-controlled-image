# image-server

用于 FetchControlledImage Playground 的本地图片静态服务器，基于 Rust + [axum](https://github.com/tokio-rs/axum) 构建。

## 作用

为 Playground 前端提供带有**模拟网络延迟**的图片下载服务，用于对比测试 `FetchControlledImage` 组件与原生 `<img>` 标签在并发加载场景下的表现差异。

核心特性：

- **模拟网络延迟**：每个图片请求固定延迟 200ms（通过 `tokio::time::sleep` 实现），模拟真实网络环境
- **CORS 全开放**：允许来自任意域的跨域请求，方便本地前端开发调试
- **禁用缓存**：响应头设置 `cache-control: no-store`，确保每次测试都会真正发起网络请求

## 启动

```bash
# 需要先安装 Rust: https://rustup.rs
cd playground/image-server
cargo run
```

服务启动后监听 `http://127.0.0.1:3456`。

## API

```
GET /images/{filename}
```

从 `images/` 目录读取对应文件并返回，响应延迟 200ms。

示例：

```bash
# 请求一张图片（约 200ms 后返回）
curl http://127.0.0.1:3456/images/3.jpg
```

## 图片资源

`images/` 目录下包含 100 张从 [picsum.photos](https://picsum.photos) 预下载的 300×200 JPEG 图片，文件名为 `{id}.jpg`（id = 3, 6, 9, ..., 300）。

## 技术栈

- [axum](https://github.com/tokio-rs/axum) — Web 框架
- [tokio](https://tokio.rs) — 异步运行时
- [tower-http](https://github.com/tower-rs/tower-http) — CORS 中间件
