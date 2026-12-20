'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { ClipboardList, Plus, Trash2 } from 'lucide-react'

interface Tarea {
  id: string; titulo: string; descripcion: string | null; tipo: string; responsable_id: string | null
  fecha_limite: string | null; prioridad: string; estado: string; created_at: string
}
interface Usuario { id: string; nombre_completo: string; codigo_interno: string }

export default function TareasPage() {
  const supabase = createClient()
  const [miId, setMiId] = useState('')
  const [miRol, setMiRol] = useState('')
  const [tareas, setTareas] = useState<Tarea[]>([])
  const [usuarios, setUsuarios] = useState<Usuario[]>([])
  const [form, setForm] = useState({ titulo: '', descripcion: '', tipo: 'individual', responsable_id: '', prioridad: 'media', fecha_limite: '' })

  const cargar = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    setMiId(user.id)
    const { data: me } = await supabase.from('usuarios').select('rol').eq('id', user.id).single()
    if (me) setMiRol(me.rol)

    const [{ data: t }, { data: u }] = await Promise.all([
      supabase.from('tareas').select('*').order('created_at', { ascending: false }),
      supabase.from('usuarios').select('id, nombre_completo, codigo_interno').eq('estado', 'activo').order('nombre_completo'),
    ])
    if (t) setTareas(t)
    if (u) setUsuarios(u)
  }

  useEffect(() => { cargar() }, [])

  const crearTarea = async (e: React.FormEvent) => {
    e.preventDefault()
    await supabase.from('tareas').insert({
      titulo: form.titulo.trim(),
      descripcion: form.descripcion.trim() || null,
      tipo: form.tipo,
      responsable_id: form.tipo === 'individual' && form.responsable_id ? form.responsable_id : null,
      asignado_por: miId,
      prioridad: form.prioridad,
      fecha_limite: form.fecha_limite ? new Date(form.fecha_limite).toISOString() : null,
      estado: 'pendiente',
    })
    setForm({ titulo: '', descripcion: '', tipo: 'individual', responsable_id: '', prioridad: 'media', fecha_limite: '' })
    cargar()
  }

  const actualizarEstado = async (id: string, estado: string) => {
    await supabase.from('tareas').update({ estado }).eq('id', id)
    cargar()
  }

  const eliminarTarea = async (id: string, titulo: string) => {
    if (!confirm(`¿Eliminar definitivamente la tarea "${titulo}"?`)) return
    await supabase.from('tareas').delete().eq('id', id)
    await supabase.from('auditoria').insert({ usuario_id: miId, tabla_afectada: 'tareas', registro_id: id, accion: 'ELIMINAR_TAREA', datos_anteriores: { titulo } })
    cargar()
  }
  const puedeAsignar = ['admin', 'jefe', 'supervisor'].includes(miRol)
  const nombreUsr = (id: string | null) => {
    if (!id) return 'Todo el equipo (General)'
    const u = usuarios.find((x) => x.id === id)
    return u ? `${u.nombre_completo} (${u.codigo_interno})` : 'Asignado'
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2.5"><ClipboardList className="w-6 h-6 text-purple-500" /> Tareas y Actividades</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Organiza actividades generales de operación y tareas individuales por trabajador.</p>
      </div>

      {puedeAsignar && (
        <form onSubmit={crearTarea} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <h2 className="font-semibold text-sm flex items-center gap-2"><Plus className="w-4 h-4 text-purple-500" /> Nueva Tarea</h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input required value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} placeholder="Título de la tarea *" className="md:col-span-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm" />
            <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm">
              <option value="individual">Tipo: Individual</option>
              <option value="general">Tipo: General</option>
            </select>
            <select value={form.prioridad} onChange={(e) => setForm({ ...form, prioridad: e.target.value })} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm">
              <option value="baja">Prioridad: Baja</option>
              <option value="media">Prioridad: Media</option>
              <option value="alta">Prioridad: Alta</option>
              <option value="urgente">Prioridad: Urgente</option>
            </select>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {form.tipo === 'individual' && (
              <select required value={form.responsable_id} onChange={(e) => setForm({ ...form, responsable_id: e.target.value })} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm">
                <option value="">Selecciona responsable *</option>
                {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nombre_completo} ({u.codigo_interno})</option>)}
              </select>
            )}
            <input type="date" value={form.fecha_limite} onChange={(e) => setForm({ ...form, fecha_limite: e.target.value })} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm" />
            <input value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} placeholder="Instrucciones o detalle (opcional)..." className="md:col-span-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm" />
          </div>
          <div className="flex justify-end">
            <button type="submit" className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium cursor-pointer">Asignar tarea</button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {tareas.length === 0 ? <p className="text-sm text-slate-400">No hay tareas registradas.</p> :
          tareas.map((t) => (
            <div key={t.id} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex justify-between items-start gap-2">
                <h3 className="font-bold text-base">{t.titulo}</h3>
                <div className="flex items-center gap-2"><span className="text-xs px-2.5 py-0.5 rounded-full bg-purple-500/10 text-purple-400 font-medium uppercase">{t.prioridad}</span>{puedeAsignar && <button onClick={() => eliminarTarea(t.id, t.titulo)} className="p-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:text-red-500 cursor-pointer" title="Eliminar tarea"><Trash2 className="w-3.5 h-3.5" /></button>}</div>
              </div>
              {t.descripcion && <p className="text-xs text-slate-500 dark:text-slate-400">{t.descripcion}</p>}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                <span className="text-slate-400">{nombreUsr(t.responsable_id)} {t.fecha_limite && `• Límite: ${t.fecha_limite.split('T')[0]}`}</span>
                <select value={t.estado} onChange={(e) => actualizarEstado(t.id, e.target.value)} className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-medium cursor-pointer">
                  <option value="pendiente">⏳ Pendiente</option>
                  <option value="en_progreso">🔄 En progreso</option>
                  <option value="completada">✅ Completada</option>
                </select>
              </div>
            </div>
          ))}
      </div>
    </div>
  )
}
