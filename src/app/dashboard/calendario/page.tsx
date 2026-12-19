'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Calendar, AlertTriangle, Plus, Trash2 } from 'lucide-react'

interface Turno { id: string; trabajador_id: string; perfil_id: string | null; tipo: string; fecha_operativa: string; observaciones: string | null }
interface Usuario { id: string; nombre_completo: string; codigo_interno: string }
interface Perfil { id: string; nombre: string }

export default function CalendarioPage() {
  const supabase = createClient()
  const [miId, setMiId] = useState('')
  const [miRol, setMiRol] = useState('')
  const [fecha, setFecha] = useState(new Date().toISOString().split('T')[0])
  const [turnos, setTurnos] = useState<Turno[]>([])
  const [usuarios, setUsuarios] = useState<Usuario[]>([])
  const [perfiles, setPerfiles] = useState<Perfil[]>([])
  const [form, setForm] = useState({ trabajador_id: '', perfil_id: '', tipo: 'diurno', observaciones: '' })

  const cargar = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      setMiId(user.id)
      const { data: me } = await supabase.from('usuarios').select('rol').eq('id', user.id).single()
      if (me) setMiRol(me.rol)
    }
    const [{ data: t }, { data: u }, { data: p }] = await Promise.all([
      supabase.from('turnos').select('*').eq('fecha_operativa', fecha).order('created_at'),
      supabase.from('usuarios').select('id, nombre_completo, codigo_interno').eq('estado', 'activo').order('nombre_completo'),
      supabase.from('perfiles').select('id, nombre').eq('estado', 'activo').order('nombre'),
    ])
    if (t) setTurnos(t)
    if (u) setUsuarios(u)
    if (p) setPerfiles(p)
  }

  useEffect(() => { cargar() }, [fecha])

  const asignarTurno = async (e: React.FormEvent) => {
    e.preventDefault()
    const inicio = `${fecha}T07:00:00Z`
    const fin = `${fecha}T19:00:00Z`
    await supabase.from('turnos').insert({
      trabajador_id: form.trabajador_id,
      perfil_id: form.perfil_id || null,
      tipo: form.tipo,
      fecha_operativa: fecha,
      inicio_real: inicio,
      fin_real: fin,
      observaciones: form.observaciones.trim() || null,
      creado_por: miId,
    })
    setForm({ ...form, observaciones: '' })
    cargar()
  }

  const eliminarTurno = async (id: string) => {
    await supabase.from('turnos').delete().eq('id', id)
    cargar()
  }

  const perfilesSinCobertura = perfiles.filter((p) => !turnos.some((t) => t.perfil_id === p.id && t.tipo !== 'descanso'))
  const puedeGestionar = ['admin', 'jefe', 'supervisor'].includes(miRol)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2.5"><Calendar className="w-6 h-6 text-blue-500" /> Calendario y Cobertura de Turnos</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Organiza turnos diurnos, nocturnos (fecha operativa siguiente), turnos de 8h y descansos.</p>
        </div>
        <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm font-medium" />
      </div>

      {perfilesSinCobertura.length > 0 && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-500 text-xs flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <strong>Alerta de cobertura para {fecha}:</strong> Los siguientes perfiles aún no tienen turno asignado: {' '}
            {perfilesSinCobertura.map((p) => p.nombre).join(', ')}.
          </div>
        </div>
      )}

      {puedeGestionar && (
        <form onSubmit={asignarTurno} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-5 gap-3">
          <select required value={form.trabajador_id} onChange={(e) => setForm({ ...form, trabajador_id: e.target.value })} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm">
            <option value="">Trabajador *</option>
            {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nombre_completo} ({u.codigo_interno})</option>)}
          </select>
          <select value={form.perfil_id} onChange={(e) => setForm({ ...form, perfil_id: e.target.value })} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm">
            <option value="">Perfil (Opcional si es descanso)</option>
            {perfiles.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
          <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm">
            <option value="diurno">☀️ Diurno (7am-7pm)</option>
            <option value="nocturno">🌙 Nocturno (7pm-7am)</option>
            <option value="especial_8h">⏱️ Especial 8h</option>
            <option value="descanso">🛌 Descanso / Libre</option>
            <option value="adicional">➕ Adicional</option>
          </select>
          <input value={form.observaciones} onChange={(e) => setForm({ ...form, observaciones: e.target.value })} placeholder="Nota (opcional)" className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm" />
          <button type="submit" className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-medium cursor-pointer"><Plus className="w-4 h-4" /> Asignar</button>
        </form>
      )}

      <div className="overflow-x-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
            <tr><th className="px-4 py-3">Trabajador</th><th className="px-4 py-3">Perfil</th><th className="px-4 py-3">Tipo de Turno</th><th className="px-4 py-3">Notas</th><th className="px-4 py-3">Acción</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {turnos.length === 0 ? <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">Sin turnos programados para {fecha}.</td></tr> :
              turnos.map((t) => {
                const usr = usuarios.find((u) => u.id === t.trabajador_id)
                const perf = perfiles.find((p) => p.id === t.perfil_id)
                return (
                  <tr key={t.id}>
                    <td className="px-4 py-3 font-medium">{usr ? `${usr.nombre_completo} (${usr.codigo_interno})` : 'Trabajador'}</td>
                    <td className="px-4 py-3">{perf ? perf.nombre : '—'}</td>
                    <td className="px-4 py-3 capitalize">{t.tipo}</td>
                    <td className="px-4 py-3 text-xs text-slate-400">{t.observaciones || '—'}</td>
                    <td className="px-4 py-3">{puedeGestionar && <button onClick={() => eliminarTurno(t.id)} className="text-red-400 hover:text-red-500 cursor-pointer"><Trash2 className="w-4 h-4" /></button>}</td>
                  </tr>
                )
              })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
