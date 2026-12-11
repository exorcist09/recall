import Link from 'next/link';
import type { ReactNode } from 'react';
import type { CitationDto } from '@recall/types';

function stripInlineCitations(text: string): string {
  return text
    .replace(/\s*\[\d+(?:\s*,\s*\d+)*\]/g, '')
    .replace(/\s+([.,;:!?])/g, '$1');
}

function renderInline(
  text: string,
  citations?: CitationDto[],
  hideInlineCitations = false,
): ReactNode[] {
  const source = hideInlineCitations ? stripInlineCitations(text) : text;
  const tokens: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[\d+\])/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = pattern.exec(source)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(source.slice(lastIndex, match.index));
    }

    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong key={key++} className="font-semibold text-ink">
          {renderInline(token.slice(2, -2), citations, hideInlineCitations)}
        </strong>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(
        <em key={key++} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code key={key++} className="rounded bg-subtle px-1 py-0.5 font-mono text-[11px] text-ink">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('[') && token.endsWith(']')) {
      const idx = Number.parseInt(token.slice(1, -1), 10);
      const cite = Number.isFinite(idx) && citations ? citations[idx - 1] : undefined;
      const badge = (
        <span className="mx-0.5 inline-flex items-center rounded bg-teal-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-teal-300">
          {idx}
        </span>
      );
      if (cite) {
        tokens.push(
          <Link
            key={key++}
            href={`/documents/${cite.documentId}?page=${cite.pageNumber}`}
            title={`${cite.documentTitle} · Page ${cite.pageNumber}`}
            className="hover:opacity-80"
          >
            {badge}
          </Link>,
        );
      } else {
        tokens.push(<span key={key++}>{badge}</span>);
      }
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < source.length) {
    tokens.push(source.slice(lastIndex));
  }

  return tokens;
}

export function AiMarkdown({
  content,
  citations,
  hideInlineCitations = false,
}: {
  content: string;
  citations?: CitationDto[];
  hideInlineCitations?: boolean;
}) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i] ?? '';
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      blocks.push(
        <p key={key++} className="font-semibold text-ink">
          {renderInline(headingMatch[2]!, citations, hideInlineCitations)}
        </p>,
      );
      i += 1;
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test((lines[i] ?? '').trim())) {
        items.push((lines[i] ?? '').trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul key={key++} className="list-disc space-y-1 pl-4">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, citations, hideInlineCitations)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test((lines[i] ?? '').trim())) {
        items.push((lines[i] ?? '').trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol key={key++} className="list-decimal space-y-1 pl-4">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, citations, hideInlineCitations)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    const paragraphLines: string[] = [];
    while (
      i < lines.length &&
      (lines[i] ?? '').trim() !== '' &&
      !/^(#{1,3})\s+/.test((lines[i] ?? '').trim()) &&
      !/^[-*]\s+/.test((lines[i] ?? '').trim()) &&
      !/^\d+\.\s+/.test((lines[i] ?? '').trim())
    ) {
      paragraphLines.push((lines[i] ?? '').trim());
      i += 1;
    }
    blocks.push(
      <p key={key++} className="leading-relaxed">
        {renderInline(paragraphLines.join(' '), citations, hideInlineCitations)}
      </p>,
    );
  }

  return <div className="space-y-2 text-xs leading-relaxed text-ink">{blocks}</div>;
}
