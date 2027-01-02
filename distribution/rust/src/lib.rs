//! Typed bindings to the separately distributed Ting player updater.
//! Run on a worker thread. See the crate README for the trust and path requirements.
use serde::Deserialize;
use std::{
    ffi::OsStr,
    fmt,
    io::{self, BufRead, BufReader, Read, Write},
    path::Path,
    process::{Child, ChildStdin, Command, Stdio},
    sync::{Arc, Mutex},
};

/// The updater always uses the active release, including after a publisher rollback.
#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Action {
    Check,
    Update,
    Repair,
    Launch,
    News,
}
impl Action {
    fn name(self) -> &'static str {
        match self {
            Self::Check => "check",
            Self::Update => "update",
            Self::Repair => "repair",
            Self::Launch => "launch",
            Self::News => "news",
        }
    }
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Progress,
    Result,
    Error,
}

#[derive(Debug, Deserialize)]
pub struct News {
    pub news: String,
    pub notice: String,
}

/// Optional fields depend on the action. Render message, news and path as plain text.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Event {
    #[serde(rename = "type")]
    pub kind: Kind,
    pub action: Action,
    pub code: Option<String>,
    pub message: Option<String>,
    pub project_id: Option<String>,
    pub release_id: Option<String>,
    pub update_available: Option<bool>,
    pub bytes_done: Option<i64>,
    pub bytes_total: Option<i64>,
    pub bytes_per_second: Option<i64>,
    pub eta_seconds: Option<i64>,
    pub path: Option<String>,
    pub downloaded_files: Option<i64>,
    pub reused_files: Option<i64>,
    pub pid: Option<i64>,
    pub news: Option<News>,
}

#[derive(Debug)]
pub enum Error {
    InvalidArguments,
    Io(io::Error),
    Protocol,
    Updater(Box<Event>),
}
impl From<io::Error> for Error {
    fn from(value: io::Error) -> Self {
        Self::Io(value)
    }
}
impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::InvalidArguments => f.write_str("Expected absolute paths and a non-empty locale"),
            Self::Io(e) => e.fmt(f),
            Self::Protocol => f.write_str("Invalid updater event stream or exit status"),
            Self::Updater(e) => f.write_str(e.message.as_deref().unwrap_or("Updater failed")),
        }
    }
}
impl std::error::Error for Error {}

/// Clone before moving the session to a worker. Commands are safe from other threads.
#[derive(Clone)]
pub struct Control(Arc<Mutex<Option<ChildStdin>>>);
impl Control {
    fn send(&self, line: &[u8]) -> io::Result<()> {
        let mut guard = self.0.lock().unwrap_or_else(|e| e.into_inner());
        guard
            .as_mut()
            .ok_or(io::ErrorKind::BrokenPipe)?
            .write_all(line)
    }
    pub fn pause(&self) -> io::Result<()> {
        self.send(b"pause\n")
    }
    pub fn resume(&self) -> io::Result<()> {
        self.send(b"resume\n")
    }
    pub fn cancel(&self) -> io::Result<()> {
        self.send(b"cancel\n")
    }
    fn close(&self) {
        self.0.lock().unwrap_or_else(|e| e.into_inner()).take();
    }
}

/// Dropping an unfinished session cancels it and waits for cleanup.
pub struct Session {
    child: Child,
    control: Control,
    action: Action,
    finished: bool,
}
impl Session {
    /// Start a trusted executable. Config must be the player configuration, never a publisher token.
    pub fn start(
        updater: impl AsRef<Path>,
        action: Action,
        config: impl AsRef<Path>,
        directory: impl AsRef<Path>,
        locale: &str,
    ) -> Result<Self, Error> {
        let (updater, config, directory) = (updater.as_ref(), config.as_ref(), directory.as_ref());
        if locale.is_empty()
            || !updater.is_absolute()
            || !config.is_absolute()
            || !directory.is_absolute()
        {
            return Err(Error::InvalidArguments);
        }
        #[cfg(windows)]
        if !updater
            .extension()
            .is_some_and(|ext| ext.eq_ignore_ascii_case("exe"))
        {
            return Err(Error::InvalidArguments);
        }
        let mut command = Command::new(updater);
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
        }
        let mut child = command
            .arg(action.name())
            .arg("--config")
            .arg(config)
            .arg("--dir")
            .arg(directory)
            .arg("--locale")
            .arg(OsStr::new(locale))
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()?;
        let control = Control(Arc::new(Mutex::new(child.stdin.take())));
        Ok(Self {
            child,
            control,
            action,
            finished: false,
        })
    }
    pub fn control(&self) -> Control {
        self.control.clone()
    }

    /// Stream progress, then require a single terminal event matching process status.
    pub fn wait(mut self, progress: impl FnMut(&Event)) -> Result<Event, Error> {
        let stdout = self.child.stdout.take().ok_or(Error::Protocol)?;
        let event = events(BufReader::new(stdout), self.action, progress)?;
        self.control.close();
        let status = self.child.wait()?;
        self.finished = true;
        match (event.kind, status.code()) {
            (Kind::Result, Some(0)) => Ok(event),
            (Kind::Error, Some(code)) if code != 0 => Err(Error::Updater(Box::new(event))),
            _ => Err(Error::Protocol),
        }
    }
}
impl Drop for Session {
    fn drop(&mut self) {
        if !self.finished {
            let _ = self.control.cancel();
            self.control.close();
            drop(self.child.stdout.take());
            let _ = self.child.wait();
        }
    }
}

fn events(
    mut reader: impl BufRead,
    action: Action,
    mut progress: impl FnMut(&Event),
) -> Result<Event, Error> {
    let mut terminal = None;
    let mut line = Vec::new();
    loop {
        line.clear();
        if reader
            .by_ref()
            .take(8 * 1024 * 1024 + 1)
            .read_until(b'\n', &mut line)?
            == 0
        {
            return terminal.ok_or(Error::Protocol);
        }
        if terminal.is_some() || line.pop() != Some(b'\n') {
            return Err(Error::Protocol);
        }
        let event: Event = serde_json::from_slice(&line).map_err(|_| Error::Protocol)?;
        if event.action != action {
            return Err(Error::Protocol);
        }
        match event.kind {
            Kind::Progress => progress(&event),
            _ => terminal = Some(event),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejects_invalid_streams() {
        for input in [
            "",
            "invalid\n",
            "{\"type\":\"result\",\"action\":\"news\"}\n",
            "{\"type\":\"progress\",\"action\":\"check\"}\n",
            "{\"type\":\"result\",\"action\":\"check\"}",
            "{\"type\":\"result\",\"action\":\"check\"}\n{}\n",
        ] {
            assert!(matches!(
                events(input.as_bytes(), Action::Check, |_| {}),
                Err(Error::Protocol)
            ));
        }
    }
    #[test]
    fn rejects_relative_paths() {
        assert!(matches!(
            Session::start("ting", Action::Check, "file", "dir", "fr"),
            Err(Error::InvalidArguments)
        ));
    }
    #[test]
    fn streams_progress() {
        let mut count = 0;
        let e = events(b"{\"type\":\"progress\",\"action\":\"update\",\"bytesDone\":10}\n{\"type\":\"result\",\"action\":\"update\",\"releaseId\":\"r1\"}\n".as_slice(), Action::Update, |e| {
            count += 1;
            assert_eq!(e.bytes_done, Some(10));
        }).unwrap();
        assert_eq!(count, 1);
        assert_eq!(e.release_id.as_deref(), Some("r1"));
    }
}
