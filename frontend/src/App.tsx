import { useEffect, useState } from 'react';
import { fetchCurrentUser, logoutSession } from './api/applications';
import { LearningWorkspace } from './components/LearningWorkspace';
import { SiriusLogo } from './components/SiriusLogo';
import { LoginPage } from './pages/LoginPage';
import { ProfilePage } from './pages/ProfilePage';
import { UserInfo } from './types/domain';
import './App.css';

export function App() {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [section, setSection] = useState<'workspace' | 'profile'>('workspace');

  useEffect(() => {
    fetchCurrentUser()
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setCheckingAuth(false));
  }, []);

  const handleLogout = async () => {
    await logoutSession().catch(() => undefined);
    setUser(null);
    setSection('workspace');
  };

  if (checkingAuth) {
    return <div className="app-state">Проверка сессии…</div>;
  }

  if (!user) {
    return <LoginPage onLoggedIn={(u) => { setUser(u); setSection('workspace'); }} />;
  }

  return (
    <div className="app-shell">
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', borderBottom: '1px solid #d0d7de' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <SiriusLogo />
          <strong>Информатика · 1 курс</strong>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button type="button" onClick={() => setSection('workspace')}>Курс и задачи</button>
          <button type="button" onClick={() => setSection('profile')}>Профиль</button>
          <button type="button" onClick={handleLogout}>Выйти</button>
        </div>
      </header>
      <main>
        {section === 'profile' ? (
          <ProfilePage user={user} onUserUpdated={setUser} />
        ) : (
          <LearningWorkspace role={user.role} />
        )}
      </main>
    </div>
  );
}
export default App;
