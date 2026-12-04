//! Stable zero-copy `#[repr(C)]` ABI contract for dynamically loaded `ay` plugins (`cdylib`).
//!
//! Every `ay` plugin (`libay_plugin_<name>.{so,dylib,dll}`) exports exactly 3 C-ABI symbols:
//! - `ay_plugin_describe() -> AyPluginDescriptor`
//! - `ay_plugin_invoke(cmd_ptr, cmd_len, payload_ptr, payload_len, out_buf) -> i32`
//! - `ay_plugin_free(buf: AyPluginBuf)`
//!
//! Keeping this crate dependency-free guarantees the lean `ay` core binary never links heavy
//! GPU/UI/JS dependencies (`wgpu`, `naga`, `gpui`, `blitz`, `dioxus`, `boa_engine`, `egui`).

#![allow(unsafe_code)]

use std::ptr;
use std::slice;

/// Current binary ABI version. Major bumps reject incompatible plugin `.so`/`.dll`/`.dylib` files.
pub const AY_PLUGIN_ABI_VERSION: u32 = 1;

/// Status codes returned by `ay_plugin_invoke`.
pub mod status {
    pub const OK: i32 = 0;
    pub const ERR_INVALID_ARG: i32 = -1;
    pub const ERR_UNKNOWN_CMD: i32 = -2;
    pub const ERR_RUNTIME: i32 = -3;
    pub const ERR_PANIC: i32 = -4;
    pub const ERR_ABI_MISMATCH: i32 = -5;
}

/// Capability bitmask advertised in [`AyPluginDescriptor::capabilities`].
pub mod cap {
    pub const JS_ENGINE: u64 = 1 << 0;
    pub const UI_NATIVE: u64 = 1 << 1;
    pub const UI_MACROS: u64 = 1 << 2;
    pub const DX_CLI: u64 = 1 << 3;
    pub const HTML_CSS: u64 = 1 << 4;
    pub const UI_GPUI: u64 = 1 << 5;
    pub const UI_EGUI: u64 = 1 << 6;
    pub const AUI_SSR: u64 = 1 << 7;
    pub const HYBRID_GPU_CPU: u64 = 1 << 8;

    /// Decode capability bitmask into stable human-readable labels.
    #[must_use]
    pub fn names(mask: u64) -> Vec<&'static str> {
        let pairs = [
            (JS_ENGINE, "js-engine"),
            (UI_NATIVE, "ui-native"),
            (UI_MACROS, "ui-macros"),
            (DX_CLI, "dx-cli"),
            (HTML_CSS, "html-css"),
            (UI_GPUI, "ui-gpui"),
            (UI_EGUI, "ui-egui"),
            (AUI_SSR, "aui-ssr"),
            (HYBRID_GPU_CPU, "hybrid-gpu-cpu"),
        ];
        pairs
            .into_iter()
            .filter_map(|(bit, label)| ((mask & bit) != 0).then_some(label))
            .collect()
    }
}

/// Static plugin metadata returned by `ay_plugin_describe`.
#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct AyPluginDescriptor {
    pub abi_version: u32,
    pub _reserved: u32,
    pub capabilities: u64,
    pub name_ptr: *const u8,
    pub name_len: usize,
    pub version_ptr: *const u8,
    pub version_len: usize,
}

impl AyPluginDescriptor {
    /// Construct a descriptor backed by `'static` UTF-8 byte slices.
    #[must_use]
    pub const fn from_static(name: &'static str, version: &'static str, capabilities: u64) -> Self {
        Self {
            abi_version: AY_PLUGIN_ABI_VERSION,
            _reserved: 0,
            capabilities,
            name_ptr: name.as_ptr(),
            name_len: name.len(),
            version_ptr: version.as_ptr(),
            version_len: version.len(),
        }
    }
}

/// Owned byte buffer allocated by a plugin and released via `ay_plugin_free`.
#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct AyPluginBuf {
    pub ptr: *mut u8,
    pub len: usize,
    pub cap: usize,
}

impl AyPluginBuf {
    #[must_use]
    pub const fn empty() -> Self {
        Self {
            ptr: ptr::null_mut(),
            len: 0,
            cap: 0,
        }
    }

    /// Transfer ownership of a Rust `Vec<u8>` across the C ABI boundary.
    #[must_use]
    pub fn from_vec(mut bytes: Vec<u8>) -> Self {
        let len = bytes.len();
        let cap = bytes.capacity();
        let ptr = bytes.as_mut_ptr();
        std::mem::forget(bytes);
        Self { ptr, len, cap }
    }

    /// Reclaim and drop a buffer previously created by [`Self::from_vec`] in the same allocator.
    ///
    /// # Safety
    /// `self` must have been produced by [`Self::from_vec`] within the same dynamic library and
    /// must not be freed more than once.
    pub unsafe fn free(self) {
        if !self.ptr.is_null() && self.cap > 0 {
            // SAFETY: Preconditions guarantee `ptr`/`len`/`cap` came from `Vec::from_raw_parts`-compatible allocation.
            let _ = unsafe { Vec::from_raw_parts(self.ptr, self.len, self.cap) };
        }
    }
}

/// Function pointer signatures resolved by `ay_plugin_host`.
pub type DescribeFn = unsafe extern "C" fn() -> AyPluginDescriptor;
pub type InvokeFn = unsafe extern "C" fn(
    cmd_ptr: *const u8,
    cmd_len: usize,
    payload_ptr: *const u8,
    payload_len: usize,
    out_buf: *mut AyPluginBuf,
) -> i32;
pub type FreeFn = unsafe extern "C" fn(buf: AyPluginBuf);

/// Convert a C-ABI `(ptr, len)` pair into a validated Rust byte slice.
///
/// # Safety
/// If `len > 0`, `ptr` must point to `len` readable initialized bytes for lifetime `'a`.
#[inline]
pub unsafe fn read_ffi_slice<'a>(ptr: *const u8, len: usize) -> Result<&'a [u8], i32> {
    if len == 0 {
        return Ok(&[]);
    }
    if ptr.is_null() || len > isize::MAX as usize {
        return Err(status::ERR_INVALID_ARG);
    }
    // SAFETY: Non-null, valid length <= isize::MAX, caller guarantees readable initialized bytes.
    Ok(unsafe { slice::from_raw_parts(ptr, len) })
}

/// Export the 3 canonical C-ABI plugin symbols for any `ay` plugin crate.
#[macro_export]
macro_rules! export_ay_plugin {
    (name: $name:expr, version: $version:expr, caps: $caps:expr, handler: $handler:path) => {
        #[unsafe(no_mangle)]
        pub extern "C" fn ay_plugin_describe() -> $crate::AyPluginDescriptor {
            $crate::AyPluginDescriptor::from_static($name, $version, $caps)
        }

        /// # Safety
        /// `cmd_ptr`/`payload_ptr` must be valid readable buffers for `cmd_len`/`payload_len` bytes,
        /// and `out_buf` must be a valid writable pointer to an `AyPluginBuf`.
        #[unsafe(no_mangle)]
        pub unsafe extern "C" fn ay_plugin_invoke(
            cmd_ptr: *const u8,
            cmd_len: usize,
            payload_ptr: *const u8,
            payload_len: usize,
            out_buf: *mut $crate::AyPluginBuf,
        ) -> i32 {
            if out_buf.is_null() {
                return $crate::status::ERR_INVALID_ARG;
            }
            // SAFETY: `out_buf` checked non-null above and owned by caller.
            unsafe {
                *out_buf = $crate::AyPluginBuf::empty();
            }
            // SAFETY: Caller contract guarantees readable slices for duration of this call.
            let cmd_bytes = match unsafe { $crate::read_ffi_slice(cmd_ptr, cmd_len) } {
                Ok(b) => b,
                Err(code) => return code,
            };
            // SAFETY: Caller contract guarantees readable slices for duration of this call.
            let payload_bytes = match unsafe { $crate::read_ffi_slice(payload_ptr, payload_len) } {
                Ok(b) => b,
                Err(code) => return code,
            };
            let Ok(cmd) = std::str::from_utf8(cmd_bytes) else {
                return $crate::status::ERR_INVALID_ARG;
            };
            match std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                $handler(cmd, payload_bytes)
            })) {
                Ok(Ok(bytes)) => {
                    // SAFETY: `out_buf` is non-null and exclusively writable by this call.
                    unsafe {
                        *out_buf = $crate::AyPluginBuf::from_vec(bytes);
                    }
                    $crate::status::OK
                }
                Ok(Err((code, msg))) => {
                    // SAFETY: `out_buf` is non-null and exclusively writable by this call.
                    unsafe {
                        *out_buf = $crate::AyPluginBuf::from_vec(msg.into_bytes());
                    }
                    code
                }
                Err(_) => $crate::status::ERR_PANIC,
            }
        }

        /// # Safety
        /// `buf` must have been allocated by `ay_plugin_invoke` in this library and freed once.
        #[unsafe(no_mangle)]
        pub unsafe extern "C" fn ay_plugin_free(buf: $crate::AyPluginBuf) {
            // SAFETY: Caller returns ownership of buffer allocated by this library.
            unsafe {
                buf.free();
            }
        }

        #[unsafe(no_mangle)]
        pub unsafe extern "C" fn ay_plugin_free_ptr(buf: *const $crate::AyPluginBuf) {
            if buf.is_null() {
                return;
            }
            // SAFETY: Caller passes a valid pointer to AyPluginBuf returned by ay_plugin_invoke.
            unsafe {
                (*buf).free();
            }
        }
    };
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn capability_names_and_buf_roundtrip() {
        let caps = cap::JS_ENGINE | cap::UI_NATIVE | cap::HYBRID_GPU_CPU;
        assert_eq!(
            cap::names(caps),
            vec!["js-engine", "ui-native", "hybrid-gpu-cpu"]
        );

        let desc = AyPluginDescriptor::from_static("boa", "0.22.0", caps);
        assert_eq!(desc.abi_version, AY_PLUGIN_ABI_VERSION);
        assert_eq!(desc.name_len, 3);

        let buf = AyPluginBuf::from_vec(b"hello".to_vec());
        assert_eq!(buf.len, 5);
        // SAFETY: Allocated directly above in this same allocator.
        unsafe { buf.free() };
    }
}
