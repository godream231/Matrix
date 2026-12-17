const words = new WeakMap();
const sentenceSegmenter = typeof Intl.Segmenter === "function"
  ? new Intl.Segmenter("de", { granularity: "sentence" }) : null;

export function appendGermanWords(paragraph, sentences, sentence) {
  const text = sentence.sentence;
  let end = 0;
  for (const match of text.matchAll(/[\p{L}\p{M}]+(?:[-’'][\p{L}\p{M}]+)*/gu)) {
    const word = document.createElement("span");
    word.className = "transcript-word";
    word.textContent = match[0];
    words.set(word, { sentences, sentence, offset: match.index });
    paragraph.append(text.slice(end, match.index), word);
    end = match.index + match[0].length;
  }
  paragraph.append(text.slice(end));
}

function sentenceContext({ sentences, sentence, offset }) {
  const index = sentences.indexOf(sentence);
  const speaker = (row) => row.personName || row.person;
  let start = index;
  let end = index + 1;
  while (start > 0 && speaker(sentences[start - 1]) === speaker(sentence)) start--;
  while (end < sentences.length && speaker(sentences[end]) === speaker(sentence)) end++;

  const parts = sentences.slice(start, end).map((row) => row.sentence);
  const turn = parts.join(" ");
  const position = offset + parts.slice(0, index - start)
    .reduce((length, part) => length + part.length + 1, 0);
  const segments = sentenceSegmenter?.segment(turn);
  if (segments) return segments.containing(position)?.segment.trim() ?? sentence.sentence;

  const before = turn.slice(0, position);
  const from = Math.max(before.lastIndexOf("."), before.lastIndexOf("?"), before.lastIndexOf("!")) + 1;
  const punctuation = turn.slice(position).search(/[.!?]/);
  return turn.slice(from, punctuation < 0 ? undefined : position + punctuation + 1).trim();
}

function wordPrompt(word) {
  return `Я учу немецкий на уровне B1–B2. Объясни по-русски слово «${word.textContent}» в этом контексте:
«${sentenceContext(words.get(word))}»

В 2–3 коротких предложениях дай перевод в этом контексте, начальную форму и объясни, как слово образовано и в какой форме здесь употреблено. Если есть другое распространённое употребление, приведи короткий немецкий пример с русским переводом.`;
}

export function installWordHelp(reader) {
  const toast = document.querySelector("#clipboard-toast");
  const status = document.querySelector("#clipboard-status");
  const retry = document.querySelector("#clipboard-retry");
  let held = null;
  let timer;
  let prompt;
  let copyAttempt = 0;

  function showToast(message, copied) {
    (reader.open ? reader : document.body).append(toast);
    clearTimeout(timer);
    toast.hidden = false;
    status.textContent = message;
    retry.hidden = copied;
    timer = setTimeout(() => { toast.hidden = true; }, copied ? 2200 : 6500);
  }

  async function copyPrompt() {
    const attempt = ++copyAttempt;
    try {
      // Invoke the clipboard write within the trusted release or click event.
      await navigator.clipboard.writeText(prompt);
      if (attempt === copyAttempt) showToast("Промпт скопирован", true);
    } catch {
      if (attempt === copyAttempt) showToast("Не удалось скопировать", false);
    }
  }

  retry.addEventListener("click", copyPrompt);
  document.addEventListener("pointerdown", (event) => {
    const word = event.target.closest(".transcript-word");
    held = word && event.isPrimary && event.button === 0 ? {
      word, id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp,
    } : null;
  });
  const moved = (event) => Math.hypot(event.clientX - held.x, event.clientY - held.y) > 10;
  document.addEventListener("pointermove", (event) => {
    if (held?.id === event.pointerId && moved(event)) held = null;
  }, { passive: true });
  document.addEventListener("pointercancel", (event) => {
    if (held?.id === event.pointerId) held = null;
  });
  document.addEventListener("pointerup", (event) => {
    if (held?.id !== event.pointerId) return;
    const { word, time } = held;
    const shouldCopy = word.isConnected && !moved(event) && event.timeStamp - time >= 500;
    held = null;
    if (!shouldCopy) return;
    prompt = wordPrompt(word);
    void copyPrompt();
  });
  document.addEventListener("contextmenu", (event) => {
    if (event.target.closest(".transcript-word")) event.preventDefault();
  });
  reader.addEventListener("close", () => {
    if (toast.parentElement === reader) document.body.append(toast);
  });
}
