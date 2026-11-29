import type { PublicCharacter } from "@/lib/game/types";
import { formatMoney, LIMITS } from "@/lib/game/state";
import type { WorldState } from "@/lib/worlds/types";

type Props = { state: WorldState; characters: PublicCharacter[] };

export default function StatePanel({ state, characters }: Props) {
  return (
    <aside className="h-fit rounded-lg border border-zinc-200 p-4 text-sm dark:border-zinc-800">
      <h2 className="font-medium">Day {state.day}</h2>
      <p className="mt-1 text-zinc-600 dark:text-zinc-400">{state.location}</p>
      <p className="mt-3">{formatMoney(state.moneyCents)}</p>

      {/*
        TODO(you, stamina e): show stamina as a bar, e.g. "Stamina 80 / 100" above it.
          - Percentage: state.stamina / LIMITS.maxStamina * 100
          - A bar is two divs: an outer track (full width, light gray, rounded,
            fixed height like h-2) and an inner fill whose width is the percentage:
            style={{ width: `${percent}%` }}. Tailwind cannot build class names
            from runtime numbers, so the width goes in `style`, not in className.
          - Optional: a different fill color when stamina is low (e.g. <= 20),
            so the player sees "you need to sleep" before an action fails.
      */}

      <h3 className="mt-4 font-medium">Inventory</h3>
      <ul className="mt-1 text-zinc-600 dark:text-zinc-400">
        {Object.entries(state.inventory).map(([item, count]) => (
          <li key={item}>
            {item}
            {count > 1 ? ` ×${count}` : ""}
          </li>
        ))}
      </ul>

      <h3 className="mt-4 font-medium">People</h3>
      <ul className="mt-1 space-y-1">
        {characters.map((c) => (
          <li key={c.id} className="flex justify-between gap-2">
            <span title={c.role}>{c.name}</span>
            <span className="text-zinc-500">{state.relationships[c.id] ?? 0}</span>
          </li>
        ))}
      </ul>

      <h3 className="mt-4 font-medium">Key events</h3>
      <ul className="mt-1 list-disc pl-4 text-zinc-600 dark:text-zinc-400">
        {state.events.map((event) => (
          <li key={event}>{event}</li>
        ))}
      </ul>
    </aside>
  );
}
