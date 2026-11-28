import { notFound } from "next/navigation";
import { getWorld } from "@/lib/worlds";
import { toPublicWorld } from "@/lib/game/types";
import GameScreen from "@/components/game/GameScreen";

// Server Component: looks up the world on the server and hands only the
// public fields to the interactive (client) part of the page.
export default async function WorldPage(props: PageProps<"/world/[id]">) {
  const { id } = await props.params; // params is a Promise in this Next.js version
  const world = getWorld(id);
  if (!world) notFound(); // renders the 404 page; code below never runs

  return <GameScreen world={toPublicWorld(world)} />;
}
