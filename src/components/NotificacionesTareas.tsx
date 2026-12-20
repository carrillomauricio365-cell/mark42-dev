'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Bell, AlertCircle, X, ArrowRight } from 'lucide-react'

interface TareaPendiente {
  id: string; titulo: string; tipo: string; prioridad: string; estado: string; fecha_limite: string | null
}

export default function NotificacionesTareas() {
  const supabase = createClient()
  const pathname = usePathname()
  const [tareas, setTareas] = useState<TareaPendiente[]>([])
  const [abierto, setAbierto] = useState(false)
  const [ocultarBanner, setOcultarBanner] = useState(false)

  const cargarTareas = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { data } = await supabase
      .from('tareas')
      .select('id, titulo, tipo, prioridad, estado, fecha_limite')
      .neq('estado', 'completada')
      .or(`responsable_id.eq.${user.id},tipo.eq.general`)
      .order('created_at', { ascending: false })
    if (data) setTareas(data)
  }

  useEffect(() => {
    cargarTareas()
    const intervalo = setInterval(cargarTareas, 30000)
    return () => clearInterval(intervalo)
  }, [pathname])
  const total = tareas.length

  return (
    <div className="mb-6 space-y-3">
      <div className="flex justify-end relative">
        <button
          type="button"
          onClick={() => setAbierto(!abierto)}
          className="relative flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500 text-sm font-medium shadow-xs transition cursor-pointer"
          title="Notificaciones de tareas"
        >
          <Bell className={`w-4 h-4 ${total > 0 ? 'text-amber-500' : 'text-slate-400'}`} />
          <span className="text-xs">Notificaciones</span>
          {total > 0 && (
            <span className="px-1.5 py-0.5 text-[11px] font-bold rounded-full bg-red-600 text-white leading-none">
              {total}
            </span>
          )}
        </button>

        {abierto && (
          <div className="absolute right-0 top-12 z-40 w-80 sm:w-96 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
              <span className="font-semibold text-sm">Tareas Asignadas ({total})</span>
              <button onClick={() => setAbierto(false)} className="text-slate-400 hover:text-slate-200 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            {total === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No tienes tareas pendientes por ahora.</p>
            ) : (
              <div className="max-h-64 overflow-y-auto space-y-2">
                {tareas.map((t) => (
                  <div key={t.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 text-xs space-y-1">
                    <div className="flex justify-between items-start gap-2">
                      <span className="font-semibold">{t.titulo}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] uppercase bg-purple-500/15 text-purple-400 font-bold">{t.prioridad}</span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      {t.tipo === 'general' ? 'Tarea general' : 'Asignada a ti'} {t.fecha_limite && `• Límite: ${t.fecha_limite.split('T')[0]}`}
                    </p>
                  </div>
                ))}
              </div>
            )}
            <Link
              href="/dashboard/tareas"
              onClick={() => setAbierto(false)}
              className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition"
            >
              <span>Ir al módulo de Tareas</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}
      </div>

      {total > 0 && !ocultarBanner && pathname !== '/dashboard/tareas' && (
        <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex flex-wrap items-center justify-between gap-3 text-sm">
          <div className="flex items-center gap-2.5 text-amber-600 dark:text-amber-300">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>
              <strong>¡Atención!</strong> Tienes <strong>{total} {total === 1 ? 'tarea pendiente' : 'tareas pendientes'}</strong> asignada{total === 1 ? '' : 's'}.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/dashboard/tareas" className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold text-xs transition">
              Ver tarea{total === 1 ? '' : 's'}
            </Link>
            <button onClick={() => setOcultarBanner(true)} className="p-1 text-amber-500 hover:opacity-75 cursor-pointer" title="Ocultar aviso">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
