/** Hills at sunset with a family before the sun: decoration of the banner of Home, drawn for this app. */
export function HomeScene() {
  return (
    <>
      <svg
        viewBox="0 0 400 140"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
        className="absolute inset-0 size-full @max-[17rem]/hero:hidden"
      >
        <path
          className="fill-hero-hill-far"
          d="M0 104C50 88 96 98 140 92S230 70 285 84 360 78 400 70V140H0Z"
        />
        <path
          className="fill-hero-hill-near"
          d="M0 120C60 106 120 116 180 108S310 98 400 104V140H0Z"
        />
      </svg>
      <svg
        viewBox="0 0 210 140"
        aria-hidden="true"
        focusable="false"
        fill="none"
        strokeLinecap="round"
        className="absolute -right-1.5 bottom-0 h-28 w-auto overflow-visible @max-[19rem]/hero:-right-4 @max-[17rem]/hero:hidden @min-[36rem]/hero:right-10 @min-[36rem]/hero:h-40"
      >
        <circle
          className="fill-hero-halo"
          cx="103"
          cy="58"
          r="44"
          opacity="0.55"
        />
        <circle className="fill-hero-sun" cx="103" cy="58" r="25" />
        <g
          className="hidden stroke-hero-bird @min-[36rem]/hero:inline"
          strokeWidth="1.6"
        >
          <path d="M28 30q5-5 9 0q4-5 9 0" />
          <path d="M52 18q4-4 7 0q3-4 7 0" />
        </g>
        <path
          className="fill-hero-ground"
          d="M-60 141C0 138 40 116 110 116S230 138 290 141Z"
        />
        <g data-slot="family">
          {/* Mother */}
          <path
            className="fill-hero-mother"
            d="M34 140C33 110 38 92 51 87L52 78H66L67 87C80 91 86 106 87 140Z"
          />
          <path
            className="fill-hero-hair"
            d="M44 62C43 47 51 40 59 40S75 47 74 62C74 74 77 82 74 89C66 94 52 94 44 89C41 82 44 74 44 62Z"
          />
          {/* Father */}
          <path
            className="fill-hero-father"
            d="M133 140C131 98 137 80 153 74L155 64H170L172 74C189 79 196 98 197 140Z"
          />
          <path
            className="fill-hero-hair"
            d="M148 47C147 32 154 25 163 25S179 32 178 47C178 61 171 69 163 69S149 61 148 47Z"
          />
          <path
            className="fill-hero-ear"
            d="M147.5 49q-3 0-2 5t4 4M178.5 49q3 0 2 5t-4 4"
          />
          {/* Girl */}
          <path
            className="fill-hero-girl"
            d="M76 140C75 121 80 111 89 108L90 102H98L99 108C108 111 112 122 112 140Z"
          />
          <g className="fill-hero-hair">
            <circle cx="94" cy="92" r="12.5" />
            <circle cx="80" cy="90" r="5" />
            <circle cx="108" cy="90" r="5" />
          </g>
          <g className="fill-hero-light">
            <circle cx="84" cy="88" r="1.8" />
            <circle cx="104" cy="88" r="1.8" />
          </g>
          {/* Boy */}
          <path
            className="fill-hero-boy"
            d="M106 140C105 116 110 105 120 102L121 95H130L131 102C141 105 146 117 146 140Z"
          />
          <path
            className="fill-hero-hair"
            d="M113 83C113 72 118 67 125.5 67S138 72 138 83C138 93 132 99 125.5 99S113 93 113 83Z"
          />
          {/* The arms of the parents round the children */}
          <path
            className="stroke-hero-mother"
            strokeWidth="9"
            d="M80 101C88 110 92 118 104 122"
          />
          <path
            className="stroke-hero-father"
            strokeWidth="10"
            d="M141 92C134 103 131 112 118 117"
          />
          <path
            className="stroke-hero-light"
            strokeWidth="1.5"
            opacity="0.85"
            d="M137 98q3-13 12-20"
          />
        </g>
      </svg>
    </>
  );
}
