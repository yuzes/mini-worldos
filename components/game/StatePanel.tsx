import type { PublicCharacter } from "@/lib/game/types";
import { formatMoney, LIMITS } from "@/lib/game/state";
import type { WorldState } from "@/lib/worlds/types";
import type { UiText } from "@/lib/i18n";

type Props = { state: WorldState; characters: PublicCharacter[]; ui: UiText };

export default function StatePanel({ state, characters, ui }: Props) {
  return (
    <aside className="h-fit rounded-lg border border-zinc-200 p-4 text-sm dark:border-zinc-800">
      <h2 className="font-medium">{ui.day(state.day)}</h2>
      <p className="mt-1 text-zinc-600 dark:text-zinc-400">{state.location}</p>
      <p className="mt-3">{formatMoney(state.moneyCents)}</p>

      {/* Stamina: label, then a bar whose fill width is the percentage left */}
      <div className="mt-3">
        <div className="flex justify-between text-xs text-zinc-600 dark:text-zinc-400">
          <span>{ui.stamina}</span>
          <span>
            {state.stamina}/{LIMITS.maxStamina}
          </span>
        </div>

        <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
          <div
            className={`h-full rounded-full transition-[width] duration-500 ${
              state.stamina <= 20 ? "bg-red-500" : "bg-emerald-500"
            }`}
            style={{ width: `${(state.stamina / LIMITS.maxStamina) * 100}%` }}
          />
        </div>
      </div>

      <h3 className="mt-4 font-medium">{ui.inventory}</h3>
      <ul className="mt-1 text-zinc-600 dark:text-zinc-400">
        {Object.entries(state.inventory).map(([item, count]) => (
          <li key={item}>
            {item}
            {count > 1 ? ` ×${count}` : ""}
          </li>
        ))}
      </ul>

      <h3 className="mt-4 font-medium">{ui.people}</h3>
      <ul className="mt-1 space-y-1">
        {characters.map((c) => (
          <li key={c.id} className="flex justify-between gap-2">
            <span title={c.role}>{c.name}</span>
            <span className="text-zinc-500">{state.relationships[c.id] ?? 0}</span>
          </li>
        ))}
      </ul>

      <h3 className="mt-4 font-medium">{ui.keyEvents}</h3>
      <ul className="mt-1 list-disc pl-4 text-zinc-600 dark:text-zinc-400">
        {state.events.map((event) => (
          <li key={event}>{event}</li>
        ))}
      </ul>
    </aside>
  );
}
