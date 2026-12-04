//! The goStudio tools every agent sees, in one table. MCP agents (in-app
//! Claude Code and Codex, external MCP clients) see the MCP names; goStudio Agent sees
//! the same tools under its grouped names (tool + op). `gs_mcp`'s
//! `AGENT_TOOLS` and goStudio Agent's tool list both come from here, so the two can't
//! drift. Every other goStudio ability (editing, media, exports, panels,
//! extensions, the Store) is a `gs` call inside one type-checked script: one
//! Undo step that rolls back as a whole when it fails.

/// What goStudio Agent has for one MCP agent tool.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum GoAgent {
    /// goStudio Agent's tool and op, which run the same tool body.
    Op(&'static str, &'static str),
    /// goStudio Agent has none, and why.
    Without(&'static str),
}

use GoAgent::{Op, Without};

const PROJECT_CHOICE: &str = "goStudio Agent works in the one project its turn is attached to; choosing, creating and packaging projects is the person's";
const PROVIDER_THREADS: &str =
    "threads and delegation are for provider runs; goStudio Agent has its own agent tool for sub-agents";

/// Every goStudio tool an MCP agent sees, `run_script` first, with goStudio Agent's
/// counterpart.
pub const MCP: &[(&str, GoAgent)] = &[
    ("run_script", Op("script", "run")),
    // Seeing tools a script can't replace.
    ("render_frames", Op("look", "frames")),
    ("capture_panel", Op("look", "panel")),
    ("render_effect_lab", Op("look", "effect_lab")),
    // Session and project lifecycle.
    (
        "start_session",
        Without("the harness opens goStudio Agent's session on the attached project"),
    ),
    (
        "finish_session",
        Without("the harness ends goStudio Agent's session; each script is already one Undo step"),
    ),
    ("rollback_changes", Op("undo", "session")),
    ("list_projects", Without(PROJECT_CHOICE)),
    ("create_project", Without(PROJECT_CHOICE)),
    ("open_project", Without(PROJECT_CHOICE)),
    ("manage_project", Without(PROJECT_CHOICE)),
    (
        "save_project",
        Without("saving is the person's; goStudio Agent's edits stay in Undo"),
    ),
    // Background export polling.
    ("export_status", Op("export", "status")),
    // Threads and delegation.
    ("orchestrator_capabilities", Without(PROVIDER_THREADS)),
    ("delegate_task", Without(PROVIDER_THREADS)),
    ("task_status", Without(PROVIDER_THREADS)),
    ("task_cancel", Without(PROVIDER_THREADS)),
    ("task_send", Without(PROVIDER_THREADS)),
    ("thread_launch", Without(PROVIDER_THREADS)),
    ("thread_list", Without(PROVIDER_THREADS)),
    ("thread_read", Without(PROVIDER_THREADS)),
    ("thread_send", Without(PROVIDER_THREADS)),
    ("thread_watch", Without(PROVIDER_THREADS)),
    ("thread_unwatch", Without(PROVIDER_THREADS)),
    ("thread_cancel", Without(PROVIDER_THREADS)),
    (
        "publish_visual_reply",
        Without("the Agent panel shows goStudio Agent's captures itself"),
    ),
];

/// goStudio Agent's own ops, which no MCP tool has, as (tool, op or "*" for every op,
/// what an MCP agent uses instead). None of them edits the project.
pub const GOAGENT_OWN: &[(&str, &str, &str)] = &[
    ("script", "types", "run_script's types argument"),
    (
        "look",
        "view",
        "nothing: MCP results carry their images inline, goStudio Agent's come back as handles",
    ),
    (
        "docs",
        "*",
        "run_script's types and the api/ pack beside the extension staging folder",
    ),
    (
        "files",
        "*",
        "its own file tools in start_session's stagingDirectory (check compiles a staged package as publish does)",
    ),
    (
        "undo",
        "extension",
        "the person's extension History (goStudio Agent reverts a change set it published, with approval)",
    ),
    ("plan", "*", "its own plan tool (TodoWrite, update_plan)"),
    ("review", "*", "its own sub-agent"),
];

/// The MCP tools an agent sees besides `run_script`.
pub const AGENT_TOOLS: [&str; MCP.len() - 1] = {
    let mut out = [""; MCP.len() - 1];
    let mut at = 1;
    while at < MCP.len() {
        out[at - 1] = MCP[at].0;
        at += 1;
    }
    out
};

/// Whether goStudio Agent's model may call `tool`'s `op` directly. Every other op
/// goStudio Agent knows runs only as a script's `gs` call.
pub fn goagent_lists(tool: &str, op: &str) -> bool {
    MCP.iter()
        .any(|(_, goagent)| matches!(goagent, Op(t, o) if *t == tool && *o == op))
        || GOAGENT_OWN
            .iter()
            .any(|(t, o, _)| *t == tool && (*o == "*" || *o == op))
}

/// goStudio Agent's goStudio tools, in the order the model sees them.
pub fn goagent_tools() -> Vec<&'static str> {
    let mut out: Vec<&'static str> = vec![];
    let ops = MCP
        .iter()
        .filter_map(|(_, goagent)| match goagent {
            Op(tool, _) => Some(*tool),
            Without(_) => None,
        })
        .chain(GOAGENT_OWN.iter().map(|(tool, _, _)| *tool));
    for tool in ops {
        if !out.contains(&tool) {
            out.push(tool);
        }
    }
    out
}

/// The ops of goStudio Agent's `tool` its model may call ("*" for every op).
pub fn goagent_ops(tool: &str) -> Vec<&'static str> {
    MCP.iter()
        .filter_map(|(_, goagent)| match goagent {
            Op(t, op) if *t == tool => Some(*op),
            _ => None,
        })
        .chain(
            GOAGENT_OWN
                .iter()
                .filter(|(t, _, _)| *t == tool)
                .map(|(_, op, _)| *op),
        )
        .collect()
}

/// What goStudio Agent answers when its model calls an op that runs only inside a
/// script (an older thread's `edit`, `export video`, a panel or extension op).
pub fn script_only(tool: &str, op: &str) -> String {
    let name = if op.is_empty() {
        tool.to_owned()
    } else {
        format!("{tool} {op}")
    };
    format!(
        "goStudio Agent has no {name} tool: every edit, import, export, panel and extension change is one TypeScript script against gs (script op run), one Undo step that rolls back if it fails. script op types lists the gs functions."
    )
}
