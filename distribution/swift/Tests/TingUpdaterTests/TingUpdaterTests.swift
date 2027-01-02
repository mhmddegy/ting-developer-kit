import Foundation
import XCTest
@testable import TingUpdater

final class TingUpdaterTests: XCTestCase {
    func testStream() throws {
        var stream = EventStream(action: .news)
        var received: [Event] = []
        for byte in "{\"type\":\"progress\",\"action\":\"news\"}\n{\"type\":\"result\",\"action\":\"news\",\"news\":{\"news\":\"你好\",\"notice\":\"hi\"}}\n".utf8 {
            try stream.append(Data([byte])) { received.append($0) }
        }
        XCTAssertEqual(received.count, 1)
        XCTAssertEqual(try stream.finish(exit: 0).news?.news, "你好")
        XCTAssertThrowsError(try stream.finish(exit: 1))
        XCTAssertThrowsError(try stream.append(Data("bad".utf8)) { _ in })
    }
    func testInvalid() {
        XCTAssertThrowsError(try Session(updater: "relative", action: .check, config: "x", directory: "y"))
        var stream = EventStream(action: .check)
        XCTAssertThrowsError(try stream.finish(exit: 0))
        XCTAssertThrowsError(try stream.append(Data("{}\n".utf8)) { _ in })
    }
    func testFixture() throws {
        guard let exe = ProcessInfo.processInfo.environment["TING_TEST_MOCK"] else {
            throw XCTSkip("Set TING_TEST_MOCK to the native mock executable")
        }
        let dir = URL(fileURLWithPath: exe).deletingLastPathComponent()
        func start(_ action: Action) throws -> Session {
            try Session(updater: exe, action: action,
                        config: dir.appendingPathComponent("test & config.json").path,
                        directory: dir.appendingPathComponent("game dir").path, locale: "fr")
        }
        let s = try start(.update)
        let r = try s.wait { e in
            XCTAssertEqual(e.bytesDone, 123)
            do { try s.pause(); try s.resume() } catch { XCTFail("control failed") }
        }
        XCTAssertEqual(r.downloadedFiles, 3)
        XCTAssertThrowsError(try s.wait())
        let cancelled = try start(.update)
        try cancelled.cancel()
        XCTAssertThrowsError(try cancelled.wait()) { error in
            guard case UpdaterError.updater(let e) = error else { return XCTFail("missing error") }
            XCTAssertEqual(e.code, "cancelled")
        }
        XCTAssertEqual(try start(.news).wait().news?.notice, "beta")
        for action in [Action.check, .launch, .repair] {
            XCTAssertThrowsError(try start(action).wait())
        }
    }
}
