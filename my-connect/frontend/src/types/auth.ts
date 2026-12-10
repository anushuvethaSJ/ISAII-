export type UserRole = 'super_admin' | 'branch_admin' | 'team_leader' | 'employee';

export type UserStatus = 'active' | 'inactive' | 'suspended';

export interface OrganizationSummary {
  id: number;
  organization_name: string;
  organization_code: string;
  status: 'active' | 'inactive';
}

export interface Organization extends OrganizationSummary {
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  logo?: string | null;
  branches_count?: number;
  employees_count?: number;
  branches?: Branch[];
  created_at: string;
  updated_at: string;
}

export interface Branch {
  id: number;
  organization_id?: number | null;
  branch_manager_id?: number | null;
  name: string;
  code: string;
  city: string;
  state?: string | null;
  pincode?: string | null;
  address?: string | null;
  contact_phone?: string | null;
  contact_email?: string | null;
  status?: 'active' | 'inactive';
  employees_count?: number;
  organization?: OrganizationSummary | null;
  manager?: {
    id: number;
    name: string;
    email: string;
    employee_code?: string;
  } | null;
  created_at?: string;
  updated_at?: string;
}

export interface User {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  employee_code?: string | null;
  designation?: string | null;
  joining_date?: string | null;
  must_change_password?: boolean;
  role: UserRole;
  role_label: string;
  status: UserStatus;
  organization?: OrganizationSummary | null;
  branch?: Branch | null;
  dashboard_url: string;
  last_login_at?: string | null;
}

export interface EmployeeRecord {
  id: number;
  organization_id?: number | null;
  branch_id?: number | null;
  employee_code: string;
  name: string;
  email: string;
  phone?: string | null;
  designation?: string | null;
  joining_date?: string | null;
  must_change_password?: boolean;
  role: UserRole;
  status: UserStatus;
  organization?: OrganizationSummary | null;
  branch?: Branch | null;
  created_at?: string;
  updated_at?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

export interface AuthResponse {
  token: string;
  token_type: string;
  expires_at?: string;
  user: User;
  abilities: string[];
}

export interface LoginCredentials {
  email: string;
  password: string;
  device_name?: string;
}

export interface ApiResponse<T = any> {
  success: boolean;
  message: string;
  data?: T;
  code?: string;
  errors?: Record<string, string[]>;
}

export type LeadSource =
  | 'website'
  | 'social_media'
  | 'advertisement'
  | 'referral'
  | 'walk_in'
  | 'manual_entry'
  | 'other';

export type LeadPriority = 'low' | 'medium' | 'high' | 'urgent';

export type LeadStatus =
  | 'new'
  | 'assigned'
  | 'contacted'
  | 'interested'
  | 'not_interested'
  | 'follow_up'
  | 'converted'
  | 'lost';

export interface Customer {
  id: number;
  customer_code: string;
  organization_id: number;
  branch_id: number;
  created_by?: number | null;
  name: string;
  phone: string;
  alternate_phone?: string | null;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  status: 'active' | 'inactive';
  leads_count?: number;
  organization?: OrganizationSummary | null;
  branch?: Branch | null;
  leads?: Lead[];
  activities?: LeadActivity[];
  created_at: string;
  updated_at: string;
}

export interface LeadAssignment {
  id: number;
  lead_id: number;
  assigned_to: number;
  previous_assigned_to?: number | null;
  assigned_by: number;
  type: 'assignment' | 'transfer';
  reason?: string | null;
  assignee?: { id: number; name: string; email: string; employee_code?: string } | null;
  previous_assignee?: { id: number; name: string; email: string; employee_code?: string } | null;
  assigned_by_user?: { id: number; name: string; email: string } | null;
  created_at: string;
}

export interface LeadActivity {
  id: number;
  lead_id: number;
  customer_id?: number | null;
  performed_by?: number | null;
  activity_type: string;
  description: string;
  metadata?: Record<string, any> | null;
  performer?: { id: number; name: string; email: string; role?: UserRole } | null;
  created_at: string;
}

export interface Lead {
  id: number;
  lead_code: string;
  organization_id: number;
  branch_id: number;
  customer_id: number;
  assigned_to?: number | null;
  created_by?: number | null;
  title: string;
  source: LeadSource;
  product_interest?: string | null;
  description?: string | null;
  priority: LeadPriority;
  status: LeadStatus;
  next_follow_up_at?: string | null;
  assigned_at?: string | null;
  customer?: Customer | null;
  organization?: OrganizationSummary | null;
  branch?: Branch | null;
  assignee?: { id: number; name: string; email: string; employee_code?: string; role?: UserRole } | null;
  creator?: { id: number; name: string; email: string } | null;
  assignments?: LeadAssignment[];
  activities?: LeadActivity[];
  created_at: string;
  updated_at: string;
}

export interface CrmOverview {
  total_customers: number;
  active_customers: number;
  total_leads: number;
  follow_ups_due: number;
  status_breakdown: Record<string, number>;
}

export type TelephonyProvider = 'exotel' | 'plivo';

export type CallDirection = 'outbound' | 'inbound';

export type CallStatus =
  | 'initiated'
  | 'ringing'
  | 'in_progress'
  | 'completed'
  | 'missed'
  | 'busy'
  | 'failed'
  | 'no_answer';

export type RecordingStatus =
  | 'pending'
  | 'processing'
  | 'available'
  | 'failed'
  | 'not_available';

export interface TelephonySettings {
  provider: TelephonyProvider;
  incoming_virtual_number?: string | null;
  outgoing_virtual_number?: string | null;
  is_active: boolean;
  is_configured: boolean;
  updated_at?: string | null;
  updated_by?: { id: number; name: string; email: string } | null;
}

export interface CallRecord {
  id: number;
  call_code: string;
  provider: TelephonyProvider;
  provider_call_sid?: string | null;
  direction: CallDirection;
  virtual_number?: string | null;
  organization_id?: number | null;
  branch_id?: number | null;
  employee_id?: number | null;
  customer_id?: number | null;
  lead_id?: number | null;
  agent_phone?: string | null;
  customer_phone: string;
  status: CallStatus;
  duration_seconds: number;
  provider_recording_id?: string | null;
  recording_status?: RecordingStatus;
  recording_mime_type?: string | null;
  recording_size_bytes?: number | null;
  recording_duration_seconds?: number | null;
  recording_error?: string | null;
  disposition?: string | null;
  disposition_at?: string | null;
  notes?: string | null;
  started_at?: string | null;
  ended_at?: string | null;
  employee?: { id: number; name: string; email?: string; employee_code?: string } | null;
  customer?: { id: number; customer_code: string; name: string; phone: string } | null;
  lead?: { id: number; lead_code: string; title: string; status: LeadStatus } | null;
  created_at: string;
}

export type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'overdue' | 'cancelled';
export type TaskType = 'follow_up' | 'callback' | 'meeting' | 'document_collection' | 'other';

export interface TaskRecord {
  id: number;
  task_code: string;
  organization_id: number;
  branch_id: number;
  lead_id?: number | null;
  customer_id?: number | null;
  call_id?: number | null;
  assigned_to: number;
  title: string;
  description?: string | null;
  type: TaskType;
  priority: LeadPriority;
  status: TaskStatus;
  due_at: string;
  completed_at?: string | null;
  reminder_sent_at?: string | null;
  lead?: { id: number; lead_code: string; title: string; status: LeadStatus } | null;
  customer?: { id: number; customer_code: string; name: string; phone: string } | null;
  assignee?: { id: number; name: string; email?: string; employee_code?: string } | null;
  created_at: string;
}

export interface NotificationRecord {
  id: number;
  user_id: number;
  type: string;
  title: string;
  body: string;
  data?: Record<string, any> | null;
  channel: 'in_app' | 'push' | 'broadcast';
  delivery_status: 'sent' | 'pending_provider' | 'failed';
  read_at?: string | null;
  created_at: string;
}
