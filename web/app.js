const site = new URL("./", import.meta.url);
const main = document.querySelector("#main");
const navigation = document.querySelector("#navigation");
const breadcrumbs = document.querySelector("#breadcrumbs");
const audio = document.querySelector("#audio");
const miniPlayer = document.querySelector("#mini-player");
const miniTitle = document.querySelector("#mini-title");
const miniStatus = document.querySelector("#mini-status");
const progress = document.querySelector("#progress");
const resumeButton = document.querySelector("#resume");
const stopButton = document.querySelector("#stop");
const playbackMessage = document.querySelector("#playback-message");
const pluralRules = new Intl.PluralRules("ru");
const recordings = new Map();
const archives = new Map();
const cookieName = "matrix_last_dialog";
let courses = [];
let currentRoute = 0;
let view = null;
let selected = null;
let active = null;

const icons = {
  library: '<path d="M4 5h4v14H4zM10 5h4v14h-4zM16 6l3-1 4 13-3 1z"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  headphones: '<path d="M4 14v-3a8 8 0 0 1 16 0v3M4 13h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zm16 0h-3a2 2 0 0 0-2 2v3a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2z"/>',
  text: '<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  play: '<path d="m8 5 12 7-12 7z" fill="currentColor" stroke="none"/>',
  loop: '<path d="M19 11V8a3 3 0 0 0-3-3H5m0 8v3a3 3 0 0 0 3 3h11M16 2l3 3-3 3M8 16l-3 3 3 3"/>',
};

function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "icon");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.65");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = icons[name];
  return svg;
}

function el(tag, className = "", text = "") {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function link(text, href, className = "") {
  const anchor = el("a", className, text);
  anchor.href = href;
  return anchor;
}

function routeFor(recording, item) {
  const params = new URLSearchParams({ recording: recording.id });
  if (item) params.set("dialog", item.id);
  return `#${params}`;
}

function saveRoute(recording, item) {
  const secure = site.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${cookieName}=${encodeURIComponent(routeFor(recording, item))}; Path=${site.pathname}; Max-Age=31536000; SameSite=Lax${secure}`;
}

function savedRoute() {
  const stored = document.cookie.split("; ").find((cookie) => cookie.startsWith(`${cookieName}=`));
  if (!stored) return "";
  try {
    const hash = decodeURIComponent(stored.slice(cookieName.length + 1));
    const params = new URLSearchParams(hash.slice(1));
    return hash.startsWith("#") && params.has("dialog") && recordings.has(params.get("recording"))
      ? hash : "";
  } catch {
    return "";
  }
}

async function json(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function openArchive(recording) {
  if (!archives.has(recording.id)) {
    const data = await json(new URL(recording.path, site));
    archives.set(recording.id, [
      ...data.dialogs.map((dialog) => ({
        ...dialog,
        id: dialog.dialogShortID,
        title: dialog.dialogName,
        description: dialog.dialogDescription,
      })),
      ...data.statements.map((statement) => ({
        ...statement,
        id: statement.statementShortID,
        title: statement.topic,
        description: statement.taskLabel === "Beispiel" ? "Пример" : `Задание ${statement.taskLabel}`,
      })),
    ]);
  }
  return archives.get(recording.id);
}

function count(number, forms) {
  const choices = { one: forms[0], few: forms[1], many: forms[2] };
  return `${number} ${choices[pluralRules.select(number)] ?? forms[2]}`;
}

function recordingNote(recording) {
  const labels = [];
  if (recording.dialogCount) labels.push(count(recording.dialogCount, ["диалог", "диалога", "диалогов"]));
  if (recording.statementCount) labels.push(count(recording.statementCount, ["высказывание", "высказывания", "высказываний"]));
  if (recording.clipCount) labels.push(count(recording.clipCount, ["фрагмент", "фрагмента", "фрагментов"]));
  return labels.join(" · ") || "Пустая запись";
}

function renderNavigation(recording, item) {
  const home = link("Библиотека", "#library", "nav-link");
  home.prepend(icon("library"));
  if (!recording) home.setAttribute("aria-current", "page");
  navigation.replaceChildren(home);
  for (const course of courses) {
    const group = el("div", "nav-course");
    const label = el("div", "course-label", course.name);
    label.prepend(icon("folder"));
    group.append(label);
    for (const entry of course.recordings) {
      const anchor = link(entry.name, routeFor(entry), "nav-link nav-recording");
      if (entry === recording) anchor.setAttribute("aria-current", item ? "location" : "page");
      group.append(anchor);
    }
    navigation.append(group);
  }
  breadcrumbs.replaceChildren(link("Библиотека", "#library"));
  if (recording) {
    breadcrumbs.append(icon("chevron"), link(recording.name, routeFor(recording)));
  }
  if (item) breadcrumbs.append(icon("chevron"), el("span", "", item.title));
  breadcrumbs.lastElementChild.setAttribute("aria-current", "page");
}

function thumbnail(symbol) {
  const box = el("span", "thumb");
  box.append(icon(symbol));
  return box;
}

function titleBlock(title, note) {
  const block = el("header", "page-header");
  block.append(el("h1", "page-title", title));
  if (note) block.append(el("p", "", note));
  return block;
}

function renderLibrary() {
  const hero = el("header", "hero");
  const copy = el("div", "hero-copy");
  copy.append(el("h1", "", "Аудиоматрицы"), el("p", "", "Слушайте немецкую речь фрагмент за фрагментом."));
  const wave = el("div", "wave");
  wave.setAttribute("aria-hidden", "true");
  for (const height of [20, 33, 72, 43, 102, 138, 82, 51, 107, 154, 120, 66, 94, 49, 26, 54, 29]) {
    const bar = el("i");
    bar.style.setProperty("--bar", height);
    wave.append(bar);
  }
  hero.append(copy, wave);
  main.replaceChildren(hero);
  for (const course of courses) {
    const section = el("section", "collection");
    const heading = el("div", "section-heading");
    heading.append(el("h2", "", course.name), el("small", "", count(course.recordings.length, ["запись", "записи", "записей"])));
    const cards = el("div", "recordings");
    for (const entry of course.recordings) {
      const card = link("", routeFor(entry), "record-card");
      const label = el("span");
      label.append(el("strong", "", entry.name), el("small", "muted", recordingNote(entry)));
      card.append(thumbnail(entry.clipCount ? "headphones" : "text"), label, icon("arrow"));
      cards.append(card);
    }
    section.append(heading, cards);
    main.append(section);
  }
  if (!courses.length) main.append(el("p", "notice collection", "В библиотеке пока нет записей."));
}

function renderRecording(recording, items) {
  const list = el("div", "dialog-list");
  for (const item of items) {
    const row = link("", routeFor(recording, item), "dialog-link");
    const label = el("span");
    const clips = (item.matrixParts ?? []).filter((part) => part.audioFile).length;
    label.append(el("strong", "", item.title));
    const note = [item.description, clips ? count(clips, ["фрагмент", "фрагмента", "фрагментов"]) : ""].filter(Boolean).join(" · ");
    if (note) label.append(el("small", "muted", note));
    row.append(thumbnail(clips ? "headphones" : "text"), label, icon("chevron"));
    list.append(row);
  }
  if (!items.length) list.append(el("p", "notice", "В этой записи пока нет диалогов."));
  main.replaceChildren(titleBlock(recording.name, recordingNote(recording)), list);
}

function duration(seconds) {
  const rounded = Math.round(seconds);
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, "0")}`;
}

function renderDetail(recording, item) {
  const parts = item.matrixParts ?? [];
  const panel = el("section", "panel");
  panel.append(el("h2", "section-title", "Фрагменты"));
  const list = el("div", "fragments");
  for (const [index, part] of parts.entries()) {
    const button = el("button", "fragment");
    button.type = "button";
    button.disabled = !part.audioFile;
    button.dataset.part = part.matrixPartID;
    button.setAttribute("aria-pressed", "false");
    const play = el("span", "play-mark");
    play.append(icon("play"));
    const repeat = el("span", "loop-mark");
    repeat.append(icon("loop"));
    repeat.hidden = true;
    const label = `Фрагмент ${index + 1}`;
    button.setAttribute("aria-label", `Слушать: ${label.toLowerCase()}`);
    button.append(play, repeat, el("strong", "", label), el("span", "duration",
      part.audioFile ? duration(part.durationSeconds + 4) : "Аудио недоступно"));
    button.addEventListener("click", () => startPart(recording, item, part, index));
    list.append(button);
  }
  if (parts.length) panel.append(list);
  else panel.append(el("p", "notice", "Для этого текста пока нет аудиофрагментов."));

  const transcript = el("section", "panel");
  transcript.hidden = true;
  const heading = el("div", "section-heading transcript-heading");
  const transcriptTitle = el("h2", "", "Текст");
  const modes = el("div", "language-tabs");
  modes.setAttribute("role", "group");
  modes.setAttribute("aria-label", "Язык текста");
  for (const [mode, label] of [["both", "Оба"], ["de", "Немецкий"], ["ru", "Русский"]]) {
    const button = el("button", "", label);
    button.type = "button";
    button.dataset.language = mode;
    button.addEventListener("click", () => setLanguage(mode));
    modes.append(button);
  }
  const rows = el("ol", "transcript-rows");
  heading.append(transcriptTitle, modes);
  transcript.append(heading, rows);
  main.replaceChildren(titleBlock(item.title, item.description), panel, transcript);
  view = { recording, item, list, transcript, transcriptTitle, modes, rows, language: "both" };
  const part = selected?.recording === recording && selected.item === item ? selected.part : null;
  if (part || !parts.some((entry) => entry.audioFile)) renderTranscript(part);
  updatePlayer();
}

function renderTranscript(part) {
  const rows = part
    ? view.item.sentences.filter((sentence) => sentence.matrixPartID === part.matrixPartID)
    : view.item.sentences;
  const nodes = [];
  let speaker = "";
  for (const sentence of rows) {
    const line = el("li", "sentence");
    if (sentence.personName && sentence.personName !== speaker) {
      line.append(el("div", "speaker", sentence.personName));
    }
    speaker = sentence.personName;
    const german = el("p", "original", sentence.sentence);
    german.lang = "de";
    const russian = el("p", "translation", sentence.translationRu);
    russian.lang = "ru";
    line.append(german, russian);
    nodes.push(line);
  }
  view.rows.replaceChildren(...nodes);
  view.transcriptTitle.textContent = "Текст";
  view.transcript.hidden = false;
  setLanguage(view.language);
}

function setLanguage(mode) {
  view.language = mode;
  for (const button of view.modes.children) {
    button.setAttribute("aria-pressed", String(button.dataset.language === mode));
  }
  for (const line of view.rows.querySelectorAll("p[lang]")) {
    line.hidden = mode !== "both" && mode !== line.lang;
  }
}

async function renderRoute() {
  const version = ++currentRoute;
  const hash = location.hash;
  const params = new URLSearchParams(hash.slice(1));
  const recording = recordings.get(params.get("recording"));
  const itemId = params.get("dialog");
  view = null;
  document.title = "Матрица";
  if (!recording) {
    renderNavigation();
    renderLibrary();
    if (params.has("recording")) main.prepend(el("p", "notice", "Запись не найдена."));
    return;
  }
  renderNavigation(recording);
  main.replaceChildren(el("p", "notice", "Открываем запись…"));
  try {
    const entries = await openArchive(recording);
    if (version !== currentRoute) return;
    const item = entries.find((entry) => entry.id === itemId);
    document.title = `${item?.title ?? recording.name} · Матрица`;
    if (item) {
      renderNavigation(recording, item);
      renderDetail(recording, item);
      saveRoute(recording, item);
    } else {
      renderRecording(recording, entries);
      if (itemId) main.prepend(el("p", "notice", "Диалог не найден."));
    }
  } catch {
    if (version === currentRoute) main.replaceChildren(el("p", "notice", "Запись не загрузилась. Проверьте подключение и обновите страницу."));
  }
}

function startPart(recording, item, part, index) {
  const label = `Фрагмент ${index + 1}`;
  hidePlaybackMessage();
  selected = active = { recording, item, part, label };
  const archiveUrl = new URL(recording.path, site);
  const url = new URL(encodeURIComponent(part.audioFile), archiveUrl).href;
  if (audio.src !== url) audio.src = url;
  requestPlay();
  renderTranscript(part);
  setMediaMetadata();
  updatePlayer();
}

function requestPlay() {
  if (!active) return;
  const selection = active;
  hidePlaybackMessage();
  audio.play().catch((error) => {
    if (active === selection && error.name !== "AbortError") {
      showPlaybackMessage("Не удалось запустить звук. Нажмите на фрагмент ещё раз.");
    }
  });
}

function stopPlayback() {
  const part = active?.part;
  active = null;
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
  hidePlaybackMessage();
  setMediaMetadata();
  updatePlayer();
  if (part && view?.item === selected?.item) {
    [...view.list.children].find((button) => button.dataset.part === part.matrixPartID)?.focus();
  }
}

function updatePlayer() {
  miniPlayer.hidden = !active;
  if (active) {
    miniTitle.textContent = `${active.item.title} · ${active.label}`;
    miniTitle.href = routeFor(active.recording, active.item);
    miniStatus.textContent = audio.paused ? "На паузе" : "Повтор фрагмента";
    resumeButton.hidden = !audio.paused;
  }
  for (const button of view?.list.children ?? []) {
    const playing = view.item === active?.item && button.dataset.part === active?.part.matrixPartID;
    button.setAttribute("aria-pressed", String(playing));
    button.querySelector(".play-mark").hidden = playing;
    button.querySelector(".loop-mark").hidden = !playing;
  }
  if ("mediaSession" in navigator) {
    navigator.mediaSession.playbackState = active ? (audio.paused ? "paused" : "playing") : "none";
  }
  updateProgress();
}

function updateProgress() {
  progress.value = Number.isFinite(audio.duration) && audio.duration > 0
    ? audio.currentTime / audio.duration : 0;
}

function setMediaMetadata() {
  if (!("mediaSession" in navigator) || !("MediaMetadata" in window)) return;
  navigator.mediaSession.metadata = active ? new MediaMetadata({
    title: `${active.item.title} · ${active.label}`,
    artist: `Матрица · ${active.recording.name}`,
    album: active.recording.course,
    artwork: [{ src: new URL("icons/matrix-512.png", site).href, sizes: "512x512", type: "image/png" }],
  }) : null;
}

function showPlaybackMessage(text) {
  playbackMessage.textContent = text;
  playbackMessage.hidden = false;
}

function hidePlaybackMessage() {
  playbackMessage.hidden = true;
}

document.querySelector("#mini-icon").append(icon("loop"));
resumeButton.addEventListener("click", requestPlay);
stopButton.addEventListener("click", stopPlayback);
for (const event of ["play", "playing", "pause", "loadedmetadata", "emptied"]) {
  audio.addEventListener(event, updatePlayer);
}
audio.addEventListener("timeupdate", updateProgress);
audio.addEventListener("error", () => {
  if (active) showPlaybackMessage("Аудиофайл не загрузился. Проверьте подключение.");
});
if ("mediaSession" in navigator) {
  for (const [action, handler] of [["play", requestPlay], ["pause", () => audio.pause()], ["stop", stopPlayback]]) {
    try { navigator.mediaSession.setActionHandler(action, handler); } catch { /* Optional on this browser. */ }
  }
}
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register(new URL("sw.js", site)).catch((error) => console.warn(error));
}

try {
  ({ courses } = await json(new URL("matrixes/index.json", site)));
  for (const course of courses) {
    for (const recording of course.recordings) recordings.set(recording.id, Object.assign(recording, { course: course.name }));
  }
  const last = location.hash ? "" : savedRoute();
  if (last) history.replaceState(null, "", last);
  window.addEventListener("hashchange", () => {
    window.scrollTo(0, 0);
    void renderRoute().then(() => main.focus({ preventScroll: true }));
  });
  await renderRoute();
} catch {
  main.replaceChildren(el("p", "notice", "Библиотека не загрузилась. Проверьте подключение и обновите страницу."));
}
