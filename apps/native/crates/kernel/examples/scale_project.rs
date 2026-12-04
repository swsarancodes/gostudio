//! Writes a synthetic large project (`gs_kernel::synthetic`) as a `.gsv`.
//! Keep the output out of the repository.
//!
//! cargo run --release -p gs-kernel --features synthetic --example scale_project -- 5000 /private/tmp/scale-5000.gsv
use gs_kernel::DocumentStore;
use gs_kernel::project_io::{SaveOptions, SaveTarget};

fn main() {
    let mut args = std::env::args().skip(1);
    let (Some(layers), Some(path)) = (args.next().and_then(|n| n.parse().ok()), args.next()) else {
        eprintln!("usage: scale_project LAYERS OUT.gsv");
        std::process::exit(2);
    };
    let mut store = DocumentStore::new_untitled(gs_kernel::synthetic::project(layers));
    let plan = store
        .prepare_save(
            SaveTarget::SaveAs {
                path: path.clone().into(),
                replace: true,
            },
            SaveOptions::default(),
        )
        .expect("prepare save");
    let receipt = plan.run().expect("save");
    store.finish_save(receipt).expect("finish save");
    println!("{path}: {layers} layers");
}
