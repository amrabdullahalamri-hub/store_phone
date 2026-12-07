export type UserRole = 'OWNER' | 'MANAGER' | 'EMPLOYEE' | 'CUSTOMER';

export type Permission =
  | 'manage_catalog'
  | 'manage_imei'
  | 'manage_orders'
  | 'manage_sales'
  | 'manage_debts'
  | 'manage_repairs'
  | 'view_reports'
  | 'manage_settings'
  | 'view_audit'
  | 'manage_users';

export interface AuthUser {
  id: number;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
  permissions: Permission[];
}

export interface Category {
  id: number;
  name_ar: string;
  slug: string;
  description: string;
}

export interface Brand {
  id: number;
  name: string;
  country: string;
}

export interface Product {
  id: number;
  category_id: number;
  brand_id: number;
  name: string;
  sku: string;
  product_type: 'PHONE' | 'ACCESSORY';
  price: number;
  cost_price?: number;
  stock_qty: number;
  warranty_months: number;
  specs_json: string;
  description: string;
  image_url: string;
  is_active?: number;
  category_name: string;
  brand_name: string;
  available_imeis?: number;
}

export interface ImeiRecord {
  id: number;
  product_id: number;
  product_name: string;
  sku: string;
  imei_1: string;
  imei_2: string | null;
  color: string;
  storage: string;
  status: 'IN_STOCK' | 'RESERVED' | 'SOLD' | 'RETURNED';
  sale_id: number | null;
  order_id: number | null;
  warranty_months: number;
  created_at: string;
}

export interface OrderItem {
  id: number;
  product_id: number;
  product_name: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
}

export interface OrderRecord {
  id: number;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  customer_address: string;
  payment_method: 'CASH' | 'BANK_TRANSFER';
  transfer_receipt_path: string;
  transfer_status: 'NONE' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED';
  status: 'NEW' | 'CONFIRMED' | 'PREPARING' | 'SHIPPED' | 'COMPLETED' | 'CANCELLED';
  total_amount: number;
  notes: string;
  created_at: string;
  items?: OrderItem[];
}

export interface DebtPayment {
  id: number;
  sale_id: number;
  amount: number;
  payment_method: 'CASH' | 'TRANSFER';
  receipt_path: string;
  note: string;
  recorder_name: string;
  paid_at: string;
}

export interface SaleRecord {
  id: number;
  invoice_number: string;
  customer_name: string;
  customer_phone: string;
  payment_type: 'CASH' | 'TRANSFER' | 'INSTALLMENT_DEBT';
  total_amount: number;
  discount_amount: number;
  paid_amount: number;
  remaining_amount: number;
  profit_amount: number;
  status: 'PAID' | 'PARTIAL' | 'UNPAID';
  cashier_name: string;
  created_at: string;
  items: Array<{
    id: number;
    product_name: string;
    quantity: number;
    unit_price: number;
    subtotal: number;
    warranty_months: number;
    imei_1?: string | null;
  }>;
  payments: DebtPayment[];
}

export interface RepairTicket {
  id: number;
  ticket_number: string;
  customer_name: string;
  customer_phone: string;
  device_brand: string;
  device_model: string;
  device_imei: string;
  problem_description: string;
  intake_condition: string;
  technician_id: number | null;
  technician_name?: string | null;
  status: 'RECEIVED' | 'DIAGNOSING' | 'WAITING_PARTS' | 'IN_REPAIR' | 'READY' | 'DELIVERED' | 'CANCELLED';
  parts_cost: number;
  labor_cost: number;
  total_cost: number;
  paid_amount: number;
  notes: string;
  received_at: string;
  delivered_at: string | null;
  parts?: Array<{
    id?: number;
    part_name: string;
    quantity: number;
    unit_cost: number;
    subtotal: number;
  }>;
}

export interface StoreSettings {
  store_name: string;
  phone: string;
  whatsapp: string;
  address: string;
  instagram_url: string;
  facebook_url: string;
  tiktok_url: string;
  x_url: string;
  bank_account_info: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  OWNER: 'المالك',
  MANAGER: 'مدير',
  EMPLOYEE: 'موظف',
  CUSTOMER: 'عميل',
};

export const PERMISSION_LABELS: Record<Permission, string> = {
  manage_catalog: 'إدارة المنتجات والمخزون',
  manage_imei: 'إدارة أرقام IMEI',
  manage_orders: 'إدارة الطلبات وإيصالات التحويل',
  manage_sales: 'تسجيل المبيعات والفواتير',
  manage_debts: 'إدارة الديون والأقساط',
  manage_repairs: 'إدارة نظام الصيانة',
  view_reports: 'عرض التقارير والأرباح',
  manage_settings: 'إعدادات المتجر والتواصل',
  view_audit: 'سجلات التدقيق الأمني',
  manage_users: 'إدارة المستخدمين والصلاحيات',
};

export const ORDER_STATUS_LABELS: Record<OrderRecord['status'], string> = {
  NEW: 'طلب جديد',
  CONFIRMED: 'تم التأكيد',
  PREPARING: 'قيد التجهيز',
  SHIPPED: 'تم الشحن',
  COMPLETED: 'مكتمل',
  CANCELLED: 'ملغى',
};

export const TRANSFER_STATUS_LABELS: Record<OrderRecord['transfer_status'], string> = {
  NONE: 'دفع عند الاستلام',
  PENDING_REVIEW: 'إيصال قيد المراجعة',
  APPROVED: 'تم اعتماد التحويل',
  REJECTED: 'إيصال مرفوض',
};

export const REPAIR_STATUS_LABELS: Record<RepairTicket['status'], string> = {
  RECEIVED: 'تم الاستلام',
  DIAGNOSING: 'قيد الفحص',
  WAITING_PARTS: 'بانتظار قطع غيار',
  IN_REPAIR: 'قيد الصيانة',
  READY: 'جاهز للتسليم',
  DELIVERED: 'تم التسليم',
  CANCELLED: 'ملغى',
};
