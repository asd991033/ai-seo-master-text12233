"use client";
import { useRef, useState } from "react";

/**
 * 照片欄位：選好的照片先在瀏覽器縮小（長邊 1600 px 的 JPEG），再放回表單上傳，
 * 手機原圖動輒數 MB，直接上傳會超過伺服器的大小上限。
 */
export function PhotoInput({ name, max, label, hint }: { name: string; max: number; label: string; hint?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [previews, setPreviews] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const shrink = async (f: File): Promise<File> => {
    try {
      const bmp = await createImageBitmap(f);
      const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas");
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.86));
      return blob ? new File([blob], f.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : f;
    } catch { return f; }
  };
  const onChange = async () => {
    const input = ref.current;
    if (!input?.files) return;
    setBusy(true);
    const files = await Promise.all([...input.files].filter((f) => f.type.startsWith("image/")).slice(0, max).map(shrink));
    const dt = new DataTransfer();
    files.forEach((f) => dt.items.add(f));
    input.files = dt.files;
    setPreviews((old) => { old.forEach((u) => URL.revokeObjectURL(u)); return files.map((f) => URL.createObjectURL(f)); });
    setBusy(false);
  };
  return (
    <label className="block">
      <span className="label">{label}</span>
      <input ref={ref} type="file" name={name} accept="image/*" multiple={max > 1} onChange={onChange} className="block w-full text-[13px] file:mr-3 file:rounded-full file:border file:border-line file:bg-white file:px-3 file:py-1.5 file:text-[13px]" />
      {hint && <span className="mt-1 block text-[12px] text-mute">{hint}</span>}
      {busy && <span className="mt-1 block text-[12px] text-mute">…</span>}
      {previews.length > 0 && (
        <span className="mt-2 flex gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {previews.map((u) => <img key={u} src={u} alt="" className="h-16 w-16 rounded-lg border border-line object-cover" />)}
        </span>
      )}
    </label>
  );
}
