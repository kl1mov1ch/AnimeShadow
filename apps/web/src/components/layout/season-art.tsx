import type { SiteSeason } from "@animeshadow/shared";
import type { CSSProperties } from "react";
import "./season-art.css";

const flakes = Array.from({ length: 38 }, (_, i) => ({
  left: `${(i * 43 + 3) % 100}%`,
  width: i % 7 === 0 ? "11px" : `${2 + (i * 13) % 4}px`,
  animationDuration: `${12 + i * 7 % 14}s`,
  animationDelay: `-${(i * 8.67) % 24}s`,
  "--drift": `${(i % 2 ? 1 : -1) * (14 + i * 11 % 35)}px`,
} as CSSProperties));

export function Festoon({ season }: { season: SiteSeason }) {
  if (season === "default") return null;
  const winter = season === "winter";
  return (
    <div aria-hidden className="festoon" data-season={season}>
      {Array.from({ length: 12 }, (_, i) => (
        <svg key={i} viewBox="0 0 200 30" width="200" height="30" fill="none">
          <path d="M0 0Q100 30 200 0" stroke="#151222" strokeWidth="2.8" />
          <path d="M0 0Q100 30 200 0" stroke={winter ? "#b1bfdb" : "#c28445"} strokeOpacity=".55" />
          {[20,60,100,140,180].map((x, j) => (
            <g key={j} transform={`translate(${x} ${.0015*x*(200-x)}) rotate(${(j-2)*6})`}>
              <path d="M-2 0h4v5h-4z" fill="#605371" />
              {winter ? (
                <g className="festoon-light" style={{ color: ["#ff586f","#ffdb83","#72edcb","#9bc9ff","#fa8fdd"][(j+i)%5], animationDelay: `-${(i+j)*.58}s` }}>
                  <ellipse cy="8" rx="3.3" ry="5.1" fill="currentColor" />
                  <ellipse cx="-1" cy="7" rx=".9" ry="2.4" fill="white" />
                </g>
              ) : j%2 === 0 ? (
                <g className="festoon-light" style={{color:"#ff872f",animationDelay:`-${i+j}s`}}>
                  <path fill="currentColor" d="M0 4C-12 0-10 18 0 15C10 18 12 0 0 4" />
                  <path fill="#291128" d="M-6 7l5 2-4 1M6 7L1 9l4 1M-4 11l4 1 4-1q-4 6-8 0" />
                </g>
              ) : <path fill="#8f74bf" d="M0 6L-3 3v3Q-7 1-13 3Q-9 5-9 10Q-4 8 0 15Q4 8 9 10Q9 5 13 3Q7 1 3 6V3Z" />}
            </g>
          ))}
        </svg>
      ))}
    </div>
  );
}

export function SeasonScene({ season }: { season: SiteSeason }) {
  if (season === "default") return null;
  return (
    <div className="season-scene" data-season={season} aria-hidden>
      {flakes.map((style, index) => <i key={index} style={style} />)}
      {season === "winter" && <svg className="snowbanks" preserveAspectRatio="none" viewBox="0 0 1200 100">
        <defs>
          <linearGradient id="bank-light" x2="0" y2="1">
            <stop stopColor="#e9faff" /><stop offset=".35" stopColor="#a1bdeb" /><stop offset="1" stopColor="#41476f" />
          </linearGradient>
        </defs>
        <path d="M0 15Q49 -7 127 49T355 86Q600 114 830 88T1070 42Q1150 -2 1200 24V100H0Z" fill="#8397ca" opacity=".58" />
        <path d="M0 12C90 14 120 86 262 73S507 105 600 100Q755 94 869 89C1100 83 1050 14 1200 8V100H0Z" fill="url(#bank-light)" />
        <path d="M0 46Q65 27 131 70T352 97H0ZM1200 45Q1142 46 1093 78T821 100H1200Z" fill="url(#bank-light)" />
      </svg>}
    </div>
  );
}
