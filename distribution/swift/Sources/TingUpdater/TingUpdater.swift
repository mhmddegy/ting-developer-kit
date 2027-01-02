import Foundation
#if os(Linux)
import Glibc
#endif

public enum Action: String, Codable, Sendable {
    case check, update, repair, launch, news
}

public struct Event: Decodable, Sendable {
    public enum Kind: String, Decodable, Sendable { case progress, result, error }
    public struct News: Decodable, Sendable {
        public let news: String
        public let notice: String
    }
    public let type: Kind
    public let action: Action
    public let code, message, projectId, releaseId, path: String?
    public let updateAvailable: Bool?
    public let bytesDone, bytesTotal, bytesPerSecond, etaSeconds: Int64?
    public let downloadedFiles, reusedFiles, pid: Int?
    public let news: News?
}

public enum UpdaterError: Error {
    case invalidArguments, invalidStream, closed, unsupportedHost
    case updater(Event)
}

struct EventStream {
    let action: Action
    private(set) var terminal: Event?
    private var partial = Data()
    private let decoder = JSONDecoder()

    init(action: Action) { self.action = action }

    mutating func append(_ chunk: Data, progress: (Event) -> Void) throws {
        var start = chunk.startIndex
        while start < chunk.endIndex {
            guard terminal == nil else { throw UpdaterError.invalidStream }
            let end = chunk[start...].firstIndex(of: 10) ?? chunk.endIndex
            guard partial.count + end - start <= 8 * 1024 * 1024 else {
                throw UpdaterError.invalidStream
            }
            partial.append(contentsOf: chunk[start..<end])
            if end == chunk.endIndex { return }
            guard let event = try? decoder.decode(Event.self, from: partial),
                  event.action == action else { throw UpdaterError.invalidStream }
            partial.removeAll(keepingCapacity: true)
            if event.type == .progress { progress(event) } else { terminal = event }
            start = end + 1
        }
    }

    func finish(exit: Int32) throws -> Event {
        guard partial.isEmpty, let event = terminal else { throw UpdaterError.invalidStream }
        if event.type == .error && exit != 0 { throw UpdaterError.updater(event) }
        guard event.type == .result && exit == 0 else { throw UpdaterError.invalidStream }
        return event
    }
}

/// Start with trusted absolute paths. Call wait once on a worker thread.
/// The lock serializes control writes and grants a single waiter exclusive
/// access to process completion and output. Controls may run on other threads.
public final class Session: @unchecked Sendable {
    public static let version = "1.0.0"
    private let action: Action
    private let process = Process()
    private let output = Pipe()
    private let lock = NSLock()
    private var input: FileHandle?
    private var waiting = false

    public init(updater: String, action: Action, config: String, directory: String,
                locale: String = "en") throws {
        self.action = action
        guard !locale.isEmpty, !locale.contains("\0"),
              [updater, config, directory].allSatisfy({
                  ($0 as NSString).isAbsolutePath && !$0.hasPrefix("~") && !$0.contains("\0")
              }) else { throw UpdaterError.invalidArguments }
        #if !os(Linux) && !os(Windows)
        throw UpdaterError.unsupportedHost
        #else
        process.executableURL = URL(fileURLWithPath: updater)
        process.arguments = [action.rawValue, "--config", config, "--dir", directory, "--locale", locale]
        process.standardOutput = output
        process.standardError = FileHandle.nullDevice
        #if os(Linux)
        // A socket permits MSG_NOSIGNAL without altering the host's signal handlers.
        var pair: [Int32] = [-1, -1]
        let flags = Int32(SOCK_STREAM.rawValue | SOCK_CLOEXEC.rawValue)
        guard socketpair(AF_UNIX, flags, 0, &pair) == 0 else { throw UpdaterError.closed }
        input = FileHandle(fileDescriptor: pair[0], closeOnDealloc: true)
        let child = FileHandle(fileDescriptor: pair[1], closeOnDealloc: true)
        process.standardInput = child
        defer { try? child.close() }
        #else
        let pipe = Pipe()
        input = pipe.fileHandleForWriting
        process.standardInput = pipe
        #endif
        try process.run()
        #endif
    }

    public func pause() throws { try sendCommand("pause\n") }
    public func resume() throws { try sendCommand("resume\n") }
    public func cancel() throws { try sendCommand("cancel\n") }

    private func sendCommand(_ text: String) throws {
        lock.lock()
        defer { lock.unlock() }
        guard let input else { throw UpdaterError.closed }
        let line = Data(text.utf8)
        #if os(Linux)
        try line.withUnsafeBytes { (bytes: UnsafeRawBufferPointer) in
            guard let base = bytes.baseAddress else { throw UpdaterError.closed }
            var offset = 0
            while offset < bytes.count {
                let sent = Glibc.send(input.fileDescriptor, base.advanced(by: offset),
                                      bytes.count - offset, Int32(MSG_NOSIGNAL))
                if sent < 0 && errno == EINTR { continue }
                guard sent > 0 else { throw UpdaterError.closed }
                offset += sent
            }
        }
        #else
        try input.write(contentsOf: line)
        #endif
    }

    private func cleanup() {
        lock.lock()
        try? input?.close()
        input = nil
        lock.unlock()
        try? output.fileHandleForReading.close()
        process.waitUntilExit()
    }

    // Read a single available block, even when the producer is paused and the
    // output pipe remains open. Waiting for a full buffer would hide progress.
    private func readBlock() throws -> Data {
        #if os(Linux)
        let fd = output.fileHandleForReading.fileDescriptor
        var bytes = [UInt8](repeating: 0, count: 16 * 1024)
        var count: Int
        repeat {
            count = bytes.withUnsafeMutableBytes { Glibc.read(fd, $0.baseAddress, $0.count) }
        } while count < 0 && errno == EINTR
        guard count >= 0 else { throw UpdaterError.closed }
        return Data(bytes.prefix(count))
        #else
        return output.fileHandleForReading.availableData
        #endif
    }

    /// Returns only when the terminal event and exit status agree.
    public func wait(progress: (Event) -> Void = { _ in }) throws -> Event {
        lock.lock()
        if waiting { lock.unlock(); throw UpdaterError.closed }
        waiting = true
        lock.unlock()
        var stream = EventStream(action: action)
        do {
            while true {
                let chunk = try readBlock()
                if chunk.isEmpty { break }
                try stream.append(chunk, progress: progress)
            }
        } catch {
            try? cancel()
            cleanup()
            throw error
        }
        cleanup()
        guard process.terminationReason == .exit else { throw UpdaterError.invalidStream }
        return try stream.finish(exit: process.terminationStatus)
    }

    deinit {
        if !waiting && process.isRunning {
            try? cancel()
            cleanup()
        }
    }
}
