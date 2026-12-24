import { adminSizes, type AdminSize } from "../billing/store";
import s from "./admin.module.css";

export function AdminPager({
  page,
  pages,
  size,
  count,
  unit = "条",
  filters = {},
  pageKey = "page",
}: {
  page: number;
  pages: number;
  size: AdminSize;
  count: number;
  unit?: "人" | "条";
  filters?: Record<string, string>;
  pageKey?: "page" | "p";
}) {
  function href(n: number, limit = size) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters))
      if (value) params.set(key, value);
    params.set("size", String(limit));
    params.set(pageKey, String(n));
    return "?" + params.toString();
  }
  const first = Math.max(1, Math.min(page - 1, pages - 2));
  const numbers = Array.from(
    { length: Math.min(3, pages) },
    (_, i) => first + i,
  );
  const step = (n: number, label: string) =>
    n < 1 || n > pages || n === page ? (
      <span aria-disabled="true">{label}</span>
    ) : (
      <a href={href(n)}>{label}</a>
    );
  return (
    <nav className={s.pager} aria-label="列表分页">
      <span>
        {count
          ? (page - 1) * size + 1 + "–" + Math.min(page * size, count) + " / "
          : ""}
        共 {count} {unit}
      </span>
      <div className={s.steps}>
        {step(1, "首页")}
        {step(page - 1, "上一页")}
        {numbers.map((n) =>
          n === page ? (
            <span key={n} aria-current="page">
              {n}
            </span>
          ) : (
            <a key={n} href={href(n)} aria-label={"第 " + n + " 页"}>
              {n}
            </a>
          ),
        )}
        {step(page + 1, "下一页")}
        {step(pages, "末页")}
      </div>
      <span>
        第 {page} / {pages} 页
      </span>
      <div className={s.sizes}>
        每页
        {adminSizes.map((n) =>
          n === size ? (
            <span key={n} aria-current="true">
              {n}
            </span>
          ) : (
            <a key={n} href={href(1, n)} aria-label={"每页 " + n + " " + unit}>
              {n}
            </a>
          ),
        )}
      </div>
    </nav>
  );
}
