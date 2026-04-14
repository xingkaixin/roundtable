import { NavLink, Outlet } from "react-router-dom";
import { Home, ListTodo, Settings2 } from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { to: "/", label: "会议", icon: Home },
  { to: "/setup", label: "新建", icon: ListTodo },
  { to: "/settings", label: "设置", icon: Settings2 }
];

export function AppShell() {
  return (
    <div className="grid min-h-screen grid-cols-[260px_1fr] bg-[radial-gradient(circle_at_top_left,_rgba(236,245,240,0.96),_rgba(248,244,236,0.98)_45%,_rgba(242,239,232,0.96))] text-foreground">
      <aside className="border-r border-white/50 bg-[#f5efe6]/80 px-5 py-6 backdrop-blur-xl">
        <div className="flex flex-col gap-2">
          <img src="/logo.svg" alt="Roundtable" className="size-14" />
          <div className="text-xs uppercase tracking-[0.28em] text-muted-foreground">Roundtable</div>
          <div className="font-serif text-2xl tracking-tight">多模型圆桌</div>
          <div className="text-sm text-muted-foreground">桌面闭环版</div>
        </div>
        <nav className="mt-10 flex flex-col gap-2">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-3 rounded-xl px-4 py-3 text-sm transition-colors",
                    isActive ? "bg-[#173b45] text-white shadow-lg" : "text-muted-foreground hover:bg-white/70 hover:text-foreground"
                  )
                }
              >
                <Icon className="size-4" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </aside>
      <main className="min-w-0">
        <Outlet />
      </main>
    </div>
  );
}
