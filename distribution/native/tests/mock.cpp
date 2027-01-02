#include <iostream>
#include <string>

int main(int argc, char **argv) {
    if (argc != 8 || std::string(argv[2]) != "--config" || std::string(argv[4]) != "--dir" ||
        std::string(argv[6]) != "--locale" || std::string(argv[7]) != "fr" ||
        std::string(argv[3]).find("test & config.json") == std::string::npos ||
        std::string(argv[5]).find("game dir") == std::string::npos) return 5;
    const std::string action = argv[1];
    if (action == "update") {
        std::cout << R"({"type":"progress","action":"update","bytesDone":123,"bytesTotal":456})" << std::endl;
        std::string cmd;
        if (!std::getline(std::cin, cmd)) return 6;
        if (cmd == "cancel") {
            std::cout << R"({"type":"error","action":"update","code":"cancelled"})" << std::endl;
            return 1;
        }
        if (cmd != "pause" || !std::getline(std::cin, cmd) || cmd != "resume") return 7;
        std::cout << R"({"type":"result","action":"update","releaseId":"ok","downloadedFiles":3})" << std::endl;
    } else if (action == "news") {
        std::cout << R"({"type":"result","action":"news","news":{"news":"hi","notice":"beta"}})" << std::endl;
    } else if (action == "repair") {
        std::cout << R"({"type":"result","action":"repair"})" << std::endl;
        return 1;
    } else if (action == "launch") {
        std::cout << R"({"type":"result","action":"launch"})" << std::endl << "broken" << std::endl;
    } else {
        std::cout << R"({"type":"progress","action":"check"})" << std::endl;
    }
}
