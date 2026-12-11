import { useTranslation } from 'react-i18next'
import type { summarizeSeasonResults } from '../lib/seasonResults'

export function SeasonResultsProgress({ results }: { results: ReturnType<typeof summarizeSeasonResults> }) {
  const { t } = useTranslation()
  return <>
    {results.total ? t('workspace.resultsProgress', results) : t(results.cancelled ? 'workspace.noRemainingFixtures' : 'workspace.noFixtures')}
    {results.cancelled > 0 && <> · {t('workspace.cancelledFixtures', { count: results.cancelled })}</>}
  </>
}
