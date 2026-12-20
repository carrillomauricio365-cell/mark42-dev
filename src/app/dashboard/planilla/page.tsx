'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { TableProperties } from 'lucide-react'

interface Usuario { id: string; nombre_completo: string; codigo_interno: string }
interface Perfil { id: string; nombre: string }
interface Detalle {
  perfil_id: string; puntos: number; mensajes_perdidos: number; ganancia_usd: number
  registros_turno: { trabajador_id: string; fecha_operativa: string }
}

export default function PlanillaMensualPage() {
  const supabase = createClient()
  const hoy = new Date()
  const [anio, setAnio] = useState(hoy.getFullYear())
  const [mes, setMes] = useState(hoy.getMonth() + 1)
  const [miRol, setMiRol] = useState('')
  const [usuarios, setUsuarios] = useState<Usuario[]>([])
  const [trabajadorId, setTrabajadorId] = useState('')
  const [perfiles, setPerfiles] = useState<Perfil[]>([])
  const [detalles, setDetalles] = useState<Detalle[]>([])

  useEffect(() => {
    const init = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { data: me } = await supabase.from('usuarios').select('rol').eq('id', user.id).single()
      const rolActual = me?.rol || 'empleado'
      setMiRol(rolActual)

      const [{ data: u }, { data: p }] = await Promise.all([
        supabase.from('usuarios').select('id, nombre_completo, codigo_interno').eq('estado', 'activo').order('nombre_completo'),
        supabase.from('perfiles').select('id, nombre').order('nombre'),
      ])
      if (u) {
        setUsuarios(u)
        setTrabajadorId(rolActual === 'empleado' ? user.id : (u[0]?.id || user.id))
      } else {
        setTrabajadorId(user.id)
      }
      if (p) setPerfiles(p)
    }
    init()
  }, [])

  useEffect(() => {
    if (!trabajadorId) return
    const cargarMes = async () => {
      const inicio = `${anio}-${String(mes).padStart(2, '0')}-01`
      const fin = `${anio}-${String(mes).padStart(2, '0')}-31`
      const { data } = await supabase
        .from('detalle_registro_puntos')
        .select('perfil_id, puntos, mensajes_perdidos, ganancia_usd, registros_turno!inner(trabajador_id, fecha_operativa)')
        .eq('registros_turno.trabajador_id', trabajadorId)
        .gte('registros_turno.fecha_operativa', inicio)
        .lte('registros_turno.fecha_operativa', fin)
      if (data) setDetalles(data as unknown as Detalle[])
    }
    cargarMes()
  }, [trabajadorId, anio, mes])
  const idsPerfilesActivos = Array.from(new Set(detalles.map((d) => d.perfil_id)))
  const columnasPerfiles = perfiles.filter((p) => idsPerfilesActivos.includes(p.id))
  if (columnasPerfiles.length === 0) {
    columnasPerfiles.push({ id: 'p1', nombre: 'PERFIL 1' }, { id: 'p2', nombre: 'PERFIL 2' })
  }

  const dias = Array.from({ length: 31 }, (_, i) => i + 1)
  const trabajadorActual = usuarios.find((u) => u.id === trabajadorId)

  const filas = dias.map((dia) => {
    const fechaStr = `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
    const delDia = detalles.filter((d) => d.registros_turno?.fecha_operativa === fechaStr)
    const porPerfil: Record<string, number> = {}
    columnasPerfiles.forEach((cp) => {
      porPerfil[cp.id] = delDia.filter((d) => d.perfil_id === cp.id).reduce((a, b) => a + Number(b.puntos || 0), 0)
    })
    const puntosDia = delDia.reduce((a, b) => a + Number(b.puntos || 0), 0)
    const usdDia = delDia.reduce((a, b) => a + Number(b.ganancia_usd || 0), 0)
    const msgsDia = delDia.reduce((a, b) => a + Number(b.mensajes_perdidos || 0), 0)
    return { dia, porPerfil, puntosDia, usdDia, msgsDia }
  })

  const totalesPerfil: Record<string, number> = {}
  columnasPerfiles.forEach((cp) => {
    totalesPerfil[cp.id] = filas.reduce((a, f) => a + (f.porPerfil[cp.id] || 0), 0)
  })
  const totalPuntos = filas.reduce((a, f) => a + f.puntosDia, 0)
  const totalUsd = filas.reduce((a, f) => a + f.usdDia, 0)
  const totalMsgs = filas.reduce((a, f) => a + f.msgsDia, 0)
  const diasConActividad = filas.filter((f) => f.puntosDia > 0).length || 1

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2.5"><TableProperties className="w-6 h-6 text-blue-500" /> Planilla Mensual</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Desglose diario del 1 al 31 por perfil, puntos totales, USD generados y mensajes perdidos.</p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {miRol !== 'empleado' && (
            <select value={trabajadorId} onChange={(e) => setTrabajadorId(e.target.value)} className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm font-semibold">
              {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nombre_completo} ({u.codigo_interno})</option>)}
            </select>
          )}
          <select value={mes} onChange={(e) => setMes(Number(e.target.value))} className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm">
            {['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'].map((m, i) => (
              <option key={m} value={i + 1}>{m}</option>
            ))}
          </select>
          <input type="number" value={anio} onChange={(e) => setAnio(Number(e.target.value))} className="w-24 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm" />
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 shadow-sm max-w-4xl">
        <div className="bg-red-800 text-white px-4 py-2.5 font-bold text-sm uppercase tracking-wider flex justify-between">
          <span>{trabajadorActual?.nombre_completo || 'MI PLANILLA'}</span>
          <span>{trabajadorActual?.codigo_interno}</span>
        </div>
        <table className="w-full text-center border-collapse text-xs sm:text-sm">
          <thead>
            <tr className="bg-red-900/90 text-white uppercase text-xs">
              <th className="py-2.5 px-3 border border-slate-300 dark:border-slate-700 w-16">DÍA</th>
              {columnasPerfiles.map((cp) => (
                <th key={cp.id} className="py-2.5 px-3 border border-slate-300 dark:border-slate-700">{cp.nombre}</th>
              ))}
              <th className="py-2.5 px-3 border border-slate-300 dark:border-slate-700">PUNTOS</th>
              <th className="py-2.5 px-3 border border-slate-300 dark:border-slate-700">USD</th>
              <th className="py-2.5 px-3 border border-slate-300 dark:border-slate-700">MSJS PERDIDOS</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => {
              const sinPuntos = f.puntosDia === 0
              return (
                <tr key={f.dia} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-1.5 px-3 border border-slate-200 dark:border-slate-800 font-semibold">{f.dia}</td>
                  {columnasPerfiles.map((cp) => {
                    const val = f.porPerfil[cp.id] || 0
                    return (
                      <td key={cp.id} className={`py-1.5 px-3 border border-slate-200 dark:border-slate-800 font-mono ${val === 0 && sinPuntos ? 'bg-amber-300/20 text-slate-400' : ''}`}>
                        {val > 0 ? val.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 4 }) : '0,00'}
                      </td>
                    )
                  })}
                  <td className={`py-1.5 px-3 border border-slate-200 dark:border-slate-800 font-mono font-semibold ${sinPuntos ? 'bg-amber-300/20 text-slate-400' : ''}`}>
                    {f.puntosDia.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                  </td>
                  <td className="py-1.5 px-3 border border-slate-200 dark:border-slate-800 font-mono">${f.usdDia.toFixed(2)}</td>
                  <td className="py-1.5 px-3 border border-slate-200 dark:border-slate-800 font-mono">{f.msgsDia > 0 ? f.msgsDia : ''}</td>
                </tr>
              )
            })}
            <tr className="bg-slate-100 dark:bg-slate-800 font-bold">
              <td className="py-2.5 px-3 border border-slate-300 dark:border-slate-700">TOTAL</td>
              {columnasPerfiles.map((cp) => (
                <td key={cp.id} className="py-2.5 px-3 border border-slate-300 dark:border-slate-700 font-mono">
                  {totalesPerfil[cp.id].toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                </td>
              ))}
              <td className="py-2.5 px-3 border border-slate-300 dark:border-slate-700 font-mono">
                {totalPuntos.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
              </td>
              <td className="py-2.5 px-3 border border-slate-300 dark:border-slate-700 font-mono bg-amber-300 text-slate-950">${totalUsd.toFixed(2)}</td>
              <td className="py-2.5 px-3 border border-slate-300 dark:border-slate-700 font-mono">{totalMsgs}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500">Promedio diario (días trabajados): <strong>{(totalPuntos / diasConActividad).toFixed(2)} pts</strong></p>
    </div>
  )
}
