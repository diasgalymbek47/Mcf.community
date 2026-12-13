import { Bug, Sparkles, Tag } from 'lucide-react';
import { getTagTheme } from '../utils/tagColors';

interface TagBadgeProps {
  name: string;
  size?: 'sm' | 'md';
}

export function TagBadge({ name, size = 'md' }: TagBadgeProps) {
  const theme = getTagTheme(name);
  const iconSize = size === 'sm' ? 12 : 13;

  return (
    <span
      className={`jira-lozenge jira-lozenge--${size}`}
      style={{
        backgroundColor: theme.bg,
        color: theme.text,
        borderColor: theme.border,
      }}
    >
      {theme.kind === 'bug' ? (
        <Bug size={iconSize} strokeWidth={2.2} />
      ) : theme.kind === 'feature' ? (
        <Sparkles size={iconSize} strokeWidth={2.2} />
      ) : (
        <Tag size={iconSize} strokeWidth={2.2} />
      )}
      <span>{name}</span>
    </span>
  );
}
