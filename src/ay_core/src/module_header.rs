//! Lean 4–proven 32-byte zero-copy module header (`yoyo/src/formal/ZeroCopyAssembly.lean`).
//!
//! Shared by `ay` (`aphrody-core`) and `apps` (via `aphrody-core = { path = "../ay/src/ay_core" }`)
//! with zero duplication, zero allocation, and `#![forbid(unsafe_code)]`.

use core::mem::{align_of, size_of};

use zerocopy::{FromBytes, Immutable, IntoBytes, KnownLayout};

/// Magic bytes `"AYZC"` in little-endian (`0x435A_5941`).
pub const ZERO_COPY_MODULE_MAGIC: u32 = u32::from_le_bytes(*b"AYZC");
/// Current zero-copy module ABI version.
pub const ZERO_COPY_MODULE_ABI_VERSION: u16 = 1;

/// Flag bits proven in `ZeroCopyAssembly.lean` (`flagRequiredMask = 7`).
pub const FLAG_ZERO_JSC: u16 = 1;
pub const FLAG_LEAN_PROVEN: u16 = 2;
pub const FLAG_MX_VERIFIED: u16 = 4;
pub const FLAG_REQUIRED_MASK: u16 = FLAG_ZERO_JSC | FLAG_LEAN_PROVEN | FLAG_MX_VERIFIED;

/// Fixed 32-byte, 8-byte-aligned `#[repr(C)]` zero-copy header for any assembled module.
///
/// Exact layout proven by `ZeroCopyAssembly.header_size_exact` (`32` bytes) and
/// `ZeroCopyAssembly.header_align_8` (`32 % 8 == 0`).
#[repr(C)]
#[derive(Debug, Clone, Copy, PartialEq, Eq, FromBytes, IntoBytes, Immutable, KnownLayout)]
pub struct ZeroCopyModuleHeader {
    pub magic: u32,
    pub abi_version: u16,
    pub flags: u16,
    pub name_hash: u64,
    pub payload_len: u32,
    pub payload_hash32: u32,
    pub reserved: u64,
}

const _: () = assert!(size_of::<ZeroCopyModuleHeader>() == 32);
const _: () = assert!(align_of::<ZeroCopyModuleHeader>() == 8);

impl ZeroCopyModuleHeader {
    /// Construct a verified zero-copy header using `bun_wyhash` (64-bit name hash + 32-bit payload digest).
    #[must_use]
    pub fn new(name: &str, flags: u16, payload: &[u8]) -> Self {
        let name_hash = bun_wyhash::hash(name.as_bytes());
        let payload_hash32 = ((bun_wyhash::hash(payload) ^ name_hash) & 0xFFFF_FFFF) as u32;
        Self {
            magic: ZERO_COPY_MODULE_MAGIC,
            abi_version: ZERO_COPY_MODULE_ABI_VERSION,
            flags,
            name_hash,
            payload_len: payload.len() as u32,
            payload_hash32,
            reserved: 0,
        }
    }

    /// Returns `true` iff magic, ABI version, and all Lean/MX/zero-JSC flags are valid.
    #[must_use]
    pub const fn is_admitted(&self) -> bool {
        self.magic == ZERO_COPY_MODULE_MAGIC
            && self.abi_version == ZERO_COPY_MODULE_ABI_VERSION
            && (self.flags & FLAG_REQUIRED_MASK) == FLAG_REQUIRED_MASK
    }

    /// Zero-copy decode from a raw byte slice prefix.
    #[must_use]
    pub fn from_bytes_prefix(bytes: &[u8]) -> Option<(&Self, &[u8])> {
        let (header, rest) = Self::ref_from_prefix(bytes).ok()?;
        if !header.is_admitted() || rest.len() < header.payload_len as usize {
            return None;
        }
        Some((header, &rest[..header.payload_len as usize]))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn zerocopy_header_roundtrip_matches_lean_proof() {
        let payload = b"disassembled-upstream-primitive";
        let hdr = ZeroCopyModuleHeader::new("wgpu_naga_bridge", FLAG_REQUIRED_MASK, payload);
        assert!(hdr.is_admitted());
        assert_eq!(hdr.as_bytes().len(), 32);

        let mut frame = Vec::with_capacity(32 + payload.len());
        frame.extend_from_slice(hdr.as_bytes());
        frame.extend_from_slice(payload);

        let (decoded, decoded_payload) =
            ZeroCopyModuleHeader::from_bytes_prefix(&frame).expect("valid zero-copy frame");
        assert_eq!(*decoded, hdr);
        assert_eq!(decoded_payload, payload);
    }

    #[test]
    fn rejects_unproven_or_jsc_flagged_module() {
        let hdr = ZeroCopyModuleHeader::new("bad_webkit", FLAG_LEAN_PROVEN, b"x");
        assert!(!hdr.is_admitted());
        assert!(ZeroCopyModuleHeader::from_bytes_prefix(hdr.as_bytes()).is_none());
    }
}
