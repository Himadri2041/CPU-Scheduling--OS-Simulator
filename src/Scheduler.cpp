#include "Scheduler.h"

#include <algorithm>
#include <cmath>
#include <memory>
#include <queue>
#include <stdexcept>
#include <unordered_map>
#include <unordered_set>

namespace {

void addSegment(std::vector<Segment>& g, int pid, int start, int end) {
    if (start >= end) return;
    if (!g.empty() && g.back().pid == pid && g.back().end == start) {
        g.back().end = end;
    } else {
        g.push_back({pid, start, end});
    }
}

ScheduleResult finish(const std::vector<Process>& p,
                      const std::vector<Segment>& g,
                      const std::string& algoName) {
    ScheduleResult out;
    out.algorithm = algoName;
    out.gantt = g;

    std::unordered_map<int, int> arrival, burst, completion, firstStart;
    for (const auto& x : p) {
        arrival[x.pid] = x.arrival;
        burst[x.pid] = x.burst;
    }

    for (const auto& s : g) {
        if (s.pid >= 0) {
            completion[s.pid] = s.end;
            if (!firstStart.count(s.pid)) firstStart[s.pid] = s.start;
        }
    }

    double totalW = 0, totalT = 0, totalR = 0;
    for (const auto& x : p) {
        int c = completion.count(x.pid) ? completion[x.pid] : x.arrival;
        int t = c - x.arrival;
        int w = t - x.burst;
        int r = firstStart.count(x.pid) ? (firstStart[x.pid] - x.arrival) : 0;
        if (w < 0) w = 0;
        if (r < 0) r = 0;

        out.processes.push_back({x.pid, c, t, w, r});
        totalW += w;
        totalT += t;
        totalR += r;
    }

    if (!p.empty()) {
        out.avgWaiting = totalW / static_cast<double>(p.size());
        out.avgTurnaround = totalT / static_cast<double>(p.size());
        out.avgResponse = totalR / static_cast<double>(p.size());
    }

    int busy = 0;
    int idle = 0;
    int cs = 0;
    int totalTime = 0;

    if (!g.empty()) {
        int start = g.front().start;
        int end = g.back().end;
        totalTime = end - start;

        for (const auto& s : g) {
            int duration = s.end - s.start;
            if (s.pid >= 0) busy += duration;
            else if (s.pid == -1) idle += duration;
            else if (s.pid == -2) cs += duration;
        }

        if (totalTime > 0) {
            out.cpuUtilization = (100.0 * busy) / totalTime;
            out.throughput = static_cast<double>(p.size()) / totalTime;
        }
    }

    out.totalTime = totalTime;
    out.idleTime = idle;
    out.contextSwitchTime = cs;

    std::sort(out.processes.begin(), out.processes.end(),
              [](const auto& a, const auto& b) { return a.pid < b.pid; });

    return out;
}

void validate(const std::vector<Process>& p) {
    if (p.empty()) throw std::invalid_argument("At least one process is required.");
    std::unordered_set<int> pids;
    for (const auto& x : p) {
        if (x.pid < 0 || x.arrival < 0 || x.burst <= 0)
            throw std::invalid_argument("Process attributes must be non-negative with burst > 0.");
        if (pids.count(x.pid))
            throw std::invalid_argument("Duplicate PID detected: " + std::to_string(x.pid));
        pids.insert(x.pid);
    }
}

bool comparePriority(int p1, int p2, bool higherIsBetter) {
    if (higherIsBetter) return p1 > p2;
    return p1 < p2;
}

} // namespace

// ==========================================
// FCFS
// ==========================================
std::string FCFSScheduler::name() const { return "FCFS"; }

ScheduleResult FCFSScheduler::run(const std::vector<Process>& input, const SchedulerOptions& options) const {
    validate(input);
    auto p = input;
    std::sort(p.begin(), p.end(), [](const auto& a, const auto& b) {
        if (a.arrival != b.arrival) return a.arrival < b.arrival;
        return a.pid < b.pid;
    });

    std::vector<Segment> g;
    int time = 0;
    int lastPid = -1;

    for (const auto& x : p) {
        if (time < x.arrival) {
            addSegment(g, -1, time, x.arrival);
            time = x.arrival;
            lastPid = -1;
        }

        if (lastPid != -1 && lastPid != x.pid && options.contextSwitch > 0) {
            addSegment(g, -2, time, time + options.contextSwitch);
            time += options.contextSwitch;
        }

        addSegment(g, x.pid, time, time + x.burst);
        time += x.burst;
        lastPid = x.pid;
    }
    return finish(input, g, name());
}

// ==========================================
// SJF (Non-preemptive)
// ==========================================
std::string SJFScheduler::name() const { return "SJF"; }

ScheduleResult SJFScheduler::run(const std::vector<Process>& input, const SchedulerOptions& options) const {
    validate(input);
    std::vector<Process> p = input;
    std::vector<bool> done(p.size(), false);
    std::vector<Segment> g;
    int time = 0, completed = 0;
    int lastPid = -1;
    const int n = static_cast<int>(p.size());

    while (completed < n) {
        int best = -1;
        for (int i = 0; i < n; ++i) {
            if (done[i] || p[i].arrival > time) continue;
            if (best == -1 ||
                p[i].burst < p[best].burst ||
                (p[i].burst == p[best].burst && p[i].arrival < p[best].arrival) ||
                (p[i].burst == p[best].burst && p[i].arrival == p[best].arrival && p[i].pid < p[best].pid))
                best = i;
        }

        if (best == -1) {
            int next = 1e9;
            for (int i = 0; i < n; ++i)
                if (!done[i]) next = std::min(next, p[i].arrival);
            addSegment(g, -1, time, next);
            time = next;
            lastPid = -1;
            continue;
        }

        if (lastPid != -1 && lastPid != p[best].pid && options.contextSwitch > 0) {
            addSegment(g, -2, time, time + options.contextSwitch);
            time += options.contextSwitch;
        }

        addSegment(g, p[best].pid, time, time + p[best].burst);
        time += p[best].burst;
        done[best] = true;
        lastPid = p[best].pid;
        ++completed;
    }
    return finish(input, g, name());
}

// ==========================================
// SRTF (Preemptive SJF)
// ==========================================
std::string SRTFScheduler::name() const { return "SRTF"; }

ScheduleResult SRTFScheduler::run(const std::vector<Process>& input, const SchedulerOptions& options) const {
    validate(input);
    std::vector<int> rem(input.size());
    for (size_t i = 0; i < input.size(); ++i) rem[i] = input[i].burst;

    std::vector<Segment> g;
    int time = 0, completed = 0;
    int lastPid = -1;
    const int n = static_cast<int>(input.size());

    while (completed < n) {
        int best = -1;
        for (int i = 0; i < n; ++i) {
            if (rem[i] <= 0 || input[i].arrival > time) continue;
            if (best == -1 ||
                rem[i] < rem[best] ||
                (rem[i] == rem[best] && input[i].arrival < input[best].arrival) ||
                (rem[i] == rem[best] && input[i].arrival == input[best].arrival && input[i].pid < input[best].pid))
                best = i;
        }

        if (best == -1) {
            int next = 1e9;
            for (int i = 0; i < n; ++i)
                if (rem[i] > 0) next = std::min(next, input[i].arrival);
            addSegment(g, -1, time, next);
            time = next;
            lastPid = -1;
            continue;
        }

        if (lastPid != -1 && lastPid != input[best].pid && options.contextSwitch > 0) {
            addSegment(g, -2, time, time + options.contextSwitch);
            time += options.contextSwitch;
        }

        addSegment(g, input[best].pid, time, time + 1);
        --rem[best];
        lastPid = input[best].pid;
        ++time;
        if (rem[best] == 0) {
            ++completed;
        }
    }
    return finish(input, g, name());
}

// ==========================================
// Priority (Non-preemptive)
// ==========================================
std::string PriorityScheduler::name() const { return "Priority (Non-Preemptive)"; }

ScheduleResult PriorityScheduler::run(const std::vector<Process>& input, const SchedulerOptions& options) const {
    validate(input);
    std::vector<Process> p = input;
    std::vector<bool> done(p.size(), false);
    std::vector<Segment> g;
    int time = 0, completed = 0;
    int lastPid = -1;
    const int n = static_cast<int>(p.size());

    while (completed < n) {
        int best = -1;
        for (int i = 0; i < n; ++i) {
            if (done[i] || p[i].arrival > time) continue;
            if (best == -1) {
                best = i;
            } else {
                bool better = comparePriority(p[i].priority, p[best].priority, options.higherPriorityFirst);
                bool equal = (p[i].priority == p[best].priority);
                if (better || (equal && p[i].arrival < p[best].arrival) ||
                    (equal && p[i].arrival == p[best].arrival && p[i].pid < p[best].pid)) {
                    best = i;
                }
            }
        }

        if (best == -1) {
            int next = 1e9;
            for (int i = 0; i < n; ++i)
                if (!done[i]) next = std::min(next, p[i].arrival);
            addSegment(g, -1, time, next);
            time = next;
            lastPid = -1;
            continue;
        }

        if (lastPid != -1 && lastPid != p[best].pid && options.contextSwitch > 0) {
            addSegment(g, -2, time, time + options.contextSwitch);
            time += options.contextSwitch;
        }

        addSegment(g, p[best].pid, time, time + p[best].burst);
        time += p[best].burst;
        done[best] = true;
        lastPid = p[best].pid;
        ++completed;
    }
    return finish(input, g, name());
}

// ==========================================
// Priority (Preemptive)
// ==========================================
std::string PreemptivePriorityScheduler::name() const { return "Priority (Preemptive)"; }

ScheduleResult PreemptivePriorityScheduler::run(const std::vector<Process>& input, const SchedulerOptions& options) const {
    validate(input);
    std::vector<int> rem(input.size());
    for (size_t i = 0; i < input.size(); ++i) rem[i] = input[i].burst;

    std::vector<Segment> g;
    int time = 0, completed = 0;
    int lastPid = -1;
    const int n = static_cast<int>(input.size());

    while (completed < n) {
        int best = -1;
        for (int i = 0; i < n; ++i) {
            if (rem[i] <= 0 || input[i].arrival > time) continue;
            if (best == -1) {
                best = i;
            } else {
                bool better = comparePriority(input[i].priority, input[best].priority, options.higherPriorityFirst);
                bool equal = (input[i].priority == input[best].priority);
                if (better || (equal && input[i].arrival < input[best].arrival) ||
                    (equal && input[i].arrival == input[best].arrival && input[i].pid < input[best].pid)) {
                    best = i;
                }
            }
        }

        if (best == -1) {
            int next = 1e9;
            for (int i = 0; i < n; ++i)
                if (rem[i] > 0) next = std::min(next, input[i].arrival);
            addSegment(g, -1, time, next);
            time = next;
            lastPid = -1;
            continue;
        }

        if (lastPid != -1 && lastPid != input[best].pid && options.contextSwitch > 0) {
            addSegment(g, -2, time, time + options.contextSwitch);
            time += options.contextSwitch;
        }

        addSegment(g, input[best].pid, time, time + 1);
        --rem[best];
        lastPid = input[best].pid;
        ++time;
        if (rem[best] == 0) {
            ++completed;
        }
    }
    return finish(input, g, name());
}

// ==========================================
// Round Robin
// ==========================================
std::string RoundRobinScheduler::name() const { return "Round Robin"; }

ScheduleResult RoundRobinScheduler::run(const std::vector<Process>& input, const SchedulerOptions& options) const {
    validate(input);
    int quantum = options.quantum;
    if (quantum <= 0) throw std::invalid_argument("Time quantum must be positive.");

    std::vector<int> rem(input.size());
    for (size_t i = 0; i < input.size(); ++i) rem[i] = input[i].burst;

    std::vector<int> order(input.size());
    for (size_t i = 0; i < input.size(); ++i) order[i] = static_cast<int>(i);

    std::sort(order.begin(), order.end(), [&](int a, int b) {
        if (input[a].arrival != input[b].arrival)
            return input[a].arrival < input[b].arrival;
        return input[a].pid < input[b].pid;
    });

    std::queue<int> q;
    std::vector<Segment> g;
    int next = 0, time = 0, completed = 0;
    int lastPid = -1;
    const int n = static_cast<int>(input.size());

    while (completed < n) {
        while (next < n && input[order[next]].arrival <= time) {
            q.push(order[next++]);
        }

        if (q.empty()) {
            if (next < n) {
                int t = input[order[next]].arrival;
                addSegment(g, -1, time, t);
                time = t;
                lastPid = -1;
                continue;
            }
        }

        int i = q.front();
        q.pop();

        if (lastPid != -1 && lastPid != input[i].pid && options.contextSwitch > 0) {
            addSegment(g, -2, time, time + options.contextSwitch);
            time += options.contextSwitch;
            while (next < n && input[order[next]].arrival <= time) {
                q.push(order[next++]);
            }
        }

        int run = std::min(quantum, rem[i]);
        addSegment(g, input[i].pid, time, time + run);
        time += run;
        rem[i] -= run;
        lastPid = input[i].pid;

        while (next < n && input[order[next]].arrival <= time) {
            q.push(order[next++]);
        }

        if (rem[i] > 0) {
            q.push(i);
        } else {
            ++completed;
        }
    }

    return finish(input, g, name());
}

// ==========================================
// HRRN (Highest Response Ratio Next)
// ==========================================
std::string HRRNScheduler::name() const { return "HRRN"; }

ScheduleResult HRRNScheduler::run(const std::vector<Process>& input, const SchedulerOptions& options) const {
    validate(input);
    std::vector<Process> p = input;
    std::vector<bool> done(p.size(), false);
    std::vector<Segment> g;
    int time = 0, completed = 0;
    int lastPid = -1;
    const int n = static_cast<int>(p.size());

    while (completed < n) {
        int best = -1;
        double bestRR = -1.0;

        for (int i = 0; i < n; ++i) {
            if (done[i] || p[i].arrival > time) continue;
            int waiting = time - p[i].arrival;
            double rr = static_cast<double>(waiting + p[i].burst) / p[i].burst;

            if (best == -1 || rr > bestRR ||
                (std::abs(rr - bestRR) < 1e-9 && p[i].arrival < p[best].arrival) ||
                (std::abs(rr - bestRR) < 1e-9 && p[i].arrival == p[best].arrival && p[i].pid < p[best].pid)) {
                best = i;
                bestRR = rr;
            }
        }

        if (best == -1) {
            int next = 1e9;
            for (int i = 0; i < n; ++i)
                if (!done[i]) next = std::min(next, p[i].arrival);
            addSegment(g, -1, time, next);
            time = next;
            lastPid = -1;
            continue;
        }

        if (lastPid != -1 && lastPid != p[best].pid && options.contextSwitch > 0) {
            addSegment(g, -2, time, time + options.contextSwitch);
            time += options.contextSwitch;
        }

        addSegment(g, p[best].pid, time, time + p[best].burst);
        time += p[best].burst;
        done[best] = true;
        lastPid = p[best].pid;
        ++completed;
    }
    return finish(input, g, name());
}

// ==========================================
// LJF (Longest Job First - Non-preemptive)
// ==========================================
std::string LJFScheduler::name() const { return "LJF"; }

ScheduleResult LJFScheduler::run(const std::vector<Process>& input, const SchedulerOptions& options) const {
    validate(input);
    std::vector<Process> p = input;
    std::vector<bool> done(p.size(), false);
    std::vector<Segment> g;
    int time = 0, completed = 0;
    int lastPid = -1;
    const int n = static_cast<int>(p.size());

    while (completed < n) {
        int best = -1;
        for (int i = 0; i < n; ++i) {
            if (done[i] || p[i].arrival > time) continue;
            if (best == -1 ||
                p[i].burst > p[best].burst ||
                (p[i].burst == p[best].burst && p[i].arrival < p[best].arrival) ||
                (p[i].burst == p[best].burst && p[i].arrival == p[best].arrival && p[i].pid < p[best].pid))
                best = i;
        }

        if (best == -1) {
            int next = 1e9;
            for (int i = 0; i < n; ++i)
                if (!done[i]) next = std::min(next, p[i].arrival);
            addSegment(g, -1, time, next);
            time = next;
            lastPid = -1;
            continue;
        }

        if (lastPid != -1 && lastPid != p[best].pid && options.contextSwitch > 0) {
            addSegment(g, -2, time, time + options.contextSwitch);
            time += options.contextSwitch;
        }

        addSegment(g, p[best].pid, time, time + p[best].burst);
        time += p[best].burst;
        done[best] = true;
        lastPid = p[best].pid;
        ++completed;
    }
    return finish(input, g, name());
}

// ==========================================
// LRTF (Longest Remaining Time First - Preemptive)
// ==========================================
std::string LRTFScheduler::name() const { return "LRTF"; }

ScheduleResult LRTFScheduler::run(const std::vector<Process>& input, const SchedulerOptions& options) const {
    validate(input);
    std::vector<int> rem(input.size());
    for (size_t i = 0; i < input.size(); ++i) rem[i] = input[i].burst;

    std::vector<Segment> g;
    int time = 0, completed = 0;
    int lastPid = -1;
    const int n = static_cast<int>(input.size());

    while (completed < n) {
        int best = -1;
        for (int i = 0; i < n; ++i) {
            if (rem[i] <= 0 || input[i].arrival > time) continue;
            if (best == -1 ||
                rem[i] > rem[best] ||
                (rem[i] == rem[best] && input[i].arrival < input[best].arrival) ||
                (rem[i] == rem[best] && input[i].arrival == input[best].arrival && input[i].pid < input[best].pid))
                best = i;
        }

        if (best == -1) {
            int next = 1e9;
            for (int i = 0; i < n; ++i)
                if (rem[i] > 0) next = std::min(next, input[i].arrival);
            addSegment(g, -1, time, next);
            time = next;
            lastPid = -1;
            continue;
        }

        if (lastPid != -1 && lastPid != input[best].pid && options.contextSwitch > 0) {
            addSegment(g, -2, time, time + options.contextSwitch);
            time += options.contextSwitch;
        }

        addSegment(g, input[best].pid, time, time + 1);
        --rem[best];
        lastPid = input[best].pid;
        ++time;
        if (rem[best] == 0) {
            ++completed;
        }
    }
    return finish(input, g, name());
}

// ==========================================
// Factory Function
// ==========================================
std::unique_ptr<Scheduler> createScheduler(const std::string& algorithm) {
    if (algorithm == "FCFS") return std::make_unique<FCFSScheduler>();
    if (algorithm == "SJF") return std::make_unique<SJFScheduler>();
    if (algorithm == "SRTF") return std::make_unique<SRTFScheduler>();
    if (algorithm == "Priority" || algorithm == "Priority (Non-Preemptive)")
        return std::make_unique<PriorityScheduler>();
    if (algorithm == "Priority (Preemptive)")
        return std::make_unique<PreemptivePriorityScheduler>();
    if (algorithm == "Round Robin" || algorithm == "RR")
        return std::make_unique<RoundRobinScheduler>();
    if (algorithm == "HRRN") return std::make_unique<HRRNScheduler>();
    if (algorithm == "LJF") return std::make_unique<LJFScheduler>();
    if (algorithm == "LRTF") return std::make_unique<LRTFScheduler>();
    throw std::invalid_argument("Unknown scheduling algorithm: " + algorithm);
}
