'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { eliminarDetallePunto } from './acciones_extra'
import { CheckSquare, Plus, Trash2, Edit3, AlertCircle, DollarSign, ChevronDown, ChevronRight, User } from 'lucide-react'

interface Perfil { id: string; nombre: string }
interface Asignacion { perfil_id: string; porcentaje_comision: number; trabajador_id: string }
interface LineaPunto { perfil_id: string; puntos: string; mensajes_perdidos: string }
interface DetalleHistorial {
  id: string; perfil_id: string; puntos: number; mensajes_perdidos: number; porcentaje_aplicado: number; ganancia_usd: number
}
interface RegistroHistorial {
  id: string; trabajador_id: string; fecha_operativa: string; tipo_turno: string
  es_dia_libre: boolean; observaciones: string | null; detalle_registro_puntos: DetalleHistorial[]
}
interface EditState {
  reg: RegistroHistorial; det: DetalleHistorial; fecha: string; turno: string
  perfil_id: string; puntos: string; msgs: string; motivo: string
}
export default function PuntosPage() {
  const supabase = createClient()
  const [miId, setMiId] = useState('')
  const [miRol, setMiRol] = useState('')
  const [perfiles, setPerfiles] = useState<Perfil[]>([])
  const [asignaciones, setAsignaciones] = useState<Asignacion[]>([])
  const [usuariosMap, setUsuariosMap] = useState<Record<string, string>>({})
  const [historial, setHistorial] = useState<RegistroHistorial[]>([])
  const [fechaOp, setFechaOp] = useState(new Date().toISOString().split('T')[0])
  const [turno, setTurno] = useState('diurno')
  const [esDiaLibre, setEsDiaLibre] = useState(false)
  const [obs, setObs] = useState('')
  const [lineas, setLineas] = useState<LineaPunto[]>([{ perfil_id: '', puntos: '', mensajes_perdidos: '0' }])
  const [editando, setEditando] = useState<EditState | null>(null)
  const [abiertos, setAbiertos] = useState<Record<string, boolean>>({})
  const [abiertos, setAbiertos] = useState<Record<string, boolean>>({})
  const [guardando, setGuardando] = useState(false)
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'err'; texto: string } | null>(null)

  const cargar = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    setMiId(user.id)
    const { data: me } = await supabase.from('usuarios').select('rol, turno_habitual').eq('id', user.id).single()
    if (me) { setMiRol(me.rol); if (me.turno_habitual) setTurno(me.turno_habitual) }
    const [{ data: p }, { data: a }, { data: u }, { data: h }] = await Promise.all([
      supabase.from('perfiles').select('id, nombre').order('nombre'),
      supabase.from('trabajador_perfiles').select('perfil_id, porcentaje_comision, trabajador_id').eq('activo', true),
      supabase.from('usuarios').select('id, nombre_completo, codigo_interno'),
      supabase.from('registros_turno').select('*, detalle_registro_puntos(*)').order('fecha_operativa', { ascending: false }).limit(30),
    ])
    if (p) setPerfiles(p)
    if (a) {
      setAsignaciones(a)
      const mias = a.filter((x) => x.trabajador_id === user.id)
      if (mias.length > 0 && lineas[0].perfil_id === '') setLineas(mias.map((m) => ({ perfil_id: m.perfil_id, puntos: '', mensajes_perdidos: '0' })))
    }
    if (u) { const m: Record<string, string> = {}; u.forEach((x) => { m[x.id] = `${x.nombre_completo} (${x.codigo_interno})` }); setUsuariosMap(m) }
    if (h) setHistorial(h as RegistroHistorial[])
  }

  useEffect(() => { cargar() }, [])
  const obtenerPct = (perfilId: string, tId = miId) => Number(asignaciones.find((a) => a.trabajador_id === tId && a.perfil_id === perfilId)?.porcentaje_comision || 0)
  const enviarRegistro = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(null)
    const validas = lineas.filter((l) => l.perfil_id && l.puntos !== '' && Number(String(l.puntos).replace(',', '.')) >= 0)
    if (validas.length === 0) return setMsg({ tipo: 'err', texto: 'Ingresa al menos un perfil con puntos.' })
    setGuardando(true)
    const { data: reg, error: errReg } = await supabase.from('registros_turno').insert({
      trabajador_id: miId, fecha_operativa: fechaOp, tipo_turno: turno, es_dia_libre: esDiaLibre, observaciones: obs.trim() || null, creado_por: miId,
    }).select().single()
    if (errReg || !reg) { setGuardando(false); return setMsg({ tipo: 'err', texto: errReg?.message || 'Error al registrar' }) }
    const detalles = validas.map((l) => ({
      registro_id: reg.id, perfil_id: l.perfil_id, puntos: Number(String(l.puntos).replace(',', '.')),
      mensajes_perdidos: Math.max(0, parseInt(l.mensajes_perdidos || '0', 10)), porcentaje_aplicado: obtenerPct(l.perfil_id),
    }))
    const { error: errDet } = await supabase.from('detalle_registro_puntos').insert(detalles)
    if (errDet) { setGuardando(false); return setMsg({ tipo: 'err', texto: errDet.message }) }
    setLineas(lineas.map((l) => ({ ...l, puntos: '', mensajes_perdidos: '0' }))); setObs(''); setGuardando(false)
    setMsg({ tipo: 'ok', texto: '¡Registro definitivo guardado!' }); cargar()
  }

  const guardarCorreccion = async (e: React.FormEvent) => {
    e.preventDefault(); if (!editando) return; setMsg(null)
    const nuevosPts = Number(String(editando.puntos).replace(',', '.'))
    const nuevosMsgs = Math.max(0, parseInt(editando.msgs || '0', 10))
    const nuevoPct = editando.perfil_id !== editando.det.perfil_id ? obtenerPct(editando.perfil_id, editando.reg.trabajador_id) : editando.det.porcentaje_aplicado
    await supabase.from('registros_turno').update({ fecha_operativa: editando.fecha, tipo_turno: editando.turno }).eq('id', editando.reg.id)
    await supabase.from('detalle_registro_puntos').update({ perfil_id: editando.perfil_id, puntos: nuevosPts, mensajes_perdidos: nuevosMsgs, porcentaje_aplicado: nuevoPct }).eq('id', editando.det.id)
    await supabase.from('auditoria').insert({
      usuario_id: miId, tabla_afectada: 'detalle_registro_puntos', registro_id: editando.det.id, accion: 'CORREGIR_REGISTRO_COMPLETO', motivo: editando.motivo,
      datos_nuevos: { fecha: editando.fecha, turno: editando.turno, perfil_id: editando.perfil_id, puntos: nuevosPts, mensajes_perdidos: nuevosMsgs },
    })
    setEditando(null); setMsg({ tipo: 'ok', texto: 'Registro actualizado y guardado en auditoría.' }); cargar()
  }
  const totalGananciaPrevia = lineas.reduce((acc, l) => acc + (Number(String(l.puntos || '0').replace(',', '.')) * (obtenerPct(l.perfil_id) / 100)), 0)
  const puedeCorregir = ['admin', 'jefe', 'supervisor'].includes(miRol)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2.5"><CheckSquare className="w-6 h-6 text-emerald-500" /> Registro de Puntos por Turno</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">La fecha seleccionada es la fecha contable oficial en la que se registrarán estos puntos y ganancias.</p>
      </div>
      {msg && <div className={`p-4 rounded-xl border text-sm ${msg.tipo === 'ok' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500' : 'bg-red-500/10 border-red-500/30 text-red-400'}`}>{msg.texto}</div>}
      <form onSubmit={enviarRegistro} className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <input type="date" required value={fechaOp} onChange={(e) => setFechaOp(e.target.value)} className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm" />
          <select value={turno} onChange={(e) => setTurno(e.target.value)} className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm">
            <option value="diurno">☀️ Diurno (7am - 7pm)</option><option value="nocturno">🌙 Nocturno (7pm - 7am)</option><option value="especial_8h">⏱️ Especial 8h</option><option value="adicional">➕ Adicional</option>
          </select>
          <label className="flex items-center gap-2 text-sm cursor-pointer"><input type="checkbox" checked={esDiaLibre} onChange={(e) => setEsDiaLibre(e.target.checked)} /> Trabajado en día libre</label>
        </div>
        <div className="space-y-3">
          <button type="button" onClick={() => setLineas([...lineas, { perfil_id: '', puntos: '', mensajes_perdidos: '0' }])} className="text-xs flex items-center gap-1 text-blue-500 cursor-pointer"><Plus className="w-3.5 h-3.5" /> Añadir otro perfil</button>
          {lineas.map((l, idx) => {
            const pct = obtenerPct(l.perfil_id)
            return (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <select required value={l.perfil_id} onChange={(e) => { const c = [...lineas]; c[idx].perfil_id = e.target.value; setLineas(c) }} className="sm:col-span-4 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-sm">
                  <option value="">Selecciona perfil...</option>{perfiles.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                </select>
                <input type="text" inputMode="decimal" required value={l.puntos} onChange={(e) => { const c = [...lineas]; c[idx].puntos = e.target.value; setLineas(c) }} placeholder="Puntos *" className="sm:col-span-3 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-sm" />
                <input type="number" min="0" required value={l.mensajes_perdidos} onChange={(e) => { const c = [...lineas]; c[idx].mensajes_perdidos = e.target.value; setLineas(c) }} placeholder="Msjs perd." className="sm:col-span-2 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-sm" />
                <div className="sm:col-span-2 text-xs text-right"><span className="text-slate-400 block">{pct}%</span><span className="font-bold text-emerald-500">${(Number(String(l.puntos || '0').replace(',', '.')) * (pct / 100)).toFixed(2)} USD</span></div>
                <div className="sm:col-span-1 text-right">{lineas.length > 1 && <button type="button" onClick={() => setLineas(lineas.filter((_, i) => i !== idx))} className="text-red-400 cursor-pointer"><Trash2 className="w-4 h-4" /></button>}</div>
              </div>
            )
          })}
        </div>
        <input value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Observaciones..." className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm" />
        <div className="flex justify-between items-center pt-2 border-t border-slate-200 dark:border-slate-800">
          <span className="text-sm flex items-center gap-1"><DollarSign className="w-4 h-4 text-emerald-500" /> Estimado: <strong className="text-emerald-500">${totalGananciaPrevia.toFixed(2)} USD</strong></span>
          <button type="submit" disabled={guardando} className="px-6 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-medium cursor-pointer">{guardando ? 'Enviando...' : 'Enviar registro definitivo'}</button>
        </div>
      </form>
      {editando && (
        <form onSubmit={guardarCorreccion} className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/40 space-y-3">
          <div className="text-xs font-semibold text-amber-500 flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4" /> Editando registro de: {usuariosMap[editando.reg.trabajador_id] || 'Trabajador'}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
            <input type="date" required value={editando.fecha} onChange={(e) => setEditando({ ...editando, fecha: e.target.value })} className="px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-sm" />
            <select value={editando.turno} onChange={(e) => setEditando({ ...editando, turno: e.target.value })} className="px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-sm">
              <option value="diurno">Diurno</option><option value="nocturno">Nocturno</option><option value="especial_8h">Especial 8h</option><option value="adicional">Adicional</option>
            </select>
            <select required value={editando.perfil_id} onChange={(e) => setEditando({ ...editando, perfil_id: e.target.value })} className="px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-sm">
              {perfiles.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
            <input type="text" inputMode="decimal" required value={editando.puntos} onChange={(e) => setEditando({ ...editando, puntos: e.target.value })} placeholder="Puntos *" className="px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-sm" />
            <input type="number" min="0" required value={editando.msgs} onChange={(e) => setEditando({ ...editando, msgs: e.target.value })} placeholder="Msjs" className="px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-sm" />
            <input required value={editando.motivo} onChange={(e) => setEditando({ ...editando, motivo: e.target.value })} placeholder="Motivo obligatorio *" className="px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditando(null)} className="px-3.5 py-1.5 rounded-lg bg-slate-700 text-white text-xs cursor-pointer">Cancelar</button>
            <button type="submit" className="px-4 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-medium cursor-pointer">Guardar cambios</button>
          </div>
        </form>
      )}

      {(() => {
        const trunc3 = (v: number) => Math.trunc(Number(v.toFixed(6)) * 1000) / 1000
        const grupos: Record<string, { id: string; nombre: string; filas: { r: RegistroHistorial; d: DetalleHistorial }[]; puntos: number; usd: number }> = {}
        historial.forEach((r) => {
          const tid = r.trabajador_id || 'sin-asignar'
            grupos[tid] = { id: tid, nombre: usuariosMap[tid] || 'Usuario', filas: [], puntos: 0, usd: 0 }
          }
          ;(r.detalle_registro_puntos || []).forEach((d) => {
            grupos[tid].filas.push({ r, d })
            grupos[tid].puntos = trunc3(grupos[tid].puntos + Number(d.puntos || 0))
            grupos[tid].usd += Number(d.ganancia_usd || 0)
          })
        })
        const lista = Object.values(grupos).sort((a, b) => a.nombre.localeCompare(b.nombre))
        if (lista.length === 0) {
          return (
            <div className="p-8 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-400 text-sm">
              Sin registros de puntos aún.
            </div>
          )
        }
        return (
          <div className="space-y-3">
            {lista.map((g) => {
              const abierto = miRol === 'empleado' ? true : Boolean(abiertos[g.id])
              return (
                <div key={g.id} className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <button
                    type="button"
                    className="w-full px-5 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-3">
                      {abierto ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
                      <div className="w-8 h-8 rounded-full bg-indigo-500/10 text-indigo-400 flex items-center justify-center">
                        <User className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="font-semibold text-sm">{g.nombre}</p>
                        <p className="text-xs text-slate-400">{g.filas.length} {g.filas.length === 1 ? 'registro' : 'registros'}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-6 text-sm">
                      <div className="text-right">
                        <span className="text-[11px] uppercase text-slate-400 block">Total Puntos</span>
                        <span className="font-bold">{g.puntos}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[11px] uppercase text-slate-400 block">Ganancia</span>
                        <span className="font-bold text-emerald-500">${g.usd.toFixed(2)} USD</span>
                      </div>
                    </div>
                  </button>
                  {abierto && (
                    {(() => {
        const trunc3 = (v: number) => Math.trunc(Number(v.toFixed(6)) * 1000) / 1000
        const grupos: Record<string, { id: string; nombre: string; filas: { r: RegistroHistorial; d: DetalleHistorial }[]; puntos: number; usd: number }> = {}
        historial.forEach((r) => {
          const tid = r.trabajador_id || 'sin-asignar'
          if (!grupos[tid]) {
            grupos[tid] = { id: tid, nombre: usuariosMap[tid] || 'Usuario', filas: [], puntos: 0, usd: 0 }
          }
          ;(r.detalle_registro_puntos || []).forEach((d) => {
            grupos[tid].filas.push({ r, d })
            grupos[tid].puntos = trunc3(grupos[tid].puntos + Number(d.puntos || 0))
            grupos[tid].usd += Number(d.ganancia_usd || 0)
          })
        })
        const lista = Object.values(grupos).sort((a, b) => a.nombre.localeCompare(b.nombre))
        if (lista.length === 0) {
          return (
            <div className="p-8 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-400 text-sm">
              Sin registros de puntos aún.
            </div>
          )
        }
        return (
          <div className="space-y-3">
            {lista.map((g) => {
              const abierto = miRol === 'empleado' ? true : Boolean(abiertos[g.id])
              return (
                <div key={g.id} className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setAbiertos((prev) => ({ ...prev, [g.id]: !prev[g.id] }))}
                    className="w-full px-5 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-3">
                      {abierto ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
                      <div className="w-8 h-8 rounded-full bg-indigo-500/10 text-indigo-400 flex items-center justify-center">
                        <User className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="font-semibold text-sm">{g.nombre}</p>
                        <p className="text-xs text-slate-400">{g.filas.length} {g.filas.length === 1 ? 'registro' : 'registros'}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-6 text-sm">
                      <div className="text-right">
                        <span className="text-[11px] uppercase text-slate-400 block">Total Puntos</span>
                        <span className="font-bold">{g.puntos}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[11px] uppercase text-slate-400 block">Ganancia</span>
                        <span className="font-bold text-emerald-500">${g.usd.toFixed(2)} USD</span>
                      </div>
                    </div>
                  </button>
                  {abierto && (
                    <div className="overflow-x-auto border-t border-slate-200 dark:border-slate-800">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                          <tr>
                            <th className="px-4 py-3">Fecha Op.</th>
                            <th className="px-4 py-3">Turno</th>
                            <th className="px-4 py-3">Perfil</th>
                            <th className="px-4 py-3">Puntos</th>
                            <th className="px-4 py-3">Msjs</th>
                            <th className="px-4 py-3">%</th>
                            <th className="px-4 py-3">Ganancia</th>
                            <th className="px-4 py-3">Acciones</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                          {g.filas.map(({ r, d }) => (
                            <tr key={d.id}>
                              <td className="px-4 py-3 font-mono text-xs">{r.fecha_operativa}</td>
                              <td className="px-4 py-3 text-xs capitalize">{r.tipo_turno}</td>
                              <td className="px-4 py-3 font-medium">{perfiles.find((p) => p.id === d.perfil_id)?.nombre || 'Perfil'}</td>
                              <td className="px-4 py-3 font-semibold">{trunc3(Number(d.puntos || 0))}</td>
                              <td className="px-4 py-3">{d.mensajes_perdidos}</td>
                              <td className="px-4 py-3 text-xs">{d.porcentaje_aplicado}%</td>
                              <td className="px-4 py-3 font-bold text-emerald-500">${Number(d.ganancia_usd).toFixed(2)} USD</td>
                              <td className="px-4 py-3 flex items-center gap-1.5">
                                {puedeCorregir && <button onClick={() => setEditando({ reg: r, det: d, fecha: r.fecha_operativa, turno: r.tipo_turno, perfil_id: d.perfil_id, puntos: String(d.puntos), msgs: String(d.mensajes_perdidos), motivo: '' })} className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:text-amber-500 cursor-pointer"><Edit3 className="w-3.5 h-3.5" /></button>}
                                {miRol === 'admin' && <button onClick={async () => { if (confirm('¿Eliminar este registro definitivamente?')) { await eliminarDetallePunto(supabase, d.id, r.id, miId); cargar() } }} className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:text-red-500 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )
      })()}
    </div>
  )
}
