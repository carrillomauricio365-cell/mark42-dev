'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Bell, AlertCircle, X, ArrowRight, Volume2, VolumeX, CheckCircle2, Trash2 } from 'lucide-react'

interface TareaPendiente {
  id: string; titulo: string; tipo: string; prioridad: string; estado: string; fecha_limite: string | null
}

function reproducirTimbre() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(880, ctx.currentTime)
    osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.15)
    gain.gain.setValueAtTime(0.25, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.45)
  } catch {}
}
export default function NotificacionesTareas() {
  const supabase = createClient()
  const pathname = usePathname()
  const [miId, setMiId] = useState('')
  const [miRol, setMiRol] = useState('')
  const [sonidoGlobal, setSonidoGlobal] = useState(true)
  const [tareas, setTareas] = useState<TareaPendiente[]>([])
  const [confirmadasIds, setConfirmadasIds] = useState<string[]>([])
  const [abierto, setAbierto] = useState(false)
  const audioListo = useRef(false)

  const cargarTodo = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    setMiId(user.id)
    const [{ data: me }, { data: cfg }, { data: t }, { data: leidas }] = await Promise.all([
      supabase.from('usuarios').select('rol').eq('id', user.id).single(),
      supabase.from('configuracion_sistema').select('activo').eq('clave', 'sonido_tareas').maybeSingle(),
      supabase.from('tareas').select('id, titulo, tipo, prioridad, estado, fecha_limite').neq('estado', 'completada').or(`responsable_id.eq.${user.id},tipo.eq.general`).order('created_at', { ascending: false }),
      supabase.from('tareas_leidas').select('tarea_id').eq('usuario_id', user.id),
    ])
    if (me) setMiRol(me.rol)
    if (cfg !== null) setSonidoGlobal(cfg.activo)
    if (t) setTareas(t)
    if (leidas) setConfirmadasIds(leidas.map((l) => l.tarea_id))
  }

  useEffect(() => {
    const desbloquear = () => { audioListo.current = true }
    window.addEventListener('click', desbloquear, { once: true })
    return () => window.removeEventListener('click', desbloquear)
  }, [])

  useEffect(() => {
    cargarTodo()
    const intervalo = setInterval(cargarTodo, 15000)
    return () => clearInterval(intervalo)
  }, [pathname])

  const sinConfirmar = tareas.filter((t) => !confirmadasIds.includes(t.id))

  useEffect(() => {
    if (!sonidoGlobal || sinConfirmar.length === 0) return
    if (audioListo.current) reproducirTimbre()
    const alarma = setInterval(() => {
      if (audioListo.current) reproducirTimbre()
    }, 5000)
    return () => clearInterval(alarma)
  }, [sonidoGlobal, sinConfirmar.length])

  const confirmarYLimpiar = async (ids: string[]) => {
    if (!miId || ids.length === 0) return
    const filas = ids.map((tarea_id) => ({ tarea_id, usuario_id: miId }))
    await supabase.from('tareas_leidas').upsert(filas, { onConflict: 'tarea_id,usuario_id' })
    setConfirmadasIds((prev) => Array.from(new Set([...prev, ...ids])))
  }

  const alternarSonidoGlobal = async () => {
    const nuevoEstado = !sonidoGlobal
    setSonidoGlobal(nuevoEstado)
    await supabase.from('configuracion_sistema').upsert({ clave: 'sonido_tareas', activo: nuevoEstado, actualizado_por: miId })
  }
  const totalNuevas = sinConfirmar.length

  return (
    <div className="mb-6 space-y-3">
      <div className="flex flex-wrap justify-end items-center gap-2 relative">
        {miRol === 'admin' && (
          <button
            type="button"
            onClick={alternarSonidoGlobal}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
              sonidoGlobal
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500 hover:bg-emerald-500/20'
                : 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-500'
            }`}
          >
            {sonidoGlobal ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span>Timbre global: {sonidoGlobal ? 'Activado' : 'Apagado'}</span>
          </button>
        )}

        <button type="button" onClick={() => setAbierto(!abierto)} className="relative flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500 text-sm font-medium shadow-xs transition cursor-pointer">
          <Bell className={`w-4 h-4 ${totalNuevas > 0 ? 'text-amber-500 animate-bounce' : 'text-slate-400'}`} />
          <span className="text-xs">Notificaciones</span>
          {totalNuevas > 0 && <span className="px-1.5 py-0.5 text-[11px] font-bold rounded-full bg-red-600 text-white leading-none">{totalNuevas}</span>}
        </button>

        {abierto && (
          <div className="absolute right-0 top-12 z-40 w-80 sm:w-96 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
              <span className="font-semibold text-sm">Nuevas Notificaciones ({totalNuevas})</span>
              <div className="flex items-center gap-2">
                {totalNuevas > 0 && (
                  <button type="button" onClick={() => confirmarYLimpiar(sinConfirmar.map((t) => t.id))} className="inline-flex items-center gap-1 text-[11px] text-red-400 hover:text-red-500 font-medium cursor-pointer" title="Confirmar lectura y limpiar todas">
                    <Trash2 className="w-3.5 h-3.5" /> Limpiar todo
                  </button>
                )}
                <button onClick={() => setAbierto(false)} className="text-slate-400 hover:text-slate-200 cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
            </div>
            {totalNuevas === 0 ? <p className="text-xs text-slate-400 py-4 text-center">No tienes notificaciones sin leer.</p> : (
              <div className="max-h-64 overflow-y-auto space-y-2">
                {sinConfirmar.map((t) => (
                  <div key={t.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 text-xs space-y-1.5">
                    <div className="flex justify-between items-start gap-2">
                      <span className="font-semibold">{t.titulo}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] uppercase bg-purple-500/15 text-purple-400 font-bold">{t.prioridad}</span>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-slate-400">{t.tipo === 'general' ? 'General' : 'Individual'}</span>
                      <button type="button" onClick={() => confirmarYLimpiar([t.id])} className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-medium cursor-pointer">
                        Confirmar y limpiar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <Link href="/dashboard/tareas" onClick={() => setAbierto(false)} className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition">
              <span>Ir al módulo de Tareas</span><ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}
      </div>

      {totalNuevas > 0 && (
        <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex flex-wrap items-center justify-between gap-3 text-sm">
          <div className="flex items-center gap-2.5 text-amber-600 dark:text-amber-300">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>
              <strong>¡Nueva tarea asignada!</strong> Tienes <strong>{totalNuevas}</strong> tarea{totalNuevas === 1 ? '' : 's'} sin confirmar lectura.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => confirmarYLimpiar(sinConfirmar.map((t) => t.id))}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs transition cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Confirmar que leí la tarea</span>
            </button>
            <Link href="/dashboard/tareas" className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-medium text-xs transition">
              Ver detalle
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}
