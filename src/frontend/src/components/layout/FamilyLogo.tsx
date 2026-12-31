import { useId } from 'react';

const CHILD =
  'M15.4 42V39.5C15.4 34.3 18.8 32.6 24 32.6S32.6 34.3 32.6 39.5V42Z';

/**
 * The logo, drawn for this app: two parents with a child before them. `public/favicon.svg` is the same family on a
 * violet square.
 */
export function FamilyLogo({ className }: { className?: string }) {
  const maskId = useId();

  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden="true"
      focusable="false"
      data-slot="logo"
      className={className}
    >
      {/* A gap round the child, through which any background shows */}
      <mask id={maskId} maskUnits="userSpaceOnUse" width="48" height="48">
        <rect width="48" height="48" fill="white" />
        <g fill="black" stroke="black" strokeWidth="2.4">
          <path d={CHILD} />
          <circle cx="24" cy="25" r="5.4" />
        </g>
      </mask>
      <g className="fill-primary-light" mask={`url(#${maskId})`}>
        <path d="M2.5 42V30.9C2.5 24.6 6.7 22.5 13 22.5S23.5 24.6 23.5 30.9V42Z" />
        <circle cx="13" cy="14" r="6.2" />
        <path d="M24.5 42V30.9C24.5 24.6 28.7 22.5 35 22.5S45.5 24.6 45.5 30.9V42Z" />
        <circle cx="35" cy="14" r="6.2" />
      </g>
      <g className="fill-primary">
        <path d={CHILD} />
        <circle cx="24" cy="25" r="5.4" />
      </g>
    </svg>
  );
}
