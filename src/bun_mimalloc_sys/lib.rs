#![warn(unused_must_use)]
pub mod mimalloc;

// C implementation of the `mi_*` symbols declared above (mimalloc built by rustfs-mimalloc-sys).
extern crate rustfs_mimalloc_sys as _;
