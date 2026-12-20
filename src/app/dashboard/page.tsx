'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { Users, Briefcase, CheckSquare, AlertTriangle, ClipboardList, History } from 'lucide-react'

interface PerfilItem { id: string; nombre: string }
interface DetalleMes { perfil_id: string; puntos: number }

export default function DashboardPage() {
  const supabase = createClient()
  const hoy = new Date()
  const [anio, setAnio] = useState(hoy.getFullYear())
  const [mes, setMes] = useState(hoy.getMonth() + 1)
  const [nombreUsuario, setNombreUsuario] = useState('')
  const [trabActivos, setTrabActivos] = useState(0)
  const [perfiles, setPerfiles] = useState<PerfilItem[]>([])
  const [detalles, setDetalles] = useState<DetalleMes[]>([])
  const [multasPend, setMultasPend] = useState<{ total: number; cant: number }>({ total: 0, cant: 0 })
  const [tareasPend, setTareasPend] = useState(0)

  useEffect(() => {
    const cargar = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        const { data: me } = await supabase.from('usuarios').select('nombre_completo').eq('id', user.id).single()
        if (me) setNombreUsuario(me.nombre_completo)
      }

      const inicio = `${anio}-${String(mes).padStart(2, '0')}-01`
      const fin = `${anio}-${String(mes).padStart(2, '0')}-31`

      const [
        { count: cTrab },
        { data: dPerf },
        { data: dDet },
        { data: dMultas },
        { count: cTareas },
      ] = await Promise.all([
        supabase.from('usuarios').select('*', { count: 'exact', head: true }).eq('estado', 'activo').eq('rol', 'empleado'),
        supabase.from('perfiles').select('id, nombre').eq('estado', 'activo').order('nombre'),
        supabase.from('detalle_registro_puntos').select('perfil_id, puntos, registros_turno!inner(fecha_operativa)').gte('registros_turno.fecha_operativa', inicio).lte('registros_turno.fecha_operativa', fin),
        supabase.from('multas').select('importe_usd').eq('estado', 'pendiente'),
        supabase.from('tareas').select('*', { count: 'exact', head: true }).neq('estado', 'completada'),
      ])

      setTrabActivos(cTrab ?? 0)
      if (dPerf) setPerfiles(dPerf)
      if (dDet) setDetalles(dDet as DetalleMes[])
      if (dMultas) {
        setMultasPend({
          total: dMultas.reduce((acc, x) => acc + Number(x.importe_usd || 0), 0),
          cant: dMultas.length,
        })
      }
      setTareasPend(cTareas ?? 0)
    }
    cargar()
  }, [anio, mes])
  const puntosTotalesMes = detalles.reduce((acc, x) => acc + Number(x.puntos || 0), 0)

  const tarjetas = [
    { titulo: 'Trabajadores Activos', valor: trabActivos, sub: 'Operación actual', icono: Users, color: 'text-blue-500', bg: 'bg-blue-500/10' },
    { titulo: 'Perfiles Activos', valor: perfiles.length, sub: 'Cuentas habilitadas', icono: Briefcase, color: 'text-indigo-500', bg: 'bg-indigo-500/10' },
    { titulo: 'Puntos Totales del Mes', valor: puntosTotalesMes.toLocaleString('es-CO', { maximumFractionDigits: 4 }), sub: `Período ${String(mes).padStart(2, '0')}/${anio}`, icono: CheckSquare, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
    { titulo: 'Multas Pendientes', valor: `$${multasPend.total.toFixed(2)} USD`, sub: `${multasPend.cant} registradas`, icono: AlertTriangle, color: 'text-amber-500', bg: 'bg-amber-500/10' },
    { titulo: 'Tareas Pendientes', valor: tareasPend, sub: 'Por completar', icono: ClipboardList, color: 'text-purple-500', bg: 'bg-purple-500/10' },
  ]

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Panel Principal</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Resumen operativo de Mark42 • Hola, {nombreUsuario}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select value={mes} onChange={(e) => setMes(Number(e.target.value))} className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm">
            {['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'].map((m, i) => (
              <option key={m} value={i + 1}>{m}</option>
            ))}
          </select>
          <input type="number" value={anio} onChange={(e) => setAnio(Number(e.target.value))} className="w-24 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm" />
          <Link href="/dashboard/ganancias" className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition">
            <History className="w-4 h-4" />
            <span>Ganancias meses anteriores</span>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {tarjetas.map((t) => {
          const Icono = t.icono
          return (
            <div key={t.titulo} className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-500 dark:text-slate-400">{t.titulo}</span>
                <div className={`w-10 h-10 rounded-xl ${t.bg} ${t.color} flex items-center justify-center`}>
                  <Icono className="w-5 h-5" />
                </div>
              </div>
              <p className="text-2xl font-bold mt-3">{t.valor}</p>
              <p className="text-xs text-slate-400 mt-1">{t.sub}</p>
            </div>
          )
        })}
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-bold tracking-tight">Puntos Acumulados por Perfil ({String(mes).padStart(2, '0')}/{anio})</h2>
        {perfiles.length === 0 ? (
          <p className="text-sm text-slate-400">Aún no hay perfiles activos creados.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {perfiles.map((p) => {
              const ptsPerfil = detalles.filter((d) => d.perfil_id === p.id).reduce((acc, x) => acc + Number(x.puntos || 0), 0)
              return (
                <div key={p.id} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-indigo-500 uppercase tracking-wide">{p.nombre}</span>
                    <Briefcase className="w-4 h-4 text-slate-400" />
                  </div>
                  <p className="text-2xl font-bold mt-2">{ptsPerfil.toLocaleString('es-CO', { maximumFractionDigits: 4 })} <span className="text-xs font-normal text-slate-400">pts</span></p>
                  <p className="text-xs text-slate-400 mt-1">Acumulado del mes</p>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
