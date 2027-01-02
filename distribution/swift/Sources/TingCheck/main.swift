import Foundation
import TingUpdater

let arguments = CommandLine.arguments
guard arguments.count == 4 else {
    print("usage: ting-check UPDATER CONFIG INSTALL_DIR")
    exit(2)
}
do {
    let session = try Session(updater: arguments[1], action: .check,
                              config: arguments[2], directory: arguments[3])
    let result = try session.wait()
    print("Update available: \(result.updateAvailable == true)")
} catch UpdaterError.updater(let event) {
    print(event.code ?? "error", event.message ?? "")
    exit(1)
} catch {
    print("Could not complete check.")
    exit(1)
}
