// games.cpp - MODULE 2: two attention games, scoring, difficulty and saving results
#include "focuslab.h"
#include <iostream>
#include <chrono>
#include <thread>
#include <cstdlib>
#include <cctype>

static void waitMs(int ms) {
    if (testMode) return;
    this_thread::sleep_for(chrono::milliseconds(ms));
}

static void clearScreen() {
    if (testMode) { cout << "\n--------\n"; return; }
    system("cls");
}

string gameName(const string& game) {
    return game == "recall" ? "Digit Recall" : "Reaction Test";
}

// one round of the reaction test: 100 ms to 2000 ms counts, anything else scores 0
int reactionScore(int ms) {
    if (ms < 100 || ms > 2000) return 0;
    int s = (600 - ms) / 4;
    if (s > 100) s = 100;
    if (s < 0) s = 0;
    return s;
}

// first tier comes from the level; after that the last result moves it up or down
int startTier(const string& level, const vector<Result>& results, const string& game) {
    int tier = level == "High" ? 1 : level == "Moderate" ? 2 : 3;
    int last = -1;
    for (size_t i = 0; i < results.size(); i++)
        if (results[i].game == game) last = (int)i;
    if (last >= 0) {
        tier = results[last].tier;
        if (results[last].score >= 80) tier++;
        else if (results[last].score < 40) tier--;
    }
    if (tier < 1) tier = 1;
    if (tier > 3) tier = 3;
    return tier;
}

static int playRecall(const Setting& s) {
    string line;
    cout << "Digits appear for " << s.b << " second(s), then you type them back.\nPress Enter to start...";
    if (!readLine(line)) return -1;

    int correct = 0;
    for (int r = 0; r < s.rounds; r++) {
        int len = s.a + r;
        string digits;
        for (int i = 0; i < len; i++) digits += (char)('0' + rand() % 10);

        clearScreen();
        cout << "Round " << (r + 1) << " of " << s.rounds << "\n\n    " << digits << "\n";
        waitMs(s.b * 1000);
        clearScreen();

        string answer;
        while (true) {
            cout << "Type the " << len << " digits: ";
            if (!readLine(answer)) return -1;
            bool ok = !answer.empty();
            for (char c : answer) if (!isdigit((unsigned char)c)) ok = false;
            if (ok) break;
            cout << "  Digits only (0-9).\n";
        }
        if (answer == digits) { correct++; cout << "  Correct!\n"; }
        else cout << "  Wrong, it was " << digits << ".\n";
        waitMs(600);
    }
    return 100 * correct / s.rounds;
}

static int playReaction(const Setting& s) {
    string line;
    cout << "When GO appears, press Enter as fast as you can.\nPress Enter to start...";
    if (!readLine(line)) return -1;

    int total = 0;
    for (int r = 0; r < s.rounds; r++) {
        int wait = testMode ? 0 : s.a + rand() % (s.b - s.a + 1);
        cout << "\nGet ready...\n";
        waitMs(wait);
        cout << ">>> GO! <<<\n";
        auto start = chrono::steady_clock::now();
        if (!readLine(line)) return -1;
        int ms = (int)chrono::duration_cast<chrono::milliseconds>(chrono::steady_clock::now() - start).count();

        int pts = reactionScore(ms);
        cout << "  " << ms << " ms";
        if (ms < 100) cout << "  (too fast, that was a guess - 0 points)";
        else if (ms > 2000) cout << "  (too slow - 0 points)";
        cout << "\n";
        total += pts;
    }
    return total / s.rounds;
}

void playGame(const string& user, const string& game, const string& level, const vector<Result>& results) {
    int tier = startTier(level, results, game);
    Setting s;
    if (!loadSetting(game, tier, s)) {
        cout << "Could not find this game in data/games.txt. Run the program from its own folder.\n";
        return;
    }
    cout << "\n*** " << gameName(game) << " - difficulty tier " << tier << " of 3 ***\n";

    int score = (game == "recall") ? playRecall(s) : playReaction(s);
    if (score < 0) {
        cout << "\nInput ended before the game finished, nothing saved.\n";
        exit(0);
    }

    Result r;
    r.user = user; r.game = game; r.tier = tier; r.score = score;
    r.date = today(); r.time = nowTime();
    cout << "\nScore: " << score << "/100\n";
    if (saveResult(r)) cout << "Saved to your history at " << r.date << " " << r.time << ".\n";
    else cout << "WARNING: could not save this result.\n";
}
