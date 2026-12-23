"use client";

import dynamic from "next/dynamic";

const StormBoardHost = dynamic(
  () => import("@/components/storm-board-host").then((m) => m.StormBoardHost),
  {
    ssr: false,
    loading: () => <div className="h-dvh w-full bg-background" aria-busy="true" />,
  },
);

export default function HostPage() {
  return (
    <main className="h-screen min-h-0 overflow-hidden">
      <StormBoardHost />
    </main>
  );
}