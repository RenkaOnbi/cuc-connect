export interface Env {
  DB: D1Database;
  APP_NAME?: string;
}

export type Role = 'national' | 'county' | 'station';

export interface User {
  id: number;
  email: string;
  name: string;
  role: Role;
  county_id: number | null;
  cuc_id: number | null;
  active: number;
}

export type Variables = { user: User | null };
