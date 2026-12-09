//! Fixed-window limiter per client IP, used on the auth routes so nobody can
//! guess passwords (or burn CPU on argon2) without limit. In memory on purpose:
//! one instance is all this demo runs.

use std::collections::HashMap;
use std::net::{IpAddr, SocketAddr};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use axum::extract::{ConnectInfo, Request, State};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};

use crate::error::AppError;

pub struct RateLimiter {
    max: u32,
    window: Duration,
    hits: Mutex<HashMap<Option<IpAddr>, (Instant, u32)>>,
}

impl RateLimiter {
    pub fn new(max: u32, window: Duration) -> Arc<Self> {
        Arc::new(Self { max, window, hits: Mutex::new(HashMap::new()) })
    }

    /// Counts one hit and says whether it is still within the limit.
    fn allow(&self, ip: Option<IpAddr>) -> bool {
        let now = Instant::now();
        let mut hits = self.hits.lock().unwrap_or_else(|e| e.into_inner());
        // Drop old windows now and then so the map can't grow forever.
        if hits.len() > 10_000 {
            hits.retain(|_, (start, _)| now.duration_since(*start) < self.window);
        }
        let entry = hits.entry(ip).or_insert((now, 0));
        if now.duration_since(entry.0) >= self.window {
            *entry = (now, 0);
        }
        entry.1 += 1;
        entry.1 <= self.max
    }
}

pub async fn limit(State(limiter): State<Arc<RateLimiter>>, req: Request, next: Next) -> Response {
    // Behind a proxy this is the proxy's address; read X-Forwarded-For once there is a deploy.
    let ip = req.extensions().get::<ConnectInfo<SocketAddr>>().map(|c| c.0.ip());
    if !limiter.allow(ip) {
        return AppError::TooManyRequests.into_response();
    }
    next.run(req).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blocks_after_max_and_resets_with_the_window() {
        let l = RateLimiter::new(2, Duration::from_millis(50));
        let ip = Some(IpAddr::from([10, 0, 0, 1]));
        assert!(l.allow(ip) && l.allow(ip));
        assert!(!l.allow(ip));
        assert!(l.allow(Some(IpAddr::from([10, 0, 0, 2]))), "other IPs keep their own count");
        std::thread::sleep(Duration::from_millis(60));
        assert!(l.allow(ip));
    }
}
