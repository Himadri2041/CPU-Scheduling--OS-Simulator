#include "Scheduler.h"
#include <cassert>
#include <cmath>
#include <iostream>

void testAllAlgorithms() {
    std::vector<Process> p = {
        {1, 0, 5, 2},
        {2, 1, 3, 1},
        {3, 2, 4, 3},
        {4, 4, 2, 2}
    };

    SchedulerOptions opts;
    opts.quantum = 2;
    opts.contextSwitch = 0;
    opts.higherPriorityFirst = false;

    // FCFS
    auto fcfs = createScheduler("FCFS");
    auto r1 = fcfs->run(p, opts);
    assert(r1.processes.size() == 4);
    assert(r1.processes[0].completion == 5);
    std::cout << "[PASS] FCFS Test\n";

    // SJF
    auto sjf = createScheduler("SJF");
    auto r2 = sjf->run(p, opts);
    assert(r2.processes.size() == 4);
    assert(r2.processes[0].completion == 5); // P1 arrives first at 0
    assert(r2.processes[3].completion == 7); // P4 (burst 2) executed before P3 (burst 4)
    std::cout << "[PASS] SJF Test\n";

    // SRTF
    auto srtf = createScheduler("SRTF");
    auto r3 = srtf->run(p, opts);
    assert(r3.processes.size() == 4);
    std::cout << "[PASS] SRTF Test\n";

    // Priority Non-Preemptive
    auto prio = createScheduler("Priority");
    auto r4 = prio->run(p, opts);
    assert(r4.processes.size() == 4);
    std::cout << "[PASS] Priority (Non-Preemptive) Test\n";

    // Priority Preemptive
    auto prioPre = createScheduler("Priority (Preemptive)");
    auto r5 = prioPre->run(p, opts);
    assert(r5.processes.size() == 4);
    std::cout << "[PASS] Priority (Preemptive) Test\n";

    // Round Robin
    auto rr = createScheduler("Round Robin");
    auto r6 = rr->run(p, opts);
    assert(r6.processes.size() == 4);
    std::cout << "[PASS] Round Robin Test\n";

    // HRRN
    auto hrrn = createScheduler("HRRN");
    auto r7 = hrrn->run(p, opts);
    assert(r7.processes.size() == 4);
    std::cout << "[PASS] HRRN Test\n";

    // LJF & LRTF
    auto ljf = createScheduler("LJF");
    auto r8 = ljf->run(p, opts);
    assert(r8.processes.size() == 4);
    std::cout << "[PASS] LJF Test\n";

    auto lrtf = createScheduler("LRTF");
    auto r9 = lrtf->run(p, opts);
    assert(r9.processes.size() == 4);
    std::cout << "[PASS] LRTF Test\n";
}

void testContextSwitchAndIdle() {
    std::vector<Process> idleTest = {
        {1, 2, 3, 1},
        {2, 7, 2, 2}
    };

    SchedulerOptions opts;
    opts.contextSwitch = 1;

    auto fcfs = createScheduler("FCFS");
    auto res = fcfs->run(idleTest, opts);

    assert(!res.gantt.empty());
    assert(res.gantt[0].pid == -1); // Idle at start [0..2]
    assert(res.idleTime > 0);
    assert(res.totalTime == 9);
    std::cout << "[PASS] Idle and Context Switch Test\n";
}

void testPreemptiveContextSwitchArrival() {
    std::vector<Process> procs = {
        {1, 0, 5, 1},
        {2, 1, 3, 1},
        {3, 2, 1, 1}
    };

    SchedulerOptions opts;
    opts.contextSwitch = 2;

    auto srtf = createScheduler("SRTF");
    auto res = srtf->run(procs, opts);

    // [0..1]: P1, [1..3]: CS(-2), [3..4]: P3 (arrived at t=2 during CS)
    assert(res.gantt.size() >= 3);
    assert(res.gantt[0].pid == 1 && res.gantt[0].start == 0 && res.gantt[0].end == 1);
    assert(res.gantt[1].pid == -2 && res.gantt[1].start == 1 && res.gantt[1].end == 3);
    assert(res.gantt[2].pid == 3 && res.gantt[2].start == 3 && res.gantt[2].end == 4);
    std::cout << "[PASS] Preemptive Context Switch Re-evaluation Test\n";
}

int main() {
    try {
        std::cout << "Running OS CPU Scheduling Engine Tests...\n";
        testAllAlgorithms();
        testContextSwitchAndIdle();
        testPreemptiveContextSwitchArrival();
        std::cout << "All 10+ scheduler test suites passed successfully!\n";
        return 0;
    } catch (const std::exception& e) {
        std::cerr << "Test failed: " << e.what() << "\n";
        return 1;
    }
}
