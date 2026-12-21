'use server'

import { redirect } from 'next/navigation'
import { getPostSignInPath } from '@/lib/auth/flow'
import { createClient } from '@/lib/supabase/server'
import { writeRegistrationPrefill } from '@/lib/auth/registration-prefill'

export async function completeRegistration(form: FormData) {
  const firstName = form.get('firstName')
  const lastName = form.get('lastName')
  const birthDate = form.get('birthDate')
  const faculty = form.get('faculty')
  const terms = form.get('terms')
  const privacy = form.get('privacy')
  if (typeof firstName !== 'string' || typeof lastName !== 'string' || typeof birthDate !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || typeof faculty !== 'string' ||
      typeof terms !== 'string' || typeof privacy !== 'string') redirect('/registro?estado=invalid')

  const { data, error } = await (await createClient()).rpc('complete_registration', {
    p_first_name: firstName.trim(), p_last_name: lastName.trim(), p_birth_date: birthDate,
    p_faculty_id: faculty, p_terms_version: terms, p_privacy_version: privacy,
  })
  if (data === 'completed' && !error) {
    await writeRegistrationPrefill(null)
    redirect(await getPostSignInPath('/registro'))
  }
  if (data === 'denied') redirect('/acceso')
  if (data === 'invalid' || error?.code === '22008' || error?.code === '22007') redirect('/registro?estado=invalid')
  redirect(data === 'documents_changed' ? '/registro?estado=documents' : '/registro?estado=unavailable')
}
