import type { SiteSeason } from "@animeshadow/shared";
import type { CSSProperties } from "react";
import { Charm } from "./holiday-charms";
import "./season-art.css";

const flakes = Array.from({ length: 84 }, (_, i) => ({
  left: `${(i * 43.59 + 3) % 100}%`,
  width: i % 11 === 0 ? "8px" : `${1.2 + (i * 7.31) % 3.4}px`,
  animationDuration: `${(i % 11 === 0 ? 8 : 13) + i * 3.73 % 12}s`,
  animationDelay: `-${(i * 8.67) % 24}s`,
  "--drift": `${(i % 2 ? 1 : -1) * (26 + i * 11 % 60)}px`,
} as CSSProperties));

export function Festoon({ season }: { season: SiteSeason }) {
  if (season === "default") return null;
  const winter = season === "winter";
  return (
    <div aria-hidden className="festoon" data-season={season}>
      {winter && <svg width="0" height="0" className="festoon-defs">
        <defs>
          {["#e9234b","#e29930","#479ec2"].map((tone,i) =>
            <radialGradient id={"bauble-"+i} key={tone} cx=".32" cy=".24" r=".78">
              <stop stopColor="#fff8d9"/><stop offset=".25" stopColor={tone}/>
              <stop offset=".8" stopColor={["#810330","#a84b0d","#1c365d"][i]}/><stop offset="1" stopColor={tone}/>
            </radialGradient>)}
        </defs>
      </svg>}
      {Array.from({ length: 16 }, (_, i) => (
        <svg key={i} viewBox="0 0 200 38" width="200" height="38" overflow="visible" fill="none">
          <path d="M0 0Q100 30 200 0" stroke="#151222" strokeWidth="2.8" />
          <path d="M0 0Q100 30 200 0" stroke={winter ? "#b1bfdb" : "#c28445"} strokeOpacity=".55" />
          {winter && <g>
            <path d="M0 0Q100 30 200 0" stroke="#284640" strokeWidth="4"/>
            <path d="M0 0Q100 30 200 0" stroke="#91b9a2" strokeWidth="2" strokeDasharray="1 3" />
            <g transform="translate(0 1)">
              <g className="fir-toy" style={{animationDelay:-i*1.7+"s"}}>
                <path d="M0 0V12" stroke="#ffd587"/>
                <path d="M-3 10H3V14H-3Z" fill="#ffc766"/>
                <circle cy="20" r="7.5" fill={`url(#bauble-${i%3})`} stroke="#ffe2a8" strokeWidth=".55"/>
                <path d="M-7 19L-4 22L0 19L4 22L7 19" fill="none" stroke="#ffedc8" strokeWidth=".9"/>
              </g>
            </g>
          </g>}
          {[20,60,100,140,180].map((x, j) => (
            <g key={j} transform={`translate(${x} ${.0015*x*(200-x)}) rotate(${(j-2)*6})`}>
              <path d="M-2 0h4v5h-4z" fill="#605371" />
              {winter && j===2 ? <g className="fir-toy" style={{animationDelay:-i*.71+"s"}}>
                <path fill="#ffc865" stroke="#fff1ae" strokeWidth=".7" d="M0 3L2 8L8 9L4 13L5 19L0 16L-5 19L-4 13L-8 9L-2 8Z"/>
                <path fill="#fff3ba" d="M0 3V12L-8 9L-2 8Z M0 12L5 19L0 16Z"/>
              </g> : winter ? (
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
      {flakes.slice(0,season === "winter" ? 84 : 38).map((style, index) => <i key={index} style={style} />)}
      {season === "winter" && [4, 90, 29, 68, 13, 81].map((left, n) => (
        <Charm key={n} index={n} falling style={{
          left: left + "%",
          animationDuration: (24 + (n * 7) % 13) + "s",
          animationDelay: -(n * 5 + 3) + "s",
          "--gust": n % 2 ? "-2.4vw" : "2.4vw",
          "--diameter": (24 + (n * 11) % 17) + "px",
        } as CSSProperties} />
      ))}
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
