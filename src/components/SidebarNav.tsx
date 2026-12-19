'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import ThemeToggle from './ThemeToggle'
import {
  LayoutDashboard, Users, Briefcase, CheckSquare, DollarSign, TableProperties,
  AlertTriangle, ClipboardList, Calendar, ShieldAlert, Menu, X, LogOut, ShieldCheck,
} from 'lucide-react'

interface Props {
  usuario: { nombre_completo: string; codigo_interno: string; rol: string }
}

const ETIQUETAS_ROL: Record<string, string> = {
  admin: 'Administrador Principal',
  jefe: 'Jefe de Operación',
  supervisor: 'Supervisor',
  empleado: 'Empleado',
}

export default function SidebarNav({ usuario }: Props) {
  const [abiertoMovil, setAbiertoMovil] = useState(false)
  const pathname = usePathname()
  const rol = usuario.rol

  const enlaces = [
    { href: '/dashboard', label: 'Panel Principal', icono: LayoutDashboard, roles: ['admin', 'jefe', 'supervisor', 'empleado'] },
    { href: '/dashboard/puntos', label: 'Registrar Puntos', icono: CheckSquare, roles: ['admin', 'jefe', 'supervisor', 'empleado'] },
    { href: '/dashboard/ganancias', label: 'Ganancias', icono: DollarSign, roles: ['admin', 'jefe', 'supervisor', 'empleado'] },
    { href: '/dashboard/planilla', label: 'Planilla Mensual', icono: TableProperties, roles: ['admin', 'jefe', 'supervisor', 'empleado'] },
    { href: '/dashboard/multas', label: 'Multas', icono: AlertTriangle, roles: ['admin', 'jefe', 'supervisor', 'empleado'] },
    { href: '/dashboard/tareas', label: 'Tareas', icono: ClipboardList, roles: ['admin', 'jefe', 'supervisor', 'empleado'] },
    { href: '/dashboard/calendario', label: 'Calendario y Turnos', icono: Calendar, roles: ['admin', 'jefe', 'supervisor', 'empleado'] },
    { href: '/dashboard/perfiles', label: 'Perfiles de Trabajo', icono: Briefcase, roles: ['admin', 'jefe', 'supervisor'] },
    { href: '/dashboard/trabajadores', label: 'Trabajadores', icono: Users, roles: ['admin', 'jefe', 'supervisor'] },
    { href: '/dashboard/auditoria', label: 'Auditoría y Cierres', icono: ShieldAlert, roles: ['admin', 'jefe'] },
  ].filter((item) => item.roles.includes(rol))

  const ContenidoMenu = () => (
    <div className="flex flex-col h-full justify-between p-4">
      <div>
        <div className="flex items-center gap-3 px-2 py-3 mb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-md shadow-blue-600/25 shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <span className="font-bold text-lg tracking-tight block leading-none">MARK42</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">Gestión Operativa</span>
          </div>
        </div>
        <div className="mb-5 px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-800">
          <p className="text-sm font-semibold truncate">{usuario.nombre_completo}</p>
          <p className="text-xs text-blue-600 dark:text-blue-400 font-medium mt-0.5">
            {ETIQUETAS_ROL[rol] || rol} • {usuario.codigo_interno}
          </p>
        </div>
        <nav className="space-y-1">
          {enlaces.map((item) => {
            const Icono = item.icono
            const activo = pathname === item.href
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setAbiertoMovil(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                  activo
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icono className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            )
          })}
        </nav>
      </div>
      <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
        <div className="w-full flex justify-center"><ThemeToggle /></div>
        <form action="/auth/signout" method="post">
          <button type="submit" className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 transition cursor-pointer">
            <LogOut className="w-4 h-4" />
            <span>Cerrar sesión</span>
          </button>
        </form>
      </div>
    </div>
  )

  return (
    <>
      <div className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <span className="font-bold tracking-tight">MARK42</span>
        </div>
        <button type="button" onClick={() => setAbiertoMovil(!abiertoMovil)} className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800">
          {abiertoMovil ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>
      {abiertoMovil && (
        <div className="lg:hidden fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs" onClick={() => setAbiertoMovil(false)}>
          <div className="w-72 h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <ContenidoMenu />
          </div>
        </div>
      )}
      <aside className="hidden lg:block w-68 shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 min-h-screen sticky top-0">
        <ContenidoMenu />
      </aside>
    </>
  )
}
