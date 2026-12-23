// database.h - Focus Lab storage layer (SQLite).
//
// Everything the app remembers lives in ONE file: data/focuslab.db
//
//   users           one row per account (name + salted password hash)
//   profiles        the habit questionnaire answers, one row per user
//   assessments     every attention assessment, with the exact time it was taken
//   game_sessions   every game played, with the exact time it finished
//   login_events    every register / login / failed login / logout, with time
//
// All times are stored as unix seconds in UTC. The browser turns them into the
// user's local date and time, so nothing is lost or ambiguous.
//
// Every query uses prepared statements (values are bound, never pasted into the
// SQL text), so a username like  x'; DROP TABLE users;--  is just a strange name.

#pragma once
#include <cstdio>
#include <ctime>
#include <fstream>
#include <map>
#include <string>
#include <vector>
#include "third_party/sqlite/sqlite3.h"

static sqlite3* g_db = nullptr;

// ---------------------------------------------------------------- small helpers
class Stmt {
    sqlite3_stmt* s = nullptr;
public:
    explicit Stmt(const char* sql) {
        if (sqlite3_prepare_v2(g_db, sql, -1, &s, nullptr) != SQLITE_OK) {
            fprintf(stderr, "SQL problem: %s\n  in: %s\n", sqlite3_errmsg(g_db), sql);
            s = nullptr;
        }
    }
    ~Stmt() { if (s) sqlite3_finalize(s); }
    Stmt(const Stmt&) = delete;
    Stmt& operator=(const Stmt&) = delete;

    Stmt& num(int i, long long v) { if (s) sqlite3_bind_int64(s, i, v); return *this; }
    Stmt& real(int i, double v) { if (s) sqlite3_bind_double(s, i, v); return *this; }
    Stmt& text(int i, const std::string& v) {
        if (s) sqlite3_bind_text(s, i, v.c_str(), (int)v.size(), SQLITE_TRANSIENT);
        return *this;
    }
    Stmt& null(int i) { if (s) sqlite3_bind_null(s, i); return *this; }

    bool row() { return s && sqlite3_step(s) == SQLITE_ROW; }   // next result row?
    bool done() { return s && sqlite3_step(s) == SQLITE_DONE; } // finished a write?

    long long i(int c) { return sqlite3_column_int64(s, c); }
    double d(int c) { return sqlite3_column_double(s, c); }
    std::string t(int c) {
        const unsigned char* p = sqlite3_column_text(s, c);
        return p ? std::string((const char*)p) : std::string();
    }
    bool isNull(int c) { return sqlite3_column_type(s, c) == SQLITE_NULL; }
};

static bool dbExec(const char* sql) {
    char* err = nullptr;
    if (sqlite3_exec(g_db, sql, nullptr, nullptr, &err) != SQLITE_OK) {
        fprintf(stderr, "SQL problem: %s\n", err ? err : "?");
        sqlite3_free(err);
        return false;
    }
    return true;
}

// Groups several writes so they all succeed or none do.
struct Transaction {
    bool open = true;
    Transaction() { dbExec("BEGIN IMMEDIATE"); }
    void commit() { if (open) { dbExec("COMMIT"); open = false; } }
    ~Transaction() { if (open) dbExec("ROLLBACK"); }
};

// ------------------------------------------------------------------ the records
struct User { long long id = 0; std::string name, salt, hash; long ts = 0; };

// Questionnaire columns and the range each answer must fall in.
struct ProfKey { const char* key; int lo, hi; };
static const ProfKey PROF_KEYS[] = {
    {"study_hours", 0, 16}, {"phone_hours", 0, 16}, {"pickups", 0, 300}, {"social_hours", 0, 12},
    {"sleep_hours", 3, 12}, {"phone_study", 1, 5},  {"drift", 1, 5},     {"notify", 1, 5}, {"exercise", 0, 7}};

// ------------------------------------------------------------------- the schema
static const int SCHEMA_VERSION = 2;

static bool createSchema() {
    return dbExec(R"SQL(
CREATE TABLE IF NOT EXISTS meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
    user_id        INTEGER PRIMARY KEY AUTOINCREMENT,
    username       TEXT    NOT NULL UNIQUE COLLATE NOCASE,
    password_salt  TEXT    NOT NULL,     -- random value, different for every user
    password_hash  TEXT    NOT NULL,     -- PBKDF2(password, salt); the password itself is never stored
    created_at     INTEGER NOT NULL      -- unix seconds, UTC
);

CREATE TABLE IF NOT EXISTS profiles (
    user_id      INTEGER PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
    study_hours  INTEGER NOT NULL CHECK (study_hours  BETWEEN 0 AND 16),
    phone_hours  INTEGER NOT NULL CHECK (phone_hours  BETWEEN 0 AND 16),
    pickups      INTEGER NOT NULL CHECK (pickups      BETWEEN 0 AND 300),
    social_hours INTEGER NOT NULL CHECK (social_hours BETWEEN 0 AND 12),
    sleep_hours  INTEGER NOT NULL CHECK (sleep_hours  BETWEEN 3 AND 12),
    phone_study  INTEGER NOT NULL CHECK (phone_study  BETWEEN 1 AND 5),
    drift        INTEGER NOT NULL CHECK (drift        BETWEEN 1 AND 5),
    notify       INTEGER NOT NULL CHECK (notify       BETWEEN 1 AND 5),
    exercise     INTEGER NOT NULL CHECK (exercise     BETWEEN 0 AND 7),
    updated_at   INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS assessments (
    assessment_id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    taken_at      INTEGER NOT NULL,      -- exact moment, unix seconds UTC
    score         REAL    NOT NULL,      -- 0 to 100, higher = more attention difficulty
    consistency   REAL    NOT NULL,
    impulse       REAL    NOT NULL,
    vigilance     REAL    NOT NULL,
    mean_rt_ms    REAL    NOT NULL,
    cv            REAL    NOT NULL,
    tier          INTEGER NOT NULL CHECK (tier BETWEEN 1 AND 3)
);
CREATE INDEX IF NOT EXISTS idx_assessments_user_time ON assessments(user_id, taken_at);

CREATE TABLE IF NOT EXISTS game_sessions (
    session_id      INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id         INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    game            TEXT    NOT NULL CHECK (game IN ('tracking','filter','recall','impulse')),
    played_at       INTEGER NOT NULL,    -- exact moment the game finished, unix seconds UTC
    tier_before     INTEGER NOT NULL CHECK (tier_before BETWEEN 1 AND 3),
    tier_after      INTEGER NOT NULL CHECK (tier_after  BETWEEN 1 AND 3),
    duration_sec    INTEGER NOT NULL CHECK (duration_sec >= 0),
    correct         INTEGER NOT NULL CHECK (correct >= 0),
    total           INTEGER NOT NULL CHECK (total >= 0),
    mean_rt_ms      REAL    NOT NULL,
    cv              REAL    NOT NULL,
    best_streak_sec REAL    NOT NULL,
    focus_score     REAL    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user_time ON game_sessions(user_id, played_at);
CREATE INDEX IF NOT EXISTS idx_sessions_user_game ON game_sessions(user_id, game, played_at);

CREATE TABLE IF NOT EXISTS login_events (
    event_id   INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
    username   TEXT    NOT NULL,         -- kept so failed attempts for unknown names are recorded too
    event_type TEXT    NOT NULL CHECK (event_type IN ('register','login','login_failed','logout')),
    at         INTEGER NOT NULL          -- exact moment, unix seconds UTC
);
CREATE INDEX IF NOT EXISTS idx_login_user_time ON login_events(user_id, at);
)SQL");
}

// ----------------------------------------------- one-time import of the old CSV files
// Earlier versions kept data/users.csv plus a folder of CSV files per user.
// On first start with the new database those are copied in, then the old files are
// MOVED (not deleted) to data/legacy_csv_backup/ so nothing can be lost.
static void migrateLegacyCsv() {
    { Stmt q("SELECT value FROM meta WHERE key='legacy_csv_imported'"); if (q.row()) return; }

    std::ifstream uf("data/users.csv");
    int users = 0, assess = 0, sess = 0;
    if (uf) {
        Transaction tx;
        std::string line;
        while (std::getline(uf, line)) {
            auto p = split(trim(line), ',');
            if (p.size() < 4 || p[0].empty()) continue;
            Stmt ins("INSERT OR IGNORE INTO users(username,password_salt,password_hash,created_at) VALUES(?,?,?,?)");
            ins.text(1, p[0]).text(2, p[1]).text(3, p[2]).num(4, atol(p[3].c_str()));
            if (!ins.done()) continue;
            long long uid = 0;
            { Stmt f("SELECT user_id FROM users WHERE username=?"); f.text(1, p[0]); if (f.row()) uid = f.i(0); }
            if (!uid) continue;
            users++;
            const std::string dir = "data/users/" + p[0];

            std::ifstream pf(dir + "/profile.txt");
            std::map<std::string, int> kv;
            std::string l2;
            while (pf && std::getline(pf, l2)) {
                size_t e = l2.find('=');
                if (e != std::string::npos) kv[l2.substr(0, e)] = atoi(trim(l2.substr(e + 1)).c_str());
            }
            bool all = !kv.empty();
            for (auto& k : PROF_KEYS) if (!kv.count(k.key) || kv[k.key] < k.lo || kv[k.key] > k.hi) all = false;
            if (all) {
                Stmt pr("INSERT OR REPLACE INTO profiles(user_id,study_hours,phone_hours,pickups,social_hours,"
                        "sleep_hours,phone_study,drift,notify,exercise,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)");
                pr.num(1, uid);
                int c = 2;
                for (auto& k : PROF_KEYS) pr.num(c++, kv[k.key]);
                pr.num(c, kv.count("ts") ? kv["ts"] : (int)time(nullptr));
                pr.done();
            }

            std::ifstream df(dir + "/diagnostics.csv");
            while (df && std::getline(df, l2)) {
                auto d = split(trim(l2), ',');
                if (d.size() < 8) continue;
                Stmt a("INSERT INTO assessments(user_id,taken_at,score,consistency,impulse,vigilance,mean_rt_ms,cv,tier)"
                       " VALUES(?,?,?,?,?,?,?,?,?)");
                a.num(1, uid).num(2, atol(d[0].c_str())).real(3, atof(d[1].c_str())).real(4, atof(d[2].c_str()))
                 .real(5, atof(d[3].c_str())).real(6, atof(d[4].c_str())).real(7, atof(d[5].c_str()))
                 .real(8, atof(d[6].c_str())).num(9, atoi(d[7].c_str()));
                if (a.done()) assess++;
            }
            std::ifstream sf(dir + "/sessions.csv");
            while (sf && std::getline(sf, l2)) {
                auto s = split(trim(l2), ',');
                if (s.size() < 11) continue;
                Stmt g("INSERT INTO game_sessions(user_id,game,played_at,tier_before,tier_after,duration_sec,correct,"
                       "total,mean_rt_ms,cv,best_streak_sec,focus_score) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)");
                g.num(1, uid).text(2, s[1]).num(3, atol(s[0].c_str())).num(4, atoi(s[2].c_str()))
                 .num(5, atoi(s[3].c_str())).num(6, atoi(s[4].c_str())).num(7, atoi(s[5].c_str()))
                 .num(8, atoi(s[6].c_str())).real(9, atof(s[7].c_str())).real(10, atof(s[8].c_str()))
                 .real(11, atof(s[9].c_str())).real(12, atof(s[10].c_str()));
                if (g.done()) sess++;
            }
        }
        { Stmt m("INSERT OR REPLACE INTO meta(key,value) VALUES('legacy_csv_imported','1')"); m.done(); }
        tx.commit();
        uf.close();  // Windows cannot move a file that is still open
        _mkdir("data/legacy_csv_backup");
        rename("data/users.csv", "data/legacy_csv_backup/users.csv");
        rename("data/users", "data/legacy_csv_backup/users");
        printf("Imported old CSV data: %d accounts, %d assessments, %d game sessions (backup kept in data/legacy_csv_backup)\n",
               users, assess, sess);
        fflush(stdout);
    } else {
        Stmt m("INSERT OR REPLACE INTO meta(key,value) VALUES('legacy_csv_imported','1')");
        m.done();
    }
}

static bool dbOpen() {
    _mkdir("data");
    if (sqlite3_open("data/focuslab.db", &g_db) != SQLITE_OK) {
        fprintf(stderr, "Could not open the database: %s\n", sqlite3_errmsg(g_db));
        return false;
    }
    sqlite3_busy_timeout(g_db, 5000);
    dbExec("PRAGMA foreign_keys = ON");     // enforce links between tables
    dbExec("PRAGMA journal_mode = WAL");    // readers never block the writer; survives a crash
    dbExec("PRAGMA synchronous = NORMAL");
    if (!createSchema()) return false;
    { Stmt m("INSERT OR IGNORE INTO meta(key,value) VALUES('schema_version',?)"); m.text(1, std::to_string(SCHEMA_VERSION)); m.done(); }
    migrateLegacyCsv();
    return true;
}

// ---------------------------------------------------------------------- users
static bool dbGetUser(const std::string& name, User& u) {
    Stmt q("SELECT user_id,username,password_salt,password_hash,created_at FROM users WHERE username=?");
    q.text(1, name);
    if (!q.row()) return false;
    u.id = q.i(0); u.name = q.t(1); u.salt = q.t(2); u.hash = q.t(3); u.ts = (long)q.i(4);
    return true;
}
static long long dbAddUser(const std::string& name, const std::string& salt, const std::string& hash) {
    Stmt q("INSERT INTO users(username,password_salt,password_hash,created_at) VALUES(?,?,?,?)");
    q.text(1, name).text(2, salt).text(3, hash).num(4, (long long)time(nullptr));
    if (!q.done()) return 0;  // name already taken
    return sqlite3_last_insert_rowid(g_db);
}
static void dbLogEvent(long long uid, const std::string& name, const char* type) {
    Stmt q("INSERT INTO login_events(user_id,username,event_type,at) VALUES(?,?,?,?)");
    if (uid) q.num(1, uid); else q.null(1);
    q.text(2, name).text(3, type).num(4, (long long)time(nullptr));
    q.done();
}
// The login before the current one, so the app can say "last time you were here ...".
static long dbPreviousLogin(long long uid) {
    Stmt q("SELECT at FROM login_events WHERE user_id=? AND event_type IN ('login','register') "
           "ORDER BY at DESC, event_id DESC LIMIT 1 OFFSET 1");
    q.num(1, uid);
    return q.row() ? (long)q.i(0) : 0;
}
static void dbDeleteUser(long long uid, const std::string& name) {
    Transaction tx;
    { Stmt q("DELETE FROM login_events WHERE username=?"); q.text(1, name); q.done(); }
    { Stmt q("DELETE FROM users WHERE user_id=?"); q.num(1, uid); q.done(); }  // cascades to the other tables
    tx.commit();
}
static void dbEraseProgress(long long uid) {
    Transaction tx;
    { Stmt q("DELETE FROM profiles WHERE user_id=?");      q.num(1, uid); q.done(); }
    { Stmt q("DELETE FROM assessments WHERE user_id=?");   q.num(1, uid); q.done(); }
    { Stmt q("DELETE FROM game_sessions WHERE user_id=?"); q.num(1, uid); q.done(); }
    tx.commit();
}

// ---------------------------------------------------- assessments and game sessions
static std::vector<Diag> dbDiags(long long uid) {
    std::vector<Diag> out;
    Stmt q("SELECT taken_at,score,consistency,impulse,vigilance,mean_rt_ms,cv,tier FROM assessments "
           "WHERE user_id=? ORDER BY taken_at, assessment_id");
    q.num(1, uid);
    while (q.row()) {
        Diag d;
        d.ts = (long)q.i(0); d.score = q.d(1); d.cons = q.d(2); d.imp = q.d(3);
        d.vig = q.d(4); d.meanRt = q.d(5); d.cv = q.d(6); d.tier = (int)q.i(7);
        out.push_back(d);
    }
    return out;
}
static void dbAddDiag(long long uid, const Diag& d) {
    Stmt q("INSERT INTO assessments(user_id,taken_at,score,consistency,impulse,vigilance,mean_rt_ms,cv,tier) "
           "VALUES(?,?,?,?,?,?,?,?,?)");
    q.num(1, uid).num(2, d.ts).real(3, d.score).real(4, d.cons).real(5, d.imp).real(6, d.vig)
     .real(7, d.meanRt).real(8, d.cv).num(9, d.tier);
    q.done();
}
static std::vector<Sess> dbSessions(long long uid) {
    std::vector<Sess> out;
    Stmt q("SELECT played_at,game,tier_before,tier_after,duration_sec,correct,total,mean_rt_ms,cv,best_streak_sec,"
           "focus_score FROM game_sessions WHERE user_id=? ORDER BY played_at, session_id");
    q.num(1, uid);
    while (q.row()) {
        Sess s;
        s.ts = (long)q.i(0); s.game = q.t(1); s.tier = (int)q.i(2); s.tierAfter = (int)q.i(3);
        s.duration = (int)q.i(4); s.correct = (int)q.i(5); s.total = (int)q.i(6); s.meanRt = q.d(7);
        s.cv = q.d(8); s.streak = q.d(9); s.focus = q.d(10);
        out.push_back(s);
    }
    return out;
}
static bool dbAddSession(long long uid, const Sess& s) {
    Stmt q("INSERT INTO game_sessions(user_id,game,played_at,tier_before,tier_after,duration_sec,correct,total,"
           "mean_rt_ms,cv,best_streak_sec,focus_score) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)");
    q.num(1, uid).text(2, s.game).num(3, s.ts).num(4, s.tier).num(5, s.tierAfter).num(6, s.duration)
     .num(7, s.correct).num(8, s.total).real(9, s.meanRt).real(10, s.cv).real(11, s.streak).real(12, s.focus);
    return q.done();
}

// -------------------------------------------------------------- questionnaire
static std::string dbProfileJson(long long uid) {
    Stmt q("SELECT study_hours,phone_hours,pickups,social_hours,sleep_hours,phone_study,drift,notify,exercise,"
           "updated_at FROM profiles WHERE user_id=?");
    q.num(1, uid);
    if (!q.row()) return "null";
    std::string o = "{";
    int c = 0;
    for (auto& k : PROF_KEYS) { o += std::string(c ? "," : "") + "\"" + k.key + "\":" + std::to_string(q.i(c)); c++; }
    o += ",\"ts\":" + std::to_string(q.i(c)) + "}";
    return o;
}
static bool dbSaveProfile(long long uid, const std::map<std::string, std::string>& kv) {
    int v[9], n = 0;
    for (auto& pk : PROF_KEYS) {
        auto it = kv.find(pk.key);
        if (it == kv.end() || it->second.empty() || it->second.size() > 3) return false;
        for (char ch : it->second) if (ch < '0' || ch > '9') return false;
        int x = atoi(it->second.c_str());
        if (x < pk.lo || x > pk.hi) return false;
        v[n++] = x;
    }
    Stmt q("INSERT INTO profiles(user_id,study_hours,phone_hours,pickups,social_hours,sleep_hours,phone_study,drift,"
           "notify,exercise,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?) "
           "ON CONFLICT(user_id) DO UPDATE SET study_hours=excluded.study_hours, phone_hours=excluded.phone_hours, "
           "pickups=excluded.pickups, social_hours=excluded.social_hours, sleep_hours=excluded.sleep_hours, "
           "phone_study=excluded.phone_study, drift=excluded.drift, notify=excluded.notify, "
           "exercise=excluded.exercise, updated_at=excluded.updated_at");
    q.num(1, uid);
    for (int i = 0; i < 9; i++) q.num(2 + i, v[i]);
    q.num(11, (long long)time(nullptr));
    return q.done();
}
