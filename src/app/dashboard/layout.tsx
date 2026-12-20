import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import SidebarNav from '@/components/SidebarNav'
import NotificacionesTareas from '@/components/NotificacionesTareas'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: perfilUsuario } = await supabase
    .from('usuarios')
    .select('nombre_completo, codigo_interno, rol, estado')
    .eq('id', user.id)
    .single()

  if (!perfilUsuario || perfilUsuario.estado !== 'activo') {
    redirect('/login')
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      <SidebarNav usuario={perfilUsuario} />
      <main className="flex-1 p-4 md:p-8 max-w-7xl w-full mx-auto">
        <NotificacionesTareas />
        {children}
      </main>
    </div>
  )
}
