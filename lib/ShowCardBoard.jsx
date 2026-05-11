"use client";
import { useEffect, useState } from "react";

function predictionOptions(card) {
  const isMatch = /Match|Title/i.test(card.card_type || "");
  const isSegment = /Segment|Promo|Return|Surprise/i.test(card.card_type || "");

  if (isMatch && card.participants?.length >= 2) {
    return [
      { type: "Winner Prediction", picks: [`${card.participants[0]} wins`, `${card.participants[1]} wins`], multiplier: 2 },
      { type: "Match Length", picks: ["Over 10 minutes", "Under 10 minutes"], multiplier: 2 },
      { type: "Finish Type", picks: ["Clean finish", "Interference / DQ / No contest"], multiplier: 2 }
    ];
  }

  if (/Title/i.test(card.card_type || "")) {
    return [
      { type: "Title Result", picks: ["Champion retains", "Title changes hands"], multiplier: 3 },
      { type: "Match Length", picks: ["Over 12 minutes", "Under 12 minutes"], multiplier: 2 }
    ];
  }

  if (isSegment) {
    return [
      { type: "Segment Outcome", picks: ["Physicality happens", "No physicality"], multiplier: 2 },
      { type: "Segment Length", picks: ["Over 6 minutes", "Under 6 minutes"], multiplier: 2 },
      { type: "Surprise", picks: ["Surprise return/debut", "No surprise"], multiplier: 3 }
    ];
  }

  return [
    { type: "Show Prop", picks: ["Happens on the show", "Does not happen"], multiplier: 2 },
    { type: "Segment Length", picks: ["Over 5 minutes", "Under 5 minutes"], multiplier: 2 }
  ];
}

export default function ShowCardBoard({ onWager, compact = false }) {
  const [data,setData] = useState({ byShow: {}, cards: [] });
  const [active,setActive] = useState("Raw");
  const [loading,setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const res = await fetch("/api/show-cards", { cache: "no-store" }).then(r=>r.json()).catch(()=>({ byShow:{}, cards:[] }));
    setData(res);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  const tabs = ["Raw","SmackDown","PLE","NXT","Other"];
  const cards = (data.byShow?.[active] || []).slice(0, compact ? 4 : 12);

  return (
    <section className="live-panel">
      <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"center",flexWrap:"wrap"}}>
        <div>
          <strong><span className="status-dot"></span>Upcoming Show Card</strong>
          <div className="small">Matches, segments, and prediction options for the next live shows.</div>
        </div>
        <button style={{maxWidth:180}} onClick={load}>{loading ? "Loading..." : "Refresh Card"}</button>
      </div>

      <div className="menu-row" style={{marginTop:10}}>
        {tabs.map(t => (
          <button key={t} className={active===t ? "gold" : ""} onClick={() => setActive(t)}>
            {t} ({data.byShow?.[t]?.length || 0})
          </button>
        ))}
      </div>

      <section className="show-card-board">
        {cards.length === 0 && <div className="show-card-match"><strong>No card items found yet</strong><p className="small">Check closer to showtime or refresh the card.</p></div>}
        {cards.map(card => {
          const markets = predictionOptions(card);
          return (
            <div className="show-card-match" key={card.id}>
              <div className="match-main">
                <div>
                  <div className="kicker">{card.show} · {card.card_type}</div>
                  <div className="match-vs">
                    {card.participants?.length >= 2 ? `${card.participants[0]} vs ${card.participants[1]}` : card.headline}
                  </div>
                  {card.participants?.length >= 2 && <p className="small">{card.headline}</p>}
                  <div className="match-meta">
                    <span className="source-pill">Prediction confidence {card.confidence}%</span>
                    <span className="source-pill">{card.card_type}</span>
                  </div>
                  <div className="card-confidence"><span style={{width:`${card.confidence}%`}}></span></div>
                </div>
              </div>

              {!compact && (
                <div className="bet-buttons">
                  {markets.map((m, idx) => (
                    <div className="card" key={idx}>
                      <strong>{m.type}</strong>
                      <p className="small">{m.picks.join(" / ")}</p>
                      <span className="badge">{m.multiplier}x</span>
                      {onWager && <button style={{marginTop:10}} onClick={() => onWager(card, m)}>Make Prediction</button>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </section>
    </section>
  );
}