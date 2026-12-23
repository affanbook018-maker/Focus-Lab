// focuslab.h - shared structs and function list for Focus Lab (console)
#ifndef FOCUSLAB_H
#define FOCUSLAB_H

#include <string>
#include <vector>
using namespace std;

struct Answers {
    string user;
    int study = 0, phone = 0, sleep = 7, phoneStudy = 1, notify = 1, drift = 1;
    int risk = 0;
    string level, date, time;
};

struct Result {
    string user, game, date, time;
    int tier = 1, score = 0;
};

struct Setting {
    string game;
    int tier = 1, rounds = 5, a = 0, b = 0;
};

extern bool testMode;       // --test : no waiting, fixed random numbers, typed lines are printed

// ---- files.cpp ----
bool registerUser(const string& name, const string& pw, string& msg);
bool loginUser(const string& name, const string& pw);
bool saveAnswers(const Answers& a);
bool loadAnswers(const string& user, Answers& a);
bool saveResult(const Result& r);
vector<Result> loadResults(const string& user);
bool loadSetting(const string& game, int tier, Setting& s);

// ---- questionnaire.cpp (module 1) ----
bool readLine(string& line);       // false when input has ended
bool readNumber(const string& text, int lo, int hi, int& out);
int askNumber(const string& prompt, int lo, int hi);
string askText(const string& prompt);
string today();
string nowTime();
int daysBetween(const string& d1, const string& d2);
int calcRisk(const Answers& a);
string levelOf(double score);
void askQuestions(const string& user, Answers& a);
void showPlan(const Answers& a, const vector<Result>& results);
double gameRisk(const vector<Result>& results);     // -1 if nothing played

// ---- games.cpp (module 2) ----
int startTier(const string& level, const vector<Result>& results, const string& game);
int reactionScore(int ms);
void playGame(const string& user, const string& game, const string& level, const vector<Result>& results);
string gameName(const string& game);

#endif
