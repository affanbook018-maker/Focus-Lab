// Focus Lab (console version) - CS-110 Assignment 3
// Module 1: habit questionnaire + plan      (questionnaire.cpp)
// Module 2: attention games + saved history (games.cpp)
// Saving and loading is in files.cpp. Run with --test for the recorded test runs.
#include "focuslab.h"
#include <iostream>
#include <cstdlib>
#include <ctime>

static void showHistory(const string& user) {
    vector<Result> list = loadResults(user);
    cout << "\n=== History for " << user << " ===\n";
    if (list.empty()) { cout << "No games played yet.\n"; return; }
    cout << "Date        Time      Game           Tier  Score\n";
    for (const Result& r : list) {
        string name = gameName(r.game);
        while (name.size() < 14) name += ' ';
        cout << r.date << "  " << r.time << "  " << name << " " << r.tier << "     " << r.score << "\n";
    }
}

static void gameMenu(const string& user, const Answers& a) {
    vector<Result> results = loadResults(user);
    cout << "\nWhich game?\n  1) Digit Recall\n  2) Reaction Test\n  0) Back\n";
    int c = askNumber("Choice", 0, 2);
    if (c == 0) return;
    // the level used for difficulty also takes the game results into account
    double combined = a.risk;
    double gr = gameRisk(results);
    if (gr >= 0) combined = 0.65 * gr + 0.35 * a.risk;
    playGame(user, c == 1 ? "recall" : "reaction", levelOf(combined), results);
}

static void userMenu(const string& user) {
    Answers a;
    if (!loadAnswers(user, a)) {
        cout << "\nFirst we need some answers about your habits.\n";
        askQuestions(user, a);
    }
    while (true) {
        cout << "\n===== Focus Lab - " << user << " =====\n";
        cout << "  1) My plan and today's tasks\n  2) Play a game\n  3) Game history\n  4) Retake questionnaire\n  0) Log out\n";
        int c = askNumber("Choice", 0, 4);
        if (c == 0) return;
        if (c == 1) showPlan(a, loadResults(user));
        else if (c == 2) gameMenu(user, a);
        else if (c == 3) showHistory(user);
        else askQuestions(user, a);
    }
}

int main(int argc, char** argv) {
    srand((unsigned)time(nullptr));
    if (argc > 1) {
        string opt = argv[1];
        if (opt == "--test") { testMode = true; srand(7); }
        else { cout << "Unknown option " << opt << "\n"; return 1; }
    }

    while (true) {
        cout << "\n===== Focus Lab =====\n  1) Log in\n  2) Create account\n  0) Exit\n";
        int c = askNumber("Choice", 0, 2);
        if (c == 0) break;

        string name = askText("Username: ");
        string pw = askText("Password: ");
        string msg;
        if (c == 2) {
            if (registerUser(name, pw, msg)) { cout << "Account created.\n"; userMenu(name); }
            else cout << msg << "\n";
        } else {
            if (loginUser(name, pw)) { cout << "Logged in.\n"; userMenu(name); }
            else cout << "Incorrect username or password.\n";
        }
    }
    cout << "Goodbye.\n";
    return 0;
}
