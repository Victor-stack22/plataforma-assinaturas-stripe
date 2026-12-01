import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Crown, Lock, CheckCircle, LogOut } from 'lucide-react';
import { api } from '../lib/api';

interface UserProfile {
  id: string;
  name: string;
  email: string;
  subscription: {
    status: string;
    currentPeriodEnd: string;
  } | null;
}

export function Dashboard() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loadingCheckout, setLoadingCheckout] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    api.get('/me')
      .then((res) => setUser(res.data.user))
      .catch(() => {
        localStorage.removeItem('@assinaturas:token');
        navigate('/');
      });
  }, [navigate]);

  async function handleSubscribe() {
    setLoadingCheckout(true);
    try {
      const response = await api.post('/checkout', {});
      // Redireciona o navegador para a página oficial de pagamento da Stripe
      window.location.href = response.data.checkoutUrl;
    } catch (err: any) {
      alert(err.response?.data?.message || 'Erro ao iniciar checkout.');
      setLoadingCheckout(false);
    }
  }

  function handleLogout() {
    localStorage.removeItem('@assinaturas:token');
    navigate('/');
  }

  if (!user) return <p style={{ textAlign: 'center', marginTop: 80 }}>Carregando perfil...</p>;

  const isPro = user.subscription?.status === 'active';

  return (
    <div style={{ maxWidth: 800, margin: '40px auto', padding: 24 }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #333', paddingBottom: 16 }}>
        <div>
          <h2 style={{ margin: 0 }}>Olá, {user.name}</h2>
          <span style={{ color: '#888', fontSize: 14 }}>{user.email}</span>
        </div>
        <button onClick={handleLogout} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', cursor: 'pointer' }}>
          <LogOut size={16} /> Sair
        </button>
      </header>

      {/* Banner de Status da Assinatura */}
      <div style={{ marginTop: 24, padding: 20, borderRadius: 12, background: isPro ? '#122b1d' : '#2b2112', border: `1px solid ${isPro ? '#2ea043' : '#d29922'}` }}>
        {isPro ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <CheckCircle color="#3fb950" size={28} />
            <div>
              <strong style={{ fontSize: 18 }}>Assinatura Plano Pro Ativa!</strong>
              <p style={{ margin: 0, color: '#aaa', fontSize: 14 }}>
                Válida até: {new Date(user.subscription!.currentPeriodEnd).toLocaleDateString('pt-BR')}
              </p>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
            <div>
              <strong style={{ fontSize: 18 }}>Você está no Plano Gratuito</strong>
              <p style={{ margin: '4px 0 0', color: '#bbb', fontSize: 14 }}>
                Assine o Plano Pro para desbloquear todos os módulos avançados.
              </p>
            </div>
            <button
              onClick={handleSubscribe}
              disabled={loadingCheckout}
              style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 20px', borderRadius: 8, background: '#635bff', color: '#fff', fontWeight: 'bold', border: 'none', cursor: 'pointer' }}
            >
              <Crown size={18} />
              {loadingCheckout ? 'Redirecionando...' : 'Assinar Plano Pro'}
            </button>
          </div>
        )}
      </div>

      {/* Área de Conteúdo (Desbloqueada apenas se isPro === true) */}
      <h3 style={{ marginTop: 32 }}>Cursos da Plataforma</h3>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <div style={{ padding: 20, border: '1px solid #333', borderRadius: 10 }}>
          <span style={{ fontSize: 12, color: '#3fb950' }}>GRATUITO</span>
          <h4>Módulo 1: Fundamentos da Web</h4>
          <p style={{ color: '#999', fontSize: 14 }}>Aula liberada para todos os alunos cadastrados.</p>
        </div>

        <div style={{ padding: 20, border: '1px solid #333', borderRadius: 10, opacity: isPro ? 1 : 0.6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 12, color: '#a371f7' }}>EXCLUSIVO PRO</span>
            {!isPro && <Lock size={16} color="#d29922" />}
          </div>
          <h4>Módulo 2: Arquitetura de Pagamentos</h4>
          <p style={{ color: '#999', fontSize: 14 }}>
            {isPro ? 'Conteúdo desbloqueado! Bom estudo.' : 'Assine o Plano Pro para liberar este curso.'}
          </p>
        </div>
      </div>
    </div>
  );
}