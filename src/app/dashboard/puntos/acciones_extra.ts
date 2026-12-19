import { SupabaseClient } from '@supabase/supabase-js'

export async function eliminarDetallePunto(supabase: SupabaseClient, detId: string, registroId: string, miId: string) {
  await supabase.from('detalle_registro_puntos').delete().eq('id', detId)
  const { count } = await supabase.from('detalle_registro_puntos').select('*', { count: 'exact', head: true }).eq('registro_id', registroId)
  if (count === 0) {
    await supabase.from('registros_turno').delete().eq('id', registroId)
  }
  await supabase.from('auditoria').insert({
    usuario_id: miId, tabla_afectada: 'detalle_registro_puntos', registro_id: detId, accion: 'ELIMINAR_REGISTRO_PUNTOS',
  })
}
