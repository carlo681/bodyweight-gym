// Bodyweight Gym - script.js
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const SCREENS = ["screen-gender", "screen-level", "screen-group", "screen-workout", "screen-plan", "screen-progress"];
const GENDERS = ["female", "male", "balanced"];
const MUSCLES = ["chest", "back", "shoulders", "arms", "core", "legs"];
const LEVELS = {
  beginner: { sets: 2, reps: 8, hold: 20, rest: 60 },
  medium: { sets: 3, reps: 12, hold: 30, rest: 45 },
  hard: { sets: 4, reps: 15, hold: 45, rest: 30 },
};
const LEVEL_KEYS = Object.keys(LEVELS);
let started = false; // stays false until the first screen is shown, so focus is not stolen on page load

// ---------- saving (localStorage) ----------
function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}
const DEFAULTS = { gender: "balanced", level: "beginner", muscle: "chest" };
let choice = load("bwg-choice", { ...DEFAULTS });
let history = load("bwg-history", []);

// ---------- small helpers ----------
const cap = (t) => t[0].toUpperCase() + t.slice(1);
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const niceDate = (key) => new Date(key + "T00:00:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
const todayIndex = () => (new Date().getDay() + 6) % 7; // Monday = 0
function say(btn, text) {
  let p = btn.parentElement.querySelector(".msg");
  if (!p) { p = document.createElement("p"); p.className = "msg"; btn.after(p); }
  p.textContent = text;
}

// ---------- showing one screen at a time ----------
function show(id) {
  if (!SCREENS.includes(id)) id = SCREENS[0];
  SCREENS.forEach((s) => { document.getElementById(s).hidden = s !== id; });
  $$("header ol a").forEach((a) => a.classList.toggle("current", a.getAttribute("href") === "#" + id));
  if (id === "screen-workout") renderWorkout();
  if (id === "screen-progress") renderProgress();
  window.scrollTo(0, 0);
  if (started) {
    const h = $("h2", document.getElementById(id));
    if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  }
}
function go(id) {
  if (location.hash === "#" + id) show(id);
  else location.hash = id;
}
window.addEventListener("hashchange", () => show(location.hash.slice(1)));

function mark() {
  $$("#screen-gender input[type=button]").forEach((b, i) => b.classList.toggle("on", GENDERS[i] === choice.gender));
  $$("#screen-level input[type=button]").forEach((b, i) => b.classList.toggle("on", LEVEL_KEYS[i] === choice.level));
}

// ---------- steps 1 to 3: choices ----------
$$("#screen-gender input[type=button]").forEach((b, i) => {
  b.addEventListener("click", () => { choice.gender = GENDERS[i]; save("bwg-choice", choice); mark(); go("screen-level"); });
});
$$("#screen-level input[type=button]").forEach((b, i) => {
  b.addEventListener("click", () => { choice.level = LEVEL_KEYS[i]; save("bwg-choice", choice); mark(); go("screen-group"); });
});
$$("#screen-group a").forEach((a) => {
  const muscle = a.getAttribute("href").slice(1);
  if (!MUSCLES.includes(muscle)) return;
  a.addEventListener("click", (e) => { e.preventDefault(); choice.muscle = muscle; save("bwg-choice", choice); go("screen-workout"); });
});
// the empty back links get a label
$$("#screen-level a, #screen-group a").forEach((a) => {
  if (!a.textContent.trim() && !a.querySelector("input")) a.textContent = "← Back";
});

// ---------- step 4: workout ----------
function renderWorkout() {
  const L = LEVELS[choice.level];
  $("#screen-workout section p").textContent =
    `${cap(choice.level)}: ${L.sets} sets × ${L.reps} reps · hold ${L.hold} sec · rest ${L.rest} sec`;

  MUSCLES.forEach((m) => { document.getElementById(m).parentElement.hidden = m !== choice.muscle; });

  // hide lessons that are not for the chosen profile
  $$("#plan details").forEach((d) => {
    const t = $("summary", d).textContent.toLowerCase();
    const who = t.includes("female plan") ? ["female"]
      : t.includes("male / balanced") ? ["male", "balanced"]
      : t.includes("male plan") ? ["male"] : null;
    d.hidden = !!who && !who.includes(choice.gender);
    d.open = false;
  });
  const first = $$("details", document.getElementById(choice.muscle).parentElement).find((d) => !d.hidden);
  if (first) first.open = true;
}

const timerBtn = $("#screen-workout section input[type=button]");
let timer = null;
timerBtn.addEventListener("click", () => {
  if (timer) { clearInterval(timer); timer = null; timerBtn.value = "Start rest timer"; return; }
  let left = LEVELS[choice.level].rest;
  timerBtn.value = `Rest: ${left}s (tap to stop)`;
  timer = setInterval(() => {
    left--;
    if (left <= 0) { clearInterval(timer); timer = null; timerBtn.value = "Rest done! Next set"; if (navigator.vibrate) navigator.vibrate([200, 100, 200]); return; }
    timerBtn.value = `Rest: ${left}s (tap to stop)`;
  }, 1000);
});

$("#screen-workout section:last-of-type input[type=button]").addEventListener("click", () => {
  history.push({ muscle: choice.muscle, level: choice.level, day: dayKey(new Date()) });
  save("bwg-history", history);
  go("screen-plan");
});

// ---------- step 5: plan your week ----------
const selects = $$("#screen-plan select");
const savedPlan = load("bwg-plan", null);
if (savedPlan) selects.forEach((s, i) => { if (savedPlan[i] != null) s.selectedIndex = savedPlan[i]; });

const saveBtn = $("#screen-plan input[type=button]");
saveBtn.addEventListener("click", () => {
  const picks = selects.map((s) => s.selectedIndex);
  if (!picks.includes(0)) { say(saveBtn, "Add at least one rest day."); return; }
  save("bwg-plan", picks);
  go("screen-progress");
});

// ---------- step 6: progress ----------
function streak() {
  const days = new Set(history.map((h) => h.day));
  const d = new Date();
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

function renderProgress() {
  const lists = $$("#progress ul");
  const [total, week, days] = $$("b", lists[0]);
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 6);
  total.textContent = history.length;
  week.textContent = history.filter((h) => h.day >= dayKey(weekAgo)).length;
  days.textContent = streak();
  lists[1].innerHTML = history.length
    ? history.slice(-5).reverse().map((h) => `<li>${cap(h.muscle)} · ${cap(h.level)} · ${niceDate(h.day)}</li>`).join("")
    : "<li>No workouts yet. Finish your first one to see it here!</li>";

  $$("#schedule tbody tr").forEach((tr, i) => {
    tr.children[1].textContent = selects[i].selectedOptions[0].textContent;
    tr.classList.toggle("today", i === todayIndex());
  });
  $("#schedule p").textContent = "Today: " + selects[todayIndex()].selectedOptions[0].textContent;
}

const todayBtn = $("#schedule input[type=button]");
todayBtn.addEventListener("click", () => {
  const text = selects[todayIndex()].selectedOptions[0].textContent.toLowerCase();
  const muscle = MUSCLES.find((m) => text.includes(m));
  if (!muscle) { say(todayBtn, "Today is a rest day. Enjoy it!"); return; }
  choice.muscle = muscle;
  save("bwg-choice", choice);
  go("screen-workout");
});

// ---------- start over ----------
$("header input[type=button]").addEventListener("click", () => {
  choice = { ...DEFAULTS };
  save("bwg-choice", choice);
  mark();
  go("screen-gender");
});

// ---------- start ----------
mark();
show(location.hash.slice(1));
started = true;

// ---------- exercise drawings (stick figures, side view) ----------
// A pose = x,y points: head, shoulder, hip, elbow, hand, knee, foot (+ optional 2nd knee, 2nd foot).
// Each move has 2 poses (start, finish) and the figure moves between them. Orange = the moving arm.
(function () {
  const POSES = {
    pushup: ["143,57 130,60 80,73 130,74 130,88 55,79 30,86", "145,74 130,77 80,82 113,79 130,88 55,84 30,87"],
    incline: ["143,24 130,32 80,60 130,46 130,60 55,74 30,88", "143,40 130,48 80,68 113,54 130,60 55,78 30,88"],
    kneepushup: ["143,60 130,62 97,74 130,75 130,88 65,86 40,80", "143,76 130,78 97,82 112,80 130,88 65,86 40,80"],
    pike: ["130,70 118,58 80,30 120,74 125,88 60,60 40,88", "135,84 120,76 85,38 108,80 125,88 62,63 40,88"],
    superman: ["150,82 130,84 80,84 150,85 170,85 55,85 30,85", "152,72 130,76 80,84 152,70 172,64 55,80 30,72"],
    snow: ["146,72 130,78 80,84 110,80 90,82 55,85 30,85", "146,72 130,78 80,84 152,76 174,74 55,85 30,85"],
    birddog: ["145,50 130,56 80,56 130,72 130,88 80,88 58,88", "145,50 130,56 80,56 152,54 174,52 80,88 58,88 55,58 30,60"],
    plankhold: ["145,59 130,64 80,71 130,88 155,88 55,78 30,86", "145,59 130,64 80,71 130,88 155,88 55,78 30,86"],
    tap: ["143,57 130,60 80,73 130,74 130,88 55,79 30,86", "143,57 130,60 80,73 126,70 133,62 55,79 30,86"],
    updown: ["145,59 130,64 80,71 130,88 155,88 55,78 30,86", "143,57 130,60 80,73 130,74 130,88 55,79 30,86"],
    arms: ["100,18 100,30 100,58 120,28 142,22 94,74 92,88 106,74 108,88", "100,18 100,30 100,58 120,32 142,38 94,74 92,88 106,74 108,88"],
    dip: ["75,24 72,38 84,66 72,50 70,62 108,66 112,88", "75,38 72,52 84,80 60,58 70,62 108,80 112,88"],
    deadbug: ["45,84 60,84 110,84 60,68 60,50 110,62 136,62", "45,84 60,84 110,84 42,78 22,80 110,62 136,62 135,72 160,82"],
    bicycle: ["62,62 75,74 110,84 92,66 70,60 100,64 122,72 140,78 168,84", "62,66 75,76 110,84 78,66 62,60 140,78 168,84 100,64 122,72"],
    squat: ["100,18 100,30 100,58 110,38 124,36 100,74 104,88", "100,30 96,42 76,66 108,50 122,46 108,68 104,88"],
    jump: ["100,30 96,42 76,66 108,50 122,46 108,68 104,88", "100,6 100,18 100,46 90,34 84,48 100,62 102,78"],
    lunge: ["100,18 100,30 100,58 90,44 100,52 100,74 104,88", "104,24 104,36 104,64 94,50 104,58 124,66 124,88 84,84 62,74"],
    donkey: ["145,50 130,56 80,56 130,72 130,88 80,88 58,88", "145,50 130,56 80,56 130,72 130,88 52,58 50,36 80,88 58,88"],
    bridge: ["42,84 55,84 100,84 70,86 92,86 122,62 128,86", "42,84 55,82 95,62 70,86 92,86 128,46 128,86"],
  };
  // [word in the lesson title, drawing, optional caption] - first match wins
  const KEYS = [
    ["pike", "pike"], ["incline", "incline"],
    ["close-grip knee push-up", "kneepushup", "Hands close together under your chest (drawn from the side)."],
    ["knee push-up", "kneepushup"],
    ["wide push-up", "pushup", "Hands wider than your shoulders (drawn from the side)."],
    ["close-grip push-up", "pushup", "Hands close together, elbows tight (drawn from the side)."],
    ["push-up", "pushup"], ["superman", "superman"], ["snow angel", "snow"], ["bird dog", "birddog"],
    ["plank (hold)", "plankhold", "Hold this straight line and keep breathing."],
    ["shoulder tap", "tap"], ["up-down", "updown"], ["arm circles", "arms", "Arms stay at shoulder height. Small circles forward, then backward (drawn from the front)."],
    ["dip", "dip"], ["dead bug", "deadbug"], ["bicycle", "bicycle"], ["jump squat", "jump"], ["squat", "squat"],
    ["lunge", "lunge"], ["donkey", "donkey"], ["bridge", "bridge"],
  ];
  const PROPS = {
    dip: '<path class="prop" d="M36 64H70M40 64V90M66 64V90"/>',
    incline: '<path class="prop" d="M116 60H150M120 60V90M146 60V90"/>',
    tap: '<path class="bone" d="M130 60V88"/>',
    arms: '<path class="bone" d="M100 30H58"/>',
  };
  const still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  const parse = (s) => {
    const n = s.trim().split(/[\s,]+/).map(Number), p = [];
    for (let i = 0; i < n.length; i += 2) p.push([n[i], n[i + 1]]);
    if (p.length < 9) p.push(p[5], p[6]); // one leg given: the other leg copies it
    return p;
  };
  const anim = (attr, vals) => still ? "" :
    `<animate attributeName="${attr}" values="${vals.join(";")}" dur="2.4s" repeatCount="indefinite" calcMode="spline" keyTimes="0;.5;1" keySplines=".4 0 .2 1;.4 0 .2 1"/>`;

  function draw(key) {
    const [a, b] = POSES[key].map(parse);
    const line = (idx, cls) => {
      const v = [a, b, a].map((p) => idx.map((i) => p[i].join(",")).join(" "));
      return `<polyline class="${cls}" points="${v[0]}">${anim("points", v)}</polyline>`;
    };
    const cx = [a, b, a].map((p) => p[0][0]), cy = [a, b, a].map((p) => p[0][1]);
    return `<svg viewBox="0 0 200 100" role="img" aria-label="Drawing of the ${key} move">
      <line class="floor" x1="0" y1="90" x2="200" y2="90"/>${PROPS[key] || ""}
      ${line([2, 7, 8], "bone")}${line([1, 2], "bone")}${line([2, 5, 6], "bone")}${line([1, 3, 4], "arm")}
      <circle r="9" cx="${cx[0]}" cy="${cy[0]}">${anim("cx", cx)}${anim("cy", cy)}</circle></svg>`;
  }

  $$("#plan details").forEach((d) => {
    const sum = $("summary", d);
    const hit = KEYS.find(([word]) => sum.textContent.toLowerCase().includes(word));
    if (hit) sum.insertAdjacentHTML("afterend", `<div class="drawing">${draw(hit[1])}<p class="cap">${hit[2] || "The orange arm shows the movement: start, then finish."}</p></div>`);
  });
})();