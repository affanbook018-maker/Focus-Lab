// files.cpp - saving and loading. Every record is one line, fields split by '|'
#include "focuslab.h"
#include <fstream>
#include <iostream>
#include <filesystem>
#include <cstdlib>
#include <cctype>

static vector<string> splitLine(const string& line) {
    vector<string> parts;
    string cur;
    for (char c : line) {
        if (c == '|') { parts.push_back(cur); cur = ""; }
        else cur += c;
    }
    parts.push_back(cur);
    return parts;
}

// reads a file and returns its lines (empty if the file does not exist yet)
static vector<string> readFile(const string& name) {
    vector<string> lines;
    ifstream in(name);
    string line;
    while (getline(in, line)) {
        if (!line.empty() && line.back() == '\r') line.pop_back();
        if (line.empty() || line[0] == '#') continue;
        lines.push_back(line);
    }
    return lines;
}

static string dataDir() {
    filesystem::create_directories("data");
    return "data/";
}

// simple salted hash so the password is not stored as plain text
static string hashPassword(const string& salt, const string& pw) {
    unsigned long long h = 14695981039346656037ULL;
    string text = salt + pw;
    for (int round = 0; round < 1000; round++)
        for (unsigned char c : text) {
            h ^= c;
            h *= 1099511628211ULL;
        }
    char buf[20];
    snprintf(buf, sizeof buf, "%016llx", h);
    return buf;
}

static string lowerCase(string s) {
    for (char& c : s) c = tolower((unsigned char)c);
    return s;
}

bool registerUser(const string& name, const string& pw, string& msg) {
    if (name.size() < 3 || name.size() > 16) {
        msg = "Username must be 3 to 16 characters.";
        return false;
    }
    for (char c : name)
        if (!isalnum((unsigned char)c) && c != '_') {
            msg = "Username can only have letters, digits and underscore.";
            return false;
        }
    if (pw.size() < 6 || pw.find('|') != string::npos || pw.find(' ') != string::npos) {
        msg = "Password needs at least 6 characters, with no spaces and no '|'.";
        return false;
    }
    for (const string& line : readFile(dataDir() + "users.txt")) {
        vector<string> f = splitLine(line);
        if (f.size() >= 1 && lowerCase(f[0]) == lowerCase(name)) {
            msg = "That username is already taken.";
            return false;
        }
    }
    string salt = to_string(rand() % 90000 + 10000);
    ofstream out(dataDir() + "users.txt", ios::app);
    if (!out) {
        msg = "Could not write users.txt.";
        return false;
    }
    out << name << '|' << salt << '|' << hashPassword(salt, pw) << '\n';
    return true;
}

bool loginUser(const string& name, const string& pw) {
    for (const string& line : readFile(dataDir() + "users.txt")) {
        vector<string> f = splitLine(line);
        if (f.size() == 3 && lowerCase(f[0]) == lowerCase(name))
            return hashPassword(f[1], pw) == f[2];
    }
    return false;
}

// ---- questionnaire answers: one line per user, the old line is replaced ----

static string answersLine(const Answers& a) {
    return a.user + '|' + to_string(a.study) + '|' + to_string(a.phone) + '|' + to_string(a.sleep) + '|' +
           to_string(a.phoneStudy) + '|' + to_string(a.notify) + '|' + to_string(a.drift) + '|' +
           to_string(a.risk) + '|' + a.level + '|' + a.date + '|' + a.time;
}

bool saveAnswers(const Answers& a) {
    string file = dataDir() + "answers.txt";
    vector<string> keep;
    for (const string& line : readFile(file)) {
        vector<string> f = splitLine(line);
        if (f[0] != a.user) keep.push_back(line);
    }
    keep.push_back(answersLine(a));
    ofstream out(file);
    if (!out) return false;
    out << "# user|study|phone|sleep|phoneStudy|notify|drift|risk|level|date|time\n";
    for (const string& line : keep) out << line << '\n';
    return true;
}

bool loadAnswers(const string& user, Answers& a) {
    for (const string& line : readFile(dataDir() + "answers.txt")) {
        vector<string> f = splitLine(line);
        if (f.size() != 11 || f[0] != user) continue;
        a.user = f[0];
        a.study = atoi(f[1].c_str());
        a.phone = atoi(f[2].c_str());
        a.sleep = atoi(f[3].c_str());
        a.phoneStudy = atoi(f[4].c_str());
        a.notify = atoi(f[5].c_str());
        a.drift = atoi(f[6].c_str());
        a.risk = atoi(f[7].c_str());
        a.level = f[8];
        a.date = f[9];
        a.time = f[10];
        return true;
    }
    return false;
}

// ---- game results ----

bool saveResult(const Result& r) {
    string file = dataDir() + "results.txt";
    bool newFile = !ifstream(file).good();
    ofstream out(file, ios::app);
    if (!out) return false;
    if (newFile) out << "# user|game|date|time|tier|score\n";
    out << r.user << '|' << r.game << '|' << r.date << '|' << r.time << '|' << r.tier << '|' << r.score << '\n';
    return true;
}

vector<Result> loadResults(const string& user) {
    vector<Result> list;
    for (const string& line : readFile(dataDir() + "results.txt")) {
        vector<string> f = splitLine(line);
        if (f.size() != 6 || f[0] != user) continue;      // damaged or other user's line
        Result r;
        r.user = f[0]; r.game = f[1]; r.date = f[2]; r.time = f[3];
        r.tier = atoi(f[4].c_str());
        r.score = atoi(f[5].c_str());
        list.push_back(r);
    }
    return list;
}

// ---- game settings (data/games.txt, shipped with the program) ----

bool loadSetting(const string& game, int tier, Setting& s) {
    for (const string& line : readFile("data/games.txt")) {
        vector<string> f = splitLine(line);
        if (f.size() != 5 || f[0] != game || atoi(f[1].c_str()) != tier) continue;
        s.game = game;
        s.tier = tier;
        s.rounds = atoi(f[2].c_str());
        s.a = atoi(f[3].c_str());
        s.b = atoi(f[4].c_str());
        return true;
    }
    return false;
}
