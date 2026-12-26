// The dialog making a day's event or changing one, opened by the page with the day and, for an existing event, its ID
// in `args`. It closes with the task ID saved, `{ removed: true }` once deleted, or nothing when cancelled.
import type { Due, Task } from "@nexttodo/plugin";
import "./edit.css";

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
type TimeField = HTMLElement & { value: string };

interface Args {
  day?: string;
  task?: string;
  start?: string;
  end?: string;
}

const zh = {
  title: "标题",
  placeholder: "要做什么",
  start: "开始时间",
  end: "结束时间（可选）",
  add: "添加",
  save: "保存",
  cancel: "取消",
  remove: "删除",
  needStart: "请填写开始时间",
  order: "结束时间要晚于开始时间",
  removeAsk: "删除这个安排？",
};
const en = {
  title: "Title",
  placeholder: "What's happening",
  start: "Start time",
  end: "End time (optional)",
  add: "Add",
  save: "Save",
  cancel: "Cancel",
  remove: "Delete",
  needStart: "Fill in a start time",
  order: "The end must be after the start",
  removeAsk: "Delete this event?",
};
const say = () => (nt.context.language === "zh" ? zh : en);

const dayLabel = $("#day");
const titleLabel = $("#title-label");
const titleInput = $<HTMLInputElement>("#title");
const startLabel = $("#start-label");
const endLabel = $("#end-label");
const startField = $<TimeField>("#start");
const endField = $<TimeField>("#end");
const saveButton = $("#save");
const cancelButton = $("#cancel");
const removeButton = $("#remove");

const args = (nt.context.args ?? {}) as Args;
const day = args.day ?? today();
let task: Task | undefined;
let busy = false;

function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function draw() {
  const s = say();
  titleLabel.textContent = s.title;
  titleInput.placeholder = s.placeholder;
  startLabel.textContent = s.start;
  endLabel.textContent = s.end;
  startField.setAttribute("aria-label", s.start);
  endField.setAttribute("aria-label", s.end);
  saveButton.textContent = task ? s.save : s.add;
  cancelButton.textContent = s.cancel;
  removeButton.textContent = s.remove;
  removeButton.hidden = !task;
}

/** Saves what the form says: plugins' pages can't submit forms, so on a click or Enter. */
async function save() {
  const s = say();
  const title = titleInput.value.trim();
  if (!title) {
    titleInput.focus();
    return;
  }
  if (busy) return;
  busy = true;
  try {
    // Read again: it may have been changed or deleted since the dialog opened.
    const { tasks } = await nt.data();
    const existing = args.task ? tasks.find((t) => t.id === args.task) : undefined;
    if (args.task && !existing) {
      await nt.ui.close();
      return;
    }
    const start = startField.value.trim();
    const end = endField.value.trim();
    if (end && !start) {
      await nt.ui.toast(s.needStart);
      return;
    }
    if (start && end && end <= start) {
      await nt.ui.toast(s.order);
      return;
    }
    let due: Due;
    if (start) {
      due = { ...(existing?.due ?? { date: day }), date: day, time: start };
      if (end) {
        due = { ...due, time: end, from: { ...(existing?.due?.from ?? {}), date: day, time: start } };
      } else {
        // A point has no span: NextTodo rejects due.from when due.time is absent.
        delete due.from;
      }
    } else {
      const base: Due = existing?.due ? { ...existing.due } : { date: day };
      delete base.time;
      delete base.from;
      base.date = day;
      due = base;
    }
    if (existing) await nt.apply([{ op: "task.update", id: existing.id, title, due }]);
    else await nt.apply([{ op: "task.create", id: nt.id(), title, due }]);
    await nt.ui.close(existing ? existing.id : "saved");
  } catch (e) {
    await nt.ui.toast((e as Error).message);
  } finally {
    busy = false;
  }
}

async function remove() {
  if (!task || busy) return;
  const s = say();
  if (!(await nt.ui.confirm(s.removeAsk))) return;
  busy = true;
  try {
    await nt.apply([{ op: "task.delete", id: task.id }]);
    await nt.ui.close({ removed: true });
  } catch (e) {
    await nt.ui.toast((e as Error).message);
  } finally {
    busy = false;
  }
}

async function start() {
  const { tasks } = await nt.data();
  task = args.task ? tasks.find((t) => t.id === args.task) : undefined;
  if (args.task && !task) {
    await nt.ui.close();
    return;
  }
  dayLabel.textContent = await nt.format.date(day);
  if (task) {
    titleInput.value = task.title;
    const due = task.due;
    if (due && due.date === day) {
      const span = !!due.from?.time && !!due.time;
      startField.value = due.from?.date === day && due.from.time ? due.from.time : due.time ?? "";
      endField.value = span ? due.time! : "";
    } else {
      startField.value = "";
      endField.value = "";
    }
  } else {
    titleInput.value = "";
    startField.value = args.start ?? "";
    endField.value = args.end ?? "";
  }
  draw();
  if (task) titleInput.select();
  else titleInput.focus();
}

saveButton.addEventListener("click", () => void save());
cancelButton.addEventListener("click", () => {
  if (!busy) void nt.ui.close();
});
removeButton.addEventListener("click", () => void remove());
titleInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.isComposing) void save();
});
nt.on("context", draw);
void start();
