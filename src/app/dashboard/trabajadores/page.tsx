'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { UserPlus, Search, CheckCircle2, XCircle, Shield, Users } from 'lucide-react'

interface Usuario {
  id: string; codigo_interno: string; nombre_completo: string; email: string
  rol: string; estado: string; supervisor_id: string | null; fecha_ingreso: string
}

const ETIQUETAS_ROL: Record<string, string> = {
  admin: 'Administrador Principal', jefe: 'Jefe', supervisor: 'Supervisor', empleado: 'Empleado',
}

export default function TrabajadoresPage() {
  const supabase = createClient()
  const [usuarios, setUsuarios] = useState<Usuario[]>([])
  const [miRol, setMiRol] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [filtroEstado, setFiltroEstado] = useState('todos')
  const [mostrarForm, setMostrarForm] = useState(false)
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)
  const [form, setForm] = useState({
    nombre_completo: '', codigo_interno: '', email: '', password: '',
    rol: 'empleado', supervisor_id: '', fecha_ingreso: new Date().toISOString().split('T')[0],
  })

  const cargarDatos = async () => {
    setCargando(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      const { data: me } = await supabase.from('usuarios').select('rol').eq('id', user.id).single()
      if (me) setMiRol(me.rol)
    }
    const { data } = await supabase.from('usuarios').select('*').order('created_at', { ascending: false })
    if (data) setUsuarios(data)
    setCargando(false)
  }

  useEffect(() => { cargarDatos() }, [])

  const supervisores = usuarios.filter((u) => ['supervisor', 'jefe', 'admin'].includes(u.rol) && u.estado === 'activo')
  const crearTrabajador = async (e: React.FormEvent) => {
    e.preventDefault()
    setGuardando(true)
    setMensaje(null)
    const res = await fetch('/api/usuarios', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form),
    })
    const data = await res.json()
    if (!res.ok) {
      setMensaje({ tipo: 'error', texto: data.error || 'No se pudo crear el trabajador' })
      setGuardando(false)
      return
    }
    setMensaje({ tipo: 'ok', texto: `Trabajador ${form.nombre_completo} creado correctamente.` })
    setForm({ nombre_completo: '', codigo_interno: '', email: '', password: '', rol: 'empleado', supervisor_id: '', fecha_ingreso: new Date().toISOString().split('T')[0] })
    setMostrarForm(false)
    setGuardando(false)
    cargarDatos()
  }

  const cambiarEstado = async (u: Usuario) => {
    if (u.rol === 'admin') return
    const nuevoEstado = u.estado === 'activo' ? 'inactivo' : 'activo'
    if (!confirm(`¿Cambiar a ${u.nombre_completo} a ${nuevoEstado.toUpperCase()}?`)) return
    const { error } = await supabase.from('usuarios').update({ estado: nuevoEstado }).eq('id', u.id)
    if (!error) {
      const { data: { user } } = await supabase.auth.getUser()
      await supabase.from('auditoria').insert({
        usuario_id: user?.id, tabla_afectada: 'usuarios', registro_id: u.id,
        accion: 'CAMBIO_ESTADO_USUARIO', datos_anteriores: { estado: u.estado }, datos_nuevos: { estado: nuevoEstado },
      })
      cargarDatos()
    }
  }

  const filtrados = usuarios.filter((u) => {
    const t = busqueda.toLowerCase()
    const okTexto = u.nombre_completo.toLowerCase().includes(t) || u.codigo_interno.toLowerCase().includes(t) || u.email.toLowerCase().includes(t)
    return okTexto && (filtroEstado === 'todos' || u.estado === filtroEstado)
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2.5">
            <Users className="w-6 h-6 text-blue-600" /> Gestión de Trabajadores
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Administra empleados, supervisores, jefes y permisos.</p>
        </div>
        {['admin', 'jefe'].includes(miRol) && (
          <button onClick={() => setMostrarForm(!mostrarForm)} className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium cursor-pointer">
            <UserPlus className="w-4 h-4" />
            <span>{mostrarForm ? 'Cerrar formulario' : 'Nuevo trabajador'}</span>
          </button>
        )}
      </div>

      {mensaje && (
        <div className={`p-4 rounded-xl border text-sm ${mensaje.tipo === 'ok' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500' : 'bg-red-500/10 border-red-500/30 text-red-400'}`}>
          {mensaje.texto}
        </div>
      )}

      {mostrarForm && (
        <form onSubmit={crearTrabajador} className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="text-lg font-semibold">Registrar nuevo usuario</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <input required value={form.nombre_completo} onChange={(e) => setForm({ ...form, nombre_completo: e.target.value })} placeholder="Nombre completo *" className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm" />
            <input required value={form.codigo_interno} onChange={(e) => setForm({ ...form, codigo_interno: e.target.value })} placeholder="Código interno (Ej. EMP-001) *" className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm uppercase" />
            <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="Correo de acceso *" className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm" />
            <input type="password" required minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Contraseña (mín. 6) *" className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm" />
            <select value={form.rol} onChange={(e) => setForm({ ...form, rol: e.target.value })} className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm">
              <option value="empleado">Rol: Empleado</option>
              <option value="supervisor">Rol: Supervisor</option>
              <option value="jefe">Rol: Jefe</option>
              {miRol === 'admin' && <option value="admin">Rol: Administrador Principal</option>}
            </select>
            <select value={form.supervisor_id} onChange={(e) => setForm({ ...form, supervisor_id: e.target.value })} className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm">
              <option value="">-- Sin supervisor --</option>
              {supervisores.map((s) => <option key={s.id} value={s.id}>{s.nombre_completo} ({s.codigo_interno})</option>)}
            </select>
            <input type="date" required value={form.fecha_ingreso} onChange={(e) => setForm({ ...form, fecha_ingreso: e.target.value })} className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm" />
          </div>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setMostrarForm(false)} className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-sm cursor-pointer">Cancelar</button>
            <button type="submit" disabled={guardando} className="px-5 py-2 rounded-xl bg-blue-600 text-white text-sm font-medium cursor-pointer">
              {guardando ? 'Guardando...' : 'Guardar trabajador'}
            </button>
          </div>
        </form>
      )}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-60">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
          <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar por nombre, código o correo..." className="w-full pl-10 pr-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm" />
        </div>
        <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)} className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm">
          <option value="todos">Todos los estados</option>
          <option value="activo">Solo activos</option>
          <option value="inactivo">Solo inactivos</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Código</th><th className="px-4 py-3">Trabajador</th><th className="px-4 py-3">Rol</th>
              <th className="px-4 py-3">Supervisor</th><th className="px-4 py-3">Ingreso</th><th className="px-4 py-3">Estado</th><th className="px-4 py-3">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {cargando ? <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-400">Cargando...</td></tr> :
             filtrados.length === 0 ? <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-400">Sin registros.</td></tr> :
             filtrados.map((u) => {
               const sup = usuarios.find((s) => s.id === u.supervisor_id)
               return (
                 <tr key={u.id}>
                   <td className="px-4 py-3 font-mono font-semibold text-blue-600 dark:text-blue-400">{u.codigo_interno}</td>
                   <td className="px-4 py-3"><p className="font-medium">{u.nombre_completo}</p><p className="text-xs text-slate-400">{u.email}</p></td>
                   <td className="px-4 py-3"><span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs bg-slate-100 dark:bg-slate-800"><Shield className="w-3 h-3" />{ETIQUETAS_ROL[u.rol] || u.rol}</span></td>
                   <td className="px-4 py-3 text-slate-500">{sup ? `${sup.nombre_completo} (${sup.codigo_interno})` : '—'}</td>
                   <td className="px-4 py-3 text-slate-500">{u.fecha_ingreso}</td>
                   <td className="px-4 py-3">{u.estado === 'activo' ? <span className="inline-flex items-center gap-1 text-emerald-500 text-xs font-medium"><CheckCircle2 className="w-3.5 h-3.5" />Activo</span> : <span className="inline-flex items-center gap-1 text-red-400 text-xs font-medium"><XCircle className="w-3.5 h-3.5" />Inactivo</span>}</td>
                   <td className="px-4 py-3">{u.rol !== 'admin' && ['admin', 'jefe'].includes(miRol) && <button onClick={() => cambiarEstado(u)} className="text-xs px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-600 hover:text-white transition cursor-pointer">{u.estado === 'activo' ? 'Desactivar' : 'Activar'}</button>}</td>
                 </tr>
               )
             })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
