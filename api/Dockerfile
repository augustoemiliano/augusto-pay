# Build stage: compiles the release binary. Base images are pinned by digest.
FROM rust:1.96-slim-trixie@sha256:31ee7fc65186be7e0e0ccb3f2ca305f14e4739e7642a1ae65753aa5d7b874523 AS build
WORKDIR /src

# Dependencies first, so a code-only change reuses this layer.
COPY Cargo.toml Cargo.lock ./
RUN mkdir src && echo "fn main() {}" > src/main.rs && touch src/lib.rs \
    && cargo build --release --locked && rm -r src

COPY migrations ./migrations
COPY src ./src
# touch so cargo rebuilds the real sources instead of the stubs above
RUN touch src/main.rs src/lib.rs && cargo build --release --locked

# Runtime stage: just the binary, running as an unprivileged user.
FROM debian:trixie-slim@sha256:8aa5a7bf5a1955bddbe7d74fcdd0b91ab30e74362a8b73af672b0481b35b44a0
RUN useradd --system --uid 10001 --no-create-home app \
    && mkdir /data && chown app /data
COPY --from=build /src/target/release/augusto-pay-api /usr/local/bin/augusto-pay-api

USER app
# The demo runs on Render's free tier: no persistent disk, so this file resets on every restart.
ENV DATABASE_URL=sqlite:///data/augusto-pay.db \
    PORT=10000 \
    RUST_LOG=info
EXPOSE 10000
CMD ["augusto-pay-api"]
