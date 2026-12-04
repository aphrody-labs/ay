# ay: epoch contract recipes over the complete upstream workspaces (bun, the Boa engine, the Blitz webview).
set shell := ["bash", "-euo", "pipefail", "-c"]

trees := "bun engine/boa webview/blitz"

default:
    @just --list --unsorted

check:
    for t in {{ trees }}; do cargo check --manifest-path "$t/Cargo.toml" --workspace; done

test:
    for t in {{ trees }}; do cargo test --manifest-path "$t/Cargo.toml" --workspace; done

build:
    for t in {{ trees }}; do cargo build --release --manifest-path "$t/Cargo.toml" --workspace; done
