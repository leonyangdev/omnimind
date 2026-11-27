"use client";

import { BookOpen, FlaskConical, LayoutGrid } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const groups = [
  {
    label: "工作台",
    links: [
      { href: "/", label: "总览", icon: LayoutGrid },
      { href: "/demo", label: "技术演示", icon: FlaskConical },
    ],
  },
  {
    label: "AI 项目",
    links: [{ href: "/shopkeeper", label: "掌柜智库", icon: BookOpen }],
  },
] as const;

export function WorkspaceNav() {
  const pathname = usePathname();
  return (
    <nav className="workspace-nav" aria-label="主导航">
      {groups.map(({ label, links }) => (
        <div className="nav-group" key={label}>
          <p>{label}</p>
          <ul>
            {links.map(({ href, label, icon: Icon }) => (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={pathname === href ? "page" : undefined}
                >
                  <Icon size={17} aria-hidden="true" />
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
