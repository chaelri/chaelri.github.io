const JELLY_SVG = `
<svg viewBox="0 0 100 100" class="anim-jelly" aria-hidden="true">
  <defs>
    <linearGradient id="jellyGrad" x1="20%" y1="0%" x2="80%" y2="100%">
      <stop offset="0%" stop-color="#FEF08A"/>
      <stop offset="50%" stop-color="#FACC15"/>
      <stop offset="100%" stop-color="#F59E0B"/>
    </linearGradient>
  </defs>
  <path fill="url(#jellyGrad)" d="M77,20C89,32,94,52,88,68C82,84,65,94,47,94C29,94,12,83,7,67C2,51,8,29,22,17C36,5,65,8,77,20Z"/>
  <path d="M26 24 Q42 13 62 19" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" opacity=".65"/>
  <circle cx="69" cy="24" r="2.8" fill="#FFFFFF" opacity=".65"/>
  <g class="expr expr-idle">
    <g class="eye-blink">
      <ellipse cx="38" cy="49" rx="4.8" ry="6.5" fill="#1E1B2E"/>
      <circle cx="36.5" cy="46.5" r="2" fill="#FFFFFF"/>
      <ellipse cx="62" cy="49" rx="4.8" ry="6.5" fill="#1E1B2E"/>
      <circle cx="60.5" cy="46.5" r="2" fill="#FFFFFF"/>
    </g>
    <path d="M44 61 Q50 67 56 61" fill="none" stroke="#1E1B2E" stroke-width="3.6" stroke-linecap="round"/>
  </g>
  <g class="expr expr-happy">
    <path d="M33 48 Q38 41 43 48" fill="none" stroke="#1E1B2E" stroke-width="4" stroke-linecap="round"/>
    <path d="M57 48 Q62 41 67 48" fill="none" stroke="#1E1B2E" stroke-width="4" stroke-linecap="round"/>
    <path d="M41 58 Q50 69 59 58" fill="none" stroke="#1E1B2E" stroke-width="4" stroke-linecap="round"/>
  </g>
  <g class="expr expr-oops">
    <circle cx="38" cy="49" r="5" fill="#1E1B2E"/>
    <circle cx="62" cy="49" r="5" fill="#1E1B2E"/>
    <path d="M43 64 Q50 58 57 64" fill="none" stroke="#1E1B2E" stroke-width="3.5" stroke-linecap="round"/>
  </g>
</svg>`;

document.querySelectorAll("[data-jelly]").forEach(el => { el.innerHTML = JELLY_SVG; });

const STORE_KEY = "lto_mastery_v1";
const $ = id => document.getElementById(id);

let DATA = { decks: [], questions: [] };
let state = loadState();
let lang = "all";
let session = { queue: [], idx: 0, correct: 0, missed: [], answered: false, title: "" };

function loadState() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || { mastery: {}, missed: [] }; }
  catch { return { mastery: {}, missed: [] }; }
}
function saveState() {
  localStorage.setItem(STORE_KEY, JSON.stringify(state));
}

async function switchView(fn) {
  const c = $("curtain"), bar = $("cbarI");
  await c.animate([{ transform: "translateY(101%)" }, { transform: "translateY(0)" }], {
    duration: 380, easing: "cubic-bezier(.7,0,.2,1)", fill: "forwards"
  }).finished;
  fn();
  bar.animate([{ width: "0%" }, { width: "100%" }], { duration: 320, fill: "forwards" });
  await new Promise(r => setTimeout(r, 340));
  await c.animate([{ transform: "translateY(0)" }, { transform: "translateY(-101%)" }], {
    duration: 420, easing: "cubic-bezier(.7,0,.2,1)", fill: "forwards"
  }).finished;
  c.getAnimations().forEach(a => a.cancel());
}

function showOnly(id) {
  ["viewDash", "viewQuiz", "viewSummary"].forEach(v => $(v).classList.toggle("hidden", v !== id));
}

function filteredQuestions() {
  return lang === "all" ? DATA.questions : DATA.questions.filter(q => q.lang === lang);
}

function isMastered(qId) {
  return (state.mastery[qId] || 0) >= 2;
}

function renderDash() {
  showOnly("viewDash");
  const pool = filteredQuestions();
  const total = pool.length;
  const mastered = pool.filter(q => isMastered(q.id)).length;
  const pct = total ? Math.round((mastered / total) * 100) : 0;

  $("dashReady").textContent = `${pct}% Mastered`;
  $("dashSub").textContent = `${mastered} of ${total} mastered · 80% needed to pass LTO`;
  $("dashMood").dataset.mood = pct >= 80 ? "happy" : "idle";

  const missedIds = new Set(state.missed);
  const missedPool = pool.filter(q => missedIds.has(q.id));
  const btnMissed = $("btnMissed");
  btnMissed.classList.toggle("hidden", missedPool.length === 0);
  btnMissed.textContent = `Review Missed (${missedPool.length})`;

  const decks = DATA.decks.filter(d => lang === "all" || d.lang === lang);
  $("deckList").innerHTML = decks.map(d => {
    const qs = DATA.questions.filter(q => q.deck === d.id);
    const m = qs.filter(q => isMastered(q.id)).length;
    const dpct = qs.length ? Math.round((m / qs.length) * 100) : 0;
    return `
      <button type="button" class="deck-row" data-deck="${d.id}">
        <div class="deck-info">
          <div class="deck-name">${d.title}</div>
          <div class="deck-meta">${qs.length} questions · ${m} mastered</div>
        </div>
        <div class="deck-pct">${dpct}%</div>
      </button>`;
  }).join("");
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function startSession(queue, title) {
  if (!queue.length) return;
  session = { queue, idx: 0, correct: 0, missed: [], answered: false, title };
  switchView(() => {
    showOnly("viewQuiz");
    renderQuestion();
  });
}

function renderQuestion() {
  const q = session.queue[session.idx];
  session.answered = false;
  $("quizMood").dataset.mood = "idle";
  $("quizMeta").textContent = `Q ${session.idx + 1} / ${session.queue.length}`;
  $("quizBar").style.width = `${Math.round(((session.idx + 1) / session.queue.length) * 100)}%`;
  $("quizDeckLabel").textContent = q.deckTitle;
  $("qText").textContent = q.q;

  const keys = ["A", "B", "C"];
  $("choices").innerHTML = q.choices.map((c, i) => `
    <button type="button" class="choice" data-idx="${i}">
      <span class="choice-key">${keys[i]}</span>
      <span>${c}</span>
    </button>`).join("");

  $("feedbackBox").className = "feedback-box";
  $("btnNext").classList.add("hidden");
  $("btnSkip").classList.remove("hidden");
}

function answerQuestion(chosenIdx) {
  if (session.answered) return;
  session.answered = true;
  const q = session.queue[session.idx];
  const ok = chosenIdx === q.answer;

  document.querySelectorAll("#choices .choice").forEach((btn, i) => {
    btn.disabled = true;
    if (i === q.answer) btn.classList.add("is-correct");
    else if (i === chosenIdx && !ok) btn.classList.add("is-wrong");
  });

  if (ok) {
    session.correct++;
    state.mastery[q.id] = (state.mastery[q.id] || 0) + 1;
    state.missed = state.missed.filter(id => id !== q.id);
    $("quizMood").dataset.mood = "happy";
    $("feedbackBox").className = "feedback-box show ok";
    $("feedbackTitle").textContent = "Correct!";
  } else {
    state.mastery[q.id] = 0;
    if (!state.missed.includes(q.id)) state.missed.push(q.id);
    session.missed.push(q);
    $("quizMood").dataset.mood = "oops";
    $("feedbackBox").className = "feedback-box show bad";
    $("feedbackTitle").textContent = `Correct answer: ${q.choices[q.answer]}`;
  }
  saveState();

  $("feedbackVideo").href = `https://www.youtube.com/watch?v=${q.videoId}`;
  $("btnNext").textContent = session.idx + 1 >= session.queue.length ? "See Results" : "Next Question";
  $("btnNext").classList.remove("hidden");
  $("btnSkip").classList.add("hidden");
}

function renderSummary() {
  showOnly("viewSummary");
  const total = session.queue.length;
  const pct = total ? Math.round((session.correct / total) * 100) : 0;
  const passed = pct >= 80;
  $("sumScore").textContent = `${session.correct} / ${total} (${pct}%)`;
  $("sumSub").textContent = passed ? "Passed! Above the 80% LTO target." : "Keep practicing — 80% is the LTO passing mark.";
  $("sumMood").dataset.mood = passed ? "happy" : "oops";

  const hasMissed = session.missed.length > 0;
  $("btnSumRetry").classList.toggle("hidden", !hasMissed);
  $("missedLabel").classList.toggle("hidden", !hasMissed);
  $("missedList").innerHTML = session.missed.map(q => `
    <div class="missed-item">
      <div class="missed-q">${q.q}</div>
      <div class="missed-a">${q.choices[q.answer]}</div>
    </div>`).join("");
}

// Events
$("langFilter").addEventListener("click", e => {
  const b = e.target.closest("[data-lang]");
  if (!b) return;
  lang = b.dataset.lang;
  document.querySelectorAll("#langFilter button").forEach(x => x.classList.toggle("on", x === b));
  renderDash();
});

$("deckList").addEventListener("click", e => {
  const row = e.target.closest("[data-deck]");
  if (!row) return;
  const id = row.dataset.deck;
  const qs = DATA.questions.filter(q => q.deck === id);
  const deck = DATA.decks.find(d => d.id === id);
  startSession(shuffle(qs), deck ? deck.title : "Deck Practice");
});

$("btnMock").addEventListener("click", () => {
  const pool = shuffle(filteredQuestions()).slice(0, 60);
  startSession(pool, "60-Question Mock Exam");
});

$("btnSmart").addEventListener("click", () => {
  const pool = filteredQuestions().filter(q => !isMastered(q.id));
  const picked = shuffle(pool.length ? pool : filteredQuestions()).slice(0, 30);
  startSession(picked, "Mastery Drill");
});

$("btnMissed").addEventListener("click", () => {
  const missedIds = new Set(state.missed);
  const pool = filteredQuestions().filter(q => missedIds.has(q.id));
  startSession(shuffle(pool), "Missed Questions");
});

$("choices").addEventListener("click", e => {
  const btn = e.target.closest(".choice");
  if (btn) answerQuestion(Number(btn.dataset.idx));
});

$("btnNext").addEventListener("click", () => {
  if (session.idx + 1 < session.queue.length) {
    session.idx++;
    renderQuestion();
  } else {
    switchView(renderSummary);
  }
});

$("btnSkip").addEventListener("click", () => {
  if (session.idx + 1 < session.queue.length) {
    session.idx++;
    renderQuestion();
  } else {
    switchView(renderSummary);
  }
});

$("btnBack").addEventListener("click", () => switchView(renderDash));
$("btnSumDash").addEventListener("click", () => switchView(renderDash));
$("btnSumRetry").addEventListener("click", () => startSession(shuffle(session.missed), "Retry Missed"));

document.addEventListener("keydown", e => {
  if ($("viewQuiz").classList.contains("hidden")) return;
  const k = e.key.toLowerCase();
  if (!session.answered) {
    if (k === "1" || k === "a") answerQuestion(0);
    if (k === "2" || k === "b") answerQuestion(1);
    if (k === "3" || k === "c") answerQuestion(2);
  } else if (k === "enter" || k === " ") {
    e.preventDefault();
    $("btnNext").click();
  }
});

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

fetch("data/questions.json")
  .then(r => r.json())
  .then(d => {
    DATA = d;
    renderDash();
  });
