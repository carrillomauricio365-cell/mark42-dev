import { NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'

export async function POST(request: Request) {
  try {
    const supabase = await createServerClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

    const { data: solicitante } = await supabase.from('usuarios').select('rol').eq('id', user.id).single()
    if (!solicitante || !['admin', 'jefe'].includes(solicitante.rol)) {
      return NextResponse.json({ error: 'Sin permisos' }, { status: 403 })
    }

    const body = await request.json()
    const { nombre_completo, codigo_interno, email, password, rol, supervisor_id, fecha_ingreso, turno_habitual } = body

    if (solicitante.rol === 'jefe' && rol === 'admin') {
      return NextResponse.json({ error: 'Un Jefe no puede crear Administradores' }, { status: 403 })
    }

    const supabaseAdmin = createAdminClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    )

    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email, password, email_confirm: true,
    })

    if (authError || !authData.user) {
      return NextResponse.json({ error: authError?.message || 'Error al crear acceso' }, { status: 400 })
    }

    const { error: dbError } = await supabaseAdmin.from('usuarios').insert({
      id: authData.user.id,
      codigo_interno: codigo_interno.trim().toUpperCase(),
      nombre_completo: nombre_completo.trim(),
      email: email.trim().toLowerCase(),
      rol,
      turno_habitual: turno_habitual || 'diurno',
      supervisor_id: supervisor_id || null,
      fecha_ingreso: fecha_ingreso || new Date().toISOString().split('T')[0],
      estado: 'activo',
    })

    if (dbError) {
      await supabaseAdmin.auth.admin.deleteUser(authData.user.id)
      return NextResponse.json({ error: dbError.message }, { status: 400 })
    }

    await supabaseAdmin.from('auditoria').insert({
      usuario_id: user.id, tabla_afectada: 'usuarios', registro_id: authData.user.id,
      accion: 'CREAR_USUARIO', datos_nuevos: { codigo_interno, nombre_completo, email, rol, turno_habitual, supervisor_id },
    })

    return NextResponse.json({ ok: true })
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Error inesperado' }, { status: 500 })
  }
}
