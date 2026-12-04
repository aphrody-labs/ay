//! Pure-Rust workspace dependency graph & dead-code analyzer (`ay graph [path] [--ts]`).
//!
//! Runs Kahn's topological cycle check, orphan `Cargo.toml` detection, and isolated-crate
//! analysis directly from `cargo metadata`, with optional `fallow` TypeScript graph fusion.

use std::collections::{BTreeMap, BTreeSet, VecDeque};
use std::fs;
use std::path::Path;
use std::process::Command;

use serde::Serialize;

#[derive(Debug, Serialize)]
pub struct GraphReport {
    pub root: String,
    pub workspace_members: usize,
    pub internal_edges: usize,
    pub acyclic: bool,
    pub cycle_nodes: Vec<String>,
    pub isolated_crates: Vec<String>,
    pub orphan_cargo_tomls: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fallow_summary: Option<serde_json::Value>,
}

/// Kahn's algorithm over a directed adjacency map (`node -> dependencies`).
/// Returns `(acyclic, nodes_in_cycles)`.
pub fn kahn_check(adj: &BTreeMap<String, BTreeSet<String>>) -> (bool, Vec<String>) {
    let mut in_deg: BTreeMap<String, usize> = adj.keys().map(|k| (k.clone(), 0)).collect();
    for deps in adj.values() {
        for dep in deps {
            if let Some(d) = in_deg.get_mut(dep) {
                *d += 1;
            }
        }
    }
    let mut q: VecDeque<String> = in_deg
        .iter()
        .filter(|(_, deg)| **deg == 0)
        .map(|(k, _)| k.clone())
        .collect();
    let mut visited = 0usize;
    while let Some(node) = q.pop_front() {
        visited += 1;
        if let Some(deps) = adj.get(&node) {
            for dep in deps {
                if let Some(d) = in_deg.get_mut(dep) {
                    *d = d.saturating_sub(1);
                    if *d == 0 {
                        q.push_back(dep.clone());
                    }
                }
            }
        }
    }
    if visited == adj.len() {
        (true, Vec::new())
    } else {
        let cycle_nodes = in_deg
            .into_iter()
            .filter(|(_, deg)| *deg > 0)
            .map(|(k, _)| k)
            .collect();
        (false, cycle_nodes)
    }
}

fn collect_orphan_tomls(
    root: &Path,
    dir: &Path,
    depth: usize,
    ws_paths: &BTreeSet<String>,
    out: &mut Vec<String>,
) {
    if depth > 3 || !dir.is_dir() {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_dir() {
            continue;
        }
        let name = entry.file_name();
        let name_str = name.to_string_lossy();
        if matches!(
            name_str.as_ref(),
            "target" | "node_modules" | ".git" | ".cache"
        ) {
            continue;
        }
        if path.join("Cargo.toml").is_file()
            && let Ok(rel) = path.strip_prefix(root)
        {
            let rel_str = rel.to_string_lossy().replace('\\', "/");
            if !ws_paths.contains(&rel_str) {
                out.push(rel_str);
            }
        }
        collect_orphan_tomls(root, &path, depth + 1, ws_paths, out);
    }
}

pub fn analyze_workspace(root: &Path, with_ts: bool) -> Result<GraphReport, String> {
    let meta = Command::new("cargo")
        .args(["metadata", "--no-deps", "--format-version", "1"])
        .current_dir(root)
        .output()
        .map_err(|e| format!("failed to spawn cargo metadata: {e}"))?;
    if !meta.status.success() {
        return Err(format!(
            "cargo metadata failed: {}",
            String::from_utf8_lossy(&meta.stderr).trim()
        ));
    }

    let doc: serde_json::Value = serde_json::from_slice(&meta.stdout)
        .map_err(|e| format!("invalid cargo metadata JSON: {e}"))?;
    let ws_ids: BTreeSet<String> = doc["workspace_members"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|v| v.as_str().map(ToOwned::to_owned))
        .collect();

    let packages = doc["packages"].as_array().cloned().unwrap_or_default();
    let mut ws_names = BTreeSet::new();
    let mut ws_paths = BTreeSet::new();
    for pkg in &packages {
        let Some(id) = pkg["id"].as_str() else {
            continue;
        };
        if !ws_ids.contains(id) {
            continue;
        }
        if let Some(name) = pkg["name"].as_str() {
            ws_names.insert(name.to_owned());
        }
        if let Some(manifest) = pkg["manifest_path"].as_str()
            && let Some(parent) = Path::new(manifest).parent()
            && let Ok(rel) = parent.strip_prefix(root)
        {
            ws_paths.insert(rel.to_string_lossy().replace('\\', "/"));
        }
    }

    let mut adj: BTreeMap<String, BTreeSet<String>> = ws_names
        .iter()
        .map(|n| (n.clone(), BTreeSet::new()))
        .collect();
    let mut in_deg: BTreeMap<String, usize> = ws_names.iter().map(|n| (n.clone(), 0)).collect();
    let mut internal_edges = 0usize;

    for pkg in &packages {
        let Some(id) = pkg["id"].as_str() else {
            continue;
        };
        if !ws_ids.contains(id) {
            continue;
        }
        let Some(name) = pkg["name"].as_str() else {
            continue;
        };
        if let Some(deps) = pkg["dependencies"].as_array() {
            for dep in deps {
                if !dep["kind"].is_null() {
                    continue;
                }
                let Some(dep_name) = dep["name"].as_str() else {
                    continue;
                };
                if ws_names.contains(dep_name)
                    && dep_name != name
                    && let Some(entry) = adj.get_mut(name)
                    && entry.insert(dep_name.to_owned())
                {
                    internal_edges += 1;
                    if let Some(c) = in_deg.get_mut(dep_name) {
                        *c += 1;
                    }
                }
            }
        }
    }

    let (acyclic, cycle_nodes) = kahn_check(&adj);
    let isolated_crates: Vec<String> = ws_names
        .iter()
        .filter(|n| {
            adj.get(*n).is_none_or(BTreeSet::is_empty) && in_deg.get(*n).copied().unwrap_or(0) == 0
        })
        .cloned()
        .collect();

    let mut orphan_cargo_tomls = Vec::new();
    collect_orphan_tomls(
        root,
        &root.join("crates"),
        0,
        &ws_paths,
        &mut orphan_cargo_tomls,
    );
    collect_orphan_tomls(
        root,
        &root.join("src"),
        0,
        &ws_paths,
        &mut orphan_cargo_tomls,
    );
    orphan_cargo_tomls.sort();

    let fallow_summary = if with_ts {
        Command::new("fallow")
            .args(["check", "--format", "json"])
            .current_dir(root)
            .output()
            .ok()
            .and_then(|o| serde_json::from_slice::<serde_json::Value>(&o.stdout).ok())
            .and_then(|v| v.get("summary").cloned())
    } else {
        None
    };

    Ok(GraphReport {
        root: root.display().to_string(),
        workspace_members: ws_names.len(),
        internal_edges,
        acyclic,
        cycle_nodes,
        isolated_crates,
        orphan_cargo_tomls,
        fallow_summary,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn kahn_detects_acyclic_and_cyclic_graphs() {
        let mut dag = BTreeMap::new();
        dag.insert("a".into(), BTreeSet::from(["b".into()]));
        dag.insert("b".into(), BTreeSet::from(["c".into()]));
        dag.insert("c".into(), BTreeSet::new());
        assert_eq!(kahn_check(&dag), (true, vec![]));

        let mut cyc = BTreeMap::new();
        cyc.insert("a".into(), BTreeSet::from(["b".into()]));
        cyc.insert("b".into(), BTreeSet::from(["a".into()]));
        let (ok, nodes) = kahn_check(&cyc);
        assert!(!ok);
        assert_eq!(nodes, vec!["a".to_string(), "b".to_string()]);
    }
}
