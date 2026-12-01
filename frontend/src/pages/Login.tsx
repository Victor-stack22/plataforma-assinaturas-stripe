import { useState, type SyntheticEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';

export function Login() {
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

   async function handleSubmit(e: SyntheticEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (isRegister) {
        await api.post('/users', { name, email, password });
      }

      const response = await api.post('/sessions', { email, password });
      localStorage.setItem('@assinaturas:token', response.data.token);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao autenticar. Verifique os dados.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ maxWidth: 400, margin: '80px auto', padding: 24, border: '1px solid #333', borderRadius: 12 }}>
      <h2>{isRegister ? 'Criar Conta' : 'Entrar na Plataforma'}</h2>
      <p style={{ color: '#888', marginBottom: 20 }}>
        {isRegister ? 'Cadastre-se para acessar os cursos.' : 'Acesse sua conta de assinante.'}
      </p>

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {isRegister && (
          <input
            type="text"
            placeholder="Seu nome"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            style={{ padding: 10, borderRadius: 6, border: '1px solid #444' }}
          />
        )}

        <input
          type="email"
          placeholder="Seu e-mail"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          style={{ padding: 10, borderRadius: 6, border: '1px solid #444' }}
        />

        <input
          type="password"
          placeholder="Sua senha (mín. 6 caracteres)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          style={{ padding: 10, borderRadius: 6, border: '1px solid #444' }}
        />

        {error && <span style={{ color: '#ff5555', fontSize: 14 }}>{error}</span>}

        <button
          type="submit"
          disabled={loading}
          style={{ padding: 12, borderRadius: 6, background: '#635bff', color: '#fff', fontWeight: 'bold', border: 'none', cursor: 'pointer' }}
        >
          {loading ? 'Carregando...' : isRegister ? 'Cadastrar e Entrar' : 'Entrar'}
        </button>
      </form>

      <button
        type="button"
        onClick={() => setIsRegister(!isRegister)}
        style={{ marginTop: 16, background: 'none', border: 'none', color: '#8ab4f8', cursor: 'pointer', textDecoration: 'underline' }}
      >
        {isRegister ? 'Já tem conta? Faça login' : 'Não tem conta? Cadastre-se'}
      </button>
    </div>
  );
}