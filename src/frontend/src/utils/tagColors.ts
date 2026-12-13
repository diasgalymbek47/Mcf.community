export interface TagTheme {
  bg: string;
  text: string;
  border: string;
  dot: string;
  kind: 'bug' | 'feature' | 'custom';
}

const BUG_THEME: TagTheme = {
  bg: '#FFECEB',
  text: '#AE2E24',
  border: '#FFD5D2',
  dot: '#E2483D',
  kind: 'bug',
};

const FEATURE_THEME: TagTheme = {
  bg: '#F3F0FF',
  text: '#5E4DB2',
  border: '#DFD8FD',
  dot: '#8270DB',
  kind: 'feature',
};

const CUSTOM_PALETTE: Omit<TagTheme, 'kind'>[] = [
  { bg: '#E9F2FF', text: '#0055CC', border: '#CCE0FF', dot: '#1D7AFC' },
  { bg: '#E7F9FF', text: '#206A83', border: '#C6EDFB', dot: '#2898BD' },
  { bg: '#DCFFF1', text: '#216E4E', border: '#BAF3DB', dot: '#22A06B' },
  { bg: '#FFF7D6', text: '#7F5F01', border: '#F8E6A0', dot: '#CF9F02' },
  { bg: '#FFECF8', text: '#943D73', border: '#FDD0EC', dot: '#DA62AC' },
  { bg: '#FFF4E5', text: '#A54800', border: '#FEDEC8', dot: '#E56910' },
];

export function getTagTheme(name: string): TagTheme {
  const normalized = name.trim().toLowerCase();

  if (normalized === 'bug' || normalized === 'баг') {
    return BUG_THEME;
  }

  if (normalized === 'feature' || normalized === 'фича') {
    return FEATURE_THEME;
  }

  let hash = 0;
  for (let i = 0; i < normalized.length; i++) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }

  const palette = CUSTOM_PALETTE[hash % CUSTOM_PALETTE.length];
  return { ...palette, kind: 'custom' };
}
