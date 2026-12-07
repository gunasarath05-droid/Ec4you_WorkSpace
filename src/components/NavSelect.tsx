"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Select } from "./Select";

export type NavOption = { value: string; label: string; href: string; hint?: string };

/** A filter dropdown that navigates as soon as an option is picked (filters live in the URL). */
export function NavSelect({ label, value, options, searchable }: { label: string; value: string; options: NavOption[]; searchable?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Select
      label={label}
      value={value}
      size="sm"
      busy={pending}
      searchable={searchable}
      options={options}
      onChange={(v) => {
        const href = options.find((o) => o.value === v)?.href;
        if (href) start(() => router.push(href));
      }}
    />
  );
}
