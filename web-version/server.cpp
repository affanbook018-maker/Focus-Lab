// Focus Lab - Attention Span Assessment & Cognitive Focus Application
// Core C++ backend: scoring engine, adaptive difficulty engine, session store
// and a tiny local HTTP server for the HTML front end. No third-party libraries.
//
// Build:  g++ -std=c++17 -O2 server.cpp -o focuslab.exe -lws2_32 -static -pthread
// Run:    focuslab.exe   (then open http://127.0.0.1:8787)

#define NOMINMAX
#include <winsock2.h>
#include <ws2tcpip.h>
#include <bcrypt.h>
#include <direct.h>
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <ctime>
#include <fstream>
#include <map>
#include <mutex>
#include <sstream>
#include <string>
#include <thread>
#include <vector>

using namespace std;

static const int PORT = 8787;
static mutex g_lock;

// ---------------------------------------------------------------- utilities
static double clamp01(double v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
static string num(double v, int dp = 1) {
    char b[64];
    snprintf(b, sizeof b, "%.*f", dp, v);
    return b;
}
static vector<string> split(const string& s, char c) {
    vector<string> out;
    string cur;
    for (char ch : s) {
        if (ch == c) { out.push_back(cur); cur.clear(); }
        else cur += ch;
    }
    out.push_back(cur);
    return out;
}
static string trim(string s) {
    while (!s.empty() && (s.back() == '\r' || s.back() == ' ' || s.back() == '\n')) s.pop_back();
    size_t i = 0;
    while (i < s.size() && s[i] == ' ') i++;
    return s.substr(i);
}
static void meanSd(const vector<double>& v, double& mean, double& sd) {
    mean = sd = 0;
    if (v.empty()) return;
    for (double x : v) mean += x;
    mean /= v.size();
    if (v.size() < 2) return;
    double s = 0;
    for (double x : v) s += (x - mean) * (x - mean);
    sd = sqrt(s / (v.size() - 1));
}

// ------------------------------------------------------------- data records
struct Diag {
    long ts = 0;
    double score = 0, cons = 0, imp = 0, vig = 0, meanRt = 0, cv = 0;
    int tier = 1;
};
struct Sess {
    long ts = 0;
    string game;
    int tier = 1, tierAfter = 1, duration = 0;
    int correct = 0, total = 0;
    double meanRt = 0, cv = 0, streak = 0, focus = 0;
};

static const char* GAMES[4] = {"tracking", "filter", "recall", "impulse"};

static string categoryFor(double score) {
    if (score < 33.0) return "Mild";
    if (score < 66.0) return "Moderate";
    return "High";
}
static int tierForScore(double score) {
    if (score < 33.0) return 3;   // stable focus: start at the top tier
    if (score < 66.0) return 2;
    return 1;                     // fragmented focus: brief, low-distraction start
}
static int sessionSecondsForTier(int tier) { return tier == 1 ? 90 : (tier == 2 ? 150 : 240); }

// ------------------------------------------------------------ persistence
// All storage lives in the SQLite database; see database.h for the tables.
#include "database.h"

// Current tier for a game = result of its latest session since the most recent
// diagnostic, otherwise the tier prescribed by that diagnostic.
static int currentTier(const string& game, const vector<Diag>& diags, const vector<Sess>& sess) {
    if (diags.empty()) return 1;
    const Diag& d = diags.back();
    int tier = d.tier;
    for (const Sess& s : sess)
        if (s.game == game && s.ts >= d.ts) tier = s.tierAfter;
    return tier;
}

// --------------------------------------------- attention severity calculator
// Input: one event per line.
//   GO <rt_ms> | GOMISS | NOGO_OK | NOGO_ERR | EARLY | VHIT <rt_ms> | VMISS
static Diag scoreDiagnostic(const string& body) {
    vector<double> goRt, vRt;
    int goMiss = 0, nogoOk = 0, nogoErr = 0, early = 0, vMiss = 0;
    istringstream in(body);
    string line;
    while (getline(in, line)) {
        line = trim(line);
        if (line.empty()) continue;
        auto p = split(line, ' ');
        const string& k = p[0];
        double v = p.size() > 1 ? atof(p[1].c_str()) : 0;
        if (k == "GO") goRt.push_back(v);
        else if (k == "GOMISS") goMiss++;
        else if (k == "NOGO_OK") nogoOk++;
        else if (k == "NOGO_ERR") nogoErr++;
        else if (k == "EARLY") early++;
        else if (k == "VHIT") vRt.push_back(v);
        else if (k == "VMISS") vMiss++;
    }
    Diag d;
    double mean, sd;
    meanSd(goRt, mean, sd);
    d.meanRt = mean;
    d.cv = mean > 0 ? sd / mean : 0.6;

    // 1) Reaction consistency: variability of response time (70%) + overall speed (30%)
    double cvScore = clamp01((d.cv - 0.12) / (0.40 - 0.12));
    double speedScore = clamp01((mean - 250.0) / (600.0 - 250.0));
    double goN = goRt.size() + goMiss;
    double lapse = goN > 0 ? goMiss / goN : 0;
    if (goRt.empty()) { cvScore = 1; speedScore = 1; }
    d.cons = 100.0 * clamp01(0.62 * cvScore + 0.23 * speedScore + 0.15 * clamp01(lapse / 0.4));

    // 2) Impulse control: errors of commission + premature presses
    double nogoN = nogoOk + nogoErr;
    double comm = nogoN > 0 ? nogoErr / nogoN : 0;
    double earlyRate = (goN + nogoN) > 0 ? early / (goN + nogoN) : 0;
    d.imp = 100.0 * clamp01(0.75 * clamp01(comm / 0.6) + 0.25 * clamp01(earlyRate / 0.4));

    // 3) Sustained vigilance: missed targets + slow detection
    double vN = vRt.size() + vMiss;
    double missRate = vN > 0 ? vMiss / vN : 1;
    double vm, vsd;
    meanSd(vRt, vm, vsd);
    double slow = vRt.empty() ? 1 : clamp01((vm - 350.0) / (1100.0 - 350.0));
    d.vig = 100.0 * clamp01(0.65 * clamp01(missRate / 0.6) + 0.35 * slow);

    d.score = 0.35 * d.cons + 0.30 * d.imp + 0.35 * d.vig;
    d.ts = (long)time(nullptr);
    d.tier = tierForScore(d.score);
    return d;
}

static string diagJson(const Diag& d) {
    ostringstream o;
    o << "{\"ts\":" << d.ts << ",\"score\":" << num(d.score) << ",\"category\":\"" << categoryFor(d.score)
      << "\",\"consistency\":" << num(d.cons) << ",\"impulse\":" << num(d.imp) << ",\"vigilance\":" << num(d.vig)
      << ",\"meanRt\":" << num(d.meanRt, 0) << ",\"cv\":" << num(d.cv, 3) << ",\"tier\":" << d.tier
      << ",\"sessionSeconds\":" << sessionSecondsForTier(d.tier) << "}";
    return o.str();
}

// ------------------------------------------- adaptive difficulty engine
static string paramsJson(const string& game, int tier) {
    int t = max(1, min(3, tier)) - 1;
    ostringstream o;
    if (game == "tracking") {
        int balls[3] = {5, 7, 9}, targets[3] = {2, 2, 3}, speed[3] = {110, 150, 195}, sec[3] = {5, 6, 7};
        o << "{\"balls\":" << balls[t] << ",\"targets\":" << targets[t] << ",\"speed\":" << speed[t]
          << ",\"trackSec\":" << sec[t] << "}";
    } else if (game == "filter") {
        int side[3] = {4, 5, 6};
        double noise[3] = {0.05, 0.25, 0.5};
        o << "{\"side\":" << side[t] << ",\"noise\":" << noise[t] << "}";
    } else if (game == "recall") {
        int start[3] = {3, 4, 5}, side[3] = {2, 3, 3}, show[3] = {800, 650, 500};
        o << "{\"start\":" << start[t] << ",\"side\":" << side[t] << ",\"showMs\":" << show[t] << "}";
    } else {
        int isi[3] = {1000, 800, 620}, stim[3] = {900, 720, 560};
        double nogo[3] = {0.2, 0.3, 0.4};
        o << "{\"isi\":" << isi[t] << ",\"stimMs\":" << stim[t] << ",\"nogo\":" << nogo[t] << "}";
    }
    return o.str();
}

// Session evaluation: focus score + promotion / demotion with stability thresholds.
static Sess evaluateSession(const map<string, string>& kv, int tierBefore) {
    Sess s;
    auto get = [&](const string& k) { auto it = kv.find(k); return it == kv.end() ? string() : it->second; };
    s.ts = (long)time(nullptr);
    s.game = get("game");
    s.tier = tierBefore;
    s.duration = atoi(get("duration").c_str());
    s.correct = atoi(get("correct").c_str());
    s.total = atoi(get("total").c_str());
    s.streak = atof(get("streak").c_str());
    vector<double> rts;
    for (auto& x : split(get("rts"), ',')) if (!x.empty()) rts.push_back(atof(x.c_str()));
    double mean, sd;
    meanSd(rts, mean, sd);
    s.meanRt = mean;
    s.cv = mean > 0 ? sd / mean : 0;
    double acc = s.total > 0 ? (double)s.correct / s.total : 0;
    double stability = 1.0 - clamp01(s.cv / 0.6);
    double sustain = s.duration > 0 ? clamp01(s.streak / s.duration) : 0;
    s.focus = 100.0 * (0.6 * acc + 0.2 * stability + 0.2 * sustain);
    if (rts.size() < 3) s.focus = 100.0 * (0.75 * acc + 0.25 * sustain);

    s.tierAfter = tierBefore;
    bool stable = rts.size() < 3 || s.cv <= 0.35;
    if (s.total >= 8 && acc >= 0.85 && stable) s.tierAfter = min(3, tierBefore + 1);
    else if (s.total >= 6 && acc < 0.55) s.tierAfter = max(1, tierBefore - 1);
    return s;
}

static string progressJson(long long uid) {
    auto diags = dbDiags(uid);
    auto sess = dbSessions(uid);
    ostringstream o;
    o << "{\"hasDiagnostic\":" << (diags.empty() ? "false" : "true");
    o << ",\"diagnostic\":" << (diags.empty() ? "null" : diagJson(diags.back()));
    o << ",\"profile\":" << dbProfileJson(uid);
    long prev = dbPreviousLogin(uid);
    o << ",\"lastLogin\":" << (prev ? to_string(prev) : string("null"));
    o << ",\"diagnostics\":[";
    for (size_t i = 0; i < diags.size(); i++) {
        if (i) o << ",";
        o << "{\"ts\":" << diags[i].ts << ",\"score\":" << num(diags[i].score) << ",\"category\":\""
          << categoryFor(diags[i].score) << "\"}";
    }
    o << "],\"tiers\":{";
    for (int g = 0; g < 4; g++) {
        if (g) o << ",";
        o << "\"" << GAMES[g] << "\":" << currentTier(GAMES[g], diags, sess);
    }
    o << "},\"params\":{";
    for (int g = 0; g < 4; g++) {
        if (g) o << ",";
        o << "\"" << GAMES[g] << "\":" << paramsJson(GAMES[g], currentTier(GAMES[g], diags, sess));
    }
    int baseTier = diags.empty() ? 1 : diags.back().tier;
    o << "},\"sessionSeconds\":" << sessionSecondsForTier(baseTier) << ",\"sessions\":[";
    size_t from = sess.size() > 300 ? sess.size() - 300 : 0;
    for (size_t i = from; i < sess.size(); i++) {
        const Sess& s = sess[i];
        if (i > from) o << ",";
        o << "{\"ts\":" << s.ts << ",\"game\":\""  << s.game << "\",\"tier\":" << s.tier << ",\"tierAfter\":"
          << s.tierAfter << ",\"duration\":" << s.duration << ",\"accuracy\":"
          << num(s.total ? 100.0 * s.correct / s.total : 0) << ",\"focus\":" << num(s.focus) << ",\"streak\":"
          << num(s.streak) << ",\"meanRt\":" << num(s.meanRt, 0) << "}";
    }
    o << "]}";
    return o.str();
}

static map<string, string> parseKv(const string& body) {
    map<string, string> kv;
    istringstream in(body);
    string line;
    while (getline(in, line)) {
        line = trim(line);
        size_t e = line.find('=');
        if (e == string::npos) continue;
        kv[line.substr(0, e)] = line.substr(e + 1);
    }
    return kv;
}

// ----------------------------------------------------------- HTTP plumbing
struct Resp { int code = 200; string type = "application/json"; string body; string cookie; };

// ------------------------------------------------------------ local accounts
// Passwords: PBKDF2-HMAC-SHA256 (Windows CNG), 120k iterations, random 16-byte salt.
// Sessions: random 256-bit token in an HttpOnly, SameSite=Strict cookie, held in memory.
static map<string, string> g_tokens;                  // token -> username
static map<string, pair<int, long>> g_fails;          // username -> (failures, locked-until)

static string toHex(const unsigned char* p, size_t n) {
    static const char* d = "0123456789abcdef";
    string s;
    for (size_t i = 0; i < n; i++) { s += d[p[i] >> 4]; s += d[p[i] & 15]; }
    return s;
}
static string randomHex(size_t bytes) {
    vector<unsigned char> b(bytes);
    BCryptGenRandom(nullptr, b.data(), (ULONG)bytes, BCRYPT_USE_SYSTEM_PREFERRED_RNG);
    return toHex(b.data(), bytes);
}
static string hashPassword(const string& pw, const string& saltHex) {
    BCRYPT_ALG_HANDLE h = nullptr;
    if (BCryptOpenAlgorithmProvider(&h, BCRYPT_SHA256_ALGORITHM, nullptr, BCRYPT_ALG_HANDLE_HMAC_FLAG) != 0) return "";
    unsigned char out[32];
    NTSTATUS st = BCryptDeriveKeyPBKDF2(h, (PUCHAR)pw.data(), (ULONG)pw.size(), (PUCHAR)saltHex.data(),
                                        (ULONG)saltHex.size(), 120000, out, sizeof out, 0);
    BCryptCloseAlgorithmProvider(h, 0);
    return st == 0 ? toHex(out, sizeof out) : "";
}
static bool sameString(const string& a, const string& b) {  // constant-time compare
    if (a.size() != b.size()) return false;
    unsigned char d = 0;
    for (size_t i = 0; i < a.size(); i++) d |= (unsigned char)(a[i] ^ b[i]);
    return d == 0;
}
static bool validUser(const string& u) {
    if (u.size() < 3 || u.size() > 20) return false;
    for (char c : u) if (!((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '_')) return false;
    return true;
}
static Resp errorResp(int code, const string& msg) {
    Resp r;
    r.code = code;
    r.body = "{\"error\":\"" + msg + "\"}";
    return r;
}
static Resp startSession(const string& user) {
    Resp r;
    string tok = randomHex(32);
    g_tokens[tok] = user;
    r.cookie = "fl_session=" + tok + "; Path=/; HttpOnly; SameSite=Strict; Max-Age=2592000";
    r.body = "{\"user\":\"" + user + "\"}";
    return r;
}

static string mimeFor(const string& path) {
    auto ends = [&](const char* e) {
        string s(e);
        return path.size() >= s.size() && path.compare(path.size() - s.size(), s.size(), s) == 0;
    };
    if (ends(".html")) return "text/html; charset=utf-8";
    if (ends(".css")) return "text/css; charset=utf-8";
    if (ends(".js")) return "text/javascript; charset=utf-8";
    if (ends(".svg")) return "image/svg+xml";
    if (ends(".woff2")) return "font/woff2";
    if (ends(".json")) return "application/json";
    return "application/octet-stream";
}

static Resp route(const string& method, const string& path, const string& body, const string& token) {
    Resp r;
    lock_guard<mutex> g(g_lock);

    string user;
    { auto it = g_tokens.find(token); if (!token.empty() && it != g_tokens.end()) user = it->second; }

    // ---- public account endpoints
    if (method == "GET" && path == "/api/me") {
        r.body = user.empty() ? "{\"user\":null}" : "{\"user\":\"" + user + "\"}";
        return r;
    }
    if (method == "POST" && path == "/api/register") {
        auto kv = parseKv(body);
        string name = kv["username"], pw = kv["password"];
        for (char& c : name) c = (char)tolower((unsigned char)c);
        if (!validUser(name)) return errorResp(400, "Username must be 3 to 20 letters, numbers or underscores.");
        if (pw.size() < 8) return errorResp(400, "Password must be at least 8 characters.");
        if (pw.size() > 64) return errorResp(400, "Password must be 64 characters or fewer.");
        User existing;
        if (dbGetUser(name, existing)) return errorResp(409, "That username is taken.");
        string salt = randomHex(16), hash = hashPassword(pw, salt);
        if (hash.empty()) return errorResp(500, "Could not secure the password.");
        long long uid = dbAddUser(name, salt, hash);
        if (!uid) return errorResp(409, "That username is taken.");
        dbLogEvent(uid, name, "register");
        return startSession(name);
    }
    if (method == "POST" && path == "/api/login") {
        auto kv = parseKv(body);
        string name = kv["username"], pw = kv["password"];
        for (char& c : name) c = (char)tolower((unsigned char)c);
        long now = (long)time(nullptr);
        auto& fail = g_fails[name];
        if (fail.second > now) return errorResp(429, "Too many attempts. Wait a few seconds and try again.");
        User u;
        if (dbGetUser(name, u) && sameString(u.hash, hashPassword(pw, u.salt))) {
            fail = {0, 0};
            dbLogEvent(u.id, u.name, "login");
            return startSession(u.name);
        }
        dbLogEvent(u.id, name.substr(0, 40), "login_failed");
        if (++fail.first >= 5) { fail = {0, now + 30}; }
        return errorResp(401, "Wrong username or password.");
    }
    if (method == "POST" && path == "/api/logout") {
        User u;
        if (!user.empty() && dbGetUser(user, u)) dbLogEvent(u.id, u.name, "logout");
        g_tokens.erase(token);
        r.cookie = "fl_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0";
        r.body = "{\"ok\":true}";
        return r;
    }

    // ---- everything below needs a signed-in user
    if (path.rfind("/api/", 0) == 0 && user.empty()) return errorResp(401, "auth");
    User me;
    if (!user.empty() && !dbGetUser(user, me)) { g_tokens.erase(token); return errorResp(401, "auth"); }
    const long long uid = me.id;

    if (method == "POST" && path == "/api/delete-account") {
        auto kv = parseKv(body);
        if (!sameString(me.hash, hashPassword(kv["password"], me.salt))) return errorResp(401, "Wrong password.");
        dbDeleteUser(uid, me.name);
        for (auto it = g_tokens.begin(); it != g_tokens.end();) it = (it->second == user) ? g_tokens.erase(it) : next(it);
        r.cookie = "fl_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0";
        r.body = "{\"ok\":true}";
        return r;
    }

    if (method == "GET" && path == "/api/progress") {
        r.body = progressJson(uid);
    } else if (method == "POST" && path == "/api/diagnostic") {
        Diag d = scoreDiagnostic(body);
        dbAddDiag(uid, d);
        r.body = diagJson(d);
    } else if (method == "POST" && path == "/api/session") {
        auto kv = parseKv(body);
        string game = kv["game"];
        bool known = false;
        for (const char* gm : GAMES) if (game == gm) known = true;
        if (!known) return errorResp(400, "Unknown game.");
        auto diags = dbDiags(uid);
        auto sess = dbSessions(uid);
        Sess s = evaluateSession(kv, currentTier(game, diags, sess));
        if (!dbAddSession(uid, s)) return errorResp(500, "Could not save the session.");
        ostringstream o;
        o << "{\"focus\":" << num(s.focus) << ",\"accuracy\":" << num(s.total ? 100.0 * s.correct / s.total : 0)
          << ",\"tierBefore\":" << s.tier << ",\"tierAfter\":" << s.tierAfter << ",\"streak\":" << num(s.streak)
          << ",\"meanRt\":" << num(s.meanRt, 0) << ",\"playedAt\":" << s.ts << "}";
        r.body = o.str();
    } else if (method == "POST" && path == "/api/reset") {
        dbEraseProgress(uid);
        r.body = "{\"ok\":true}";
    } else if (method == "POST" && path == "/api/profile") {
        if (!dbSaveProfile(uid, parseKv(body))) return errorResp(400, "Please answer every question.");
        r.body = "{\"ok\":true}";
    } else if (method == "GET") {
        string p = path.substr(0, path.find('?'));
        if (p == "/") p = "/index.html";
        if (p.find("..") != string::npos || p.find('\\') != string::npos) { r.code = 400; r.body = "bad path"; return r; }
        ifstream f("web" + p, ios::binary);
        if (!f) { r.code = 404; r.type = "text/plain"; r.body = "not found"; return r; }
        stringstream ss;
        ss << f.rdbuf();
        r.body = ss.str();
        r.type = mimeFor(p);
    } else {
        r.code = 404;
        r.body = "{\"error\":\"not found\"}";
    }
    return r;
}

static void handle(SOCKET c) {
    DWORD tmo = 5000;
    setsockopt(c, SOL_SOCKET, SO_RCVTIMEO, (const char*)&tmo, sizeof tmo);
    string req;
    char buf[8192];
    size_t headerEnd = string::npos;
    while (headerEnd == string::npos) {
        int n = recv(c, buf, sizeof buf, 0);
        if (n <= 0) { closesocket(c); return; }
        req.append(buf, n);
        headerEnd = req.find("\r\n\r\n");
        if (req.size() > (1 << 20)) { closesocket(c); return; }
    }
    string head = req.substr(0, headerEnd);
    size_t clen = 0;
    {
        string low = head;
        for (char& ch : low) ch = (char)tolower((unsigned char)ch);
        size_t p = low.find("content-length:");
        if (p != string::npos) clen = (size_t)atol(low.c_str() + p + 15);
    }
    string body = req.substr(headerEnd + 4);
    while (body.size() < clen) {
        int n = recv(c, buf, sizeof buf, 0);
        if (n <= 0) break;
        body.append(buf, n);
    }
    istringstream rl(head);
    string method, path;
    rl >> method >> path;
    string token;
    {
        string low = head;
        for (char& ch : low) ch = (char)tolower((unsigned char)ch);
        size_t p = low.find("fl_session=");
        if (p != string::npos) {
            size_t e = head.find_first_of(";\r\n ", p);
            token = head.substr(p + 11, e == string::npos ? string::npos : e - p - 11);
        }
    }
    Resp r = route(method, path, body, token);
    const char* status = "200 OK";
    switch (r.code) {
        case 400: status = "400 Bad Request"; break;
        case 401: status = "401 Unauthorized"; break;
        case 404: status = "404 Not Found"; break;
        case 409: status = "409 Conflict"; break;
        case 429: status = "429 Too Many Requests"; break;
        case 500: status = "500 Internal Server Error"; break;
    }
    ostringstream out;
    out << "HTTP/1.1 " << status << "\r\nContent-Type: " << r.type << "\r\nContent-Length: " << r.body.size()
        << "\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\n";
    if (!r.cookie.empty()) out << "Set-Cookie: " << r.cookie << "\r\n";
    out << "Connection: close\r\n\r\n";
    string hdr = out.str();
    send(c, hdr.data(), (int)hdr.size(), 0);
    size_t off = 0;
    while (off < r.body.size()) {
        int n = send(c, r.body.data() + off, (int)(r.body.size() - off), 0);
        if (n <= 0) break;
        off += n;
    }
    shutdown(c, SD_SEND);
    closesocket(c);
}

int main(int argc, char** argv) {
    // Always keep the data next to the program, no matter where it was launched from,
    // so accounts and progress can never end up in a different folder.
    {
        char exe[MAX_PATH];
        DWORD n = GetModuleFileNameA(nullptr, exe, MAX_PATH);
        if (n > 0 && n < MAX_PATH) {
            string p(exe, n);
            size_t cut = p.find_last_of("\\/");
            if (cut != string::npos) _chdir(p.substr(0, cut).c_str());
        }
    }
    if (!dbOpen()) { printf("Could not open the database.\n"); return 1; }
    WSADATA w;
    if (WSAStartup(MAKEWORD(2, 2), &w) != 0) return 1;
    SOCKET s = socket(AF_INET, SOCK_STREAM, 0);
    int yes = 1;
    setsockopt(s, SOL_SOCKET, SO_EXCLUSIVEADDRUSE, (const char*)&yes, sizeof yes);
    sockaddr_in a{};
    a.sin_family = AF_INET;
    a.sin_port = htons(PORT);
    a.sin_addr.s_addr = htonl(INADDR_LOOPBACK);  // local only: no network exposure
    if (bind(s, (sockaddr*)&a, sizeof a) != 0 || listen(s, 16) != 0) {
        printf("Could not listen on port %d (already running?)\n", PORT);
        return 1;
    }
    printf("Focus Lab running at http://127.0.0.1:%d  (Ctrl+C to stop)\n", PORT);
    bool open = !(argc > 1 && string(argv[1]) == "--no-open");
    if (open) system("start \"\" http://127.0.0.1:8787");
    for (;;) {
        SOCKET c = accept(s, nullptr, nullptr);
        if (c == INVALID_SOCKET) continue;
        thread(handle, c).detach();
    }
}
