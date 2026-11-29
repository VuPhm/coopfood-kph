import { Field } from "@coopfood-kph/ui";

export function AdminReasonField({ id, value, disabled, onChange }: {
  id: string;
  value: string;
  disabled: boolean;
  onChange(value: string): void;
}) {
  return <Field htmlFor={id} label="Lý do" hint="Lưu vào lịch sử thao tác. Không nhập mật khẩu hoặc thông tin nhạy cảm." required>
    <textarea id={id} className="min-h-20 w-full resize-y rounded-xl border border-surface-strong px-3 py-2"
      required maxLength={500} disabled={disabled} value={value} onChange={event => onChange(event.target.value)} />
  </Field>;
}
