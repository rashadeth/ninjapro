import Logo from '../components/Logo'
import { BRAND } from '../lib/brand'
import { t } from '../lib/i18n'
import { Link } from '../lib/router'

export default function NotFound() {
  return (
    <div className="center-page">
      <Link to="/" className="auth-brand">
        <Logo size={28} /> {BRAND}
      </Link>
      <h1>{t('Page not found')}</h1>
      <p className="muted">{t('The page you’re looking for doesn’t exist or has moved.')}</p>
      <div className="row-gap">
        <Link to="/" className="btn-secondary">{t('Home')}</Link>
        <Link to="/app" className="btn-primary">{t('Open platform')}</Link>
      </div>
    </div>
  )
}
