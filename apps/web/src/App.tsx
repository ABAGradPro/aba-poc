// =============================================================================
// App.tsx - the top of the GUI. Decides which screen to show:
// loading -> login / register -> dashboard (project list) -> project page.
// It also remembers the logged-in user and the open project.
// =============================================================================
import { useEffect, useState } from 'react'
import { api, type Project, type User } from './server-requests'
import { LoginForm } from './LoginForm'
import { Dashboard } from './Dashboard'
import { ProjectPage } from './ProjectPage'
import './App.css'

/** Which screen is showing. */
type View = 'loading' | 'login' | 'register' | 'dashboard' | 'project'

export default function App() {
  const [view, setView] = useState<View>('loading')
  const [user, setUser] = useState<User | null>(null)
  const [project, setProject] = useState<Project | null>(null)

  useEffect(() => {
    // Already logged in? The cookie is httpOnly, so ask the API.
    api
      .me()
      .then((u) => {
        setUser(u)
        setView('dashboard')
      })
      .catch(() => setView('login'))
  }, [])

  /** After login or register: show the dashboard. */
  function loggedIn(u: User) {
    setUser(u)
    setView('dashboard')
  }

  /** Log out: the API deletes the cookie; go back to the login screen. */
  async function logout() {
    await api.logout().catch(() => undefined)
    setUser(null)
    setProject(null)
    setView('login')
  }

  // ----- Pick the screen -----
  if (view === 'loading') return <p className="loading">Loading…</p>
  if (view === 'project' && user && project)
    return (
      <ProjectPage
        user={user}
        project={project}
        onLogout={logout}
        onBack={() => setView('dashboard')}
        onRenamed={setProject}
      />
    )
  if (view === 'dashboard' && user)
    return (
      <Dashboard
        user={user}
        onLogout={logout}
        onOpen={(p) => {
          setProject(p)
          setView('project')
        }}
      />
    )
  return (
    <LoginForm
      key={view}
      mode={view === 'register' ? 'register' : 'login'}
      onDone={loggedIn}
      onSwitch={() => setView(view === 'register' ? 'login' : 'register')}
    />
  )
}
