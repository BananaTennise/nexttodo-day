import type { Due } from "@nexttodo/plugin";
import { loadRoutine, saveRoutine, type Routine } from "./settings";
import "./style.css";

/** Height of one hour on the timeline at the default zoom, in pixels. */
const HOUR = 64;
/** Rendered height of a clock label, in pixels, used to avoid overlapping labels. */
const HOUR_LABEL_HEIGHT = 18;
/** The tallest one hour can become with a pinch. */
const MAX_HOUR = HOUR * 3;
/** Minutes a dragged or tapped time snaps to. */
const SNAP = 15;
/** The end of a day, 24:00. */
const DAY = 24 * 60;
/** The smallest height of an event block, so a short one can still be read and grabbed. */
const MIN_HEIGHT = 24;
/** The visual height of a point card, in timeline minutes. It is not the task's duration. */
const POINT_MINUTES = SNAP;
/** How long an empty time, an event, or an event's edge has to be held before it can be dragged. */
const LONG_PRESS = 250;
/** Movement before a touch long press fires that counts as scrolling instead. */
const PRESS_SLOP = 8;
/** Movement after the long press before the dragged end starts following the pointer. */
const DRAG_SLOP = 4;
/** Preferred place for the current time on screen when the page opens, as a share of its height. */
const NOW_SCREEN_RATIO = 0.35;

const zh = {
  prev: "前一天",
  next: "后一天",
  today: "今天",
  allDay: "全天",
  schedule: "日程",
  hint: "长按空白处 0.25 秒添加，按住方块或边缘拖动调整时间",
  newTitle: "添加事项",
  editTitle: "编辑安排",
  title: "标题",
  placeholder: "要做什么",
  startTime: "开始时间",
  endTime: "结束时间（可选）",
  add: "添加",
  addTask: "添加任务",
  cancel: "取消",
  needStart: "请填写开始时间",
  order: "结束时间要晚于开始时间",
  attachments: "附件",
  addAttachments: "添加附件",
  timeOptions: "调整时间",
  reminders: "提醒设置",
  reminderDefault: "跟随默认提醒",
  reminderNone: "不提醒",
  reminderAt: "到点时",
  reminderBefore: (minutes: number) =>
    minutes === 1440 ? "提前 1 天" : minutes === 60 ? "提前 1 小时" : `提前 ${minutes} 分钟`,
  attachCamera: "相机",
  attachPhotos: "照片",
  attachFiles: "文件",
  removeAttachment: (name: string) => `移除 ${name}`,
  attachmentFailed: (name: string, message: string) => `“${name}”没有添加：${message}`,
  releaseAdd: (range: string) => `松手添加 · ${range}`,
  menu: "菜单",
  routine: "作息时间",
  wake: "起床",
  sleep: "睡眠",
  foldRoutine: "折叠作息时间段",
  nextDay: "次日",
  folded: (range: string) => `作息时间 ${range} 已折叠`,
  separator: "、",
};
const en: typeof zh = {
  prev: "Previous day",
  next: "Next day",
  today: "Today",
  allDay: "All day",
  schedule: "Schedule",
  hint: "Hold 0.25s to add or drag an event or its edge",
  newTitle: "Add task",
  editTitle: "Edit event",
  title: "Title",
  placeholder: "What's happening",
  startTime: "Start time",
  endTime: "End time (optional)",
  add: "Add",
  addTask: "Add task",
  cancel: "Cancel",
  needStart: "Fill in a start time",
  order: "The end must be after the start",
  attachments: "Attachments",
  addAttachments: "Add attachments",
  timeOptions: "Adjust time",
  reminders: "Reminder settings",
  reminderDefault: "Use default reminder",
  reminderNone: "No reminder",
  reminderAt: "At due time",
  reminderBefore: (minutes: number) =>
    minutes === 1440 ? "1 day before" : minutes === 60 ? "1 hour before" : `${minutes} minutes before`,
  attachCamera: "Camera",
  attachPhotos: "Photos",
  attachFiles: "Files",
  removeAttachment: (name: string) => `Remove ${name}`,
  attachmentFailed: (name: string, message: string) => `Could not add “${name}”: ${message}`,
  releaseAdd: (range: string) => `Release to add · ${range}`,
  menu: "Menu",
  routine: "Routine hours",
  wake: "Wake",
  sleep: "Sleep",
  foldRoutine: "Fold routine hours",
  nextDay: "next day",
  folded: (range: string) => `Routine hours ${range} folded`,
  separator: ", ",
};
const say = () => (nt.context.language === "zh" ? zh : en);

type Row = Awaited<ReturnType<typeof nt.data>>["tasks"][number];

interface Timed {
  task: Row;
  start: number;
  end: number;
  /** A single clock time, not a span: drawn as a compact card at that point. */
  point: boolean;
}

interface Placed extends Timed {
  lane: number;
  cols: number;
}

interface Piece {
  start: number;
  end: number;
  top: number;
}

interface LayoutSpan {
  start: number;
  end: number;
  top: number;
  height: number;
}

interface TimelineLayout {
  spans: LayoutSpan[];
  height: number;
}

interface MinuteRange {
  start: number;
  end: number;
}

interface Pinch {
  grid: HTMLElement;
  ids: [number, number];
  startDistance: number;
  startHour: number;
  anchorMinute: number;
  anchorY: number;
}

type DragMode = "move" | "start" | "end";

interface Drag {
  block: HTMLElement;
  grid: HTMLElement;
  task: Row;
  timeEl: HTMLElement;
  pointerId: number;
  pointerType: string;
  mode: DragMode;
  point: boolean;
  span: LayoutSpan;
  startMin: number;
  endMin: number;
  startY: number;
  delta: number;
  nextStart: number;
  nextEnd: number;
  moved: boolean;
  activated: boolean;
  scrolling: boolean;
  timer: number;
  startLabel: HTMLElement | null;
  endLabel: HTMLElement | null;
  initialTop: string;
  initialHeight: string;
  initialShort: boolean;
}

interface CreateNodes {
  selection: HTMLElement;
  hint: HTMLElement;
  startLabel: HTMLElement;
  endLabel: HTMLElement;
}

/** Holding an empty time, from the pointer going down until it is released. */
interface CreatePress {
  grid: HTMLElement;
  pointerId: number;
  startY: number;
  startMin: number;
  endMin: number;
  limit: number;
  span: LayoutSpan;
  timer: number;
  activated: boolean;
  adjusted: boolean;
  nodes: CreateNodes | null;
}

type TimeField = HTMLElement & { value: string };
type AttachmentKind = "camera" | "photos" | "files";
type ReminderChoice = "default" | "none" | number;
const REMINDER_MINUTES = [0, 5, 15, 30, 60, 1440] as const;

const attachIcons: Record<"paperclip" | "clock" | "bell" | AttachmentKind, string> = {
  paperclip:
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.4 11.1-8.9 8.9a6 6 0 0 1-8.5-8.5l9.1-9.1a4 4 0 0 1 5.7 5.7l-9.1 9.1a2 2 0 0 1-2.8-2.8l8.4-8.4"/></svg>',
  clock:
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  bell:
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 8-3 8h18s-3-1-3-8"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>',
  camera:
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 5 16 7h3a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h3l1.5-2z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  photos:
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="m4 17 4.5-4.5 3 3 2-2L20 20"/></svg>',
  files:
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
};

interface SheetState {
  root: HTMLElement;
  heading: HTMLElement;
  dayLabel: HTMLElement;
  titleLabel: HTMLElement;
  titleInput: HTMLInputElement;
  startLabel: HTMLElement;
  endLabel: HTMLElement;
  startField: TimeField;
  endField: TimeField;
  times: HTMLElement;
  clockButton: HTMLElement;
  reminderButton: HTMLElement;
  reminderChoice: ReminderChoice;
  cancelButton: HTMLElement;
  saveButton: HTMLElement;
  attachButton: HTMLElement;
  attachCount: HTMLElement;
  attachMenu: HTMLElement;
  attachLabels: Record<AttachmentKind, HTMLElement>;
  attachListCard: HTMLElement;
  attachListTitle: HTMLElement;
  attachList: HTMLElement;
  pendingFiles: File[];
  cameraInput: HTMLInputElement;
  busy: boolean;
}

const app = document.querySelector<HTMLElement>("#app")!;

/** Today on this device, `YYYY-MM-DD`. */
function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/** The local day of a task's start date, which the API gives as a Date. */
function dayOf(value: Date | string | null | undefined) {
  if (!value) return null;
  const date = typeof value === "string" ? (/^\d{4}-\d{2}-\d{2}$/.test(value) ? null : new Date(value)) : value;
  if (date === null) return value as string;
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function addDays(day: string, count: number) {
  const [year, month, date] = day.split("-").map(Number);
  const d = new Date(year, month - 1, date + count);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function weekday(day: string) {
  const [year, month, date] = day.split("-").map(Number);
  return new Intl.DateTimeFormat(nt.context.language === "zh" ? "zh-CN" : "en-US", { weekday: "short" }).format(new Date(year, month - 1, date));
}

function parseTime(value: string) {
  const [hour, minute] = value.split(":").map(Number);
  return hour * 60 + minute;
}

function formatTime(minutes: number) {
  const m = Math.min(Math.max(minutes, 0), DAY - 1);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

function minutesNow() {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function mergeRanges(ranges: MinuteRange[]): MinuteRange[] {
  const merged: MinuteRange[] = [];
  for (const range of ranges.sort((a, b) => a.start - b.start || a.end - b.end)) {
    const previous = merged[merged.length - 1];
    if (previous && range.start <= previous.end) previous.end = Math.max(previous.end, range.end);
    else merged.push({ ...range });
  }
  return merged;
}

function formatFoldedRange({ start, end }: MinuteRange, nextDay: string) {
  const fromDay = Math.floor(start / DAY);
  const toDay = Math.floor(end / DAY);
  const from = formatTime(start % DAY);
  const to = formatTime(end % DAY);
  if (fromDay === 0 && toDay === 0) return `${from}–${to}`;
  if (fromDay === 0) return `${from}–${nextDay} ${to}`;
  return `${nextDay} ${from}–${to}`;
}

/**
 * The parts of a day left on the timeline. A routine time with tasks folds
 * only before the earliest task in the morning, or after the latest task in
 * the evening, so the time on the task's side stays open.
 */
function occupiedRange(item: Timed): MinuteRange {
  if (!item.point) return { start: item.start, end: item.end };
  const half = POINT_MINUTES / 2;
  return { start: item.start - half, end: item.start + half };
}

function routineView(routine: Routine, timed: Timed[]): { spans: MinuteRange[]; folded: MinuteRange[] } {
  const wake = parseTime(routine.wake);
  const sleep = parseTime(routine.sleep);
  if (!routine.fold || wake === sleep) return { spans: [{ start: 0, end: DAY }], folded: [] };
  // A point card reserves the same 15 visual minutes around its clock time that
  // it occupies on the grid, so folding never hides the card or clips its edges.
  const ranges = timed.map(occupiedRange);

  const visible: MinuteRange[] =
    wake < sleep
      ? [{ start: wake, end: sleep }]
      : [
          { start: 0, end: sleep },
          { start: wake, end: DAY },
        ];
  const foldedClock: MinuteRange[] = [];
  const morningStart = wake < sleep ? 0 : sleep;
  const morningTasks = ranges.filter((item) => item.start < wake && item.end > morningStart);
  if (morningTasks.length) {
    const first = Math.floor(Math.min(...morningTasks.map((item) => Math.max(item.start, morningStart))));
    if (first > morningStart) foldedClock.push({ start: morningStart, end: first });
    visible.push({ start: first, end: wake });
  } else {
    foldedClock.push({ start: morningStart, end: wake });
  }

  if (wake < sleep) {
    const eveningTasks = ranges.filter((item) => item.start < DAY && item.end > sleep);
    if (eveningTasks.length) {
      const last = Math.ceil(Math.max(...eveningTasks.map((item) => Math.min(item.end, DAY))));
      visible.push({ start: sleep, end: last });
      if (last < DAY) foldedClock.push({ start: last, end: DAY });
    } else {
      foldedClock.push({ start: sleep, end: DAY });
    }
  }

  // Put folded ranges on the path that starts at sleep time, so a period across
  // midnight reads as one range in the note.
  const toPath = (range: MinuteRange) =>
    wake < sleep && range.end <= wake
      ? { start: DAY - sleep + range.start, end: DAY - sleep + range.end }
      : { start: range.start - sleep, end: range.end - sleep };
  const folded = mergeRanges(foldedClock.map(toPath)).map((range) => ({
    start: sleep + range.start,
    end: sleep + range.end,
  }));
  return { spans: mergeRanges(visible), folded };
}

/** The folded period as the user saved it, before task-aware opening changes its edges. */
function foldedRoutineRange(routine: Routine): MinuteRange | null {
  const wake = parseTime(routine.wake);
  const sleep = parseTime(routine.sleep);
  if (!routine.fold || wake === sleep) return null;
  return wake < sleep ? { start: sleep, end: DAY + wake } : { start: sleep, end: wake };
}

/** Places the visible spans in the timeline, top to bottom. */
function buildLayout(spans: MinuteRange[]): TimelineLayout {
  const placed: LayoutSpan[] = [];
  const px = hourHeight / 60;
  let y = 0;
  for (const span of spans) {
    const height = (span.end - span.start) * px;
    placed.push({ ...span, top: y, height });
    y += height;
  }
  return { spans: placed, height: y };
}

function piecesOf(item: Timed, layout: TimelineLayout): Piece[] {
  const pieces: Piece[] = [];
  for (const span of layout.spans) {
    const start = Math.max(item.start, span.start);
    const end = Math.min(item.end, span.end);
    if (end > start) pieces.push({ start, end, top: span.top + ((start - span.start) * hourHeight) / 60 });
  }
  return pieces;
}

/** Where a clock minute sits on the timeline, or null when it lies in folded hours. */
function yOfMinute(layout: TimelineLayout, minute: number) {
  for (const span of layout.spans) {
    if (minute >= span.start && minute < span.end) return span.top + ((minute - span.start) * hourHeight) / 60;
  }
  return null;
}

/** The visible span under a y coordinate in the grid, and the clock minute there. */
function minuteAt(layout: TimelineLayout, y: number) {
  for (const span of layout.spans) {
    if (y >= span.top && y <= span.top + span.height) {
      return { span, minute: span.start + ((y - span.top) * 60) / hourHeight };
    }
  }
  return null;
}

/**
 * The time form of a task on `day`. A same-day start and end make a duration block;
 * otherwise an existing start (or a lone due time) makes a point card. Never invent an end.
 */
function timedOf(task: Row, day: string): Timed | null {
  const due = task.due;
  // A span over several days stays in the all-day strip.
  if (due?.from && due.from.date !== due.date) return null;

  if (due?.date === day && due.from?.date === day && due.from.time && due.time) {
    const start = parseTime(due.from.time);
    const end = parseTime(due.time);
    if (start < end) return { task, start, end, point: false };
  }

  let start: number | null = null;
  if (due?.date === day && due.from?.date === day && due.from.time) start = parseTime(due.from.time);
  else if (dayOf(task.start) === day && task.start_time) start = parseTime(task.start_time);
  else if (due?.date === day && due.time) start = parseTime(due.time);
  return start === null ? null : { task, start, end: start, point: true };
}

/** Tasks without a time on `day`, or spanning several days: shown in the all-day strip. */
function coversDay(task: Row, day: string) {
  const due = task.due;
  if (!due) return false;
  if (timedOf(task, day)) return false;
  const from = due.from?.date ?? due.date;
  return from <= day && day <= due.date;
}

/** Splits the width evenly within each group of overlapping events; a lone event keeps the full width. */
function assignLanes(items: Timed[]): Placed[] {
  const ordered = [...items].sort(
    (a, b) =>
      a.start - b.start ||
      a.end - b.end ||
      a.task.title.localeCompare(b.task.title) ||
      a.task.id.localeCompare(b.task.id),
  );
  const placed: Placed[] = [];
  let from = 0;
  while (from < ordered.length) {
    const laneEnds: number[] = [];
    let groupEnd = ordered[from].end;
    let to = from;
    while (to < ordered.length && (to === from || ordered[to].start < groupEnd)) {
      const item = ordered[to];
      let lane = laneEnds.findIndex((end) => end <= item.start);
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(item.end);
      } else {
        laneEnds[lane] = item.end;
      }
      placed.push({ ...item, lane, cols: 0 });
      groupEnd = Math.max(groupEnd, item.end);
      to++;
    }
    const cols = Math.max(1, laneEnds.length);
    for (let k = from; k < to; k++) placed[k].cols = cols;
    from = to;
  }
  return placed;
}

let day = today();
/** Whether `day` follows today rather than a day chosen with the arrows. */
let followToday = true;
let drag: Drag | null = null;
let suppressClick = 0;
let painting = false;
let again = false;
let midnight = 0;
let menuOpen = false;
let layout: TimelineLayout | null = null;
let hourHeight = HOUR;
let timelineTimed: Timed[] | null = null;
let timelineSpans: MinuteRange[] | null = null;
const touches = new Map<number, { x: number; y: number }>();
let pinch: Pinch | null = null;
let press: CreatePress | null = null;
let sheet: SheetState | null = null;
/** The first day painted after opening sets the scroll position once; later redraws leave it alone. */
let scrollToNowOnOpen = true;

try {
  history.scrollRestoration = "manual";
} catch {
  // Some embedded frames do not allow changing history behavior.
}

async function draw() {
  if (pinch) return;
  if (drag) {
    again = true;
    return;
  }
  if (press) cancelCreate();
  if (painting) {
    again = true;
    return;
  }
  painting = true;
  try {
    const s = say();
    const { tasks } = await nt.data();
    const active = tasks.filter((task) => task.status !== "dropped");
    const timed = active
      .flatMap((task) => {
        const item = timedOf(task, day);
        return item ? [item] : [];
      })
      .sort((a, b) => a.start - b.start || a.end - b.end);
    const allDay = active
      .filter((task) => coversDay(task, day))
      .sort((a, b) => (a.due!.from?.date ?? a.due!.date).localeCompare(b.due!.from?.date ?? b.due!.date) || a.title.localeCompare(b.title));
    const dateText = await nt.format.date(day);

    const routine = await loadRoutine();
    const view = routineView(routine, timed);
    const nextLayout = buildLayout(view.spans);
    layout = nextLayout;
    timelineTimed = timed;
    timelineSpans = view.spans;

    const top = document.createElement("div");
    top.className = "topbar";

    const nav = document.createElement("div");
    nav.className = "nav";
    const prev = navButton("‹", s.prev, () => shiftDay(-1));
    const next = navButton("›", s.next, () => shiftDay(1));
    const center = navButton("", s.today, () => {
      if (day === today()) return;
      day = today();
      followToday = true;
      void draw();
    });
    center.className = "date-button";
    const dateEl = document.createElement("div");
    dateEl.className = "date";
    dateEl.textContent = dateText;
    const weekEl = document.createElement("div");
    weekEl.className = "weekday";
    weekEl.textContent = weekday(day);
    const dateWrap = document.createElement("div");
    dateWrap.className = "date-wrap";
    dateWrap.append(dateEl, weekEl);
    center.append(dateWrap);
    nav.append(prev, center, next);
    top.append(nav);

    const addButton = navButton(
      "+",
      s.addTask,
      () => {
        const start = Math.min(Math.ceil(minutesNow() / SNAP) * SNAP, DAY - 2 * SNAP);
        void openNew(start, Math.min(start + 60, DAY - 1));
      },
      "tonal",
    );
    addButton.className = "add-task";
    top.append(addButton);

    const menuWrap = document.createElement("div");
    menuWrap.className = "menu-wrap";
    const menuButton = hamburgerButton(s, menuOpen);
    menuButton.addEventListener("click", () => {
      menuOpen = !menuOpen;
      void draw();
    });
    menuWrap.append(menuButton);
    if (menuOpen) menuWrap.append(buildMenu(s, routine));
    top.append(menuWrap);

    const sections: Node[] = [top];

    if (allDay.length) {
      const card = document.createElement("nt-card");
      card.setAttribute("label", s.allDay);
      for (const task of allDay) {
        const row = document.createElement("nt-row");
        row.setAttribute("clickable", "");
        const title = document.createElement("span");
        title.className = "row-title";
        title.textContent = task.title;
        row.append(title);
        const from = task.due!.from?.date ?? task.due!.date;
        const to = task.due!.date;
        if (from !== to) {
          const sub = document.createElement("span");
          sub.setAttribute("slot", "sub");
          sub.textContent = `${await nt.format.date(from)} – ${await nt.format.date(to)}`;
          row.append(sub);
        }
        row.addEventListener("click", () => void openTask(task));
        card.append(row);
      }
      sections.push(card);
    }

    const card = document.createElement("nt-card");
    card.setAttribute("label", s.schedule);

    const timeline = document.createElement("div");
    timeline.className = "timeline";
    const grid = document.createElement("div");
    grid.className = "grid";
    renderTimelineGrid(grid, nextLayout, timed);
    attachCreateHandlers(grid, nextLayout);
    attachPinchHandlers(timeline, grid);

    timeline.append(grid);
    if (view.folded.length) {
      const configuredFold = foldedRoutineRange(routine);
      if (configuredFold) {
        const foldNote = document.createElement("div");
        foldNote.className = "fold-note";
        foldNote.textContent = s.folded(formatFoldedRange(configuredFold, s.nextDay));
        timeline.append(foldNote);
      }
    }
    card.append(timeline);
    sections.push(card);

    app.replaceChildren(...sections);
    const nowMinute = minutesNow();
    const isToday = day === today();
    if (scrollToNowOnOpen && isToday) {
      scrollToNowOnOpen = false;
      // During folded hours there is no now line; aim at the next visible time,
      // or the timeline's end for the night after the last visible span.
      const nowTop = yOfMinute(nextLayout, nowMinute);
      const nextSpan = nextLayout.spans.find((span) => span.start > nowMinute);
      const anchorTop = nowTop ?? (nextSpan ? nextSpan.top : nextLayout.height);
      const gridTop = grid.getBoundingClientRect().top + window.scrollY;
      // Prefer to keep the now line in the upper part of the viewport, but once
      // the day ends early there is no room below; stop at the real page end
      // instead of padding the page just to hold the line higher.
      const ideal = Math.max(0, gridTop + anchorTop - window.innerHeight * NOW_SCREEN_RATIO);
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      window.scrollTo(0, Math.min(ideal, maxScroll));
    }
    scheduleMidnight();
  } finally {
    painting = false;
    if (again) {
      again = false;
      void draw();
    }
  }
}

/** Paints the clock lines and event blocks for a layout, which is reused when zooming. */
function renderTimelineGrid(grid: HTMLElement, timelineLayout: TimelineLayout, timed: Timed[]) {
  grid.replaceChildren();
  grid.style.height = `${timelineLayout.height}px`;

  const candidates: { minute: number; top: number; line: HTMLDivElement }[] = [];
  timelineLayout.spans.forEach((span, index) => {
    // Add both clock edges only on the last span; at a folded junction the
    // spans touch, and drawing both edge labels there would overlap.
    const marks = new Set<number>([span.start]);
    if (index === timelineLayout.spans.length - 1) marks.add(span.end);
    for (let minute = Math.ceil(span.start / 60) * 60; minute < span.end; minute += 60) marks.add(minute);
    for (const minute of [...marks].sort((a, b) => a - b)) {
      if (minute >= DAY) continue;
      const top = span.top + ((minute - span.start) * hourHeight) / 60;
      const line = document.createElement("div");
      line.className = "hour";
      line.style.top = `${top}px`;
      grid.append(line);
      candidates.push({ minute, top, line });
    }
  });

  // Whole-hour labels are the regular grid. A span cut at a folded edge may
  // need its own label, but skip it when it would collide with a regular hour
  // (or another edge) at the current zoom level.
  const labelGap = Math.ceil((HOUR_LABEL_HEIGHT * 60) / hourHeight);
  const labels = new Set(candidates.filter((candidate) => candidate.minute % 60 === 0).map((candidate) => candidate.minute));
  for (const candidate of candidates.filter((candidate) => candidate.minute % 60 !== 0).sort((a, b) => a.top - b.top)) {
    if ([...labels].every((minute) => Math.abs(minute - candidate.minute) >= labelGap)) labels.add(candidate.minute);
  }
  for (const candidate of candidates.sort((a, b) => a.top - b.top)) {
    if (!labels.has(candidate.minute)) continue;
    const label = document.createElement("span");
    label.className = "hour-label";
    label.textContent = formatTime(candidate.minute);
    candidate.line.append(label);
  }

  // Duration blocks and the 15-minute visual box of a point card share the same
  // horizontal lanes. A point's visual box is centred on its clock time; its
  // saved time and duration are never changed.
  const layoutItems = timed.flatMap((item) => {
    if (!item.point) return piecesOf(item, timelineLayout).length > 0 ? [item] : [];
    if (yOfMinute(timelineLayout, item.start) === null) return [];
    return [{ ...item, start: item.start - POINT_MINUTES / 2, end: item.start + POINT_MINUTES / 2 }];
  });
  const placed = assignLanes(layoutItems);
  for (const item of placed) {
    if (item.point) {
      const anchor = item.start + POINT_MINUTES / 2;
      const at = yOfMinute(timelineLayout, anchor);
      if (at === null) continue;
      const height = (POINT_MINUTES * hourHeight) / 60;
      const span = timelineLayout.spans.find((candidate) => candidate.start <= anchor && anchor < candidate.end);
      if (span) grid.append(pointBlock(item, anchor, at - height / 2, height, span));
    } else {
      for (const piece of piecesOf(item, timelineLayout)) grid.append(eventBlock(item, piece, timelineLayout));
    }
  }

  const nowTop = day === today() ? yOfMinute(timelineLayout, minutesNow()) : null;
  if (nowTop !== null) {
    const now = document.createElement("div");
    now.className = "now";
    now.style.top = `${nowTop}px`;
    grid.append(now);
  }
}

function navButton(label: string, aria: string, onClick: () => void, variant = "text") {
  const button = document.createElement("nt-button");
  button.setAttribute("variant", variant);
  button.setAttribute("aria-label", aria);
  button.textContent = label;
  button.addEventListener("click", onClick);
  return button;
}

/** Blocks just over half an hour keep two lines on wide screens; phones put the time inline. */
function isTight(duration: number) {
  return duration > 30 && duration <= 45;
}

function eventBlock(item: Placed, piece: Piece, layout: TimelineLayout) {
  const { task, start, end, lane, cols } = item;
  const block = document.createElement("div");
  const duration = piece.end - piece.start;
  const short = duration <= 30;
  const tight = isTight(duration);
  const span = layout.spans.find((s) => s.start <= start && end <= s.end);
  block.className = `event${short ? " short" : ""}${tight ? " tight" : ""}${task.status === "done" ? " done" : ""}${span ? "" : " static"}`;
  block.style.top = `${piece.top}px`;
  block.style.height = `${Math.max(MIN_HEIGHT, ((piece.end - piece.start) * hourHeight) / 60)}px`;
  block.style.left = `calc(52px + (100% - 60px) * ${lane} / ${cols})`;
  block.style.width = `calc((100% - 60px) / ${cols} - 2px)`;
  block.title = task.title;

  const title = document.createElement("span");
  title.className = "event-title";
  title.textContent = task.title;
  const heading = document.createElement("span");
  heading.className = "event-heading";
  if (task.starred) {
    const star = document.createElement("span");
    star.className = "event-star";
    star.setAttribute("aria-hidden", "true");
    star.textContent = "★";
    heading.append(star);
  }
  heading.append(title);
  const time = document.createElement("span");
  time.className = "event-time";
  time.textContent = `${formatTime(start)}–${formatTime(end)}`;
  block.append(heading, time);
  if (span) {
    for (const edge of ["start", "end"] as const) {
      const handle = document.createElement("span");
      handle.className = `event-handle ${edge === "start" ? "top" : "bottom"}`;
      handle.dataset.edge = edge;
      handle.setAttribute("aria-hidden", "true");
      block.append(handle);
    }
  }

  block.addEventListener("click", (event) => {
    event.stopPropagation();
    if (performance.now() < suppressClick) return;
    void nt.ui.open(task.id);
  });

  block.addEventListener("pointerdown", (event) => {
    if (!span) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const target = event.target as Element | null;
    const edge = target?.closest<HTMLElement>(".event-handle")?.dataset.edge;
    const mode: DragMode = edge === "start" || edge === "end" ? edge : "move";
    const grid = block.parentElement;
    if (!grid) return;
    const d: Drag = {
      block,
      grid,
      task,
      timeEl: time,
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      mode,
      point: false,
      span,
      startMin: start,
      endMin: end,
      startY: event.clientY,
      delta: 0,
      nextStart: start,
      nextEnd: end,
      moved: false,
      activated: false,
      scrolling: false,
      timer: 0,
      startLabel: null,
      endLabel: null,
      initialTop: block.style.top,
      initialHeight: block.style.height,
      initialShort: short,
    };
    drag = d;
    if (mode !== "move") block.classList.add("arming");
    d.timer = window.setTimeout(() => {
      activateDrag(d);
    }, LONG_PRESS);
    try {
      block.setPointerCapture(event.pointerId);
    } catch {
      // A capture that fails still leaves the drag working while the pointer stays over the block.
    }
  });

  block.addEventListener("pointermove", (event) => {
    const d = drag;
    if (!d || d.block !== block || d.pointerId !== event.pointerId) return;
    const dy = event.clientY - d.startY;
    if (!d.activated) {
      if (d.pointerType === "touch") {
        if (Math.abs(dy) <= PRESS_SLOP) return;
        // Before the long press, leave vertical movement to the browser's native scroll.
        if (!d.scrolling) {
          d.scrolling = true;
          clearTimeout(d.timer);
          d.timer = 0;
          block.classList.remove("arming");
          suppressClick = performance.now() + 500;
        }
        return;
      }
      // A mouse can start dragging at once; only touch has to wait out the long press.
      if (Math.abs(dy) < DRAG_SLOP) return;
      activateDrag(d);
    }
    if (!d.moved && Math.abs(dy) < DRAG_SLOP) return;
    d.moved = true;
    // A new or adjusted edge snaps in quarter-hour steps like moving a block; the other edge stays put.
    const delta = Math.round(((dy / hourHeight) * 60) / SNAP) * SNAP;
    if (d.mode === "move") {
      block.classList.add("dragging");
      const moved = clamp(
        delta,
        d.span.start - d.startMin,
        Math.min(d.span.end, DAY) - (d.point ? 1 : 0) - d.endMin,
      );
      d.delta = moved;
      block.style.transform = `translateY(${(moved * hourHeight) / 60}px)`;
      time.textContent = d.point
        ? formatTime(d.startMin + moved)
        : `${formatTime(d.startMin + moved)}–${formatTime(d.endMin + moved)}`;
      updateMove(d);
      return;
    }
    const minimum = Math.min(SNAP, d.endMin - d.startMin);
    if (d.mode === "start") d.nextStart = clamp(d.startMin + delta, d.span.start, d.endMin - minimum);
    else d.nextEnd = clamp(d.endMin + delta, d.startMin + minimum, d.span.end >= DAY ? DAY - 1 : d.span.end);
    updateResize(d);
  });

  const finish = async (event: PointerEvent) => {
    const d = drag;
    if (!d || d.block !== block || d.pointerId !== event.pointerId) return;
    drag = null;
    clearTimeout(d.timer);
    d.timer = 0;
    block.classList.remove("arming");
    if (d.scrolling) suppressClick = performance.now() + 500;
    try {
      block.releasePointerCapture(event.pointerId);
    } catch {
      // Capture may already be gone when the pointer is cancelled.
    }
    if (d.mode === "move") {
      block.classList.remove("dragging");
      block.style.transform = "";
      endMove(d);
      if (!d.activated) return;
      suppressClick = performance.now() + 500;
      if (!d.moved) return;
      if (d.delta !== 0) {
        if (d.point) await movePointTask(d.task, d.startMin + d.delta);
        else await moveTask(d.task, d.startMin + d.delta, d.endMin + d.delta);
      } else time.textContent = d.point ? formatTime(d.startMin) : `${formatTime(d.startMin)}–${formatTime(d.endMin)}`;
    } else {
      if (!d.activated) return;
      const changed = d.nextStart !== d.startMin || d.nextEnd !== d.endMin;
      endResize(d, !changed);
      suppressClick = performance.now() + 500;
      if (d.moved && changed) await moveTask(d.task, d.nextStart, d.nextEnd);
    }
    if (again) {
      again = false;
      void draw();
    }
  };
  block.addEventListener("pointerup", (event) => void finish(event));
  block.addEventListener("pointercancel", (event) => {
    const d = drag;
    if (!d || d.block !== block || d.pointerId !== event.pointerId) return;
    abortDrag(d);
    if (again) {
      again = false;
      void draw();
    }
  });

  return block;
}

/** Starts the hold-to-drag state: a mouse can enter it by moving, touch after the long press. */
function activateDrag(d: Drag) {
  if (drag !== d || d.activated) return;
  clearTimeout(d.timer);
  d.timer = 0;
  d.activated = true;
  if (d.mode === "move") {
    d.block.classList.add("dragging");
    showMove(d);
  } else {
    d.block.classList.remove("arming");
    showResize(d);
  }
}

/** A single-time task: a compact, draggable card as tall as 15 visual minutes, centred on its time. */
function pointBlock(item: Placed, anchor: number, top: number, height: number, span: LayoutSpan) {
  const { task, lane, cols } = item;
  const slot = document.createElement("div");
  slot.className = "point-slot";
  slot.style.top = `${top}px`;
  slot.style.height = `${height}px`;
  slot.style.left = `calc(52px + (100% - 60px) * ${lane} / ${cols})`;
  slot.style.width = `calc((100% - 60px) / ${cols} - 2px)`;
  slot.title = `${formatTime(anchor)} ${task.title}`;
  slot.setAttribute("role", "button");
  slot.setAttribute("tabindex", "0");
  slot.setAttribute("aria-label", `${formatTime(anchor)} ${task.title}`);

  const block = document.createElement("div");
  block.className = `event point${task.status === "done" ? " done" : ""}`;
  block.style.height = `${height}px`;

  const title = document.createElement("span");
  title.className = "event-title";
  title.textContent = task.title;
  const heading = document.createElement("span");
  heading.className = "event-heading";
  if (task.starred) {
    const star = document.createElement("span");
    star.className = "event-star";
    star.setAttribute("aria-hidden", "true");
    star.textContent = "★";
    heading.append(star);
  }
  heading.append(title);
  const time = document.createElement("span");
  time.className = "event-time";
  time.textContent = formatTime(anchor);
  block.append(heading, time);
  slot.append(block);

  const open = () => void nt.ui.open(task.id);
  slot.addEventListener("click", (event) => {
    event.stopPropagation();
    if (performance.now() < suppressClick) return;
    open();
  });
  slot.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    open();
  });
  slot.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const grid = slot.parentElement;
    if (!grid) return;
    const d: Drag = {
      block: slot,
      grid,
      task,
      timeEl: time,
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      mode: "move",
      point: true,
      span,
      startMin: anchor,
      endMin: anchor,
      startY: event.clientY,
      delta: 0,
      nextStart: anchor,
      nextEnd: anchor,
      moved: false,
      activated: false,
      scrolling: false,
      timer: 0,
      startLabel: null,
      endLabel: null,
      initialTop: slot.style.top,
      initialHeight: slot.style.height,
      initialShort: false,
    };
    drag = d;
    d.timer = window.setTimeout(() => {
      activateDrag(d);
    }, LONG_PRESS);
    try {
      slot.setPointerCapture(event.pointerId);
    } catch {
      // A capture that fails still leaves the drag working while the pointer stays over the card.
    }
  });

  slot.addEventListener("pointermove", (event) => {
    const d = drag;
    if (!d || d.block !== slot || d.pointerId !== event.pointerId) return;
    const dy = event.clientY - d.startY;
    if (!d.activated) {
      if (d.pointerType === "touch") {
        if (Math.abs(dy) <= PRESS_SLOP) return;
        if (!d.scrolling) {
          d.scrolling = true;
          clearTimeout(d.timer);
          d.timer = 0;
          suppressClick = performance.now() + 500;
        }
        return;
      }
      if (Math.abs(dy) < DRAG_SLOP) return;
      activateDrag(d);
    }
    if (!d.moved && Math.abs(dy) < DRAG_SLOP) return;
    d.moved = true;
    const delta = Math.round(((dy / hourHeight) * 60) / SNAP) * SNAP;
    const moved = clamp(delta, d.span.start - d.startMin, Math.min(d.span.end, DAY) - 1 - d.startMin);
    d.delta = moved;
    slot.classList.add("dragging");
    slot.style.transform = `translateY(${(moved * hourHeight) / 60}px)`;
    time.textContent = formatTime(d.startMin + moved);
    updateMove(d);
  });

  const finish = async (event: PointerEvent) => {
    const d = drag;
    if (!d || d.block !== slot || d.pointerId !== event.pointerId) return;
    drag = null;
    clearTimeout(d.timer);
    d.timer = 0;
    if (d.scrolling) suppressClick = performance.now() + 500;
    try {
      slot.releasePointerCapture(event.pointerId);
    } catch {
      // Capture may already be gone when the pointer is cancelled.
    }
    slot.classList.remove("dragging");
    slot.style.transform = "";
    endMove(d);
    if (!d.activated) return;
    suppressClick = performance.now() + 500;
    if (!d.moved) return;
    if (d.delta !== 0) await movePointTask(d.task, d.startMin + d.delta);
    else time.textContent = formatTime(d.startMin);
  };
  slot.addEventListener("pointerup", (event) => void finish(event));
  slot.addEventListener("pointercancel", (event) => {
    const d = drag;
    if (!d || d.block !== slot || d.pointerId !== event.pointerId) return;
    abortDrag(d);
  });
  return slot;
}

/** Drops a drag without saving, restoring what the block looked like before it started. */
function abortDrag(d: Drag) {
  if (drag === d) drag = null;
  clearTimeout(d.timer);
  d.timer = 0;
  d.block.classList.remove("arming");
  d.block.classList.remove("dragging");
  d.block.style.transform = "";
  endMove(d);
  try {
    d.block.releasePointerCapture(d.pointerId);
  } catch {
    // The pointer may already be gone.
  }
  if (d.mode === "move" || !d.activated) {
    d.timeEl.textContent = d.point ? formatTime(d.startMin) : `${formatTime(d.startMin)}–${formatTime(d.endMin)}`;
  } else {
    endResize(d, true);
  }
}

/** Shows the exact start over the gutter while an event is held and moved. */
function showMove(d: Drag) {
  const startLabel = document.createElement("span");
  startLabel.className = "axis-time start";
  d.grid.append(startLabel);
  d.startLabel = startLabel;
  updateMove(d);
}

function updateMove(d: Drag) {
  const startLabel = d.startLabel;
  if (!startLabel) return;
  const top = d.span.top + ((d.startMin + d.delta - d.span.start) * hourHeight) / 60;
  startLabel.style.top = `${clamp(top, 9, d.grid.offsetHeight - 9)}px`;
  startLabel.textContent = formatTime(d.startMin + d.delta);
}

function endMove(d: Drag) {
  d.startLabel?.remove();
  d.startLabel = null;
}

/** Shows the exact start and end over the gutter while an edge is held. */
function showResize(d: Drag) {
  const startLabel = document.createElement("span");
  startLabel.className = "axis-time start";
  const endLabel = document.createElement("span");
  endLabel.className = "axis-time end";
  d.grid.append(startLabel, endLabel);
  d.startLabel = startLabel;
  d.endLabel = endLabel;
  d.block.classList.add("resizing");
  updateResize(d);
}

function updateResize(d: Drag) {
  const px = hourHeight / 60;
  const top = d.span.top + (d.nextStart - d.span.start) * px;
  const bottom = d.span.top + (d.nextEnd - d.span.start) * px;
  d.block.style.top = `${top}px`;
  d.block.style.height = `${Math.max(MIN_HEIGHT, bottom - top)}px`;
  const duration = d.nextEnd - d.nextStart;
  d.block.classList.toggle("short", duration <= 30);
  d.block.classList.toggle("tight", isTight(duration));
  d.timeEl.textContent = `${formatTime(d.nextStart)}–${formatTime(d.nextEnd)}`;
  const startLabel = d.startLabel;
  const endLabel = d.endLabel;
  if (!startLabel || !endLabel) return;
  const gridHeight = d.grid.offsetHeight;
  startLabel.style.top = `${clamp(top, 9, gridHeight - 9)}px`;
  endLabel.style.top = `${clamp(bottom, 9, gridHeight - 9)}px`;
  startLabel.textContent = formatTime(d.nextStart);
  endLabel.textContent = formatTime(d.nextEnd);
}

function endResize(d: Drag, restore: boolean) {
  d.startLabel?.remove();
  d.endLabel?.remove();
  d.startLabel = null;
  d.endLabel = null;
  d.block.classList.remove("resizing");
  d.block.classList.remove("arming");
  if (!restore) return;
  d.block.style.top = d.initialTop;
  d.block.style.height = d.initialHeight;
  d.block.classList.toggle("short", d.initialShort);
  d.block.classList.toggle("tight", isTight(d.endMin - d.startMin));
  d.timeEl.textContent = `${formatTime(d.startMin)}–${formatTime(d.endMin)}`;
}

async function moveTask(task: Row, start: number, end: number) {
  const due = task.due;
  if (!due) return;
  const next: Due = {
    ...due,
    date: day,
    time: formatTime(end),
    from: { ...due.from, date: day, time: formatTime(start) },
  };
  try {
    await nt.apply([{ op: "task.update", id: task.id, due: next }]);
  } catch (e) {
    await nt.ui.toast((e as Error).message);
  }
  void draw();
}

/** Moves a single-time task without adding a second time or changing which field it uses. */
async function movePointTask(task: Row, start: number) {
  const due = task.due;
  const time = formatTime(start);
  let op: Parameters<typeof nt.apply>[0][number] | null = null;
  if (due?.date === day && due.from?.date === day && due.from.time) {
    op = { op: "task.update", id: task.id, due: { ...due, from: { ...due.from, time } } };
  } else if (dayOf(task.start) === day && task.start_time) {
    op = { op: "task.update", id: task.id, start_time: time };
  } else if (due?.date === day && due.time) {
    op = { op: "task.update", id: task.id, due: { ...due, time } };
  }
  if (!op) return;
  try {
    await nt.apply([op]);
  } catch (e) {
    await nt.ui.toast((e as Error).message);
  }
  void draw();
}

function shiftDay(count: number) {
  day = addDays(day, count);
  followToday = day === today();
  void draw();
}

/** Holding an empty time for 0.25 seconds selects a draft, dragging changes its end, and releasing asks for a title. */
function attachCreateHandlers(grid: HTMLElement, timelineLayout: TimelineLayout) {
  grid.addEventListener("pointerdown", (event) => {
    if (sheet) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const target = event.target as Element | null;
    if (target?.closest(".event, .point-slot")) return;
    if (press) cancelCreate();
    const rect = grid.getBoundingClientRect();
    const hit = minuteAt(timelineLayout, event.clientY - rect.top);
    if (!hit) return;
    const limit = hit.span.end >= DAY ? DAY - 1 : hit.span.end;
    const minimum = Math.min(SNAP, limit - hit.span.start);
    const latestStart = Math.max(hit.span.start, limit - minimum);
    const snapped = Math.round(hit.minute / SNAP) * SNAP;
    const startMin = clamp(snapped, hit.span.start, latestStart);
    const p: CreatePress = {
      grid,
      pointerId: event.pointerId,
      startY: event.clientY,
      startMin,
      endMin: Math.min(limit, startMin + SNAP),
      limit,
      span: hit.span,
      timer: 0,
      activated: false,
      adjusted: false,
      nodes: null,
    };
    press = p;
    p.timer = window.setTimeout(() => {
      if (press === p) activateCreate(p);
    }, LONG_PRESS);
    try {
      grid.setPointerCapture(event.pointerId);
    } catch {
      // Capture can fail on an old pointer; the pointer still works while it stays over the grid.
    }
  });

  grid.addEventListener("pointermove", (event) => {
    const p = press;
    if (!p || p.pointerId !== event.pointerId) return;
    if (!p.activated) {
      if (Math.abs(event.clientY - p.startY) > PRESS_SLOP) cancelCreate(p);
      return;
    }
    if (!p.adjusted) {
      if (Math.abs(event.clientY - p.startY) < DRAG_SLOP) return;
      p.adjusted = true;
    }
    const rect = grid.getBoundingClientRect();
    const raw = p.span.start + ((event.clientY - rect.top - p.span.top) * 60) / hourHeight;
    const snapped = Math.round(raw / SNAP) * SNAP;
    const minimum = Math.min(SNAP, p.limit - p.startMin);
    p.endMin = clamp(snapped, p.startMin + minimum, p.limit);
    updateCreateVisual(p);
  });

  const finish = (event: PointerEvent) => {
    const p = press;
    if (!p || p.pointerId !== event.pointerId) return;
    const completed = p.activated && event.type === "pointerup";
    const start = p.startMin;
    const end = p.endMin;
    cancelCreate(p);
    if (!completed) return;
    suppressClick = performance.now() + 400;
    void openNew(start, end);
  };
  grid.addEventListener("pointerup", finish);
  grid.addEventListener("pointercancel", finish);
  grid.addEventListener(
    "touchmove",
    (event) => {
      if (press?.activated || drag?.activated) event.preventDefault();
    },
    { passive: false },
  );
  grid.addEventListener("contextmenu", (event) => event.preventDefault());
}

/**
 * A two-finger pinch on the timeline changes only how tall an hour is drawn.
 * The second touch takes over from any one-finger press or drag before it can
 * save a change, and keeps the minute under the fingers in place while zooming.
 */
function attachPinchHandlers(timeline: HTMLElement, grid: HTMLElement) {
  touches.clear();

  timeline.addEventListener(
    "pointerdown",
    (event) => {
      if (event.pointerType !== "touch") return;
      if (pinch) {
        event.stopPropagation();
        return;
      }
      touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touches.size !== 2) return;
      const ids = [...touches.keys()].slice(0, 2) as [number, number];
      const a = touches.get(ids[0]);
      const b = touches.get(ids[1]);
      const spans = timelineSpans;
      const timed = timelineTimed;
      const timelineLayout = layout;
      if (!a || !b || !spans || !timed || !timelineLayout) {
        touches.clear();
        return;
      }
      const startDistance = Math.hypot(a.x - b.x, a.y - b.y);
      if (startDistance < 1) {
        touches.clear();
        return;
      }
      const focalY = (a.y + b.y) / 2;
      const rect = grid.getBoundingClientRect();
      const hit = minuteAt(timelineLayout, clamp(focalY - rect.top, 0, timelineLayout.height));
      if (!hit) {
        touches.clear();
        return;
      }

      // The second touch takes over before a one-finger press can finish.
      if (drag) abortDrag(drag);
      if (press) cancelCreate(press);
      suppressClick = performance.now() + 500;
      pinch = {
        grid,
        ids,
        startDistance,
        startHour: hourHeight,
        anchorMinute: hit.minute,
        anchorY: focalY,
      };
      for (const id of ids) {
        try {
          grid.setPointerCapture(id);
        } catch {
          // Capture can fail on an old pointer; the gesture still works while both fingers are over the grid.
        }
      }
      event.stopPropagation();
    },
    true,
  );

  timeline.addEventListener(
    "pointermove",
    (event) => {
      const point = touches.get(event.pointerId);
      if (!point) return;
      point.x = event.clientX;
      point.y = event.clientY;
      const p = pinch;
      if (!p || (event.pointerId !== p.ids[0] && event.pointerId !== p.ids[1])) return;
      const a = touches.get(p.ids[0]);
      const b = touches.get(p.ids[1]);
      if (!a || !b) return;
      const nextHour = clamp(p.startHour * (Math.hypot(a.x - b.x, a.y - b.y) / p.startDistance), HOUR, MAX_HOUR);
      zoomTimeline(p, nextHour);
    },
    true,
  );

  const end = (event: PointerEvent) => {
    if (!touches.delete(event.pointerId)) return;
    if (pinch && (event.pointerId === pinch.ids[0] || event.pointerId === pinch.ids[1])) finishPinch();
  };
  timeline.addEventListener("pointerup", end, true);
  timeline.addEventListener("pointercancel", end, true);
  timeline.addEventListener(
    "touchmove",
    (event) => {
      if (pinch) event.preventDefault();
    },
    { passive: false },
  );
}

function zoomTimeline(p: Pinch, nextHour: number) {
  const spans = timelineSpans;
  const timed = timelineTimed;
  if (!spans || !timed || Math.abs(nextHour - hourHeight) < 0.25) return;
  hourHeight = nextHour;
  const nextLayout = buildLayout(spans);
  layout = nextLayout;
  renderTimelineGrid(p.grid, nextLayout, timed);

  const anchor = nextLayout.spans.find((span) => p.anchorMinute >= span.start && p.anchorMinute <= span.end);
  if (!anchor) return;
  const anchorTop = anchor.top + ((p.anchorMinute - anchor.start) * hourHeight) / 60;
  const gridTop = p.grid.getBoundingClientRect().top + window.scrollY;
  window.scrollTo(0, Math.max(0, gridTop + anchorTop - p.anchorY));
}

function finishPinch() {
  pinch = null;
  touches.clear();
  suppressClick = performance.now() + 500;
  void draw();
}

function activateCreate(p: CreatePress) {
  if (press !== p) return;
  p.activated = true;
  const selection = document.createElement("div");
  selection.className = "create-selection";
  const hint = document.createElement("div");
  hint.className = "create-hint";
  hint.setAttribute("role", "status");
  const startLabel = document.createElement("span");
  startLabel.className = "axis-time start";
  const endLabel = document.createElement("span");
  endLabel.className = "axis-time end";
  p.grid.append(selection, hint, startLabel, endLabel);
  p.nodes = { selection, hint, startLabel, endLabel };
  updateCreateVisual(p);
}

function updateCreateVisual(p: CreatePress) {
  const nodes = p.nodes;
  if (!nodes) return;
  const px = hourHeight / 60;
  const top = p.span.top + (p.startMin - p.span.start) * px;
  const bottom = p.span.top + (p.endMin - p.span.start) * px;
  const gridHeight = p.grid.offsetHeight;
  nodes.selection.style.top = `${top}px`;
  nodes.selection.style.height = `${Math.max(1, bottom - top)}px`;
  nodes.startLabel.style.top = `${clamp(top, 9, gridHeight - 9)}px`;
  nodes.endLabel.style.top = `${clamp(bottom, 9, gridHeight - 9)}px`;
  nodes.startLabel.textContent = formatTime(p.startMin);
  nodes.endLabel.textContent = formatTime(p.endMin);
  nodes.hint.textContent = say().releaseAdd(`${formatTime(p.startMin)}–${formatTime(p.endMin)}`);
  let hintTop = top - 34;
  if (hintTop < 4) hintTop = Math.min(Math.max(4, gridHeight - 28), top + 4);
  nodes.hint.style.top = `${hintTop}px`;
}

function cancelCreate(target: CreatePress | null = press) {
  if (!target || press !== target) return;
  press = null;
  clearTimeout(target.timer);
  target.nodes?.selection.remove();
  target.nodes?.hint.remove();
  target.nodes?.startLabel.remove();
  target.nodes?.endLabel.remove();
  target.nodes = null;
  try {
    target.grid.releasePointerCapture(target.pointerId);
  } catch {
    // The capture may already be gone when the pointer was cancelled.
  }
}

function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 100 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function renderPending(state: SheetState) {
  const s = say();
  const count = state.pendingFiles.length;
  state.attachListCard.hidden = count === 0;
  state.attachCount.hidden = count === 0;
  state.attachCount.textContent = String(count);
  state.attachButton.setAttribute("aria-label", count ? `${s.addAttachments} (${count})` : s.addAttachments);
  state.attachButton.title = s.addAttachments;
  state.attachList.replaceChildren();
  for (const file of state.pendingFiles) {
    const row = document.createElement("div");
    row.className = "sheet-file";
    const icon = document.createElement("span");
    icon.className = "sheet-file-icon";
    icon.innerHTML = attachIcons.paperclip;
    const name = document.createElement("span");
    name.className = "sheet-file-name";
    name.textContent = file.name;
    name.title = file.name;
    const size = document.createElement("span");
    size.className = "sheet-file-size";
    size.textContent = fileSize(file.size);
    const remove = document.createElement("nt-button");
    remove.className = "attach-remove";
    remove.setAttribute("variant", "text");
    remove.setAttribute("aria-label", s.removeAttachment(file.name));
    remove.textContent = "×";
    remove.addEventListener("click", () => {
      if (state.busy) return;
      const index = state.pendingFiles.indexOf(file);
      if (index < 0) return;
      state.pendingFiles.splice(index, 1);
      renderPending(state);
      state.attachButton.focus({ preventScroll: true });
    });
    row.append(icon, name, size, remove);
    state.attachList.append(row);
  }
}

function addPendingFiles(state: SheetState, files: File[]) {
  if (!files.length || state.busy) return;
  state.pendingFiles.push(...files);
  renderPending(state);
}

async function pickAttachment(state: SheetState, kind: AttachmentKind) {
  if (state.busy || sheet !== state) return;
  if (kind === "camera") {
    state.cameraInput.value = "";
    const picker = state.cameraInput as HTMLInputElement & { showPicker?: () => void };
    try {
      if (typeof picker.showPicker === "function") picker.showPicker();
      else state.cameraInput.click();
    } catch {
      state.cameraInput.click();
    }
    return;
  }
  try {
    const files = await nt.files.open(kind === "photos" ? { accept: "image/*", multiple: true } : { multiple: true });
    if (sheet === state) addPendingFiles(state, files);
  } catch (e) {
    await nt.ui.toast((e as Error).message);
  }
}

function labelSheet(state: SheetState) {
  const s = say();
  state.heading.textContent = s.newTitle;
  state.titleLabel.textContent = s.title;
  state.titleInput.placeholder = s.placeholder;
  state.startLabel.textContent = s.startTime;
  state.endLabel.textContent = s.endTime;
  state.startField.setAttribute("aria-label", s.startTime);
  state.endField.setAttribute("aria-label", s.endTime);
  state.clockButton.setAttribute("aria-label", s.timeOptions);
  state.clockButton.title = s.timeOptions;
  labelReminder(state);
  state.cancelButton.textContent = s.cancel;
  state.saveButton.textContent = s.add;
  state.attachMenu.setAttribute("aria-label", s.addAttachments);
  state.attachLabels.camera.textContent = s.attachCamera;
  state.attachLabels.photos.textContent = s.attachPhotos;
  state.attachLabels.files.textContent = s.attachFiles;
  state.attachListTitle.textContent = s.attachments;
  renderPending(state);
}

function reminderLabel(s: typeof zh, choice: ReminderChoice) {
  if (choice === "default") return s.reminderDefault;
  if (choice === "none") return s.reminderNone;
  return choice === 0 ? s.reminderAt : s.reminderBefore(choice);
}

function reminderOptions(s: typeof zh) {
  return [
    { value: "default", label: s.reminderDefault },
    { value: "none", label: s.reminderNone },
    ...REMINDER_MINUTES.map((minutes) => ({
      value: String(minutes),
      label: reminderLabel(s, minutes),
    })),
  ];
}

function parseReminderChoice(value: string): ReminderChoice {
  if (value === "default" || value === "none") return value;
  const minutes = Number(value);
  return (REMINDER_MINUTES as readonly number[]).includes(minutes) ? minutes : "default";
}

function labelReminder(state: SheetState) {
  const s = say();
  const selected = reminderLabel(s, state.reminderChoice);
  const label = state.reminderChoice === "default" ? s.reminders : `${s.reminders} · ${selected}`;
  state.reminderButton.setAttribute("aria-label", label);
  state.reminderButton.title = label;
  state.reminderButton.toggleAttribute("data-chosen", typeof state.reminderChoice === "number");
}

function setSheetOpen(open: boolean) {
  document.documentElement.toggleAttribute("data-sheet-open", open);
}

async function openNew(startMin: number, endMin: number) {
  if (sheet) return;
  menuOpen = false;
  const dateText = await nt.format.date(day);
  if (sheet) return;
  const root = document.createElement("div");
  root.className = "sheet-layer";
  const scrim = document.createElement("div");
  scrim.className = "sheet-scrim";
  const panel = document.createElement("section");
  panel.className = "sheet";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-labelledby", "sheet-heading");
  const handle = document.createElement("div");
  handle.className = "sheet-handle";
  handle.setAttribute("aria-hidden", "true");
  const heading = document.createElement("h2");
  heading.id = "sheet-heading";
  heading.className = "sheet-heading";
  const dayLabel = document.createElement("div");
  dayLabel.className = "sheet-day";
  dayLabel.textContent = dateText;

  const field = document.createElement("label");
  field.className = "sheet-field";
  const titleLabel = document.createElement("span");
  const titleInput = document.createElement("input");
  titleInput.id = "sheet-title";
  titleInput.type = "text";
  titleInput.maxLength = 200;
  titleInput.autocomplete = "off";
  titleInput.enterKeyHint = "done";
  field.append(titleLabel, titleInput);

  const times = document.createElement("nt-card");
  times.id = "sheet-times";
  times.className = "sheet-times";
  times.hidden = true;
  const startLabel = document.createElement("span");
  const startField = document.createElement("nt-time") as TimeField;
  startField.setAttribute("slot", "end");
  startField.value = formatTime(startMin);
  const endLabel = document.createElement("span");
  const endField = document.createElement("nt-time") as TimeField;
  endField.setAttribute("slot", "end");
  endField.setAttribute("optional", "");
  endField.value = formatTime(endMin);
  const startRow = document.createElement("nt-row");
  startRow.append(startLabel, startField);
  const endRow = document.createElement("nt-row");
  endRow.append(endLabel, endField);
  times.append(startRow, endRow);

  const clockButton = document.createElement("nt-button");
  clockButton.className = "time-button";
  clockButton.setAttribute("variant", "text");
  clockButton.setAttribute("aria-controls", "sheet-times");
  clockButton.setAttribute("aria-expanded", "false");
  clockButton.innerHTML = attachIcons.clock;
  const reminderButton = document.createElement("nt-button");
  reminderButton.className = "time-button reminder-button";
  reminderButton.setAttribute("variant", "text");
  reminderButton.setAttribute("aria-haspopup", "menu");
  reminderButton.innerHTML = attachIcons.bell;
  const attachButton = document.createElement("nt-button");
  attachButton.className = "attach-button";
  attachButton.setAttribute("variant", "text");
  attachButton.setAttribute("aria-haspopup", "menu");
  attachButton.setAttribute("aria-controls", "sheet-attach-menu");
  attachButton.setAttribute("aria-expanded", "false");
  attachButton.innerHTML = attachIcons.paperclip;
  const attachCount = document.createElement("span");
  attachCount.className = "attach-count";
  attachCount.hidden = true;
  attachButton.append(attachCount);
  const cancelButton = document.createElement("nt-button");
  cancelButton.setAttribute("variant", "text");
  const saveButton = document.createElement("nt-button");

  const attachListCard = document.createElement("nt-card");
  attachListCard.className = "sheet-files";
  attachListCard.hidden = true;
  const attachListTitle = document.createElement("div");
  attachListTitle.className = "sheet-files-title";
  const attachList = document.createElement("div");
  attachList.className = "sheet-files-list";
  attachListCard.append(attachListTitle, attachList);

  const attachMenu = document.createElement("nt-card");
  attachMenu.id = "sheet-attach-menu";
  attachMenu.className = "attach-menu";
  attachMenu.hidden = true;
  attachMenu.setAttribute("role", "menu");
  const attachLabels = {} as Record<AttachmentKind, HTMLElement>;
  for (const kind of ["camera", "photos", "files"] as const) {
    const option = document.createElement("nt-row");
    option.className = "attach-option";
    option.setAttribute("clickable", "");
    option.setAttribute("role", "menuitem");
    option.setAttribute("tabindex", "0");
    option.dataset.kind = kind;
    const content = document.createElement("span");
    content.className = "attach-option-content";
    const icon = document.createElement("span");
    icon.className = "attach-option-icon";
    icon.innerHTML = attachIcons[kind];
    const label = document.createElement("span");
    attachLabels[kind] = label;
    content.append(icon, label);
    option.append(content);
    const choose = () => {
      attachMenu.hidden = true;
      attachButton.setAttribute("aria-expanded", "false");
      void pickAttachment(state, kind);
    };
    option.addEventListener("click", choose);
    attachMenu.append(option);
  }

  const cameraInput = document.createElement("input");
  cameraInput.type = "file";
  cameraInput.accept = "image/*";
  cameraInput.setAttribute("capture", "environment");
  cameraInput.hidden = true;
  cameraInput.tabIndex = -1;

  const actions = document.createElement("div");
  actions.className = "sheet-actions";
  actions.append(clockButton, reminderButton, attachButton, cancelButton, saveButton);
  panel.append(handle, heading, dayLabel, field, times, attachListCard, attachMenu, actions, cameraInput);
  root.append(scrim, panel);
  document.body.append(root);

  const state: SheetState = {
    root,
    heading,
    dayLabel,
    titleLabel,
    titleInput,
    startLabel,
    endLabel,
    startField,
    endField,
    times,
    clockButton,
    reminderButton,
    reminderChoice: "default",
    cancelButton,
    saveButton,
    attachButton,
    attachCount,
    attachMenu,
    attachLabels,
    attachListCard,
    attachListTitle,
    attachList,
    pendingFiles: [],
    cameraInput,
    busy: false,
  };
  sheet = state;
  setSheetOpen(true);
  labelSheet(state);
  requestAnimationFrame(() => {
    root.classList.add("open");
    titleInput.focus({ preventScroll: true });
  });
  scrim.addEventListener("click", dismissSheet);
  cancelButton.addEventListener("click", dismissSheet);
  saveButton.addEventListener("click", () => void saveSheet());
  clockButton.addEventListener("click", () => {
    if (state.busy) return;
    const opening = times.hidden;
    times.hidden = !opening;
    clockButton.setAttribute("aria-expanded", String(opening));
  });
  reminderButton.addEventListener("click", () => {
    if (state.busy) return;
    void (async () => {
      try {
        const picked = await nt.ui.choose(reminderOptions(say()), {
          at: reminderButton,
          value: String(state.reminderChoice),
        });
        if (picked === null || sheet !== state) return;
        state.reminderChoice = parseReminderChoice(picked);
        labelReminder(state);
      } catch (e) {
        await nt.ui.toast((e as Error).message);
      }
    })();
  });
  attachButton.addEventListener("click", () => {
    if (state.busy) return;
    const opening = attachMenu.hidden;
    attachMenu.hidden = !opening;
    attachButton.setAttribute("aria-expanded", String(opening));
  });
  panel.addEventListener("pointerdown", (event) => {
    if (attachMenu.hidden) return;
    const target = event.target as Node;
    if (attachMenu.contains(target) || attachButton.contains(target)) return;
    attachMenu.hidden = true;
    attachButton.setAttribute("aria-expanded", "false");
  });
  cameraInput.addEventListener("change", () => {
    const files = Array.from(cameraInput.files ?? []);
    cameraInput.value = "";
    if (sheet === state) addPendingFiles(state, files);
  });
  titleInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.isComposing) void saveSheet();
  });
  root.addEventListener(
    "wheel",
    (event) => {
      if ((event.target as Element | null)?.closest(".sheet")) return;
      event.preventDefault();
    },
    { passive: false },
  );
  root.addEventListener(
    "touchmove",
    (event) => {
      if ((event.target as Element | null)?.closest(".sheet")) return;
      event.preventDefault();
    },
    { passive: false },
  );
  void draw();
}

function dismissSheet() {
  const state = sheet;
  if (!state || state.busy) return;
  sheet = null;
  state.root.remove();
  setSheetOpen(false);
  void draw();
}

async function saveSheet() {
  const state = sheet;
  if (!state || state.busy) return;
  const s = say();
  const title = state.titleInput.value.trim();
  if (!title) {
    state.titleInput.focus();
    return;
  }
  const start = state.startField.value.trim();
  const end = state.endField.value.trim();
  if (!start) {
    state.times.hidden = false;
    state.clockButton.setAttribute("aria-expanded", "true");
    await nt.ui.toast(s.needStart);
    return;
  }
  if (end && end <= start) {
    state.times.hidden = false;
    state.clockButton.setAttribute("aria-expanded", "true");
    await nt.ui.toast(s.order);
    return;
  }
  state.busy = true;
  try {
    // A span needs both ends; a single moment is NextTodo's due.time on its own.
    const due: Due = end
      ? { date: day, time: end, from: { date: day, time: start } }
      : { date: day, time: start };
    if (state.reminderChoice !== "default") {
      due.reminders = state.reminderChoice === "none" ? [] : [{ before: state.reminderChoice }];
    }
    const taskId = nt.id();
    await nt.apply([{ op: "task.create", id: taskId, title, due }]);
    const failed: string[] = [];
    for (const file of state.pendingFiles) {
      try {
        await nt.files.attach(taskId, file, file.name);
      } catch (e) {
        failed.push(s.attachmentFailed(file.name, (e as Error).message));
      }
    }
    if (sheet === state) sheet = null;
    state.root.remove();
    setSheetOpen(false);
    void draw();
    if (failed.length) await nt.ui.toast(failed.join("\n"));
  } catch (e) {
    await nt.ui.toast((e as Error).message);
    state.busy = false;
  }
}

async function openEdit(task: Row) {
  const s = say();
  await nt.ui.dialog("edit", { title: s.editTitle, args: { day, task: task.id } });
  void draw();
}

/** Same-day all-day tasks are edited here; multi-day ones open in NextTodo's own detail. */
async function openTask(task: Row) {
  const due = task.due;
  const from = due?.from?.date ?? due?.date;
  if (due && from === day && due.date === day && !due.time) await openEdit(task);
  else await nt.ui.open(task.id);
}

function hamburgerButton(s: typeof zh, open: boolean) {
  const button = document.createElement("nt-button");
  button.className = "menu-button";
  button.setAttribute("variant", "text");
  button.setAttribute("aria-label", s.menu);
  button.setAttribute("aria-haspopup", "menu");
  button.setAttribute("aria-expanded", String(open));
  button.innerHTML =
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
  return button;
}

function buildMenu(s: typeof zh, routine: Routine) {
  const menu = document.createElement("div");
  menu.className = "menu";
  menu.setAttribute("role", "menu");
  menu.setAttribute("aria-label", s.menu);

  const setting = document.createElement("nt-row");
  setting.className = "menu-setting";
  setting.setAttribute("clickable", "");
  setting.setAttribute("role", "menuitem");
  setting.setAttribute("tabindex", "0");
  const label = document.createElement("span");
  label.textContent = s.routine;
  const sub = document.createElement("span");
  sub.setAttribute("slot", "sub");
  sub.textContent = `${s.wake} ${routine.wake} · ${s.sleep} ${routine.sleep}`;
  const chevron = document.createElement("span");
  chevron.setAttribute("slot", "end");
  chevron.className = "menu-chevron";
  chevron.textContent = "›";
  setting.append(label, sub, chevron);
  const open = () => {
    if (!menuOpen) return;
    menuOpen = false;
    void openRoutine();
  };
  setting.addEventListener("click", open);
  setting.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    open();
  });

  const divider = document.createElement("div");
  divider.className = "menu-divider";

  const check = document.createElement("label");
  check.className = "menu-check";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = routine.fold;
  input.addEventListener("change", () => void setFold(input.checked));
  const text = document.createElement("span");
  text.textContent = s.foldRoutine;
  check.append(input, text);

  const hintDivider = document.createElement("div");
  hintDivider.className = "menu-divider";

  const hint = document.createElement("p");
  hint.className = "menu-hint";
  hint.textContent = s.hint;

  menu.append(setting, divider, check, hintDivider, hint);
  return menu;
}

async function openRoutine() {
  const s = say();
  await nt.ui.dialog("routine", { title: s.routine });
  void draw();
}

async function setFold(fold: boolean) {
  try {
    const current = await loadRoutine();
    await saveRoutine({ ...current, fold });
  } catch (e) {
    await nt.ui.toast((e as Error).message);
  }
  void draw();
}

function scheduleMidnight() {
  clearTimeout(midnight);
  const now = new Date();
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  midnight = window.setTimeout(
    () => {
      if (followToday) day = today();
      void draw();
    },
    Math.max(1000, at - now.getTime() + 200),
  );
}

function updateNow() {
  const line = document.querySelector<HTMLElement>(".now");
  const top = day === today() && layout ? yOfMinute(layout, minutesNow()) : null;
  if (top === null) {
    line?.remove();
    return;
  }
  if (line) line.style.top = `${top}px`;
  else void draw();
}

nt.on("data", () => void draw());
nt.on("context", () => {
  if (sheet) labelSheet(sheet);
  void draw();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  if (followToday && day !== today()) {
    day = today();
    void draw();
  } else updateNow();
});
document.addEventListener("pointerdown", (event) => {
  if (!menuOpen) return;
  const target = event.target as Element | null;
  if (target?.closest(".menu-wrap")) return;
  menuOpen = false;
  void draw();
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (sheet) {
    if (!sheet.attachMenu.hidden) {
      sheet.attachMenu.hidden = true;
      sheet.attachButton.setAttribute("aria-expanded", "false");
      sheet.attachButton.focus({ preventScroll: true });
      return;
    }
    dismissSheet();
    return;
  }
  if (!menuOpen) return;
  menuOpen = false;
  void draw();
});
window.setInterval(updateNow, 60_000);
void draw();
