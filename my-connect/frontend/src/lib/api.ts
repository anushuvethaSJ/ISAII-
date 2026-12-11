import {
  ApiResponse,
  AuthResponse,
  Branch,
  CallRecord,
  CrmOverview,
  Customer,
  EmployeeRecord,
  Lead,
  LeadActivity,
  LoginCredentials,
  NotificationRecord,
  Organization,
  PaginatedResponse,
  TaskRecord,
  TelephonySettings,
  User,
} from "@/types/auth";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000/api/v1";

function extractErrorMessage(data: ApiResponse | null, fallback: string): string {
  if (!data) return fallback;
  if (data.errors) {
    const firstKey = Object.keys(data.errors)[0];
    if (firstKey && Array.isArray(data.errors[firstKey]) && data.errors[firstKey].length > 0) {
      return data.errors[firstKey][0];
    }
  }
  return data.message || fallback;
}

function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      qs.set(key, String(value));
    }
  });
  const str = qs.toString();
  return str ? `?${str}` : "";
}

export class ApiClient {
  private static getToken(): string | null {
    if (typeof window === "undefined") return null;
    return localStorage.getItem("myconnect_token");
  }

  private static async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const token = this.getToken();
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers as Record<string, string> | undefined),
    };

    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });

    const data: ApiResponse<T> = await response.json().catch(() => ({
      success: false,
      message: "Invalid response from server.",
    }));

    if (!response.ok || !data.success) {
      throw new Error(extractErrorMessage(data, `Request failed (${response.status}).`));
    }

    return data.data as T;
  }

  static async login(credentials: LoginCredentials): Promise<AuthResponse> {
    return this.request<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify(credentials),
    });
  }

  static async me(): Promise<User> {
    const token = this.getToken();
    if (!token) {
      throw new Error("No authentication token present");
    }
    const res = await this.request<{ user: User }>("/auth/me");
    return res.user;
  }

  static async logout(): Promise<void> {
    const token = this.getToken();
    if (!token) return;
    await fetch(`${API_BASE_URL}/auth/logout`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
    });
  }

  static async logoutAll(): Promise<void> {
    await this.request<null>("/auth/logout-all", { method: "POST" });
  }

  static async changePassword(payload: {
    current_password: string;
    new_password: string;
    new_password_confirmation: string;
  }): Promise<void> {
    await this.request<null>("/auth/password", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  }

  // Dashboard Overviews
  static async getSuperAdminOverview(): Promise<{
    total_organizations: number;
    active_organizations: number;
    total_branches: number;
    active_branches: number;
    total_employees: number;
    active_employees: number;
  }> {
    return this.request("/super-admin/overview");
  }

  static async getBranchAdminOverview(): Promise<{
    branch: Branch | null;
    total_employees: number;
    active_employees: number;
    team_leaders_count: number;
    telecallers_count: number;
  }> {
    return this.request("/branch-admin/overview");
  }

  // Organizations
  static async getOrganizations(params: {
    search?: string;
    status?: string;
    page?: number;
    per_page?: number;
  } = {}): Promise<PaginatedResponse<Organization>> {
    return this.request(`/organizations${buildQuery(params)}`);
  }

  static async getOrganization(id: number): Promise<Organization> {
    return this.request(`/organizations/${id}`);
  }

  static async createOrganization(payload: Partial<Organization>): Promise<Organization> {
    return this.request("/organizations", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  static async updateOrganization(id: number, payload: Partial<Organization>): Promise<Organization> {
    return this.request(`/organizations/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  }

  static async updateOrganizationStatus(id: number, status: "active" | "inactive"): Promise<Organization> {
    return this.request(`/organizations/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
  }

  // Branches
  static async getBranches(params: {
    search?: string;
    organization_id?: number | string;
    status?: string;
    page?: number;
    per_page?: number;
  } = {}): Promise<PaginatedResponse<Branch>> {
    return this.request(`/branches${buildQuery(params)}`);
  }

  static async getBranch(id: number): Promise<Branch> {
    return this.request(`/branches/${id}`);
  }

  static async createBranch(payload: Partial<Branch>): Promise<Branch> {
    return this.request("/branches", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  static async updateBranch(id: number, payload: Partial<Branch>): Promise<Branch> {
    return this.request(`/branches/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  }

  static async updateBranchStatus(id: number, status: "active" | "inactive"): Promise<Branch> {
    return this.request(`/branches/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
  }

  // Employees
  static async getEmployees(params: {
    search?: string;
    organization_id?: number | string;
    branch_id?: number | string;
    role?: string;
    status?: string;
    page?: number;
    per_page?: number;
  } = {}): Promise<PaginatedResponse<EmployeeRecord>> {
    return this.request(`/employees${buildQuery(params)}`);
  }

  static async getEmployee(id: number): Promise<EmployeeRecord> {
    return this.request(`/employees/${id}`);
  }

  static async createEmployee(payload: Record<string, any>): Promise<{
    employee: EmployeeRecord;
    temporary_password: string;
    must_change_password: boolean;
  }> {
    return this.request("/employees", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  static async updateEmployee(id: number, payload: Record<string, any>): Promise<EmployeeRecord> {
    return this.request(`/employees/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  }

  static async updateEmployeeStatus(
    id: number,
    status: "active" | "inactive" | "suspended"
  ): Promise<EmployeeRecord> {
    return this.request(`/employees/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
  }

  // CRM, Customers & Leads (Part 3)
  static async getCrmOverview(): Promise<CrmOverview> {
    return this.request("/crm/overview");
  }

  static async getCustomers(params: {
    search?: string;
    organization_id?: number | string;
    branch_id?: number | string;
    status?: string;
    page?: number;
    per_page?: number;
  } = {}): Promise<PaginatedResponse<Customer>> {
    return this.request(`/customers${buildQuery(params)}`);
  }

  static async checkCustomerDuplicates(payload: {
    organization_id?: number;
    phone?: string;
    alternate_phone?: string;
    email?: string;
    ignore_customer_id?: number;
  }): Promise<{ has_duplicates: boolean; duplicates: Customer[] }> {
    return this.request("/customers/check-duplicates", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  static async createCustomer(payload: Record<string, any>): Promise<Customer> {
    const token = this.getToken();
    const response = await fetch(`${API_BASE_URL}/customers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    });

    const data: ApiResponse<any> = await response.json().catch(() => ({
      success: false,
      message: "Invalid response from server.",
    }));

    if (response.status === 409 && data.code === "DUPLICATE_CUSTOMER") {
      const err: any = new Error(data.message);
      err.code = "DUPLICATE_CUSTOMER";
      err.duplicates = data.data?.duplicates || [];
      throw err;
    }

    if (!response.ok || !data.success) {
      throw new Error(extractErrorMessage(data, `Request failed (${response.status}).`));
    }

    return data.data as Customer;
  }

  static async getCustomer(id: number): Promise<Customer> {
    return this.request(`/customers/${id}`);
  }

  static async updateCustomer(id: number, payload: Record<string, any>): Promise<Customer> {
    return this.request(`/customers/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  }

  static async updateCustomerStatus(id: number, status: "active" | "inactive"): Promise<Customer> {
    return this.request(`/customers/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
  }

  static async getLeads(params: {
    search?: string;
    organization_id?: number | string;
    branch_id?: number | string;
    status?: string;
    source?: string;
    priority?: string;
    assigned_to?: string | number;
    page?: number;
    per_page?: number;
  } = {}): Promise<PaginatedResponse<Lead>> {
    return this.request(`/leads${buildQuery(params)}`);
  }

  static async createLead(payload: Record<string, any>): Promise<Lead> {
    return this.request("/leads", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  static async getLead(id: number): Promise<Lead> {
    return this.request(`/leads/${id}`);
  }

  static async updateLead(id: number, payload: Record<string, any>): Promise<Lead> {
    return this.request(`/leads/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  }

  static async deleteLead(id: number): Promise<void> {
    await this.request<null>(`/leads/${id}`, { method: "DELETE" });
  }

  static async assignLead(id: number, assigned_to: number, reason?: string): Promise<Lead> {
    return this.request(`/leads/${id}/assign`, {
      method: "POST",
      body: JSON.stringify({ assigned_to, reason }),
    });
  }

  static async bulkAssignLeads(
    lead_ids: number[],
    assigned_to: number,
    reason?: string
  ): Promise<{ assigned_count: number }> {
    return this.request("/leads/bulk-assign", {
      method: "POST",
      body: JSON.stringify({ lead_ids, assigned_to, reason }),
    });
  }

  static async transferLead(id: number, assigned_to: number, reason: string): Promise<Lead> {
    return this.request(`/leads/${id}/transfer`, {
      method: "POST",
      body: JSON.stringify({ assigned_to, reason }),
    });
  }

  static async addLeadActivity(
    id: number,
    payload: { activity_type?: string; description: string; next_follow_up_at?: string }
  ): Promise<LeadActivity> {
    return this.request(`/leads/${id}/activities`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  // Cloud Telephony & Call Management (Part 4)
  static async getTelephonySettings(): Promise<TelephonySettings> {
    return this.request("/telephony/settings");
  }

  static async updateTelephonySettings(payload: {
    provider: "exotel" | "plivo";
    incoming_virtual_number?: string;
    outgoing_virtual_number?: string;
    is_active?: boolean;
  }): Promise<TelephonySettings> {
    return this.request("/telephony/settings", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  }

  static async getCalls(params: {
    search?: string;
    direction?: string;
    status?: string;
    lead_id?: number | string;
    page?: number;
    per_page?: number;
  } = {}): Promise<PaginatedResponse<CallRecord>> {
    return this.request(`/calls${buildQuery(params)}`);
  }

  static async initiateOutboundCall(payload: {
    lead_id: number;
    agent_phone?: string;
  }): Promise<CallRecord> {
    return this.request("/calls/outbound", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  static async updateCallNotes(
    id: number,
    payload: { disposition?: string; notes?: string; next_follow_up_at?: string }
  ): Promise<CallRecord> {
    return this.request(`/calls/${id}/notes`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  static async syncCallRecording(id: number): Promise<CallRecord> {
    return this.request(`/calls/${id}/recording/sync`, { method: "POST" });
  }

  static async fetchRecordingBlobUrl(id: number): Promise<string> {
    const token = this.getToken();
    const response = await fetch(`${API_BASE_URL}/calls/${id}/recording/stream`, {
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (!response.ok) {
      throw new Error(`Unable to stream recording (${response.status}).`);
    }
    const blob = await response.blob();
    return URL.createObjectURL(blob);
  }

  static async hangupCall(id: number): Promise<CallRecord> {
    return this.request(`/calls/${id}/hangup`, { method: "POST" });
  }

  // Follow-ups, Tasks & Notifications (Part 6)
  static async getTasks(params: {
    search?: string;
    status?: string;
    type?: string;
    priority?: string;
    due_filter?: string;
    page?: number;
    per_page?: number;
  } = {}): Promise<PaginatedResponse<TaskRecord>> {
    return this.request(`/tasks${buildQuery(params)}`);
  }

  static async createTask(payload: Record<string, any>): Promise<TaskRecord> {
    return this.request("/tasks", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  static async updateTaskStatus(
    id: number,
    status: "pending" | "in_progress" | "completed" | "overdue" | "cancelled"
  ): Promise<TaskRecord> {
    return this.request(`/tasks/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
  }

  static async processTaskReminders(): Promise<{ reminders_dispatched: number }> {
    return this.request("/tasks/process-reminders", { method: "POST" });
  }

  static async getNotifications(page = 1): Promise<{
    notifications: PaginatedResponse<NotificationRecord>;
    unread_count: number;
  }> {
    return this.request(`/notifications?page=${page}`);
  }

  static async markNotificationRead(id: number): Promise<NotificationRecord> {
    return this.request(`/notifications/${id}/read`, { method: "PATCH" });
  }

  static async markAllNotificationsRead(): Promise<void> {
    await this.request<null>("/notifications/read-all", { method: "POST" });
  }

  // Reports, Analytics & Performance Management (Part 7)
  static async getAnalyticsOverview(params: Record<string, any> = {}): Promise<any> {
    return this.request(`/analytics/overview${buildQuery(params)}`);
  }

  static async getEmployeeAnalytics(params: Record<string, any> = {}): Promise<any> {
    return this.request(`/analytics/employees${buildQuery(params)}`);
  }

  static async getTeamAnalytics(params: Record<string, any> = {}): Promise<any> {
    return this.request(`/analytics/teams${buildQuery(params)}`);
  }

  static async getBranchAnalytics(params: Record<string, any> = {}): Promise<any> {
    return this.request(`/analytics/branches${buildQuery(params)}`);
  }

  static async getLeadAnalytics(params: Record<string, any> = {}): Promise<any> {
    return this.request(`/analytics/leads${buildQuery(params)}`);
  }

  static async getCallAnalytics(params: Record<string, any> = {}): Promise<any> {
    return this.request(`/analytics/calls${buildQuery(params)}`);
  }

  static async getFollowUpAnalytics(params: Record<string, any> = {}): Promise<any> {
    return this.request(`/analytics/follow-ups${buildQuery(params)}`);
  }

  static async createEmployeeTarget(payload: {
    employee_id: number;
    period_start: string;
    period_end: string;
    target_calls: number;
    target_conversions: number;
  }): Promise<any> {
    return this.request("/analytics/targets", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  static async downloadReportExport(
    reportType: string,
    format: "pdf" | "xlsx",
    params: Record<string, any> = {}
  ): Promise<{ blob: Blob; filename: string }> {
    const token = this.getToken();
    const qs = buildQuery({ ...params, format });
    const response = await fetch(`${API_BASE_URL}/analytics/exports/${reportType}${qs}`, {
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (!response.ok) {
      const errData = await response.json().catch(() => null);
      throw new Error(errData?.message || `Export failed (${response.status}).`);
    }
    const blob = await response.blob();
    return {
      blob,
      filename: `myconnect-${reportType}.${format}`,
    };
  }

  // Call Quality Assurance & Agent Coaching (Part 8)
  static async getQualityOverview(params: Record<string, any> = {}): Promise<any> {
    return this.request(`/quality/overview${buildQuery(params)}`);
  }

  static async getQualityReviews(params: Record<string, any> = {}): Promise<any> {
    return this.request(`/quality/reviews${buildQuery(params)}`);
  }

  static async getQualityEvaluations(params: Record<string, any> = {}): Promise<any> {
    return this.request(`/quality/evaluations${buildQuery(params)}`);
  }

  static async getMyEvaluations(page = 1): Promise<any> {
    return this.request(`/quality/my-evaluations?page=${page}`);
  }

  static async createEvaluation(payload: Record<string, any>): Promise<any> {
    return this.request("/quality/evaluations", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  static async getScorecards(activeOnly = false): Promise<any[]> {
    return this.request(`/quality/scorecards${activeOnly ? "?active_only=1" : ""}`);
  }

  static async createScorecard(payload: Record<string, any>): Promise<any> {
    return this.request("/quality/scorecards", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  static async updateScorecard(id: number, payload: Record<string, any>): Promise<any> {
    return this.request(`/quality/scorecards/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  static async submitDispute(evaluationId: number, reason: string): Promise<any> {
    return this.request(`/quality/evaluations/${evaluationId}/disputes`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    });
  }

  static async getDisputes(params: Record<string, any> = {}): Promise<any> {
    return this.request(`/quality/disputes${buildQuery(params)}`);
  }

  static async resolveDispute(
    id: number,
    payload: { status: string; resolution_comments: string }
  ): Promise<any> {
    return this.request(`/quality/disputes/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  static async getCoachingSessions(params: Record<string, any> = {}): Promise<any> {
    return this.request(`/coaching${buildQuery(params)}`);
  }

  static async createCoachingSession(payload: Record<string, any>): Promise<any> {
    return this.request("/coaching", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  static async updateCoachingSession(id: number, payload: Record<string, any>): Promise<any> {
    return this.request(`/coaching/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }
}
