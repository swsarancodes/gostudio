//! Settings › General › "Open Projects In": Separate Windows (the default)
//! or Tabs. The shell holds the mode (`gs_shell::tabs_mode`); this keeps it
//! following the setting.
use gpui::App;
use gs_kernel::KernelHandle;

/// Projects open in tabs only when Tabs is explicitly selected.
pub(crate) fn setting(kernel: &KernelHandle) -> bool {
    kernel
        .state()
        .settings
        .get("openProjectsIn")
        .and_then(gs_model::Value::as_str)
        == Some("tabs")
}

/// The setting changed: the shell follows it (the next project opened opens
/// by it; `gs_shell::apply_tabs_mode` says what happens to windows already
/// open) and every window redraws its bar.
pub(crate) fn follow(kernel: &KernelHandle, cx: &mut App) {
    let tabs = setting(kernel);
    if tabs == gs_shell::tabs_mode() {
        return;
    }
    cx.defer(move |cx| {
        gs_shell::apply_tabs_mode(tabs);
        for editor in crate::entry::editors(cx) {
            editor.read(cx).host.borrow().sync_tabs();
        }
    });
}
