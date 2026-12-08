import {
  addDays, calculateShelfLife, daysBetween, formatDisplayDate, KPH_OPTIONS,
  type ConditionCode, type KphKind, type LocalDate, type ResolutionCode,
} from "@coopfood-kph/kph-rules";

export const store = { storeName: "Co.op Food Nguyễn Kiệm", storeCode: "CF-DEMO" };
export const roles = {
  employee: "Nhân viên",
  manager: "Cửa hàng trưởng",
  region: "Quản lý vùng",
  chain: "Quản lý chuỗi",
} as const;
export type Role = keyof typeof roles;
export const mayReview = (role: Role) => role === "manager";
export const mayExport = (role: Role) => role !== "employee";

export function businessDay(): LocalDate {
  const parts = new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts();
  const read = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value;
  return [read("year"), read("month"), read("day")].join("-") as LocalDate;
}

export const kindNames = { TPCN: "Thực phẩm khô & khác", TPTS: "Thực phẩm tươi sống" };
export const statusNames = { PENDING: "Chờ duyệt", APPROVED: "Đã duyệt", REJECTED: "Không duyệt" };
export type Status = keyof typeof statusNames;
export type Unit = "EA" | "kg";
export type Photo = { id: string; src: string; name: string; blob?: Blob };

export const sampleBarcode = "000042000007";
const catalog = [
  { barcode: sampleBarcode, sku: "000042", productName: "Bột ngũ cốc", supplier: "NCC-0007" },
  { barcode: "000123450008", sku: "000123", productName: "Gạo lứt đóng gói", supplier: "NCC-0008" },
] as const;
export type Product = typeof catalog[number];
export function lookup(barcode: string): Product | undefined {
  return catalog.find(item => item.barcode === barcode);
}
export const samplePhoto = import.meta.env.BASE_URL + "minh-chung.png";

export type Draft = {
  kind: KphKind;
  barcode: string;
  lookupState: "idle" | "found" | "miss" | "manual";
  product?: Product;
  manualName: string;
  condition: ConditionCode;
  conditionDetail: string;
  resolution: ResolutionCode;
  resolutionDetail: string;
  quantity: string;
  unit: Unit;
  note: string;
  photos: Photo[];
};

export function newDraft(kind: KphKind = "TPCN"): Draft {
  const options = KPH_OPTIONS[kind];
  return {
    kind, barcode: "", lookupState: "idle", manualName: "",
    condition: options.defaultCondition, conditionDetail: "",
    resolution: options.defaultResolution, resolutionDetail: "",
    quantity: "", unit: "EA", note: "", photos: [],
  };
}

export function describeDraft(draft: Draft) {
  const options = KPH_OPTIONS[draft.kind];
  const condition = options.conditions.find(item => item.value === draft.condition)?.label ?? "";
  const resolution = options.resolutions.find(item => item.value === draft.resolution)?.label ?? "";
  return {
    productName: draft.product?.productName || draft.manualName.trim(),
    sku: draft.product?.sku || "",
    supplier: draft.product?.supplier || "",
    condition: draft.condition === "OTHER" ? draft.conditionDetail.trim() || condition : condition,
    resolution: draft.resolution === "OTHER" ? draft.resolutionDetail.trim() || resolution : resolution,
  };
}

export type DraftField = "barcode" | "manual-name" | "quantity" | "evidence-add";
export type DraftErrors = Partial<Record<DraftField, string>>;

export function checkDraft(draft: Draft): DraftErrors {
  const errors: DraftErrors = {};
  if (!draft.barcode.trim()) errors.barcode = "Nhập mã vạch hoặc mở máy quét.";
  else if (draft.lookupState === "idle") errors.barcode = "Tra mã vạch trước khi xem lại.";
  else if (draft.lookupState === "miss") errors.barcode = "Quét lại hoặc chọn Nhập tay để tiếp tục.";
  if (draft.lookupState === "manual" && !draft.manualName.trim()) errors["manual-name"] = "Nhập tên hàng.";
  const quantity = draft.quantity.trim();
  const format = draft.unit === "EA" ? /^\d+$/ : /^\d+(?:[,.]\d+)?$/;
  const amount = Number(quantity.replace(",", "."));
  if (!format.test(quantity) || !Number.isFinite(amount) || amount <= 0 || (draft.unit === "EA" && !Number.isSafeInteger(amount))) {
    errors.quantity = draft.unit === "EA" ? "Nhập số nguyên lớn hơn 0." : "Nhập khối lượng lớn hơn 0, ví dụ 0,25.";
  }
  if (!draft.photos.length) errors["evidence-add"] = "Thêm ít nhất một ảnh minh chứng.";
  return errors;
}

export type KphRecord = {
  id: string;
  kind: KphKind;
  date: LocalDate;
  createdAt: string;
  actor: string;
  barcode: string;
  lookup: "FOUND" | "NOT_FOUND";
  sku: string;
  productName: string;
  supplier: string;
  quantity: string;
  unit: Unit;
  condition: string;
  resolution: string;
  resolutionCode: ResolutionCode;
  status: Status;
  reviewer?: string;
  note: string;
  photos: Photo[];
};

export function submitDraft(draft: Draft, date: LocalDate, role: Role): KphRecord {
  return {
    ...describeDraft(draft),
    id: crypto.randomUUID(), kind: draft.kind, date, createdAt: new Date().toISOString(),
    actor: roles[role], barcode: draft.barcode.trim(),
    lookup: draft.lookupState === "found" ? "FOUND" : "NOT_FOUND",
    quantity: draft.quantity.trim(), unit: draft.unit, resolutionCode: draft.resolution,
    status: "PENDING", note: draft.note.trim(), photos: draft.photos,
  };
}

export function kphFixture(today: LocalDate): KphRecord[] {
  const make = (index: number, date: LocalDate, kind: KphKind): KphRecord => {
    const product = catalog[index % catalog.length]!;
    const approved = index % 3 === 0;
    return {
      ...product, id: kind + "-" + date + "-" + index, date, kind, lookup: "FOUND",
      createdAt: date + "T00:00:00." + String(999 - index).padStart(3, "0") + "+07:00",
      actor: "Nhân viên mẫu", quantity: index % 2 === 0 ? "0,25" : String(index + 1),
      unit: index % 2 === 0 ? "kg" : "EA",
      condition: index % 2 === 0 ? "Hết HSD" : "Cận date",
      resolution: "HỦY", resolutionCode: "CANCEL",
      status: approved ? "APPROVED" : index % 5 === 0 ? "REJECTED" : "PENDING",
      reviewer: approved ? "Cửa hàng trưởng mẫu" : undefined,
      note: index === 0 ? "Đã tách khỏi khu bán hàng." : "",
      photos: [{ id: "sample-" + index, src: samplePhoto, name: "Ảnh minh chứng mẫu" }],
    };
  };
  return [
    ...Array.from({ length: 27 }, (_, index) => make(index, today, "TPCN")),
    ...Array.from({ length: 6 }, (_, index) => make(index, addDays(today, -1), "TPCN")),
    ...Array.from({ length: 4 }, (_, index) => make(index, today, "TPTS")),
  ];
}

export const dateReference: LocalDate = "2026-12-05";
export type Lot = {
  id: string; name: string; sku: string; code: string; nsx?: LocalDate; hsd: LocalDate;
  tracked: number; processed: number; remaining: number; unit: Unit; remindOn?: LocalDate;
};
export const lots: Lot[] = [
  { id: "ngu-coc", name: "Bột ngũ cốc", sku: "000042", code: "000007", hsd: "2026-12-04", tracked: 1, processed: 0.75, remaining: 0.25, unit: "kg" },
  { id: "sua-hat", name: "Sữa hạt nguyên chất", sku: "000071", code: "000014", nsx: "2026-11-28", hsd: "2026-12-07", tracked: 12, processed: 2, remaining: 10, unit: "EA" },
  { id: "banh-gao", name: "Bánh gạo rong biển", sku: "000085", code: "000022", nsx: "2026-11-28", hsd: "2026-12-09", tracked: 8, processed: 0, remaining: 8, unit: "EA" },
  { id: "gao-lut", name: "Gạo lứt đóng gói", sku: "000123", code: "000035", nsx: "2026-11-30", hsd: "2026-12-30", tracked: 6, processed: 0, remaining: 6, unit: "kg" },
  { id: "dau-xanh", name: "Đậu xanh cà vỏ", sku: "000130", code: "000040", nsx: "2026-11-26", hsd: "2026-12-04", tracked: 4, processed: 1.5, remaining: 2.5, unit: "kg", remindOn: dateReference },
  { id: "bot-mi", name: "Bột mì đa dụng", sku: "000143", code: "000048", nsx: "2026-11-30", hsd: "2026-12-05", tracked: 2, processed: 1, remaining: 1, unit: "kg", remindOn: "2026-12-07" },
  { id: "da-xu-ly", name: "Bánh quy đã xử lý hết", sku: "000169", code: "000053", hsd: "2026-12-03", tracked: 3, processed: 3, remaining: 0, unit: "EA" },
];

export const activeLots = lots.filter(lot => lot.remaining > 0).sort((left, right) => left.hsd.localeCompare(right.hsd));

export const lotLabels = {
  EXPIRED: "Hết HSD", DANGER: "Đến hạn lùi", WARNING: "Cảnh báo",
  REMINDER: "Đến lịch báo lại", SAFE: "Còn hạn", UNKNOWN: "Thiếu NSX",
} as const;
export function lotAssessment(lot: Lot) {
  const timeline = lot.nsx ? calculateShelfLife(lot.nsx, lot.hsd, dateReference) : undefined;
  const status: keyof typeof lotLabels = timeline?.status ?? (lot.hsd < dateReference ? "EXPIRED" : lot.hsd === dateReference ? "DANGER" : "UNKNOWN");
  const elapsed = lot.nsx && timeline
    ? Math.round(Math.max(0, Math.min(1, (daysBetween(lot.nsx, dateReference) + 1) / timeline.shelfLifeDays)) * 100)
    : undefined;
  return { timeline, status, elapsed };
}
export function attentionCategory(lot: Lot) {
  if (!lot.remaining) return null;
  if (lot.remindOn) return lot.remindOn <= dateReference ? "REMINDER" : null;
  const { status } = lotAssessment(lot);
  return status === "SAFE" || status === "UNKNOWN" ? null : status;
}

export const lotsNeedingAttention = activeLots.filter(attentionCategory);

export const reports = [
  {
    id: "thang-11", title: "Tháng 11/2026", from: "01/11/2026", to: "30/11/2026", closed: "17/11/2026",
    totals: "0,37525 kg",
    rows: [{ product: "Bột ngũ cốc", code: "000007", quantity: "0,37525 kg" }],
  },
  {
    id: "tuan-46", title: "Tuần 46/2026", from: "09/11/2026", to: "15/11/2026", closed: "15/11/2026",
    totals: "6 EA · 2,5 kg",
    rows: [{ product: "Sữa hạt nguyên chất", code: "000014", quantity: "6 EA" }, { product: "Đậu xanh cà vỏ", code: "000040", quantity: "2,5 kg" }],
  },
];
export const formatQuantity = (quantity: number, unit: Unit) => new Intl.NumberFormat("vi-VN", {
  maximumFractionDigits: 20,
}).format(quantity) + " " + unit;

export async function downloadApproved(kind: KphKind, selected: readonly KphRecord[]) {
  const approved = selected.filter(record => record.kind === kind && record.status === "APPROVED");
  if (approved.length === 0 || approved.length > 500) throw new Error("Số phiếu đủ điều kiện xuất không hợp lệ.");
  const { downloadKphWorkbook } = await import("../../../apps/store-pwa/src/excel-export");
  await downloadKphWorkbook(kind, approved.map(record => ({
    id: record.id, kind, detectedDate: formatDisplayDate(record.date), detectedBy: record.actor,
    sku: record.sku || record.barcode, barcode: record.barcode, productName: record.productName, supplier: record.supplier,
    quantity: record.quantity, quantityValue: Number(record.quantity.replace(",", ".")), unit: record.unit,
    condition: record.note ? record.condition + "\nGhi chú: " + record.note : record.condition,
    resolution: record.resolutionCode === "OTHER" && record.resolution !== "KHÁC" ? "KHÁC · " + record.resolution : record.resolution,
    treatmentDate: "", approvalStatus: record.status, reviewedBy: record.reviewer,
    note: record.note, createdAt: record.createdAt,
    photos: record.photos.map(photo => ({ id: photo.id, src: photo.src, blob: photo.blob, alt: photo.name })),
  })), store);
}
