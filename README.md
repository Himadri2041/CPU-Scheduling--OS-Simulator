# CPU Scheduling & OS Process Simulator

An interactive simulator for exploring and visualizing CPU scheduling algorithms used in operating systems. The project includes a core scheduling library in C++, an optional HTTP server using Crow, and a client-side web interface built with standard HTML, CSS, and JavaScript.

---

## Features

### Supported Scheduling Algorithms
1. **First-Come, First-Served (FCFS)**
2. **Shortest Job First (SJF)** (Non-Preemptive)
3. **Shortest Remaining Time First (SRTF)** (Preemptive SJF)
4. **Priority Scheduling (Non-Preemptive)** (Configurable higher/lower priority conventions)
5. **Priority Scheduling (Preemptive)**
6. **Round Robin (RR)** (Configurable time quantum)
7. **Highest Response Ratio Next (HRRN)** (Aging-aware scheduling)
8. **Longest Job First (LJF)**
9. **Longest Remaining Time First (LRTF)**

### Visualization & Simulation Tools
- **Client & Backend Support**: Runs directly in any modern web browser using client-side JavaScript, with optional integration into the C++ backend server.
- **Interactive Gantt Chart**: Visual timeline showing process execution spans, CPU idle periods, context switch overheads, and tooltip breakdowns.
- **Step-by-Step Playback**: Step forward, step backward, or scrub through execution time to inspect ready queue states and process lifecycles (Not Arrived, Ready, Running, Completed).
- **Algorithm Benchmark Matrix**: Compare all 9 algorithms side-by-side with visual performance charts and ranking tables based on waiting and turnaround times.
- **Context Switch Overhead**: Configure dispatcher overhead per process switch.
- **Presets & Workloads**: Built-in workloads demonstrating scenarios like the Convoy Effect, starvation, Round Robin quantum tuning, and CPU idle gaps.
- **Data Import & Export**: Import and export process sets and evaluation results via CSV files.

---

## Project Structure

```
cpu_scheduling_os_simulator/
├── include/
│   └── Scheduler.h          # Abstract Scheduler base class and algorithm declarations
├── src/
│   ├── Scheduler.cpp        # Implementations for all 9 scheduling algorithms
│   └── main.cpp             # Crow HTTP server exposing /api/schedule and /api/compare
├── tests/
│   └── test_scheduler.cpp   # Unit test suite for schedulers and edge cases
├── web/
│   ├── index.html           # Web interface layout
│   ├── style.css            # Responsive styles and theme variables
│   └── app.js               # Client scheduling engine, UI event handlers, and animation logic
├── CMakeLists.txt           # CMake build configuration
└── README.md                # Project documentation
```

---

## Getting Started

### 1. Running the Web Interface Directly
The web application is standalone and does not require compiling the backend to run. Open `web/index.html` directly in your browser:

- Double-click `web/index.html` or open it with Chrome, Firefox, or Edge.
- Alternatively, serve it locally using Python:
  ```bash
  python -m http.server 8000 --directory web
  ```
  Then navigate to `http://localhost:8000`.

### 2. Compiling and Running Tests (C++)
You can compile and run the C++ unit test suite using any C++14 compatible compiler (such as GCC, Clang, or MSVC):

```powershell
g++ -std=c++14 -Iinclude src/Scheduler.cpp tests/test_scheduler.cpp -o test_runner.exe
.\test_runner.exe
```

### 3. Building and Running the C++ Server
If you want to run the C++ HTTP backend server:

```bash
cmake -S . -B build
cmake --build build --config Release
.\build\Release\cpu_scheduler.exe
```

The server will start listening at `http://localhost:18080`.

---

## Key Formulas & Metrics

| Metric | Formula | Explanation |
| :--- | :--- | :--- |
| **Turnaround Time (TAT)** | $\text{TAT} = \text{CT} - \text{AT}$ | Elapsed time from process arrival to final completion. |
| **Waiting Time (WT)** | $\text{WT} = \text{TAT} - \text{BT}$ | Total time a process spent waiting in the ready queue. |
| **Response Time (RT)** | $\text{RT} = \text{First Run} - \text{AT}$ | Time taken from arrival until the first CPU burst starts. |
| **CPU Utilization** | $\frac{\text{Busy Time}}{\text{Total Time}} \times 100\%$ | Fraction of total simulation time the CPU spent actively running processes. |
| **HRRN Response Ratio** | $R = \frac{W + S}{S} = 1 + \frac{W}{S}$ | Dynamic priority based on current waiting time $W$ and service burst $S$. |
