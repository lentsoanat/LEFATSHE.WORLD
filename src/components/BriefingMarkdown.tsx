import React from 'react';

interface BriefingMarkdownProps {
  markdown: string;
}

function renderInline(text: string): React.ReactNode[] {
  const trimmed = text.trim();
  if (trimmed.startsWith('_') && trimmed.endsWith('_') && trimmed.length > 3) {
    return [
      <em key="em" className="text-xs italic text-slate-500 dark:text-slate-400">
        {trimmed.slice(1, -1)}
      </em>,
    ];
  }
  const tokens = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-950 dark:text-slate-100">
          {token.slice(2, -2)}
        </strong>
      );
    }
    const linkMatch = token.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
    if (linkMatch) {
      return (
        <a
          key={idx}
          href={linkMatch[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-cyan-700 dark:text-cyan-300 underline decoration-cyan-500/40 underline-offset-2 hover:text-cyan-900 dark:hover:text-cyan-100"
        >
          {linkMatch[1]}
        </a>
      );
    }
    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}

export function BriefingMarkdown({ markdown }: BriefingMarkdownProps) {
  const lines = markdown.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyPrefix: number) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul
        key={`ul-${keyPrefix}`}
        className="my-2.5 space-y-1.5 pl-4 text-sm leading-relaxed text-slate-700 dark:text-slate-300 list-disc marker:text-cyan-600 dark:marker:text-cyan-400"
      >
        {listItems.map((item, idx) => (
          <li key={idx}>{renderInline(item)}</li>
        ))}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(idx);
      return;
    }

    if (line.startsWith('### ') || line.startsWith('## ')) {
      flushList(idx);
      const heading = line.replace(/^#{2,3}\s+/, '');
      blocks.push(
        <h4
          key={`h-${idx}`}
          className="mt-5 first:mt-0 font-display text-sm font-semibold tracking-tight text-cyan-900 dark:text-cyan-200 border-b border-slate-900/10 dark:border-white/10 pb-1.5"
        >
          {heading}
        </h4>
      );
      return;
    }

    if (line.startsWith('- ') || line.startsWith('* ')) {
      listItems.push(line.slice(2).trim());
      return;
    }

    flushList(idx);
    blocks.push(
      <p key={`p-${idx}`} className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        {renderInline(line)}
      </p>
    );
  });

  flushList(lines.length);

  return <div>{blocks}</div>;
}
