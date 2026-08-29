
// Color palette for processes
const PROCESS_COLORS = [
  "#10b981", // Emerald (P1)
  "#06b6d4", // Cyan (P2)
  "#8b5cf6", // Purple (P3)
  "#f59e0b", // Amber (P4)
  "#f43f5e", // Rose (P5)
  "#6366f1", // Indigo (P6)
  "#14b8a6", // Teal (P7)
  "#ec4899", // Pink (P8)
  "#3b82f6", // Blue (P9)
  "#84cc16"  // Lime (P10)
];

function getProcessColor(pid) {
  if (pid <= 0) return "#6b7280";
  return PROCESS_COLORS[(pid - 1) % PROCESS_COLORS.length];
}

// Global Application State
const state = {
  processes: [
    { pid: 1, arrival: 0, burst: 5, priority: 2 },
    { pid: 2, arrival: 1, burst: 3, priority: 1 },
    { pid: 3, arrival: 2, burst: 4, priority: 3 },
    { pid: 4, arrival: 4, burst: 2, priority: 2 }
  ],
  currentResult: null,
  isServerAvailable: false,
  // Animation state
  currentTime: 0,
  maxTime: 0,
  isPlaying: false,
  playbackInterval: null,
  playbackSpeedMs: 1000
};

const $ = id => document.getElementById(id);

// STANDALONE JAVASCRIPT SCHEDULING ENGINE (100% Deterministic C++ Mirror)

function addSegment(g, pid, start, end) {
  if (start >= end) return;
  if (g.length > 0 && g[g.length - 1].pid === pid && g[g.length - 1].end === start) {
    g[g.length - 1].end = end;
  } else {
    g.push({ pid, start, end });
  }
}

function finishSchedule(processes, gantt, algoName) {
  const completion = {};
  const firstStart = {};

  processes.forEach(p => {
    completion[p.pid] = p.arrival;
  });

  gantt.forEach(s => {
    if (s.pid >= 0) {
      completion[s.pid] = s.end;
      if (firstStart[s.pid] === undefined) {
        firstStart[s.pid] = s.start;
      }
    }
  });

  let totalW = 0, totalT = 0, totalR = 0;
  const procResults = processes.map(p => {
    const c = completion[p.pid] !== undefined ? completion[p.pid] : p.arrival;
    const t = c - p.arrival;
    const w = Math.max(0, t - p.burst);
    const r = firstStart[p.pid] !== undefined ? Math.max(0, firstStart[p.pid] - p.arrival) : 0;
    totalW += w;
    totalT += t;
    totalR += r;
    return {
      pid: p.pid,
      completion: c,
      turnaround: t,
      waiting: w,
      response: r,
      arrival: p.arrival,
      burst: p.burst,
      priority: p.priority
    };
  });

  procResults.sort((a, b) => a.pid - b.pid);

  let busy = 0, idle = 0, cs = 0, totalTime = 0;
  if (gantt.length > 0) {
    totalTime = gantt[gantt.length - 1].end;
    gantt.forEach(s => {
      const dur = s.end - s.start;
      if (s.pid >= 0) busy += dur;
      else if (s.pid === -1) idle += dur;
      else if (s.pid === -2) cs += dur;
    });
  }

  const n = processes.length;
  const cpuUtilization = totalTime > 0 ? (100.0 * busy) / totalTime : 0;
  const throughput = totalTime > 0 ? n / totalTime : 0;

  return {
    algorithm: algoName,
    gantt,
    processes: procResults,
    metrics: {
      avgWaiting: n > 0 ? totalW / n : 0,
      avgTurnaround: n > 0 ? totalT / n : 0,
      avgResponse: n > 0 ? totalR / n : 0,
      cpuUtilization,
      throughput,
      totalTime,
      idleTime: idle,
      contextSwitchTime: cs
    }
  };
}

function comparePriorityVal(p1, p2, higherIsBetter) {
  if (higherIsBetter) return p1 > p2;
  return p1 < p2;
}

const ClientSchedulers = {
  FCFS(processes, opts) {
    const p = [...processes].sort((a, b) => a.arrival !== b.arrival ? a.arrival - b.arrival : a.pid - b.pid);
    const g = [];
    let time = 0, lastPid = -1;

    for (const x of p) {
      if (time < x.arrival) {
        addSegment(g, -1, time, x.arrival);
        time = x.arrival;
        lastPid = -1;
      }
      if (lastPid !== -1 && lastPid !== x.pid && opts.contextSwitch > 0) {
        addSegment(g, -2, time, time + opts.contextSwitch);
        time += opts.contextSwitch;
      }
      addSegment(g, x.pid, time, time + x.burst);
      time += x.burst;
      lastPid = x.pid;
    }
    return finishSchedule(processes, g, "FCFS");
  },

  SJF(processes, opts) {
    const p = [...processes];
    const done = new Array(p.length).fill(false);
    const g = [];
    let time = 0, completed = 0, lastPid = -1;
    const n = p.length;

    while (completed < n) {
      let best = -1;
      for (let i = 0; i < n; i++) {
        if (done[i] || p[i].arrival > time) continue;
        if (best === -1 ||
          p[i].burst < p[best].burst ||
          (p[i].burst === p[best].burst && p[i].arrival < p[best].arrival) ||
          (p[i].burst === p[best].burst && p[i].arrival === p[best].arrival && p[i].pid < p[best].pid)) {
          best = i;
        }
      }

      if (best === -1) {
        let next = Infinity;
        for (let i = 0; i < n; i++) {
          if (!done[i]) next = Math.min(next, p[i].arrival);
        }
        addSegment(g, -1, time, next);
        time = next;
        lastPid = -1;
        continue;
      }

      if (lastPid !== -1 && lastPid !== p[best].pid && opts.contextSwitch > 0) {
        addSegment(g, -2, time, time + opts.contextSwitch);
        time += opts.contextSwitch;
      }

      addSegment(g, p[best].pid, time, time + p[best].burst);
      time += p[best].burst;
      done[best] = true;
      lastPid = p[best].pid;
      completed++;
    }
    return finishSchedule(processes, g, "SJF");
  },

  SRTF(processes, opts) {
    const n = processes.length;
    const rem = processes.map(x => x.burst);
    const g = [];
    let time = 0, completed = 0, lastPid = -1;

    while (completed < n) {
      let best = -1;
      for (let i = 0; i < n; i++) {
        if (rem[i] <= 0 || processes[i].arrival > time) continue;
        if (best === -1 ||
          rem[i] < rem[best] ||
          (rem[i] === rem[best] && processes[i].arrival < processes[best].arrival) ||
          (rem[i] === rem[best] && processes[i].arrival === processes[best].arrival && processes[i].pid < processes[best].pid)) {
          best = i;
        }
      }

      if (best === -1) {
        let next = Infinity;
        for (let i = 0; i < n; i++) {
          if (rem[i] > 0) next = Math.min(next, processes[i].arrival);
        }
        addSegment(g, -1, time, next);
        time = next;
        lastPid = -1;
        continue;
      }

      if (lastPid !== -1 && lastPid !== processes[best].pid && opts.contextSwitch > 0) {
        addSegment(g, -2, time, time + opts.contextSwitch);
        time += opts.contextSwitch;
        lastPid = -1;
        continue;
      }

      addSegment(g, processes[best].pid, time, time + 1);
      rem[best]--;
      lastPid = processes[best].pid;
      time++;
      if (rem[best] === 0) completed++;
    }
    return finishSchedule(processes, g, "SRTF");
  },

  Priority(processes, opts) {
    const p = [...processes];
    const done = new Array(p.length).fill(false);
    const g = [];
    let time = 0, completed = 0, lastPid = -1;
    const n = p.length;

    while (completed < n) {
      let best = -1;
      for (let i = 0; i < n; i++) {
        if (done[i] || p[i].arrival > time) continue;
        if (best === -1) {
          best = i;
        } else {
          const better = comparePriorityVal(p[i].priority, p[best].priority, opts.higherPriorityFirst);
          const equal = p[i].priority === p[best].priority;
          if (better || (equal && p[i].arrival < p[best].arrival) ||
            (equal && p[i].arrival === p[best].arrival && p[i].pid < p[best].pid)) {
            best = i;
          }
        }
      }

      if (best === -1) {
        let next = Infinity;
        for (let i = 0; i < n; i++) {
          if (!done[i]) next = Math.min(next, p[i].arrival);
        }
        addSegment(g, -1, time, next);
        time = next;
        lastPid = -1;
        continue;
      }

      if (lastPid !== -1 && lastPid !== p[best].pid && opts.contextSwitch > 0) {
        addSegment(g, -2, time, time + opts.contextSwitch);
        time += opts.contextSwitch;
      }

      addSegment(g, p[best].pid, time, time + p[best].burst);
      time += p[best].burst;
      done[best] = true;
      lastPid = p[best].pid;
      completed++;
    }
    return finishSchedule(processes, g, "Priority (Non-Preemptive)");
  },

  "Priority (Preemptive)"(processes, opts) {
    const n = processes.length;
    const rem = processes.map(x => x.burst);
    const g = [];
    let time = 0, completed = 0, lastPid = -1;

    while (completed < n) {
      let best = -1;
      for (let i = 0; i < n; i++) {
        if (rem[i] <= 0 || processes[i].arrival > time) continue;
        if (best === -1) {
          best = i;
        } else {
          const better = comparePriorityVal(processes[i].priority, processes[best].priority, opts.higherPriorityFirst);
          const equal = processes[i].priority === processes[best].priority;
          if (better || (equal && processes[i].arrival < processes[best].arrival) ||
            (equal && processes[i].arrival === processes[best].arrival && processes[i].pid < processes[best].pid)) {
            best = i;
          }
        }
      }

      if (best === -1) {
        let next = Infinity;
        for (let i = 0; i < n; i++) {
          if (rem[i] > 0) next = Math.min(next, processes[i].arrival);
        }
        addSegment(g, -1, time, next);
        time = next;
        lastPid = -1;
        continue;
      }

      if (lastPid !== -1 && lastPid !== processes[best].pid && opts.contextSwitch > 0) {
        addSegment(g, -2, time, time + opts.contextSwitch);
        time += opts.contextSwitch;
        lastPid = -1;
        continue;
      }

      addSegment(g, processes[best].pid, time, time + 1);
      rem[best]--;
      lastPid = processes[best].pid;
      time++;
      if (rem[best] === 0) completed++;
    }
    return finishSchedule(processes, g, "Priority (Preemptive)");
  },

  "Round Robin"(processes, opts) {
    const quantum = Math.max(1, opts.quantum || 2);
    const n = processes.length;
    const rem = processes.map(x => x.burst);
    const order = processes.map((_, i) => i).sort((a, b) => {
      if (processes[a].arrival !== processes[b].arrival) return processes[a].arrival - processes[b].arrival;
      return processes[a].pid - processes[b].pid;
    });

    const queue = [];
    const g = [];
    let next = 0, time = 0, completed = 0, lastPid = -1;

    while (completed < n) {
      while (next < n && processes[order[next]].arrival <= time) {
        queue.push(order[next++]);
      }

      if (queue.length === 0) {
        if (next < n) {
          const t = processes[order[next]].arrival;
          addSegment(g, -1, time, t);
          time = t;
          lastPid = -1;
          continue;
        }
      }

      const i = queue.shift();

      if (lastPid !== -1 && lastPid !== processes[i].pid && opts.contextSwitch > 0) {
        addSegment(g, -2, time, time + opts.contextSwitch);
        time += opts.contextSwitch;
        while (next < n && processes[order[next]].arrival <= time) {
          queue.push(order[next++]);
        }
      }

      const run = Math.min(quantum, rem[i]);
      addSegment(g, processes[i].pid, time, time + run);
      time += run;
      rem[i] -= run;
      lastPid = processes[i].pid;

      while (next < n && processes[order[next]].arrival <= time) {
        queue.push(order[next++]);
      }

      if (rem[i] > 0) {
        queue.push(i);
      } else {
        completed++;
      }
    }
    return finishSchedule(processes, g, "Round Robin");
  },

  HRRN(processes, opts) {
    const p = [...processes];
    const done = new Array(p.length).fill(false);
    const g = [];
    let time = 0, completed = 0, lastPid = -1;
    const n = p.length;

    while (completed < n) {
      let best = -1;
      let bestRR = -1;

      for (let i = 0; i < n; i++) {
        if (done[i] || p[i].arrival > time) continue;
        const waiting = time - p[i].arrival;
        const rr = (waiting + p[i].burst) / p[i].burst;

        if (best === -1 || rr > bestRR ||
          (Math.abs(rr - bestRR) < 1e-9 && p[i].arrival < p[best].arrival) ||
          (Math.abs(rr - bestRR) < 1e-9 && p[i].arrival === p[best].arrival && p[i].pid < p[best].pid)) {
          best = i;
          bestRR = rr;
        }
      }

      if (best === -1) {
        let next = Infinity;
        for (let i = 0; i < n; i++) {
          if (!done[i]) next = Math.min(next, p[i].arrival);
        }
        addSegment(g, -1, time, next);
        time = next;
        lastPid = -1;
        continue;
      }

      if (lastPid !== -1 && lastPid !== p[best].pid && opts.contextSwitch > 0) {
        addSegment(g, -2, time, time + opts.contextSwitch);
        time += opts.contextSwitch;
      }

      addSegment(g, p[best].pid, time, time + p[best].burst);
      time += p[best].burst;
      done[best] = true;
      lastPid = p[best].pid;
      completed++;
    }
    return finishSchedule(processes, g, "HRRN");
  },

  LJF(processes, opts) {
    const p = [...processes];
    const done = new Array(p.length).fill(false);
    const g = [];
    let time = 0, completed = 0, lastPid = -1;
    const n = p.length;

    while (completed < n) {
      let best = -1;
      for (let i = 0; i < n; i++) {
        if (done[i] || p[i].arrival > time) continue;
        if (best === -1 ||
          p[i].burst > p[best].burst ||
          (p[i].burst === p[best].burst && p[i].arrival < p[best].arrival) ||
          (p[i].burst === p[best].burst && p[i].arrival === p[best].arrival && p[i].pid < p[best].pid)) {
          best = i;
        }
      }

      if (best === -1) {
        let next = Infinity;
        for (let i = 0; i < n; i++) {
          if (!done[i]) next = Math.min(next, p[i].arrival);
        }
        addSegment(g, -1, time, next);
        time = next;
        lastPid = -1;
        continue;
      }

      if (lastPid !== -1 && lastPid !== p[best].pid && opts.contextSwitch > 0) {
        addSegment(g, -2, time, time + opts.contextSwitch);
        time += opts.contextSwitch;
      }

      addSegment(g, p[best].pid, time, time + p[best].burst);
      time += p[best].burst;
      done[best] = true;
      lastPid = p[best].pid;
      completed++;
    }
    return finishSchedule(processes, g, "LJF");
  },

  LRTF(processes, opts) {
    const n = processes.length;
    const rem = processes.map(x => x.burst);
    const g = [];
    let time = 0, completed = 0, lastPid = -1;

    while (completed < n) {
      let best = -1;
      for (let i = 0; i < n; i++) {
        if (rem[i] <= 0 || processes[i].arrival > time) continue;
        if (best === -1 ||
          rem[i] > rem[best] ||
          (rem[i] === rem[best] && processes[i].arrival < processes[best].arrival) ||
          (rem[i] === rem[best] && processes[i].arrival === processes[best].arrival && processes[i].pid < processes[best].pid)) {
          best = i;
        }
      }

      if (best === -1) {
        let next = Infinity;
        for (let i = 0; i < n; i++) {
          if (rem[i] > 0) next = Math.min(next, processes[i].arrival);
        }
        addSegment(g, -1, time, next);
        time = next;
        lastPid = -1;
        continue;
      }

      if (lastPid !== -1 && lastPid !== processes[best].pid && opts.contextSwitch > 0) {
        addSegment(g, -2, time, time + opts.contextSwitch);
        time += opts.contextSwitch;
        lastPid = -1;
        continue;
      }

      addSegment(g, processes[best].pid, time, time + 1);
      rem[best]--;
      lastPid = processes[best].pid;
      time++;
      if (rem[best] === 0) completed++;
    }
    return finishSchedule(processes, g, "LRTF");
  }
};

// UI RENDERING & PROCESS CONTROL

function parseStrictNumber(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : NaN;
  const trimmed = String(value ?? "").trim();
  if (trimmed === "") return NaN;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : NaN;
}

function validateSimulationInputs(requireQuantum) {
  if (!state.processes.length) {
    return { error: "Please add at least one process to simulate." };
  }

  const pids = new Set();
  for (let i = 0; i < state.processes.length; i++) {
    const p = state.processes[i];
    if (!Number.isFinite(p.pid) || !Number.isInteger(p.pid) || p.pid < 0) {
      return { error: `Row ${i + 1}: PID must be a valid non-negative integer.` };
    }
    if (pids.has(p.pid)) {
      return { error: `Duplicate Process ID detected: P${p.pid}. Every process must have a unique PID.` };
    }
    pids.add(p.pid);

    if (!Number.isFinite(p.arrival) || p.arrival < 0) {
      return { error: `Process P${p.pid}: Arrival time must be a valid finite non-negative number.` };
    }
    if (!Number.isFinite(p.burst) || p.burst <= 0) {
      return { error: `Process P${p.pid}: Burst time must be a valid finite positive number.` };
    }
    if (!Number.isFinite(p.priority)) {
      return { error: `Process P${p.pid}: Priority must be a valid finite number.` };
    }
  }

  const quantumEl = $("quantum");
  const quantum = quantumEl ? parseStrictNumber(quantumEl.value) : 2;
  if (requireQuantum && (!Number.isFinite(quantum) || quantum <= 0)) {
    return { error: "Time Quantum must be a valid finite positive number." };
  }

  const csEl = $("contextSwitch");
  const contextSwitch = csEl ? parseStrictNumber(csEl.value) : 0;
  if (!Number.isFinite(contextSwitch) || contextSwitch < 0) {
    return { error: "Context Switch Overhead must be a valid finite non-negative number." };
  }

  const higherPriorityFirst = $("priorityOrder") ? $("priorityOrder").value === "higher" : false;
  return {
    options: {
      quantum: Number.isFinite(quantum) && quantum > 0 ? quantum : 2,
      contextSwitch,
      higherPriorityFirst
    }
  };
}

function syncProcessesFromDOM() {
  const rows = document.querySelectorAll("#processes tr");
  if (!rows || rows.length === 0) return;
  const procs = [];
  rows.forEach(row => {
    const pidInput = row.querySelector('input[data-k="pid"]');
    const arrInput = row.querySelector('input[data-k="arrival"]');
    const burstInput = row.querySelector('input[data-k="burst"]');
    const prioInput = row.querySelector('input[data-k="priority"]');
    if (pidInput && arrInput && burstInput && prioInput) {
      procs.push({
        pid: parseStrictNumber(pidInput.value),
        arrival: parseStrictNumber(arrInput.value),
        burst: parseStrictNumber(burstInput.value),
        priority: parseStrictNumber(prioInput.value)
      });
    }
  });
  if (procs.length > 0) {
    state.processes = procs;
  }
}

function renderProcesses() {
  const tbody = $("processes");
  $("processCountBadge").textContent = `${state.processes.length} Processes`;

  if (state.processes.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="text-center empty-cell">No processes added. Click "+ Add Process" or choose a Preset above.</td></tr>`;
    return;
  }

  tbody.innerHTML = state.processes.map((p, i) => {
    const color = getProcessColor(p.pid);
    return `
      <tr>
        <td>
          <span class="color-dot" style="background-color: ${color};"></span>
          <strong style="font-family: var(--font-heading); color: ${color};">P${p.pid}</strong>
        </td>
        <td><input type="number" min="1" value="${p.pid}" data-i="${i}" data-k="pid"></td>
        <td><input type="number" min="0" value="${p.arrival}" data-i="${i}" data-k="arrival"></td>
        <td><input type="number" min="1" value="${p.burst}" data-i="${i}" data-k="burst"></td>
        <td><input type="number" min="0" value="${p.priority}" data-i="${i}" data-k="priority"></td>
        <td style="text-align: center;">
          <button class="delete-row-btn" data-delete="${i}">Remove</button>
        </td>
      </tr>
    `;
  }).join("");

  document.querySelectorAll("#processes input").forEach(input => {
    input.addEventListener("input", e => {
      resetPresetDropdown();
      const i = Number(e.target.dataset.i);
      const k = e.target.dataset.k;
      state.processes[i][k] = parseStrictNumber(e.target.value);
    });
  });

  document.querySelectorAll("[data-delete]").forEach(btn => {
    btn.addEventListener("click", () => {
      resetPresetDropdown();
      state.processes.splice(Number(btn.dataset.delete), 1);
      renderProcesses();
    });
  });
}

function showError(message) {
  $("errorMsg").textContent = message;
  $("error").classList.remove("hidden");
}

function clearError() {
  $("error").classList.add("hidden");
}

function renderGantt(items) {
  const container = $("gantt");
  if (!items || !items.length) {
    container.className = "gantt empty";
    container.textContent = "Run a simulation to see the Gantt timeline.";
    return;
  }

  container.className = "gantt";
  container.innerHTML = items.map((s, idx) => {
    const dur = s.end - s.start;
    let label = `P${s.pid}`;
    let extraClass = "";
    let colorStyle = `background: ${getProcessColor(s.pid)};`;

    if (s.pid === -1) {
      label = "IDLE";
      extraClass = "idle";
      colorStyle = "";
    } else if (s.pid === -2) {
      label = "CS";
      extraClass = "context-switch";
      colorStyle = "";
    }

    return `
      <div class="gantt-block ${extraClass}"
           style="flex: ${Math.max(1, dur)}; ${colorStyle}"
           data-pid="${s.pid}" data-start="${s.start}" data-end="${s.end}" data-dur="${dur}">
        <span>${label}</span>
        <span class="block-duration">(${dur})</span>
        <span class="block-time-start">${s.start}</span>
        ${idx === items.length - 1 ? `<span class="block-time-end">${s.end}</span>` : ""}
      </div>
    `;
  }).join("");

  // Attach interactive tooltip
  const tooltip = $("ganttTooltip");
  document.querySelectorAll(".gantt-block").forEach(block => {
    block.addEventListener("mouseenter", e => {
      const pid = block.dataset.pid;
      const start = block.dataset.start;
      const end = block.dataset.end;
      const dur = block.dataset.dur;
      let desc = `Process P${pid}: [${start} → ${end}] (Duration: ${dur} units)`;
      if (pid === "-1") desc = `CPU Idle Period: [${start} → ${end}] (${dur} units)`;
      if (pid === "-2") desc = `Context Switch Overhead: [${start} → ${end}] (${dur} units)`;

      tooltip.textContent = desc;
      tooltip.classList.remove("hidden");
    });

    block.addEventListener("mousemove", e => {
      tooltip.style.left = (e.clientX + 14) + "px";
      tooltip.style.top = (e.clientY + 14) + "px";
    });

    block.addEventListener("mouseleave", () => {
      tooltip.classList.add("hidden");
    });
  });
}

function renderResults(items) {
  const tbody = $("results");
  if (!items || !items.length) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center empty-cell">No execution results.</td></tr>`;
    return;
  }

  tbody.innerHTML = items.map(p => {
    const color = getProcessColor(p.pid);
    return `
      <tr>
        <td>
          <span class="color-dot" style="background-color: ${color};"></span>
          <strong style="color: ${color};">P${p.pid}</strong>
        </td>
        <td>${p.arrival}</td>
        <td>${p.burst}</td>
        <td>${p.priority}</td>
        <td><strong>${p.completion}</strong></td>
        <td><span class="state-badge state-ready-badge">${p.turnaround}</span></td>
        <td><span class="state-badge state-waiting-badge">${p.waiting}</span></td>
        <td><span class="state-badge state-running-badge">${p.response}</span></td>
        <td><span class="status-pill status-ready">Done</span></td>
      </tr>
    `;
  }).join("");
}

function updateMetricsUI(metrics, gantt) {
  $("avgWaiting").textContent = metrics.avgWaiting.toFixed(2);
  $("avgTurnaround").textContent = metrics.avgTurnaround.toFixed(2);
  $("avgResponse").textContent = metrics.avgResponse.toFixed(2);
  $("cpu").textContent = metrics.cpuUtilization.toFixed(1) + "%";

  const totalTime = gantt.length ? gantt[gantt.length - 1].end : 0;
  $("totalTimeBadge").textContent = `Total Time: ${totalTime} units`;
  $("subMetrics").textContent = `Throughput: ${metrics.throughput ? metrics.throughput.toFixed(3) : 0} proc/unit`;
}

// SIMULATION RUNNER & BACKEND INTEGRATION

async function runSimulation() {
  syncProcessesFromDOM();
  clearError();

  const algorithm = $("algorithm").value;
  const validation = validateSimulationInputs(algorithm === "Round Robin");
  if (validation.error) {
    showError(validation.error);
    return;
  }

  const options = validation.options;
  const { quantum, contextSwitch, higherPriorityFirst } = options;

  let data = null;

  // Try C++ backend first if available
  try {
    const payload = {
      algorithm,
      quantum,
      contextSwitch,
      higherPriorityFirst,
      processes: state.processes
    };

    const response = await fetch("/api/schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    if (response.ok) {
      data = await response.json();
      setEngineStatus(true);
    }
  } catch (err) {
    // Backend offline; smoothly use client engine
    setEngineStatus(false);
  }

  // Pure JavaScript Client Engine Fallback / Execution
  if (!data) {
    const runner = ClientSchedulers[algorithm];
    if (runner) {
      data = runner(state.processes, options);
    } else {
      showError(`Algorithm ${algorithm} not found.`);
      return;
    }
  }

  state.currentResult = data;
  renderGantt(data.gantt);
  renderResults(data.processes);
  updateMetricsUI(data.metrics, data.gantt);

  // Initialize playback animation
  initAnimation(data);
}

function setEngineStatus(isServer) {
  state.isServerAvailable = isServer;
  const badge = $("engineStatus");
  const label = $("engineLabel");

  if (isServer) {
    badge.className = "engine-badge server-engine";
    label.textContent = "C++ Engine Active";
  } else {
    badge.className = "engine-badge client-engine";
    label.textContent = "Client Engine Active";
  }
}

// REAL-TIME PLAYBACK ANIMATION & QUEUE STEPPER

function initAnimation(scheduleResult) {
  pauseAnimation();
  state.currentTime = 0;
  const gantt = scheduleResult.gantt;
  state.maxTime = gantt.length > 0 ? gantt[gantt.length - 1].end : 0;

  $("timeScrubber").min = 0;
  $("timeScrubber").max = state.maxTime;
  $("timeScrubber").value = 0;
  $("maxTimeLabel").textContent = state.maxTime;

  updateAnimationStep(0);
}

function updateAnimationStep(time) {
  state.currentTime = Math.max(0, Math.min(time, state.maxTime));
  $("currentTimeLabel").textContent = state.currentTime;
  $("timeScrubber").value = state.currentTime;

  if (!state.currentResult) return;

  const { gantt } = state.currentResult;

  // Find active segment at time
  let activeSegment = null;
  for (const s of gantt) {
    if (state.currentTime >= s.start && state.currentTime < s.end) {
      activeSegment = s;
      break;
    }
  }
  // If at very end
  if (!activeSegment && state.currentTime === state.maxTime && gantt.length > 0) {
    activeSegment = gantt[gantt.length - 1];
  }

  const cpuCore = $("cpuCore");
  const runningPid = $("cpuRunningPid");
  const runningTime = $("cpuRunningTime");
  const eventDesc = $("currentEventDesc");

  let activePid = -1;

  if (!activeSegment || state.currentTime >= state.maxTime) {
    if (state.currentTime >= state.maxTime) {
      cpuCore.className = "cpu-core-box idle";
      runningPid.textContent = "DONE";
      runningPid.style.color = "var(--color-emerald)";
      runningTime.textContent = "Execution Finished";
      eventDesc.textContent = "All scheduled processes have finished execution.";
      $("playbackStatusBadge").className = "status-pill status-done";
      $("playbackStatusBadge").textContent = "Completed";
    } else {
      cpuCore.className = "cpu-core-box idle";
      runningPid.textContent = "IDLE";
      runningPid.style.color = "var(--text-muted)";
      runningTime.textContent = `Time: ${state.currentTime}`;
      eventDesc.textContent = "CPU is idle waiting for process arrivals.";
    }
  } else if (activeSegment.pid === -1) {
    cpuCore.className = "cpu-core-box idle";
    runningPid.textContent = "IDLE";
    runningPid.style.color = "var(--text-muted)";
    runningTime.textContent = `Time: ${state.currentTime} [${activeSegment.start}–${activeSegment.end}]`;
    eventDesc.textContent = "CPU is idle.";
  } else if (activeSegment.pid === -2) {
    cpuCore.className = "cpu-core-box cs-executing";
    runningPid.textContent = "CTX SW";
    runningPid.style.color = "var(--cs-color)";
    runningTime.textContent = `Overhead: [${activeSegment.start}–${activeSegment.end}]`;
    eventDesc.textContent = "CPU is performing Context Switch overhead.";
  } else {
    activePid = activeSegment.pid;
    const color = getProcessColor(activePid);
    cpuCore.className = "cpu-core-box active-executing";
    runningPid.textContent = `P${activePid}`;
    runningPid.style.color = color;
    runningTime.textContent = `Time: ${state.currentTime} [${activeSegment.start}–${activeSegment.end}]`;
    eventDesc.textContent = `CPU executing Process P${activePid}.`;
  }

  // Calculate Process State Breakdown at state.currentTime
  let readyCount = 0;
  let runningCount = activePid > 0 ? 1 : 0;
  let notArrivedCount = 0;
  let completedCount = 0;

  const readyQueueProcesses = [];

  state.processes.forEach(p => {
    const res = state.currentResult.processes.find(r => r.pid === p.pid);
    const completion = res ? res.completion : Infinity;

    if (state.currentTime < p.arrival) {
      notArrivedCount++;
    } else if (state.currentTime >= completion) {
      completedCount++;
    } else if (p.pid === activePid) {
      // running
    } else {
      // In ready queue
      readyCount++;
      readyQueueProcesses.push(p);
    }
  });

  $("readyCount").textContent = readyCount;
  $("runningCount").textContent = runningCount;
  $("notArrivedCount").textContent = notArrivedCount;
  $("completedCount").textContent = completedCount;

  // Render Ready Processes Track
  const qContainer = $("readyQueueContainer");
  if (readyQueueProcesses.length === 0) {
    qContainer.innerHTML = `<span class="queue-empty-text">No ready processes.</span>`;
  } else {
    qContainer.innerHTML = readyQueueProcesses.map(p => {
      const color = getProcessColor(p.pid);
      return `
        <div class="queue-process-pill" style="background: ${color}; color: #fff;">
          <strong>P${p.pid}</strong>
          <span>(Arr: ${p.arrival}, Burst: ${p.burst})</span>
        </div>
      `;
    }).join("");
  }

  if (state.currentTime < state.maxTime) {
    if (state.isPlaying) {
      $("playbackStatusBadge").className = "status-pill status-running";
      $("playbackStatusBadge").textContent = "Running";
    } else if (state.currentTime === 0) {
      $("playbackStatusBadge").className = "status-pill status-ready";
      $("playbackStatusBadge").textContent = "Ready";
    } else {
      $("playbackStatusBadge").className = "status-pill status-paused";
      $("playbackStatusBadge").textContent = "Paused";
    }
  }
}

function playAnimation() {
  if (state.isPlaying) return;
  state.isPlaying = true;
  $("playBtnText").textContent = "Pause";
  $("playIcon").innerHTML = `<rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect>`;
  $("playbackStatusBadge").className = "status-pill status-running";
  $("playbackStatusBadge").textContent = "Running";

  if (state.currentTime >= state.maxTime) {
    state.currentTime = 0;
  }

  state.playbackInterval = setInterval(() => {
    if (state.currentTime < state.maxTime) {
      updateAnimationStep(state.currentTime + 1);
      if (state.currentTime >= state.maxTime) {
        pauseAnimation();
      }
    } else {
      pauseAnimation();
    }
  }, state.playbackSpeedMs);
}

function pauseAnimation() {
  state.isPlaying = false;
  $("playBtnText").textContent = "Play";
  $("playIcon").innerHTML = `<polygon points="5 3 19 12 5 21 5 3"></polygon>`;
  if (state.currentTime >= state.maxTime && state.maxTime > 0) {
    $("playbackStatusBadge").className = "status-pill status-done";
    $("playbackStatusBadge").textContent = "Completed";
  } else if (state.currentTime === 0) {
    $("playbackStatusBadge").className = "status-pill status-ready";
    $("playbackStatusBadge").textContent = "Ready";
  } else {
    $("playbackStatusBadge").className = "status-pill status-paused";
    $("playbackStatusBadge").textContent = "Paused";
  }
  if (state.playbackInterval) {
    clearInterval(state.playbackInterval);
    state.playbackInterval = null;
  }
}

function togglePlayPause() {
  if (state.isPlaying) pauseAnimation();
  else playAnimation();
}

// MULTI-ALGORITHM BENCHMARK MATRIX

let isBenchmarking = false;
let lastBenchmarkResults = null;

async function runComparison() {
  if (isBenchmarking) return;
  syncProcessesFromDOM();
  clearError();

  if (!state.processes.length) {
    showError("Please add at least one process to run the benchmark.");
    $("comparisonTableBody").innerHTML = `<tr><td colspan="9" class="text-center empty-cell">No processes available. Please add processes on the Simulator tab.</td></tr>`;
    $("winnerBanner").classList.add("hidden");
    return;
  }

  const validation = validateSimulationInputs(true);
  if (validation.error) {
    showError(validation.error);
    return;
  }

  const algorithms = [
    "FCFS", "SJF", "SRTF", "Priority", "Priority (Preemptive)",
    "Round Robin", "HRRN", "LJF", "LRTF"
  ];

  const options = validation.options;
  const { quantum, contextSwitch, higherPriorityFirst } = options;

  // Update summary info on benchmark tab
  if ($("benchmarkProcCount")) $("benchmarkProcCount").textContent = `${state.processes.length} Processes`;
  if ($("benchmarkQuantumVal")) $("benchmarkQuantumVal").textContent = `Q = ${quantum}`;
  if ($("benchmarkCsVal")) $("benchmarkCsVal").textContent = `${contextSwitch} unit${contextSwitch === 1 ? '' : 's'}`;
  if ($("benchmarkPriorityVal")) $("benchmarkPriorityVal").textContent = higherPriorityFirst ? "Higher = Higher" : "Lower = Higher";

  // Visual loading feedback on button
  isBenchmarking = true;
  const btnText = $("benchmarkBtnText");
  const origText = btnText ? btnText.textContent : "Benchmark All Algorithms";
  if (btnText) btnText.textContent = "Benchmarking 9 Algorithms...";

  let results = null;

  // Try backend C++ server first if accessible
  try {
    const payload = {
      quantum,
      contextSwitch,
      higherPriorityFirst,
      processes: state.processes
    };

    const response = await fetch("/api/compare", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    if (response.ok) {
      const data = await response.json();
      if (Array.isArray(data) && data.length > 0) {
        results = data;
        setEngineStatus(true);
      }
    }
  } catch (err) {
    // Backend offline / static mode - fallback to pure client engine
    setEngineStatus(false);
  }

  // Pure JavaScript Client Engine Fallback
  if (!results) {
    results = [];
    for (const algo of algorithms) {
      const runner = ClientSchedulers[algo];
      if (runner) {
        try {
          const res = runner(state.processes, options);
          results.push(res);
        } catch (e) {
          console.error(`Error running ${algo}:`, e);
        }
      }
    }
  }

  lastBenchmarkResults = results;
  renderComparisonCharts(results);

  if ($("benchmarkTimestamp")) {
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    $("benchmarkTimestamp").innerHTML = `<span>✓ Evaluated 9 algorithms at ${timeStr}</span>`;
  }

  setTimeout(() => {
    if (btnText) btnText.textContent = origText;
    isBenchmarking = false;
  }, 200);
}

function renderComparisonCharts(results) {
  if (!results || !results.length) return;

  // Rank algorithms by combined performance (Score = avgWaiting + avgTurnaround)
  const ranked = [...results].sort((a, b) => {
    const scoreA = a.metrics.avgWaiting + a.metrics.avgTurnaround;
    const scoreB = b.metrics.avgWaiting + b.metrics.avgTurnaround;
    return scoreA - scoreB;
  });

  // Highlight Best Algorithm
  const winner = ranked[0];
  $("winnerBanner").classList.remove("hidden");
  $("winnerTitle").textContent = `Recommended Algorithm: ${winner.algorithm}`;
  $("winnerDesc").textContent = `Best Combined Score (${(winner.metrics.avgWaiting + winner.metrics.avgTurnaround).toFixed(2)}): avg waiting time ${winner.metrics.avgWaiting.toFixed(2)} units and avg turnaround time ${winner.metrics.avgTurnaround.toFixed(2)} units.`;

  // Render Bar Charts
  const renderChart = (containerId, key, formatFn, isHigherBetter = false) => {
    const container = $(containerId);
    if (!container) return;
    const maxVal = Math.max(...results.map(r => r.metrics[key])) || 1;

    container.innerHTML = results.map(r => {
      const val = r.metrics[key];
      const pct = Math.max(5, Math.min(100, (val / maxVal) * 100));
      const isBest = isHigherBetter ? val === maxVal : val === Math.min(...results.map(x => x.metrics[key]));
      const fillColor = isBest ? "var(--color-emerald)" : "var(--accent-primary)";

      return `
        <div class="chart-row">
          <span class="chart-algo-name" title="${r.algorithm}">${r.algorithm}</span>
          <div class="chart-bar-track">
            <div class="chart-bar-fill animating" style="width: ${pct}%; background: ${fillColor};"></div>
          </div>
          <span class="chart-val-label">${formatFn(val)}</span>
        </div>
      `;
    }).join("");
  };

  renderChart("waitingTimeChart", "avgWaiting", v => v.toFixed(2));
  renderChart("turnaroundChart", "avgTurnaround", v => v.toFixed(2));
  renderChart("cpuUtilChart", "cpuUtilization", v => v.toFixed(1) + "%", true);
  renderChart("responseChart", "avgResponse", v => v.toFixed(2));

  // Render Comparison Table
  $("comparisonTableBody").innerHTML = ranked.map((r, rankIdx) => {
    let rankBadgeClass = "rank-3";
    if (rankIdx === 0) rankBadgeClass = "rank-1";
    else if (rankIdx === 1) rankBadgeClass = "rank-2";

    // Normalize algorithm selector name
    let algoSelectVal = r.algorithm;
    if (r.algorithm.startsWith("Priority (Non-Preemptive)") || r.algorithm === "Priority") {
      algoSelectVal = "Priority";
    }

    return `
      <tr>
        <td><strong>${r.algorithm}</strong></td>
        <td>${r.metrics.avgWaiting.toFixed(2)}</td>
        <td>${r.metrics.avgTurnaround.toFixed(2)}</td>
        <td>${r.metrics.avgResponse.toFixed(2)}</td>
        <td>${r.metrics.cpuUtilization.toFixed(1)}%</td>
        <td>${r.metrics.throughput.toFixed(3)}</td>
        <td>${r.metrics.totalTime} units</td>
        <td><span class="rank-badge ${rankBadgeClass}">#${rankIdx + 1}</span></td>
        <td style="text-align: center;">
          <button class="btn-simulate-algo" data-algo="${algoSelectVal}" title="Simulate ${r.algorithm} in Timeline">
            Simulate
          </button>
        </td>
      </tr>
    `;
  }).join("");

  // Attach Simulate Button click handlers
  document.querySelectorAll(".btn-simulate-algo").forEach(btn => {
    btn.addEventListener("click", e => {
      e.stopPropagation();
      const algo = btn.dataset.algo;
      switchToSimulatorWithAlgo(algo);
    });
  });
}

function switchToSimulatorWithAlgo(algo) {
  const select = $("algorithm");
  if (select) {
    select.value = algo;
    $("quantumBox").style.display = algo === "Round Robin" ? "flex" : "none";
    $("priorityRuleBox").style.display = algo.includes("Priority") ? "flex" : "none";
  }

  // Switch to simulator tab
  document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
  document.querySelectorAll(".tab-content").forEach(c => c.classList.remove("active"));
  const simTabBtn = document.querySelector('[data-tab="simulatorTab"]');
  if (simTabBtn) simTabBtn.classList.add("active");
  $("simulatorTab").classList.add("active");

  runSimulation();
}

function exportBenchmarkCsv() {
  if (!lastBenchmarkResults || !lastBenchmarkResults.length) {
    showError("Please run the benchmark first before exporting.");
    return;
  }

  const rows = [
    ["Algorithm", "Avg Waiting Time", "Avg Turnaround Time", "Avg Response Time", "CPU Utilization (%)", "Throughput (proc/unit)", "Total Time (units)", "Rank"]
  ];

  const ranked = [...lastBenchmarkResults].sort((a, b) => {
    const scoreA = a.metrics.avgWaiting + a.metrics.avgTurnaround;
    const scoreB = b.metrics.avgWaiting + b.metrics.avgTurnaround;
    return scoreA - scoreB;
  });

  ranked.forEach((r, idx) => {
    rows.push([
      `"${r.algorithm}"`,
      r.metrics.avgWaiting.toFixed(2),
      r.metrics.avgTurnaround.toFixed(2),
      r.metrics.avgResponse.toFixed(2),
      r.metrics.cpuUtilization.toFixed(1),
      r.metrics.throughput.toFixed(3),
      r.metrics.totalTime,
      `#${idx + 1}`
    ]);
  });

  const csvContent = "data:text/csv;charset=utf-8," + rows.map(e => e.join(",")).join("\n");
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", "cpu_scheduling_benchmark_matrix.csv");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// PRESETS & CSV IMPORT / EXPORT

const PRESETS = {
  sample: [
    { pid: 1, arrival: 0, burst: 5, priority: 2 },
    { pid: 2, arrival: 1, burst: 3, priority: 1 },
    { pid: 3, arrival: 2, burst: 4, priority: 3 },
    { pid: 4, arrival: 4, burst: 2, priority: 2 }
  ],
  convoy: [
    { pid: 1, arrival: 0, burst: 24, priority: 3 },
    { pid: 2, arrival: 1, burst: 3, priority: 1 },
    { pid: 3, arrival: 2, burst: 3, priority: 2 },
    { pid: 4, arrival: 3, burst: 2, priority: 1 }
  ],
  starvation: [
    { pid: 1, arrival: 0, burst: 12, priority: 4 },
    { pid: 2, arrival: 1, burst: 4, priority: 1 },
    { pid: 3, arrival: 3, burst: 3, priority: 1 },
    { pid: 4, arrival: 5, burst: 2, priority: 1 },
    { pid: 5, arrival: 7, burst: 3, priority: 1 }
  ],
  rr_quantum: [
    { pid: 1, arrival: 0, burst: 8, priority: 1 },
    { pid: 2, arrival: 1, burst: 6, priority: 1 },
    { pid: 3, arrival: 2, burst: 10, priority: 1 },
    { pid: 4, arrival: 3, burst: 4, priority: 1 }
  ],
  idle_gaps: [
    { pid: 1, arrival: 0, burst: 3, priority: 1 },
    { pid: 2, arrival: 7, burst: 4, priority: 2 },
    { pid: 3, arrival: 16, burst: 3, priority: 1 }
  ]
};

function resetPresetDropdown() {
  if ($("presetSelect")) {
    $("presetSelect").value = "";
  }
}

function loadPreset(key) {
  if (PRESETS[key]) {
    state.processes = JSON.parse(JSON.stringify(PRESETS[key]));
    if ($("presetSelect")) {
      $("presetSelect").value = key;
    }
    renderProcesses();
    runSimulation();
  }
}

function randomizeProcesses() {
  resetPresetDropdown();
  const count = Math.floor(Math.random() * 4) + 4; // 4 to 7
  const procs = [];
  let curArr = 0;

  for (let i = 1; i <= count; i++) {
    curArr += Math.floor(Math.random() * 3);
    procs.push({
      pid: i,
      arrival: curArr,
      burst: Math.floor(Math.random() * 8) + 2,
      priority: Math.floor(Math.random() * 5) + 1
    });
  }

  state.processes = procs;
  renderProcesses();
  runSimulation();
}

function exportCsv() {
  const rows = [["PID", "Arrival", "Burst", "Priority"]];
  state.processes.forEach(p => {
    rows.push([p.pid, p.arrival, p.burst, p.priority]);
  });

  const csvContent = "data:text/csv;charset=utf-8," + rows.map(e => e.join(",")).join("\n");
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", "cpu_scheduling_processes.csv");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function importCsv(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function (e) {
    const text = e.target.result;
    const lines = text.trim().split("\n");
    const procs = [];

    for (let i = 1; i < lines.length; i++) {
      const parts = lines[i].split(",").map(s => s.trim());
      if (parts.length >= 3) {
        procs.push({
          pid: Number(parts[0]) || i,
          arrival: Number(parts[1]) || 0,
          burst: Math.max(1, Number(parts[2]) || 1),
          priority: Number(parts[3]) || 1
        });
      }
    }

    if (procs.length > 0) {
      resetPresetDropdown();
      state.processes = procs;
      renderProcesses();
      runSimulation();
    }
  };
  reader.readAsText(file);
}

function exportResultsCsv() {
  if (!state.currentResult || !state.currentResult.processes) return;
  const rows = [["PID", "Arrival", "Burst", "Priority", "Completion", "Turnaround", "Waiting", "Response"]];
  state.currentResult.processes.forEach(p => {
    rows.push([p.pid, p.arrival, p.burst, p.priority, p.completion, p.turnaround, p.waiting, p.response]);
  });

  const csvContent = "data:text/csv;charset=utf-8," + rows.map(e => e.join(",")).join("\n");
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", `${state.currentResult.algorithm.replace(/\s+/g, "_")}_results.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// EVENT LISTENERS & INITIALIZATION

$("run").addEventListener("click", runSimulation);

$("add").addEventListener("click", () => {
  resetPresetDropdown();
  const nextPid = state.processes.length
    ? Math.max(...state.processes.map(p => p.pid)) + 1
    : 1;

  state.processes.push({
    pid: nextPid,
    arrival: 0,
    burst: 2,
    priority: 1
  });
  renderProcesses();
});

$("clearAllBtn").addEventListener("click", () => {
  resetPresetDropdown();
  state.processes = [];
  renderProcesses();
});

$("randomizeBtn").addEventListener("click", randomizeProcesses);
$("exportCsvBtn").addEventListener("click", exportCsv);
$("importCsvInput").addEventListener("change", importCsv);
$("exportResultsBtn").addEventListener("click", exportResultsCsv);

$("presetSelect").addEventListener("change", e => {
  if (e.target.value) {
    loadPreset(e.target.value);
  }
});

// Dynamic field display based on selected algorithm
$("algorithm").addEventListener("change", () => {
  const algo = $("algorithm").value;
  $("quantumBox").style.display = algo === "Round Robin" ? "flex" : "none";
  $("priorityRuleBox").style.display = algo.includes("Priority") ? "flex" : "none";
  runSimulation();
});

// Stepper & Animation Controls
$("playPauseBtn").addEventListener("click", togglePlayPause);
$("stepForwardBtn").addEventListener("click", () => {
  pauseAnimation();
  updateAnimationStep(state.currentTime + 1);
});
$("stepBackBtn").addEventListener("click", () => {
  pauseAnimation();
  updateAnimationStep(state.currentTime - 1);
});
$("resetAnimBtn").addEventListener("click", () => {
  pauseAnimation();
  updateAnimationStep(0);
});
$("timeScrubber").addEventListener("input", e => {
  pauseAnimation();
  updateAnimationStep(Number(e.target.value));
});
$("playbackSpeed").addEventListener("change", e => {
  state.playbackSpeedMs = Number(e.target.value);
  if (state.isPlaying) {
    pauseAnimation();
    playAnimation();
  }
});

// Tabs Switching
document.querySelectorAll(".tab-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach(c => c.classList.remove("active"));
    btn.classList.add("active");
    $(btn.dataset.tab).classList.add("active");

    if (btn.dataset.tab === "compareTab") {
      runComparison();
    }
  });
});

$("runComparisonBtn").addEventListener("click", runComparison);

if ($("quickBenchmarkBtn")) {
  $("quickBenchmarkBtn").addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach(c => c.classList.remove("active"));
    const compTabBtn = document.querySelector('[data-tab="compareTab"]');
    if (compTabBtn) compTabBtn.classList.add("active");
    $("compareTab").classList.add("active");
    runComparison();
  });
}

if ($("exportBenchmarkCsvBtn")) {
  $("exportBenchmarkCsvBtn").addEventListener("click", exportBenchmarkCsv);
}

// Theory Modal
$("openTheoryBtn").addEventListener("click", () => $("theoryModal").classList.remove("hidden"));
$("closeTheoryBtn").addEventListener("click", () => $("theoryModal").classList.add("hidden"));
$("theoryModal").addEventListener("click", e => {
  if (e.target === $("theoryModal")) $("theoryModal").classList.add("hidden");
});

// Theme Toggle
$("themeToggle").addEventListener("click", () => {
  document.body.classList.toggle("light-theme");
  const isLight = document.body.classList.contains("light-theme");
  $("themeIcon").innerHTML = isLight
    ? `<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>`
    : `<circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>`;
});

// Initial boot
renderProcesses();
runSimulation();
