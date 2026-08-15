#include "Scheduler.h"
#include "crow.h"
#include <nlohmann/json.hpp>

#include <fstream>
#include <iostream>
#include <sstream>

using json = nlohmann::json;

static std::string readFile(const std::string& path) {
    std::ifstream in(path);
    if (!in) return "";
    std::ostringstream ss;
    ss << in.rdbuf();
    return ss.str();
}

static json serializeResult(const ScheduleResult& result) {
    json out;
    out["algorithm"] = result.algorithm;
    out["gantt"] = json::array();

    for (const auto& s : result.gantt) {
        out["gantt"].push_back({
            {"pid", s.pid},
            {"start", s.start},
            {"end", s.end}
        });
    }

    out["processes"] = json::array();
    for (const auto& p : result.processes) {
        out["processes"].push_back({
            {"pid", p.pid},
            {"completion", p.completion},
            {"turnaround", p.turnaround},
            {"waiting", p.waiting},
            {"response", p.response}
        });
    }

    out["metrics"] = {
        {"avgWaiting", result.avgWaiting},
        {"avgTurnaround", result.avgTurnaround},
        {"avgResponse", result.avgResponse},
        {"cpuUtilization", result.cpuUtilization},
        {"throughput", result.throughput},
        {"totalTime", result.totalTime},
        {"idleTime", result.idleTime},
        {"contextSwitchTime", result.contextSwitchTime}
    };
    return out;
}

int main() {
    crow::SimpleApp app;

    CROW_ROUTE(app, "/")([] {
        auto page = readFile("web/index.html");
        if (page.empty()) return crow::response(404, "web/index.html not found");
        crow::response res(page);
        res.set_header("Content-Type", "text/html");
        return res;
    });

    CROW_ROUTE(app, "/style.css")([] {
        auto page = readFile("web/style.css");
        crow::response res(page);
        res.set_header("Content-Type", "text/css");
        return res;
    });

    CROW_ROUTE(app, "/app.js")([] {
        auto page = readFile("web/app.js");
        crow::response res(page);
        res.set_header("Content-Type", "application/javascript");
        return res;
    });

    CROW_ROUTE(app, "/api/schedule").methods(crow::HTTPMethod::POST)
    ([](const crow::request& req) {
        try {
            const auto body = json::parse(req.body);

            std::string algorithm = body.at("algorithm").get<std::string>();
            SchedulerOptions opts;
            opts.quantum = body.value("quantum", 2);
            opts.contextSwitch = body.value("contextSwitch", 0);
            opts.higherPriorityFirst = body.value("higherPriorityFirst", false);

            std::vector<Process> processes;
            for (const auto& item : body.at("processes")) {
                processes.push_back({
                    item.at("pid").get<int>(),
                    item.at("arrival").get<int>(),
                    item.at("burst").get<int>(),
                    item.value("priority", 0)
                });
            }

            auto scheduler = createScheduler(algorithm);
            auto result = scheduler->run(processes, opts);
            json out = serializeResult(result);

            crow::response res(out.dump());
            res.set_header("Content-Type", "application/json");
            return res;
        } catch (const std::exception& e) {
            json error = {{"error", e.what()}};
            crow::response res(400, error.dump());
            res.set_header("Content-Type", "application/json");
            return res;
        }
    });

    CROW_ROUTE(app, "/api/compare").methods(crow::HTTPMethod::POST)
    ([](const crow::request& req) {
        try {
            const auto body = json::parse(req.body);
            SchedulerOptions opts;
            opts.quantum = body.value("quantum", 2);
            opts.contextSwitch = body.value("contextSwitch", 0);
            opts.higherPriorityFirst = body.value("higherPriorityFirst", false);

            std::vector<Process> processes;
            for (const auto& item : body.at("processes")) {
                processes.push_back({
                    item.at("pid").get<int>(),
                    item.at("arrival").get<int>(),
                    item.at("burst").get<int>(),
                    item.value("priority", 0)
                });
            }

            std::vector<std::string> algorithms = {
                "FCFS", "SJF", "SRTF", "Priority (Non-Preemptive)",
                "Priority (Preemptive)", "Round Robin", "HRRN", "LJF", "LRTF"
            };

            json out = json::array();
            for (const auto& algo : algorithms) {
                try {
                    auto scheduler = createScheduler(algo);
                    auto result = scheduler->run(processes, opts);
                    out.push_back(serializeResult(result));
                } catch (...) {
                    // skip unsupported
                }
            }

            crow::response res(out.dump());
            res.set_header("Content-Type", "application/json");
            return res;
        } catch (const std::exception& e) {
            json error = {{"error", e.what()}};
            crow::response res(400, error.dump());
            res.set_header("Content-Type", "application/json");
            return res;
        }
    });

    std::cout << "CPU Scheduling Simulator running at http://localhost:18080\n";
    app.port(18080).multithreaded().run();
}
