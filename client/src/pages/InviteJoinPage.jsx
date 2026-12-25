import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Users, CheckCircle2 } from 'lucide-react';
import { api } from '../api.js';
import { ErrorBanner, Loading } from '../components/Status.jsx';
import { useToast } from '../toast.jsx';

export default function InviteJoinPage() {
  const { inviteCode } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [state, setState] = useState({ status: 'loading', info: null, error: '' });
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    api(`/groups/invite/${inviteCode}`)
      .then(info => setState({ status: 'ready', info, error: '' }))
      .catch(err => setState({ status: 'error', info: null, error: err.message }));
  }, [inviteCode]);

  async function joinGroup() {
    setJoining(true);
    try {
      const g = await api(`/groups/join/${inviteCode}`, { method: 'POST', body: {} });
      toast(`Joined "${g.title}"!`);
      navigate(`/groups/${g.id}`, { replace: true });
    } catch (err) {
      toast(err.message, { kind: 'error' });
      setJoining(false);
    }
  }

  if (state.status === 'loading') return <Loading label="Checking group invite link…" />;
  if (state.status === 'error') {
    return (
      <div className="stack">
        <ErrorBanner message={state.error} />
        <p><Link to="/groups" className="btn btn-outline">Go to Groups</Link></p>
      </div>
    );
  }

  const { info } = state;
  return (
    <section className="card" style={{ maxWidth: 520, margin: '40px auto' }}>
      <span className="pill">{info.category}</span>
      <h1 style={{ marginTop: 10 }}>Join “{info.title}”</h1>
      {info.description && <p className="muted">{info.description}</p>}
      <p style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Users size={16} /> Currently {info.memberCount} member{info.memberCount === 1 ? '' : 's'}
      </p>
      <div className="actions" style={{ marginTop: 16 }}>
        {info.alreadyMember ? (
          <Link to={`/groups/${info.id}`} className="btn btn-primary">
            <CheckCircle2 size={16} /> Open Group
          </Link>
        ) : (
          <button type="button" className="btn btn-primary" disabled={joining} onClick={joinGroup}>
            {joining ? 'Joining…' : 'Accept Invite & Join Group'}
          </button>
        )}
        <Link to="/groups" className="btn btn-outline">Cancel</Link>
      </div>
    </section>
  );
}
