import React, { useEffect, useRef, useState } from "react";

/* ------------------------------------------------------------------ *
 *  Roommate Turn Tracker — single-file React app
 *  - Two independent rotations: Cooking + Water Bottle
 *  - Add / rename / remove / reorder roommates
 *  - Mark Done, Skip (Away), Swap, Undo, 10-entry history
 *  - Auto-saves to localStorage, "Copy Status for WhatsApp"
 *  Default export <App /> — drop into any React 17+ project.
 * ------------------------------------------------------------------ */

const STORAGE_KEY = "roommate-turn-tracker-v1";
const SHOW_HISTORY = 10; // entries shown in the log
const KEEP_HISTORY = 60; // entries stored (so undo keeps working)

const CHORES = {
  cooking: {
    key: "cooking",
    title: "Cooking Turn",
    short: "Cooking",
    emoji: "🍳",
    doneText: (who) => `${who} cooked`,
  },
  water: {
    key: "water",
    title: "Water Bottle Turn",
    short: "Water Bottle",
    emoji: "💧",
    doneText: (who) => `${who} brought Water Bottle`,
  },
};
const CHORE_KEYS = ["cooking", "water"];

/* ------------------------------ helpers ------------------------------ */

const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);

function defaultState() {
  const roommates = [1, 2, 3].map((n) => ({ id: uid(), name: `Roommate ${n}` }));
  const ids = roommates.map((r) => r.id);
  return { roommates, queues: { cooking: [...ids], water: [...ids] }, history: [] };
}

// Make a queue contain exactly the current roommates (drop removed, append new).
function normalize(queue, roommates) {
  const valid = new Set(roommates.map((r) => r.id));
  const seen = new Set();
  const out = [];
  (Array.isArray(queue) ? queue : []).forEach((id) => {
    if (valid.has(id) && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  });
  roommates.forEach((r) => {
    if (!seen.has(r.id)) out.push(r.id);
  });
  return out;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const p = JSON.parse(raw);
    const roommates = (Array.isArray(p.roommates) ? p.roommates : [])
      .filter((r) => r && typeof r.id === "string" && typeof r.name === "string")
      .map((r) => ({ id: r.id, name: r.name }));
    if (roommates.length === 0) return defaultState();
    return {
      roommates,
      queues: {
        cooking: normalize(p.queues && p.queues.cooking, roommates),
        water: normalize(p.queues && p.queues.water, roommates),
      },
      history: Array.isArray(p.history) ? p.history.slice(0, KEEP_HISTORY) : [],
    };
  } catch (e) {
    return defaultState();
  }
}

const fmtTime = (ts) =>
  new Date(ts).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

const fmtToday = () =>
  new Date().toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short" });

async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) {
    /* fall through to legacy path */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch (e) {
    return false;
  }
}

/* ------------------------------- icons ------------------------------- */

const ICONS = {
  cooking: (
    <>
      <path d="M4 11h16v5a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z" />
      <path d="M2 11h2M20 11h2" />
      <path d="M8 7.5c0-1.6 1-1.6 1-3.5M12 7.5c0-1.6 1-1.6 1-3.5M16 7.5c0-1.6 1-1.6 1-3.5" />
    </>
  ),
  water: (
    <>
      <path d="M9.5 2h5v3h-5z" />
      <path d="M8 5h8l1 3v12a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V8z" />
      <path d="M7 14c1.7-1.2 3.3-1.2 5 0s3.3 1.2 5 0" />
    </>
  ),
  check: <path d="M4 12.5l5 5L20 6.5" />,
  skip: (
    <>
      <path d="M5 4l10 8-10 8z" />
      <path d="M19 5v14" />
    </>
  ),
  swap: (
    <>
      <path d="M7 4L3 8l4 4M3 8h14" />
      <path d="M17 20l4-4-4-4M21 16H7" />
    </>
  ),
  undo: (
    <>
      <path d="M9 14L4 9l5-5" />
      <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
    </>
  ),
  up: <path d="M6 15l6-6 6 6" />,
  down: <path d="M6 9l6 6 6-6" />,
  trash: (
    <>
      <path d="M4 7h16M10 11v6M14 11v6" />
      <path d="M6 7l1 13h10l1-13M9 7V4h6v3" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  copy: (
    <>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V6a2 2 0 0 1 2-2h9" />
    </>
  ),
  home: (
    <>
      <path d="M3 11l9-8 9 8" />
      <path d="M5 10v10h14V10M10 20v-6h4v6" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" />
      <path d="M16 4.7a3.5 3.5 0 0 1 0 6.6M18 14.4c2 .7 3.5 2.6 3.5 5.6" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  send: <path d="M21 3L10 14M21 3l-7 18-4-7-7-4z" />,
};

function Icon({ name, size = 22, stroke = 2 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      style={{ flexShrink: 0 }}
    >
      {ICONS[name]}
    </svg>
  );
}

/* ----------------------------- turn card ----------------------------- */

function TurnCard({ chore, queue, nameOf, onDone, onSkip, onSwap }) {
  const c = CHORES[chore];
  const current = queue[0];
  const solo = queue.length < 2;

  return (
    <section className={`card card-${chore}`} aria-label={c.title}>
      <div className="card-head">
        <span className="badge">
          <Icon name={chore} size={30} stroke={1.8} />
        </span>
        <div className="card-title">{c.title}</div>
      </div>

      <div className="card-body">
        <div className="label">Up now</div>
        <div className="who" title={nameOf(current)}>
          {nameOf(current)}
        </div>

        {!solo && (
          <div className="queue" aria-label="Order after this turn">
            <span className="queue-label">Then</span>
            {queue.slice(1).map((id, i) => (
              <span className="chip" key={id}>
                <b>{i + 1}</b>
                {nameOf(id)}
              </span>
            ))}
          </div>
        )}

        <button className="btn btn-primary" onClick={onDone}>
          <Icon name="check" size={26} stroke={2.6} />
          Mark Done &amp; Pass Turn
        </button>

        <div className="row2">
          <button className="btn btn-ghost" onClick={onSkip} disabled={solo}>
            <Icon name="skip" size={20} />
            Skip (Away)
          </button>
          <label className={`swap ${solo ? "disabled" : ""}`}>
            <Icon name="swap" size={20} />
            <span>Swap with…</span>
            <select
              value=""
              disabled={solo}
              onChange={(e) => {
                if (e.target.value) onSwap(e.target.value);
              }}
              aria-label={`Swap ${c.short} turn with another roommate`}
            >
              <option value="">Swap with…</option>
              {queue.slice(1).map((id) => (
                <option key={id} value={id}>
                  {nameOf(id)}
                </option>
              ))}
            </select>
          </label>
        </div>
        {!solo && (
          <p className="hint">
            Skip keeps {nameOf(current)} next in line right after {nameOf(queue[1])}.
          </p>
        )}
      </div>
    </section>
  );
}

/* -------------------------------- app -------------------------------- */

export default function App() {
  const [app, setApp] = useState(loadState);
  const [newName, setNewName] = useState("");
  const [toast, setToast] = useState("");
  const toastTimer = useRef(null);

  // Auto-save everything.
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(app));
    } catch (e) {
      /* storage full / blocked — app still works in memory */
    }
  }, [app]);

  const showToast = (msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2200);
  };
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const nameOf = (id) => {
    const r = app.roommates.find((x) => x.id === id);
    return r ? r.name.trim() || "Unnamed" : "Someone";
  };

  /* ---- turn actions ---- */

  const pushEntry = (prev, chore, entry, nextQueue) => ({
    ...prev,
    queues: { ...prev.queues, [chore]: nextQueue },
    history: [{ id: uid(), chore, ts: Date.now(), prev: prev.queues[chore], ...entry }, ...prev.history].slice(
      0,
      KEEP_HISTORY
    ),
  });

  const markDone = (chore) =>
    setApp((prev) => {
      const q = prev.queues[chore];
      if (!q.length) return prev;
      const who = prev.roommates.find((r) => r.id === q[0]);
      return pushEntry(prev, chore, { type: "done", who: who ? who.name : "Someone" }, [...q.slice(1), q[0]]);
    });

  const skipTurn = (chore) =>
    setApp((prev) => {
      const q = prev.queues[chore];
      if (q.length < 2) return prev;
      const find = (id) => (prev.roommates.find((r) => r.id === id) || {}).name || "Someone";
      // Current person drops back ONE place: keeps their spot, next person goes first.
      return pushEntry(prev, chore, { type: "skip", who: find(q[0]), to: find(q[1]) }, [q[1], q[0], ...q.slice(2)]);
    });

  const swapTurn = (chore, withId) =>
    setApp((prev) => {
      const q = prev.queues[chore];
      const i = q.indexOf(withId);
      if (i < 1) return prev;
      const find = (id) => (prev.roommates.find((r) => r.id === id) || {}).name || "Someone";
      const next = [...q];
      [next[0], next[i]] = [next[i], next[0]];
      return pushEntry(prev, chore, { type: "swap", who: find(q[0]), to: find(withId) }, next);
    });

  const undo = (entryId) =>
    setApp((prev) => {
      const entry = prev.history.find((h) => h.id === entryId);
      if (!entry) return prev;
      // Only the newest entry of each chore can be undone safely.
      const latest = prev.history.find((h) => h.chore === entry.chore);
      if (!latest || latest.id !== entry.id) return prev;
      return {
        ...prev,
        queues: { ...prev.queues, [entry.chore]: normalize(entry.prev, prev.roommates) },
        history: prev.history.filter((h) => h.id !== entryId),
      };
    });

  /* ---- roommate actions ---- */

  const addRoommate = () => {
    const name = newName.trim();
    if (!name) return;
    const id = uid();
    setApp((prev) => ({
      ...prev,
      roommates: [...prev.roommates, { id, name }],
      queues: {
        cooking: [...prev.queues.cooking, id],
        water: [...prev.queues.water, id],
      },
    }));
    setNewName("");
  };

  const renameRoommate = (id, name) =>
    setApp((prev) => ({
      ...prev,
      roommates: prev.roommates.map((r) => (r.id === id ? { ...r, name } : r)),
    }));

  const removeRoommate = (id) =>
    setApp((prev) => {
      if (prev.roommates.length <= 1) return prev;
      return {
        ...prev,
        roommates: prev.roommates.filter((r) => r.id !== id),
        queues: {
          cooking: prev.queues.cooking.filter((x) => x !== id),
          water: prev.queues.water.filter((x) => x !== id),
        },
      };
    });

  const moveRoommate = (index, dir) =>
    setApp((prev) => {
      const j = index + dir;
      if (j < 0 || j >= prev.roommates.length) return prev;
      const list = [...prev.roommates];
      const a = list[index].id;
      const b = list[j].id;
      [list[index], list[j]] = [list[j], list[index]];
      // Swap the same two people inside both rotation queues so the new order applies.
      const swapIn = (q) => q.map((x) => (x === a ? b : x === b ? a : x));
      return {
        ...prev,
        roommates: list,
        queues: { cooking: swapIn(prev.queues.cooking), water: swapIn(prev.queues.water) },
      };
    });

  /* ---- WhatsApp ---- */

  const buildMessage = () => {
    const lines = [`🏠 *Household Turns* — ${fmtToday()}`];
    CHORE_KEYS.forEach((k) => {
      const q = app.queues[k];
      const c = CHORES[k];
      const next = q.length > 1 ? ` (next: ${nameOf(q[1])})` : "";
      lines.push(`${c.emoji} *${c.short}:* ${nameOf(q[0])}${next}`);
    });
    return lines.join("\n");
  };

  const copyStatus = async () => {
    const ok = await copyText(buildMessage());
    showToast(ok ? "Copied! Paste it in WhatsApp ✅" : "Couldn't copy — try again");
  };

  const waLink = `https://wa.me/?text=${encodeURIComponent(buildMessage())}`;

  const resetAll = () => {
    if (window.confirm("Reset everything (names, turns, history) to the defaults?")) {
      setApp(defaultState());
      showToast("Reset to defaults");
    }
  };

  /* ---- derived ---- */

  const latestPerChore = {};
  app.history.forEach((h) => {
    if (!latestPerChore[h.chore]) latestPerChore[h.chore] = h.id;
  });
  const visibleHistory = app.history.slice(0, SHOW_HISTORY);

  const describe = (h) => {
    const c = CHORES[h.chore];
    if (h.type === "skip") return { who: h.who, text: ` skipped ${c.short} (away) → ${h.to} is up` };
    if (h.type === "swap") return { who: h.who, text: ` swapped ${c.short} turn with ${h.to}` };
    return { who: h.who, text: c.doneText("").replace(/^\s+/, " ") };
  };

  return (
    <div className="app">
      <style>{CSS}</style>

      <header className="top">
        <div className="logo">
          <Icon name="home" size={26} stroke={2.2} />
        </div>
        <div>
          <h1>Turn Tracker</h1>
          <div className="sub">{fmtToday()} · Who’s up next at home</div>
        </div>
      </header>

      <main>
        {CHORE_KEYS.map((k) => (
          <TurnCard
            key={k}
            chore={k}
            queue={app.queues[k]}
            nameOf={nameOf}
            onDone={() => markDone(k)}
            onSkip={() => skipTurn(k)}
            onSwap={(id) => swapTurn(k, id)}
          />
        ))}

        <div className="share">
          <button className="btn btn-wa" onClick={copyStatus}>
            <Icon name="copy" size={22} />
            Copy Status for WhatsApp
          </button>
          <a className="wa-open" href={waLink} target="_blank" rel="noopener noreferrer">
            <Icon name="send" size={16} /> Open in WhatsApp
          </a>
        </div>

        <section className="panel" aria-label="Recent history">
          <h2>
            <Icon name="clock" size={20} /> Recent History
          </h2>
          {visibleHistory.length === 0 ? (
            <p className="empty">Nothing yet — completed turns will show up here.</p>
          ) : (
            <ul className="log">
              {visibleHistory.map((h) => {
                const d = describe(h);
                const canUndo = latestPerChore[h.chore] === h.id;
                return (
                  <li key={h.id} className={`log-item log-${h.chore}`}>
                    <span className="log-icon">
                      <Icon name={h.chore} size={20} />
                    </span>
                    <div className="log-text">
                      <div>
                        <b>{d.who}</b>
                        {d.text}
                      </div>
                      <div className="time">• {fmtTime(h.ts)}</div>
                    </div>
                    <button
                      className="undo"
                      onClick={() => undo(h.id)}
                      disabled={!canUndo}
                      title={canUndo ? "Undo this" : "Only the latest entry for each chore can be undone"}
                    >
                      <Icon name="undo" size={16} /> Undo
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="panel" aria-label="Roommates">
          <h2>
            <Icon name="users" size={20} /> Roommates
          </h2>
          <p className="muted">Order here = rotation order. Changes apply to both Cooking and Water Bottle.</p>
          <ul className="people">
            {app.roommates.map((r, i) => (
              <li key={r.id} className="person">
                <span className="num">{i + 1}</span>
                <input
                  className="name-input"
                  value={r.name}
                  maxLength={30}
                  onChange={(e) => renameRoommate(r.id, e.target.value)}
                  onBlur={(e) => {
                    if (!e.target.value.trim()) renameRoommate(r.id, `Roommate ${i + 1}`);
                  }}
                  aria-label={`Name of roommate ${i + 1}`}
                />
                <button
                  className="icon-btn"
                  onClick={() => moveRoommate(i, -1)}
                  disabled={i === 0}
                  aria-label={`Move ${r.name} up`}
                >
                  <Icon name="up" size={20} />
                </button>
                <button
                  className="icon-btn"
                  onClick={() => moveRoommate(i, 1)}
                  disabled={i === app.roommates.length - 1}
                  aria-label={`Move ${r.name} down`}
                >
                  <Icon name="down" size={20} />
                </button>
                <button
                  className="icon-btn danger"
                  onClick={() => removeRoommate(r.id)}
                  disabled={app.roommates.length <= 1}
                  aria-label={`Remove ${r.name}`}
                >
                  <Icon name="trash" size={20} />
                </button>
              </li>
            ))}
          </ul>

          <form
            className="add"
            onSubmit={(e) => {
              e.preventDefault();
              addRoommate();
            }}
          >
            <input
              value={newName}
              maxLength={30}
              placeholder="Add a roommate…"
              onChange={(e) => setNewName(e.target.value)}
              aria-label="New roommate name"
            />
            <button className="btn btn-add" type="submit" disabled={!newName.trim()}>
              <Icon name="plus" size={20} stroke={2.6} /> Add
            </button>
          </form>
        </section>

        <button className="reset" onClick={resetAll}>
          Reset all data
        </button>
      </main>

      <div className={`toast ${toast ? "show" : ""}`} role="status" aria-live="polite">
        {toast}
      </div>
    </div>
  );
}

/* ------------------------------- styles ------------------------------- */

const CSS = `
.app{
  --ink:#0b1220; --muted:#475569; --bg:#eef1f6; --line:#cbd5e1; --card:#ffffff;
  --cook:#c2410c; --cook-soft:#fff1e8; --water:#0369a1; --water-soft:#e6f4fc; --wa:#0b7a5e;
  min-height:100dvh; background:var(--bg); color:var(--ink);
  font-family:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;
  padding:0 0 calc(40px + env(safe-area-inset-bottom));
  -webkit-text-size-adjust:100%;
}
.app *{box-sizing:border-box}
.app button,.app input,.app select{font:inherit;color:inherit}
.app button{cursor:pointer;-webkit-tap-highlight-color:transparent}
.app button:disabled{cursor:not-allowed}
.app :focus-visible{outline:3px solid #1d4ed8;outline-offset:2px}

.top{display:flex;align-items:center;gap:12px;max-width:560px;margin:0 auto;padding:18px 16px 8px}
.logo{width:46px;height:46px;border-radius:14px;background:var(--ink);color:#fff;display:grid;place-items:center}
.top h1{margin:0;font-size:1.5rem;letter-spacing:-.02em;line-height:1.1}
.sub{color:var(--muted);font-size:.9rem;margin-top:2px}

main{max-width:560px;margin:0 auto;padding:8px 16px;display:flex;flex-direction:column;gap:16px}

/* turn cards */
.card{background:var(--card);border-radius:22px;overflow:hidden;border:2px solid var(--accent);box-shadow:0 4px 14px rgba(11,18,32,.08)}
.card-cooking{--accent:var(--cook);--soft:var(--cook-soft)}
.card-water{--accent:var(--water);--soft:var(--water-soft)}
.card-head{display:flex;align-items:center;gap:12px;background:var(--accent);color:#fff;padding:12px 16px}
.badge{width:48px;height:48px;border-radius:14px;background:rgba(255,255,255,.2);display:grid;place-items:center}
.card-title{font-weight:800;font-size:1.15rem;letter-spacing:.01em}
.card-body{padding:16px;display:flex;flex-direction:column;gap:12px}
.label{font-size:.78rem;font-weight:800;text-transform:uppercase;letter-spacing:.12em;color:var(--accent)}
.who{font-size:clamp(2rem,9vw,2.6rem);font-weight:900;line-height:1.05;letter-spacing:-.03em;word-break:break-word;margin-top:-6px}
.queue{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.queue-label{font-size:.8rem;font-weight:700;color:var(--muted);margin-right:2px}
.chip{display:inline-flex;align-items:center;gap:6px;background:var(--soft);border:1px solid var(--accent);color:var(--ink);border-radius:999px;padding:4px 10px 4px 5px;font-size:.88rem;font-weight:600}
.chip b{width:20px;height:20px;border-radius:50%;background:var(--accent);color:#fff;display:grid;place-items:center;font-size:.72rem}

.btn{display:flex;align-items:center;justify-content:center;gap:10px;border:0;border-radius:16px;min-height:56px;padding:0 18px;font-weight:800;font-size:1.05rem;transition:transform .08s,filter .15s}
.btn:active:not(:disabled){transform:scale(.98)}
.btn-primary{background:var(--accent);color:#fff;min-height:64px;font-size:1.15rem;width:100%}
.btn-primary:hover{filter:brightness(1.08)}
.row2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.btn-ghost{background:#fff;color:var(--ink);border:2px solid var(--ink);min-height:52px;font-size:.98rem}
.btn-ghost:disabled,.swap.disabled{opacity:.4}
.swap{position:relative;display:flex;align-items:center;justify-content:center;gap:8px;min-height:52px;border:2px solid var(--ink);border-radius:16px;background:#fff;font-weight:800;font-size:.98rem;overflow:hidden}
.swap span{pointer-events:none}
.swap select{position:absolute;inset:0;width:100%;height:100%;opacity:0;font-size:16px;cursor:pointer}
.hint{margin:0;font-size:.82rem;color:var(--muted)}

/* share */
.share{display:flex;flex-direction:column;align-items:stretch;gap:8px}
.btn-wa{background:var(--wa);color:#fff;width:100%}
.wa-open{align-self:center;display:inline-flex;align-items:center;gap:6px;color:var(--wa);font-weight:700;font-size:.9rem;padding:8px 12px;text-decoration:underline}

/* panels */
.panel{background:var(--card);border-radius:20px;padding:16px;border:1px solid var(--line)}
.panel h2{margin:0 0 10px;font-size:1.1rem;display:flex;align-items:center;gap:8px}
.muted,.empty{color:var(--muted);font-size:.9rem;margin:0 0 12px}
.empty{margin:0}

.log,.people{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.log-item{display:flex;align-items:center;gap:10px;padding:10px;border-radius:14px;background:#f8fafc;border:1px solid var(--line)}
.log-icon{width:36px;height:36px;border-radius:10px;display:grid;place-items:center;color:#fff;flex-shrink:0}
.log-cooking .log-icon{background:var(--cook)}
.log-water .log-icon{background:var(--water)}
.log-text{flex:1;min-width:0;font-size:.95rem;line-height:1.3}
.time{color:var(--muted);font-size:.82rem;margin-top:1px}
.undo{display:inline-flex;align-items:center;gap:5px;border:2px solid var(--ink);background:#fff;border-radius:12px;min-height:44px;padding:0 12px;font-weight:800;font-size:.88rem}
.undo:disabled{opacity:.3;border-color:var(--muted)}

.person{display:flex;align-items:center;gap:6px}
.num{width:26px;height:26px;border-radius:50%;background:var(--ink);color:#fff;display:grid;place-items:center;font-size:.8rem;font-weight:800;flex-shrink:0}
.name-input,.add input{flex:1;min-width:0;height:48px;border:2px solid var(--line);border-radius:12px;padding:0 12px;background:#fff;font-size:16px;font-weight:600}
.name-input:focus,.add input:focus{border-color:var(--ink);outline:none}
.icon-btn{width:44px;height:48px;border-radius:12px;border:2px solid var(--line);background:#fff;display:grid;place-items:center;flex-shrink:0}
.icon-btn:disabled{opacity:.3}
.icon-btn.danger{color:#b91c1c;border-color:#fca5a5}
.add{display:flex;gap:8px;margin-top:12px}
.btn-add{background:var(--ink);color:#fff;min-height:48px;border-radius:12px;font-size:1rem;padding:0 16px}
.btn-add:disabled{opacity:.4}

.reset{align-self:center;background:none;border:0;color:var(--muted);text-decoration:underline;font-size:.85rem;padding:12px}

.toast{position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom));transform:translate(-50%,20px);background:var(--ink);color:#fff;padding:12px 18px;border-radius:14px;font-weight:700;font-size:.95rem;opacity:0;pointer-events:none;transition:opacity .2s,transform .2s;max-width:calc(100vw - 32px);text-align:center;z-index:50}
.toast.show{opacity:1;transform:translate(-50%,0)}

@media (max-width:380px){
  .row2{grid-template-columns:1fr}
  .undo{padding:0 9px}
}
`;
