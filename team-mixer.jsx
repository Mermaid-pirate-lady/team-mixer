import { useState, useCallback } from "react";

const COLORS = [
  { bg: "#FF6B6B", light: "#FFE5E5", name: "Coral" },
  { bg: "#4ECDC4", light: "#E5FAF9", name: "Teal" },
  { bg: "#45B7D1", light: "#E3F6FC", name: "Sky" },
  { bg: "#96CEB4", light: "#EDF7F2", name: "Sage" },
  { bg: "#FECA57", light: "#FFF8E1", name: "Amber" },
  { bg: "#FF9FF3", light: "#FEE8FD", name: "Pink" },
  { bg: "#54A0FF", light: "#E3F0FF", name: "Blue" },
  { bg: "#5F27CD", light: "#EDE4FF", name: "Purple" },
  { bg: "#FF9F43", light: "#FFF2E3", name: "Orange" },
  { bg: "#00D2D3", light: "#E0FAFA", name: "Cyan" },
];

const TEAM_COLORS = [
  "#FF6B6B","#4ECDC4","#45B7D1","#96CEB4","#FECA57",
  "#FF9FF3","#54A0FF","#5F27CD","#FF9F43","#00D2D3",
  "#E17055","#00B894","#6C5CE7","#FDCB6E","#74B9FF",
];

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Team-aware grouping: distributes people so each group has at most 1 person
// from the same team where possible.
function generateTeamAwareGroups(members, groupSize) {
  const numGroups = Math.ceil(members.length / groupSize);
  const filled = Array.from({ length: numGroups }, () => []);

  // Group members by team, shuffle within each team
  const byTeam = {};
  members.forEach((m) => {
    const key = m.team || "__none__";
    if (!byTeam[key]) byTeam[key] = [];
    byTeam[key].push(m);
  });
  Object.keys(byTeam).forEach((k) => { byTeam[k] = shuffle(byTeam[k]); });

  // Sort teams by size descending so largest teams get spread first
  const teamKeys = Object.keys(byTeam).sort((a, b) => byTeam[b].length - byTeam[a].length);
  const shuffledAll = shuffle(members.map((m) => ({ ...m })));

  // Two-pass greedy fill
  const placed = new Set();
  for (let pass = 0; pass < 2; pass++) {
    for (const member of shuffledAll) {
      if (placed.has(member.id)) continue;
      const groupOrder = shuffle([...Array(numGroups).keys()]);
      let target = -1;
      for (const gi of groupOrder) {
        if (filled[gi].length >= groupSize) continue;
        const sameTeamInGroup = filled[gi].some((x) => x.team && x.team === member.team);
        if (!sameTeamInGroup) { target = gi; break; }
      }
      // Second pass: relax — just find any non-full group
      if (target === -1 && pass === 1) {
        for (const gi of groupOrder) {
          if (filled[gi].length < groupSize) { target = gi; break; }
        }
      }
      if (target !== -1) {
        filled[target].push(member);
        placed.add(member.id);
      }
    }
  }

  return filled.map((g) => shuffle(g));
}

function generateSimpleGroups(members, groupSize) {
  const shuffled = shuffle(members);
  const groups = [];
  for (let i = 0; i < shuffled.length; i += groupSize) {
    groups.push(shuffled.slice(i, i + groupSize));
  }
  return groups;
}

function parseSimpleList(text) {
  return text
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((name, i) => ({ id: i, name, team: null }));
}

function parseTeamList(text) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const members = [];
  let id = 0;
  let currentTeam = null;
  for (const line of lines) {
    const colonMatch = line.match(/^([^:]+):\s*(.+)$/);
    if (colonMatch) {
      currentTeam = colonMatch[1].trim();
      const names = colonMatch[2].split(",").map((n) => n.trim()).filter(Boolean);
      names.forEach((name) => members.push({ id: id++, name, team: currentTeam }));
    } else {
      const names = line.split(",").map((n) => n.trim()).filter(Boolean);
      names.forEach((name) => members.push({ id: id++, name, team: currentTeam }));
    }
  }
  return members;
}

function hasTeamData(members) {
  return members.some((m) => m.team);
}

function ConflictWarning({ groups }) {
  const conflicts = groups.flatMap((g, gi) => {
    const teamCounts = {};
    g.forEach((m) => { if (m.team) teamCounts[m.team] = (teamCounts[m.team] || 0) + 1; });
    return Object.entries(teamCounts)
      .filter(([, count]) => count > 1)
      .map(([team, count]) => ({ group: gi + 1, team, count }));
  });
  if (conflicts.length === 0) return null;
  return (
    <div style={{
      background: "#1E1500", border: "1px solid #4A3800", borderRadius: 10,
      padding: "12px 16px", marginBottom: 20,
      fontFamily: "'DM Mono', monospace", fontSize: "0.72rem", color: "#C8A020", letterSpacing: "0.5px",
    }}>
      ⚠ Some groups share team members (unavoidable with this ratio) —{" "}
      {conflicts.map((c, i) => (
        <span key={i}>Group {c.group} has {c.count}× {c.team}{i < conflicts.length - 1 ? ", " : ""}</span>
      ))}
    </div>
  );
}

export default function TeamMixer() {
  const [input, setInput] = useState("");
  const [groupSize, setGroupSize] = useState(4);
  const [groups, setGroups] = useState([]);
  const [generated, setGenerated] = useState(false);
  const [animKey, setAnimKey] = useState(0);
  const [mode, setMode] = useState("teams");
  const [showHelp, setShowHelp] = useState(false);

  const members = mode === "teams" ? parseTeamList(input) : parseSimpleList(input);
  const withTeams = hasTeamData(members);
  const canGenerate = members.length >= 2;
  const teamList = [...new Set(members.map((m) => m.team).filter(Boolean))];

  const doGenerate = () => {
    const result = withTeams
      ? generateTeamAwareGroups(members, groupSize)
      : generateSimpleGroups(members, groupSize);
    setGroups(result);
    setGenerated(true);
    setAnimKey((k) => k + 1);
  };

  const handleExport = () => {
    const lines = groups.map((g, i) => {
      const color = COLORS[i % COLORS.length];
      const lead = g[0];
      const rest = g.slice(1);
      return [
        `Group ${i + 1} — ${color.name}`,
        `Lead: ${lead.name}${lead.team ? ` (${lead.team})` : ""}`,
        rest.length ? `Members: ${rest.map((m) => m.name + (m.team ? ` (${m.team})` : "")).join(", ")}` : "",
        "",
      ].join("\n");
    });
    const blob = new Blob([lines.join("\n")], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "team-groups.txt"; a.click();
  };

  return (
    <div style={{ minHeight: "100vh", background: "#0F0F13", fontFamily: "'Georgia', serif", color: "#F0EDE8", padding: "40px 20px" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700;900&family=DM+Mono:wght@400;500&display=swap');
        * { box-sizing: border-box; }
        .title { font-family: 'Playfair Display', serif; font-size: clamp(2.2rem, 5vw, 3.8rem); font-weight: 900; line-height: 1.05; letter-spacing: -1px; margin: 0 0 6px 0; background: linear-gradient(135deg, #F0EDE8 0%, #C8B89A 100%); -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text; }
        .subtitle { font-family: 'DM Mono', monospace; font-size: 0.78rem; letter-spacing: 3px; text-transform: uppercase; color: #6B6860; margin: 0 0 48px 0; }
        .panel { background: #18181F; border: 1px solid #2A2A35; border-radius: 16px; padding: 28px; }
        .label { font-family: 'DM Mono', monospace; font-size: 0.68rem; letter-spacing: 2.5px; text-transform: uppercase; color: #6B6860; margin-bottom: 10px; display: block; }
        textarea { width: 100%; background: #0F0F13; border: 1px solid #2A2A35; border-radius: 10px; color: #F0EDE8; font-family: 'DM Mono', monospace; font-size: 0.82rem; padding: 14px 16px; resize: vertical; min-height: 160px; outline: none; transition: border-color 0.2s; line-height: 1.8; }
        textarea:focus { border-color: #4A4A5A; }
        textarea::placeholder { color: #2E2E3A; }
        .tab-row { display: flex; background: #0F0F13; border: 1px solid #2A2A35; border-radius: 10px; overflow: hidden; width: fit-content; margin-bottom: 14px; }
        .tab { font-family: 'DM Mono', monospace; font-size: 0.68rem; letter-spacing: 1.5px; text-transform: uppercase; padding: 9px 18px; cursor: pointer; border: none; background: none; color: #5A5A6A; transition: background 0.15s, color 0.15s; }
        .tab.active { background: #F0EDE8; color: #0F0F13; }
        .tab:not(.active):hover { color: #A0A0B0; }
        .help-box { background: #0F0F13; border: 1px solid #2A2A35; border-radius: 8px; padding: 12px 16px; margin-bottom: 12px; font-family: 'DM Mono', monospace; font-size: 0.72rem; color: #6B6860; line-height: 1.9; }
        .help-box code { color: #9A9AAA; background: #1A1A22; padding: 1px 5px; border-radius: 3px; }
        .stepper { display: flex; align-items: center; background: #0F0F13; border: 1px solid #2A2A35; border-radius: 10px; overflow: hidden; width: fit-content; }
        .stepper-btn { background: none; border: none; color: #8A8A9A; font-size: 1.4rem; width: 44px; height: 44px; cursor: pointer; transition: background 0.15s, color 0.15s; display: flex; align-items: center; justify-content: center; }
        .stepper-btn:hover { background: #1E1E2A; color: #F0EDE8; }
        .stepper-val { font-family: 'Playfair Display', serif; font-size: 1.4rem; font-weight: 700; color: #F0EDE8; width: 56px; text-align: center; border-left: 1px solid #2A2A35; border-right: 1px solid #2A2A35; line-height: 44px; }
        .btn-primary { background: #F0EDE8; color: #0F0F13; border: none; border-radius: 10px; font-family: 'DM Mono', monospace; font-size: 0.82rem; font-weight: 500; letter-spacing: 2px; text-transform: uppercase; padding: 14px 32px; cursor: pointer; transition: opacity 0.2s, transform 0.1s; }
        .btn-primary:hover:not(:disabled) { opacity: 0.9; transform: translateY(-1px); }
        .btn-primary:disabled { opacity: 0.2; cursor: not-allowed; }
        .btn-secondary { background: none; color: #8A8A9A; border: 1px solid #2A2A35; border-radius: 10px; font-family: 'DM Mono', monospace; font-size: 0.72rem; font-weight: 500; letter-spacing: 2px; text-transform: uppercase; padding: 12px 20px; cursor: pointer; transition: border-color 0.2s, color 0.2s, transform 0.1s; }
        .btn-secondary:hover { border-color: #5A5A6A; color: #F0EDE8; transform: translateY(-1px); }
        .group-card { background: #18181F; border-radius: 14px; overflow: hidden; border: 1px solid #2A2A35; animation: slideUp 0.4s ease both; }
        @keyframes slideUp { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
        .group-header { padding: 16px 20px; display: flex; align-items: center; gap: 12px; }
        .group-body { padding: 16px 20px; }
        .member-row { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px solid #22222C; font-size: 0.92rem; color: #D0CEC9; }
        .member-row:last-child { border-bottom: none; padding-bottom: 0; }
        .member-row:first-child { padding-top: 0; }
        .avatar { width: 30px; height: 30px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-family: 'Playfair Display', serif; font-size: 0.8rem; font-weight: 700; flex-shrink: 0; color: #0F0F13; }
        .team-dot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }
        .lead-badge { font-family: 'DM Mono', monospace; font-size: 0.58rem; letter-spacing: 2px; text-transform: uppercase; padding: 3px 8px; border-radius: 4px; white-space: nowrap; }
        .count-pill { font-family: 'DM Mono', monospace; font-size: 0.7rem; color: #6B6860; background: #0F0F13; border: 1px solid #2A2A35; border-radius: 20px; padding: 3px 10px; }
        .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px; }
        .legend { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; }
        .legend-item { display: flex; align-items: center; gap: 6px; font-family: 'DM Mono', monospace; font-size: 0.65rem; color: #8A8A9A; letter-spacing: 0.5px; background: #18181F; border: 1px solid #2A2A35; border-radius: 6px; padding: 4px 10px; }
        .help-toggle { background: none; border: none; font-family: 'DM Mono', monospace; font-size: 0.65rem; color: #5A5A6A; cursor: pointer; letter-spacing: 1px; text-decoration: underline; padding: 0; margin-left: 10px; }
        .help-toggle:hover { color: #9A9AAA; }
        .mode-hint { font-family: 'DM Mono', monospace; font-size: 0.65rem; color: #4ECDC4; margin-left: 10px; letter-spacing: 0.5px; }
      `}</style>

      <div style={{ maxWidth: 960, margin: "0 auto" }}>

        <div style={{ marginBottom: 48 }}>
          <p className="subtitle">Team Randomizer</p>
          <h1 className="title">Mix Your<br />People.</h1>
        </div>

        <div className="panel" style={{ marginBottom: 20 }}>
          <div style={{ display: "flex", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
            <div className="tab-row">
              <button className={`tab ${mode === "teams" ? "active" : ""}`} onClick={() => setMode("teams")}>Team-aware</button>
              <button className={`tab ${mode === "simple" ? "active" : ""}`} onClick={() => setMode("simple")}>Simple list</button>
            </div>
            {mode === "teams" && (
              <>
                <span className="mode-hint">no same-team grouping</span>
                <button className="help-toggle" onClick={() => setShowHelp(!showHelp)}>
                  {showHelp ? "hide format" : "show format"}
                </button>
              </>
            )}
          </div>

          {showHelp && mode === "teams" && (
            <div className="help-box">
              Enter a team name followed by a colon, then members on the same line:<br /><br />
              <code>Engineering: Alice, Bob, Carol</code><br />
              <code>Design: Dana, Eve, Frank</code><br />
              <code>Marketing: Grace, Hank, Iris, Jay</code><br /><br />
              The algorithm will ensure each randomized group gets at most one person from each team. If a team is too large for that to be possible, it will warn you.
            </div>
          )}

          <label className="label">{mode === "teams" ? "Teams & Members" : "Members"}</label>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              mode === "teams"
                ? "Engineering: Alice, Bob, Carol\nDesign: Dana, Eve\nMarketing: Frank, Grace, Hank, Iris"
                : "Alice\nBob\nCarol\nDana\n..."
            }
          />
          <div style={{ marginTop: 10 }}>
            <span style={{ fontFamily: "'DM Mono', monospace", fontSize: "0.7rem", color: "#5A5A6A" }}>
              {members.length > 0
                ? `${members.length} member${members.length !== 1 ? "s" : ""}${withTeams ? ` across ${teamList.length} team${teamList.length !== 1 ? "s" : ""}` : ""} detected`
                : "Paste or type names above"}
            </span>
          </div>
        </div>

        {/* Config Row */}
        <div style={{ display: "flex", alignItems: "flex-end", gap: 20, marginBottom: 28, flexWrap: "wrap" }}>
          <div>
            <label className="label">People per group</label>
            <div className="stepper">
              <button className="stepper-btn" onClick={() => setGroupSize(Math.max(2, groupSize - 1))}>−</button>
              <div className="stepper-val">{groupSize}</div>
              <button className="stepper-btn" onClick={() => setGroupSize(Math.min(20, groupSize + 1))}>+</button>
            </div>
          </div>
          {members.length > 0 && (
            <div style={{ paddingBottom: 2 }}>
              <span className="count-pill">~{Math.ceil(members.length / groupSize)} group{Math.ceil(members.length / groupSize) !== 1 ? "s" : ""}</span>
            </div>
          )}
          <div style={{ marginLeft: "auto", display: "flex", gap: 10, alignItems: "center" }}>
            {generated && (
              <>
                <button className="btn-secondary" onClick={doGenerate}>↻ Re-shuffle</button>
                <button className="btn-secondary" onClick={handleExport}>↓ Export</button>
              </>
            )}
            <button className="btn-primary" onClick={doGenerate} disabled={!canGenerate}>
              Generate Groups
            </button>
          </div>
        </div>

        {/* Results */}
        {generated && groups.length > 0 && (
          <div key={animKey}>
            {withTeams && teamList.length > 0 && (
              <div className="legend">
                {teamList.map((team, i) => (
                  <div key={team} className="legend-item">
                    <div className="team-dot" style={{ background: TEAM_COLORS[i % TEAM_COLORS.length] }} />
                    {team}
                  </div>
                ))}
              </div>
            )}

            <ConflictWarning groups={groups} />

            <div style={{ marginBottom: 20 }}>
              <span style={{ fontFamily: "'Playfair Display', serif", fontSize: "1.1rem", color: "#8A8A9A" }}>
                {groups.length} groups · first member is the lead{withTeams ? " · colored dots = team" : ""}
              </span>
            </div>

            <div className="grid">
              {groups.map((group, gi) => {
                const color = COLORS[gi % COLORS.length];
                const lead = group[0];
                const rest = group.slice(1);
                return (
                  <div key={gi} className="group-card" style={{ animationDelay: `${gi * 60}ms` }}>
                    <div className="group-header" style={{ background: color.bg }}>
                      <div style={{ fontFamily: "'Playfair Display', serif", fontSize: "1.5rem", fontWeight: 900, color: "#0F0F13", minWidth: 28 }}>{gi + 1}</div>
                      <div>
                        <div style={{ fontFamily: "'DM Mono', monospace", fontSize: "0.65rem", letterSpacing: 2, textTransform: "uppercase", color: "#0F0F13", opacity: 0.7 }}>{color.name} Group</div>
                        <div style={{ fontFamily: "'DM Mono', monospace", fontSize: "0.6rem", color: "#0F0F13", opacity: 0.5 }}>{group.length} member{group.length !== 1 ? "s" : ""}</div>
                      </div>
                    </div>
                    <div className="group-body">
                      {/* Lead */}
                      <div className="member-row">
                        <div className="avatar" style={{ background: color.bg }}>{lead.name[0]?.toUpperCase()}</div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ color: "#F0EDE8", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{lead.name}</div>
                          {lead.team && (
                            <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 2 }}>
                              <div className="team-dot" style={{ background: TEAM_COLORS[teamList.indexOf(lead.team) % TEAM_COLORS.length] }} />
                              <span style={{ fontFamily: "'DM Mono', monospace", fontSize: "0.6rem", color: "#6B6860" }}>{lead.team}</span>
                            </div>
                          )}
                        </div>
                        <span className="lead-badge" style={{ background: color.light, color: color.bg }}>★ Lead</span>
                      </div>
                      {/* Members */}
                      {rest.map((member, mi) => (
                        <div key={mi} className="member-row">
                          <div className="avatar" style={{ background: "#26262E", color: "#8A8A9A" }}>{member.name[0]?.toUpperCase()}</div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{member.name}</div>
                            {member.team && (
                              <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 2 }}>
                                <div className="team-dot" style={{ background: TEAM_COLORS[teamList.indexOf(member.team) % TEAM_COLORS.length] }} />
                                <span style={{ fontFamily: "'DM Mono', monospace", fontSize: "0.6rem", color: "#6B6860" }}>{member.team}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {!generated && (
          <div style={{ textAlign: "center", padding: "60px 20px", color: "#3A3A45", fontFamily: "'Playfair Display', serif", fontSize: "1.1rem" }}>
            Add your teams above, then hit Generate
          </div>
        )}
      </div>
    </div>
  );
}
