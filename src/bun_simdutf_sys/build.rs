//! Compiles Bun's verbatim `bun-simdutf.cpp` against the standalone simdutf 7.7.1 amalgamation
//! (`simdutf.h`/`simdutf.cpp`, MIT/Apache-2.0) instead of WebKit's `wtf/SIMDUTF.h`.
fn main() {
    println!("cargo:rerun-if-changed=bun-simdutf.cpp");
    println!("cargo:rerun-if-changed=simdutf.cpp");
    println!("cargo:rerun-if-changed=simdutf.h");
    println!("cargo:rerun-if-changed=wtf/SIMDUTF.h");
    let mut b = cc::Build::new();
    b.cpp(true).include(".").warnings(false);
    if std::env::var("CARGO_CFG_TARGET_ENV").as_deref() != Ok("msvc") {
        b.flag("-std=c++17");
    }
    b.file("bun-simdutf.cpp")
        .file("simdutf.cpp")
        .compile("bun_simdutf");
}
