;(() => {
  const p = location.pathname === '/live' ? '/' : location.pathname
  const i = ['/', '/scorecard', '/predict', '/leaderboard', '/chat', '/ask'].indexOf(p)
  document.documentElement.dataset.page = i >= 0 ? String(i) : p.includes('jerseys') ? 'lab' : '0'
})()
