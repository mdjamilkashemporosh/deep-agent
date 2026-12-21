"use client";

import { SparklesIcon } from "./icons";

export function EmptyState() {
  return (
    <section className="relative flex min-h-[360px] animate-fade-up flex-col items-center justify-center overflow-hidden rounded-3xl border border-line bg-surface/50 px-6 py-12 text-center backdrop-blur-xl sm:px-10 xl:min-h-[460px]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-yellow-400/15 blur-3xl xl:h-96 xl:w-96"
      />
      <div className="relative max-w-2xl">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-accent/30 bg-accent/10 text-accent xl:h-14 xl:w-14">
          <SparklesIcon className="h-6 w-6 xl:h-7 xl:w-7" />
        </div>
        <h1 className="mt-5 text-4xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl xl:text-6xl">
          Turn competitors into a{" "}
          <span className="bg-gradient-to-r from-yellow-200 via-yellow-300 to-yellow-400 bg-clip-text text-transparent">
            decision-ready brief.
          </span>
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-base font-medium leading-7 text-muted sm:text-lg xl:text-xl xl:leading-8">
          Add at least two competitors on the left. Each gets an isolated
          researcher, and the orchestrator compares their profiles into one
          report.
        </p>
      </div>
    </section>
  );
}
