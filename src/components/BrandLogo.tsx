export function BrandLogo({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Film frame outer shell */}
      <rect
        x="3"
        y="5"
        width="26"
        height="22"
        rx="5"
        className="stroke-indigo-500 dark:stroke-indigo-400"
        strokeWidth="2"
      />
      {/* Film sprocket accents */}
      <line x1="7" y1="8.5" x2="7" y2="10.5" className="stroke-blue-500" strokeWidth="1.8" strokeLinecap="round" />
      <line x1="7" y1="21.5" x2="7" y2="23.5" className="stroke-blue-500" strokeWidth="1.8" strokeLinecap="round" />
      {/* Open storybook pages inside frame */}
      <path
        d="M16 10.5C13.8 9.7 11.4 9.7 9.5 10.5V21.5C11.4 20.8 13.8 20.8 16 21.6C18.2 20.8 20.6 20.8 22.5 21.5V10.5C20.6 9.7 18.2 9.7 16 10.5Z"
        className="stroke-slate-800 dark:stroke-slate-100"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <line x1="16" y1="10.7" x2="16" y2="21.5" className="stroke-slate-400 dark:stroke-slate-500" strokeWidth="1.4" />
      {/* Sparkle top-right */}
      <path
        d="M25.5 3.5L26.2 5.4L28 6.1L26.2 6.8L25.5 8.7L24.8 6.8L23 6.1L24.8 5.4L25.5 3.5Z"
        className="fill-cyan-400"
      />
    </svg>
  );
}
