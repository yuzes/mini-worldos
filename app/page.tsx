import Link from "next/link";
import { worlds } from "@/lib/worlds";

// Server Component (no "use client"): runs on the server, sends plain HTML.
// It only reads static data, so it needs no browser-side JavaScript.
export default function Home() {
  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-16">
      <h1 className="text-3xl font-semibold">Text World Simulator</h1>
      <p className="mt-2 text-zinc-600 dark:text-zinc-400">
        Pick a world. Type anything you want to do; an AI game master plays out what happens.
        <br />
        选一个世界，输入你想做的任何事，AI 主持人会把结果讲给你听。可以切换成中文。
      </p>

      <ul className="mt-10 grid gap-4">
        {worlds.map((world) => (
          <li key={world.id}>
            <Link
              href={`/world/${world.id}`}
              className="block rounded-lg border border-zinc-200 p-5 transition-colors hover:border-zinc-400 dark:border-zinc-800 dark:hover:border-zinc-600"
            >
              <h2 className="text-xl font-medium">{world.title}</h2>
              <p className="mt-1 text-zinc-600 dark:text-zinc-400">{world.tagline}</p>
              {world.zh && <p className="mt-1 text-sm text-zinc-500">{world.zh.tagline}</p>}
              <p className="mt-3 text-sm text-zinc-500">
                {world.characters.length} characters · Start →
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
