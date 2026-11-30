import type { PublicWorld } from "@/lib/game/types";
import type { Language } from "@/lib/game/language";
import { characterName, formatDay, formatMeter, localized, type WorldState } from "@/lib/worlds/types";
import type { UiText } from "@/lib/i18n";

type Props = { world: PublicWorld; state: WorldState; ui: UiText; language: Language };

// Everything shown here comes from the world's data: which meters exist and
// how each is drawn (money, bar, number), the day label, the cast.
export default function StatePanel({ world, state, ui, language }: Props) {
  const money = world.meters.filter((m) => m.display !== "bar");
  const bars = world.meters.filter((m) => m.display === "bar");

  return (
    <aside className="h-fit rounded-lg border border-zinc-200 p-4 text-sm dark:border-zinc-800">
      <h2 className="font-medium">{formatDay(world, state.day, language)}</h2>
      <p className="mt-1 text-zinc-600 dark:text-zinc-400">{state.location}</p>

      {/* Money and plain numbers: one line each */}
      {money.map((m) => (
        <p key={m.id} className="mt-3 flex justify-between gap-2">
          {m.display === "number" && <span>{localized(m.label, language)}</span>}
          <span>{formatMeter(m, state.meters[m.id] ?? m.min, world.currency)}</span>
        </p>
      ))}

      {/* Bars: label, then a fill whose width is the share of the range left */}
      {bars.map((m) => {
        const value = state.meters[m.id] ?? m.min;
        const share = (value - m.min) / (m.max - m.min);
        return (
          <div key={m.id} className="mt-3">
            <div className="flex justify-between text-xs text-zinc-600 dark:text-zinc-400">
              <span>{localized(m.label, language)}</span>
              <span>
                {value}/{m.max}
              </span>
            </div>
            <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div
                className={`h-full rounded-full transition-[width] duration-500 ${
                  share <= 0.2 ? "bg-red-500" : "bg-emerald-500"
                }`}
                style={{ width: `${share * 100}%` }}
              />
            </div>
          </div>
        );
      })}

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
        {/* Only the people the player has met: no spoilers on day 1 */}
        {world.characters.filter((c) => state.met.includes(c.id)).map((c) => (
          <li key={c.id} className="flex justify-between gap-2">
            <span title={language === "zh" && c.zh?.role ? c.zh.role : c.role}>
              {characterName(c, language)}
              {c.kind === "group" && (
                <span className="ml-1 text-xs text-zinc-500">{language === "zh" ? "（组织）" : "(group)"}</span>
              )}
            </span>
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
