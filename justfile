# ay: epoch contract recipes over the upstream workspaces in third_party/.
set shell := ["bash", "-euo", "pipefail", "-c"]

trees := "third_party/bun/src third_party/boa/src third_party/blitz/src third_party/zed/src"

default:
    @just --list --unsorted

check:
    for t in {{ trees }}; do cargo check --manifest-path "$t/Cargo.toml" --workspace; done

test:
    for t in {{ trees }}; do cargo test --manifest-path "$t/Cargo.toml" --workspace; done

build:
    for t in {{ trees }}; do cargo build --release --manifest-path "$t/Cargo.toml" --workspace; done
