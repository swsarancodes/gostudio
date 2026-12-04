//! The gs-wasm WebAssembly module (`gs_wasm.wasm`).
//!
//! The module's C ABI exports (`gs-wasm`'s `abi`, wasm32 only) and its
//! allocator live in [`gs_wasm`]; a cdylib exports its dependencies'
//! `#[unsafe(no_mangle)]` functions. This crate only makes the cdylib, so the
//! release profile's LTO applies to it.

use gs_wasm as _;
