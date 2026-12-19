import { createClient } from '@/lib/supabase/server'
import { Users, Briefcase, CheckSquare, DollarSign, AlertTriangle, ClipboardList } from 'lucide-react'

export default async function DashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { data: usuario } = await supabase
    .from('usuarios')
    .select('*')
    .eq('id', user!.id)
    .single()

  const inicioMes = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0]

  const [
    { count: trabajadoresActivos },
    { count: perfilesActivos },
    { data: detallesMes },
    { data: multasPendientes },
    { count: tareasPendientes },
  ] = await Promise.all([
    supabase.from('usuarios').select('*', { count: 'exact', head: true }).eq('estado', 'activo').eq('rol', 'empleado'),
    supabase.from('perfiles').select('*', { count: 'exact', head: true }).eq('estado', 'activo'),
    supabase.from('detalle_registro_puntos').select('puntos, ganancia_usd, registros_turno!inner(fecha_operativa)').gte('registros_turno.fecha_operativa', inicioMes),
    supabase.from('multas').select('importe_usd').eq('estado', 'pendiente'),
    supabase.from('tareas').select('*', { count: 'exact', head: true }).neq('estado', 'completada'),
  ])

  const puntosMes = detallesMes?.reduce((acc, item) => acc + Number(item.puntos || 0), 0) || 0
  const gananciasMes = detallesMes?.reduce((acc, item) => acc + Number(item.ganancia_usd || 0), 0) || 0
  const totalMultasPendientes = multasPendientes?.reduce((acc, item) => acc + Number(item.importe_usd || 0), 0) || 0

  const tarjetas = [
    { titulo: 'Trabajadores Activos', valor: trabajadoresActivos ?? 0, sub: 'Operación actual', icono: Users, color: 'text-blue-600 dark:text-blue-400', bg: 'bg-blue-600/10' },
    { titulo: 'Perfiles Activos', valor: perfilesActivos ?? 0, sub: 'Cuentas habilitadas', icono: Briefcase, color: 'text-indigo-600 dark:text-indigo-400', bg: 'bg-indigo-600/10' },
    { titulo: 'Puntos del Mes', valor: puntosMes.toLocaleString('es-CO'), sub: 'Acumulado mes actual', icono: CheckSquare, color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-600/10' },
    { titulo: 'Ganancias Brutas (Mes)', valor: `$${gananciasMes.toFixed(2)} USD`, sub: 'Comisiones generadas', icono: DollarSign, color: 'text-teal-600 dark:text-teal-400', bg: 'bg-teal-600/10' },
    { titulo: 'Multas Pendientes', valor: `$${totalMultasPendientes.toFixed(2)} USD`, sub: `${multasPendientes?.length || 0} registradas`, icono: AlertTriangle, color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-600/10' },
    { titulo: 'Tareas Pendientes', valor: tareasPendientes ?? 0, sub: 'Por completar', icono: ClipboardList, color: 'text-purple-600 dark:text-purple-400', bg: 'bg-purple-600/10' },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Panel Principal</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Resumen operativo de Mark42 • Hola, {usuario?.nombre_completo}
        </p>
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
    </div>
  )
}
