# Focus Lab

Attention-span assessment, a personal training plan and attention games. CS-110 group project.
Educational tool, not a medical or psychological diagnosis.

## Screenshots (web version, demo account)

| Log in | Home |
|---|---|
| ![Log in](docs/screenshots/01-login.png) | ![Home](docs/screenshots/02-home.png) |

| Habit questions | Assessment |
|---|---|
| ![Habit questions](docs/screenshots/03-habit-questions.png) | ![Assessment intro](docs/screenshots/04-assessment-intro.png) |

| Result | My plan |
|---|---|
| ![Assessment result](docs/screenshots/05-assessment-result.png) | ![My plan](docs/screenshots/06-my-plan.png) |

| The four games | Progress |
|---|---|
| ![Games](docs/screenshots/07-games.png) | ![Progress](docs/screenshots/12-progress.png) |

| Visual Tracking | Selective Attention |
|---|---|
| ![Visual Tracking](docs/screenshots/08-game-visual-tracking.png) | ![Selective Attention](docs/screenshots/09-game-selective-attention.png) |

| Pattern Recall | Impulse Control |
|---|---|
| ![Pattern Recall](docs/screenshots/10-game-pattern-recall.png) | ![Impulse Control](docs/screenshots/11-game-impulse-control.png) |
## Two versions

| Folder | What it is |
|---|---|
| `web-version/` | C++ server with an SQLite database and a React web interface. 9 habit questions, a 75-second assessment, a daily / weekly / 28-day plan and 4 games. |
| `console-version/` | C++17 console program with text-file storage. 6 habit questions, a plan and 2 games. |

## Run the web version (Windows)

1. Download the repository (Code > Download ZIP) and extract it.
2. Open `web-version` and double-click `start.bat`.
3. Open http://127.0.0.1:8787 if the browser does not open by itself.

If `focuslab.exe` is blocked, delete it and run `start.bat` again to build it from source (needs g++ from MinGW).

The four games are Visual Tracking, Selective Attention, Pattern Recall and Impulse Control.

## Run the console version

    cd console-version
    g++ -std=c++17 -o focuslab.exe main.cpp files.cpp questionnaire.cpp games.cpp
    .\focuslab.exe

## Privacy

The program runs only on your computer. Accounts and scores are saved locally in a `data` folder,
passwords are stored as salted hashes, and no saved data is included in this repository.

Third-party licences: see `web-version/THIRD_PARTY_NOTICES.md`.
