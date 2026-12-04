//! The six AUI design pillars: Impeccable, Phosphor, Hallmark, UI/UX Pro Max,
//! Modern Web Guidance, and Claude SEO.
//!
//! Catalog data is read at runtime from the in-tree `packages/*` data files, so
//! the crate carries no vendored copies. The packages directory is resolved from
//! `AUI_PACKAGES_DIR`, then the workspace layout, then by walking up from the
//! current directory.

use std::collections::HashMap;
use std::path::{Path, PathBuf};

use serde::Serialize;

use crate::audit::{AuditSeverity, DesignAuditReport, audit_document};
use crate::impeccable_rules::{ANTIPATTERNS, get_antipattern};
use crate::ir::DesignDocument;

const UI_UX_DATA: &str = "ui-ux-pro-max/src/ui-ux-pro-max/data";
const PHOSPHOR_JSON: &str = "phosphor-icons-upstream.json";
const HALLMARK_BRIEFS: &str = "hallmark/eval/briefs.json";
const SEO_UPDATES: &str = "claude-seo/data/google-updates.json";

/// Failures while locating or reading pillar data.
#[derive(Debug, thiserror::Error)]
pub enum PillarError {
    #[error("packages directory not found; set AUI_PACKAGES_DIR")]
    PackagesNotFound,
    #[error("failed to read {path}: {source}")]
    Io {
        path: PathBuf,
        source: std::io::Error,
    },
    #[error("failed to parse {path}: {message}")]
    Parse { path: PathBuf, message: String },
}

/// The six pillars.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum PillarId {
    Impeccable,
    Phosphor,
    Hallmark,
    UiUxProMax,
    ModernWebGuidance,
    ClaudeSeo,
}

impl PillarId {
    pub const ALL: [Self; 6] = [
        Self::Impeccable,
        Self::Phosphor,
        Self::Hallmark,
        Self::UiUxProMax,
        Self::ModernWebGuidance,
        Self::ClaudeSeo,
    ];

    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Impeccable => "impeccable",
            Self::Phosphor => "phosphor",
            Self::Hallmark => "hallmark",
            Self::UiUxProMax => "ui-ux-pro-max",
            Self::ModernWebGuidance => "modern-web-guidance",
            Self::ClaudeSeo => "claude-seo",
        }
    }

    #[must_use]
    pub fn parse(name: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|p| p.as_str() == name)
    }
}

/// One pillar entry in the catalog.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct PillarSummary {
    pub id: PillarId,
    pub description: &'static str,
    pub items: usize,
}

/// A finding produced by a pillar rule.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct PillarFinding {
    pub pillar: PillarId,
    pub rule: String,
    pub severity: AuditSeverity,
    pub message: String,
    pub suggestion: String,
}

/// Combined pillar audit result.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct PillarAuditReport {
    pub score: u8,
    pub passed: bool,
    pub findings: Vec<PillarFinding>,
    pub document: Option<DesignAuditReport>,
}

/// One Phosphor icon.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct PhosphorIcon {
    pub name: String,
    pub component: String,
    pub tags: Vec<String>,
    pub client_import: String,
}

/// One Hallmark evaluation brief.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct HallmarkBrief {
    pub id: String,
    pub name: String,
    pub brief: String,
    pub scope: String,
}

/// Design system recommendation assembled from UI/UX Pro Max data.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct DesignRecommendation {
    pub product_type: String,
    pub pattern: String,
    pub style: String,
    pub style_keywords: String,
    pub anti_patterns: String,
    pub primary: String,
    pub secondary: String,
    pub accent: String,
    pub background: String,
    pub foreground: String,
    pub heading_font: String,
    pub body_font: String,
}

/// Site-level agent and crawler signals.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct SiteSignals {
    pub llms_txt: bool,
    pub robots_txt: bool,
    pub sitemap_xml: bool,
    pub agent_skills_index: bool,
}

/// Resolve the `packages` directory.
///
/// # Errors
/// [`PillarError::PackagesNotFound`] when no candidate holds the pillar data.
pub fn packages_root() -> Result<PathBuf, PillarError> {
    let has_data = |p: &Path| p.join(UI_UX_DATA).is_dir();
    if let Some(dir) = std::env::var_os("AUI_PACKAGES_DIR") {
        let dir = PathBuf::from(dir);
        if has_data(&dir) {
            return Ok(dir);
        }
    }
    let built = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packages");
    if has_data(&built) {
        return Ok(built);
    }
    let mut cur = std::env::current_dir().ok();
    while let Some(dir) = cur {
        let cand = dir.join("packages");
        if has_data(&cand) {
            return Ok(cand);
        }
        cur = dir.parent().map(Path::to_path_buf);
    }
    Err(PillarError::PackagesNotFound)
}

fn read_text(path: &Path) -> Result<String, PillarError> {
    std::fs::read_to_string(path).map_err(|source| PillarError::Io {
        path: path.to_path_buf(),
        source,
    })
}

fn read_json(path: &Path) -> Result<serde_json::Value, PillarError> {
    serde_json::from_str(&read_text(path)?).map_err(|e| PillarError::Parse {
        path: path.to_path_buf(),
        message: e.to_string(),
    })
}

/// Parse RFC 4180 CSV into header-keyed rows.
#[must_use]
pub fn parse_csv(text: &str) -> Vec<HashMap<String, String>> {
    let mut records: Vec<Vec<String>> = Vec::new();
    let mut row: Vec<String> = Vec::new();
    let mut field = String::new();
    let mut quoted = false;
    let mut chars = text.chars().peekable();
    while let Some(c) = chars.next() {
        match (quoted, c) {
            (true, '"') => {
                if chars.peek() == Some(&'"') {
                    chars.next();
                    field.push('"');
                } else {
                    quoted = false;
                }
            }
            (true, _) => field.push(c),
            (false, '"') => quoted = true,
            (false, ',') => row.push(std::mem::take(&mut field)),
            (false, '\r') => {}
            (false, '\n') => {
                row.push(std::mem::take(&mut field));
                records.push(std::mem::take(&mut row));
            }
            (false, _) => field.push(c),
        }
    }
    if !field.is_empty() || !row.is_empty() {
        row.push(field);
        records.push(row);
    }
    let mut it = records.into_iter();
    let Some(header) = it.next() else {
        return Vec::new();
    };
    it.filter(|r| r.iter().any(|f| !f.is_empty()))
        .map(|r| header.iter().cloned().zip(r).collect())
        .collect()
}

fn read_csv(root: &Path, file: &str) -> Result<Vec<HashMap<String, String>>, PillarError> {
    Ok(parse_csv(&read_text(&root.join(UI_UX_DATA).join(file))?))
}

fn json_str(v: &serde_json::Value, key: &str) -> String {
    v.get(key)
        .and_then(serde_json::Value::as_str)
        .unwrap_or_default()
        .to_owned()
}

fn field<'a>(row: &'a HashMap<String, String>, key: &str) -> &'a str {
    row.get(key).map_or("", String::as_str)
}

/// Search the Phosphor icon index by name or tag.
///
/// # Errors
/// Fails when the icon index cannot be read or parsed.
pub fn search_phosphor_icons(query: &str, limit: usize) -> Result<Vec<PhosphorIcon>, PillarError> {
    let path = packages_root()?.join(UI_UX_DATA).join(PHOSPHOR_JSON);
    let doc = read_json(&path)?;
    let icons = doc
        .get("icons")
        .and_then(serde_json::Value::as_array)
        .ok_or_else(|| PillarError::Parse {
            path: path.clone(),
            message: "missing `icons` array".to_owned(),
        })?;
    let q = query.trim().to_ascii_lowercase();
    let mut scored: Vec<(u8, PhosphorIcon)> = icons
        .iter()
        .filter_map(|icon| {
            let name = json_str(icon, "name");
            let tags: Vec<String> = icon
                .get("tags")
                .and_then(serde_json::Value::as_array)
                .map(|a| {
                    a.iter()
                        .filter_map(|t| t.as_str().map(str::to_owned))
                        .collect()
                })
                .unwrap_or_default();
            let score = if q.is_empty() || name == q {
                3
            } else if name.contains(&q) {
                2
            } else if tags.iter().any(|t| t.contains(&q)) {
                1
            } else {
                return None;
            };
            Some((
                score,
                PhosphorIcon {
                    component: json_str(icon, "component"),
                    client_import: json_str(icon, "clientImport"),
                    name,
                    tags,
                },
            ))
        })
        .collect();
    scored.sort_by(|a, b| b.0.cmp(&a.0).then_with(|| a.1.name.cmp(&b.1.name)));
    Ok(scored.into_iter().take(limit).map(|(_, i)| i).collect())
}

/// Hallmark evaluation briefs.
///
/// # Errors
/// Fails when the briefs file cannot be read or parsed.
pub fn hallmark_briefs() -> Result<Vec<HallmarkBrief>, PillarError> {
    let path = packages_root()?.join(HALLMARK_BRIEFS);
    let doc = read_json(&path)?;
    let arr = doc.as_array().ok_or_else(|| PillarError::Parse {
        path: path.clone(),
        message: "expected an array".to_owned(),
    })?;
    Ok(arr
        .iter()
        .map(|b| HallmarkBrief {
            id: json_str(b, "id"),
            name: json_str(b, "name"),
            brief: json_str(b, "brief"),
            scope: b
                .get("expect")
                .map(|e| json_str(e, "scope"))
                .unwrap_or_default(),
        })
        .collect())
}

/// Google Search update entries as `(date, name, kind)`.
///
/// # Errors
/// Fails when the updates file cannot be read or parsed.
pub fn claude_seo_updates() -> Result<Vec<(String, String, String)>, PillarError> {
    let path = packages_root()?.join(SEO_UPDATES);
    let doc = read_json(&path)?;
    Ok(doc
        .get("updates")
        .and_then(serde_json::Value::as_array)
        .map(|a| {
            a.iter()
                .map(|u| {
                    (
                        json_str(u, "date"),
                        json_str(u, "name"),
                        json_str(u, "kind"),
                    )
                })
                .collect()
        })
        .unwrap_or_default())
}

fn tokens(s: &str) -> Vec<String> {
    s.to_ascii_lowercase()
        .split(|c: char| !c.is_ascii_alphanumeric())
        .filter(|t| t.len() > 1)
        .map(str::to_owned)
        .collect()
}

fn overlap(query: &[String], haystack: &str) -> usize {
    let hay = haystack.to_ascii_lowercase();
    query.iter().filter(|t| hay.contains(t.as_str())).count()
}

/// Recommend a design system for a product description.
///
/// # Errors
/// Fails when any UI/UX Pro Max data file cannot be read.
pub fn recommend_design_system(query: &str) -> Result<Option<DesignRecommendation>, PillarError> {
    let root = packages_root()?;
    let q = tokens(query);
    let reasoning = read_csv(&root, "ui-reasoning.csv")?;
    let Some(best) = reasoning
        .iter()
        .rev()
        .map(|r| (overlap(&q, field(r, "UI_Category")), r))
        .filter(|(s, _)| *s > 0)
        .max_by_key(|(s, _)| *s)
        .map(|(_, r)| r)
    else {
        return Ok(None);
    };
    let category = field(best, "UI_Category");
    let styles = read_csv(&root, "styles.csv")?;
    let priority = field(best, "Style_Priority");
    let style_row = styles
        .iter()
        .find(|s| {
            let name = field(s, "Style Category").to_ascii_lowercase();
            !name.is_empty() && priority.to_ascii_lowercase().contains(&name)
        })
        .or_else(|| {
            let lead: Vec<String> = tokens(priority);
            styles
                .iter()
                .map(|s| (overlap(&lead, field(s, "Style Category")), s))
                .filter(|(n, _)| *n > 0)
                .max_by_key(|(n, _)| *n)
                .map(|(_, s)| s)
        });
    let colors = read_csv(&root, "colors.csv")?;
    let color_row = colors.iter().find(|c| field(c, "Product Type") == category);
    let fonts = read_csv(&root, "typography.csv")?;
    let mood = tokens(field(best, "Typography_Mood"));
    let font_row = fonts
        .iter()
        .map(|f| (overlap(&mood, field(f, "Mood/Style Keywords")), f))
        .max_by_key(|(n, _)| *n)
        .map(|(_, f)| f);
    let pick = |row: Option<&HashMap<String, String>>, key: &str| {
        row.map_or_else(String::new, |r| field(r, key).to_owned())
    };
    Ok(Some(DesignRecommendation {
        product_type: category.to_owned(),
        pattern: field(best, "Recommended_Pattern").to_owned(),
        style: pick(style_row, "Style Category"),
        style_keywords: pick(style_row, "Keywords"),
        anti_patterns: field(best, "Anti_Patterns").to_owned(),
        primary: pick(color_row, "Primary"),
        secondary: pick(color_row, "Secondary"),
        accent: pick(color_row, "Accent"),
        background: pick(color_row, "Background"),
        foreground: pick(color_row, "Foreground"),
        heading_font: pick(font_row, "Heading Font"),
        body_font: pick(font_row, "Body Font"),
    }))
}

/// Pillar catalog with live item counts.
///
/// # Errors
/// Fails when any pillar data file cannot be read.
pub fn pillar_catalog() -> Result<Vec<PillarSummary>, PillarError> {
    let root = packages_root()?;
    let icons = {
        let doc = read_json(&root.join(UI_UX_DATA).join(PHOSPHOR_JSON))?;
        doc.get("icons")
            .and_then(serde_json::Value::as_array)
            .map_or(0, Vec::len)
    };
    let seo_items = claude_seo_updates()?.len()
        + HTML_RULES
            .iter()
            .filter(|r| r.pillar == PillarId::ClaudeSeo)
            .count();
    let modern = HTML_RULES
        .iter()
        .filter(|r| r.pillar == PillarId::ModernWebGuidance)
        .count();
    Ok(vec![
        PillarSummary {
            id: PillarId::Impeccable,
            description: "Craft antipattern registry with category, scope and severity",
            items: ANTIPATTERNS.len(),
        },
        PillarSummary {
            id: PillarId::Phosphor,
            description: "Phosphor icon index with tags and React imports",
            items: icons,
        },
        PillarSummary {
            id: PillarId::Hallmark,
            description: "Hallmark evaluation briefs for generated pages",
            items: hallmark_briefs()?.len(),
        },
        PillarSummary {
            id: PillarId::UiUxProMax,
            description: "Styles, palettes, font pairings, motion and UX guidelines",
            items: read_csv(&root, "styles.csv")?.len() + read_csv(&root, "colors.csv")?.len(),
        },
        PillarSummary {
            id: PillarId::ModernWebGuidance,
            description: "Web platform Baseline checks over HTML output",
            items: modern,
        },
        PillarSummary {
            id: PillarId::ClaudeSeo,
            description: "Technical SEO, structured data and Google update context",
            items: seo_items,
        },
    ])
}

struct HtmlRule {
    id: &'static str,
    pillar: PillarId,
    severity: AuditSeverity,
    message: &'static str,
    suggestion: &'static str,
    /// Returns true when the page violates the rule; input is lowercased HTML.
    violated: fn(&str) -> bool,
}

fn has_tag_without(html: &str, tag: &str, attr: &str) -> bool {
    let open = format!("<{tag}");
    html.match_indices(&open).any(|(i, _)| {
        let rest = &html[i..];
        let end = rest.find('>').unwrap_or(rest.len());
        !rest[..end].contains(attr)
    })
}

fn count_tag(html: &str, tag: &str) -> usize {
    let open = format!("<{tag}");
    html.match_indices(&open)
        .filter(|(i, _)| {
            html[i + open.len()..]
                .chars()
                .next()
                .is_some_and(|c| c == '>' || c.is_whitespace())
        })
        .count()
}

fn overused_font(html: &str) -> bool {
    html.match_indices("font-family").any(|(i, _)| {
        let decl = &html[i..html[i..].find([';', '}']).map_or(html.len(), |e| i + e)];
        let first = decl
            .split(':')
            .nth(1)
            .and_then(|v| v.split(',').next())
            .map(|f| f.trim().trim_matches(['"', '\'']).to_owned())
            .unwrap_or_default();
        [
            "inter",
            "roboto",
            "fraunces",
            "geist",
            "plus jakarta sans",
            "space grotesk",
        ]
        .contains(&first.as_str())
    })
}

static HTML_RULES: &[HtmlRule] = &[
    HtmlRule {
        id: "overused-font",
        pillar: PillarId::Impeccable,
        severity: AuditSeverity::Warning,
        message: "Leading font is one of the faces every generated UI converges on",
        suggestion: "Pick a face with personality from the UI/UX Pro Max font pairings",
        violated: overused_font,
    },
    HtmlRule {
        id: "gradient-text",
        pillar: PillarId::Impeccable,
        severity: AuditSeverity::Warning,
        message: "Gradient text is decorative rather than meaningful",
        suggestion: "Use solid text colors",
        violated: |h| h.contains("background-clip:text") || h.contains("background-clip: text"),
    },
    HtmlRule {
        id: "pure-black-text",
        pillar: PillarId::Impeccable,
        severity: AuditSeverity::Info,
        message: "Pure black or white text creates harsh contrast",
        suggestion: "Tint neutrals toward the brand hue",
        violated: |h| {
            h.contains("color:#000;") || h.contains("color: #000;") || h.contains("color:#000000")
        },
    },
    HtmlRule {
        id: "mw-doctype",
        pillar: PillarId::ModernWebGuidance,
        severity: AuditSeverity::Error,
        message: "Missing <!doctype html>; the page renders in quirks mode",
        suggestion: "Start the document with <!doctype html>",
        violated: |h| !h.trim_start().starts_with("<!doctype html"),
    },
    HtmlRule {
        id: "mw-lang",
        pillar: PillarId::ModernWebGuidance,
        severity: AuditSeverity::Error,
        message: "<html> has no lang attribute",
        suggestion: "Set lang on the root element for screen readers and translation",
        violated: |h| has_tag_without(h, "html", "lang="),
    },
    HtmlRule {
        id: "mw-viewport",
        pillar: PillarId::ModernWebGuidance,
        severity: AuditSeverity::Error,
        message: "Missing viewport meta; mobile layout breaks",
        suggestion: "Add <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">",
        violated: |h| !h.contains("name=\"viewport\"") && !h.contains("name='viewport'"),
    },
    HtmlRule {
        id: "mw-landmark-main",
        pillar: PillarId::ModernWebGuidance,
        severity: AuditSeverity::Warning,
        message: "No <main> landmark",
        suggestion: "Wrap primary content in <main>",
        violated: |h| count_tag(h, "main") == 0,
    },
    HtmlRule {
        id: "mw-legacy-library",
        pillar: PillarId::ModernWebGuidance,
        severity: AuditSeverity::Warning,
        message: "Legacy polyfill or jQuery dependency detected",
        suggestion: "Use the native platform API; the feature is Baseline",
        violated: |h| {
            h.contains("polyfill.io") || h.contains("babel-polyfill") || h.contains("jquery")
        },
    },
    HtmlRule {
        id: "mw-document-write",
        pillar: PillarId::ModernWebGuidance,
        severity: AuditSeverity::Error,
        message: "document.write blocks the parser",
        suggestion: "Create nodes with the DOM API or a template element",
        violated: |h| h.contains("document.write("),
    },
    HtmlRule {
        id: "mw-xhr",
        pillar: PillarId::ModernWebGuidance,
        severity: AuditSeverity::Info,
        message: "XMLHttpRequest has a modern replacement",
        suggestion: "Use fetch",
        violated: |h| h.contains("xmlhttprequest"),
    },
    HtmlRule {
        id: "mw-img-dimensions",
        pillar: PillarId::ModernWebGuidance,
        severity: AuditSeverity::Warning,
        message: "<img> without width and height causes layout shift",
        suggestion: "Declare intrinsic width and height or aspect-ratio",
        violated: |h| has_tag_without(h, "img", "width="),
    },
    HtmlRule {
        id: "seo-title",
        pillar: PillarId::ClaudeSeo,
        severity: AuditSeverity::Error,
        message: "Missing <title>",
        suggestion: "Add a unique title under 60 characters",
        violated: |h| !h.contains("<title>") && !h.contains("<title "),
    },
    HtmlRule {
        id: "seo-description",
        pillar: PillarId::ClaudeSeo,
        severity: AuditSeverity::Warning,
        message: "Missing meta description",
        suggestion: "Add a meta description of 120-160 characters",
        violated: |h| !h.contains("name=\"description\"") && !h.contains("name='description'"),
    },
    HtmlRule {
        id: "seo-h1",
        pillar: PillarId::ClaudeSeo,
        severity: AuditSeverity::Warning,
        message: "Page must have exactly one <h1>",
        suggestion: "Use a single h1 that states the page topic",
        violated: |h| count_tag(h, "h1") != 1,
    },
    HtmlRule {
        id: "seo-canonical",
        pillar: PillarId::ClaudeSeo,
        severity: AuditSeverity::Warning,
        message: "Missing canonical link",
        suggestion: "Add <link rel=\"canonical\" href=\"...\">",
        violated: |h| !h.contains("rel=\"canonical\"") && !h.contains("rel='canonical'"),
    },
    HtmlRule {
        id: "seo-structured-data",
        pillar: PillarId::ClaudeSeo,
        severity: AuditSeverity::Info,
        message: "No JSON-LD structured data",
        suggestion: "Add schema.org JSON-LD for the page entity",
        violated: |h| !h.contains("application/ld+json"),
    },
    HtmlRule {
        id: "seo-img-alt",
        pillar: PillarId::ClaudeSeo,
        severity: AuditSeverity::Error,
        message: "<img> without alt text",
        suggestion: "Describe the image, or use alt=\"\" when decorative",
        violated: |h| has_tag_without(h, "img", "alt"),
    },
    HtmlRule {
        id: "seo-noindex",
        pillar: PillarId::ClaudeSeo,
        severity: AuditSeverity::Warning,
        message: "Page is excluded from the index by robots meta",
        suggestion: "Remove noindex unless the exclusion is intended",
        violated: |h| h.contains("noindex"),
    },
];

/// Run the HTML-level pillar rules.
#[must_use]
pub fn audit_html_with_pillars(html: &str) -> Vec<PillarFinding> {
    let lower = html.to_ascii_lowercase();
    HTML_RULES
        .iter()
        .filter(|r| (r.violated)(&lower))
        .map(|r| PillarFinding {
            pillar: r.pillar,
            rule: r.id.to_owned(),
            severity: r.severity,
            message: get_antipattern(r.id).map_or_else(
                || r.message.to_owned(),
                |a| format!("{}: {}", a.name, a.description),
            ),
            suggestion: r.suggestion.to_owned(),
        })
        .collect()
}

/// Agent and crawler discovery checks.
#[must_use]
pub fn audit_site_signals(signals: SiteSignals) -> Vec<PillarFinding> {
    let checks = [
        (
            signals.llms_txt,
            "seo-llms-txt",
            "Missing /llms.txt",
            "Publish llms.txt for AI crawlers",
        ),
        (
            signals.robots_txt,
            "seo-robots-txt",
            "Missing /robots.txt",
            "Publish robots.txt with a sitemap pointer",
        ),
        (
            signals.sitemap_xml,
            "seo-sitemap",
            "Missing /sitemap.xml",
            "Publish an XML sitemap",
        ),
        (
            signals.agent_skills_index,
            "seo-agent-skills",
            "Missing /.well-known/agent-skills/index.json",
            "Publish the agent skills discovery index",
        ),
    ];
    checks
        .into_iter()
        .filter(|(present, ..)| !present)
        .map(|(_, rule, message, suggestion)| PillarFinding {
            pillar: PillarId::ClaudeSeo,
            rule: rule.to_owned(),
            severity: AuditSeverity::Warning,
            message: message.to_owned(),
            suggestion: suggestion.to_owned(),
        })
        .collect()
}

/// Audit a design document and, when given, its rendered HTML across all pillars.
#[must_use]
pub fn audit_with_pillars(doc: &DesignDocument, html: Option<&str>) -> PillarAuditReport {
    let document = audit_document(doc);
    let findings = html.map(audit_html_with_pillars).unwrap_or_default();
    let errors = findings
        .iter()
        .filter(|f| f.severity == AuditSeverity::Error)
        .count()
        + document.error_count;
    let warnings = findings
        .iter()
        .filter(|f| f.severity == AuditSeverity::Warning)
        .count()
        + document.warning_count;
    let penalty = (errors * 15 + warnings * 5).min(100);
    PillarAuditReport {
        score: u8::try_from(100 - penalty).unwrap_or(0),
        passed: errors == 0,
        findings,
        document: Some(document),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const GOOD: &str = "<!doctype html><html lang=\"en\"><head><meta name=\"viewport\" content=\"width=device-width\"><title>Drum machine</title><meta name=\"description\" content=\"d\"><link rel=\"canonical\" href=\"/\"><script type=\"application/ld+json\">{}</script></head><body><main><h1>Beat</h1><img src=\"a.png\" alt=\"a\" width=\"1\" height=\"1\"></main></body></html>";

    #[test]
    fn csv_parser_handles_quotes_and_newlines() {
        let rows = parse_csv("a,b\r\n1,\"x, \"\"y\"\"\nz\"\r\n2,w\r\n");
        assert_eq!(rows.len(), 2);
        assert_eq!(rows[0]["b"], "x, \"y\"\nz");
        assert_eq!(rows[1]["a"], "2");
    }

    #[test]
    fn pillar_names_round_trip() {
        for p in PillarId::ALL {
            assert_eq!(PillarId::parse(p.as_str()), Some(p));
        }
        assert_eq!(PillarId::parse("nope"), None);
    }

    #[test]
    fn catalog_reads_live_data_for_all_six_pillars() {
        let cat = pillar_catalog().expect("catalog");
        assert_eq!(cat.len(), 6);
        assert!(cat.iter().all(|p| p.items > 0), "{cat:?}");
        let icons = cat
            .iter()
            .find(|p| p.id == PillarId::Phosphor)
            .expect("phosphor");
        assert!(icons.items >= 1500);
    }

    #[test]
    fn phosphor_search_ranks_exact_name_first() {
        let hits = search_phosphor_icons("acorn", 5).expect("search");
        assert_eq!(hits[0].name, "acorn");
        assert!(hits[0].client_import.contains("@phosphor-icons/react"));
        assert!(
            search_phosphor_icons("groceries", 3)
                .expect("tags")
                .iter()
                .any(|i| i.name == "acorn")
        );
    }

    #[test]
    fn hallmark_briefs_are_loaded() {
        let b = hallmark_briefs().expect("briefs");
        assert_eq!(b.len(), 30);
        assert!(b.iter().all(|x| !x.brief.is_empty()));
    }

    #[test]
    fn seo_updates_are_loaded() {
        assert!(claude_seo_updates().expect("updates").len() >= 50);
    }

    #[test]
    fn recommendation_resolves_style_palette_and_fonts() {
        let r = recommend_design_system("saas")
            .expect("data")
            .expect("match");
        assert!(r.product_type.to_ascii_lowercase().contains("saas"));
        assert!(!r.style.is_empty());
        assert!(r.primary.starts_with('#'));
        assert!(!r.heading_font.is_empty());
        assert!(recommend_design_system("zzzqqq").expect("data").is_none());
    }

    #[test]
    fn clean_html_passes_every_html_rule() {
        let f = audit_html_with_pillars(GOOD);
        assert!(f.is_empty(), "{f:?}");
    }

    #[test]
    fn bad_html_trips_each_pillar() {
        let bad = "<html><head><style>h1{font-family:Inter,sans-serif;background-clip:text}</style><script src=\"https://polyfill.io/v3\"></script></head><body><h1>a</h1><h1>b</h1><img src=x></body></html>";
        let f = audit_html_with_pillars(bad);
        for p in [
            PillarId::Impeccable,
            PillarId::ModernWebGuidance,
            PillarId::ClaudeSeo,
        ] {
            assert!(f.iter().any(|x| x.pillar == p), "{p:?}: {f:?}");
        }
        for id in [
            "overused-font",
            "gradient-text",
            "mw-doctype",
            "mw-lang",
            "mw-legacy-library",
            "seo-h1",
            "seo-img-alt",
            "seo-title",
        ] {
            assert!(f.iter().any(|x| x.rule == id), "{id}");
        }
    }

    #[test]
    fn site_signals_flag_missing_discovery_files() {
        assert!(
            audit_site_signals(SiteSignals {
                llms_txt: true,
                robots_txt: true,
                sitemap_xml: true,
                agent_skills_index: true
            })
            .is_empty()
        );
        assert_eq!(audit_site_signals(SiteSignals::default()).len(), 4);
    }

    #[test]
    fn document_audit_is_combined_with_html_findings() {
        let doc = DesignDocument::new(
            "t",
            crate::ir::DesignNode::new("root", crate::ir::DesignNodeKind::Frame),
        );
        let report = audit_with_pillars(&doc, Some("<html></html>"));
        assert!(report.document.is_some());
        assert!(!report.passed);
        assert!(report.score < 100);
    }
}
