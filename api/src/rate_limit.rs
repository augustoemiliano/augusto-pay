//! Fixed-window limiter per client IP, used on the auth routes so nobody can
//! guess passwords (or burn CPU on argon2) without limit. In memory on purpose:
//! one instance is all this demo runs.

use std::collections::HashMap;
use std::net::{IpAddr, SocketAddr};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use axum::extract::{ConnectInfo, Request, State};
use axum::http::HeaderMap;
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
    let socket = req.extensions().get::<ConnectInfo<SocketAddr>>().map(|c| c.0.ip());
    let ip = forwarded_ip(req.headers()).or(socket);
    if !limiter.allow(ip) {
        return AppError::TooManyRequests.into_response();
    }
    next.run(req).await
}

/// In production the API sits behind Render's proxy, so the socket only shows the proxy.
/// The proxy appends the address it saw to X-Forwarded-For, which makes the *last* entry the
/// one a client can't fake (anything the client sends lands to the left of it).
/// Run without a proxy, the header is client-controlled; that only matters for local dev.
fn forwarded_ip(headers: &HeaderMap) -> Option<IpAddr> {
    let last = headers.get_all("x-forwarded-for").iter().next_back()?.to_str().ok()?;
    last.rsplit(',').next()?.trim().parse().ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn forwarded_ip_takes_the_entry_added_by_the_proxy() {
        let mut h = HeaderMap::new();
        assert_eq!(forwarded_ip(&h), None);
        h.insert("x-forwarded-for", "1.1.1.1, 203.0.113.7".parse().unwrap());
        assert_eq!(forwarded_ip(&h), Some(IpAddr::from([203, 0, 113, 7])));
        h.append("x-forwarded-for", "198.51.100.2".parse().unwrap());
        assert_eq!(forwarded_ip(&h), Some(IpAddr::from([198, 51, 100, 2])));
        h.insert("x-forwarded-for", "garbage".parse().unwrap());
        assert_eq!(forwarded_ip(&h), None);
    }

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
