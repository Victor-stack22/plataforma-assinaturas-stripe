import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle } from 'lucide-react';

export function Success() {
  const navigate = useNavigate();

  useEffect(() => {
    const timer = setTimeout(() => {
      navigate('/dashboard');
    }, 3000);
    return () => clearTimeout(timer);
  }, [navigate]);

  return (
    <div style={{ textAlign: 'center', marginTop: 100, padding: 24 }}>
      <CheckCircle size={64} color="#3fb950" style={{ margin: '0 auto' }} />
      <h1>Pagamento Confirmado!</h1>
      <p style={{ color: '#aaa' }}>Estamos liberando seu acesso Pro. Redirecionando para o painel...</p>
    </div>
  );
}