export type UserRole = 'super_admin' | 'branch_admin' | 'team_leader' | 'employee';

export type UserStatus = 'active' | 'inactive' | 'suspended';

export interface Branch {
  id: number;
  name: string;
  code: string;
  city: string;
  state?: string;
  pincode?: string;
  contact_phone?: string;
  contact_email?: string;
}

export interface User {
  id: number;
  name: string;
  email: string;
  phone?: string;
  employee_code?: string;
  role: UserRole;
  role_label: string;
  status: UserStatus;
  branch?: Branch | null;
  dashboard_url: string;
  last_login_at?: string;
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
