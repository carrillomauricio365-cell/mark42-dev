import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { ShieldAlert } from 'lucide-react'

export default async function AuditoriaPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: me } = await supabase.from('usuarios').select('rol').eq('id', user.id).single()
  if (!me || !['admin', 'jefe'].includes(me.rol)) redirect('/dashboard')

  const [{ data: logs }, { data: usuarios }] = await Promise.all([
    supabase.from('auditoria').select('*').order('fecha_hora', { ascending: false }).limit(60),
    supabase.from('usuarios').select('id, nombre_completo, codigo_interno'),
  ])

  const mapaUsuarios: Record<string, string> = {}
  usuarios?.forEach((u) => { mapaUsuarios[u.id] = `${u.nombre_completo} (${u.codigo_interno})` })

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2.5"><ShieldAlert className="w-6 h-6 text-blue-500" /> Auditoría y Trazabilidad</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Historial permanente e inalterable de acciones críticas del sistema.</p>
      </div>

      <div className="overflow-x-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
            <tr><th className="px-4 py-3">Fecha y Hora</th><th className="px-4 py-3">Usuario</th><th className="px-4 py-3">Acción</th><th className="px-4 py-3">Módulo</th><th className="px-4 py-3">Detalle / Motivo</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {(!logs || logs.length === 0) ? <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">Aún no hay eventos registrados.</td></tr> :
              logs.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-3 font-mono text-xs">{new Date(l.fecha_hora).toLocaleString('es-CO')}</td>
                  <td className="px-4 py-3 text-xs font-medium">{l.usuario_id ? (mapaUsuarios[l.usuario_id] || 'Usuario') : 'Sistema'}</td>
                  <td className="px-4 py-3"><span className="px-2 py-0.5 rounded-md text-xs font-mono bg-blue-600/10 text-blue-500">{l.accion}</span></td>
                  <td className="px-4 py-3 text-xs text-slate-400">{l.tabla_afectada}</td>
                  <td className="px-4 py-3 text-xs text-slate-500 max-w-xs truncate">{l.motivo || JSON.stringify(l.datos_nuevos || {})}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
