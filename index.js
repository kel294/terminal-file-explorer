import blessed from "blessed";
import contrib from "blessed-contrib";
import si from "systeminformation";
import fs from "fs";
import path from "path";

// Create screen
const screen = blessed.screen({
  smartCSR: true,
  title: "Terminal File Explorer + System Monitor",
});

// Create grid layout
const grid = new contrib.grid({ rows: 12, cols: 12, screen });

// ─── PANELS ─────────────────────────────────────────────

// CPU Load
const cpuChart = grid.set(0, 0, 4, 6, contrib.line, {
  label: "CPU Load",
  showLegend: true,
  style: { line: "yellow", text: "green", baseline: "black" },
  minY: 0,
  maxY: 100,
});

// Memory Usage
const memChart = grid.set(0, 6, 4, 6, contrib.line, {
  label: "Memory Usage (GB)",
  showLegend: true,
  style: { line: "cyan", text: "green", baseline: "black" },
});

// Disk Usage Bar
const diskChart = grid.set(4, 0, 2, 12, contrib.bar, {
  label: "Disk Usage",
  barWidth: 8,
  barSpacing: 6,
  maxHeight: 100,
  barBgColor: ["green"],
});

// File Explorer
const fileBox = grid.set(6, 0, 6, 6, blessed.list, {
  label: "File Explorer",
  keys: true,
  vi: true,
  mouse: true,
  style: {
    selected: { bg: "blue" },
  },
});

// Preview Box (scrollable)
const previewBox = grid.set(6, 6, 6, 6, blessed.box, {
  label: "Preview / Folder Contents",
  scrollable: true,
  alwaysScroll: true,
  scrollbar: { ch: " ", inverse: true },
  keys: true,
  vi: true,
  mouse: true,
  content: "Select a file or folder to view its contents.",
});

// ─── FUNCTIONS ──────────────────────────────────────────

let currentDir = process.cwd();

// Load files in a directory
const loadFiles = (dir) => {
  try {
    const files = fs.readdirSync(dir);
    fileBox.setItems(files);
    fileBox.focus();
    screen.render();
  } catch (err) {
    fileBox.setItems([`Error: ${err.message}`]);
    screen.render();
  }
};

// Show file content or folder items
const showPreview = (fullPath) => {
  try {
    const stats = fs.statSync(fullPath);
    if (stats.isDirectory()) {
      const files = fs.readdirSync(fullPath);
      previewBox.setContent(`📁 Folder: ${fullPath}\n\n${files.join("\n")}`);
    } else {
      const content = fs.readFileSync(fullPath, "utf8");
      previewBox.setContent(content);
    }
  } catch (err) {
    previewBox.setContent(`Error: ${err.message}`);
  }
  screen.render();
};

// ─── NAVIGATION ─────────────────────────────────────────

loadFiles(currentDir);

// Enter to open file/folder
fileBox.on("select", (item) => {
  const name = item.getText();
  const fullPath = path.join(currentDir, name);

  try {
    const stats = fs.statSync(fullPath);
    if (stats.isDirectory()) {
      currentDir = fullPath;
      loadFiles(currentDir);
      previewBox.setContent(`📁 Opened folder: ${fullPath}`);
    } else {
      showPreview(fullPath);
    }
  } catch (err) {
    previewBox.setContent(`Error: ${err.message}`);
  }
  screen.render();
});

// Backspace to go up
screen.key(["backspace"], () => {
  currentDir = path.dirname(currentDir);
  loadFiles(currentDir);
  previewBox.setContent(`📁 Moved up to: ${currentDir}`);
});

// Scroll preview
screen.key(["up"], () => {
  previewBox.scroll(-1);
  screen.render();
});

screen.key(["down"], () => {
  previewBox.scroll(1);
  screen.render();
});

screen.key(["pageup"], () => {
  previewBox.scroll(-10);
  screen.render();
});

screen.key(["pagedown"], () => {
  previewBox.scroll(10);
  screen.render();
});

// ─── SYSTEM STATS ───────────────────────────────────────

const cpuHistory = [];
const memHistory = [];

const updateStats = async () => {
  try {
    const [load, mem, disks] = await Promise.all([
      si.currentLoad(),
      si.mem(),
      si.fsSize(),
    ]);

    const cpu = load.currentload.toFixed(2);
    const usedMem = (mem.used / 1024 / 1024 / 1024).toFixed(2);

    cpuHistory.push(cpu);
    memHistory.push(usedMem);

    if (cpuHistory.length > 20) cpuHistory.shift();
    if (memHistory.length > 20) memHistory.shift();

    cpuChart.setData([
      { title: "CPU %", x: [...Array(cpuHistory.length).keys()], y: cpuHistory },
    ]);

    memChart.setData([
      { title: "Used GB", x: [...Array(memHistory.length).keys()], y: memHistory },
    ]);

    const labels = disks.map((d) => d.fs);
    const values = disks.map((d) => ((d.used / d.size) * 100).toFixed(1));
    diskChart.setData({ titles: labels, data: values });

    cpuChart.screen.render();
    memChart.screen.render();
    diskChart.screen.render();
  } catch (err) {
    previewBox.setContent(`Error fetching stats: ${err.message}`);
    screen.render();
  }
};

setInterval(updateStats, 2000);

// ─── EXIT KEYS ──────────────────────────────────────────
screen.key(["escape", "q", "C-c"], () => process.exit(0));

// Initial render
screen.render();
