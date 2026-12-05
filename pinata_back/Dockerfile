# syntax=docker/dockerfile:1
# Rust services of the workspace. Build context: pinata_back/, see compose.yaml.
# PACKAGE picks the binary: pinata-api (default) or pinata-crank. Hosts such as
# Render pass their environment variables as build args, so PACKAGE can be set there.

# Same Rust version as rust-toolchain.toml
FROM rust:1.98.1-slim-bookworm AS builder
ARG PACKAGE=pinata-api
RUN apt-get update && apt-get install -y --no-install-recommends pkg-config libssl-dev \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY . .
# Cache mounts keep downloaded crates and compiled dependencies between builds.
# The api and the crank build in parallel: the crate cache is locked and each
# package has its own target cache, so they never write the same files.
RUN --mount=type=cache,target=/usr/local/cargo/registry,sharing=locked \
    --mount=type=cache,target=/app/target,id=pinata-target-${PACKAGE} \
    cargo build --release -p ${PACKAGE} \
    && cp target/release/${PACKAGE} /usr/local/bin/service

FROM debian:bookworm-slim AS runner
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates libssl3 \
    && rm -rf /var/lib/apt/lists/*
COPY --from=builder /usr/local/bin/service /usr/local/bin/service
USER nobody
CMD ["service"]
