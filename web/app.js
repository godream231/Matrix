import { appendGermanWords, installWordHelp } from "./word-help.js?v=6";

const site = new URL("./", import.meta.url);
const main = document.querySelector("#main");
const navigation = document.querySelector("#navigation");
const breadcrumbs = document.querySelector("#breadcrumbs");
const audio = document.querySelector("#audio");
const playbackMessage = document.querySelector("#playback-message");
const reader = document.querySelector("#reader");
const readerTitle = document.querySelector("#reader-title");
const readerContent = document.querySelector("#reader-content");
const readerClose = document.querySelector("#reader-close");
const readerStop = document.querySelector("#reader-stop");
const readerResume = document.querySelector("#reader-resume");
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
  stop: '<rect x="6" y="6" width="12" height="12" rx="1" fill="currentColor" stroke="none"/>',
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

function renderNavigation(recording, item, entries = []) {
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
      group.append(anchor);
      if (entry !== recording) continue;

      anchor.setAttribute("aria-current", item ? "location" : "page");
      if (!entries.length) continue;
      const list = el("ul", "nav-dialogs");
      for (const dialog of entries) {
        const row = el("li");
        const title = dialog.statementShortID ? `${dialog.title} · ${dialog.description}` : dialog.title;
        const dialogLink = link(title, routeFor(entry, dialog), "nav-link nav-dialog");
        if (dialog === item) dialogLink.setAttribute("aria-current", "page");
        row.append(dialogLink);
        list.append(row);
      }
      group.append(list);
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
  const fragmentHeading = el("div", "section-heading fragment-heading");
  const readerButton = el("button", "reader-button", "Весь текст");
  readerButton.type = "button";
  readerButton.hidden = true;
  readerButton.setAttribute("aria-haspopup", "dialog");
  readerButton.addEventListener("click", openReader);
  fragmentHeading.append(el("h2", "section-title", "Фрагменты"), readerButton);
  panel.append(fragmentHeading);
  const list = el("div", "fragments");
  for (const [index, part] of parts.entries()) {
    const row = el("div", "fragment");
    row.dataset.part = part.matrixPartID;
    const label = `Фрагмент ${index + 1}`;
    const button = el("button", "fragment-playback");
    button.type = "button";
    button.disabled = !part.audioFile;
    const play = el("span", "play-mark");
    play.append(icon("play"));
    const stop = el("span", "stop-mark");
    stop.append(icon("stop"));
    stop.hidden = true;
    button.append(play, stop);
    button.addEventListener("click", () => {
      if (active?.item === item && active.part === part && !audio.paused) stopPlayback();
      else startPart(recording, item, part, label);
    });

    const title = el("button", "fragment-title");
    title.type = "button";
    title.setAttribute("aria-pressed", "false");
    title.append(el("strong", "", label), el("span", "duration",
      part.audioFile ? duration(part.durationSeconds + 2) : "Аудио недоступно"));
    title.addEventListener("click", () => selectPart(recording, item, part, label));
    row.append(button, title);
    list.append(row);
  }
  if (parts.length) panel.append(list);
  else panel.append(el("p", "notice", "Для этого текста пока нет аудиофрагментов."));

  const transcript = el("section", "transcript-panel");
  transcript.hidden = true;
  const heading = el("div", "section-heading transcript-heading");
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
  heading.append(el("h2", "", "Текст"), modes);
  transcript.append(heading, rows);
  main.replaceChildren(titleBlock(item.title, item.description), panel, transcript);
  view = { item, list, transcript, heading, readerButton, modes, rows, language: "both" };
  if (selected?.item === item) renderTranscript(selected.part);
  else if (active?.item === item) selectPart(recording, item, active.part, active.label);
  else if (!parts.some((entry) => entry.audioFile)) renderTranscript(null);
  updatePlayer();
}

function selectPart(recording, item, part, label) {
  selected = { recording, item, part, label };
  renderTranscript(part);
}

function renderTranscript(part) {
  const rows = part
    ? view.item.sentences.filter((sentence) => sentence.matrixPartID === part.matrixPartID)
    : view.item.sentences;
  const nodes = [];
  let speaker;
  for (const sentence of rows) {
    const line = el("li", "sentence");
    const german = el("p", "original");
    german.lang = "de";
    appendGermanWords(german, view.item.sentences, sentence);
    const russian = el("p", "translation", sentence.translationRu);
    russian.lang = "ru";
    const currentSpeaker = sentence.personName || sentence.person;
    if (currentSpeaker !== speaker) {
      if (speaker !== undefined) line.classList.add("turn-start");
      if (sentence.personName) {
        for (const paragraph of [german, russian]) {
          paragraph.prepend(el("span", "speaker", sentence.personName), " ");
        }
      }
    }
    speaker = currentSpeaker;
    line.append(german, russian);
    nodes.push(line);
  }
  view.rows.replaceChildren(...nodes);
  for (const row of view.list.children) {
    row.querySelector(".fragment-title").setAttribute(
      "aria-pressed", String(row.dataset.part === part?.matrixPartID),
    );
  }
  view.transcript.hidden = false;
  view.readerButton.hidden = rows.length === 0;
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
  fitReader();
}

async function renderRoute() {
  const version = ++currentRoute;
  const hash = location.hash;
  const params = new URLSearchParams(hash.slice(1));
  const recording = recordings.get(params.get("recording"));
  const itemId = params.get("dialog");
  if (reader.open) closeReader();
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
    renderNavigation(recording, item, entries);
    if (item) {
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

function openReader() {
  const fragment = selected?.item === view.item ? selected.label : "";
  readerTitle.textContent = [view.item.title, fragment].filter(Boolean).join(" · ");
  readerTitle.after(view.modes);
  readerContent.append(view.transcript);
  reader.showModal();
  fitReader();
}

function closeReader() {
  reader.close();
  view.rows.style.removeProperty("--reader-font-size");
  view.heading.append(view.modes);
  main.append(view.transcript);
  view.readerButton.focus({ preventScroll: true });
}

function fitReader() {
  if (!reader.open) return;
  const { rows } = view;
  // Measure the bilingual text in the available viewport after layout.
  const largest = window.matchMedia("(max-width: 680px)").matches ? 18 : 21;
  let low = 16;
  let high = largest * 2;
  let fitted = low;
  while (low <= high) {
    const size = Math.floor((low + high) / 2);
    rows.style.setProperty("--reader-font-size", `${size / 2}px`);
    if (rows.scrollHeight <= rows.clientHeight && rows.scrollWidth <= rows.clientWidth) {
      fitted = size;
      low = size + 1;
    } else {
      high = size - 1;
    }
  }
  rows.style.setProperty("--reader-font-size", `${fitted / 2}px`);
}

function startPart(recording, item, part, label) {
  selectPart(recording, item, part, label);
  active = selected;
  const archiveUrl = new URL(recording.path, site);
  const url = new URL(encodeURIComponent(part.audioFile), archiveUrl);
  if (part.audioVersion) url.searchParams.set("v", part.audioVersion);
  if (audio.src !== url.href) audio.src = url.href;
  requestPlay();
  setMediaMetadata();
  updatePlayer();
}

function requestPlay() {
  if (!active) return;
  const selection = active;
  hidePlaybackMessage();
  audio.play().catch((error) => {
    if (active === selection && error.name !== "AbortError") {
      showPlaybackMessage("Не удалось запустить звук. Нажмите Play ещё раз.");
      updatePlayer();
    }
  });
}

function stopPlayback() {
  active = null;
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
  hidePlaybackMessage();
  setMediaMetadata();
  updatePlayer();
  if (reader.open) {
    readerClose.focus();
  }
}

function updatePlayer() {
  readerStop.hidden = !active;
  readerResume.hidden = !active || !audio.paused;
  for (const row of view?.list.children ?? []) {
    const button = row.querySelector(".fragment-playback");
    const label = row.querySelector("strong").textContent;
    const playing = !audio.paused && view.item === active?.item && row.dataset.part === active.part.matrixPartID;
    button.setAttribute("aria-label", `${playing ? "Остановить" : "Слушать"}: ${label.toLowerCase()}`);
    button.querySelector(".play-mark").hidden = playing;
    button.querySelector(".stop-mark").hidden = !playing;
  }
  if ("mediaSession" in navigator) {
    navigator.mediaSession.playbackState = active ? (audio.paused ? "paused" : "playing") : "none";
  }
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

installWordHelp(reader);
readerResume.addEventListener("click", requestPlay);
readerStop.addEventListener("click", stopPlayback);
readerClose.addEventListener("click", closeReader);
reader.addEventListener("cancel", (event) => {
  event.preventDefault();
  closeReader();
});
window.addEventListener("resize", fitReader);
for (const event of ["play", "playing", "pause", "loadedmetadata", "emptied"]) {
  audio.addEventListener(event, updatePlayer);
}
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
