export type Currency = 'PHP' | 'USD';

export interface OpsTeamMember {
  email: string;
  display_name: string;
  role: 'admin' | 'member';
  created_at: string;
}

export interface OpsProject {
  id: string;
  slug: string;
  name: string;
  subtitle: string;
  country_region: string;
  accent_color: string;
  default_currency: Currency;
  exchange_rate_php: number;
  notes: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export type TaskCategory = 'task' | 'permit';
export type TaskStatus = 'open' | 'in_progress' | 'submitted' | 'approved' | 'done';
export type TaskPriority = 'low' | 'normal' | 'high';

export interface OpsTask {
  id: string;
  project_id: string;
  title: string;
  category: TaskCategory;
  status: TaskStatus;
  priority: TaskPriority;
  agency: string;
  fee_estimate: number | null;
  fee_currency: Currency;
  due_date: string | null;
  is_completed: boolean;
  completed_by: string | null;
  completed_at: string | null;
  notes: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface OpsTaskSection {
  id: string;
  task_id: string;
  project_id: string;
  title: string;
  notes: string;
  sort_order: number;
  created_at: string;
}

export interface OpsTaskStep {
  id: string;
  section_id: string;
  project_id: string;
  title: string;
  is_completed: boolean;
  completed_by: string | null;
  completed_at: string | null;
  notes: string;
  sort_order: number;
  created_at: string;
}

export interface OpsContact {
  id: string;
  project_id: string;
  name: string;
  role_org: string;
  phone: string;
  email: string;
  notes: string;
  created_at: string;
}

export interface OpsLocation {
  id: string;
  project_id: string;
  name: string;
  address: string;
  maps_url: string;
  open_days: string[];
  open_hours: string;
  phone: string;
  notes: string;
  created_at: string;
}

export interface OpsCost {
  id: string;
  project_id: string;
  title: string;
  category: string;
  amount: number;
  currency: Currency;
  status: 'estimated' | 'paid';
  paid_by: string | null;
  paid_date: string | null;
  notes: string;
  created_at: string;
}

export interface OpsFile {
  id: string;
  project_id: string;
  file_name: string;
  storage_path: string;
  file_type: 'photo' | 'document';
  mime_type: string;
  size_bytes: number;
  uploaded_by: string;
  notes: string;
  created_at: string;
}

export interface WhiteboardStroke {
  color: string;
  width: number;
  points: { x: number; y: number }[];
}

export interface OpsWhiteboard {
  project_id: string;
  strokes: WhiteboardStroke[];
  updated_by: string | null;
  updated_at: string;
}
