import type { ReactNode } from "react";

const paths = {
  calendar: <><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M7 3v4m10-4v4M3 11h18m-13 5h2m4 0h2" /></>,
  people: <><circle cx="9" cy="8" r="3" /><path d="M3 21v-3a5 5 0 0 1 10 0v3m3-16a3 3 0 0 1 0 6m1 3a5 5 0 0 1 4 4v3" /></>,
  checklist: <><rect x="4" y="4" width="16" height="17" rx="2" /><path d="M9 3h6v3H9zm-1 9 1 1 2-2m2 1h3m-8 5 1 1 2-2m2 1h3" /></>,
  check: <path d="m5 12 4 4L19 6" />,
  arrow: <path d="M5 12h14m-5-5 5 5-5 5" />,
  down: <path d="M12 4v16m-6-6 6 6 6-6" />,
  link: <><path d="m10 13 4-4m-7 6-1 1a4 4 0 0 0 6 6l4-4a4 4 0 0 0 0-6m1-3 1-1a4 4 0 0 0-6-6L8 6a4 4 0 0 0 0 6" transform="translate(0 -2)" /></>,
  camera: <><path d="m8 6 2-3h4l2 3h4v14H4V6z" /><circle cx="12" cy="12" r="3" /></>,
  flower: <><path d="M12 12C2 10 8 1 12 8c4-7 10 2 0 4Zm0 0c7-7 12 2 4 4 3 8-7 8-4-4Zm0 0c3 10-7 10-4 2-8 0-3-9 4-2Z" /><circle cx="12" cy="12" r="1" /></>,
  pin: <><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 0 1 14 0Z" /><circle cx="12" cy="10" r="2" /></>,
  heart: <path d="M20 5a5 5 0 0 0-8 1 5 5 0 0 0-8-1c-5 5 8 15 8 15s13-10 8-15Z" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof paths;

export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg className={className} width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {paths[name]}
    </svg>
  );
}
