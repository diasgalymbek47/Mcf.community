import type { ReactNode } from 'react';
import { AlertTriangle, CheckSquare, Info, Lightbulb, Square } from 'lucide-react';

function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern =
    /(\*\*[^*]+\*\*|~~[^~]+~~|`[^`]+`|\*[^*]+\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\))/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(<strong key={key++}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      nodes.push(<del key={key++}>{token.slice(2, -2)}</del>);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code key={key++} className="conf-inline-code">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(<em key={key++}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith('[')) {
      nodes.push(
        <a
          key={key++}
          href={match[3]}
          target="_blank"
          rel="noopener noreferrer"
          className="conf-link"
        >
          {match[2]}
        </a>,
      );
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  return /^\|?(\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?$/.test(trimmed);
}

function splitTableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

export function renderMarkdown(markdown: string): ReactNode {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const elements: ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      elements.push(
        <div key={key++} className="conf-code-block">
          {lang && <div className="conf-code-block__lang">{lang}</div>}
          <pre>
            <code>{codeLines.join('\n')}</code>
          </pre>
        </div>,
      );
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      elements.push(<hr key={key++} className="conf-hr" />);
      i++;
      continue;
    }

    // Headings
    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const content = renderInline(headingMatch[2]);
      if (level === 1) {
        elements.push(<h1 key={key++} className="conf-h1">{content}</h1>);
      } else if (level === 2) {
        elements.push(<h2 key={key++} className="conf-h2">{content}</h2>);
      } else {
        elements.push(<h3 key={key++} className="conf-h3">{content}</h3>);
      }
      i++;
      continue;
    }

    // Confluence Callout Panel & Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }

      const first = quoteLines[0] ?? '';
      const calloutMatch = /^\[!(INFO|NOTE|TIP|WARNING)\]\s*(.*)$/i.exec(first);
      if (calloutMatch) {
        const variant = calloutMatch[1].toLowerCase();
        const rest = [calloutMatch[2], ...quoteLines.slice(1)].filter(Boolean).join('\n');
        const Icon =
          variant === 'warning' ? AlertTriangle : variant === 'tip' ? Lightbulb : Info;

        elements.push(
          <div key={key++} className={`conf-callout conf-callout--${variant}`}>
            <span className="conf-callout__icon">
              <Icon size={17} />
            </span>
            <div className="conf-callout__body">{renderInline(rest)}</div>
          </div>,
        );
      } else {
        elements.push(
          <blockquote key={key++} className="conf-blockquote">
            {quoteLines.map((ql, idx) => (
              <p key={idx}>{renderInline(ql)}</p>
            ))}
          </blockquote>,
        );
      }
      continue;
    }

    // Markdown table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableCells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        rows.push(splitTableCells(lines[i]));
        i++;
      }
      elements.push(
        <div key={key++} className="conf-table-wrap">
          <table className="conf-table">
            <thead>
              <tr>
                {headers.map((h, idx) => (
                  <th key={idx}>{renderInline(h)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {headers.map((_, cIdx) => (
                    <td key={cIdx}>{renderInline(row[cIdx] ?? '')}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Checklist or unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const items: { checked: boolean | null; text: string }[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        const raw = lines[i].trim().replace(/^[-*]\s+/, '');
        const checkMatch = /^\[(x|X| )\]\s+(.+)$/.exec(raw);
        if (checkMatch) {
          items.push({ checked: checkMatch[1].toLowerCase() === 'x', text: checkMatch[2] });
        } else {
          items.push({ checked: null, text: raw });
        }
        i++;
      }

      const isChecklist = items.every((item) => item.checked !== null);
      if (isChecklist) {
        elements.push(
          <ul key={key++} className="conf-checklist">
            {items.map((item, idx) => (
              <li key={idx} className={item.checked ? 'conf-checklist__done' : ''}>
                {item.checked ? (
                  <CheckSquare size={16} className="conf-check-icon--done" />
                ) : (
                  <Square size={16} className="conf-check-icon" />
                )}
                <span>{renderInline(item.text)}</span>
              </li>
            ))}
          </ul>,
        );
      } else {
        elements.push(
          <ul key={key++} className="conf-ul">
            {items.map((item, idx) => (
              <li key={idx}>{renderInline(item.text)}</li>
            ))}
          </ul>,
        );
      }
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      elements.push(
        <ol key={key++} className="conf-ol">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    // Paragraph
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,3}\s+|```|>|[-*]\s+|\d+\.\s+|-{3,}|\*{3,})/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    elements.push(
      <p key={key++} className="conf-p">
        {renderInline(paraLines.join(' '))}
      </p>,
    );
  }

  return elements;
}
