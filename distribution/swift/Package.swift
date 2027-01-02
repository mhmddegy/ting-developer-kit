// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "TingUpdater",
    products: [
        .library(name: "TingUpdater", targets: ["TingUpdater"]),
        .executable(name: "ting-check", targets: ["TingCheck"])
    ],
    targets: [
        .target(name: "TingUpdater"),
        .executableTarget(name: "TingCheck", dependencies: ["TingUpdater"]),
        .testTarget(name: "TingUpdaterTests", dependencies: ["TingUpdater"])
    ]
)
