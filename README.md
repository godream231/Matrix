# Matrix · German listening practice

**[Open the app](https://godream231.github.io/Matrix/)** · [Browse the library](https://godream231.github.io/Matrix/#library)

Matrix helps you practice listening to German using the Zamyatkin method. Choose a short audio clip, usually 20–30 seconds long, and listen to it on repeat. Follow along with the German transcript and a line-by-line Russian translation whenever you need them.

All you need to practice is a browser and an internet connection. No account or OpenAI API key is required. The app interface is in Russian, so this guide includes the labels you’ll see on screen.

## Your first session

1. Open **Библиотека** (Library) and find **BerufB1**. Choose **Hören 1** for dialogues or **Hören 2** for individual statements.
2. Pick an item from the list and tap **▶** next to **Фрагмент 1** (Clip 1). Listen a few times before looking at the transcript.
3. Select **Оба** (Both) to check any phrases you missed. Each German line has its Russian translation directly below it.
4. Switch to **Немецкий** (German) and try speaking along with the recording.
5. Tap **■**, select **Русский** (Russian), and try to say each line in German using only the translation. Play the clip again to check yourself.

## Playback and reading controls

| Action | What happens |
| --- | --- |
| Tap a clip title | The transcript opens. If another clip is playing, it keeps playing. |
| Tap ▶ next to a clip | The transcript opens and the clip plays on repeat. Playback stays on that clip until you stop it or start another one. |
| Tap ■ where ▶ was | Playback stops and the transcript stays visible. |
| Tap **Весь текст** (Full text) | The selected clip’s transcript fills the screen. Tap **×** to return. |
| Select **Оба** (Both), **Немецкий** (German), or **Русский** (Russian) | The transcript switches languages without interrupting playback. |

Matrix saves the last dialogue you opened in a browser cookie. The next time you open the [app](https://godream231.github.io/Matrix/), you can pick up there by tapping **▶**. Clearing site data resets this selection.

Audio may keep playing when you switch apps or lock your screen. If your phone or browser interrupts playback, return to the clip and tap **▶**.

## Look up an unfamiliar word

1. **Double-tap a German word** or double-click it with a mouse. This also works in **Весь текст** (Full text) mode.
2. Wait for **Промпт скопирован** (Prompt copied). If your browser blocks clipboard access, tap **Повторить** (Retry) in the notification.
3. Open your preferred AI chat, paste the prompt, and send it.

The prompt includes the word and the sentence it appears in. It asks for a short explanation in Russian for a B1–B2 learner of German, covering the word’s meaning in context, dictionary form, how it was formed, and its grammatical form in the sentence. It also asks for a German example with a Russian translation if the word has another common use.

Matrix only copies the prompt to your clipboard. You decide where to send it.

## Install on iPhone

1. Open [Matrix](https://godream231.github.io/Matrix/) in Safari.
2. Tap **Share**. In some versions of Safari, you’ll find it in the page menu.
3. Select **Add to Home Screen**. If it’s missing, look under **Edit Actions**.
4. If you see **Open as Web App**, turn it on. Tap **Add**.

Launch Matrix from your Home Screen. If you still see an older version after an update, close Matrix from the App Switcher and reopen it while online. The library and audio require an internet connection.

[Apple’s guide to turning a website into an app on iPhone](https://support.apple.com/guide/iphone/iphea86e5236/ios)

## Run locally

With Python 3 installed, run these commands from the repository root.

```sh
python3 code/build_site.py
python3 -m http.server 8000 --bind 127.0.0.1 --directory .site
```

Open [localhost:8000](http://localhost:8000/). After editing files in `web/` or `matrixes/`, rebuild the site and refresh the page. Press Ctrl+C to stop the server.

## Add your own recording

You only need these steps to create new practice material. The engine sends audio and text to the OpenAI API for processing. API charges may apply.

1. Set up a virtual environment in the repository root (macOS or Linux, Python 3.10+).

   ```sh
   python3 -m venv .venv
   source .venv/bin/activate
   python3 -m pip install -r requirements.txt
   ```

2. Create a `.env` file in the repository root containing `OPENAI_API_KEY=your_api_key`. Replace `your_api_key` with your key. Git already ignores this file. Keep your key on your local machine.
3. Place an MP3 file of up to 25 MB in `source_mp3/`. This example uses `Lektion 1.mp3`.
4. With the virtual environment active, run the following command from the repository root.

   ```sh
   PYTHONPATH=code python3 - <<'PY'
   from matrix_engine import build_matrix

   build_matrix(
       mp3_path="source_mp3/Lektion 1.mp3",
       instructions="Extract all German dialogues. Exclude the narrator’s instructions and exam tasks.",
       course_folder="matrixes/MeinKurs",
       source_language="de",
   )
   PY
   ```

The engine saves the transcript, translations, and clip timings in `matrixes/MeinKurs/Lektion 1/dialogs.json` and writes the MP3 clips to the same directory. For additional recordings in this course, reuse the course folder and give each source file a unique name to avoid overwriting earlier results.

Build the site locally and check the transcript, translations, and clip boundaries. **Review the JSON before publishing.** The `sourceMp3` field contains the local path to your original recording. The site build omits this field, but the path will be visible in the repository if you commit the original JSON.

## Publish to GitHub Pages

Every push to `main` in this repository triggers the [Publish Matrix workflow](https://github.com/godream231/Matrix/actions/workflows/pages.yml). GitHub Actions builds the site from `web/` and the prepared materials in `matrixes/`, then publishes the contents of `.site/`. Deployment does not reprocess the audio.

To add a recording to the library, commit its `dialogs.json` and MP3 clips together. The build generates the catalog automatically. The repository’s `.gitignore` excludes the original recordings in `source_mp3/`, the API key in `.env`, and the local build in `.site/`.
