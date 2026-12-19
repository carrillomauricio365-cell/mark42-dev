'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Briefcase, Plus, UserPlus, Percent, ShieldCheck, Trash2, RotateCcw } from 'lucide-react'

interface Perfil { id: string; nombre: string; descripcion: string | null; estado: string }
interface Usuario { id: string; nombre_completo: string; codigo_interno: string; rol: string; estado: string }
interface Asignacion { id: string; trabajador_id: string; perfil_id: string; porcentaje_comision: number; es_temporal: boolean; activo: boolean }
interface SupPerfil { id: string; supervisor_id: string; perfil_id: string }

export default function PerfilesPage() {
  const supabase = createClient()
  const [miId, setMiId] = useState('')
  const [miRol, setMiRol] = useState('')
  const [perfiles, setPerfiles] = useState<Perfil[]>([])
  const [usuarios, setUsuarios] = useState<Usuario[]>([])
  const [asignaciones, setAsignaciones] = useState<Asignacion[]>([])
  const [supPerfiles, setSupPerfiles] = useState<SupPerfil[]>([])
  const [nuevoPerfil, setNuevoPerfil] = useState({ nombre: '', descripcion: '' })
  const [asigForm, setAsigForm] = useState({
    trabajador_id: '', perfil_1: '', pct_1: '15', perfil_2: '', pct_2: '15', es_temporal: false,
  })
  const [supForm, setSupForm] = useState({ perfil_id: '', supervisor_id: '' })
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'err'; texto: string } | null>(null)

  const cargar = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      setMiId(user.id)
      const { data: me } = await supabase.from('usuarios').select('rol').eq('id', user.id).single()
      if (me) setMiRol(me.rol)
    }
    const [{ data: p }, { data: u }, { data: a }, { data: sp }] = await Promise.all([
      supabase.from('perfiles').select('*').order('nombre'),
      supabase.from('usuarios').select('id, nombre_completo, codigo_interno, rol, estado').eq('estado', 'activo'),
      supabase.from('trabajador_perfiles').select('*').eq('activo', true),
      supabase.from('supervisor_perfiles').select('*'),
    ])
    if (p) setPerfiles(p)
    if (u) setUsuarios(u)
    if (a) setAsignaciones(a)
    if (sp) setSupPerfiles(sp)
  }

  useEffect(() => { cargar() }, [])
  const crearPerfil = async (e: React.FormEvent) => {
    e.preventDefault()
    setMsg(null)
    const { data, error } = await supabase.from('perfiles').insert({
      nombre: nuevoPerfil.nombre.trim(), descripcion: nuevoPerfil.descripcion.trim() || null,
    }).select().single()
    if (error) return setMsg({ tipo: 'err', texto: error.message })
    await supabase.from('auditoria').insert({ usuario_id: miId, tabla_afectada: 'perfiles', registro_id: data.id, accion: 'CREAR_PERFIL', datos_nuevos: data })
    setNuevoPerfil({ nombre: '', descripcion: '' })
    setMsg({ tipo: 'ok', texto: 'Perfil creado correctamente.' })
    cargar()
  }

  const guardarUnPerfil = async (perfilId: string, pctStr: string) => {
    const pct = Number(pctStr)
    const existente = asignaciones.find((a) => a.perfil_id === perfilId && a.trabajador_id === asigForm.trabajador_id)
    if (existente) {
      await supabase.from('trabajador_perfiles').update({ porcentaje_comision: pct, es_temporal: asigForm.es_temporal }).eq('id', existente.id)
      await supabase.from('historial_porcentajes').insert({
        trabajador_id: asigForm.trabajador_id, perfil_id: perfilId, porcentaje_anterior: existente.porcentaje_comision, porcentaje_nuevo: pct, modificado_por: miId, motivo: 'Actualización de porcentaje',
      })
    } else {
      await supabase.from('trabajador_perfiles').insert({
        trabajador_id: asigForm.trabajador_id, perfil_id: perfilId, porcentaje_comision: pct, es_temporal: asigForm.es_temporal, creado_por: miId,
      })
      await supabase.from('historial_porcentajes').insert({
        trabajador_id: asigForm.trabajador_id, perfil_id: perfilId, porcentaje_anterior: null, porcentaje_nuevo: pct, modificado_por: miId, motivo: 'Asignación a perfil',
      })
    }
  }

  const asignarTrabajador = async (e: React.FormEvent) => {
    e.preventDefault()
    setMsg(null)
    if (!asigForm.perfil_1) return
    await guardarUnPerfil(asigForm.perfil_1, asigForm.pct_1)
    if (asigForm.perfil_2 && asigForm.perfil_2 !== asigForm.perfil_1) {
      await guardarUnPerfil(asigForm.perfil_2, asigForm.pct_2)
    }
    setAsigForm({ ...asigForm, perfil_1: '', perfil_2: '' })
    setMsg({ tipo: 'ok', texto: 'Perfiles y porcentajes asignados correctamente.' })
    cargar()
  }

  const asignarSupervisor = async (e: React.FormEvent) => {
    e.preventDefault()
    const { error } = await supabase.from('supervisor_perfiles').insert({ perfil_id: supForm.perfil_id, supervisor_id: supForm.supervisor_id })
    if (error) return setMsg({ tipo: 'err', texto: 'Ese supervisor ya está asignado a este perfil.' })
    setMsg({ tipo: 'ok', texto: 'Supervisor vinculado al perfil.' })
    cargar()
  }

  const retirarAsignacion = async (id: string) => {
    if (!confirm('¿Quitar esta asignación de perfil?')) return
    await supabase.from('trabajador_perfiles').update({ activo: false, fecha_fin: new Date().toISOString() }).eq('id', id)
    cargar()
  }

  const restablecerPerfil = async (p: Perfil) => {
    if (!confirm(`¿Restablecer todas las asignaciones de "${p.nombre}"?`)) return
    await supabase.from('trabajador_perfiles').update({ activo: false, fecha_fin: new Date().toISOString() }).eq('perfil_id', p.id).eq('activo', true)
    await supabase.from('supervisor_perfiles').delete().eq('perfil_id', p.id)
    setMsg({ tipo: 'ok', texto: `Asignaciones de "${p.nombre}" restablecidas.` })
    cargar()
  }

  const eliminarPerfil = async (p: Perfil) => {
    if (!confirm(`¿Eliminar el perfil "${p.nombre}"? (Si tiene historial de puntos, se desactivará)`)) return
    const { error } = await supabase.from('perfiles').delete().eq('id', p.id)
    if (error) {
      await supabase.from('perfiles').update({ estado: 'inactivo' }).eq('id', p.id)
      setMsg({ tipo: 'ok', texto: `Perfil "${p.nombre}" marcado como INACTIVO para proteger su historial.` })
    } else {
      setMsg({ tipo: 'ok', texto: `Perfil "${p.nombre}" eliminado correctamente.` })
    }
    cargar()
  }
  const esJefatura = ['admin', 'jefe'].includes(miRol)
  const supervisores = usuarios.filter((u) => ['supervisor', 'jefe', 'admin'].includes(u.rol))

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2.5"><Briefcase className="w-6 h-6 text-indigo-500" /> Perfiles de Trabajo y Comisiones</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Configura cuentas, asigna hasta 2 perfiles simultáneos por empleado y gestiona porcentajes.</p>
      </div>

      {msg && <div className={`p-4 rounded-xl border text-sm ${msg.tipo === 'ok' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500' : 'bg-red-500/10 border-red-500/30 text-red-400'}`}>{msg.texto}</div>}

      {esJefatura && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form onSubmit={crearPerfil} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <h2 className="font-semibold text-sm flex items-center gap-2"><Plus className="w-4 h-4 text-blue-500" /> 1. Crear Perfil</h2>
            <input required value={nuevoPerfil.nombre} onChange={(e) => setNuevoPerfil({ ...nuevoPerfil, nombre: e.target.value })} placeholder="Nombre del perfil" className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm" />
            <input value={nuevoPerfil.descripcion} onChange={(e) => setNuevoPerfil({ ...nuevoPerfil, descripcion: e.target.value })} placeholder="Descripción (opcional)" className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm" />
            <button type="submit" className="w-full py-2 rounded-xl bg-blue-600 text-white text-sm font-medium cursor-pointer">Crear perfil</button>
          </form>

          <form onSubmit={asignarTrabajador} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <h2 className="font-semibold text-sm flex items-center gap-2"><Percent className="w-4 h-4 text-emerald-500" /> 2. Asignar (1 o 2 Perfiles)</h2>
            <select required value={asigForm.trabajador_id} onChange={(e) => setAsigForm({ ...asigForm, trabajador_id: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm">
              <option value="">Selecciona trabajador...</option>
              {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nombre_completo} ({u.codigo_interno})</option>)}
            </select>
            <div className="flex gap-2">
              <select required value={asigForm.perfil_1} onChange={(e) => setAsigForm({ ...asigForm, perfil_1: e.target.value })} className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm">
                <option value="">Perfil 1 *</option>
                {perfiles.filter((p) => p.estado === 'activo').map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select>
              <input type="number" step="0.01" min="0" max="100" required value={asigForm.pct_1} onChange={(e) => setAsigForm({ ...asigForm, pct_1: e.target.value })} placeholder="%" className="w-20 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm" />
            </div>
            <div className="flex gap-2">
              <select value={asigForm.perfil_2} onChange={(e) => setAsigForm({ ...asigForm, perfil_2: e.target.value })} className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm">
                <option value="">Perfil 2 (Opcional)</option>
                {perfiles.filter((p) => p.estado === 'activo' && p.id !== asigForm.perfil_1).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select>
              <input type="number" step="0.01" min="0" max="100" value={asigForm.pct_2} onChange={(e) => setAsigForm({ ...asigForm, pct_2: e.target.value })} placeholder="%" className="w-20 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm" />
            </div>
            <label className="flex items-center gap-1.5 text-xs text-slate-500 cursor-pointer">
              <input type="checkbox" checked={asigForm.es_temporal} onChange={(e) => setAsigForm({ ...asigForm, es_temporal: e.target.checked })} /> Apoyo temporal
            </label>
            <button type="submit" className="w-full py-2 rounded-xl bg-emerald-600 text-white text-sm font-medium cursor-pointer">Guardar asignaciones</button>
          </form>

          <form onSubmit={asignarSupervisor} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <h2 className="font-semibold text-sm flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-purple-500" /> 3. Asignar Supervisor</h2>
            <select required value={supForm.perfil_id} onChange={(e) => setSupForm({ ...supForm, perfil_id: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm">
              <option value="">Selecciona perfil...</option>
              {perfiles.filter((p) => p.estado === 'activo').map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
            <select required value={supForm.supervisor_id} onChange={(e) => setSupForm({ ...supForm, supervisor_id: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm">
              <option value="">Selecciona supervisor...</option>
              {supervisores.map((s) => <option key={s.id} value={s.id}>{s.nombre_completo} ({s.codigo_interno})</option>)}
            </select>
            <button type="submit" className="w-full py-2 rounded-xl bg-purple-600 text-white text-sm font-medium cursor-pointer">Vincular supervisor</button>
          </form>
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {perfiles.map((p) => {
          const equipo = asignaciones.filter((a) => a.perfil_id === p.id)
          const sups = supPerfiles.filter((sp) => sp.perfil_id === p.id)
          return (
            <div key={p.id} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex justify-between items-start gap-2">
                <div>
                  <h3 className="font-bold text-base">{p.nombre}</h3>
                  {p.descripcion && <p className="text-xs text-slate-400">{p.descripcion}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${p.estado === 'activo' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-red-500/10 text-red-400'}`}>{p.estado}</span>
                  {esJefatura && (
                    <>
                      <button onClick={() => restablecerPerfil(p)} title="Restablecer asignaciones" className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:text-amber-500 cursor-pointer"><RotateCcw className="w-3.5 h-3.5" /></button>
                      <button onClick={() => eliminarPerfil(p)} title="Eliminar perfil" className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:text-red-500 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                    </>
                  )}
                </div>
              </div>
              <div className="text-xs text-slate-500">
                <strong className="text-slate-700 dark:text-slate-300">Supervisores:</strong>{' '}
                {sups.length === 0 ? 'Ninguno' : sups.map((s) => usuarios.find((u) => u.id === s.supervisor_id)?.nombre_completo).filter(Boolean).join(', ')}
              </div>
              <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2">
                <p className="text-xs font-semibold uppercase text-slate-400 flex items-center gap-1"><UserPlus className="w-3.5 h-3.5" /> Trabajadores ({equipo.length})</p>
                {equipo.length === 0 ? <p className="text-xs text-amber-500">⚠️ Perfil sin trabajadores asignados</p> :
                  equipo.map((a) => {
                    const trab = usuarios.find((u) => u.id === a.trabajador_id)
                    return (
                      <div key={a.id} className="flex items-center justify-between text-xs bg-slate-50 dark:bg-slate-800/50 px-3 py-2 rounded-xl">
                        <span>{trab?.nombre_completo || 'Usuario'} {a.es_temporal && <em className="text-amber-500">(Temporal)</em>}</span>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-emerald-500">{a.porcentaje_comision}%</span>
                          {esJefatura && <button onClick={() => retirarAsignacion(a.id)} className="text-red-400 hover:text-red-500 cursor-pointer" title="Quitar"><Trash2 className="w-3.5 h-3.5" /></button>}
                        </div>
                      </div>
                    )
                  })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
