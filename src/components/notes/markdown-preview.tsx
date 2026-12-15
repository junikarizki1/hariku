"use client";

import * as React from "react";
import { Checkbox } from "@/components/ui/checkbox";

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith("**") && tok.endsWith("**") && tok.length > 4) {
      return <strong key={i}>{tok.slice(2, -2)}</strong>;
    }
    if (tok.startsWith("*") && tok.endsWith("*") && tok.length > 2) {
      return <em key={i}>{tok.slice(1, -1)}</em>;
    }
    if (tok.startsWith("`") && tok.endsWith("`") && tok.length > 2) {
      return (
        <code
          key={i}
          className="rounded bg-muted px-1 py-0.5 font-mono text-xs"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{tok}</React.Fragment>;
  });
}

export function MarkdownPreview({
  content,
  onToggleChecklistLine,
  compact = false,
}: {
  content: string;
  onToggleChecklistLine?: (lineIndex: number) => void;
  compact?: boolean;
}) {
  const lines = content.split(/\r?\n/);

  return (
    <div className="space-y-1.5 text-sm leading-relaxed break-words">
      {lines.map((line, idx) => {
        const checkMatch = line.match(/^(\s*)-\s\[([ xX])\]\s*(.*)$/);
        if (checkMatch) {
          const checked = checkMatch[2].toLowerCase() === "x";
          const label = checkMatch[3];
          return (
            <div
              key={idx}
              className="flex items-start gap-2"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="pt-0.5">
                <Checkbox
                  checked={checked}
                  onCheckedChange={() => onToggleChecklistLine?.(idx)}
                  aria-label={`Checklist: ${label}`}
                  disabled={!onToggleChecklistLine}
                />
              </div>
              <span
                className={
                  checked ? "line-through text-muted-foreground" : "text-foreground"
                }
              >
                {renderInlineMarkdown(label)}
              </span>
            </div>
          );
        }

        if (!compact && line.startsWith("### ")) {
          return (
            <h4 key={idx} className="text-sm font-semibold pt-1">
              {renderInlineMarkdown(line.slice(4))}
            </h4>
          );
        }
        if (!compact && line.startsWith("## ")) {
          return (
            <h3 key={idx} className="text-base font-semibold pt-1">
              {renderInlineMarkdown(line.slice(3))}
            </h3>
          );
        }
        if (!compact && line.startsWith("# ")) {
          return (
            <h2 key={idx} className="text-lg font-bold pt-1">
              {renderInlineMarkdown(line.slice(2))}
            </h2>
          );
        }
        if (/^[-*]\s+/.test(line)) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="text-muted-foreground">•</span>
              <span>{renderInlineMarkdown(line.replace(/^[-*]\s+/, ""))}</span>
            </div>
          );
        }
        if (line.trim() === "") {
          return <div key={idx} className="h-1.5" />;
        }

        return <p key={idx}>{renderInlineMarkdown(line)}</p>;
      })}
    </div>
  );
}

export function toggleChecklistInMarkdown(
  body: string,
  lineIndex: number,
): string {
  const lines = body.split(/\r?\n/);
  const line = lines[lineIndex];
  if (!line) return body;

  lines[lineIndex] = line.replace(
    /^(\s*-\s\[)([ xX])(\]\s*.*)$/,
    (_m, prefix, state, suffix) =>
      `${prefix}${state.toLowerCase() === "x" ? " " : "x"}${suffix}`,
  );
  return lines.join("\n");
}
