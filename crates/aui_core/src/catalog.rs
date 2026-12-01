//! Zero-copy binary catalog & NSH multi-backend descriptor wire format
//! (`#![forbid(unsafe_code)]`, `google/zerocopy 0.8`, in-tree `bun_wyhash`).
//!
//! Layout (`AYC1` / `NSH1`):
//! - 40-byte `AuiCatalogHeader` (little-endian, unaligned, `bun_wyhash::hash` checksum)
//! - `record_count` fixed-size `#[repr(C)]` records (`40B` `AuiCatalogRecord` or `32B` `AuiNshBackendRecord`)
//! - `string_table_bytes` deduplicated UTF-8 string table referenced by `(offset, len)`

#![forbid(unsafe_code)]

use std::collections::HashMap;
use thiserror::Error;
use zerocopy::little_endian::{U16 as U16Le, U32 as U32Le, U64 as U64Le};
use zerocopy::{FromBytes, Immutable, IntoBytes, KnownLayout, Unaligned};

pub const AUI_CATALOG_MAGIC: [u8; 4] = *b"AYC1";
pub const AUI_NSH_MAGIC: [u8; 4] = *b"NSH1";
pub const AUI_CATALOG_VERSION: u16 = 1;
pub const AUI_CATALOG_MAX_RECORDS: u32 = 262_144;

pub const ECOSYSTEM_WGPU: u8 = 0;
pub const ECOSYSTEM_GPUI: u8 = 1;
pub const ECOSYSTEM_GPUI_KIT: u8 = 2;
pub const ECOSYSTEM_NSH: u8 = 3;

pub const KIND_SHADER: u8 = 0;
pub const KIND_THEME: u8 = 1;
pub const KIND_ICON: u8 = 2;
pub const KIND_STORY: u8 = 3;
pub const KIND_APP: u8 = 4;
pub const KIND_DOC: u8 = 5;
pub const KIND_WEBSITE: u8 = 6;
pub const KIND_BACKEND: u8 = 7;

pub const CAT_FLAG_ACTIVE: u16 = 1 << 0;
pub const CAT_FLAG_GPU_ACCELERATED: u16 = 1 << 1;
pub const CAT_FLAG_ZEROCOPY_VERIFIED: u16 = 1 << 2;
pub const CAT_FLAG_FEATURED: u16 = 1 << 3;

pub const NSH_IDIOM_DESKTOP: u8 = 0;
pub const NSH_IDIOM_TERMINAL: u8 = 1;
pub const NSH_IDIOM_BROWSER: u8 = 2;
pub const NSH_IDIOM_PHONE: u8 = 3;
pub const NSH_IDIOM_EMBEDDED: u8 = 4;

pub const NSH_CAP_GPU_VIEWS: u32 = 1 << 0;
pub const NSH_CAP_SHADER: u32 = 1 << 1;
pub const NSH_CAP_TAFFY_LAYOUT: u32 = 1 << 2;
pub const NSH_CAP_DOCK: u32 = 1 << 3;
pub const NSH_CAP_TEXT_VIEW: u32 = 1 << 4;
pub const NSH_CAP_TERMINAL_CELLS: u32 = 1 << 5;
pub const NSH_CAP_ACCESSIBILITY: u32 = 1 << 6;
pub const NSH_CAP_FILE_DROP: u32 = 1 << 7;
pub const NSH_CAP_HOT_RELOAD: u32 = 1 << 8;
pub const NSH_CAP_EMBED_HOST: u32 = 1 << 9;

/// 40-byte zero-copy binary header for `AYC1` ecosystem catalogs and `NSH1` backend tables.
#[derive(
    Debug, Clone, Copy, PartialEq, Eq, FromBytes, IntoBytes, Immutable, KnownLayout, Unaligned,
)]
#[repr(C)]
pub struct AuiCatalogHeader {
    pub magic: [u8; 4],
    pub version: U16Le,
    pub flags: U16Le,
    pub record_count: U32Le,
    pub string_table_bytes: U32Le,
    pub wgpu_count: U32Le,
    pub gpui_count: U32Le,
    pub gpui_kit_count: U32Le,
    pub nsh_count: U32Le,
    pub checksum: U64Le,
}

/// 40-byte zero-copy fixed record describing one WGPU, GPUI, GPUI-Kit, or NSH artifact.
#[derive(
    Debug, Clone, Copy, PartialEq, Eq, FromBytes, IntoBytes, Immutable, KnownLayout, Unaligned,
)]
#[repr(C)]
pub struct AuiCatalogRecord {
    pub ecosystem: u8,
    pub kind: u8,
    pub flags: U16Le,
    pub metric: U32Le,
    pub name_off: U32Le,
    pub name_len: U32Le,
    pub category_off: U32Le,
    pub category_len: U32Le,
    pub path_off: U32Le,
    pub path_len: U32Le,
    pub content_hash: U64Le,
}

/// 32-byte zero-copy fixed record describing one disassembled NSH platform backend.
#[derive(
    Debug, Clone, Copy, PartialEq, Eq, FromBytes, IntoBytes, Immutable, KnownLayout, Unaligned,
)]
#[repr(C)]
pub struct AuiNshBackendRecord {
    pub backend_id: u8,
    pub idiom: u8,
    pub max_surface_fps: U16Le,
    pub cap_flags: U32Le,
    pub name_off: U32Le,
    pub name_len: U32Le,
    pub crate_off: U32Le,
    pub crate_len: U32Le,
    pub descriptor_hash: U64Le,
}

const _: () = assert!(size_of::<AuiCatalogHeader>() == 40 && align_of::<AuiCatalogHeader>() == 1);
const _: () = assert!(size_of::<AuiCatalogRecord>() == 40 && align_of::<AuiCatalogRecord>() == 1);
const _: () =
    assert!(size_of::<AuiNshBackendRecord>() == 32 && align_of::<AuiNshBackendRecord>() == 1);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Error)]
pub enum AuiCatalogError {
    #[error("catalog buffer shorter than 40-byte header")]
    TruncatedHeader,
    #[error("invalid catalog magic")]
    InvalidMagic,
    #[error("unsupported catalog version {0}")]
    UnsupportedVersion(u16),
    #[error("record count {0} exceeds AUI_CATALOG_MAX_RECORDS")]
    TooManyRecords(u32),
    #[error("catalog payload byte length does not match header")]
    TruncatedPayload,
    #[error("bun_wyhash checksum mismatch (expected 0x{expected:016x}, got 0x{actual:016x})")]
    ChecksumMismatch { expected: u64, actual: u64 },
    #[error("string table range out of bounds")]
    StringOutOfBounds,
    #[error("string table entry is not valid UTF-8")]
    InvalidUtf8,
}

#[derive(Debug, Clone)]
pub struct CatalogEntryInput {
    pub ecosystem: u8,
    pub kind: u8,
    pub flags: u16,
    pub metric: u32,
    pub name: String,
    pub category: String,
    pub path: String,
}

#[derive(Debug, Clone)]
pub struct NshBackendInput {
    pub backend_id: u8,
    pub idiom: u8,
    pub max_surface_fps: u16,
    pub cap_flags: u32,
    pub name: String,
    pub crate_name: String,
}

struct StringTableBuilder {
    buf: Vec<u8>,
    intern: HashMap<String, (u32, u32)>,
}

impl StringTableBuilder {
    fn new() -> Self {
        Self {
            buf: Vec::new(),
            intern: HashMap::new(),
        }
    }

    fn push(&mut self, value: &str) -> (u32, u32) {
        if let Some(&span) = self.intern.get(value) {
            return span;
        }
        let off = u32::try_from(self.buf.len()).unwrap_or(u32::MAX);
        let len = u32::try_from(value.len()).unwrap_or(u32::MAX);
        self.buf.extend_from_slice(value.as_bytes());
        self.intern.insert(value.to_owned(), (off, len));
        (off, len)
    }
}

/// Encode catalog entries into a zero-copy `AYC1` wire buffer with `bun_wyhash::hash` checksum.
#[must_use]
pub fn encode_catalog(entries: &[CatalogEntryInput]) -> Vec<u8> {
    let mut strtab = StringTableBuilder::new();
    let mut records = Vec::with_capacity(entries.len());
    let mut wgpu_count = 0u32;
    let mut gpui_count = 0u32;
    let mut gpui_kit_count = 0u32;
    let mut nsh_count = 0u32;

    for e in entries {
        match e.ecosystem {
            ECOSYSTEM_WGPU => wgpu_count = wgpu_count.saturating_add(1),
            ECOSYSTEM_GPUI => gpui_count = gpui_count.saturating_add(1),
            ECOSYSTEM_GPUI_KIT => gpui_kit_count = gpui_kit_count.saturating_add(1),
            ECOSYSTEM_NSH => nsh_count = nsh_count.saturating_add(1),
            _ => {}
        }
        let (name_off, name_len) = strtab.push(&e.name);
        let (category_off, category_len) = strtab.push(&e.category);
        let (path_off, path_len) = strtab.push(&e.path);
        let content_hash = bun_wyhash::hash_with_seed(
            u64::from(e.ecosystem) << 8 | u64::from(e.kind),
            format!("{}|{}|{}", e.name, e.category, e.path).as_bytes(),
        );
        records.push(AuiCatalogRecord {
            ecosystem: e.ecosystem,
            kind: e.kind,
            flags: U16Le::new(e.flags),
            metric: U32Le::new(e.metric),
            name_off: U32Le::new(name_off),
            name_len: U32Le::new(name_len),
            category_off: U32Le::new(category_off),
            category_len: U32Le::new(category_len),
            path_off: U32Le::new(path_off),
            path_len: U32Le::new(path_len),
            content_hash: U64Le::new(content_hash),
        });
    }

    let rec_bytes = records.as_bytes();
    let mut payload = Vec::with_capacity(rec_bytes.len() + strtab.buf.len());
    payload.extend_from_slice(rec_bytes);
    payload.extend_from_slice(&strtab.buf);
    let checksum = bun_wyhash::hash(&payload);

    let header = AuiCatalogHeader {
        magic: AUI_CATALOG_MAGIC,
        version: U16Le::new(AUI_CATALOG_VERSION),
        flags: U16Le::new(CAT_FLAG_ZEROCOPY_VERIFIED),
        record_count: U32Le::new(u32::try_from(records.len()).unwrap_or(u32::MAX)),
        string_table_bytes: U32Le::new(u32::try_from(strtab.buf.len()).unwrap_or(u32::MAX)),
        wgpu_count: U32Le::new(wgpu_count),
        gpui_count: U32Le::new(gpui_count),
        gpui_kit_count: U32Le::new(gpui_kit_count),
        nsh_count: U32Le::new(nsh_count),
        checksum: U64Le::new(checksum),
    };

    let mut out = Vec::with_capacity(size_of::<AuiCatalogHeader>() + payload.len());
    out.extend_from_slice(header.as_bytes());
    out.extend_from_slice(&payload);
    out
}

/// Zero-copy parse and `bun_wyhash::hash` verification of an `AYC1` catalog buffer.
pub fn parse_catalog(
    bytes: &[u8],
) -> Result<(&AuiCatalogHeader, &[AuiCatalogRecord], &[u8]), AuiCatalogError> {
    let (header, rest) =
        AuiCatalogHeader::ref_from_prefix(bytes).map_err(|_| AuiCatalogError::TruncatedHeader)?;
    if header.magic != AUI_CATALOG_MAGIC {
        return Err(AuiCatalogError::InvalidMagic);
    }
    let version = header.version.get();
    if version != AUI_CATALOG_VERSION {
        return Err(AuiCatalogError::UnsupportedVersion(version));
    }
    let count = header.record_count.get();
    if count > AUI_CATALOG_MAX_RECORDS {
        return Err(AuiCatalogError::TooManyRecords(count));
    }
    let rec_len = (count as usize).saturating_mul(size_of::<AuiCatalogRecord>());
    let str_len = header.string_table_bytes.get() as usize;
    if rest.len() != rec_len.saturating_add(str_len) {
        return Err(AuiCatalogError::TruncatedPayload);
    }
    let actual = bun_wyhash::hash(rest);
    let expected = header.checksum.get();
    if actual != expected {
        return Err(AuiCatalogError::ChecksumMismatch { expected, actual });
    }
    let (records, strtab) = <[AuiCatalogRecord]>::ref_from_prefix_with_elems(rest, count as usize)
        .map_err(|_| AuiCatalogError::TruncatedPayload)?;
    Ok((header, records, strtab))
}

/// Encode disassembled NSH platform backend descriptors into a zero-copy `NSH1` wire buffer.
#[must_use]
pub fn encode_nsh_backends(backends: &[NshBackendInput]) -> Vec<u8> {
    let mut strtab = StringTableBuilder::new();
    let mut records = Vec::with_capacity(backends.len());

    for b in backends {
        let (name_off, name_len) = strtab.push(&b.name);
        let (crate_off, crate_len) = strtab.push(&b.crate_name);
        let descriptor_hash = bun_wyhash::hash_with_seed(
            u64::from(b.cap_flags),
            format!("{}|{}|{}", b.backend_id, b.name, b.crate_name).as_bytes(),
        );
        records.push(AuiNshBackendRecord {
            backend_id: b.backend_id,
            idiom: b.idiom,
            max_surface_fps: U16Le::new(b.max_surface_fps),
            cap_flags: U32Le::new(b.cap_flags),
            name_off: U32Le::new(name_off),
            name_len: U32Le::new(name_len),
            crate_off: U32Le::new(crate_off),
            crate_len: U32Le::new(crate_len),
            descriptor_hash: U64Le::new(descriptor_hash),
        });
    }

    let rec_bytes = records.as_bytes();
    let mut payload = Vec::with_capacity(rec_bytes.len() + strtab.buf.len());
    payload.extend_from_slice(rec_bytes);
    payload.extend_from_slice(&strtab.buf);
    let checksum = bun_wyhash::hash(&payload);

    let header = AuiCatalogHeader {
        magic: AUI_NSH_MAGIC,
        version: U16Le::new(AUI_CATALOG_VERSION),
        flags: U16Le::new(CAT_FLAG_ZEROCOPY_VERIFIED),
        record_count: U32Le::new(u32::try_from(records.len()).unwrap_or(u32::MAX)),
        string_table_bytes: U32Le::new(u32::try_from(strtab.buf.len()).unwrap_or(u32::MAX)),
        wgpu_count: U32Le::new(0),
        gpui_count: U32Le::new(0),
        gpui_kit_count: U32Le::new(0),
        nsh_count: U32Le::new(u32::try_from(records.len()).unwrap_or(u32::MAX)),
        checksum: U64Le::new(checksum),
    };

    let mut out = Vec::with_capacity(size_of::<AuiCatalogHeader>() + payload.len());
    out.extend_from_slice(header.as_bytes());
    out.extend_from_slice(&payload);
    out
}

/// Zero-copy parse and `bun_wyhash::hash` verification of an `NSH1` backend descriptor buffer.
pub fn parse_nsh_backends(
    bytes: &[u8],
) -> Result<(&AuiCatalogHeader, &[AuiNshBackendRecord], &[u8]), AuiCatalogError> {
    let (header, rest) =
        AuiCatalogHeader::ref_from_prefix(bytes).map_err(|_| AuiCatalogError::TruncatedHeader)?;
    if header.magic != AUI_NSH_MAGIC {
        return Err(AuiCatalogError::InvalidMagic);
    }
    let version = header.version.get();
    if version != AUI_CATALOG_VERSION {
        return Err(AuiCatalogError::UnsupportedVersion(version));
    }
    let count = header.record_count.get();
    if count > AUI_CATALOG_MAX_RECORDS {
        return Err(AuiCatalogError::TooManyRecords(count));
    }
    let rec_len = (count as usize).saturating_mul(size_of::<AuiNshBackendRecord>());
    let str_len = header.string_table_bytes.get() as usize;
    if rest.len() != rec_len.saturating_add(str_len) {
        return Err(AuiCatalogError::TruncatedPayload);
    }
    let actual = bun_wyhash::hash(rest);
    let expected = header.checksum.get();
    if actual != expected {
        return Err(AuiCatalogError::ChecksumMismatch { expected, actual });
    }
    let (records, strtab) =
        <[AuiNshBackendRecord]>::ref_from_prefix_with_elems(rest, count as usize)
            .map_err(|_| AuiCatalogError::TruncatedPayload)?;
    Ok((header, records, strtab))
}

/// Borrow a UTF-8 string directly from the zero-copy string table without allocating.
pub fn record_str(strtab: &[u8], off: u32, len: u32) -> Result<&str, AuiCatalogError> {
    let start = off as usize;
    let end = start
        .checked_add(len as usize)
        .ok_or(AuiCatalogError::StringOutOfBounds)?;
    let slice = strtab
        .get(start..end)
        .ok_or(AuiCatalogError::StringOutOfBounds)?;
    std::str::from_utf8(slice).map_err(|_| AuiCatalogError::InvalidUtf8)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn catalog_roundtrip_zerocopy_and_bun_wyhash_tamper_detection() {
        let entries = vec![
            CatalogEntryInput {
                ecosystem: ECOSYSTEM_WGPU,
                kind: KIND_SHADER,
                flags: CAT_FLAG_ACTIVE | CAT_FLAG_GPU_ACCELERATED | CAT_FLAG_ZEROCOPY_VERIFIED,
                metric: 128,
                name: "boids/compute.wgsl".to_owned(),
                category: "wgpu-showcase".to_owned(),
                path: "examples/upstream/wgpu/features/boids/compute.wgsl".to_owned(),
            },
            CatalogEntryInput {
                ecosystem: ECOSYSTEM_GPUI,
                kind: KIND_APP,
                flags: CAT_FLAG_ACTIVE | CAT_FLAG_FEATURED,
                metric: 96_100,
                name: "zed".to_owned(),
                category: "Apps/Developer Tools".to_owned(),
                path: "https://github.com/zed-industries/zed".to_owned(),
            },
            CatalogEntryInput {
                ecosystem: ECOSYSTEM_GPUI_KIT,
                kind: KIND_THEME,
                flags: CAT_FLAG_ACTIVE,
                metric: 24,
                name: "tokyonight".to_owned(),
                category: "gpui-themes".to_owned(),
                path: "crates/aui_design/data/gpui-themes/tokyonight.json".to_owned(),
            },
            CatalogEntryInput {
                ecosystem: ECOSYSTEM_NSH,
                kind: KIND_STORY,
                flags: CAT_FLAG_ACTIVE | CAT_FLAG_GPU_ACCELERATED,
                metric: 1,
                name: "el-dock.tsx".to_owned(),
                category: "nsh-demos".to_owned(),
                path: "examples/upstream/nsh/demos/el-dock.tsx".to_owned(),
            },
        ];

        let mut bytes = encode_catalog(&entries);
        let (hdr, recs, strtab) = parse_catalog(&bytes).expect("valid AYC1 catalog");
        assert_eq!(hdr.magic, AUI_CATALOG_MAGIC);
        assert_eq!(hdr.record_count.get(), 4);
        assert_eq!(hdr.wgpu_count.get(), 1);
        assert_eq!(hdr.gpui_count.get(), 1);
        assert_eq!(hdr.gpui_kit_count.get(), 1);
        assert_eq!(hdr.nsh_count.get(), 1);
        assert_ne!(hdr.checksum.get(), 0);
        assert_eq!(
            record_str(strtab, recs[0].name_off.get(), recs[0].name_len.get()).expect("str"),
            "boids/compute.wgsl"
        );
        assert_eq!(
            record_str(strtab, recs[1].name_off.get(), recs[1].name_len.get()).expect("str"),
            "zed"
        );

        // Flip 1 byte in payload -> bun_wyhash must reject!
        let last = bytes.len() - 1;
        bytes[last] ^= 0x01;
        assert!(matches!(
            parse_catalog(&bytes),
            Err(AuiCatalogError::ChecksumMismatch { .. })
        ));
    }

    #[test]
    fn nsh_backend_table_roundtrips_zerocopy() {
        let backends = vec![
            NshBackendInput {
                backend_id: 0,
                idiom: NSH_IDIOM_EMBEDDED,
                max_surface_fps: 120,
                cap_flags: NSH_CAP_GPU_VIEWS
                    | NSH_CAP_SHADER
                    | NSH_CAP_TAFFY_LAYOUT
                    | NSH_CAP_EMBED_HOST,
                name: "gpui".to_owned(),
                crate_name: "nsh-platform-gpui".to_owned(),
            },
            NshBackendInput {
                backend_id: 1,
                idiom: NSH_IDIOM_TERMINAL,
                max_surface_fps: 60,
                cap_flags: NSH_CAP_TAFFY_LAYOUT | NSH_CAP_TERMINAL_CELLS | NSH_CAP_HOT_RELOAD,
                name: "tui".to_owned(),
                crate_name: "nsh-platform-tui".to_owned(),
            },
        ];
        let bytes = encode_nsh_backends(&backends);
        let (hdr, recs, strtab) = parse_nsh_backends(&bytes).expect("valid NSH1");
        assert_eq!(hdr.record_count.get(), 2);
        assert_eq!(recs[0].max_surface_fps.get(), 120);
        assert_eq!(
            record_str(strtab, recs[1].crate_off.get(), recs[1].crate_len.get()).expect("crate"),
            "nsh-platform-tui"
        );
    }
}
