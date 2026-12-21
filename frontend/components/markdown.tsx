"use client";

import { useMemo, type ReactNode } from "react";

/* ------------------------------------------------------------------ */
/* Headings / TOC                                                      */
/* ------------------------------------------------------------------ */

export interface Heading {
  id: string;
  text: string;
  level: number;
}

const stripInline = (text: string): string =>
  text
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/~~([^~]+)~~/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .trim();

export const slugifyHeading = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const headingRegex = /^(#{1,6})\s+(.*)$/;

function parseHeadingLine(
  line: string,
): { level: number; text: string } | null {
  const match = headingRegex.exec(line.trim());
  if (!match) return null;
  const text = match[2].replace(/\s+#+\s*$/, "").trim();
  if (!text) return null;
  return { level: Math.min(match[1].length, 4), text };
}

/** Extracts h1/h2 headings (with the same ids the renderer uses) for section navigation. */
export function extractHeadings(markdown: string): Heading[] {
  const seen = new Map<string, number>();
  const headings: Heading[] = [];
  let inCode = false;

  for (const raw of markdown.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (/^```/.test(line)) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;
    const heading = parseHeadingLine(line);
    if (!heading) continue;
    const base = slugifyHeading(stripInline(heading.text)) || "section";
    const occurrence = seen.get(base) ?? 0;
    seen.set(base, occurrence + 1);
    const id = occurrence === 0 ? base : `${base}-${occurrence}`;
    if (heading.level <= 2)
      headings.push({
        id,
        text: stripInline(heading.text),
        level: heading.level,
      });
  }

  return headings;
}

/* ------------------------------------------------------------------ */
/* Inline formatting                                                   */
/* ------------------------------------------------------------------ */

const safeHref = (href: string): string | null =>
  /^(https?:\/\/|mailto:|\/)/i.test(href) ? href : null;

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  // Local regex so recursive calls (bold / link labels) cannot clobber each other's lastIndex.
  const pattern =
    /(`[^`\n]+`|\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|\*[^*\n]+\*|\[[^\]\n]+\]\([^)\s]+\))/g;
  let lastIndex = 0;
  let tokenIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index));
    const token = match[0];
    const key = `${keyPrefix}-${tokenIndex++}`;

    if (token.startsWith("`")) {
      nodes.push(
        <code
          key={key}
          className="rounded-md border border-line bg-white/[0.05] px-2 py-0.5 font-mono text-[0.88em] font-semibold text-yellow-200"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("**") || token.startsWith("__")) {
      nodes.push(
        <strong key={key} className="font-bold text-foreground">
          {renderInline(token.slice(2, -2), key)}
        </strong>,
      );
    } else if (token.startsWith("~~")) {
      nodes.push(
        <del key={key} className="text-muted line-through">
          {renderInline(token.slice(2, -2), key)}
        </del>,
      );
    } else if (token.startsWith("*")) {
      nodes.push(
        <em key={key} className="italic text-foreground/90">
          {renderInline(token.slice(1, -1), key)}
        </em>,
      );
    } else {
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (!link) {
        nodes.push(token);
      } else {
        const [, label, href] = link;
        const safe = safeHref(href);
        nodes.push(
          safe ? (
            <a
              key={key}
              href={safe}
              target={safe.startsWith("http") ? "_blank" : undefined}
              rel={safe.startsWith("http") ? "noreferrer noopener" : undefined}
              className="font-semibold text-yellow-300 underline decoration-yellow-400/30 underline-offset-4 transition hover:decoration-yellow-300"
            >
              {renderInline(label, key)}
            </a>
          ) : (
            <span key={key}>{label}</span>
          ),
        );
      }
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

/* ------------------------------------------------------------------ */
/* Tables                                                              */
/* ------------------------------------------------------------------ */

type Alignment = "left" | "center" | "right";

function splitTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);
  return trimmed.split("|").map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  if (!line.includes("|")) return false;
  const cells = splitTableRow(line);
  return (
    cells.length > 0 &&
    cells.every((cell) => /^:?-{2,}:?$/.test(cell.replace(/\s+/g, "")))
  );
}

function parseAlignments(line: string): Alignment[] {
  return splitTableRow(line).map((cell) => {
    const trimmed = cell.trim();
    const left = trimmed.startsWith(":");
    const right = trimmed.endsWith(":");
    return left && right ? "center" : right ? "right" : "left";
  });
}

function TableBlock({
  header,
  rows,
  alignments,
  keyPrefix,
}: {
  header: string[];
  rows: string[][];
  alignments: Alignment[];
  keyPrefix: string;
}) {
  const columns = Math.max(header.length, ...rows.map((row) => row.length), 1);
  return (
    <div className="my-5 overflow-x-auto rounded-xl border border-line">
      <table className="w-full min-w-[600px] border-collapse text-left text-base font-medium xl:text-lg">
        <thead className="bg-white/[0.04] text-xs font-semibold uppercase tracking-[0.1em] text-muted xl:text-sm">
          <tr>
            {Array.from({ length: columns }, (_, index) => (
              <th
                key={`${keyPrefix}-h${index}`}
                scope="col"
                style={{ textAlign: alignments[index] ?? "left" }}
                className="whitespace-nowrap px-4 py-3.5 font-bold xl:px-6 xl:py-5"
              >
                {renderInline(header[index] ?? "", `${keyPrefix}-h${index}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr
              key={`${keyPrefix}-r${rowIndex}`}
              className="border-t border-line align-top transition-colors hover:bg-white/[0.02]"
            >
              {Array.from({ length: columns }, (_, cellIndex) => (
                <td
                  key={`${keyPrefix}-r${rowIndex}c${cellIndex}`}
                  style={{ textAlign: alignments[cellIndex] ?? "left" }}
                  className={
                    cellIndex === 0
                      ? "px-4 py-3.5 font-semibold leading-7 text-foreground xl:px-6 xl:py-5 xl:leading-8"
                      : "px-4 py-3.5 leading-7 text-foreground/80 xl:px-6 xl:py-5 xl:leading-8"
                  }
                >
                  {renderInline(
                    row[cellIndex] ?? "",
                    `${keyPrefix}-r${rowIndex}c${cellIndex}`,
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Lists                                                               */
/* ------------------------------------------------------------------ */

interface ListEntry {
  indent: number;
  ordered: boolean;
  start: number;
  content: string;
}

function matchListItem(line: string): ListEntry | null {
  const unordered = /^(\s*)[-*+]\s+(.*)$/.exec(line);
  if (unordered) {
    return {
      indent: unordered[1].replace(/\t/g, "  ").length,
      ordered: false,
      start: 1,
      content: unordered[2].trim(),
    };
  }
  const ordered = /^(\s*)(\d+)[.)]\s+(.*)$/.exec(line);
  if (ordered) {
    return {
      indent: ordered[1].replace(/\t/g, "  ").length,
      ordered: true,
      start: Number(ordered[2]),
      content: ordered[3].trim(),
    };
  }
  return null;
}

const isListItem = (line: string): boolean => matchListItem(line) !== null;

function collectList(
  lines: string[],
  start: number,
): { entries: ListEntry[]; next: number } {
  const entries: ListEntry[] = [];
  let index = start;

  while (index < lines.length) {
    const line = lines[index];

    if (!line.trim()) {
      let lookahead = index + 1;
      while (lookahead < lines.length && !lines[lookahead].trim()) lookahead++;
      if (lookahead < lines.length && isListItem(lines[lookahead])) {
        index = lookahead;
        continue;
      }
      break;
    }

    const item = matchListItem(line);
    if (item) {
      entries.push(item);
      index++;
      continue;
    }

    if (/^\s{2,}\S/.test(line) && entries.length > 0) {
      entries[entries.length - 1].content += ` ${line.trim()}`;
      index++;
      continue;
    }

    break;
  }

  return { entries, next: index };
}

function renderListGroup(
  entries: ListEntry[],
  index: number,
  indent: number,
  key: string,
): { node: ReactNode; next: number } {
  const ordered = entries[index].ordered;
  const start = entries[index].start;
  const items: ReactNode[] = [];
  let cursor = index;
  let itemNumber = 0;

  while (
    cursor < entries.length &&
    entries[cursor].indent === indent &&
    entries[cursor].ordered === ordered
  ) {
    const entry = entries[cursor];
    cursor++;

    const children: ReactNode[] = [];
    while (cursor < entries.length && entries[cursor].indent > indent) {
      const child = renderListGroup(
        entries,
        cursor,
        entries[cursor].indent,
        `${key}-c${itemNumber}`,
      );
      children.push(child.node);
      cursor = child.next;
    }

    const content = renderInline(entry.content, `${key}-i${itemNumber}`);
    itemNumber++;

    items.push(
      ordered ? (
        <li
          key={`${key}-li${itemNumber}`}
          className="pl-1 text-base font-medium leading-7 text-foreground/85 marker:font-mono marker:text-sm marker:text-accent xl:text-lg xl:leading-8"
        >
          <span>{content}</span>
          {children.length > 0 ? (
            <div className="mt-1.5 space-y-1.5">{children}</div>
          ) : null}
        </li>
      ) : (
        <li
          key={`${key}-li${itemNumber}`}
          className="flex gap-3 text-base font-medium leading-7 text-foreground/85 xl:text-lg xl:leading-8"
        >
          <span className="mt-[0.62rem] h-1.5 w-1.5 shrink-0 rounded-full bg-accent/70 xl:h-2 xl:w-2" />
          <div className="min-w-0 flex-1">
            <span>{content}</span>
            {children.length > 0 ? (
              <div className="mt-1.5 space-y-1.5">{children}</div>
            ) : null}
          </div>
        </li>
      ),
    );
  }

  return {
    node: ordered ? (
      <ol
        key={key}
        start={start === 1 ? undefined : start}
        className="my-2 list-decimal space-y-1.5 pl-5 text-base font-medium text-foreground/85 marker:text-accent/90 xl:text-lg"
      >
        {items}
      </ol>
    ) : (
      <ul key={key} className="my-2 space-y-1.5">
        {items}
      </ul>
    ),
    next: cursor,
  };
}

function renderListEntries(entries: ListEntry[], prefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let index = 0;
  let group = 0;
  while (index < entries.length) {
    const result = renderListGroup(
      entries,
      index,
      entries[index].indent,
      `${prefix}-${group++}`,
    );
    nodes.push(result.node);
    index = result.next;
  }
  return nodes;
}

/* ------------------------------------------------------------------ */
/* Code blocks                                                         */
/* ------------------------------------------------------------------ */

function CodeBlock({
  language,
  code,
  keyName,
}: {
  language: string;
  code: string;
  keyName?: string;
}) {
  return (
    <div
      key={keyName}
      className="my-4 overflow-hidden rounded-xl border border-line bg-[#070b14]"
    >
      <div className="flex items-center justify-between border-b border-line/80 px-4 py-2 xl:px-5 xl:py-2.5">
        <span className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-faint">
          {language || "code"}
        </span>
        <span className="flex gap-1.5" aria-hidden="true">
          <span className="h-1.5 w-1.5 rounded-full bg-white/15" />
          <span className="h-1.5 w-1.5 rounded-full bg-white/10" />
          <span className="h-1.5 w-1.5 rounded-full bg-white/[0.07]" />
        </span>
      </div>
      <pre className="overflow-x-auto px-4 py-3.5 font-mono text-sm font-medium leading-6 text-slate-200 xl:px-5 xl:py-4 xl:text-base xl:leading-7">
        <code>{code}</code>
      </pre>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Block parser                                                        */
/* ------------------------------------------------------------------ */

const headingClasses: Record<number, string> = {
  1: "mt-9 mb-6 scroll-mt-28 border-b border-line pb-4 text-3xl font-extrabold tracking-tight text-white first:mt-0 sm:text-4xl xl:mb-7 xl:pb-5 xl:text-5xl 2xl:text-6xl",
  2: "mt-12 mb-5 flex scroll-mt-28 items-center gap-3 text-xl font-bold tracking-tight text-white first:mt-0 sm:text-2xl xl:mt-14 xl:mb-6 xl:text-3xl",
  3: "mt-8 mb-3 scroll-mt-28 text-lg font-bold text-white/95 first:mt-0 xl:mt-9 xl:text-xl",
  4: "mt-7 mb-2.5 scroll-mt-28 text-base font-bold uppercase tracking-[0.1em] text-muted first:mt-0 xl:text-lg",
};

const isHorizontalRule = (line: string): boolean =>
  /^\s*([-*_])(\s*\1){2,}\s*$/.test(line);

function renderBlocks(markdown: string): ReactNode[] {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  const seenIds = new Map<string, number>();

  const nextHeadingId = (text: string): string => {
    const base = slugifyHeading(stripInline(text)) || "section";
    const occurrence = seenIds.get(base) ?? 0;
    seenIds.set(base, occurrence + 1);
    return occurrence === 0 ? base : `${base}-${occurrence}`;
  };

  let index = 0;
  let blockKey = 0;

  while (index < lines.length) {
    const line = lines[index];

    if (!line.trim()) {
      index++;
      continue;
    }

    // Fenced code block
    const fence = /^\s*```([\w-]*)\s*$/.exec(line);
    if (fence) {
      const codeLines: string[] = [];
      index++;
      while (index < lines.length && !/^\s*```\s*$/.test(lines[index])) {
        codeLines.push(lines[index]);
        index++;
      }
      if (index < lines.length) index++;
      blocks.push(
        <CodeBlock
          keyName={`b${blockKey++}`}
          language={fence[1] ?? ""}
          code={codeLines.join("\n")}
        />,
      );
      continue;
    }

    // Heading
    const heading = parseHeadingLine(line);
    if (heading) {
      const key = `b${blockKey++}`;
      const id = nextHeadingId(heading.text);
      const Tag = `h${heading.level}` as "h1" | "h2" | "h3" | "h4";
      const content = renderInline(heading.text, key);
      blocks.push(
        heading.level === 2 ? (
          <Tag key={key} id={id} className={headingClasses[2]}>
            <span className="h-5 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-yellow-300 to-yellow-500 xl:h-6 xl:w-2" />
            <span>{content}</span>
          </Tag>
        ) : (
          <Tag key={key} id={id} className={headingClasses[heading.level]}>
            {content}
          </Tag>
        ),
      );
      index++;
      continue;
    }

    // Horizontal rule
    if (isHorizontalRule(line)) {
      blocks.push(
        <hr
          key={`b${blockKey++}`}
          className="my-8 h-px w-full border-0 bg-gradient-to-r from-transparent via-line-strong to-transparent"
        />,
      );
      index++;
      continue;
    }

    // Table
    if (
      line.includes("|") &&
      index + 1 < lines.length &&
      isTableSeparator(lines[index + 1])
    ) {
      const key = `b${blockKey++}`;
      const header = splitTableRow(line);
      const alignments = parseAlignments(lines[index + 1]);
      index += 2;
      const rows: string[][] = [];
      while (
        index < lines.length &&
        lines[index].trim() &&
        lines[index].includes("|")
      ) {
        rows.push(splitTableRow(lines[index]));
        index++;
      }
      blocks.push(
        <TableBlock
          key={key}
          keyPrefix={key}
          header={header}
          rows={rows}
          alignments={alignments}
        />,
      );
      continue;
    }

    // Blockquote
    if (/^\s*>\s?/.test(line)) {
      const key = `b${blockKey++}`;
      const quoted: string[] = [];
      while (index < lines.length && /^\s*>\s?/.test(lines[index])) {
        quoted.push(lines[index].replace(/^\s*>\s?/, ""));
        index++;
      }
      blocks.push(
        <blockquote
          key={key}
          className="my-4 rounded-r-xl border-l-2 border-accent/60 bg-accent/[0.06] px-4 py-3 text-foreground/80 xl:px-5 xl:py-4"
        >
          {quoted.map((text, quoteIndex) =>
            text.trim() ? (
              <p
                key={`${key}-q${quoteIndex}`}
                className="my-1 text-base font-medium leading-7 first:mt-0 last:mb-0 xl:text-lg xl:leading-8"
              >
                {renderInline(text, `${key}-q${quoteIndex}`)}
              </p>
            ) : null,
          )}
        </blockquote>,
      );
      continue;
    }

    // List
    if (isListItem(line)) {
      const key = `b${blockKey++}`;
      const { entries, next } = collectList(lines, index);
      index = next;
      blocks.push(
        <div key={key} className="my-4">
          {renderListEntries(entries, key)}
        </div>,
      );
      continue;
    }

    // Paragraph
    const key = `b${blockKey++}`;
    const paragraph: string[] = [line.trim()];
    index++;
    while (index < lines.length) {
      const next = lines[index];
      if (!next.trim()) break;
      if (/^\s*```/.test(next)) break;
      if (parseHeadingLine(next)) break;
      if (isHorizontalRule(next)) break;
      if (/^\s*>\s?/.test(next)) break;
      if (isListItem(next)) break;
      if (
        next.includes("|") &&
        index + 1 < lines.length &&
        isTableSeparator(lines[index + 1])
      )
        break;
      paragraph.push(next.trim());
      index++;
    }
    blocks.push(
      <p
        key={key}
        className="my-4 text-base font-medium leading-7 text-foreground/85 xl:my-5 xl:text-lg xl:leading-8"
      >
        {renderInline(paragraph.join(" "), key)}
      </p>,
    );
  }

  return blocks;
}

/* ------------------------------------------------------------------ */
/* Public component                                                    */
/* ------------------------------------------------------------------ */

export function Markdown({
  content,
  className = "",
}: {
  content: string;
  className?: string;
}) {
  const blocks = useMemo(() => renderBlocks(content), [content]);
  return <div className={className}>{blocks}</div>;
}
