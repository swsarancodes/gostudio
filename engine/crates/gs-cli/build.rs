fn main() {
    // gs-cli links goStudio's FFmpeg through gs-media: find the dylibs in the
    // build gs-media linked against.
    if let Some(dir) = std::env::var_os("DEP_GS_MEDIA_NATIVE_FFMPEG_LIB") {
        println!(
            "cargo:rustc-link-arg-bins=-Wl,-rpath,{}",
            std::path::Path::new(&dir).display()
        );
    }
}
