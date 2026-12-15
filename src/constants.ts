// CUC levels, spelled out as in the NCAJ needs-assessment instrument.
export const LEVELS = [
  'High Court station',
  'Magistrate station',
  'Specialised court',
  'County CUC',
] as const;
export type Level = (typeof LEVELS)[number];

// Map a loosely-typed level (e.g. from a Kobo export) to a canonical level, or null.
export function normalizeLevel(raw: string): Level | null {
  const t = raw.trim().toLowerCase();
  if (!t) return null;
  if ((LEVELS as readonly string[]).includes(raw.trim())) return raw.trim() as Level;
  if (t.includes('high')) return 'High Court station';
  if (t.includes('magistrate')) return 'Magistrate station';
  if (t.includes('special')) return 'Specialised court';
  if (t.includes('county')) return 'County CUC';
  return null;
}

// Institution categories, as in the needs-assessment instrument (S1).
export interface Institution {
  code: string;
  label: string;
  match: string[]; // keywords used to resolve messy import values
}

export const INSTITUTIONS: Institution[] = [
  { code: 'JUD', label: 'Judiciary', match: ['judiciary', 'judge', 'magistrate', 'court staff'] },
  { code: 'ODPP', label: 'ODPP', match: ['odpp', 'prosecution', 'dpp'] },
  { code: 'NPS', label: 'Police (NPS)', match: ['nps', 'police'] },
  { code: 'KPS', label: 'Prisons (KPS)', match: ['kps', 'prison', 'prisons'] },
  { code: 'PACS', label: 'Probation (PACS)', match: ['pacs', 'probation'] },
  { code: 'DCS', label: 'Children services (DCS)', match: ['dcs', 'children'] },
  { code: 'AGDOJ', label: 'Office of the AG / DOJ', match: ['ag', 'doj', 'attorney'] },
  { code: 'LSK', label: 'Law Society / Bar', match: ['lsk', 'law society', 'bar', 'advocate'] },
  { code: 'CSO', label: 'Civil society', match: ['cso', 'civil society', 'ngo'] },
  { code: 'COMM', label: 'Community / special-interest rep', match: ['community', 'special interest', 'special-interest', 'public'] },
  { code: 'OTH', label: 'Other', match: ['other'] },
];

const CODES = new Set(INSTITUTIONS.map((i) => i.code));

export function institutionLabel(code: string): string {
  return INSTITUTIONS.find((i) => i.code === code)?.label ?? code;
}

// Resolve one messy token (a code, a label, or a keyword) to a canonical code, or null.
export function resolveInstitution(token: string): string | null {
  const t = token.trim().toLowerCase();
  if (!t) return null;
  for (const i of INSTITUTIONS) {
    if (t === i.code.toLowerCase()) return i.code;
    if (i.match.some((m) => t === m || t.includes(m) || m.includes(t))) return i.code;
  }
  return null;
}

export function encodeInstitutions(codes: string[]): string {
  const uniq = [...new Set(codes.filter((c) => CODES.has(c)))];
  return uniq.length ? ',' + uniq.join(',') + ',' : '';
}

export function decodeInstitutions(stored: string | null | undefined): string[] {
  if (!stored) return [];
  return stored.split(',').map((s) => s.trim()).filter((s) => CODES.has(s));
}
