import { createFileRoute } from '@tanstack/react-router'
import { SshPairPage } from '@/components/ssh/ssh-pair-page'
import { pageHead } from '@/lib/seo'

export const Route = createFileRoute('/ssh')({
  head: () => {
    const head = pageHead(
      'Link terminal — SSH chat',
      'Pair your SSH terminal with your GitHub account to open the portfolio chat.',
      '/ssh',
    )
    return {
      ...head,
      meta: [...head.meta, { name: 'robots', content: 'noindex,nofollow' }],
    }
  },
  component: SshPairPage,
})
