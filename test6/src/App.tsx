import React, { useState, useRef, useEffect, useCallback } from "react";
import { TypingText } from "./components/TypingText";
import { motion, AnimatePresence } from "motion/react";
import { 
  Send, ExternalLink, CheckCircle2, Sparkles, Info, Circle, Check, TrendingUp, 
  ShieldAlert, Terminal, Activity, History, RotateCcw, RefreshCcw, Book 
} from "lucide-react";
import { 
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ComposedChart, Bar, Cell, Line 
} from "recharts";

const beep = (f: number, d: number, v: number = 0.05) => {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(f, ctx.currentTime);
    g.gain.setValueAtTime(v, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + d);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + d);
  } catch {}
};

export default function App() {
  const [ipt, setIpt] = useState("");
  const [loading, setLoading] = useState(false);
  const [ans, setAns] = useState<string | null>("Gõ /help để biết thêm lệnh");
  const [tp, setTp] = useState<"text" | "chart" | "staff">("text");
  const [sData, setSData] = useState<any[]>([]);
  const [err, setErr] = useState(false);
  const [hints, setHints] = useState<string[]>([]);
  const [sel, setSel] = useState(0);
  const [cnt, setCnt] = useState<number | null>(null);
  const [sid, setSid] = useState<string | null>(null);
  const [adm, setAdm] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [img, setImg] = useState<string | null>(null);
  const [hist, setHist] = useState<any[]>([]);
  const [dData, setDData] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [prog, setProg] = useState(0);

  const currentGoal = cnt ? (Math.floor(cnt / 100) + 1) * 100 : 100;

  const cmdMap: Record<string, any> = {
    "/show": ["profile", "staff", "members", "matches", "check <user>", "status <user>", "report ban <user> <reason>", "report mute <user> <reason>", "unreport <user>"],
    "/open": ["forum", "notes", "members", "announcements"],
    "/create": ["forum"],
    "/login": ["<name> <password>"],
    "/logout": [],
    "/clear": [],
    "/help": []
  };

  const alias: Record<string, string> = {
    "s": "/show staff", "p": "/show profile", "mt": "/show matches", "c": "/show check ", "stt": "/show status ",
    "b": "/show report ban ", "mu": "/show report mute ", "u": "/show unreport ", "h": "/help",
    "f": "/open forum", "n": "/open note", "mem": "/open member", "a": "/open announcement"
  };

  const toast = (m: string) => {
    setMsg(m);
    beep(880, 0.1, 0.1);
    setTimeout(() => setMsg(null), 3000);
  };

  const gets = useCallback(async () => {
    setBusy(true);
    try {
      const r = await fetch("/api/stats");
      if (!r.ok) throw new Error(`${r.status}`);
      const d = await r.json();
      if (d.current !== undefined) setCnt(d.current);
      if (d.history) setHist(d.history);
    } catch (e: any) {
      console.error("Sync fail:", e.message);
    } finally {
      setBusy(false);
    }
  }, []);

  const getChart = useCallback(() => gets(), [gets]);

  useEffect(() => {
    gets();
    const t = setInterval(gets, 60000);
    return () => clearInterval(t);
  }, [gets]);

  useEffect(() => {
    if (ipt.startsWith("/")) {
      const p = ipt.split(" ");
      const cmd = p[0];
      const args = p.slice(1).filter(v => v !== "");
      
      if (p.length === 1 && !ipt.endsWith(" ")) {
        // Root level
        const filtered = Object.keys(cmdMap).filter(c => c.toLowerCase().startsWith(cmd.toLowerCase()));
        setHints(filtered);
      } else if (cmdMap[cmd]) {
        // Nested level
        const subCmds = cmdMap[cmd];
        const typedSub = args[0] || "";
        
        if (!ipt.endsWith(" ") && p.length === 2 && p[1] !== "") {
          const filtered = subCmds.filter((s: string) => s.toLowerCase().startsWith(typedSub.toLowerCase()));
          setHints(filtered);
        } else if (ipt.endsWith(" ") && p.length === 2) {
          const filtered = subCmds.filter((s: string) => s.includes("<") || s.toLowerCase().startsWith(typedSub.toLowerCase()));
          setHints(filtered);
        } else if (ipt.endsWith(" ") && p.length === 1) {
          setHints(subCmds);
        } else {
          setHints([]);
        }
      } else {
        setHints([]);
      }
      setSel(0);
    } else {
      setHints([]);
    }
  }, [ipt]);

  const onKey = (e: React.KeyboardEvent) => {
    if (hints.length > 0) {
      if (e.key === "ArrowUp") { beep(440, 0.05); e.preventDefault(); setSel(p => (p - 1 + hints.length) % hints.length); }
      else if (e.key === "ArrowDown") { beep(440, 0.05); e.preventDefault(); setSel(p => (p + 1) % hints.length); }
      else if (e.key === "Enter") {
        e.preventDefault();
        const p = ipt.split(" ");
        const selected = hints[sel];
        
        if (selected.startsWith("<")) {
          // Just add a space if not there
          setIpt(prev => prev.trimEnd() + " ");
        } else if (p.length === 1 && !ipt.endsWith(" ")) {
          setIpt(selected + " ");
        } else {
          // Replace last part
          const base = p.slice(0, -1).join(" ");
          setIpt(base + (base ? " " : "") + selected + " ");
        }
        setHints([]);
        beep(660, 0.05);
      }
    }
  };

  const send = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!ipt.trim()) return;
    beep(1000, 0.1);
    let c = ipt.trim();
    const orig = c;
    if (alias[c.toLowerCase()]) c = alias[c.toLowerCase()];
    setIpt(""); setHints([]);
    if (c.toLowerCase() === "/clear") { setAns(null); setImg(null); setErr(false); setTp("text"); return; }
    
      if (!orig.startsWith("/") && !alias[orig.toLowerCase()]) { 
        setAns(`Unknown command or error.\nType "/help" for usage.`); 
        setErr(true); setImg(null); setTp("text"); 
        beep(220, 0.5, 0.2); 
        return; 
      }
      
      setLoading(true); setErr(false); setAns(null); setImg(null); setProg(0);
      const pi = setInterval(() => setProg(p => p < 99 ? p + Math.floor(Math.random() * 15) : 99), 100);
      try {
        const r = await fetch("/api/command", { 
          method: "POST", 
          headers: { "Content-Type": "application/json" }, 
          body: JSON.stringify({ command: c, sessionId: sid }) 
        });
      const d = await r.json();
      if (d.error) setErr(true);
      if (d.data) setDData(d.data); else setDData(null);
      setProg(100);
      setTimeout(() => {
        if (d.link) {
          window.open(d.link, "_blank");
          setAns(`EXEC OK: OPENED LINK`);
          setTp("text");
        } else {
          setAns(d.text || "OK"); 
          setTp(d.type || "text");
          if (d.type === "staff") setSData(d.data || []);
          if (d.image) setImg(d.image);
          if (d.type === "chart") getChart(); else gets();
          if (d.sessionId !== undefined) {
            setSid(d.sessionId);
            if (d.sessionId) { setAdm(d.text.match(/ADMIN ([^!]+)!/)?.[1] || "Admin"); toast("ADMIN IN"); }
            else { setAdm(null); toast("OUT"); }
          }
        }
      }, 200);
      beep(880, 0.1);
    } catch (e: any) { 
      setAns(`LỖI KẾT NỐI\n${e.message}`); 
      setErr(true); 
      beep(220, 0.2, 0.1); 
    } finally { 
      clearInterval(pi); 
      setLoading(false); 
    }
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-transparent selection:bg-[#81b64c] selection:text-black">
      <div className="w-[400px] h-[550px] bg-[#0c0c0c] flex flex-col relative overflow-hidden font-mono shadow-2xl border border-white/5">
        <div className="p-4 border-b border-white/5 flex items-center justify-between bg-[#080808]">
          <div className="flex items-center gap-3">
            <img src="https://images.chesscomfiles.com/uploads/v1/group/964646.1d8fa9f4.160x160o.c93b34db4721.jpg" className="w-[50px] h-[50px] rounded-lg shadow-lg border border-white/5" />
            <div>
              <h1 className="text-sm font-black text-white uppercase tracking-tighter font-mono">Independence Group</h1>
              <div className="flex items-center gap-1.5">
                <span className="text-[9px] text-gray-500 font-bold uppercase tracking-widest">Active Terminal</span>
                {adm && <span className="text-[7px] font-black text-blue-400 bg-blue-400/10 px-1 py-0.5 rounded border border-blue-400/20">ADM</span>}
              </div>
            </div>
          </div>
          <button onClick={() => { setAns(null); setImg(null); setErr(false); setTp("text"); setIpt(""); toast("RESET"); }} className="p-1 px-1.5 border border-white/5 rounded-md text-gray-400 hover:text-[#81b64c] transition-all group">
            <RotateCcw size={10} className="group-hover:rotate-[-90deg] transition-all" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 custom-scrollbar text-[11px] leading-relaxed">
          <div className="grid grid-cols-2 gap-3">
            <a href="https://www.chess.com/clubs/forum/view/luat-cau-lac-bo-11" target="_blank" className="bg-white/[0.03] border border-white/5 p-3 rounded-2xl hover:bg-[#81b64c]/10 transition-all group">
              <div className="flex items-center gap-2 text-[#81b64c] mb-1 font-mono uppercase text-[9px] font-bold">Rule</div>
              <div className="text-sm font-mono font-bold text-white uppercase tracking-widest">Luật CLB</div>
            </a>
            <div className="bg-white/[0.03] border border-white/5 p-3 rounded-2xl">
              <div className="flex items-center gap-2 text-blue-400 mb-1 font-mono uppercase text-[9px] font-bold">Mem</div>
              <div className="text-sm font-mono font-bold text-white">{cnt || "--"}</div>
            </div>
          </div>
          <div className="bg-white/[0.02] border border-white/5 p-4 rounded-2xl">
            <div className="flex justify-between items-end mb-3">
              <div>
                <div className="text-[10px] font-bold text-gray-500 uppercase font-mono flex items-center gap-2">
                  Growth
                  <button onClick={gets} disabled={busy} className={`${busy ? "animate-spin text-[#81b64c]" : ""}`}><RefreshCcw size={10} /></button>
                  <span className="text-[7px] text-gray-700 bg-white/5 px-1.5 py-0.5 rounded-full">1m</span>
                </div>
                <div className="text-lg font-black text-white font-mono">{cnt || "0"} <span className="text-gray-600 text-xs font-normal">/ {currentGoal}</span></div>
              </div>
              <div className="text-[10px] font-bold text-[#81b64c] bg-[#81b64c]/10 px-2 py-0.5 rounded-full">{cnt ? Math.floor((cnt/currentGoal)*100) : 0}%</div>
            </div>
            <div className="h-2 bg-white/5 rounded-full overflow-hidden">
              <motion.div initial={{ width: 0 }} animate={{ width: `${Math.min((cnt || 0) / currentGoal * 100, 100)}%` }} className="h-full bg-gradient-to-r from-[#81b64c] to-blue-400" />
            </div>
          </div>
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-[9px] font-bold text-gray-600 uppercase font-mono"><Terminal size={12} className="text-[#81b64c]" /> Display</div>
            <div className="bg-transparent min-h-[120px]">
              {loading ? (
                <div className="flex flex-col items-center justify-center h-20 gap-3">
                  <div className="text-[#81b64c] font-mono text-xl font-black">{prog}%</div>
                  <div className="w-24 h-1 bg-white/5 rounded-full overflow-hidden">
                    <motion.div initial={{ width: 0 }} animate={{ width: `${prog}%` }} className="h-full bg-[#81b64c]" />
                  </div>
                </div>
              ) : ans ? (
                <motion.div initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
                  {img && <img src={img} className="w-14 h-14 rounded-lg" />}
                  {tp === "chart" && hist.length > 0 && (
                    <div className="h-56 w-full mt-2 bg-white/[0.02] rounded-lg p-2 border border-white/5 relative">
                      <div className="absolute top-2 right-2 text-[7px] text-gray-500 font-bold uppercase tracking-widest flex items-center gap-1">
                        <Activity size={8} className="text-[#81b64c]" aria-hidden="true" />
                        Club GOAL Pulse
                      </div>
                      <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={hist} margin={{ top: 20, right: 10, left: -20, bottom: 5 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.03)" />
                          <XAxis 
                            dataKey="date" 
                            tick={{fontSize: 7, fill: '#444'}} 
                            axisLine={{ stroke: '#222' }} 
                            tickLine={false} 
                            interval={7}
                            tickFormatter={(v) => v.split('-').slice(2).join('/')} 
                          /> 
                          <YAxis yAxisId="members" tick={{fontSize: 7, fill: '#666'}} axisLine={{ stroke: '#222' }} tickLine={false} domain={['auto', 'auto']} />
                          <YAxis yAxisId="delta" hide domain={['auto', 'auto']} />
                          <Tooltip 
                            contentStyle={{ backgroundColor: '#080808', border: '1px solid rgba(255,255,255,0.1)', fontSize: '8px', padding: '6px' }} 
                            content={({ active, payload }) => {
                              if (active && payload && payload.length) {
                                const d = payload[0].payload;
                                return (
                                  <div className="bg-[#080808] border border-white/10 p-2 text-[8px] font-mono shadow-2xl">
                                    <div className="text-gray-500 mb-1 border-b border-white/5 pb-1">{d.date}</div>
                                    <div className="space-y-1">
                                      <div className="flex justify-between gap-4">
                                        <span className="text-gray-600">TOTAL:</span> <span className="text-white font-black">{d.close}</span>
                                      </div>
                                      <div className={`flex justify-between gap-4 font-black ${d.delta >= 0 ? 'text-[#81b64c]' : 'text-[#ff4d4d]'}`}>
                                        <span className="text-gray-600">GOAL:</span> <span>{d.delta >= 0 ? '+' : ''}{d.delta}</span>
                                      </div>
                                    </div>
                                  </div>
                                );
                              }
                              return null;
                            }}
                          />
                          {/* Daily Pulse Bar */}
                          <Bar yAxisId="delta" dataKey="delta" animationDuration={1000} barSize={10} radius={[2, 2, 0, 0]}>
                            {hist.map((entry, index) => (
                              <Cell 
                                key={`cell-${index}`} 
                                fill={entry.delta >= 0 ? '#81b64c' : '#ff4d4d'} 
                                fillOpacity={0.4}
                              />
                            ))}
                          </Bar>
                          {/* Member Trend Line */}
                          <Line yAxisId="members" type="monotone" dataKey="close" stroke="#81b64c" strokeWidth={2} dot={false} animationDuration={1500} />
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                  <div className={`whitespace-pre-line font-mono text-[11px] font-bold transition-all duration-300 ${err ? "text-[#ff4d4d] bg-[#ff4d4d]/10 p-3 rounded border-l-4 border-[#ff4d4d] shadow-[0_0_15px_rgba(255,77,77,0.1)]" : "text-gray-300"}`}>
                    {tp === "text" && dData && dData.badge && (
                      <div className="flex items-center gap-2 mb-3 p-1.5 px-3 rounded-md bg-white/5 border border-white/10 w-fit">
                        <div className="w-2 h-2 rounded-full animate-pulse shadow-[0_0_8px_currentColor]" style={{ backgroundColor: dData.color, color: dData.color }} />
                        <span className="text-[10px] font-black uppercase tracking-tighter" style={{ color: dData.color }}>{dData.badge}</span>
                        <span className="text-[9px] text-gray-600">| {dData.username}</span>
                      </div>
                    )}
                    <TypingText text={ans} speed={err ? 5 : 15} />
                  </div>

                  {tp === "staff" && sData.length > 0 && (
                    <div className="grid grid-cols-1 gap-2 mt-4 max-h-[180px] overflow-y-auto custom-scrollbar pr-2">
                      {sData.map((s, i) => (
                        <motion.div 
                          initial={{ opacity: 0, x: -10 }} 
                          animate={{ opacity: 1, x: 0 }} 
                          transition={{ delay: i * 0.05 }}
                          key={s.username} 
                          className="flex items-center gap-3 bg-white/[0.03] border border-white/5 p-2 px-3 rounded-xl hover:bg-white/[0.06] transition-all group"
                        >
                          <div className="relative">
                            <img src={s.avatar || "https://www.chess.com/bundles/web/images/noavatar_p.84ca9035.gif"} className="w-8 h-8 rounded-lg object-cover" />
                            <div className={`absolute -bottom-1 -right-1 w-3 h-3 rounded-full border-2 border-[#121212] ${s.status === "online" ? "bg-[#81b64c]" : "bg-white"}`} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-[10px] font-black text-white truncate max-w-[150px] uppercase font-mono tracking-tight">{s.username}</span>
                              {s.title && <span className="text-[7px] font-black bg-[#81b64c] text-black px-1 rounded-sm">{s.title}</span>}
                            </div>
                            <div className="text-[8px] text-gray-500 font-semibold truncate italic">{s.bio}</div>
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  )}
                </motion.div>
              ) : <div className="flex flex-col items-center justify-center h-20 opacity-30"><Terminal size={32} /></div>}
            </div>
          </div>
        </div>
        <div className="p-5 bg-black/40 border-t border-white/5 relative">
          <AnimatePresence>
            {hints.length > 0 && (
              <motion.div 
                initial={{ opacity: 0, y: 10, scale: 0.95 }} 
                animate={{ opacity: 1, y: 0, scale: 1 }} 
                exit={{ opacity: 0, y: 10, scale: 0.95 }} 
                className="absolute bottom-full left-5 right-5 mb-4 bg-[#050505] border border-white/10 rounded-2xl overflow-hidden z-50 shadow-[0_20px_50px_rgba(0,0,0,0.5)] divide-y divide-white/5"
              >
                <div className="bg-white/[0.02] px-4 py-2 border-b border-white/5 flex items-center justify-between">
                  <span className="text-[7px] text-gray-500 font-black uppercase tracking-widest">Available Commands</span>
                  <span className="text-[7px] text-[#81b64c] font-black uppercase tracking-widest animate-pulse">Live Suggestions</span>
                </div>
                {hints.map((h, i) => (
                  <button 
                    key={h} 
                    type="button" 
                    onClick={() => { if (h.includes("<")) setIpt(ipt.split(" ")[0] + " "); else setIpt(h + " "); setHints([]); }} 
                    className={`w-full text-left px-5 py-3 text-[10px] font-mono flex items-center justify-between group transition-all ${i === sel ? "bg-[#81b64c] text-black" : "text-gray-500 hover:bg-white/5"}`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-1.5 h-1.5 rounded-full ${i === sel ? "bg-black animate-pulse" : "bg-white/20"}`} />
                      <span className={`${i === sel ? "font-black" : "font-medium"}`}>λ {h}</span>
                    </div>
                    {i === sel && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[6px] px-1.5 py-0.5 rounded bg-black/10 border border-black/10 font-bold">ENTER</span>
                      </div>
                    )}
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
          <form onSubmit={send} className="flex gap-3 bg-black/60 border border-white/10 rounded-2xl px-4 items-center focus-within:border-[#81b64c]">
            <span className="text-[#81b64c] font-black font-mono"> {">"} </span>
            <input 
              type="text" 
              autoFocus 
              placeholder="/help" 
              value={ipt} 
              onChange={(e) => {
                const isDel = e.target.value.length < ipt.length;
                if (isDel) beep(150, 0.05, 0.02); else beep(600, 0.03, 0.02);
                setIpt(e.target.value);
              }} 
              onKeyDown={onKey} 
              className="flex-1 bg-transparent py-4 text-xs font-mono outline-none text-white" 
              disabled={loading} 
            />
            {ipt.trim() && <button type="submit" disabled={loading} className="text-[#81b64c]"><Send size={16} /></button>}
          </form>
          <AnimatePresence>
            {msg && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute left-5 right-5 -top-10 bg-[#81b64c] text-black text-[9px] font-black px-4 py-2 rounded-xl flex items-center justify-between shadow-xl">
              <div className="flex items-center gap-2"><Check size={14} />{msg}</div>
            </motion.div>}
          </AnimatePresence>
        </div>
      </div>
      <style>{`.custom-scrollbar::-webkit-scrollbar { width: 4px; } .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.05); border-radius: 10px; }`}</style>
    </div>
  );
}
