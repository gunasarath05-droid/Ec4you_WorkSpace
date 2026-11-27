import { initials } from "@/lib/data";

export function Avatar({ name, color, size = 36, square = false }: { name: string; color: string; size?: number; square?: boolean }) {
  return (
    <span
      className="avatar"
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: square ? Math.round(size / 3.2) : "50%",
        color,
        background: `${color}1F`,
        fontSize: size > 40 ? 15 : 12,
      }}
    >
      {initials(name)}
    </span>
  );
}

export function TeamBadge({ code, color, size = 44 }: { code: string; color: string; size?: number }) {
  return (
    <span className="avatar" aria-hidden="true" style={{ width: size, height: size, borderRadius: Math.round(size / 3.2), color, background: `${color}1F`, fontSize: size > 40 ? 15 : 12 }}>
      {code}
    </span>
  );
}
