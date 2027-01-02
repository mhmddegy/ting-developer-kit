use ting_updater::{Action, Error, Session};

#[test]
#[ignore = "Set TING_TEST_MOCK to the absolute native/tests/mock.cpp fixture binary"]
fn fixture() {
    let exe = std::path::PathBuf::from(std::env::var_os("TING_TEST_MOCK").unwrap());
    let start = |action| {
        Session::start(
            &exe,
            action,
            exe.with_file_name("test & config.json"),
            exe.with_file_name("game dir"),
            "fr",
        )
        .unwrap()
    };
    let session = start(Action::Update);
    let control = session.control();
    let r = session
        .wait(|e| {
            assert_eq!(e.bytes_done, Some(123));
            control.pause().unwrap();
            control.resume().unwrap();
        })
        .unwrap();
    assert_eq!(r.downloaded_files, Some(3));
    assert!(control.cancel().is_err());
    let session = start(Action::Update);
    session.control().cancel().unwrap();
    assert!(matches!(session.wait(|_| {}), Err(Error::Updater(_))));
    assert_eq!(
        start(Action::News)
            .wait(|_| {})
            .unwrap()
            .news
            .unwrap()
            .notice,
        "beta"
    );
    for action in [Action::Check, Action::Repair, Action::Launch] {
        assert!(matches!(start(action).wait(|_| {}), Err(Error::Protocol)));
    }
}
