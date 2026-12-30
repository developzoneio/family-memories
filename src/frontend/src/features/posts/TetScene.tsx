type WavesProps = {
  from: number;
  count: number;
  y: number;
};

/** A row of waves, one beside the other. */
function Waves({ from, count, y }: WavesProps) {
  return Array.from({ length: count }, (_, index) => (
    <use key={index} href="#tet-wave" x={from + index * 32} y={y} />
  ));
}

/** The goat before the sun, in folk patterns: decoration of the Tết banner, drawn for this app. */
export function TetScene() {
  return (
    <svg
      viewBox="0 0 230 140"
      aria-hidden="true"
      focusable="false"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="absolute top-0 right-0 h-full w-auto overflow-visible @max-[19rem]/tet:-right-9 @max-[14rem]/tet:hidden"
    >
      <defs>
        <g id="tet-flower">
          <g className="fill-tet-petal">
            <circle cy="-5.2" r="3.9" />
            <circle cy="-5.2" r="3.9" transform="rotate(72)" />
            <circle cy="-5.2" r="3.9" transform="rotate(144)" />
            <circle cy="-5.2" r="3.9" transform="rotate(216)" />
            <circle cy="-5.2" r="3.9" transform="rotate(288)" />
          </g>
          <g className="stroke-tet-stamen" strokeWidth="0.9">
            <path d="M0 0V-4.6" />
            <path d="M0 0V-4.6" transform="rotate(72)" />
            <path d="M0 0V-4.6" transform="rotate(144)" />
            <path d="M0 0V-4.6" transform="rotate(216)" />
            <path d="M0 0V-4.6" transform="rotate(288)" />
          </g>
          <circle className="fill-tet-pistil" r="1.7" />
        </g>
        <g id="tet-wave">
          <circle className="fill-tet-deep" r="17" />
          <g className="stroke-tet-line" strokeWidth="1.3">
            <circle r="16.3" />
            <circle r="11.5" />
            <circle r="6.8" />
            <circle r="2.3" />
          </g>
        </g>
        <g id="tet-cloud">
          <path
            className="fill-tet-cloud"
            d="M0 12C-7 12-7 3 0 3 0-5 12-7 15 0 20-6 31-3 30 4 38 2 40 12 32 12Z"
          />
          <path
            className="stroke-tet-pattern"
            d="M5 8c0-4 6-4 6 0 0 2-3 2-3 0M19 7c0-5 7-5 7 0 0 2-3 2-3 0"
            strokeWidth="1.2"
          />
        </g>
      </defs>
      <circle className="fill-tet-halo" cx="132" cy="68" r="60" />
      <circle className="fill-tet-sun" cx="132" cy="68" r="51" />
      {/* One row after the other, so that the wide part joins without a seam */}
      <g className="hidden @min-[30rem]/tet:block">
        <Waves from={-420} count={15} y={140} />
      </g>
      <Waves from={60} count={6} y={140} />
      <g className="hidden @min-[30rem]/tet:block">
        <Waves from={-436} count={16} y={149} />
      </g>
      <Waves from={76} count={5} y={149} />
      <g className="hidden @min-[30rem]/tet:block">
        <use href="#tet-cloud" transform="translate(-78 34) scale(1.05)" />
        <use
          href="#tet-cloud"
          transform="translate(-18 74) scale(.8)"
          opacity="0.9"
        />
        <use
          href="#tet-cloud"
          transform="translate(10 22) scale(.55)"
          opacity="0.8"
        />
        <g className="fill-tet-petal">
          <ellipse
            cx="-30"
            cy="26"
            rx="3"
            ry="2"
            transform="rotate(30 -30 26)"
          />
          <ellipse
            cx="34"
            cy="60"
            rx="3"
            ry="2"
            transform="rotate(-30 34 60)"
          />
          <ellipse
            cx="-62"
            cy="88"
            rx="2.6"
            ry="1.7"
            transform="rotate(15 -62 88)"
          />
        </g>
        <use
          href="#tet-flower"
          transform="translate(24 104) scale(.8) rotate(20)"
        />
      </g>
      {/* Goat, facing the words */}
      <g
        className="stroke-tet-ink"
        transform="translate(192 24) scale(-1.02 1.02)"
        strokeWidth="1.8"
      >
        <g className="fill-tet-fleece-shade">
          <path d="M36 66C35 78 42 80 40 88L37 101H44L50 88C52 82 54 78 55 72Z" />
          <path d="M66 70 66 101H73L78 72Z" />
        </g>
        <path
          className="fill-tet-horn-shade"
          d="M96 16C97 2 85-9 70-9 82-4 87 5 88 18Z"
        />
        <path
          className="fill-tet-fleece"
          d="M19 57C9 53 7 44 12 39 15 46 21 48 27 50Z"
        />
        <path
          className="fill-tet-fleece"
          d="M80 68C88 73 97 71 103 75L99 91 92 89 94 81 78 79Z"
        />
        <path className="fill-tet-ink" d="M99 91 92 89 91 93.5 98 95Z" />
        <path
          className="fill-tet-fleece"
          d="M22 64C19 76 28 80 25 88L20 101H27L34 88C37 82 42 80 44 74 56 77 72 79 84 73 90 68 93 60 95 49 96 44 97 40 100 38L109 39C115 39 118 33 114 29L104 19C98 13 87 15 84 22 80 28 78 35 72 40 64 46 54 46 40 45 26 44 17 51 19 60Z"
        />
        <path
          className="fill-tet-ink"
          d="M20 101H27L26 105H18ZM37 101H44L43 105H36ZM66 101H73L73 105H65Z"
        />
        <path
          className="fill-tet-horn"
          d="M89 19C87 3 71-6 54-1 68 2 76 10 79 25Z"
        />
        <path d="M84 8 79 13M77 2 73.5 7M69-1 67 2.5" strokeWidth="1.2" />
        <path
          className="fill-tet-ear"
          d="M85 25C75 23 68 27 66 34 74 36 82 33 87 29Z"
        />
        <path
          className="fill-tet-fleece"
          d="M102 38.5C102 46 105 51 110 55 111 48 111 43 109 39Z"
        />
        <path
          className="fill-tet-ink"
          d="M96 26C98 23 102 23 104 26 101 28 98 28 96 26Z"
          stroke="none"
        />
        <path d="M111 33 113 32" strokeWidth="1.3" />
        <circle
          className="fill-tet-pattern"
          cx="101"
          cy="32.5"
          r="2.4"
          opacity="0.55"
          stroke="none"
        />
        <g className="stroke-tet-pattern" strokeWidth="1.7">
          <path d="M33 61c2-1 4 1 3 3s-5 3-7 0 0-8 4-9 10 3 10 8-5 9-10 9" />
          <path d="M80 61c-2-1-4 1-3 3s5 3 6 0 0-8-4-9-9 3-9 8 4 8 8 8" />
        </g>
        <g className="stroke-tet-jade" strokeWidth="1.5">
          <path d="M48 70c4 3 10 3 15 1M49 50c4 1 9 1 13-1" />
          <path d="M29 82c1 2 0 4-1 6" />
        </g>
        <g stroke="none">
          <g className="fill-tet-pattern">
            <circle cx="56" cy="56" r="2.3" />
            <circle cx="60" cy="59" r="2.3" />
            <circle cx="58.5" cy="63.6" r="2.3" />
            <circle cx="53.5" cy="63.6" r="2.3" />
            <circle cx="52" cy="59" r="2.3" />
          </g>
          <circle className="fill-tet-horn" cx="56" cy="60" r="1.7" />
        </g>
        <g stroke="none">
          <use href="#tet-flower" transform="translate(76 41) scale(.62)" />
          <use href="#tet-flower" transform="translate(83 46) scale(.7)" />
          <use href="#tet-flower" transform="translate(91 47.5) scale(.62)" />
        </g>
      </g>
      <use href="#tet-cloud" transform="translate(75 99) scale(.9)" />
      <use href="#tet-cloud" transform="translate(168 104) scale(1.15)" />
      <use
        href="#tet-cloud"
        transform="translate(84 14) scale(.62)"
        opacity="0.9"
      />
      {/* Hoa mai from the corner */}
      <g className="stroke-tet-branch" strokeWidth="3.2">
        <path d="M232 78C222 62 214 50 204 40 196 32 186 24 170 18" />
        <path
          d="M214 51C214 38 210 24 212 8M222 63C214 64 206 68 200 76M190 27C186 34 184 38 184 44"
          strokeWidth="2.2"
        />
      </g>
      <g className="fill-tet-leaf">
        <path d="M170 18C162 17 158 12 158 7 166 7 170 12 170 18Z" />
        <path d="M200 76C194 82 188 82 184 80 188 74 194 73 200 76Z" />
        <path d="M212 8C208 3 208-1 210-5 215-1 215 4 212 8Z" />
      </g>
      <use href="#tet-flower" transform="translate(204 40) scale(1.45)" />
      <use
        href="#tet-flower"
        transform="translate(184 24) rotate(20) scale(1.15)"
      />
      <use
        href="#tet-flower"
        transform="translate(212 17) rotate(40) scale(1.15)"
      />
      <use
        href="#tet-flower"
        transform="translate(222 62) rotate(10) scale(1.25)"
      />
      <use
        href="#tet-flower"
        transform="translate(204 71) rotate(30) scale(.850)"
      />
      <use
        href="#tet-flower"
        transform="translate(184 44) rotate(50) scale(.700)"
      />
      <g className="fill-tet-petal">
        <circle cx="170" cy="18" r="2.6" />
        <circle cx="226" cy="42" r="2.6" />
        <ellipse cx="62" cy="52" rx="3" ry="2" transform="rotate(30 62 52)" />
        {/* Too near the title on the narrowest screens */}
        <ellipse
          className="@max-[19rem]/tet:hidden"
          cx="50"
          cy="84"
          rx="2.6"
          ry="1.7"
          transform="rotate(-25 50 84)"
        />
        <ellipse
          cx="190"
          cy="92"
          rx="2.8"
          ry="1.8"
          transform="rotate(40 190 92)"
        />
      </g>
    </svg>
  );
}
