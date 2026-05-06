"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Brain, LayoutDashboard, Shield, Activity } from "lucide-react";

export default function Navbar() {
  const path = usePathname();

  const links = [
    { href: "/", label: "Dashboard", icon: LayoutDashboard },
    { href: "/admin", label: "Admin", icon: Shield },
  ];

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 glass-card rounded-none border-0 border-b border-[rgba(0,212,255,0.12)] backdrop-blur-2xl">
      <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between">
        {/* Logo */}
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500 to-blue-700 flex items-center justify-center">
            <Brain size={16} className="text-white" />
          </div>
          <div>
            <span className="font-bold text-white text-sm">QuantAI</span>
            <span className="text-[10px] text-slate-500 block leading-none -mt-0.5">
              Binary Intelligence
            </span>
          </div>
        </div>

        {/* Live indicator */}
        <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-400">
          <div
            className="w-1.5 h-1.5 rounded-full bg-emerald-400 pulse"
            style={{ boxShadow: "0 0 8px #34d399" }}
          />
          LIVE
        </div>

        {/* Nav links */}
        <div className="flex items-center gap-1">
          {links.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                path === href
                  ? "bg-cyan-500/15 text-cyan-400 border border-cyan-500/25"
                  : "text-slate-400 hover:text-white hover:bg-white/5"
              }`}
            >
              <Icon size={13} />
              {label}
            </Link>
          ))}
        </div>
      </div>
    </nav>
  );
}
