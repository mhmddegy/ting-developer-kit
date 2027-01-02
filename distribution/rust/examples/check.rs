use ting_updater::{Action, Session};
fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args: Vec<_> = std::env::args_os().skip(1).collect();
    let [updater, config, directory] = args.as_slice() else {
        return Err("usage: check UPDATER CONFIG INSTALL_DIR".into());
    };
    let session = Session::start(updater, Action::Check, config, directory, "en")?;
    let result = session.wait(|e| println!("Downloaded {:?}", e.bytes_done))?;
    println!("Update available: {:?}", result.update_available);
    Ok(())
}
