# CPU Scheduling & OS Process Simulator Pro

An interactive, full-featured Operating System Process & CPU Scheduling Simulator. Built with a high-performance **C++ OOP Engine**, **HTTP API Server**, and a modern **Vanilla JavaScript & Glassmorphic CSS Web Application**.

---

## 🚀 Key Features

### 🧠 9 CPU Scheduling Algorithms
1. **FCFS** (First-Come, First-Served)
2. **SJF** (Shortest Job First — Non-Preemptive)
3. **SRTF** (Shortest Remaining Time First — Preemptive SJF)
4. **Priority (Non-Preemptive)** (Configurable lower/higher priority order)
5. **Priority (Preemptive)**
6. **Round Robin (RR)** (Configurable Time Quantum $Q$)
7. **HRRN** (Highest Response Ratio Next — Aging/Anti-Starvation)
8. **LJF** (Longest Job First)
9. **LRTF** (Longest Remaining Time First)

### 📊 Rich Visualizations & Controls
- **Dual-Engine Execution**: Runs 100% in any browser without dependencies, or automatically synchronizes with the C++ backend server.
- **Interactive Gantt Chart**: Responsive segments with idle CPU periods, context switch overhead blocks, and detailed hover tooltips.
- **Live Step-by-Step Playback Animator**: Play, pause, step forward/backward, and scrub the timeline to inspect the **CPU Core**, **Ready Queue**, and **Process States (Not Arrived, Ready, Running, Completed)**.
- **Cross-Algorithm Comparison Matrix**: 1-click benchmarking across all 9 algorithms with ranking and comparative bar visualizers.
- **Context Switch Simulation**: Simulate realistic OS dispatcher switching overhead.
- **Educational Presets**: One-click loaders for *Convoy Effect*, *Priority Starvation*, *Round Robin Quantum Sensitivity*, and *Intermittent Idle Gaps*.
- **CSV Data Management**: Import and export process batches and results.
- **OS Theory & Formulas Guide**: Built-in modal explaining $TAT = CT - AT$, $WT = TAT - BT$, $RT = FirstRun - AT$, CPU Utilization, and HRRN response ratios.

---

## 🛠️ Project Structure

```
cpu_scheduling_os_simulator/
├── include/
│   └── Scheduler.h          # Abstract Scheduler interface & derived class declarations
├── src/
│   ├── Scheduler.cpp        # C++ implementations of all 9 scheduling algorithms
│   └── main.cpp             # Crow HTTP server & REST API endpoints (/api/schedule, /api/compare)
├── tests/
│   └── test_scheduler.cpp   # Automated C++ test suite
├── web/
│   ├── index.html           # Modern responsive HTML5 UI layout
│   ├── style.css            # Dark/light cyber glassmorphism design system
│   └── app.js               # Client-side simulation engine, playback animator & UI controller
├── CMakeLists.txt           # Build configuration
└── README.md                # Project documentation
```

---

## ⚡ Quick Start

### 1. Standalone Web Simulator (Direct Browser Access)
Simply open `web/index.html` in any modern web browser or start a lightweight static server:
- Open `web/index.html` directly in Chrome / Firefox / Edge.
- Or use VS Code Live Server / Python:
  ```bash
  python -m http.server 8000 --directory web
  ```
  Then visit `http://localhost:8000`.

### 2. C++ Unit Tests
Compile and run the test suite:
```powershell
g++ -std=c++14 -Iinclude src/Scheduler.cpp tests/test_scheduler.cpp -o test_runner.exe
.\test_runner.exe
```

### 3. C++ HTTP Server (with CMake & Crow)
```bash
cmake -S . -B build
cmake --build build --config Release
.\build\Release\cpu_scheduler.exe
```
Then visit `http://localhost:18080`.

---

## 📐 Formulas & Metrics

| Metric | Formula | Description |
| :--- | :--- | :--- |
| **Turnaround Time (TAT)** | $\text{TAT} = \text{CT} - \text{AT}$ | Total time elapsed from submission to completion. |
| **Waiting Time (WT)** | $\text{WT} = \text{TAT} - \text{BT}$ | Total time spent waiting in the ready queue. |
| **Response Time (RT)** | $\text{RT} = \text{First Run} - \text{AT}$ | Time taken from arrival until first CPU allocation. |
| **CPU Utilization** | $\frac{\text{Busy Time}}{\text{Total Time}} \times 100\%$ | Percentage of total timeline CPU was active. |
| **HRRN Ratio** | $\frac{W + S}{S} = 1 + \frac{W}{S}$ | Dynamic response ratio (Waiting $W$, Burst $S$). |
