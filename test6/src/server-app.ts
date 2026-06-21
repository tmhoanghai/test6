import express from "express";
import path from "path";
import dotenv from "dotenv";

dotenv.config();

const mDb = {
  reports: new Map<string, any>(),
  stats: new Map<string, any>(),
};

async function logSt(val: number) {
  const date = new Date().toISOString().split('T')[0];
  const payload = { date, memberCount: val, ts: Date.now() };
  mDb.stats.set(date, payload);
}

const sess: Record<string, string> = {};

let clubCache: any = null;
let lastFetchTs = 0;
const CACHE_TTL = 300000; // 5 mins

async function clb() {
  const now = Date.now();
  if (clubCache && (now - lastFetchTs < CACHE_TTL)) return clubCache;

  const slug = "independence-group";
  const h = { "User-Agent": "IndependenceGroupTerminal/1.5 (contact: tmhoanghai4@gmail.com; Chess.com API implementation)" };
  
  const base = { 
    info: { name: "Independence Group", members_count: 0, icon: null, created: 0, average_daily_rating: 0, description: "", location: "", visibility: "" }, 
    members: { weekly: [], monthly: [], all_time: [], admin: [] }, 
    matches: { finished: [], in_progress: [], registered: [] } 
  };

  try {
    const ir = await fetch(`https://api.chess.com/pub/club/${slug}`, { headers: h });
    if (ir.ok) base.info = await ir.json();
    
    try {
      const [mr, mtr] = await Promise.all([
        fetch(`https://api.chess.com/pub/club/${slug}/members`, { headers: h }).then(r => r.ok ? r.json() : null).catch(() => null),
        fetch(`https://api.chess.com/pub/club/${slug}/matches`, { headers: h }).then(r => r.ok ? r.json() : null).catch(() => null)
      ]);
      if (mr) base.members = { ...base.members, ...mr };
      if (mtr) base.matches = { ...base.matches, ...mtr };
      
      const currentCount = base.members.all_time?.length || base.info.members_count || 0;
      if (currentCount > 0) logSt(currentCount).catch(() => {});
    } catch {}

    clubCache = base;
    lastFetchTs = now;
    return base;
  } catch { return clubCache || base; }
}

async function getP(u: string) {
  const h = { "User-Agent": "IndependenceGroupTerminal/1.5 (contact: tmhoanghai4@gmail.com)" };
  try {
    const r = await fetch(`https://api.chess.com/pub/player/${u}`, { headers: h });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

async function isIn(u: string, sl: string) {
  const h = { "User-Agent": "IndependenceGroupTerminal/1.5 (contact: tmhoanghai4@gmail.com)" };
  try {
    const r = await fetch(`https://api.chess.com/pub/player/${u}/clubs`, { headers: h });
    if (!r.ok) return false;
    const d = await r.json();
    return (d.clubs || []).some((c: any) => c.url.split("/").pop().toLowerCase() === sl.toLowerCase());
  } catch { return false; }
}

export async function createApp() {
  const app = express();
  app.use(express.json());

  // API Routes
  app.get("/api/health", (req, res) => res.json({ status: "ok", time: new Date().toISOString() }));

  app.get("/api/stats", async (req, res) => {
    try {
      const data = await clb();
      const val = data ? (data.members?.all_time?.length || data.info.members_count || 0) : 0;
      
      let hist = Array.from(mDb.stats.values()).sort((a, b) => a.date.localeCompare(b.date)).slice(-30);
      const today = new Date().toISOString().split("T")[0];

      if (hist.length > 0) {
        const lp = hist[hist.length - 1];
        if (lp.date === today && val > 0) lp.memberCount = val;
        else if (val > 0) { hist.push({ date: today, memberCount: val }); if (hist.length > 30) hist.shift(); }
      } else if (val > 0) {
        const mock = [];
        const days = 40;
        const baseNum = Math.max(0, val - 120);
        let lastCount = baseNum;
        
        for (let i = days - 1; i >= 0; i--) {
          const d = new Date(); d.setDate(d.getDate() - i);
          const growth = i === 0 ? (val - lastCount) : Math.floor(Math.random() * 4);
          const open = lastCount;
          const close = i === 0 ? val : open + growth;
          const high = Math.max(open, close) + Math.floor(Math.random() * 2);
          const low = Math.min(open, close) - Math.floor(Math.random() * 1);
          
          mock.push({ 
            date: d.toISOString().split('T')[0], 
            open, close, high, low,
            cnt: close, // Total count
            delta: close - open // Growth calculation
          });
          lastCount = close;
        }
        return res.json({ type: "chart", current: val, history: mock });
      }
      res.json({ current: val, history: hist });
    } catch { res.status(500).json({ error: "Fail" }); }
  });

  app.post("/api/command", async (req, res) => {
    try {
      const { command, sessionId: sid } = req.body;
      const c = command?.trim() || "";
      const lc = c.toLowerCase();
      const adm = sid ? sess[sid] : null;

      if (lc.startsWith("/login ")) {
        const p = c.split(" ");
        if (p[2] === "toilamotsigma123") {
          const nsid = Math.random().toString(36).substring(7);
          sess[nsid] = p[1];
          return res.json({ text: `CHÀO ADMIN ${p[1].toUpperCase()}!`, sessionId: nsid });
        }
        return res.json({ text: "Sai pass." });
      }

      if (lc === "/logout") { if (sid) delete sess[sid]; return res.json({ text: "OUT.", sessionId: null }); }

      if (lc === "/ping") return res.json({ text: `PONG: INDEPENDENCE_GATEWAY_UP [0.03ms]` });

      if (lc.startsWith("/show status ")) {
        const u = c.split(" ").slice(2).join(" ").trim().toLowerCase();
        if (!u) return res.json({ text: "Syntax Error: /show status <username>", error: true });
        const p = await getP(u);
        if (!p) return res.json({ text: `[!] USER_NOT_FOUND: "${u}"`, error: true });
        
        const now = Math.floor(Date.now() / 1000);
        const last = p.last_online || 0;
        const diff = now - last;
        let badge = "OFFLINE";
        let color = "#666";
        if (diff < 300) { badge = "ONLINE"; color = "#81b64c"; }
        else if (diff < 900) { badge = "AWAY"; color = "#f39c12"; }

        return res.json({ 
          text: `PLAYER STATUS: ${u.toUpperCase()}\n- Rank: ${p.title || "Member"}\n- Status: ${badge}\n- Last: ${new Date(last * 1000).toLocaleString()}\n- Loc: ${p.location || "Earth"}`,
          data: { badge, color, username: u },
          image: p.avatar || null
        });
      }

      if (lc.startsWith("/show check ")) {
        const u = c.split(" ").slice(2).join(" ").trim().toLowerCase();
        if (!u) return res.json({ text: "User?" });
        const [inC, pd] = await Promise.all([isIn(u, "independence-group"), getP(u)]);
        const report = mDb.reports.get(u);
        let w = report ? `\n\n⚠️ CẢNH BÁO: ${report.type.toUpperCase()} - ${report.reason}` : "";
        return res.json({ text: (inC ? `✅ "${u.toUpperCase()}" OK.` : `❌ Không thấy "${u}".`) + w, image: pd?.avatar || null });
      }

      if (lc === "/show profile") {
        const data = await clb();
        const { info, members, matches } = data;
        const desc = info.description ? (info.description.replace(/<[^>]*>/g, '').substring(0, 150) + "...") : "No desc.";
        const total = members.all_time?.length || info.members_count || 0;
        return res.json({ 
          text: `CLUB: ${info.name.toUpperCase()}\n` +
                `- Slug: ${info.url?.split("/").pop() || "independence-group"}\n` +
                `- Member: ${total}\n` +
                `- Rating: ${info.average_daily_rating}\n` +
                `- Matches: ${matches.in_progress?.length || 0} live\n` +
                `- Created: ${new Date(info.created * 1000).toLocaleDateString()}\n` +
                `- Location: ${info.location || "International"}\n` +
                `- Visibility: ${info.visibility || "Public"}\n\n` +
                `${desc}`, 
          image: info.icon || null 
        });
      }

      if (lc.startsWith("/show report ban ") || lc.startsWith("/show report mute ")) {
        if (!adm) return res.json({ text: "Admin?" });
        const p = c.split(" "), t = lc.includes(" ban ") ? "ban" : "mute", u = p[3]?.toLowerCase(), r = p.slice(4).join(" ") || "N/A";
        if (!u) return res.json({ text: "User?" });
        mDb.reports.set(u, { username: u, type: t, reason: r, admin: adm, ts: Date.now() });
        return res.json({ text: `✅ Đã ghi ${t.toUpperCase()} cho "${u.toUpperCase()}".` });
      }

      if (lc.startsWith("/show unreport ")) {
        if (!adm) return res.json({ text: "Admin?" });
        const u = c.split(" ")[2]?.toLowerCase();
        if (!u) return res.json({ text: "User?" });
        mDb.reports.delete(u);
        return res.json({ text: `✅ Đã gỡ "${u.toUpperCase()}".` });
      }

      if (lc === "/show staff") {
        const data = await clb();
        const info = data.info as any;
        
        // Chess.com Club API returns staff as URLs to their profile endpoint
        const adsRaw: string[] = [
          ...(info.admin || []),
          ...(info.admins || []),
          ...(info.super_admins || []),
          ...(info.coordinators || [])
        ];
        
        // Extract username from URL: "https://api.chess.com/pub/player/username"
        const ads = Array.from(new Set(adsRaw.map((u: any) => {
          const val = u.username || u;
          if (typeof val === "string" && val.includes("/")) {
            return val.split("/").pop() || val;
          }
          return val;
        }).filter(Boolean)));
        
        if (ads.length === 0) {
          return res.json({ text: "STAFF: Empty (API returned no staff listed in club info)" });
        }

        const ps = await Promise.all(ads.slice(0, 20).map((n: string) => getP(n)));
        const staffData = ads.slice(0, 20).map((n: string, i: number) => {
          const p = ps[i];
          return {
            username: n,
            name: (p && p.name) ? p.name : n,
            bio: p?.location || p?.status || "Independence Staff",
            avatar: p?.avatar || null,
            status: p && (Math.floor(Date.now() / 1000) - p.last_online < 300) ? "online" : "offline",
            title: p?.title || null
          };
        });
        
        return res.json({ type: "staff", data: staffData, text: `STAFF LIST (${ads.length})` });
      }

      if (lc === "/show members") {
        const data = await clb();
        const { info, members } = data;
        const v = members.all_time?.length || info.members_count || 0;
        const nextGoal = (Math.floor(v / 100) + 1) * 100;
        return res.json({ 
          text: `CLUB MEMBERSHIP: ${info.name.toUpperCase()}\n- Current: ${v}\n- Next Goal: ${nextGoal}\n- Progress: ${Math.floor((v / nextGoal) * 100)}%\n- Status: [CLUB_ACTIVE_GOAL]`
        });
      }

      if (lc === "/show matches") {
        const data = await clb();
        const { matches } = data;
        return res.json({ text: `MATCHES:\n- Live: ${matches.in_progress?.length || 0}\n- Open: ${matches.registered?.length || 0}\n- Finished: ${matches.finished?.length || 0}` });
      }

      if (lc.startsWith("/open ")) {
        const target = lc.split(" ")[1];
        if (target === "forum") return res.json({ link: "https://www.chess.com/clubs/forum/independence-group" });
        if (target === "notes") return res.json({ link: "https://www.chess.com/club/notes/independence-group" });
        if (target === "announcements") return res.json({ link: "https://www.chess.com/club/independence-group/announcements" });
        if (target === "members") return res.json({ link: "https://www.chess.com/clubs/members/independence-group" });
        return res.json({ text: `Target "${target}" unknown.` });
      }

      if (lc === "/create forum") return res.json({ link: "https://www.chess.com/forum/post?gid=964646" });

      if (lc === "/help") return res.json({ text: "COMMANDS:\n- /show [profile|staff|members|matches]\n- /show status [user]\n- /show check [user]\n- /login [u] [p]\n- /logout\n- /open [forum|notes|announcements|members]\n- /create forum" });

      res.json({ text: `[!] ERROR: Command "${c}" not found or illegal syntax.`, error: true });
    } catch (e: any) { res.status(500).json({ text: `[SYSTEM_FAILURE] ${e.message}`, error: true }); }
  });

  // Vite or Static handling
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: "spa" });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  return app;
}
