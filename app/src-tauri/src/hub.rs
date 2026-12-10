//! The local server: Drip's web pages, plus a WebSocket hub at /ws that the cooler
//! (NZXT CAM), the desktop world and this app all join. Every message a client sends
//! goes to all the others. Listens on 127.0.0.1 only.

use std::collections::HashMap;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};

use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::extract::State;
use axum::http::{HeaderMap, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::Router;
use futures_util::{SinkExt, StreamExt};
use tokio::sync::broadcast;
use tower_http::services::ServeDir;
use tower_http::set_header::SetResponseHeaderLayer;

/// "DRIP" on a phone keypad.
pub const PORT: u16 = 3747;

/// Pages allowed to join the hub besides the app's own (the GitHub Pages copy of the
/// faces can join too, so people who point CAM at it still get one shared Drip).
const ALLOWED_ORIGINS: &[&str] = &["https://rsaugusto97.github.io"];

/// Message types worth replaying to a client that joins late.
const REPLAY: &[&str] = &["world", "settings", "sys"];

#[derive(Clone)]
pub struct Hub {
    tx: broadcast::Sender<(u64, String)>,
    next_id: Arc<AtomicU64>,
    last: Arc<Mutex<HashMap<String, String>>>,
}

impl Hub {
    pub fn new() -> Self {
        let (tx, _) = broadcast::channel(512);
        Hub { tx, next_id: Arc::new(AtomicU64::new(1)), last: Arc::new(Mutex::new(HashMap::new())) }
    }

    /// Send a message from the app itself to every client.
    pub fn publish(&self, msg: String) {
        self.remember(&msg);
        let _ = self.tx.send((0, msg));
    }

    /// Everything that goes through the hub, for the app's own use (the tray's status).
    pub fn subscribe(&self) -> broadcast::Receiver<(u64, String)> {
        self.tx.subscribe()
    }

    fn remember(&self, msg: &str) {
        if let Some(t) = msg_type(msg) {
            if REPLAY.contains(&t.as_str()) {
                if let Ok(mut last) = self.last.lock() {
                    last.insert(t, msg.to_string());
                }
            }
        }
    }
}

pub fn msg_type(msg: &str) -> Option<String> {
    let v: serde_json::Value = serde_json::from_str(msg).ok()?;
    v.get("t")?.as_str().map(|s| s.to_string())
}

fn origin_ok(headers: &HeaderMap) -> bool {
    match headers.get("origin").and_then(|v| v.to_str().ok()) {
        None => true,
        Some(o) => {
            o == "null"
                || o == format!("http://127.0.0.1:{PORT}")
                || o == format!("http://localhost:{PORT}")
                || ALLOWED_ORIGINS.contains(&o)
        }
    }
}

async fn ws_handler(ws: WebSocketUpgrade, headers: HeaderMap, State(hub): State<Hub>) -> Response {
    if !origin_ok(&headers) {
        return StatusCode::FORBIDDEN.into_response();
    }
    ws.max_message_size(256 * 1024).on_upgrade(move |socket| client(socket, hub))
}

async fn client(socket: WebSocket, hub: Hub) {
    let id = hub.next_id.fetch_add(1, Ordering::Relaxed);
    let (mut sink, mut stream) = socket.split();
    let mut rx = hub.tx.subscribe();

    // Catch the newcomer up: where Drip is, the settings, the PC's state.
    let replay: Vec<String> = hub.last.lock().map(|l| l.values().cloned().collect()).unwrap_or_default();
    for msg in replay {
        if sink.send(Message::Text(msg.into())).await.is_err() {
            return;
        }
    }

    let mut send_task = tokio::spawn(async move {
        loop {
            match rx.recv().await {
                Ok((from, msg)) => {
                    if from != id && sink.send(Message::Text(msg.into())).await.is_err() {
                        break;
                    }
                }
                Err(broadcast::error::RecvError::Lagged(_)) => continue,
                Err(_) => break,
            }
        }
    });
    let hub2 = hub.clone();
    let mut recv_task = tokio::spawn(async move {
        while let Some(Ok(msg)) = stream.next().await {
            if let Message::Text(text) = msg {
                let text = text.to_string();
                hub2.remember(&text);
                let _ = hub2.tx.send((id, text));
            }
        }
    });
    tokio::select! {
        _ = &mut send_task => recv_task.abort(),
        _ = &mut recv_task => send_task.abort(),
    }
}

/// Serve the web files from `web_root` and the hub. Runs until the app quits.
pub async fn serve(hub: Hub, web_root: PathBuf) {
    let files = ServeDir::new(web_root);
    let app = Router::new()
        .route("/ws", get(ws_handler))
        .fallback_service(files)
        // Always fresh pages after an update.
        .layer(SetResponseHeaderLayer::overriding(
            axum::http::header::CACHE_CONTROL,
            HeaderValue::from_static("no-cache"),
        ))
        .with_state(hub);
    let addr = SocketAddr::from(([127, 0, 0, 1], PORT));
    match tokio::net::TcpListener::bind(addr).await {
        Ok(listener) => {
            if let Err(e) = axum::serve(listener, app).await {
                eprintln!("drip: server stopped: {e}");
            }
        }
        Err(e) => eprintln!("drip: can't listen on {addr}: {e}"),
    }
}
