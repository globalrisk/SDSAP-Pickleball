import { useEffect, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { ErrorState, PageHeader } from '../components/Layout'
import { Button, Card, FormField, NoticeBanner, TextInput } from '../components/ui'
import { adminUsernameQueryKey, fetchAdminUsername, saveAdminUsername } from '../lib/adminUsernameApi'

const validUsername = /^[a-z][a-z0-9._]{2,31}$/

export function AdminAccountPage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [username, setUsername] = useState('')
  const [saved, setSaved] = useState(false)
  const userId = user?.id
  const usernameQuery = useQuery({
    queryKey: adminUsernameQueryKey(userId),
    queryFn: () => fetchAdminUsername(userId!),
    enabled: !!userId,
    refetchOnWindowFocus: false,
  })

  useEffect(() => {
    setUsername(usernameQuery.data ?? '')
  }, [usernameQuery.data])

  const normalized = username.trim().toLowerCase()
  const isValid = validUsername.test(normalized)
  const saveMutation = useMutation({
    mutationFn: () => saveAdminUsername(userId!, normalized),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: adminUsernameQueryKey(userId) })
      setSaved(true)
    },
  })

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!userId || !isValid || !usernameQuery.isSuccess || saveMutation.isPending || normalized === usernameQuery.data) return
    setSaved(false)
    saveMutation.mutate()
  }

  const error = saveMutation.error as { code?: string; message?: string } | null

  return (
    <div className="space-y-6">
      <PageHeader title={t('adminAccount.title')} subtitle={t('adminAccount.subtitle')} />
      <Card as="section" tone="default" className="max-w-xl space-y-5">
        <div>
          <h2 className="ds-section-title">{t('adminAccount.linkTitle')}</h2>
          <p className="mt-1 text-sm text-[#B6C2D4]">{t('adminAccount.linkHelp')}</p>
        </div>
        <div className="rounded-xl border border-[#2B3D58] bg-[#0B1422] px-4 py-3">
          <p className="text-xs font-bold uppercase tracking-wider text-[#34D399]">{t('adminAccount.email')}</p>
          <p className="mt-1 break-all text-sm font-semibold text-[#F8FAFC]">{user?.email ?? '—'}</p>
        </div>
        <form onSubmit={handleSave} className="space-y-4">
          <FormField label={t('adminAccount.username')} helpText={t('adminAccount.usernameRules')}>
            {({ inputId, describedBy }) => (
              <TextInput
                id={inputId}
                type="text"
                value={username}
                onChange={event => { setUsername(event.target.value); setSaved(false); saveMutation.reset() }}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                disabled={!usernameQuery.isSuccess || saveMutation.isPending}
                aria-describedby={describedBy}
                invalid={normalized.length > 0 && !isValid}
                maxLength={32}
              />
            )}
          </FormField>
          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={!userId || !isValid || !usernameQuery.isSuccess || normalized === usernameQuery.data}
            loading={saveMutation.isPending}
            loadingLabel={t('common.loading')}
          >
            {t('common.save')}
          </Button>
        </form>
        {usernameQuery.error ? <ErrorState message={(usernameQuery.error as Error).message} /> : null}
        {error ? (
          <NoticeBanner tone="danger" role="alert">
            {error.code === '23505' ? t('adminAccount.taken') : (error.message ?? t('adminAccount.saveFailed'))}
          </NoticeBanner>
        ) : null}
        {saved ? <NoticeBanner tone="success">{t('adminAccount.saved')}</NoticeBanner> : null}
      </Card>
    </div>
  )
}
