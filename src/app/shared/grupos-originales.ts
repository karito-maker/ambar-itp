// No cambiar los identificadores usados para guardar, filtrar o consultar.
const etiquetas = new Map<string,string>();
export function recibirEtiquetasGrupos(respuesta: unknown): void {
  const mapa = (respuesta as {etiquetas_grupos_originales?: Record<string,string>} | null)?.etiquetas_grupos_originales;
  if (mapa && typeof mapa === 'object') {
    for (const [id,nombre] of Object.entries(mapa)) if(typeof nombre === 'string' && nombre) etiquetas.set(id,nombre);
  }
}
export function nombreGrupoOriginal(id: unknown): string {
  const clave = String(id ?? '');
  return etiquetas.get(clave) ?? clave;
}
export function nombresGruposOriginales(ids: readonly unknown[] | undefined): string {
  return [...new Set((ids ?? []).map(nombreGrupoOriginal))].join(', ');
}
