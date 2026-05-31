
const STORAGE_KEY = "paronymsMatchTrainer.v1";

const els = {
  progressPercent: document.getElementById("progressPercent"),
  progressBar: document.getElementById("progressBar"),
  answersCount: document.getElementById("answersCount"),
  accuracy: document.getElementById("accuracy"),
  masteredCount: document.getElementById("masteredCount"),
  errorsCount: document.getElementById("errorsCount"),
  modeLabel: document.getElementById("modeLabel"),
  counter: document.getElementById("counter"),
  groupTitle: document.getElementById("groupTitle"),
  termsList: document.getElementById("termsList"),
  meaningsList: document.getElementById("meaningsList"),
  pairsList: document.getElementById("pairsList"),
  resultBox: document.getElementById("resultBox"),
  checkBtn: document.getElementById("checkBtn"),
  nextBtn: document.getElementById("nextBtn"),
  clearPairsBtn: document.getElementById("clearPairsBtn"),
  newSessionBtn: document.getElementById("newSessionBtn"),
  resetBtn: document.getElementById("resetBtn"),
  groupSize: document.getElementById("groupSize"),
  modeButtons: document.querySelectorAll(".segmented button")
};

const initialProgress = () => ({
  answers: 0,
  correct: 0,
  errors: 0,
  groups: Object.fromEntries(PARONYM_GROUPS.map(group => [
    String(group.id),
    { attempts: 0, correctPasses: 0, streak: 0, errors: 0, mastered: false }
  ]))
});

let progress = loadProgress();
let mode = "all";
let queue = [];
let currentGroups = [];
let currentItems = [];
let pairs = [];
let selectedTermId = null;
let checked = false;

function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || !saved.groups) return initialProgress();

    const fresh = initialProgress();
    return {
      ...fresh,
      ...saved,
      groups: { ...fresh.groups, ...saved.groups }
    };
  } catch {
    return initialProgress();
  }
}

function saveProgress() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
}

function shuffle(array) {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getAvailableGroups() {
  if (mode === "errors") {
    const errored = PARONYM_GROUPS.filter(group => progress.groups[String(group.id)]?.errors > 0);
    return errored.length ? errored : PARONYM_GROUPS;
  }

  if (mode === "learning") {
    const learning = PARONYM_GROUPS.filter(group => !progress.groups[String(group.id)]?.mastered);
    return learning.length ? learning : PARONYM_GROUPS;
  }

  return PARONYM_GROUPS;
}

function buildQueue() {
  queue = shuffle(getAvailableGroups().map(group => group.id));
}

function findGroup(id) {
  return PARONYM_GROUPS.find(group => group.id === id);
}

function pickNextGroups() {
  if (!queue.length) buildQueue();

  const firstId = queue.shift();
  const first = findGroup(firstId);
  const groups = [first];

  if (els.groupSize.value === "two" && first.items.length <= 3 && queue.length) {
    const nextIndex = queue.findIndex(id => findGroup(id).items.length <= 3);
    if (nextIndex !== -1) {
      const [secondId] = queue.splice(nextIndex, 1);
      groups.push(findGroup(secondId));
    }
  }

  return groups;
}

function makeItemId(groupId, itemIndex) {
  return `${groupId}:${itemIndex}`;
}

function startTask() {
  currentGroups = pickNextGroups();
  currentItems = currentGroups.flatMap(group =>
    group.items.map((item, index) => ({
      ...item,
      groupId: group.id,
      itemId: makeItemId(group.id, index)
    }))
  );

  pairs = [];
  selectedTermId = null;
  checked = false;
  els.nextBtn.disabled = true;
  els.checkBtn.disabled = false;
  els.resultBox.hidden = true;
  els.resultBox.className = "result";

  renderTask();
  renderStats();
}

function renderTask() {
  const all = getAvailableGroups();
  const firstGroupIndex = all.findIndex(group => group.id === currentGroups[0].id) + 1;
  els.counter.textContent = `${Math.max(firstGroupIndex, 1)} / ${all.length}`;

  const modeText = {
    all: "все группы",
    errors: "работа над ошибками",
    learning: "не освоено"
  };
  els.modeLabel.textContent = modeText[mode];

  els.groupTitle.textContent = currentGroups.map(group => group.title).join("  +  ");

  const termItems = shuffle(currentItems);
  const meaningItems = shuffle(currentItems);

  els.termsList.innerHTML = termItems.map(item => `
    <button class="card term-card" data-term-id="${item.itemId}">
      ${escapeHtml(item.term)}
    </button>
  `).join("");

  els.meaningsList.innerHTML = meaningItems.map(item => `
    <button class="card meaning-card" data-meaning-id="${item.itemId}">
      ${escapeHtml(item.meaning)}
    </button>
  `).join("");

  renderPairs();
  bindCardEvents();
}

function bindCardEvents() {
  document.querySelectorAll("[data-term-id]").forEach(button => {
    button.addEventListener("click", () => selectTerm(button.dataset.termId));
  });

  document.querySelectorAll("[data-meaning-id]").forEach(button => {
    button.addEventListener("click", () => selectMeaning(button.dataset.meaningId));
  });
}

function selectTerm(termId) {
  if (checked || pairs.some(pair => pair.termId === termId)) return;

  selectedTermId = termId;
  document.querySelectorAll("[data-term-id]").forEach(button => {
    button.classList.toggle("selected", button.dataset.termId === termId);
  });
}

function selectMeaning(meaningId) {
  if (checked || !selectedTermId || pairs.some(pair => pair.meaningId === meaningId)) return;

  pairs.push({ termId: selectedTermId, meaningId });
  selectedTermId = null;
  renderPairs();
  updateUsedCards();
}

function renderPairs() {
  if (!pairs.length) {
    els.pairsList.className = "pairs-list empty";
    els.pairsList.textContent = "Нажмите на пароним, затем на его значение.";
    return;
  }

  els.pairsList.className = "pairs-list";
  els.pairsList.innerHTML = pairs.map((pair, index) => {
    const term = currentItems.find(item => item.itemId === pair.termId);
    const meaning = currentItems.find(item => item.itemId === pair.meaningId);
    return `
      <div class="pair-row" data-pair-index="${index}">
        <div class="pair-part pair-term">${escapeHtml(term.term)}</div>
        <div class="pair-part">${escapeHtml(meaning.meaning)}</div>
        <button class="remove-pair" title="убрать пару" ${checked ? "disabled" : ""}>×</button>
      </div>
    `;
  }).join("");

  document.querySelectorAll(".remove-pair").forEach(button => {
    button.addEventListener("click", (event) => {
      if (checked) return;
      const row = event.currentTarget.closest(".pair-row");
      const index = Number(row.dataset.pairIndex);
      pairs.splice(index, 1);
      renderPairs();
      updateUsedCards();
    });
  });
}

function updateUsedCards() {
  const usedTerms = new Set(pairs.map(pair => pair.termId));
  const usedMeanings = new Set(pairs.map(pair => pair.meaningId));

  document.querySelectorAll("[data-term-id]").forEach(button => {
    button.classList.remove("selected");
    button.classList.toggle("used", usedTerms.has(button.dataset.termId));
  });

  document.querySelectorAll("[data-meaning-id]").forEach(button => {
    button.classList.toggle("used", usedMeanings.has(button.dataset.meaningId));
  });
}

function clearPairs() {
  if (checked) return;
  pairs = [];
  selectedTermId = null;
  renderPairs();
  updateUsedCards();
}

function checkAnswer() {
  if (checked) return;

  const need = currentItems.length;
  if (pairs.length < need) {
    els.resultBox.hidden = false;
    els.resultBox.className = "result bad";
    els.resultBox.textContent = `Сначала соберите все пары: ${pairs.length} из ${need}.`;
    return;
  }

  checked = true;
  const wrongPairs = pairs.filter(pair => pair.termId !== pair.meaningId);
  const isCorrect = wrongPairs.length === 0;

  progress.answers += 1;
  if (isCorrect) progress.correct += 1;
  else progress.errors += 1;

  currentGroups.forEach(group => {
    const stat = progress.groups[String(group.id)];
    stat.attempts += 1;

    const groupWrong = pairs.some(pair => {
      const term = currentItems.find(item => item.itemId === pair.termId);
      const meaning = currentItems.find(item => item.itemId === pair.meaningId);
      return term?.groupId === group.id && term.itemId !== meaning?.itemId;
    });

    if (groupWrong) {
      stat.errors += 1;
      stat.streak = 0;
      stat.mastered = false;
      scheduleGroup(group.id, 2);
    } else {
      stat.correctPasses += 1;
      stat.streak += 1;
      if (stat.streak >= 3) {
        stat.mastered = true;
      } else {
        scheduleGroup(group.id, 5);
      }
    }
  });

  saveProgress();
  showCheckResult(isCorrect, wrongPairs);
  renderStats();

  els.checkBtn.disabled = true;
  els.nextBtn.disabled = false;
}

function showCheckResult(isCorrect, wrongPairs) {
  const correctIds = new Set();
  const wrongTermIds = new Set();
  const wrongMeaningIds = new Set();

  pairs.forEach(pair => {
    if (pair.termId === pair.meaningId) {
      correctIds.add(pair.termId);
    } else {
      wrongTermIds.add(pair.termId);
      wrongMeaningIds.add(pair.meaningId);
    }
  });

  document.querySelectorAll("[data-term-id]").forEach(button => {
    const id = button.dataset.termId;
    button.classList.remove("used");
    if (correctIds.has(id)) button.classList.add("correct");
    if (wrongTermIds.has(id)) button.classList.add("wrong");
  });

  document.querySelectorAll("[data-meaning-id]").forEach(button => {
    const id = button.dataset.meaningId;
    button.classList.remove("used");
    if (correctIds.has(id)) button.classList.add("correct");
    if (wrongMeaningIds.has(id)) button.classList.add("wrong");
  });

  els.resultBox.hidden = false;
  els.resultBox.className = `result ${isCorrect ? "good" : "bad"}`;

  if (isCorrect) {
    els.resultBox.textContent = "Верно. Группа вернётся позже на закрепление, пока не будет 3 правильных прохождения подряд.";
    return;
  }

  const corrections = wrongPairs.map(pair => {
    const term = currentItems.find(item => item.itemId === pair.termId);
    const right = currentItems.find(item => item.itemId === pair.termId);
    return `<b>${escapeHtml(term.term)}</b> — ${escapeHtml(right.meaning)}`;
  }).join("<br>");

  els.resultBox.innerHTML = `Есть ошибки. Быстрый повтор появится через несколько заданий.<br><br>${corrections}`;
}

function scheduleGroup(groupId, delay) {
  queue = queue.filter(id => id !== groupId);
  const index = Math.min(delay, queue.length);
  queue.splice(index, 0, groupId);
}

function renderStats() {
  const total = PARONYM_GROUPS.length;
  const mastered = PARONYM_GROUPS.filter(group => progress.groups[String(group.id)]?.mastered).length;
  const percent = Math.round((mastered / total) * 100);
  const accuracy = progress.answers ? Math.round((progress.correct / progress.answers) * 100) : 0;

  els.progressPercent.textContent = `${percent}%`;
  els.progressBar.style.width = `${percent}%`;
  els.answersCount.textContent = progress.answers;
  els.accuracy.textContent = `${accuracy}%`;
  els.masteredCount.textContent = `${mastered}/${total}`;
  els.errorsCount.textContent = progress.errors;
}

function changeMode(nextMode) {
  mode = nextMode;
  els.modeButtons.forEach(button => {
    button.classList.toggle("active", button.dataset.mode === mode);
  });
  buildQueue();
  startTask();
}

function resetProgress() {
  const ok = confirm("Сбросить весь прогресс по паронимам?");
  if (!ok) return;
  progress = initialProgress();
  saveProgress();
  buildQueue();
  startTask();
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

els.checkBtn.addEventListener("click", checkAnswer);
els.nextBtn.addEventListener("click", startTask);
els.clearPairsBtn.addEventListener("click", clearPairs);
els.newSessionBtn.addEventListener("click", () => {
  buildQueue();
  startTask();
});
els.resetBtn.addEventListener("click", resetProgress);
els.groupSize.addEventListener("change", () => {
  buildQueue();
  startTask();
});
els.modeButtons.forEach(button => {
  button.addEventListener("click", () => changeMode(button.dataset.mode));
});

buildQueue();
startTask();
