"use client";

import { useState, type FormEvent, type KeyboardEvent } from "react";
import { errorMessage } from "@/lib/api";
import type { AnalysisRequest } from "@/lib/types";
import { AlertTriangleIcon, ArrowRightIcon, XIcon } from "./icons";

const MAX_COMPETITORS = 8;
const FOCUS_SUGGESTIONS = [
  "pricing",
  "AI features",
  "positioning",
  "recent moves",
];

function mergeCompetitors(current: string[], candidates: string[]): string[] {
  const next = [...current];
  for (const raw of candidates) {
    const name = raw.trim();
    if (!name) continue;
    if (next.length >= MAX_COMPETITORS) break;
    if (next.some((existing) => existing.toLowerCase() === name.toLowerCase()))
      continue;
    next.push(name);
  }
  return next;
}

const inputClass =
  "w-full rounded-xl border border-line bg-[#070b14]/80 px-4 py-3 text-base font-medium text-foreground placeholder:text-faint outline-none transition focus:border-accent/60 focus:ring-4 focus:ring-accent/10 xl:px-5 xl:py-3.5 xl:text-lg";
const labelClass =
  "mb-2 block text-xs font-semibold uppercase tracking-[0.16em] text-muted xl:text-sm";

export function Composer({
  onStart,
}: {
  onStart: (request: AnalysisRequest) => Promise<void>;
}) {
  const [company, setCompany] = useState("");
  const [competitors, setCompetitors] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [focus, setFocus] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const atCapacity = competitors.length >= MAX_COMPETITORS;

  const addCompetitors = (names: string[]) => {
    setCompetitors((current) => mergeCompetitors(current, names));
    setError(null);
  };

  const commitDraft = () => {
    const name = draft.trim();
    if (!name) return;
    if (atCapacity) {
      setError(
        `You can compare up to ${MAX_COMPETITORS} competitors at a time.`,
      );
      return;
    }
    addCompetitors([name]);
    setDraft("");
  };

  const handleDraftChange = (value: string) => {
    if (!value.includes(",")) {
      setDraft(value);
      return;
    }
    const parts = value.split(",");
    const tail = parts.pop() ?? "";
    const names = parts.map((part) => part.trim()).filter(Boolean);
    if (names.length > 0) addCompetitors(names);
    setDraft(tail);
  };

  const handleDraftKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      commitDraft();
    } else if (
      event.key === "Backspace" &&
      draft === "" &&
      competitors.length > 0
    ) {
      setCompetitors((current) => current.slice(0, -1));
    }
  };

  const focusParts = focus
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const hasFocus = (label: string) =>
    focusParts.some((part) => part.toLowerCase() === label.toLowerCase());
  const toggleFocus = (label: string) => {
    const next = hasFocus(label)
      ? focusParts.filter((part) => part.toLowerCase() !== label.toLowerCase())
      : [...focusParts, label];
    setFocus(next.join(", "));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const pending = draft.trim();
    const resolved = pending
      ? mergeCompetitors(competitors, [pending])
      : competitors;
    if (resolved.length < 2) {
      setError("Add at least two competitors to compare.");
      return;
    }

    setCompetitors(resolved);
    setDraft("");
    setError(null);
    setSubmitting(true);
    try {
      await onStart({
        company: company.trim() || undefined,
        competitors: resolved,
        focus: focus.trim() || undefined,
      });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-line bg-surface/70 p-5 shadow-[0_24px_60px_-30px_rgba(0,0,0,0.9)] backdrop-blur-xl xl:p-7"
    >
      <div className="mb-5 flex items-center justify-between gap-3 xl:mb-6">
        <h2 className="text-lg font-bold tracking-tight text-foreground xl:text-2xl">
          New analysis
        </h2>
        <span className="rounded-full border border-line bg-white/[0.02] px-2.5 py-1 font-mono text-xs font-semibold text-faint xl:text-sm">
          {competitors.length}/{MAX_COMPETITORS}
        </span>
      </div>

      <div className="space-y-4 xl:space-y-5">
        <div>
          <label htmlFor="company" className={labelClass}>
            Your company
          </label>
          <input
            id="company"
            name="company"
            value={company}
            onChange={(event) => setCompany(event.target.value)}
            maxLength={100}
            placeholder="e.g. Acme"
            autoComplete="organization"
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="competitor-input" className={labelClass}>
            Competitors
          </label>
          <div className="flex min-h-[52px] w-full flex-wrap items-center gap-2 rounded-xl border border-line bg-[#070b14]/80 px-3 py-2.5 transition focus-within:border-accent/60 focus-within:ring-4 focus-within:ring-accent/10 xl:min-h-[60px]">
            {competitors.map((name) => (
              <span
                key={name}
                className="inline-flex items-center gap-1.5 rounded-lg border border-accent/25 bg-accent/10 py-1.5 pl-3 pr-1.5 text-base font-semibold text-foreground xl:text-lg"
              >
                {name}
                <button
                  type="button"
                  aria-label={`Remove ${name}`}
                  onClick={() =>
                    setCompetitors((current) =>
                      current.filter((item) => item !== name),
                    )
                  }
                  className="rounded-md p-0.5 text-muted transition hover:bg-white/10 hover:text-rose-300"
                >
                  <XIcon className="h-4 w-4" />
                </button>
              </span>
            ))}
            <input
              id="competitor-input"
              value={draft}
              onChange={(event) => handleDraftChange(event.target.value)}
              onKeyDown={handleDraftKeyDown}
              onBlur={commitDraft}
              maxLength={100}
              disabled={atCapacity}
              placeholder={
                competitors.length === 0
                  ? "Notion, Coda, Slite…"
                  : atCapacity
                    ? "Limit reached"
                    : "Add another…"
              }
              autoComplete="off"
              className="min-w-[120px] flex-1 bg-transparent px-1.5 py-1 text-base font-medium text-foreground placeholder:text-faint outline-none disabled:cursor-not-allowed xl:text-lg"
            />
          </div>
        </div>

        <div>
          <label htmlFor="focus" className={labelClass}>
            Focus areas
          </label>
          <textarea
            id="focus"
            name="focus"
            value={focus}
            onChange={(event) => setFocus(event.target.value)}
            maxLength={300}
            rows={3}
            placeholder="pricing, AI features, positioning…"
            className={`${inputClass} resize-none leading-7 xl:leading-8`}
          />
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {FOCUS_SUGGESTIONS.map((label) => {
              const active = hasFocus(label);
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => toggleFocus(label)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition xl:text-sm ${
                    active
                      ? "border-accent/40 bg-accent/10 text-yellow-200"
                      : "border-line bg-white/[0.02] text-muted hover:border-accent/40 hover:text-foreground"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-400/25 bg-rose-400/[0.07] px-3.5 py-3 text-sm font-medium leading-6 text-rose-200 xl:text-base"
          >
            <AlertTriangleIcon className="mt-1 h-4 w-4 shrink-0" />
            <span className="break-words">{error}</span>
          </div>
        ) : null}

        <button
          type="submit"
          disabled={submitting}
          className="group flex h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-yellow-300 via-yellow-400 to-yellow-500 px-4 text-base font-bold text-zinc-950 shadow-[0_14px_34px_-14px_rgba(250,204,21,0.65)] transition hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 xl:h-14 xl:text-lg"
        >
          {submitting ? (
            <>
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-black/20 border-t-zinc-900" />
              Starting analysis…
            </>
          ) : (
            <>
              Start analysis
              <ArrowRightIcon className="h-5 w-5 transition-transform group-hover:translate-x-0.5" />
            </>
          )}
        </button>
      </div>
    </form>
  );
}
