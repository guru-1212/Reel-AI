"use client";
import { useEffect, useState } from "react";
import { loadStory, tidyAudio } from "@/lib/client/projects";
import { useStory } from "@/lib/client/store";
import { Home } from "./Home";
import { Scripts } from "./Scripts";
import { Studio } from "./studio/Studio";
import { Button, Spinner, TipProvider } from "./ui";
import { UpdateBanner } from "./UpdateBanner";
import { Write } from "./Write";

/** Screens live behind the #, so Android's back button works. */
export const go = (to: string) => {
  window.location.hash = to;
};

function useRoute() {
  const [route, setRoute] = useState<string[] | null>(null);
  useEffect(() => {
    const read = () => setRoute(window.location.hash.replace(/^#\/?/, "").split("/").filter(Boolean));
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  return route;
}

export function App() {
  const route = useRoute();
  return (
    <TipProvider>
      <div className="flex h-dvh flex-col">
        <UpdateBanner />
        <main className="min-h-0 flex-1">
          {route === null ? null : route[0] === "write" ? <Write /> : route[0] === "scripts" ? <Scripts /> : route[0] === "story" && route[1] ? <OpenStory key={route[1]} id={route[1]} /> : <Home />}
        </main>
      </div>
    </TipProvider>
  );
}

function OpenStory({ id }: { id: string }) {
  const ready = useStory((s) => s.story?.id === id);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    let alive = true;
    if (useStory.getState().story?.id !== id)
      loadStory(id).then((s) => {
        if (!alive) return;
        if (!s) return setMissing(true);
        useStory.getState().open(s);
        void tidyAudio(s);
      }, () => alive && setMissing(true));
    return () => {
      alive = false;
      void useStory.getState().close();
    };
  }, [id]);
  if (missing)
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
        <p>This story isn&apos;t on this phone any more.</p>
        <Button variant="primary" onClick={() => go("/")}>Your stories</Button>
      </div>
    );
  return ready ? <Studio /> : <div className="flex h-full items-center justify-center"><Spinner /></div>;
}
