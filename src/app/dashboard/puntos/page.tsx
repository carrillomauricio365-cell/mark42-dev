'use client'
import { eliminarDetallePunto } from './acciones_extra'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { CheckSquare, Plus, Trash2, Edit3, AlertCircle, DollarSign } from 'lucide-react'

interface Perfil { id: string; nombre: string }
interface Asignacion { perfil_id: string; porcentaje_comision: number; trabajador_id: string }
interface LineaPunto { perfil_id: string; puntos: string; mensajes_perdidos: string }
interface DetalleHistorial {
  id: string; perfil_id: string; puntos: number; mensajes_perdidos: number; porcentaje_aplicado: number; ganancia_usd: number
}
interface RegistroHistorial {
  id: string; trabajador_id: string; fecha_operativa: string; tipo_turno: string
  es_dia_libre: boolean; observaciones: string | null; created_at: string
  detalle_registro_puntos: DetalleHistorial[]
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
  const [editando, setEditando] = useState<{ det: DetalleHistorial; puntos: string; msgs: string; motivo: string } | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'err'; texto: string } | null>(null)
  const cargar = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    setMiId(user.id)
    const { data: me } = await supabase.from('usuarios').select('rol, turno_habitual').eq('id', user.id).single()
    if (me) {
      setMiRol(me.rol)
      if (me.turno_habitual) setTurno(me.turno_habitual)
    }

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
      if (mias.length > 0 && lineas[0].perfil_id === '') {
        setLineas(mias.map((m) => ({ perfil_id: m.perfil_id, puntos: '', mensajes_perdidos: '0' })))
      }
    }
    if (u) {
      const mapa: Record<string, string> = {}
      u.forEach((x) => { mapa[x.id] = `${x.nombre_completo} (${x.codigo_interno})` })
      setUsuariosMap(mapa)
    }
    if (h) setHistorial(h as RegistroHistorial[])
  }

  useEffect(() => { cargar() }, [])

  const obtenerPct = (perfilId: string) => {
    const asig = asignaciones.find((a) => a.trabajador_id === miId && a.perfil_id === perfilId)
    return asig ? Number(asig.porcentaje_comision) : 0
  }

  const enviarRegistro = async (e: React.FormEvent) => {
    e.preventDefault()
    setMsg(null)
    const validas = lineas.filter((l) => l.perfil_id && Number(l.puntos) >= 0 && l.puntos !== '')
    if (validas.length === 0) return setMsg({ tipo: 'err', texto: 'Ingresa al menos un perfil con puntos.' })

    setGuardando(true)
    const { data: reg, error: errReg } = await supabase.from('registros_turno').insert({
      trabajador_id: miId, fecha_operativa: fechaOp, tipo_turno: turno,
      es_dia_libre: esDiaLibre, observaciones: obs.trim() || null, creado_por: miId,
    }).select().single()

    if (errReg || !reg) {
      setGuardando(false)
      const duplicado = errReg?.message?.includes('idx_registro_unico_normal')
      return setMsg({ tipo: 'err', texto: duplicado ? 'Ya enviaste un registro para esta fecha operativa y turno.' : (errReg?.message || 'Error al registrar') })
    }

    const detalles = validas.map((l) => ({
      registro_id: reg.id,
      perfil_id: l.perfil_id,
      puntos: Number(l.puntos),
      mensajes_perdidos: Math.max(0, parseInt(l.mensajes_perdidos || '0', 10)),
      porcentaje_aplicado: obtenerPct(l.perfil_id),
    }))

    const { error: errDet } = await supabase.from('detalle_registro_puntos').insert(detalles)
    if (errDet) {
      setGuardando(false)
      return setMsg({ tipo: 'err', texto: errDet.message })
    }

    await supabase.from('auditoria').insert({
      usuario_id: miId, tabla_afectada: 'registros_turno', registro_id: reg.id,
      accion: 'CREAR_REGISTRO_PUNTOS', datos_nuevos: { fechaOp, turno, detalles },
    })

    setLineas(lineas.map((l) => ({ ...l, puntos: '', mensajes_perdidos: '0' })))
    setObs('')
    setGuardando(false)
    setMsg({ tipo: 'ok', texto: '¡Registro definitivo guardado y contabilizado en USD!' })
    cargar()
  }
  const guardarCorreccion = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editando) return
    const nuevosPts = Number(editando.puntos)
    const nuevosMsgs = Math.max(0, parseInt(editando.msgs || '0', 10))
    const { error } = await supabase.from('detalle_registro_puntos')
      .update({ puntos: nuevosPts, mensajes_perdidos: nuevosMsgs })
      .eq('id', editando.det.id)

    if (!error) {
      await supabase.from('auditoria').insert({
        usuario_id: miId, tabla_afectada: 'detalle_registro_puntos', registro_id: editando.det.id,
        accion: 'CORREGIR_PUNTOS', motivo: editando.motivo,
        datos_anteriores: { puntos: editando.det.puntos, mensajes_perdidos: editando.det.mensajes_perdidos },
        datos_nuevos: { puntos: nuevosPts, mensajes_perdidos: nuevosMsgs },
      })
      setEditando(null)
      setMsg({ tipo: 'ok', texto: 'Registro corregido y guardado en auditoría.' })
      cargar()
    }
  }

  const totalGananciaPrevia = lineas.reduce((acc, l) => acc + (Number(l.puntos || 0) * (obtenerPct(l.perfil_id) / 100)), 0)
  const puedeCorregir = ['admin', 'jefe', 'supervisor'].includes(miRol)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2.5"><CheckSquare className="w-6 h-6 text-emerald-500" /> Registro de Puntos por Turno</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Ingresa tus puntos y mensajes perdidos. Recuerda: el turno nocturno (7pm-7am) va con la fecha operativa del día siguiente.</p>
      </div>

      {msg && <div className={`p-4 rounded-xl border text-sm ${msg.tipo === 'ok' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500' : 'bg-red-500/10 border-red-500/30 text-red-400'}`}>{msg.texto}</div>}

      <form onSubmit={enviarRegistro} className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Fecha operativa *</label>
            <input type="date" required value={fechaOp} onChange={(e) => setFechaOp(e.target.value)} className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Turno *</label>
            <select value={turno} onChange={(e) => setTurno(e.target.value)} className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm">
              <option value="diurno">☀️ Diurno (7:00 am - 7:00 pm)</option>
              <option value="nocturno">🌙 Nocturno (7:00 pm - 7:00 am)</option>
              <option value="especial_8h">⏱️ Especial 8 horas</option>
              <option value="adicional">➕ Turno adicional</option>
            </select>
          </div>
          <div className="flex items-end pb-2">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={esDiaLibre} onChange={(e) => setEsDiaLibre(e.target.checked)} />
              <span>Trabajado en día libre</span>
            </label>
          </div>
        </div>

        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-400">Detalle por Perfil</span>
            <button type="button" onClick={() => setLineas([...lineas, { perfil_id: '', puntos: '', mensajes_perdidos: '0' }])} className="text-xs flex items-center gap-1 text-blue-500 hover:underline cursor-pointer">
              <Plus className="w-3.5 h-3.5" /> Añadir otro perfil
            </button>
          </div>
          {lineas.map((l, idx) => {
            const pct = obtenerPct(l.perfil_id)
            const usd = (Number(l.puntos || 0) * (pct / 100)).toFixed(2)
            return (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <select required value={l.perfil_id} onChange={(e) => { const c = [...lineas]; c[idx].perfil_id = e.target.value; setLineas(c) }} className="sm:col-span-4 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-sm">
                  <option value="">Selecciona perfil...</option>
                  {perfiles.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                </select>
                <input type="number" step="0.01" min="0" required value={l.puntos} onChange={(e) => { const c = [...lineas]; c[idx].puntos = e.target.value; setLineas(c) }} placeholder="Puntos *" className="sm:col-span-3 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-sm" />
                <input type="number" min="0" required value={l.mensajes_perdidos} onChange={(e) => { const c = [...lineas]; c[idx].mensajes_perdidos = e.target.value; setLineas(c) }} placeholder="Msjs perdidos" className="sm:col-span-2 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-sm" />
                <div className="sm:col-span-2 text-xs text-right">
                  <span className="text-slate-400 block">{pct}% comisión</span>
                  <span className="font-bold text-emerald-500">${usd} USD</span>
                </div>
                <div className="sm:col-span-1 text-right">
                  {lineas.length > 1 && <button type="button" onClick={() => setLineas(lineas.filter((_, i) => i !== idx))} className="text-red-400 p-1 cursor-pointer"><Trash2 className="w-4 h-4" /></button>}
                </div>
              </div>
            )
          })}
        </div>

        <input value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Observaciones del turno (opcional)..." className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm" />

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 text-sm">
            <DollarSign className="w-4 h-4 text-emerald-500" />
            <span>Ganancia estimada de este envío: <strong className="text-emerald-500">${totalGananciaPrevia.toFixed(2)} USD</strong></span>
          </div>
          <button type="submit" disabled={guardando} className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium cursor-pointer">
            {guardando ? 'Enviando...' : 'Enviar registro definitivo'}
          </button>
        </div>
      </form>
      {editando && (
        <form onSubmit={guardarCorreccion} className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/40 space-y-3">
          <h3 className="font-semibold text-sm flex items-center gap-2 text-amber-500"><AlertCircle className="w-4 h-4" /> Corrección auditada de registro</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input type="number" step="0.01" min="0" required value={editando.puntos} onChange={(e) => setEditando({ ...editando, puntos: e.target.value })} placeholder="Nuevos puntos" className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-sm" />
            <input type="number" min="0" required value={editando.msgs} onChange={(e) => setEditando({ ...editando, msgs: e.target.value })} placeholder="Mensajes perdidos" className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-sm" />
            <input required value={editando.motivo} onChange={(e) => setEditando({ ...editando, motivo: e.target.value })} placeholder="Motivo obligatorio de corrección *" className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditando(null)} className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-xs cursor-pointer">Cancelar</button>
            <button type="submit" className="px-4 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-medium cursor-pointer">Guardar corrección</button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Fecha Op.</th><th className="px-4 py-3">Trabajador</th><th className="px-4 py-3">Turno</th>
              <th className="px-4 py-3">Perfil</th><th className="px-4 py-3">Puntos</th><th className="px-4 py-3">Msjs Perd.</th>
              <th className="px-4 py-3">%</th><th className="px-4 py-3">Ganancia</th><th className="px-4 py-3">Corregir</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {historial.flatMap((r) => (r.detalle_registro_puntos || []).map((d) => {
              const nombrePerfil = perfiles.find((p) => p.id === d.perfil_id)?.nombre || 'Perfil'
              return (
                <tr key={d.id}>
                  <td className="px-4 py-3 font-mono text-xs">{r.fecha_operativa} {r.es_dia_libre && <span className="text-amber-500">(Libre)</span>}</td>
                  <td className="px-4 py-3 text-xs">{usuariosMap[r.trabajador_id] || 'Usuario'}</td>
                  <td className="px-4 py-3 text-xs capitalize">{r.tipo_turno}</td>
                  <td className="px-4 py-3 font-medium">{nombrePerfil}</td>
                  <td className="px-4 py-3 font-semibold">{d.puntos}</td>
                  <td className="px-4 py-3 text-slate-500">{d.mensajes_perdidos}</td>
                  <td className="px-4 py-3 text-xs">{d.porcentaje_aplicado}%</td>
                  <td className="px-4 py-3 font-bold text-emerald-500">${Number(d.ganancia_usd).toFixed(2)} USD</td>
                  <td className="px-4 py-3">
                    {puedeCorregir && (
                      <button onClick={() => setEditando({ det: d, puntos: String(d.puntos), msgs: String(d.mensajes_perdidos), motivo: '' })} className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:text-amber-500 cursor-pointer" title="Corregir registro">
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {miRol === "admin" && (
                        <button
                          onClick={async () => {
                            if (confirm("¿Eliminar este registro de puntos definitivamente?")) {
                              await eliminarDetallePunto(supabase, d.id, r.id, miId);
                              cargar();
                            }
                          }}
                          className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:text-red-500 cursor-pointer ml-1.5"
                          title="Eliminar registro"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    )}
                  </td>
                </tr>
              )
            }))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
