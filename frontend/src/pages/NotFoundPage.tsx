import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { Logo } from '../components/ui';

export function NotFoundPage() {
  return (
    <div className="not-found-page">
      <div className="not-found-card">
        <Logo />
        <span className="not-found-icon"><Compass size={34} /></span>
        <strong className="not-found-code">404</strong>
        <h1>Stranica nije pronađena</h1>
        <p>Možda je link zastareo ili je stranica premeštena. Vratite se na početnu ili otvorite svoj radni prostor.</p>
        <div className="not-found-actions">
          <Link to="/" className="btn btn-primary"><ArrowLeft size={16} /> Početna</Link>
          <Link to="/prijava" className="btn btn-secondary">Prijava</Link>
        </div>
      </div>
    </div>
  );
}
