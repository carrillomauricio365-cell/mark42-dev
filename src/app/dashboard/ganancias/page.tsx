'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { DollarSign, Lock, CheckCircle2 } from 'lucide-react'

interface Detalle {
  id: string; perfil_id: string; puntos: number; porcentaje_aplicado: number; ganancia_usd: number
  registros_turno: { trabajador_id: string; fecha_operativa: string }
}
interface Multa { id: string; trabajador_id: string; importe_usd: number; estado: string; fecha_operativa: string }
interface Usuario { id: string; nombre_completo: string; codigo_interno: string }
interface Perfil { id: string; nombre: string }

function truncar3Decimales(valor: number): number {
  const limpio = Number(valor.toFixed(6))
  return Math.trunc(limpio * 1000) / 1000
}

export default function GananciasPage() {
  const supabase = createClient()
  const hoy = new Date()
  const [anio, setAnio] = useState(hoy.getFullYear())
  const [mes, setMes] = useState(hoy.getMonth() + 1)
  const [miId, setMiId] = useState('')
  const [miRol, setMiRol] = useState('')
  const [filtroTrab, setFiltroTrab] = useState('todos')
  const [detalles, setDetalles] = useState<Detalle[]>([])
  const [multas, setMultas] = useState<Multa[]>([])
  const [usuarios, setUsuarios] = useState<Usuario[]>([])
  const [perfiles, setPerfiles] = useState<Perfil[]>([])
  const [cerrado, setCerrado] = useState(false)

  const cargar = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    setMiId(user.id)
    const { data: me } = await supabase.from('usuarios').select('rol').eq('id', user.id).single()
    if (me) {
      setMiRol(me.rol)
      if (me.rol === 'empleado') setFiltroTrab(user.id)
    }

    const inicio = `${anio}-${String(mes).padStart(2, '0')}-01`
    const fin = new Date(anio, mes, 0).toISOString().split('T')[0]

    const [{ data: d }, { data: m }, { data: u }, { data: p }, { data: c }] = await Promise.all([
      supabase.from('detalle_registro_puntos').select('*, registros_turno!inner(trabajador_id, fecha_operativa)').gte('registros_turno.fecha_operativa', inicio).lte('registros_turno.fecha_operativa', fin),
      supabase.from('multas').select('*').gte('fecha_operativa', inicio).lte('fecha_operativa', fin),
      supabase.from('usuarios').select('id, nombre_completo, codigo_interno').order('nombre_completo'),
      supabase.from('perfiles').select('id, nombre'),
      supabase.from('cierres_mensuales').select('cerrado').eq('anio', anio).eq('mes', mes).maybeSingle(),
    ])

    if (d) setDetalles(d as unknown as Detalle[])
    if (m) setMultas(m)
    if (u) setUsuarios(u)
    if (p) setPerfiles(p)
    setCerrado(Boolean(c?.cerrado))
  }

  useEffect(() => { cargar() }, [anio, mes])
  const cerrarMes = async () => {
    if (!confirm(`¿Cerrar oficialmente el período ${mes}/${anio}?`)) return
    await supabase.from('cierres_mensuales').upsert({ anio, mes, cerrado: true, cerrado_por: miId })
    await supabase.from('auditoria').insert({ usuario_id: miId, tabla_afectada: 'cierres_mensuales', accion: 'CERRAR_MES', datos_nuevos: { anio, mes } })
    cargar()
  }

  const esVistaGlobal = filtroTrab === 'todos'

  const detFiltrados = detalles.filter((d) => esVistaGlobal || d.registros_turno?.trabajador_id === filtroTrab)
  const multasFiltradas = multas.filter((m) => m.estado !== 'anulada' && (!esVistaGlobal && m.trabajador_id === filtroTrab))

  const totalPuntos = truncar3Decimales(detFiltrados.reduce((acc, x) => acc + Number(x.puntos || 0), 0))
  const gananciaBruta = detFiltrados.reduce((acc, x) => acc + Number(x.ganancia_usd || 0), 0)
  const totalMultas = esVistaGlobal ? 0 : multasFiltradas.reduce((acc, x) => acc + Number(x.importe_usd || 0), 0)
  const gananciaNeta = gananciaBruta - totalMultas

  const resumenPorPerfil = perfiles.map((p) => {
    const items = detFiltrados.filter((d) => d.perfil_id === p.id)
    return {
      nombre: p.nombre,
      puntos: truncar3Decimales(items.reduce((a, b) => a + Number(b.puntos || 0), 0)),
      usd: items.reduce((a, b) => a + Number(b.ganancia_usd || 0), 0),
    }
  }).filter((r) => r.puntos > 0)

  const meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2.5"><DollarSign className="w-6 h-6 text-emerald-500" /> Ganancias y Liquidación Mensual</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {esVistaGlobal
              ? 'Producción total en USD (las multas personales se descuentan al filtrar por empleado).'
              : 'Cálculo automático en USD: Ganancia Bruta − Multas Aplicables = Ganancia Neta.'}
          </p>
        </div>
        {['admin', 'jefe'].includes(miRol) && !cerrado && (
          <button onClick={cerrarMes} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-medium cursor-pointer">
            <Lock className="w-4 h-4" /> Cerrar período {mes}/{anio}
          </button>
        )}
        {cerrado && <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-500 text-xs font-semibold"><CheckCircle2 className="w-4 h-4" /> Período Cerrado</span>}
      </div>
      <div className="flex flex-wrap gap-3">
        <select value={mes} onChange={(e) => setMes(Number(e.target.value))} className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm">
          {meses.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </select>
        <input type="number" value={anio} onChange={(e) => setAnio(Number(e.target.value))} className="w-28 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm" />
        {miRol !== 'empleado' && (
          <select value={filtroTrab} onChange={(e) => setFiltroTrab(e.target.value)} className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm">
            <option value="todos">Todos los trabajadores</option>
            {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nombre_completo} ({u.codigo_interno})</option>)}
          </select>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <span className="text-xs text-slate-400 uppercase">Total Puntos</span>
          <p className="text-2xl font-bold mt-2">{totalPuntos.toLocaleString('es-CO', { maximumFractionDigits: 3 })}</p>
        </div>
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <span className="text-xs text-slate-400 uppercase">Ganancia Bruta</span>
          <p className="text-2xl font-bold mt-2 text-blue-500">${gananciaBruta.toFixed(2)} USD</p>
        </div>
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <span className="text-xs text-slate-400 uppercase">{esVistaGlobal ? 'Multas Agencia' : 'Multas Aplicables'}</span>
          <p className="text-2xl font-bold mt-2 text-red-400">-${totalMultas.toFixed(2)} USD</p>
        </div>
        <div className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30">
          <span className="text-xs text-emerald-500 font-semibold uppercase">Ganancia Neta</span>
          <p className="text-2xl font-bold mt-2 text-emerald-500">${gananciaNeta.toFixed(2)} USD</p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
            <tr><th className="px-4 py-3">Perfil</th><th className="px-4 py-3">Puntos Generados</th><th className="px-4 py-3">Ganancia Bruta (USD)</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {resumenPorPerfil.length === 0 ? <tr><td colSpan={3} className="px-4 py-6 text-center text-slate-400">Sin movimientos en este período.</td></tr> :
              resumenPorPerfil.map((r) => (
                <tr key={r.nombre}><td className="px-4 py-3 font-medium">{r.nombre}</td><td className="px-4 py-3">{r.puntos}</td><td className="px-4 py-3 font-bold text-emerald-500">${r.usd.toFixed(2)} USD</td></tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
