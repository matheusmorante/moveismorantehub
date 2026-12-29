import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import Planner from './Planner';

export default function RoomPlannerPage() {
  const { user } = useAuth();
  if (!user?.id) return null;
  return <Planner key={user.id} owner={user.id}
    back={<Link to="/" className="rp-back" aria-label="Voltar ao ERP" title="Voltar ao ERP"><ArrowLeft /></Link>} />;
}
