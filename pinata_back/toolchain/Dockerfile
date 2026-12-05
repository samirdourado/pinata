# syntax=docker/dockerfile:1
# Toolchain for the program, the tests and the CLI: the official Anchor image plus
# - Solana CLI 4.4, whose platform-tools build SBPF v3 (Devnet and mainnet only
#   accept new deploys of SBPF v3 programs; the Anchor 1.0.2 image ships Solana CLI 3.1);
# - the Rust version of rust-toolchain.toml, so it is not downloaded on every run.
FROM solanafoundation/anchor:v1.0.2
RUN sh -c "$(curl -sSfL https://release.anza.xyz/v4.4.2/install)" \
    && solana --version
RUN rustup toolchain install 1.98.1 --profile minimal --component rustfmt,clippy
