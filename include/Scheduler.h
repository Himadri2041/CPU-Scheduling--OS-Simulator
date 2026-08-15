#pragma once

#include <memory>
#include <string>
#include <vector>

struct Process {
    int pid{};
    int arrival{};
    int burst{};
    int priority{};
};

struct Segment {
    int pid{};       // -1 means CPU idle, -2 means Context Switch overhead
    int start{};
    int end{};
};

struct ProcessResult {
    int pid{};
    int completion{};
    int turnaround{};
    int waiting{};
    int response{};
};

struct ScheduleResult {
    std::string algorithm;
    std::vector<Segment> gantt;
    std::vector<ProcessResult> processes;
    double avgWaiting{};
    double avgTurnaround{};
    double avgResponse{};
    double cpuUtilization{};
    double throughput{};
    int totalTime{};
    int idleTime{};
    int contextSwitchTime{};
};

struct SchedulerOptions {
    int quantum{2};
    int contextSwitch{0};
    bool higherPriorityFirst{false}; // false: lower number = higher priority (UNIX style); true: higher number = higher priority
};

class Scheduler {
public:
    virtual ~Scheduler() = default;
    virtual std::string name() const = 0;
    virtual ScheduleResult run(const std::vector<Process>& processes,
                               const SchedulerOptions& options = {}) const = 0;
};

class FCFSScheduler final : public Scheduler {
public:
    std::string name() const override;
    ScheduleResult run(const std::vector<Process>&, const SchedulerOptions& options = {}) const override;
};

class SJFScheduler final : public Scheduler {
public:
    std::string name() const override;
    ScheduleResult run(const std::vector<Process>&, const SchedulerOptions& options = {}) const override;
};

class SRTFScheduler final : public Scheduler {
public:
    std::string name() const override;
    ScheduleResult run(const std::vector<Process>&, const SchedulerOptions& options = {}) const override;
};

class PriorityScheduler final : public Scheduler {
public:
    std::string name() const override;
    ScheduleResult run(const std::vector<Process>&, const SchedulerOptions& options = {}) const override;
};

class PreemptivePriorityScheduler final : public Scheduler {
public:
    std::string name() const override;
    ScheduleResult run(const std::vector<Process>&, const SchedulerOptions& options = {}) const override;
};

class RoundRobinScheduler final : public Scheduler {
public:
    std::string name() const override;
    ScheduleResult run(const std::vector<Process>&, const SchedulerOptions& options = {}) const override;
};

class HRRNScheduler final : public Scheduler {
public:
    std::string name() const override;
    ScheduleResult run(const std::vector<Process>&, const SchedulerOptions& options = {}) const override;
};

class LJFScheduler final : public Scheduler {
public:
    std::string name() const override;
    ScheduleResult run(const std::vector<Process>&, const SchedulerOptions& options = {}) const override;
};

class LRTFScheduler final : public Scheduler {
public:
    std::string name() const override;
    ScheduleResult run(const std::vector<Process>&, const SchedulerOptions& options = {}) const override;
};

std::unique_ptr<Scheduler> createScheduler(const std::string& algorithm);
