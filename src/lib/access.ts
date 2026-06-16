/**
 * Controle de acesso por e-mail (sem sistema de papéis no backend).
 * A aba "Dashboard Apresentação" (dados do Ceará) só fica visível para o
 * usuário dedicado abaixo; os demais usuários não veem essa aba.
 *
 * Observação: este é um gate de UI. Os endpoints /api/ce-* permanecem
 * acessíveis a qualquer sessão autenticada.
 */
export const APRESENTACAO_EMAIL = 'apresentacaoce@gmail.com'

export function canAccessApresentacao(email?: string | null): boolean {
  return (email ?? '').trim().toLowerCase() === APRESENTACAO_EMAIL
}
