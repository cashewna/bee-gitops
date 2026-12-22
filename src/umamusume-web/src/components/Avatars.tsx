import { Show } from 'solid-js';
import { hueOf } from '~/lib/archive';
import { cn } from '~/lib/utils';

export function Avatar(props: {
  label: string;
  src?: string | null;
  size?: string;
  initials?: string;
}) {
  const h = () => hueOf(props.label || '?');
  const initials = () => props.initials ?? (props.label || '?').trim().slice(0, 2);
  return (
    <div
      class={cn(
        'flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full font-semibold uppercase',
        props.size ?? 'size-9 text-xs',
      )}
      style={{
        background: `oklch(0.45 0.12 ${h()})`,
        color: `oklch(0.97 0.01 ${h()})`,
      }}
    >
      <Show when={props.src} fallback={initials()}>
        <img src={props.src!} alt="" class="size-full object-cover" loading="lazy" />
      </Show>
    </div>
  );
}

function redactedInitials(label: string, fallback: string): string {
  const match = label.match(/(\d+)$/);
  return match ? `U${match[1]}` : fallback;
}

export function GroupAvatar(props: {
  participants: string[];
  size?: string;
  redacted?: boolean;
}) {
  const first = () => props.participants[0] || 'G';
  const second = () => props.participants[1] || 'C';
  return (
    <div class={cn('relative shrink-0 select-none', props.size ?? 'size-9')} aria-hidden="true">
      <div class="absolute top-0 right-0 size-[68%] overflow-hidden rounded-full ring-2 ring-background">
        <Avatar
          label={second()}
          size="size-full text-[9px]"
          initials={props.redacted ? redactedInitials(second(), 'U2') : undefined}
        />
      </div>
      <div class="absolute bottom-0 left-0 size-[68%] overflow-hidden rounded-full ring-2 ring-background">
        <Avatar
          label={first()}
          size="size-full text-[9px]"
          initials={props.redacted ? redactedInitials(first(), 'U1') : undefined}
        />
      </div>
    </div>
  );
}

export function EndpointMark(props: { endpoint: string }) {
  const letter = () =>
    props.endpoint === 'keystrokes'
      ? 'K'
      : props.endpoint === 'browserhist'
        ? 'B'
        : props.endpoint === 'discordzip'
          ? 'D'
          : '#';
  return (
    <div class="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-xs font-semibold text-muted-foreground">
      {letter()}
    </div>
  );
}

export function ChevronLeftIcon(props: { class?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      class={cn('size-4 shrink-0', props.class)}
    >
      <path d="m15 18-6-6 6-6" />
    </svg>
  );
}

export function PaperclipIcon(props: { class?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      class={cn('size-3.5 shrink-0', props.class)}
    >
      <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />
    </svg>
  );
}

export function UsersIcon(props: { class?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      class={cn('size-3.5 shrink-0', props.class)}
    >
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

export function DownloadIcon(props: { class?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      class={cn('size-3.5 shrink-0', props.class)}
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" x2="12" y1="15" y2="3" />
    </svg>
  );
}

export function RefreshIcon(props: { class?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      class={cn('size-3.5 shrink-0', props.class)}
    >
      <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
      <path d="M21 3v5h-5" />
      <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
      <path d="M8 16H3v5" />
    </svg>
  );
}

export function EyeIcon(props: { class?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      class={cn('size-3.5 shrink-0', props.class)}
    >
      <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function EyeOffIcon(props: { class?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      class={cn('size-3.5 shrink-0', props.class)}
    >
      <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
      <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
      <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
      <path d="m2 2 20 20" />
    </svg>
  );
}
