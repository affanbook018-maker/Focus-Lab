// questionnaire.cpp - MODULE 1: habit questionnaire, risk score and personal plan
#include "focuslab.h"
#include <iostream>
#include <algorithm>
#include <ctime>
#include <cstdlib>
#include <cctype>

bool testMode = false;

// ---- small helpers ----

bool readLine(string& line) {
    if (!getline(cin, line)) return false;
    if (testMode) cout << line << "\n";        // in test mode typed lines are printed so a recorded run is readable
    return true;
}

bool readNumber(const string& text, int lo, int hi, int& out) {
    size_t i = 0, end = text.size();
    while (i < end && isspace((unsigned char)text[i])) i++;
    while (end > i && isspace((unsigned char)text[end - 1])) end--;
    if (i == end || end - i > 6) return false;
    size_t digitsFrom = i;
    if (text[i] == '-') digitsFrom++;
    if (digitsFrom == end) return false;
    for (size_t k = digitsFrom; k < end; k++)
        if (!isdigit((unsigned char)text[k])) return false;
    int v = atoi(text.substr(i, end - i).c_str());
    if (v < lo || v > hi) return false;
    out = v;
    return true;
}

static void inputEnded() {
    cout << "\nInput ended. Your saved data is safe. Bye.\n";
    exit(0);
}

int askNumber(const string& prompt, int lo, int hi) {
    string line;
    int v;
    while (true) {
        cout << prompt << " [" << lo << "-" << hi << "]: ";
        if (!readLine(line)) inputEnded();
        if (readNumber(line, lo, hi, v)) return v;
        cout << "  Not valid. Type a whole number from " << lo << " to " << hi << ".\n";
    }
}

string askText(const string& prompt) {
    string line;
    cout << prompt;
    if (!readLine(line)) inputEnded();
    return line;
}

string today() {
    time_t t = time(nullptr);
    char buf[16];
    strftime(buf, sizeof buf, "%Y-%m-%d", localtime(&t));
    return buf;
}

string nowTime() {
    time_t t = time(nullptr);
    char buf[16];
    strftime(buf, sizeof buf, "%H:%M:%S", localtime(&t));
    return buf;
}

int daysBetween(const string& d1, const string& d2) {
    int y1, m1, x1, y2, m2, x2;
    if (sscanf(d1.c_str(), "%d-%d-%d", &y1, &m1, &x1) != 3) return 0;
    if (sscanf(d2.c_str(), "%d-%d-%d", &y2, &m2, &x2) != 3) return 0;
    tm a = {}, b = {};
    a.tm_year = y1 - 1900; a.tm_mon = m1 - 1; a.tm_mday = x1; a.tm_hour = 12;
    b.tm_year = y2 - 1900; b.tm_mon = m2 - 1; b.tm_mday = x2; b.tm_hour = 12;
    double secs = difftime(mktime(&b), mktime(&a));
    return (int)(secs / 86400 + (secs >= 0 ? 0.5 : -0.5));
}

// ---- scoring ----

static double clamp01(double v) { return max(0.0, min(1.0, v)); }
static double likert(int v) { return (v - 1) / 4.0; }

// 0 = habits that protect attention, 100 = habits that hurt it a lot
int calcRisk(const Answers& a) {
    double score = 0;
    score += 25 * clamp01(a.phone / 8.0);
    score += 25 * likert(a.phoneStudy);
    score += 10 * likert(a.notify);
    score += 20 * likert(a.drift);
    score += 20 * clamp01((7 - a.sleep) / 3.0);
    return (int)(score + 0.5);
}

string levelOf(double score) {
    if (score < 33) return "Mild";
    if (score < 66) return "Moderate";
    return "High";
}

double gameRisk(const vector<Result>& results) {
    if (results.empty()) return -1;
    size_t from = results.size() > 6 ? results.size() - 6 : 0;
    double sum = 0;
    for (size_t i = from; i < results.size(); i++) sum += 100 - results[i].score;
    return sum / (results.size() - from);
}

// ---- questionnaire ----

void askQuestions(const string& user, Answers& a) {
    cout << "\n=== Habit questionnaire (6 questions) ===\n";
    a = Answers();
    a.user = user;
    cout << "Q1. Hours you study on a normal day\n";
    a.study = askNumber("    Answer", 0, 16);
    cout << "Q2. Hours per day on your phone\n";
    a.phone = askNumber("    Answer", 0, 16);
    cout << "Q3. Hours of sleep you usually get\n";
    a.sleep = askNumber("    Answer", 3, 12);
    cout << "Q4. While studying, how often do you check your phone? (1 = never ... 5 = almost constantly)\n";
    a.phoneStudy = askNumber("    Answer", 1, 5);
    cout << "Q5. How often do notifications pull you away? (1 = never ... 5 = almost constantly)\n";
    a.notify = askNumber("    Answer", 1, 5);
    cout << "Q6. How often does your mind wander when you read or listen? (1 = never ... 5 = almost constantly)\n";
    a.drift = askNumber("    Answer", 1, 5);

    a.risk = calcRisk(a);
    a.level = levelOf(a.risk);
    a.date = today();
    a.time = nowTime();
    if (saveAnswers(a))
        cout << "\nSaved. Habit risk " << a.risk << "/100 -> level " << a.level << ".\n";
    else
        cout << "\nWARNING: could not save your answers.\n";
}

// ---- plan ----

// average score of one game over the saved results, -1 if never played
static double averageScore(const vector<Result>& results, const string& game) {
    double sum = 0;
    int n = 0;
    for (const Result& r : results)
        if (r.game == game) { sum += r.score; n++; }
    return n ? sum / n : -1;
}

void showPlan(const Answers& a, const vector<Result>& results) {
    double combined = a.risk;
    double gr = gameRisk(results);
    if (gr >= 0) combined = 0.65 * gr + 0.35 * a.risk;     // game results change the level
    string level = levelOf(combined);

    // the game with the lower average gets played first
    string first = "recall", second = "reaction";
    double ar = averageScore(results, "recall"), ak = averageScore(results, "reaction");
    if (ar >= 0 && ak >= 0 && ak < ar) swap(first, second);
    string pattern[3] = {first, second, first};

    string kind = level == "Mild" ? "daily routine" : level == "Moderate" ? "weekly plan" : "monthly programme (28 days)";
    int perWeek[4] = {1, 2, 3, 3};
    int cap = a.study >= 6 ? 2 : 3;       // heavy studiers get shorter days

    cout << "\n=== Your plan ===\n";
    cout << "Habit risk " << a.risk << "/100";
    if (gr >= 0) cout << ", recent game risk " << (int)(gr + 0.5) << "/100";
    cout << "  ->  level " << level << " (" << (int)(combined + 0.5) << ")\n";
    cout << "Plan: " << kind << ", started " << a.date << ".\n";
    if (level == "Mild")
        cout << "Every day: 1 game session.\n";
    else if (level == "Moderate")
        cout << "Days 1-6 of each week: 2 sessions a day. Day 7: rest.\n";
    else
        cout << "Week 1: 1 session a day, week 2: 2, weeks 3-4: " << min(3, cap) << ". Day 7 of every week: rest.\n";

    int idx = daysBetween(a.date, today());
    if (idx < 0) idx = 0;
    if (level == "High" && idx >= 28) {
        cout << "\nThe 28 days are over. Retake the questionnaire for a new plan.\n";
        return;
    }
    int cycle = idx % 7;
    int n;
    if (level == "Mild") n = 1;
    else if (cycle == 6) n = 0;
    else if (level == "Moderate") n = 2;
    else n = min(perWeek[idx / 7], cap);

    cout << "\nToday is day " << (idx + 1) << ":\n";
    if (n == 0) {
        cout << "  Rest day. No games, just keep your sleep and phone limits.\n";
    } else {
        for (int k = 0; k < n; k++) {
            int needed = 0, played = 0;
            for (int j = 0; j <= k; j++) if (pattern[j] == pattern[k]) needed++;
            for (const Result& r : results) if (r.date == today() && r.game == pattern[k]) played++;
            cout << "  [" << (played >= needed ? "x" : " ") << "] " << gameName(pattern[k]) << "\n";
        }
    }

    cout << "\nTips:\n";
    bool any = false;
    if (a.phoneStudy >= 4 || a.notify >= 4) { cout << "  - Keep your phone in another room while studying.\n"; any = true; }
    if (a.phone >= 6) { cout << "  - Cut your screen time by 30 minutes this week.\n"; any = true; }
    if (a.sleep <= 6) { cout << "  - Aim for 7 to 8 hours of sleep; attention drops fast without it.\n"; any = true; }
    if (a.drift >= 4) { cout << "  - Study in 25-minute blocks with 5-minute breaks.\n"; any = true; }
    if (!any) cout << "  - Your habits look healthy, keep them steady.\n";
}
