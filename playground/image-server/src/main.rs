use axum::{
    extract::Path,
    http::{HeaderValue, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Router,
};
use std::path::PathBuf;
use tokio::time::{sleep, Duration};
use tower_http::cors::CorsLayer;

const DELAY_MS: u64 = 200;

fn images_dir() -> PathBuf {
    // Resolve relative to the executable's Cargo.toml location
    let manifest = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    manifest.join("images")
}

async fn serve_image(Path(filename): Path<String>) -> Response {
    // Simulate network latency
    sleep(Duration::from_millis(DELAY_MS)).await;

    let path = images_dir().join(&filename);

    match tokio::fs::read(&path).await {
        Ok(data) => {
            let content_type = if filename.ends_with(".png") {
                "image/png"
            } else {
                "image/jpeg"
            };

            (
                StatusCode::OK,
                [
                    ("content-type", HeaderValue::from_static(content_type)),
                    (
                        "cache-control",
                        HeaderValue::from_static("no-store"),
                    ),
                ],
                data,
            )
                .into_response()
        }
        Err(_) => StatusCode::NOT_FOUND.into_response(),
    }
}

#[tokio::main]
async fn main() {
    let cors = CorsLayer::permissive();

    let app = Router::new()
        .route("/images/:filename", get(serve_image))
        .layer(cors);

    let addr = "127.0.0.1:3456";
    println!("Image server running at http://{addr}");
    println!("Each image has {DELAY_MS}ms simulated delay");

    let listener = tokio::net::TcpListener::bind(addr).await.unwrap();
    axum::serve(listener, app).await.unwrap();
}
