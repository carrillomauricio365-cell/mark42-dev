'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { AlertTriangle, Plus, Trash2 } from 'lucide-react'

interface Multa {
  id: string; trabajador_id: string; motivo: string; fecha_operativa: string
  importe_usd: number; estado: string; notas: string | null; asignado_por: string
}
interface Usuario { id: string; nombre_completo: string; codigo_interno: string }

export default function MultasPage() {
  const supabase = createClient()
  const [miId, setMiId] = useState('')
  const [miRol, setMiRol] = useState('')
  const [multas, setMultas] = useState<Multa[]>([])
  const [usuarios, setUsuarios] = useState<Usuario[]>([])
  const [form, setForm] = useState({ trabajador_id: '', motivo: '', importe_usd: '', fecha_operativa: new Date().toISOString().split('T')[0], notas: '' })
  const [msg, setMsg] = useState<string | null>(null)

  const cargar = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    setMiId(user.id)
    const { data: me } = await supabase.from('usuarios').select('rol').eq('id', user.id).single()
    if (me) setMiRol(me.rol)

    const [{ data: m }, { data: u }] = await Promise.all([
      supabase.from('multas').select('*').order('fecha_operativa', { ascending: false }),
      supabase.from('usuarios').select('id, nombre_completo, codigo_interno').eq('estado', 'activo').order('nombre_completo'),
    ])
    if (m) setMultas(m)
    if (u) setUsuarios(u)
  }

  useEffect(() => { cargar() }, [])

  const crearMulta = async (e: React.FormEvent) => {
    e.preventDefault()
    const { data, error } = await supabase.from('multas').insert({
      trabajador_id: form.trabajador_id, motivo: form.motivo.trim(),
      importe_usd: Number(form.importe_usd), fecha_operativa: form.fecha_operativa,
      notas: form.notas.trim() || null, asignado_por: miId, estado: 'pendiente',
    }).select().single()

    if (!error && data) {
      await supabase.from('auditoria').insert({ usuario_id: miId, tabla_afectada: 'multas', registro_id: data.id, accion: 'ASIGNAR_MULTA', datos_nuevos: data })
      setForm({ trabajador_id: '', motivo: '', importe_usd: '', fecha_operativa: new Date().toISOString().split('T')[0], notas: '' })
      setMsg('Multa registrada y descontada automáticamente de las ganancias.')
      cargar()
    }
  }

  const cambiarEstado = async (m: Multa, nuevoEstado: string) => {
    await supabase.from('multas').update({ estado: nuevoEstado, modificado_por: miId }).eq('id', m.id)
    await supabase.from('auditoria').insert({
      usuario_id: miId, tabla_afectada: 'multas', registro_id: m.id,
      accion: 'CAMBIO_ESTADO_MULTA', datos_anteriores: { estado: m.estado }, datos_nuevos: { estado: nuevoEstado },
    })
    cargar()
  }
  const eliminarMulta = async (m: Multa) => {
    const { error } = await supabase.from('multas').delete().eq('id', m.id)
    if (error) { alert('Error al eliminar: ' + error.message); return }
    await supabase.from('auditoria').insert({
      usuario_id: miId, tabla_afectada: 'multas', registro_id: m.id,
      accion: 'ELIMINAR_MULTA', datos_anteriores: m,
    })
    cargar()
  }

  const puedeGestionar = ['admin', 'jefe', 'supervisor'].includes(miRol)
  const nombreUsr = (id: string) => {
    const u = usuarios.find((x) => x.id === id)
    return u ? `${u.nombre_completo} (${u.codigo_interno})` : 'Usuario'
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2.5"><AlertTriangle className="w-6 h-6 text-amber-500" /> Sistema de Multas y Descuentos</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Las multas pendientes y pagadas se descuentan automáticamente en Ganancias. Las anuladas no afectan el saldo.</p>
      </div>

      {msg && <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 text-sm">{msg}</div>}

      {puedeGestionar && (
        <form onSubmit={crearMulta} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="font-semibold text-sm flex items-center gap-2"><Plus className="w-4 h-4 text-amber-500" /> Asignar nueva multa (USD)</h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <select required value={form.trabajador_id} onChange={(e) => setForm({ ...form, trabajador_id: e.target.value })} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm">
              <option value="">Selecciona trabajador *</option>
              {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nombre_completo} ({u.codigo_interno})</option>)}
            </select>
            <input required value={form.motivo} onChange={(e) => setForm({ ...form, motivo: e.target.value })} placeholder="Motivo de la multa *" className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm" />
            <input type="number" step="0.01" min="0.01" required value={form.importe_usd} onChange={(e) => setForm({ ...form, importe_usd: e.target.value })} placeholder="Importe USD *" className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm" />
            <input type="date" required value={form.fecha_operativa} onChange={(e) => setForm({ ...form, fecha_operativa: e.target.value })} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm" />
          </div>
          <div className="flex gap-3">
            <input value={form.notas} onChange={(e) => setForm({ ...form, notas: e.target.value })} placeholder="Notas adicionales o referencia de evidencia (opcional)..." className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm" />
            <button type="submit" className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-medium cursor-pointer">Registrar multa</button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
            <tr><th className="px-4 py-3">Fecha</th><th className="px-4 py-3">Trabajador</th><th className="px-4 py-3">Motivo</th><th className="px-4 py-3">Importe</th><th className="px-4 py-3">Estado</th><th className="px-4 py-3">Gestión</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {multas.length === 0 ? <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">Sin multas registradas.</td></tr> :
              multas.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-3 font-mono text-xs">{m.fecha_operativa}</td>
                  <td className="px-4 py-3 font-medium">{nombreUsr(m.trabajador_id)}</td>
                  <td className="px-4 py-3"><p>{m.motivo}</p>{m.notas && <p className="text-xs text-slate-400">{m.notas}</p>}</td>
                  <td className="px-4 py-3 font-bold text-red-400">${Number(m.importe_usd).toFixed(2)} USD</td>
                  <td className="px-4 py-3">
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${
                      m.estado === 'anulada' ? 'bg-slate-500/10 text-slate-400 line-through' :
                      m.estado === 'pagada' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-amber-500/10 text-amber-500'
                    }`}>{m.estado}</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      {puedeGestionar && (
                        <select value={m.estado} onChange={(e) => cambiarEstado(m, e.target.value)} className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs cursor-pointer">
                          <option value="pendiente">Pendiente</option>
                          <option value="pagada">Pagada</option>
                          <option value="anulada">Anulada</option>
                        </select>
                      )}
                      {['admin', 'jefe'].includes(miRol) && (
                        <button onClick={() => eliminarMulta(m)} title="Eliminar multa" className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
