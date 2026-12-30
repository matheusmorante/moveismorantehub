import { useCallback } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import Planner from './Planner';

export default function RoomPlannerPage() {
  const { user } = useAuth();
  const { projectId } = useParams<{ projectId?: string }>();
  const navigate = useNavigate();
  const handleNavigateProject = useCallback(
    (id: string, opts?: { replace?: boolean }) => {
      navigate(`/ambientes/${id}`, { replace: opts?.replace });
    },
    [navigate],
  );
  if (!user?.id) return null;
  return (
    <Planner
      owner={user.id}
      projectId={projectId}
      onNavigateProject={handleNavigateProject}
      back={<Link to="/" className="rp-back" aria-label="Voltar ao ERP" title="Voltar ao ERP"><ArrowLeft /></Link>}
    />
  );
}
