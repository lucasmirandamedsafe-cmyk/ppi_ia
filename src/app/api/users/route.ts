import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Criação de usuários é interna: exige sessão válida e usa a service role
// para não derrubar a sessão de quem está criando a conta.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY!

const admin = createClient(url, serviceRole, {
  auth: { autoRefreshToken: false, persistSession: false },
})

export async function POST(req: Request) {
  try {
    const token = req.headers.get('authorization')?.replace('Bearer ', '')
    if (!token) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    }

    const { data: caller, error: authError } = await admin.auth.getUser(token)
    if (authError || !caller.user) {
      return NextResponse.json({ error: 'Sessão inválida' }, { status: 401 })
    }

    const { name, email, password } = await req.json()
    if (!name?.trim() || !email?.trim() || !password) {
      return NextResponse.json({ error: 'Informe nome, e-mail e senha.' }, { status: 400 })
    }
    if (password.length < 6) {
      return NextResponse.json({ error: 'A senha deve ter ao menos 6 caracteres.' }, { status: 400 })
    }

    const { data, error } = await admin.auth.admin.createUser({
      email: email.trim(),
      password,
      email_confirm: true,
      user_metadata: { name: name.trim() },
    })

    if (error) {
      const msg = error.message.includes('already been registered')
        ? 'E-mail já cadastrado.'
        : error.message
      return NextResponse.json({ error: msg }, { status: 400 })
    }

    return NextResponse.json({ user: { id: data.user.id, email: data.user.email } })
  } catch (err) {
    console.error('users:', err)
    return NextResponse.json({ error: 'Erro ao criar usuário' }, { status: 500 })
  }
}
