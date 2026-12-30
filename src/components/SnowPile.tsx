/**
 * 雪の山イラスト。高さは cm に比例（線形スケール）し、
 * 右側の物差しも同じスケールで描くので、見た目と数値が一致する。
 */

interface SnowPileProps {
  valueCm: number;
  /** 黒パネル上に置くとき true */
  onDark?: boolean;
  className?: string;
}

/** 1cm あたりの px（viewBox 座標系）。150cm で約 128px。 */
const PX_PER_CM = 0.85;
const GROUND_Y = 164;
const MAX_TICK_CM = 150;

export function SnowPile({ valueCm, onDark = false, className }: SnowPileProps) {
  const height = Math.min(valueCm * PX_PER_CM, MAX_TICK_CM * PX_PER_CM);
  const peakY = GROUND_Y - Math.max(height, valueCm > 0 ? 3 : 0);
  const ink = onDark ? "#ffffff" : "#111111";
  const faint = onDark ? "rgb(255 255 255 / 0.35)" : "rgb(17 17 17 / 0.25)";
  const moundFill = onDark ? "#ffffff" : "#eaf1ff";
  const moundShade = onDark ? "#c9d9f8" : "#c7dbff";

  // 雪の山: 頂点が peakY のなだらかな丘
  const mound = [
    `M 24 ${GROUND_Y}`,
    `C 70 ${GROUND_Y - height * 0.25}, 96 ${peakY + height * 0.18}, 138 ${peakY}`,
    `C 178 ${peakY + height * 0.1}, 204 ${GROUND_Y - height * 0.3}, 248 ${GROUND_Y}`,
    "Z",
  ].join(" ");
  const shade = [
    `M 138 ${peakY}`,
    `C 178 ${peakY + height * 0.1}, 204 ${GROUND_Y - height * 0.3}, 248 ${GROUND_Y}`,
    `L 196 ${GROUND_Y}`,
    `C 176 ${GROUND_Y - height * 0.42}, 156 ${peakY + height * 0.34}, 138 ${peakY}`,
    "Z",
  ].join(" ");

  const ticks = [0, 50, 100, 150];

  return (
    <svg
      viewBox="0 0 320 184"
      className={className}
      role="img"
      aria-label={`雪の山の高さ ${valueCm}センチメートル。雪だるまの隣で雪遊びをしようとしている人`}
    >
      {/* 降る雪 */}
      {[
        [36, 26],
        [84, 14],
        [128, 34],
        [176, 18],
        [222, 40],
        [258, 22],
        [58, 58],
        [206, 66],
      ].map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2.4" fill={faint} />
      ))}

      {/* 雪の山 */}
      {valueCm > 0 ? (
        <>
          <path d={mound} fill={moundFill} stroke={ink} strokeWidth="2" strokeLinejoin="round" />
          <path d={shade} fill={moundShade} opacity="0.8" />
        </>
      ) : (
        <path
          d={`M 24 ${GROUND_Y} C 90 ${GROUND_Y - 5}, 180 ${GROUND_Y - 5}, 248 ${GROUND_Y}`}
          fill="none"
          stroke={faint}
          strokeWidth="2"
          strokeDasharray="1 6"
          strokeLinecap="round"
        />
      )}

      {/* 雪だるま（山の右、地面に立つ） */}
      <g stroke={ink} strokeWidth="2">
        <circle cx="272" cy={GROUND_Y - 14} r="14" fill={onDark ? "#ffffff" : "#ffffff"} />
        <circle cx="272" cy={GROUND_Y - 38} r="10" fill="#ffffff" />
      </g>
      <circle cx="268.5" cy={GROUND_Y - 40} r="1.6" fill="#111111" />
      <circle cx="275.5" cy={GROUND_Y - 40} r="1.6" fill="#111111" />
      <path
        d={`M 272 ${GROUND_Y - 37} l 9 2.5 l -9 2.5 Z`}
        fill="#f97316"
        stroke="#f97316"
        strokeLinejoin="round"
      />
      {/* マフラー */}
      <path
        d={`M 263 ${GROUND_Y - 29} h 18 l -2 6 h -14 Z`}
        fill="#1e5eff"
        stroke="#1e5eff"
        strokeLinejoin="round"
      />

      {/* 雪遊びをしようとしている人（雪だるまの左隣で雪玉を持つ） */}
      <g strokeLinecap="round" strokeLinejoin="round">
        {/* 足元の雪玉 */}
        <circle cx="218" cy={GROUND_Y - 4} r="5" fill="#ffffff" stroke={ink} strokeWidth="1.6" />
        <circle cx="226" cy={GROUND_Y - 3} r="4" fill="#ffffff" stroke={ink} strokeWidth="1.6" />

        {/* 脚とブーツ */}
        <path d="M232 148 v11 M244 148 v11" stroke="#1e3a5f" strokeWidth="6" />
        <path d="M226 162 h11 M239 162 h11" stroke="#111111" strokeWidth="4" />

        {/* 左腕 */}
        <path d="M230 134 L221 144" stroke="#f97316" strokeWidth="6" />
        <circle cx="220" cy="145" r="3.4" fill="#ffd9b3" stroke={ink} strokeWidth="1.4" />

        {/* コート */}
        <path
          d="M229 129 C234 126 243 126 247 129 L250 151 C243 154 233 154 226 151 Z"
          fill="#f97316"
          stroke={ink}
          strokeWidth="2"
        />
        <path d="M238 131 v20" stroke="#c2410c" strokeWidth="1.6" />
        <circle cx="238" cy="137" r="1.3" fill="#ffffff" />
        <circle cx="238" cy="143" r="1.3" fill="#ffffff" />

        {/* 雪だるまへ伸ばした右腕と雪玉 */}
        <path d="M246 134 L253 123" stroke="#f97316" strokeWidth="6" />
        <circle cx="254" cy="121" r="3.4" fill="#ffd9b3" stroke={ink} strokeWidth="1.4" />
        <circle cx="257" cy="114" r="6" fill="#ffffff" stroke={ink} strokeWidth="1.8" />
        <path d="M253 111 c2-2 5-2 7 0" fill="none" stroke="#c9d9f8" strokeWidth="1.6" />

        {/* 頭 */}
        <circle cx="238" cy="117" r="10" fill="#ffd9b3" stroke={ink} strokeWidth="2" />
        <circle cx="234.5" cy="118" r="1.3" fill="#111111" />
        <circle cx="241.5" cy="118" r="1.3" fill="#111111" />
        <path d="M235 122 c2 2 4 2 6 0" fill="none" stroke="#111111" strokeWidth="1.5" />
        <circle cx="231.5" cy="121.5" r="2" fill="#fda4af" opacity="0.75" />
        <circle cx="244.5" cy="121.5" r="2" fill="#fda4af" opacity="0.75" />

        {/* ニット帽 */}
        <path
          d="M227 114 C228 104 248 104 249 114 Z"
          fill="#1e5eff"
          stroke={ink}
          strokeWidth="2"
        />
        <rect x="226" y="112" width="24" height="5" rx="2.5" fill="#1748c9" stroke={ink} strokeWidth="1.6" />
        <circle cx="238" cy="103" r="4" fill="#ffffff" stroke={ink} strokeWidth="1.6" />

        {/* マフラー */}
        <path
          d="M229 127 h18 l-2 6 h-14 Z"
          fill="#38bdf8"
          stroke={ink}
          strokeWidth="1.6"
        />
        <path d="M231 132 l-2 9 h6 l1-8 Z" fill="#38bdf8" stroke={ink} strokeWidth="1.4" />
      </g>

      {/* 地面 */}
      <line x1="8" y1={GROUND_Y} x2="312" y2={GROUND_Y} stroke={ink} strokeWidth="2" />

      {/* 物差し */}
      <line x1="314" y1={GROUND_Y} x2="314" y2={GROUND_Y - MAX_TICK_CM * PX_PER_CM} stroke={faint} strokeWidth="1.5" />
      {ticks.map((tick) => {
        const y = GROUND_Y - tick * PX_PER_CM;
        return (
          <g key={tick}>
            <line x1="308" y1={y} x2="314" y2={y} stroke={faint} strokeWidth="1.5" />
            <text x="305" y={y + 3} textAnchor="end" fontSize="9" fill={faint}>
              {tick}
            </text>
          </g>
        );
      })}
      <text x="314" y={GROUND_Y - MAX_TICK_CM * PX_PER_CM - 6} textAnchor="end" fontSize="9" fill={faint}>
        cm
      </text>
    </svg>
  );
}
