// The dialog setting the daily routine, opened from the day page's menu. It closes with "saved" once stored.
import { loadRoutine, saveRoutine } from "./settings";
import "./routine.css";

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
type TimeField = HTMLElement & { value: string };

const zh = {
  hint: "设置每天的起床和睡眠时间。折叠后，睡眠时间段会在时间轴上收起。",
  wake: "起床时间",
  sleep: "睡眠时间",
  save: "保存",
  cancel: "取消",
  both: "起床和睡眠时间都要填",
  same: "起床时间和睡眠时间不能相同",
};
const en: typeof zh = {
  hint: "Set the time you wake and sleep each day. When folded, the sleep hours are collapsed on the timeline.",
  wake: "Wake time",
  sleep: "Sleep time",
  save: "Save",
  cancel: "Cancel",
  both: "Fill in both wake and sleep times",
  same: "Wake and sleep times must be different",
};
const say = () => (nt.context.language === "zh" ? zh : en);

const hint = $("#hint");
const wakeLabel = $("#wake-label");
const sleepLabel = $("#sleep-label");
const wakeField = $<TimeField>("#wake");
const sleepField = $<TimeField>("#sleep");
const saveButton = $("#save");
const cancelButton = $("#cancel");
let busy = false;

function draw() {
  const s = say();
  hint.textContent = s.hint;
  wakeLabel.textContent = s.wake;
  sleepLabel.textContent = s.sleep;
  wakeField.setAttribute("aria-label", s.wake);
  sleepField.setAttribute("aria-label", s.sleep);
  saveButton.textContent = s.save;
  cancelButton.textContent = s.cancel;
}

async function save() {
  if (busy) return;
  const s = say();
  const wake = wakeField.value.trim();
  const sleep = sleepField.value.trim();
  if (!wake || !sleep) {
    await nt.ui.toast(s.both);
    return;
  }
  if (wake === sleep) {
    await nt.ui.toast(s.same);
    return;
  }
  busy = true;
  try {
    const routine = await loadRoutine();
    await saveRoutine({ ...routine, wake, sleep });
    await nt.ui.close("saved");
  } catch (e) {
    await nt.ui.toast((e as Error).message);
  } finally {
    busy = false;
  }
}

async function start() {
  const routine = await loadRoutine();
  wakeField.value = routine.wake;
  sleepField.value = routine.sleep;
  draw();
}

saveButton.addEventListener("click", () => void save());
cancelButton.addEventListener("click", () => {
  if (!busy) void nt.ui.close();
});
nt.on("context", draw);
void start();
