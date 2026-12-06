# ay: recipes over the fused Aphrody stack and upstream workspaces in third_party/
set shell := ["bash", "-euo", "pipefail", "-c"]

trees := "content/shell third_party/bunix/src third_party/boa/src third_party/blitz/src third_party/zed/src third_party/niri/src third_party/os/src/unkernel third_party/apps/src"

default:
    @just --list --unsorted

check:
    for t in {{ trees }}; do cargo check --manifest-path "$t/Cargo.toml" --workspace; done

test:
    for t in {{ trees }}; do cargo test --manifest-path "$t/Cargo.toml" --workspace; done

build:
    for t in {{ trees }}; do cargo build --release --manifest-path "$t/Cargo.toml" --workspace; done

shell-check:
    cargo check --manifest-path content/shell/Cargo.toml

check-graph:
    @if [ -f ../yoyo/src/rules/sgconfig.yml ]; then ast-grep scan -c ../yoyo/src/rules/sgconfig.yml content; fi
    @git submodule status --recursive | awk '{print $1, $2}'
