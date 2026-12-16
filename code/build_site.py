import argparse
import json
import re
from hashlib import sha256
from pathlib import Path
from shutil import copy2, copytree
from unicodedata import normalize
from urllib.parse import quote


ROOT = Path(__file__).resolve().parents[1]


def build_site(destination: Path) -> None:
    copytree(ROOT / "web", destination, dirs_exist_ok=True)
    courses = {}
    archives = sorted((ROOT / "matrixes").glob("*/*/dialogs.json"))
    for archive in archives:
        course = normalize("NFC", archive.parent.parent.name)
        name = normalize("NFC", archive.parent.name)
        folder = destination / "matrixes" / course / name
        folder.mkdir(parents=True, exist_ok=True)
        data = json.loads(archive.read_text(encoding="utf-8"))
        dialogs = data.get("dialogs", [])
        statements = data.get("statements", [])
        clip_count = 0
        for item in [*dialogs, *statements]:
            for part in item.get("matrixParts", []):
                part_id = part["matrixPartID"]
                if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]*", part_id):
                    raise ValueError(f"Invalid matrix part ID: {part_id!r}")
                filename = f"{part_id}.mp3"
                audio = archive.parent / filename
                part.pop("audioFile", None)
                part.pop("audioVersion", None)
                if audio.is_file():
                    copy2(audio, folder / filename)
                    part["audioFile"] = filename
                    part["audioVersion"] = sha256(audio.read_bytes()).hexdigest()[:12]
                    clip_count += 1

        write_json(folder / "dialogs.json", {"dialogs": dialogs, "statements": statements})
        courses.setdefault(course, []).append(
            {
                "id": f"{course}/{name}",
                "name": name,
                "path": f"matrixes/{quote(course, safe='')}/{quote(name, safe='')}/dialogs.json",
                "dialogCount": len(dialogs),
                "statementCount": len(statements),
                "clipCount": clip_count,
            }
        )

    catalog = destination / "matrixes" / "index.json"
    catalog.parent.mkdir(exist_ok=True)
    write_json(catalog, {"courses": [
        {"name": name, "recordings": recordings} for name, recordings in courses.items()
    ]})


def write_json(path: Path, data: dict) -> None:
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Build the static Matrix site.")
    parser.add_argument("destination", type=Path, nargs="?", default=ROOT / ".site")
    build_site(parser.parse_args().destination)
